import { describe, expect, it } from 'vitest';
import { POLICY_SIZE, boardTokens, moveIndex } from './encoding';
import { TOP_LEVEL, convertLevel, maiaPlan, needsEngine, toLichess } from './levels';
import { chooseHumanMove, humanPolicy, type MoveModel } from './opponent';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

/** A model that likes the given moves (logit 10) over everything else. */
const fake = (liked: string[], win = 0.5, black = false): MoveModel => ({
  evaluate: () => {
    const policy = new Float32Array(POLICY_SIZE);
    for (const uci of liked) policy[moveIndex(uci, black)] = 10;
    return Promise.resolve({ policy, win });
  },
});

describe('model encoding', () => {
  it('mirrors the board for Black, so both sides of the start position look the same', () => {
    const black = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR b KQkq - 0 1';
    expect(boardTokens(black)).toEqual(boardTokens(START));
    expect(boardTokens(START)[4 * 12 + 5]).toBe(1); // own king on e1
  });

  it('indexes moves and promotions from the mover side', () => {
    expect(moveIndex('e2e4', false)).toBe(12 * 64 + 28);
    expect(moveIndex('e7e5', true)).toBe(12 * 64 + 28);
    expect(moveIndex('a7a8q', false)).toBe(4096);
    expect(moveIndex('h2h1n', true)).toBe(POLICY_SIZE - 1);
  });
});

describe('levels', () => {
  it('reads a Chess.com rating as a stronger Lichess one', () => {
    expect(toLichess(500, 'chesscom')).toBe(1060);
    expect(toLichess(500, 'lichess')).toBe(500);
    expect(maiaPlan(500, 'chesscom').elo).toBeGreaterThan(maiaPlan(650, 'lichess').elo);
  });

  it('keeps the strength when the scale changes', () => {
    expect(convertLevel(500, 'chesscom', 'lichess')).toBe(1060);
    expect(convertLevel(1060, 'lichess', 'chesscom')).toBe(500);
    expect(convertLevel(TOP_LEVEL, 'chesscom', 'lichess')).toBe(TOP_LEVEL);
    expect(convertLevel(700, 'lichess', 'chesscom')).toBeGreaterThanOrEqual(100);
  });

  it('gets steadily stronger and only asks the engine at the strong end', () => {
    let previous = maiaPlan(100, 'chesscom');
    for (let level = 110; level < TOP_LEVEL; level += 10) {
      const plan = maiaPlan(level, 'chesscom');
      expect(plan.elo).toBeGreaterThanOrEqual(previous.elo);
      expect(plan.strictness).toBeGreaterThanOrEqual(previous.strictness);
      previous = plan;
    }
    expect(needsEngine(1200, 'chesscom')).toBe(false);
    expect(needsEngine(2600, 'chesscom')).toBe(true);
    expect(needsEngine(TOP_LEVEL, 'lichess')).toBe(true);
  });
});

describe('move choice', () => {
  const plan = { elo: 1500, temperature: 1, strictness: 0 };

  it('gives every legal move a probability that adds up to one', async () => {
    const policy = await humanPolicy(fake(['e2e4']), { fen: START }, plan);
    expect(policy).toHaveLength(20);
    expect(policy.reduce((sum, entry) => sum + entry.probability, 0)).toBeCloseTo(1);
    expect(await chooseHumanMove(fake(['e2e4']), { fen: START }, plan, { random: () => 0.5 })).toBe(
      'e2e4',
    );
  });

  it('never feeds the model a rating below its trained range', () => {
    expect(maiaPlan(200, 'elo')).toMatchObject({ elo: 600, temperature: 1.2 });
  });

  it('avoids repeating the position when it is winning', async () => {
    const moves = ['g1f3', 'g8f6', 'f3g1'];
    const model = fake(['f6g8', 'b8c6'], 0.9, true);
    const policy = await humanPolicy(model, { fen: START, moves }, plan);
    const of = (uci: string) => policy.find((entry) => entry.move === uci)?.probability ?? 0;
    expect(of('b8c6')).toBeGreaterThan(5 * of('f6g8'));
  });
});
