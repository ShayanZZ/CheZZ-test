import { hapticsSupported, vibrate } from '../../audio/feedback';
import { SOUND_GROUPS, SOUND_SETS, sounds, type SoundSetId } from '../../audio/sounds';
import { t, tKey } from '../../i18n';
import { settings, updateSettings } from '../../storage/settings';
import { Segmented } from '../../ui/Segmented';
import { Switch } from '../../ui/Switch';

/** Settings, Sound: sound effects on or off, the sound set with a preview, the volume, which events make a sound, and vibration. */
export function SoundSettings() {
  const current = settings.value;
  const canVibrate = hapticsSupported();
  return (
    <div class="settings-panel">
      <section class="settings-card" aria-labelledby="settings-sound">
        <h3 class="card-title" id="settings-sound">
          {t('settings.section.sound')}
        </h3>
        <div class="switch-list">
          <Switch
            label={t('settings.sound')}
            tip={t('settings.sound.tip')}
            checked={current.sound}
            onChange={(value) => {
              updateSettings({ sound: value });
            }}
          />
        </div>
        <div class="sound-set">
          <Segmented<SoundSetId>
            compact
            label={t('settings.soundSet')}
            tip={t('settings.soundSet.tip')}
            disabled={!current.sound}
            value={current.soundSet}
            options={SOUND_SETS.map((id) => ({
              value: id,
              label: tKey(`sound.${id}`),
              tip: tKey(`sound.${id}.tip`),
            }))}
            onChange={(soundSet) => {
              updateSettings({ soundSet });
              sounds.use(soundSet);
              sounds.preview(soundSet, current.volume);
            }}
          />
          <button
            type="button"
            class="btn small"
            disabled={!current.sound}
            title={t('settings.soundPreview.tip')}
            onClick={() => {
              sounds.preview(current.soundSet, current.volume);
            }}
          >
            {t('settings.soundPreview')}
          </button>
        </div>
        <label class="slider" title={t('settings.volume.tip')}>
          <span>{t('settings.volume')}</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={current.volume}
            disabled={!current.sound}
            onInput={(event) => {
              updateSettings({ volume: Number(event.currentTarget.value) });
            }}
          />
          <output class="slider-value">{Math.round(current.volume * 100)}%</output>
        </label>
      </section>
      <section class="settings-card" aria-labelledby="settings-sound-events">
        <h3 class="card-title" id="settings-sound-events">
          {t('settings.section.soundEvents')}
        </h3>
        <div class="switch-list">
          {SOUND_GROUPS.map((group) => (
            <Switch
              key={group}
              label={tKey(`soundEvent.${group}`)}
              tip={tKey(`soundEvent.${group}.tip`)}
              disabled={!current.sound}
              checked={current.soundEvents[group]}
              onChange={(value) => {
                updateSettings({ soundEvents: { ...current.soundEvents, [group]: value } });
              }}
            />
          ))}
        </div>
        <p class="settings-note">{t('settings.soundEvents.note')}</p>
      </section>
      <section class="settings-card" aria-labelledby="settings-haptics">
        <h3 class="card-title" id="settings-haptics">
          {t('settings.section.haptics')}
        </h3>
        <div class="switch-list">
          <Switch
            label={t('settings.haptics')}
            tip={t('settings.haptics.tip')}
            disabled={!canVibrate}
            checked={canVibrate && current.haptics}
            onChange={(value) => {
              updateSettings({ haptics: value });
              if (value) vibrate('capture');
            }}
          />
        </div>
        {canVibrate ? null : <p class="settings-note">{t('settings.haptics.unsupported')}</p>}
      </section>
    </div>
  );
}
