// Files that hold the same thing twice. These fail when only one copy was changed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { build } from '../tools/make-rooms.mjs';
const text = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('the game and the leaderboard have the same Grand Prix tracks', () => {
  assert.ok(
    text('play/cups.js') === text('leaderboard/src/cups.js'),
    'Copy play/cups.js to leaderboard/src/cups.js, then deploy the leaderboard.',
  );
});
test('the homepage has the latest rooms', async () => {
  assert.ok(text('rooms.js') === (await build()), 'Run `node tools/make-rooms.mjs`.');
});
test('the game and the leaderboard have the same drivers', () => {
  const game = text('play/game.js').match(/const DRIVERS = \[([^]*?)\n\];/)[1],
    server = text('leaderboard/src/rules.js').match(/const DRIVERS = \[([^]*?)\];/)[1];
  assert.deepEqual(
    [...server.matchAll(/'(\w+)'/g)].map(m => m[1]),
    [...game.matchAll(/\bid: '(\w+)'/g)].map(m => m[1]),
  );
});
