// Starts the game and connects the main menu.
import { worldById } from './worlds.js';
import { CUPS } from './cups.js';
import { $, DRIVERS, G, O, race, S, store, view } from './game.js';
import { loading, on, opts } from './ui.js';
import { help, home, play, setup } from './menus.js';
import { join, roster } from './players.js';
import { champ } from './champ.js';
import { gpCup, gpHome } from './gp.js';
import { begin } from './race.js';
import { inputs, padMenu } from './controls.js';
import { clock, frame, loop } from './loop.js';
import * as snd from './audio.js';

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
    clock.last = 0;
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
