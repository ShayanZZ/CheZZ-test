import { readFileSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';
import { clickMove, gameMoves, PHONE, startGame, startTwoPlayers, test } from './helpers';

const PGN = `[Event "Club night"]
[Date "2024.03.05"]
[White "Anna"]
[Black "Ben"]
[Result "1-0"]

1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0

[Event "Club night"]
[Date "2024.03.06"]
[White "Cleo"]
[Black "Dan"]
[Result "1/2-1/2"]
[TimeControl "300+3"]

1. d4 d5 2. c4 e6 1/2-1/2
`;

const pgnFile = (text: string) => ({
  name: 'club.pgn',
  mimeType: 'application/x-chess-pgn',
  buffer: Buffer.from(text),
});

/** The two-move mate, which ends the game and so saves it. */
async function playFoolsMate(page: Page): Promise<void> {
  const moves = ['f2f3', 'e7e5', 'g2g4', 'd8h4'];
  for (const [index, move] of moves.entries()) {
    await clickMove(page, move.slice(0, 2), move.slice(2));
    await expect(gameMoves(page)).toHaveCount(index + 1);
  }
  const dialog = page.locator('dialog[open]');
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
}

async function openLibrary(page: Page) {
  await page.getByRole('button', { name: 'Library', exact: true }).first().click();
  const dialog = page.locator('dialog[open]');
  await expect(dialog.locator('.lib-count')).toBeVisible();
  return dialog;
}

test.describe('game library', () => {
  test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

  test('a finished game is kept, found, exported, deleted and brought back', async ({ page }) => {
    await startTwoPlayers(page);
    await playFoolsMate(page);
    const library = await openLibrary(page);
    const rows = library.locator('.lib-row');
    await expect(rows).toHaveCount(1);
    for (const text of ['White vs Black', '0–1', '2 moves', 'by checkmate']) {
      await expect(rows).toContainText(text);
    }

    const search = library.getByRole('searchbox');
    await search.fill('nobody');
    await expect(library.locator('.lib-empty')).toContainText('No game matches');
    await library.getByRole('button', { name: 'Show all games' }).click();
    await expect(search).toHaveValue('');
    await expect(rows).toHaveCount(1);

    await library.getByRole('radio', { name: 'Engine' }).click();
    await expect(rows).toHaveCount(0);
    await library.getByRole('radio', { name: 'Two players' }).click();
    await expect(rows).toHaveCount(1);
    await library.getByRole('radio', { name: 'All' }).first().click();
    const result = library.locator('select[aria-label="Result"]');
    await result.selectOption('1-0');
    await expect(rows).toHaveCount(0);
    await result.selectOption('0-1');
    await expect(rows).toHaveCount(1);
    await result.selectOption('all');

    await library.locator('.lib-check').first().check();
    const bulk = library.locator('.lib-bulk');
    await expect(bulk).toContainText('1 selected');
    const downloading = page.waitForEvent('download');
    await bulk.getByRole('button', { name: 'Download PGN' }).click();
    const download = await downloading;
    expect(download.suggestedFilename()).toContain('CheZZ-White-vs-Black-');
    expect(readFileSync(await download.path(), 'utf8')).toContain('1. f3 e5 2. g4 Qh4#');
    await bulk.getByRole('button', { name: 'Copy PGN' }).click();
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain('Qh4#');

    await rows.getByRole('button', { name: 'Delete' }).click();
    await expect(rows).toHaveCount(0);
    const notice = library.locator('.lib-notice');
    await expect(notice).toContainText('Game deleted');
    await notice.getByRole('button', { name: 'Undo' }).click();
    await expect(rows).toHaveCount(1);
  });

  test('imported games are added once and open as finished games', async ({ page }) => {
    await page.goto('/');
    await startGame(page);
    const library = await openLibrary(page);
    const rows = library.locator('.lib-row');
    const input = library.locator('input[type="file"]');
    const notice = library.locator('.lib-notice');

    await input.setInputFiles(pgnFile(PGN));
    await expect(rows).toHaveCount(2);
    await expect(notice).toContainText('2 games added');
    await input.setInputFiles(pgnFile(PGN));
    await expect(notice).toContainText('2 already in the library');
    await expect(rows).toHaveCount(2);
    await input.setInputFiles(pgnFile('hello'));
    await expect(notice).toContainText('No game found');

    await library.locator('select[aria-label="Order"]').selectOption('oldest');
    await expect(rows.first()).toContainText('Anna vs Ben');
    await expect(rows.first()).toContainText('Mar 5, 2024');
    await expect(rows.nth(1)).toContainText('5 + 3');
    await expect(rows.nth(1)).toContainText(/Queen.s Gambit/);

    // A library game opens on the play screen at its last position, with nothing to go back to.
    await rows.first().locator('.lib-main').click();
    await expect(page.locator('dialog[open]')).toHaveCount(0);
    await expect(page.locator('.app.analysis')).toHaveCount(0);
    const status = page.locator('.status-card');
    await expect(status).toContainText('White wins');
    const current = page.locator('.movelist .current');
    await expect(current).toContainText('Qxf7#');
    await page.keyboard.press('ArrowLeft');
    await expect(current).toContainText('Nf6');
    await expect(page.locator('.viewbar.on')).toHaveCount(0);
    await expect(status).toContainText('White wins');
    await page.getByRole('button', { name: 'Latest move' }).click();
    await expect(current).toContainText('Qxf7#');

    await page.getByRole('button', { name: 'Analysis', exact: true }).first().click();
    await expect(page.locator('.app.analysis')).toBeVisible();
    await page.getByRole('button', { name: 'Close analysis' }).click();

    // Looking at a game does not copy it, and a draw with no stated reason shows just the result.
    await openLibrary(page);
    await expect(rows).toHaveCount(2);
    await rows.filter({ hasText: 'Cleo' }).locator('.lib-main').click();
    await expect(status).toHaveText('Draw');
  });

  test('a game left unfinished is kept through a reload and can be played on', async ({ page }) => {
    await startTwoPlayers(page);
    await clickMove(page, 'e2', 'e4');
    await clickMove(page, 'e7', 'e5');
    await expect(gameMoves(page)).toHaveCount(2);
    await page.getByRole('button', { name: 'New game' }).first().click();
    await page.getByRole('button', { name: 'Start game' }).click();
    await page.reload();
    await page.locator('dialog[open] .close-x').click();

    const library = await openLibrary(page);
    const unfinished = library.locator('.lib-row', { hasText: 'Unfinished' });
    await expect(unfinished).toContainText('1 move');
    await library.locator('select[aria-label="Result"]').selectOption('*');
    // An arrow key pressed the instant the game appears must reach this game, not the one before it.
    await page.evaluate(() => {
      new MutationObserver((_, observer) => {
        if (document.querySelector('dialog[open]')) return;
        if (document.querySelectorAll('.movelist .mv').length !== 2) return;
        observer.disconnect();
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
      }).observe(document.body, { subtree: true, childList: true, attributes: true });
    });
    await unfinished.locator('.lib-main').click();
    await page.locator('.viewbar.on button').click();
    await expect(page.locator('.viewbar.on')).toHaveCount(0);
  });

  test('a game is not lost when the page reloads before the database has it', async ({ page }) => {
    // The first page's database writes never happen, as when a reload cancels them.
    await page.addInitScript(() => {
      if (sessionStorage.getItem('loaded')) return;
      sessionStorage.setItem('loaded', '1');
      IDBObjectStore.prototype.put = () => {
        throw new Error('cancelled');
      };
    });
    await startTwoPlayers(page);
    await playFoolsMate(page);
    await page.reload();
    await page.locator('dialog[open] .close-x').click();
    const library = await openLibrary(page);
    await expect(library.locator('.lib-row')).toContainText('by checkmate');
  });

  test('on a phone nothing sticks out of the library', async ({ page }) => {
    await page.setViewportSize(PHONE);
    await page.goto('/');
    await startGame(page);
    const library = await openLibrary(page);
    await library.locator('input[type="file"]').setInputFiles(pgnFile(PGN));
    await expect(library.locator('.lib-row')).toHaveCount(2);
    await expect
      .poll(() =>
        library.evaluate((dialog) => {
          const right = dialog.getBoundingClientRect().right + 1;
          const parts = dialog.querySelectorAll('.lib-row, .lib-filters, .lib-bulk, .lib-search');
          return [...parts].filter((part) => part.getBoundingClientRect().right > right).length;
        }),
      )
      .toBe(0);
  });
});
