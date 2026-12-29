(() => {
  const { ROOMS, roomForHour, gainsFor, nearest, sleepAt } = window.ShelfCore;
  const $ = (id) => document.getElementById(id);
  const dial = $('dial');
  const playButton = $('play');
  const volumeEl = $('volume');
  const sleepEl = $('sleep');
  const objects = [...document.querySelectorAll('[data-room]')];
  const labels = [...document.querySelectorAll('.labels span')];

  const LOOKAHEAD = 2.5; // seconds booked ahead, so a busy or hidden tab doesn't stutter
  const DRAG = 0.12; // fade speeds, in seconds
  const JUMP = 0.7;

  let ctx = null;
  let volumeNode;
  let sleepNode;
  let switchNode; // on/off
  let ticker = 0;
  let playing = false;
  let position = roomForHour(new Date().getHours()); // open on a room that suits the time of day
  let current = position;
  let sleepEnds = 0;
  const live = new Map(); // room index -> { room, gain, quietSince }

  const store = {
    get(key) { try { return localStorage.getItem(`shelflife.${key}`); } catch { return null; } },
    set(key, value) { try { localStorage.setItem(`shelflife.${key}`, value); } catch { /* private mode */ } },
  };

  /* ---------- Sound ---------- */

  function setUp() {
    ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'playback' });
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -8;
    limiter.ratio.value = 12;
    limiter.attack.value = 0.003;
    limiter.connect(ctx.destination);
    volumeNode = ctx.createGain();
    volumeNode.gain.value = loudness();
    volumeNode.connect(limiter);
    sleepNode = ctx.createGain();
    sleepNode.connect(volumeNode);
    switchNode = ctx.createGain();
    switchNode.gain.value = 0;
    switchNode.connect(sleepNode);
    // A phone call or another app can stop the sound: show that honestly.
    ctx.addEventListener('statechange', () => {
      if (playing && ctx.state !== 'running' && ctx.state !== 'suspended') stop();
    });
  }

  const loudness = () => (Number(volumeEl.value) / 100) ** 2;

  function mix(speed) {
    if (!playing) return;
    const now = ctx.currentTime;
    gainsFor(position).forEach((level, i) => {
      if (level > 0 && !live.has(i)) {
        const gain = ctx.createGain();
        gain.gain.value = 0;
        gain.connect(switchNode);
        const room = window.ShelfSound.createRoom(ctx, ROOMS[i].id);
        room.output.connect(gain);
        live.set(i, { room, gain, quietSince: 0 });
      }
      const entry = live.get(i);
      if (!entry) return;
      entry.gain.gain.cancelScheduledValues(now);
      entry.gain.gain.setTargetAtTime(level, now, speed);
      entry.quietSince = level > 0 ? 0 : entry.quietSince || now;
    });
    tick();
  }

  function tick() {
    const now = ctx.currentTime;
    for (const [i, entry] of live) {
      if (entry.quietSince && now - entry.quietSince > 6) {
        entry.room.stop();
        entry.gain.disconnect();
        live.delete(i);
      } else entry.room.advance(now + LOOKAHEAD);
    }
    const { level, minutes, done } = sleepAt(sleepEnds, Date.now());
    if (done) return stop();
    sleepNode.gain.setTargetAtTime(level, now, 0.2);
    showSleep(minutes);
  }

  async function play() {
    if (playing) return;
    playing = true;
    show();
    try {
      if (!ctx) setUp();
      await ctx.resume();
      if (!playing) return;
      switchNode.gain.cancelScheduledValues(ctx.currentTime);
      switchNode.gain.setTargetAtTime(1, ctx.currentTime, 0.5);
      mix(0.05);
      clearInterval(ticker);
      ticker = setInterval(tick, 250);
    } catch (error) {
      console.error(error);
      playing = false;
      show();
      $('message').textContent = 'Your browser could not start the sound. Try a newer version of Chrome, Firefox, Edge or Safari.';
    }
  }

  function stop() {
    if (!playing) return;
    playing = false;
    clearInterval(ticker);
    sleepEnds = 0;
    sleepEl.value = '0';
    showSleep(0);
    show();
    switchNode.gain.cancelScheduledValues(ctx.currentTime);
    switchNode.gain.setTargetAtTime(0, ctx.currentTime, 0.12);
    // Let the fade finish, then free everything.
    setTimeout(() => {
      if (playing) return;
      for (const { room, gain } of live.values()) { room.stop(); gain.disconnect(); }
      live.clear();
      ctx.suspend();
    }, 700);
  }

  /* ---------- Page ---------- */

  function show() {
    const room = ROOMS[current];
    document.body.dataset.wall = room.id;
    document.body.dataset.state = playing ? 'playing' : 'stopped';
    $('name').textContent = room.name;
    $('time').textContent = room.time;
    playButton.setAttribute('aria-label', playing ? 'Stop' : 'Play');
    dial.value = position;
    dial.setAttribute('aria-valuetext', `${room.name}, ${room.time}`);
    objects.forEach((el, i) => {
      if (i === current) el.setAttribute('aria-current', 'true');
      else el.removeAttribute('aria-current');
      labels[i].classList.toggle('is-current', i === current);
    });
  }

  function showSleep(minutes) {
    const text = minutes ? `${minutes} min left` : '';
    if ($('sleep-left').textContent !== text) $('sleep-left').textContent = text;
  }

  function tune(to, speed) {
    position = to;
    current = nearest(to);
    show();
    mix(speed);
  }

  playButton.addEventListener('click', () => (playing ? stop() : play()));
  const pick = (i) => { tune(i, JUMP); play(); };
  objects.forEach((el, i) => el.addEventListener('click', () => pick(i)));
  labels.forEach((el, i) => el.addEventListener('click', () => pick(i))); // mouse and touch extra; the objects are the real buttons

  // Dragging mixes the two nearest rooms; letting go settles on one.
  dial.addEventListener('input', () => tune(Number(dial.value), DRAG));
  dial.addEventListener('change', () => tune(nearest(dial.value), JUMP));
  dial.addEventListener('keydown', (e) => {
    const steps = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -1, PageUp: 1, Home: -9, End: 9 };
    if (!(e.key in steps)) return;
    e.preventDefault();
    tune(nearest(current + steps[e.key]), JUMP);
  });

  document.addEventListener('keydown', (e) => {
    if (e.code !== 'Space' || e.repeat || e.target.closest('button, a, select, summary')) return;
    e.preventDefault();
    if (playing) stop();
    else play();
  });

  volumeEl.addEventListener('input', () => {
    store.set('volume', volumeEl.value);
    if (ctx) volumeNode.gain.setTargetAtTime(loudness(), ctx.currentTime, 0.05);
  });
  sleepEl.addEventListener('change', () => {
    const minutes = Number(sleepEl.value);
    sleepEnds = minutes ? Date.now() + minutes * 60000 : 0;
    if (minutes) play();
    showSleep(minutes);
  });

  const saved = store.get('volume');
  if (saved !== null && saved !== '' && Number(saved) >= 0 && Number(saved) <= 100) volumeEl.value = saved;
  show();
})();
