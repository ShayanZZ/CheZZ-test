import type { PgnNodeData } from 'chessops/pgn';
import {
  ChildNode,
  Node,
  defaultHeaders,
  makePgn,
  parsePgn,
  setStartingPosition,
} from 'chessops/pgn';
import { makeSanAndPlay, parseSan } from 'chessops/san';
import { Game } from './game';
import type { GameOutcome, ResultTag } from './outcome';
import { resultTag } from './outcome';
import { fenOf, positionFromFen, repetitionKey, startingPosition, uciOf } from './position';
import type { TreeNode } from './tree';
import type { Parsed, Position } from './types';
import { fail, ok } from './types';

/** PGN date, `YYYY.MM.DD`. */
export const pgnDate = (date: Date): string =>
  `${date.getUTCFullYear()}.${String(date.getUTCMonth() + 1).padStart(2, '0')}.${String(date.getUTCDate()).padStart(2, '0')}`;

export interface PgnImport {
  readonly games: Game[];
  /** Human-readable problems that did not stop the import (for example an illegal move that cut a line short). */
  readonly warnings: string[];
}

/** PGN text of the game, with variations, comments and the seven tag roster. */
export function toPgn(
  game: Game,
  outcome: GameOutcome | undefined = game.outcome(),
  nagsOf: (node: TreeNode) => readonly number[] = (node) => node.nags,
): string {
  const headers = new Map<string, string>([...defaultHeaders(), ...game.headers]);
  headers.set('Result', outcome ? outcome.result : (game.headers.get('Result') ?? '*'));
  setStartingPosition(headers, game.start);
  // chessops writes the FEN tag only; the PGN standard pairs it with SetUp "1".
  if (headers.has('FEN')) headers.set('SetUp', '1');
  else headers.delete('SetUp');

  const root = new Node<PgnNodeData>();
  const stack: [TreeNode, Node<PgnNodeData>][] = [[game.tree.root, root]];
  for (let item = stack.pop(); item; item = stack.pop()) {
    const [source, target] = item;
    for (const child of source.children) {
      const data: PgnNodeData = { san: child.san };
      if (child.comments.length) data.comments = [...child.comments];
      if (child.startingComments.length) data.startingComments = [...child.startingComments];
      const nags = nagsOf(child);
      if (nags.length) data.nags = [...nags];
      const node = new ChildNode<PgnNodeData>(data);
      target.children.push(node);
      stack.push([child, node]);
    }
  }
  return makePgn({ headers, moves: root });
}

/** Parses PGN text (one or several games). Illegal moves cut their line short and are reported as warnings. */
export function fromPgn(text: string): Parsed<PgnImport, 'no-games'> {
  const parsed = parsePgn(text);
  if (parsed.length === 0) return fail('no-games');
  const warnings: string[] = [];
  const games: Game[] = [];
  parsed.forEach((source, index) => {
    const label = parsed.length > 1 ? `Game ${index + 1}: ` : '';
    const variant = source.headers.get('Variant')?.trim().toLowerCase();
    if (variant && !['standard', 'chess', 'from position'].includes(variant)) {
      warnings.push(`${label}only standard chess is supported; the game was skipped.`);
      return;
    }
    const fen = source.headers.get('FEN');
    const start = fen ? positionFromFen(fen) : ok(startingPosition());
    if (!start.ok) {
      warnings.push(`${label}the starting position is not valid; the game was skipped.`);
      return;
    }
    const game = Game.fromPosition(start.value);
    for (const [key, value] of source.headers) game.headers.set(key, value);
    const result = source.headers.get('Result');
    if (result === '1-0' || result === '0-1' || result === '1/2-1/2')
      game.headers.set('Result', result satisfies ResultTag);

    const stack: [Node<PgnNodeData>, TreeNode, Position][] = [
      [source.moves, game.tree.root, start.value],
    ];
    for (let item = stack.pop(); item; item = stack.pop()) {
      const [pgnNode, parent, position] = item;
      for (const child of pgnNode.children) {
        const move = parseSan(position, child.data.san);
        if (!move) {
          warnings.push(
            `${label}illegal or unreadable move “${child.data.san}” after ply ${parent.ply}; the rest of that line was ignored.`,
          );
          continue;
        }
        const uci = uciOf(position, move);
        const next = position.clone();
        const san = makeSanAndPlay(next, move);
        const { node } = game.tree.add(parent, {
          uci,
          san,
          fen: fenOf(next),
          key: repetitionKey(next),
        });
        node.comments = child.data.comments ?? [];
        node.startingComments = child.data.startingComments ?? [];
        node.nags = child.data.nags ?? [];
        stack.push([child, node, next]);
      }
    }
    game.toEnd();
    games.push(game);
  });
  return games.length ? ok({ games, warnings }) : fail('no-games');
}

/** The result a finished game's PGN would carry (`*` while unfinished). */
export const pgnResult = (outcome: GameOutcome | undefined): ResultTag | '*' =>
  outcome ? resultTag(outcome.winner) : '*';
