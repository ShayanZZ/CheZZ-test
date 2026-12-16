import { strongEngine } from '../../engine/engine-service';
import { t, tKey } from '../../i18n';
import { Icon } from '../../ui/Icon';
import { Swap } from '../../ui/Morph';

/** Megabytes as the person reads them on a download page (binary megabytes, rounded). */
const megabytes = (bytes: number): number => Math.round(bytes / 1_048_576);

/**
 * Settings, Strong engine: download, cancel and remove the full Stockfish network. The files are large, so the card
 * says what is stored where, shows the progress, and keeps what was downloaded when a download is cancelled.
 */
export function StrongEngineCard() {
  const state = strongEngine.state.value;
  let body;
  switch (state.status) {
    case 'checking':
      body = <p class="strong-status">{t('strong.checking')}</p>;
      break;
    case 'unavailable':
      body = <p class="strong-status">{tKey(`strong.unavailable.${state.reason}`)}</p>;
      break;
    case 'not-installed':
    case 'error':
      body = (
        <>
          {state.status === 'error' ? (
            <p class="strong-status danger" role="alert">
              {tKey(`strong.error.${state.code}`)}
            </p>
          ) : null}
          <p class="strong-status">{t('strong.size')}</p>
          <div class="strong-actions">
            <button
              type="button"
              class="btn primary"
              onClick={() => {
                void strongEngine.install();
              }}
            >
              <Icon name="download" />
              <span>
                {state.status === 'error'
                  ? t('strong.retry')
                  : t('strong.download', { size: megabytes(state.bytes) })}
              </span>
            </button>
          </div>
        </>
      );
      break;
    case 'downloading':
      body = (
        <>
          <div class="progress-row">
            <progress max={state.bytes} value={state.loaded} aria-label={t('strong.title')} />
            <span class="progress-text">
              {t('strong.progress', {
                loaded: megabytes(state.loaded),
                total: megabytes(state.bytes),
              })}
            </span>
          </div>
          <div class="strong-actions">
            <button
              type="button"
              class="btn"
              title={t('strong.cancel.tip')}
              onClick={() => {
                strongEngine.cancel();
              }}
            >
              <span>{t('strong.cancel')}</span>
            </button>
          </div>
        </>
      );
      break;
    case 'installed':
      body = (
        <>
          <p class="strong-status ok">
            <Icon name="check" />
            <span>{t('strong.installed', { size: megabytes(state.bytes) })}</span>
          </p>
          <div class="strong-actions">
            <button
              type="button"
              class="btn"
              title={t('strong.remove.tip')}
              onClick={() => {
                void strongEngine.remove();
              }}
            >
              <Icon name="trash" />
              <span>{t('strong.remove')}</span>
            </button>
          </div>
        </>
      );
      break;
  }

  return (
    <div class="strong-card">
      <p class="strong-lead">{t('strong.lead')}</p>
      <Swap id={state.status}>
        <div class="strong-body">{body}</div>
      </Swap>
    </div>
  );
}
