import { makeSanAndPlay } from 'chessops/san';
import { isNormal } from 'chessops/types';
import type { GameOutcome } from './outcome';
import { automaticOutcome, claimableDraw } from './outcome';
import {
  destinations,
  fenOf,
  moveFromUci,
  positionFromFen,
  repetitionKey,
  resolveMove,
  startingPosition,
  uciOf,
} from './position';
import type { NodeId, TreeNode } from './tree';
import { MoveTree } from './tree';
import type { Color, Move, Parsed, Position, PositionIssue, Role, Square } from './types';
import { fail, ok } from './types';

export interface PlayResult {
  readonly node: TreeNode;
  /** False when the move already existed in the tree and was only navigated to. */
  readonly created: boolean;
}

/**
 * One game with variations and a cursor. `play` adds a move after the cursor (reusing an existing
 * identical move, which is how branches appear), so the same class serves live play and analysis.
 */
export class Game {
  readonly headers = new Map<string, string>();
  readonly tree: MoveTree;
  /** Position the game started from. */
  readonly start: Position;
  private cursorNode: TreeNode;
  private readonly cache = new Map<NodeId, Position>();
  private ended: GameOutcome | undefined;

  private constructor(start: Position) {
    this.start = start;
    this.tree = new MoveTree(fenOf(start), repetitionKey(start));
    this.cursorNode = this.tree.root;
    this.cache.set(0, start.clone());
  }

  static standard(): Game {
    return new Game(startingPosition());
  }

  static fromFen(fen: string): Parsed<Game, PositionIssue> {
    const position = positionFromFen(fen);
    return position.ok ? ok(new Game(position.value)) : fail(position.error);
  }

  static fromPosition(position: Position): Game {
    return new Game(position.clone());
  }

  get cursor(): TreeNode {
    return this.cursorNode;
  }

  get turn(): Color {
    return this.position().turn;
  }

  /** A copy of the position at `node` (default: the cursor). */
  position(node: TreeNode = this.cursorNode): Position {
    return this.positionOf(node).clone();
  }

  /** Legal destinations at the cursor, castling as a two-square king move. */
  destinations(): Map<Square, Square[]> {
    return destinations(this.positionOf(this.cursorNode));
  }

  /** Plays a move chosen on the board. Returns undefined if it is illegal or still needs a promotion piece. */
  playSquares(from: Square, to: Square, promotion?: Role): PlayResult | undefined {
    const move = resolveMove(this.positionOf(this.cursorNode), from, to, promotion);
    return move ? this.play(move) : undefined;
  }

  /** Plays a UCI move (for example an engine's best move). */
  playUci(uci: string): PlayResult | undefined {
    const move = moveFromUci(this.positionOf(this.cursorNode), uci);
    return move ? this.play(move) : undefined;
  }

  /** Plays a legal move after the cursor and moves the cursor onto it. */
  play(move: Move): PlayResult {
    const before = this.positionOf(this.cursorNode);
    if (!isNormal(move) || !before.isLegal(move)) throw new Error('Illegal move');
    const uci = uciOf(before, move);
    const after = before.clone();
    const san = makeSanAndPlay(after, move);
    const { node, created } = this.tree.add(this.cursorNode, {
      uci,
      san,
      fen: fenOf(after),
      key: repetitionKey(after),
    });
    if (created) this.cache.set(node.id, after);
    this.cursorNode = node;
    return { node, created };
  }

  goTo(node: TreeNode | NodeId): boolean {
    const target = typeof node === 'number' ? this.tree.get(node) : this.tree.get(node.id);
    if (!target) return false;
    this.cursorNode = target;
    return true;
  }

  back(): boolean {
    const parent = this.cursorNode.parent;
    if (!parent) return false;
    this.cursorNode = parent;
    return true;
  }

  /** Steps to the main continuation. */
  forward(): boolean {
    const next = this.cursorNode.children[0];
    if (!next) return false;
    this.cursorNode = next;
    return true;
  }

  toStart(): void {
    this.cursorNode = this.tree.root;
  }

  /** Jumps to the end of the line the cursor is on (following main continuations). */
  toEnd(): void {
    this.cursorNode = this.tree.mainline(this.cursorNode).at(-1) ?? this.cursorNode;
  }

  /** Takes back the last move: removes the cursor's move (and any variations below it) and steps back. */
  takeBack(): boolean {
    const node = this.cursorNode;
    if (!node.parent) return false;
    this.cursorNode = node.parent;
    this.dropFromCache(node);
    this.tree.remove(node);
    this.ended = undefined;
    return true;
  }

  /** How often the position at `node` occurred on the path leading to it, including itself. */
  repetitions(node: TreeNode = this.cursorNode): number {
    let count = this.tree.root.key === node.key ? 1 : 0;
    for (const n of this.tree.line(node)) if (n.key === node.key) count++;
    return count;
  }

  /** Why the game is over: an explicit result (resignation, timeout, agreement) or an automatic rule. */
  outcome(node: TreeNode = this.cursorNode): GameOutcome | undefined {
    return this.ended ?? automaticOutcome(this.positionOf(node), this.repetitions(node));
  }

  /** A draw the side to move may claim right now (threefold repetition or fifty-move rule). */
  claimableDraw(node: TreeNode = this.cursorNode): GameOutcome | undefined {
    return claimableDraw(this.positionOf(node), this.repetitions(node));
  }

  /** Records a result that no rule produces by itself (resignation, flag, agreed draw). */
  end(outcome: GameOutcome): void {
    this.ended = outcome;
  }

  get explicitOutcome(): GameOutcome | undefined {
    return this.ended;
  }

  /** Move number (as printed in PGN) of the move that leads to `node`. */
  moveNumberOf(node: TreeNode): number {
    const offset = this.start.turn === 'black' ? 1 : 0;
    return this.start.fullmoves + Math.floor((node.ply - 1 + offset) / 2);
  }

  /** Color that played the move leading to `node`. */
  moverOf(node: TreeNode): Color {
    const white = this.start.turn === 'white' ? node.ply % 2 === 1 : node.ply % 2 === 0;
    return white ? 'white' : 'black';
  }

  private positionOf(node: TreeNode): Position {
    const cached = this.cache.get(node.id);
    if (cached) return cached;
    const parsed = positionFromFen(node.fen);
    if (!parsed.ok) throw new Error(`Corrupt position in move tree: ${node.fen}`);
    this.cache.set(node.id, parsed.value);
    return parsed.value;
  }

  private dropFromCache(node: TreeNode): void {
    this.cache.delete(node.id);
    for (const child of node.children) this.dropFromCache(child);
  }
}
