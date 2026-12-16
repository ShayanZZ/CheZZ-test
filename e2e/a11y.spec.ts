import axe from 'axe-core';
import { expect, type Page } from '@playwright/test';
import { openPgn, startGame, test } from './helpers';

/** The automated accessibility rules (axe-core, WCAG 2.2 AA and best practice) on every screen and dialog. */

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];
const PGN =
  '[White "Ada"]\n[Black "Bob"]\n[Result "1-0"]\n\n1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0';

/** `expect.soft`, so one run lists every failing rule with its elements and what to change. */
async function audit(page: Page, screen: string, skip: string[] = []): Promise<void> {
  await page.waitForTimeout(500); // entrance animations: a fading element has no settled contrast
  if (await page.evaluate(() => !('axe' in window))) await page.evaluate(axe.source);
  const failures = await page.evaluate(
    async ([tags, skipped]) => {
      const api = (window as unknown as { axe: typeof axe }).axe;
      const result = await api.run(document, { runOnly: { type: 'tag', values: tags } });
      return result.violations
        .filter((violation) => !skipped.includes(violation.id))
        .flatMap((violation) =>
          violation.nodes.map(
            (node) =>
              `${violation.id} (${violation.impact ?? 'unknown'}) ${node.target.join(' ')}: ${node.failureSummary ?? ''}`,
          ),
        );
    },
    [TAGS, skip] as const,
  );
  expect.soft(failures, screen).toEqual([]);
}

test.use({ serviceWorkers: 'block' });

for (const [screen, viewport, touch] of [
  ['desktop', { width: 1440, height: 900 }, false],
  ['phone', { width: 390, height: 844 }, true],
] as const) {
  test.describe(screen, () => {
    test.use({ viewport, hasTouch: touch });

    test(`accessibility rules pass on every screen and dialog (${screen})`, async ({ page }) => {
      test.setTimeout(240_000);
      const dialog = page.locator('dialog[open]');
      await page.goto('/');
      await expect(dialog).toBeVisible();
      await audit(page, 'New game');
      await dialog.locator('.close-x').click();
      await expect(dialog).toHaveCount(0);
      await audit(page, 'start screen');

      await page.getByRole('button', { name: 'New game' }).first().click();
      await startGame(page);
      await expect(page.locator('.board .piece')).toHaveCount(32);
      await audit(page, 'game');

      await page.locator('.menu-btn').first().click();
      // An open pop-over covers part of the page on purpose, which the target size rule reads as a hidden button.
      await audit(page, 'appearance menu', ['target-size']);
      await page.keyboard.press('Escape');

      await page.getByRole('button', { name: 'Settings' }).first().click();
      await expect(dialog.getByRole('tab').first()).toBeVisible();
      for (const tab of await dialog.getByRole('tab').all()) {
        await tab.click();
        await audit(page, `Settings, ${(await tab.innerText()).trim()}`);
      }
      await dialog.locator('.close-x').click();
      await expect(dialog).toHaveCount(0);

      await page.getByRole('button', { name: 'Resign' }).first().click();
      await audit(page, 'resign');
      await dialog.locator('.btn.primary').click();
      await expect(page.locator('.result-mark')).toBeVisible();
      await audit(page, 'result');
      await dialog.locator('.btn').nth(1).click();
      // A touch screen is warned that the engine heats it.
      const standard = dialog.getByRole('button', { name: 'Standard analysis' });
      if (touch) {
        await expect(standard).toBeVisible();
        await audit(page, 'heat notice');
        await dialog.getByRole('switch').click(); // not again: opening a game would ask a second time
        await standard.click();
      }
      await expect(page.locator('.analysis .board .piece').first()).toBeVisible();
      await audit(page, 'analysis');

      await page.getByRole('button', { name: 'Open game…' }).click();
      const text = dialog.locator('textarea');
      await expect(text.or(dialog.getByRole('heading', { name: /replace/i }))).toBeVisible();
      // A board with moves on it asks before replacing them.
      if (!(await text.isVisible())) await dialog.locator('.btn.primary').click();
      await expect(text).toBeVisible();
      await audit(page, 'import');
      await dialog.locator('.close-x').click();
      await expect(dialog).toHaveCount(0);
      await openPgn(page, PGN);
      await page.getByRole('button', { name: 'Review game' }).click();
      await expect(page.locator('[data-testid=verdict]')).toBeVisible({ timeout: 120_000 });
      await audit(page, 'analysis after review');
    });
  });
}
