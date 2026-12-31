import { expect } from '@playwright/test';
import { test } from './helpers';

test('the board sliders move the custom colors', async ({ page }) => {
  await page.goto('/');
  await page.locator('dialog[open] .close-x').click();
  await page.getByRole('button', { name: 'Settings' }).first().click();
  const dialog = page.locator('dialog[open]');
  await dialog.getByRole('tab', { name: 'Board' }).click();
  await dialog.locator('.theme-option.theme-custom').click();
  await dialog.getByRole('slider', { name: 'Brightness' }).fill('-20');
  const light = () =>
    page.evaluate(() => document.documentElement.style.getPropertyValue('--custom-light'));
  await expect.poll(light).toBe('#cccccc');
  await dialog.getByRole('slider', { name: 'Brightness' }).fill('0');
  await expect.poll(light).toBe('#ffffff');
});
