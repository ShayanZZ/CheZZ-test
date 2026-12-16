import { EngineDisposedError, EngineFailureError } from './types';
import type {
  Engine,
  EngineIdentity,
  EngineOptions,
  InfoLine,
  Search,
  SearchRequest,
  SearchResult,
  UciOptionSpec,
} from './types';
import type { UciTransport } from './transport';
import { OPTION, goCommand, parseBestMove, parseInfo, parseOption, positionCommand } from './uci';

export interface UciEngineOptions {
  /** How long the `uci` handshake may take (large engines are slow to load on weak devices). Default 60 s. */
  handshakeTimeoutMs?: number;
  /** Called once when the engine is disposed or has failed for good (release blob URLs, ...). */
  onDispose?: () => void;
}

interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (error: unknown) => void;
}

function deferred<T = void>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const NO_RESULT: SearchResult = { bestMove: null, lines: [], stopped: true };

/** One requested search and its progress. */
class Job {
  readonly finished = deferred<SearchResult>();
  readonly lines = new Map<number, InfoLine>();
  started = false;
  cancelled = false;
  stopRequested = false;
  done = false;
  constructor(readonly request: SearchRequest) {}
}

/** An `Engine` that speaks UCI over any `UciTransport`. */
export class UciEngine implements Engine {
  readonly ready: Promise<EngineIdentity>;

  private readonly transport: UciTransport;
  private readonly handshake = deferred<EngineIdentity>();
  private readonly options = new Map<string, UciOptionSpec>();
  private readonly sent = new Map<string, string>();
  private readonly readyWaiters: Deferred<void>[] = [];
  private readonly jobs = new Set<Job>();
  private name = 'Unknown engine';
  private author: string | undefined;
  private active: Job | undefined;
  private chain: Promise<unknown> = Promise.resolve();
  private failure: Error | undefined;
  private disposed = false;
  private readonly onDispose: (() => void) | undefined;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    transport: UciTransport,
    { handshakeTimeoutMs = 60_000, onDispose }: UciEngineOptions = {},
  ) {
    this.transport = transport;
    this.onDispose = onDispose;
    this.ready = this.handshake.promise;
    // A rejected `ready` must not become an unhandled rejection when nobody awaited it yet.
    this.ready.catch(() => undefined);
    this.timer = setTimeout(() => {
      this.fail(new EngineFailureError('The engine did not respond in time.'));
    }, handshakeTimeoutMs);
    transport.connect({
      onLine: (line) => {
        this.onLine(line);
      },
      onError: (error) => {
        this.fail(new EngineFailureError(error.message, { cause: error }));
      },
    });
    if (!this.failure) transport.send('uci');
  }

  async setOptions(options: Partial<EngineOptions>): Promise<void> {
    await this.enqueue(async () => {
      const identity = await this.ready;
      const wanted: [string, string | undefined][] = [
        [OPTION.hash, this.spin(identity, OPTION.hash, options.hashMb)],
        [OPTION.threads, this.spin(identity, OPTION.threads, options.threads)],
        [OPTION.multiPv, this.spin(identity, OPTION.multiPv, options.multiPv)],
        [OPTION.elo, this.spin(identity, OPTION.elo, options.elo)],
        [OPTION.moveOverhead, this.spin(identity, OPTION.moveOverhead, options.moveOverheadMs)],
        [OPTION.limitStrength, this.check(identity, OPTION.limitStrength, options.limitStrength)],
        [OPTION.showWdl, this.check(identity, OPTION.showWdl, options.showWdl)],
      ];
      let changed = false;
      for (const [name, value] of wanted) {
        if (value === undefined || this.sent.get(name) === value) continue;
        this.send(`setoption name ${name} value ${value}`);
        this.sent.set(name, value);
        changed = true;
      }
      if (changed) await this.sync();
    });
  }

  async newGame(): Promise<void> {
    await this.enqueue(async () => {
      await this.ready;
      this.send('ucinewgame');
      await this.sync();
    });
  }

  search(request: SearchRequest): Search {
    const job = new Job(request);
    // A new request supersedes whatever is still running or waiting on this engine.
    for (const other of this.jobs) this.stopJob(other);
    this.jobs.add(job);
    const { signal } = request;
    if (signal?.aborted) job.cancelled = true;
    else
      signal?.addEventListener(
        'abort',
        () => {
          this.stopJob(job);
        },
        { once: true },
      );
    const result = this.enqueue(() => this.run(job)).finally(() => this.jobs.delete(job));
    return {
      result,
      stop: () => {
        this.stopJob(job);
      },
    };
  }

  stop(): void {
    for (const job of this.jobs) this.stopJob(job);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.fail(new EngineDisposedError());
    this.transport.terminate();
    this.onDispose?.();
  }

  // --- internals ------------------------------------------------------------------------------------------------

  private spin(
    identity: EngineIdentity,
    name: string,
    value: number | undefined,
  ): string | undefined {
    const spec = identity.options.get(name);
    if (value === undefined || spec?.type !== 'spin') return undefined;
    return String(Math.min(spec.max, Math.max(spec.min, Math.round(value))));
  }

  private check(
    identity: EngineIdentity,
    name: string,
    value: boolean | undefined,
  ): string | undefined {
    if (value === undefined || identity.options.get(name)?.type !== 'check') return undefined;
    return value ? 'true' : 'false';
  }

  private send(command: string): void {
    if (!this.disposed) this.transport.send(command);
  }

  /** Run tasks strictly one after another, whatever happens to the previous one. */
  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = this.chain.then(task, task);
    this.chain = run.catch(() => undefined);
    return run;
  }

  /** `isready` / `readyok`: everything sent before it has been processed. */
  private sync(): Promise<void> {
    if (this.failure) return Promise.reject(this.failure);
    const waiter = deferred();
    this.readyWaiters.push(waiter);
    this.send('isready');
    return waiter.promise;
  }

  private stopJob(job: Job): void {
    if (job.done) return;
    if (!job.started) {
      job.cancelled = true;
      return;
    }
    if (!job.stopRequested) {
      job.stopRequested = true;
      this.send('stop');
    }
  }

  private async run(job: Job): Promise<SearchResult> {
    await this.ready;
    if (this.failure) throw this.failure;
    if (job.cancelled) return finish(job, NO_RESULT);
    job.started = true;
    this.active = job;
    this.send(positionCommand(job.request.position));
    this.send(goCommand(job.request.limits));
    const result = await job.finished.promise;
    this.active = undefined;
    return result;
  }

  private onLine(line: string): void {
    if (this.disposed) return;
    const text = line.trim();
    if (text.startsWith('info')) {
      const info = parseInfo(text);
      const job = this.active;
      if (info && job) {
        const known = job.lines.get(info.multiPv);
        // Keep the newest exact line; a bound is only used while nothing exact exists for that rank.
        if (!info.bound || !known || known.bound) job.lines.set(info.multiPv, info);
        job.request.onInfo?.(info);
      }
    } else if (text.startsWith('bestmove')) {
      const best = parseBestMove(text);
      const job = this.active;
      if (best && job) {
        const lines = [...job.lines.entries()].sort(([a], [b]) => a - b).map(([, l]) => l);
        const result: SearchResult = { bestMove: best.move, lines, stopped: job.stopRequested };
        if (best.ponder) result.ponder = best.ponder;
        job.done = true;
        job.finished.resolve(result);
      }
    } else if (text === 'readyok') {
      this.readyWaiters.shift()?.resolve();
    } else if (text === 'uciok') {
      clearTimeout(this.timer);
      this.handshake.resolve({
        name: this.name,
        ...(this.author ? { author: this.author } : {}),
        options: this.options,
      });
    } else if (text.startsWith('id name ')) {
      this.name = text.slice('id name '.length);
    } else if (text.startsWith('id author ')) {
      this.author = text.slice('id author '.length);
    } else if (text.startsWith('option ')) {
      const option = parseOption(text);
      if (option) this.options.set(option.name, option.spec);
    }
  }

  private fail(error: Error): void {
    if (this.failure) return;
    this.failure = error;
    clearTimeout(this.timer);
    this.handshake.reject(error);
    for (const waiter of this.readyWaiters.splice(0)) waiter.reject(error);
    const job = this.active;
    this.active = undefined;
    if (job && !job.done) {
      job.done = true;
      job.finished.reject(error);
    }
  }
}

function finish(job: Job, result: SearchResult): SearchResult {
  job.done = true;
  return result;
}
