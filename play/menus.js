// The main menu, race setup, help and the result screen.
import { ALL, worldById, WORLDS } from './worlds.js';
import { sfx } from './audio.js';
import {
  $,
  bestOf,
  driver,
  DRIVERS,
  esc,
  face,
  fmt,
  G,
  newSeed,
  S,
  setPaused,
  sizeOf,
  store,
  touch,
  trackFor,
  trackName,
} from './game.js';
import { drawMap } from './map.js';
import { back, on, only, opts, seg, sheet } from './ui.js';
import { join, roster, showRoster, usedDrivers } from './players.js';
import { begin } from './race.js';
import * as snd from './audio.js';
import * as world from './world.js';
const { rng, clamp } = TrackGen,
  { VEHICLES } = Sim;

export async function home() {
  setPaused(false);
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

export function setup(mode) {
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

export function play() {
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
export function help() {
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

export const rows = order => order.map(x => ({ ...x, right: x.time ? fmt(x.time) : 'Still racing' }));
export function result(title, note, list, next, f) {
  snd.stopEngines();
  $('hud').hidden = $('pad').hidden = true;
  sheet(
    `<h2>${title}</h2>${note ? `<div>${note}</div>` : ''}<div class="panel"><ul class="stand">${list.map((x, i) => `<li class="${x.human ? 'me' : ''}"><span class="big">${i + 1}</span>${face(x, i < 2 ? 1 : 0)}<span>${x.name}</span><span>${x.right}</span></li>`).join('')}</ul></div><button class="go" id="nx">${next}</button><button class="ghosty" id="bk">Main menu</button>`,
  );
  on('nx', f);
  on('bk', home);
}
