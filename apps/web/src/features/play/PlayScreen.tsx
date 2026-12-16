import { MAX_LEVEL } from './setup';
import { otherColor, type Color, type TreeNode } from '@chezz/core';
import { useSignalEffect } from '@preact/signals';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Topbar } from '../../app/Topbar';
import { LibraryAction } from '../library/LibraryAction';
import { feedback } from '../../audio/feedback';
import { soundForMove } from '../../audio/sounds';
import { engineState, strongEngine } from '../../engine/engine-service';
import { runningLevel } from '../analysis/engine-info';
import { t } from '../../i18n';
import { ConfirmDialog, Dialog } from '../../ui/Dialog';
import { toast } from '../../ui/toast';
import { Collapse, Morph } from '../../ui/Morph';
import { Icon } from '../../ui/Icon';
import { scrollWithin } from '../../ui/scroll';
import { track } from '../../ui/track';
import { analyseGame, analysis } from '../analysis/store';
import { Board } from '../board/Board';
import { BoardFrame } from '../board/BoardFrame';
import { ClockView } from './Clock';
import { ExportAction } from './ExportAction';
import { GameOptionsDialog } from './GameOptionsDialog';
import { EditorAction } from '../editor/EditorAction';
import { ImportAction } from './ImportAction';
import { capturesUpTo, takenColor } from './captures';
import { Plate } from './Plate';
import { describeOutcome } from './result';
import type { PlaySession } from './session';
import { NewGameDialog } from './NewGameDialog';
import { rematch } from './store';

type Pending = 'resign' | 'draw' | undefined;

interface PlayScreenProps {
  session: PlaySession;
  onSettings: () => void;
}

export function PlayScreen({ session, onSettings }: PlayScreenProps) {
  const [pending, setPending] = useState<Pending>();
  // A game opened from the library is already over: its result is in the moves card, not in a dialog.
  const [dismissed, setDismissed] = useState<unknown>(() =>
    session.reopened ? session.outcome.peek() : undefined,
  );
  const [options, setOptions] = useState(false);
  // New game only opens the form: the running game stays untouched until "Start game" is pressed.
  const [choosing, setChoosing] = useState(false);
  const orientation: Color = session.flipped.value ? 'black' : 'white';
  const far: Color = orientation === 'white' ? 'black' : 'white';
  const outcome = session.outcome.value;
  const ply = session.snapshot.value.node.ply;

  // When the full neural network could not start, say so once per failure (the pill on the strip keeps saying Standard).
  const toldFallback = useRef<string | undefined>(undefined);
  useSignalEffect(() => {
    const reason = engineState.value.info?.fallback;
    if (reason === undefined || reason === toldFallback.current || session.setup.mode !== 'engine')
      return;
    toldFallback.current = reason;
    toast(t('engine.fullFailed', { reason }), { ms: 6000 });
  });

  // Sound effects follow the game: a move sound when a move is added, an end sound when the game finishes.
  const seen = useRef({ ply: -1, over: false });
  useSignalEffect(() => {
    // Read the revision so the effect runs for every move (the outcome alone only changes when the game ends).
    track(session.revision.value);
    const over = session.outcome.value !== undefined;
    const node = session.game.cursor;
    const previous = seen.current;
    seen.current = { ply: node.ply, over };
    if (previous.ply === -1) feedback('start');
    else if (over && !previous.over) feedback('end');
    else if (node.ply === previous.ply + 1) {
      // The cursor is on the move just played, so the side to move is the opponent of whoever played it. Against the engine
      // the player's moves have their own sound; with two players White's moves do.
      const mover = otherColor(session.game.turn);
      const own =
        session.setup.mode === 'engine' ? mover === session.playerColor : mover === 'white';
      feedback(soundForMove(node.san, own));
    }
  });

  // Keyboard: arrows step through the game, Home and End jump to the start and the latest move.
  // A layout effect, so that the keys follow a newly opened game at once and never reach the previous one.
  useLayoutEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (
        event.target instanceof HTMLElement &&
        /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName)
      )
        return;
      if (document.querySelector('dialog[open]')) return;
      // The analysis board sits on top of this screen and owns the keys while it is open.
      if (analysis.peek()) return;
      const delta = { ArrowLeft: -1, ArrowRight: 1, Home: -Infinity, End: Infinity }[event.key];
      if (delta === undefined) return;
      event.preventDefault();
      session.step(delta);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [session]);

  // The analysis board opens on this game, turned the way the board is turned here.
  const openAnalysis = (): void => {
    analyseGame(session.game, session.flipped.value);
  };

  const askNewGame = (): void => {
    setChoosing(true);
  };

  // The bar over the board is for a game that goes on; a finished game opened from the library has none (see `offersReturn`).
  const viewing = !session.snapshot.value.live && session.offersReturn.value;
  const twoPlayers = session.setup.mode === 'local';

  return (
    <div class="app">
      <Topbar
        onSettings={() => {
          onSettings();
        }}
      />
      <main class="layout">
        <section class="arena">
          <PlayerPlate session={session} color={far} />
          <BoardFrame
            overlay={
              <div class={`viewbar${viewing ? ' on' : ''}`} aria-hidden={!viewing}>
                <span class="view-text">
                  {t('play.viewing', { n: session.snapshot.value.node.ply })}
                </span>
                <button
                  type="button"
                  tabIndex={viewing ? 0 : -1}
                  onClick={() => {
                    session.view(undefined);
                  }}
                >
                  {t('play.backToGame')}
                </button>
              </div>
            }
          >
            <Board session={session} />
          </BoardFrame>
          <PlayerPlate session={session} color={orientation} />
        </section>

        <aside class="panel" aria-label={t('panel.actions')}>
          <div class="card">
            <button
              type="button"
              class="btn primary"
              title={t('action.newGame.tip')}
              onClick={askNewGame}
            >
              <Icon name="plus" />
              <span>{t('action.newGame')}</span>
            </button>
            <div class={`btn-row actions${twoPlayers ? ' has-draw' : ''}`}>
              <button
                type="button"
                class="btn stacked"
                title={t('action.undo.tip')}
                disabled={ply === 0 && session.viewed.value === undefined}
                onClick={() => {
                  session.takeBack();
                }}
              >
                <Icon name="undo" />
                <span>{t('action.undo')}</span>
              </button>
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
              {/* Always in the row, so that switching between engine and two players slides the others aside. */}
              <button
                type="button"
                class="btn stacked draw-slot"
                title={t('action.draw.tip')}
                disabled={session.over}
                tabIndex={twoPlayers ? 0 : -1}
                aria-hidden={!twoPlayers}
                {...{ inert: !twoPlayers }}
                onClick={() => {
                  setPending('draw');
                }}
              >
                <Icon name="draw" />
                <span>{t('action.draw.short')}</span>
              </button>
              <button
                type="button"
                class="btn stacked"
                title={t('action.resign.tip')}
                disabled={session.over}
                onClick={() => {
                  setPending('resign');
                }}
              >
                <Icon name="flag" />
                <span>{t('action.resign')}</span>
              </button>
              <button
                type="button"
                class="btn stacked"
                title={t('action.options.tip')}
                onClick={() => {
                  setOptions(true);
                }}
              >
                <Icon name="sliders" />
                <span>{t('action.options')}</span>
              </button>
            </div>
            {/* Claiming a draw is only possible now and then: the row opens and closes with an animation. */}
            <Collapse open={Boolean(session.claimable.value)}>
              <div class="claim-row">
                <button
                  type="button"
                  class="btn accent"
                  title={t('action.claimDraw.tip')}
                  onClick={() => {
                    session.claimDraw();
                  }}
                >
                  <Icon name="draw" />
                  <span>{t('action.claimDraw')}</span>
                </button>
              </div>
            </Collapse>
          </div>
          <MovesCard session={session} />
          <div class="btn-row foot">
            <LibraryAction />
            <ImportAction />
            <ExportAction game={session.game} node={session.snapshot.value.node} />
            <EditorAction fen={session.snapshot.value.node.fen} />
            <button
              type="button"
              class="btn stacked"
              title={t('analysis.open.tip')}
              onClick={openAnalysis}
            >
              <Icon name="chart" />
              <span>{t('analysis.open')}</span>
            </button>
          </div>
        </aside>
      </main>

      {choosing ? (
        <NewGameDialog
          onClose={() => {
            setChoosing(false);
          }}
        />
      ) : null}
      {options ? (
        <GameOptionsDialog
          session={session}
          onClose={() => {
            setOptions(false);
          }}
        />
      ) : null}
      {pending === 'resign' ? (
        <ConfirmDialog
          title={t('confirm.resign.title')}
          body={t('confirm.resign.body')}
          confirmLabel={t('action.resign')}
          onCancel={() => {
            setPending(undefined);
          }}
          onConfirm={() => {
            setPending(undefined);
            session.resign();
          }}
        />
      ) : null}
      {pending === 'draw' ? (
        <ConfirmDialog
          title={t('confirm.draw.title')}
          body={t('confirm.draw.body')}
          confirmLabel={t('action.draw')}
          onCancel={() => {
            setPending(undefined);
          }}
          onConfirm={() => {
            setPending(undefined);
            session.agreeDraw();
          }}
        />
      ) : null}
      {outcome && dismissed !== outcome ? (
        <Dialog
          centered
          title={describeOutcome(session, outcome).title}
          mark={<div class="result-mark">{outcome.winner ? '♛' : '½'}</div>}
          onClose={() => {
            setDismissed(outcome);
          }}
          actions={
            <>
              <button
                type="button"
                class="btn"
                onClick={() => {
                  setDismissed(outcome);
                  setChoosing(true);
                }}
              >
                {t('action.newGame')}
              </button>
              <button
                type="button"
                class="btn"
                title={t('analysis.open.tip')}
                onClick={() => {
                  setDismissed(outcome);
                  openAnalysis();
                }}
              >
                {t('analysis.open')}
              </button>
              <button type="button" class="btn primary" onClick={rematch}>
                {t('action.rematch')}
              </button>
            </>
          }
        >
          {describeOutcome(session, outcome).detail === '' ? null : (
            <p class="result-detail">{describeOutcome(session, outcome).detail}</p>
          )}
        </Dialog>
      ) : null}
    </div>
  );
}

/** The pieces a side has taken, grouped by kind, with the material lead when it is ahead. */
function Captured({ session, color }: { session: PlaySession; color: Color }) {
  const { taken, advantage } = capturesUpTo(session.game, session.snapshot.value.node);
  const roles = taken[color];
  if (roles.length === 0) return null;
  const groups = [...new Set(roles)].map((role) => roles.filter((r) => r === role));
  return (
    <>
      {groups.map((group) => (
        <span class="cap-group" key={group[0]}>
          {group.map((role, i) => (
            <span class={`cap ${takenColor(color)}`} key={i}>
              <svg viewBox="0 0 100 100" aria-hidden="true">
                <use href={`#pc-${role}`} />
              </svg>
            </span>
          ))}
        </span>
      ))}
      {advantage[color] > 0 ? <span class="cap-lead">+{advantage[color]}</span> : null}
    </>
  );
}

/**
 * The pill on the engine's strip: the level that is really playing (Light, Standard or Full), with the neural network
 * and threads behind it in the tooltip. While the engine is still starting it shows what is about to run, so the
 * pill does not appear and disappear; when the full neural network could not start it says Standard and why.
 */
function engineBadge(): { label: string; tip: string; full: boolean } {
  const state = engineState.value;
  const info = state.status === 'ready' ? state.info : undefined;
  const { level, network } = runningLevel(
    'full',
    strongEngine.state.value.status === 'installed',
    info,
  );
  const parts = [
    t(network === 'full' ? 'analysis.source.full' : 'analysis.source.compact'),
    ...(info
      ? [
          info.threads === 1
            ? t('analysis.source.thread')
            : t('analysis.source.threads', { n: info.threads }),
        ]
      : []),
  ];
  const tip = info?.fallback
    ? t('engine.fullFailed', { reason: info.fallback })
    : parts.join(' · ');
  return {
    label: t('play.enginePower', { level: t(`analysis.power.${level}`) }),
    tip,
    full: network === 'full',
  };
}

function PlayerPlate({ session, color }: { session: PlaySession; color: Color }) {
  const toMove =
    !session.over && session.snapshot.value.turn === color && session.snapshot.value.live;
  const engineSide = session.setup.mode === 'engine' && color !== session.playerColor;
  // Only Maximum can run something else than the standard playing engine, so only it carries a pill.
  const badge =
    engineSide &&
    session.setup.level >= MAX_LEVEL &&
    strongEngine.state.value.status === 'installed'
      ? engineBadge()
      : undefined;
  const name =
    session.setup.mode === 'engine'
      ? engineSide
        ? t('play.engine')
        : t('play.you')
      : t(color === 'white' ? 'play.white' : 'play.black');
  return (
    <Plate
      name={name}
      badge={engineSide ? t('play.engineElo', { elo: session.setup.level }) : undefined}
      levelBadge={badge}
      active={toMove}
      thinking={engineSide && session.thinking.value}
      captures={<Captured session={session} color={color} />}
    >
      <ClockView session={session} color={color} />
    </Plate>
  );
}

function StatusCard({ session }: { session: PlaySession }) {
  const snapshot = session.snapshot.value;
  const outcome = session.outcome.value;
  const problem = session.problem.value !== undefined;
  const plain = !problem && !outcome && snapshot.live && snapshot.check === undefined;
  // The turn and "thinking" are already clear from the player strips: only notable states get a line.
  const hidden = plain || (!outcome && !problem && snapshot.live && session.thinking.value);
  // What was shown last stays in place while the card folds away, so it does not empty out before it is gone.
  const shown = useRef<{ text: string; tone: string; problem: boolean } | undefined>(undefined);
  if (!hidden) {
    let text: string;
    let tone = '';
    if (problem) text = t('play.engineProblem');
    else if (outcome) {
      const { title, detail } = describeOutcome(session, outcome);
      text = detail === '' ? title : `${title} ${detail}`;
      tone = outcome.winner ? 'win' : '';
    } else if (!snapshot.live) text = t('play.viewing', { n: snapshot.node.ply });
    else if (session.thinking.value) text = t('play.thinking');
    else {
      const mine = session.setup.mode === 'engine' && snapshot.turn === session.playerColor;
      const turn = mine ? t('play.yourTurn') : t(`play.turn.${snapshot.turn}`);
      text = snapshot.check === undefined ? turn : `${t('play.check')} — ${turn}`;
      tone = snapshot.check === undefined ? '' : 'check';
    }
    shown.current = { text, tone, problem };
  }
  const card = shown.current;
  return (
    <Collapse open={!hidden} class="status-slot">
      {card ? (
        <div class="status-card note" role="status">
          <Morph>
            <div class={`status-main ${card.tone}`}>
              <span>{card.text}</span>
              {card.problem ? (
                <button
                  type="button"
                  class="link"
                  onClick={() => {
                    session.retry();
                  }}
                >
                  {t('play.engineRetry')}
                </button>
              ) : null}
            </div>
          </Morph>
        </div>
      ) : null}
    </Collapse>
  );
}

function MovesCard({ session }: { session: PlaySession }) {
  const moves = session.moves.value;
  const current = session.snapshot.value.node;
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    scrollWithin(list.current, list.current?.querySelector('.current'));
  }, [current.id]);
  const jump = (node: TreeNode): void => {
    session.view(node);
  };
  const nav = [
    { icon: 'first', label: 'action.first', delta: -Infinity },
    { icon: 'prev', label: 'action.previous', delta: -1 },
    { icon: 'next', label: 'action.next', delta: 1 },
    { icon: 'last', label: 'action.last', delta: Infinity },
  ] as const;
  return (
    <div class="card moves-card">
      <div class="moves-head">
        <h2 class="card-title">{t('play.moves')}</h2>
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
      <StatusCard session={session} />
      <div class="movelist" ref={list} aria-label={t('play.moves')}>
        {moves.length === 0 ? <span class="moves-empty">{t('play.noMoves')}</span> : null}
        {moves.map((entry) => (
          <>
            {entry.mover === 'white' || entry === moves[0] ? (
              <span class="mv-num" key={`n${entry.node.id}`}>
                {entry.number}
                {entry.mover === 'white' ? '.' : '…'}
              </span>
            ) : null}
            {entry === moves[0] && entry.mover === 'black' ? <span key="gap" /> : null}
            <button
              type="button"
              key={entry.node.id}
              class={`mv${entry.node.id === current.id ? ' current' : ''}`}
              onClick={() => {
                jump(entry.node);
              }}
            >
              {entry.san}
            </button>
          </>
        ))}
      </div>
    </div>
  );
}
