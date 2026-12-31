import { loadPictures } from '@chezz/pieces';
import { pieceMarkup, pieceSetById, type PieceColors, type PieceRole } from '@chezz/pieces';
import { Resvg } from '@resvg/resvg-js';
import { describe, expect, it } from 'vitest';
import { detectPosition, fenPlacement } from '../src/index';

await loadPictures();

const WHITE: PieceColors = { fill: '#f4efe3', stroke: '#1a1d1b' };
const BLACK: PieceColors = { fill: '#3a3f3c', stroke: '#e9e3d2' };
const ROLE_OF: Record<string, PieceRole> = {
  k: 'king',
  q: 'queen',
  r: 'rook',
  b: 'bishop',
  n: 'knight',
  p: 'pawn',
};

/** Draws a placement on a plain two-color board, the way a screenshot of the app would show it. */
function render(setId: string, placement: string, cell = 72) {
  const set = pieceSetById(setId);
  const parts: string[] = [];
  placement.split('/').forEach((rank, y) => {
    let x = 0;
    for (const char of rank) {
      if (/\d/.test(char)) {
        x += Number(char);
        continue;
      }
      const role = ROLE_OF[char.toLowerCase()];
      if (role) {
        const colors = char === char.toLowerCase() ? BLACK : WHITE;
        parts.push(
          `<g transform="translate(${x * cell} ${y * cell}) scale(${cell / 100})">${pieceMarkup(set, set.pieces[role], colors)}</g>`,
        );
      }
      x++;
    }
  });
  const squares: string[] = [];
  for (let y = 0; y < 8; y++)
    for (let x = 0; x < 8; x++)
      squares.push(
        `<rect x="${x * cell}" y="${y * cell}" width="${cell}" height="${cell}" fill="${(x + y) % 2 === 0 ? '#eeeed2' : '#769656'}"/>`,
      );
  const size = cell * 8;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">${squares.join('')}${parts.join('')}</svg>`;
  const image = new Resvg(svg).render();
  const { pixels } = image;
  return { width: image.width, height: image.height, data: pixels };
}

// A middlegame with every kind of piece twice or more, so the shapes of both sides are tested on both square colors.
const PLACEMENTS = [
  'r1bqk2r/pp1nbppp/2p1pn2/3p4/2PP4/2N1PN2/PP2BPPP/R1BQK2R',
  '2kr3r/ppp2ppp/2n1bn2/4p3/4P3/2NB1N2/PPP2PPP/R2QR1K1',
];

describe('the app’s own piece sets', () => {
  for (const setId of [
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
    for (const placement of PLACEMENTS) {
      it(`reads ${setId}: ${placement}`, () => {
        const detection = detectPosition(render(setId, placement));
        expect(detection).toBeDefined();
        if (!detection) return;
        expect(fenPlacement(detection, false)).toBe(placement);
      });
    }
  }
});
