import { expect, type Page } from '@playwright/test';
import { clickMove, dragMove, gameMoves, squarePoint, startTwoPlayers, test } from './helpers';

test.use({ serviceWorkers: 'block' });

type Key = 'Shift' | 'Control' | 'Alt';

/** The transforms of the marked squares on the board in view. */
const marks = (page: Page, colour?: string) =>
  page
    .locator(`.board:visible .mark.${colour ? `shape-${colour}` : 'shape'}`)
    .evaluateAll((all) => all.map((mark) => (mark as HTMLElement).style.transform));
const arrows = (page: Page, colour?: string) =>
  page.locator(`.board:visible .board-shapes .${colour ? `shape-${colour}` : 'shape'}`);

async function expectNothingDrawn(page: Page): Promise<void> {
  await expect.poll(() => marks(page)).toEqual([]);
  await expect(arrows(page)).toHaveCount(0);
}

async function pagePoint(page: Page, square: string): Promise<{ x: number; y: number }> {
  const point = await squarePoint(page, square);
  const box = await page.locator('.board:visible').boundingBox();
  return { x: (box?.x ?? 0) + point.x, y: (box?.y ?? 0) + point.y };
}

async function rightClick(page: Page, square: string, key?: Key, flipped = false): Promise<void> {
  await page.locator('.board:visible').click({
    button: 'right',
    position: await squarePoint(page, square, flipped),
    modifiers: key ? [key] : [],
  });
}

/** Holds the right button from one square to the other; `release` lets go of it. */
async function rightDrag(
  page: Page,
  from: string,
  to: string,
  { key, release = true }: { key?: Key; release?: boolean } = {},
): Promise<void> {
  const start = await pagePoint(page, from);
  const end = await pagePoint(page, to);
  if (key) await page.keyboard.down(key);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down({ button: 'right' });
  await page.mouse.move(end.x, end.y, { steps: 6 });
  if (release) await page.mouse.up({ button: 'right' });
  if (key) await page.keyboard.up(key);
}

async function leftClick(page: Page, square: string): Promise<void> {
  await page.locator('.board:visible').click({ position: await squarePoint(page, square) });
}

for (const [screen, width, height] of [
  ['desktop', 1440, 900],
  ['phone', 390, 844],
] as const) {
  test(`marks and arrows drawn with the right button (${screen})`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await startTwoPlayers(page);
    // No browser menu may open over the board.
    await page.evaluate(() => {
      document.addEventListener('contextmenu', (event) => {
        document.body.dataset.menu = event.defaultPrevented ? 'suppressed' : 'opened';
      });
    });
    const selected = page.locator('.board:visible .mark.selected');
    await expectNothingDrawn(page);

    await rightClick(page, 'e4');
    await expect.poll(() => marks(page, 'red')).toEqual(['translate(400%, 400%)']);
    await expect(page.locator('body')).toHaveAttribute('data-menu', 'suppressed');
    await expect(selected).toHaveCount(0);
    await rightClick(page, 'e4');
    await expectNothingDrawn(page);

    await rightDrag(page, 'e2', 'e4');
    await expect(arrows(page, 'red')).toHaveCount(1);
    await expect.poll(() => marks(page)).toEqual([]);
    await rightDrag(page, 'e2', 'e4');
    await expectNothingDrawn(page);

    // The arrow is previewed while the button is held, and stays when it is let go.
    await rightDrag(page, 'g1', 'f3', { release: false });
    await expect(arrows(page, 'red')).toHaveCount(1);
    await page.mouse.up({ button: 'right' });
    await expect(arrows(page, 'red')).toHaveCount(1);
    await rightClick(page, 'd4');

    // Colours come from the key held down.
    await rightDrag(page, 'b1', 'c3', { key: 'Shift' });
    await rightDrag(page, 'd2', 'd4', { key: 'Control' });
    await rightDrag(page, 'c1', 'g5', { key: 'Alt' });
    await rightClick(page, 'h6', 'Shift');
    await rightClick(page, 'a6', 'Alt');
    await expect(arrows(page, 'green')).toHaveCount(1);
    await expect(arrows(page, 'blue')).toHaveCount(1);
    await expect(arrows(page, 'yellow')).toHaveCount(1);
    await expect(arrows(page, 'red')).toHaveCount(1);
    for (const colour of ['green', 'yellow', 'red']) {
      await expect.poll(async () => (await marks(page, colour)).length).toBe(1);
    }
    // The same line in another colour changes the colour instead of adding a second arrow.
    await rightDrag(page, 'g1', 'f3', { key: 'Shift' });
    await expect(arrows(page, 'red')).toHaveCount(0);
    await expect(arrows(page, 'green')).toHaveCount(2);

    // Drawings follow their squares when the board is flipped.
    await rightClick(page, 'e4');
    await expect.poll(() => marks(page, 'red')).toContain('translate(400%, 400%)');
    await page.getByRole('button', { name: 'Flip board' }).click();
    await expect.poll(() => marks(page, 'red')).toContain('translate(300%, 300%)');
    await expect.poll(async () => (await marks(page)).length).toBe(4);
    await expect(arrows(page)).toHaveCount(4);
    await rightClick(page, 'e4', undefined, true);
    await expect.poll(() => marks(page, 'red')).not.toContain('translate(300%, 300%)');
    await page.getByRole('button', { name: 'Flip board' }).click();

    await leftClick(page, 'h5');
    await expectNothingDrawn(page);

    // A move clears the drawing.
    await rightDrag(page, 'e7', 'e5');
    await rightClick(page, 'e5');
    await dragMove(page, 'e2', 'e4');
    await expect(gameMoves(page)).toHaveText(['e4']);
    await expectNothingDrawn(page);

    // Drawing keeps the selected piece selected.
    await leftClick(page, 'g8');
    await expect(selected).toHaveCount(1);
    await rightDrag(page, 'g8', 'f6');
    await expect(selected).toHaveCount(1);
    await expect(arrows(page, 'red')).toHaveCount(1);
    await leftClick(page, 'f6');
    await expect(gameMoves(page)).toHaveText(['e4', 'Nf6']);
    await expectNothingDrawn(page);

    await rightDrag(page, 'a2', 'a4');
    await rightClick(page, 'b5');
    await page.getByRole('button', { name: 'Take back' }).click();
    await expectNothingDrawn(page);

    // Released outside the board, the arrow ends on the edge square.
    const start = await pagePoint(page, 'd4');
    const box = await page.locator('.board:visible').boundingBox();
    await page.mouse.move(start.x, start.y);
    await page.mouse.down({ button: 'right' });
    await page.mouse.move((box?.x ?? 0) + (box?.width ?? 0) + 60, start.y, { steps: 4 });
    await page.mouse.up({ button: 'right' });
    await expect(arrows(page, 'red')).toHaveCount(1);
    await clickMove(page, 'a1', 'a1');

    // The analysis board starts clean and draws the same way.
    await rightDrag(page, 'd2', 'd4');
    await page.getByRole('button', { name: 'Analysis', exact: true }).last().click();
    await expect(page.locator('.analysis .engine-line').first()).toBeVisible({ timeout: 30_000 });
    await expectNothingDrawn(page);
    await rightDrag(page, 'e2', 'e4');
    await rightClick(page, 'c6');
    await expect(arrows(page, 'red')).toHaveCount(1);
    await expect.poll(async () => (await marks(page, 'red')).length).toBe(1);
    await leftClick(page, 'h4');
    await expectNothingDrawn(page);
    await rightDrag(page, 'e2', 'e4');
    await page.keyboard.press('ArrowLeft');
    await expectNothingDrawn(page);
  });
}
