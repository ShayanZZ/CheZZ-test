import { expect, type Locator, type Page } from '@playwright/test';
import { openAnalysis, startTwoPlayers, test } from './helpers';

/**
 * Keyboard focus and page zoom, the two checks that were done by hand before a release:
 *
 * - Tab goes through every screen and dialog without a trap, every stop is on screen, not covered by anything else,
 *   shows a focus indicator (an outline or shadow, or else the picture of the control changes when it loses the focus), and a dialog keeps the focus
 *   inside itself (WCAG 2.1.2, 2.4.3, 2.4.7, 2.4.11). No element has a positive tabindex.
 * - Escape closes a dialog or menu and the focus goes back to the control that opened it.
 * - At 200% and 400% page zoom (a 1280 x 800 window becomes 640 x 400 and 320 x 200 CSS pixels) the page has no sideways
 *   scrolling and every control can be reached and lies fully on screen (WCAG 1.4.4, 1.4.10).
 *
 * Two CSS pixels of slack are allowed at the edges: a control at the very end of a scrolling page can overhang by a
 * fraction of a pixel from rounding at 200% and 400%.
 *
 * The order of the stops is printed for every screen ("Tab order, …"). Whether that order makes sense to a person is the
 * one thing left to read by eye.
 */

test.use({ serviceWorkers: 'block' });

interface Focused {
  name: string;
  again: boolean;
  inView: boolean;
  reachable: boolean;
  inScope: boolean;
  positive: boolean;
  styled: boolean;
  rect: { x: number; y: number; width: number; height: number };
}

/** What the focus is on now, or null when it is on the page itself (Tab went out through the browser's own controls). */
function focused(page: Page, scope: string | undefined): Promise<Focused | null> {
  return page.evaluate((within) => {
    const el = document.activeElement as HTMLElement | null;
    if (!el || el === document.body || el === document.documentElement) return null;
    const seen = ((window as unknown as { __seen?: WeakSet<Element> }).__seen ??= new WeakSet());
    const again = seen.has(el);
    seen.add(el);
    const r = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    const aria = el.getAttribute('aria-label') ?? '';
    const own = el.innerText !== '' ? el.innerText : (el.getAttribute('title') ?? '');
    const text = (aria !== '' ? aria : own).trim().replace(/\s+/g, ' ').slice(0, 40);
    const role = el.getAttribute('role');
    const cls = typeof el.className === 'string' ? el.className.split(' ')[0] : '';
    const name = `${el.tagName.toLowerCase()}${role ? `[${role}]` : ''} "${text}"${cls ? ` .${cls}` : ''}`;
    const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    // A custom control may keep its real input out of sight and draw a sibling instead: anything inside the same parent counts.
    const reachable =
      !!top &&
      (top === el || el.contains(top) || top.contains(el) || !!el.parentElement?.contains(top));
    return {
      name,
      again,
      inView:
        r.width > 0 &&
        r.height > 0 &&
        r.left >= -2 &&
        r.top >= -2 &&
        r.right <= window.innerWidth + 2 &&
        r.bottom <= window.innerHeight + 2,
      reachable,
      inScope: within ? !!el.closest(within) : true,
      positive: el.tabIndex > 0,
      styled:
        (style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0) ||
        style.boxShadow !== 'none',
      rect: { x: r.left, y: r.top, width: r.width, height: r.height },
    };
  }, scope);
}

/**
 * Whether the control looks different with and without the focus (the focus ring, or whatever else marks it). Only asked
 * of a control without an outline or shadow of its own. A panel that is replacing its content can take the focused
 * element out of the page while the pictures are taken, so a "no" is checked again twice.
 */
async function showsFocus(page: Page, rect: Focused['rect']): Promise<boolean> {
  const view = page.viewportSize();
  if (!view) return true;
  const pad = 8;
  const x = Math.max(0, Math.floor(rect.x - pad));
  const y = Math.max(0, Math.floor(rect.y - pad));
  const clip = {
    x,
    y,
    width: Math.max(1, Math.min(view.width - x, Math.ceil(rect.width + 2 * pad))),
    height: Math.max(1, Math.min(view.height - y, Math.ceil(rect.height + 2 * pad))),
  };
  for (let attempt = 0; attempt < 3; attempt += 1) {
    if (attempt > 0) await page.waitForTimeout(250);
    const withFocus = await page.screenshot({ clip, animations: 'disabled' });
    const held = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      (window as unknown as { __back?: HTMLElement | null }).__back = el;
      el?.blur();
      return !!el?.isConnected;
    });
    const without = await page.screenshot({ clip, animations: 'disabled' });
    await page.evaluate(() => (window as unknown as { __back?: HTMLElement }).__back?.focus());
    if (held && !withFocus.equals(without)) return true;
  }
  return false;
}

/**
 * Presses Tab round the whole screen once (or dialog, when `scope` is its selector) and returns what is wrong.
 * `label` names the screen in the report; the stops in order are printed.
 */
async function tabAround(page: Page, label: string, scope?: string): Promise<void> {
  await page.waitForTimeout(500); // entrance animations
  const names: string[] = [];
  const problems: string[] = [];
  let closed = false;
  for (let presses = 0; presses < 120; presses += 1) {
    await page.keyboard.press('Tab');
    const now = await focused(page, scope);
    if (!now) continue; // out through the browser's own controls and round again
    if (now.again) {
      closed = true;
      break;
    }
    names.push(now.name);
    if (!now.inView) problems.push(`${now.name}: not fully on screen`);
    if (!now.reachable) problems.push(`${now.name}: covered by something else`);
    if (!now.inScope) problems.push(`${now.name}: the focus left ${scope ?? 'the page'}`);
    if (now.positive) problems.push(`${now.name}: has a positive tabindex`);
    if (now.inView && !now.styled && !(await showsFocus(page, now.rect)))
      problems.push(`${now.name}: no visible focus indicator (at ${JSON.stringify(now.rect)})`);
  }
  if (!closed)
    problems.push('Tab did not come back to its first stop within 120 presses (a trap?)');
  if (names.length === 0) problems.push('no element can be reached with Tab');
  process.stdout.write(`Tab order, ${label}: ${names.join('  >  ')}\n`);
  expect.soft(problems, `Tab: ${label} (${String(names.length)} stops)`).toEqual([]);
  // Leave the focus where the next screen expects to start.
  await page.evaluate(() => {
    (window as unknown as { __seen?: WeakSet<Element> }).__seen = new WeakSet();
    (document.activeElement as HTMLElement | null)?.blur();
  });
}

const dialog = (page: Page) => page.locator('dialog[open]');

async function closeDialog(page: Page): Promise<void> {
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toHaveCount(0);
}

test('Tab goes through every screen and dialog', async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto('/');
  await expect(dialog(page)).toBeVisible();
  await tabAround(page, 'New game dialog', 'dialog[open]');
  await closeDialog(page);

  await tabAround(page, 'start screen');

  await page.getByRole('button', { name: 'Library', exact: true }).first().click();
  await expect(dialog(page)).toBeVisible();
  await tabAround(page, 'Library dialog', 'dialog[open]');
  await closeDialog(page);

  await page.getByRole('button', { name: 'Board editor' }).first().click();
  await expect(dialog(page)).toBeVisible();
  await tabAround(page, 'Board editor dialog', 'dialog[open]');
  await closeDialog(page);

  await startTwoPlayers(page);
  await tabAround(page, 'game');

  await page.getByRole('button', { name: 'Settings' }).first().click();
  await expect(dialog(page).getByRole('tab').first()).toBeVisible();
  for (const tab of await dialog(page).getByRole('tab').all()) {
    await tab.click();
    await tabAround(page, `Settings, ${(await tab.innerText()).trim()}`, 'dialog[open]');
  }
  await closeDialog(page);

  await page.getByRole('button', { name: 'Resign' }).first().click();
  await expect(dialog(page)).toBeVisible();
  await tabAround(page, 'Resign dialog', 'dialog[open]');
  await dialog(page).locator('.btn.primary').click();
  await expect(page.locator('.result-mark')).toBeVisible();
  await tabAround(page, 'result');
  await dialog(page).locator('.btn').nth(1).click();
  await expect(page.locator('.analysis .board .piece').first()).toBeVisible();
  await tabAround(page, 'analysis board');

  await page.getByRole('button', { name: 'Open game…' }).click();
  await expect(dialog(page)).toBeVisible();
  await tabAround(page, 'Open game dialog', 'dialog[open]');
});

test('Escape closes a dialog or menu and the focus goes back to its control', async ({ page }) => {
  await startTwoPlayers(page);
  for (const name of ['Settings', 'Resign']) {
    const opener = page.getByRole('button', { name }).first();
    await opener.focus();
    await page.keyboard.press('Enter');
    await expect(dialog(page)).toBeVisible();
    await expect(page.locator('dialog[open]:focus-within')).toHaveCount(1);
    await closeDialog(page);
    await expect.soft(opener, `focus after closing ${name}`).toBeFocused();
  }
  const menu = page.locator('.menu-btn').first();
  await menu.focus();
  await page.keyboard.press('Enter');
  await expect(menu).toHaveAttribute('aria-expanded', 'true');
  // The menu listens for keys only once it has finished opening, so an Escape pressed in its first moments is repeated.
  await expect(async () => {
    await page.keyboard.press('Escape');
    await expect(menu).toHaveAttribute('aria-expanded', 'false', { timeout: 600 });
  }).toPass({ timeout: 8_000 });
  await expect.soft(menu, 'focus after closing the appearance menu').toBeFocused();
});

/** A 1280 x 800 window at 200% and 400% page zoom. */
for (const zoom of [2, 4]) {
  test.describe(`page zoom ${String(zoom * 100)}%`, () => {
    test.use({
      viewport: { width: 1280 / zoom, height: 800 / zoom },
      deviceScaleFactor: zoom,
    });

    /** No sideways scrolling, and every control in `scope` can be scrolled to and lies fully on screen. */
    async function fits(page: Page, label: string, scope: string): Promise<void> {
      await page.waitForTimeout(500);
      const view = page.viewportSize();
      if (!view) return;
      const wide = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect.soft(wide, `${label}: sideways scrolling (px)`).toBeLessThanOrEqual(1);
      const controls = page.locator(
        `${scope} :is(button, a[href], input, select, textarea, [role=tab], [role=radio], [role=switch]):visible`,
      );
      const outside = async (control: Locator): Promise<boolean> => {
        await control.scrollIntoViewIfNeeded();
        const box = await control.boundingBox();
        return (
          !!box &&
          (box.x < -2 ||
            box.y < -2 ||
            box.x + box.width > view.width + 2 ||
            box.y + box.height > view.height + 2)
        );
      };
      // A second look after a moment: a panel that is still settling is not a failure.
      const suspects: Locator[] = [];
      for (const control of await controls.all())
        if (await outside(control)) suspects.push(control);
      await page.waitForTimeout(400);
      const problems: string[] = [];
      for (const control of suspects) {
        if (!(await outside(control))) continue;
        const box = await control.boundingBox();
        const name = (
          (await control.getAttribute('aria-label')) ?? (await control.innerText().catch(() => ''))
        )
          .trim()
          .slice(0, 30);
        problems.push(
          `"${name}" is not fully on screen after scrolling to it (${JSON.stringify(box)} in ${String(view.width)} x ${String(view.height)})`,
        );
      }
      expect.soft(problems, `${label}: controls`).toEqual([]);
    }

    test('the screens stay usable', async ({ page }) => {
      test.setTimeout(240_000);
      await page.goto('/');
      await expect(dialog(page)).toBeVisible();
      await fits(page, 'New game dialog', 'dialog[open]');
      await tabAround(page, `New game dialog at ${String(zoom * 100)}%`, 'dialog[open]');
      await page.locator('dialog[open] .close-x').click();
      await expect(dialog(page)).toHaveCount(0);

      await startTwoPlayers(page);
      await fits(page, 'game', 'body');
      const board = await page.locator('.board:visible').boundingBox();
      // A square is at least 30 screen pixels (page zoom times CSS pixels).
      expect
        .soft((board?.width ?? 0) * zoom, 'game: board width on screen (px)')
        .toBeGreaterThanOrEqual(240);
      await tabAround(page, `game at ${String(zoom * 100)}%`);

      await page.getByRole('button', { name: 'Settings' }).first().click();
      await expect(dialog(page).getByRole('tab').first()).toBeVisible();
      for (const tab of await dialog(page).getByRole('tab').all()) {
        await tab.click();
        await fits(page, `Settings, ${(await tab.innerText()).trim()}`, 'dialog[open]');
      }
      await closeDialog(page);
    });

    test('the analysis board stays usable', async ({ page }) => {
      await openAnalysis(page);
      await fits(page, 'analysis board', 'body');
      const board = await page.locator('.analysis .board').boundingBox();
      expect
        .soft((board?.width ?? 0) * zoom, 'analysis: board width on screen (px)')
        .toBeGreaterThanOrEqual(240);
      await tabAround(page, `analysis board at ${String(zoom * 100)}%`);
    });
  });
}
