// Shared-screen rounds: who is out, who scores, and when the match is won.
import { scoreRound } from './rules.js';
import { sfx } from './audio.js';
import { G, newSeed, race, view } from './game.js';
import { result } from './menus.js';
import { begin } from './race.js';
import { say, score, toast } from './hud.js';

export const SQ = () => (G.big ? 7 : 9); // seconds before the view starts closing in

export const leader = () =>
  race.cars.filter(c => c.state === 'run').sort((a, b) => b.dist - a.dist)[0] ||
  race.cars.filter(c => c.state !== 'out').sort((a, b) => b.dist - a.dist)[0] ||
  race.cars[0];

export function sharedRules(dt) {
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
    scoreRound(G, race.cars, w, G.outs);
    if (G.round === 11 && G.won == null) toast('Last round');
    sfx.point();
    score();
    say(`${w.human ? 'Player ' + (w.k + 1) : w.name} scores`, 'pop', 1.2);
    G.over = G.won != null ? 2 : 1.3;
  }
}
