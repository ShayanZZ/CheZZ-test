import {
  appendFileSync,
  cpSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
} from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { expect, test } from '@playwright/test';
import { startGame, waitForOfflineReady } from './helpers';

const types: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.wasm': 'application/wasm',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json',
};

test('an update is offered during a game until dismissed', async ({ page }) => {
  // A private copy of the build, so that a "new release" can be published mid-test.
  const dir = mkdtempSync(join(tmpdir(), 'chezz-'));
  cpSync('apps/web/dist', dir, { recursive: true });
  const server = createServer((request, response) => {
    let file = join(dir, new URL(request.url ?? '/', 'http://local').pathname);
    if (!existsSync(file) || statSync(file).isDirectory()) file = join(dir, 'index.html');
    response.writeHead(200, {
      'content-type': types[extname(file)] ?? 'application/octet-stream',
      'cache-control': 'no-cache',
    });
    response.end(readFileSync(file));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    await page.goto(`http://127.0.0.1:${String((server.address() as AddressInfo).port)}/`);
    await waitForOfflineReady(page);
    await page.reload();
    await startGame(page);
    appendFileSync(join(dir, 'sw.js'), '\n// next release\n');
    await page.evaluate(async () => {
      await (await navigator.serviceWorker.getRegistration())?.update();
    });
    const later = page.getByRole('button', { name: 'Later' });
    await expect(later).toBeVisible({ timeout: 30_000 });
    await page.waitForTimeout(4000); // longer than an ordinary message
    await later.click();
    await expect(later).toBeHidden();
  } finally {
    server.closeAllConnections();
    server.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
