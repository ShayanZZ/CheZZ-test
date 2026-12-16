import type { InfoLine, Score, SearchLimits, SearchPosition, UciOptionSpec, Wdl } from './types';

const num = (token: string | undefined): number | undefined => {
  if (token === undefined) return undefined;
  const n = Number(token);
  return Number.isFinite(n) ? n : undefined;
};

/** Keys after which `info` carries free text or a move list instead of a single number. */
const WORD_KEYS = new Set(['currmove', 'refutation', 'currline']);

/**
 * Parses one `info ...` line. Returns `undefined` for lines that do not describe a ranked score
 * (`info string ...`, `info currmove ...`, lines without `score`), which callers can ignore.
 */
export function parseInfo(line: string): InfoLine | undefined {
  const tokens = line.trim().split(/\s+/);
  if (tokens[0] !== 'info') return undefined;
  const fields: Partial<
    Record<'depth' | 'selDepth' | 'nodes' | 'nps' | 'timeMs' | 'hashfull', number>
  > = {};
  const put = (key: keyof typeof fields, token: string | undefined) => {
    const value = num(token);
    if (value !== undefined) fields[key] = value;
  };
  let multiPv = 1;
  let score: Score | undefined;
  let bound: InfoLine['bound'];
  let wdl: Wdl | undefined;
  let pv: string[] = [];
  for (let i = 1; i < tokens.length; i++) {
    const key = tokens[i] ?? '';
    if (key === 'string') return undefined;
    if (WORD_KEYS.has(key)) continue;
    switch (key) {
      case 'depth':
        put('depth', tokens[++i]);
        break;
      case 'seldepth':
        put('selDepth', tokens[++i]);
        break;
      case 'multipv':
        multiPv = num(tokens[++i]) ?? 1;
        break;
      case 'nodes':
        put('nodes', tokens[++i]);
        break;
      case 'nps':
        put('nps', tokens[++i]);
        break;
      case 'time':
        put('timeMs', tokens[++i]);
        break;
      case 'hashfull':
        put('hashfull', tokens[++i]);
        break;
      case 'score': {
        const kind = tokens[++i];
        const value = num(tokens[++i]);
        if ((kind === 'cp' || kind === 'mate') && value !== undefined) score = { kind, value };
        break;
      }
      case 'lowerbound':
        bound = 'lower';
        break;
      case 'upperbound':
        bound = 'upper';
        break;
      case 'wdl': {
        const w = num(tokens[++i]);
        const d = num(tokens[++i]);
        const l = num(tokens[++i]);
        if (w !== undefined && d !== undefined && l !== undefined) wdl = [w, d, l];
        break;
      }
      case 'pv':
        pv = tokens.slice(i + 1);
        i = tokens.length;
        break;
      default:
        // Numeric fields we do not use (tbhits, currmovenumber, ...) carry exactly one value.
        if (/^[a-z]+$/.test(key) && num(tokens[i + 1]) !== undefined) i++;
    }
  }
  const { depth, ...rest } = fields;
  if (!score || depth === undefined) return undefined;
  return {
    depth,
    ...rest,
    multiPv,
    score,
    ...(bound ? { bound } : {}),
    ...(wdl ? { wdl } : {}),
    pv,
  };
}

export interface BestMove {
  move: string | null;
  ponder?: string;
}

/** Parses `bestmove e2e4 ponder e7e5`. `(none)` and `0000` mean the position has no legal move. */
export function parseBestMove(line: string): BestMove | undefined {
  const m = /^bestmove\s+(\S+)(?:\s+ponder\s+(\S+))?/.exec(line.trim());
  if (!m) return undefined;
  const move = m[1] === '(none)' || m[1] === '0000' ? null : (m[1] ?? null);
  return m[2] ? { move, ponder: m[2] } : { move };
}

/** Parses `option name Hash type spin default 16 min 1 max 33554432`. */
export function parseOption(line: string): { name: string; spec: UciOptionSpec } | undefined {
  const m = /^option\s+name\s+(.+?)\s+type\s+(spin|check|string|combo|button)\b(.*)$/.exec(
    line.trim(),
  );
  if (!m) return undefined;
  const [, name = '', type = '', rest = ''] = m;
  const field = (key: string): string | undefined =>
    new RegExp(`\\b${key}\\s+(\\S+)`).exec(rest)?.[1];
  switch (type) {
    case 'spin':
      return {
        name,
        spec: {
          type: 'spin',
          default: num(field('default')) ?? 0,
          min: num(field('min')) ?? 0,
          max: num(field('max')) ?? Number.MAX_SAFE_INTEGER,
        },
      };
    case 'check':
      return { name, spec: { type: 'check', default: field('default') === 'true' } };
    case 'button':
      return { name, spec: { type: 'button' } };
    default:
      return { name, spec: { type: type as 'string' | 'combo', default: field('default') ?? '' } };
  }
}

/** `position fen <fen> [moves ...]`. The standard start position is sent as a FEN too, which is unambiguous. */
export function positionCommand({ fen, moves }: SearchPosition): string {
  const base = `position fen ${fen.trim()}`;
  return moves && moves.length > 0 ? `${base} moves ${moves.join(' ')}` : base;
}

/** Builds a `go` command. A search with no limit at all is treated as infinite, never as "return at once". */
export function goCommand(limits: SearchLimits): string {
  const parts = ['go'];
  const { nodes, depth, moveTimeMs, clock, infinite, searchMoves } = limits;
  const add = (keyword: string, value: number, min = 0) =>
    parts.push(keyword, String(Math.max(min, Math.round(value))));
  if (clock) {
    add('wtime', clock.wtime);
    add('btime', clock.btime);
    if (clock.winc !== undefined) add('winc', clock.winc);
    if (clock.binc !== undefined) add('binc', clock.binc);
    if (clock.movesToGo !== undefined) add('movestogo', clock.movesToGo, 1);
  }
  if (nodes !== undefined) add('nodes', nodes, 1);
  if (depth !== undefined) add('depth', depth, 1);
  if (moveTimeMs !== undefined) add('movetime', moveTimeMs, 1);
  const limited =
    clock !== undefined || nodes !== undefined || depth !== undefined || moveTimeMs !== undefined;
  if (infinite || !limited) parts.push('infinite');
  // `searchmoves` swallows every token after it, so it has to come last.
  if (searchMoves && searchMoves.length > 0) parts.push('searchmoves', ...searchMoves);
  return parts.join(' ');
}

/** Option names as the engine spells them. */
export const OPTION = {
  hash: 'Hash',
  threads: 'Threads',
  multiPv: 'MultiPV',
  limitStrength: 'UCI_LimitStrength',
  elo: 'UCI_Elo',
  showWdl: 'UCI_ShowWDL',
  moveOverhead: 'Move Overhead',
} as const;
