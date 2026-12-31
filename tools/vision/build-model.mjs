// Builds packages/vision/src/model-data.ts: shape descriptors of chess pieces from many piece sets and fonts, used to recognise
// pieces in screenshots. Only numbers derived from the silhouettes are stored; no artwork is copied into the repository.
//
//   node tools/vision/build-model.mjs [dir-with-extra-sets]
//
// Sources: the open piece sets of Lichess (downloaded into tools/vision/.cache, git-ignored), CheZZ's own sets (dumped with
// `PIECES_DUMP=<dir> pnpm exec vitest run --project @chezz/pieces`, pass <dir>), and the chess glyphs of DejaVu Sans and FreeSerif.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Resvg } from '@resvg/resvg-js';
import { mirrored, shapeDescriptor, shapeDistance } from '../../packages/vision/src/shape.ts';
import { CELL, readCell, sampleCell, thumbnail } from '../../packages/vision/src/cells.ts';

const here = dirname(fileURLToPath(import.meta.url));
const cache = join(here, '.cache');
const LILA = [
  'cburnett',
  'merida',
  'chessnut',
  'companion',
  'kosal',
  'fresca',
  'mpchess',
  'alpha',
  'pirouetti',
  'leipzig',
  'maestro',
  'tatiana',
];
const ROLES = { K: 'k', Q: 'q', R: 'r', B: 'b', N: 'n', P: 'p' };
const SIZE = 96;

async function fetchSet(set) {
  const dir = join(cache, set);
  mkdirSync(dir, { recursive: true });
  for (const color of ['w', 'b']) {
    for (const letter of Object.keys(ROLES)) {
      const file = join(dir, `${color}${letter}.svg`);
      if (existsSync(file)) continue;
      const url = `https://raw.githubusercontent.com/lichess-org/lila/master/public/piece/${set}/${color}${letter}.svg`;
      const response = await fetch(url);
      if (!response.ok) throw new Error(`${url}: ${response.status}`);
      writeFileSync(file, await response.text());
    }
  }
  return dir;
}

function fillHoles(mask) {
  const outside = new Uint8Array(SIZE * SIZE);
  const stack = [];
  const push = (x, y) => {
    const i = y * SIZE + x;
    if (!mask[i] && !outside[i]) {
      outside[i] = 1;
      stack.push(i);
    }
  };
  for (let k = 0; k < SIZE; k++) {
    push(k, 0);
    push(k, SIZE - 1);
    push(0, k);
    push(SIZE - 1, k);
  }
  while (stack.length) {
    const i = stack.pop();
    const x = i % SIZE;
    const y = (i - x) / SIZE;
    if (x > 0) push(x - 1, y);
    if (x < SIZE - 1) push(x + 1, y);
    if (y > 0) push(x, y - 1);
    if (y < SIZE - 1) push(x, y + 1);
  }
  return mask.map((v, i) => (v || !outside[i] ? 1 : 0));
}

function morph(mask, grow) {
  const out = new Uint8Array(mask.length);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      let any = 0;
      let all = 1;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx;
          const yy = y + dy;
          const v = xx >= 0 && yy >= 0 && xx < SIZE && yy < SIZE ? mask[yy * SIZE + xx] : 0;
          any |= v;
          all &= v;
        }
      }
      out[y * SIZE + x] = grow ? any : all;
    }
  }
  return out;
}

function maskOf(svg, options = {}) {
  const { pixels } = new Resvg(svg, { fitTo: { mode: 'width', value: SIZE }, ...options }).render();
  const mask = new Uint8Array(SIZE * SIZE);
  for (let i = 0; i < mask.length; i++) mask[i] = (pixels[i * 4 + 3] ?? 0) > 60 ? 1 : 0;
  return fillHoles(mask);
}

const samples = [];
// `plainOnly` skips the thickened and thinned copies. CheZZ's Classic knight needs it: its thinned copy lies closer to the
// bishops of other sets (a tall, narrow shape) than to any knight, and boards in the "green" fixture then read c8 as a knight.
function add(role, mask, plainOnly = false, size = SIZE, apart = 0.15) {
  for (const variant of plainOnly ? [mask] : [mask, morph(mask, true), morph(mask, false)]) {
    const d = shapeDescriptor(variant, size, size);
    if (!d) continue;
    for (const candidate of [d, mirrored(d)]) {
      if (samples.some((s) => s.role === role && shapeDistance(s.descriptor, candidate) < apart))
        continue;
      samples.push({ role, descriptor: candidate });
    }
  }
}

for (const set of LILA) {
  const dir = await fetchSet(set);
  for (const color of ['w', 'b'])
    for (const [letter, role] of Object.entries(ROLES))
      add(role, maskOf(readFileSync(join(dir, `${color}${letter}.svg`), 'utf8')));
}
const own = process.argv[2];
if (own) {
  for (const set of [
    'classic',
    'symmetric',
    'emblem',
    'ornate',
    'pixel',
    'sculpted',
    'eyes',
    'duck',
    'beach',
    'cactus',
    'ghost',
    'formal',
    'regal',
    'heraldic',
    'alien',
    'swim',
  ]) {
    for (const color of ['w', 'b'])
      for (const [letter, role] of Object.entries(ROLES)) {
        const file = join(own, set, `${color}${letter}.svg`);
        if (existsSync(file))
          add(
            role,
            maskOf(readFileSync(file, 'utf8')),
            (set === 'classic' && role === 'n') || set === 'duck',
          );
      }
  }
}
// CheZZ's own pieces as the recogniser extracts them from a board: a picture piece's extracted outline can differ from its
// plain silhouette, so each one is also sampled on the light and dark squares of the app's board colors.
const SQUARES = ['#eeeed2', '#769656', '#b7c4a8', '#6f8f68', '#f0d9b5', '#b58863'];
if (own) {
  for (const set of readdirSync(own))
    for (const color of ['w', 'b'])
      for (const [letter, role] of Object.entries(ROLES)) {
        const file = join(own, set, `${color}${letter}.svg`);
        if (!existsSync(file)) continue;
        const svg = readFileSync(file, 'utf8');
        // Sampled exactly as from a screenshot, at several square sizes: thin outlines extract differently at each.
        for (const side of [56, 72]) {
          const { pixels } = new Resvg(svg, { fitTo: { mode: 'width', value: side } }).render();
          for (const square of SQUARES) {
            const bg = [1, 3, 5].map((at) => parseInt(square.slice(at, at + 2), 16));
            const data = new Uint8Array(side * side * 4);
            // resvg returns premultiplied alpha.
            for (let i = 0; i < side * side; i++) {
              const rest = 1 - pixels[i * 4 + 3] / 255;
              for (let c = 0; c < 3; c++) data[i * 4 + c] = pixels[i * 4 + c] + bg[c] * rest;
            }
            const image = { width: side, height: side, data };
            const reading = readCell(sampleCell(image, { x: 0, y: 0, size: side * 8 }, 0, 0));
            if (reading.occupied) add(role, reading.mask, true, CELL, 2.5);
          }
        }
      }
}
const FONTS = [
  ['/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 'DejaVu Sans'],
  ['/usr/share/fonts/truetype/freefont/FreeSerif.ttf', 'FreeSerif'],
];
const GLYPHS = {
  k: ['♚', '♔'],
  q: ['♛', '♕'],
  r: ['♜', '♖'],
  b: ['♝', '♗'],
  n: ['♞', '♘'],
  p: ['♟', '♙'],
};
for (const [file, family] of FONTS) {
  if (!existsSync(file)) continue;
  for (const [role, glyphs] of Object.entries(GLYPHS))
    for (const glyph of glyphs)
      add(
        role,
        maskOf(
          `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}"><text x="48" y="74" font-size="80" text-anchor="middle" font-family="${family}" fill="#000">${glyph}</text></svg>`,
          {
            font: { fontFiles: [file], loadSystemFonts: false, defaultFontFamily: family },
          },
        ),
      );
}

const labels = samples.map((s) => s.role).join('');
const bytes = new Uint8Array(samples.length * samples[0].descriptor.length);
samples.forEach((s, i) => {
  s.descriptor.forEach((v, j) => {
    // The aspect value (last) is stored in 1/100 units, the cells in 1/255.
    bytes[i * s.descriptor.length + j] =
      j === s.descriptor.length - 1 ? Math.round(v * 100) : Math.round(v * 255);
  });
});
const out = join(here, '../../packages/vision/src/model-data.ts');
writeFileSync(
  out,
  `// Generated by tools/vision/build-model.mjs: do not edit. Silhouette descriptors of piece shapes (see docs/IMPORT.md).\n` +
    `/** One letter per sample: k, q, r, b, n or p. */\nexport const MODEL_LABELS = '${labels}';\n` +
    `/** The descriptors, one after the other, one byte per value (base64). */\nexport const MODEL_DATA =\n  '${Buffer.from(bytes).toString('base64')}';\n`,
);
const counts = Object.fromEntries([...'kqrbnp'].map((r) => [r, labels.split(r).length - 1]));
console.log('samples', samples.length, counts, 'bytes', bytes.length);

// Color thumbnails of the pieces that are told apart by their look rather than their outline (see templates.ts).
if (own) {
  const labels = [];
  const chunks = [];
  for (const set of readdirSync(own).sort())
    for (const color of ['w', 'b'])
      for (const letter of Object.keys(ROLES)) {
        const side = 128;
        const svg = readFileSync(join(own, set, `${color}${letter}.svg`), 'utf8');
        const { pixels } = new Resvg(svg, { fitTo: { mode: 'width', value: side } }).render();
        // Sampled over black and over white, which gives the premultiplied color and the opacity.
        const [black, white] = [0, 255].map((ground) => {
          const data = new Uint8Array(side * side * 4);
          for (let i = 0; i < side * side; i++)
            for (let c = 0; c < 3; c++)
              data[i * 4 + c] = pixels[i * 4 + c] + ground * (1 - pixels[i * 4 + 3] / 255);
          const image = { width: side, height: side, data };
          return thumbnail(sampleCell(image, { x: 0, y: 0, size: side * 8 }, 0, 0));
        });
        const bytes = Buffer.alloc(16 * 16 * 4);
        for (let i = 0; i < 16 * 16; i++) {
          let through = 0;
          for (let c = 0; c < 3; c++) {
            bytes[i * 4 + c] = Math.round(black[i * 3 + c]);
            through += (white[i * 3 + c] - black[i * 3 + c]) / 3;
          }
          bytes[i * 4 + 3] = Math.max(0, Math.min(255, Math.round(255 - through)));
        }
        labels.push(color === 'w' ? letter : letter.toLowerCase());
        chunks.push(bytes);
      }
  writeFileSync(
    new URL('../../packages/vision/src/template-data.ts', import.meta.url),
    `// Generated by tools/vision/build-model.mjs.\nexport const TEMPLATE_LABELS = '${labels.join('')}';\nexport const TEMPLATE_DATA =\n  '${Buffer.concat(chunks).toString('base64')}';\n`,
  );
}
