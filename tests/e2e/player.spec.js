const { test, expect } = require('@playwright/test');

const name = (page) => page.getByRole('heading', { level: 2 });
const state = (page, value) => expect(page.locator('body')).toHaveAttribute('data-state', value);
// The browser runs on South African time (see playwright.config.js), so times are given in it.
const at = async (page, time) => {
  await page.clock.install({ time: new Date(`2026-01-05T${time}+02:00`) });
  await page.goto('./');
};

let errors;
test.beforeEach(({ page }) => {
  errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
});
test.afterEach(() => expect(errors).toEqual([]));

test('opens on a room that suits the time, and stays quiet until asked', async ({ page }) => {
  await at(page, '02:30:00');
  await expect(name(page)).toHaveText('Laundromat, one dryer left');
  await state(page, 'stopped');
});

test('play and stop', async ({ page }) => {
  await at(page, '15:00:00');
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await state(page, 'playing');
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  await state(page, 'stopped');
});

test('picking an object tunes to its room and starts it', async ({ page }) => {
  await at(page, '15:00:00');
  const lantern = page.getByRole('button', { name: 'Veranda, crickets' });
  await lantern.click();
  await expect(name(page)).toHaveText('Veranda, crickets');
  await expect(lantern).toHaveAttribute('aria-current', 'true');
  await expect(page.locator('.labels .is-current')).toHaveText('Crickets');
  await expect(page.locator('[aria-current]')).toHaveCount(1);
  await state(page, 'playing');
});

test('arrow keys on the dial move one room at a time and stop at the ends', async ({ page }) => {
  await at(page, '05:00:00');
  const dial = page.getByRole('slider', { name: 'Tune between rooms' });
  await dial.focus();
  await page.keyboard.press('ArrowLeft');
  await expect(dial).toHaveValue('0');
  await page.keyboard.press('ArrowRight');
  await expect(dial).toHaveValue('1');
  await expect(dial).toHaveAttribute('aria-valuetext', 'Empty house, wind outside, 11:05 in the morning');
  await page.keyboard.press('End');
  await expect(name(page)).toHaveText('Laundromat, one dryer left');
});

test('letting go of the dial between rooms settles on the nearest', async ({ page }) => {
  await at(page, '05:00:00');
  const dial = page.getByRole('slider', { name: 'Tune between rooms' });
  const box = await dial.boundingBox();
  const spot = (n) => box.x + 7 + ((box.width - 14) * n) / 5;
  await page.mouse.move(spot(0), box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(spot(2.3), box.y + box.height / 2, { steps: 5 });
  expect(Number(await dial.inputValue())).toBeCloseTo(2.3, 1);
  await page.mouse.up();
  await expect(dial).toHaveValue('2');
});

test('the sleep timer counts down and stops the sound', async ({ page }) => {
  await at(page, '22:00:00');
  await page.getByLabel('Sleep').selectOption('15');
  await state(page, 'playing');
  await expect(page.getByText('15 min left')).toBeVisible();
  await page.clock.fastForward('14:30');
  await expect(page.getByText('1 min left', { exact: true })).toBeVisible();
  await page.clock.fastForward('00:31');
  await state(page, 'stopped');
  await expect(page.getByLabel('Sleep')).toHaveValue('0');
});

test('volume is remembered, and damaged saved values are ignored', async ({ page }) => {
  await at(page, '15:00:00');
  await page.getByLabel('Volume').fill('35');
  await page.reload();
  await expect(page.getByLabel('Volume')).toHaveValue('35');
  await page.evaluate(() => localStorage.setItem('shelflife.volume', 'loud'));
  await page.reload();
  await expect(page.getByLabel('Volume')).toHaveValue('80');
});
