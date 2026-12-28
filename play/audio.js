// All sound is synthesised: engines, bumps, jingles and a small toy-box tune per world.
let A,
  out,
  mus,
  noise,
  engines = [],
  timer = 0;
export const opt = { sound: true, music: true };
export function wake() {
  if (!A) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    A = new C();
    out = A.createGain();
    mus = A.createGain();
    const lim = A.createDynamicsCompressor();
    out.connect(lim);
    mus.connect(lim);
    lim.connect(A.destination);
    noise = A.createBuffer(1, A.sampleRate, A.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    levels();
  }
  if (A.state !== 'running') A.resume().catch(() => {});
}
export function levels() {
  if (!A) return;
  out.gain.value = opt.sound ? 0.5 : 0;
  mus.gain.value = opt.music ? 0.16 : 0;
}
const env = (g, t, a, v, d) => {
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(v, t + a);
  g.gain.exponentialRampToValueAtTime(0.001, t + a + d);
};
function tone(f, d, { type = 'square', v = 0.2, to, at = 0, bus = out } = {}) {
  if (!A) return;
  const t = A.currentTime + at,
    o = A.createOscillator(),
    g = A.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
  env(g, t, 0.005, v, d);
  o.connect(g).connect(bus);
  o.start(t);
  o.stop(t + d + 0.05);
}
function hiss(d, f, { v = 0.3, q = 1, type = 'bandpass', to, at = 0, bus = out } = {}) {
  if (!A) return;
  const t = A.currentTime + at,
    s = A.createBufferSource(),
    b = A.createBiquadFilter(),
    g = A.createGain();
  s.buffer = noise;
  b.type = type;
  b.frequency.setValueAtTime(f, t);
  if (to) b.frequency.exponentialRampToValueAtTime(to, t + d);
  b.Q.value = q;
  env(g, t, 0.004, v, d);
  s.connect(b).connect(g).connect(bus);
  s.start(t, Math.random() * 0.5);
  s.stop(t + d + 0.05);
}
let lastHit = 0;
export const sfx = {
  beep() {
    tone(440, 0.16, { v: 0.22 });
  },
  go() {
    tone(880, 0.45, { v: 0.26 });
  },
  hit(v = 15, kind) {
    if (!A || A.currentTime - lastHit < 0.05) return;
    lastHit = A.currentTime;
    const k = Math.min(1, v / 40);
    hiss(0.09, 900, { v: 0.35 * k, q: 0.7 });
    if (kind === 'clang') tone(1300, 0.25, { type: 'triangle', v: 0.14 * k });
    else tone(170, 0.1, { type: 'triangle', v: 0.35 * k, to: 80 });
  },
  knock(v = 15, kind) {
    if (kind === 'clack') {
      tone(2100, 0.035, { type: 'sine', v: 0.3 });
      hiss(0.02, 3200, { v: 0.25 });
    } else tone(420 + Math.random() * 250, 0.07, { type: 'triangle', v: 0.22, to: 200 });
  },
  fall() {
    tone(900, 0.85, { type: 'sine', v: 0.22, to: 120 });
  },
  splash() {
    hiss(0.5, 1400, { v: 0.4, to: 300, q: 0.6 });
  },
  pop() {
    tone(300, 0.14, { v: 0.2, to: 900 });
  },
  spawn() {
    tone(520, 0.08, { type: 'triangle', v: 0.16, to: 780 });
  },
  land() {
    tone(110, 0.12, { type: 'triangle', v: 0.35, to: 60 });
  },
  fire() {
    hiss(0.14, 500, { v: 0.4, to: 120 });
    tone(260, 0.12, { v: 0.16, to: 90 });
  },
  boom() {
    hiss(0.4, 700, { v: 0.5, to: 80, q: 0.5 });
    tone(90, 0.3, { type: 'sawtooth', v: 0.25, to: 40 });
  },
  patch(kind) {
    hiss(0.18, kind === 'slick' ? 1800 : 500, { v: 0.3, to: 250, q: 1.4 });
  },
  lap() {
    tone(660, 0.1, { v: 0.16 });
    tone(990, 0.2, { v: 0.16, at: 0.1 });
  },
  pot() {
    [880, 1175, 1568].forEach((f, i) => tone(f, 0.12, { type: 'triangle', v: 0.22, at: i * 0.06 }));
  },
  charged() {
    tone(700, 0.1, { type: 'triangle', v: 0.2 });
    tone(1050, 0.22, { type: 'triangle', v: 0.22, at: 0.09 });
  },
  stamp() {
    tone(85, 0.35, { type: 'sine', v: 0.9, to: 32 });
    hiss(0.2, 200, { v: 0.6, to: 70, q: 0.5 });
  },
  trick(kind) {
    if (kind === 'slide') {
      hiss(0.28, 500, { v: 0.5, to: 3800, q: 0.8 });
      hiss(0.5, 2600, { v: 0.2, q: 3, at: 0.3 });
    } else if (kind === 'gust') {
      hiss(2.2, 420, { v: 0.5, to: 700, q: 0.7 });
      tone(95, 2.1, { type: 'sawtooth', v: 0.1, to: 120 });
    } else if (kind === 'wave') {
      hiss(1.7, 260, { v: 0.7, to: 1500, q: 0.5 });
      hiss(0.8, 3000, { v: 0.2, to: 700, at: 1 });
    } else if (kind === 'bog') {
      for (let i = 0; i < 6; i++) tone(210 - i * 18, 0.16, { type: 'sine', v: 0.3, to: 80, at: i * 0.22 });
      hiss(2, 500, { v: 0.2, to: 200 });
    } else if (kind === 'soak') {
      hiss(2.4, 2600, { v: 0.35, to: 1900, q: 0.5 });
      hiss(0.3, 900, { v: 0.3, to: 3000 });
    } else if (kind === 'magnet') {
      tone(120, 1.8, { type: 'sawtooth', v: 0.16, to: 180 });
      tone(123, 1.8, { type: 'sawtooth', v: 0.16, to: 186 });
    } else if (kind === 'ripple') {
      tone(190, 0.28, { type: 'sawtooth', v: 0.3, to: 90 });
      tone(150, 0.3, { type: 'sawtooth', v: 0.3, to: 75, at: 0.12 });
      hiss(0.9, 900, { v: 0.6, to: 200, q: 0.5, at: 0.3 });
      tone(70, 0.3, { type: 'sine', v: 0.7, to: 35, at: 0.3 });
    } else if (kind === 'bubble')
      for (let i = 0; i < 9; i++)
        tone(500 + Math.random() * 900, 0.12, { type: 'sine', v: 0.22, to: 1700, at: i * 0.09 });
    else if (kind === 'quake') tone(500, 0.22, { type: 'sine', v: 0.2, to: 110 });
    else {
      tone(70, 0.9, { type: 'sawtooth', v: 0.4, to: 38 });
      hiss(0.9, 220, { v: 0.5, to: 90, q: 0.5 });
    }
  },
  win() {
    [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, i > 4 ? 0.5 : 0.14, { v: 0.18, at: i * 0.12 }));
  },
  lose() {
    [392, 370, 349, 262].forEach((f, i) => tone(f, i > 2 ? 0.6 : 0.2, { v: 0.18, at: i * 0.2 }));
  },
  ui() {
    tone(620, 0.05, { type: 'triangle', v: 0.14 });
  },
  point() {
    [660, 880].forEach((f, i) => tone(f, 0.16, { v: 0.18, at: i * 0.1 }));
  },
};
const VOICE = {
  hatch: [58, 'sawtooth', 700],
  gt: [66, 'sawtooth', 1100],
  formula: [92, 'sawtooth', 1900],
  boat: [44, 'square', 500],
  buggy: [70, 'square', 800],
  truck: [38, 'sawtooth', 520],
  rod: [46, 'sawtooth', 900],
  tank: [32, 'square', 380],
  hover: [112, 'sawtooth', 620],
};
export function startEngines(n, vehicle) {
  stopEngines();
  if (!A) return;
  const [f, type, cut] = VOICE[vehicle];
  for (let i = 0; i < n; i++) {
    const o = A.createOscillator(),
      o2 = A.createOscillator(),
      b = A.createBiquadFilter(),
      g = A.createGain(),
      s = A.createBufferSource(),
      sf = A.createBiquadFilter(),
      sg = A.createGain();
    o.type = type;
    o2.type = 'triangle';
    b.type = 'lowpass';
    b.frequency.value = cut;
    g.gain.value = 0;
    o.connect(b);
    o2.connect(b);
    b.connect(g).connect(out);
    s.buffer = noise;
    s.loop = true;
    sf.type = 'bandpass';
    sf.frequency.value = vehicle === 'boat' ? 900 : 1700;
    sf.Q.value = 2.5;
    sg.gain.value = 0;
    s.connect(sf).connect(sg).connect(out);
    o.start();
    o2.start();
    s.start();
    engines.push({ o, o2, b, g, s, sg, f: f * (1 + i * 0.12), cut, n });
  }
}
export function engine(i, rev, slip, on) {
  const e = engines[i];
  if (!e) return;
  const t = A.currentTime,
    f = e.f * (1 + rev * 2.3);
  e.o.frequency.setTargetAtTime(f, t, 0.05);
  e.o2.frequency.setTargetAtTime(f * 0.5, t, 0.05);
  e.b.frequency.setTargetAtTime(e.cut * (0.6 + rev), t, 0.08);
  e.g.gain.setTargetAtTime(on ? (0.05 + rev * 0.05) / Math.sqrt(e.n) : 0, t, 0.06);
  e.sg.gain.setTargetAtTime(on && slip > 8 ? Math.min(0.1, (slip - 8) * 0.008) : 0, t, 0.05);
}
export function voice(i, vehicle) {
  const e = engines[i];
  if (!e) return;
  const [f, type, cut] = VOICE[vehicle];
  e.f = f * (1 + i * 0.12);
  e.cut = cut;
  e.o.type = type;
}
export function stopEngines() {
  for (const e of engines) {
    try {
      e.o.stop();
      e.o2.stop();
      e.s.stop();
    } catch {}
    e.g.disconnect();
    e.sg.disconnect();
  }
  engines = [];
}

const SCALES = [
  [0, 2, 4, 7, 9],
  [0, 3, 5, 7, 10],
  [0, 2, 4, 5, 7, 9, 11],
  [0, 2, 3, 5, 7, 9, 10],
];
export function music(seed) {
  clearInterval(timer);
  if (seed == null || !A) return;
  const R = TrackGen.rng('tune' + seed),
    sc = R.pick(SCALES),
    root = 196 * 2 ** (R.int(-3, 4) / 12),
    prog = R.pick([
      [0, 3, 4, 3],
      [0, 5, 3, 4],
      [0, 0, 3, 4],
      [0, 4, 5, 3],
    ]),
    bpm = R.int(126, 154);
  const hz = d => root * 2 ** ((sc[((d % sc.length) + sc.length) % sc.length] + 12 * Math.floor(d / sc.length)) / 12);
  const mel = Array.from({ length: 32 }, (_, i) => (R() < (i % 2 ? 0.34 : 0.74) ? R.int(0, 6) : null));
  for (let i = 0; i < 8; i++) mel[16 + i] = mel[i];
  const lead = R.pick(['square', 'triangle', 'sawtooth']);
  let stepN = 0,
    next = A.currentTime + 0.1;
  const d = 15 / bpm;
  timer = setInterval(() => {
    if (!A || A.state !== 'running') return;
    if (next < A.currentTime - 0.3) next = A.currentTime + 0.05;
    while (next < A.currentTime + 0.18) {
      const at = Math.max(0, next - A.currentTime),
        s = stepN % 32,
        bar = Math.floor(stepN / 16) % 4,
        c = prog[bar],
        o = { at, bus: mus };
      const m = mel[s];
      if (m != null && Math.floor(stepN / 128) % 3 !== 2)
        tone(hz(m + c) * 2, d * 1.7, { ...o, type: lead, v: lead === 'triangle' ? 0.5 : 0.2 });
      if (s % 4 === 0 || s % 8 === 6) tone(hz(c) / 2, d * 2, { ...o, type: 'triangle', v: 0.75 });
      if (s % 4 === 2) for (const q of [0, 2, 4]) tone(hz(c + q), d * 0.8, { ...o, type: 'square', v: 0.08 });
      if (s % 8 === 0) tone(130, 0.12, { ...o, type: 'sine', v: 0.9, to: 45 });
      if (s % 8 === 4) hiss(0.1, 1900, { ...o, v: 0.5, q: 0.6 });
      if (s % 2 === 0) hiss(0.03, 8000, { ...o, v: 0.2, type: 'highpass' });
      next += d;
      stepN++;
    }
  }, 60);
}
export function hush(on) {
  if (A && mus) mus.gain.setTargetAtTime(on || !opt.music ? 0 : 0.16, A.currentTime, 0.1);
}
