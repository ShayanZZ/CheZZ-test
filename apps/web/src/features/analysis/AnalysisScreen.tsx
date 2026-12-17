import type { Color, GameOutcome } from '@chezz/core';
import { useSignalEffect } from '@preact/signals';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Topbar } from '../../app/Topbar';
import { LibraryAction } from '../library/LibraryAction';
import { feedback } from '../../audio/feedback';
import { soundForMove } from '../../audio/sounds';
import { t, tKey } from '../../i18n';
import { ConfirmDialog } from '../../ui/Dialog';
import { Icon } from '../../ui/Icon';
import { Collapse, Morph } from '../../ui/Morph';
import { toast } from '../../ui/toast';
import { Board } from '../board/Board';
import { BoardFrame } from '../board/BoardFrame';
import { Plate } from '../play/Plate';
import type { SettingsSection } from '../settings/SettingsDialog';
import { EnginePanel } from './EnginePanel';
import { EvalBar } from './EvalBar';
import { ImportDialog } from './ImportDialog';
import { MoveTree } from './MoveTree';
import { ReviewPanel } from './ReviewPanel';
import type { AnalysisSession } from './session';
import { pushLayer } from '../../app/nav';
import { closeAnalysis, openImported } from './store';

interface AnalysisScreenProps {
  session: AnalysisSession;
  onSettings: (section?: SettingsSection) => void;
}

type Pending = 'import' | 'replace' | undefined;

function outcomeText(outcome: GameOutcome): string {
  const title = outcome.winner
    ? t(outcome.winner === 'white' ? 'result.white' : 'result.black')
    : t('result.draw');
  return `${title} — ${tKey(`result.${outcome.termination}`)}`;
}

/** A PGN header value that says something (the format writes "?" for unknown). */
const known = (value: string | undefined): value is string =>
  value !== undefined && value !== '' && !value.includes('?');

export function AnalysisScreen({ session, onSettings }: AnalysisScreenProps) {
  // The Back button closes the analysis board (back to the game or the start screen), like its own close button.
  useLayoutEffect(() => pushLayer(closeAnalysis), []);
  const [pending, setPending] = useState<Pending>();
  const orientation: Color = session.flipped.value ? 'black' : 'white';
  const far: Color = orientation === 'white' ? 'black' : 'white';

  // Only a newly played move makes a sound; stepping through the history is silent.
  const shown = useRef(session.snapshot.peek().node.id);
  const treeSize = useRef(session.game.tree.size);
  useSignalEffect(() => {
    const { node } = session.snapshot.value;
    if (node.id === shown.current) return;
    shown.current = node.id;
    const created = session.game.tree.size > treeSize.current;
    treeSize.current = session.game.tree.size;
    if (created && node.parent) {
      // White's moves get the first move sound and Black's the second, so a line sounds like two hands playing.
      const own = session.game.turn === 'black';
      feedback(soundForMove(node.san, own));
    }
  });

  // Keyboard: arrows step through the line, Home and End jump to its ends, F turns the board.
  // A layout effect: a key pressed the instant a game appears must reach that game, also on a slow device.
  useLayoutEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (
        event.target instanceof HTMLElement &&
        /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName)
      )
        return;
      if (document.querySelector('dialog[open]')) return;
      const delta = { ArrowLeft: -1, ArrowRight: 1, Home: -Infinity, End: Infinity }[event.key];
      if (delta !== undefined) {
        event.preventDefault();
        session.step(delta);
      } else if (event.key === 'f' || event.key === 'F') {
        session.flip();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [session]);

  const copy = (text: string): void => {
    navigator.clipboard.writeText(text).then(
      () => {
        toast(t('analysis.copied'));
      },
      () => {
        toast(t('analysis.copyFailed'));
      },
    );
  };

  const node = session.snapshot.value.node;
  session.track();
  const siblings = node.parent?.children ?? [];
  const canPromote = siblings.length > 1 && siblings[0] !== node;
  const canMakeMain = node.parent !== undefined && !session.game.tree.isMainline(node);

  const nav = [
    { icon: 'first', label: 'action.first', delta: -Infinity },
    { icon: 'prev', label: 'action.previous', delta: -1 },
    { icon: 'next', label: 'action.next', delta: 1 },
    { icon: 'last', label: 'action.last', delta: Infinity },
  ] as const;

  return (
    <div class="app analysis">
      <Topbar
        onSettings={() => {
          onSettings();
        }}
      />
      <main class="layout">
        <section class="arena">
          <AnalysisPlate session={session} color={far} />
          <div class="board-row">
            <EvalBar session={session} />
            <BoardFrame>
              <Board session={session} />
            </BoardFrame>
          </div>
          <AnalysisPlate session={session} color={orientation} />
        </section>

        <aside class="panel" aria-label={t('analysis.title')}>
          <StatusCard session={session} onClose={closeAnalysis} />
          <Collapse open={!session.learn.hiding.value}>
            <EnginePanel session={session} />
          </Collapse>
          <ReviewPanel session={session} />
          <div class="card moves-card">
            <div class="moves-head">
              <h2 class="card-title">{t('analysis.moves')}</h2>
              <div class="nav">
                {nav.map((item) => (
                  <button
                    type="button"
                    class="icon-btn small"
                    key={item.icon}
                    title={t(item.label)}
                    aria-label={t(item.label)}
                    onClick={() => {
                      session.step(item.delta);
                    }}
                  >
                    <Icon name={item.icon} />
                  </button>
                ))}
              </div>
            </div>
            <MoveTree session={session} />
            <div class="btn-row three" role="toolbar" aria-label={t('analysis.tree.tools')}>
              <button
                type="button"
                class="btn stacked"
                title={t('analysis.delete.tip')}
                disabled={node.parent === undefined}
                onClick={() => {
                  session.deleteFromHere();
                }}
              >
                <Icon name="trash" />
                <span>{t('analysis.delete')}</span>
              </button>
              <button
                type="button"
                class="btn stacked"
                title={t('analysis.promote.tip')}
                disabled={!canPromote}
                onClick={() => {
                  session.promote();
                }}
              >
                <Icon name="up" />
                <span>{t('analysis.promote')}</span>
              </button>
              <button
                type="button"
                class="btn stacked"
                title={t('analysis.mainLine.tip')}
                disabled={!canMakeMain}
                onClick={() => {
                  session.makeMainLine();
                }}
              >
                <Icon name="line" />
                <span>{t('analysis.mainLine')}</span>
              </button>
            </div>
          </div>
          <div class="btn-row foot five" role="toolbar" aria-label={t('analysis.title')}>
            <LibraryAction />
            <button
              type="button"
              class="btn stacked"
              title={t('action.flip.tip')}
              onClick={() => {
                session.flip();
              }}
            >
              <Icon name="flip" />
              <span>{t('action.flip')}</span>
            </button>
            <button
              type="button"
              class="btn stacked"
              title={t('analysis.copyPgn.tip')}
              onClick={() => {
                copy(session.pgn());
              }}
            >
              <Icon name="copy" />
              <span>{t('analysis.copyPgn')}</span>
            </button>
            <button
              type="button"
              class="btn stacked"
              title={t('analysis.copyFen.tip')}
              onClick={() => {
                copy(session.fen());
              }}
            >
              <Icon name="copy" />
              <span>{t('analysis.copyFen')}</span>
            </button>
            <button
              type="button"
              class="btn stacked"
              title={t('analysis.openAnother.tip')}
              onClick={() => {
                setPending(session.game.tree.size > 1 ? 'replace' : 'import');
              }}
            >
              <Icon name="folder" />
              <span>{t('analysis.openAnother')}</span>
            </button>
          </div>
        </aside>
      </main>

      {pending === 'replace' ? (
        <ConfirmDialog
          title={t('analysis.replace.title')}
          body={t('analysis.replace.body')}
          confirmLabel={t('analysis.replace.confirm')}
          onCancel={() => {
            setPending(undefined);
          }}
          onConfirm={() => {
            setPending('import');
          }}
        />
      ) : null}
      {pending === 'import' ? (
        <ImportDialog
          onClose={() => {
            setPending(undefined);
          }}
          onOpen={(input) => {
            setPending(undefined);
            openImported(input);
          }}
        />
      ) : null}
    </div>
  );
}

/** Whose turn it is, or how the game ended, with the game's event and date underneath when the PGN names them. */
function StatusCard({ session, onClose }: { session: AnalysisSession; onClose: () => void }) {
  const outcome = session.outcome.value;
  const { turn, check } = session.snapshot.value;
  const text = outcome
    ? outcomeText(outcome)
    : `${check === undefined ? '' : `${t('play.check')} — `}${t(`play.turn.${turn}`)}`;
  const tone = outcome?.winner ? 'win' : check !== undefined && !outcome ? 'check' : '';
  const headers = session.game.headers;
  // Games saved by earlier builds carry the longer label.
  const event = headers.get('Event')?.replace('the CheZZ engine', 'the engine');
  const date = headers.get('Date');
  const sub = [event, date].filter(known).join(' · ') || t('analysis.board');
  const notice = session.notice.value;
  const opening = session.opening.value;
  return (
    <div class="card status-card" role="status">
      <div class="status-head">
        <div class="status-text">
          <div class={`status-main ${tone}`}>{text}</div>
          <div class="status-sub">{sub}</div>
          {opening ? (
            <div class="status-opening" data-testid="opening">
              <span class="eco" title={t('analysis.eco.tip')}>
                {opening.eco}
              </span>
              <span class="opening-name" title={opening.name}>
                {opening.name}
              </span>
            </div>
          ) : null}
        </div>
        <button
          type="button"
          class="icon-btn small close-x"
          title={t('analysis.close')}
          aria-label={t('analysis.close')}
          onClick={onClose}
        >
          <Icon name="close" />
        </button>
      </div>
      <Morph>
        {notice ? (
          <p class="note">
            {notice}{' '}
            <button
              type="button"
              class="link"
              onClick={() => {
                session.notice.value = undefined;
              }}
            >
              {t('action.dismiss')}
            </button>
          </p>
        ) : null}
      </Morph>
    </div>
  );
}

function AnalysisPlate({ session, color }: { session: AnalysisSession; color: Color }) {
  const headers = session.game.headers;
  const name = headers.get(color === 'white' ? 'White' : 'Black');
  const elo = headers.get(color === 'white' ? 'WhiteElo' : 'BlackElo');
  const toMove = session.snapshot.value.turn === color && session.outcome.value === undefined;
  return (
    <Plate
      name={known(name) ? name : t(color === 'white' ? 'play.white' : 'play.black')}
      badge={known(elo) ? elo : undefined}
      active={toMove}
    />
  );
}
