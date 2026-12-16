import { strongEngine } from '../../engine/engine-service';
import { t, tKey } from '../../i18n';
import { Icon } from '../../ui/Icon';
import { Swap } from '../../ui/Morph';

/** Megabytes as the person reads them on a download page (binary megabytes, rounded). */
const megabytes = (bytes: number): number => Math.round(bytes / 1_048_576);

/**
 * Shown under the engine choice while Full is selected and its neural network is not on this device yet: what Full
 * needs, the size, and a real button to download it (with progress and Cancel). Until it is there, Standard searches.
 */
export function FullEngineNotice() {
  const state = strongEngine.state.value;
  if (state.status === 'installed' || state.status === 'checking') return null;

  let body;
  if (state.status === 'unavailable') {
    body = <p>{tKey(`strong.unavailable.${state.reason}`)}</p>;
  } else if (state.status === 'downloading') {
    body = (
      <>
        <div class="progress-row">
          <progress max={state.bytes} value={state.loaded} aria-label={t('full.downloading')} />
          <span class="progress-text">
            {t('strong.progress', {
              loaded: megabytes(state.loaded),
              total: megabytes(state.bytes),
            })}
          </span>
        </div>
        <div class="full-notice-actions">
          <button
            type="button"
            class="btn"
            title={t('strong.cancel.tip')}
            onClick={() => {
              strongEngine.cancel();
            }}
          >
            {t('strong.cancel')}
          </button>
        </div>
      </>
    );
  } else {
    body = (
      <>
        {state.status === 'error' ? (
          <p class="danger" role="alert">
            {tKey(`strong.error.${state.code}`)}
          </p>
        ) : null}
        <p>{t('full.notice', { size: megabytes(state.bytes) })}</p>
        <div class="full-notice-actions">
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
  }

  return (
    <Swap id={state.status}>
      <div class="full-notice">{body}</div>
    </Swap>
  );
}
