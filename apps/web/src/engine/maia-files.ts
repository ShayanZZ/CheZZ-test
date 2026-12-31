import MaiaWorker from './maia.worker?worker';

/** The model and its runtime are separate files next to the page, precached for offline play. */
async function bytes(path: string): Promise<ArrayBuffer> {
  const response = await fetch(new URL(`${import.meta.env.BASE_URL}${path}`, document.baseURI));
  if (!response.ok) throw new Error(`Could not load ${path} (HTTP ${response.status}).`);
  return response.arrayBuffer();
}

export const createMaiaWorker = (): Worker => new MaiaWorker();

export async function loadMaiaFiles(): Promise<{ model: ArrayBuffer; runtime: ArrayBuffer }> {
  const [model, runtime] = await Promise.all([
    bytes('maia/maia3-5m.fp16.onnx'),
    bytes('maia/onnxruntime.wasm'),
  ]);
  return { model, runtime };
}
