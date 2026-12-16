import { evalPoint } from '@chezz/analysis';
import type { Score } from '@chezz/engine';
import { useRef } from 'preact/hooks';
import { t } from '../../i18n';
import { evalBand, formatMagnitude, formatScore } from './format';
import type { AnalysisSession } from './session';

function describe(score: Score): string {
  const band = evalBand(score);
  if (band === 'equal') return t('analysis.eval.equal');
  if (band === 'mate')
    return t(score.value > 0 ? 'analysis.eval.whiteMate' : 'analysis.eval.blackMate');
  return t(score.value > 0 ? 'analysis.eval.white' : 'analysis.eval.black');
}

/**
 * A bar beside the board (above it on narrow screens) that shows who is ahead: White's share grows from White's side. While the engine works
 * on a new position the bar keeps its last value instead of jumping back to the middle.
 */
export function EvalBar({ session }: { session: AnalysisSession }) {
  const outcome = session.outcome.value;
  // The live engine's score, or the review's for the same position while live analysis is paused or still starting.
  const score =
    session.analysis.value?.lines[0]?.score ??
    session.review.evalAt(session.snapshot.value.node)?.eval.score;
  const flipped = session.flipped.value;
  const last = useRef(50);

  let label = '';
  let description = t('analysis.eval.none');
  if (outcome) {
    last.current = outcome.winner === 'white' ? 100 : outcome.winner === 'black' ? 0 : 50;
    label = outcome.winner ? '#' : '½';
    description = outcome.winner
      ? t(outcome.winner === 'white' ? 'analysis.eval.whiteMate' : 'analysis.eval.blackMate')
      : t('analysis.eval.equal');
  } else if (score) {
    last.current = evalPoint(score).winPercent;
    label = formatMagnitude(score);
    description = t('analysis.eval.value', {
      score: formatScore(score),
      lead: describe(score),
    });
  }
  // While a question from "Learn from mistakes" is open the bar must not show who is better; it settles in the middle.
  const masked = session.learn.hiding.value;
  if (masked) {
    last.current = 50;
    label = '';
    description = t('learn.evalHidden');
  }
  const percent = last.current;
  return (
    <div
      class={`eval-bar${flipped ? ' flipped' : ''}${masked ? ' masked' : ''}`}
      role="img"
      aria-label={description}
      title={t('analysis.eval')}
      style={`--ev: ${percent}%`}
    >
      <div class="eval-fill" />
      {label ? (
        <span class={`eval-label ${percent >= 50 ? 'white' : 'black'}`}>{label}</span>
      ) : null}
    </div>
  );
}
