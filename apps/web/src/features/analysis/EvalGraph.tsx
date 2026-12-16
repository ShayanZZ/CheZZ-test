import type { PositionEval } from '@chezz/analysis';
import { t } from '../../i18n';
import { formatScore } from './format';
import { isMistake } from './review-classes';
import type { AnalysisSession } from './session';

const WIDTH = 320;
const HEIGHT = 48;

const xOf = (index: number, count: number): number =>
  count <= 1 ? 0 : (index / (count - 1)) * WIDTH;
const yOf = (winPercent: number): number => HEIGHT - (winPercent / 100) * HEIGHT;

/** The line and the area under it (White's share) through the positions evaluated so far. */
function paths(positions: readonly (PositionEval | undefined)[], count: number) {
  const points: string[] = [];
  let first = 0;
  let last = 0;
  positions.forEach((position, index) => {
    if (!position) return;
    if (points.length === 0) first = xOf(index, count);
    last = xOf(index, count);
    points.push(`${xOf(index, count).toFixed(1)},${yOf(position.eval.winPercent).toFixed(1)}`);
  });
  if (points.length === 0) return { line: '', area: '' };
  const line = `M${points.join(' L')}`;
  return { line, area: `${line} L${last.toFixed(1)},${HEIGHT} L${first.toFixed(1)},${HEIGHT} Z` };
}

/**
 * Who is ahead after every move of the reviewed line, drawn from White's winning chances: the light area is White's
 * share. It fills in while the review runs. Selecting or dragging across it moves the board to that move.
 */
export function EvalGraph({ session }: { session: AnalysisSession }) {
  const controller = session.review;
  const finished = controller.review.value;
  const positions = finished?.positions ?? controller.partial.value;
  const count = controller.nodes.value.length + 1;
  const current = controller.indexOf(session.snapshot.value.node);
  const { line, area } = paths(positions, count);

  const goTo = (event: PointerEvent): void => {
    const box = (event.currentTarget as SVGSVGElement).getBoundingClientRect();
    if (box.width === 0 || count < 2) return;
    const ratio = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width));
    const node = controller.nodeAt(Math.round(ratio * (count - 1)));
    if (node) session.goTo(node);
  };

  const here = current >= 0 ? positions[current] : undefined;
  const label = here
    ? t('review.graph.summary', { ply: current, score: formatScore(here.eval.score) })
    : t('review.graph');

  return (
    <svg
      class="eval-graph"
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      role="img"
      aria-label={label}
      data-testid="eval-graph"
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        goTo(event);
      }}
      onPointerMove={(event) => {
        if (event.buttons !== 0) goTo(event);
      }}
    >
      <title>{t('review.graph.tip')}</title>
      <rect class="graph-bg" x="0" y="0" width={WIDTH} height={HEIGHT} />
      {area ? <path class="graph-area" d={area} /> : null}
      <line class="graph-mid" x1="0" y1={HEIGHT / 2} x2={WIDTH} y2={HEIGHT / 2} />
      {line ? <path class="graph-line" d={line} /> : null}
      {finished?.moves.map((move) => {
        if (!isMistake(move.classification)) return null;
        const position = positions[move.ply];
        if (!position) return null;
        return (
          <circle
            key={move.ply}
            class={`graph-dot dot-${move.classification}`}
            cx={xOf(move.ply, count)}
            cy={yOf(position.eval.winPercent)}
            r="2.6"
          />
        );
      })}
      {current >= 0 && count > 1 ? (
        <line
          class="graph-cursor"
          x1={xOf(current, count)}
          y1="0"
          x2={xOf(current, count)}
          y2={HEIGHT}
        />
      ) : null}
    </svg>
  );
}
