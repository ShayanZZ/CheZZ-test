import { timeControl, type TimeControl } from '@chezz/core';
import { useState } from 'preact/hooks';
import { t } from '../../i18n';
import { Icon, type IconName } from '../../ui/Icon';
import { useSlidingMark } from '../../ui/motion';
import { TIME_PRESETS, sameControl, type TimePreset } from './setup';

/** Time presets by speed, as chess players know them. */
const GROUPS: readonly { id: 'bullet' | 'blitz' | 'rapid'; below: number }[] = [
  { id: 'bullet', below: 3 },
  { id: 'blitz', below: 10 },
  { id: 'rapid', below: Infinity },
];

const GROUP_ICON: Record<(typeof GROUPS)[number]['id'], IconName> = {
  bullet: 'bullet',
  blitz: 'bolt',
  rapid: 'timer',
};

const groupOf = (preset: TimePreset): 'bullet' | 'blitz' | 'rapid' => {
  const minutes = (preset.control?.initialMs ?? 0) / 60_000;
  return GROUPS.find((group) => minutes < group.below)?.id ?? 'rapid';
};

/**
 * The clock choice shared by the new-game form and the in-game options: a custom minutes + increment row, "No timer",
 * and the presets grouped as bullet, blitz and rapid.
 */
export function TimeField({
  value,
  onChange,
}: {
  value: TimeControl | undefined;
  onChange: (time: TimeControl | undefined) => void;
}) {
  const chips = useSlidingMark();
  const [custom, setCustom] = useState(
    () => !TIME_PRESETS.some((p) => sameControl(p.control, value)),
  );
  const minutes = value ? value.initialMs / 60_000 : 5;
  const increment = value ? value.incrementMs / 1000 : 0;
  const timed = TIME_PRESETS.filter((preset) => preset.control);
  const timeChip = (preset: TimePreset) => (
    <button
      type="button"
      key={preset.id}
      class={`chip${!custom && sameControl(preset.control, value) ? ' on' : ''}`}
      onClick={() => {
        setCustom(false);
        onChange(preset.control);
      }}
    >
      {preset.control ? preset.label : t('setup.time.none')}
    </button>
  );
  return (
    <fieldset class="field time-field">
      <legend title={t('setup.time.tip')}>{t('setup.time')}</legend>
      <div class="time-custom">
        <button
          type="button"
          class={`chip${custom ? ' on' : ''}`}
          title={t('setup.time.custom.tip')}
          onClick={() => {
            setCustom(true);
            onChange(timeControl(minutes, increment));
          }}
        >
          {t('setup.time.custom')}
        </button>
        <label>
          <span>{t('setup.time.min')}</span>
          <input
            type="number"
            min={1}
            max={180}
            value={minutes}
            aria-label={t('setup.time.minutes')}
            onInput={(event) => {
              const next = Math.min(180, Math.max(1, Number(event.currentTarget.value) || 1));
              setCustom(true);
              onChange(timeControl(next, increment));
            }}
          />
        </label>
        <label>
          <span>{t('setup.time.inc')}</span>
          <input
            type="number"
            min={0}
            max={60}
            value={increment}
            aria-label={t('setup.time.increment')}
            onInput={(event) => {
              const next = Math.min(60, Math.max(0, Number(event.currentTarget.value) || 0));
              setCustom(true);
              onChange(timeControl(minutes, next));
            }}
          />
        </label>
        <output class="time-preview">
          {minutes}+{increment}
        </output>
      </div>
      <div class="time-chips markable" ref={chips}>
        <span class="slide-mark" aria-hidden="true" />
        <div class="chips wide">
          {TIME_PRESETS.filter((preset) => !preset.control).map(timeChip)}
        </div>
        {GROUPS.map((group) => (
          <div key={group.id}>
            <p class="sub-label">
              <Icon name={GROUP_ICON[group.id]} />
              {t(`setup.time.${group.id}`)}
            </p>
            <div class="chips cols3">
              {timed.filter((p) => groupOf(p) === group.id).map(timeChip)}
            </div>
          </div>
        ))}
      </div>
    </fieldset>
  );
}
