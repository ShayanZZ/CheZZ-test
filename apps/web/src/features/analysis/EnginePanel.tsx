import { pvMoves } from '@chezz/analysis';
import { useState } from 'preact/hooks';
import { strongEngine } from '../../engine/engine-service';
import { t } from '../../i18n';
import { settings, updateAnalysis } from '../../storage/settings';
import { Icon } from '../../ui/Icon';
import { Morph } from '../../ui/Morph';
import { Segmented } from '../../ui/Segmented';
import { Switch } from '../../ui/Switch';
import { formatScore } from './format';
import { runningLevel } from './engine-info';
import { FullEngineNotice } from './FullEngineNotice';
import { lineMoveTitle, linePreview } from './line-preview';
import { hideMovePreview, showMovePreview } from './MovePreview';
import { depthOptions, lineOptions, powerOptions, shownDepth } from './options';
import { LIGHT_DEPTH } from './power';
import type { AnalysisSession } from './session';

/** Plies of an engine line shown on the screen: enough to see the idea without filling the panel. */
const SHOWN_PLIES = 14;

interface EnginePanelProps {
  session: AnalysisSession;
}

export function EnginePanel({ session }: EnginePanelProps) {
  const [optionsOpen, setOptionsOpen] = useState(false);
  const config = settings.value.analysis;
  const enabled = session.enabled.value;
  const result = session.analysis.value;
  const status = session.engineStatus.value;
  const searching = session.searching.value;
  const lines = result?.lines ?? [];
  const info = session.engineInfo.value;
  // Before the engine has started, the row shows what is about to run, so it does not change when the engine is ready.
  // Full without its neural network (not downloaded, or it could not start) searches like Standard, and the row says so.
  const { level, network } = runningLevel(
    config.power,
    strongEngine.state.value.status === 'installed',
    info,
  );

  let message: string | undefined;
  if (!enabled) message = t('analysis.off');
  else if (session.suspended.value) message = t('review.livePaused');
  else if (status === 'error') message = t('analysis.error');
  else if (status === 'loading')
    message = t(network === 'full' ? 'analysis.loading.full' : 'analysis.loading');
  else if (lines.length === 0 && searching) message = t('analysis.thinking');
  else if (lines.length === 0 && !session.outcome.value) message = t('analysis.noLines');

  return (
    <section class="card engine-card" aria-label={t('analysis.engine')}>
      <div class="card-head">
        <h2 class="card-title">{t('analysis.engine')}</h2>
        {enabled && result && result.depth > 0 ? (
          <span class="engine-depth" role="status">
            {searching ? <span class="thinking" aria-hidden="true" /> : null}
            {t('analysis.depthReached', { depth: result.depth })}
          </span>
        ) : null}
        <button
          type="button"
          class="icon-btn small"
          aria-expanded={optionsOpen}
          aria-pressed={optionsOpen}
          title={t('analysis.engine.options.tip')}
          aria-label={t('analysis.engine.options')}
          onClick={() => {
            setOptionsOpen((value) => !value);
          }}
        >
          <Icon name="sliders" />
        </button>
        <Switch
          hideLabel
          label={t('analysis.engineOn')}
          tip={t('analysis.engineOn.tip')}
          checked={enabled}
          onChange={(value) => {
            session.setEnabled(value);
          }}
        />
      </div>

      <div class={`collapse${optionsOpen ? ' open' : ''}`}>
        <div>
          <div class="engine-options">
            <Segmented
              compact
              label={t('analysis.power')}
              tip={t('analysis.power.tip', { depth: LIGHT_DEPTH })}
              value={config.power}
              options={powerOptions()}
              onChange={(value) => {
                updateAnalysis({ power: value });
              }}
            />
            <Segmented
              compact
              label={t('analysis.lines')}
              tip={t('analysis.lines.tip')}
              value={String(config.lines)}
              options={lineOptions()}
              onChange={(value) => {
                updateAnalysis({ lines: Number(value) });
              }}
            />
            <Segmented
              compact
              label={t('analysis.depth')}
              tip={t('analysis.depth.tip')}
              value={shownDepth(config.depth, config.power)}
              options={depthOptions(config.power)}
              onChange={(value) => {
                updateAnalysis({ depth: Number(value) });
              }}
            />
          </div>
          <Switch
            label={t('analysis.arrows')}
            tip={t('analysis.arrows.tip')}
            checked={config.arrows}
            onChange={(value) => {
              updateAnalysis({ arrows: value });
            }}
          />
        </div>
      </div>

      <Morph>
        {enabled && status !== 'error' ? (
          <p class="engine-source" role="status">
            <span class={`source-dot ${network}`} aria-hidden="true" />
            <span>
              {t(`analysis.power.${level}`)} ·{' '}
              {t(network === 'full' ? 'analysis.source.full' : 'analysis.source.compact')}
              {info
                ? ` · ${info.threads === 1 ? t('analysis.source.thread') : t('analysis.source.threads', { n: info.threads })}`
                : ''}
            </span>
          </p>
        ) : null}
        {enabled && status !== 'error' && info?.fallback !== undefined ? (
          <p class="engine-message danger" role="alert">
            {t('analysis.full.failed', { reason: info.fallback })}{' '}
            <button
              type="button"
              class="link"
              onClick={() => {
                session.retryEngine();
              }}
            >
              {t('analysis.retry')}
            </button>
          </p>
        ) : null}
        {enabled && config.power === 'full' ? <FullEngineNotice /> : null}
        {message ? (
          <p class="engine-message" role="status">
            {message}
            {enabled && status === 'error' ? (
              <>
                {' '}
                <button
                  type="button"
                  class="link"
                  onClick={() => {
                    session.retryEngine();
                  }}
                >
                  {t('analysis.retry')}
                </button>
              </>
            ) : null}
          </p>
        ) : null}
        {enabled && lines.length > 0 ? (
          <ol class="engine-lines">
            {lines.map((line) => {
              const fen = result?.fen ?? '';
              const moves = pvMoves(fen, line.pv, SHOWN_PLIES);
              const sign =
                line.score.value === 0 ? 'even' : line.score.value > 0 ? 'white' : 'black';
              return (
                <li class="engine-line" key={line.rank}>
                  <span class={`line-score ${sign}`}>{formatScore(line.score)}</span>
                  <span class="line-moves">
                    {moves.map((move, index) => (
                      <span class="pv-item" key={index}>
                        {move.label ? <span class="move-number">{move.label}</span> : null}
                        <button
                          type="button"
                          class="pv-move"
                          onPointerEnter={(event) => {
                            if (event.pointerType !== 'mouse') return;
                            const preview = linePreview(fen, line.pv, index + 1);
                            if (!preview) return;
                            showMovePreview(
                              {
                                ...preview,
                                orientation: session.flipped.value ? 'black' : 'white',
                                title: lineMoveTitle(moves, index),
                                note: undefined,
                              },
                              event.currentTarget,
                            );
                          }}
                          onPointerLeave={hideMovePreview}
                          onClick={() => {
                            hideMovePreview();
                            session.playLine(line.pv, index + 1);
                          }}
                        >
                          {move.san}
                        </button>
                      </span>
                    ))}
                  </span>
                </li>
              );
            })}
          </ol>
        ) : null}
      </Morph>
    </section>
  );
}
