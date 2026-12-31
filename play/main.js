// Game shell: menus, input, rules for each mode, HUD.
import { View, WORLDS } from './view.js';
import { worldById, canvas, ALL } from './worlds.js';
import { CUPS, POINTS as PTS, bonusFor } from './cups.js';
import * as world from './world.js';
import * as snd from './audio.js';
const { generate, rng, clamp } = TrackGen,
  { Race, VEHICLES } = Sim,
  { sfx } = snd;
const $ = id => document.getElementById(id),
  esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const store = {
  get(k, d) {
    try {
      return JSON.parse(localStorage.getItem('crumb:' + k)) ?? d;
    } catch {
      return d;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem('crumb:' + k, JSON.stringify(v));
    } catch {}
  },
};
const touch = matchMedia('(pointer:coarse)').matches;

const DRIVERS = [
  { id: 'dot', name: 'Dot', color: '#e5342b', helmet: '#ffffff', skin: '#f3c39c' },
  { id: 'baz', name: 'Baz', color: '#1f6fd6', helmet: '#ffd23a', skin: '#8a5a3a' },
  { id: 'nan', name: 'Nan', color: '#f5a800', helmet: '#7a4bd1', skin: '#f6d3b6' },
  { id: 'pip', name: 'Pip', color: '#27a349', helmet: '#ff6fa8', skin: '#c98c5e' },
  { id: 'olga', name: 'Olga', color: '#ff6fa8', helmet: '#1d2a3a', skin: '#f3c39c' },
  { id: 'moss', name: 'Moss', color: '#12b5b0', helmet: '#ff7a1a', skin: '#6e4329' },
  { id: 'gus', name: 'Gus', color: '#7a4bd1', helmet: '#8de05a', skin: '#e2ab7f' },
  { id: 'fitz', name: 'Fitz', color: '#f4f4f6', helmet: '#e5342b', skin: '#f6d3b6' },
];
const face = (d, mood = 0) =>
  `<svg viewBox="0 0 64 60" aria-hidden="true"><path d="M8 58q2-13 24-13t24 13z" fill="${d.color}"/><path d="M10 32a22 23 0 0 1 44 0v8q0 9-22 9t-22-9z" fill="${d.helmet}"/><path d="M27 9.5h10v14H27z" fill="${d.color}"/><path d="M14 26h36v9q0 9-18 9t-18-9z" fill="${d.skin}"/><path d="M12 22h40v6H12z" fill="#1d1420"/><circle cx="25" cy="33" r="2.6" fill="#1d1420"/><circle cx="39" cy="33" r="2.6" fill="#1d1420"/><path d="M26 ${39 - mood}q6 ${mood * 4} 12 0" stroke="#1d1420" stroke-width="2.4" fill="none" stroke-linecap="round"/></svg>`;

const view = new View();
let race = null,
  G = null,
  paused = false,
  acc = 0,
  last = 0,
  busy = false;
const S = Object.assign(
  { mode: 'quick', world: 'breakfast', seed: 'TOAST', laps: 3, level: 1, driver: 'dot', cpus: 0, auto: 0 },
  store.get('setup', {}),
);
const O = Object.assign({ sound: true, music: true, touch: 'stick', help: true }, store.get('options', {}));
snd.opt.sound = O.sound;
snd.opt.music = O.music;
const newSeed = () =>
  Array.from({ length: 5 }, () => 'BCDFGHJKLMNPQRSTVWXZ23456789'[Math.floor(Math.random() * 28)]).join('');
const trackName = (w, seed) => {
  const R = rng('name' + w.id + seed);
  return `${R.pick(w.A)} ${R.pick(w.B)}`;
};
const lightOf = (w, seed) => rng('light' + w.id + seed).pick(['day', 'day', 'golden', 'lamp']);
const fmt = t => (t ? `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}` : '–:––');
const driver = id => DRIVERS.find(d => d.id === id);
const nth = n => ['', 'st', 'nd', 'rd'][n] || 'th';

const bestKey = (w, seed, size, laps) => `best3:${w}:${seed}:${size}:${laps}`;
// Best times used to share one key whatever the number of laps, so look there too.
const bestOf = (w, seed, size, laps) => {
  const old = store.get(`best3:${w}:${seed}:${size}`);
  return store.get(bestKey(w, seed, size, laps)) || (old?.laps === laps ? old : null);
};
function drawMap(cv, T, w, plain) {
  const g = cv.getContext('2d'),
    W = cv.width,
    H = cv.height,
    t = T.table;
  g.clearRect(0, 0, W, H);
  const hx = t.hx + t.r,
    hz = t.hz + t.r,
    k = (Math.min(W / hx, H / hz) / 2) * 0.94;
  const X = x => W / 2 + (x - t.x) * k,
    Y = z => H / 2 + (z - t.z) * k;
  if (!plain) {
    g.fillStyle = w.ui;
    g.fillRect(0, 0, W, H);
    if (w.rooms) {
      const q = W / 80;
      for (let x = 0; x < 80; x++)
        for (let y = 0; y * q < H; y++) {
          const wx = t.x + ((x + 0.5) * q - W / 2) / k,
            wz = t.z + ((y + 0.5) * q - H / 2) / k;
          if (Math.abs(wx - t.x) < hx && Math.abs(wz - t.z) < hz) {
            g.fillStyle = T.zoneAt(wx, wz).ui;
            g.fillRect(x * q, y * q, q + 1, q + 1);
          }
        }
    }
  }
  const path = () => {
    g.beginPath();
    for (let i = 0; i < T.n; i++) g.lineTo(X(T.x[i]), Y(T.z[i]));
    g.closePath();
  };
  g.lineJoin = 'round';
  path();
  g.strokeStyle = '#1d1420';
  g.lineWidth = T.W * k * (plain ? 1 : 1.1) + 5;
  g.stroke();
  path();
  g.strokeStyle = '#fff';
  g.lineWidth = Math.max(4, T.W * k * 0.8);
  g.stroke();
  if (!plain) {
    g.save();
    g.fillStyle = '#7fd4e8';
    g.globalAlpha = 0.75;
    for (const p of T.waters)
      g.fillRect(X(p.x - p.hx - p.r), Y(p.z - p.hz - p.r), (p.hx + p.r) * 2 * k, (p.hz + p.r) * 2 * k);
    g.restore();
  }
  if (!plain)
    for (const p of T.pits) {
      g.fillStyle = '#1d1420';
      g.save();
      g.translate(X(p.x), Y(p.z));
      g.rotate(p.a);
      g.fillRect(-(p.hx + p.r) * k, -(p.hz + p.r) * k, (p.hx + p.r) * 2 * k, (p.hz + p.r) * 2 * k);
      g.restore();
    }
  g.save();
  g.translate(X(T.x[0]), Y(T.z[0]));
  g.rotate(T.a[0]);
  g.fillStyle = '#d9281e';
  g.fillRect(-3, -T.W * k * 0.6, 6, T.W * k * 1.2);
  g.restore();
  return { X, Y };
}
const SIZES = [6, 12, 19],
  sizeOf = () => (S.world === 'house' ? [14, 19, 24][S.len ?? 1] : SIZES[S.len ?? 1]);
// Menus redraw on every press, so keep the last few tracks. Races build their own, because racing changes the track.
const previews = new Map();
const trackFor = (w, seed, size = sizeOf()) => {
  const key = `${w.id}:${seed}:${size}`;
  if (!previews.has(key)) {
    if (previews.size >= 12) previews.delete(previews.keys().next().value);
    previews.set(key, generate(w, seed, size));
  }
  return previews.get(key);
};

// ---------- screens ----------
function only(id) {
  for (const x of ['home', 'sheet', 'hud', 'pad']) $(x).hidden = x !== id && !(id === 'hud' && x === 'pad');
}
function sheet(html) {
  $('sheetIn').innerHTML = html;
  $('sheet').hidden = false;
  $('home').hidden = true;
  $('sheet').scrollTop = 0;
  $('sheetIn').querySelector('.go')?.focus({ preventScroll: true });
}
const on = (id, f) => {
  const e = $(id);
  if (e)
    e.onclick = ev => {
      snd.wake();
      sfx.ui();
      f(ev);
    };
};
async function home() {
  paused = false;
  snd.stopEngines();
  snd.hush(false);
  snd.music(null);
  if (!G || G.mode !== 'show') {
    const w = WORLDS[Math.floor(Math.random() * WORLDS.length)];
    await begin({ mode: 'show', world: w, seed: newSeed(), size: 9 });
  }
  $('mGP').textContent = store.get('gprun2') ? 'Continue Grand Prix' : 'Grand Prix';
  $('mChamp').textContent = store.get('champ') ? 'Continue championship' : 'Championship';
  opts();
  only('home');
  snd.music('menu');
}
function opts() {
  $('oSound').textContent = 'Sound ' + (O.sound ? 'on' : 'off');
  $('oMusic').textContent = 'Music ' + (O.music ? 'on' : 'off');
  $('oHelp').textContent = 'Steering help ' + (O.help ? 'on' : 'off');
  $('oTouch').textContent = 'Touch: ' + (O.touch === 'stick' ? 'stick' : 'buttons');
  store.set('options', O);
}
const seg = (name, items, cur) =>
  `<div class="seg" data-n="${name}">${items.map(([v, l]) => `<button data-v="${v}" aria-pressed="${String(v) === String(cur)}">${l}</button>`).join('')}</div>`;
const back = '<button id="bk" class="ghosty">Back</button>';
function setup(mode) {
  S.mode = mode;
  const w = worldById(S.world),
    shared = mode === 'duel',
    T = trackFor(w, S.seed),
    jumps = T.ramps.filter(r => r.big).length;
  if (shared && touch && !roster.length && !roster.seen) {
    join({ type: 'touch' });
    join({ type: 'touch' });
  }
  roster.seen = 1;
  if (roster.length + S.cpus > 8) S.cpus = 8 - roster.length;
  const best = bestOf(S.world, S.seed, sizeOf(), S.laps);
  const y = $('sheet').hidden ? 0 : $('sheet').scrollTop;
  sheet(`<div class="top"><h2>${{ quick: 'Quick race', trial: 'Time trial', duel: '2–8 players' }[mode]}</h2>${back}</div>
  <div class="panel prev"><canvas id="pv" width="480" height="360"></canvas><div class="lab"><span class="big">${esc(trackName(w, S.seed))}</span><span>${w.rooms ? new Set(T.zw.filter(z => z.id !== 'cavity')).size + ' rooms' : VEHICLES[w.vehicle].name}, ${(T.L / 100).toFixed(1)} m a lap${jumps ? `, ${jumps} big ${jumps === 1 ? 'jump' : 'jumps'}` : ''}${mode === 'trial' ? '' : `<br>Trick: ${w.rooms ? 'changes with the room' : w.trick.name}`}${best && mode === 'trial' ? `<br>Your best: ${fmt(best.t)}` : ''}</span><button id="shuf">New track</button></div></div>
  <button class="go" id="start">Race</button>
  ${
    shared
      ? `<div class="panel"><div class="ros" id="ros"></div><div class="how"><b>Press to join</b><span>Keyboard: <kbd>↑</kbd> <kbd>W</kbd> <kbd>I</kbd> or <kbd>8</kbd> on the number pad</span><span>Controller: the bottom face button. To share one between two people, press LB for the left stick and RB for the right.</span></div><div class="row"><button id="jm">Add the mouse</button>${touch ? '<button id="jt">Add a touch player</button>' : ''}</div></div>
  <div class="panel opts"><div class="lab">Computer drivers<div class="seg step"><button id="cm" aria-label="One fewer">−</button><output id="cn"></output><button id="cp" aria-label="One more">+</button></div></div><div class="lab">Keyboard players${seg(
    'auto',
    [
      [0, 'Hold to drive'],
      [1, 'Always drive'],
    ],
    S.auto || 0,
  )}</div><div>If you leave the screen, you’re out of the round. The view closes in as the round goes on, and after that last place is knocked out every three seconds. “Always drive” helps when several people share a keyboard, because many keyboards miss presses when lots of keys are held.</div></div>`
      : ''
  }
  <div class="panel"><div class="chips">${ALL.map(x => `<button data-w="${x.id}" style="--c:${x.ui}" aria-pressed="${x.id === S.world}">${x.name}<small>${x.rooms ? 'Every vehicle' : VEHICLES[x.vehicle].name}</small></button>`).join('')}</div>
  <div class="opts"><div class="lab">Course${seg(
    'len',
    [
      [0, 'Short'],
      [1, 'Long'],
      [2, 'Longest'],
    ],
    S.len ?? 1,
  )}</div>${
    mode === 'trial'
      ? ''
      : `<div class="lab">Rivals${seg(
          'level',
          [
            [0, 'Easy'],
            [1, 'Medium'],
            [2, 'Hard'],
          ],
          S.level,
        )}</div>`
  }${
    shared
      ? ''
      : `<div class="lab">Laps${seg(
          'laps',
          [
            [2, 2],
            [3, 3],
            [5, 5],
          ],
          S.laps,
        )}</div>`
  }<label>Track code<input id="seed" maxlength="12" autocomplete="off" spellcheck="false"></label></div></div>
  <div class="panel"><div class="drv">${DRIVERS.map(d => `<button data-d="${d.id}" aria-pressed="${d.id === S.driver}">${face(d, 1)}${d.name}</button>`).join('')}</div></div>`);
  if (shared) {
    showRoster();
    on('jm', () => {
      join({ type: 'mouse' });
      showRoster();
    });
    on('jt', () => {
      join({ type: 'touch' });
      showRoster();
    });
    on('cm', () => {
      S.cpus = Math.max(0, S.cpus - 1);
      showRoster();
    });
    on('cp', () => {
      S.cpus = Math.min(8 - roster.length, S.cpus + 1);
      showRoster();
    });
  }
  $('sheet').scrollTop = y;
  drawMap($('pv'), T, w);
  $('seed').value = S.seed;
  store.set('setup', S);
  const re = () => setup(mode);
  $('seed').onchange = e => {
    S.seed =
      e.target.value
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9-]/g, '') || newSeed();
    re();
  };
  on('bk', home);
  on('shuf', () => {
    S.seed = newSeed();
    re();
  });
  on('start', () => play());
  $('sheetIn')
    .querySelectorAll('[data-w]')
    .forEach(
      b =>
        (b.onclick = () => {
          snd.wake();
          sfx.ui();
          S.world = b.dataset.w;
          re();
        }),
    );
  $('sheetIn')
    .querySelectorAll('[data-d]')
    .forEach(
      b =>
        (b.onclick = () => {
          sfx.ui();
          S.driver = b.dataset.d;
          re();
        }),
    );
  $('sheetIn')
    .querySelectorAll('.seg button')
    .forEach(
      b =>
        (b.onclick = () => {
          sfx.ui();
          S[b.parentNode.dataset.n] = +b.dataset.v;
          re();
        }),
    );
}
// ---------- who is playing: each joined player owns one device, or part of one ----------
const roster = [];
const same = (a, b) => a.type === b.type && a.type !== 'touch' && a.i === b.i && a.half === b.half;
const usedDrivers = () => roster.map(p => p.d);
function join(ctl) {
  if (
    roster.length >= 8 ||
    roster.some(p => same(p.ctl, ctl)) ||
    (ctl.type === 'touch' && roster.filter(p => p.ctl.type === 'touch').length >= 4)
  )
    return false;
  if (ctl.type === 'pad' && roster.some(p => p.ctl.type === 'pad' && p.ctl.i === ctl.i && (!p.ctl.half || !ctl.half)))
    return false; // whole and half can't mix
  const free = [S.driver, ...DRIVERS.map(d => d.id)].find(d => !usedDrivers().includes(d));
  roster.push({ ctl, d: free });
  if (roster.length + S.cpus > 8) S.cpus = 8 - roster.length;
  sfx.lap();
  return true;
}
const leave = p => {
  const i = roster.indexOf(p);
  if (i >= 0) {
    roster.splice(i, 1);
    sfx.pop();
    showRoster();
  }
};
function cycle(p, dir) {
  let i = DRIVERS.findIndex(d => d.id === p.d);
  for (let k = 0; k < 8; k++) {
    i = (i + dir + 8) % 8;
    if (!usedDrivers().includes(DRIVERS[i].id)) {
      p.d = DRIVERS[i].id;
      break;
    }
  }
  sfx.ui();
  showRoster();
}
const ctlName = c =>
  c.type === 'keys'
    ? ['Arrow keys', 'WASD', 'IJKL', 'Number pad'][c.i]
    : c.type === 'mouse'
      ? 'Mouse'
      : c.type === 'touch'
        ? 'Touch'
        : `Controller ${c.i + 1}${c.half === 'L' ? ', left' : c.half === 'R' ? ', right' : ''}`;
const lobby = () => !$('sheet').hidden && !!$('ros');
function showRoster() {
  const r = $('ros');
  if (!r) return;
  r.innerHTML =
    roster
      .map(
        (p, i) =>
          `<div><button data-c="${i}" aria-label="Player ${i + 1}: change driver">${face(driver(p.d), 1)}</button><b>P${i + 1} ${driver(p.d).name}</b><span>${ctlName(p.ctl)}</span><button data-x="${i}" aria-label="Remove player ${i + 1}">×</button></div>`,
      )
      .join('') || '<p>No one has joined yet.</p>';
  r.querySelectorAll('[data-c]').forEach(b => (b.onclick = () => cycle(roster[b.dataset.c], 1)));
  r.querySelectorAll('[data-x]').forEach(b => (b.onclick = () => leave(roster[b.dataset.x])));
  $('cn').textContent = S.cpus;
  const ok = roster.length > 0 && roster.length + S.cpus > 1;
  $('start').disabled = !ok;
  $('start').textContent = ok ? 'Race' : roster.length ? 'Add another player or a computer driver' : 'Join to race';
  store.set('setup', S);
  if (ok && document.activeElement === document.body) $('start').focus({ preventScroll: true });
}
function lobbyKey(e) {
  const k = SETS.findIndex(q => q.slice(0, 4).includes(e.code));
  if (k < 0) return;
  e.preventDefault();
  if (e.repeat) return;
  const p = roster.find(p => p.ctl.type === 'keys' && p.ctl.i === k),
    a = SETS[k].indexOf(e.code);
  if (!p) {
    if (a === 0 && join({ type: 'keys', i: k })) showRoster();
  } else if (a === 1) leave(p);
  else if (a > 1) cycle(p, a === 2 ? -1 : 1);
}
function play() {
  const w = worldById(S.world),
    me = driver(S.driver),
    others = rng(S.seed + S.driver).shuffle(DRIVERS.filter(d => d.id !== S.driver)),
    sk = [0.3, 0.62, 0.95][S.level];
  const cast =
    S.mode === 'trial'
      ? [{ ...me, human: 1 }]
      : S.mode === 'duel'
        ? [
            ...roster.map(p => ({ ...driver(p.d), human: 1, ctl: p.ctl })),
            ...rng(S.seed)
              .shuffle(DRIVERS.filter(d => !usedDrivers().includes(d.id)))
              .slice(0, S.cpus)
              .map(d => ({ ...d, skill: sk })),
          ]
        : [
            { ...me, human: 1 },
            ...others.slice(0, 3).map((d, i) => ({ ...d, skill: clamp(sk + (i - 1) * 0.1, 0.1, 1) })),
          ];
  begin({ mode: S.mode, world: w, seed: S.seed, size: sizeOf(), laps: S.laps, cast });
}
function help() {
  const list = items =>
    `<dl class="keys">${items.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
  const panel = (title, body) => `<div class="panel"><h3>${title}</h3>${body}</div>`;
  sheet(`<div class="top"><h2>How to play</h2>${back}</div>
  ${panel(
    'Controls',
    list([
      ['Touch', 'Drag in the direction you want to go. The round button plays your trick.'],
      ['Mouse', 'Hold the left button to drive towards the pointer. The right button plays your trick.'],
      ['Keyboard', 'Arrow keys or WASD. Space plays your trick, X fires the tank.'],
      [
        'Controller',
        'Left stick steers, A or the right trigger accelerates, B brakes, X plays your trick, Y fires the tank.',
      ],
      [
        'Steering help',
        'Slows you for sharp bends and steers gently towards the track. You can turn it off on the main menu or when paused.',
      ],
    ]),
  )}
  ${panel(
    'On the track',
    list([
      ['Ramps', 'You need speed to clear the gap.'],
      ['Walls', 'The whole-house track goes through doorways, windows and mouse holes. Watch for mice inside the wall.'],
      ['Spills', 'Milk, oil and ink are slippery. Syrup, glue and mud slow you down.'],
      ['Water', 'Hovercraft go faster on water but slide more. Plugholes pull you in.'],
      ['Loose things', 'Sugar cubes, pool balls, nuts and ducks move when you hit them.'],
      ['Leaving the track', 'If you go too far, you’re put back where you left it.'],
    ]),
  )}
  ${panel('Tricks', `<div>Each room has a trick that affects every car but yours. The ring around the button fills over time. It fills faster when you slide, when you’re behind, and when you knock something off the table or down a hole. Tricks that push sideways go the way you’re turning, or towards the outside of the next bend.</div>${list(WORLDS.map(w => [w.trick.name, `${w.name}. ${w.trick.does}`]))}`)}
  ${panel('Grand Prix', `<div>Each room has four set tracks. You score 10, 6, 3 or 1 for your place in each race, plus a bonus for beating the target time. The Full House has a race in every room and a last track that crosses several of them. Your medals add up to a rank.${world.on ? ' When you finish, you can add your score to the world rankings.' : ''}</div>`)}
  ${panel(
    '2–8 players',
    `<div>Everyone shares one screen. If you leave it, you’re out of the round. The last car left scores a point. With five or more cars, the last three score 3, 2 and 1, and the first to 10 wins. After 12 rounds, whoever is ahead wins.</div>${list(
      [
        ['Arrow keys', 'Right Shift for your trick, / to fire'],
        ['WASD', 'Q for your trick, E to fire'],
        ['IJKL', 'U for your trick, O to fire'],
        ['Number pad', '8, 4, 5 and 6 to drive, 7 for your trick, 9 to fire'],
        [
          'Shared controller',
          'One stick each. Push it the way you want to go. LB or RB plays your trick, LT or RT brakes.',
        ],
        ['Touch', 'Up to four players, each in their own part of the screen. Double-tap for your trick.'],
      ],
    )}<div>Some browsers only detect four controllers. Two people can share each one.</div>`,
  )}`);
  on('bk', home);
}

// ---------- championship: twelve races, three lives, rivals who get knocked out ----------
const RACES = 12;
function champ() {
  const c = store.get('champ');
  if (c) return champCard(c);
  sheet(
    `<div class="top"><h2>Pick your driver</h2>${back}</div><div class="panel"><div>Twelve races, three lives. Finish first or second to go through. Every third race, the rival with the fewest points is replaced. Three wins in a row earns a life.</div><div class="drv">${DRIVERS.map(d => `<button data-d="${d.id}" aria-pressed="${d.id === S.driver}">${face(d, 1)}${d.name}</button>`).join('')}</div></div><button class="go" id="start">Start the championship</button>`,
  );
  on('bk', home);
  $('sheetIn')
    .querySelectorAll('[data-d]')
    .forEach(
      b =>
        (b.onclick = () => {
          sfx.ui();
          S.driver = b.dataset.d;
          champ();
        }),
    );
  on('start', () => {
    store.set('setup', S);
    const seed = newSeed(),
      R = rng(seed),
      worlds = R.shuffle(WORLDS.map(w => w.id));
    const wl = ['breakfast', ...worlds.filter(x => x !== 'breakfast')];
    const rest = R.shuffle(DRIVERS.filter(d => d.id !== S.driver).map(d => d.id));
    const c = {
      seed,
      me: S.driver,
      race: 0,
      lives: 3,
      streak: 0,
      worlds: [...wl, ...R.shuffle(wl).slice(0, 4)],
      rivals: rest.slice(0, 3),
      bench: rest.slice(3),
      pts: {},
    };
    store.set('champ', c);
    champCard(c);
  });
}
const champTrack = c => {
  const w = worldById(c.worlds[c.race]),
    seed = `${c.seed}${c.race + 1}`;
  return { w, seed, size: Math.min(17, 7 + Math.floor(c.race * 0.95)) };
};
// ---------- Grand Prix: fixed tracks, so every result can be ranked against every other ----------
const GPIDS = Object.keys(CUPS),
  cupName = id => (id === 'house' ? 'Full House Grand Prix' : `${worldById(id).name} Grand Prix`);
const MEDAL = ['', 'Bronze', 'Silver', 'Gold'],
  MC = ['#eadfdc', '#c77b3b', '#b9c0cb', '#f5b400'];
const cup = m =>
  `<svg viewBox="0 0 40 44" aria-hidden="true"><path d="M9 4h22v12a11 11 0 0 1-22 0z" fill="${MC[m]}"/><path d="M9 8H3q0 11 9 12M31 8h6q0 11-9 12" fill="none" stroke="${MC[m]}" stroke-width="4"/><path d="M17 26h6v7h-6zM11 33h18v7H11z" fill="${MC[m]}"/>${m ? '<path d="M14 7h4v10q-4-1-4-6z" fill="#fff" opacity=".6"/>' : ''}</svg>`;
const RANKS = [
  [0, 'Crumb'],
  [3, 'Crust'],
  [7, 'Toast'],
  [12, 'Buttered Toast'],
  [18, 'Club Sandwich'],
  [24, 'Upper Crust'],
  [30, 'Best Thing Since Sliced Bread'],
  [36, 'Head of the Household'],
];
const gpData = () => Object.assign({ medals: {}, boards: {} }, store.get('gp', {}));
const career = d => {
  const p = GPIDS.reduce((s, id) => s + (d.medals[id] || 0) * (id === 'house' ? 2 : 1), 0),
    i = RANKS.findLastIndex(r => p >= r[0]);
  return { p, name: RANKS[i][1], next: RANKS[i + 1] };
};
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
function gpHome() {
  const run = store.get('gprun2');
  if (run && CUPS[run.id]) return gpCard(run);
  const d = gpData(),
    c = career(d);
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
function gpCup(id) {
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
const standings = run =>
  [run.me, ...run.rivals]
    .map(id => [id, run.pts[id] || 0])
    .sort((a, b) => b[1] - a[1] || (b[0] === run.me) - (a[0] === run.me));
const table = run =>
  `<ul class="stand">${standings(run)
    .map(
      ([id, p], i) =>
        `<li class="${id === run.me ? 'me' : ''}"><span class="big">${i + 1}</span>${face(driver(id), 1)}<span>${driver(id).name}</span><span>${p} pts</span></li>`,
    )
    .join('')}</ul>`;
function gpCard(run) {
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
function gpDone(order) {
  const run = G.cfg.gp,
    all = CUPS[run.id],
    t = all[run.race],
    place = order.findIndex(x => x.human),
    me = order[place];
  me.time = Math.round(me.time * 100) / 100;
  (run.log ||= []).push({ order: order.map(x => x.id), time: me.time });
  order.forEach((x, i) => (run.pts[x.id] = (run.pts[x.id] || 0) + PTS[i]));
  const bonus = bonusFor(t.par, me.time);
  run.time += me.time;
  run.bonus += bonus;
  run.race++;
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
  const tab = standings(run),
    pos = tab.findIndex(x => x[0] === run.me),
    m = Math.max(0, 3 - pos),
    d = gpData(),
    before = career(d).name,
    s0 = run.pts[run.me] * 100 + run.bonus;
  d.medals[run.id] = Math.max(d.medals[run.id] || 0, m);
  const row = { n: store.get('name', driver(run.me).name), d: run.me, s: s0, p: run.pts[run.me], t: run.time, m },
    B = (d.boards[run.id] ||= []);
  B.push(row);
  B.sort((a, b) => b.s - a.s || a.t - b.t);
  B.length = Math.min(10, B.length);
  const at = B.indexOf(row);
  store.set('gp', d);
  const now = career(d);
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
const lives = n =>
  `<span class="life" aria-label="${n} lives">${[0, 1, 2, 3, 4]
    .slice(0, Math.max(3, n))
    .map(i => `<i class="${i < n ? '' : 'off'}"></i>`)
    .join('')}</span>`;
function champCard(c) {
  const { w, seed, size } = champTrack(c),
    T = trackFor(w, seed, size);
  sheet(`<div class="top"><h2>Race ${c.race + 1} of ${RACES}</h2>${back}</div><div class="panel prev"><canvas id="pv" width="480" height="360"></canvas><div class="lab"><span class="big">${esc(trackName(w, seed))}</span><span>${w.name}. ${VEHICLES[w.vehicle].name}.</span>${lives(c.lives)}</div></div><button class="go" id="start">Race</button>
  <div class="panel"><ul class="stand">${[c.me, ...c.rivals]
    .map(id => [id, c.pts[id] || 0])
    .sort((a, b) => b[1] - a[1])
    .map(
      ([id, p], i) =>
        `<li class="${id === c.me ? 'me' : ''}"><span class="big">${i + 1}</span>${face(driver(id), 1)}<span>${driver(id).name}</span><span>${p} pts</span></li>`,
    )
    .join('')}</ul></div><button class="ghosty" id="quit">Abandon this championship</button>`);
  drawMap($('pv'), T, w);
  on('bk', home);
  on('quit', () => {
    store.set('champ', null);
    champ();
  });
  on('start', () => {
    const base = 0.22 + (c.race / RACES) * 0.66;
    begin({
      mode: 'champ',
      world: w,
      seed,
      size,
      laps: 3,
      band: 1 - c.race * 0.03,
      champ: c,
      cast: [
        { ...driver(c.me), human: 1 },
        ...c.rivals.map((id, i) => ({ ...driver(id), skill: clamp(base + (i - 1) * 0.11, 0.1, 1) })),
      ],
    });
  });
}
function champDone(order) {
  const c = G.cfg.champ,
    place = order.findIndex(x => x.human) + 1;
  let note, title;
  if (place <= 2) {
    order.forEach((x, i) => (c.pts[x.id] = (c.pts[x.id] || 0) + [6, 4, 2, 1][i]));
    c.streak = place === 1 ? c.streak + 1 : 0;
    c.race++;
    title = place === 1 ? 'You won!' : 'You’re through';
    note = '';
    if (c.streak === 3) {
      c.streak = 0;
      if (c.lives < 5) {
        c.lives++;
        note += 'Three wins in a row: extra life. ';
      }
    }
    if (c.race % 3 === 0 && c.race < RACES && c.bench.length) {
      const out = c.rivals.slice().sort((a, b) => (c.pts[a] || 0) - (c.pts[b] || 0))[0],
        inn = c.bench.shift();
      c.rivals[c.rivals.indexOf(out)] = inn;
      note += `${driver(out).name} is out. ${driver(inn).name} takes their place.`;
    }
    if (c.race >= RACES) {
      store.set('champ', null);
      const all = Object.entries(c.pts).sort((a, b) => b[1] - a[1]),
        won = all[0][0] === c.me;
      sfx.win();
      return result(
        won ? 'You won the championship' : 'Championship complete',
        won
          ? 'You finished with the most points after twelve races.'
          : `You finished all twelve races. ${driver(all[0][0]).name} had the most points.`,
        all.slice(0, 5).map(([id, p]) => ({ ...driver(id), human: id === c.me, right: p + ' pts' })),
        'New championship',
        champ,
      );
    }
  } else {
    c.lives--;
    c.streak = 0;
    title = place === 3 ? 'Third place' : 'Fourth place';
    note = c.lives
      ? `You need first or second to go through. ${c.lives} ${c.lives === 1 ? 'life' : 'lives'} left.`
      : '';
    if (!c.lives) {
      store.set('champ', null);
      sfx.lose();
      return result('Out of lives', `You reached race ${c.race + 1} of ${RACES}.`, rows(order), 'Try again', champ);
    }
  }
  store.set('champ', c);
  result(title, note, rows(order), place <= 2 ? 'Next race' : 'Race it again', () => champCard(c));
}
const rows = order => order.map(x => ({ ...x, right: x.time ? fmt(x.time) : 'Still racing' }));
function result(title, note, list, next, f) {
  snd.stopEngines();
  $('hud').hidden = $('pad').hidden = true;
  sheet(
    `<h2>${title}</h2>${note ? `<div>${note}</div>` : ''}<div class="panel"><ul class="stand">${list.map((x, i) => `<li class="${x.human ? 'me' : ''}"><span class="big">${i + 1}</span>${face(x, i < 2 ? 1 : 0)}<span>${x.name}</span><span>${x.right}</span></li>`).join('')}</ul></div><button class="go" id="nx">${next}</button><button class="ghosty" id="bk">Main menu</button>`,
  );
  on('nx', f);
  on('bk', home);
}

// ---------- running a race ----------
// Words for the loading screen in index.html. `stuck` stops the penguin when something went wrong.
function loading(title, line, stuck = false) {
  $('loadT').textContent = title;
  $('loadP').textContent = line;
  $('load').classList.toggle('stuck', stuck);
  if (stuck) $('loadT').classList.remove('brand');
}
async function begin(cfg) {
  if (busy) return;
  busy = true;
  const show = cfg.mode === 'show';
  loading(show ? 'FiftyPIFS' : trackName(cfg.world, cfg.seed), show ? 'Loading' : cfg.world.name);
  $('loadT').classList.toggle('brand', show);
  $('load').hidden = false;
  await new Promise(r => setTimeout(r, 40));
  try {
    const T = generate(cfg.world, cfg.seed, cfg.size || sizeOf()),
      cast =
        cfg.cast ||
        rng(cfg.seed)
          .shuffle(DRIVERS)
          .slice(0, 4)
          .map((d, i) => ({ ...d, skill: 0.5 + i * 0.12 }));
    race = null;
    const r = new Race(T, cfg.world.vehicle, cast, {
      laps: cfg.laps || 3,
      mode: ['champ', 'quick', 'gp'].includes(cfg.mode) ? 'race' : cfg.mode,
      band: cfg.band ?? 1,
    });
    G = {
      cfg,
      mode: cfg.mode,
      T,
      order: [],
      ended: 0,
      scores: cast.map(() => 0),
      lights: 4,
      rec: [],
      round: 0,
      big: cast.length > 4,
      target: cast.length > 4 ? 10 : 4,
      outs: [],
      humans: r.cars.filter(c => c.human),
    };
    view.load(r, { light: lightOf(cfg.world, cfg.seed) });
    if (cfg.mode === 'trial') {
      G.best = bestOf(cfg.world.id, cfg.seed, cfg.size, cfg.laps);
      if (G.best) view.ghostCar(cfg.world, G.best.c || '#fff');
    }
    if (view.r.compileAsync)
      await Promise.race([
        view.r.compileAsync(view.scene, view.cam).catch(() => {}),
        new Promise(q => setTimeout(q, 60000)),
      ]);
    // The first frame is slow, because shadows and buffers are set up as it draws. Do that behind the loading screen.
    view.frame(0, { targets: [r.cars[0]], shared: cfg.mode === 'duel' });
    race = r;
    acc = 0;
    paused = false;
    pointers.clear();
    keys.clear();
    mouse.b = 0;
    sticks();
    drawPad();
    if (!show) {
      only('hud');
      G.mapBase = canvas(224, 224, () => {});
      G.mapT = drawMap(G.mapBase, T, cfg.world, true);
      snd.startEngines(Math.min(4, G.humans.length), cfg.world.vehicle);
      snd.hush(false);
      snd.music(cfg.world.id + cfg.seed);
      hudInit();
      say(3, 'pop');
      sfx.beep();
    }
  } catch (e) {
    console.error(e);
    loading('This track didn’t load', 'Reload the page to try again. (' + e.message + ')', true);
    busy = false;
    return;
  }
  $('load').hidden = true;
  busy = false;
}
let msgT = 0,
  toastT = 0;
const say = (t, pop, hold = 0.9) => {
  const m = $('msg');
  m.textContent = t;
  m.className = 'big';
  void m.offsetWidth;
  if (pop) m.classList.add('pop');
  msgT = hold;
};
const toast = t => {
  $('toast').textContent = t;
  $('toast').style.opacity = 1;
  toastT = 1.8;
};
function dressHud() {
  const c = G.humans[0],
    shared = G.mode === 'duel';
  if (!c) return;
  $('trick').firstChild.textContent = roomOf(c).trick.btn;
  $('fire').hidden = !c.V.gun || shared;
}
function hudInit() {
  const shared = G.mode === 'duel';
  $('pos').hidden = $('info').hidden = shared;
  $('lights').hidden = !shared;
  $('map').hidden = false;
  $('trick').hidden = shared || G.mode === 'trial';
  dressHud();
  $('brake').hidden = !touch || shared || O.touch === 'stick';
  $('msg').textContent = $('toast').textContent = '';
  $('tags').innerHTML = shared
    ? race.cars
        .map((c, i) => `<b style="background:${c.color};color:${ink(c.color)}">${c.human ? 'P' + (i + 1) : c.name}</b>`)
        .join('')
    : '';
  score();
  if (!store.get('told') && !shared) {
    store.set('told', 1);
    toast(touch ? 'Drag the way you want to go' : 'Arrow keys to drive, Space for your trick');
    toastT = 5;
  }
}
function score() {
  if (G.mode !== 'duel') return;
  const c = race.cars;
  $('lights').innerHTML =
    c.length === 2
      ? Array.from(
          { length: 8 },
          (_, i) => `<i style="background:${i < G.lights ? c[0].color : c[1].color}"></i>`,
        ).join('')
      : c
          .map(
            (x, i) =>
              `<div class="pl${x.state === 'out' ? ' out' : ''}" style="${G.big ? `background:${x.color};color:${ink(x.color)}` : ''}">${x.human ? 'P' + (i + 1) : x.name} ${G.big ? `<span>${G.scores[i]}</span>` : Array.from({ length: G.target }, (_, j) => `<i style="${j < G.scores[i] ? 'background:' + x.color : ''}"></i>`).join('')}</div>`,
          )
          .join('');
}
function sharedRules(dt) {
  if (G.over) {
    G.over -= dt;
    if (G.over <= 0) {
      G.over = 0;
      if (G.won != null) {
        const o = race.cars.slice().sort((a, b) => (b.k === G.won) - (a.k === G.won) || G.scores[b.k] - G.scores[a.k]);
        sfx.win();
        result(
          `${o[0].human ? 'Player ' + (o[0].k + 1) : o[0].name} wins`,
          '',
          o.map(x => ({
            ...x,
            name: x.human ? `Player ${x.k + 1} (${x.name})` : x.name,
            right: G.scores[x.k] + (G.big ? ' pts' : G.scores[x.k] === 1 ? ' round' : ' rounds'),
          })),
          'Rematch',
          () => begin({ ...G.cfg, seed: newSeed() }),
        );
        G.done = 1;
      } else {
        race.regroup(
          G.lead,
          race.cars.slice().sort((a, b) => G.scores[a.k] - G.scores[b.k] || a.k - b.k),
        );
        G.outs = [];
        G.grace = 0.6;
        G.roundT = 0;
        score();
        say('Ready', 'pop', 1);
      }
    }
    return;
  }
  if (race.count > 0) return;
  const was = G.roundT || 0;
  G.roundT = was + dt;
  if (was < SQ() && G.roundT >= SQ()) toast('The view is closing in');
  G.grace = Math.max(0, (G.grace || 0) - dt);
  if (G.grace) return;
  const lead = leader();
  let outs = 0;
  for (const c of race.cars)
    if (c.state === 'run' && c !== lead && (!view.onScreen(c, 1.03) || lead.dist - c.dist > 75)) {
      c.state = 'out';
      outs++;
      G.outs.push(c);
      sfx.pop();
      view.event({ type: 'pop', c });
    }
  const sudden = SQ() + (G.big ? 20 : 24);
  if (was < sudden && G.roundT >= sudden) toast('Last place is out every 3 seconds');
  if (G.roundT > sudden + 3 && Math.floor((was - sudden) / 3) < Math.floor((G.roundT - sudden) / 3)) {
    const c = race.cars.filter(c => c.state !== 'out').sort((a, b) => a.dist - b.dist)[0];
    if (c && c !== lead) {
      view.event({ type: 'pop', c });
      c.state = 'out';
      outs++;
      G.outs.push(c);
      sfx.pop();
    }
  }
  if (outs) score();
  let alive = race.cars.filter(c => c.state !== 'out');
  if (alive.length > 1 && !alive.some(c => c.human)) {
    alive.sort((a, b) => a.dist - b.dist);
    while (alive.length > 1) {
      const c = alive.shift();
      c.state = 'out';
      G.outs.push(c);
    }
  } // nobody left to watch computers fight it out
  if (alive.length === 1) {
    const w = alive[0];
    G.lead = w;
    if (G.big)
      [w, G.outs.at(-1), G.outs.at(-2)].forEach((c, i) => {
        if (c) G.scores[c.k] += 3 - i;
      });
    else G.scores[w.k]++;
    if (race.cars.length === 2) {
      G.lights += w.k ? -1 : 1;
      if (G.lights === 0 || G.lights === 8) G.won = w.k;
    } else {
      const top = race.cars.slice().sort((a, b) => G.scores[b.k] - G.scores[a.k] || (b === w) - (a === w))[0];
      if (G.scores[top.k] >= G.target) G.won = top.k;
    }
    if (++G.round >= 12 && G.won == null) {
      const o = race.cars.slice().sort((a, b) => G.scores[b.k] - G.scores[a.k]);
      if (G.scores[o[0].k] > G.scores[o[1].k]) G.won = o[0].k;
    } else if (G.round === 11 && G.won == null) toast('Last round');
    sfx.point();
    score();
    say(`${w.human ? 'Player ' + (w.k + 1) : w.name} scores`, 'pop', 1.2);
    G.over = G.won != null ? 2 : 1.3;
  }
}
const SQ = () => (G.big ? 7 : 9); // seconds before the view starts closing in
const ink = c => (['#f5a800', '#f4f4f6', '#ff6fa8', '#12b5b0'].includes(c) ? '#1d1420' : '#fff');
const leader = () =>
  race.cars.filter(c => c.state === 'run').sort((a, b) => b.dist - a.dist)[0] ||
  race.cars.filter(c => c.state !== 'out').sort((a, b) => b.dist - a.dist)[0] ||
  race.cars[0];

const roomOf = c => c?.zw || G.cfg.world;
function handle(e) {
  view.event(e);
  const c = e.c,
    show = G.mode === 'show',
    near = !show && c && (c.human || Math.abs(c.dist - (G.humans[0]?.dist ?? 0)) < 40);
  if (show) return;
  if (e.type === 'beep') {
    say(e.n, 'pop');
    sfx.beep();
  } else if (e.type === 'go') {
    say('Go!', 'pop', 0.7);
    sfx.go();
  } else if (e.type === 'hit' && near) sfx.hit(e.v, roomOf(c).crash);
  else if ((e.type === 'knock' && near) || e.type === 'click') sfx.knock(e.v, roomOf(c || G.humans[0]).crash);
  else if (e.type === 'fall' && near) sfx.fall();
  else if (['splash', 'pop', 'spawn', 'land', 'fire', 'boom'].includes(e.type) && (near || !c)) sfx[e.type]();
  else if (e.type === 'shore' && c.human) sfx.patch('slick');
  else if (e.type === 'patch' && c.human) sfx.patch(e.p.kind);
  else if (e.type === 'charged') {
    sfx.charged();
    if (G.humans.length === 1) toast(roomOf(c).trick.name + ' ready');
  } else if (e.type === 'room') {
    if (c.human) {
      sfx.spawn();
      const i = G.humans.indexOf(c);
      snd.voice(i, e.w.vehicle);
      if (G.humans.length === 1) dressHud();
    }
  } else if (e.type === 'stamp') sfx.stamp();
  else if (e.type === 'trick') {
    const k = roomOf(c).trick;
    sfx.trick(k.kind);
    say(
      c.human && G.humans.length === 1 ? k.name + '!' : `${c.human ? 'Player ' + (c.k + 1) : c.name}: ${k.name}`,
      'pop',
      1,
    );
    $('msg').classList.add('small');
  } else if (e.type === 'pot') {
    sfx.pot();
    if (c?.human)
      toast(
        `${{ pool: 'Potted!', bath: 'Down the plughole!' }[roomOf(c).id] || 'Over the edge!'}${G.mode === 'trial' ? '' : ` +${roomOf(c).trick.btn}`}`,
      );
  } else if (e.type === 'lap' && c.human) {
    sfx.lap();
    toast(c.lap === race.laps - 1 && G.mode !== 'duel' ? 'Final lap' : G.mode === 'duel' ? '' : 'Lap ' + fmt(e.lt));
  } else if (e.type === 'finish' && c.human) {
    const p = c.place;
    if (G.mode === 'trial') {
      const old = G.best;
      G.pb = !old || c.time < old.t;
      if (G.pb)
        store.set(bestKey(G.cfg.world.id, G.cfg.seed, G.cfg.size, race.laps), {
          t: c.time,
          laps: race.laps,
          c: c.color,
          g: G.rec,
        });
      sfx.win();
      say(fmt(c.time), 'pop', 3);
    } else {
      p <= 2 ? sfx.win() : sfx.lose();
      say(p + nth(p), 'pop', 3);
    }
    G.ended = 2.6;
  }
}
function finish() {
  G.done = 1;
  const o = race.order();
  if (G.mode === 'champ') return champDone(o);
  if (G.mode === 'gp') return gpDone(o);
  if (G.mode === 'trial')
    return result(
      G.pb ? 'New best time' : 'Time trial finished',
      `${fmt(race.cars[0].time)} for ${race.laps} laps. ${G.pb ? 'Your ghost is saved for next time.' : 'Best: ' + fmt(G.best.t)}`,
      rows(o),
      'Go again',
      () => begin(G.cfg),
    );
  const p = o.findIndex(x => x.human) + 1;
  result(
    ['', 'You won!', 'Second place', 'Third place', 'Fourth place'][p],
    `Track code ${esc(G.cfg.seed)}`,
    rows(o),
    'New track',
    () => {
      S.seed = newSeed();
      store.set('setup', S);
      play();
    },
  );
}

// ---------- input ----------
const keys = new Set(),
  pointers = new Map();
let tapTrick = [0, 0, 0, 0],
  held = {},
  lastTap = [];
const mouse = { x: 0, y: 0, b: 0, on: false };
const pads = () => {
  try {
    return [...(navigator.getGamepads?.() || [])].filter(p => p && p.connected !== false);
  } catch {
    return [];
  }
};
const touchers = () => {
  const t = G.humans.filter(c => c.ctl?.type === 'touch');
  return t.length ? t : G.mode === 'duel' ? [] : G.humans;
};
const SETS = [
  ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftRight', 'Slash'],
  ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'KeyQ', 'KeyE'],
  ['KeyI', 'KeyK', 'KeyJ', 'KeyL', 'KeyU', 'KeyO'],
  ['Numpad8', 'Numpad5', 'Numpad4', 'Numpad6', 'Numpad7', 'Numpad9'],
];
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return;
  snd.wake();
  mouse.on = false;
  if (lobby()) return lobbyKey(e);
  if (racing()) {
    if (/^(Arrow|Space|Slash|Numpad)/.test(e.code)) e.preventDefault();
    if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) pause();
  }
  keys.add(e.code);
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => {
  keys.clear();
  pointers.clear();
  mouse.b = 0;
  sticks();
});
addEventListener('gamepaddisconnected', e => {
  if (racing() && G.humans.some(c => c.ctl?.type === 'pad' && c.ctl.i === e.gamepad.index)) {
    pause();
    $('sheetIn').querySelector('div').textContent =
      `Controller ${e.gamepad.index + 1} disconnected. Reconnect it, press a button on it, then carry on.`;
  }
});
addEventListener('pointerdown', () => snd.wake(), true);
const racing = () => race && G && G.mode !== 'show' && !G.done && !paused;
function zone(x, y) {
  const n = touchers().length,
    w = innerWidth,
    h = innerHeight;
  if (n < 2) return 0;
  if (n === 2) return w > h ? (x < w / 2 ? 0 : 1) : y > h / 2 ? 0 : 1;
  return Math.min(n - 1, (y > h / 2 ? 0 : 2) + (x > w / 2 ? 1 : 0));
}
const mouseAt = e => {
  mouse.x = e.clientX;
  mouse.y = e.clientY;
  mouse.b = e.buttons;
  if (e.buttons) mouse.on = true;
};
$('pad').addEventListener('pointerdown', e => {
  if (!racing()) return;
  if (e.pointerType === 'mouse') {
    mouseAt(e);
    try {
      $('pad').setPointerCapture(e.pointerId);
    } catch {}
    return;
  }
  if (!touchers().length) return;
  const z = zone(e.clientX, e.clientY);
  try {
    $('pad').setPointerCapture(e.pointerId);
  } catch {}
  pointers.set(e.pointerId, { z, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY });
  const now = performance.now();
  if (G.mode === 'duel' && now - (lastTap[z] || 0) < 300) tapTrick[z] = 1;
  lastTap[z] = now;
  sticks();
});
$('pad').addEventListener('pointermove', e => {
  if (e.pointerType === 'mouse') return mouseAt(e);
  const p = pointers.get(e.pointerId);
  if (!p) return;
  p.x = e.clientX;
  p.y = e.clientY;
  const dx = p.x - p.x0,
    dy = p.y - p.y0,
    d = Math.hypot(dx, dy);
  if (d > 56) {
    p.x0 += dx * (1 - 56 / d);
    p.y0 += dy * (1 - 56 / d);
  }
  sticks();
});
for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'])
  $('pad').addEventListener(t, e => {
    if (e.pointerType === 'mouse') {
      mouse.b = e.buttons;
      return;
    }
    pointers.delete(e.pointerId);
    sticks();
  });
$('pad').addEventListener('contextmenu', e => e.preventDefault());
const arrows = () => O.touch === 'buttons' && G?.mode !== 'duel';
function drawPad() {
  $('pad').innerHTML =
    (touch && arrows()
      ? `<div class="arrow" style="left:calc(16px + var(--l))"></div><div class="arrow R" style="left:calc(120px + var(--l))"></div>`
      : '') + '<div id="stk"></div>';
}
function sticks() {
  const s = $('stk');
  if (!s) return;
  if (arrows()) {
    s.innerHTML = '';
    return;
  }
  const L = [...pointers.values()];
  while (s.children.length < L.length) s.insertAdjacentHTML('beforeend', '<div class="stick"><i></i></div>');
  while (s.children.length > L.length) s.lastChild.remove();
  L.forEach((p, i) => {
    s.children[i].style.cssText = `left:${p.x0}px;top:${p.y0}px`;
    s.children[i].firstChild.style.transform = `translate(${p.x - p.x0}px,${p.y - p.y0}px)`;
  });
}
for (const id of ['trick', 'fire', 'brake']) {
  $(id).addEventListener('pointerdown', e => {
    e.preventDefault();
    held[id] = 1;
  });
  for (const t of ['pointerup', 'pointercancel', 'pointerleave']) $(id).addEventListener(t, () => (held[id] = 0));
}
function fromKeys(q, set) {
  if (keys.has(set[0])) q.gas = 1;
  if (keys.has(set[1])) q.brake = 1;
  q.steer += keys.has(set[3]) - keys.has(set[2]);
  if (keys.has(set[4])) q.trick = 1;
  if (keys.has(set[5])) q.fire = 1;
}
function fromPad(q, p, half) {
  if (!p) return;
  const b = i => p.buttons[i]?.pressed || p.buttons[i]?.value > 0.3;
  if (half) {
    const o = half === 'L' ? 0 : 2,
      x = p.axes[o] || 0,
      y = p.axes[o + 1] || 0;
    if (Math.hypot(x, y) > 0.3) {
      q.point = Math.atan2(y, x);
      q.gas = 1;
    }
    if (b(half === 'L' ? 4 : 5)) q.trick = 1;
    if (b(half === 'L' ? 6 : 7)) q.brake = 1;
    q.fire = 1;
    return;
  }
  const x = p.axes[0] || 0,
    d = Math.abs(x) - 0.13;
  if (d > 0) q.steer += Math.sign(x) * (d / 0.87) ** 1.35;
  if (b(14)) q.steer--;
  if (b(15)) q.steer++;
  if (b(0) || b(7)) q.gas = 1;
  if (b(1) || b(6)) q.brake = 1;
  if (b(2) || b(4)) q.trick = 1;
  if (b(3) || b(5)) q.fire = 1;
}
function fromMouse(q, c) {
  const [x, y] = view.screen(c),
    dx = mouse.x - x,
    dy = (mouse.y - y) / 0.88;
  if (Math.hypot(dx, dy) > 24) q.point = Math.atan2(dy, dx);
  if (mouse.b & 1) q.gas = 1;
  if (mouse.b & 2) q.trick = 1;
  q.fire = mouse.b & 1;
}
function fromTouch(q, z) {
  const mine = [...pointers.values()].filter(p => p.z === z);
  if (arrows()) {
    if (touch) {
      if (!q.brake) q.gas = 1;
      for (const p of mine) if (p.x < 330 && p.y > innerHeight * 0.4) q.steer += p.x < 116 ? -1 : 1;
    }
  } else
    for (const p of mine) {
      q.gas = 1;
      const dx = p.x - p.x0,
        dy = p.y - p.y0;
      if (Math.hypot(dx, dy) > 14) q.point = Math.atan2(dy, dx);
      if (G.mode === 'duel') q.fire = 1;
    }
  if (tapTrick[z]) {
    q.trick = 1;
    tapTrick[z] = 0;
  }
}
function inputs() {
  const P = pads();
  let z = 0;
  return race.cars.map(c => {
    if (!c.human) return null;
    const q = { steer: 0, gas: 0, brake: 0, fire: 0, trick: 0 },
      t = c.ctl;
    if (!t) {
      // on your own, everything works at once
      fromKeys(q, SETS[0]);
      fromKeys(q, SETS[1]);
      if (keys.has('Space') || held.trick) q.trick = 1;
      if (keys.has('KeyX') || held.fire) q.fire = 1;
      if (held.brake) q.brake = 1;
      for (const p of P) fromPad(q, p);
      if (mouse.on) fromMouse(q, c);
      fromTouch(q, 0);
    } else if (t.type === 'keys') {
      fromKeys(q, SETS[t.i]);
      if (S.auto && !q.brake) q.gas = 1;
    } else if (t.type === 'pad')
      fromPad(
        q,
        P.find(p => p.index === t.i),
        t.half,
      );
    else if (t.type === 'mouse') fromMouse(q, c);
    else fromTouch(q, z++);
    if (G.mode === 'trial') q.trick = 0;
    q.steer = clamp(q.steer, -1, 1);
    q.help = O.help;
    return q;
  });
}
function pause() {
  if (!racing()) return;
  if (G.ended) return finish(); // the result stands, so go straight to it
  paused = true;
  snd.hush(true);
  race.cars.forEach((_, i) => snd.engine(i, 0, 0, false));
  sheet(
    `<h2>Paused</h2><div>${esc(trackName(G.cfg.world, G.cfg.seed))}</div><button class="go" id="res">Carry on</button><button id="rst">${G.mode === 'champ' || G.mode === 'gp' ? 'Back to the race card' : 'Restart'}</button><div class="row"><button class="ghosty" id="pS">Sound ${O.sound ? 'on' : 'off'}</button><button class="ghosty" id="pM">Music ${O.music ? 'on' : 'off'}</button><button class="ghosty" id="pH">Steering help ${O.help ? 'on' : 'off'}</button></div><button class="ghosty" id="bk">Main menu</button>`,
  );
  const again = () => {
    $('sheet').hidden = true;
    paused = false;
    last = 0;
    snd.hush(false);
  };
  on('res', again);
  on('rst', () => {
    G.done = 1;
    snd.stopEngines();
    G.mode === 'champ' ? champCard(store.get('champ')) : G.mode === 'gp' ? gpCard(store.get('gprun2')) : begin(G.cfg);
    if (G.mode !== 'champ' && G.mode !== 'gp') $('sheet').hidden = true;
  });
  on('bk', home);
  on('pH', e => {
    O.help = !O.help;
    opts();
    e.target.textContent = $('oHelp').textContent;
  });
  on('pS', e => {
    O.sound = snd.opt.sound = !O.sound;
    snd.levels();
    opts();
    e.target.textContent = $('oSound').textContent;
  });
  on('pM', e => {
    O.music = snd.opt.music = !O.music;
    snd.levels();
    opts();
    e.target.textContent = $('oMusic').textContent;
  });
}
$('pause').onclick = pause;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause();
});
on('mChamp', champ);
on('mGP', gpHome);
on('mQuick', () => setup('quick'));
on('mTrial', () => setup('trial'));
on('mShared', () => setup('duel'));
on('mHelp', help);
on('oSound', () => {
  O.sound = snd.opt.sound = !O.sound;
  snd.levels();
  opts();
});
on('oMusic', () => {
  O.music = snd.opt.music = !O.music;
  snd.levels();
  opts();
});
on('oHelp', () => {
  O.help = !O.help;
  opts();
});
on('oTouch', () => {
  O.touch = O.touch === 'stick' ? 'buttons' : 'stick';
  opts();
});
addEventListener('resize', () => view.r && view.resize());
// gamepad menus: d-pad or stick moves, A presses, Start pauses
const gpWas = {};
function padMenu() {
  for (const p of pads()) {
    const b = i => p.buttons[i]?.pressed || p.buttons[i]?.value > 0.5,
      x = p.axes[0] || 0,
      y = p.axes[1] || 0,
      x2 = p.axes[2] || 0,
      was = gpWas[p.index] || {},
      now = {
        start: b(9),
        a: b(0),
        b: b(1),
        lb: b(4),
        rb: b(5),
        l: b(14) || x < -0.6,
        r: b(15) || x > 0.6,
        u: b(12) || y < -0.6,
        d: b(13) || y > 0.6,
        l2: x2 < -0.6,
        r2: x2 > 0.6,
      },
      hit = k => now[k] && !was[k];
    gpWas[p.index] = now;
    if (racing()) {
      if (hit('start')) pause();
      continue;
    }
    if (lobby()) {
      const of = h => roster.find(q => q.ctl.type === 'pad' && q.ctl.i === p.index && q.ctl.half === h),
        W = of(undefined),
        Lh = of('L'),
        Rh = of('R');
      let ch = false;
      if (hit('a') && !W && !Lh && !Rh) ch = join({ type: 'pad', i: p.index });
      else if (hit('lb') && !W) {
        if (Lh) leave(Lh);
        else ch = join({ type: 'pad', i: p.index, half: 'L' });
      } else if (hit('rb') && !W) {
        if (Rh) leave(Rh);
        else ch = join({ type: 'pad', i: p.index, half: 'R' });
      } else if (hit('b') && W) leave(W);
      else if (hit('start') && !$('start').disabled) $('start').click();
      if (ch) showRoster();
      const l = W || Lh;
      if (l && hit('l')) cycle(l, -1);
      if (l && hit('r')) cycle(l, 1);
      if (Rh && hit('l2')) cycle(Rh, -1);
      if (Rh && hit('r2')) cycle(Rh, 1);
      continue;
    }
    const box = !$('sheet').hidden ? $('sheet') : $('home'),
      L = [...box.querySelectorAll('button:not([hidden])')],
      i = L.indexOf(document.activeElement);
    if (hit('a') && i >= 0) L[i].click();
    else if (L.length && (hit('u') || hit('l'))) L[(i - 1 + L.length) % L.length].focus();
    else if (L.length && (hit('d') || hit('r'))) L[(i + 1) % L.length].focus();
  }
}

// ---------- frame ----------
const STEP = 1 / 120;
let hudT = 0,
  tick = 0;
function advance(dt) {
  if (!race || paused) return;
  const inp = G.mode === 'show' ? [] : inputs();
  acc += Math.min(dt, 0.1);
  let n = 0;
  while (acc >= STEP && n++ < 12) {
    race.step(STEP, inp);
    acc -= STEP;
    if (G.mode === 'trial' && !race.cars[0].time && race.count <= 0 && ++tick % 8 === 0) {
      const c = race.cars[0];
      G.rec.push(+c.x.toFixed(1), +c.z.toFixed(1), +c.a.toFixed(2));
    }
  }
  for (const e of race.events) handle(e);
  race.events.length = 0;
}
function loop(t) {
  requestAnimationFrame(loop);
  const dt = last ? Math.min(0.25, (t - last) / 1000) : 0.016;
  last = t;
  padMenu();
  if (!race || busy) return;
  try {
    frame(dt);
  } catch (e) {
    if (!loop.told) {
      loop.told = 1;
      console.error(e);
    }
  }
}
function frame(dt) {
  if (!paused && !(G.done && G.mode !== 'show')) advance(dt);
  const show = G.mode === 'show',
    shared = G.mode === 'duel',
    me = race.cars[0];
  const land = innerWidth > innerHeight;
  const menuShift = show && !$('home').hidden;
  if (menuShift && innerWidth >= 720 && land) {
    view.cam.setViewOffset(innerWidth, innerHeight, -innerWidth * 0.2, 0, innerWidth, innerHeight);
  } else if (menuShift) view.cam.setViewOffset(innerWidth, innerHeight, 0, innerHeight * 0.27, innerWidth, innerHeight);
  else if (view.cam.view?.enabled) view.cam.clearViewOffset();
  const L = shared || show ? leader() : me;
  const targets = shared ? [L, ...race.cars.filter(c => c !== L && c.state === 'run')] : [L];
  if (!$('sheet').hidden && !paused && !show && G.done) return;
  view.frame(paused ? 0 : dt, {
    targets,
    shared,
    wide: false,
    squeeze: clamp(((G.roundT || 0) - SQ()) / (G.big ? 20 : 24), 0, 1.15),
  });
  if (show || paused) return;
  if (G.mode === 'trial' && G.best) {
    const i = Math.min(G.best.g.length / 3 - 1, Math.floor(race.clock * 15)) * 3,
      g = G.best.g;
    view.ghostAt(g[i], g[i + 1], g[i + 2], race.count <= 0);
  }
  if (shared && !G.done) sharedRules(dt);
  if (G.done) return;
  if (G.ended) {
    G.ended -= dt;
    if (G.ended <= 0) {
      finish();
      return;
    }
  }
  G.humans.forEach((c, i) => snd.engine(i, clamp(Math.abs(c.vf || 0) / c.V.top, 0, 1.1), c.slip, c.state === 'run'));
  if (msgT > 0 && (msgT -= dt) <= 0) {
    $('msg').textContent = '';
  }
  if (toastT > 0 && (toastT -= dt) <= 0) $('toast').style.opacity = 0;
  if (shared)
    [...$('tags').children].forEach((b, i) => {
      const c = race.cars[i],
        v = c.state === 'run';
      b.style.display = v ? '' : 'none';
      if (v) {
        const [x, y] = view.screen(c);
        b.style.left = x + 'px';
        b.style.top = y - 14 + 'px';
      }
    });
  if ((hudT -= dt) > 0) return;
  hudT = 0.08;
  const g = $('map').getContext('2d');
  g.clearRect(0, 0, 224, 224);
  g.drawImage(G.mapBase, 0, 0);
  for (const c of [...race.cars].reverse())
    if (c.state !== 'out') {
      g.beginPath();
      g.arc(G.mapT.X(c.x), G.mapT.Y(c.z), c.human ? 11 : 8, 0, 7);
      g.fillStyle = c.color;
      g.fill();
      g.lineWidth = 3;
      g.strokeStyle = '#1d1420';
      g.stroke();
    }
  if (!shared) {
    const p = race.order().indexOf(me) + 1;
    const h = G.mode === 'trial' ? '' : `${p}<span>${nth(p)}</span>`;
    if ($('pos').innerHTML !== h) $('pos').innerHTML = h;
    $('info').innerHTML =
      `Lap ${clamp(me.lap + 1, 1, race.laps)}/${race.laps}<br>${fmt(me.time || race.clock || 0.001)}${G.best ? `<br>Best ${fmt(G.best.t)}` : ''}`;
    const nb = $('trick');
    nb.style.setProperty('--p', me.charge * 100 + '%');
    nb.classList.toggle('full', me.charge >= 1);
  }
}
globalThis.__crumb = {
  roster,
  join,
  inputs,
  padMenu,
  view,
  S,
  begin,
  home,
  setup,
  frame,
  stop: () => {
    last = 0;
  },
  get race() {
    return race;
  },
  get G() {
    return G;
  },
  worldById,
  DRIVERS,
  play,
  champ,
  gpHome,
  gpCup,
};
(async () => {
  view.calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  try {
    await view.init($('cv'));
  } catch (e) {
    console.error(e);
    loading(
      '3D graphics aren’t available',
      'This browser can’t start WebGPU or WebGL 2. Try an up-to-date Chrome, Edge, Safari or Firefox.',
      true,
    );
    return;
  }
  if (!location.hash.includes('test')) requestAnimationFrame(loop);
  const go = location.hash.slice(1),
    m = go.match(/^race-([a-z]+)-([A-Z0-9]{1,12})-([012])$/); // e.g. #race-sink-TOAST-1, #gp-bath, #players
  await home();
  if (m && worldById(m[1])) {
    S.world = m[1];
    S.seed = m[2];
    S.len = +m[3];
    setup('quick');
  } else if (/^gp-/.test(go) && CUPS[go.slice(3)] && !store.get('gprun2')) gpCup(go.slice(3));
  else if (/^gp/.test(go)) gpHome();
  else if (go === 'players') setup('duel');
  // Drop menu links from the address, so the same app shortcut works twice. Race links stay, ready to share.
  if (/^(gp|players)/.test(go)) history.replaceState(null, '', location.pathname + location.search);
  // App shortcuts and links can arrive while the game is open. Follow them, but never interrupt a race.
  addEventListener('hashchange', () => G?.mode === 'show' && location.reload());
})();
