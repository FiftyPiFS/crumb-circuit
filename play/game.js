// What the whole game shares: saved settings, the drivers, the race being run, and small helpers.
import { View } from './view.js';
import * as snd from './audio.js';
const { rng, generate } = TrackGen;

export const $ = id => document.getElementById(id),
  esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
export const store = {
  get(k, d) {
    try {
      return JSON.parse(localStorage.getItem('crumb:' + k)) ?? d;
    } catch {
      return d;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem('crumb:' + k, JSON.stringify(v));
    } catch {}
  },
};

export const touch = matchMedia('(pointer:coarse)').matches;

export const DRIVERS = [
  { id: 'dot', name: 'Dot', color: '#e5342b', helmet: '#ffffff', skin: '#f3c39c' },
  { id: 'baz', name: 'Baz', color: '#1f6fd6', helmet: '#ffd23a', skin: '#8a5a3a' },
  { id: 'nan', name: 'Nan', color: '#f5a800', helmet: '#7a4bd1', skin: '#f6d3b6' },
  { id: 'pip', name: 'Pip', color: '#27a349', helmet: '#ff6fa8', skin: '#c98c5e' },
  { id: 'olga', name: 'Olga', color: '#ff6fa8', helmet: '#1d2a3a', skin: '#f3c39c' },
  { id: 'moss', name: 'Moss', color: '#12b5b0', helmet: '#ff7a1a', skin: '#6e4329' },
  { id: 'gus', name: 'Gus', color: '#7a4bd1', helmet: '#8de05a', skin: '#e2ab7f' },
  { id: 'fitz', name: 'Fitz', color: '#f4f4f6', helmet: '#e5342b', skin: '#f6d3b6' },
];
export const face = (d, mood = 0) =>
  `<svg viewBox="0 0 64 60" aria-hidden="true"><path d="M8 58q2-13 24-13t24 13z" fill="${d.color}"/><path d="M10 32a22 23 0 0 1 44 0v8q0 9-22 9t-22-9z" fill="${d.helmet}"/><path d="M27 9.5h10v14H27z" fill="${d.color}"/><path d="M14 26h36v9q0 9-18 9t-18-9z" fill="${d.skin}"/><path d="M12 22h40v6H12z" fill="#1d1420"/><circle cx="25" cy="33" r="2.6" fill="#1d1420"/><circle cx="39" cy="33" r="2.6" fill="#1d1420"/><path d="M26 ${39 - mood}q6 ${mood * 4} 12 0" stroke="#1d1420" stroke-width="2.4" fill="none" stroke-linecap="round"/></svg>`;

export const view = new View();

// The race being run, everything about it that isn't physics, and whether it's paused. Read these anywhere, but change
// them only with the functions below.
export let race = null,
  G = null,
  paused = false;
export const setRace = r => (race = r),
  setG = g => (G = g),
  setPaused = p => (paused = p);

export const S = Object.assign(
  { mode: 'quick', world: 'breakfast', seed: 'TOAST', laps: 3, level: 1, driver: 'dot', cpus: 0, auto: 0 },
  store.get('setup', {}),
);
export const O = Object.assign({ sound: true, music: true, touch: 'stick', help: true }, store.get('options', {}));
snd.opt.sound = O.sound;
snd.opt.music = O.music;
export const newSeed = () =>
  Array.from({ length: 5 }, () => 'BCDFGHJKLMNPQRSTVWXZ23456789'[Math.floor(Math.random() * 28)]).join('');
export const trackName = (w, seed) => {
  const R = rng('name' + w.id + seed);
  return `${R.pick(w.A)} ${R.pick(w.B)}`;
};
export const lightOf = (w, seed) => rng('light' + w.id + seed).pick(['day', 'day', 'golden', 'lamp']);
export const fmt = t => (t ? `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}` : '–:––');
export const driver = id => DRIVERS.find(d => d.id === id);
export const nth = n => ['', 'st', 'nd', 'rd'][n] || 'th';

export const bestKey = (w, seed, size, laps) => `best3:${w}:${seed}:${size}:${laps}`;
// Best times used to share one key whatever the number of laps, so look there too.
export const bestOf = (w, seed, size, laps) => {
  const old = store.get(`best3:${w}:${seed}:${size}`);
  return store.get(bestKey(w, seed, size, laps)) || (old?.laps === laps ? old : null);
};

export const SIZES = [6, 12, 19],
  sizeOf = () => (S.world === 'house' ? [14, 19, 24][S.len ?? 1] : SIZES[S.len ?? 1]);
// Menus redraw on every press, so keep the last few tracks. Races build their own, because racing changes the track.
const previews = new Map();
export const trackFor = (w, seed, size = sizeOf()) => {
  const key = `${w.id}:${seed}:${size}`;
  if (!previews.has(key)) {
    if (previews.size >= 12) previews.delete(previews.keys().next().value);
    previews.set(key, generate(w, seed, size));
  }
  return previews.get(key);
};
