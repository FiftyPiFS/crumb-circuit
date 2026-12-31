// Grand Prix: fixed tracks, so every result can be ranked against every other.
import { worldById } from './worlds.js';
import { CUPS, POINTS as PTS } from './cups.js';
import { career, gpRace, gpResult, standings } from './rules.js';
import { sfx } from './audio.js';
import { $, driver, DRIVERS, esc, face, fmt, G, S, store, trackFor, trackName } from './game.js';
import { drawMap } from './map.js';
import { back, on, sheet } from './ui.js';
import { home, result, rows } from './menus.js';
import { begin } from './race.js';
import * as world from './world.js';
import * as snd from './audio.js';
const { rng, clamp } = TrackGen,
  { VEHICLES } = Sim;

const GPIDS = Object.keys(CUPS),
  cupName = id => (id === 'house' ? 'Full House Grand Prix' : `${worldById(id).name} Grand Prix`);
const MEDAL = ['', 'Bronze', 'Silver', 'Gold'],
  MC = ['#eadfdc', '#c77b3b', '#b9c0cb', '#f5b400'];
const cup = m =>
  `<svg viewBox="0 0 40 44" aria-hidden="true"><path d="M9 4h22v12a11 11 0 0 1-22 0z" fill="${MC[m]}"/><path d="M9 8H3q0 11 9 12M31 8h6q0 11-9 12" fill="none" stroke="${MC[m]}" stroke-width="4"/><path d="M17 26h6v7h-6zM11 33h18v7H11z" fill="${MC[m]}"/>${m ? '<path d="M14 7h4v10q-4-1-4-6z" fill="#fff" opacity=".6"/>' : ''}</svg>`;
const gpData = () => Object.assign({ medals: {}, boards: {} }, store.get('gp', {}));
const board = (list, mark) =>
  list?.length
    ? `<ol class="board">${list.map((r, i) => `<li class="${i === mark ? 'me' : ''}"><span class="big">${i + 1}</span>${cup(r.m)}<b>${esc(r.n)}</b><span>${r.s.toLocaleString('en-GB')}</span><small>${driver(r.d)?.name || ''}, ${r.p} pts, ${fmt(r.t)}</small></li>`).join('')}</ol>`
    : '<div>No results yet.</div>';
// Fills a panel with the world's top ten, if the site has a rankings address.
const worldPanel =
  '<div class="panel"><h3>World rankings</h3><div id="wb" aria-live="polite">Fetching the latest…</div></div>';
async function showWorld(id, mark) {
  const el = $('wb');
  if (!el) return;
  let html;
  try {
    const list = await world.top(id);
    html = list.length ? board(list, mark) : '<div>No results yet.</div>';
  } catch (e) {
    html = `<div>${esc(e.message)} Your scores are still saved on this device.</div>`;
  }
  if (el.isConnected) el.innerHTML = html;
}
export function gpHome() {
  const run = store.get('gprun2');
  if (run && CUPS[run.id]) return gpCard(run);
  const d = gpData(),
    c = career(d.medals);
  const tile = id => {
    const w = worldById(id),
      b = d.boards[id]?.[0];
    return `<button data-g="${id}" class="${id === 'house' ? 'full' : ''}" style="--c:${w.ui}">${cup(d.medals[id] || 0)}<span><b>${id === 'house' ? 'Full House' : w.name}</b><small>${CUPS[id].length} races. ${b ? `Best ${b.s.toLocaleString('en-GB')} by ${esc(b.n)}` : 'No results yet'}</small></span></button>`;
  };
  sheet(
    `<div class="top"><h2>Grand Prix</h2>${back}</div><div class="panel"><div><h3>Your rank: ${c.name}</h3>${c.next ? `${c.next[0] - c.p} more ${c.next[0] - c.p === 1 ? 'point' : 'points'} to reach ${c.next[1]}.` : 'This is the top rank.'} Gold is worth 3, silver 2 and bronze 1, and the Full House counts double.</div><div class="cups">${GPIDS.map(tile).join('')}</div></div>${world.on && store.get('ranked') ? '<button class="ghosty" id="forget">Remove my scores from the world rankings</button><div id="fmsg" aria-live="polite"></div>' : ''}`,
  );
  let sure = false;
  on('forget', async () => {
    const b = $('forget');
    if (!sure) {
      sure = true;
      b.textContent = 'Press again to remove them all for good';
      return;
    }
    b.disabled = true;
    try {
      const r = await world.forget();
      store.set('ranked', null);
      $('fmsg').textContent = `Done. ${r.removed} ${r.removed === 1 ? 'score' : 'scores'} removed.`;
      b.remove();
    } catch (e) {
      b.disabled = false;
      $('fmsg').textContent = e.message;
    }
  });
  on('bk', home);
  $('sheetIn')
    .querySelectorAll('[data-g]')
    .forEach(
      b =>
        (b.onclick = () => {
          snd.wake();
          sfx.ui();
          gpCup(b.dataset.g);
        }),
    );
}
export function gpCup(id) {
  const d = gpData(),
    T = CUPS[id];
  sheet(`<div class="top"><h2>${cupName(id)}</h2>${back}</div><div class="panel"><div>${id === 'house' ? 'One race in every room, then a last track that crosses several rooms. Your vehicle changes in each one.' : 'Four races, from a short first track to a long last one.'} Places score 10, 6, 3 and 1. Beating the target time adds a bonus.</div><div class="maps">${T.map((t, i) => `<figure><canvas width="220" height="165" data-m="${i}"></canvas><figcaption><b>${esc(trackName(worldById(t.w), t.seed))}</b>${t.laps} laps, target ${fmt(t.par)}</figcaption></figure>`).join('')}</div></div>
  <button class="go" id="start">Start</button><div class="panel"><div class="drv">${DRIVERS.map(x => `<button data-d="${x.id}" aria-pressed="${x.id === S.driver}">${face(x, 1)}${x.name}</button>`).join('')}</div></div>${world.on ? worldPanel : ''}<div class="panel"><h3>Rankings on this device</h3>${board(d.boards[id])}</div>`);
  if (world.on) showWorld(id);
  let i = 0;
  const draw = () => {
    const c = $('sheetIn').querySelector(`[data-m="${i}"]`);
    if (!c) return;
    const t = T[i++],
      w = worldById(t.w);
    drawMap(c, trackFor(w, t.seed, t.size), w);
    setTimeout(draw, 10);
  };
  draw();
  on('bk', gpHome);
  $('sheetIn')
    .querySelectorAll('[data-d]')
    .forEach(
      b =>
        (b.onclick = () => {
          sfx.ui();
          S.driver = b.dataset.d;
          store.set('setup', S);
          const y = $('sheet').scrollTop;
          gpCup(id);
          $('sheet').scrollTop = y;
        }),
    );
  on('start', () => {
    const rest = rng('rivals' + id)
        .shuffle(DRIVERS.filter(x => x.id !== S.driver).map(x => x.id))
        .slice(0, 3),
      run = { id, me: S.driver, rivals: rest, race: 0, pts: {}, time: 0, bonus: 0, log: [], at: Date.now() };
    store.set('gprun2', run);
    gpCard(run);
    if (world.on)
      world
        .start(id, run.me)
        .then(t => {
          run.token = t;
          if (store.get('gprun2')?.at === run.at) store.set('gprun2', { ...store.get('gprun2'), token: t });
        })
        .catch(() => {});
  });
}
const table = run =>
  `<ul class="stand">${standings(run)
    .map(
      ([id, p], i) =>
        `<li class="${id === run.me ? 'me' : ''}"><span class="big">${i + 1}</span>${face(driver(id), 1)}<span>${driver(id).name}</span><span>${p} pts</span></li>`,
    )
    .join('')}</ul>`;
export function gpCard(run) {
  const all = CUPS[run.id],
    t = all[run.race],
    w = worldById(t.w),
    T = trackFor(w, t.seed, t.size),
    last = run.race === all.length - 1;
  sheet(
    `<div class="top"><h2>${last ? 'The final race' : `Race ${run.race + 1} of ${all.length}`}</h2>${back}</div><div>${cupName(run.id)}</div><div class="panel prev"><canvas id="pv" width="480" height="360"></canvas><div class="lab"><span class="big">${esc(trackName(w, t.seed))}</span><span>${w.name}, ${t.laps} laps.<br>${w.rooms ? 'Your vehicle changes in each room.' : VEHICLES[w.vehicle].name + '.'}<br>Target ${fmt(t.par)}</span></div></div><button class="go" id="start">Race</button><div class="panel">${table(run)}</div><button class="ghosty" id="quit">Abandon this Grand Prix</button>`,
  );
  drawMap($('pv'), T, w);
  on('bk', home);
  on('quit', () => {
    store.set('gprun2', null);
    gpHome();
  });
  on('start', () => {
    const f = run.race / Math.max(1, all.length - 1),
      base = 0.46 + f * 0.34;
    begin({
      mode: 'gp',
      world: w,
      seed: t.seed,
      size: t.size,
      laps: t.laps,
      band: 0.8,
      gp: run,
      cast: [
        { ...driver(run.me), human: 1 },
        ...run.rivals.map((id, i) => ({ ...driver(id), skill: clamp(base + (1 - i) * 0.13, 0.1, 1) })),
      ],
    });
  });
}
export function gpDone(order) {
  const run = G.cfg.gp,
    all = CUPS[run.id],
    t = all[run.race],
    { place, me, bonus } = gpRace(run, order);
  if (run.race < all.length) {
    store.set('gprun2', run);
    result(
      ['You won!', 'Second place', 'Third place', 'Fourth place'][place],
      `${PTS[place]} ${PTS[place] === 1 ? 'point' : 'points'}. ${bonus ? `${(t.par - me.time).toFixed(1)}s under the target: ${bonus} bonus.` : `The target was ${fmt(t.par)}.`}`,
      rows(order),
      'Next race',
      () => gpCard(run),
    );
    return;
  }
  store.set('gprun2', null);
  const { medal: m, score: s0 } = gpResult(run),
    d = gpData(),
    before = career(d.medals).name;
  d.medals[run.id] = Math.max(d.medals[run.id] || 0, m);
  const row = { n: store.get('name', driver(run.me).name), d: run.me, s: s0, p: run.pts[run.me], t: run.time, m },
    B = (d.boards[run.id] ||= []);
  B.push(row);
  B.sort((a, b) => b.s - a.s || a.t - b.t);
  B.length = Math.min(10, B.length);
  const at = B.indexOf(row);
  store.set('gp', d);
  const now = career(d.medals);
  m ? sfx.win() : sfx.lose();
  snd.stopEngines();
  $('hud').hidden = $('pad').hidden = true;
  const save = $n => {
    row.n = ($n.value.trim() || driver(run.me).name).slice(0, 12);
    store.set('name', row.n);
    store.set('gp', d);
    $('bd').innerHTML = board(B, at);
  };
  sheet(
    `<div class="trophy">${cup(m)}</div><h2>${m ? MEDAL[m] + ' medal' : 'Fourth place'}</h2><div>${cupName(run.id)}. You scored ${s0.toLocaleString('en-GB')}: ${row.p} race points at 100 each${run.bonus ? `, plus ${run.bonus} for speed` : ''}.${now.name !== before ? ` <b>Your rank is now ${now.name}.</b>` : ''}</div><div class="panel">${table(run)}</div><div class="panel"><h3>${at >= 0 ? `You’re number ${at + 1} on this device` : 'Rankings on this device'}</h3>${at >= 0 ? '<label class="lab">Name for the board<input id="gpn" class="txt" maxlength="12" autocomplete="off"></label>' : ''}<div id="bd">${board(B, at)}</div></div>${world.on ? `<div class="panel"><h3>World rankings</h3>${run.token && run.log.length === all.length ? `<div>This sends your name, driver, places and times. Use a nickname, not your full name.</div>${at >= 0 ? '' : '<label class="lab">Name<input id="gpw" class="txt" maxlength="12" autocomplete="off"></label>'}<button id="send">Add my score</button>` : '<div>This Grand Prix began without a connection, so it only counts on this device.</div>'}<div id="wmsg" aria-live="polite"></div><div id="wb"></div></div>` : ''}<button class="go" id="nx">${m === 3 ? 'Pick another Grand Prix' : 'Try again'}</button><button class="ghosty" id="bk">Main menu</button>`,
  );
  if (at >= 0) {
    $('gpn').value = row.n;
    $('gpn').oninput = e => save(e.target);
  }
  if ($('gpw')) $('gpw').value = row.n;
  on('send', async () => {
    const b = $('send'),
      msg = $('wmsg'),
      n = ($('gpw') || $('gpn')).value.trim() || driver(run.me).name;
    b.disabled = true;
    msg.textContent = 'Sending…';
    try {
      const r = await world.submit(run.token, n, run.log);
      store.set('ranked', 1);
      store.set('name', n);
      if (!b.isConnected) return;
      b.remove();
      msg.innerHTML = `<b>${r.improved ? `You’re number ${r.rank.toLocaleString('en-GB')} in the world.` : `Your best is still ${r.best.toLocaleString('en-GB')}, number ${r.rank.toLocaleString('en-GB')} in the world.`}</b>`;
      showWorld(run.id, r.improved && r.rank <= 10 ? r.rank - 1 : -1);
    } catch (e) {
      b.disabled = false;
      msg.textContent = e.message;
    }
  });
  on('nx', () => (m === 3 ? gpHome() : gpCup(run.id)));
  on('bk', home);
}
