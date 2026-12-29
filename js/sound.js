// The rooms. Every sound is built from noise and simple tones: there are no recordings.
// createRoom works with a live AudioContext or an OfflineAudioContext (used by the tests).
window.ShelfSound = (() => {
  /* ---------- Raw materials ---------- */

  const caches = new WeakMap(); // noise is reused by every room in the same context

  function cached(ctx, key, make) {
    if (!caches.has(ctx)) caches.set(ctx, new Map());
    const cache = caches.get(ctx);
    if (!cache.has(key)) cache.set(key, make());
    return cache.get(key);
  }

  const generators = {
    white: (rng) => () => rng() * 2 - 1,
    pink: (rng) => {
      let a = 0, b = 0, c = 0, d = 0, e = 0, f = 0, g = 0;
      return () => {
        const w = rng() * 2 - 1;
        a = 0.99886 * a + w * 0.0555179;
        b = 0.99332 * b + w * 0.0750759;
        c = 0.969 * c + w * 0.153852;
        d = 0.8665 * d + w * 0.3104856;
        e = 0.55 * e + w * 0.5329522;
        f = -0.7616 * f - w * 0.016898;
        const out = (a + b + c + d + e + f + g + w * 0.5362) * 0.11;
        g = w * 0.115926;
        return out;
      };
    },
    brown: (rng) => {
      let v = 0;
      return () => {
        v = (v + 0.02 * (rng() * 2 - 1)) / 1.02;
        return v * 3.5;
      };
    },
  };

  // Stereo noise whose end is blended into its start, so it repeats without a click.
  function noiseBuffer(ctx, kind, rng) {
    return cached(ctx, kind, () => {
      const n = Math.floor(ctx.sampleRate * 13);
      const fade = Math.floor(ctx.sampleRate * 0.5);
      const buffer = ctx.createBuffer(2, n, ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const next = generators[kind](rng);
        const data = buffer.getChannelData(ch);
        for (let i = 0; i < n; i++) data[i] = next();
        for (let i = 0; i < fade; i++) {
          const k = i / fade;
          data[i] = data[i] * Math.sqrt(k) + next() * Math.sqrt(1 - k);
        }
      }
      return buffer;
    });
  }

  // The echo of a space: noise dying away, duller for softer rooms.
  function echoBuffer(ctx, seconds, softness, rng) {
    const n = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let v = 0;
      for (let i = 0; i < n; i++) {
        v += (rng() * 2 - 1 - v) * (1 - softness);
        data[i] = v * Math.exp((-6.9 * i) / n);
      }
    }
    return buffer;
  }

  // Adds one decaying ring to a buffer, wrapping past the end.
  function ring(left, right, start, freq, tau, amp, pan, rate) {
    const w = (2 * Math.PI * freq) / rate;
    const decay = Math.exp(-1 / (tau * rate));
    const k = 2 * Math.cos(w) * decay;
    const d2 = decay * decay;
    const gl = amp * Math.cos(((pan + 1) * Math.PI) / 4);
    const gr = amp * Math.sin(((pan + 1) * Math.PI) / 4);
    let y1 = 0;
    let y2 = -Math.sin(w);
    const n = left.length;
    for (let i = 0, len = Math.floor(tau * rate * 6); i < len; i++) {
      const y = k * y1 - d2 * y2;
      y2 = y1;
      y1 = y;
      const at = (start + i) % n;
      left[at] += y * gl;
      right[at] += y * gr;
    }
  }

  // Thousands of separate drops on corrugated iron: mostly faint, a few heavy.
  function dropsBuffer(ctx, seconds, perSecond, rng) {
    const rate = ctx.sampleRate;
    const n = Math.floor(rate * seconds);
    const buffer = ctx.createBuffer(2, n, rate);
    const left = buffer.getChannelData(0);
    const right = buffer.getChannelData(1);
    for (let i = 0; i < seconds * perSecond; i++) {
      const start = Math.floor(rng() * n);
      const pan = rng() * 1.8 - 0.9;
      const size = 0.05 + 0.95 * rng() ** 5;
      // The tick of water landing...
      const tick = Math.floor(rate * (0.0008 + 0.002 * rng()));
      for (let j = 0; j < tick * 5; j++) {
        const s = (rng() * 2 - 1) * size * 0.35 * Math.exp(-j / tick);
        const at = (start + j) % n;
        left[at] += s * (1 - pan) * 0.5;
        right[at] += s * (1 + pan) * 0.5;
      }
      // ...and the sheet answering. Bigger drops shake it lower and longer.
      const freq = (size > 0.4 ? 260 : 700) * 2 ** (rng() * 2.3);
      ring(left, right, start, freq, 0.003 + 0.012 * size * rng() + 0.002, size * 0.5, pan, rate);
      ring(left, right, start, freq * (1.5 + rng()), 0.003 + 0.004 * rng(), size * 0.25, pan, rate);
    }
    return buffer;
  }

  // Something soft and heavy landing: damp clothes in a drum.
  function thudBuffer(ctx, rng) {
    const rate = ctx.sampleRate;
    const n = Math.floor(rate * 0.5);
    const buffer = ctx.createBuffer(1, n, rate);
    const data = buffer.getChannelData(0);
    const attack = 0.006 + rng() * 0.012;
    const decay = 0.05 + rng() * 0.05;
    let low = 0, low2 = 0, cloth = 0;
    for (let i = 0; i < n; i++) {
      const t = i / rate;
      const w = rng() * 2 - 1;
      low += (w - low) * 0.022;
      low2 += (low - low2) * 0.022;
      cloth += (w - cloth) * 0.09;
      const env = Math.min(1, t / attack) * Math.exp(-t / decay);
      data[i] = low2 * 9 * env + cloth * 0.16 * Math.min(1, t / attack) * Math.exp(-t / (decay * 0.6));
    }
    return buffer;
  }

  // A small metal button touching the drum.
  function clinkBuffer(ctx, rng) {
    const n = Math.floor(ctx.sampleRate * 0.25);
    const buffer = ctx.createBuffer(2, n, ctx.sampleRate);
    const [l, r] = [buffer.getChannelData(0), buffer.getChannelData(1)];
    const base = 1900 + rng() * 700;
    [[1, 0.02, 0.5], [1.63, 0.014, 0.35], [2.41, 0.008, 0.25]].forEach(([m, tau, amp]) => {
      ring(l, r, 0, base * m, tau, amp, 0, ctx.sampleRate);
    });
    return buffer;
  }

  // One cricket chirp: a few quick strokes of the wing, each a soft-edged tone.
  function chirpBuffer(ctx, freq, strokes) {
    const rate = ctx.sampleRate;
    const on = 0.017;
    const gap = 0.013;
    const n = Math.floor(rate * strokes * (on + gap));
    const buffer = ctx.createBuffer(1, n, rate);
    const data = buffer.getChannelData(0);
    for (let s = 0; s < strokes; s++) {
      const start = Math.floor(s * (on + gap) * rate);
      const len = Math.floor(on * rate);
      const amp = 0.55 + (0.45 * s) / Math.max(1, strokes - 1);
      let phase = 0;
      for (let i = 0; i < len; i++) {
        const k = i / len;
        phase += (2 * Math.PI * freq * (1.012 - 0.03 * k)) / rate;
        data[start + i] = amp * Math.sin(Math.PI * k) ** 1.5 * (Math.sin(phase) + 0.06 * Math.sin(2 * phase));
      }
    }
    return buffer;
  }

  /* ---------- A room's toolbox ---------- */

  function makeKit(ctx, output, rng) {
    const sources = new Set();
    const streams = [];
    const begin = ctx.currentTime;

    const kit = {
      ctx, rng, output,
      between: (lo, hi) => lo + (hi - lo) * rng(),

      gain(value, to = output) {
        const node = ctx.createGain();
        node.gain.value = value;
        node.connect(to);
        return node;
      },
      filter(type, frequency, q, to = output) {
        const node = ctx.createBiquadFilter();
        node.type = type;
        node.frequency.value = frequency;
        node.Q.value = q;
        node.connect(to);
        return node;
      },
      pan(value, to = output) {
        const node = ctx.createStereoPanner();
        node.pan.value = value;
        node.connect(to);
        return node;
      },
      echo(seconds, softness, level, to = output) {
        const node = ctx.createConvolver();
        node.buffer = echoBuffer(ctx, seconds, softness, rng);
        node.connect(kit.gain(level, to));
        return node;
      },

      track(source) {
        sources.add(source);
        source.onended = () => { sources.delete(source); source.disconnect(); };
        return source;
      },
      loop(buffer, to, rate = 1, at = begin, until) {
        const source = kit.track(ctx.createBufferSource());
        source.buffer = buffer;
        source.loop = true;
        source.playbackRate.value = rate;
        source.connect(to);
        source.start(at, rng() * buffer.duration);
        if (until) source.stop(until);
        return source;
      },
      noise: (kind, to, at, until) => kit.loop(noiseBuffer(ctx, kind, rng), to, 1, at, until),
      tone(type, frequency, to, at = begin, until) {
        const source = kit.track(ctx.createOscillator());
        source.type = type;
        source.frequency.value = frequency;
        source.connect(to);
        source.start(at);
        if (until) source.stop(until);
        return source;
      },
      hit(buffer, at, level, to, rate = 1) {
        const source = kit.track(ctx.createBufferSource());
        source.buffer = buffer;
        source.playbackRate.value = rate;
        source.connect(kit.gain(level, to));
        source.start(at);
      },

      // Calls fn(time) again and again; fn returns the seconds until its next turn.
      every(delay, fn) { streams.push({ next: begin + delay, fn }); },
      // Lets a setting drift to a new random value every few seconds.
      wander(param, lo, hi, gapLo, gapHi) {
        kit.every(0, (t) => {
          const gap = kit.between(gapLo, gapHi);
          param.setTargetAtTime(kit.between(lo, hi), t, gap / 2.5);
          return gap;
        });
      },
    };

    return {
      kit,
      // Books everything that should happen before `until`.
      advance(until) {
        for (const s of streams) {
          s.next = Math.max(s.next, ctx.currentTime); // don't pile up after a long pause
          while (s.next < until) s.next += Math.max(0.01, s.fn(s.next));
        }
      },
      stop() {
        for (const s of sources) {
          s.onended = null;
          try { s.stop(); } catch { /* already ended */ }
          s.disconnect();
        }
        sources.clear();
      },
    };
  }

  /* ---------- The rooms ---------- */

  const BUILD = {
    // Each wave swells, breaks, then drains back through the sand.
    beach(k) {
      k.noise('brown', k.filter('lowpass', 320, 0.5, k.gain(0.28)));
      const far = k.gain(0.1);
      k.noise('pink', k.filter('bandpass', 700, 0.4, far));
      k.wander(far.gain, 0.06, 0.16, 3, 7);

      k.every(0, (t) => {
        const size = k.between(0.45, 1);
        const swell = k.between(2.6, 4.2);
        const crash = t + swell;
        const end = crash + 13;
        const pan = k.pan(k.between(-0.45, 0.45));

        const body = k.gain(0, pan);
        body.gain.setValueAtTime(0, t);
        body.gain.linearRampToValueAtTime(0.3 * size, crash - 0.5);
        body.gain.linearRampToValueAtTime(size, crash + k.between(0.1, 0.35));
        body.gain.setTargetAtTime(0, crash + 0.45, k.between(1.5, 2.2));
        const tone = k.filter('lowpass', 300, 0.4, body);
        tone.frequency.setValueAtTime(300, t);
        tone.frequency.exponentialRampToValueAtTime(800, crash - 0.4);
        tone.frequency.exponentialRampToValueAtTime(2200 + 1800 * size, crash + 0.3);
        tone.frequency.setTargetAtTime(700, crash + 0.5, 2.2);
        k.noise('pink', tone, t, end);

        const foam = k.gain(0, pan);
        foam.gain.setValueAtTime(0, crash);
        foam.gain.linearRampToValueAtTime(0.055 * size, crash + 1.1);
        foam.gain.setTargetAtTime(0, crash + 1.4, 2);
        k.noise('white', k.filter('highpass', 2600, 0.3, foam), crash, end);

        return k.between(5.5, 9.5);
      });
    },

    // Gusts leaning on the walls, and a thin whistle where a window doesn't quite shut.
    wind(k) {
      const room = k.filter('lowpass', 2600, 0.3);
      const echo = k.echo(0.9, 0.7, 0.35, room);
      k.noise('brown', k.filter('lowpass', 160, 0.5, k.gain(0.2, room)));

      const push = k.gain(0.3, room);
      const pushTone = k.filter('bandpass', 260, 0.9, push);
      k.noise('pink', pushTone);
      const whistle = k.gain(0.02, room);
      whistle.connect(echo);
      const whistleTone = k.filter('bandpass', 620, 11, whistle);
      k.noise('pink', whistleTone);
      const second = k.gain(0.01, room);
      second.connect(echo);
      const secondTone = k.filter('bandpass', 940, 14, second);
      k.noise('pink', secondTone);

      k.every(0, (t) => {
        const gust = k.rng() ** 1.4;
        const gap = k.between(1.6, 4.2);
        const slow = gap / 2.6;
        push.gain.setTargetAtTime(0.12 + 1.0 * gust, t, slow);
        pushTone.frequency.setTargetAtTime(190 + 260 * gust, t, slow);
        whistle.gain.setTargetAtTime(0.12 + 1.5 * gust ** 1.6, t + 0.2, slow);
        whistleTone.frequency.setTargetAtTime(480 + 300 * gust, t + 0.2, slow);
        second.gain.setTargetAtTime(0.9 * gust ** 2.4, t + 0.3, slow);
        secondTone.frequency.setTargetAtTime(800 + 380 * gust, t + 0.3, slow);
        return gap;
      });
    },

    // Two layers of drops of different lengths, a wash behind them, and a leaking gutter.
    rain(k) {
      const roof = k.filter('peaking', 900, 0.8);
      roof.gain.value = 3;
      const near = k.gain(0.9, roof);
      const more = k.gain(0.5, roof);
      k.loop(cached(k.ctx, 'drops-a', () => dropsBuffer(k.ctx, 17, 340, k.rng)), near);
      k.loop(cached(k.ctx, 'drops-b', () => dropsBuffer(k.ctx, 11, 520, k.rng)), more, 0.87);
      k.wander(near.gain, 0.75, 1.05, 4, 9);
      k.wander(more.gain, 0.25, 0.75, 5, 12);

      const wash = k.gain(0.13, k.filter('highpass', 280, 0.4));
      k.noise('pink', k.filter('lowpass', 5200, 0.3, wash));
      k.wander(wash.gain, 0.09, 0.18, 4, 10);
      k.noise('brown', k.filter('lowpass', 240, 0.4, k.gain(0.12)));

      const gutter = k.pan(0.55);
      const wet = k.echo(0.5, 0.4, 0.5, gutter);
      k.every(1, (t) => {
        const pitch = k.between(620, 1150);
        const env = k.gain(0, gutter);
        env.connect(wet);
        env.gain.setValueAtTime(0, t);
        env.gain.linearRampToValueAtTime(k.between(0.03, 0.09), t + 0.003);
        env.gain.setTargetAtTime(0, t + 0.004, 0.018);
        const drip = k.tone('sine', pitch, env, t, t + 0.15);
        drip.frequency.setValueAtTime(pitch, t);
        drip.frequency.exponentialRampToValueAtTime(pitch * k.between(1.3, 1.7), t + 0.06);
        return k.rng() < 0.25 ? k.between(0.14, 0.3) : k.between(0.7, 2.4);
      });
    },

    // Several crickets, each with its own pitch, pace, place and need for a rest.
    veranda(k) {
      k.noise('pink', k.filter('lowpass', 420, 0.3, k.filter('highpass', 110, 0.3, k.gain(0.12))));
      const leaves = k.gain(0.02, k.filter('highpass', 1200, 0.3));
      k.noise('pink', k.filter('lowpass', 4500, 0.3, leaves));
      k.wander(leaves.gain, 0.01, 0.07, 3, 8);

      const garden = k.echo(1.3, 0.45, 0.4);
      const crickets = [
        [4150, 3, 0.52, 0.16, -0.5], [4420, 4, 0.61, 0.1, 0.65], [3890, 3, 0.47, 0.06, 0.15],
        [4680, 3, 0.56, 0.045, -0.85], [4290, 4, 0.7, 0.035, 0.9], [4060, 3, 0.5, 0.03, -0.2],
      ];
      crickets.forEach(([freq, strokes, pace, level, place], i) => {
        // The quiet ones are further off: duller and mostly echo.
        const near = level > 0.08;
        const spot = k.pan(place);
        const air = k.filter('lowpass', near ? 9000 : 5200, 0.3, spot);
        air.connect(garden);
        const chirp = chirpBuffer(k.ctx, freq * k.between(0.985, 1.015), strokes);
        let singUntil = -1;
        k.every(i * 0.37, (t) => {
          if (singUntil < 0) singUntil = t + k.between(8, 26);
          if (t > singUntil) {
            singUntil = -1;
            return k.between(2, near ? 7 : 11);
          }
          k.hit(chirp, t, level * k.between(0.8, 1.05), air, k.between(0.996, 1.004));
          return pace * k.between(0.96, 1.05);
        });
      });

      // One long, faint trill at the bottom of the garden.
      const trill = k.gain(0, garden);
      const flutter = k.gain(0.5, trill);
      k.tone('sine', 41, k.gain(0.5, flutter.gain));
      k.tone('sine', 2870, flutter);
      let on = false;
      k.every(3, (t) => {
        on = !on;
        trill.gain.setTargetAtTime(on ? 0.05 : 0, t, 0.7);
        return on ? k.between(9, 22) : k.between(6, 15);
      });
    },

    // Two old fridges that never quite agree, one of which rests now and then.
    shop(k) {
      const space = k.echo(0.6, 0.6, 0.3);
      const fridge = (base, level, place, partials, air) => {
        const spot = k.pan(place);
        spot.connect(space);
        const motor = k.gain(level, spot);
        partials.forEach((amp, i) => k.tone('sine', base * (i + 1), k.gain(amp, motor)));
        const shake = k.gain(1, motor);
        k.noise('brown', k.filter('bandpass', base * 3.1, 2, shake));
        k.noise('pink', k.filter('bandpass', air, 0.6, k.gain(0.5, motor)));
        return { motor, spot };
      };
      const steady = fridge(49.8, 0.3, -0.4, [0.2, 0.4, 0.12, 0.17, 0.05, 0.06, 0, 0.025], 520);
      const tired = fridge(50.15, 0.24, 0.55, [0.15, 0.36, 0.2, 0.1, 0.08, 0.03, 0.03], 760);
      k.wander(steady.motor.gain, 0.27, 0.33, 2, 6);
      k.noise('pink', k.filter('lowpass', 900, 0.3, k.gain(0.05)));

      const shudders = [thudBuffer(k.ctx, k.rng), thudBuffer(k.ctx, k.rng)];
      let running = true;
      k.every(k.between(25, 45), (t) => {
        running = !running;
        tired.motor.gain.setTargetAtTime(running ? 0.24 : 0, t, running ? 0.5 : 0.25);
        for (let i = 0, at = t; i < 5; i++) {
          k.hit(shudders[i % 2], at, 0.22 * 0.7 ** i, tired.spot, 1.2);
          at += 0.07 + i * 0.022;
        }
        return running ? k.between(35, 70) : k.between(15, 30);
      });

      const light = k.filter('bandpass', 2400, 0.7, k.gain(0.012));
      k.tone('sawtooth', 100, light);
    },

    // One big dryer: the drum turns, clothes climb and fall, a button clinks.
    laundromat(k) {
      const space = k.echo(0.9, 0.5, 0.35);
      const dryer = k.filter('lowpass', 3400, 0.3, k.pan(-0.15));
      dryer.connect(space);

      const turn = 1.22; // seconds per turn of the drum
      const rumble = k.gain(0.26, dryer);
      k.noise('brown', k.filter('lowpass', 210, 0.5, rumble));
      k.tone('sine', 1 / turn, k.gain(0.09, rumble.gain));
      const air = k.gain(0.17, dryer);
      k.noise('pink', k.filter('bandpass', 480, 0.5, air));
      k.wander(air.gain, 0.14, 0.2, 2, 5);
      const motor = k.gain(0.05, dryer);
      [[49.7, 0.5], [99.4, 1], [198.8, 0.35], [298.2, 0.12]].forEach(([f, amp]) => k.tone('sine', f, k.gain(amp, motor)));

      const thuds = Array.from({ length: 6 }, () => thudBuffer(k.ctx, k.rng));
      const clink = clinkBuffer(k.ctx, k.rng);
      const pick = () => thuds[Math.floor(k.rng() * thuds.length)];
      k.every(0.3, (t) => {
        k.hit(pick(), t, k.between(0.55, 1), dryer, k.between(0.85, 1.1));
        if (k.rng() < 0.7) k.hit(pick(), t + k.between(0.12, 0.32), k.between(0.22, 0.55), dryer, k.between(0.9, 1.25));
        if (k.rng() < 0.4) k.hit(pick(), t + k.between(0.4, 0.8), k.between(0.12, 0.3), dryer, k.between(0.9, 1.3));
        if (k.rng() < 0.3) {
          let at = t + k.between(0, 0.5);
          for (let i = 0, n = 1 + Math.floor(k.rng() * 3); i < n; i++) {
            k.hit(clink, at, k.between(0.015, 0.05), dryer, k.between(0.94, 1.08));
            at += k.between(0.05, 0.16);
          }
        }
        return turn * k.between(0.97, 1.03);
      });

      const light = k.filter('bandpass', 2800, 0.8, k.gain(0.008, k.pan(0.5)));
      k.tone('sawtooth', 100, light);
    },
  };

  // Brings every room to a similar loudness. Measured, not guessed: see tests/e2e/sound.spec.js.
  const TRIM = { beach: 0.94, wind: 1.33, rain: 0.42, veranda: 1.68, shop: 0.45, laundromat: 0.82 };

  function createRoom(ctx, id, rng = Math.random) {
    const output = ctx.createGain();
    output.gain.value = TRIM[id];
    const { kit, advance, stop } = makeKit(ctx, output, rng);
    BUILD[id](kit);
    return { output, advance, stop() { stop(); output.disconnect(); } };
  }

  return { createRoom };
})();
