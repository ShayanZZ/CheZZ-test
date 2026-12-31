import { expect } from '@playwright/test';
import { test } from './helpers';

const board = '#chezz-piece-sprite g[transform^="scale"] path';

test('picture pieces are fetched on demand and drawn after a restart', async ({ page }) => {
  await page.goto('/');
  await page.locator('dialog[open] .close-x').click();
  await page.getByRole('button', { name: 'Settings' }).first().click();
  await page.locator('dialog[open]').getByRole('tab', { name: 'Pieces' }).click();
  const tile = page.locator('dialog[open] .set-option', { hasText: 'Regal' });
  // The preview draws itself once the pictures arrive.
  await expect(tile.locator('g[transform^="scale"] path').first()).toHaveAttribute('d', /^M/);
  await tile.click();
  await expect(page.locator(board).first()).toHaveAttribute('d', /^M/);
  await page.reload();
  await expect(page.locator(board).first()).toHaveAttribute('d', /^M/);
});
