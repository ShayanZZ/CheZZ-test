// Both files are embedded in the page by the single-file build, compressed (`?gzip` = base64 of the gzipped file).
import runtimeData from '../../public/maia/onnxruntime.wasm?gzip';
import modelData from '../../public/maia/maia3-5m.fp16.onnx?gzip';
import MaiaWorker from './maia.worker?worker&inline';

async function unpack(data: string): Promise<ArrayBuffer> {
  const binary = atob(data);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < bytes.length; i += 1) bytes[i] = binary.charCodeAt(i);
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).arrayBuffer();
}

export const createMaiaWorker = (): Worker => new MaiaWorker();

export async function loadMaiaFiles(): Promise<{ model: ArrayBuffer; runtime: ArrayBuffer }> {
  const [model, runtime] = await Promise.all([unpack(modelData), unpack(runtimeData)]);
  return { model, runtime };
}
