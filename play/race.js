// Starts a race, reacts to what happens in it, and ends it.
import { canvas } from './worlds.js';
import { newMatch } from './rules.js';
import { sfx } from './audio.js';
import {
  $,
  bestKey,
  bestOf,
  DRIVERS,
  esc,
  fmt,
  G,
  lightOf,
  newSeed,
  nth,
  race,
  S,
  setG,
  setPaused,
  setRace,
  sizeOf,
  store,
  trackName,
  view,
} from './game.js';
import { drawMap } from './map.js';
import { loading, only } from './ui.js';
import { play, result, rows } from './menus.js';
import { champDone } from './champ.js';
import { gpDone } from './gp.js';
import { dressHud, hudInit, roomOf, say, toast } from './hud.js';
import { drawPad, release } from './controls.js';
import { clock } from './loop.js';
import * as snd from './audio.js';
const { generate, rng } = TrackGen,
  { Race } = Sim;

export let busy = false; // a race is being set up
export async function begin(cfg) {
  if (busy) return;
  busy = true;
  const show = cfg.mode === 'show';
  loading(show ? 'FiftyPIFS' : trackName(cfg.world, cfg.seed), show ? 'Loading' : cfg.world.name);
  $('loadT').classList.toggle('brand', show);
  $('load').hidden = false;
  await new Promise(r => setTimeout(r, 40));
  try {
    const T = generate(cfg.world, cfg.seed, cfg.size || sizeOf()),
      cast =
        cfg.cast ||
        rng(cfg.seed)
          .shuffle(DRIVERS)
          .slice(0, 4)
          .map((d, i) => ({ ...d, skill: 0.5 + i * 0.12 }));
    setRace(null);
    const r = new Race(T, cfg.world.vehicle, cast, {
      laps: cfg.laps || 3,
      mode: ['champ', 'quick', 'gp'].includes(cfg.mode) ? 'race' : cfg.mode,
      band: cfg.band ?? 1,
    });
    setG({
      cfg,
      mode: cfg.mode,
      T,
      order: [],
      ended: 0,
      ...newMatch(cast.length),
      rec: [],
      outs: [],
      humans: r.cars.filter(c => c.human),
    });
    view.load(r, { light: lightOf(cfg.world, cfg.seed) });
    if (cfg.mode === 'trial') {
      G.best = bestOf(cfg.world.id, cfg.seed, cfg.size, cfg.laps);
      if (G.best) view.ghostCar(cfg.world, G.best.c || '#fff');
    }
    if (view.r.compileAsync)
      await Promise.race([
        view.r.compileAsync(view.scene, view.cam).catch(() => {}),
        new Promise(q => setTimeout(q, 60000)),
      ]);
    // The first frame is slow, because shadows and buffers are set up as it draws. Do that behind the loading screen.
    view.frame(0, { targets: [r.cars[0]], shared: cfg.mode === 'duel' });
    setRace(r);
    clock.acc = 0;
    setPaused(false);
    release();
    drawPad();
    if (!show) {
      only('hud');
      G.mapBase = canvas(224, 224, () => {});
      G.mapT = drawMap(G.mapBase, T, cfg.world, true);
      snd.startEngines(Math.min(4, G.humans.length), cfg.world.vehicle);
      snd.hush(false);
      snd.music(cfg.world.id + cfg.seed);
      hudInit();
      say(3, 'pop');
      sfx.beep();
    }
  } catch (e) {
    console.error(e);
    loading('This track didn’t load', 'Reload the page to try again. (' + e.message + ')', true);
    busy = false;
    return;
  }
  $('load').hidden = true;
  busy = false;
}

export function handle(e) {
  view.event(e);
  const c = e.c,
    show = G.mode === 'show',
    near = !show && c && (c.human || Math.abs(c.dist - (G.humans[0]?.dist ?? 0)) < 40);
  if (show) return;
  if (e.type === 'beep') {
    say(e.n, 'pop');
    sfx.beep();
  } else if (e.type === 'go') {
    say('Go!', 'pop', 0.7);
    sfx.go();
  } else if (e.type === 'hit' && near) sfx.hit(e.v, roomOf(c).crash);
  else if ((e.type === 'knock' && near) || e.type === 'click') sfx.knock(e.v, roomOf(c || G.humans[0]).crash);
  else if (e.type === 'fall' && near) sfx.fall();
  else if (['splash', 'pop', 'spawn', 'land', 'fire', 'boom'].includes(e.type) && (near || !c)) sfx[e.type]();
  else if (e.type === 'shore' && c.human) sfx.patch('slick');
  else if (e.type === 'patch' && c.human) sfx.patch(e.p.kind);
  else if (e.type === 'charged') {
    sfx.charged();
    if (G.humans.length === 1) toast(roomOf(c).trick.name + ' ready');
  } else if (e.type === 'room') {
    if (c.human) {
      sfx.spawn();
      const i = G.humans.indexOf(c);
      snd.voice(i, e.w.vehicle);
      if (G.humans.length === 1) dressHud();
    }
  } else if (e.type === 'stamp') sfx.stamp();
  else if (e.type === 'trick') {
    const k = roomOf(c).trick;
    sfx.trick(k.kind);
    say(
      c.human && G.humans.length === 1 ? k.name + '!' : `${c.human ? 'Player ' + (c.k + 1) : c.name}: ${k.name}`,
      'pop',
      1,
    );
    $('msg').classList.add('small');
  } else if (e.type === 'pot') {
    sfx.pot();
    if (c?.human)
      toast(
        `${{ pool: 'Potted!', bath: 'Down the plughole!' }[roomOf(c).id] || 'Over the edge!'}${G.mode === 'trial' ? '' : ` +${roomOf(c).trick.btn}`}`,
      );
  } else if (e.type === 'lap' && c.human) {
    sfx.lap();
    toast(c.lap === race.laps - 1 && G.mode !== 'duel' ? 'Final lap' : G.mode === 'duel' ? '' : 'Lap ' + fmt(e.lt));
  } else if (e.type === 'finish' && c.human) {
    const p = c.place;
    if (G.mode === 'trial') {
      const old = G.best;
      G.pb = !old || c.time < old.t;
      if (G.pb)
        store.set(bestKey(G.cfg.world.id, G.cfg.seed, G.cfg.size, race.laps), {
          t: c.time,
          laps: race.laps,
          c: c.color,
          g: G.rec,
        });
      sfx.win();
      say(fmt(c.time), 'pop', 3);
    } else {
      p <= 2 ? sfx.win() : sfx.lose();
      say(p + nth(p), 'pop', 3);
    }
    G.ended = 2.6;
  }
}
export function finish() {
  G.done = 1;
  const o = race.order();
  if (G.mode === 'champ') return champDone(o);
  if (G.mode === 'gp') return gpDone(o);
  if (G.mode === 'trial')
    return result(
      G.pb ? 'New best time' : 'Time trial finished',
      `${fmt(race.cars[0].time)} for ${race.laps} laps. ${G.pb ? 'Your ghost is saved for next time.' : 'Best: ' + fmt(G.best.t)}`,
      rows(o),
      'Go again',
      () => begin(G.cfg),
    );
  const p = o.findIndex(x => x.human) + 1;
  result(
    ['', 'You won!', 'Second place', 'Third place', 'Fourth place'][p],
    `Track code ${esc(G.cfg.seed)}`,
    rows(o),
    'New track',
    () => {
      S.seed = newSeed();
      store.set('setup', S);
      play();
    },
  );
}
