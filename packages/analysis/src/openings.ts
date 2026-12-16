import { OPENINGS_DATA } from './openings-data';

/** A named opening from the Lichess `chess-openings` dataset (CC0). */
export interface Opening {
  /** ECO code such as `B20`. */
  eco: string;
  /** For example `Sicilian Defense: Smith-Morra Gambit`. */
  name: string;
}

/**
 * cyrb53 string hash in base 36. The data file stores this instead of the position itself to stay small; with about
 * 3,800 entries in 2^53 values a false match is practically impossible.
 */
export function positionHash(text: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ code, 2654435761);
    h2 = Math.imul(h2 ^ code, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

let table: Map<string, Opening> | undefined;

function openings(): Map<string, Opening> {
  if (table) return table;
  table = new Map();
  for (const line of OPENINGS_DATA.split('\n')) {
    const [key, eco, name] = line.split('|');
    if (key && eco && name) table.set(key, { eco, name });
  }
  return table;
}

const keyOfFen = (fen: string): string => positionHash(fen.split(' ').slice(0, 4).join(' '));

/** The opening that ends exactly in this position (first four FEN fields decide), if it has a name. */
export function openingAt(fen: string): Opening | undefined {
  return openings().get(keyOfFen(fen));
}

/** Whether the position is a named opening position (a "book" position). */
export const isBookPosition = (fen: string): boolean => openingAt(fen) !== undefined;

/**
 * The opening a game is in: the name of the last position of the line that has one. `fens` starts with the initial
 * position and has one entry per ply. Once the game leaves the book the last name stays.
 */
export function openingOfLine(fens: readonly string[]): Opening | undefined {
  for (let i = fens.length - 1; i >= 0; i--) {
    const opening = openingAt(fens[i] ?? '');
    if (opening) return opening;
  }
  return undefined;
}
