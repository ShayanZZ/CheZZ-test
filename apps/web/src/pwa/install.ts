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
