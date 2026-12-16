import { expect, type Page } from '@playwright/test';
import { startGame, test } from './helpers';

test.use({ serviceWorkers: 'block' });

const measure = (page: Page) =>
  page.evaluate(() => {
    const box = (selector: string) => document.querySelector(selector)?.getBoundingClientRect();
    const foot = [...document.querySelectorAll('.btn-row.foot .btn')].map((button) =>
      button.getBoundingClientRect(),
    );
    const brand = box('.brand');
    const actions = box('.top-actions');
    const plate = box('.arena .plate');
    const board = box('.board-wrap');
    const inside = (r?: DOMRect) =>
      !!r &&
      r.left >= -1.5 &&
      r.top >= -1.5 &&
      r.right <= innerWidth + 1.5 &&
      r.bottom <= innerHeight + 1.5;
    const middle = (r?: DOMRect) => ((r?.top ?? NaN) + (r?.bottom ?? NaN)) / 2;
    return {
      fits: {
        noSidewaysScroll: document.documentElement.scrollWidth <= innerWidth + 1,
        topBarInside: inside(brand) && inside(actions),
        topBarClear: (plate?.top ?? NaN) > (actions?.bottom ?? NaN),
        oneRow: Math.abs(middle(brand) - middle(actions)) < 0.1 * innerWidth + 2,
        buttonsInside:
          foot.length > 0 && foot.every((r) => r.left >= -1.5 && r.right <= innerWidth + 1.5),
      },
      // Sizes as fractions of the window width: the same at every size from 320 px down.
      shape: {
        board: (board?.width ?? 0) / innerWidth,
        topButtons: (actions?.width ?? 0) / innerWidth,
        strip: (plate?.height ?? 0) / innerWidth,
        footButton: (foot[0]?.height ?? 0) / innerWidth,
      },
    };
  });

const ALL_FIT = {
  noSidewaysScroll: true,
  topBarInside: true,
  topBarClear: true,
  oneRow: true,
  buttonsInside: true,
};

/** Waits for the layout to stop moving. */
async function settled(page: Page) {
  let last = await measure(page);
  await expect
    .poll(async () => {
      const before = JSON.stringify(last);
      await page.waitForTimeout(150);
      last = await measure(page);
      return JSON.stringify(last) === before;
    })
    .toBe(true);
  return last;
}

async function open(page: Page, width: number, height: number): Promise<void> {
  await page.setViewportSize({ width, height });
  await page.goto('/');
  await startGame(page);
}

test('the layout shrinks in proportion below 320 px', async ({ page }) => {
  await open(page, 320, 766);
  const reference = (await settled(page)).shape;
  for (const width of [320, 260, 178, 120, 80, 50]) {
    await page.setViewportSize({ width, height: 766 });
    await expect
      .poll(async () => (await measure(page)).fits, `${String(width)} px`)
      .toEqual(ALL_FIT);
    const { shape } = await settled(page);
    for (const name of ['board', 'topButtons', 'strip', 'footButton'] as const) {
      // Boxes holding text follow the text, which a browser never draws below its minimum size.
      if (width < 100 && (name === 'strip' || name === 'footButton')) continue;
      const slack = (width >= 150 ? 0.02 : 0.06) * Math.max(reference[name], 0.1);
      expect(
        Math.abs(shape[name] - reference[name]),
        `${name} at ${String(width)} px`,
      ).toBeLessThanOrEqual(slack);
    }
  }
});

for (const width of [320, 178, 80]) {
  test(`lists, dragging and dialogs work at ${String(width)} px wide`, async ({ page }) => {
    await open(page, width, 766);
    await settled(page);
    const within = (selector: string) =>
      page.locator(selector).evaluate((element) => {
        const r = element.getBoundingClientRect();
        return (
          r.left >= -1.5 &&
          r.top >= -1.5 &&
          r.right <= innerWidth + 1.5 &&
          r.bottom <= innerHeight + 1.5
        );
      });

    await page.getByRole('button', { name: 'Appearance' }).click();
    await expect.poll(() => within('.menu-pop')).toBe(true);
    await page.keyboard.press('Escape');
    await expect(page.locator('.menu-pop')).toHaveCount(0);

    // A dragged piece stays under the pointer.
    const board = await page.locator('.board:visible').boundingBox();
    if (!board) throw new Error('no board');
    const x = board.x + (4.5 * board.width) / 8;
    const from = board.y + (6.5 * board.height) / 8;
    const to = board.y + (4.5 * board.height) / 8 - 3;
    await page.mouse.move(x, from);
    await page.mouse.down();
    await page.mouse.move(x, to, { steps: 12 });
    const lifted = page.locator('.piece.dragging, .piece.drag, .piece[data-dragging]');
    await expect
      .poll(async () => {
        const piece = await lifted.boundingBox();
        if (!piece) return Infinity;
        return Math.max(
          Math.abs(piece.x + piece.width / 2 - x),
          Math.abs(piece.y + piece.height / 2 - to),
        );
      })
      .toBeLessThanOrEqual(Math.max(2, 0.02 * width));
    await page.mouse.up();

    await page.getByRole('button', { name: 'Settings' }).first().click();
    await expect.poll(() => within('dialog[open]')).toBe(true);
  });
}

for (const [width, height] of [
  [1280, 160],
  [700, 200],
] as const) {
  test(`a very short window still draws the board (${String(width)} x ${String(height)})`, async ({
    page,
  }) => {
    await open(page, width, height);
    const layout = await settled(page);
    expect(layout.fits.noSidewaysScroll).toBe(true);
    expect(layout.shape.board * width).toBeGreaterThan(20);
  });
}
