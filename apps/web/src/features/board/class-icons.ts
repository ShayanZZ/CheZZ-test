/** The white symbol of each move rating on a 24 × 24 disc. Own drawings, as paths so every device shows the same. */
const fill = (d: string) => `<path d="${d}" fill="#fff"/>`;
const line = (d: string, width: number) =>
  `<path d="${d}" fill="none" stroke="#fff" stroke-width="${width}" stroke-linejoin="round"/>`;
const bang = (x: number) => fill(`M${x - 1.7} 4.8h3.4l-.5 9.6h-2.4zM${x - 1.6} 16.1h3.2v3.2h-3.2z`);
const query = (x: number) =>
  line(
    `M${x - 2.7} 8.9C${x - 2.7} 7 ${x - 1.4} 6 ${x + 0.1} 6S${x + 2.7} 7 ${x + 2.7} 8.6C${x + 2.7} 11 ${x} 11.200 ${x} 14.4`,
    2.8,
  ) + fill(`M${x - 1.6} 16.1h3.2v3.2h-3.2z`);

const SYMBOLS: Readonly<Record<string, string>> = {
  brilliant: bang(8.7) + bang(15.3),
  great: bang(12),
  best: fill(
    'M12 4.600l2.2 4.900 5.300.6-4 3.600 1.100 5.300-4.600-2.700-4.600 2.700 1.100-5.300-4-3.600 5.300-.6z',
  ),
  excellent: fill(
    'M5 11h3.100v7.400H5zM9.200 11.200c1.600-1 2.800-2.800 3-5 .1-1 .8-1.300 1.500-1.100 1.200.4 1.500 1.700 1.200 3.300l-.4 2h3.300c1.200 0 1.800 1.100 1.200 2 .7.7.6 1.800-.3 2.300.5.8.2 1.800-.7 2.100.2 1-.6 1.700-1.600 1.700h-4c-1.200 0-2.200-.5-3.2-1z',
  ),
  good: line('M5.800 12.200l4.300 4.300 8.100-8.300', 3.4),
  book: fill(
    'M4.800 7c2.400-1 5-.8 6.700.6v10.600c-1.700-1.200-4.300-1.400-6.700-.6zM19.200 7c-2.400-1-5-.8-6.700.6v10.600c1.700-1.200 4.3-1.4 6.700-.6z',
  ),
  inaccuracy: query(9.2) + bang(16.8),
  mistake: query(12),
  miss: line('M7.600 7.600l8.800 8.800M16.400 7.600l-8.800 8.800', 3.4),
  blunder: query(7.7) + query(16.3),
  forced: line('M6 12h11M12.500 7.500L17 12l-4.500 4.500', 2.8),
};

export const classIcon = (kind: string): string =>
  `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="12" style="fill:var(--cls-color)"/><g transform="translate(1.68 1.68) scale(.86)">${SYMBOLS[kind] ?? ''}</g></svg>`;
