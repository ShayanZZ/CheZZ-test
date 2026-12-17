import { expect, test as base, type Locator, type Page } from '@playwright/test';

/** `test`, failing as well when the app throws an error nobody caught. */
export const test = base.extend<{ noPageErrors: undefined }>({
  noPageErrors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(error.message));
      await use(undefined);
      expect(errors, 'uncaught errors in the app').toEqual([]);
    },
    { auto: true },
  ],
});

export async function startGame(page: Page): Promise<void> {
  // The New game dialog is already open on a first visit.
  await page.getByRole('button', { name: 'Start game' }).click();
  await expect(page.locator('.btn-row.actions')).toBeVisible();
}

/** Opens the app and starts a two-player game, face to face, so the board never turns. */
export async function startTwoPlayers(page: Page, timeControl?: string): Promise<void> {
  await page.goto('/');
  await page.getByRole('radio', { name: 'Two players' }).click();
  if (timeControl) await page.locator('.chip', { hasText: timeControl }).click();
  await page.getByText('Face to face').click();
  await startGame(page);
}

/** The centre of a square such as "e4" on the board in view, relative to the board. */
export async function squarePoint(
  page: Page,
  square: string,
  flipped = false,
): Promise<{ x: number; y: number }> {
  const board = page.locator('.board:visible');
  // The board slides into place; a box read on the way would be wrong by the end of it.
  // `poll`, not `toPass`: a retry inside `toPass` is listed as a red step in the report although nothing failed.
  let box = await board.boundingBox();
  await expect
    .poll(async () => {
      const before = JSON.stringify(box);
      await page.waitForTimeout(100);
      box = await board.boundingBox();
      return JSON.stringify(box) === before;
    })
    .toBe(true);
  const cell = (box?.width ?? 0) / 8;
  const file = square.charCodeAt(0) - 'a'.charCodeAt(0);
  const rank = Number(square.slice(1)) - 1;
  return {
    x: ((flipped ? 7 - file : file) + 0.5) * cell,
    y: ((flipped ? rank : 7 - rank) + 0.5) * cell,
  };
}

/** Plays a move by clicking the piece and then its destination. */
export async function clickMove(
  page: Page,
  from: string,
  to: string,
  flipped = false,
): Promise<void> {
  const board = page.locator('.board:visible');
  await board.click({ position: await squarePoint(page, from, flipped) });
  await board.click({ position: await squarePoint(page, to, flipped) });
}

/** Plays a move by dragging the piece. */
export async function dragMove(
  page: Page,
  from: string,
  to: string,
  flipped = false,
): Promise<void> {
  const board = page.locator('.board:visible');
  const start = await squarePoint(page, from, flipped);
  const end = await squarePoint(page, to, flipped);
  // `hover` scrolls the board into view and waits until nothing (a closing dialog) covers the square.
  await board.hover({ position: start });
  const box = await board.boundingBox();
  const left = box?.x ?? 0;
  const top = box?.y ?? 0;
  await page.mouse.down();
  await page.mouse.move(left + end.x, top + end.y, { steps: 6 });
  await page.mouse.up();
}

/** The moves of the game on the play screen. */
export const gameMoves = (page: Page) => page.locator('.movelist .mv');

/** Plays e2-e4 as White and waits for the engine's reply. */
export async function playOpening(page: Page): Promise<void> {
  await clickMove(page, 'e2', 'e4');
  await expect(gameMoves(page)).toHaveCount(2, { timeout: 20_000 });
}

/** Waits until the service worker holds the whole app. The on-screen message is too brief to rely on. */
export async function waitForOfflineReady(page: Page): Promise<void> {
  await expect
    .poll(
      () =>
        page.evaluate(async () => {
          const registration = await navigator.serviceWorker.getRegistration();
          if (!registration) return 'not registered';
          return registration.active ? 'active' : 'installing';
        }),
      { timeout: 60_000 },
    )
    .toBe('active');
}

export const PHONE = { width: 420, height: 900 };

/** Opens the analysis board from a first visit. A touch screen is asked about heat first. */
export async function openAnalysis(page: Page, touch = false): Promise<void> {
  await page.goto('/');
  await page.locator('dialog[open] .close-x').click();
  await page.getByRole('button', { name: 'Analysis', exact: true }).last().click();
  if (touch) {
    const dialog = page.locator('dialog[open]');
    await dialog.getByRole('switch').click();
    await dialog.getByRole('button', { name: 'Standard analysis' }).click();
  }
  await expect(page.locator('.analysis .board .piece')).toHaveCount(32);
}

/** Loads a game into the analysis board and goes to its last move. */
export async function openPgn(page: Page, pgn: string): Promise<void> {
  await page.getByRole('button', { name: 'Open game…' }).click();
  const dialog = page.locator('dialog[open]');
  const text = dialog.locator('textarea');
  // A board with moves on it asks before replacing them.
  await expect(text.or(dialog.getByRole('heading', { name: /replace/i }))).toBeVisible();
  if (!(await text.isVisible())) await dialog.locator('.btn.primary').click();
  await text.fill(pgn);
  // The new game replaces the board a moment after the dialog closes (a view transition); mark the old one, or a key
  // pressed in that moment lands on it.
  await page.locator('.app.analysis').evaluate((board) => {
    board.setAttribute('data-before', '');
  });
  await dialog.locator('.btn.primary').click();
  await expect(page.locator('.app.analysis:not([data-before])')).toBeVisible();
  await expect(page.locator('.tree .move').first()).toBeVisible();
  // The keys are ignored while a dialog is open, and the dialog stays open for its closing animation (longer on a slow computer).
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await page.keyboard.press('End');
  await expect(page.locator('.tree .move.current')).toBeVisible();
}

/**
 * Rests the pointer on `target` and waits for the styled tooltip with `text`. The tooltip shows after the pointer has rested for
 * 350 ms, and any scroll or key press in that time cancels it (a pointer that does not move again shows nothing), so a cancelled
 * hover is repeated from outside the element. A repeat is printed: it means the first hover was cancelled.
 */
export async function hoverForTooltip(page: Page, target: Locator, text: string): Promise<void> {
  const tip = page.getByRole('tooltip').filter({ hasText: text });
  for (let attempt = 1; attempt <= 3; attempt++) {
    await page.mouse.move(0, 0);
    await target.hover();
    try {
      await tip.waitFor({ state: 'visible', timeout: 2000 });
      if (attempt > 1) console.warn(`tooltip "${text}": shown on hover attempt ${String(attempt)}`);
      return;
    } catch {
      // The hover was cancelled before the tooltip appeared: move away and rest on the element again.
    }
  }
  await expect(tip).toBeVisible();
}
