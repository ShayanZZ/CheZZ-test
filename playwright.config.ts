import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  timeout: 90_000,
  // One at a time: each test runs the engine, and parallel runs make slower computers time out.
  workers: 1,
  // Shared GitHub machines miss short animations now and then; a test that only passes again is listed as flaky.
  retries: process.env.CI ? 1 : 0,
  // On GitHub, failed tests are also listed as annotations on the run page.
  reporter: process.env.CI ? [['github'], ['line']] : 'list',
  use: {
    baseURL: 'http://127.0.0.1:4173',
    viewport: { width: 1280, height: 800 },
    // Windows uses the installed Edge, so nothing is downloaded (Playwright's server is blocked in
    // some countries). CHEZZ_CHROMIUM points to any other Chromium-based browser.
    ...(process.env.CHEZZ_CHROMIUM
      ? { launchOptions: { executablePath: process.env.CHEZZ_CHROMIUM } }
      : process.platform === 'win32' && !process.env.CI
        ? { channel: 'msedge' }
        : {}),
  },
  webServer: {
    command: 'pnpm --filter @chezz/web preview --port 4173 --host 127.0.0.1',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: true,
  },
});
