/* eslint-disable */
// @ts-nocheck
/**
 * Prints the opening moves a level plays against itself, with simple counts of aimless moves (not part of `pnpm test`):
 *
 *   LEVEL=500 GAMES=8 PLIES=24 pnpm exec vitest run --config tests/manual/vitest.config.ts playthrough
 *
 * Aimless here means: a piece that moves again within its next three moves without capturing (a shuffle), an edge pawn
 * pushed in the first 8 moves, a queen move in the first 6 moves, a king move that is not castling in the first 10.
 */
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { it } from 'vitest';
import { chooseMove, planStrength } from '../../src/strength';
import { UciEngine } from '../../src/uci-engine';
import { NodeStockfishTransport } from '../node-transport';

const coreRequire = createRequire(new URL('../../../core/package.json', import.meta.url));
const load = (name) => import(pathToFileURL(coreRequire.resolve(`chessops/${name}`)).href);
const { Chess } = await load('chess');
const { parseFen, makeFen } = await load('fen');
const { parseUci, makeSquare } = await load('util');
const { makeSan } = await load('san');
const scale = process.env.TRIAL_SCALE ? JSON.parse(process.env.TRIAL_SCALE) : undefined;
const LEVEL = Number(process.env.LEVEL ?? 500);
const GAMES = Number(process.env.GAMES ?? 6);
const PLIES = Number(process.env.PLIES ?? 24);
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

it('playthrough', { timeout: 600_000 }, async () => {
  const engine = new UciEngine(new NodeStockfishTransport());
  await engine.ready;
  const tot = { shuffle: 0, edge: 0, queen: 0, king: 0, moves: 0 };
  for (let g = 0; g < GAMES; g++) {
    let pos = Chess.fromSetup(parseFen(START).unwrap()).unwrap();
    const sans = [];
    const played = [];
    const hist = { white: [], black: [] };
    for (let ply = 0; ply < PLIES && !pos.isEnd(); ply++) {
      const fen = makeFen(pos.toSetup());
      const uci = await chooseMove(
        engine,
        { fen: START, moves: played },
        planStrength(LEVEL, { scale }),
      );
      played.push(uci);
      const move = parseUci(uci);
      const piece = pos.board.get(move.from);
      const capture = pos.board.has(move.to);
      const color = pos.turn;
      const own = hist[color];
      const n = own.length + 1;
      // piece identity = the square it last moved to
      const earlier = own.slice(-3).find((h) => h.to === move.from && !h.capture);
      if (earlier && !capture) tot.shuffle++;
      if (piece.role === 'pawn' && n <= 8 && ['a', 'h'].includes(makeSquare(move.from)[0]))
        tot.edge++;
      if (piece.role === 'queen' && n <= 6) tot.queen++;
      if (piece.role === 'king' && n <= 10 && Math.abs(move.from - move.to) !== 2) tot.king++;
      tot.moves++;
      own.push({ to: move.to, capture });
      sans.push(makeSan(pos, move));
      pos.play(move);
    }
    console.log(sans.map((s, i) => (i % 2 === 0 ? `${i / 2 + 1}. ${s}` : s)).join(' '));
  }
  console.log(
    JSON.stringify(tot),
    `per-move: shuffle ${(tot.shuffle / tot.moves).toFixed(3)} edge ${(tot.edge / tot.moves).toFixed(3)} queen ${(tot.queen / tot.moves).toFixed(3)} king ${(tot.king / tot.moves).toFixed(3)}`,
  );
  engine.dispose();
});
