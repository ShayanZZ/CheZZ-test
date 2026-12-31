import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import preact from '@preact/preset-vite';
import { defineConfig, type Plugin } from 'vite';
import { buildDefine, dropRuntimeWasmCopy } from './vite.shared.ts';
import { viteSingleFile } from 'vite-plugin-singlefile';

const favicon = readFileSync(new URL('./public/favicon.svg', import.meta.url)).toString('base64');

/** The single-file build must not reference any sibling file, so the icon links become one data URI. */
function inlineFavicon(): Plugin {
  return {
    name: 'chezz:inline-favicon',
    transformIndexHtml: {
      order: 'post',
      handler: (html) =>
        html
          .replace(/<link rel="(?:icon|apple-touch-icon)"[^>]*>\s*/g, '')
          .replace(
            '</head>',
            `<link rel="icon" href="data:image/svg+xml;base64,${favicon}" /></head>`,
          ),
    },
  };
}

/**
 * `import x from './file?base64'` embeds any file as a base64 string (Vite's `?inline` does not cover `.wasm`);
 * `?gzip` compresses it first, for the large model files.
 */
function embedBase64(): Plugin {
  const prefix = '\0embed:';
  return {
    name: 'chezz:embed-base64',
    enforce: 'pre',
    async resolveId(source, importer) {
      const [path = '', query] = source.split('?');
      if (query !== 'base64' && query !== 'gzip') return null;
      const resolved = await this.resolve(path, importer, { skipSelf: true });
      return resolved ? `${prefix}${query}:${resolved.id}` : null;
    },
    load(id) {
      if (!id.startsWith(prefix)) return null;
      const rest = id.slice(prefix.length);
      const mode = rest.slice(0, rest.indexOf(':'));
      const file = rest.slice(mode.length + 1);
      this.addWatchFile(file);
      const content = readFileSync(file);
      const data = mode === 'gzip' ? gzipSync(content, { level: 9 }) : content;
      return `export default ${JSON.stringify(data.toString('base64'))};`;
    },
  };
}

// Offline-capable single HTML file: everything inlined (the lite single-thread Stockfish included), no service
// worker, no multithreading.
export default defineConfig({
  base: './',
  publicDir: false,
  define: buildDefine(),
  worker: { plugins: () => [dropRuntimeWasmCopy()] },
  plugins: [dropRuntimeWasmCopy(), embedBase64(), preact(), viteSingleFile(), inlineFavicon()],
  resolve: {
    alias: [
      {
        find: /^\.\/maia-files$/,
        replacement: fileURLToPath(new URL('./src/engine/maia-files.single.ts', import.meta.url)),
      },
      {
        find: 'virtual:pwa-register',
        replacement: fileURLToPath(new URL('./src/pwa/register.stub.ts', import.meta.url)),
      },
      // The engine travels inside the page: swap the module that points at separate engine files, whichever way it is
      // imported (from the engine folder or from elsewhere).
      {
        find: /^(?:\.{1,2}\/)+(?:engine\/)?engine-files$/,
        replacement: fileURLToPath(new URL('./src/engine/engine-files.single.ts', import.meta.url)),
      },
    ],
  },
  build: { outDir: 'dist-single', target: 'es2023', cssCodeSplit: false },
});
