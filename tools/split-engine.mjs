// Prepares the strong-engine packs for hosting: splits each full-network WASM into chunks of at most 20 MiB
// (Cloudflare Pages rejects larger files), hashes every chunk, copies the small engine scripts, and writes the
// manifest entries that `@chezz/engine` (`PackLoader`) reads.
//
//   node tools/split-engine.mjs <outDir> [--base <url prefix>] [--chunk-mib 16]
//
// Input: the `stockfish` npm package installed for packages/engine. URLs in the manifest are relative to the
// manifest file unless `--base` is given, so the folder can be hosted under any path. Set CHEZZ_ENGINE_PACKS=0 to
// skip the step (builds for hosts that cannot take about 200 MB of extra files).
//
// The WASM chunks carry a short content hash in their names (`stockfish-19.3f9a1c2b7d.wasm.001`). The hosts cache
// them for a year as immutable, so a new engine release must never reuse a name: a browser holding the old bytes
// would fail the checksum on every retry. `engine-packs.json` has a fixed name and is served `no-cache`. The small
// scripts keep their names: the app loads them from `engine/` (precached by the service worker), not from here.
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

if (process.env.CHEZZ_ENGINE_PACKS === '0') {
  console.log('CHEZZ_ENGINE_PACKS=0: strong engine packs are not built.');
  process.exit(0);
}

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const at = args.indexOf(name);
  return at >= 0 ? args[at + 1] : fallback;
};
const outDir = args.find((a, i) => !a.startsWith('--') && !args[i - 1]?.startsWith('--'));
if (!outDir) {
  console.error(
    'usage: node tools/split-engine.mjs <outDir> [--base <url prefix>] [--chunk-mib 16]',
  );
  process.exit(1);
}
const base = flag('--base', '').replace(/\/$/, '');
const at = (name) => (base ? `${base}/${name}` : name);
const chunkBytes = Math.min(20, Number(flag('--chunk-mib', '16'))) * 1024 * 1024;

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(join(root, 'packages', 'engine', 'package.json'));
const pkgDir = dirname(require.resolve('stockfish/package.json'));
const { buildVersion, version } = require(join(pkgDir, 'package.json'));
mkdirSync(outDir, { recursive: true });

const short = (bytes) => createHash('sha256').update(bytes).digest('hex').slice(0, 10);

const FLAVOURS = [
  { id: 'full-single', file: `stockfish-${buildVersion}-single`, threaded: false },
  { id: 'full-multi', file: `stockfish-${buildVersion}`, threaded: true },
];

const builds = FLAVOURS.map(({ id, file, threaded }) => {
  const script = `${file}.js`;
  copyFileSync(join(pkgDir, 'bin', script), join(outDir, script));
  const wasm = readFileSync(join(pkgDir, 'bin', `${file}.wasm`));
  const wasmId = short(wasm);
  const chunks = [];
  for (let offset = 0, n = 1; offset < wasm.length; offset += chunkBytes, n++) {
    const part = wasm.subarray(offset, Math.min(offset + chunkBytes, wasm.length));
    const name = `${file}.${wasmId}.wasm.${String(n).padStart(3, '0')}`;
    writeFileSync(join(outDir, name), part);
    chunks.push({
      url: at(name),
      bytes: part.length,
      sha256: createHash('sha256').update(part).digest('hex'),
    });
  }
  console.log(`${id}: ${(wasm.length / 1048576).toFixed(1)} MiB in ${chunks.length} chunks`);
  return {
    kind: 'pack',
    id,
    threaded,
    scriptUrl: at(basename(script)),
    wasm: { bytes: wasm.length, chunks },
  };
});

writeFileSync(
  join(outDir, 'engine-packs.json'),
  `${JSON.stringify({ engineVersion: version, builds }, null, 2)}\n`,
);
console.log('wrote', join(outDir, 'engine-packs.json'));
