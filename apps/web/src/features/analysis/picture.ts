import { Game, type PositionIssue } from '@chezz/core';
import type { Detection } from '@chezz/vision';
import { t } from '../../i18n';
import { fromDetection, stateFromFen, type EditorStart, type Placement } from '../editor/model';

/** The longest side, in pixels, a picture is shrunk to before it is read (larger pictures only cost time). */
const MAX_SIDE = 1400;

/** What reading a picture gave: the detection, which side is at the bottom, and the position as a game (if it is a legal one). */
export interface ImageResult {
  detection: Detection;
  flipped: boolean;
  fen: string;
  /** Every piece that was recognised, legal position or not, for the preview. */
  pieces: Placement;
  game: Game | undefined;
  issue: PositionIssue | undefined;
}

export type PictureError = 'noBoard' | 'unreadable';

/** A picture's position as a FEN: White to move, no castling or en passant (the editor can add them). */
export async function resultOf(detection: Detection, flipped: boolean): Promise<ImageResult> {
  const { fenPlacement } = await import('@chezz/vision');
  const fen = `${fenPlacement(detection, flipped)} w - - 0 1`;
  const parsed = Game.fromFen(fen);
  return {
    detection,
    flipped,
    fen,
    pieces: fromDetection(detection, flipped).pieces,
    game: parsed.ok ? parsed.value : undefined,
    issue: parsed.ok ? undefined : parsed.error,
  };
}

/** The editor's start for a result: pieces, look-alike groups and the note shown above the board. */
export function editorStart(result: ImageResult): EditorStart {
  const { pieces, clusters } = fromDetection(result.detection, result.flipped);
  const base = stateFromFen(result.fen);
  const unsure = result.detection.cells.filter((c) => c.piece && c.confidence < 0.5).length;
  return {
    state: base ? { ...base, pieces } : undefined,
    clusters,
    flipped: result.flipped,
    note: unsure > 0 ? t('image.note.check', { n: unsure }) : t('image.note.ok'),
  };
}

/** How many pieces were found and how many of them are uncertain. */
export const countPieces = (result: ImageResult): { found: number; unsure: number } => ({
  found: result.detection.cells.filter((c) => c.piece).length,
  unsure: result.detection.cells.filter((c) => c.piece && c.confidence < 0.5).length,
});

/** Reads the position from a screenshot or photo of a board. Reading takes a second or so and keeps the page busy. */
export async function readPicture(blob: Blob): Promise<ImageResult | PictureError> {
  try {
    const bitmap = await createImageBitmap(blob);
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) return 'unreadable';
    context.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    const pixels = context.getImageData(0, 0, width, height);
    // Let the spinner paint before the reading starts.
    await new Promise((resolve) => setTimeout(resolve, 40));
    const { detectPosition } = await import('@chezz/vision');
    const detection = detectPosition(pixels);
    return detection ? await resultOf(detection, detection.flipped) : 'noBoard';
  } catch {
    return 'unreadable';
  }
}
