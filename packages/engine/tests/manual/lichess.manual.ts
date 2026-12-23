/* eslint-disable */
// @ts-nocheck
/**
 * Cross-check against Lichess's own computer levels (not part of `pnpm test`). Lichess plays "Stockfish level 1 to 8"
 * with a skill level, a depth cap and a move time per level (fishnet: skill 3, 7, 11, 16, 20 at depth 5, 5, 8, 13, 22 for
 * levels 4 to 8). This tool plays our level against the same settings of the real engine, from six openings with both
 * colours, adjudicated by a reference search as in `matches.manual.ts`:
 *
 *   PAIRS=1400:4,1800:5,2300:6 REPEAT=1 [TRIAL_SCALE='[...]'] pnpm exec vitest run --config tests/manual/vitest.config.ts lichess
 *
 * A pair is "our level : Lichess level". Levels 1 to 3 use negative skill levels that Stockfish does not have, so they
 * cannot be rebuilt. The time per move is capped as Lichess caps it, but this machine is slower than their servers, so
 * the deep levels (7 and 8) are weaker here than there; read their scores as a lower bound for the Lichess side.
 */
import { appendFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createInterface } from 'node:readline';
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
/** Lichess AI levels 1 to 8: skill level, depth cap, move time in ms (fishnet). */
const LICHESS = [
  null,
  { skill: -9, depth: 5, ms: 50 },
  { skill: -5, depth: 5, ms: 100 },
  { skill: -1, depth: 5, ms: 150 },
  { skill: 3, depth: 5, ms: 200 },
  { skill: 7, depth: 5, ms: 300 },
  { skill: 11, depth: 8, ms: 400 },
  { skill: 16, depth: 13, ms: 500 },
  { skill: 20, depth: 22, ms: 1000 },
];
const scale = process.env.TRIAL_SCALE ? JSON.parse(process.env.TRIAL_SCALE) : undefined;
const pairs = (process.env.PAIRS ?? '1400:4').split(',').map((p) => p.split(':').map(Number));
const MAX_PLY = Number(process.env.MAX_PLY ?? 130);
const OUT = process.env.OUT ?? '/tmp/lichess-out.txt';
const mk = (fen) => Chess.fromSetup(parseFen(fen).unwrap()).unwrap();
function apply(fen, uci) {
  const pos = mk(fen);
  pos.play(parseUci(uci));
  return makeFen(pos.toSetup());
}

/** The real engine over raw UCI, set up like a Lichess level. */
class LichessSide {
  constructor(level) {
    this.cfg = LICHESS[level];
    this.transport = new NodeStockfishTransport();
    this.waiting = [];
    this.sink = undefined;
    this.transport.connect({
      onLine: (line) => {
        this.sink?.(line);
        const w = this.waiting[0];
        if (w && w.until(line)) {
          this.waiting.shift();
          w.resolve(line);
        }
      },
      onError: () => {},
    });
  }
  wait(until) {
    return new Promise((resolve) => this.waiting.push({ until, resolve }));
  }
  async init() {
    const ready = this.wait((l) => l === 'uciok');
    this.transport.send('uci');
    await ready;
    // Stockfish picks its move at depth 1 + skill, so skill 0 would play a one-ply move: levels 1 to 3 (skill below 0,
    // which Stockfish does not have) are rebuilt by running at full strength and picking among the four lines
    // with Stockfish's own rule (`Skill::pick_best`), at the full depth as Lichess's engine does for negative skills.
    this.transport.send(
      `setoption name Skill Level value ${this.cfg.skill < 0 ? 20 : this.cfg.skill}`,
    );
    this.transport.send('setoption name MultiPV value 4');
    const r = this.wait((l) => l === 'readyok');
    this.transport.send('isready');
    await r;
  }
  async move(fen) {
    if (this.cfg.skill < 0) return this.pickLikeStockfish(fen);
    this.transport.send(`position fen ${fen}`);
    const best = this.wait((l) => l.startsWith('bestmove'));
    // Depth only: this machine is slower than Lichess's servers, and a time cap would weaken the deep levels.
    this.transport.send(`go depth ${this.cfg.depth}`);
    const line = await best;
    const mv = line.split(' ')[1];
    return mv && mv !== '(none)' ? mv : null;
  }
  /** Stockfish's weak-play rule over the four best lines: the lower the skill, the flatter the choice. */
  async pickLikeStockfish(fen) {
    const lines = new Map();
    this.sink = (line) => {
      if (!line.startsWith('info') || !line.includes(' pv ')) return;
      const m = / depth (\d+).* multipv (\d+) score (cp|mate) (-?\d+).* pv (\S+)/.exec(line);
      if (!m) return;
      const score = m[3] === 'cp' ? Number(m[4]) : Math.sign(Number(m[4])) * 3000;
      const old = lines.get(Number(m[2]));
      if (!old || Number(m[1]) >= old.depth)
        lines.set(Number(m[2]), { depth: Number(m[1]), score, move: m[5] });
    };
    this.transport.send(`position fen ${fen}`);
    const best = this.wait((l) => l.startsWith('bestmove'));
    this.transport.send(`go depth ${this.cfg.depth}`);
    const bestLine = await best;
    this.sink = undefined;
    const pv = [...lines.entries()].sort((a, b) => a[0] - b[0]).map(([, v]) => v);
    if (pv.length === 0) return bestLine.split(' ')[1] ?? null;
    const weakness = 120 - 2 * this.cfg.skill;
    const top = pv[0].score;
    const delta = Math.min(top - pv[pv.length - 1].score, 100);
    let maxScore = -Infinity;
    let pick = pv[0].move;
    for (const line of pv) {
      const push =
        (weakness * (top - line.score) + delta * Math.floor(Math.random() * weakness)) / 128;
      if (line.score + push >= maxScore) {
        maxScore = line.score + push;
        pick = line.move;
      }
    }
    return pick;
  }
  dispose() {
    this.transport.terminate();
  }
}

it('lichess', { timeout: 6_000_000 }, async () => {
  const ours = new UciEngine(new NodeStockfishTransport());
  const ref = new UciEngine(new NodeStockfishTransport());
  await Promise.all([ours.ready, ref.ready]);
  await ref.setOptions({ limitStrength: false, multiPv: 1 });
  const refCp = async (fen) => {
    const r = await ref.search({ position: { fen }, limits: { nodes: 8000 } }).result;
    return r.lines[0] ? scoreToCp(r.lines[0], 1500) : 0;
  };
  for (const [level, lichessLevel] of pairs) {
    const side = new LichessSide(lichessLevel);
    await side.init();
    let score = 0;
    let games = 0;
    for (const opening of Array.from(
      { length: Number(process.env.REPEAT ?? 1) },
      () => OPENINGS,
    ).flat()) {
      for (const weAreWhite of [true, false]) {
        let fen = START;
        for (const m of opening) fen = apply(fen, m);
        const played = [...opening];
        let result = null;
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
          const weMove = (pos.turn === 'white') === weAreWhite;
          const mv = weMove
            ? await chooseMove(ours, { fen: START, moves: played }, planStrength(level, { scale }))
            : await side.move(fen);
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
        score += weAreWhite ? result : 1 - result;
        games++;
      }
    }
    const line = `${level} vs Lichess level ${lichessLevel}: ${level} scored ${score} of ${games}`;
    console.log(line);
    appendFileSync(OUT, line + '\n');
    side.dispose();
  }
  ours.dispose();
  ref.dispose();
});
