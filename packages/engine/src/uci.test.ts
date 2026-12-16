import { describe, expect, it } from 'vitest';
import { goCommand, parseBestMove, parseInfo, parseOption, positionCommand } from './uci';

describe('parseInfo', () => {
  it('parses a full line with WDL and a principal variation', () => {
    const line =
      'info depth 9 seldepth 14 multipv 2 score cp 30 wdl 58 936 6 nodes 10395 nps 63000 hashfull 2 time 165 pv b1c3 b8c6 g1f3';
    expect(parseInfo(line)).toEqual({
      depth: 9,
      selDepth: 14,
      multiPv: 2,
      score: { kind: 'cp', value: 30 },
      wdl: [58, 936, 6],
      nodes: 10395,
      nps: 63000,
      hashfull: 2,
      timeMs: 165,
      pv: ['b1c3', 'b8c6', 'g1f3'],
    });
  });

  it('parses mate scores, including negative ones, and bounds', () => {
    expect(parseInfo('info depth 6 score mate 1 pv a1a8')?.score).toEqual({
      kind: 'mate',
      value: 1,
    });
    expect(parseInfo('info depth 12 score mate -3 pv e1e2')?.score).toEqual({
      kind: 'mate',
      value: -3,
    });
    expect(parseInfo('info depth 10 score cp 28 upperbound nodes 5 pv g1f3')?.bound).toBe('upper');
    expect(parseInfo('info depth 10 score cp 28 lowerbound nodes 5 pv g1f3')?.bound).toBe('lower');
  });

  it('defaults to the first line when multipv is absent and tolerates a missing pv', () => {
    const info = parseInfo('info depth 1 score cp -12 nodes 20');
    expect(info?.multiPv).toBe(1);
    expect(info?.pv).toEqual([]);
  });

  it('ignores lines that carry no score', () => {
    expect(parseInfo('info string NNUE evaluation using nn-61e7af4bb97d.nnue')).toBeUndefined();
    expect(parseInfo('info depth 5 currmove e2e4 currmovenumber 1')).toBeUndefined();
    expect(parseInfo('bestmove e2e4')).toBeUndefined();
  });

  it('skips numeric fields it does not know without losing the pv', () => {
    const info = parseInfo('info depth 4 tbhits 0 score cp 10 currmovenumber 3 pv e2e4 e7e5');
    expect(info?.pv).toEqual(['e2e4', 'e7e5']);
  });
});

describe('parseBestMove', () => {
  it('reads the move and the ponder move', () => {
    expect(parseBestMove('bestmove g1f3 ponder b8c6')).toEqual({ move: 'g1f3', ponder: 'b8c6' });
    expect(parseBestMove('bestmove e2e4')).toEqual({ move: 'e2e4' });
  });
  it('reports no legal move as null', () => {
    expect(parseBestMove('bestmove (none)')).toEqual({ move: null });
    expect(parseBestMove('bestmove 0000')).toEqual({ move: null });
  });
  it('rejects other lines', () => {
    expect(parseBestMove('readyok')).toBeUndefined();
  });
});

describe('parseOption', () => {
  it('reads spin, check, string and button options, including names with spaces', () => {
    expect(parseOption('option name Hash type spin default 16 min 1 max 33554432')).toEqual({
      name: 'Hash',
      spec: { type: 'spin', default: 16, min: 1, max: 33554432 },
    });
    expect(parseOption('option name Move Overhead type spin default 10 min 0 max 5000')?.name).toBe(
      'Move Overhead',
    );
    expect(parseOption('option name UCI_ShowWDL type check default false')?.spec).toEqual({
      type: 'check',
      default: false,
    });
    expect(
      parseOption('option name EvalFile type string default nn-61e7af4bb97d.nnue')?.spec,
    ).toEqual({
      type: 'string',
      default: 'nn-61e7af4bb97d.nnue',
    });
    expect(parseOption('option name Clear Hash type button')?.spec).toEqual({ type: 'button' });
  });
});

describe('commands', () => {
  it('builds position commands', () => {
    expect(positionCommand({ fen: ' 8/8/8/8/8/8/8/K1k5 w - - 0 1 ' })).toBe(
      'position fen 8/8/8/8/8/8/8/K1k5 w - - 0 1',
    );
    expect(positionCommand({ fen: 'x', moves: ['e2e4', 'e7e5'] })).toBe(
      'position fen x moves e2e4 e7e5',
    );
    expect(positionCommand({ fen: 'x', moves: [] })).toBe('position fen x');
  });

  it('builds go commands and never sends a bare "go"', () => {
    expect(goCommand({ nodes: 5000 })).toBe('go nodes 5000');
    expect(goCommand({ depth: 12, moveTimeMs: 800 })).toBe('go depth 12 movetime 800');
    expect(
      goCommand({ clock: { wtime: 60000, btime: 59000, winc: 1000, binc: 1000, movesToGo: 20 } }),
    ).toBe('go wtime 60000 btime 59000 winc 1000 binc 1000 movestogo 20');
    expect(goCommand({ searchMoves: ['e2e4', 'd2d4'], depth: 8 })).toBe(
      'go depth 8 searchmoves e2e4 d2d4',
    );
    expect(goCommand({ infinite: true })).toBe('go infinite');
    expect(goCommand({})).toBe('go infinite');
  });

  it('rounds and clamps limits', () => {
    expect(goCommand({ nodes: 0.2 })).toBe('go nodes 1');
    expect(goCommand({ clock: { wtime: -5, btime: 100.6 } })).toBe('go wtime 0 btime 101');
  });
});
