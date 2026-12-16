import { computed, signal } from '@preact/signals';
import {
  ChessClock,
  Game,
  INITIAL_FEN,
  drawByAgreement,
  needsPromotion,
  otherColor,
  resignation,
  timeoutOutcome,
  type ClockSnapshot,
  type Color,
  type GameOutcome,
  type Position,
  type Role,
  type Square,
  type TreeNode,
} from '@chezz/core';
import type { SavedGame } from '../../storage/saved-game';
import { squaresOfUci } from '../board/geometry';
import type { MoveSource } from './move-source';
import type { GameSetup } from './setup';

export type MoveAttempt = 'played' | 'needs-promotion' | 'rejected';

export interface SessionOptions {
  /** The colour the person plays against the engine (ignored in two-player games). */
  playerColor: Color;
  now?: () => number;
  moveSource?: MoveSource;
  /** An unfinished game to carry on with: its moves are replayed and its clock restored. */
  resume?: SavedGame;
  /** A game or position to play on from (an import); its main line is kept and the cursor goes to its end. */
  game?: Game;
  /** A game that was played before and is being looked at again (opened from the library): no result dialog on opening. */
  reopened?: boolean;
  /** Lowest time the computer takes to answer, so replies do not feel instantaneous. */
  minThinkMs?: number;
  setTimer?: (callback: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
}

/** A read-only view of the position being shown. */
export interface Snapshot {
  node: TreeNode;
  position: Position;
  turn: Color;
  /** The move that led here, as squares. */
  lastMove: [Square, Square] | undefined;
  /** King square of the side to move when it is in check. */
  check: Square | undefined;
  /** False while the person is looking at an earlier position. */
  live: boolean;
}

export interface MoveEntry {
  node: TreeNode;
  san: string;
  mover: Color;
  number: number;
}

const clockLimitsOf = (clock: ChessClock) => ({
  wtime: Math.round(clock.remaining('white')),
  btime: Math.round(clock.remaining('black')),
  winc: clock.control.incrementMs,
  binc: clock.control.incrementMs,
});

/**
 * One game being played: owns the `Game`, the clock and the computer opponent, and publishes what the UI shows as
 * signals. The game's cursor always stays on the latest move; looking back at earlier moves only changes `viewed`.
 */
let nextId = 1;

/** The game a saved session starts from: the standard position, or the position it was imported from. */
function startOf(saved: SavedGame | undefined): Game {
  if (saved?.fen) {
    const parsed = Game.fromFen(saved.fen);
    if (parsed.ok) return parsed.value;
  }
  return Game.standard();
}

export class PlaySession {
  /** Distinguishes one game from the next (used as a component key). */
  readonly id = nextId++;
  readonly game: Game;
  /** Opened from the library: a game that was played before (see `SessionOptions.reopened`). */
  readonly reopened: boolean;
  readonly clock: ChessClock | undefined;
  readonly playerColor: Color;
  /** Bumps whenever the game changes; read it inside `computed` to depend on the game. */
  readonly revision = signal(0);
  readonly thinking = signal(false);
  readonly problem = signal<string | undefined>(undefined);
  /** An earlier node being looked at, or `undefined` for the live position. */
  readonly viewed = signal<TreeNode | undefined>(undefined);
  /** The board is turned for the player at the other side after each move (two players, one device). */
  readonly flipped = signal(false);

  readonly snapshot = computed<Snapshot>(() => {
    this.track();
    const live = this.viewed.value === undefined;
    const node = this.viewed.value ?? this.game.cursor;
    const position = this.game.position(node);
    const last = node.parent ? squaresOfUci(node.uci) : undefined;
    return {
      node,
      position,
      turn: position.turn,
      lastMove: last,
      check: position.isCheck() ? position.board.kingOf(position.turn) : undefined,
      live,
    };
  });

  readonly moves = computed<MoveEntry[]>(() => {
    this.track();
    return this.game.tree.mainline().map((node) => ({
      node,
      san: node.san,
      mover: this.game.moverOf(node),
      number: this.game.moveNumberOf(node),
    }));
  });

  readonly outcome = computed<GameOutcome | undefined>(() => {
    this.track();
    return this.game.outcome();
  });

  /**
   * Whether the board offers "Back to the game" while an earlier position is on show. A game opened from the library that
   * is already over has no game to go back to: its history is only read, and the move list's buttons and the keys
   * lead to the last position.
   */
  readonly offersReturn = computed<boolean>(
    () => !(this.reopened && this.outcome.value !== undefined),
  );

  /** A draw that may be claimed now (threefold repetition or fifty-move rule). */
  readonly claimable = computed<GameOutcome | undefined>(() => {
    this.track();
    return this.outcome.value ? undefined : this.game.claimableDraw();
  });

  private readonly now: () => number;
  private readonly source: MoveSource | undefined;
  private readonly minThink: number;
  private readonly setTimer: (callback: () => void, ms: number) => unknown;
  private readonly clearTimer: (handle: unknown) => void;
  private readonly clockLog = new Map<number, ClockSnapshot>();
  private abort: AbortController | undefined;
  private flagTimer: unknown;
  private searchId = 0;
  private disposed = false;

  constructor(
    readonly setup: GameSetup,
    {
      playerColor,
      now = () => performance.now(),
      moveSource,
      minThinkMs = 450,
      resume,
      game,
      reopened = false,
      setTimer,
      clearTimer,
    }: SessionOptions,
  ) {
    this.reopened = reopened;
    this.game = game ?? startOf(resume);
    this.game.toEnd();
    this.playerColor = playerColor;
    this.now = now;
    this.source = setup.mode === 'engine' ? moveSource : undefined;
    this.minThink = minThinkMs;
    this.setTimer = setTimer ?? ((callback, ms) => setTimeout(callback, ms));
    this.clearTimer =
      clearTimer ??
      ((handle) => {
        clearTimeout(handle as ReturnType<typeof setTimeout>);
      });
    this.clock = setup.time ? new ChessClock(setup.time, now) : undefined;
    this.clockLog.set(0, this.clock?.snapshot() ?? { white: 0, black: 0, active: undefined });
    this.flipped.value = setup.mode === 'engine' && playerColor === 'black';
    if (resume) this.restore(resume);
    this.requestComputerMove();
  }

  /** Replays the moves of a saved game and puts the clock back as it was. */
  private restore(saved: SavedGame): void {
    for (const uci of saved.moves) if (!this.game.playUci(uci)) break;
    const line = this.game.tree.mainline();
    saved.clocks.forEach((snapshot, ply) => {
      const node = ply === 0 ? this.game.tree.root : line[ply - 1];
      if (node) this.clockLog.set(node.id, snapshot);
    });
    const last = this.clockLog.get(this.game.cursor.id);
    if (this.clock && last) {
      this.clock.restore(last);
      if (last.active) this.clock.resume();
    }
    this.flipped.value = saved.flipped;
    this.touch();
    this.armFlagTimer();
    const outcome = this.game.outcome();
    if (outcome) this.finish(outcome);
  }

  /** What is needed to carry on this game later (see `restore`). */
  toSaved(): SavedGame {
    const line = this.game.tree.mainline();
    const clock = this.clock;
    const clocks = clock
      ? [this.game.tree.root, ...line].map((node) => this.clockLog.get(node.id) ?? clock.snapshot())
      : [];
    const root = this.game.tree.root.fen;
    return {
      setup: this.setup,
      playerColor: this.playerColor,
      ...(root === INITIAL_FEN ? {} : { fen: root }),
      moves: line.map((node) => node.uci),
      clocks,
      flipped: this.flipped.value,
      savedAt: Date.now(),
    };
  }

  get computerColor(): Color | undefined {
    return this.setup.mode === 'engine' ? otherColor(this.playerColor) : undefined;
  }

  get over(): boolean {
    return this.outcome.value !== undefined;
  }

  /** True when the person may move a piece right now. */
  get canMove(): boolean {
    if (this.over || this.viewed.value !== undefined || this.disposed) return false;
    return this.setup.mode === 'local' || this.game.turn === this.playerColor;
  }

  /** Whose pieces the board lets the person pick up. */
  get movableColor(): Color | undefined {
    return this.canMove ? this.game.turn : undefined;
  }

  destinations(): Map<Square, Square[]> {
    return this.canMove ? this.game.destinations() : new Map<Square, Square[]>();
  }

  move(from: Square, to: Square, promotion?: Role): MoveAttempt {
    if (!this.canMove) return 'rejected';
    if (!promotion && needsPromotion(this.game.position(), from, to)) return 'needs-promotion';
    return this.apply(() => this.game.playSquares(from, to, promotion)) ? 'played' : 'rejected';
  }

  resign(color: Color = this.setup.mode === 'engine' ? this.playerColor : this.game.turn): void {
    this.finish(resignation(color));
  }

  /** Two players agree to a draw (not offered against the engine). */
  agreeDraw(): void {
    if (this.setup.mode === 'local') this.finish(drawByAgreement());
  }

  claimDraw(): void {
    const draw = this.claimable.value;
    if (draw) this.finish(draw);
  }

  /** Takes back the last move; against the engine, back to the person's turn. */
  takeBack(): boolean {
    if (this.disposed || this.game.cursor.ply === 0) return false;
    this.cancelSearch();
    const plies = this.setup.mode === 'engine' && this.game.turn === this.playerColor ? 2 : 1;
    let undone = false;
    for (let i = 0; i < plies && this.game.takeBack(); i++) undone = true;
    if (!undone) return false;
    this.viewed.value = undefined;
    const snapshot = this.clockLog.get(this.game.cursor.id);
    if (this.clock && snapshot) {
      this.clock.restore(snapshot);
      if (snapshot.active) this.clock.resume();
    }
    this.problem.value = undefined;
    this.touch();
    this.armFlagTimer();
    this.requestComputerMove();
    return true;
  }

  /** Looks at an earlier move of the game (`undefined` returns to the live position). */
  view(node: TreeNode | undefined): void {
    this.viewed.value = node && node.id !== this.game.cursor.id ? node : undefined;
  }

  /** Steps through the game: -1 and +1 move one ply, -Infinity and +Infinity jump to the start and the end. */
  step(delta: number): void {
    const line = this.game.tree.mainline();
    const current = this.viewed.value ?? this.game.cursor;
    const index = current.ply; // mainline()[ply - 1] is the node at that ply
    const target = Math.max(
      0,
      Math.min(line.length, Number.isFinite(delta) ? index + delta : delta < 0 ? 0 : line.length),
    );
    this.view(target === 0 ? this.game.tree.root : line[target - 1]);
  }

  flip(): void {
    this.flipped.value = !this.flipped.value;
  }

  /** Asks the engine again after a failure. */
  retry(): void {
    this.problem.value = undefined;
    this.requestComputerMove();
  }

  /** Remaining time for display, in milliseconds. */
  remaining(color: Color): number | undefined {
    return this.clock?.remaining(color);
  }

  /** Re-reads the clock; the UI calls this on a timer so a flag is noticed even without a scheduled timeout. */
  checkFlag(): void {
    const flagged = this.clock?.flagged();
    if (flagged && !this.over) this.finish(timeoutOutcome(this.game.position(), flagged));
  }

  dispose(): void {
    this.disposed = true;
    this.cancelSearch();
    if (this.flagTimer !== undefined) this.clearTimer(this.flagTimer);
  }

  private apply(play: () => unknown): boolean {
    const mover = this.game.turn;
    if (!play()) return false;
    this.viewed.value = undefined;
    this.clock?.press(mover);
    this.clockLog.set(
      this.game.cursor.id,
      this.clock?.snapshot() ?? { white: 0, black: 0, active: undefined },
    );
    this.touch();
    const outcome = this.game.outcome();
    if (outcome) this.finish(outcome);
    else {
      this.armFlagTimer();
      this.requestComputerMove();
    }
    return true;
  }

  private finish(outcome: GameOutcome): void {
    if (this.over) return;
    this.cancelSearch();
    this.game.end(outcome);
    this.clock?.stop();
    if (this.flagTimer !== undefined) this.clearTimer(this.flagTimer);
    this.touch();
  }

  /** Reads `revision` so a `computed` that calls this depends on the game. */
  private track(): number {
    return this.revision.value;
  }

  private touch(): void {
    this.revision.value += 1;
  }

  private armFlagTimer(): void {
    if (this.flagTimer !== undefined) this.clearTimer(this.flagTimer);
    this.flagTimer = undefined;
    const wait = this.clock?.msUntilFlag();
    if (wait === undefined) return;
    this.flagTimer = this.setTimer(() => {
      this.flagTimer = undefined;
      this.checkFlag();
    }, wait + 20);
  }

  private cancelSearch(): void {
    this.searchId += 1;
    this.abort?.abort();
    this.abort = undefined;
    this.thinking.value = false;
  }

  private requestComputerMove(): void {
    const source = this.source;
    if (!source || this.disposed || this.over || this.game.turn !== this.computerColor) return;
    const id = ++this.searchId;
    const controller = new AbortController();
    this.abort = controller;
    this.thinking.value = true;
    const started = this.now();
    const clock = this.clock;
    const remaining = clock?.remaining(this.game.turn);
    const increment = clock?.control.incrementMs ?? 0;
    const budgetMs =
      remaining === undefined
        ? 8000
        : Math.max(150, Math.min(8000, remaining / 25 + increment * 0.8));
    void (async () => {
      try {
        const uci = await source.requestMove({
          fen: this.game.tree.root.fen,
          moves: this.game.tree.line(this.game.cursor).map((node) => node.uci),
          level: this.setup.level,
          budgetMs,
          ...(clock ? { clock: clockLimitsOf(clock) } : {}),
          signal: controller.signal,
        });
        const wait = this.minThink - (this.now() - started);
        if (wait > 0) await new Promise<void>((resolve) => this.setTimer(resolve, wait));
        if (id !== this.searchId || controller.signal.aborted) return;
        this.thinking.value = false;
        this.abort = undefined;
        if (uci) this.apply(() => this.game.playUci(uci));
      } catch (error) {
        if (id !== this.searchId) return;
        this.thinking.value = false;
        this.abort = undefined;
        this.problem.value = error instanceof Error ? error.message : String(error);
      }
    })();
  }
}
