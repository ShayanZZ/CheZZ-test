import { expect, type Locator, type Page } from '@playwright/test';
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

/** Opens the color field, types the hex code into the picker and closes it again. */
async function setColor(fields: Locator, index: number, hex: string): Promise<void> {
  const field = fields.nth(index);
  const toggle = field.locator('.color-field');
  await toggle.click();
  // The closed picker is inert and opens with an animation: type until the field shows the color.
  await expect(field.locator('.collapse')).toHaveClass(/open/);
  await expect(async () => {
    await field.locator('.color-hex').fill(hex);
    await expect(field.locator('.color-field .hex')).toHaveText(hex, { timeout: 500 });
  }).toPass();
  await toggle.click();
  await expect(field.locator('.collapse')).not.toHaveClass(/open/);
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
  test(`board colors: presets, custom pair, reset and menu (${screen})`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await firstVisit(page);
    await openSettings(page, 'Board');
    const options = page.locator('dialog[open] .theme-option');
    await expect(options).toHaveCount(20);
    await expect(options.last()).toHaveText('Custom');
    await expect(page.locator('dialog[open] .custom-colors')).toBeHidden();

    await page.getByRole('radio', { name: 'Teal' }).click();
    await expectVars(page, { '--sq-light': '#bccbcd', '--sq-dark': '#548083' });
    await page.getByRole('radio', { name: 'Custom' }).click();
    const pickers = page.locator('dialog[open] .custom-colors .color-field-wrap');
    await setColor(pickers, 0, '#f4e3b2');
    await setColor(pickers, 1, '#a0522d');
    await expectVars(page, { '--sq-light': '#f4e3b2', '--sq-dark': '#a0522d' });
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'custom');

    await page.reload();
    await expectVars(page, { '--sq-light': '#f4e3b2', '--sq-dark': '#a0522d' });
    await page.locator('dialog[open] .close-x').click();
    await openSettings(page, 'Board');
    await page.getByRole('button', { name: 'Reset colors' }).click();
    await expectVars(page, { '--sq-light': '#ffffff', '--sq-dark': '#000000' });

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

  test(`piece colors and color presets (${screen})`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await firstVisit(page);
    await openSettings(page, 'Pieces');
    const dialog = page.locator('dialog[open]');
    const marked = dialog.locator('.palette-option.on:not(.custom-option)');
    const restore = dialog.getByRole('button', { name: 'Restore default colors' });
    const pickers = dialog.locator('[aria-labelledby^="settings-colors-"] .color-field-wrap');
    const status = dialog.locator('.color-status');
    await expect(dialog.locator('.palette-option:not(.custom-option)')).toHaveText([
      'Classic',
      'Ivory & ebony',
      'Gold & navy',
      'Cream & charcoal',
      'Sand & forest',
      'High contrast',
      'Coral & teal',
      'Sage & wine',
    ]);
    await expect(marked).toHaveText('Classic');
    await expect(restore).toBeDisabled();
    await expect(pickers).toHaveCount(4);

    await dialog.getByRole('radio', { name: 'Gold & navy' }).click();
    await expectVars(page, {
      '--piece-white-fill': '#f0d27a',
      '--piece-white-stroke': '#3a2a06',
      '--piece-black-fill': '#223a63',
      '--piece-black-stroke': '#d4e3ff',
    });
    await expect(marked).toHaveText('Gold & navy');

    // One color changed by hand: no palette matches any more.
    await dialog.getByRole('radio', { name: 'Custom' }).click();
    await setColor(pickers, 0, '#ffffff');
    await expect(marked).toHaveCount(0);
    await expect(restore).toBeEnabled();
    await dialog.getByRole('tab', { name: 'Board' }).click();
    await expect(pickers).toHaveCount(4);
    for (const [index, value] of ['#00ff88', '#ff00aa', '#123456', '#654321'].entries()) {
      await setColor(pickers, index, value);
    }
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
    expect(copied.kind).toBe('chezz-colors');
    expect(copied.colors).toMatchObject({ lastMove: '#00ff88', whiteFill: '#ffffff' });

    await restore.click();
    await expectVars(page, { '--c-last': '#e9b24a', '--piece-white-fill': '#ffffff' });
    await dialog.getByRole('button', { name: 'Paste preset' }).click();
    await expect(status).toContainText(/applied/i);
    await expectVars(page, { '--c-last': '#00ff88', '--arrow-alt': '#654321' });

    // Anything else is refused, says why and changes nothing.
    await page.evaluate(() => navigator.clipboard.writeText('hello'));
    await dialog.getByRole('button', { name: 'Paste preset' }).click();
    await expect(status).toContainText('not a CheZZ color preset');
    await expect(dialog.locator('.color-status.error')).toBeVisible();
    await expectVars(page, { '--c-last': '#00ff88' });

    const load = (name: string, preset: object) =>
      dialog.locator('input[type="file"]').setInputFiles({
        name,
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(preset)),
      });
    // One wrong color refuses the whole file and names it.
    await load('bad.json', {
      kind: 'chezz-colors',
      colors: { check: '#abcdef', lastMove: 'green' },
    });
    await expect(status).toContainText('Last move');
    await expectVars(page, { '--c-check': '#ff00aa' });

    // A short file changes only what it names.
    await load('good.json', {
      kind: 'chezz-colors',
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

test('the color picker opens on HEX and the format tabs are plainly visible', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await firstVisit(page);
  await openSettings(page, 'Pieces');
  const dialog = page.locator('dialog[open]');
  await dialog.getByRole('radio', { name: 'Custom' }).click();
  const field = dialog.locator('.colors-editor .color-field-wrap').first();
  await expect(field.locator('.color-panel')).toBeHidden();
  await field.locator('.color-field').click();
  await expect(field.locator('.collapse')).toHaveClass(/open/);
  const formats = field.getByRole('radio');
  await expect(formats).toHaveText(['HEX', 'RGB', 'HSL']);
  await expect(field.getByRole('radio', { name: 'HEX' })).toBeChecked();
  await expect(field.locator('.color-hex')).toBeVisible();
  // The tabs are big enough to notice and to press.
  const box = await formats.first().boundingBox();
  expect(box?.height ?? 0).toBeGreaterThanOrEqual(30);

  await field.getByRole('radio', { name: 'RGB' }).click();
  const numbers = field.locator('input[type="number"]');
  await expect(numbers).toHaveCount(3);
  await numbers.nth(0).fill('255');
  await numbers.nth(1).fill('0');
  await numbers.nth(2).fill('0');
  await expect(field.locator('.color-field .hex')).toHaveText('#ff0000');
  await field.getByRole('radio', { name: 'HSL' }).click();
  await expect(field.locator('input[type="number"]')).toHaveCount(3);
  await expect(field.locator('input[type="number"]').nth(0)).toHaveValue('0');
  await expect(field.locator('input[type="number"]').nth(1)).toHaveValue('100');
  await expect(field.locator('input[type="number"]').nth(2)).toHaveValue('50');

  // Closing and opening again starts on HEX.
  await field.locator('.color-field').click();
  await field.locator('.color-field').click();
  await expect(field.getByRole('radio', { name: 'HEX' })).toBeChecked();
});

test('custom piece colors can be saved and deleted', async ({ page }) => {
  await firstVisit(page);
  await openSettings(page, 'Pieces');
  const dialog = page.locator('dialog[open]');
  await dialog.getByRole('radio', { name: 'Custom' }).click();
  const pickers = dialog.locator('[aria-labelledby^="settings-colors-"] .color-field-wrap');
  const saved = dialog.getByRole('group', { name: 'Saved piece colors' }).getByRole('button');
  const add = dialog.getByRole('button', { name: 'Add colors' });
  await expect(add).toBeDisabled();
  await setColor(pickers, 0, '#88ccaa');
  await add.click();
  await expect(saved).toHaveCount(2);
  await expectVars(page, { '--piece-white-fill': '#f5f0e4' });
  await saved.first().click();
  await expectVars(page, { '--piece-white-fill': '#88ccaa' });
  await page.reload();
  await page.locator('dialog[open] .close-x').click();
  await openSettings(page, 'Pieces');
  await expect(saved).toHaveCount(2);
  await dialog.getByRole('button', { name: 'Remove colors' }).click();
  await expect(saved).toHaveCount(1);
  await expectVars(page, { '--piece-white-fill': '#f5f0e4' });
});
