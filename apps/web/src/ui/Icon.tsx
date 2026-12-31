/** Stroke icons on a 20 × 20 grid, drawn in the current text color. Decorative: the control carries the label. */
const PATHS = {
  plus: ['M10 4.2v11.6M4.2 10h11.6'],
  undo: ['M8 3.5 4 7.5l4 4', 'M4 7.5h7.5a4.5 4.5 0 1 1 0 9H8'],
  flip: ['M3.5 7H14l-2.8-2.8', 'M16.5 13H6l2.8 2.8'],
  flag: ['M5.5 3v14', 'M5.5 4h9l-2.6 3 2.6 3h-9'],
  draw: ['M4.5 7.5h11M4.5 12.5h11'],
  first: ['M11.5 4.5 6 10l5.5 5.5', 'M16 4.5 10.5 10l5.5 5.5'],
  prev: ['M12.5 4.5 7 10l5.5 5.5'],
  next: ['M7.5 4.5 13 10l-5.5 5.5'],
  last: ['M8.5 4.5 14 10l-5.5 5.5', 'M4 4.5 9.5 10 4 15.5'],
  upload: ['M10 11.5v-9', 'M6.5 6 10 2.5 13.5 6', 'M4 15.5h12'],
  download: ['M10 3v9', 'M6.5 8.5 10 12l3.5-3.5', 'M4 15.5h12'],
  chart: ['M4.5 16V9.5', 'M10 16V4', 'M15.5 16v-5'],
  board: ['M3.5 3.5h13v13h-13z', 'M3.5 10h13', 'M10 3.5v13'],
  sliders: [
    'M4 6h6.5M15 6h1',
    'M4 14h1M9.5 14H16',
    'M12.7 6m-2 0a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
    'M7.3 14m-2 0a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
  ],
  close: ['M5 5l10 10M15 5 5 15'],
  trash: ['M4 6h12', 'M8 6V4h4v2', 'M5.8 6l.8 10h6.8l.8-10'],
  up: ['M10 16V4.5', 'M5 9.5l5-5 5 5'],
  line: ['M3.5 10h13', 'M12 5.5l4.5 4.5-4.5 4.5'],
  copy: ['M7.5 7.5h8v8h-8z', 'M12.5 7.5v-3h-8v8h3'],
  folder: ['M3.5 6h4.8l1.6 2H16.5v7.5h-13z'],
  pulse: ['M3 10h3.5l2-5 3 10 2-5H17'],
  check: ['M4.5 10.5 8 14l7.5-8'],
  play: ['M7 4.8v10.4l8.4-5.2z'],
  pause: ['M7 4.5v11', 'M13 4.5v11'],
  bullet: ['M3 7.5h5M2 10h6M3 12.5h5', 'M13.5 10m-3.5 0a3.5 3.5 0 1 0 7 0 3.5 3.5 0 1 0-7 0'],
  bolt: ['M11 2.8 5.5 11h4.2l-.9 6.2L14.5 9h-4.2z'],
  palette: ['M10 3c3 3.6 5 6.2 5 8.6a5 5 0 0 1-10 0C5 9.2 7 6.6 10 3z'],
  book: [
    'M10 6C8.2 4.6 5.6 4.4 3 5v10c2.6-.6 5.2-.4 7 1 1.8-1.4 4.4-1.6 7-1V5c-2.6-.6-5.2-.4-7 1z',
    'M10 6v10',
  ],
  thumbUp: [
    'M3.5 9h3v7.5h-3z',
    'M6.5 9.5 10 3.5c1.2 0 2 1 1.7 2.2L11.2 8H15c1 0 1.7.9 1.5 1.9l-1.2 5.3c-.2.8-.9 1.3-1.7 1.3H6.5',
  ],
  library: ['M4 4.5h3v11H4z', 'M8.5 4.5h3v11h-3z', 'M13.3 5.3l2.8-.8 2.6 10-2.8.8z'],
  search: ['M8.8 14.2a5.4 5.4 0 1 0 0-10.8 5.4 5.4 0 0 0 0 10.8z', 'M12.8 12.8l3.7 3.7'],
  timer: ['M10 17a6 6 0 1 0 0-12 6 6 0 0 0 0 12z', 'M10 8v3.6l2.2 1.3', 'M8 2.8h4'],
} as const;

export type IconName = keyof typeof PATHS | 'sound';

export function Icon({ name }: { name: IconName }) {
  if (name === 'sound') {
    return (
      <svg class="icon" viewBox="0 0 20 20" aria-hidden="true">
        <path d="M3 8v4h3l4 3V5L6 8H3z" />
        <path class="wave" d="M13 7a4 4 0 0 1 0 6M15 5a7 7 0 0 1 0 10" />
      </svg>
    );
  }
  return (
    <svg class="icon" viewBox="0 0 20 20" aria-hidden="true">
      {PATHS[name].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}
