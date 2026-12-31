import { toPgn } from '@chezz/core';
import { describe, expect, it } from 'vitest';
import { parseGameInput } from './import';
import { withRatingNag } from './review-classes';

describe('PGN with review marks', () => {
  it('writes the sign of a rating', () => {
    const parsed = parseGameInput('1. f3 e5 2. g4 Qh4#');
    if (!parsed.ok) throw new Error('unreadable');
    const pgn = toPgn(parsed.game, undefined, (node) =>
      withRatingNag(node.nags, node.san === 'g4' ? 'blunder' : undefined),
    );
    expect(pgn).toContain('g4 $4');
  });

  it('keeps a sign the move already has', () => {
    expect(withRatingNag([1], 'blunder')).toEqual([1]);
  });
});
