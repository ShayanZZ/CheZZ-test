import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, type Locator, type Page } from '@playwright/test';
import { dragMove, gameMoves, hoverForTooltip, startGame, test } from './helpers';

const FILE = resolve('apps/web/dist-single/CheZZ.html');
const URL_ON_DISK = pathToFileURL(FILE).href;
const LOCKED = 'Full is available in the online version of CheZZ.';

test.skip(!existsSync(FILE), 'needs CheZZ.html: run `pnpm build:single` first');

const message = (page: Page) => page.getByRole('status').filter({ hasText: LOCKED });

async function openEngineSettings(page: Page): Promise<Locator> {
  await page.goto(URL_ON_DISK);
  await page.locator('dialog[open] .close-x').click();
  await page.getByRole('button', { name: 'Settings' }).first().click();
  await page.getByRole('tab', { name: 'Engine' }).click();
  const full = page.locator('dialog[open]').getByRole('radio', { name: 'Full', exact: true });
  await expect(full).toHaveAttribute('aria-disabled', 'true');
  await expect(full).toHaveClass(/locked/);
  return full;
}

test('CheZZ.html from disk: the engine replies, analysis shows lines, a review finishes', async ({
  page,
}) => {
  test.setTimeout(150_000);
  await page.goto(URL_ON_DISK);
  await startGame(page);
  await expect(page.locator('html')).toHaveAttribute('data-engine', 'lite-single', {
    timeout: 20_000,
  });
  await dragMove(page, 'e2', 'e4');
  await expect(gameMoves(page)).toHaveCount(2, { timeout: 30_000 });

  await page.getByRole('button', { name: 'Analysis', exact: true }).last().click();
  await expect(page.locator('.engine-line').first()).toBeVisible({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Review game' }).click();
  await expect(page.locator('[data-testid=verdict]')).toBeVisible({ timeout: 90_000 });
});

test('CheZZ.html: Full is locked and says why on hover and click', async ({ page }) => {
  const full = await openEngineSettings(page);
  await hoverForTooltip(page, full, LOCKED);
  // Forced: the button is marked disabled on purpose and still answers a press with the reason.
  await full.click({ force: true });
  await expect(message(page)).toBeVisible();
  await expect(full).not.toBeChecked();

  // The same control on the analysis board is locked the same way.
  await page.locator('dialog[open]').getByRole('button', { name: 'Close' }).last().click();
  await page.getByRole('button', { name: 'Analysis', exact: true }).last().click();
  await page.getByRole('button', { name: 'Engine options' }).click();
  await expect(
    page.locator('.engine-options').getByRole('radio', { name: 'Full', exact: true }),
  ).toHaveAttribute('aria-disabled', 'true');
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true });

  test('CheZZ.html: tapping the locked Full says why', async ({ page }) => {
    const full = await openEngineSettings(page);
    await full.tap({ force: true });
    await expect(message(page)).toBeVisible();
    await expect(full).not.toBeChecked();
  });
});
