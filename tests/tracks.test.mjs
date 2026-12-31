import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import '../play/plans.js';
import '../play/track.js';
import '../play/sim.js';
import { CUPS, cupVersion } from '../play/cups.js';
vm.runInThisContext(readFileSync(new URL('../rooms.js', import.meta.url), 'utf8'));
const { generate, sd } = TrackGen,
  ROOMS = [...vm.runInThisContext('ROOMS'), vm.runInThisContext('HOUSE')],
  room = id => ROOMS.find(r => r.id === id);

// A short fingerprint of everything on a track that affects driving, to the nearest centimetre.
const print = T => {
  const near = (key, v) => (typeof v === 'number' ? Math.round(v * 100) / 100 || 0 : v),
    flat = list => list.map(o => Object.fromEntries(Object.entries(o).filter(([, v]) => typeof v !== 'object')));
  const parts = [
    Array.from(T.x),
    Array.from(T.z),
    T.W,
    ...[T.ramps, T.pits, T.planks, T.patches, T.solids, T.loose, T.movers, T.pulls, T.waters].map(flat),
  ];
  return createHash('sha256').update(JSON.stringify(parts, near)).digest('hex').slice(0, 10);
};

for (const w of ROOMS)
  test(`${w.id}: every track is a closed loop that stays in the room and never meets itself`, () => {
    for (const size of w.rooms ? [14, 19, 24] : [6, 12, 19])
      for (let s = 0; s < 8; s++) {
        const T = generate(w, 'T' + s, size),
          name = `T${s} size ${size}`;
        for (let i = 0; i < T.n; i++) {
          const j = (i + 1) % T.n;
          assert.ok(Math.abs(Math.hypot(T.x[i] - T.x[j], T.z[i] - T.z[j]) - T.step) < 0.1, `${name}: gap at ${i}`);
          assert.ok(sd(T.table, T.x[i], T.z[i]) < -T.W / 2, `${name}: off the edge at ${i}`);
          for (let k = i + 24; k < T.n && k - i <= T.n - 24; k += 3)
            assert.ok(Math.hypot(T.x[i] - T.x[k], T.z[i] - T.z[k]) > T.W + 5, `${name}: ${i} meets ${k}`);
        }
        // Somewhere safe to start and to be put back on the track.
        assert.ok(!T.unsafe[0], `${name}: unsafe start`);
        for (const o of [...T.ramps, ...T.solids, ...T.loose, ...T.props])
          assert.ok(Number.isFinite(o.x + o.z + o.a), `${name}: something has no position`);
      }
    assert.equal(print(generate(w, 'SAME', 14)), print(generate(w, 'SAME', 14)));
    assert.notEqual(print(generate(w, 'SAME', 14)), print(generate(w, 'OTHER', 14)));
  });

// World rankings compare times on these exact tracks. If this fails because you meant to change a track, change that
// cup in play/cups.js and leaderboard/src/cups.js (a new par is enough), so its rankings start afresh. Then paste in
// the new values from the failure.
test('Grand Prix tracks have not changed since their rankings began', () => {
  const now = Object.fromEntries(
    Object.keys(CUPS).map(id => [
      id,
      `${cupVersion(id)} ${CUPS[id].map(t => print(generate(room(t.w), t.seed, t.size)).slice(0, 6)).join(' ')}`,
    ]),
  );
  assert.deepEqual(now, {
    breakfast: '1dslhmm ddabd9 3da18a 172d6e 576ff1',
    desk: '1u3fgdv 734744 b6aa18 92e810 330aca',
    pool: '1hxqm54 60dfca 0dd050 2dda25 2f98d7',
    bath: '1xsjeo6 a35a0c 19df51 f13048 ba1b57',
    sand: 'wytozy 7ce1f2 01955e c4d224 2e64a8',
    garden: '1bztny0 020d53 1f1690 a63a6a 5a3d4f',
    bench: '81rk1i 94583a ac4a67 fd4cea b4829b',
    carpet: 'ludgsx ad2e5f 6c001b 2b69df 4631be',
    sink: '57nt1t cddba5 51ebae 474d94 e5541e',
    pond: 'yrjrg2 6002a0 f99b9c 255245 f9e6fa',
    house: 'm04v3y 6231ed 42b7f4 91e852 fb2cf7 6f3ae0 bd04cd b1884b 349dd6 c30a14 abef54 0ea28b',
  });
});

for (const id of Object.keys(CUPS))
  test(`${id}: computer drivers finish every Grand Prix race near its target time`, () => {
    for (const t of CUPS[id]) {
      const w = room(t.w),
        cast = [0.46, 0.6, 0.75, 0.9].map(skill => ({ skill })),
        race = new Sim.Race(generate(w, t.seed, t.size), w.vehicle, cast, { laps: t.laps, band: 0.8 });
      while (race.clock < t.par * 1.25 && !race.cars.some(c => c.time)) race.step(1 / 120, []);
      assert.ok(
        race.cars.some(c => c.time) && race.clock > t.par * 0.75,
        `${t.w} ${t.seed}: ${race.clock.toFixed(1)}s, target ${t.par}s`,
      );
    }
  });
