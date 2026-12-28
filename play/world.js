// Talks to the world rankings Worker. The game never depends on it: with no address or no connection, scores stay local.
import { SCORES_URL } from './config.js';
import { cupVersion } from './cups.js';
export const on = !!SCORES_URL;
const base = SCORES_URL.replace(/\/$/, '');
async function call(method, path, data) {
  let r;
  try {
    r = await fetch(base + path, {
      method,
      headers: data ? { 'Content-Type': 'application/json' } : {},
      body: data && JSON.stringify(data),
      signal: AbortSignal.timeout(9000),
    });
  } catch {
    throw Error('Couldn’t reach the world rankings.');
  }
  const b = await r.json().catch(() => ({}));
  if (!r.ok) throw Error(b.message || 'The world rankings had a problem.');
  return b;
}
// A random id kept in this browser. It lets someone improve or remove their own scores without an account.
export function player(make) {
  let id = null;
  try {
    id = localStorage.getItem('crumb:player');
    if (!id && make) {
      id =
        crypto.randomUUID?.() ||
        Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
      localStorage.setItem('crumb:player', id);
    }
  } catch {}
  return id;
}
export const start = (cup, driver) =>
  call('POST', '/v1/runs', { cup, driver, version: cupVersion(cup) }).then(r => r.token);
export const top = cup =>
  call('GET', `/v1/cups/${cup}?limit=10`).then(r =>
    r.scores.map(s => ({ n: s.name, d: s.driver, s: s.score, p: s.points, t: s.time, m: s.medal })),
  );
export const submit = (token, name, results) => {
  const id = player(true);
  return id
    ? call('POST', '/v1/scores', { token, name, results, player: id })
    : Promise.reject(Error('This browser won’t let the game save anything, so it can’t join the world rankings.'));
};
export const forget = () => call('DELETE', '/v1/me', { player: player() });
