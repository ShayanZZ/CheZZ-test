import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import { startGame } from './helpers';

// The reading runs in an inline worker: check the served app and the single file from disk.
const single = pathToFileURL(resolve('apps/web/dist-single/CheZZ.html')).href;
for (const [name, url] of [
  ['the app', '/'],
  ['CheZZ.html', single],
] as const) {
  test(`${name}: a screenshot is read into a position`, async ({ page }) => {
    await page.goto(url);
    await startGame(page);
    await page.getByRole('button', { name: 'Import', exact: true }).first().click();
    await page
      .locator('input[type=file][accept*="image"]')
      .first()
      .setInputFiles(resolve('packages/vision/tests/fixtures/green.png'));
    await expect(page.getByText(/\d+ pieces/i).first()).toBeVisible({ timeout: 30_000 });
  });
}
