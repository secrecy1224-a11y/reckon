// All sound is synthesised here with Web Audio. There are no audio files.
export function createAudio() {
  let ac = null;
  let out = null;
  let muted = false;

  function unlock() {
    if (!ac) {
      const Context = window.AudioContext ?? window.webkitAudioContext;
      if (!Context) return;
      ac = new Context();
      out = ac.createGain();
      out.gain.value = muted ? 0 : 0.5;
      const limiter = ac.createDynamicsCompressor();
      out.connect(limiter).connect(ac.destination);
    }
    if (ac.state === 'suspended') ac.resume().catch(() => {});
  }

  function note(freq, { at = 0, length = 0.2, type = 'triangle', gain = 0.3, to = freq } = {}) {
    if (!ac) return;
    const start = ac.currentTime + at;
    const osc = ac.createOscillator();
    const amp = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    osc.frequency.exponentialRampToValueAtTime(to, start + length);
    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.exponentialRampToValueAtTime(gain, start + 0.008);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + length);
    osc.connect(amp).connect(out);
    osc.start(start);
    osc.stop(start + length + 0.02);
  }

  function air({ length = 0.35, from = 500, to = 1800, gain = 0.25 } = {}) {
    if (!ac) return;
    const start = ac.currentTime;
    const buffer = ac.createBuffer(1, Math.ceil(ac.sampleRate * length), ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    const source = ac.createBufferSource();
    const filter = ac.createBiquadFilter();
    const amp = ac.createGain();
    source.buffer = buffer;
    filter.type = 'bandpass';
    filter.Q.value = 1.4;
    filter.frequency.setValueAtTime(from, start);
    filter.frequency.exponentialRampToValueAtTime(to, start + length);
    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.exponentialRampToValueAtTime(gain, start + length * 0.3);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + length);
    source.connect(filter).connect(amp).connect(out);
    source.start(start);
  }

  return {
    unlock,
    launch: () => air({ length: 0.5, from: 400, to: 1500, gain: 0.2 }),
    enter: () => air({ length: 0.4, from: 1400, to: 260, gain: 0.3 }),
    /** A rising tick while the multiplier grows. */
    tick: (part) => note(330 + 440 * part, { length: 0.05, type: 'square', gain: 0.06 }),
    hit(shot) {
      const base = 392 * 2 ** (Math.round(shot.accuracy * 7) / 12);
      note(base, { length: 0.25 });
      note(base * 1.5, { at: 0.07, length: 0.3 });
      if (shot.deadOn) {
        note(base * 2, { at: 0.14, length: 0.45, gain: 0.35 });
        note(base * 3, { at: 0.21, length: 0.5, gain: 0.2 });
      }
    },
    miss: () => note(190, { to: 110, length: 0.3, type: 'sawtooth', gain: 0.14 }),
    lost: () => note(420, { to: 170, length: 0.45, gain: 0.2 }),
    early: () => note(240, { length: 0.07, gain: 0.12 }),
    finish: () => [392, 494, 587, 784].forEach((f, i) => note(f, { at: i * 0.11, length: 0.5 })),
    get muted() { return muted; },
    setMuted(value) {
      muted = value;
      if (out) out.gain.value = muted ? 0 : 0.5;
    },
  };
}
