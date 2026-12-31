import { useState } from 'preact/hooks';
import { MOVE_CLASSES, pvMoves, type MoveClass } from '@chezz/analysis';
import type { Color } from '@chezz/core';
import { t } from '../../i18n';
import { settings, updateAnalysis } from '../../storage/settings';
import { Icon } from '../../ui/Icon';
import { Morph, Swap } from '../../ui/Morph';
import { useTween } from '../../ui/motion';
import { Segmented } from '../../ui/Segmented';
import { EvalGraph } from './EvalGraph';
import { LearnCard, LearnStart } from './LearnCard';
import { formatAccuracy, formatAcpl, formatScore } from './format';
import { effortOptions } from './options';
import { ClassMark } from './ClassMark';
import { CLASS_LABEL, CLASS_TIP } from './review-classes';
import type { AnalysisSession } from './session';

export function ReviewPanel({ session }: { session: AnalysisSession }) {
  const [view, setView] = useState<'moves' | 'report'>('moves');
  session.track();
  const controller = session.review;
  const status = controller.status.value;
  const effort = settings.value.analysis.reviewEffort;
  const hasMoves = session.game.tree.size > 1;
  const running = status === 'running';
  const done = status === 'done';
  const { done: finished, total } = controller.progress.value;
  const ratio = total === 0 ? 0 : finished / total;

  const effortPick = (
    <Segmented
      compact
      hideLabel
      label={t('review.effort')}
      tip={t('review.effort.tip')}
      value={effort}
      disabled={running}
      options={effortOptions()}
      onChange={(value) => {
        updateAnalysis({ reviewEffort: value });
      }}
    />
  );
  return (
    <section class="card review-panel" aria-label={t('review.title')}>
      <div class="card-head">
        <h2 class="card-title">{t('review.title')}</h2>
        {done ? null : effortPick}
        {done ? (
          <button
            type="button"
            class="icon-btn small close-x"
            title={t('review.close.tip')}
            aria-label={t('review.close')}
            onClick={() => {
              controller.clear();
            }}
          >
            <Icon name="close" />
          </button>
        ) : null}
      </div>

      <Morph>
        {done ? null : (
          <Swap id={running ? 'running' : 'idle'}>
            {running ? (
              <div class="review-progress" role="status">
                <div class="progress-row">
                  <progress value={ratio} max="1" aria-label={t('review.title')} />
                  <button
                    type="button"
                    class="btn"
                    title={t('review.cancel.tip')}
                    onClick={() => {
                      controller.cancel();
                    }}
                  >
                    <Icon name="close" />
                    <span>{t('review.cancel')}</span>
                  </button>
                </div>
                <span class="progress-text">{t('review.running', { done: finished, total })}</span>
              </div>
            ) : (
              <div class="review-actions">
                <button
                  type="button"
                  class="btn primary"
                  title={t('review.start.tip')}
                  disabled={!hasMoves}
                  onClick={() => {
                    void controller.start(effort);
                  }}
                >
                  <Icon name="pulse" />
                  <span>{t('review.start')}</span>
                </button>
              </div>
            )}
          </Swap>
        )}
        {!hasMoves && status === 'idle' ? <p class="note">{t('review.noMoves')}</p> : null}
        {status === 'failed' ? (
          <p class="engine-message danger" role="alert">
            {t(controller.error.value === 'unavailable' ? 'review.unavailable' : 'review.failed')}
          </p>
        ) : null}
        {running || done ? <EvalGraph session={session} /> : null}
        {done ? (
          session.learn.active.value ? (
            <LearnCard session={session} />
          ) : (
            <>
              <div class="review-tabs" data-view={view}>
                {(['moves', 'report'] as const).map((id) => (
                  <button
                    type="button"
                    class="btn"
                    key={id}
                    aria-pressed={view === id}
                    onClick={() => {
                      setView(id);
                    }}
                  >
                    {t(id === 'moves' ? 'analysis.moves' : 'review.summary')}
                  </button>
                ))}
              </div>
              {view === 'moves' ? (
                <MoveVerdict session={session} />
              ) : (
                <>
                  <ReviewSummary session={session} />
                  <LearnStart session={session} />
                  {effortPick}
                  <button
                    type="button"
                    class="btn"
                    title={t('review.again.tip')}
                    onClick={() => {
                      void controller.start(effort);
                    }}
                  >
                    <Icon name="pulse" />
                    <span>{t('review.again')}</span>
                  </button>
                </>
              )}
            </>
          )
        ) : null}
      </Morph>
    </section>
  );
}

/** How the move at the cursor was rated, with the engine's choice and a way to try it. */
function MoveVerdict({ session }: { session: AnalysisSession }) {
  const node = session.snapshot.value.node;
  const move = session.review.moveFor(node);
  const nav = (
    <div class="verdict-nav" title={t('review.mistakes.tip')}>
      <button
        type="button"
        class="btn"
        disabled={session.review.mistakeFrom(node, -1) === undefined}
        onClick={() => {
          const target = session.review.mistakeFrom(node, -1);
          if (target) session.goTo(target);
        }}
      >
        <Icon name="prev" />
        <span>{t('review.prevMistake')}</span>
      </button>
      <button
        type="button"
        class="btn"
        disabled={session.review.mistakeFrom(node, 1) === undefined}
        onClick={() => {
          const target = session.review.mistakeFrom(node, 1);
          if (target) session.goTo(target);
        }}
      >
        <span>{t('review.nextMistake')}</span>
        <Icon name="next" />
      </button>
    </div>
  );
  if (!move || !node.parent) {
    return (
      <div class="verdict" data-testid="verdict">
        <p class="verdict-hint">{t('review.verdict.start')}</p>
        {nav}
      </div>
    );
  }
  const best = move.bestMove && move.bestMove !== move.uci ? move.bestMove : undefined;
  const bestSan = best ? pvMoves(node.parent.fen, [best], 1)[0]?.san : undefined;
  const bestScore = session.review.evalAt(node.parent)?.lines[0]?.score;
  const rating = move.classification;
  return (
    <div class="verdict" data-testid="verdict" role="status" key={node.id}>
      <p class="verdict-title" title={t(CLASS_TIP[rating])}>
        <ClassMark rating={rating} />
        {t('review.verdict', { move: node.san, rating: t(CLASS_LABEL[rating]) })}
      </p>
      <p class="verdict-line">
        {t('review.verdict.eval', {
          before: formatScore(move.before.score),
          after: formatScore(move.after.score),
        })}
      </p>
      {bestSan ? (
        <div class="verdict-best">
          <span>
            {t('review.verdict.best', {
              move: bestSan,
              score: bestScore ? formatScore(bestScore) : '',
            })}
          </span>
          <button
            type="button"
            class="btn"
            title={t('review.showBest.tip')}
            onClick={() => {
              session.showBestMove();
            }}
          >
            {t('review.showBest')}
          </button>
        </div>
      ) : null}
      {nav}
    </div>
  );
}

/** An accuracy score, counting up to its value when the review arrives and to a new one when it is rated again. */
function Score({ value }: { value: number | null }) {
  const [shown] = useTween(value ?? 0, 700, 0);
  return <span class="accuracy-value">{formatAccuracy(value === null ? null : shown)}</span>;
}

function ReviewSummary({ session }: { session: AnalysisSession }) {
  const summary = session.review.review.value?.summary;
  if (!summary) return null;
  const sides: Color[] = ['white', 'black'];
  // A forced move is the only legal one, so the table counts it as best.
  const count = (side: Color, rating: MoveClass) =>
    summary[side].counts[rating] + (rating === 'best' ? summary[side].counts.forced : 0);
  return (
    <div class="review-summary-wrap" data-testid="review-summary">
      <div class="accuracy-pair" title={t('review.accuracy.tip')}>
        {sides.map((side) => (
          <div class={`accuracy ${side}`} key={side}>
            <span class="accuracy-side">
              <span class={`swatch ${side}`} aria-hidden="true" />
              {t(side === 'white' ? 'play.white' : 'play.black')}
            </span>
            <Score value={summary[side].accuracy} />
            <span class="accuracy-label">{t('review.accuracy')}</span>
            <span class="accuracy-loss" title={t('review.acpl.tip')}>
              {t('review.acpl')} {formatAcpl(summary[side].acpl)}
            </span>
          </div>
        ))}
      </div>
      <table class="review-summary">
        <caption class="visually-hidden">{t('review.summary')}</caption>
        <thead class="visually-hidden">
          <tr>
            <th scope="col" />
            <th scope="col">{t('play.white')}</th>
            <td />
            <th scope="col">{t('play.black')}</th>
          </tr>
        </thead>
        <tbody>
          {MOVE_CLASSES.filter((rating) => rating !== 'forced').map((rating) => (
            <tr key={rating} class={`cls-${rating}`} title={t(CLASS_TIP[rating])}>
              <th scope="row">{t(CLASS_LABEL[rating])}</th>
              <td>{count('white', rating)}</td>
              <td>
                <ClassMark rating={rating} />
              </td>
              <td>{count('black', rating)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
