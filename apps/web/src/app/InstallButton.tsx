import { useState } from 'preact/hooks';
import { t } from '../i18n';
import {
  hideInstallHelp,
  installApp,
  installHelpHidden,
  installOffer,
  manualInstall,
  type ManualInstall,
} from '../pwa/install';
import { Dialog } from '../ui/Dialog';
import { Icon } from '../ui/Icon';

const STEPS: Record<ManualInstall, () => string[]> = {
  ios: () => [t('install.ios.share'), t('install.ios.add'), t('install.confirm')],
  macSafari: () => [t('install.mac.menu'), t('install.mac.add'), t('install.confirm')],
  firefoxAndroid: () => [t('install.android.menu'), t('install.android.add')],
  firefoxWindows: () => [t('install.windows.button')],
};

/** Installs through the browser's prompt where there is one, and otherwise shows the steps. */
export function InstallButton() {
  const [help, setHelp] = useState(false);
  const manual = installHelpHidden.value ? null : manualInstall();
  if (!installOffer.value && !manual) return null;
  const close = (): void => {
    setHelp(false);
  };
  return (
    <>
      <button
        type="button"
        class="icon-btn"
        title={t('topbar.install')}
        aria-label={t('topbar.install')}
        onClick={() => {
          if (installOffer.value) installApp();
          else setHelp(true);
        }}
      >
        <Icon name="download" />
      </button>
      {help && manual && (
        <Dialog
          title={t('topbar.install')}
          onClose={close}
          actions={
            <>
              <button type="button" class="btn" onClick={hideInstallHelp}>
                {t('install.hide')}
              </button>
              <button type="button" class="btn primary" onClick={close}>
                {t('install.close')}
              </button>
            </>
          }
        >
          <ol class="install-steps">
            {STEPS[manual]().map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          {(manual === 'ios' || manual === 'macSafari') && <p>{t('install.separate')}</p>}
        </Dialog>
      )}
    </>
  );
}
