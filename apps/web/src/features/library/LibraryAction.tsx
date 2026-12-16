import { t } from '../../i18n';
import { Icon } from '../../ui/Icon';
import { reviewQueue } from './review-run';
import { libraryOpen } from './state';

/** The Library button of the panel: opens the saved games. `stacked` is the icon-over-label form of the foot row. */
export function LibraryAction({ stacked = true }: { stacked?: boolean }) {
  // A dot on the button while the engine reviews games in the background (the dialog shows which ones).
  const reviewing = reviewQueue.progress.value !== undefined;
  return (
    <button
      type="button"
      class={`btn${stacked ? ' stacked' : ''}${reviewing ? ' busy' : ''}`}
      title={t(reviewing ? 'library.open.reviewing.tip' : 'library.open.panel.tip')}
      onClick={() => {
        libraryOpen.value = true;
      }}
    >
      <Icon name="library" />
      <span>{t('action.library')}</span>
    </button>
  );
}
