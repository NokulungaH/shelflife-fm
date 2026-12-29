const { test, expect } = require('@playwright/test');

test('everything needed fits on one phone screen', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeInViewport({ ratio: 1 });
  await expect(page.locator('.shelf')).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  for (const button of await page.locator('[data-room]').all()) {
    const box = await button.boundingBox();
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
  }
});

test('tapping an object plays its room', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Tin roof, steady rain' }).tap();
  await expect(page.locator('body')).toHaveAttribute('data-state', 'playing');
});
