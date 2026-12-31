import { watchPictures } from '../board/pictures';
import { Game, type Color, type Role, type Square } from '@chezz/core';
import { pieceSetById, pieceSvg, type PieceColors } from '@chezz/pieces';
import { useMemo, useState } from 'preact/hooks';
import { t, tKey } from '../../i18n';
import { CSS_PIECE_COLORS } from '../../storage/colors';
import { settings } from '../../storage/settings';
import { startDrag, wasDragged } from './drag';
import { OpeningPicker } from './OpeningPicker';
import { Dialog } from '../../ui/Dialog';
import { Collapse } from '../../ui/Morph';
import { Icon } from '../../ui/Icon';
import { Segmented } from '../../ui/Segmented';
import { Switch } from '../../ui/Switch';
import { toast } from '../../ui/toast';
import { fileLetter, isDark, nameOf, squareAt } from '../board/geometry';
import { copyText } from '../play/board-image';
import {
  ROLES,
  emptyState,
  enPassantFiles,
  fenOf,
  possibleCastling,
  startState,
  stateFromFen,
  type EditorPiece,
  type EditorStart,
  type EditorState,
  type Placement,
} from './model';

const WHITE: PieceColors = CSS_PIECE_COLORS.white;
const BLACK: PieceColors = CSS_PIECE_COLORS.black;

/** What the next click on the board does. */
type Tool = { kind: 'move' } | { kind: 'erase' } | { kind: 'piece'; piece: EditorPiece };

export type { EditorStart };

interface EditorDialogProps {
  start?: EditorStart;
  /** The position on the board the editor was opened from; "Load current" puts it back. Left out where there is none. */
  current?: EditorState | undefined;
  onClose: () => void;
  onAnalyse: (game: Game) => void;
  /** Left out where playing from a position is not offered. */
  onPlay?: ((game: Game) => void) | undefined;
}

const sameTool = (a: Tool, b: Tool): boolean =>
  a.kind === b.kind &&
  (a.kind !== 'piece' ||
    (b.kind === 'piece' && a.piece.color === b.piece.color && a.piece.role === b.piece.role));

/** Set up any position: place and move pieces, choose whose turn it is, the castling rights and en passant, or paste a FEN. */
type HelpKey = 'castling' | 'enPassant' | 'halfmove' | 'fullmove';

/** A field title that explains itself: hover shows the explanation, and a tap (or click) on the title opens it below. */
function HelpTitle({
  k,
  tip,
  onToggle,
}: {
  k: HelpKey;
  tip: { key: HelpKey; open: boolean };
  onToggle: (key: HelpKey) => void;
}) {
  const open = tip.open && tip.key === k;
  return (
    <button
      type="button"
      class={`ed-help${open ? ' open' : ''}`}
      title={t(`editor.${k}.tip`)}
      aria-expanded={open}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        onToggle(k);
      }}
    >
      <span>{t(`editor.${k}`)}</span>
      <span class="ed-help-mark" aria-hidden="true">
        ?
      </span>
    </button>
  );
}

export function EditorDialog({ start, current, onClose, onAnalyse, onPlay }: EditorDialogProps) {
  watchPictures();
  const [state, setState] = useState<EditorState>(start?.state ?? emptyState());
  const [tool, setTool] = useState<Tool>({ kind: 'move' });
  const [selected, setSelected] = useState<Square | undefined>();
  const [orientation, setOrientation] = useState<Color>(start?.flipped ? 'black' : 'white');
  const [clusters, setClusters] = useState<readonly number[] | undefined>(start?.clusters);
  const [similar, setSimilar] = useState(true);
  const [draft, setDraft] = useState<string | undefined>();
  /** The square a piece is being dragged from, and the square under it (for the highlights). */
  const [dragFrom, setDragFrom] = useState<Square | undefined>();
  const [hoverSq, setHoverSq] = useState<Square | undefined>();
  /** Which explanation is open (tap a title to open it; hover shows it as a tooltip). */
  const [tip, setTip] = useState<{ key: HelpKey; open: boolean }>({ key: 'castling', open: false });
  const set = pieceSetById(settings.value.pieceSet);

  const fen = useMemo(() => fenOf(state), [state]);
  const parsed = useMemo(() => Game.fromFen(fen), [fen]);
  const possible = possibleCastling(state.pieces);
  const epFiles = enPassantFiles(state.pieces, state.turn);

  const change = (next: Partial<EditorState>): void => {
    setState((s) => ({ ...s, ...next }));
    setDraft(undefined);
  };
  const setPieces = (pieces: Placement): void => {
    change({ pieces });
  };
  const withPiece = (square: Square, piece: EditorPiece | undefined): Placement => {
    const next = [...state.pieces];
    next[square] = piece;
    return next;
  };

  /** Squares that share the selected square's look (only for positions read from a picture). */
  const twins = (square: Square): Square[] => {
    const id = clusters?.[square] ?? -1;
    if (id < 0) return [];
    return state.pieces.flatMap((_, i) => (clusters?.[i] === id && state.pieces[i] ? [i] : []));
  };

  const movePiece = (from: Square, to: Square): void => {
    const moving = state.pieces[from];
    const next = [...state.pieces];
    next[from] = undefined;
    next[to] = moving;
    setPieces(next);
    if (clusters && moving) {
      const moved = [...clusters];
      moved[to] = moved[from] ?? -1;
      moved[from] = -1;
      setClusters(moved);
    }
  };

  const click = (square: Square): void => {
    if (wasDragged()) return;
    const here = state.pieces[square];
    if (tool.kind === 'erase') {
      setPieces(withPiece(square, undefined));
      return;
    }
    if (tool.kind === 'piece') {
      setPieces(
        withPiece(
          square,
          here && sameTool({ kind: 'piece', piece: here }, tool) ? undefined : tool.piece,
        ),
      );
      return;
    }
    // Move tool: pick a piece up, then put it down on another square.
    if (selected === undefined) {
      if (here) setSelected(square);
      return;
    }
    if (selected === square) {
      setSelected(undefined);
      return;
    }
    movePiece(selected, square);
    setSelected(undefined);
  };

  const choose = (piece: EditorPiece): void => {
    if (wasDragged()) return;
    if (selected !== undefined && state.pieces[selected]) {
      // A piece is picked up: the palette changes what it is, and what its look-alikes are.
      const targets = similar ? twins(selected) : [selected];
      const next = [...state.pieces];
      for (const square of targets.length > 0 ? targets : [selected]) next[square] = piece;
      setPieces(next);
      return;
    }
    setTool((current) =>
      sameTool(current, { kind: 'piece', piece }) ? { kind: 'move' } : { kind: 'piece', piece },
    );
  };

  const beginDrag = (event: PointerEvent, piece: EditorPiece, from: Square | 'tray'): void => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const svg = pieceSvg(set, set.pieces[piece.role], piece.color === 'white' ? WHITE : BLACK, 100);
    startDrag(event, svg, {
      onStart: () => {
        if (from !== 'tray') setDragFrom(from);
      },
      onHover: setHoverSq,
      onEnd: (target) => {
        setDragFrom(undefined);
        setHoverSq(undefined);
        if (from === 'tray') {
          if (target !== undefined) setPieces(withPiece(target, piece));
          return;
        }
        // Let go off the board: the piece is taken off. Onto another square: it moves there.
        if (target === undefined) setPieces(withPiece(from, undefined));
        else if (target !== from) movePiece(from, target);
        setSelected(undefined);
      },
    });
  };

  const toggleTip = (key: HelpKey): void => {
    setTip((current) => ({ key, open: current.key === key ? !current.open : true }));
  };
  const canRemove = selected !== undefined && state.pieces[selected] !== undefined;

  const clearAll = (): void => {
    setState(emptyState());
    setClusters(undefined);
    setSelected(undefined);
    setDraft(undefined);
  };
  const reset = (): void => {
    setState(startState());
    setClusters(undefined);
    setSelected(undefined);
    setDraft(undefined);
  };
  const loadCurrent = (): void => {
    if (!current) return;
    setState(current);
    setClusters(undefined);
    setSelected(undefined);
    setDraft(undefined);
  };
  const rowOf = (color: Color): EditorPiece[] => ROLES.map((role) => ({ color, role }));
  const roleName = (role: Role): string => t(`piece.${role}`);
  const selectedTwins = selected !== undefined ? twins(selected).length : 0;

  const board = [];
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const square = squareAt(col, row, orientation);
      const piece = state.pieces[square];
      const label = `${nameOf(square)}${piece ? `, ${t(`play.${piece.color}`)} ${roleName(piece.role).toLowerCase()}` : ''}`;
      board.push(
        <button
          key={square}
          type="button"
          data-square={square}
          class={`ed-sq${isDark(square) ? ' dark' : ''}${selected === square ? ' selected' : ''}${dragFrom === square ? ' drag-origin' : ''}${hoverSq === square ? ' drop' : ''}${
            selectedTwins > 1 && selected !== undefined && twins(selected).includes(square)
              ? ' twin'
              : ''
          }`}
          aria-label={label}
          onPointerDown={(event) => {
            if (piece) beginDrag(event, piece, square);
          }}
          onClick={() => {
            click(square);
          }}
        >
          {piece ? (
            <span
              class="ed-piece"
              aria-hidden="true"
              dangerouslySetInnerHTML={{
                __html: pieceSvg(
                  set,
                  set.pieces[piece.role],
                  piece.color === 'white' ? WHITE : BLACK,
                  100,
                ),
              }}
            />
          ) : null}
        </button>,
      );
    }
  }

  const submit = (action: (game: Game) => void): void => {
    if (parsed.ok) action(parsed.value);
  };

  return (
    <Dialog
      title={t('editor.title')}
      subtitle={start?.note ?? t('editor.hint')}
      onClose={onClose}
      wide
      actions={
        <>
          {onPlay ? (
            <button
              type="button"
              class="btn"
              disabled={!parsed.ok}
              title={t('analysis.import.play.tip')}
              onClick={() => {
                submit(onPlay);
              }}
            >
              {t('analysis.import.play')}
            </button>
          ) : null}
          <button
            type="button"
            class="btn primary"
            disabled={!parsed.ok}
            title={t('analysis.import.open.tip')}
            onClick={() => {
              submit(onAnalyse);
            }}
          >
            {t('analysis.import.open')}
          </button>
        </>
      }
    >
      <div class="editor">
        <div class="ed-frame">
          <div class="ed-ranks" aria-hidden="true">
            {Array.from({ length: 8 }, (_, i) => (
              <span key={i}>{orientation === 'white' ? 8 - i : i + 1}</span>
            ))}
          </div>
          <div class="ed-board" role="group" aria-label={t('editor.board')}>
            {board}
          </div>
          <div class="ed-files" aria-hidden="true">
            {Array.from({ length: 8 }, (_, i) => (
              <span key={i}>{fileLetter(orientation === 'white' ? i : 7 - i)}</span>
            ))}
          </div>
        </div>
        <div class="ed-side">
          <div class="ed-palette" role="toolbar" aria-label={t('editor.palette')}>
            {(['white', 'black'] as const).map((color) => (
              <div class="ed-row" key={color}>
                {rowOf(color).map((piece) => {
                  const active = tool.kind === 'piece' && sameTool(tool, { kind: 'piece', piece });
                  return (
                    <button
                      key={piece.role}
                      type="button"
                      class={`ed-tool${active ? ' on' : ''}`}
                      title={`${t(`play.${color}`)} ${roleName(piece.role).toLowerCase()}`}
                      aria-label={`${t(`play.${color}`)} ${roleName(piece.role).toLowerCase()}`}
                      aria-pressed={active}
                      onPointerDown={(event) => {
                        beginDrag(event, piece, 'tray');
                      }}
                      onClick={() => {
                        choose(piece);
                      }}
                      dangerouslySetInnerHTML={{
                        __html: pieceSvg(
                          set,
                          set.pieces[piece.role],
                          color === 'white' ? WHITE : BLACK,
                          100,
                        ),
                      }}
                    />
                  );
                })}
              </div>
            ))}
            <div class="ed-row tools">
              <button
                type="button"
                class={`btn small${tool.kind === 'move' ? ' on' : ''}`}
                title={t('editor.move.tip')}
                aria-pressed={tool.kind === 'move'}
                onClick={() => {
                  setTool({ kind: 'move' });
                }}
              >
                {t('editor.move')}
              </button>
              <button
                type="button"
                class={`btn small${tool.kind === 'erase' ? ' on' : ''}`}
                title={t('editor.erase.tip')}
                aria-pressed={tool.kind === 'erase'}
                onClick={() => {
                  setTool((current) =>
                    current.kind === 'erase' ? { kind: 'move' } : { kind: 'erase' },
                  );
                  setSelected(undefined);
                }}
              >
                <Icon name="trash" />
                <span>{t('editor.erase')}</span>
              </button>
              <button
                type="button"
                class="btn small"
                disabled={!canRemove}
                onClick={() => {
                  if (selected === undefined) return;
                  const targets = similar ? twins(selected) : [selected];
                  const next = [...state.pieces];
                  for (const square of targets.length > 0 ? targets : [selected])
                    next[square] = undefined;
                  setPieces(next);
                  setSelected(undefined);
                }}
              >
                {t('editor.remove')}
              </button>
            </div>
          </div>

          {clusters ? (
            <div
              class={`ed-similar${selectedTwins > 1 ? '' : ' idle'}`}
              aria-hidden={selectedTwins <= 1}
              {...{ inert: selectedTwins <= 1 }}
            >
              <Switch
                label={t('editor.similar', { n: Math.max(selectedTwins, 2) })}
                tip={t('editor.similar.tip')}
                checked={similar}
                onChange={setSimilar}
              />
            </div>
          ) : null}

          <div class="ed-options">
            <Segmented<Color>
              compact
              label={t('editor.turn')}
              value={state.turn}
              options={[
                { value: 'white', label: t('play.white') },
                { value: 'black', label: t('play.black') },
              ]}
              onChange={(turn) => {
                change({ turn });
              }}
            />
            <fieldset class="ed-castling">
              <legend>
                <HelpTitle k="castling" tip={tip} onToggle={toggleTip} />
              </legend>
              {(
                [
                  ['K', 'editor.castle.K'],
                  ['Q', 'editor.castle.Q'],
                  ['k', 'editor.castle.k'],
                  ['q', 'editor.castle.q'],
                ] as const
              ).map(([right, key]) => (
                <label key={right} class={`ed-check${possible[right] ? '' : ' off'}`}>
                  <input
                    type="checkbox"
                    disabled={!possible[right]}
                    checked={possible[right] && state.castling[right]}
                    onChange={(event) => {
                      change({
                        castling: { ...state.castling, [right]: event.currentTarget.checked },
                      });
                    }}
                  />
                  <span>{tKey(key)}</span>
                </label>
              ))}
            </fieldset>
            <div class="ed-numbers">
              <label>
                <HelpTitle k="enPassant" tip={tip} onToggle={toggleTip} />
                <select
                  class="input"
                  value={
                    state.enPassant !== undefined && epFiles.includes(state.enPassant)
                      ? String(state.enPassant)
                      : ''
                  }
                  disabled={epFiles.length === 0}
                  title={epFiles.length === 0 ? t('editor.enPassant.none') : undefined}
                  onChange={(event) => {
                    const value = event.currentTarget.value;
                    change({ enPassant: value === '' ? undefined : Number(value) });
                  }}
                >
                  <option value="">{t('editor.none')}</option>
                  {epFiles.map((file) => (
                    <option key={file} value={String(file)}>
                      {fileLetter(file)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <HelpTitle k="halfmove" tip={tip} onToggle={toggleTip} />
                <input
                  type="number"
                  class="input"
                  min={0}
                  max={150}
                  value={state.halfmove}
                  onInput={(event) => {
                    change({
                      halfmove: Math.max(0, Math.min(150, Number(event.currentTarget.value) || 0)),
                    });
                  }}
                />
              </label>
              <label>
                <HelpTitle k="fullmove" tip={tip} onToggle={toggleTip} />
                <input
                  type="number"
                  class="input"
                  min={1}
                  max={999}
                  value={state.fullmove}
                  onInput={(event) => {
                    change({
                      fullmove: Math.max(1, Math.min(999, Number(event.currentTarget.value) || 1)),
                    });
                  }}
                />
              </label>
            </div>
            <Collapse open={tip.open}>
              <p class="ed-tip" role="note">
                {t(`editor.${tip.key}.tip`)}
              </p>
            </Collapse>
          </div>

          <div class={`ed-actions${current ? ' four' : ''}`}>
            <button type="button" class="btn small" title={t('editor.start.tip')} onClick={reset}>
              {t('editor.start')}
            </button>
            {current ? (
              <button
                type="button"
                class="btn small"
                title={t('editor.current.tip')}
                onClick={loadCurrent}
              >
                {t('editor.current')}
              </button>
            ) : null}
            <button type="button" class="btn small" onClick={clearAll}>
              {t('editor.clear')}
            </button>
            <button
              type="button"
              class="btn small"
              title={t('action.flip.tip')}
              onClick={() => {
                setOrientation((o) => (o === 'white' ? 'black' : 'white'));
              }}
            >
              <Icon name="flip" />
              <span>{t('action.flip')}</span>
            </button>
          </div>

          <OpeningPicker
            onPick={(next) => {
              setState(next);
              setDraft(undefined);
              setSelected(undefined);
              setClusters(undefined);
            }}
          />

          <label class="ed-fen">
            <span>FEN</span>
            <div class="ed-fen-row">
              <input
                class="input"
                spellcheck={false}
                autocomplete="off"
                value={draft ?? fen}
                aria-invalid={!parsed.ok}
                onInput={(event) => {
                  const text = event.currentTarget.value;
                  setDraft(text);
                  const read = stateFromFen(text);
                  if (read) {
                    setState(read);
                    setClusters(undefined);
                    setSelected(undefined);
                  }
                }}
              />
              <button
                type="button"
                class="btn small"
                title={t('export.copy', { what: 'FEN' })}
                onClick={() => {
                  void copyText(fen).then((done) => {
                    toast(done ? t('export.copied', { what: 'FEN' }) : t('export.copyFailed'));
                  });
                }}
              >
                <Icon name="copy" />
              </button>
            </div>
          </label>
          {!parsed.ok ? (
            <p class="form-error" role="status">
              {tKey(`analysis.fen.${parsed.error}`)}
            </p>
          ) : null}
        </div>
      </div>
    </Dialog>
  );
}
