// Scoring for each mode. No page or rendering in here, so it also runs under Node for testing.
import { CUPS, POINTS, bonusFor } from './cups.js';

// ---------- Grand Prix ----------
export const RANKS = [
  [0, 'Crumb'],
  [3, 'Crust'],
  [7, 'Toast'],
  [12, 'Buttered Toast'],
  [18, 'Club Sandwich'],
  [24, 'Upper Crust'],
  [30, 'Best Thing Since Sliced Bread'],
  [36, 'Head of the Household'],
];
// A player's rank, from their best medal in each cup. The Full House counts double.
export const career = medals => {
  const p = Object.keys(CUPS).reduce((s, id) => s + (medals[id] || 0) * (id === 'house' ? 2 : 1), 0),
    i = RANKS.findLastIndex(r => p >= r[0]);
  return { p, name: RANKS[i][1], next: RANKS[i + 1] };
};
// [driver, points] from first to last, for a Grand Prix or a championship. Ties go to the player.
export const standings = (run, ids = [run.me, ...run.rivals]) =>
  ids
    .map(id => [id, run.pts[id] || 0])
    .sort((a, b) => b[1] - a[1] || (b[0] === run.me) - (a[0] === run.me));
// Adds a finished race to the run. `order` is the cars from first to last.
export function gpRace(run, order) {
  const place = order.findIndex(x => x.human),
    me = order[place];
  me.time = Math.round(me.time * 100) / 100;
  (run.log ||= []).push({ order: order.map(x => x.id), time: me.time });
  order.forEach((x, i) => (run.pts[x.id] = (run.pts[x.id] || 0) + POINTS[i]));
  const bonus = bonusFor(CUPS[run.id][run.race].par, me.time);
  run.time += me.time;
  run.bonus += bonus;
  run.race++;
  return { place, me, bonus };
}
export const gpResult = run => ({
  medal: Math.max(0, 3 - standings(run).findIndex(x => x[0] === run.me)),
  score: run.pts[run.me] * 100 + run.bonus,
});

// ---------- championship: twelve races, three lives, rivals who get knocked out ----------
export const RACES = 12;
export function newChamp(seed, me, drivers, rooms) {
  const R = TrackGen.rng(seed),
    worlds = R.shuffle(rooms);
  const wl = ['breakfast', ...worlds.filter(x => x !== 'breakfast')];
  const rest = R.shuffle(drivers.filter(id => id !== me));
  return {
    seed,
    me,
    race: 0,
    lives: 3,
    streak: 0,
    worlds: [...wl, ...R.shuffle(wl).slice(0, 4)],
    rivals: rest.slice(0, 3),
    bench: rest.slice(3),
    pts: {},
  };
}
// The final table, which also has the rivals who were knocked out.
export const champTable = c => standings(c, Object.keys(c.pts));
export const champTrack = c => ({
  id: c.worlds[c.race],
  seed: `${c.seed}${c.race + 1}`,
  size: Math.min(17, 7 + Math.floor(c.race * 0.95)),
});
// Adds a finished race to the championship. Returns what happened, for the result screen.
export function champRace(c, order) {
  const place = order.findIndex(x => x.human) + 1,
    did = { place, life: false, out: null, inn: null, over: false };
  if (place > 2) {
    c.lives--;
    c.streak = 0;
    did.over = !c.lives;
    return did;
  }
  order.forEach((x, i) => (c.pts[x.id] = (c.pts[x.id] || 0) + [6, 4, 2, 1][i]));
  c.streak = place === 1 ? c.streak + 1 : 0;
  c.race++;
  if (c.streak === 3) {
    c.streak = 0;
    if (c.lives < 5) {
      c.lives++;
      did.life = true;
    }
  }
  if (c.race % 3 === 0 && c.race < RACES && c.bench.length) {
    did.out = c.rivals.slice().sort((a, b) => (c.pts[a] || 0) - (c.pts[b] || 0))[0];
    did.inn = c.bench.shift();
    c.rivals[c.rivals.indexOf(did.out)] = did.inn;
  }
  did.over = c.race >= RACES;
  return did;
}

// ---------- shared screen ----------
export const newMatch = players => ({
  scores: Array(players).fill(0),
  lights: 4,
  round: 0,
  big: players > 4,
  target: players > 4 ? 10 : 4,
});
// Scores a round. `w` is the last car left and `outs` the others, in the order they went out. Sets `won` once somebody has won.
export function scoreRound(G, cars, w, outs) {
  if (G.big)
    [w, outs.at(-1), outs.at(-2)].forEach((c, i) => {
      if (c) G.scores[c.k] += 3 - i;
    });
  else G.scores[w.k]++;
  if (cars.length === 2) {
    G.lights += w.k ? -1 : 1;
    if (G.lights === 0 || G.lights === 8) G.won = w.k;
  } else {
    const top = cars.slice().sort((a, b) => G.scores[b.k] - G.scores[a.k] || (b === w) - (a === w))[0];
    if (G.scores[top.k] >= G.target) G.won = top.k;
  }
  if (++G.round >= 12 && G.won == null) {
    const o = cars.slice().sort((a, b) => G.scores[b.k] - G.scores[a.k]);
    if (G.scores[o[0].k] > G.scores[o[1].k]) G.won = o[0].k;
  }
}
