// Builds every brand asset from the knight silhouette in assets/brand/knight.svg.
//
//   pnpm icons                      write icons into apps/web and assets/brand
//   pnpm icons -- --preview a.png   also render a review sheet (not committed)
//
// The mark is two knights: a large one at the bottom left and a small one at the top right.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Resvg } from '@resvg/resvg-js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const dir = {
  brand: join(root, 'assets/brand'),
  pub: join(root, 'apps/web/public'),
  src: join(root, 'apps/web/src/assets'),
};
for (const d of Object.values(dir)) mkdirSync(d, { recursive: true });

const source = readFileSync(join(dir.brand, 'knight.svg'), 'utf8');
const V = Number(/viewBox="0 0 ([\d.]+) /.exec(source)?.[1]);
const glyph = /<svg[^>]*>([\s\S]*)<\/svg>/
  .exec(source)?.[1]
  ?.replace(/<!--[\s\S]*?-->/g, '')
  .trim();
if (!V || !glyph) throw new Error('assets/brand/knight.svg needs a viewBox and drawing content');

const COLORS = { bg: '#122019', knight: '#d4a94e' };
const STROKE = 'stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"';
/**
 * pad: margin between the knights and the icon edge · smallRatio: small / large knight height ·
 * gap: clear space between the two silhouettes, as a share of the large knight's height ·
 * angle: direction (degrees above horizontal) from which the small knight slides in towards the large one.
 */
const LAYOUT = { pad: 0.12, smallRatio: 0.55, gap: 0.13, angle: 45 };

const render = (svg, width) => new Resvg(svg, { fitTo: { mode: 'width', value: width } }).render();

/** Ink bounds of the glyph (including its stroke) in glyph units, measured from pixels. */
function measureGlyph() {
  const scale = 20;
  const img = render(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${V} ${V}"><g fill="#000" stroke="#000" ${STROKE}>${glyph}</g></svg>`,
    V * scale,
  );
  const { width, height, pixels } = img;
  let x0 = width,
    y0 = height,
    x1 = -1,
    y1 = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if ((pixels[(y * width + x) * 4 + 3] ?? 0) > 8) {
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      }
    }
  }
  return { x: x0 / scale, y: y0 / scale, w: (x1 - x0 + 1) / scale, h: (y1 - y0 + 1) / scale };
}
const GLYPH = measureGlyph();
/** Mask ids must be unique within one document. */
const scoped = (prefix) => glyph.replace(/(id="|url\(#)holes/g, `$1${prefix}holes`);

/** Outline pixels of the glyph silhouette, in glyph units (used to measure the gap between the knights). */
function outline() {
  const res = 8;
  const px = Math.round(V * res);
  const img = render(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${V} ${V}"><g fill="#000" stroke="#000" ${STROKE}>${glyph}</g></svg>`,
    px,
  );
  const { pixels } = img; // the getter copies the buffer on every access, so read it once
  const ink = (x, y) =>
    x >= 0 && y >= 0 && x < px && y < px && (pixels[(y * px + x) * 4 + 3] ?? 0) > 128;
  const pts = [];
  for (let y = 0; y < px; y++) {
    for (let x = 0; x < px; x++) {
      if (ink(x, y) && !(ink(x - 1, y) && ink(x + 1, y) && ink(x, y - 1) && ink(x, y + 1))) {
        pts.push((x + 0.5) / res, (y + 0.5) / res);
      }
    }
  }
  return Float32Array.from(pts);
}
const OUTLINE = outline();

/** Smallest distance between the large knight (at the origin) and the small one (scaled by r, at ox/oy). */
function silhouetteDistance(r, ox, oy) {
  let best = Infinity;
  for (let j = 0; j < OUTLINE.length; j += 2) {
    const sx = ox + OUTLINE[j] * r;
    const sy = oy + OUTLINE[j + 1] * r;
    for (let i = 0; i < OUTLINE.length; i += 2) {
      const d = (OUTLINE[i] - sx) ** 2 + (OUTLINE[i + 1] - sy) ** 2;
      if (d < best) best = d;
    }
  }
  return Math.sqrt(best);
}

/**
 * Places the small knight against the large one: it starts in the free top-right corner and slides towards
 * the large knight until the silhouettes are exactly `gap` apart. Coordinates are glyph units, large knight at 0/0.
 */
function compose() {
  const r = LAYOUT.smallRatio;
  const target = LAYOUT.gap * GLYPH.h;
  const a = (LAYOUT.angle * Math.PI) / 180;
  const dx = -Math.cos(a);
  const dy = Math.sin(a);
  const x0 = GLYPH.x + GLYPH.w - GLYPH.x * r;
  const y0 = GLYPH.y - (GLYPH.y + GLYPH.h) * r;
  const dist = (t) => silhouetteDistance(r, x0 + dx * t, y0 + dy * t);
  let t = 0;
  const step = 0.5;
  while (dist(t) > target && t < 60) t += step;
  let lo = Math.max(0, t - step);
  let hi = t;
  for (let i = 0; i < 18; i++) {
    const mid = (lo + hi) / 2;
    if (dist(mid) > target) lo = mid;
    else hi = mid;
  }
  const ox = x0 + dx * hi;
  const oy = y0 + dy * hi;
  const bx0 = Math.min(GLYPH.x, ox + GLYPH.x * r);
  const by0 = Math.min(GLYPH.y, oy + GLYPH.y * r);
  const bx1 = Math.max(GLYPH.x + GLYPH.w, ox + (GLYPH.x + GLYPH.w) * r);
  const by1 = Math.max(GLYPH.y + GLYPH.h, oy + (GLYPH.y + GLYPH.h) * r);
  return { ox, oy, bx0, by0, w: bx1 - bx0, h: by1 - by0, gap: dist(hi) };
}
const COMP = compose();

/** shape: 'rounded' | 'full' | 'none' · inset: uniform scale of the artwork about the centre. */
function parts({ size, shape, inset = 1, pad = LAYOUT.pad, prefix = '' }) {
  const avail = size * (1 - 2 * pad);
  const k = Math.min(avail / COMP.w, avail / COMP.h);
  const s1 = k;
  const s2 = k * LAYOUT.smallRatio;
  const tx = (size - COMP.w * k) / 2 - COMP.bx0 * k;
  const ty = (size - COMP.h * k) / 2 - COMP.by0 * k;
  const big = { x: tx, y: ty };
  const small = { x: tx + COMP.ox * k, y: ty + COMP.oy * k };
  const c = size / 2;
  const defs = `<g id="${prefix}k">${scoped(prefix)}</g>`;
  const bg =
    shape === 'none'
      ? ''
      : `<rect width="${size}" height="${size}" rx="${shape === 'rounded' ? size * 0.22 : 0}" fill="${COLORS.bg}"/>`;
  const knight = (pos, s) =>
    `<use href="#${prefix}k" fill="${COLORS.knight}" stroke="${COLORS.knight}" ${STROKE} transform="translate(${pos.x.toFixed(2)} ${pos.y.toFixed(2)}) scale(${s.toFixed(4)})"/>`;
  const body = `${bg}<g transform="translate(${c} ${c}) scale(${inset}) translate(${-c} ${-c})">${knight(big, s1)}${knight(small, s2)}</g>`;
  return { defs, body, gapPx: COMP.gap * k };
}

function svgDoc(opts) {
  const { defs, body } = parts(opts);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${opts.size} ${opts.size}" width="${opts.size}" height="${opts.size}"><defs>${defs}</defs>${body}</svg>\n`;
}

function ico(images) {
  const head = Buffer.alloc(6);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(images.length, 4);
  let offset = 6 + 16 * images.length;
  const entries = images.map(({ size, data }) => {
    const e = Buffer.alloc(16);
    e.writeUInt8(size >= 256 ? 0 : size, 0);
    e.writeUInt8(size >= 256 ? 0 : size, 1);
    e.writeUInt16LE(1, 4);
    e.writeUInt16LE(32, 6);
    e.writeUInt32LE(data.length, 8);
    e.writeUInt32LE(offset, 12);
    offset += data.length;
    return e;
  });
  return Buffer.concat([head, ...entries, ...images.map((i) => i.data)]);
}

const write = (file, data) => {
  writeFileSync(file, data);
  console.log('wrote', file.replace(root + '/', ''));
};

const iconSvg = svgDoc({ size: 512, shape: 'rounded' });
const markSvg = svgDoc({ size: 512, shape: 'none', pad: 0 });
const squareSvg = svgDoc({ size: 512, shape: 'full', inset: 0.9 });
const maskableSvg = svgDoc({ size: 512, shape: 'full', inset: 0.74 });
const png = (svg, px) => render(svg, px).asPng();

write(join(dir.brand, 'icon.svg'), iconSvg);
write(join(dir.brand, 'logo-mark.svg'), markSvg);
write(join(dir.pub, 'favicon.svg'), iconSvg);
write(join(dir.src, 'logo-mark.svg'), markSvg);
write(join(dir.pub, 'apple-touch-icon.png'), png(squareSvg, 180));
write(join(dir.pub, 'pwa-192x192.png'), png(iconSvg, 192));
write(join(dir.pub, 'pwa-512x512.png'), png(iconSvg, 512));
write(join(dir.pub, 'pwa-maskable-512x512.png'), png(maskableSvg, 512));
write(
  join(dir.pub, 'favicon.ico'),
  ico([16, 32, 48].map((size) => ({ size, data: png(iconSvg, size) }))),
);
const g = parts({ size: 512, shape: 'rounded' });
console.log(
  `glyph ${JSON.stringify(GLYPH)} · gap between knights ${g.gapPx.toFixed(1)}px (of 512)`,
);

const previewAt = process.argv.indexOf('--preview');
if (previewAt > 0) {
  const sheet = [];
  const defs = [];
  const place = (id, opts, x, y, s) => {
    const { defs: d, body } = parts({ ...opts, prefix: `${id}_` });
    defs.push(d);
    return `<svg x="${x}" y="${y}" width="${s}" height="${s}" viewBox="0 0 ${opts.size} ${opts.size}">${body}</svg>`;
  };
  sheet.push(place('a', { size: 512, shape: 'rounded' }, 40, 40, 360));
  sheet.push(
    `<g clip-path="url(#circ)">${place('b', { size: 512, shape: 'full', inset: 0.74 }, 440, 40, 220)}</g>`,
  );
  sheet.push(place('c', { size: 512, shape: 'none', pad: 0 }, 700, 40, 220));
  sheet.push(`<rect x="940" y="0" width="340" height="360" fill="#e9e6dd"/>`);
  sheet.push(place('d', { size: 512, shape: 'rounded' }, 980, 40, 260));
  [128, 96, 64, 48, 32, 16].reduce((x, s, i) => {
    sheet.push(place(`s${i}`, { size: 512, shape: 'rounded' }, x, 440, s));
    return x + s + 28;
  }, 40);
  sheet.push(`<rect x="620" y="420" width="660" height="140" fill="#e9e6dd"/>`);
  [128, 96, 64, 48, 32, 16].reduce((x, s, i) => {
    sheet.push(place(`t${i}`, { size: 512, shape: 'rounded' }, x, 440, s));
    return x + s + 28;
  }, 640);
  const doc = `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="600" viewBox="0 0 1280 600"><defs>${defs.join('')}<clipPath id="circ"><circle cx="550" cy="150" r="110"/></clipPath></defs><rect width="1280" height="600" fill="#2a312e"/>${sheet.join('')}</svg>`;
  writeFileSync(process.argv[previewAt + 1], render(doc, 1280).asPng());
  console.log('preview', process.argv[previewAt + 1]);
}
