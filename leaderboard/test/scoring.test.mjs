import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CUPS } from '../src/cups.js';
import { scoreRun } from '../src/rules.js';
import { gpRace, gpResult } from '../../play/rules.js';

test('the server gives the same score as the game', () => {
  const field = ['dot', 'baz', 'nan', 'pip'];
  for (const id of Object.keys(CUPS))
    for (let n = 0; n < 50; n++) {
      const run = { id, me: 'dot', rivals: field.slice(1), race: 0, pts: {}, time: 0, bonus: 0, log: [] };
      CUPS[id].forEach((t, i) => {
        const place = (n * 7 + i * (n + 3)) % 4,
          order = [...field.slice(1 + (n % 3)), ...field.slice(1, 1 + (n % 3))],
          time = t.par * (0.75 + ((n * 13 + i * 29) % 50) / 100) + n / 777;
        order.splice(place, 0, 'dot');
        gpRace(
          run,
          order.map(d => ({ id: d, human: d === 'dot' ? 1 : 0, time })),
        );
      });
      const { medal, score } = gpResult(run),
        time = Math.round(run.time * 100) / 100;
      assert.deepEqual(scoreRun(id, 'dot', run.log), { points: run.pts.dot, score, time, medal }, `${id} ${n}`);
    }
});
