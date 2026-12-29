const { test, expect } = require('@playwright/test');
const { ROOMS } = require('../../js/core.js');

const measure = async (page, id, seed) => {
  await page.goto('./');
  await page.addScriptTag({ path: 'tests/e2e/measure.js' });
  return page.evaluate(async ([room, s]) => {
    const { audio, ...numbers } = await window.measureRoom(room, 40, s);
    return numbers;
  }, [id, seed]);
};

for (const { id } of ROOMS) {
  test(`${id}: clean, never silent, never clipping, and as loud as the others`, async ({ page }) => {
    const m = await measure(page, id, 1);
    expect(m.bad, 'broken samples').toBe(0);
    expect(m.peak, 'peak').toBeLessThan(1);
    expect(m.loudness).toBeGreaterThan(-26);
    expect(m.loudness).toBeLessThan(-19);
    expect(m.quietest, 'no gaps').toBeGreaterThan(m.loudness - 8);
    expect(m.loudest, 'no sudden bursts').toBeLessThan(m.loudness + 8);
  });
}
