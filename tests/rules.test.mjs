import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../play/track.js';
import { CUPS } from '../play/cups.js';
import {
  RACES,
  RANKS,
  career,
  champRace,
  champTable,
  champTrack,
  gpRace,
  gpResult,
  newChamp,
  newMatch,
  scoreRound,
  standings,
} from '../play/rules.js';

// The finishing order for a list of driver ids. The player is always dot.
const finish = (ids, time = 60) => ids.map(id => ({ id, human: id === 'dot' ? 1 : 0, time: id === 'dot' ? time : 99 }));

// ---------- Grand Prix ----------
const gp = (id, places, time) => {
  const run = { id, me: 'dot', rivals: ['baz', 'nan', 'pip'], race: 0, pts: {}, time: 0, bonus: 0, log: [] };
  const did = CUPS[id].map((t, i) => {
    const order = ['baz', 'nan', 'pip'];
    order.splice(places[i % places.length] - 1, 0, 'dot');
    return gpRace(run, finish(order, time(t)));
  });
  return { run, did };
};
test('a Grand Prix gives 10, 6, 3 and 1 points, and 20 for each second under the target', () => {
  const { run, did } = gp('breakfast', [1, 2, 3, 4], t => t.par - 1.5);
  assert.deepEqual(
    did.map(d => [d.place, d.bonus]),
    [0, 1, 2, 3].map(place => [place, 30]),
  );
  assert.deepEqual(run.pts, { dot: 20, baz: 36, nan: 18, pip: 6 });
  assert.equal(run.race, 4);
  assert.deepEqual(gpResult(run), { medal: 2, score: 2120 });
  assert.deepEqual(run.log[1], { order: ['baz', 'dot', 'nan', 'pip'], time: 70.5 });
});
test('a slow Grand Prix gets no bonus, and never loses points for it', () => {
  const { run } = gp('desk', [1], t => t.par + 30);
  assert.equal(run.bonus, 0);
  assert.deepEqual(gpResult(run), { medal: 3, score: 4000 });
});
test('medals follow the final standings, and ties go to the player', () => {
  assert.deepEqual(
    [1, 2, 3, 4].map(place => gpResult(gp('pool', [place], t => t.par).run).medal),
    [3, 2, 1, 0],
  );
  const run = { id: 'pool', me: 'dot', rivals: ['baz', 'nan', 'pip'], pts: { baz: 16, dot: 16, nan: 5 }, bonus: 0 };
  assert.deepEqual(standings(run), [
    ['dot', 16],
    ['baz', 16],
    ['nan', 5],
    ['pip', 0],
  ]);
  assert.equal(gpResult(run).medal, 3);
});
test('ranks count medals, with the Full House counting double', () => {
  assert.equal(career({}).name, 'Crumb');
  assert.equal(career({ bath: 2 }).name, 'Crumb');
  assert.equal(career({ bath: 3 }).name, 'Crust');
  assert.deepEqual(career({ bath: 1, house: 3 }), { p: 7, name: 'Toast', next: [12, 'Buttered Toast'] });
  const best = career(Object.fromEntries(Object.keys(CUPS).map(id => [id, 3])));
  assert.equal(best.p, RANKS.at(-1)[0]); // gold everywhere is exactly enough for the top rank
  assert.equal(best.next, undefined);
});

// ---------- championship ----------
const DRIVERS = ['dot', 'baz', 'nan', 'pip', 'olga', 'moss', 'gus', 'fitz'],
  ROOMS = Object.keys(CUPS).filter(id => id !== 'house'),
  champ = () => newChamp('TOAST', 'dot', DRIVERS, ROOMS),
  race = (c, place) => {
    const order = c.rivals.slice();
    order.splice(place - 1, 0, 'dot');
    return champRace(c, finish(order));
  };
test('a championship has twelve races, starts on the breakfast table and visits every room', () => {
  const c = champ();
  assert.equal(c.worlds[0], 'breakfast');
  assert.equal(new Set(c.worlds.slice(0, RACES)).size, ROOMS.length);
  assert.deepEqual([...c.rivals, ...c.bench, 'dot'].sort(), DRIVERS.slice().sort());
  assert.equal(c.rivals.length, 3);
  assert.deepEqual(c, champ()); // the same seed gives the same championship
  const sizes = Array.from({ length: RACES }, (_, race) => champTrack({ ...c, race }).size);
  assert.deepEqual(sizes, [7, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17]);
  assert.deepEqual(champTrack({ ...c, race: 2 }), { id: c.worlds[2], seed: 'TOAST3', size: 8 });
});
test('first and second go through, and third and fourth lose a life and race again', () => {
  const c = champ();
  assert.equal(race(c, 2).over, false);
  assert.deepEqual([c.race, c.lives, c.pts.dot], [1, 3, 4]);
  race(c, 3);
  assert.deepEqual([c.race, c.lives, c.pts.dot], [1, 2, 4]);
  assert.equal(race(c, 4).over, false);
  assert.equal(race(c, 3).over, true);
  assert.deepEqual([c.race, c.lives], [1, 0]);
});
test('three wins in a row earn a life, up to five', () => {
  const c = champ();
  assert.deepEqual(
    [1, 1, 2, 1, 1, 3, 1, 1, 1].map(place => race(c, place).life),
    [false, false, false, false, false, false, false, false, true],
  );
  assert.equal(c.lives, 3);
  const rich = { ...champ(), lives: 5, streak: 2 };
  assert.equal(race(rich, 1).life, false);
  assert.deepEqual([rich.lives, rich.streak], [5, 0]);
});
test('every third race the rival with the fewest points is replaced, until nobody is waiting', () => {
  const c = champ(),
    last = c.rivals[2],
    [next] = c.bench;
  assert.equal(race(c, 1).out, null);
  assert.equal(race(c, 1).out, null);
  const did = race(c, 1);
  assert.deepEqual([did.out, did.inn], [last, next]);
  assert.ok(c.rivals.includes(next) && !c.rivals.includes(last));
  assert.equal(c.rivals.length, 3);
  const outs = [];
  let end;
  while (!end?.over) {
    end = race(c, 1);
    if (end.out) outs.push(c.race);
  }
  assert.deepEqual(outs, [6, 9]); // not after the last race
  assert.equal(c.race, RACES);
  assert.equal(c.pts.dot, 72);
});
test('the player wins a championship tied on points, and knocked-out rivals stay in the final table', () => {
  const c = { me: 'dot', rivals: ['baz', 'nan', 'pip'], pts: { baz: 48, olga: 9, dot: 48, nan: 20, pip: 5 } };
  assert.deepEqual(champTable(c), [
    ['dot', 48],
    ['baz', 48],
    ['nan', 20],
    ['olga', 9],
    ['pip', 5],
  ]);
  assert.equal(champTable({ ...c, pts: { ...c.pts, baz: 49 } })[0][0], 'baz');
});

// ---------- shared screen ----------
const match = players => {
  const G = newMatch(players),
    cars = Array.from({ length: players }, (_, k) => ({ k }));
  // The cars go out in the order given, and the last one listed wins the round.
  return {
    G,
    round: (...order) =>
      scoreRound(
        G,
        cars,
        cars[order.at(-1)],
        order.slice(0, -1).map(k => cars[k]),
      ),
  };
};
test('two players pull the lights back and forth until one side has them all', () => {
  const { G, round } = match(2);
  round(1, 0);
  round(0, 1);
  assert.equal(G.lights, 4);
  for (let i = 0; i < 3; i++) round(0, 1);
  assert.equal(G.won, undefined);
  round(0, 1);
  assert.deepEqual([G.lights, G.won], [0, 1]);
});
test('with three or four players, the first to win four rounds wins', () => {
  const { G, round } = match(4);
  for (const w of [2, 1, 2, 2]) round(...[0, 1, 2, 3].filter(k => k !== w), w);
  assert.equal(G.won, undefined);
  round(0, 1, 3, 2);
  assert.deepEqual([G.scores, G.won], [[0, 1, 4, 0], 2]);
});
test('with five or more cars the last three score 3, 2 and 1, and the first to 10 wins', () => {
  const { G, round } = match(5);
  round(4, 3, 2, 1, 0);
  assert.deepEqual(G.scores, [3, 2, 1, 0, 0]);
  round(4, 3, 2, 1, 0);
  round(4, 3, 2, 1, 0);
  assert.equal(G.won, undefined);
  round(4, 3, 0, 2, 1);
  assert.deepEqual([G.scores, G.won], [[10, 9, 5, 0, 0], 0]);
});
test('after twelve rounds whoever is ahead wins, and a tie plays on', () => {
  const ahead = match(2);
  for (let i = 0; i < 11; i++) i % 2 ? ahead.round(0, 1) : ahead.round(1, 0);
  assert.equal(ahead.G.won, undefined);
  ahead.round(1, 0);
  assert.equal(ahead.G.won, 0);
  const level = match(2);
  for (let i = 0; i < 12; i++) i % 2 ? level.round(0, 1) : level.round(1, 0);
  assert.equal(level.G.won, undefined);
  level.round(0, 1);
  assert.equal(level.G.won, 1);
});
