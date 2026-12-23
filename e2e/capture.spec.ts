import { expect, type Page } from '@playwright/test';
import { clickMove, dragMove, gameMoves, startTwoPlayers, test } from './helpers';

test.use({ serviceWorkers: 'block' });

interface Seen {
  taken: number;
  burst: number;
  /** A piece that left without the capture effect (`.captured` is the plain fade): shown in a failure, to tell "no animation" from "not seen". */
  plain: number;
}

/** Records the most capture effects on screen at once; they are too brief to look for afterwards. */
async function watchEffects(page: Page): Promise<void> {
  await page.evaluate(() => {
    const seen = { taken: 0, burst: 0, plain: 0 };
    (window as unknown as { effects: typeof seen }).effects = seen;
    new MutationObserver(() => {
      seen.taken = Math.max(seen.taken, document.querySelectorAll('.piece.taken').length);
      seen.burst = Math.max(seen.burst, document.querySelectorAll('.piece-burst').length);
      seen.plain = Math.max(seen.plain, document.querySelectorAll('.piece.captured').length);
    }).observe(document.body, { subtree: true, childList: true, attributeFilter: ['class'] });
  });
}

/** What was recorded since the last call. */
const takeEffects = (page: Page) =>
  page.evaluate(() => {
    const seen = (window as unknown as { effects: Seen }).effects;
    const result = { ...seen };
    seen.taken = 0;
    seen.burst = 0;
    seen.plain = 0;
    return result;
  });

test('a captured piece is animated away, and only a capture has the effect', async ({ page }) => {
  await startTwoPlayers(page);
  const effects = page.locator('.piece.taken, .piece-burst');
  const pieces = page.locator('.board:visible .piece');
  await watchEffects(page);

  await clickMove(page, 'e2', 'e4');
  await clickMove(page, 'd7', 'd5');
  await expect(gameMoves(page)).toHaveCount(2);
  expect(await takeEffects(page)).toMatchObject({ taken: 0, burst: 0 });

  // By two clicks.
  await clickMove(page, 'e4', 'd5');
  await expect(gameMoves(page)).toHaveCount(3);
  await expect(effects).toHaveCount(0);
  expect(await takeEffects(page)).toMatchObject({ taken: 1, burst: 1 });
  await expect(pieces).toHaveCount(31);

  // By dragging: the taken piece is animated too, not removed at once.
  await dragMove(page, 'd8', 'd5');
  await expect(gameMoves(page)).toHaveCount(4);
  await expect(effects).toHaveCount(0);
  expect(await takeEffects(page)).toMatchObject({ taken: 1, burst: 1 });
  await expect(pieces).toHaveCount(30);

  await clickMove(page, 'b1', 'c3');
  await expect(gameMoves(page)).toHaveCount(5);
  expect(await takeEffects(page)).toMatchObject({ taken: 0, burst: 0 });
});
