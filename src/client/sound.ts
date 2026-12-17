/**
 * Small synthesized sounds, so there are no audio files. Nothing is created until the first click or key
 * press, because browsers do not allow sound before that.
 */
let ctx: AudioContext | null = null;
let out: AudioNode;
let on = true;

/** Starting audio takes a moment, so do it at the first click instead of in the middle of the lift ride. */
for (const type of ['click', 'keydown']) addEventListener(type, () => { ready(); }, { once: true, capture: true });

function ready(): AudioContext | null {
  if (!on) return null;
  if (!ctx) {
    ctx = new AudioContext();
    // Fast clicking stacks sounds up, so round off the peaks instead of letting them distort. (The built-in
    // compressor is no good here: it muffles the first click after a pause and overshoots on the next.)
    const limit = ctx.createWaveShaper();
    limit.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh(((i / 512) - 1) * 2) * 0.8);
    const level = ctx.createGain();
    level.gain.value = 0.42;
    level.connect(limit).connect(ctx.destination);
    out = level;
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

export function setSound(enabled: boolean) { on = enabled; }

interface Note { type?: OscillatorType; from: number; to?: number; at?: number; length: number; volume: number }
function note({ type = 'sine', from, to = from, at = 0, length, volume }: Note) {
  const c = ready();
  if (!c) return;
  const t = c.currentTime + at;
  const o = c.createOscillator(), g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(to, t + length);
  g.gain.setValueAtTime(volume, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + length);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + length);
}

interface Grit { filter?: BiquadFilterType; from: number; to?: number; at?: number; length: number; volume: number; hold?: number; attack?: number }
/** Noise. `hold` repeats each sample, which gives the 8-bit crunch. */
function grit({ filter = 'lowpass', from, to = from, at = 0, length, volume, hold = 7, attack = 0 }: Grit) {
  const c = ready();
  if (!c) return;
  const t = c.currentTime + at;
  const n = Math.ceil(c.sampleRate * length);
  const buffer = c.createBuffer(1, n, c.sampleRate);
  const data = buffer.getChannelData(0);
  let value = 0;
  for (let i = 0; i < n; i++) {
    if (i % hold === 0) value = Math.random() * 2 - 1;
    const p = i / n;
    data[i] = value * (p < attack ? p / attack : ((1 - p) / (1 - attack)) ** 2.4);
  }
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  s.buffer = buffer;
  f.type = filter;
  f.frequency.setValueAtTime(from, t);
  f.frequency.exponentialRampToValueAtTime(to, t + length);
  g.gain.value = volume;
  s.connect(f).connect(g).connect(out);
  s.start(t);
}

const vary = (amount: number) => 1 + (Math.random() - 0.5) * amount;

/** Steel on stone: a thump for weight, a crunch for rock, and a ring for the steel. */
function clang(pitch: number, weight: number) {
  const p = pitch * vary(0.05);
  note({ from: 190 * p, to: 48, length: 0.13, volume: 0.75 * weight });
  grit({ from: 2600 * p, to: 500, length: 0.13, volume: 0.6 * weight });
  note({ type: 'triangle', from: 1870 * p, length: 0.16, volume: 0.13 * weight });
  note({ type: 'sine', from: 2990 * p, length: 0.11, volume: 0.09 * weight });
}
const crumbs = (count: number, from: number, spread: number) => {
  for (let i = 0; i < count; i++) {
    grit({ from: 1400 + Math.random() * 2200, at: from + Math.random() * spread, length: 0.03 + Math.random() * 0.03, volume: 0.08 + Math.random() * 0.1, hold: 4 });
  }
};

export const sound = {
  whoosh: () => grit({ filter: 'bandpass', from: 500, to: 2400, length: 0.09, volume: 0.22, hold: 2, attack: 0.7 }),
  /** Bare rock. */
  chip: () => { clang(1.25, 0.5); crumbs(2, 0.05, 0.1); },
  /** A fossil's shell. Each hit rings higher, so you can hear that you are getting close. */
  hit: (step: number) => { clang(1 + step * 0.16, 1); crumbs(5, 0.06, 0.18); },
  reveal: () => {
    clang(0.8, 1.15);
    grit({ from: 1500, to: 180, length: 0.45, volume: 0.55, hold: 12 });
    crumbs(12, 0.1, 0.4);
    [392, 523, 659, 784, 1047].forEach((f, i) => note({ type: 'square', from: f, at: 0.14 + i * 0.075, length: i === 4 ? 0.4 : 0.15, volume: 0.07 }));
  },
  /** Rock with nothing behind it. `close` runs from 0 to 1, and you can hear it. */
  hollow: (close: number) => {
    note({ from: 150 + close * 210, to: 110 + close * 150, at: 0.03, length: 0.2 + close * 0.14, volume: 0.3 + close * 0.35 });
    note({ type: 'triangle', from: 300 + close * 420, at: 0.03, length: 0.1 + close * 0.1, volume: 0.1 + close * 0.14 });
    if (close > 0.55) note({ from: 200 + close * 220, to: 130 + close * 150, at: 0.19, length: 0.22, volume: 0.22 });
  },
  rare: () => {
    clang(0.7, 1.15);
    grit({ from: 1200, to: 140, length: 0.6, volume: 0.5, hold: 14 });
    crumbs(14, 0.1, 0.5);
    [523, 659, 784, 1047, 1319, 1568, 2093].forEach((f, i) => {
      note({ type: 'square', from: f, at: 0.16 + i * 0.085, length: i === 6 ? 0.7 : 0.18, volume: 0.07 });
      note({ type: 'triangle', from: f / 2, at: 0.16 + i * 0.085, length: 0.25, volume: 0.12 });
    });
  },
  rumble: () => {
    grit({ from: 90, to: 260, length: 1.7, volume: 1.1, hold: 30, attack: 0.5 });
    note({ from: 42, to: 62, length: 1.6, volume: 0.5 });
    crumbs(16, 0.3, 1.2);
  },
  /** The last one. Only ever heard once per dig. */
  finale: () => {
    clang(0.6, 1.2);
    grit({ from: 1200, to: 120, length: 0.8, volume: 0.5, hold: 16 });
    const tune: [number, number][] = [[523, 0], [523, 0.14], [523, 0.28], [698, 0.44], [880, 0.72], [784, 0.94], [880, 1.08], [1047, 1.24]];
    for (const [f, t] of tune) {
      const length = t === 1.24 ? 1 : 0.2;
      note({ type: 'square', from: f, at: 0.25 + t, length, volume: 0.075 });
      note({ type: 'square', from: f * 0.75, at: 0.25 + t, length, volume: 0.045 });
      note({ type: 'triangle', from: f / 4, at: 0.25 + t, length, volume: 0.16 });
    }
  },
  /** The lift touching down. Scrolling alone can cause it, and then sound may not be allowed yet. */
  land: () => {
    if (!ctx) return;
    note({ from: 120, to: 34, length: 0.32, volume: 0.95 });
    grit({ from: 900, to: 160, length: 0.3, volume: 0.6, hold: 12 });
    note({ type: 'triangle', from: 640, to: 600, at: 0.02, length: 0.3, volume: 0.08 });
    crumbs(8, 0.1, 0.4);
  },
  lamp: () => {
    if (!ctx) return;
    grit({ filter: 'highpass', from: 2400, length: 0.03, volume: 0.22, hold: 2 });
    note({ type: 'triangle', from: 740, to: 780, at: 0.02, length: 0.22, volume: 0.07 });
  },
  /** The rope lets go, and the brakes bite. */
  slip: () => {
    if (!ctx) return;
    note({ type: 'triangle', from: 420, to: 90, length: 0.22, volume: 0.4 });
    grit({ filter: 'bandpass', from: 1800, to: 3600, at: 0.1, length: 0.75, volume: 0.32, hold: 3, attack: 0.15 });
    note({ type: 'square', from: 1240, to: 1710, at: 0.14, length: 0.5, volume: 0.025 });
    note({ from: 110, to: 40, at: 0.62, length: 0.28, volume: 0.8 });
  },
  roar: () => {
    if (!ctx) return;
    grit({ from: 520, to: 110, length: 1.5, volume: 1, hold: 22, attack: 0.16 });
    note({ type: 'sawtooth', from: 118, to: 46, length: 1.35, volume: 0.22 });
    note({ type: 'sawtooth', from: 83, to: 39, at: 0.05, length: 1.4, volume: 0.2 });
    crumbs(14, 0.4, 1);
  },
  gem: () => [988, 1319, 1976].forEach((f, i) => note({ type: 'triangle', from: f, at: i * 0.06, length: 0.2, volume: 0.2 })),
  boing: () => note({ type: 'square', from: 260, to: 520, length: 0.13, volume: 0.11 }),
  toggle: () => [660, 990].forEach((f, i) => note({ type: 'square', from: f, at: i * 0.07, length: 0.12, volume: 0.06 })),
};
