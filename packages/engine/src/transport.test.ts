import { describe, expect, it } from 'vitest';
import { WorkerTransport } from './transport';

/** Records the address the transport asks for instead of starting a real worker. */
function connect(options: ConstructorParameters<typeof WorkerTransport>[0]) {
  const urls: string[] = [];
  const transport = new WorkerTransport({
    ...options,
    createWorker: (url) => {
      urls.push(url);
      return { terminate: () => undefined } as unknown as Worker;
    },
  });
  transport.connect({ onLine: () => undefined, onError: () => undefined });
  return { transport, urls };
}

describe('WorkerTransport addresses', () => {
  it('starts a bundled engine from its script with the WASM address in the fragment', () => {
    const { urls } = connect({
      scriptUrl: 'https://app.example/engine/stockfish-19-lite.js',
      wasmUrl: 'https://app.example/engine/stockfish-19-lite.wasm',
    });
    expect(urls).toEqual([
      'https://app.example/engine/stockfish-19-lite.js#https%3A%2F%2Fapp.example%2Fengine%2Fstockfish-19-lite.wasm',
    ]);
  });

  it('starts a downloaded pack from a blob bootstrap that carries the WASM address', async () => {
    const wasm = 'blob:https://app.example/1234-5678';
    const { transport, urls } = connect({
      scriptUrl: 'https://app.example/engine/stockfish-19.js',
      wasmUrl: wasm,
    });
    const [url] = urls;
    expect(url?.startsWith('blob:')).toBe(true);
    const [script, fragment] = (url ?? '').split('#');
    expect(decodeURIComponent(fragment ?? '')).toBe(wasm);
    // The bootstrap does nothing but load the real engine script.
    const source = await (await fetch(script ?? '')).text();
    expect(source).toBe('importScripts("https://app.example/engine/stockfish-19.js");');
    transport.terminate();
  });

  it('starts an engine without a WASM address from its script alone', () => {
    const { urls } = connect({ scriptUrl: 'https://app.example/engine/stockfish-19-asm.js#old' });
    expect(urls).toEqual(['https://app.example/engine/stockfish-19-asm.js']);
  });
});
