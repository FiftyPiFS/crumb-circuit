// Everything drawn over the race: messages, scores, position, name tags and the map.
import { $, fmt, G, nth, O, race, store, touch, view } from './game.js';
const { clamp } = TrackGen;

let msgT = 0,
  toastT = 0,
  hudT = 0;
export const say = (t, pop, hold = 0.9) => {
  const m = $('msg');
  m.textContent = t;
  m.className = 'big';
  void m.offsetWidth;
  if (pop) m.classList.add('pop');
  msgT = hold;
};
export const toast = t => {
  $('toast').textContent = t;
  $('toast').style.opacity = 1;
  toastT = 1.8;
};
export function dressHud() {
  const c = G.humans[0],
    shared = G.mode === 'duel';
  if (!c) return;
  $('trick').firstChild.textContent = roomOf(c).trick.btn;
  $('fire').hidden = !c.V.gun || shared;
}
export function hudInit() {
  const shared = G.mode === 'duel';
  $('pos').hidden = $('info').hidden = shared;
  $('lights').hidden = !shared;
  $('map').hidden = false;
  $('trick').hidden = shared || G.mode === 'trial';
  dressHud();
  $('brake').hidden = !touch || shared || O.touch === 'stick';
  $('msg').textContent = $('toast').textContent = '';
  $('tags').innerHTML = shared
    ? race.cars
        .map((c, i) => `<b style="background:${c.color};color:${ink(c.color)}">${c.human ? 'P' + (i + 1) : c.name}</b>`)
        .join('')
    : '';
  score();
  if (!store.get('told') && !shared) {
    store.set('told', 1);
    toast(touch ? 'Drag the way you want to go' : 'Arrow keys to drive, Space for your trick');
    toastT = 5;
  }
}
export function score() {
  if (G.mode !== 'duel') return;
  const c = race.cars;
  $('lights').innerHTML =
    c.length === 2
      ? Array.from(
          { length: 8 },
          (_, i) => `<i style="background:${i < G.lights ? c[0].color : c[1].color}"></i>`,
        ).join('')
      : c
          .map(
            (x, i) =>
              `<div class="pl${x.state === 'out' ? ' out' : ''}" style="${G.big ? `background:${x.color};color:${ink(x.color)}` : ''}">${x.human ? 'P' + (i + 1) : x.name} ${G.big ? `<span>${G.scores[i]}</span>` : Array.from({ length: G.target }, (_, j) => `<i style="${j < G.scores[i] ? 'background:' + x.color : ''}"></i>`).join('')}</div>`,
          )
          .join('');
}

const ink = c => (['#f5a800', '#f4f4f6', '#ff6fa8', '#12b5b0'].includes(c) ? '#1d1420' : '#fff');

export const roomOf = c => c?.zw || G.cfg.world;
export function drawHud(dt) {
  const shared = G.mode === 'duel',
    me = race.cars[0];
  if (msgT > 0 && (msgT -= dt) <= 0) {
    $('msg').textContent = '';
  }
  if (toastT > 0 && (toastT -= dt) <= 0) $('toast').style.opacity = 0;
  if (shared)
    [...$('tags').children].forEach((b, i) => {
      const c = race.cars[i],
        v = c.state === 'run';
      b.style.display = v ? '' : 'none';
      if (v) {
        const [x, y] = view.screen(c);
        b.style.left = x + 'px';
        b.style.top = y - 14 + 'px';
      }
    });
  if ((hudT -= dt) > 0) return;
  hudT = 0.08;
  const g = $('map').getContext('2d');
  g.clearRect(0, 0, 224, 224);
  g.drawImage(G.mapBase, 0, 0);
  for (const c of [...race.cars].reverse())
    if (c.state !== 'out') {
      g.beginPath();
      g.arc(G.mapT.X(c.x), G.mapT.Y(c.z), c.human ? 11 : 8, 0, 7);
      g.fillStyle = c.color;
      g.fill();
      g.lineWidth = 3;
      g.strokeStyle = '#1d1420';
      g.stroke();
    }
  if (!shared) {
    const p = race.order().indexOf(me) + 1;
    const h = G.mode === 'trial' ? '' : `${p}<span>${nth(p)}</span>`;
    if ($('pos').innerHTML !== h) $('pos').innerHTML = h;
    $('info').innerHTML =
      `Lap ${clamp(me.lap + 1, 1, race.laps)}/${race.laps}<br>${fmt(me.time || race.clock || 0.001)}${G.best ? `<br>Best ${fmt(G.best.t)}` : ''}`;
    const nb = $('trick');
    nb.style.setProperty('--p', me.charge * 100 + '%');
    nb.classList.toggle('full', me.charge >= 1);
  }
}
