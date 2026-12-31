import { expect, type Page } from '@playwright/test';
import { dragMove, openAnalysis, openPgn, PHONE, test } from './helpers';

// Scholar's mate: 3… Nf6 allows mate, so Black has one position to practice.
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

test('a review carries on while the browser tab is hidden', async ({ page }) => {
  await openAnalysis(page);
  await openPgn(
    page,
    `1. d4 d5 2. Nf3 Nc6 3. Bf4 Bg4 4. Nbd2 f6 5. e3 e5 6. h3 Bxf3 7. Qxf3 Bb4 8. a3 Bxd2+ 9. Kxd2 exf4 10. Qxf4 Qd6 11. Qf5 Nh6 12. Qh5+ g6 13. Qxh6 g5 14. Bb5 Qe6 15. Rhe1 O-O-O 16. f3 Na5 17. e4 dxe4 18. fxe4 Nc4+ 19. Kc3 a6 20. Bxc4 Qd6 21. e5 Qxd4+ 22. Kb3 b5 23. Be6+ Kb7 24. c3 Qa4+ 25. Ka2 b4 26. cxb4 Rd2 27. Rac1 c5 28. bxc5 Qh4 29. Qg7+ Kc6 30. Qxh8 Qc4+ 31. Bxc4 Kxc5 32. Qc8+ Kd4 33. Rc3 Rxg2 34. Rd3# 1-0`,
  );
  await page.locator('.review-panel').getByRole('radio', { name: 'Deep' }).click();
  await page.locator('.review-panel .btn.primary').click();
  await expect(page.locator('.review-progress')).toBeVisible();
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  // Longer than the delay after which a hidden tab stops its open-ended analysis.
  await page.waitForTimeout(13_000);
  await expect(page.locator('.review-progress, [data-testid="verdict"]').first()).toBeVisible();
});
