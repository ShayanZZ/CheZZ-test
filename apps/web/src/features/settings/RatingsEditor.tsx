import { t } from '../../i18n';
import {
  DEFAULT_RATINGS,
  RATING_KEYS,
  RATING_MAX,
  RATING_STEP,
  setRating,
  updateAnalysis,
  type RatingKey,
  type RatingThresholds,
} from '../../storage/settings';
import { useTween } from '../../ui/motion';

const LABEL: Record<
  RatingKey,
  'ratings.excellent' | 'ratings.good' | 'ratings.inaccuracy' | 'ratings.mistake'
> = {
  excellentBelow: 'ratings.excellent',
  goodBelow: 'ratings.good',
  inaccuracyBelow: 'ratings.inaccuracy',
  mistakeBelow: 'ratings.mistake',
};

/** One limit. After a reset its thumb travels back; while it is dragged it follows the finger. */
function RatingRow({ name, ratings }: { name: RatingKey; ratings: RatingThresholds }) {
  const [travelling, snap] = useTween(ratings[name]);
  const shown = Math.round(travelling / RATING_STEP) * RATING_STEP;
  return (
    <label class="rating-row">
      <span class="rating-name">{t(LABEL[name])}</span>
      <input
        type="range"
        class="range"
        min={RATING_STEP}
        max={RATING_MAX / 2}
        step={RATING_STEP}
        value={shown}
        onInput={(event) => {
          snap();
          updateAnalysis({
            ratings: setRating(ratings, name, Number(event.currentTarget.value)),
          });
        }}
      />
      <span class="rating-value">{t('ratings.value', { points: shown })}</span>
    </label>
  );
}

/**
 * The four limits that turn the points a move gives away into a rating. Each slider cannot cross its neighbours.
 * A finished review is rated again as soon as one moves (see `AnalysisSession`).
 */
export function RatingsEditor({ ratings }: { ratings: RatingThresholds }) {
  const changed = RATING_KEYS.some((key) => ratings[key] !== DEFAULT_RATINGS[key]);
  return (
    <div class="ratings">
      <p class="note">{t('ratings.hint')}</p>
      {RATING_KEYS.map((key) => (
        <RatingRow key={key} name={key} ratings={ratings} />
      ))}
      <button
        type="button"
        class="btn"
        disabled={!changed}
        onClick={() => {
          updateAnalysis({ ratings: DEFAULT_RATINGS });
        }}
      >
        {t('ratings.reset')}
      </button>
    </div>
  );
}
