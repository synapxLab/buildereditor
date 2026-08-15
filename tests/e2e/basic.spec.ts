import { test, expect } from '@playwright/test';

test('page principale se charge', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle(/.+/);
});
