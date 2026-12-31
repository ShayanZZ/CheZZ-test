// Copies the bundled lite Stockfish builds from the `stockfish` npm package into apps/web/public/engine,
// where the app serves them (and the service worker precaches them). Run automatically before dev and build.
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const web = join(dirname(fileURLToPath(import.meta.url)), '..', 'apps', 'web');
const require = createRequire(join(web, 'package.json'));
const pkgDir = dirname(require.resolve('stockfish/package.json'));
const bin = join(pkgDir, 'bin');
const out = join(web, 'public', 'engine');
mkdirSync(out, { recursive: true });

const FILES = [
  'stockfish-19-lite-single.js',
  'stockfish-19-lite-single.wasm',
  'stockfish-19-lite.js',
  'stockfish-19-lite.wasm',
  // Only the small scripts of the full-network builds: the strong engine pack downloads their WASM later, and
  // having the scripts precached lets an installed pack start offline.
  'stockfish-19.js',
  'stockfish-19-single.js',
];
for (const name of FILES) {
  const from = join(bin, name);
  const to = join(out, name);
  if (!existsSync(from))
    throw new Error(`Missing ${from}: is the stockfish package version still 19?`);
  if (!existsSync(to) || statSync(to).size !== statSync(from).size) {
    copyFileSync(from, to);
    console.log('engine:', name);
  }
}
const version = JSON.parse(readFileSync(join(pkgDir, 'package.json'), 'utf8')).version;
writeFileSync(
  join(out, 'README.txt'),
  `Stockfish ${version} (GPL-3.0-or-later), built for the web by nmrugg/stockfish.js.\nSource code and licence: https://github.com/nmrugg/stockfish.js and https://github.com/official-stockfish/Stockfish\n`,
);

// The opponent model (Maia-3) and the ONNX Runtime WebAssembly that runs it, served and precached like the engine.
const maia = join(web, 'public', 'maia');
mkdirSync(maia, { recursive: true });
const models = join(web, '..', '..', 'packages', 'engine', 'models');
const runtime = join(
  dirname(require.resolve('onnxruntime-web/wasm')),
  'ort-wasm-simd-threaded.wasm',
);
for (const [from, name] of [
  [join(models, 'maia3-5m.fp16.onnx'), 'maia3-5m.fp16.onnx'],
  [runtime, 'onnxruntime.wasm'],
  [join(models, 'LICENSE-AGPL-3.0.txt'), 'LICENSE.txt'],
]) {
  const to = join(maia, name);
  if (!existsSync(to) || statSync(to).size !== statSync(from).size) {
    copyFileSync(from, to);
    console.log('model:', name);
  }
}
writeFileSync(
  join(maia, 'README.txt'),
  'Maia-3 5M (AGPL-3.0) by the CSSLab, University of Toronto: https://github.com/CSSLab/maia3\nRun with ONNX Runtime Web (MIT): https://github.com/microsoft/onnxruntime\n',
);
