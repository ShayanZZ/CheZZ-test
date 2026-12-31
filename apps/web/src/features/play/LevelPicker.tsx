import { minLevel, type RatingScale } from '@chezz/engine';
import { t, tKey } from '../../i18n';
import { useSlidingMark, useTween } from '../../ui/motion';
import { LEVELS, MAX_LEVEL, levelOf, presetElo } from './setup';

const STEP = 10;

/** The engine's strength: a slider with named presets. Choosing a preset moves the thumb and the number there. */
export function LevelPicker({
  value,
  scale,
  onChange,
}: {
  value: number;
  scale: RatingScale;
  onChange: (level: number, scale: RatingScale) => void;
}) {
  const preset = levelOf(value, scale);
  const [travelling, snap] = useTween(value);
  const shown = travelling === value ? value : Math.round(travelling / STEP) * STEP;
  const chips = useSlidingMark();
  return (
    <fieldset class="field">
      <legend title={t('setup.level.tip')}>{t('setup.level')}</legend>
      <p class="level-value">
        {preset ? <strong>{tKey(`level.${preset.id}`)}</strong> : null}{' '}
        <span class="muted">{t('setup.level.value', { elo: shown })}</span>
      </p>
      <input
        type="range"
        class="range"
        min={minLevel(scale)}
        max={MAX_LEVEL}
        step={STEP}
        value={shown}
        aria-label={t('setup.level')}
        onInput={(event) => {
          snap();
          onChange(Number(event.currentTarget.value), scale);
        }}
      />
      <div class="chips grid4 markable" ref={chips}>
        <span class="slide-mark" aria-hidden="true" />
        {LEVELS.map((entry) => (
          <button
            type="button"
            key={entry.id}
            class={`chip${presetElo(entry, scale) === value ? ' on' : ''}`}
            onClick={() => {
              onChange(presetElo(entry, scale), scale);
            }}
          >
            {tKey(`level.${entry.id}`)}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
