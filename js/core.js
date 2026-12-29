// Plain logic: no page, no audio. Works in the browser (window.ShelfCore) and in Node.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ShelfCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  // In shelf order. `from` is the listener's hour at which a room becomes the opening one.
  const ROOMS = [
    { id: 'beach', name: 'Beachfront, before dawn', time: '04:50 in the morning', from: 4 },
    { id: 'wind', name: 'Empty house, wind outside', time: '11:05 in the morning', from: 9 },
    { id: 'rain', name: 'Tin roof, steady rain', time: '15:20 in the afternoon', from: 14 },
    { id: 'veranda', name: 'Veranda, crickets', time: '20:10 in the evening', from: 19 },
    { id: 'shop', name: 'Corner shop, after closing', time: '22:15 at night', from: 21 },
    { id: 'laundromat', name: 'Laundromat, one dryer left', time: '02:40 in the morning', from: 0 },
  ];
  const LAST = ROOMS.length - 1;
  const FADE_MS = 30000; // the sleep timer fades out over its last 30 seconds

  const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

  // Which room suits this hour (0 to 23)?
  function roomForHour(hour) {
    let best = LAST; // the small hours belong to the laundromat
    ROOMS.forEach((room, i) => { if (room.from > 0 && hour >= room.from) best = i; });
    return best;
  }

  // How loud each room is for a needle position. Between two rooms both are heard,
  // with constant total power so there is no dip in the middle.
  function gainsFor(position) {
    const p = clamp(position, 0, LAST);
    return ROOMS.map((_, i) => {
      const distance = Math.abs(p - i);
      return distance >= 1 ? 0 : Math.cos((distance * Math.PI) / 2);
    });
  }

  const nearest = (position) => clamp(Math.round(position), 0, LAST);

  // Sleep timer: how loud to play, whole minutes left, and whether time is up.
  function sleepAt(endsAt, now) {
    if (!endsAt) return { level: 1, minutes: 0, done: false };
    const left = endsAt - now;
    if (left <= 0) return { level: 0, minutes: 0, done: true };
    return { level: Math.min(1, left / FADE_MS), minutes: Math.ceil(left / 60000), done: false };
  }

  // Repeatable random numbers, for tests (mulberry32).
  function seeded(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  return { ROOMS, FADE_MS, roomForHour, gainsFor, nearest, sleepAt, seeded };
});
