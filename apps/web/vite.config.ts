import { readFileSync } from 'node:fs';
import preact from '@preact/preset-vite';
import { defineConfig, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { buildDefine, isolationHeaders, manifest, dropRuntimeWasmCopy } from './vite.shared.ts';

/** The licence and the third-party notices travel with every deployment, as plain files beside the app. */
function shipNotices(): Plugin {
  const files = { 'LICENSE.txt': 'LICENSE', 'THIRD_PARTY_NOTICES.txt': 'THIRD_PARTY_NOTICES.md' };
  return {
    name: 'chezz:ship-notices',
    generateBundle() {
      for (const [fileName, source] of Object.entries(files)) {
        this.emitFile({
          type: 'asset',
          fileName,
          source: readFileSync(new URL(`../../${source}`, import.meta.url), 'utf8'),
        });
      }
    },
  };
}

export default defineConfig({
  base: process.env.CHEZZ_BASE ?? '/',
  define: buildDefine(),
  worker: { plugins: () => [dropRuntimeWasmCopy()] },
  plugins: [
    dropRuntimeWasmCopy(),
    preact(),
    shipNotices(),
    VitePWA({
      // The app decides when to apply an update (between games, never mid-move), so no auto-skipWaiting.
      registerType: 'prompt',
      injectRegister: false,
      manifest,
      includeAssets: ['favicon.svg', 'favicon.ico', 'apple-touch-icon.png'],
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2,wasm,onnx}'],
        // The opponent model (10.8 MB) and its runtime (14.8 MB) are precached, so games work offline.
        maximumFileSizeToCacheInBytes: 20 * 1024 * 1024,
        // The optional full-strength engine pack lives in its own cache and is never precached.
        globIgnores: ['engine-pack/**'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  server: { headers: isolationHeaders },
  preview: { headers: isolationHeaders },
  build: { target: 'es2023', sourcemap: true },
});
