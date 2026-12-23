/* eslint-disable */
// @ts-nocheck
/**
 * Manual strength check by games (not part of `pnpm test`). Plays the two levels of every pair against each other from
 * six openings with both colours, REPEAT times, and adjudicates by a reference search (700 cp, or 250 cp at ply MAX_PLY).
 *
 *   PAIRS=500:250,800:500 REPEAT=3 [TRIAL_SCALE='[...]'] pnpm exec vitest run --config tests/manual/vitest.config.ts matches
 *
 * Prints "A vs B: A scored X of N" and appends it to /tmp/matches-out.txt. 36 games take about 20 s per pair.
 */
import { appendFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { it } from 'vitest';
import { chooseMove, planStrength, scoreToCp } from '../../src/strength';
import { UciEngine } from '../../src/uci-engine';
import { NodeStockfishTransport } from '../node-transport';
const coreRequire = createRequire(new URL('../../../core/package.json', import.meta.url));
const load = (name) => import(pathToFileURL(coreRequire.resolve(`chessops/${name}`)).href);
const { Chess } = await load('chess');
const { parseFen, makeFen } = await load('fen');
const { parseUci } = await load('util');

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const OPENINGS = [
  'e2e4 e7e5 g1f3 b8c6',
  'd2d4 d7d5 c2c4 e7e6',
  'e2e4 c7c5 g1f3 d7d6',
  'g1f3 g8f6 c2c4 g7g6',
  'e2e4 e7e6 d2d4 d7d5',
  'd2d4 g8f6 c2c4 e7e6',
].map((o) => o.split(' '));
const pairs = (process.env.PAIRS ?? '100:250,250:500')
  .split(',')
  .map((p) => p.split(':').map(Number));
const MAX_PLY = Number(process.env.MAX_PLY ?? 130);
const scale = process.env.TRIAL_SCALE ? JSON.parse(process.env.TRIAL_SCALE) : undefined;
const OUT = process.env.OUT ?? '/tmp/matches-out.txt';

const mk = (fen) => Chess.fromSetup(parseFen(fen).unwrap()).unwrap();
function apply(fen, uci) {
  const pos = mk(fen);
  pos.play(parseUci(uci));
  return makeFen(pos.toSetup());
}

it('matches', { timeout: 6_000_000 }, async () => {
  const eng = new UciEngine(new NodeStockfishTransport());
  const ref = new UciEngine(new NodeStockfishTransport());
  await Promise.all([eng.ready, ref.ready]);
  await ref.setOptions({ limitStrength: false, multiPv: 1 });
  const refCp = async (fen) => {
    const r = await ref.search({ position: { fen }, limits: { nodes: 8000 } }).result;
    return r.lines[0] ? scoreToCp(r.lines[0], 1500) : 0; // side to move
  };
  for (const [a, b] of pairs) {
    let scoreA = 0;
    let games = 0;
    for (const opening of Array.from(
      { length: Number(process.env.REPEAT ?? 1) },
      () => OPENINGS,
    ).flat()) {
      for (const aWhite of [true, false]) {
        let fen = START;
        for (const m of opening) fen = apply(fen, m);
        const played = [...opening];
        let result = null; // 1 = white wins, 0 = black wins, 0.5 draw
        for (let ply = opening.length; ply < MAX_PLY; ply++) {
          const pos = mk(fen);
          if (pos.isEnd()) {
            result = pos.isCheckmate() ? (pos.turn === 'white' ? 0 : 1) : 0.5;
            break;
          }
          if (ply >= 24 && ply % 8 === 0) {
            const cp = await refCp(fen);
            const whiteCp = pos.turn === 'white' ? cp : -cp;
            if (Math.abs(whiteCp) >= 700) {
              result = whiteCp > 0 ? 1 : 0;
              break;
            }
          }
          const level = (pos.turn === 'white') === aWhite ? a : b;
          const mv = await chooseMove(
            eng,
            { fen: START, moves: played },
            planStrength(level, { scale }),
          );
          if (!mv) {
            result = 0.5;
            break;
          }
          fen = apply(fen, mv);
          played.push(mv);
        }
        if (result === null) {
          const cp = await refCp(fen);
          const whiteCp = mk(fen).turn === 'white' ? cp : -cp;
          result = whiteCp > 250 ? 1 : whiteCp < -250 ? 0 : 0.5;
        }
        scoreA += aWhite ? result : 1 - result;
        games++;
      }
    }
    const line = `${a} vs ${b}: ${a} scored ${scoreA} of ${games}`;
    console.log(line);
    appendFileSync(OUT, line + '\n');
  }
  eng.dispose();
  ref.dispose();
});
