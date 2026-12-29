// Runs in the page. Renders a room faster than real time and measures it.
window.measureRoom = async (id, seconds = 40, seed = 1) => {
  const rate = 44100;
  const render = async (weighted) => {
    const ctx = new OfflineAudioContext(2, rate * seconds, rate);
    const room = window.ShelfSound.createRoom(ctx, id, window.ShelfCore.seeded(seed));
    if (weighted) {
      // K-weighting (ITU-R BS.1770): roughly how loud people hear it.
      const shelf = new BiquadFilterNode(ctx, { type: 'highshelf', frequency: 1500, gain: 4 });
      const cut = new BiquadFilterNode(ctx, { type: 'highpass', frequency: 38, Q: -6 });
      room.output.connect(shelf).connect(cut).connect(ctx.destination);
    } else room.output.connect(ctx.destination);
    room.advance(seconds);
    return ctx.startRendering();
  };

  const [plain, weighted] = await Promise.all([render(false), render(true)]);
  let peak = 0;
  let bad = 0;
  for (const ch of [0, 1]) for (const v of plain.getChannelData(ch)) {
    if (!Number.isFinite(v)) bad++;
    peak = Math.max(peak, Math.abs(v));
  }
  // Loudness of each second, skipping the first two while the room settles.
  const [l, r] = [weighted.getChannelData(0), weighted.getChannelData(1)];
  const powers = [];
  for (let s = 2; s < seconds; s++) {
    let sum = 0;
    for (let i = s * rate; i < (s + 1) * rate; i++) sum += l[i] ** 2 + r[i] ** 2;
    powers.push(sum / rate);
  }
  const lufs = (p) => Math.round((-0.691 + 10 * Math.log10(p)) * 10) / 10;
  return {
    id, bad,
    peak: Math.round(peak * 1000) / 1000,
    loudness: lufs(powers.reduce((a, b) => a + b, 0) / powers.length),
    quietest: lufs(Math.min(...powers)),
    loudest: lufs(Math.max(...powers)),
    audio: plain,
  };
};
