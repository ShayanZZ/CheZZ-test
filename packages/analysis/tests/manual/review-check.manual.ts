/* eslint-disable */
// @ts-nocheck
/**
 * Manual check that the game review flags the moves that give a piece away (not part of `pnpm test`). Plays bot games
 * between levels, reviews them with the app's review code, and compares each move with a simple static test: after the
 * move the opponent can win a piece (net of what the mover just took) by a capture that is not recaptured, or is
 * recaptured by a cheaper piece. Prints how the review rated those moves.
 *
 *   PAIRS=500:800,250:500 GAMES=4 PRESET=quick pnpm exec vitest run --config tests/manual/vitest.config.ts review-check
 */
import { Game } from '@chezz/core';
import { EnginePool, UciEngine, chooseMove, planStrength } from '@chezz/engine';
import { NodeStockfishTransport } from '@chezz/engine/testing/node-transport';
import { it } from 'vitest';
import { REVIEW_PRESETS, lineFromGame, reviewLine } from '../../src/review';

const VALUE = { pawn: 1, knight: 3, bishop: 3, rook: 5, queen: 9, king: 0 };
const OPENINGS = [
  'e2e4 e7e5 g1f3 b8c6',
  'd2d4 d7d5 c2c4 e7e6',
  'e2e4 c7c5 g1f3 d7d6',
  'g1f3 g8f6 c2c4 g7g6',
].map((o) => o.split(' '));

/** Material the opponent wins by a capture right after `uci` (0 when there is none), net of what `uci` itself took. */
function hangsAfter(game: Game, uci: string): number {
  const before = game.position();
  const from = uci.charCodeAt(0) - 97 + 8 * (Number(uci[1]) - 1);
  const to = uci.charCodeAt(2) - 97 + 8 * (Number(uci[3]) - 1);
  const took = before.board.get(to);
  const taken = took ? VALUE[took.role] : 0;
  const pos = before.clone();
  pos.play({
    from,
    to,
    ...(uci[4] ? { promotion: { q: 'queen', r: 'rook', b: 'bishop', n: 'knight' }[uci[4]] } : {}),
  });
  let worst = 0;
  for (const [f, dests] of pos.allDests()) {
    const attacker = pos.board.get(f);
    for (const t of dests) {
      const target = pos.board.get(t);
      if (!target || !attacker) continue;
      const after = pos.clone();
      after.play({ from: f, to: t });
      const recaptured = [...after.allDests()].some(([, ds]) => [...ds].includes(t));
      const net = VALUE[target.role] - (recaptured ? VALUE[attacker.role] : 0);
      worst = Math.max(worst, net);
    }
  }
  return worst - taken;
}

it('review check', async () => {
  const engine = new UciEngine(new NodeStockfishTransport());
  await engine.ready;
  const pool = new EnginePool({
    size: 1,
    create: () => new UciEngine(new NodeStockfishTransport()),
  });
  const limits = REVIEW_PRESETS[process.env.PRESET ?? 'quick'];
  const pairs = (process.env.PAIRS ?? '500:800').split(',').map((p) => p.split(':').map(Number));
  const rows: any[] = [];
  for (const [a, b] of pairs) {
    for (let g = 0; g < Number(process.env.GAMES ?? 4); g++) {
      const game = Game.standard();
      const hung: number[] = [];
      const aWhite = g % 2 === 0;
      for (const m of OPENINGS[g % OPENINGS.length]!) {
        hung.push(hangsAfter(game, m));
        game.playUci(m);
      }
      for (let ply = hung.length; ply < 60 && !game.outcome(); ply++) {
        const level = (game.turn === 'white') === aWhite ? a : b;
        const mv = await chooseMove(engine, { fen: game.cursor.fen }, planStrength(level));
        if (!mv) break;
        hung.push(hangsAfter(game, mv));
        game.playUci(mv);
      }
      const review = await reviewLine(pool, lineFromGame(game), { limits, multiPv: 2 });
      review.moves.forEach((mv, i) => {
        const level = (mv.mover === 'white') === aWhite ? a : b;
        rows.push({
          level,
          hung: hung[i]! >= 2,
          cls: mv.classification,
          cp: Math.round(mv.cpLoss),
          win: Math.round(mv.winLoss),
          before: Math.round(mv.before.winPercent),
        });
      });
    }
  }
  const flagged = (r) => r.cls === 'mistake' || r.cls === 'blunder';
  const losing = rows.filter((r) => r.cp >= 250);
  const open = losing.filter((r) => r.before >= 10 && r.before <= 90);
  const decided = losing.filter((r) => r.before < 10 || r.before > 90);
  const share = (rs) => `${rs.filter(flagged).length} of ${rs.length}`;
  console.log(`REVIEW ${rows.length} moves in total`);
  console.log(`REVIEW moves that lose 250+ cp: rated mistake or blunder ${share(losing)}`);
  console.log(`REVIEW   in open positions (win% 10 to 90): ${share(open)}`);
  console.log(`REVIEW   in decided positions (under 10% or over 90%): ${share(decided)}`);
  const hang = rows.filter((r) => r.hung);
  console.log(
    `REVIEW piece-hanging moves by the static test: ${hang.length}; engine says they lose 250+ cp: ${hang.filter((r) => r.cp >= 250).length}; rated mistake or blunder: ${share(hang)}`,
  );
  console.log(
    `REVIEW   hanging moves in open positions: ${share(hang.filter((r) => r.before >= 10 && r.before <= 90))}; of those losing 250+ cp: ${share(hang.filter((r) => r.before >= 10 && r.before <= 90 && r.cp >= 250))}`,
  );
  for (const r of open.filter((r) => !flagged(r)).slice(0, 8))
    console.log(
      `REVIEW   open and not flagged: class ${r.cls}, cpLoss ${r.cp}, winLoss ${r.win}, win% before ${r.before}`,
    );
  engine.dispose();
}, 6_000_000);
