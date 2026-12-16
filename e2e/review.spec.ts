import { expect, type Page } from '@playwright/test';
import { dragMove, openAnalysis, openPgn, PHONE, test } from './helpers';

// Scholar's mate: 3… Nf6 allows mate, so Black has one position to practise.
const PGN = `[White "Ada"]
[Black "Bob"]
[Result "1-0"]

1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0`;

async function review(page: Page): Promise<void> {
  await page.locator('.review-panel .btn.primary').click();
  await expect(page.getByTestId('verdict')).toBeVisible({ timeout: 60_000 });
}

test('a game review marks the mistake, shows the best move and can be cancelled', async ({
  page,
}) => {
  await openAnalysis(page);
  const start = page.locator('.review-panel .btn.primary');
  await expect(start).toBeDisabled();
  await openPgn(page, PGN);
  await review(page);
  await expect(page.getByTestId('eval-graph')).toBeAttached();

  await page.getByRole('button', { name: 'Previous mistake' }).click();
  await expect(page.locator('.tree .move.current')).toContainText('Nf6');
  await expect(page.locator('.board-badge .badge')).toHaveCount(1);
  await page.getByRole('button', { name: 'Show best move' }).click();
  await expect(page.locator('.tree .variation')).not.toHaveCount(0);

  // The start of the graph is the start of the game.
  await page.getByTestId('eval-graph').click({ position: { x: 2, y: 10 } });
  await expect(page.locator('.tree .move.current')).toHaveCount(0);
  await expect(page.locator('.board-badge .badge')).toHaveCount(0);

  // A second, deeper run can be stopped half way.
  await page.getByRole('button', { name: 'Summary', exact: true }).click();
  await expect(page.getByTestId('review-summary')).toContainText('Accuracy');
  await page.locator('.review-panel').getByRole('radio', { name: 'Deep' }).click();
  await page.getByRole('button', { name: 'Review again' }).click();
  await expect(page.locator('.review-progress')).toBeVisible();
  await page.locator('.review-panel').getByRole('button', { name: 'Cancel' }).click();
  await expect(page.locator('.review-progress')).toHaveCount(0);
});

test.describe('on a touch screen', () => {
  test.use({ viewport: PHONE, hasTouch: true });

  test('learn from mistakes: a poor try, the solution, finish and close', async ({ page }) => {
    await openAnalysis(page, true);
    await openPgn(page, PGN);
    await review(page);
    await page.getByRole('button', { name: 'Summary', exact: true }).click();
    await page.getByTestId('learn-start').getByRole('button').first().click();
    const learn = page.getByTestId('learn');
    await expect(learn).toBeVisible();
    // The engine must not give the answer away.
    await expect(page.locator('.analysis .board-arrows .arrow')).toHaveCount(0);
    await expect(page.locator('.analysis .collapse.open .engine-panel')).toHaveCount(0);

    await dragMove(page, 'h7', 'h6');
    await expect(learn).toContainText('better', { timeout: 30_000 });
    await learn.getByRole('button', { name: 'Show solution' }).click();
    await learn.getByRole('button', { name: 'Finish' }).click();
    await learn.getByRole('button', { name: 'Close' }).click();
    await expect(learn).toBeHidden();
    await expect(page.getByTestId('learn-start')).toBeAttached();
  });
});
