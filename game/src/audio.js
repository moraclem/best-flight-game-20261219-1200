// Synthesised sound only: engine thrum, wind rush and small chimes.
// No audio files, everything is oscillators and filtered noise.

export function createAudio() {
  let ctx = null, engine = null, engineGain = null, windGain = null;
  let muted = false;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    // Master limiter so engine + wind + chimes never clip together.
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -14;
    limiter.connect(ctx.destination);
    ctx._master = limiter;
    // Engine: two detuned saws through a lowpass, pitch follows throttle.
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 420;
    engine = [ctx.createOscillator(), ctx.createOscillator()];
    engine[0].type = 'sawtooth'; engine[1].type = 'square';
    engine[0].frequency.value = 55; engine[1].frequency.value = 110.5;
    engine.forEach((o) => { o.connect(filter); o.start(); });
    filter.connect(engineGain); engineGain.connect(ctx._master);
    // Wind: looping noise buffer, gain follows airspeed.
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 700;
    windGain = ctx.createGain(); windGain.gain.value = 0;
    src.connect(bp); bp.connect(windGain); windGain.connect(ctx._master);
    src.start();
    return true;
  }

  function blip(freq, dur, type = 'sine', vol = 0.16, slideTo = null) {
    if (!ctx || muted) return;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
    g.gain.setValueAtTime(vol, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    o.connect(g); g.connect(ctx._master || ctx.destination);
    o.start(); o.stop(ctx.currentTime + dur + 0.02);
  }

  return {
    unlock() { ensure(); },
    get muted() { return muted; },
    toggleMute() { muted = !muted; if (engineGain) engineGain.gain.value = 0; return muted; },
    update(plane, flying) {
      if (!ctx) return;
      const t = ctx.currentTime;
      const eg = muted || !flying ? 0 : 0.015 + plane.throttle * 0.075;
      engineGain.gain.setTargetAtTime(eg, t, 0.12);
      const base = 48 + plane.throttle * 74 + plane.speed * 0.12;
      engine[0].frequency.setTargetAtTime(base, t, 0.1);
      engine[1].frequency.setTargetAtTime(base * 2.01, t, 0.1);
      windGain.gain.setTargetAtTime(muted || !flying ? 0 : Math.min(0.09, plane.speed * 0.00055), t, 0.2);
    },
    gate() { blip(880, 0.16); setTimeout(() => blip(1318, 0.24), 110); },
    thermal() { blip(523, 0.35, 'sine', 0.1, 784); },
    warn() { blip(196, 0.22, 'square', 0.07); },
    thud() { blip(72, 0.4, 'sine', 0.3, 38); },
    fanfare() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => blip(f, 0.34), i * 140)); },
  };
}
