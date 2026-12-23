/* eslint-disable */
// @ts-nocheck
/**
 * Manual strength calibration (not part of `pnpm test`). Measures how much each level loses per move against a deeper
 * reference search, on positions taken from games the engine plays against itself.
 *
 *   LEVELS=250,500,800,1100,1400 SAMPLES=1 [TRIAL_SCALE='[...]'] pnpm exec vitest run --config tests/manual/vitest.config.ts calibrate
 *
 * Level -1 is a uniformly random mover (the floor). Results are printed and written to /tmp/calibrate-out.txt.
 * Positions are cached in /tmp/positions.json; delete it to draw new ones. About 30 s per level on one core.
 */
import { writeFileSync, existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { it } from 'vitest';
import { chooseMove, planStrength, scoreToCp, type StrengthPlan } from '../../src/strength';
import { UciEngine } from '../../src/uci-engine';
import { NodeStockfishTransport } from '../node-transport';
// chessops belongs to `packages/core`; the engine package does not depend on it, so find it from there.
const coreRequire = createRequire(new URL('../../../core/package.json', import.meta.url));
const load = (name) => import(pathToFileURL(coreRequire.resolve(`chessops/${name}`)).href);
const { Chess } = await load('chess');
const { parseFen, makeFen } = await load('fen');
const { parseUci, makeUci } = await load('util');

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const POS_FILE = '/tmp/positions.json';
const levels = (process.env.LEVELS ?? '250,500,800,1100,1400,1800').split(',').map(Number);
const SAMPLES = Number(process.env.SAMPLES ?? 2);
const REF_NODES = Number(process.env.REF_NODES ?? 60000);
// A trial scale (JSON array of anchors, see `SCALE` in strength.ts) replaces the built-in one.
const scale = process.env.TRIAL_SCALE ? JSON.parse(process.env.TRIAL_SCALE) : undefined;

function legalUci(fen: string): string[] {
  const pos = Chess.fromSetup(parseFen(fen).unwrap()).unwrap();
  const out: string[] = [];
  for (const [from, dests] of pos.allDests())
    for (const to of dests) {
      const pawn = pos.board.get(from)?.role === 'pawn';
      const last = to >> 3 === 0 || to >> 3 === 7;
      out.push(makeUci(pawn && last ? { from, to, promotion: 'queen' } : { from, to }));
    }
  return out;
}
function play(fen: string, uci: string): string {
  const pos = Chess.fromSetup(parseFen(fen).unwrap()).unwrap();
  const mv = parseUci(uci)!;
  pos.play(mv);
  return makeFen(pos.toSetup());
}
const isOver = (fen: string) => Chess.fromSetup(parseFen(fen).unwrap()).unwrap().isEnd();

async function makePositions(): Promise<string[]> {
  if (existsSync(POS_FILE)) return JSON.parse(readFileSync(POS_FILE, 'utf8'));
  const e = new UciEngine(new NodeStockfishTransport());
  await e.ready;
  const out: string[] = [];
  let seed = 12345;
  const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32;
  for (let g = 0; g < 14; g++) {
    let fen = START;
    await e.newGame();
    for (let ply = 0; ply < 70 && !isOver(fen); ply++) {
      let mv: string;
      if (ply < 8) {
        const moves = legalUci(fen);
        mv = moves[Math.floor(rnd() * moves.length)]!;
        // keep opening sane: use a 4-line search then pick among them
        await e.setOptions({ limitStrength: false, multiPv: 4 });
        const r = await e.search({ position: { fen }, limits: { nodes: 4000 } }).result;
        const cands = r.lines.map((l) => l.pv[0]!).filter(Boolean);
        mv = cands[Math.floor(rnd() * cands.length)] ?? mv;
      } else {
        await e.setOptions({ limitStrength: true, elo: 1500, multiPv: 1 });
        const r = await e.search({ position: { fen }, limits: { nodes: 5000 } }).result;
        mv = r.bestMove!;
      }
      fen = play(fen, mv);
      if (ply >= 10 && ply % 3 === 0 && !isOver(fen)) out.push(fen);
    }
  }
  e.dispose();
  writeFileSync(POS_FILE, JSON.stringify(out));
  return out;
}

it('calibrate', { timeout: 3_000_000 }, async () => {
  const positions = await makePositions();
  console.log('positions', positions.length);
  const player = new UciEngine(new NodeStockfishTransport());
  const ref = new UciEngine(new NodeStockfishTransport());
  await Promise.all([player.ready, ref.ready]);
  await ref.setOptions({ limitStrength: false, multiPv: 1 });
  const refEval = async (fen: string, move?: string) => {
    const r = await ref.search({
      position: move ? { fen, moves: [move] } : { fen },
      limits: { nodes: REF_NODES },
    }).result;
    const line = r.lines[0];
    return line ? scoreToCp(line, 1500) : 0;
  };
  const bestCache = new Map<string, number>();
  const plan = (level: number) => planStrength(level, { scale });
  const rows: string[] = [];
  for (const level of levels) {
    const p: StrengthPlan = level < 0 ? (null as never) : plan(level);
    const losses: number[] = [];
    const t0 = Date.now();
    for (const fen of positions) {
      let best = bestCache.get(fen);
      if (best === undefined) {
        best = await refEval(fen);
        bestCache.set(fen, best);
      }
      for (let s = 0; s < SAMPLES; s++) {
        const mv =
          level < 0
            ? legalUci(fen)[Math.floor(Math.random() * legalUci(fen).length)]!
            : await chooseMove(player, { fen }, p);
        if (!mv) continue;
        const after = -(await refEval(fen, mv));
        losses.push(Math.max(0, best - after));
      }
    }
    losses.sort((a, b) => a - b);
    const n = losses.length;
    const mean = losses.reduce((a, b) => a + b, 0) / n;
    const trimmed =
      losses.slice(0, Math.floor(n * 0.95)).reduce((a, b) => a + b, 0) / Math.floor(n * 0.95);
    const frac = (th: number) => ((losses.filter((x) => x >= th).length / n) * 100).toFixed(1);
    const row = `${String(level).padStart(5)}  mean ${mean.toFixed(0).padStart(4)}  median ${losses[Math.floor(n / 2)]!.toFixed(0).padStart(4)}  >=50:${frac(50).padStart(5)}%  >=100:${frac(100).padStart(5)}%  >=250:${frac(250).padStart(5)}%  >=600:${frac(600).padStart(5)}%  (${((Date.now() - t0) / 1000).toFixed(0)}s, n=${n})`;
    console.log(row);
    rows.push(row);
  }
  player.dispose();
  ref.dispose();
  writeFileSync('/tmp/calibrate-out.txt', rows.join('\n') + '\n');
});
