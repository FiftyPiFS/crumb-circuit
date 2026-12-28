// Grand Prix tracks. Each cup has a short track, a medium one, a short hard one and a long one, chosen by
// racing about 30 candidates for each. par is the quickest computer driver's time in seconds.
export const CUPS = {
  breakfast: [
    { w: 'breakfast', seed: 'R121', size: 5, laps: 3, par: 46.5 },
    { w: 'breakfast', seed: 'R21', size: 9, laps: 3, par: 72 },
    { w: 'breakfast', seed: 'R310', size: 8, laps: 4, par: 100.7 },
    { w: 'breakfast', seed: 'R419', size: 17, laps: 2, par: 90.9 },
  ],
  desk: [
    { w: 'desk', seed: 'R128', size: 5, laps: 3, par: 40.6 },
    { w: 'desk', seed: 'R20', size: 9, laps: 3, par: 68.2 },
    { w: 'desk', seed: 'R327', size: 8, laps: 4, par: 91.2 },
    { w: 'desk', seed: 'R420', size: 17, laps: 2, par: 83.6 },
  ],
  pool: [
    { w: 'pool', seed: 'R126', size: 5, laps: 3, par: 29.6 },
    { w: 'pool', seed: 'R222', size: 9, laps: 3, par: 49.4 },
    { w: 'pool', seed: 'R314', size: 8, laps: 4, par: 58.1 },
    { w: 'pool', seed: 'R42', size: 17, laps: 2, par: 58.7 },
  ],
  bath: [
    { w: 'bath', seed: 'R115', size: 5, laps: 3, par: 50.3 },
    { w: 'bath', seed: 'R220', size: 9, laps: 3, par: 71.3 },
    { w: 'bath', seed: 'R37', size: 8, laps: 4, par: 115.2 },
    { w: 'bath', seed: 'R413', size: 17, laps: 2, par: 108.3 },
  ],
  sand: [
    { w: 'sand', seed: 'R115', size: 5, laps: 3, par: 47.6 },
    { w: 'sand', seed: 'R221', size: 9, laps: 3, par: 87.3 },
    { w: 'sand', seed: 'R316', size: 8, laps: 4, par: 110.5 },
    { w: 'sand', seed: 'R412', size: 17, laps: 2, par: 105.6 },
  ],
  garden: [
    { w: 'garden', seed: 'R113', size: 5, laps: 3, par: 56.1 },
    { w: 'garden', seed: 'R215', size: 9, laps: 3, par: 76.4 },
    { w: 'garden', seed: 'R35', size: 8, laps: 4, par: 107.6 },
    { w: 'garden', seed: 'R413', size: 17, laps: 2, par: 97.7 },
  ],
  bench: [
    { w: 'bench', seed: 'R124', size: 5, laps: 3, par: 40.5 },
    { w: 'bench', seed: 'R215', size: 9, laps: 3, par: 68.2 },
    { w: 'bench', seed: 'R315', size: 8, laps: 4, par: 109 },
    { w: 'bench', seed: 'R47', size: 17, laps: 2, par: 82.5 },
  ],
  carpet: [
    { w: 'carpet', seed: 'R15', size: 5, laps: 3, par: 62.1 },
    { w: 'carpet', seed: 'R217', size: 9, laps: 3, par: 110.4 },
    { w: 'carpet', seed: 'R329', size: 8, laps: 4, par: 143.7 },
    { w: 'carpet', seed: 'R48', size: 17, laps: 2, par: 134.2 },
  ],
  sink: [
    { w: 'sink', seed: 'R116', size: 5, laps: 3, par: 50.8 },
    { w: 'sink', seed: 'R27', size: 9, laps: 3, par: 80.3 },
    { w: 'sink', seed: 'R323', size: 8, laps: 4, par: 97.3 },
    { w: 'sink', seed: 'R416', size: 17, laps: 2, par: 83.6 },
  ],
  pond: [
    { w: 'pond', seed: 'R114', size: 5, laps: 3, par: 50.5 },
    { w: 'pond', seed: 'R228', size: 9, laps: 3, par: 76.6 },
    { w: 'pond', seed: 'R37', size: 8, laps: 4, par: 88.7 },
    { w: 'pond', seed: 'R46', size: 17, laps: 2, par: 88.9 },
  ],
  house: [
    { w: 'breakfast', seed: 'K10', size: 6, laps: 2, par: 38.3 },
    { w: 'desk', seed: 'K7', size: 8, laps: 2, par: 42.6 },
    { w: 'garden', seed: 'K3', size: 7, laps: 2, par: 47.1 },
    { w: 'bath', seed: 'K8', size: 10, laps: 2, par: 60.4 },
    { w: 'pool', seed: 'K6', size: 9, laps: 2, par: 33.7 },
    { w: 'sand', seed: 'K1', size: 11, laps: 2, par: 69.1 },
    { w: 'sink', seed: 'K7', size: 8, laps: 2, par: 50.6 },
    { w: 'bench', seed: 'K9', size: 12, laps: 2, par: 66.2 },
    { w: 'pond', seed: 'K6', size: 10, laps: 2, par: 44.7 },
    { w: 'carpet', seed: 'K7', size: 13, laps: 2, par: 103.1 },
    { w: 'house', seed: 'HOME9', size: 24, laps: 2, par: 128.7 },
  ],
};

// A fingerprint of a cup's tracks. If a track ever changes, its world rankings start afresh.
export const cupVersion = id => {
  let h = 2166136261;
  for (const c of JSON.stringify(CUPS[id])) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return (h >>> 0).toString(36);
};
export const POINTS = [10, 6, 3, 1],
  bonusFor = (par, time) => Math.max(0, Math.round((par - time) * 20));
