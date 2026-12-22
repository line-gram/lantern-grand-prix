// audio.js — every sound is synthesized WebAudio: a puttering engine
// whose pitch follows speed, pickup chimes, rocket whoosh, bump thuds,
// countdown beeps, a finish fanfare, and a quiet festival marimba loop.
// Nothing loads from the network; the context starts on first input.

export function createAudio() {
  let ctx = null;
  let master = null;
  let engineOsc = null;
  let engineGain = null;
  let muted = false;
  let musicTimer = 0;
  let musicStep = 0;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
    // Engine: a sawtooth through a lowpass, pitch set per frame.
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 55;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 520;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(filter).connect(engineGain).connect(master);
    engineOsc.start();
    return true;
  }

  function tone(freq, dur, { type = 'sine', gain = 0.18, slideTo = null, delay = 0 } = {}) {
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noise(dur, { gain = 0.2, freq = 900, delay = 0 } = {}) {
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.value = gain;
    src.connect(filter).connect(g).connect(master);
    src.start(t0);
  }

  // A pentatonic festival loop, one soft pluck at a time.
  const SCALE = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
  const MELODY = [0, 2, 4, 3, 2, 1, 2, 0, 0, 2, 4, 5, 4, 3, 2, 1];

  return {
    unlock() { ensure(); },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    get muted() { return muted; },

    // Called every frame with the player's speed fraction and state.
    update(dt, speedFrac, racing) {
      if (!ctx) return;
      const targetGain = racing ? 0.035 + speedFrac * 0.05 : 0;
      engineGain.gain.setTargetAtTime(targetGain, ctx.currentTime, 0.08);
      engineOsc.frequency.setTargetAtTime(52 + speedFrac * 165, ctx.currentTime, 0.06);
      if (racing) {
        musicTimer -= dt;
        if (musicTimer <= 0) {
          musicTimer = 0.34;
          const note = SCALE[MELODY[musicStep % MELODY.length]];
          tone(note, 0.32, { type: 'triangle', gain: 0.045 });
          if (musicStep % 4 === 0) tone(note / 2, 0.5, { type: 'sine', gain: 0.05 });
          musicStep++;
        }
      }
    },

    countBeep(final) {
      if (!ensure()) return;
      tone(final ? 880 : 440, final ? 0.55 : 0.22, { type: 'square', gain: 0.12 });
    },
    pickup() { tone(988, 0.12, { gain: 0.14 }); tone(1319, 0.2, { gain: 0.14, delay: 0.07 }); },
    coin() { tone(1568, 0.09, { type: 'square', gain: 0.05 }); tone(2093, 0.16, { type: 'square', gain: 0.05, delay: 0.05 }); },
    itemReady() { [659, 880, 1109].forEach((f, i) => tone(f, 0.16, { gain: 0.12, delay: i * 0.07 })); },
    boost() { noise(0.7, { gain: 0.22, freq: 1400 }); tone(220, 0.6, { type: 'sawtooth', gain: 0.06, slideTo: 660 }); },
    pad() { noise(0.35, { gain: 0.14, freq: 2000 }); },
    bump() { noise(0.18, { gain: 0.25, freq: 240 }); tone(90, 0.2, { gain: 0.2, slideTo: 55 }); },
    spin() { tone(720, 0.7, { type: 'triangle', gain: 0.14, slideTo: 180 }); },
    shield() { tone(523, 0.3, { gain: 0.1 }); tone(784, 0.4, { gain: 0.1, delay: 0.1 }); },
    slick() { tone(392, 0.25, { type: 'triangle', gain: 0.12, slideTo: 262 }); },
    lap(final) {
      const notes = final ? [784, 988, 1175, 1568] : [659, 880];
      notes.forEach((f, i) => tone(f, 0.28, { type: 'triangle', gain: 0.14, delay: i * 0.11 }));
    },
    fanfare() {
      [523, 659, 784, 1047, 784, 1047].forEach((f, i) =>
        tone(f, 0.42, { type: 'triangle', gain: 0.16, delay: i * 0.16 }));
      noise(1.1, { gain: 0.05, freq: 3200, delay: 0.5 });
    },
  };
}
