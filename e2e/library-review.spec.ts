import { expect, type Page } from '@playwright/test';
import { clickMove, gameMoves, startTwoPlayers, test } from './helpers';

async function openLibrary(page: Page) {
  await page.getByRole('button', { name: 'Library', exact: true }).first().click();
  const dialog = page.locator('dialog[open]');
  await expect(dialog.locator('.lib-count')).toBeVisible();
  return dialog;
}

test('a saved game is reviewed from the library, once, and the review is kept', async ({
  page,
}) => {
  await startTwoPlayers(page);
  for (const [index, move] of ['f2f3', 'e7e5', 'g2g4', 'd8h4'].entries()) {
    await clickMove(page, move.slice(0, 2), move.slice(2));
    await expect(gameMoves(page)).toHaveCount(index + 1);
  }
  await expect(page.locator('dialog[open]')).toBeVisible();
  await page.keyboard.press('Escape');

  let library = await openLibrary(page);
  const note = library.locator('.lib-row .lib-review:not(.busy)');
  await expect(note).toHaveCount(0);
  await library.locator('.lib-check').first().check();
  const review = library.locator('.lib-bulk').getByRole('button', { name: 'Review' });
  await review.click();
  await expect(note).toHaveText(/^Accuracy · White (\d+|–) · Black (\d+|–)$/, { timeout: 60_000 });
  const accuracy = (await note.textContent()) ?? '';

  const filter = library.locator('select[aria-label="Review"]');
  await filter.selectOption('unreviewed');
  await expect(library.locator('.lib-row')).toHaveCount(0);
  await filter.selectOption('reviewed');
  await expect(library.locator('.lib-row')).toHaveCount(1);
  await filter.selectOption('all');

  // The same effort again is not searched again.
  await review.click();
  await expect(library.locator('.lib-notice')).toContainText('already have');

  await page.reload();
  await page.locator('dialog[open] .close-x').click();
  library = await openLibrary(page);
  await expect(library.locator('.lib-row .lib-review:not(.busy)')).toHaveText(accuracy);

  // On the analysis board the kept review is there without asking for it.
  await library.locator('.lib-row .lib-main').first().click();
  await page.getByRole('button', { name: 'Analysis', exact: true }).first().click();
  await page.getByRole('button', { name: 'Summary', exact: true }).click();
  await expect(page.getByTestId('review-summary')).toBeVisible();
});

const PGN = `[White "Anna"]
[Black "Ben"]
[Result "1-0"]

1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0
`;

test('a queued review can be stopped; one made on the analysis board is kept', async ({ page }) => {
  await startTwoPlayers(page);
  let library = await openLibrary(page);
  await library
    .locator('input[type="file"]')
    .setInputFiles({ name: 'club.pgn', mimeType: 'text/plain', buffer: Buffer.from(PGN) });
  const row = library.locator('.lib-row', { hasText: 'Anna' });
  await row.locator('.lib-check').check();
  await library.locator('.lib-bulk').getByRole('button', { name: 'Review' }).click();
  const queue = library.locator('.lib-queue');
  await expect(queue).toContainText('Reviewing game 1 of 1');
  await queue.getByRole('button', { name: 'Cancel' }).click();
  await expect(queue).toBeHidden();
  await expect(page.getByText('Review stopped').first()).toBeVisible();
  await expect(row.locator('.lib-review')).toHaveCount(0);

  await row.locator('.lib-main').click();
  await page.getByRole('button', { name: 'Analysis', exact: true }).first().click();
  await page.locator('.review-panel .btn.primary').click();
  await expect(page.getByTestId('verdict')).toBeVisible({ timeout: 60_000 });
  await page.getByRole('button', { name: 'Close analysis' }).click();
  library = await openLibrary(page);
  await expect(library.locator('.lib-row')).toHaveCount(1);
  await expect(library.locator('.lib-review')).toContainText('Accuracy');
});
