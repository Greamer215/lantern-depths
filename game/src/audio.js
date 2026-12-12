// Tiny synthesized sound effects: no audio files, everything is an
// oscillator or a noise burst shaped by an envelope.

let ctx = null;
let master = null;

export function unlockAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 0.32;
    master.connect(ctx.destination);
  } catch { ctx = null; }
}

function tone(freq, dur, type = 'sine', gain = 0.5, slideTo = null, delay = 0) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noise(dur, gain = 0.3, freq = 900, delay = 0) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, (ctx.sampleRate * dur) | 0);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  const g = ctx.createGain();
  g.gain.value = gain;
  src.connect(filter).connect(g).connect(master);
  src.start(t0);
}

export const sfx = {
  step() { noise(0.05, 0.05, 420); },
  bump() { tone(90, 0.09, 'triangle', 0.25, 60); },
  key() { tone(880, 0.16, 'sine', 0.4); tone(1318, 0.28, 'sine', 0.35, null, 0.09); },
  oil() { tone(392, 0.2, 'sine', 0.35, 587); noise(0.18, 0.08, 1400); },
  chalk() { noise(0.09, 0.16, 2600); },
  flare() { noise(0.5, 0.4, 700); tone(196, 0.45, 'sawtooth', 0.12, 392); },
  caught() { tone(220, 0.5, 'sawtooth', 0.4, 55); noise(0.4, 0.3, 300); },
  gate() { tone(523, 0.3, 'triangle', 0.4); tone(784, 0.4, 'triangle', 0.4, null, 0.14); tone(1046, 0.6, 'sine', 0.35, null, 0.28); },
  locked() { tone(164, 0.18, 'square', 0.18); tone(164, 0.18, 'square', 0.18, null, 0.2); },
  clear() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.35, 'triangle', 0.35, null, i * 0.13)); },
  over() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.4, 'triangle', 0.3, null, i * 0.17)); },
  wardenNear() { tone(1174, 0.07, 'sine', 0.07); },
};
