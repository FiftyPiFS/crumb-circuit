// Who is playing on a shared screen. Each joined player owns one device, or part of one.
import { sfx } from './audio.js';
import { $, driver, DRIVERS, face, S, store } from './game.js';

export const SETS = [
  ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftRight', 'Slash'],
  ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'KeyQ', 'KeyE'],
  ['KeyI', 'KeyK', 'KeyJ', 'KeyL', 'KeyU', 'KeyO'],
  ['Numpad8', 'Numpad5', 'Numpad4', 'Numpad6', 'Numpad7', 'Numpad9'],
];

export const roster = [];
const same = (a, b) => a.type === b.type && a.type !== 'touch' && a.i === b.i && a.half === b.half;
export const usedDrivers = () => roster.map(p => p.d);
export function join(ctl) {
  if (
    roster.length >= 8 ||
    roster.some(p => same(p.ctl, ctl)) ||
    (ctl.type === 'touch' && roster.filter(p => p.ctl.type === 'touch').length >= 4)
  )
    return false;
  if (ctl.type === 'pad' && roster.some(p => p.ctl.type === 'pad' && p.ctl.i === ctl.i && (!p.ctl.half || !ctl.half)))
    return false; // whole and half can't mix
  const free = [S.driver, ...DRIVERS.map(d => d.id)].find(d => !usedDrivers().includes(d));
  roster.push({ ctl, d: free });
  if (roster.length + S.cpus > 8) S.cpus = 8 - roster.length;
  sfx.lap();
  return true;
}
export const leave = p => {
  const i = roster.indexOf(p);
  if (i >= 0) {
    roster.splice(i, 1);
    sfx.pop();
    showRoster();
  }
};
export function cycle(p, dir) {
  let i = DRIVERS.findIndex(d => d.id === p.d);
  for (let k = 0; k < 8; k++) {
    i = (i + dir + 8) % 8;
    if (!usedDrivers().includes(DRIVERS[i].id)) {
      p.d = DRIVERS[i].id;
      break;
    }
  }
  sfx.ui();
  showRoster();
}
const ctlName = c =>
  c.type === 'keys'
    ? ['Arrow keys', 'WASD', 'IJKL', 'Number pad'][c.i]
    : c.type === 'mouse'
      ? 'Mouse'
      : c.type === 'touch'
        ? 'Touch'
        : `Controller ${c.i + 1}${c.half === 'L' ? ', left' : c.half === 'R' ? ', right' : ''}`;
export const lobby = () => !$('sheet').hidden && !!$('ros');
export function showRoster() {
  const r = $('ros');
  if (!r) return;
  r.innerHTML =
    roster
      .map(
        (p, i) =>
          `<div><button data-c="${i}" aria-label="Player ${i + 1}: change driver">${face(driver(p.d), 1)}</button><b>P${i + 1} ${driver(p.d).name}</b><span>${ctlName(p.ctl)}</span><button data-x="${i}" aria-label="Remove player ${i + 1}">×</button></div>`,
      )
      .join('') || '<p>No one has joined yet.</p>';
  r.querySelectorAll('[data-c]').forEach(b => (b.onclick = () => cycle(roster[b.dataset.c], 1)));
  r.querySelectorAll('[data-x]').forEach(b => (b.onclick = () => leave(roster[b.dataset.x])));
  $('cn').textContent = S.cpus;
  const ok = roster.length > 0 && roster.length + S.cpus > 1;
  $('start').disabled = !ok;
  $('start').textContent = ok ? 'Race' : roster.length ? 'Add another player or a computer driver' : 'Join to race';
  store.set('setup', S);
  if (ok && document.activeElement === document.body) $('start').focus({ preventScroll: true });
}
export function lobbyKey(e) {
  const k = SETS.findIndex(q => q.slice(0, 4).includes(e.code));
  if (k < 0) return;
  e.preventDefault();
  if (e.repeat) return;
  const p = roster.find(p => p.ctl.type === 'keys' && p.ctl.i === k),
    a = SETS[k].indexOf(e.code);
  if (!p) {
    if (a === 0 && join({ type: 'keys', i: k })) showRoster();
  } else if (a === 1) leave(p);
  else if (a > 1) cycle(p, a === 2 ? -1 : 1);
}
