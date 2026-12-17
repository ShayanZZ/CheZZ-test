import { expect } from '@playwright/test';
import { dragMove, gameMoves, startGame, test } from './helpers';

test.use({
  serviceWorkers: 'block',
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  isMobile: true,
});

test('on a phone: status line, heat notice, and Back closes what is open', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('radio', { name: 'Two players' }).click();
  await page.getByText('Face to face').click();
  await startGame(page);
  for (const [from, to] of [
    ['e2', 'e4'],
    ['e7', 'e5'],
    ['g1', 'f3'],
    ['b8', 'c6'],
  ] as const) {
    await dragMove(page, from, to);
  }
  await expect(gameMoves(page)).toHaveCount(4);
  const address = page.url();

  // The status line fades in while an earlier move is shown; it does not pop up.
  await page.evaluate(() => {
    const slot = document.querySelector('.status-slot');
    const record = { faded: false };
    (window as unknown as { fade: typeof record }).fade = record;
    const tick = () => {
      const opacity = slot ? Number(getComputedStyle(slot).opacity) : 1;
      if (opacity > 0 && opacity < 1) record.faded = true;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await page.locator('.movelist .mv').first().click();
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { fade: { faded: boolean } }).fade.faded))
    .toBe(true);
  await page.getByRole('button', { name: 'Back to the game' }).click();

  // A touch screen is warned about heat before the first analysis.
  await page.getByRole('button', { name: 'Analysis', exact: true }).last().click();
  const dialog = page.locator('dialog[open]');
  await expect(dialog.getByRole('heading', { level: 2 })).toHaveText('Analysis is demanding');
  await dialog.getByRole('switch').click();
  await dialog.getByRole('button', { name: 'Light analysis' }).click();
  await expect(page.locator('.analysis .board .piece')).toHaveCount(32);
  await expect
    .poll(() =>
      page.evaluate(() => {
        const data = JSON.parse(localStorage.getItem('chezz.settings') ?? '{}') as {
          settings?: { analysis?: { power?: string; heatNoticeSeen?: boolean } };
        };
        return data.settings?.analysis;
      }),
    )
    .toMatchObject({ power: 'light', heatNoticeSeen: true });

  await page.goBack();
  await expect(page.locator('.analysis')).toHaveCount(0);
  await expect(page.locator('.arena')).toBeVisible();

  await page.getByRole('button', { name: 'New game' }).first().click();
  await expect(dialog).toBeVisible();
  await page.goBack();
  await expect(dialog).toHaveCount(0);
  expect(page.url()).toBe(address);

  const list = page.locator('.menu-pop');
  await page.getByRole('button', { name: /^Appearance/ }).click();
  await expect(list).toBeVisible();
  await page.goBack();
  await expect(list).toHaveCount(0);
  expect(page.url()).toBe(address);
});
