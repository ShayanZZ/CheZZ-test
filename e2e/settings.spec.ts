import { expect, type Page } from '@playwright/test';
import { test } from './helpers';

const TABS = {
  Pieces: ['Pieces', 'Piece colors'],
  Board: ['Board colors', 'Display', 'Square marks', 'Analysis arrows', 'Color presets'],
  Sound: ['Sound', 'Play sounds for', 'Vibration'],
  Engine: ['Engine level', 'Full engine', 'Live analysis', 'Game review'],
};

async function openSettings(page: Page) {
  await page.getByRole('button', { name: 'Settings' }).first().click();
  const dialog = page.locator('dialog[open]');
  await expect(dialog.getByRole('tablist')).toBeVisible();
  return dialog;
}

for (const [screen, width, height] of [
  ['desktop', 1440, 900],
  ['phone', 390, 844],
  ['narrow phone', 340, 700],
] as const) {
  test(`settings: four tabs that fit, with keyboard control (${screen})`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await page.locator('dialog[open] .close-x').click();
    let dialog = await openSettings(page);
    const tabs = dialog.getByRole('tab');
    const selected = dialog.locator('[role="tab"][aria-selected="true"]');
    await expect(tabs).toHaveCount(4);
    await expect(selected).toHaveText('Pieces');

    for (const [name, cards] of Object.entries(TABS)) {
      await dialog.getByRole('tab', { name }).click();
      await expect(selected).toHaveText(name);
      await expect(dialog.locator('[role="tabpanel"] .settings-card > .card-title')).toHaveText(
        cards,
        { ignoreCase: true },
      );
      // No cut tab label, one row of tabs, nothing wider than its box.
      await expect
        .poll(() =>
          dialog.evaluate((box) => {
            const all = [...box.querySelectorAll('.tab')];
            const cut = all.filter((tab) => {
              const label = tab.querySelector('span');
              return label !== null && label.scrollWidth > label.clientWidth + 1;
            }).length;
            const rows = new Set(all.map((tab) => Math.round(tab.getBoundingClientRect().top)));
            const body = box.querySelector('.dialog-body');
            const wide = body !== null && body.scrollWidth > body.clientWidth;
            const page = document.documentElement.scrollWidth > innerWidth;
            return { cut, rows: rows.size, wide, page };
          }),
        )
        .toEqual({ cut: 0, rows: 1, wide: false, page: false });
    }

    await dialog.getByRole('tab', { name: 'Pieces' }).click();
    for (const [key, name] of [
      ['ArrowRight', 'Board'],
      ['End', 'Engine'],
      ['ArrowRight', 'Pieces'],
      ['ArrowLeft', 'Engine'],
      ['Home', 'Pieces'],
    ] as const) {
      await page.keyboard.press(key);
      await expect(selected).toHaveText(name);
      await expect(selected).toBeFocused();
    }
    await expect(dialog.locator('[role="tab"][tabindex="0"]')).toHaveCount(1);

    await dialog.getByRole('tab', { name: 'Sound' }).click();
    await dialog.getByRole('button', { name: 'Close' }).click();
    await expect(dialog).toBeHidden();
    dialog = await openSettings(page);
    await expect(selected).toHaveText('Pieces');
  });
}

for (const [screen, width, height] of [
  ['desktop', 1440, 900],
  ['phone', 390, 844],
] as const) {
  test(`settings: every piece set tile has the same size (${screen})`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await page.locator('dialog[open] .close-x').click();
    const dialog = await openSettings(page);
    await dialog.getByRole('tab', { name: 'Pieces' }).click();
    const tiles = dialog.locator('.set-option');
    await expect(tiles.first()).toBeVisible();
    expect(await tiles.count()).toBeGreaterThanOrEqual(6);
    await expect
      .poll(() =>
        tiles.evaluateAll(
          (all) =>
            [
              ...new Set(
                all.map((tile) => {
                  const box = tile.getBoundingClientRect();
                  return `${String(Math.round(box.width))}x${String(Math.round(box.height))}`;
                }),
              ),
            ].length,
        ),
      )
      .toBe(1);
  });
}
