import { useState } from 'preact/hooks';
import { t } from '../../i18n';
import { updateAnalysis } from '../../storage/settings';
import { Dialog } from '../../ui/Dialog';
import { Switch } from '../../ui/Switch';
import { LIGHT_DEPTH } from './power';
import { heatPrompt } from './store';

/**
 * Shown on a phone before the analysis board opens: the engine works the processor hard, which can heat the phone and
 * drain the battery. The person picks light or standard analysis, and can ask not to be told again.
 */
export function HeatNotice({ onOpen }: { onOpen: () => void }) {
  const [dontShow, setDontShow] = useState(false);
  const choose = (power: 'light' | 'standard'): void => {
    updateAnalysis({ power, heatNoticeSeen: dontShow });
    heatPrompt.value = undefined;
    onOpen();
  };
  return (
    <Dialog
      title={t('heat.title')}
      onClose={() => {
        heatPrompt.value = undefined;
      }}
      actions={
        <>
          <button
            type="button"
            class="btn"
            onClick={() => {
              choose('standard');
            }}
          >
            {t('heat.full')}
          </button>
          <button
            type="button"
            class="btn primary"
            onClick={() => {
              choose('light');
            }}
          >
            {t('heat.light')}
          </button>
        </>
      }
    >
      <p>{t('heat.body', { depth: LIGHT_DEPTH })}</p>
      <Switch label={t('heat.dontShow')} checked={dontShow} onChange={setDontShow} />
    </Dialog>
  );
}
