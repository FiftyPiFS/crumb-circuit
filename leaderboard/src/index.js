// Crumb Circuit world rankings: a small JSON API over D1.
import { CUPS, cupVersion } from './cups.js';
import { DRIVERS, cleanName, scoreRun } from './rules.js';
import { sign, open, hash } from './token.js';

const ALREADY = 'That Grand Prix has already been sent to the rankings.';
const KEEP = 30 * 86400e3; // a Grand Prix can be finished up to 30 days after it starts
const VERSION = Object.fromEntries(Object.keys(CUPS).map(id => [id, cupVersion(id)]));
class Problem extends Error {
  constructor(status, code, message) {
    super(message);
    Object.assign(this, { status, code });
  }
}

function cors(req, env) {
  const allowed = (env.ALLOWED_ORIGINS || '*').split(',').map(s => s.trim().replace(/\/$/, '')),
    origin = req.headers.get('Origin');
  const h = { Vary: 'Origin' };
  if (allowed.includes('*')) h['Access-Control-Allow-Origin'] = '*';
  else if (origin && allowed.includes(origin)) h['Access-Control-Allow-Origin'] = origin;
  return h;
}
const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-store',
      ...headers,
    },
  });
async function body(req) {
  const text = await req.text();
  if (text.length > 8192) throw new Problem(413, 'too_big', 'That request is too large.');
  try {
    const v = JSON.parse(text);
    if (v && typeof v === 'object' && !Array.isArray(v)) return v;
  } catch {}
  throw new Problem(400, 'bad_json', 'Send a JSON object.');
}
const playerOf = async id => {
  if (typeof id !== 'string' || !/^[A-Za-z0-9-]{20,64}$/.test(id))
    throw new Problem(400, 'bad_player', 'The player id is missing or malformed.');
  return hash(id);
};
const knownCup = id => {
  if (typeof id !== 'string' || !Object.hasOwn(CUPS, id))
    throw new Problem(404, 'no_cup', 'There is no such Grand Prix.');
  return id;
};
const row = (r, i) => ({
  rank: i + 1,
  name: r.name,
  driver: r.driver,
  score: r.score,
  points: r.points,
  time: r.time_cs / 100,
  medal: r.medal,
});
const SELECT =
  'SELECT name, driver, score, points, time_cs, medal FROM scores WHERE cup = ?1 AND version = ?2 ORDER BY score DESC, time_cs, created_at LIMIT ?3';

const routes = {
  // The leader of every Grand Prix, for the homepage.
  async 'GET /v1/cups'(req, env) {
    const ids = Object.keys(CUPS),
      out = await env.DB.batch(
        ids.flatMap(id => [
          env.DB.prepare(SELECT).bind(id, VERSION[id], 1),
          env.DB.prepare('SELECT COUNT(*) AS n FROM scores WHERE cup = ?1 AND version = ?2').bind(id, VERSION[id]),
        ]),
      );
    return json(
      {
        cups: ids.map((id, i) => ({
          cup: id,
          entries: out[i * 2 + 1].results[0].n,
          best: out[i * 2].results[0] ? row(out[i * 2].results[0], 0) : null,
        })),
      },
      200,
      { 'Cache-Control': 'public, max-age=30' },
    );
  },
  async 'GET /v1/cups/:id'(req, env, id) {
    knownCup(id);
    const n = Math.min(100, Math.max(1, parseInt(new URL(req.url).searchParams.get('limit')) || 10));
    const { results } = await env.DB.prepare(SELECT).bind(id, VERSION[id], n).all();
    return json({ cup: id, version: VERSION[id], scores: results.map(row) }, 200, {
      'Cache-Control': 'public, max-age=5',
    });
  },
  // Call when a Grand Prix begins. The receipt proves when it started.
  async 'POST /v1/runs'(req, env) {
    const b = await body(req),
      cup = knownCup(b.cup);
    if (!DRIVERS.includes(b.driver)) throw new Problem(400, 'bad_driver', 'There is no such driver.');
    if (b.version !== VERSION[cup])
      throw new Problem(409, 'old_tracks', 'The game and the rankings have different tracks. Reload the game.');
    return json(
      {
        token: await sign(
          { r: crypto.randomUUID(), c: cup, v: VERSION[cup], d: b.driver, t: Date.now() },
          env.SIGNING_KEY,
        ),
      },
      201,
    );
  },
  // Call when it ends, if the player asks to be ranked.
  async 'POST /v1/scores'(req, env) {
    const b = await body(req),
      run = await open(b.token, env.SIGNING_KEY),
      now = Date.now();
    if (!run) throw new Problem(401, 'bad_token', 'That Grand Prix wasn’t started here.');
    if (now - run.t > KEEP) throw new Problem(410, 'expired', 'That Grand Prix was started too long ago.');
    if (run.v !== VERSION[run.c])
      throw new Problem(409, 'old_tracks', 'The tracks have changed since that Grand Prix started.');
    const player = await playerOf(b.player),
      name = cleanName(b.name);
    if (!name)
      throw new Problem(422, 'bad_name', 'Please choose another name: up to 12 letters or numbers, and keep it clean.');
    let s;
    try {
      s = scoreRun(run.c, run.d, b.results);
    } catch (e) {
      if (typeof e !== 'string') throw e;
      throw new Problem(422, 'bad_results', `Those results don’t add up: ${e}.`);
    }
    if (now - run.t < s.time * 950)
      throw new Problem(422, 'too_fast', 'Those races finished before they could have been run.');
    const key = name.toLocaleLowerCase('en'),
      cs = Math.round(s.time * 100);
    // Receipts are kept apart from scores, because a better score replaces the row that held the old one.
    const claim = await hash(`${run.r}:${player}:${key}`);
    let improved = false;
    try {
      const upsert = env.DB.prepare(
        `INSERT INTO scores (cup, version, player, name, name_key, driver, score, points, time_cs, medal, run, created_at) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12)
        ON CONFLICT (cup, version, player, name_key) DO UPDATE SET name = excluded.name, driver = excluded.driver, score = excluded.score, points = excluded.points, time_cs = excluded.time_cs, medal = excluded.medal, run = excluded.run, created_at = excluded.created_at
        WHERE excluded.score > scores.score OR (excluded.score = scores.score AND excluded.time_cs < scores.time_cs)`,
      )
        .bind(run.c, run.v, player, name, key, run.d, s.score, s.points, cs, s.medal, run.r, now);
      // one transaction: if the receipt has been used, the score isn't written either
      const [, saved] = await env.DB.batch([
        env.DB.prepare('INSERT INTO used_runs (run, claim, used_at) VALUES (?1, ?2, ?3)').bind(run.r, claim, now),
        upsert,
      ]);
      improved = saved.meta.changes > 0;
    } catch (e) {
      if (!/UNIQUE/.test(e.message)) throw e;
      // the same player sending the same result again, after a lost reply, just gets their standing
      const used = await env.DB.prepare('SELECT claim FROM used_runs WHERE run = ?1').bind(run.r).first();
      if (used?.claim !== claim) throw new Problem(409, 'already_ranked', ALREADY);
    }
    const best = await env.DB.prepare(
      'SELECT score, time_cs, created_at FROM scores WHERE cup = ?1 AND version = ?2 AND player = ?3 AND name_key = ?4',
    )
      .bind(run.c, run.v, player, key)
      .first();
    if (!best) throw new Problem(409, 'already_ranked', ALREADY); // sent before, then removed
    const ahead = await env.DB.prepare(
      'SELECT COUNT(*) AS n FROM scores WHERE cup = ?1 AND version = ?2 AND (score > ?3 OR (score = ?3 AND (time_cs < ?4 OR (time_cs = ?4 AND created_at < ?5))))',
    )
      .bind(run.c, run.v, best.score, best.time_cs, best.created_at)
      .first();
    return json({ rank: ahead.n + 1, score: s.score, best: best.score, improved }, 201);
  },
  // Players can take everything of theirs down.
  async 'DELETE /v1/me'(req, env) {
    const player = await playerOf((await body(req)).player),
      r = await env.DB.prepare('DELETE FROM scores WHERE player = ?1').bind(player).run();
    return json({ removed: r.meta.changes });
  },
  // For whoever runs the site: remove every entry under a name. Needs the ADMIN_KEY secret.
  async 'DELETE /v1/names/:id'(req, env, name) {
    const given = req.headers.get('Authorization') || '';
    if (!env.ADMIN_KEY || (await hash(given)) !== (await hash(`Bearer ${env.ADMIN_KEY}`)))
      throw new Problem(403, 'forbidden', 'That needs the admin key.');
    const r = await env.DB.prepare('DELETE FROM scores WHERE name_key = ?1')
      .bind(name.normalize('NFKC').toLocaleLowerCase('en'))
      .run();
    return json({ removed: r.meta.changes });
  },
};

export default {
  async fetch(req, env) {
    const h = cors(req, env);
    let res;
    try {
      if (req.method === 'OPTIONS')
        return new Response(null, {
          status: 204,
          headers: {
            ...h,
            'Access-Control-Allow-Methods': 'GET, POST, DELETE',
            'Access-Control-Allow-Headers': 'Content-Type',
            'Access-Control-Max-Age': '86400',
          },
        });
      const path = new URL(req.url).pathname.replace(/\/$/, ''),
        m = path.match(/^\/v1\/(cups|names)\/([^/]+)$/);
      let arg;
      try {
        arg = m && decodeURIComponent(m[2]);
      } catch {
        throw new Problem(400, 'bad_path', 'That address is malformed.');
      }
      const route = routes[`${req.method} ${m ? `/v1/${m[1]}/:id` : path || '/'}`];
      if (!path) res = json({ name: 'Crumb Circuit world rankings', ok: true });
      else if (!route) throw new Problem(404, 'not_found', 'There is nothing here.');
      else {
        if (req.method !== 'GET') {
          if (!env.SIGNING_KEY) throw new Problem(500, 'no_key', 'SIGNING_KEY has not been set.');
          if (env.WRITES && !(await env.WRITES.limit({ key: req.headers.get('CF-Connecting-IP') || 'local' })).success)
            throw new Problem(429, 'slow_down', 'Too many requests. Try again in a minute.');
        }
        res = await route(req, env, arg);
      }
    } catch (e) {
      if (!(e instanceof Problem)) console.error(e);
      const p = e instanceof Problem ? e : new Problem(500, 'broken', 'Something went wrong here.');
      res = json({ error: p.code, message: p.message }, p.status);
    }
    for (const [k, v] of Object.entries(h)) res.headers.set(k, v);
    return res;
  },
};
