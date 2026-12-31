// Championship: twelve races, three lives, rivals who get knocked out.
import { worldById, WORLDS } from './worlds.js';
import { champRace, champTrack, newChamp, RACES } from './rules.js';
import { sfx } from './audio.js';
import { $, driver, DRIVERS, esc, face, G, newSeed, S, store, trackFor, trackName } from './game.js';
import { drawMap } from './map.js';
import { back, on, sheet } from './ui.js';
import { home, result, rows } from './menus.js';
import { begin } from './race.js';
const { clamp } = TrackGen,
  { VEHICLES } = Sim;

export function champ() {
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
    const c = newChamp(
      newSeed(),
      S.driver,
      DRIVERS.map(d => d.id),
      WORLDS.map(w => w.id),
    );
    store.set('champ', c);
    champCard(c);
  });
}

const lives = n =>
  `<span class="life" aria-label="${n} lives">${[0, 1, 2, 3, 4]
    .slice(0, Math.max(3, n))
    .map(i => `<i class="${i < n ? '' : 'off'}"></i>`)
    .join('')}</span>`;
export function champCard(c) {
  const { id, seed, size } = champTrack(c),
    w = worldById(id),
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
export function champDone(order) {
  const c = G.cfg.champ,
    { place, life, out, inn, over } = champRace(c, order);
  if (over) store.set('champ', null);
  if (over && place <= 2) {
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
  if (over) {
    sfx.lose();
    return result('Out of lives', `You reached race ${c.race + 1} of ${RACES}.`, rows(order), 'Try again', champ);
  }
  store.set('champ', c);
  const note =
    place > 2
      ? `You need first or second to go through. ${c.lives} ${c.lives === 1 ? 'life' : 'lives'} left.`
      : (life ? 'Three wins in a row: extra life. ' : '') +
        (out ? `${driver(out).name} is out. ${driver(inn).name} takes their place.` : '');
  result(
    ['You won!', 'You’re through', 'Third place', 'Fourth place'][place - 1],
    note,
    rows(order),
    place <= 2 ? 'Next race' : 'Race it again',
    () => champCard(c),
  );
}
