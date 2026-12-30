import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { CUPS, cupVersion } from '../src/cups.js';
import { sign } from '../src/token.js';
import { cleanName, scoreRun } from '../src/rules.js';
const PORT = 8799,
  U = `http://localhost:${PORT}`,
  dir = '.wrangler/test',
  bin = 'node_modules/wrangler/bin/wrangler.js',
  cfg = ['--config', 'wrangler.test.jsonc', '--persist-to', dir];
let dev;
const call = async (method, path, data, headers = {}) => {
  const r = await fetch(U + path, {
    method,
    headers: { 'Content-Type': 'application/json', Origin: 'https://game.example', ...headers },
    body: data && JSON.stringify(data),
  });
  return { s: r.status, h: r.headers, b: r.status === 204 ? null : await r.json() };
};
const P = 'player-aaaaaaaaaaaaaaaaaaaa',
  Q = 'player-bbbbbbbbbbbbbbbbbbbb',
  win = ['dot', 'baz', 'nan', 'pip'],
  lose = ['baz', 'nan', 'pip', 'dot'];
const results = (cup, order = win, k = 1) => CUPS[cup].map(t => ({ order, time: +(t.par * k).toFixed(2) }));
const token = (cup, ago = 3600e3, more = {}) =>
  sign({ r: crypto.randomUUID(), c: cup, v: cupVersion(cup), d: 'dot', t: Date.now() - ago, ...more }, 'test-only');
const send = async (cup, o = {}) =>
  call('POST', '/v1/scores', {
    token: o.token ?? (await token(cup)),
    player: o.player ?? P,
    name: o.name ?? 'Dot',
    results: o.results ?? results(cup),
  });
before(
  async () => {
    rmSync(dir, { recursive: true, force: true });
    execFileSync('node', [bin, 'd1', 'migrations', 'apply', 'DB', '--local', ...cfg], {
      stdio: 'pipe',
      env: { ...process.env, CI: '1' },
    });
    dev = spawn('node', [bin, 'dev', '--port', PORT, ...cfg], { stdio: 'pipe' });
    for (let i = 0; i < 80; i++) {
      try {
        if ((await fetch(U)).ok) return;
      } catch {}
      await new Promise(r => setTimeout(r, 500));
    }
    throw Error('wrangler dev did not start');
  },
  { timeout: 60000 },
);
after(() => dev?.kill());

test('a real run is scored by the server and ranked', async () => {
  const s = await call('POST', '/v1/runs', { cup: 'bath', driver: 'dot', version: cupVersion('bath') });
  assert.equal(s.s, 201);
  assert.ok(s.b.token);
  const r = await send('bath');
  assert.equal(r.s, 201);
  assert.deepEqual([r.b.rank, r.b.score], [1, 4000]);
  await send('bath', { player: Q, name: 'Zoë', results: results('bath', win, 0.9) });
  const b = (await call('GET', '/v1/cups/bath')).b.scores;
  assert.deepEqual(
    b.map(x => x.name),
    ['Zoë', 'Dot'],
  );
  assert.equal(b[0].medal, 3);
  assert.ok(b[0].score > 4000);
});
test('only a better result replaces your own', async () => {
  await send('desk', { results: results('desk', win, 0.95) });
  const w = await send('desk', { results: results('desk', lose) });
  assert.equal(w.b.improved, false);
  assert.ok(w.b.best > w.b.score);
  assert.equal((await call('GET', '/v1/cups/desk')).b.scores.length, 1);
  const two = await send('desk', { name: 'Baz' });
  assert.equal(two.b.rank, 2);
});
test('cheats are turned away', async () => {
  const t = await token('pool');
  assert.equal((await send('pool', { token: t })).s, 201);
  assert.equal((await send('pool', { token: t, player: Q, name: 'Again' })).b.error, 'already_ranked');
  assert.equal((await send('pool', { token: await token('pool', 5000) })).b.error, 'too_fast');
  assert.equal((await send('pool', { token: t.slice(0, -4) + 'AAAA' })).b.error, 'bad_token');
  assert.equal((await send('pool', { token: await token('pool', 40 * 86400e3) })).b.error, 'expired');
  assert.equal((await send('pool', { token: await token('pool', 3600e3, { v: 'old' }) })).b.error, 'old_tracks');
  for (const bad of [
    results('pool', win, 0.5),
    results('pool').slice(1),
    results('pool', ['dot', 'dot', 'nan', 'pip']),
    results('pool', ['baz', 'nan', 'pip', 'gus']),
    results('pool').map(r => ({ ...r, time: 'NaN' })),
    'x',
    7,
    [{}],
  ])
    assert.equal((await send('pool', { results: bad })).b.error, 'bad_results', JSON.stringify(bad)?.slice(0, 60));
});
test('a receipt stays used after a better score replaces its row', async () => {
  const a = await token('garden');
  assert.equal((await send('garden', { token: a })).s, 201);
  assert.equal((await send('garden', { results: results('garden', win, 0.9) })).b.improved, true);
  assert.equal((await send('garden', { token: a, name: 'Other' })).b.error, 'already_ranked');
  assert.equal((await call('GET', '/v1/cups/garden')).b.scores.length, 1);
});
test('sending the same result twice is harmless, until it has been removed', async () => {
  const R = 'player-cccccccccccccccccccc',
    a = await token('bench'),
    first = await send('bench', { token: a, player: R }),
    again = await send('bench', { token: a, player: R, results: results('bench', win, 0.8) });
  assert.equal(first.b.improved, true);
  assert.deepEqual([again.s, again.b.improved, again.b.best], [201, false, first.b.best]);
  await call('DELETE', '/v1/me', { player: R });
  assert.equal((await send('bench', { token: a, player: R })).b.error, 'already_ranked');
});
test('names are checked', () => {
  for (const ok of ['Dot', 'Mary-Jane', 'O’Neil', 'José 7', '日本']) assert.equal(cleanName(ok), ok);
  for (const no of ['', '   ', '...', 'a'.repeat(13), '<b>hi</b>', 'fuck', 'f.u.c.k', 'sh1t', null, 5])
    assert.equal(cleanName(no), null, String(no));
});
test('ties go to the player, and medals follow the points', () => {
  assert.equal(scoreRun('bath', 'dot', results('bath', lose)).medal, 0);
  const mix = results('bath').map((r, i) => ({ ...r, order: i % 2 ? ['baz', 'dot', 'nan', 'pip'] : win }));
  assert.equal(scoreRun('bath', 'dot', mix).medal, 3);
});
test('players can remove their scores, and the owner can remove a name', async () => {
  await send('sand', { player: Q, name: 'Gone' });
  assert.ok((await call('DELETE', '/v1/me', { player: Q })).b.removed >= 1);
  assert.equal((await call('GET', '/v1/cups/sand')).b.scores.length, 0);
  await send('sand', { name: 'Rudeish' });
  assert.equal((await call('DELETE', '/v1/names/Rudeish')).s, 403);
  assert.equal((await call('DELETE', '/v1/names/rudeISH', null, { Authorization: 'Bearer test-admin' })).b.removed, 1);
});
test('the homepage summary, CORS and errors', async () => {
  const a = await call('GET', '/v1/cups');
  assert.equal(a.b.cups.length, Object.keys(CUPS).length);
  assert.equal(a.h.get('access-control-allow-origin'), 'https://game.example');
  const evil = await call('GET', '/v1/cups', null, { Origin: 'https://evil.example' });
  assert.equal(evil.h.get('access-control-allow-origin'), null);
  assert.equal((await call('OPTIONS', '/v1/scores')).s, 204);
  assert.equal((await call('GET', '/v1/cups/nope')).s, 404);
  assert.equal((await call('GET', '/v1/cups/constructor')).s, 404);
  assert.equal((await call('GET', '/v1/cups/%E0')).s, 400);
  assert.equal((await fetch(U + '/v1/scores', { method: 'POST', body: '{' })).status, 400);
  assert.equal((await fetch(U + '/v1/scores', { method: 'POST', body: 'x'.repeat(9000) })).status, 413);
});
