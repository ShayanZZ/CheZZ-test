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
import { BrandMark } from '../ui/BrandMark';
import { Dialog } from '../ui/Dialog';
import { Icon } from '../ui/Icon';

const STEPS: Record<ManualInstall, () => string[]> = {
  ios: () => [t('install.ios.share'), t('install.ios.add'), t('install.confirm')],
  macSafari: () => [t('install.mac.menu'), t('install.mac.add'), t('install.confirm')],
  android: () => [t('install.menu'), t('install.android.add')],
  desktop: () => [t('install.desktop.icon'), t('install.desktop.menu')],
  firefoxAndroid: () => [t('install.menu'), t('install.android.add')],
  firefoxWindows: () => [t('install.windows.button')],
  unsupported: () => [t('install.unsupported.open'), t('install.unsupported.install')],
};

/** A catalog string with its `**key words**` marked. */
const marked = (text: string) =>
  text.split('**').map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : part));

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
          title={
            <>
              {t('install.title')} Che<span class="install-zz">ZZ</span>
            </>
          }
          onClose={close}
          centered
          plain
          class="install"
          mark={
            <span class="install-tile">
              <BrandMark size={48} />
            </span>
          }
        >
          <p class="install-lead">
            {t(manual === 'unsupported' ? 'install.lead.unsupported' : 'install.lead')}
          </p>
          <ol class="install-steps">
            {STEPS[manual]().map((step) => (
              <li key={step}>{marked(step)}</li>
            ))}
          </ol>
          {(manual === 'ios' || manual === 'macSafari') && (
            <p class="install-note">{t('install.separate')}</p>
          )}
          <button type="button" class="btn primary install-ok" onClick={close}>
            {t('install.close')}
          </button>
          <button type="button" class="link install-hide" onClick={hideInstallHelp}>
            {t('install.hide')}
          </button>
        </Dialog>
      )}
    </>
  );
}
