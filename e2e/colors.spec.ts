import { expect, type Page } from '@playwright/test';
import { test } from './helpers';

test.use({ serviceWorkers: 'block', permissions: ['clipboard-read', 'clipboard-write'] });

const cssVars = (page: Page, ...names: string[]) =>
  page.evaluate((all) => {
    const style = getComputedStyle(document.documentElement);
    return all.map((name) => style.getPropertyValue(name).trim());
  }, names);

async function expectVars(page: Page, values: Record<string, string>): Promise<void> {
  await expect.poll(() => cssVars(page, ...Object.keys(values))).toEqual(Object.values(values));
}

async function openSettings(page: Page, tab?: string): Promise<void> {
  await page.getByRole('button', { name: 'Settings' }).first().click();
  if (tab) await page.getByRole('tab', { name: tab }).click();
  await expect(page.locator('dialog[open] [role="tabpanel"]')).toBeVisible();
}

async function firstVisit(page: Page): Promise<void> {
  await page.goto('/');
  await page.locator('dialog[open] .close-x').click();
}

for (const [screen, width, height] of [
  ['desktop', 1280, 900],
  ['phone', 390, 844],
] as const) {
  test(`board colours: presets, custom pair, reset and menu (${screen})`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await firstVisit(page);
    await openSettings(page);
    const options = page.locator('dialog[open] .theme-option');
    await expect(options).toHaveCount(12);
    await expect(options.last()).toHaveText('Custom');
    await expect(page.locator('dialog[open] .custom-colors')).toBeHidden();

    await page.getByRole('radio', { name: 'Midnight' }).click();
    await expectVars(page, { '--sq-light': '#8b95a6', '--sq-dark': '#3c4558' });
    await page.getByRole('radio', { name: 'Custom' }).click();
    const pickers = page.locator('dialog[open] input[type="color"]');
    await pickers.nth(0).fill('#f4e3b2');
    await pickers.nth(1).fill('#a0522d');
    await expectVars(page, { '--sq-light': '#f4e3b2', '--sq-dark': '#a0522d' });
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'custom');

    await page.reload();
    await expectVars(page, { '--sq-light': '#f4e3b2', '--sq-dark': '#a0522d' });
    await page.locator('dialog[open] .close-x').click();
    await openSettings(page);
    await page.getByRole('button', { name: 'Reset colours' }).click();
    await expectVars(page, { '--sq-light': '#eeeed2', '--sq-dark': '#769656' });

    // The top-bar appearance list stays inside the window.
    await page.locator('dialog[open]').getByRole('button', { name: 'Close' }).click();
    await page.getByRole('button', { name: 'Appearance' }).click();
    const menu = page.locator('.menu-pop');
    await expect(menu).toBeVisible();
    await expect
      .poll(async () => {
        const box = await menu.boundingBox();
        return (box?.y ?? 0) + (box?.height ?? 0);
      })
      .toBeLessThanOrEqual(height);
  });

  test(`piece colours and colour presets (${screen})`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await firstVisit(page);
    await openSettings(page, 'Colours');
    const dialog = page.locator('dialog[open]');
    const marked = dialog.locator('.palette-option.on');
    const restore = dialog.getByRole('button', { name: 'Restore default colours' });
    const pickers = dialog.locator('.colors-editor input[type="color"]');
    const status = dialog.locator('.color-status');
    await expect(dialog.locator('.palette-option')).toHaveText([
      'Classic',
      'Ivory & ebony',
      'Gold & navy',
      'High contrast',
      'Coral & teal',
      'Sage & wine',
    ]);
    await expect(marked).toHaveText('Classic');
    await expect(restore).toBeDisabled();
    await expect(pickers).toHaveCount(8);

    await dialog.getByRole('radio', { name: 'Gold & navy' }).click();
    await expectVars(page, {
      '--piece-white-fill': '#f0d27a',
      '--piece-white-stroke': '#3a2a06',
      '--piece-black-fill': '#223a63',
      '--piece-black-stroke': '#d4e3ff',
    });
    await expect(marked).toHaveText('Gold & navy');

    // One colour changed by hand: no palette matches any more.
    for (const [index, value] of [
      [0, '#ffffff'],
      [4, '#00ff88'],
      [5, '#ff00aa'],
      [6, '#123456'],
      [7, '#654321'],
    ] as const) {
      await pickers.nth(index).fill(value);
    }
    await expect(marked).toHaveCount(0);
    await expectVars(page, {
      '--piece-white-fill': '#ffffff',
      '--c-last': '#00ff88',
      '--c-check': '#ff00aa',
      '--arrow-best': '#123456',
      '--arrow-alt': '#654321',
    });
    await expect(restore).toBeEnabled();

    // No button or label text runs past its border.
    const spilling = await dialog.locator('.colors-editor :is(button, label)').evaluateAll((all) =>
      all
        .filter((element) => {
          const box = element.getBoundingClientRect();
          if (box.width === 0) return false;
          const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
          for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            if (!node.textContent?.trim()) continue;
            const range = document.createRange();
            range.selectNodeContents(node);
            const outside = [...range.getClientRects()].some(
              (r) =>
                r.left < box.left - 0.5 ||
                r.right > box.right + 0.5 ||
                r.top < box.top - 0.5 ||
                r.bottom > box.bottom + 0.5,
            );
            if (outside) return true;
          }
          return false;
        })
        .map((element) => element.textContent),
    );
    expect(spilling).toEqual([]);

    await dialog.getByRole('button', { name: 'Copy preset' }).click();
    await expect(status).toContainText(/copied/i);
    const copied = JSON.parse(await page.evaluate(() => navigator.clipboard.readText())) as {
      kind: string;
      colors: Record<string, string>;
    };
    expect(copied.kind).toBe('chezz-colours');
    expect(copied.colors).toMatchObject({ lastMove: '#00ff88', whiteFill: '#ffffff' });

    await restore.click();
    await expectVars(page, { '--c-last': '#e9b24a', '--piece-white-fill': '#f5f0e4' });
    await dialog.getByRole('button', { name: 'Paste preset' }).click();
    await expect(status).toContainText(/applied/i);
    await expectVars(page, { '--c-last': '#00ff88', '--arrow-alt': '#654321' });

    // Anything else is refused, says why and changes nothing.
    await page.evaluate(() => navigator.clipboard.writeText('hello'));
    await dialog.getByRole('button', { name: 'Paste preset' }).click();
    await expect(status).toContainText('not a CheZZ colour preset');
    await expect(dialog.locator('.color-status.error')).toBeVisible();
    await expectVars(page, { '--c-last': '#00ff88' });

    const load = (name: string, preset: object) =>
      dialog.locator('input[type="file"]').setInputFiles({
        name,
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(preset)),
      });
    // One wrong colour refuses the whole file and names it.
    await load('bad.json', {
      kind: 'chezz-colours',
      colors: { check: '#abcdef', lastMove: 'green' },
    });
    await expect(status).toContainText('Last move');
    await expectVars(page, { '--c-check': '#ff00aa' });

    // A short file changes only what it names.
    await load('good.json', {
      kind: 'chezz-colours',
      board: { theme: 'custom', light: '#f4e3b2', dark: '#a0522d' },
      colors: { check: '#abcdef' },
    });
    const kept = {
      '--c-check': '#abcdef',
      '--c-last': '#00ff88',
      '--arrow-best': '#123456',
      '--sq-light': '#f4e3b2',
      '--sq-dark': '#a0522d',
    };
    await expectVars(page, kept);
    await page.reload();
    await expectVars(page, kept);
  });
}
