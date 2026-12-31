import type { Color, Position, Square } from '@chezz/core';
import { loadPictures, pieceMarkup, pieceSetById, type PieceColors } from '@chezz/pieces';
import {
  HIT_SHARE,
  MAX_TAKEN,
  SPIN_DEG,
  glowPose,
  ringPose,
  takenPose,
} from '../board/capture-motion';
import { cellOf, fileLetter, isDark } from '../board/geometry';

import { pieceColors } from '../../storage/colors';
import { settings } from '../../storage/settings';

/** Pictures and clips show the pieces in the colors the person chose, read when each picture is drawn. */
const colorsOf = (color: Color): PieceColors => pieceColors(settings.value.colors, color);

/** `#rrggbb` as `r,g,b` for an `rgba()` with the alpha of the moment. */
const rgbOf = (hex: string): string =>
  [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)).join(',');

export interface BoardImageOptions {
  position: Position;
  lastMove?: readonly [Square, Square] | undefined;
  orientation?: Color;
  pieceSetId: string;
  light: string;
  dark: string;
  coordinates?: boolean;
  /** Draws the pieces part-way between an earlier position and `position` (0 = before the move, 1 = after it). */
  slide?: { from: Position; progress: number };
}

export interface Placed {
  color: Color;
  role: string;
  col: number;
  row: number;
  opacity: number;
}

export interface PlacedPiece {
  piece: Placed;
  moving: boolean;
  /** Set on a piece that is being taken: the unit direction, on screen, in which it is knocked away. */
  knock?: { x: number; y: number };
}

/** Where every piece is while moving from one position to the next: movers glide, captured pieces fade out. */
export function placePieces(
  from: Position,
  to: Position,
  progress: number,
  orientation: Color,
): PlacedPiece[] {
  const cell = (square: Square) => cellOf(square, orientation);
  const gone = [...from.board].filter(([square, piece]) => {
    const other = to.board.get(square);
    return other?.color !== piece.color || other.role !== piece.role;
  });
  const result: PlacedPiece[] = [];
  /** Where each moving piece came from and went to, to tell which way a taken piece was hit. */
  const moves: { origin: Square; target: Square; pawn: boolean }[] = [];
  const fresh: [Square, (typeof gone)[number][1]][] = [];
  for (const [square, piece] of to.board) {
    const before = from.board.get(square);
    if (before?.color === piece.color && before.role === piece.role) {
      result.push({ piece: { ...piece, ...cell(square), opacity: 1 }, moving: false });
    } else fresh.push([square, piece]);
  }
  const distance = (a: Square, b: Square) =>
    Math.hypot(cell(a).col - cell(b).col, cell(a).row - cell(b).row);
  for (const strict of [true, false]) {
    for (const entry of [...fresh]) {
      const [square, piece] = entry;
      let best = -1;
      gone.forEach(([origin, old], i) => {
        const same =
          old.color === piece.color && (strict ? old.role === piece.role : old.role === 'pawn');
        if (
          same &&
          (best < 0 || distance(origin, square) < distance(gone[best]?.[0] ?? origin, square))
        )
          best = i;
      });
      const match = gone[best];
      if (!match) continue;
      gone.splice(best, 1);
      fresh.splice(fresh.indexOf(entry), 1);
      moves.push({ origin: match[0], target: square, pawn: match[1].role === 'pawn' });
      const a = cell(match[0]);
      const b = cell(square);
      result.push({
        piece: {
          ...piece,
          col: a.col + (b.col - a.col) * progress,
          row: a.row + (b.row - a.row) * progress,
          opacity: 1,
        },
        moving: true,
      });
    }
  }
  for (const [square, piece] of fresh)
    result.push({ piece: { ...piece, ...cell(square), opacity: progress }, moving: false });
  const captured = moves.length > 0 && gone.length <= MAX_TAKEN;
  for (const [square, piece] of gone) {
    const entry: PlacedPiece = {
      piece: { ...piece, ...cell(square), opacity: 1 - progress },
      moving: false,
    };
    if (captured) {
      // The piece that landed on this square; en passant: the pawn that ended on the same file.
      const by =
        moves.find((move) => move.target === square) ??
        moves.find((move) => move.pawn && move.target % 8 === square % 8);
      if (by) {
        const a = cell(by.origin);
        const b = cell(square);
        const length = Math.hypot(b.col - a.col, b.row - a.row) || 1;
        entry.knock = { x: (b.col - a.col) / length, y: (b.row - a.row) / length };
      }
    }
    result.unshift(entry);
  }
  return result.sort((x, y) => Number(x.moving) - Number(y.moving));
}

/** A complete SVG picture of a position: squares, last-move marks, coordinates and pieces (800 × 800 units). */
export function boardSvg({
  position,
  lastMove,
  orientation = 'white',
  pieceSetId,
  light,
  dark,
  coordinates = true,
  slide,
}: BoardImageOptions): string {
  const set = pieceSetById(pieceSetId);
  const parts: string[] = [];
  for (let square = 0; square < 64; square++) {
    const { col, row } = cellOf(square, orientation);
    parts.push(
      `<rect x="${col * 100}" y="${row * 100}" width="100" height="100" fill="${isDark(square) ? dark : light}"/>`,
    );
  }
  for (const square of lastMove ?? []) {
    const { col, row } = cellOf(square, orientation);
    parts.push(
      `<rect x="${col * 100}" y="${row * 100}" width="100" height="100" fill="rgba(${rgbOf(settings.value.colors.lastMove)},.42)"/>`,
    );
  }
  if (coordinates) {
    const white = orientation === 'white';
    for (let i = 0; i < 8; i++) {
      const file = white ? i : 7 - i;
      const rank = white ? 7 - i : i;
      const onFile = isDark((white ? 0 : 7) * 8 + file) ? light : dark;
      const onRank = isDark(rank * 8 + (white ? 0 : 7)) ? light : dark;
      parts.push(
        `<text x="${i * 100 + 90}" y="792" font-size="22" font-family="sans-serif" font-weight="700" text-anchor="end" fill="${onFile}">${fileLetter(file)}</text>`,
        `<text x="8" y="${i * 100 + 92}" font-size="22" font-family="sans-serif" font-weight="700" fill="${onRank}">${rank + 1}</text>`,
      );
    }
  }
  const placed = slide
    ? placePieces(slide.from, position, slide.progress, orientation)
    : [...position.board].map(([square, piece]) => ({
        piece: { ...piece, ...cellOf(square, orientation), opacity: 1 },
        moving: false,
      }));
  for (const { piece } of placed) {
    parts.push(
      `<g opacity="${piece.opacity.toFixed(3)}" transform="translate(${(piece.col * 100).toFixed(1)} ${(piece.row * 100).toFixed(1)})">${pieceMarkup(
        set,
        set.pieces[piece.role as keyof typeof set.pieces],
        colorsOf(piece.color),
      )}</g>`,
    );
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800" width="800" height="800">${parts.join('')}</svg>`;
}

/** Draws one picture of a position (or of a move in progress) onto a canvas; synchronous, so it can run every animation frame. */
export type FrameRenderer = (
  context: CanvasRenderingContext2D,
  frame: {
    position: Position;
    lastMove?: readonly [Square, Square] | undefined;
    slide?: { from: Position; progress: number };
    /** Time since the glide began, for the effect on a piece being taken (needs `slide`). */
    capture?: { elapsedMs: number; slideMs: number };
  },
) => void;

/** Whether going from one position to the next takes a piece. */
export const takesPiece = (from: Position, to: Position, orientation: Color): boolean =>
  placePieces(from, to, 1, orientation).some((entry) => entry.knock !== undefined);

const loadImage = async (svg: string): Promise<HTMLImageElement> => {
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await image.decode();
  return image;
};

/** The brass of the capture ring on the board (`--brass` mixed with white, see `.piece-burst`). */
const BURST = '221,186,113';

function drawBurst(context: CanvasRenderingContext2D, at: Placed, cell: number, ms: number): void {
  const x = (at.col + 0.5) * cell;
  const y = (at.row + 0.5) * cell;
  context.globalAlpha = 1;
  const glow = glowPose(ms);
  if (glow) {
    const radius = 0.48 * cell * glow.scale;
    const fill = context.createRadialGradient(x, y, 0, x, y, radius);
    fill.addColorStop(0, `rgba(${BURST},${(0.7 * glow.opacity).toFixed(3)})`);
    fill.addColorStop(1, `rgba(${BURST},0)`);
    context.fillStyle = fill;
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fill();
  }
  const ring = ringPose(ms);
  if (ring) {
    const width = 0.04 * cell * ring.scale;
    context.strokeStyle = `rgba(${BURST},${ring.opacity.toFixed(3)})`;
    context.lineWidth = width;
    context.beginPath();
    context.arc(x, y, (cell / 2) * ring.scale - width / 2, 0, Math.PI * 2);
    context.stroke();
  }
}

/**
 * Prepares a fast renderer for replay clips. The squares and coordinates are drawn once and every piece is rasterised once, so
 * a frame is a few `drawImage` calls (well under a millisecond) instead of a new SVG picture to decode: that is what lets a
 * recorded glide run at a steady frame rate.
 */
export async function createFrameRenderer({
  pieceSetId,
  light,
  dark,
  size,
  orientation = 'white',
  coordinates = true,
}: {
  pieceSetId: string;
  light: string;
  dark: string;
  /** Side of the canvas in pixels. */
  size: number;
  orientation?: Color;
  coordinates?: boolean;
}): Promise<FrameRenderer> {
  await loadPictures();
  const cell = size / 8;
  const set = pieceSetById(pieceSetId);
  const sprites = new Map<string, HTMLCanvasElement>();
  await Promise.all(
    (['white', 'black'] as const).flatMap((color) =>
      Object.keys(set.pieces).map(async (role) => {
        const art = set.pieces[role as keyof typeof set.pieces];
        const px = Math.ceil(cell);
        const image = await loadImage(
          `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="${px}" height="${px}">${pieceMarkup(set, art, colorsOf(color))}</svg>`,
        );
        const sprite = document.createElement('canvas');
        sprite.width = px;
        sprite.height = px;
        sprite.getContext('2d')?.drawImage(image, 0, 0, px, px);
        sprites.set(`${color}-${role}`, sprite);
      }),
    ),
  );

  const base = document.createElement('canvas');
  base.width = size;
  base.height = size;
  const b = base.getContext('2d');
  if (b) {
    for (let square = 0; square < 64; square++) {
      const { col, row } = cellOf(square, orientation);
      b.fillStyle = isDark(square) ? dark : light;
      b.fillRect(col * cell, row * cell, cell, cell);
    }
    if (coordinates) {
      const white = orientation === 'white';
      b.font = `700 ${(22 * size) / 800}px sans-serif`;
      for (let i = 0; i < 8; i++) {
        const file = white ? i : 7 - i;
        const rank = white ? 7 - i : i;
        b.fillStyle = isDark((white ? 0 : 7) * 8 + file) ? light : dark;
        b.textAlign = 'right';
        b.fillText(fileLetter(file), i * cell + cell * 0.9, size - cell * 0.08);
        b.fillStyle = isDark(rank * 8 + (white ? 0 : 7)) ? light : dark;
        b.textAlign = 'left';
        b.fillText(String(rank + 1), cell * 0.08, i * cell + cell * 0.26);
      }
    }
  }

  return (context, { position, lastMove, slide, capture }) => {
    context.globalAlpha = 1;
    context.drawImage(base, 0, 0);
    // The last move's squares fade in with the glide, like the original's clip.
    const glow = slide ? slide.progress : 1;
    context.fillStyle = `rgba(${rgbOf(settings.value.colors.lastMove)},${(0.42 * glow).toFixed(3)})`;
    for (const square of lastMove ?? []) {
      const { col, row } = cellOf(square, orientation);
      context.fillRect(col * cell, row * cell, cell, cell);
    }
    const placed: PlacedPiece[] = slide
      ? placePieces(slide.from, position, slide.progress, orientation)
      : [...position.board].map(([square, piece]) => ({
          piece: { ...piece, ...cellOf(square, orientation), opacity: 1 },
          moving: false,
        }));
    const sinceHit = capture ? capture.elapsedMs - capture.slideMs * HIT_SHARE : undefined;
    const struck: PlacedPiece[] = [];
    for (const entry of placed) {
      if (sinceHit !== undefined && entry.knock) {
        struck.push(entry);
        continue;
      }
      const { piece } = entry;
      const sprite = sprites.get(`${piece.color}-${piece.role}`);
      if (!sprite) continue;
      context.globalAlpha = Math.max(0, Math.min(1, piece.opacity));
      context.drawImage(sprite, piece.col * cell, piece.row * cell, cell, cell);
    }
    // Taken pieces are drawn over the others, then the rings over everything, as on the board.
    if (sinceHit !== undefined) {
      const pose = takenPose(sinceHit);
      for (const { piece, knock } of struck) {
        const sprite = sprites.get(`${piece.color}-${piece.role}`);
        if (!sprite || !knock) continue;
        context.save();
        context.globalAlpha = pose.opacity;
        context.translate(
          (piece.col + 0.5 + knock.x * pose.shift) * cell,
          (piece.row + 0.5 + knock.y * pose.shift) * cell,
        );
        context.rotate((pose.turn * (knock.x < 0 ? -SPIN_DEG : SPIN_DEG) * Math.PI) / 180);
        context.scale(pose.scale, pose.scale);
        context.drawImage(sprite, -cell / 2, -cell / 2, cell, cell);
        context.restore();
      }
      for (const { piece } of struck) drawBurst(context, piece, cell, sinceHit);
    }
    context.globalAlpha = 1;
  };
}

/** Draws an SVG document onto a canvas, scaled to the canvas size. */
export async function drawSvg(canvas: HTMLCanvasElement, svg: string): Promise<void> {
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await image.decode();
  const context = canvas.getContext('2d');
  if (!context) return;
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
}

export function download(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 2000);
}

/** Copies text, falling back to a hidden field where the clipboard API is not available (file:// pages). */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const field = document.createElement('textarea');
    field.value = text;
    field.style.position = 'fixed';
    field.style.opacity = '0';
    document.body.append(field);
    field.select();
    // Fallback only for pages without the clipboard API (opened from a file); nothing else can copy there.
    // eslint-disable-next-line @typescript-eslint/no-deprecated
    const ok = document.execCommand('copy');
    field.remove();
    return ok;
  }
}

export const canvasBlob = (canvas: HTMLCanvasElement, type = 'image/png'): Promise<Blob | null> =>
  new Promise((resolve) => {
    canvas.toBlob(resolve, type);
  });
