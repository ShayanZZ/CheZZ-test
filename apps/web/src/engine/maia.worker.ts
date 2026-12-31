/**
 * Runs the human-move model (Maia-3) with ONNX Runtime, off the main thread. The page hands over the model and the
 * runtime's WebAssembly as bytes, so this worker is the same in the installed app and in the single-file version.
 */
import * as ort from 'onnxruntime-web/wasm';
import type { MaiaRequest, MaiaResponse } from './maia-protocol';

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<MaiaRequest>) => void) | null;
  postMessage(message: MaiaResponse, transfer?: Transferable[]): void;
};

let session: Promise<ort.InferenceSession> | undefined;
/** The runtime refuses overlapping runs on one session, so requests are answered in order. */
let queue: Promise<unknown> = Promise.resolve();

const describe = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

async function evaluate(id: number, tokens: Float32Array, elo: number): Promise<void> {
  if (!session) throw new Error('The model was not loaded.');
  const rating = (): ort.Tensor => new ort.Tensor('float32', Float32Array.of(elo), [1]);
  const output = await (
    await session
  ).run({
    tokens: new ort.Tensor('float32', tokens, [1, 64, 12]),
    elo_self: rating(),
    elo_oppo: rating(),
  });
  const policy = (output.logits_move?.data as Float32Array).slice();
  // Value head: loss, draw, win for the side to move.
  const value = [...(output.logits_value?.data as Float32Array)];
  const highest = Math.max(...value);
  const weights = value.map((v) => Math.exp(v - highest));
  const win = (weights[2] ?? 0) / weights.reduce((sum, w) => sum + w, 0);
  scope.postMessage({ type: 'result', id, policy, win }, [policy.buffer]);
}

scope.onmessage = ({ data }) => {
  if (data.type === 'init') {
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.wasmBinary = data.runtime;
    session = ort.InferenceSession.create(new Uint8Array(data.model), {
      executionProviders: ['wasm'],
      // Rewriting the graph costs seconds at load and makes every move slower for this model.
      graphOptimizationLevel: 'disabled',
    });
    session.then(
      () => {
        scope.postMessage({ type: 'ready' });
      },
      (error: unknown) => {
        scope.postMessage({ type: 'failed', message: describe(error) });
      },
    );
    return;
  }
  queue = queue
    .then(() => evaluate(data.id, data.tokens, data.elo))
    .catch((error: unknown) => {
      scope.postMessage({ type: 'failed', id: data.id, message: describe(error) });
    });
};
