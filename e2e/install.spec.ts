import { expect } from '@playwright/test';
import { test } from './helpers';

test.use({
  serviceWorkers: 'block',
  userAgent:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
});

test('without an install prompt the steps are shown, and the button can be hidden', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.locator('dialog[open]')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  const button = page.getByRole('button', { name: 'Install CheZZ' });
  await button.click();
  await expect(page.locator('dialog[open]')).toContainText('Add to Home Screen');
  await page.getByRole('button', { name: 'Hide the install button' }).click();
  await expect(button).toHaveCount(0);
  await page.reload();
  await expect(page.locator('.brand-name')).toBeVisible();
  await expect(button).toHaveCount(0);
});
