import type { TransportHandlers, UciTransport } from '../transport';

const HANDSHAKE = [
  'id name FakeFish 1',
  'id author Tests',
  'option name Hash type spin default 16 min 1 max 1024',
  'option name Threads type spin default 1 min 1 max 4',
  'option name MultiPV type spin default 1 min 1 max 256',
  'option name UCI_LimitStrength type check default false',
  'option name UCI_Elo type spin default 1320 min 1320 max 3190',
  'option name UCI_ShowWDL type check default false',
  'option name Clear Hash type button',
  'uciok',
];

/** A scripted stand-in for an engine: answers the handshake and `isready`; tests emit search output themselves. */
export class FakeTransport implements UciTransport {
  readonly sent: string[] = [];
  terminated = false;
  private handlers: TransportHandlers | undefined;

  constructor(private readonly answerUci = true) {}

  connect(handlers: TransportHandlers): void {
    this.handlers = handlers;
  }

  send(command: string): void {
    this.sent.push(command);
    queueMicrotask(() => {
      if (command === 'uci' && this.answerUci)
        HANDSHAKE.forEach((line) => {
          this.emit(line);
        });
      if (command === 'isready') this.emit('readyok');
    });
  }

  emit(line: string): void {
    this.handlers?.onLine(line);
  }

  crash(message: string): void {
    this.handlers?.onError(new Error(message));
  }

  terminate(): void {
    this.terminated = true;
  }

  /** Commands sent that start with `prefix`. */
  commands(prefix: string): string[] {
    return this.sent.filter((c) => c.startsWith(prefix));
  }
}
