import { describe, expect, it } from 'vitest';
import { Game } from './game';
import { positionFromFen, repetitionKey, needsPromotion, destinations } from './position';

const sq = (name: string): number => 'abcdefgh'.indexOf(name[0] ?? '') + (Number(name[1]) - 1) * 8;
const play = (game: Game, ...ucis: string[]) => {
  for (const uci of ucis) {
    if (!game.playUci(uci)) throw new Error(`illegal in test: ${uci}`);
  }
};

describe('Game', () => {
  it('plays moves and records SAN', () => {
    const g = Game.standard();
    play(g, 'e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5');
    expect(g.tree.mainline().map((n) => n.san)).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5']);
    expect(g.turn).toBe('black');
  });

  it('supports en passant (regression: the legacy engine never allowed it)', () => {
    const g = Game.standard();
    play(g, 'e2e4', 'a7a6', 'e4e5', 'd7d5');
    expect(g.destinations().get(sq('e5'))).toContain(sq('d6'));
    play(g, 'e5d6');
    expect(g.cursor.san).toBe('exd6');
    expect(g.position().board.get(sq('d5'))).toBeUndefined();
  });

  it('handles castling as a two-square king move in both directions', () => {
    const g = Game.standard();
    play(g, 'e2e4', 'e7e5', 'g1f3', 'g8f6', 'f1c4', 'f8c5');
    expect(g.destinations().get(sq('e1'))).toContain(sq('g1'));
    expect(g.playSquares(sq('e1'), sq('g1'))?.node.san).toBe('O-O');
    expect(g.cursor.uci).toBe('e1g1');
    expect(g.position().board.get(sq('f1'))?.role).toBe('rook');
  });

  it('requires a promotion piece and rejects illegal squares', () => {
    const parsed = Game.fromFen('8/P6k/8/8/8/8/8/K7 w - - 0 1');
    if (!parsed.ok) throw new Error(parsed.error);
    const g = parsed.value;
    expect(needsPromotion(g.position(), sq('a7'), sq('a8'))).toBe(true);
    expect(g.playSquares(sq('a7'), sq('a8'))).toBeUndefined();
    expect(g.playSquares(sq('a7'), sq('a8'), 'knight')?.node.san).toBe('a8=N');
    expect(g.playSquares(sq('a1'), sq('h8'))).toBeUndefined();
  });

  it('creates a variation instead of a duplicate when a different move is played from an earlier node', () => {
    const g = Game.standard();
    play(g, 'e2e4', 'e7e5', 'g1f3');
    g.back();
    const again = g.playUci('g1f3');
    expect(again?.created).toBe(false);
    g.back();
    const branch = g.playUci('f1c4');
    expect(branch?.created).toBe(true);
    expect(g.tree.get(2)?.children.map((n) => n.san)).toEqual(['Nf3', 'Bc4']);
  });

  it('navigates, promotes variations and takes back moves', () => {
    const g = Game.standard();
    play(g, 'e2e4', 'e7e5');
    g.back();
    play(g, 'c7c5');
    expect(g.tree.isMainline(g.cursor)).toBe(false);
    g.tree.promoteToMainline(g.cursor);
    expect(g.tree.mainline().map((n) => n.san)).toEqual(['e4', 'c5']);
    expect(g.takeBack()).toBe(true);
    expect(g.cursor.san).toBe('e4');
    expect(g.tree.size).toBe(2);
    g.toStart();
    expect(g.takeBack()).toBe(false);
    expect(g.forward()).toBe(true);
  });

  it('counts repetitions and detects the automatic and claimable draws', () => {
    const g = Game.standard();
    play(g, 'g1f3', 'g8f6', 'f3g1', 'f6g8');
    expect(g.repetitions()).toBe(2);
    play(g, 'g1f3', 'g8f6', 'f3g1', 'f6g8');
    expect(g.repetitions()).toBe(3);
    expect(g.claimableDraw()?.termination).toBe('threefold-repetition');
    expect(g.outcome()).toBeUndefined();
    play(g, 'g1f3', 'g8f6', 'f3g1', 'f6g8', 'g1f3', 'g8f6', 'f3g1', 'f6g8');
    expect(g.outcome()?.termination).toBe('fivefold-repetition');
  });

  it('detects checkmate, stalemate and insufficient material', () => {
    const mate = Game.standard();
    play(mate, 'f2f3', 'e7e5', 'g2g4', 'd8h4');
    expect(mate.outcome()).toMatchObject({
      result: '0-1',
      winner: 'black',
      termination: 'checkmate',
    });

    const stale = Game.fromFen('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
    if (!stale.ok) throw new Error(stale.error);
    expect(stale.value.outcome()?.termination).toBe('stalemate');

    const bare = Game.fromFen('8/8/4k3/8/8/3K4/8/6N1 w - - 0 1');
    if (!bare.ok) throw new Error(bare.error);
    expect(bare.value.outcome()?.termination).toBe('insufficient-material');
  });

  it('applies the fifty-move claim at 100 and the automatic rule at 150 half-moves', () => {
    const claim = Game.fromFen('8/8/4k3/8/8/3K4/8/6R1 w - - 100 80');
    const auto = Game.fromFen('8/8/4k3/8/8/3K4/8/6R1 w - - 150 100');
    if (!claim.ok || !auto.ok) throw new Error('fen');
    expect(claim.value.claimableDraw()?.termination).toBe('fifty-move');
    expect(claim.value.outcome()).toBeUndefined();
    expect(auto.value.outcome()?.termination).toBe('seventy-five-move');
  });

  it('numbers moves from a custom starting position', () => {
    const parsed = Game.fromFen('8/8/4k3/8/8/3K4/8/6R1 b - - 4 31');
    if (!parsed.ok) throw new Error(parsed.error);
    const g = parsed.value;
    play(g, 'e6d5', 'g1g5');
    const [first, second] = g.tree.mainline();
    if (!first || !second) throw new Error('moves missing');
    expect([g.moveNumberOf(first), g.moverOf(first)]).toEqual([31, 'black']);
    expect([g.moveNumberOf(second), g.moverOf(second)]).toEqual([32, 'white']);
  });
});

describe('positions', () => {
  it('rejects broken or unplayable FENs with a reason code', () => {
    expect(positionFromFen('not a fen')).toEqual({ ok: false, error: 'fen-syntax' });
    expect(positionFromFen('8/8/8/8/8/8/8/8 w - - 0 1')).toEqual({ ok: false, error: 'empty' });
    expect(positionFromFen('8/8/8/8/8/8/8/K7 w - - 0 1')).toEqual({ ok: false, error: 'kings' });
    expect(positionFromFen('k7/8/8/8/8/8/8/K6P w - - 0 1')).toEqual({
      ok: false,
      error: 'pawns-on-backrank',
    });
  });

  it('treats an en-passant square as part of the repetition key only when a capture exists', () => {
    const noCapture = positionFromFen('4k3/8/8/8/4P3/8/8/4K3 b - e3 0 1');
    const plain = positionFromFen('4k3/8/8/8/4P3/8/8/4K3 b - - 0 1');
    if (!noCapture.ok || !plain.ok) throw new Error('fen');
    expect(repetitionKey(noCapture.value)).toBe(repetitionKey(plain.value));
    const withCapture = positionFromFen('4k3/8/8/8/3pP3/8/8/4K3 b - e3 0 1');
    const without = positionFromFen('4k3/8/8/8/3pP3/8/8/4K3 b - - 0 1');
    if (!withCapture.ok || !without.ok) throw new Error('fen');
    expect(repetitionKey(withCapture.value)).not.toBe(repetitionKey(without.value));
  });

  it('lists 20 destinations from the start', () => {
    const start = positionFromFen('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
    if (!start.ok) throw new Error('fen');
    let total = 0;
    for (const list of destinations(start.value).values()) total += list.length;
    expect(total).toBe(20);
  });
});
