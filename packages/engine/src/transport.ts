/**
 * The only thing the rest of the package knows about how an engine is run: send it a UCI line, receive lines.
 * Implementations: `WorkerTransport` (browser Web Worker, below) and, in tests, a Node adapter and fakes.
 */
export interface UciTransport {
  /** Called once, before the first `send`. */
  connect(handlers: TransportHandlers): void;
  send(command: string): void;
  /** Stop the engine and release its resources. Must be safe to call twice. */
  terminate(): void;
}

export interface TransportHandlers {
  onLine: (line: string) => void;
  /** A fatal problem (the worker failed to load, crashed, ...). The engine cannot be used afterwards. */
  onError: (error: Error) => void;
}

export interface WorkerTransportOptions {
  /** URL of a stockfish.js engine script (`stockfish-19-lite-single.js` and friends). */
  scriptUrl: string;
  /**
   * URL of the matching `.wasm` file. stockfish.js reads it from the URL fragment of the script; without it,
   * it looks for the script's own name with `.wasm`. A `blob:` URL works, which is how downloaded packs are used.
   */
  wasmUrl?: string;
  /** Replace for tests or non-browser hosts. Defaults to `new Worker(url)`. */
  createWorker?: (url: string) => Worker;
}

/** Runs a stockfish.js engine in a dedicated Web Worker; UCI lines travel as plain strings via `postMessage`. */
export class WorkerTransport implements UciTransport {
  private worker: Worker | undefined;
  /** The `blob:` bootstrap script of a downloaded pack, revoked together with the worker. */
  private bootstrapUrl: string | undefined;

  constructor(private readonly options: WorkerTransportOptions) {}

  connect({ onLine, onError }: TransportHandlers): void {
    const { scriptUrl, wasmUrl, createWorker } = this.options;
    const base = scriptUrl.split('#')[0] ?? scriptUrl;
    let worker: Worker;
    try {
      const url = !wasmUrl
        ? base
        : wasmUrl.startsWith('blob:')
          ? this.bootstrap(base, wasmUrl)
          : `${base}#${encodeURIComponent(wasmUrl)}`;
      worker = createWorker ? createWorker(url) : new Worker(url);
    } catch (cause) {
      onError(cause instanceof Error ? cause : new Error(String(cause)));
      return;
    }
    worker.onmessage = (event: MessageEvent<unknown>) => {
      // Besides lines, the engine may post progress objects; only strings are UCI output.
      if (typeof event.data === 'string') onLine(event.data);
    };
    worker.onerror = (event: ErrorEvent) => {
      onError(new Error(event.message || 'The engine worker failed to start.'));
    };
    worker.onmessageerror = () => {
      onError(new Error('The engine worker sent a message that could not be read.'));
    };
    this.worker = worker;
  }

  /**
   * The engine script reads where its WASM is from the URL fragment of the worker's own address. A page that a service
   * worker controls gets the script back from the cache with the fragment dropped (the worker's address is the cached
   * response's), so the engine looked for a WASM file next to its script, found none, and a downloaded pack never
   * started. A `blob:` script is never handled by a service worker, so its fragment always arrives: the worker starts
   * from this one-line script, which loads the real engine script and leaves the fragment where the engine reads it.
   */
  private bootstrap(scriptUrl: string, wasmUrl: string): string {
    const here = (globalThis as { location?: { href: string } }).location?.href;
    const absolute = here ? new URL(scriptUrl, here).href : scriptUrl;
    const source = `importScripts(${JSON.stringify(absolute)});`;
    this.bootstrapUrl = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
    return `${this.bootstrapUrl}#${encodeURIComponent(wasmUrl)}`;
  }

  send(command: string): void {
    this.worker?.postMessage(command);
  }

  terminate(): void {
    this.worker?.terminate();
    this.worker = undefined;
    if (this.bootstrapUrl) URL.revokeObjectURL(this.bootstrapUrl);
    this.bootstrapUrl = undefined;
  }
}
