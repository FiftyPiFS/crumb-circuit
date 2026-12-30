import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import '../play/plans.js';
import '../play/track.js';
import '../play/sim.js';
import { Quality } from '../play/quality.js';
vm.runInThisContext(readFileSync(new URL('../rooms.js', import.meta.url), 'utf8'));
const ROOMS = vm.runInThisContext('ROOMS'),
  track = TrackGen.generate(ROOMS[0], 'TOAST', 12),
  DT = 1 / 120;

// Hold the pointer to one side of the course for half a second, as a screen drawing every `steps` steps would.
const turned = steps => {
  const race = new Sim.Race(track, 'hatch', [{ human: 1 }], { mode: 'trial' }),
    car = race.cars[0];
  while (race.count > 0) race.step(DT, [{}]);
  for (let i = 0; i < 120; i++) race.step(DT, [{ gas: 1, help: true }]);
  const from = car.a,
    point = from + 0.8;
  for (let f = 0; f < 60 / steps; f++) {
    const input = { gas: 1, help: true, point };
    for (let k = 0; k < steps; k++) race.step(DT, [input]);
    assert.equal(input.point, point);
  }
  return car.a - from;
};
test('steering help is the same at every frame rate', () => {
  const at120 = turned(1);
  for (const steps of [2, 4]) assert.equal(turned(steps), at120);
  // what it was at 60 frames a second when the help was tuned
  assert.ok(Math.abs(at120 - 0.471) < 0.02, `turned ${at120}`);
});
test('tricks charge in a race but not in a time trial', () => {
  for (const mode of ['race', 'trial']) {
    const race = new Sim.Race(track, 'hatch', [{ human: 1 }], { mode });
    while (race.clock < 30) race.step(DT, [{}]);
    assert.equal(
      race.events.some(e => e.type === 'charged'),
      mode === 'race',
    );
  }
});

const run = (q, seconds, frame) => {
  for (let t = 0; t < seconds;) {
    const dt = frame(q.level);
    q.frame(dt);
    t += dt;
  }
  return q.level;
};
test('a capped frame rate keeps the sharp picture', () => {
  const q = new Quality(4);
  assert.equal(run(q, 20, () => 1 / 30), 0);
  let changes = 0;
  for (let i = 0; i < 3000; i++) changes += q.frame(1 / 30);
  assert.equal(changes, 0);
});
test('a slow device gets a lower resolution, even when only the third step helps', () => {
  assert.equal(run(new Quality(4), 15, l => (l < 3 ? 1 / 30 : 1 / 60)), 3);
  assert.equal(run(new Quality(4), 15, l => [0.06, 0.05, 0.04, 0.03][l]), 3);
});
test('the picture sharpens again after a slow spell', () => {
  const q = new Quality(4);
  assert.ok(run(q, 5, l => (l ? 1 / 60 : 1 / 25)) > 0);
  assert.equal(run(q, 120, () => 1 / 60), 0);
});
test('a slow device is rarely asked to try a sharper picture', () => {
  const q = new Quality(2);
  let raised = 0;
  run(q, 600, l => {
    raised += q.raised && q.skip === 10;
    return l ? 1 / 60 : 1 / 30;
  });
  assert.ok(raised >= 1 && raised <= 3, `tried ${raised} times`);
  assert.equal(q.level, 1);
});
