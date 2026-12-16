import { useState } from 'preact/hooks';
import { t } from '../../i18n';
import { Icon } from '../../ui/Icon';
import { ImportDialog } from '../analysis/ImportDialog';
import { openImported } from '../analysis/store';
import { pendingGame } from './store';

/** The Import button with its dialog: a game or position goes to the analysis board. */
export function ImportAction() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        class="btn stacked"
        title={t('action.import.tip')}
        onClick={() => {
          setOpen(true);
        }}
      >
        <Icon name="upload" />
        <span>{t('action.import')}</span>
      </button>
      {open ? (
        <ImportDialog
          onClose={() => {
            setOpen(false);
          }}
          onOpen={(input) => {
            setOpen(false);
            openImported(input);
          }}
          onPlay={(input) => {
            setOpen(false);
            pendingGame.value = input.game;
          }}
        />
      ) : null}
    </>
  );
}
