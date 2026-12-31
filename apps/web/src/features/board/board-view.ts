import type { Color, Role, Square } from '@chezz/core';
import { classIcon } from './class-icons';
import { toLayout } from '../../app/scale';
import { t } from '../../i18n';
import { moveText, squareText } from './announce';
import { cellOf, distance, fileLetter, fileOf, isDark, nameOf, squareAt } from './geometry';
import {
  isMark,
  samePieces,
  shapeColorFor,
  toggleShape,
  type Shape,
  type ShapeColor,
} from './shapes';
import { HIT_SHARE, MAX_TAKEN, SPIN_DEG, TAKEN_MS } from './capture-motion';

export interface BoardPiece {
  color: Color;
  role: Role;
}

/** An arrow drawn over the board, for example the engine's preferred move. */
export interface BoardArrow {
  from: Square;
  to: Square;
  /** `best` is the engine's first choice; `alt` marks the other lines. */
  kind: 'best' | 'alt';
  /** 1 for the engine's first choice, 2 for the second and so on: lower-ranked arrows are thinner and fainter. */
  rank?: number;
}

/** Width, head size and opacity of an arrow by rank (1 to 5): the further down the list, the smaller and fainter. */
const ARROW_SCALE = [1, 0.8, 0.66, 0.55, 0.46] as const;
const ARROW_OPACITY = [0.95, 0.8, 0.62, 0.48, 0.36] as const;

/** A small mark on a square, for example the rating of the last move in a reviewed game. */
export interface BoardBadge {
  square: Square;
  /** Short symbol drawn in the mark, such as `??`. */
  glyph: string;
  /** Styling hook: the mark gets the class `badge-<kind>`. */
  kind: string;
}

export interface BoardViewState {
  pieces: ReadonlyMap<Square, BoardPiece>;
  orientation: Color;
  lastMove: readonly [Square, Square] | undefined;
  check: Square | undefined;
  /** Legal destinations of the pieces the person may move now; empty when the board is read-only. */
  destinations: ReadonlyMap<Square, readonly Square[]>;
  showDestinations: boolean;
  coordinates: boolean;
  animate: boolean;
  /** The animations setting. `animate` is also off for the first draw, which must not silence the first drop. */
  motion?: boolean;
  /** Accessible description of the position, for screen readers. */
  label: string;
}

export interface BoardHandlers {
  /** The person dropped or tapped a piece onto a legal destination. */
  onMove: (from: Square, to: Square) => void;
  /** The person tried to put a piece where it cannot go. */
  onIllegal?: () => void;
  /** Something a screen reader should say: a move, or the square the keyboard is on. */
  onAnnounce?: (text: string) => void;
}

interface Entry {
  el: HTMLElement;
  piece: BoardPiece;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
/** Columns and rows each arrow key moves the keyboard cursor, as the board is drawn. */
const KEY_STEPS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};
const DRAG_THRESHOLD = 5;
/** Largest lean, in degrees, from sideways and from forward/backward movement. */
const TILT_MAX_X = 14;
const TILT_MAX_Y = 6;
const ANIMATION_MS = 250;
/** A taken piece is hit when the capturing piece is a little more than halfway across. */
const HIT_AT_MS = Math.round(ANIMATION_MS * HIT_SHARE);

const same = (a: BoardPiece, b: BoardPiece): boolean => a.color === b.color && a.role === b.role;

/**
 * The outline of an arrow from the middle of one square to the middle of another, in board units (one square is 1).
 * It is one closed shape, shaft and head together, so it has no seam or overlap. `scale` shrinks width and head.
 */
function arrowOutline(
  from: { col: number; row: number },
  to: { col: number; row: number },
  scale: number,
): string | undefined {
  const x1 = from.col + 0.5;
  const y1 = from.row + 0.5;
  const x2 = to.col + 0.5;
  const y2 = to.row + 0.5;
  const length = Math.hypot(x2 - x1, y2 - y1);
  if (length === 0) return undefined;
  const ux = (x2 - x1) / length;
  const uy = (y2 - y1) / length;
  const w = (0.17 * scale) / 2;
  const head = 0.42 * scale;
  const headHalf = 0.3 * scale;
  const tipX = x2 - ux * 0.06;
  const tipY = y2 - uy * 0.06;
  const baseX = tipX - ux * head;
  const baseY = tipY - uy * head;
  const sx = x1 + ux * 0.2;
  const sy = y1 + uy * 0.2;
  const nx = -uy;
  const ny = ux;
  return [
    [sx + nx * w, sy + ny * w],
    [baseX + nx * w, baseY + ny * w],
    [baseX + nx * headHalf, baseY + ny * headHalf],
    [tipX, tipY],
    [baseX - nx * headHalf, baseY - ny * headHalf],
    [baseX - nx * w, baseY - ny * w],
    [sx - nx * w, sy - ny * w],
  ]
    .map(([x, y]) => `${x?.toFixed(3)},${y?.toFixed(3)}`)
    .join(' ');
}

function pieceElement(piece: BoardPiece): HTMLElement {
  const el = document.createElement('div');
  el.className = `piece ${piece.color} ${piece.role}`;
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 100 100');
  svg.setAttribute('class', 'piece-art');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(SVG_NS, 'use');
  use.setAttribute('href', `#pc-${piece.role}`);
  svg.append(use);
  el.append(svg);
  return el;
}

/**
 * The board as a view: it draws whatever state it is given and reports the moves the person makes by tapping or
 * dragging. It never decides legality (the `destinations` it receives do) and never changes the game itself.
 */
export class BoardView {
  private readonly root: HTMLElement;
  private readonly squares = document.createElement('div');
  private readonly pieceLayer = document.createElement('div');
  private readonly arrowLayer = document.createElementNS(SVG_NS, 'svg');
  private readonly shapeLayer = document.createElementNS(SVG_NS, 'svg');
  private readonly badgeLayer = document.createElement('div');
  private readonly coordLayer = document.createElement('div');
  private entries = new Map<Square, Entry>();
  private arrows: readonly BoardArrow[] = [];
  /** The marks and arrows the person has drawn with the right mouse button; they go when the position changes. */
  private shapes: Shape[] = [];
  /** The mark or arrow being drawn right now (right button held down). */
  private sketch: { id: number; from: Square; to: Square; color: ShapeColor } | undefined;
  private badge: BoardBadge | undefined;
  private state: BoardViewState | undefined;
  private selected: Square | undefined;
  /** The piece whose destination dots, and the move badge, are already on screen. */
  private dotsFor: Square | undefined;
  private badgeShown: string | undefined;
  private drag:
    | {
        from: Square;
        entry: Entry;
        x: number;
        y: number;
        id: number;
        active: boolean;
        wasSelected: boolean;
        /** Smoothed pointer follow and tilt, as in the original: the piece leans into the direction and speed of the hand. */
        lastX: number;
        lastY: number;
        tx: number;
        ty: number;
        gx: number;
        gy: number;
        rot: number;
        rotTarget: number;
      }
    | undefined;
  private dragFrameId = 0;
  private hover: Square | undefined;
  /** The square the keyboard is on; shown only while the board has the keyboard focus. */
  private cursor: Square | undefined;
  private keys = false;
  private readonly timers = new Set<number>();

  constructor(
    host: HTMLElement,
    private readonly handlers: BoardHandlers,
  ) {
    this.root = host;
    this.root.classList.add('board');
    this.squares.className = 'board-squares';
    this.pieceLayer.className = 'board-pieces';
    this.coordLayer.className = 'board-coords';
    this.badgeLayer.className = 'board-badges';
    this.badgeLayer.setAttribute('aria-hidden', 'true');
    this.arrowLayer.setAttribute('class', 'board-arrows');
    this.arrowLayer.setAttribute('viewBox', '0 0 8 8');
    this.arrowLayer.setAttribute('aria-hidden', 'true');
    this.shapeLayer.setAttribute('class', 'board-shapes');
    this.shapeLayer.setAttribute('viewBox', '0 0 8 8');
    this.shapeLayer.setAttribute('aria-hidden', 'true');
    this.root.replaceChildren(
      this.squares,
      this.pieceLayer,
      this.badgeLayer,
      this.arrowLayer,
      this.shapeLayer,
      this.coordLayer,
    );
    // The board is reached with Tab and played with the arrow keys; a mouse or finger never gives it the focus, so
    // that the arrow keys keep stepping through the game for everyone else.
    this.root.tabIndex = 0;
    this.root.setAttribute('role', 'application');
    this.root.setAttribute('aria-roledescription', t('board.role'));
    this.root.addEventListener('mousedown', this.onMouseDown);
    this.root.addEventListener('keydown', this.onKeyDown);
    this.root.addEventListener('focus', this.onFocus);
    this.root.addEventListener('blur', this.onBlur);
    this.root.addEventListener('pointerdown', this.onPointerDown);
    this.root.addEventListener('pointermove', this.onPointerMove);
    this.root.addEventListener('pointerup', this.onPointerUp);
    this.root.addEventListener('pointercancel', this.onPointerCancel);
    this.root.addEventListener('contextmenu', (event) => {
      event.preventDefault();
    });
  }

  update(next: BoardViewState): void {
    const previous = this.state;
    this.state = next;
    const reorient = previous !== undefined && previous.orientation !== next.orientation;
    if (previous && !samePieces(previous.pieces, next.pieces)) this.dropShapes();
    this.root.classList.toggle('flipped', next.orientation === 'black');
    this.root.setAttribute('aria-label', next.label);
    if (this.drag?.active) this.endDrag(false);
    if (this.selected !== undefined && !next.destinations.has(this.selected))
      this.selected = undefined;
    this.reconcile(next, next.animate, reorient);
    this.drawSquares();
    this.drawArrows();
    this.drawShapes();
    this.drawBadge();
    this.drawCoordinates();
    if (previous) this.announceMove(previous, next);
  }

  private announceMove(previous: BoardViewState, next: BoardViewState): void {
    const move = next.lastMove;
    if (!move) return;
    const sameMove = previous.lastMove?.[0] === move[0] && previous.lastMove[1] === move[1];
    if (sameMove && samePieces(previous.pieces, next.pieces)) return;
    const text = moveText(previous.pieces, next.pieces, move, next.check !== undefined);
    if (text !== undefined) this.handlers.onAnnounce?.(text);
  }

  /** Sets the mark drawn on a square. Separate from `update`, like the arrows, so it never interrupts a drag. */
  setBadge(badge: BoardBadge | undefined): void {
    this.badge = badge;
    this.drawBadge();
  }

  /**
   * Sets the arrows drawn over the pieces. Separate from `update` on purpose: the engine reports many times a second,
   * and an update of the position would cancel a piece the person is dragging.
   */
  setArrows(arrows: readonly BoardArrow[]): void {
    this.arrows = arrows;
    this.drawArrows();
  }

  /** Redraws the current state (for example after a cancelled promotion, to put a dragged piece back). */
  refresh(): void {
    if (this.state) this.update({ ...this.state, animate: true });
  }

  destroy(): void {
    this.root.removeEventListener('pointerdown', this.onPointerDown);
    this.root.removeEventListener('pointermove', this.onPointerMove);
    this.root.removeEventListener('pointerup', this.onPointerUp);
    this.root.removeEventListener('pointercancel', this.onPointerCancel);
    this.root.removeEventListener('mousedown', this.onMouseDown);
    this.root.removeEventListener('keydown', this.onKeyDown);
    this.root.removeEventListener('focus', this.onFocus);
    this.root.removeEventListener('blur', this.onBlur);
    this.stopDragLoop();
    for (const id of this.timers) window.clearTimeout(id);
    this.timers.clear();
    this.coordLayer.remove();
    this.root.replaceChildren();
    this.root.classList.remove('board', 'flipped');
  }

  /** Removes every mark and arrow the person has drawn. */
  clearShapes(): void {
    if (this.shapes.length === 0 && !this.sketch) return;
    this.dropShapes();
    this.drawSquares();
    this.drawShapes();
  }

  /** Clears the current selection (for example when a dialog takes over). */
  deselect(): void {
    this.selected = undefined;
    this.drawSquares();
  }

  // --- drawing -----------------------------------------------------------------------------------------------------

  private place(el: HTMLElement, square: Square): void {
    const { col, row } = cellOf(square, this.state?.orientation ?? 'white');
    el.style.transform = `translate(${col * 100}%, ${row * 100}%)`;
    el.dataset.square = nameOf(square);
  }

  /**
   * Which of the pieces that left the board were taken, with the square the taking piece came from. A piece that
   * disappears while its side keeps the same number of pieces was a pawn that promoted, not a capture.
   */
  private takenEntries(
    leftovers: readonly [Square, Entry][],
    missing: Record<Color, number>,
    origins: ReadonlyMap<Square, Square | undefined>,
    next: BoardViewState,
  ): Map<Entry, Square | undefined> {
    const taken = new Map<Entry, Square | undefined>();
    const colors: Color[] = ['white', 'black'];
    const total = colors.reduce((sum, color) => sum + Math.max(0, missing[color]), 0);
    if (total === 0 || total > MAX_TAKEN) return taken;
    for (const color of colors) {
      // A piece on a square the other side moved to comes first (an ordinary capture); the rest is en passant.
      const mine = leftovers
        .filter(([, entry]) => entry.piece.color === color)
        .sort(([a], [b]) => Number(!next.pieces.has(a)) - Number(!next.pieces.has(b)));
      for (const [square, entry] of mine.slice(0, Math.max(0, missing[color]))) {
        let from = origins.get(square);
        if (from === undefined) {
          for (const [to, origin] of origins)
            if (
              origin !== undefined &&
              fileOf(to) === fileOf(square) &&
              next.pieces.get(to)?.color !== color
            )
              from = origin;
        }
        taken.set(entry, from);
      }
    }
    return taken;
  }

  /**
   * A piece that was taken: it is hit as the capturing piece lands, knocked away from it, spun and faded, and a ring
   * spreads from its square. `delay` waits for the capturing piece to arrive (none when it was dropped there).
   */
  private takePiece(
    el: HTMLElement,
    square: Square,
    from: Square | undefined,
    delay: number,
  ): void {
    const orientation = this.state?.orientation ?? 'white';
    const here = cellOf(square, orientation);
    const origin = from === undefined ? undefined : cellOf(from, orientation);
    let dx = origin ? here.col - origin.col : 0;
    let dy = origin ? here.row - origin.row : -1;
    const length = Math.hypot(dx, dy) || 1;
    dx /= length;
    dy /= length;
    el.style.setProperty('--kx', dx.toFixed(3));
    el.style.setProperty('--ky', dy.toFixed(3));
    el.style.setProperty('--spin', `${dx < 0 ? -SPIN_DEG : SPIN_DEG}deg`);
    el.style.setProperty('--hit-delay', `${delay}ms`);
    el.classList.remove('movable', 'dragging');
    el.classList.add('taken');
    const burst = document.createElement('div');
    burst.className = 'piece-burst';
    burst.style.transform = `translate(${here.col * 100}%, ${here.row * 100}%)`;
    burst.style.setProperty('--hit-delay', `${delay}ms`);
    this.pieceLayer.append(burst);
    this.later(
      () => {
        el.remove();
        burst.remove();
      },
      delay + TAKEN_MS + 60,
    );
  }

  private later(callback: () => void, ms: number): void {
    const id = window.setTimeout(() => {
      this.timers.delete(id);
      callback();
    }, ms);
    this.timers.add(id);
  }

  private reconcile(next: BoardViewState, animate: boolean, reorient: boolean): void {
    const keep = new Map<Square, Entry>();
    const leftovers: [Square, Entry][] = [];
    const moved: Element[] = [];
    /** Where each piece that moved or appeared ended up, and the square it came from (none for a new piece). */
    const origins = new Map<Square, Square | undefined>();
    /** Pieces missing from the new position, per color: the ones that were taken (a promotion loses none). */
    const missing = { white: 0, black: 0 };
    for (const [, entry] of this.entries) missing[entry.piece.color] += 1;
    for (const [, piece] of next.pieces) missing[piece.color] -= 1;
    for (const [square, entry] of this.entries) {
      const wanted = next.pieces.get(square);
      if (wanted && same(wanted, entry.piece)) {
        keep.set(square, entry);
        // Turning the board keeps every piece on its square but changes where that square is drawn.
        if (reorient) {
          entry.el.classList.toggle('instant', !animate);
          if (animate) {
            entry.el.classList.add('moving');
            moved.push(entry.el);
          }
          this.place(entry.el, square);
        }
      } else leftovers.push([square, entry]);
    }
    for (const [square, piece] of next.pieces) {
      if (keep.has(square)) continue;
      let best = -1;
      let bestDistance = Infinity;
      leftovers.forEach(([from, entry], i) => {
        const d = distance(from, square);
        if (same(entry.piece, piece) && d < bestDistance) {
          best = i;
          bestDistance = d;
        }
      });
      const found = best >= 0 ? leftovers.splice(best, 1)[0] : undefined;
      origins.set(square, found?.[0]);
      if (found) {
        const [, entry] = found;
        entry.el.classList.toggle('instant', !animate);
        if (animate) {
          entry.el.classList.add('moving');
          moved.push(entry.el);
        }
        this.place(entry.el, square);
        keep.set(square, entry);
      } else {
        const el = pieceElement(piece);
        this.place(el, square);
        if (animate) el.classList.add('arriving');
        this.pieceLayer.append(el);
        keep.set(square, { el, piece });
        if (animate)
          requestAnimationFrame(() => {
            el.classList.remove('arriving');
          });
      }
    }
    const taken = this.takenEntries(leftovers, missing, origins, next);
    for (const [square, entry] of leftovers) {
      if (!animate) entry.el.remove();
      else if (taken.has(entry))
        this.takePiece(entry.el, square, taken.get(entry), origins.size > 0 ? HIT_AT_MS : 0);
      else {
        entry.el.classList.add('captured');
        this.later(() => {
          entry.el.remove();
        }, ANIMATION_MS + 40);
      }
    }
    if (moved.length > 0) {
      this.later(() => {
        for (const el of moved) el.classList.remove('moving');
      }, ANIMATION_MS + 40);
    }
    this.entries = keep;
    for (const [square, entry] of keep)
      entry.el.classList.toggle('movable', next.destinations.has(square));
  }

  private mark(className: string, square: Square): HTMLElement {
    const el = document.createElement('div');
    el.className = `mark ${className}`;
    const { col, row } = cellOf(square, this.state?.orientation ?? 'white');
    el.style.transform = `translate(${col * 100}%, ${row * 100}%)`;
    this.squares.append(el);
    return el;
  }

  private drawSquares(): void {
    const state = this.state;
    if (!state) return;
    // The dots grow in when a piece is picked, not every time the squares are redrawn (the pointer moving over one).
    const fresh = this.selected !== this.dotsFor;
    this.dotsFor = this.selected;
    this.squares.replaceChildren();
    if (state.lastMove) for (const square of state.lastMove) this.mark('last', square);
    if (state.check !== undefined) this.mark('check', state.check);
    for (const shape of this.visibleShapes())
      if (isMark(shape)) this.mark(`shape shape-${shape.color}`, shape.from);
    if (this.selected !== undefined) {
      this.mark('selected', this.selected);
      if (state.showDestinations) {
        const mover = state.pieces.get(this.selected);
        for (const to of state.destinations.get(this.selected) ?? []) {
          const captures =
            state.pieces.has(to) ||
            (mover?.role === 'pawn' && fileOf(to) !== fileOf(this.selected));
          const dot = this.mark(captures ? 'target capture' : 'target', to);
          if (fresh) dot.classList.add('fresh');
        }
      }
    }
    if (this.hover !== undefined) this.mark('hover', this.hover);
    if (this.keys && this.cursor !== undefined) this.mark('cursor', this.cursor);
  }

  private drawBadge(): void {
    this.badgeLayer.replaceChildren();
    const key = this.badge ? `${this.badge.square}:${this.badge.kind}` : undefined;
    const fresh = key !== this.badgeShown;
    this.badgeShown = key;
    if (!this.state || !this.badge) return;
    const cell = document.createElement('div');
    cell.className = 'board-badge';
    this.place(cell, this.badge.square);
    const mark = document.createElement('span');
    mark.className = `badge badge-${this.badge.kind}${fresh ? ' fresh' : ''}`;
    mark.innerHTML = classIcon(this.badge.kind);
    cell.append(mark);
    this.badgeLayer.append(cell);
  }

  private drawArrows(): void {
    const state = this.state;
    this.arrowLayer.replaceChildren();
    if (!state || this.arrows.length === 0) return;
    const orientation = state.orientation;
    // Draw the weaker lines first so the engine's first choice stays on top.
    const ordered = [...this.arrows].sort((a, b) => (b.rank ?? 1) - (a.rank ?? 1));
    for (const arrow of ordered) {
      const rank = Math.min(Math.max(arrow.rank ?? 1, 1), ARROW_SCALE.length);
      const points = arrowOutline(
        cellOf(arrow.from, orientation),
        cellOf(arrow.to, orientation),
        ARROW_SCALE[rank - 1] ?? 1,
      );
      if (points === undefined) continue;
      const group = document.createElementNS(SVG_NS, 'g');
      group.setAttribute('class', `arrow arrow-${arrow.kind}`);
      group.setAttribute('opacity', String(ARROW_OPACITY[rank - 1] ?? 0.9));
      const outline = document.createElementNS(SVG_NS, 'polygon');
      outline.setAttribute('points', points);
      group.append(outline);
      this.arrowLayer.append(group);
    }
  }

  /** What the person has drawn, with the mark or arrow still being drawn applied as it will be when the button is let go. */
  private visibleShapes(): readonly Shape[] {
    const sketch = this.sketch;
    return sketch
      ? toggleShape(this.shapes, { from: sketch.from, to: sketch.to, color: sketch.color })
      : this.shapes;
  }

  /** Forgets every mark and arrow without redrawing (the caller redraws). */
  private dropShapes(): void {
    const sketch = this.sketch;
    this.shapes = [];
    this.sketch = undefined;
    if (sketch && this.root.hasPointerCapture(sketch.id))
      this.root.releasePointerCapture(sketch.id);
  }

  private drawShapes(): void {
    this.shapeLayer.replaceChildren();
    const state = this.state;
    if (!state) return;
    for (const shape of this.visibleShapes()) {
      if (isMark(shape)) continue; // marks are squares, drawn with the other square marks under the pieces
      const points = arrowOutline(
        cellOf(shape.from, state.orientation),
        cellOf(shape.to, state.orientation),
        0.9,
      );
      if (points === undefined) continue;
      const group = document.createElementNS(SVG_NS, 'g');
      group.setAttribute('class', `shape shape-${shape.color}`);
      const outline = document.createElementNS(SVG_NS, 'polygon');
      outline.setAttribute('points', points);
      group.append(outline);
      this.shapeLayer.append(group);
    }
  }

  private drawCoordinates(): void {
    const state = this.state;
    this.coordLayer.replaceChildren();
    if (!state?.coordinates) return;
    const white = state.orientation === 'white';
    const bottomRank = white ? 0 : 7;
    const leftFile = white ? 0 : 7;
    for (let i = 0; i < 8; i++) {
      const file = white ? i : 7 - i;
      const rank = white ? 7 - i : i;
      const letter = document.createElement('span');
      letter.className = `coord file ${isDark(bottomRank * 8 + file) ? 'on-dark' : 'on-light'}`;
      letter.textContent = fileLetter(file);
      letter.style.left = `${i * 12.5}%`;
      const number = document.createElement('span');
      number.className = `coord rank ${isDark(rank * 8 + leftFile) ? 'on-dark' : 'on-light'}`;
      number.textContent = String(rank + 1);
      number.style.top = `${i * 12.5}%`;
      this.coordLayer.append(letter, number);
    }
  }

  // --- keyboard ----------------------------------------------------------------------------------------------------

  private readonly onMouseDown = (event: MouseEvent): void => {
    // Not focusing is the whole point; what had the focus still loses it, as a click on the board always did.
    event.preventDefault();
    const active = document.activeElement;
    if (active instanceof HTMLElement) active.blur();
  };

  private readonly onFocus = (): void => {
    const state = this.state;
    if (!state) return;
    this.keys = true;
    // Start where the game is: the last move, or the king's pawn of the side at the bottom.
    this.cursor ??= state.lastMove?.[1] ?? (state.orientation === 'white' ? 12 : 52);
    this.drawSquares();
    this.announceCursor();
  };

  private readonly onBlur = (): void => {
    this.keys = false;
    this.drawSquares();
  };

  private announceCursor(): void {
    const state = this.state;
    if (!state || this.cursor === undefined) return;
    this.handlers.onAnnounce?.(
      squareText(state.pieces, this.cursor, {
        selected: this.selected === this.cursor,
        target: this.legal(this.selected, this.cursor),
      }),
    );
  }

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    const state = this.state;
    if (!state || !this.keys || this.cursor === undefined) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const step = KEY_STEPS[event.key];
    if (step) {
      const { col, row } = cellOf(this.cursor, state.orientation);
      this.cursor = squareAt(col + step[0], row + step[1], state.orientation);
      this.drawSquares();
      this.announceCursor();
    } else if (event.key === 'Enter' || event.key === ' ') {
      if (!event.repeat) this.activate(this.cursor);
    } else if (event.key === 'Escape' && this.selected !== undefined) {
      this.selected = undefined;
      this.drawSquares();
      this.announceCursor();
    } else return;
    // The screen's own shortcuts (stepping through the game) must not act on a key the board used.
    event.preventDefault();
    event.stopPropagation();
  };

  /** Enter or Space on a square: pick up the piece there, put the picked one down, or say that it cannot go there. */
  private activate(square: Square): void {
    this.clearShapes();
    if (this.selected !== undefined && this.legal(this.selected, square)) {
      this.commit(this.selected, square, false);
      return;
    }
    if (this.entries.has(square) && this.state?.destinations.has(square)) {
      this.selected = this.selected === square ? undefined : square;
      this.drawSquares();
      this.announceCursor();
    } else if (this.selected !== undefined) {
      this.handlers.onIllegal?.();
      this.handlers.onAnnounce?.(t('board.illegal'));
    } else this.announceCursor();
  }

  // --- pointer -----------------------------------------------------------------------------------------------------

  private squareFromEvent(event: PointerEvent): Square {
    const rect = this.root.getBoundingClientRect();
    const col = ((event.clientX - rect.left) / rect.width) * 8;
    const row = ((event.clientY - rect.top) / rect.height) * 8;
    return squareAt(col, row, this.state?.orientation ?? 'white');
  }

  private legal(from: Square | undefined, to: Square): boolean {
    return from !== undefined && (this.state?.destinations.get(from) ?? []).includes(to);
  }

  /** Top-left corner a piece needs so that its centre sits under the pointer, relative to the board. */
  private pointInBoard(event: PointerEvent): { x: number; y: number } {
    const rect = this.root.getBoundingClientRect();
    const cell = rect.width / 8;
    // The piece is moved with a style, which is in layout pixels; the pointer is in window pixels.
    return {
      x: toLayout(event.clientX - rect.left - cell / 2),
      y: toLayout(event.clientY - rect.top - cell / 2),
    };
  }

  private paintDrag(drag: NonNullable<BoardView['drag']>): void {
    drag.entry.el.style.transform = `translate(${drag.gx.toFixed(1)}px, ${drag.gy.toFixed(1)}px)`;
    drag.entry.el.style.setProperty('--tilt', `${drag.rot.toFixed(2)}deg`);
  }

  private startDragLoop(): void {
    if (this.dragFrameId === 0) this.dragFrameId = requestAnimationFrame(this.dragFrame);
  }

  private stopDragLoop(): void {
    if (this.dragFrameId !== 0) cancelAnimationFrame(this.dragFrameId);
    this.dragFrameId = 0;
  }

  /** Follows the pointer with a little lag and leans the piece with the hand's speed; the lean relaxes when it stops. */
  private readonly dragFrame = (): void => {
    this.dragFrameId = 0;
    const drag = this.drag;
    if (!drag?.active) return;
    drag.rotTarget *= 0.8;
    if (Math.abs(drag.rotTarget) < 0.02) drag.rotTarget = 0;
    drag.rot += (drag.rotTarget - drag.rot) * 0.3;
    if (Math.abs(drag.rot) < 0.02 && drag.rotTarget === 0) drag.rot = 0;
    drag.gx += (drag.tx - drag.gx) * 0.55;
    drag.gy += (drag.ty - drag.gy) * 0.55;
    this.paintDrag(drag);
    this.dragFrameId = requestAnimationFrame(this.dragFrame);
  };

  private readonly onPointerDown = (event: PointerEvent): void => {
    const state = this.state;
    if (!state) return;
    if (event.pointerType === 'mouse' && event.button === 2) {
      this.beginSketch(event);
      return;
    }
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    // Any left click or tap on the board wipes the person's marks and arrows, as on Lichess and chess.com.
    this.clearShapes();
    const square = this.squareFromEvent(event);
    if (this.selected !== undefined && this.legal(this.selected, square)) {
      this.commit(this.selected, square, false);
      return;
    }
    const entry = this.entries.get(square);
    if (entry && state.destinations.has(square)) {
      const wasSelected = this.selected === square;
      this.selected = square;
      this.drag = {
        from: square,
        entry,
        x: event.clientX,
        y: event.clientY,
        id: event.pointerId,
        active: false,
        wasSelected,
        lastX: event.clientX,
        lastY: event.clientY,
        tx: 0,
        ty: 0,
        gx: 0,
        gy: 0,
        rot: 0,
        rotTarget: 0,
      };
      this.root.setPointerCapture(event.pointerId);
    } else {
      if (this.selected !== undefined && !this.entries.has(square)) this.handlers.onIllegal?.();
      this.selected = undefined;
    }
    this.drawSquares();
  };

  /** Right button down: a mark on this square, or the start of an arrow if the pointer moves to another square. */
  private beginSketch(event: PointerEvent): void {
    if (this.drag || this.sketch) return;
    const square = this.squareFromEvent(event);
    this.sketch = { id: event.pointerId, from: square, to: square, color: shapeColorFor(event) };
    this.root.setPointerCapture(event.pointerId);
    this.drawSquares();
    this.drawShapes();
  }

  private moveSketch(event: PointerEvent): void {
    const sketch = this.sketch;
    if (sketch?.id !== event.pointerId) return;
    const over = this.squareFromEvent(event);
    if (over === sketch.to) return;
    sketch.to = over;
    this.drawSquares();
    this.drawShapes();
  }

  private endSketch(event: PointerEvent, keep: boolean): void {
    const sketch = this.sketch;
    if (sketch?.id !== event.pointerId) return;
    if (this.root.hasPointerCapture(event.pointerId))
      this.root.releasePointerCapture(event.pointerId);
    if (keep) this.shapes = [...this.visibleShapes()];
    this.sketch = undefined;
    this.drawSquares();
    this.drawShapes();
  }

  private readonly onPointerMove = (event: PointerEvent): void => {
    this.moveSketch(event);
    const drag = this.drag;
    if (drag?.id !== event.pointerId) return;
    if (!drag.active) {
      if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < DRAG_THRESHOLD) return;
      drag.active = true;
      drag.entry.el.classList.add('dragging');
      const start = this.pointInBoard(event);
      drag.tx = drag.gx = start.x;
      drag.ty = drag.gy = start.y;
      drag.lastX = event.clientX;
      drag.lastY = event.clientY;
      this.paintDrag(drag);
    }
    const dx = event.clientX - drag.lastX;
    const dy = event.clientY - drag.lastY;
    drag.lastX = event.clientX;
    drag.lastY = event.clientY;
    // A finger moves in smaller steps per event than a mouse, so the lean is stronger on touch.
    const touch = event.pointerType !== 'mouse';
    const gain = touch ? 2.6 : 1;
    if (Math.hypot(dx, dy) > (touch ? 0.5 : 1.2))
      drag.rotTarget =
        Math.max(-TILT_MAX_X, Math.min(TILT_MAX_X, dx * 1.1 * gain)) +
        Math.max(-TILT_MAX_Y, Math.min(TILT_MAX_Y, dy * 0.35 * gain));
    const point = this.pointInBoard(event);
    drag.tx = point.x;
    drag.ty = point.y;
    this.startDragLoop();
    const over = this.squareFromEvent(event);
    const target = this.legal(drag.from, over) ? over : undefined;
    if (target !== this.hover) {
      this.hover = target;
      this.drawSquares();
    }
  };

  private readonly onPointerUp = (event: PointerEvent): void => {
    this.endSketch(event, true);
    const drag = this.drag;
    if (drag?.id !== event.pointerId) return;
    if (this.root.hasPointerCapture(event.pointerId))
      this.root.releasePointerCapture(event.pointerId);
    if (!drag.active) {
      this.drag = undefined;
      if (drag.wasSelected) {
        this.selected = undefined;
        this.drawSquares();
      }
      return;
    }
    const target = this.squareFromEvent(event);
    if (this.legal(drag.from, target)) this.commit(drag.from, target, true);
    else {
      if (target !== drag.from) this.handlers.onIllegal?.();
      this.endDrag(true);
    }
  };

  private readonly onPointerCancel = (event: PointerEvent): void => {
    this.endSketch(event, false);
    if (event.pointerId === this.drag?.id) this.endDrag(true);
  };

  /** Stops a drag without a move; the piece glides back. */
  private endDrag(snapBack: boolean): void {
    const drag = this.drag;
    this.drag = undefined;
    this.hover = undefined;
    if (!drag) return;
    this.stopDragLoop();
    drag.entry.el.classList.remove('dragging');
    drag.entry.el.style.removeProperty('--tilt');
    if (snapBack) {
      // A piece that was dropped before still carries `instant`, which would make it jump back.
      drag.entry.el.classList.remove('instant');
      drag.entry.el.classList.add('moving', 'returning');
      this.later(() => {
        drag.entry.el.classList.remove('moving', 'returning');
      }, ANIMATION_MS + 40);
    }
    this.place(drag.entry.el, drag.from);
    this.drawSquares();
  }

  private commit(from: Square, to: Square, dropped: boolean): void {
    const drag = this.drag;
    this.drag = undefined;
    this.hover = undefined;
    this.selected = undefined;
    if (dropped && drag) {
      // The piece is already where the person let go: put it on the target square without sliding.
      const entry = drag.entry;
      this.stopDragLoop();
      entry.el.classList.remove('dragging');
      entry.el.style.removeProperty('--tilt');
      entry.el.classList.add('instant');
      this.place(entry.el, to);
      const taken = this.entries.get(to);
      if (taken && taken !== entry) {
        if (this.state?.animate === false) taken.el.remove();
        else this.takePiece(taken.el, to, from, 0);
      }
      this.entries.delete(from);
      this.entries.set(to, entry);
    }
    this.drawSquares();
    this.handlers.onMove(from, to);
  }
}
