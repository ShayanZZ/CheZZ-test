import { expect, type Page } from '@playwright/test';
import { clickMove, gameMoves, test } from './helpers';

/**
 * No button floats over other content on a see-through background.
 *
 * A button in a layer above scrolling content (a sticky bar, a pop-over, an overlay) needs something solid behind it, or
 * the content shows through its faint white fill. On every screen and dialog each visible button is walked up to the
 * first layer that floats, and reported when nothing on that way is opaque. Left out on purpose: the top bar (nothing
 * scrolls under it) and the frosted "Viewing move" bar (glass was asked for).
 */
const seeThroughButtons = (): { bad: string[]; count: number } => {
  const SKIP = ['.topbar', '.viewbar'];
  const alphaOf = (text: string): number => {
    const parts = text.split(/[ ,\\/]+/).filter(Boolean);
    return parts.length > 3 ? parseFloat(parts[3] ?? '1') : 1;
  };
  const solid = (style: CSSStyleDeclaration): boolean => {
    const color = style.backgroundColor;
    const match = /rgba?\(([^)]+)\)/.exec(color);
    if (match && color !== 'rgba(0, 0, 0, 0)' && alphaOf(match[1] ?? '') >= 0.97) return true;
    const stops = [...style.backgroundImage.matchAll(/rgba?\(([^)]+)\)/g)];
    return stops.length > 0 && stops.every((stop) => alphaOf(stop[1] ?? '') >= 0.97);
  };
  const visible = (el: Element): boolean => {
    const box = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    return (
      box.width > 0 &&
      box.height > 0 &&
      style.visibility !== 'hidden' &&
      style.display !== 'none' &&
      !el.closest('[inert]')
    );
  };
  const nameOf = (el: Element): string =>
    el.tagName.toLowerCase() + [...el.classList].map((c) => `.${c}`).join('');
  const scope: ParentNode = document.querySelector('dialog[open]') ?? document;
  const bad: string[] = [];
  let count = 0;
  for (const el of scope.querySelectorAll(
    'button, [role=button], [role=tab], [role=radio], a.btn, summary',
  )) {
    if (!visible(el) || SKIP.some((selector) => el.closest(selector))) continue;
    count += 1;
    let node: Element | null = el;
    let layer: Element | undefined;
    let backed = false;
    while (node && node !== document.documentElement) {
      const style = getComputedStyle(node);
      if (node.tagName === 'DIALOG') {
        layer = node;
        backed = true;
        break;
      }
      if (node.classList.contains('dialog-body') || solid(style)) backed = true;
      if (['sticky', 'fixed', 'absolute'].includes(style.position)) {
        layer = node;
        break;
      }
      node = node.parentElement;
    }
    // A button in the normal flow of a page sits on the page itself.
    if (layer && !backed) {
      // An icon-only button has empty text, so the first text that says something wins.
      const label = [el.textContent, el.getAttribute('aria-label')]
        .map((text) => text?.trim())
        .find(Boolean);
      bad.push(`"${(label ?? '').slice(0, 30)}" in ${nameOf(layer)}`);
    }
  }
  return { bad, count };
};

/** Audits what is on screen. `expect.soft`, so one run lists every offender, not only the first. */
async function audit(page: Page, label: string): Promise<void> {
  await page.waitForTimeout(350); // entrance animations
  const { bad, count } = await page.evaluate(seeThroughButtons);
  expect.soft(count, `${label}: controls found`).toBeGreaterThan(0);
  expect.soft(bad, `${label}: see-through buttons`).toEqual([]);
}

test.use({ serviceWorkers: 'block' });

for (const [screen, viewport, touch] of [
  ['desktop', { width: 1440, height: 900 }, false],
  ['phone', { width: 390, height: 844 }, true],
] as const) {
  test.describe(screen, () => {
    test.use({ viewport, hasTouch: touch, isMobile: touch });

    test(`no see-through floating button on any screen or dialog (${screen})`, async ({ page }) => {
      test.setTimeout(150_000);
      const dialog = page.locator('dialog[open]');
      await page.goto('/');
      await expect(dialog.locator('.dialog-actions')).toBeVisible();
      await audit(page, 'New game');
      await dialog.locator('.close-x').click();
      await expect(dialog).toHaveCount(0);
      await audit(page, 'start screen');

      await page.getByRole('button', { name: 'Settings' }).first().click();
      for (const tab of ['Board', 'Colours', 'Sound', 'Engine']) {
        await dialog.getByRole('tab', { name: tab }).click();
        await page.waitForTimeout(200);
        await audit(page, `Settings, ${tab}`);
      }
      await dialog.getByRole('button', { name: 'Close' }).last().click();
      await expect(dialog).toHaveCount(0);

      await page.getByRole('button', { name: 'New game' }).first().click();
      await dialog.getByRole('button', { name: 'Start game' }).click();
      await expect(page.locator('.board .piece')).toHaveCount(32);
      await audit(page, 'game');
      await clickMove(page, 'e2', 'e4');
      await expect(gameMoves(page)).toHaveCount(2, { timeout: 30_000 });
      await audit(page, 'game after a move');

      await page.locator('.menu-btn').first().click();
      await audit(page, 'appearance menu');
      await page.keyboard.press('Escape');

      for (const name of ['Options', 'Export', 'Import']) {
        await page.getByRole('button', { name, exact: true }).first().click();
        await expect(dialog).toBeVisible();
        await audit(page, name);
        for (const tab of await dialog.getByRole('tab').all()) {
          await tab.click();
          await audit(page, `${name}, ${(await tab.innerText()).trim()}`);
        }
        await page.keyboard.press('Escape');
        await expect(dialog).toHaveCount(0);
      }

      await page.getByRole('button', { name: 'Resign' }).first().click();
      await audit(page, 'resign');
      await dialog.locator('.btn.primary').click();
      await expect(page.locator('.result-mark')).toBeVisible();
      await audit(page, 'result');
      await dialog.locator('.btn').nth(1).click();
      // A touch screen is asked about heat before the first analysis.
      if (touch) {
        const light = dialog.getByRole('button', { name: 'Light analysis' });
        await expect(light).toBeVisible();
        await audit(page, 'analysis notice');
        await light.click();
      }
      await expect(page.locator('.analysis .board .piece').first()).toBeVisible();
      await page.waitForTimeout(600);
      await audit(page, 'analysis');
      await page.locator('.engine-card .icon-btn[aria-expanded]').click();
      await audit(page, 'analysis, engine options');
    });
  });
}
