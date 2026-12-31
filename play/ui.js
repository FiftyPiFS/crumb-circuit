// Building blocks for the menus and the loading screen.
import { sfx } from './audio.js';
import { $, O, store } from './game.js';
import * as snd from './audio.js';

export function only(id) {
  for (const x of ['home', 'sheet', 'hud', 'pad']) $(x).hidden = x !== id && !(id === 'hud' && x === 'pad');
}
export function sheet(html) {
  $('sheetIn').innerHTML = html;
  $('sheet').hidden = false;
  $('home').hidden = true;
  $('sheet').scrollTop = 0;
  $('sheetIn').querySelector('.go')?.focus({ preventScroll: true });
}
export const on = (id, f) => {
  const e = $(id);
  if (e)
    e.onclick = ev => {
      snd.wake();
      sfx.ui();
      f(ev);
    };
};

export function opts() {
  $('oSound').textContent = 'Sound ' + (O.sound ? 'on' : 'off');
  $('oMusic').textContent = 'Music ' + (O.music ? 'on' : 'off');
  $('oHelp').textContent = 'Steering help ' + (O.help ? 'on' : 'off');
  $('oTouch').textContent = 'Touch: ' + (O.touch === 'stick' ? 'stick' : 'buttons');
  store.set('options', O);
}
export const seg = (name, items, cur) =>
  `<div class="seg" data-n="${name}">${items.map(([v, l]) => `<button data-v="${v}" aria-pressed="${String(v) === String(cur)}">${l}</button>`).join('')}</div>`;
export const back = '<button id="bk" class="ghosty">Back</button>';

// Words for the loading screen in index.html. `stuck` stops the penguin when something went wrong.
export function loading(title, line, stuck = false) {
  $('loadT').textContent = title;
  $('loadP').textContent = line;
  $('load').classList.toggle('stuck', stuck);
  if (stuck) $('loadT').classList.remove('brand');
}
