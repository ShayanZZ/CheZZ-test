import { Game } from '@chezz/core';
import { describe, expect, it } from 'vitest';
import { captureEndsAt, ringPose, takenPose } from '../board/capture-motion';
import { placePieces, takesPiece } from './board-image';

/** The positions before and after the last of the given moves. */
function around(moves: string[]) {
  const game = Game.standard();
  for (const move of moves.slice(0, -1)) game.playUci(move);
  const before = game.position();
  game.playUci(moves.at(-1) ?? '');
  return { before, after: game.position() };
}

const knocks = (moves: string[]) => {
  const { before, after } = around(moves);
  return placePieces(before, after, 1, 'white').flatMap((entry) =>
    entry.knock ? [{ color: entry.piece.color, ...entry.knock }] : [],
  );
};

describe('the capture effect of the replay clip', () => {
  it('knocks the taken piece away from where the capturing piece came', () => {
    // 1. e4 d5 2. exd5: the white pawn comes from e4, one square down and right of d5 on screen.
    const [knock, ...rest] = knocks(['e2e4', 'd7d5', 'e4d5']);
    expect(rest).toHaveLength(0);
    expect(knock?.color).toBe('black');
    expect(knock?.x).toBeCloseTo(-Math.SQRT1_2);
    expect(knock?.y).toBeCloseTo(-Math.SQRT1_2);
  });

  it('finds the pawn taken en passant', () => {
    const [knock] = knocks(['e2e4', 'a7a6', 'e4e5', 'd7d5', 'e5d6']);
    expect(knock?.color).toBe('black');
  });

  it('leaves quiet moves and castling alone', () => {
    expect(knocks(['e2e4'])).toHaveLength(0);
    expect(knocks(['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'g8f6', 'e1g1'])).toHaveLength(0);
    const { before, after } = around(['e2e4']);
    expect(takesPiece(before, after, 'white')).toBe(false);
  });

  it('holds the taken piece until the hit, then removes it', () => {
    expect(takenPose(-50)).toMatchObject({ shift: 0, scale: 1, opacity: 1 });
    expect(takenPose(460).opacity).toBeCloseTo(0);
    expect(takenPose(460).shift).toBeCloseTo(0.78);
    expect(ringPose(0)).toBeUndefined();
    expect(ringPose(240)?.opacity).toBeGreaterThan(0);
    expect(captureEndsAt(380)).toBeLessThan(800);
  });
});
