import { test } from '@playwright/test';
import { playOpening, startGame, waitForOfflineReady } from './helpers';

test('a game can be played offline after the first visit', async ({ page, context }) => {
  await page.goto('/');
  await waitForOfflineReady(page);
  await context.setOffline(true);
  await page.reload();
  await startGame(page);
  await playOpening(page);
});
