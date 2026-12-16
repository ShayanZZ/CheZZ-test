import { expect } from '@playwright/test';
import { dragMove, openAnalysis, openPgn, PHONE, test } from './helpers';

const PGN = `[White "Ada"]
[Black "Bob"]
[Result "1-0"]

1. e4 e5 (1... c5 2. Nf3 d6) 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 1-0`;

for (const [screen, viewport] of [
  ['phone', PHONE],
  ['desktop', { width: 1280, height: 800 }],
] as const) {
  test(`analysis: engine lines, variations, PGN and flip (${screen})`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await openAnalysis(page);
    const lines = page.locator('.engine-line');
    const moves = page.locator('.tree .move');
    await expect(lines.first()).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('.board-arrows .arrow').first()).toBeVisible();

    await dragMove(page, 'e2', 'e4');
    await expect(moves).toHaveCount(1);
    // Pressing the second move of a line plays both.
    await lines.first().locator('.pv-move').nth(1).click({ timeout: 20_000 });
    await expect(moves).toHaveCount(3);

    // Going back and playing something else starts a variation.
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    await dragMove(page, 'a7', 'a6');
    await expect(page.locator('.variation')).not.toHaveCount(0);

    await openPgn(page, PGN);
    await expect(page.locator('.tree')).toContainText('Ba4');
    await expect(page.locator('.tree .variation')).toContainText('c5');
    await expect(page.locator('.analysis .plate')).toContainText(['Bob', 'Ada']);
    await expect(page.locator('.tree .move.current')).toContainText('Nf6');

    await page.keyboard.press('f');
    await expect(page.locator('.eval-bar.flipped')).toHaveCount(1);
    await page.getByRole('button', { name: 'Close analysis' }).click();
    // The analysis board is still on the page while it slides away.
    await expect(page.locator('.app.analysis')).toHaveCount(0);
    await expect(page.locator('.arena .board:visible')).toHaveCount(1);
  });
}
