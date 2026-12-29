const { AxeBuilder } = require('@axe-core/playwright');
const { test, expect } = require('@playwright/test');
const { ROOMS } = require('../../js/core.js');

test('no accessibility violations in any room', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' }); // wall colours change at once
  await page.goto('./');
  for (const { name } of ROOMS) {
    await page.getByRole('button', { name }).click();
    const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    expect(violations.map((v) => `${name}: ${v.id} ${v.nodes.map((n) => n.target).join(', ')}`)).toEqual([]);
  }
});
