// Fails when a build output file exceeds the hosting limits, or when the strong-engine pack does not match its manifest
// (a missing chunk, a wrong size or checksum, or a chunk name without the content hash that makes long caching safe).
// Usage: node tools/size-guard.mjs <dir>
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const dir = process.argv[2];
if (!dir) {
  console.error('Usage: node tools/size-guard.mjs <dir>');
  process.exit(2);
}

const MiB = 1024 * 1024;
const HARD_LIMIT = 25 * MiB; // Cloudflare Pages: maximum size of a single file.
const CHUNK_TARGET = 20 * MiB; // Our own ceiling for large assets such as engine-pack chunks.

function* walk(current) {
  for (const entry of readdirSync(current, { withFileTypes: true })) {
    const path = join(current, entry.name);
    if (entry.isDirectory()) yield* walk(path);
    else yield path;
  }
}

let count = 0;
let total = 0;
let failed = false;
let largest = { name: '-', size: 0 };
for (const file of walk(dir)) {
  const size = statSync(file).size;
  const name = relative(dir, file);
  count++;
  total += size;
  if (size > largest.size) largest = { name, size };
  if (size > HARD_LIMIT) {
    console.error(`FAIL ${name}: ${(size / MiB).toFixed(1)} MiB exceeds the 25 MiB per-file limit`);
    failed = true;
  } else if (size > CHUNK_TARGET) {
    console.warn(`WARN ${name}: ${(size / MiB).toFixed(1)} MiB is above the 20 MiB chunk target`);
  }
}
// The strong-engine pack is cached for a year as immutable, so every chunk must carry a content hash in its name and match
// the manifest that the app checks it against.
const manifestPath = join(dir, 'engine-pack', 'engine-packs.json');
if (existsSync(manifestPath)) {
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  for (const build of manifest.builds) {
    for (const chunk of build.wasm.chunks) {
      const file = join(dir, 'engine-pack', chunk.url);
      if (!/\.[0-9a-f]{10}\.wasm\.\d{3}$/.test(chunk.url)) {
        console.error(`FAIL engine-pack/${chunk.url}: the name has no content hash`);
        failed = true;
      } else if (!existsSync(file)) {
        console.error(`FAIL engine-pack/${chunk.url}: listed in the manifest but missing`);
        failed = true;
      } else {
        const bytes = readFileSync(file);
        if (
          bytes.length !== chunk.bytes ||
          createHash('sha256').update(bytes).digest('hex') !== chunk.sha256
        ) {
          console.error(`FAIL engine-pack/${chunk.url}: size or SHA-256 differs from the manifest`);
          failed = true;
        }
      }
    }
  }
}
console.log(
  `${count} files, ${(total / MiB).toFixed(2)} MiB total; largest ${largest.name} (${(largest.size / MiB).toFixed(2)} MiB)`,
);
process.exit(failed ? 1 : 0);
