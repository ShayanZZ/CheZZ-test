import type { EngineBuild } from '@chezz/engine';
// Both files are embedded in the page by the single-file build (`?raw` = text, `?gzip` = base64 of the gzipped file).
import script from '../../public/engine/stockfish-19-lite-single.js?raw';
import wasm from '../../public/engine/stockfish-19-lite-single.wasm?gzip';

/** Not a real address: the shim below answers requests for it. It only has to survive in the worker URL fragment. */
const WASM_URL = 'chezz-wasm:stockfish-19-lite-single';

/**
 * A page opened from disk has an opaque origin, and a worker started from it cannot fetch a `blob:` URL made by the
 * page ("Failed to fetch"). So the engine file travels inside the worker's own script: this prelude decodes it and
 * answers the engine's request for its `.wasm` file from memory, unpacking it on the way. Every other request goes to the real `fetch`.
 */
const prelude = `(() => {
  const binary = atob(${JSON.stringify(wasm)});
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < bytes.length; i += 1) bytes[i] = binary.charCodeAt(i);
  const realFetch = self.fetch.bind(self);
  self.fetch = (input, init) =>
    String(input).startsWith('chezz-wasm:')
      ? Promise.resolve(new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')), {\n          headers: { 'Content-Type': 'application/wasm' },\n        }))
      : realFetch(input, init);
})();
`;

let builds: EngineBuild[] | undefined;

/**
 * Single-file build: the engine travels inside the page and starts from a `blob:` script, so it works when the file
 * is opened from disk. Such a page is not cross-origin isolated, so only the single-thread build exists.
 */
export function bundledBuilds(): EngineBuild[] {
  builds ??= [
    {
      kind: 'bundled',
      id: 'lite-single',
      threaded: false,
      scriptUrl: URL.createObjectURL(new Blob([prelude, script], { type: 'text/javascript' })),
      wasmUrl: WASM_URL,
    },
  ];
  return builds;
}

/** A page opened from disk cannot download or cache the strong engine, so the single-file build does not offer it. */
export const PACKS_SUPPORTED = false;
export const packManifestUrl = (): string => '';
export const packScriptUrl = (file: string): string => file;
