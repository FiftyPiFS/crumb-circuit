// Keyboard, mouse, touch and controllers, in races and in menus. Also the pause screen.
import { $, esc, G, O, paused, race, S, setPaused, store, touch, trackName, view } from './game.js';
import { on, opts, sheet } from './ui.js';
import { home } from './menus.js';
import { cycle, join, leave, lobby, lobbyKey, roster, SETS, showRoster } from './players.js';
import { champCard } from './champ.js';
import { gpCard } from './gp.js';
import { begin, finish } from './race.js';
import { clock } from './loop.js';
import * as snd from './audio.js';
const { clamp } = TrackGen;

const keys = new Set(),
  pointers = new Map();
let tapTrick = [0, 0, 0, 0],
  held = {},
  lastTap = [];
const mouse = { x: 0, y: 0, b: 0, on: false };
const pads = () => {
  try {
    return [...(navigator.getGamepads?.() || [])].filter(p => p && p.connected !== false);
  } catch {
    return [];
  }
};
const touchers = () => {
  const t = G.humans.filter(c => c.ctl?.type === 'touch');
  return t.length ? t : G.mode === 'duel' ? [] : G.humans;
};

addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return;
  snd.wake();
  mouse.on = false;
  if (lobby()) return lobbyKey(e);
  if (racing()) {
    if (/^(Arrow|Space|Slash|Numpad)/.test(e.code)) e.preventDefault();
    if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) pause();
  }
  keys.add(e.code);
});
addEventListener('keyup', e => keys.delete(e.code));
// Let go of everything.
export function release() {
  keys.clear();
  pointers.clear();
  mouse.b = 0;
  sticks();
}
addEventListener('blur', release);
addEventListener('gamepaddisconnected', e => {
  if (racing() && G.humans.some(c => c.ctl?.type === 'pad' && c.ctl.i === e.gamepad.index)) {
    pause();
    $('sheetIn').querySelector('div').textContent =
      `Controller ${e.gamepad.index + 1} disconnected. Reconnect it, press a button on it, then carry on.`;
  }
});
addEventListener('pointerdown', () => snd.wake(), true);
const racing = () => race && G && G.mode !== 'show' && !G.done && !paused;
function zone(x, y) {
  const n = touchers().length,
    w = innerWidth,
    h = innerHeight;
  if (n < 2) return 0;
  if (n === 2) return w > h ? (x < w / 2 ? 0 : 1) : y > h / 2 ? 0 : 1;
  return Math.min(n - 1, (y > h / 2 ? 0 : 2) + (x > w / 2 ? 1 : 0));
}
const mouseAt = e => {
  mouse.x = e.clientX;
  mouse.y = e.clientY;
  mouse.b = e.buttons;
  if (e.buttons) mouse.on = true;
};
$('pad').addEventListener('pointerdown', e => {
  if (!racing()) return;
  if (e.pointerType === 'mouse') {
    mouseAt(e);
    try {
      $('pad').setPointerCapture(e.pointerId);
    } catch {}
    return;
  }
  if (!touchers().length) return;
  const z = zone(e.clientX, e.clientY);
  try {
    $('pad').setPointerCapture(e.pointerId);
  } catch {}
  pointers.set(e.pointerId, { z, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY });
  const now = performance.now();
  if (G.mode === 'duel' && now - (lastTap[z] || 0) < 300) tapTrick[z] = 1;
  lastTap[z] = now;
  sticks();
});
$('pad').addEventListener('pointermove', e => {
  if (e.pointerType === 'mouse') return mouseAt(e);
  const p = pointers.get(e.pointerId);
  if (!p) return;
  p.x = e.clientX;
  p.y = e.clientY;
  const dx = p.x - p.x0,
    dy = p.y - p.y0,
    d = Math.hypot(dx, dy);
  if (d > 56) {
    p.x0 += dx * (1 - 56 / d);
    p.y0 += dy * (1 - 56 / d);
  }
  sticks();
});
for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'])
  $('pad').addEventListener(t, e => {
    if (e.pointerType === 'mouse') {
      mouse.b = e.buttons;
      return;
    }
    pointers.delete(e.pointerId);
    sticks();
  });
$('pad').addEventListener('contextmenu', e => e.preventDefault());
const arrows = () => O.touch === 'buttons' && G?.mode !== 'duel';
export function drawPad() {
  $('pad').innerHTML =
    (touch && arrows()
      ? `<div class="arrow" style="left:calc(16px + var(--l))"></div><div class="arrow R" style="left:calc(120px + var(--l))"></div>`
      : '') + '<div id="stk"></div>';
}
function sticks() {
  const s = $('stk');
  if (!s) return;
  if (arrows()) {
    s.innerHTML = '';
    return;
  }
  const L = [...pointers.values()];
  while (s.children.length < L.length) s.insertAdjacentHTML('beforeend', '<div class="stick"><i></i></div>');
  while (s.children.length > L.length) s.lastChild.remove();
  L.forEach((p, i) => {
    s.children[i].style.cssText = `left:${p.x0}px;top:${p.y0}px`;
    s.children[i].firstChild.style.transform = `translate(${p.x - p.x0}px,${p.y - p.y0}px)`;
  });
}
for (const id of ['trick', 'fire', 'brake']) {
  $(id).addEventListener('pointerdown', e => {
    e.preventDefault();
    held[id] = 1;
  });
  for (const t of ['pointerup', 'pointercancel', 'pointerleave']) $(id).addEventListener(t, () => (held[id] = 0));
}
function fromKeys(q, set) {
  if (keys.has(set[0])) q.gas = 1;
  if (keys.has(set[1])) q.brake = 1;
  q.steer += keys.has(set[3]) - keys.has(set[2]);
  if (keys.has(set[4])) q.trick = 1;
  if (keys.has(set[5])) q.fire = 1;
}
function fromPad(q, p, half) {
  if (!p) return;
  const b = i => p.buttons[i]?.pressed || p.buttons[i]?.value > 0.3;
  if (half) {
    const o = half === 'L' ? 0 : 2,
      x = p.axes[o] || 0,
      y = p.axes[o + 1] || 0;
    if (Math.hypot(x, y) > 0.3) {
      q.point = Math.atan2(y, x);
      q.gas = 1;
    }
    if (b(half === 'L' ? 4 : 5)) q.trick = 1;
    if (b(half === 'L' ? 6 : 7)) q.brake = 1;
    q.fire = 1;
    return;
  }
  const x = p.axes[0] || 0,
    d = Math.abs(x) - 0.13;
  if (d > 0) q.steer += Math.sign(x) * (d / 0.87) ** 1.35;
  if (b(14)) q.steer--;
  if (b(15)) q.steer++;
  if (b(0) || b(7)) q.gas = 1;
  if (b(1) || b(6)) q.brake = 1;
  if (b(2) || b(4)) q.trick = 1;
  if (b(3) || b(5)) q.fire = 1;
}
function fromMouse(q, c) {
  const [x, y] = view.screen(c),
    dx = mouse.x - x,
    dy = (mouse.y - y) / 0.88;
  if (Math.hypot(dx, dy) > 24) q.point = Math.atan2(dy, dx);
  if (mouse.b & 1) q.gas = 1;
  if (mouse.b & 2) q.trick = 1;
  q.fire = mouse.b & 1;
}
function fromTouch(q, z) {
  const mine = [...pointers.values()].filter(p => p.z === z);
  if (arrows()) {
    if (touch) {
      if (!q.brake) q.gas = 1;
      for (const p of mine) if (p.x < 330 && p.y > innerHeight * 0.4) q.steer += p.x < 116 ? -1 : 1;
    }
  } else
    for (const p of mine) {
      q.gas = 1;
      const dx = p.x - p.x0,
        dy = p.y - p.y0;
      if (Math.hypot(dx, dy) > 14) q.point = Math.atan2(dy, dx);
      if (G.mode === 'duel') q.fire = 1;
    }
  if (tapTrick[z]) {
    q.trick = 1;
    tapTrick[z] = 0;
  }
}
export function inputs() {
  const P = pads();
  let z = 0;
  return race.cars.map(c => {
    if (!c.human) return null;
    const q = { steer: 0, gas: 0, brake: 0, fire: 0, trick: 0 },
      t = c.ctl;
    if (!t) {
      // on your own, everything works at once
      fromKeys(q, SETS[0]);
      fromKeys(q, SETS[1]);
      if (keys.has('Space') || held.trick) q.trick = 1;
      if (keys.has('KeyX') || held.fire) q.fire = 1;
      if (held.brake) q.brake = 1;
      for (const p of P) fromPad(q, p);
      if (mouse.on) fromMouse(q, c);
      fromTouch(q, 0);
    } else if (t.type === 'keys') {
      fromKeys(q, SETS[t.i]);
      if (S.auto && !q.brake) q.gas = 1;
    } else if (t.type === 'pad')
      fromPad(
        q,
        P.find(p => p.index === t.i),
        t.half,
      );
    else if (t.type === 'mouse') fromMouse(q, c);
    else fromTouch(q, z++);
    if (G.mode === 'trial') q.trick = 0;
    q.steer = clamp(q.steer, -1, 1);
    q.help = O.help;
    return q;
  });
}
function pause() {
  if (!racing()) return;
  if (G.ended) return finish(); // the result stands, so go straight to it
  setPaused(true);
  snd.hush(true);
  race.cars.forEach((_, i) => snd.engine(i, 0, 0, false));
  sheet(
    `<h2>Paused</h2><div>${esc(trackName(G.cfg.world, G.cfg.seed))}</div><button class="go" id="res">Carry on</button><button id="rst">${G.mode === 'champ' || G.mode === 'gp' ? 'Back to the race card' : 'Restart'}</button><div class="row"><button class="ghosty" id="pS">Sound ${O.sound ? 'on' : 'off'}</button><button class="ghosty" id="pM">Music ${O.music ? 'on' : 'off'}</button><button class="ghosty" id="pH">Steering help ${O.help ? 'on' : 'off'}</button></div><button class="ghosty" id="bk">Main menu</button>`,
  );
  const again = () => {
    $('sheet').hidden = true;
    setPaused(false);
    clock.last = 0;
    snd.hush(false);
  };
  on('res', again);
  on('rst', () => {
    G.done = 1;
    snd.stopEngines();
    G.mode === 'champ' ? champCard(store.get('champ')) : G.mode === 'gp' ? gpCard(store.get('gprun2')) : begin(G.cfg);
    if (G.mode !== 'champ' && G.mode !== 'gp') $('sheet').hidden = true;
  });
  on('bk', home);
  on('pH', e => {
    O.help = !O.help;
    opts();
    e.target.textContent = $('oHelp').textContent;
  });
  on('pS', e => {
    O.sound = snd.opt.sound = !O.sound;
    snd.levels();
    opts();
    e.target.textContent = $('oSound').textContent;
  });
  on('pM', e => {
    O.music = snd.opt.music = !O.music;
    snd.levels();
    opts();
    e.target.textContent = $('oMusic').textContent;
  });
}
$('pause').onclick = pause;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause();
});

// gamepad menus: d-pad or stick moves, A presses, Start pauses
const gpWas = {};
export function padMenu() {
  for (const p of pads()) {
    const b = i => p.buttons[i]?.pressed || p.buttons[i]?.value > 0.5,
      x = p.axes[0] || 0,
      y = p.axes[1] || 0,
      x2 = p.axes[2] || 0,
      was = gpWas[p.index] || {},
      now = {
        start: b(9),
        a: b(0),
        b: b(1),
        lb: b(4),
        rb: b(5),
        l: b(14) || x < -0.6,
        r: b(15) || x > 0.6,
        u: b(12) || y < -0.6,
        d: b(13) || y > 0.6,
        l2: x2 < -0.6,
        r2: x2 > 0.6,
      },
      hit = k => now[k] && !was[k];
    gpWas[p.index] = now;
    if (racing()) {
      if (hit('start')) pause();
      continue;
    }
    if (lobby()) {
      const of = h => roster.find(q => q.ctl.type === 'pad' && q.ctl.i === p.index && q.ctl.half === h),
        W = of(undefined),
        Lh = of('L'),
        Rh = of('R');
      let ch = false;
      if (hit('a') && !W && !Lh && !Rh) ch = join({ type: 'pad', i: p.index });
      else if (hit('lb') && !W) {
        if (Lh) leave(Lh);
        else ch = join({ type: 'pad', i: p.index, half: 'L' });
      } else if (hit('rb') && !W) {
        if (Rh) leave(Rh);
        else ch = join({ type: 'pad', i: p.index, half: 'R' });
      } else if (hit('b') && W) leave(W);
      else if (hit('start') && !$('start').disabled) $('start').click();
      if (ch) showRoster();
      const l = W || Lh;
      if (l && hit('l')) cycle(l, -1);
      if (l && hit('r')) cycle(l, 1);
      if (Rh && hit('l2')) cycle(Rh, -1);
      if (Rh && hit('r2')) cycle(Rh, 1);
      continue;
    }
    const box = !$('sheet').hidden ? $('sheet') : $('home'),
      L = [...box.querySelectorAll('button:not([hidden])')],
      i = L.indexOf(document.activeElement);
    if (hit('a') && i >= 0) L[i].click();
    else if (L.length && (hit('u') || hit('l'))) L[(i - 1 + L.length) % L.length].focus();
    else if (L.length && (hit('d') || hit('r'))) L[(i + 1) % L.length].focus();
  }
}
