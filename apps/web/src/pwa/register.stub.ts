// Stand-in for `virtual:pwa-register` in the single-file build, which has no service worker.
export function registerSW(): (reloadPage?: boolean) => Promise<void> {
  return () => Promise.resolve();
}
