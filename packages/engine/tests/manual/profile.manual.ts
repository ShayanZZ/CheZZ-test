/* eslint-disable */
// @ts-nocheck
/**
 * Error profile of the levels (not part of `pnpm test`). Where `calibrate.manual.ts` plays one move per level and
 * position and judges it afterwards, this tool judges EVERY legal move of every position once (a deep MultiPV
 * reference search, kept in /tmp/reftable.json), keeps the level's own search lines (/tmp/searchcache.json) and then
 * draws the level's choice many times with `pickMove`. The shares are therefore free of sampling noise and a change
 * of anchors costs seconds, not minutes.
 *
 *   STAGE=ref   REF_DEPTH=11 pnpm exec vitest run --config tests/manual/vitest.config.ts profile   (resumable, ~4 min per 100 positions)
 *   STAGE=levels LEVELS=250,500,800 DRAWS=600 [TRIAL_SCALE='[...]'] ... profile
 *
 * Positions come from /tmp/positions.json (made by `calibrate.manual.ts`). Prints, per level: mean loss, and the shares
 * of moves losing 50 / 100 / 250 / 600 cp or more (the 250 cp share is the "blunder" share of the published figures).
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { it } from 'vitest';
import { humanPrior } from '../../src/naturalness';
import { pickMove, planStrength, scoreToCp } from '../../src/strength';
import { UciEngine } from '../../src/uci-engine';
import { NodeStockfishTransport } from '../node-transport';

const coreRequire = createRequire(new URL('../../../core/package.json', import.meta.url));
const load = (name) => import(pathToFileURL(coreRequire.resolve(`chessops/${name}`)).href);
const { Chess } = await load('chess');
const { parseFen } = await load('fen');
const { makeUci } = await load('util');

const POS_FILE = '/tmp/positions.json';
const REF_FILE = '/tmp/reftable.json';
const SEARCH_FILE = '/tmp/searchcache.json';
const STAGE = process.env.STAGE ?? 'levels';
const REF_DEPTH = Number(process.env.REF_DEPTH ?? 11);
const BUDGET_MS = Number(process.env.BUDGET_MS ?? 250_000);
const DRAWS = Number(process.env.DRAWS ?? 400);
const levels = (process.env.LEVELS ?? '250,500,800,1100,1400,1800').split(',').map(Number);
// DEPTHS=1,2,3: the error of a plain search of that depth (no lapse, no slip), the floor under every level.
const depths = process.env.DEPTHS ? process.env.DEPTHS.split(',').map(Number) : undefined;
const scale = process.env.TRIAL_SCALE ? JSON.parse(process.env.TRIAL_SCALE) : undefined;

const readJson = (file) => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {});

function legalCount(fen: string): number {
  const pos = Chess.fromSetup(parseFen(fen).unwrap()).unwrap();
  let n = 0;
  for (const [, dests] of pos.allDests()) n += dests.size();
  return n;
}

/** Seeded generator so two runs of the same plan give the same numbers. */
function rng(seed) {
  let s = seed >>> 0;
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32;
}

it('profile', { timeout: 6_000_000 }, async () => {
  const positions: string[] = JSON.parse(readFileSync(POS_FILE, 'utf8'));
  const t0 = Date.now();
  if (STAGE === 'ref') {
    const table = readJson(REF_FILE);
    const ref = new UciEngine(new NodeStockfishTransport());
    await ref.ready;
    let done = 0;
    for (const fen of positions) {
      if (table[fen]) continue;
      if (Date.now() - t0 > BUDGET_MS) break;
      const n = legalCount(fen);
      if (n === 0) continue;
      await ref.setOptions({ limitStrength: false, multiPv: Math.min(n, 100) });
      const r = await ref.search({ position: { fen }, limits: { depth: REF_DEPTH } }).result;
      const moves = {};
      for (const line of r.lines)
        if (line.pv[0] && !line.bound) moves[line.pv[0]] = scoreToCp(line, 1500);
      table[fen] = moves;
      done++;
    }
    writeFileSync(REF_FILE, JSON.stringify(table));
    console.log(
      `reference: ${Object.keys(table).length} of ${positions.length} positions (${done} new)`,
    );
    ref.dispose();
    return;
  }

  const table = readJson(REF_FILE);
  const cache = readJson(SEARCH_FILE);
  const known = positions.filter((fen) => table[fen]);
  const player = new UciEngine(new NodeStockfishTransport());
  await player.ready;
  const lines = async (fen: string, depth: number, k: number) => {
    const key = `${depth}|${k}|${fen}`;
    if (cache[key]) return cache[key];
    await player.setOptions({ limitStrength: false, multiPv: k });
    const r = await player.search({ position: { fen }, limits: { depth } }).result;
    cache[key] = {
      bestMove: r.bestMove,
      lines: r.lines.map((l) => ({
        depth: l.depth,
        multiPv: l.multiPv,
        score: l.score,
        pv: l.pv.slice(0, 1),
        ...(l.bound ? { bound: l.bound } : {}),
      })),
    };
    return cache[key];
  };
  console.log(`positions with a reference: ${known.length}`);
  const out: string[] = [];
  for (const level of depths ?? levels) {
    const plan = depths
      ? {
          limits: { depth: level },
          options: { multiPv: 1 },
          sampling: { candidates: 1, lapseCp: 0, slip: 0 },
        }
      : planStrength(level, { scale });
    const random = rng(level * 7919 + 17);
    const losses: number[] = [];
    for (const fen of known) {
      const moves = table[fen];
      const best = Math.max(...Object.values(moves));
      const prior = humanPrior(fen);
      const depth = plan.limits.depth;
      const low = await lines(fen, depth, plan.options.multiPv);
      const high = plan.deeper ? await lines(fen, depth + 1, plan.options.multiPv) : low;
      for (let i = 0; i < (depths ? 1 : DRAWS); i++) {
        const result = plan.deeper && random() < plan.deeper ? high : low;
        const mv = pickMove(result, plan.sampling, random, prior);
        const cp = mv ? moves[mv] : undefined;
        losses.push(cp === undefined ? 0 : Math.max(0, best - cp));
      }
    }
    const n = losses.length;
    const mean = losses.reduce((a, b) => a + b, 0) / n;
    const share = (th) => ((losses.filter((x) => x >= th).length / n) * 100).toFixed(1);
    const row = `${depths ? 'd' : ''}${String(level).padStart(5)}  mean ${mean.toFixed(0).padStart(4)}  >=50:${share(50).padStart(5)}%  >=100:${share(100).padStart(5)}%  >=250:${share(250).padStart(5)}%  >=600:${share(600).padStart(5)}%`;
    console.log(row);
    out.push(row);
  }
  writeFileSync(SEARCH_FILE, JSON.stringify(cache));
  writeFileSync('/tmp/profile-out.txt', out.join('\n') + '\n');
  player.dispose();
});
