import { signal } from '@preact/signals';

interface InstallEvent extends Event {
  prompt(): Promise<unknown>;
}

/** Set while the browser offers to install the app (Chromium-based browsers only). */
export const installOffer = signal<InstallEvent | null>(null);

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  installOffer.value = event as InstallEvent;
});
window.addEventListener('appinstalled', () => {
  installOffer.value = null;
});

/** An offer can be shown once; the browser sends a new one if it is dismissed and still applies. */
export function installApp(): void {
  const offer = installOffer.value;
  installOffer.value = null;
  void offer?.prompt();
}

/** The kind of steps that install the app by hand; `unsupported` is a browser that cannot install it at all. */
export type ManualInstall =
  'ios' | 'macSafari' | 'android' | 'desktop' | 'firefoxAndroid' | 'firefoxWindows' | 'unsupported';

function browserWithSteps(): ManualInstall {
  const ua = navigator.userAgent;
  // An iPad can present itself as a Mac; a Mac has no touch screen.
  if (/iPhone|iPad|iPod/.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1))
    return 'ios';
  const android = ua.includes('Android');
  if (ua.includes('Firefox/')) {
    if (android) return 'firefoxAndroid';
    return ua.includes('Windows') ? 'firefoxWindows' : 'unsupported';
  }
  if (android) return 'android';
  if (/Chrom|Edg/.test(ua)) return 'desktop';
  return ua.includes('Macintosh') && ua.includes('Safari/') ? 'macSafari' : 'unsupported';
}

/** The steps to show, or null: already running as an app or opened as a file. */
export function manualInstall(): ManualInstall | null {
  const asApp =
    matchMedia('(display-mode: standalone)').matches ||
    ('standalone' in navigator && navigator.standalone === true);
  return asApp || location.protocol === 'file:' ? null : browserWithSteps();
}

// These browsers never tell a page that it was installed, so the person can put the button away.
const HIDE_KEY = 'chezz.install-help';

function readHidden(): boolean {
  try {
    return localStorage.getItem(HIDE_KEY) === 'hidden';
  } catch {
    return false;
  }
}

export const installHelpHidden = signal(readHidden());

export function hideInstallHelp(): void {
  installHelpHidden.value = true;
  try {
    localStorage.setItem(HIDE_KEY, 'hidden');
  } catch {
    // Storage is blocked: the button stays hidden for this visit only.
  }
}
