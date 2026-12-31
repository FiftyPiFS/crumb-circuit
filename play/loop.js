// Runs the game: moves the race on in fixed steps, then draws it.
import { $, G, paused, race, view } from './game.js';
import { busy, finish, handle } from './race.js';
import { drawHud } from './hud.js';
import { leader, sharedRules, SQ } from './shared.js';
import { inputs, padMenu } from './controls.js';
import * as snd from './audio.js';
const { clamp } = TrackGen;

const STEP = 1 / 120;
// Time not yet stepped through, and when the last frame was drawn (0 after a pause, so the wait is not counted).
export const clock = { acc: 0, last: 0 };
let tick = 0;
function advance(dt) {
  if (!race || paused) return;
  const inp = G.mode === 'show' ? [] : inputs();
  clock.acc += Math.min(dt, 0.1);
  let n = 0;
  while (clock.acc >= STEP && n++ < 12) {
    race.step(STEP, inp);
    clock.acc -= STEP;
    if (G.mode === 'trial' && !race.cars[0].time && race.count <= 0 && ++tick % 8 === 0) {
      const c = race.cars[0];
      G.rec.push(+c.x.toFixed(1), +c.z.toFixed(1), +c.a.toFixed(2));
    }
  }
  for (const e of race.events) handle(e);
  race.events.length = 0;
}
export function loop(t) {
  requestAnimationFrame(loop);
  const dt = clock.last ? Math.min(0.25, (t - clock.last) / 1000) : 0.016;
  clock.last = t;
  padMenu();
  if (!race || busy) return;
  try {
    frame(dt);
  } catch (e) {
    if (!loop.told) {
      loop.told = 1;
      console.error(e);
    }
  }
}
export function frame(dt) {
  if (!paused && !(G.done && G.mode !== 'show')) advance(dt);
  const show = G.mode === 'show',
    shared = G.mode === 'duel',
    me = race.cars[0];
  const land = innerWidth > innerHeight;
  const menuShift = show && !$('home').hidden;
  if (menuShift && innerWidth >= 720 && land) {
    view.cam.setViewOffset(innerWidth, innerHeight, -innerWidth * 0.2, 0, innerWidth, innerHeight);
  } else if (menuShift) view.cam.setViewOffset(innerWidth, innerHeight, 0, innerHeight * 0.27, innerWidth, innerHeight);
  else if (view.cam.view?.enabled) view.cam.clearViewOffset();
  const L = shared || show ? leader() : me;
  const targets = shared ? [L, ...race.cars.filter(c => c !== L && c.state === 'run')] : [L];
  if (!$('sheet').hidden && !paused && !show && G.done) return;
  view.frame(paused ? 0 : dt, {
    targets,
    shared,
    wide: false,
    squeeze: clamp(((G.roundT || 0) - SQ()) / (G.big ? 20 : 24), 0, 1.15),
  });
  if (show || paused) return;
  if (G.mode === 'trial' && G.best) {
    const i = Math.min(G.best.g.length / 3 - 1, Math.floor(race.clock * 15)) * 3,
      g = G.best.g;
    view.ghostAt(g[i], g[i + 1], g[i + 2], race.count <= 0);
  }
  if (shared && !G.done) sharedRules(dt);
  if (G.done) return;
  if (G.ended) {
    G.ended -= dt;
    if (G.ended <= 0) {
      finish();
      return;
    }
  }
  G.humans.forEach((c, i) => snd.engine(i, clamp(Math.abs(c.vf || 0) / c.V.top, 0, 1.1), c.slip, c.state === 'run'));
  drawHud(dt);
}
