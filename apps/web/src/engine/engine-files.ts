import type { EngineBuild } from '@chezz/engine';

const absolute = (path: string): string =>
  new URL(`${import.meta.env.BASE_URL}${path}`, document.baseURI).href;

/**
 * The engine builds that ship with the app. They are separate files next to the page, precached by the service
 * worker, so they work offline from the first launch. The single-file build replaces this module with
 * `engine-files.single.ts`, which carries the engine inside `CheZZ.html`.
 */
export function bundledBuilds(): EngineBuild[] {
  return [
    {
      kind: 'bundled',
      id: 'lite-multi',
      threaded: true,
      scriptUrl: absolute('engine/stockfish-19-lite.js'),
      wasmUrl: absolute('engine/stockfish-19-lite.wasm'),
    },
    {
      kind: 'bundled',
      id: 'lite-single',
      threaded: false,
      scriptUrl: absolute('engine/stockfish-19-lite-single.js'),
      wasmUrl: absolute('engine/stockfish-19-lite-single.wasm'),
    },
  ];
}

/** Whether this build can offer the strong engine download (the single-file build cannot: see its stub). */
export const PACKS_SUPPORTED = true;

/** The manifest of the downloadable strong-engine pack, next to its chunks (`tools/split-engine.mjs` writes both). */
export const packManifestUrl = (): string => absolute('engine-pack/engine-packs.json');

/** The small script of a full-network build; it ships with the app (precached), only its WASM is downloaded. */
export const packScriptUrl = (file: string): string => absolute(`engine/${file}`);
