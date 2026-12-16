import { expect, type Page } from '@playwright/test';
import { dragMove, gameMoves, squarePoint, startTwoPlayers, test } from './helpers';

/** The square under the keyboard cursor, from where its ring is drawn. */
async function cursorSquare(page: Page): Promise<string> {
  const board = await page.locator('.board:visible').boundingBox();
  const ring = await page.locator('.mark.cursor').boundingBox();
  if (!board || !ring) return 'none';
  const cell = board.width / 8;
  const column = Math.round((ring.x - board.x) / cell);
  const row = Math.round((ring.y - board.y) / cell);
  return `${String.fromCharCode(97 + column)}${String(8 - row)}`;
}

/** What a screen reader was last told. */
const announcement = (page: Page) => page.locator('.board-frame [aria-live]').first();

async function press(page: Page, ...keys: string[]): Promise<void> {
  for (const key of keys) await page.keyboard.press(key);
}

/** Presses Tab until the board has the focus. One assertion at the end, so the report shows no false failures. */
async function tabToBoard(page: Page): Promise<void> {
  const board = page.locator('.board:visible');
  // Keys pressed while a dialog is still closing are ignored.
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  const focused = () => board.evaluate((element) => element === document.activeElement);
  for (let presses = 0; presses < 60 && !(await focused()); presses += 1) {
    await page.keyboard.press('Tab');
  }
  await expect(board).toBeFocused();
}

test('a game can be played from the keyboard', async ({ page }) => {
  await startTwoPlayers(page);
  const board = page.locator('.board:visible');

  // A mouse never gives the board the focus, so the arrow keys keep stepping through the game.
  await board.click({ position: await squarePoint(page, 'd4') });
  await expect(board).not.toBeFocused();

  await tabToBoard(page);
  await expect(board).toHaveAttribute('role', 'application');
  await expect.poll(() => cursorSquare(page)).toBe('e2');
  await press(page, 'Enter', 'ArrowUp', 'ArrowUp', 'Enter');
  await expect(gameMoves(page)).toHaveText(['e4']);
  await expect(announcement(page)).toContainText('White pawn, e2 to e4');

  await press(page, 'ArrowUp', 'ArrowUp', 'ArrowUp', 'Enter', 'ArrowDown', 'ArrowDown', 'Enter');
  await expect(gameMoves(page)).toHaveText(['e4', 'e5']);

  // From e5 to g1, where the knight is asked for a square it cannot reach.
  await press(page, 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowRight', 'ArrowRight');
  await expect.poll(() => cursorSquare(page)).toBe('g1');
  await press(page, 'Enter', 'ArrowUp', 'ArrowUp', 'Enter');
  await expect(announcement(page)).toContainText('Not a legal move');
  await press(page, 'Escape');
  await expect(page.locator('.mark.selected')).toHaveCount(0);

  // The cursor stays on the board at its edges.
  await press(page, 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowRight', 'ArrowRight');
  await expect.poll(() => cursorSquare(page)).toBe('h1');

  await board.click({ position: await squarePoint(page, 'd4') });
  await expect(page.locator('.mark.cursor')).toHaveCount(0);
  const pieces = () =>
    board
      .locator('.piece')
      .evaluateAll((all) => all.map((piece) => piece.getAttribute('style') ?? '').sort());
  const before = await pieces();
  await press(page, 'ArrowLeft');
  await expect.poll(pieces).not.toEqual(before);
});

test('the promotion picker is walked with the arrow keys', async ({ page }) => {
  await startTwoPlayers(page);
  const moves = ['a2a4', 'b7b5', 'a4b5', 'g8f6', 'b5b6', 'f6g8', 'b6b7', 'g8f6'];
  for (const [index, move] of moves.entries()) {
    await dragMove(page, move.slice(0, 2), move.slice(2));
    await expect(gameMoves(page)).toHaveCount(index + 1);
  }
  await tabToBoard(page);
  await expect.poll(() => cursorSquare(page)).toBe('f6');
  await press(page, 'ArrowLeft', 'ArrowLeft', 'ArrowLeft', 'ArrowLeft', 'ArrowUp');
  await expect.poll(() => cursorSquare(page)).toBe('b7');
  await press(page, 'Enter', 'ArrowLeft', 'ArrowUp', 'Enter');
  await expect(page.locator('.promotion-choice:focus')).toHaveCount(1);
  // The picker takes the arrows; the game behind it does not step back.
  await press(page, 'ArrowDown', 'ArrowDown');
  await expect(gameMoves(page)).toHaveCount(8);
  await press(page, 'Enter');
  await expect(announcement(page)).toContainText('promotes to rook');
  await expect(page.locator('.board:visible')).toBeFocused();
});
