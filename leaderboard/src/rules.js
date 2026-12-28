// Works out scores from race results. Scores sent by the browser are never used.
import { CUPS, POINTS, bonusFor } from './cups.js';
import { RegExpMatcher, englishDataset, englishRecommendedTransformers } from 'obscenity';

export const DRIVERS = ['dot', 'baz', 'nan', 'pip', 'olga', 'moss', 'gus', 'fitz'];
const FASTEST = 0.7; // refuse times more than 30% quicker than the quickest computer driver
const rude = new RegExpMatcher({ ...englishDataset.build(), ...englishRecommendedTransformers });

export function cleanName(raw) {
  if (typeof raw !== 'string') return null;
  const name = raw.normalize('NFKC').replace(/\s+/g, ' ').trim();
  if (!name || [...name].length > 12 || !/^[\p{L}\p{M}\p{N} '’._-]+$/u.test(name) || !/[\p{L}\p{N}]/u.test(name))
    return null;
  return rude.hasMatch(name) || rude.hasMatch(name.replace(/[ ._'’-]/g, '')) ? null : name;
}

// results: [{ order: [driver ids, first to last], time: seconds }], one per race. Throws a string if they can't be real.
export function scoreRun(cup, me, results) {
  const races = CUPS[cup];
  if (!Array.isArray(results) || results.length !== races.length) throw 'wrong number of races';
  const field = results[0]?.order,
    totals = {};
  let time = 0,
    bonus = 0;
  if (
    !Array.isArray(field) ||
    field.length !== 4 ||
    new Set(field).size !== 4 ||
    !field.includes(me) ||
    field.some(d => !DRIVERS.includes(d))
  )
    throw 'bad finishing order';
  results.forEach((r, i) => {
    if (
      !Array.isArray(r?.order) ||
      r.order.length !== 4 ||
      new Set(r.order).size !== 4 ||
      r.order.some(d => !field.includes(d))
    )
      throw 'bad finishing order';
    if (typeof r.time !== 'number' || !(r.time >= races[i].par * FASTEST) || r.time > 3600) throw 'impossible time';
    const t = Math.round(r.time * 100) / 100;
    r.order.forEach((d, p) => (totals[d] = (totals[d] || 0) + POINTS[p]));
    time += t;
    bonus += bonusFor(races[i].par, t);
  });
  const better = field.filter(d => d !== me && totals[d] > totals[me]).length; // ties go to the player, as in the game
  return {
    points: totals[me],
    score: totals[me] * 100 + bonus,
    time: Math.round(time * 100) / 100,
    medal: Math.max(0, 3 - better),
  };
}
