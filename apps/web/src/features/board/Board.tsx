import { useSignalEffect, type ReadonlySignal } from '@preact/signals';
import type { Color, Position, Role, Square } from '@chezz/core';
import { useEffect, useId, useRef, useState } from 'preact/hooks';
import { t, tKey } from '../../i18n';
import { feedback } from '../../audio/feedback';
import { settings } from '../../storage/settings';
import { BoardView, type BoardArrow, type BoardBadge, type BoardPiece } from './board-view';
import { cellOf } from './geometry';

const PROMOTIONS: readonly Role[] = ['queen', 'knight', 'rook', 'bishop'];

/** What the board needs from whatever owns the position: a game being played, or an analysis. */
export interface BoardController {
  readonly snapshot: ReadonlySignal<{
    position: Position;
    turn: Color;
    lastMove: [Square, Square] | undefined;
    check: Square | undefined;
  }>;
  readonly flipped: ReadonlySignal<boolean>;
  /** Arrows to draw over the pieces. */
  readonly arrows?: ReadonlySignal<readonly BoardArrow[]>;
  /** A mark on one square (the rating of the last move in a reviewed game). */
  readonly badge?: ReadonlySignal<BoardBadge | undefined>;
  /** Legal destinations of the pieces the person may move now; empty when the board is read-only. */
  destinations(): Map<Square, Square[]>;
  move(from: Square, to: Square, promotion?: Role): 'played' | 'needs-promotion' | 'rejected';
}

interface BoardProps {
  session: BoardController;
}

export function Board({ session }: BoardProps) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<BoardView | null>(null);
  const first = useRef(true);
  const [promotion, setPromotion] = useState<{ from: Square; to: Square } | undefined>();
  /** The sentence for the screen reader. */
  const [said, setSaid] = useState('');
  /** The promotion was asked for from the keyboard, which therefore goes back to the board afterwards. */
  const fromKeys = useRef(false);
  const helpId = useId();
  const orientation: Color = session.flipped.value ? 'black' : 'white';

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const board = new BoardView(el, {
      onMove: (from, to) => {
        const result = session.move(from, to);
        if (result === 'needs-promotion') {
          fromKeys.current = document.activeElement === el;
          setPromotion({ from, to });
        } else if (result === 'rejected') board.refresh();
      },
      onIllegal: () => {
        feedback('illegal');
      },
      onAnnounce: (text) => {
        // The same sentence twice in a row is only read again if the text differs.
        setSaid((before) => (before === text ? `${text}\u00a0` : text));
      },
    });
    el.setAttribute('aria-describedby', helpId);
    view.current = board;
    return () => {
      board.destroy();
      view.current = null;
    };
  }, [session, helpId]);

  useSignalEffect(() => {
    const board = view.current;
    if (!board) return;
    const snapshot = session.snapshot.value;
    const flipped = session.flipped.value;
    const config = settings.value;
    const pieces = new Map<Square, BoardPiece>();
    for (const [square, piece] of snapshot.position.board)
      pieces.set(square, { color: piece.color, role: piece.role });
    board.update({
      pieces,
      orientation: flipped ? 'black' : 'white',
      lastMove: snapshot.lastMove,
      check: snapshot.check,
      destinations: session.destinations(),
      showDestinations: config.legalMoves,
      coordinates: config.coordinates,
      animate: config.animations && !first.current,
      motion: config.animations,
      label: tKey(`play.turn.${snapshot.turn}`),
    });
    first.current = false;
  });

  // Arrows follow the engine, which reports far more often than the position changes; they use their own path so
  // that an update never interrupts a piece being dragged.
  useSignalEffect(() => {
    view.current?.setArrows(session.arrows?.value ?? []);
  });

  useSignalEffect(() => {
    view.current?.setBadge(session.badge?.value);
  });

  const choose = (role: Role): void => {
    const pending = promotion;
    setPromotion(undefined);
    if (pending && session.move(pending.from, pending.to, role) !== 'played')
      view.current?.refresh();
    if (fromKeys.current) host.current?.focus();
  };
  const cancel = (): void => {
    setPromotion(undefined);
    view.current?.refresh();
    if (fromKeys.current) host.current?.focus();
  };

  return (
    <div class="board-frame">
      <div ref={host} />
      <p id={helpId} class="visually-hidden">
        {t('board.help')}
      </p>
      <p class="visually-hidden" aria-live="polite">
        {said}
      </p>
      {promotion ? (
        <PromotionPicker
          square={promotion.to}
          orientation={orientation}
          color={session.snapshot.value.turn}
          onChoose={choose}
          onCancel={cancel}
        />
      ) : null}
    </div>
  );
}

interface PickerProps {
  square: Square;
  orientation: Color;
  color: Color;
  onChoose: (role: Role) => void;
  onCancel: () => void;
}

/** Four pieces stacked on the promotion file, starting at the edge of the board. */
function PromotionPicker({ square, orientation, color, onChoose, onCancel }: PickerProps) {
  const { col, row } = cellOf(square, orientation);
  const fromTop = row === 0;
  const keep = useRef<HTMLDivElement>(null);
  useEffect(() => {
    keep.current?.querySelector('button')?.focus();
  }, []);
  return (
    <div
      class="promotion"
      role="dialog"
      aria-label={t('promotion.title')}
      onClick={onCancel}
      onKeyDown={(event) => {
        if (event.key === 'Escape') onCancel();
        else if (event.key.startsWith('Arrow')) {
          // Up and down walk the four pieces as they are drawn; the arrows never reach the game behind.
          const choices = [...(keep.current?.querySelectorAll('button') ?? [])];
          const at = choices.indexOf(document.activeElement as HTMLButtonElement);
          const down = fromTop ? 1 : -1;
          const by = event.key === 'ArrowDown' ? down : event.key === 'ArrowUp' ? -down : 0;
          choices[(at + by + choices.length) % choices.length]?.focus();
        } else return;
        event.preventDefault();
        event.stopPropagation();
      }}
    >
      <div
        ref={keep}
        class={`promotion-list ${fromTop ? 'from-top' : 'from-bottom'}`}
        style={{ left: `${col * 12.5}%` }}
        onClick={(event) => {
          event.stopPropagation();
        }}
      >
        {PROMOTIONS.map((role) => (
          <button
            type="button"
            class="promotion-choice"
            key={role}
            title={tKey(`piece.${role}`)}
            aria-label={tKey(`piece.${role}`)}
            onClick={() => {
              onChoose(role);
            }}
          >
            <div class={`piece static ${color} ${role}`}>
              <svg class="piece-art" viewBox="0 0 100 100" aria-hidden="true">
                <use href={`#pc-${role}`} />
              </svg>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
