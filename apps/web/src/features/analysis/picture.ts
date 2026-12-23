import { Game, type PositionIssue } from '@chezz/core';
import type { Detection } from '@chezz/vision';
import { t } from '../../i18n';
import {
  allCastling,
  fenOf,
  fromDetection,
  stateFromFen,
  type EditorStart,
  type Placement,
} from '../editor/model';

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

/**
 * A picture's position as a FEN. Castling is offered where king and rook are at home; The last move's highlight says who moves (else
 * White), and a king in check settles it. En passant cannot be seen. The editor changes all of these.
 */
export function resultOf(detection: Detection, flipped: boolean): ImageResult {
  const { pieces } = fromDetection(detection, flipped);
  const readAs = (turn: 'white' | 'black') => {
    const fen = fenOf({
      pieces,
      turn,
      castling: allCastling(pieces),
      enPassant: undefined,
      halfmove: 0,
      fullmove: 1,
    });
    return { fen, parsed: Game.fromFen(fen) };
  };
  const likely = detection.turn === 'b' ? 'black' : 'white';
  let read = readAs(likely);
  if (!read.parsed.ok) {
    const other = readAs(likely === 'white' ? 'black' : 'white');
    if (other.parsed.ok) read = other;
  }
  const { fen, parsed } = read;
  return {
    detection,
    flipped,
    fen,
    pieces,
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

async function detect(pixels: ImageData): Promise<Detection | null> {
  // Inline, so that the single-file build has it; loaded only when a picture is imported.
  const { default: VisionWorker } = await import('./vision.worker?worker&inline');
  const worker = new VisionWorker();
  try {
    return await new Promise((resolve, reject) => {
      worker.onmessage = (event: MessageEvent<Detection | null>) => {
        resolve(event.data);
      };
      worker.onerror = () => {
        reject(new Error('vision worker failed'));
      };
      const { data, width, height } = pixels;
      worker.postMessage({ data, width, height }, [data.buffer]);
    });
  } finally {
    worker.terminate();
  }
}

/** Reads the position from a screenshot or photo of a board. Reading runs in a worker. */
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
    const detection = await detect(pixels);
    return detection ? resultOf(detection, detection.flipped) : 'noBoard';
  } catch {
    return 'unreadable';
  }
}
