import { signal } from '@preact/signals';
import { registerSW } from 'virtual:pwa-register';

/** True once the app shell and the lite engine are cached and the app works offline. */
export const offlineReady = signal(false);
/** True when a newer version has been downloaded and waits to be applied. */
export const updateReady = signal(false);

let applyUpdate: ((reloadPage?: boolean) => Promise<void>) | undefined;

export function initPwa(): void {
  applyUpdate = registerSW({
    immediate: true,
    onOfflineReady: () => {
      offlineReady.value = true;
    },
    onRegisteredSW: (_url, registration) => {
      if (registration) watchForUpdates(registration);
    },
    onNeedRefresh: () => {
      updateReady.value = true;
    },
  });
}

/** An app left open or installed looks for a new release on reconnecting, on return, and hourly. */
function watchForUpdates(registration: ServiceWorkerRegistration): void {
  let last = Date.now();
  const check = (): void => {
    if (!navigator.onLine || document.visibilityState !== 'visible') return;
    if (Date.now() - last < 15 * 60_000) return;
    last = Date.now();
    void registration.update().catch(() => undefined);
  };
  window.addEventListener('online', check);
  document.addEventListener('visibilitychange', check);
  setInterval(check, 60 * 60_000);
}

/** Activate the waiting service worker and reload. Call between games, never mid-move. */
export async function applyPendingUpdate(): Promise<void> {
  await applyUpdate?.(true);
}
