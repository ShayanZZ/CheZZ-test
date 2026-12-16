import { spawn } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { createRequire } from 'node:module';
import { createInterface } from 'node:readline';
import type { TransportHandlers, UciTransport } from '../src/transport';

const require = createRequire(import.meta.url);
const { findEngine } = require('stockfish') as { findEngine: (flavour: string) => string };

/**
 * Runs the real stockfish.js engine as a child Node process (the setup its README recommends), so every engine
 * is isolated like a browser worker. Used by tests only; it is not part of the shipped package.
 */
export class NodeStockfishTransport implements UciTransport {
  private child: ChildProcess | undefined;

  constructor(
    private readonly flavour: 'lite-single' | 'lite' | 'single' | 'full' | 'asm' = 'lite-single',
  ) {}

  connect({ onLine, onError }: TransportHandlers): void {
    const child = spawn(process.execPath, [findEngine(this.flavour)], {
      stdio: ['pipe', 'pipe', 'inherit'],
    });
    child.on('error', onError);
    createInterface({ input: child.stdout }).on('line', onLine);
    this.child = child;
  }

  send(command: string): void {
    this.child?.stdin?.write(`${command}\n`);
  }

  terminate(): void {
    this.child?.kill();
    this.child = undefined;
  }
}
