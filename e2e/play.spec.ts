import { expect, type Page } from '@playwright/test';
import {
  clickMove,
  dragMove,
  gameMoves,
  playOpening,
  startGame,
  startTwoPlayers,
  test,
} from './helpers';

test('the engine answers a move', async ({ page }) => {
  await page.goto('/');
  await startGame(page);
  await playOpening(page);
  await expect(page.locator('html')).toHaveAttribute('data-engine', /^lite-(multi|single)$/);
});

test('moves can be dragged as well as clicked', async ({ page }) => {
  await page.goto('/');
  await startGame(page);
  await dragMove(page, 'e2', 'e4');
  await expect(gameMoves(page)).toHaveCount(2, { timeout: 20_000 });
  await clickMove(page, 'd2', 'd4');
  await expect(gameMoves(page)).toHaveCount(4, { timeout: 20_000 });
});

test('playing Black, the engine opens and the board turns', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('radio', { name: 'Black' }).click();
  await startGame(page);
  await expect(gameMoves(page)).toHaveCount(1, { timeout: 20_000 });
  await expect(page.locator('.board:visible')).toHaveClass(/flipped/);
});

test('face to face: Symmetric pieces, clocks, take back and resign', async ({ page }) => {
  await startTwoPlayers(page, '3 + 2');
  const pieceSet = await page.evaluate(() => {
    const stored = JSON.parse(localStorage.getItem('chezz.settings') ?? '{}') as {
      settings?: { pieceSet?: string };
    };
    return stored.settings?.pieceSet;
  });
  expect(pieceSet).toBe('symmetric');
  await expect(page.locator('.clock')).toHaveCount(2);

  await dragMove(page, 'e2', 'e4');
  await dragMove(page, 'e7', 'e5');
  await dragMove(page, 'g1', 'f3');
  await expect(gameMoves(page)).toHaveText(['e4', 'e5', 'Nf3']);
  await page.getByRole('button', { name: 'Take back' }).click();
  await expect(gameMoves(page)).toHaveText(['e4', 'e5']);

  const dialog = page.locator('dialog[open]');
  await page.getByRole('button', { name: 'Resign' }).click();
  await dialog.locator('.btn.primary').click();
  await expect(dialog.getByRole('heading')).toContainText(/wins|resign/i);
});

/** Walks White's a-pawn to b7, one capture away from promoting. */
async function reachPromotion(page: Page): Promise<void> {
  const moves = ['a2a4', 'b7b5', 'a4b5', 'a7a6', 'b5a6', 'c8b7', 'a6b7', 'b8c6'];
  for (const [index, move] of moves.entries()) {
    await dragMove(page, move.slice(0, 2), move.slice(2));
    await expect(gameMoves(page)).toHaveCount(index + 1);
  }
}

test('a pawn on the last rank becomes the chosen piece', async ({ page }) => {
  await startTwoPlayers(page);
  await reachPromotion(page);
  await dragMove(page, 'b7', 'a8');
  await page.locator('.promotion-choice[aria-label="Knight"]').click();
  await expect(page.locator('.promotion')).toHaveCount(0);
  await expect(gameMoves(page).last()).toHaveText('bxa8=N');

  // Starting over asks for nothing first: the New game dialog opens at once.
  await page.getByRole('button', { name: 'New game' }).click();
  await expect(page.getByRole('button', { name: 'Start game' })).toBeVisible();
});
