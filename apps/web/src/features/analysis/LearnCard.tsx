import { pvMoves } from '@chezz/analysis';
import { useEffect } from 'preact/hooks';
import { t } from '../../i18n';
import { CLASS_GLYPH } from './review-classes';
import type { AnalysisSession } from './session';

/** Choose which side's mistakes to practise (shown under the verdict once the review has finished). */
export function LearnStart({ session }: { session: AnalysisSession }) {
  const counts = session.learn.counts.value;
  const sides = (['white', 'black'] as const).filter((side) => counts[side] > 0);
  if (sides.length === 0) return null;
  return (
    <div class="verdict learn-start" data-testid="learn-start" title={t('learn.start.tip')}>
      <p class="verdict-title">
        <span class="cls cls-mistake" aria-hidden="true">
          {CLASS_GLYPH.mistake}
        </span>
        {t('learn.title')}
      </p>
      <p class="verdict-hint">{t('learn.start.hint')}</p>
      <div class="learn-actions">
        {sides.map((side) => (
          <button
            key={side}
            type="button"
            class="btn"
            onClick={() => {
              session.learn.start(side);
            }}
          >
            {t('learn.start.side', {
              side: t(side === 'white' ? 'learn.side.white' : 'learn.side.black'),
              count: counts[side],
            })}
          </button>
        ))}
      </div>
    </div>
  );
}

/** The question, the verdict on the person's move and the ways to go on while "Learn from mistakes" is open. */
export function LearnCard({ session }: { session: AnalysisSession }) {
  const learn = session.learn;
  const phase = learn.phase.value;
  const question = learn.question.value;
  const attempt = learn.attempt.value;
  const total = learn.queue.value.length;
  const asking = phase === 'asking';
  const position = learn.at.value;
  // On a phone the card sits below the board: bring the board into view when a question opens, so the answer can be played.
  useEffect(() => {
    if (!asking) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    document
      .querySelector('.analysis .board-row')
      ?.scrollIntoView({ block: 'nearest', behavior: reduced ? 'auto' : 'smooth' });
  }, [asking, position]);
  const last = learn.at.value + 1 >= total;
  const button = (label: string, action: () => void, primary = false) => (
    <button type="button" class={`btn${primary ? ' primary' : ''}`} onClick={action}>
      {label}
    </button>
  );

  if (phase === 'done') {
    return (
      <div class="verdict learn" data-testid="learn" role="status">
        <p class="verdict-title">{t('learn.done')}</p>
        <div class="learn-actions">
          {button(
            t('learn.close'),
            () => {
              learn.stop();
            },
            true,
          )}
        </div>
      </div>
    );
  }

  const best = question?.move.bestMove;
  const bestSan = best ? pvMoves(question.before.fen, [best], 1)[0]?.san : undefined;
  const side = t(learn.side.value === 'white' ? 'learn.side.white' : 'learn.side.black');
  let text: string;
  if (phase === 'asking') text = t('learn.ask', { side });
  else if (phase === 'checking') text = t('learn.checking');
  else if (attempt?.revealed) text = t('learn.revealed', { move: attempt.san });
  else if (attempt?.verdict === 'best') text = t('learn.result.best', { move: attempt.san });
  else if (attempt?.verdict === 'good')
    text = t('learn.result.good', { move: attempt.san, loss: (attempt.loss ?? 0).toFixed(1) });
  else if (attempt?.verdict === 'poor')
    text = t('learn.result.poor', {
      move: attempt.san,
      loss: (attempt.loss ?? 0).toFixed(1),
      best: bestSan ?? '',
    });
  else text = t('learn.result.unrated', { move: attempt?.san ?? '' });
  const verdictClass =
    attempt?.verdict === 'poor' ? 'mistake' : attempt?.verdict === 'best' ? 'best' : 'good';
  const rated = phase === 'result' && attempt?.verdict !== undefined && !attempt.revealed;
  const good =
    attempt?.verdict === 'best' || attempt?.verdict === 'good' || attempt?.revealed === true;
  const next = button(
    t(phase === 'asking' ? 'learn.skip' : last ? 'learn.finish' : 'learn.next'),
    () => {
      learn.next();
    },
    phase === 'result' && good,
  );

  return (
    <div class="verdict learn" data-testid="learn" role="status">
      <p class="verdict-line">{t('learn.progress', { n: learn.at.value + 1, total })}</p>
      <p class="verdict-title">
        {rated ? (
          <span class={`cls cls-${verdictClass}`} aria-hidden="true">
            {CLASS_GLYPH[
              attempt.verdict === 'poor' ? 'mistake' : attempt.verdict === 'best' ? 'best' : 'good'
            ] || '•'}
          </span>
        ) : null}
        {text}
      </p>
      {rated && attempt.repeated ? <p class="verdict-hint">{t('learn.result.same')}</p> : null}
      {phase === 'asking' ? <p class="verdict-hint">{t('learn.ask.hint')}</p> : null}
      <div class="learn-actions">
        {phase === 'asking' ? (
          <>
            {button(t('learn.showSolution'), () => {
              learn.showSolution();
            })}
            {next}
          </>
        ) : null}
        {phase === 'result' ? (
          <>
            {good ? next : null}
            {button(
              t('learn.tryAgain'),
              () => {
                learn.retry();
              },
              !good,
            )}
            {!good && !attempt?.revealed
              ? button(t('learn.showSolution'), () => {
                  learn.showSolution();
                })
              : null}
            {!good ? next : null}
          </>
        ) : null}
        {button(t('learn.stop'), () => {
          learn.stop();
        })}
      </div>
    </div>
  );
}
