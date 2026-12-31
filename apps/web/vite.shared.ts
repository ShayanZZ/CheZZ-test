import { readFileSync } from 'node:fs';
import type { Plugin } from 'vite';
import type { ManifestOptions } from 'vite-plugin-pwa';

/** Brand colors used by the manifest and the browser UI chrome. */
export const THEME_COLOR = '#0c1512';
export const BACKGROUND_COLOR = '#0b1310';

/**
 * Cross-origin isolation enables SharedArrayBuffer, which the multi-threaded Stockfish build needs.
 * The app detects `crossOriginIsolated` at runtime and falls back to single-threaded engines.
 * Production hosts must send the same headers: see docs/DEPLOY.md.
 */
export const isolationHeaders = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
};

export const manifest: Partial<ManifestOptions> = {
  id: 'chezz',
  name: 'CheZZ',
  short_name: 'CheZZ',
  description: 'Play, analyse and review chess games, even offline.',
  start_url: './',
  scope: './',
  display: 'standalone',
  orientation: 'any',
  background_color: BACKGROUND_COLOR,
  theme_color: THEME_COLOR,
  categories: ['games'],
  icons: [
    { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
    { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
    { src: 'pwa-maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
};

/** The release number (apps/web/package.json). Shown in Settings so that it is always clear which build is running (a service worker can keep an old one alive). */
export const BUILD_LABEL = (
  JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
    version: string;
  }
).version;

export const buildDefine = (): Record<string, string> => ({
  __CHEZZ_BUILD__: JSON.stringify({
    label: BUILD_LABEL,
    date: new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC',
  }),
});

/**
 * ONNX Runtime points at its WebAssembly with `new URL(…, import.meta.url)`, which makes the bundler emit (or, in the
 * single-file build, inline) a second 15 MB copy. The app hands the runtime the bytes itself (`maia.worker.ts`), so
 * the reference is never used.
 */
export function dropRuntimeWasmCopy(): Plugin {
  return {
    name: 'chezz:drop-runtime-wasm-copy',
    enforce: 'pre',
    transform(code, id) {
      if (!/onnxruntime-web[\\/]dist[\\/]ort\.wasm\.bundle/.test(id)) return null;
      return code.replace(
        /new URL\("ort-wasm-simd-threaded\.wasm",\s*import\.meta\.url\)/g,
        'new URL("about:blank")',
      );
    },
  };
}
