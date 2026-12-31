// Renames the single-file build output to CheZZ.html and checks that it is self-contained.
// Usage: node tools/finalize-single.mjs <dir>
import { readFileSync, readdirSync, renameSync, statSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2];
if (!dir) {
  console.error('Usage: node tools/finalize-single.mjs <dir>');
  process.exit(2);
}

const files = readdirSync(dir);
if (files.length !== 1 || files[0] !== 'index.html') {
  console.error(`Expected exactly index.html in ${dir}, found: ${files.join(', ')}`);
  process.exit(1);
}

const target = join(dir, 'CheZZ.html');
renameSync(join(dir, 'index.html'), target);

const html = readFileSync(target, 'utf8');
const external = [...html.matchAll(/\s(?:src|href)="([^"]+)"/g)]
  .map((m) => m[1])
  // `${…}` is a template in the bundled code (the 3D set’s embedded images), not a file.
  .filter((url) => !/^(data:|#|\$\{)/.test(url));
if (external.length > 0) {
  console.error(`CheZZ.html references external files: ${external.join(', ')}`);
  process.exit(1);
}
console.log(`${target}: ${(statSync(target).size / 1024).toFixed(1)} KiB, self-contained`);
