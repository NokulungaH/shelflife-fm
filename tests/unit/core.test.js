const test = require('node:test');
const assert = require('node:assert/strict');
const { ROOMS, FADE_MS, roomForHour, gainsFor, nearest, sleepAt, seeded } = require('../../js/core.js');

const idAt = (hour) => ROOMS[roomForHour(hour)].id;

test('every hour of the day opens a room, including the edges', () => {
  const expected = { 0: 'laundromat', 3: 'laundromat', 4: 'beach', 8: 'beach', 9: 'wind', 13: 'wind', 14: 'rain', 18: 'rain', 19: 'veranda', 20: 'veranda', 21: 'shop', 23: 'shop' };
  for (const [hour, id] of Object.entries(expected)) assert.equal(idAt(Number(hour)), id, `${hour}:00`);
});

test('on a room, only that room is heard', () => {
  ROOMS.forEach((_, i) => {
    const gains = gainsFor(i);
    assert.equal(gains[i], 1);
    assert.equal(gains.filter((g) => g > 0).length, 1);
  });
});

test('between rooms, two are heard and total power stays the same', () => {
  for (let p = 0; p <= 5; p += 0.05) {
    const gains = gainsFor(p);
    assert.ok(gains.filter((g) => g > 1e-9).length <= 2);
    assert.ok(Math.abs(gains.reduce((sum, g) => sum + g * g, 0) - 1) < 1e-9, `position ${p}`);
  }
});

test('positions off the end of the shelf are pulled back', () => {
  assert.equal(gainsFor(-3)[0], 1);
  assert.equal(gainsFor(99)[5], 1);
  assert.equal(nearest(-2), 0);
  assert.equal(nearest(8), 5);
  assert.equal(nearest('2.6'), 3);
});

test('sleep timer: off, running, fading and finished', () => {
  const now = 1_000_000;
  assert.deepEqual(sleepAt(0, now), { level: 1, minutes: 0, done: false });
  assert.deepEqual(sleepAt(now + 15 * 60000, now), { level: 1, minutes: 15, done: false });
  assert.equal(sleepAt(now + FADE_MS / 2, now).level, 0.5);
  assert.equal(sleepAt(now + 1, now).minutes, 1);
  assert.equal(sleepAt(now, now).done, true);
  assert.equal(sleepAt(now - 5000, now).done, true);
});

test('seeded random numbers repeat and stay between 0 and 1', () => {
  const [a, b] = [seeded(7), seeded(7)];
  for (let i = 0; i < 1000; i++) {
    const n = a();
    assert.equal(n, b());
    assert.ok(n >= 0 && n < 1);
  }
});
