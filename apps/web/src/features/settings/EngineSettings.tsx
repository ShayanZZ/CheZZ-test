import { t } from '../../i18n';
import { settings, updateAnalysis } from '../../storage/settings';
import { Segmented } from '../../ui/Segmented';
import { Switch } from '../../ui/Switch';
import {
  depthOptions,
  effortOptions,
  lineOptions,
  powerOptions,
  shownDepth,
} from '../analysis/options';
import { LIGHT_DEPTH } from '../analysis/power';
import { RatingsEditor } from './RatingsEditor';
import { StrongEngineCard } from './StrongEngineCard';

/**
 * Settings, Engine: everything about the engine and what it shows, in the order a person meets it. The engine
 * level (one setting for games and analysis), the Full engine download, the live analysis (lines, depth, arrows)
 * and the game review (effort, move ratings).
 */
export function EngineSettings() {
  const analysis = settings.value.analysis;
  return (
    <div class="settings-panel">
      <section class="settings-card" aria-labelledby="settings-level">
        <h3 class="card-title" id="settings-level">
          {t('settings.card.level')}
        </h3>
        <p class="settings-note">{t('settings.level.note')}</p>
        <Segmented
          compact
          label={t('analysis.power')}
          tip={t('analysis.power.tip', { depth: LIGHT_DEPTH })}
          value={analysis.power}
          options={powerOptions()}
          onChange={(value) => {
            updateAnalysis({ power: value });
          }}
        />
      </section>

      <section class="settings-card" aria-labelledby="settings-engine">
        <h3 class="card-title" id="settings-engine">
          {t('settings.section.engine')}
        </h3>
        <StrongEngineCard />
      </section>

      <section class="settings-card" aria-labelledby="settings-live">
        <h3 class="card-title" id="settings-live">
          {t('settings.card.live')}
        </h3>
        <div class="settings-grid">
          <Segmented
            compact
            label={t('analysis.lines')}
            tip={t('analysis.lines.tip')}
            value={String(analysis.lines)}
            options={lineOptions()}
            onChange={(value) => {
              updateAnalysis({ lines: Number(value) });
            }}
          />
          <Segmented
            compact
            label={t('analysis.depth')}
            tip={t('analysis.depth.tip')}
            value={shownDepth(analysis.depth, analysis.power)}
            options={depthOptions(analysis.power)}
            onChange={(value) => {
              updateAnalysis({ depth: Number(value) });
            }}
          />
        </div>
        <div class="switch-list">
          <Switch
            label={t('analysis.arrows')}
            tip={t('analysis.arrows.tip')}
            checked={analysis.arrows}
            onChange={(value) => {
              updateAnalysis({ arrows: value });
            }}
          />
        </div>
      </section>

      <section class="settings-card" aria-labelledby="settings-review">
        <h3 class="card-title" id="settings-review">
          {t('settings.card.review')}
        </h3>
        <Segmented
          compact
          label={t('review.effort')}
          tip={t('review.effort.tip')}
          value={analysis.reviewEffort}
          options={effortOptions()}
          onChange={(value) => {
            updateAnalysis({ reviewEffort: value });
          }}
        />
        <details class="ratings-details">
          <summary>{t('ratings.title')}</summary>
          <RatingsEditor ratings={analysis.ratings} />
        </details>
      </section>
    </div>
  );
}
