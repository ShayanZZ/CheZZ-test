import { fenOf, type Game } from '@chezz/core';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { t, tKey } from '../../i18n';
import { Dialog } from '../../ui/Dialog';
import { Icon } from '../../ui/Icon';
import { Collapse } from '../../ui/Morph';
import { PositionView } from '../../ui/PositionView';
import { Segmented } from '../../ui/Segmented';
import { squaresOfUci } from '../board/geometry';
import { EditorDialog, type EditorStart } from '../editor/EditorDialog';
import { stateFromFen } from '../editor/model';
import { parseGameInput, type GameInput } from './import';
import { countPieces, editorStart, readPicture, resultOf, type ImageResult } from './picture';

interface ImportDialogProps {
  onClose: () => void;
  /** Called with the game that was read, how many games the text held and what was skipped. */
  onOpen: (input: Extract<GameInput, { ok: true }>) => void;
  /** When given, the dialog also offers to play on from the imported game or position. */
  onPlay?: (input: Extract<GameInput, { ok: true }>) => void;
}

type Input = Extract<GameInput, { ok: true }>;

const asInput = (game: Game): Input => ({ ok: true, game, warnings: [], gameCount: 1 });

/**
 * One place to bring a game in: paste or drop a PGN, a FEN or a picture of a board (anywhere in the window), or choose
 * a file. As soon as something is recognised the board it holds is shown, with the same buttons for every kind of input.
 */
export function ImportDialog({ onClose, onOpen, onPlay }: ImportDialogProps) {
  const [text, setText] = useState('');
  const [picture, setPicture] = useState<ImageResult | undefined>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const [dragging, setDragging] = useState(false);
  const [editing, setEditing] = useState<EditorStart | undefined>();
  const file = useRef<HTMLInputElement>(null);
  /** Guards against a slow reading finishing after something newer was pasted. */
  const ticket = useRef(0);

  const useText = (value: string): void => {
    ticket.current++;
    setBusy(false);
    setPicture(undefined);
    setText(value);
    setError(undefined);
  };

  const usePicture = async (blob: Blob): Promise<void> => {
    const mine = ++ticket.current;
    setBusy(true);
    setError(undefined);
    setPicture(undefined);
    setText('');
    const result = await readPicture(blob);
    if (mine !== ticket.current) return;
    setBusy(false);
    if (typeof result === 'string')
      setError(t(result === 'noBoard' ? 'image.noBoard' : 'image.unreadable'));
    else setPicture(result);
  };

  const load = async (chosen: File | undefined): Promise<void> => {
    if (!chosen) return;
    if (chosen.type.startsWith('image/')) {
      await usePicture(chosen);
      return;
    }
    try {
      useText(await chosen.text());
    } catch {
      setError(t('analysis.import.fileError'));
    }
  };

  const detected = useMemo(() => parseGameInput(text), [text]);

  // Text, pictures and files can be pasted or dropped anywhere in the window, not only on the box.
  useEffect(() => {
    const onPaste = (event: ClipboardEvent): void => {
      const image = [...(event.clipboardData?.files ?? [])].find((f) =>
        f.type.startsWith('image/'),
      );
      if (image) {
        event.preventDefault();
        void usePicture(image);
        return;
      }
      if (event.target instanceof HTMLTextAreaElement) return;
      const pasted = event.clipboardData?.getData('text');
      if (!pasted) return;
      event.preventDefault();
      useText(pasted);
    };
    const onDragOver = (event: DragEvent): void => {
      if (event.dataTransfer?.types.includes('Files')) event.preventDefault();
    };
    const onDrop = (event: DragEvent): void => {
      const dropped = event.dataTransfer?.files[0];
      if (!dropped) return;
      event.preventDefault();
      void load(dropped);
    };
    document.addEventListener('paste', onPaste);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('drop', onDrop);
    return () => {
      document.removeEventListener('paste', onPaste);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('drop', onDrop);
    };
  }, []);

  /** What was recognised, whatever it came from: the board to show, a line about it, and the editor's start. */
  const found = useMemo(() => {
    if (picture) {
      const { found: pieces, unsure } = countPieces(picture);
      return {
        placement: picture.pieces,
        lastMove: undefined,
        summary: `${t('image.found', { n: pieces })}${unsure > 0 ? ` ${t('image.unsure', { n: unsure })}` : ''}`,
        start: () => editorStart(picture),
      };
    }
    if (!detected.ok) return undefined;
    const { game } = detected;
    const line = game.tree.mainline();
    const last = line[line.length - 1] ?? game.tree.root;
    const position = game.position(last);
    return {
      placement: position,
      lastMove: line.length > 0 ? squaresOfUci(last.uci) : undefined,
      summary:
        line.length === 0
          ? t('analysis.import.detect.fen')
          : t('analysis.import.detect.pgn', { n: line.length }),
      start: (): EditorStart => {
        const state = stateFromFen(fenOf(position));
        return state ? { state } : {};
      },
    };
  }, [picture, detected]);

  /** The game to open: from the picture (when it is a legal position) or from the text. */
  const input: Input | undefined = picture
    ? picture.game
      ? asInput(picture.game)
      : undefined
    : detected.ok
      ? detected
      : undefined;

  let message: string | undefined = error;
  if (!message && !picture && text.trim() !== '' && !detected.ok) {
    message =
      detected.error === 'fen'
        ? tKey(`analysis.fen.${detected.issue}`)
        : t(detected.error === 'empty' ? 'analysis.import.empty' : 'analysis.import.invalid');
  }
  const status = busy
    ? t('image.reading')
    : found
      ? found.summary
      : text.trim() === ''
        ? t('analysis.import.detect.idle')
        : t('analysis.import.detect.none');
  const gameCount = !picture && detected.ok ? detected.gameCount : 0;

  if (editing) {
    return (
      <EditorDialog
        start={editing}
        onClose={onClose}
        onAnalyse={(game) => {
          onOpen(asInput(game));
        }}
        onPlay={
          onPlay
            ? (game) => {
                onPlay(asInput(game));
              }
            : undefined
        }
      />
    );
  }

  return (
    <Dialog
      title={t('analysis.import.title')}
      subtitle={t('analysis.import.hint')}
      onClose={onClose}
      wide
      actions={
        <>
          <button
            type="button"
            class="btn"
            title={t('analysis.import.edit.tip')}
            disabled={!found}
            onClick={() => {
              if (found) setEditing(found.start());
            }}
          >
            {t('analysis.import.edit')}
          </button>
          {onPlay ? (
            <button
              type="button"
              class="btn"
              title={t('analysis.import.play.tip')}
              disabled={!input}
              onClick={() => {
                if (input) onPlay(input);
              }}
            >
              {t('analysis.import.play')}
            </button>
          ) : null}
          <button
            type="button"
            class="btn primary"
            title={t('analysis.import.open.tip')}
            disabled={!input}
            onClick={() => {
              if (input) onOpen(input);
            }}
          >
            {t('analysis.import.open')}
          </button>
        </>
      }
    >
      <label class={`import-drop${dragging ? ' dragging' : ''}`}>
        <span class="visually-hidden">{t('analysis.import.label')}</span>
        <textarea
          class="import-text"
          rows={4}
          spellcheck={false}
          autocomplete="off"
          placeholder={t('analysis.import.placeholder')}
          value={text}
          onInput={(event) => {
            useText(event.currentTarget.value);
          }}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => {
            setDragging(false);
          }}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            void load(event.dataTransfer?.files[0]);
          }}
        />
        {dragging ? <span class="import-drop-hint">{t('analysis.import.drop')}</span> : null}
      </label>
      <div class="import-actions">
        <button
          type="button"
          class="btn"
          title={t('analysis.import.file.tip')}
          onClick={() => file.current?.click()}
        >
          <Icon name="folder" />
          <span>{t('analysis.import.file')}</span>
        </button>
        <input
          ref={file}
          type="file"
          accept=".pgn,.fen,.txt,text/plain,application/x-chess-pgn,image/png,image/jpeg,image/webp,image/gif,image/bmp"
          hidden
          onChange={(event) => {
            void load(event.currentTarget.files?.[0]);
            event.currentTarget.value = '';
          }}
        />
        <p
          class={`import-status${found ? ' ok' : ''}${!found && !busy && text.trim() !== '' ? ' none' : ''}`}
          role="status"
        >
          {busy ? <span class="img-spin" aria-hidden="true" /> : null} {status}
        </p>
        {gameCount > 1 && !message ? (
          <p class="chip-note" role="status">
            {t('analysis.import.manyGames', { n: gameCount })}
          </p>
        ) : null}
      </div>
      {message ? (
        <p class="form-error" role="alert">
          {message}
        </p>
      ) : null}
      <Collapse open={Boolean(found)}>
        {found ? (
          <div class="import-preview">
            <PositionView
              position={found.placement}
              lastMove={found.lastMove}
              orientation={picture?.flipped ? 'black' : 'white'}
              coordinates
              label={t('analysis.import.preview')}
            />
            <div class="import-preview-meta">
              <p class="import-preview-title">{t('analysis.import.preview')}</p>
              {picture ? (
                <>
                  <Segmented<'white' | 'black'>
                    compact
                    label={t('image.bottom')}
                    value={picture.flipped ? 'black' : 'white'}
                    options={[
                      { value: 'white', label: t('play.white') },
                      { value: 'black', label: t('play.black') },
                    ]}
                    onChange={(side) => {
                      void resultOf(picture.detection, side === 'black').then(setPicture);
                    }}
                  />
                  <code class="img-fen">{picture.fen}</code>
                  {picture.issue ? (
                    <p class="form-error" role="status">
                      {tKey(`analysis.fen.${picture.issue}`)} {t('image.fixInEditor')}
                    </p>
                  ) : null}
                </>
              ) : null}
            </div>
          </div>
        ) : null}
      </Collapse>
    </Dialog>
  );
}
