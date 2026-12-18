/* eslint-disable */
// @ts-nocheck
/**
 * Manual check of thinking time per level (not part of `pnpm test`): the mean and the slowest move over the cached
 * calibration positions (`/tmp/positions.json`, made by `calibrate.manual.ts`).
 *
 *   LEVELS=100,500,1319 pnpm exec vitest run --config tests/manual/vitest.config.ts timing
 */
import { readFileSync } from 'node:fs';
import { it } from 'vitest';
import { chooseMove, planStrength } from '../../src/strength';
import { UciEngine } from '../../src/uci-engine';
import { NodeStockfishTransport } from '../node-transport';

it('timing', async () => {
  const positions = JSON.parse(readFileSync('/tmp/positions.json', 'utf8')).slice(0, 120);
  const engine = new UciEngine(new NodeStockfishTransport());
  await engine.ready;
  for (const level of (process.env.LEVELS ?? '100,250,500,800,1100,1319,1320')
    .split(',')
    .map(Number)) {
    const times: number[] = [];
    for (const fen of positions) {
      const t0 = performance.now();
      await chooseMove(engine, { fen }, planStrength(level));
      times.push(performance.now() - t0);
    }
    times.sort((a, b) => a - b);
    const mean = times.reduce((a, b) => a + b, 0) / times.length;
    console.log(
      `TIME ${level}: mean ${mean.toFixed(0)} ms, 95th ${times[Math.floor(times.length * 0.95)]!.toFixed(0)} ms, max ${times.at(-1)!.toFixed(0)} ms`,
    );
  }
  engine.dispose();
});
