import { expect, type Page } from '@playwright/test';
import { clickMove, gameMoves, startTwoPlayers, test } from './helpers';

test.use({ serviceWorkers: 'block' });

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const fen = (page: Page) => page.locator('dialog[open] .ed-fen').locator('input, textarea');

test('the board editor opens on the position on the board', async ({ page }) => {
  const current = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
  await startTwoPlayers(page);
  await clickMove(page, 'e2', 'e4');
  await expect(gameMoves(page)).toHaveCount(1);

  await page.getByRole('button', { name: 'Board editor' }).click();
  await expect(fen(page)).toHaveValue(current);
  const actions = page.locator('dialog[open] .ed-actions .btn');
  await expect(actions.nth(0)).toHaveText('Starting position');
  await expect(actions.nth(1)).toHaveText('Load current');
  await page.getByRole('button', { name: 'Starting position' }).click();
  await expect(fen(page)).toHaveValue(START);
  await page.getByRole('button', { name: 'Load current' }).click();
  await expect(fen(page)).toHaveValue(current);
});

test('without a game the board editor opens on the starting position', async ({ page }) => {
  await page.goto('/');
  await page.locator('dialog[open] .close-x').click();
  await page.getByRole('button', { name: 'Board editor' }).click();
  await expect(fen(page)).toHaveValue(START);
  await expect(page.getByRole('button', { name: 'Load current' })).toHaveCount(0);
});

for (const width of [390, 340, 300]) {
  test(`no word in the library filters is split at ${String(width)} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/');
    await page.locator('dialog[open] .close-x').click();
    await page.getByRole('button', { name: 'Library', exact: true }).first().click();
    const filters = page.locator('dialog[open] .lib-filters .seg');
    await expect(filters.first()).toBeVisible();
    // Also with a wider font than the one the app asks for, where one is installed.
    for (const font of [null, 'DejaVu Sans, Verdana']) {
      if (font) await page.addStyleTag({ content: `* { font-family: ${font} !important }` });
      await expect
        .poll(() =>
          filters.evaluateAll((all) =>
            all
              .filter((segment) => {
                const range = document.createRange();
                range.selectNodeContents(segment);
                const lines = new Set(
                  [...range.getClientRects()].map((rect) => Math.round(rect.top)),
                ).size;
                return lines > segment.textContent.trim().split(/\s+/).length;
              })
              .map((segment) => segment.textContent),
          ),
        )
        .toEqual([]);
    }
  });
}
