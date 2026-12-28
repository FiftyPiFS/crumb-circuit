// Seeded track generator. Routes a course across one of the fixed rooms in plans.js.
// No rendering in here, so it also runs under Node for testing.
(() => {
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const hash = s => {
    let h = 2166136261;
    for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    return h >>> 0;
  };
  const rng = seed => {
    let a = typeof seed === 'number' ? seed >>> 0 : hash(seed);
    const f = () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    f.range = (lo, hi) => lo + f() * (hi - lo);
    f.int = (lo, hi) => Math.floor(f.range(lo, hi + 1));
    f.pick = a => a[Math.floor(f() * a.length)];
    f.sign = () => (f() < 0.5 ? -1 : 1);
    f.shuffle = a => {
      a = a.slice();
      for (let i = a.length; i > 1;) {
        const j = Math.floor(f() * i--);
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    };
    return f;
  };

  // Every collider, pit and table is a rounded box: {x,z,a,hx,hz,r}. A circle has hx=hz=0.
  const sd = (b, x, z) => {
    const dx = x - b.x,
      dz = z - b.z,
      c = Math.cos(b.a || 0),
      s = Math.sin(b.a || 0);
    const qx = Math.abs(dx * c + dz * s) - b.hx,
      qz = Math.abs(-dx * s + dz * c) - b.hz;
    return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - b.r;
  };

  // 1. Grow a random blob of grid cells that never pinches or encloses a hole.
  //    Its outline is a loop that cannot cross itself: hairpins and parallel straights come free.
  function blobOutline(R, size, plan) {
    const W = plan.cols.length - 1,
      H = plan.rows.length - 1,
      cells = new Set(),
      key = (x, y) => x + y * 100;
    const has = (x, y) => cells.has(key(x, y));
    const ring = [
      [0, -1],
      [1, -1],
      [1, 0],
      [1, 1],
      [0, 1],
      [-1, 1],
      [-1, 0],
      [-1, -1],
    ];
    const simple = (x, y) => {
      const f = ring.map(([a, b]) => has(x + a, y + b));
      let runs = 0;
      for (let i = 0; i < 8; i += 2) if (f[i] && !(f[(i + 7) % 8] && f[(i + 6) % 8])) runs++;
      for (let i = 1; i < 8; i += 2) if (f[i] && !f[i - 1] && !f[(i + 1) % 8]) return false;
      return runs === 1;
    };
    const barred = new Set(plan.not);
    let x0, y0;
    do {
      x0 = R.int(0, W - 1);
      y0 = R.int(0, H - 1);
    } while (barred.has(x0 + ',' + y0));
    cells.add(key(x0, y0));
    for (let t = 0; cells.size < size && t < 4000; t++) {
      const x = R.int(0, W - 1),
        y = R.int(0, H - 1);
      if (has(x, y) || barred.has(x + ',' + y) || !simple(x, y)) continue;
      const n = has(x + 1, y) + has(x - 1, y) + has(x, y + 1) + has(x, y - 1);
      if (n > 1 && R() < 0.8) continue; // prefer spindly blobs: more corners
      cells.add(key(x, y));
    }
    const next = new Map();
    for (const k of cells) {
      const y = Math.floor(k / 100),
        x = k % 100;
      if (!has(x, y - 1)) next.set(key(x, y), [x + 1, y]);
      if (!has(x + 1, y)) next.set(key(x + 1, y), [x + 1, y + 1]);
      if (!has(x, y + 1)) next.set(key(x + 1, y + 1), [x, y + 1]);
      if (!has(x - 1, y)) next.set(key(x, y + 1), [x, y]);
    }
    const first = next.keys().next().value,
      pts = [];
    let p = [first % 100, Math.floor(first / 100)];
    do {
      pts.push(p);
      p = next.get(key(p[0], p[1]));
    } while (p && key(p[0], p[1]) !== first && pts.length < 200);
    return pts.filter((q, i) => {
      const a = pts.at(i - 1),
        b = pts[(i + 1) % pts.length];
      return !((a[0] === q[0] && b[0] === q[0]) || (a[1] === q[1] && b[1] === q[1]));
    });
  }

  function resample(P, step) {
    const n = P.length,
      cum = [0];
    for (let i = 0; i < n; i++) {
      const a = P[i],
        b = P[(i + 1) % n];
      cum.push(cum[i] + Math.hypot(b[0] - a[0], b[1] - a[1]));
    }
    const L = cum[n],
      m = Math.round(L / step),
      out = [];
    for (let i = 0, j = 0; i < m; i++) {
      const s = (i / m) * L;
      while (cum[j + 1] < s) j++;
      const a = P[j % n],
        b = P[(j + 1) % n],
        t = (s - cum[j]) / (cum[j + 1] - cum[j] || 1);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
    return out;
  }

  const STEP = 2;
  function centreline(R, cfg, size, plan) {
    const corner = blobOutline(R, size, plan),
      gx = plan.cols,
      gy = plan.rows,
      j = plan.loose || 4.5;
    const V = corner.map(([x, y]) => [gx[x] + R.range(-j, j), gy[y] + R.range(-j, j)]);
    const P = [];
    V.forEach((p, i) => {
      const a = V.at(i - 1),
        b = V[(i + 1) % V.length];
      const la = Math.hypot(a[0] - p[0], a[1] - p[1]),
        lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
      // leave a long straight wherever the track has a gap or a wall to cross
      const c = R.range(24, 45),
        room = l => l * 0.49 - (l > 74 ? 21 : 0),
        t = Math.min(c, room(la), room(lb));
      const A = [p[0] + ((a[0] - p[0]) * t) / la, p[1] + ((a[1] - p[1]) * t) / la],
        B = [p[0] + ((b[0] - p[0]) * t) / lb, p[1] + ((b[1] - p[1]) * t) / lb];
      for (let k = 0; k <= 10; k++) {
        const u = k / 10,
          v = 1 - u;
        P.push([v * v * A[0] + 2 * u * v * p[0] + u * u * B[0], v * v * A[1] + 2 * u * v * p[1] + u * u * B[1]]);
      }
    });
    let Q = resample(P, STEP);
    const n = Q.length,
      amp = cfg.wobble * R.range(0.4, 1),
      w1 = R.int(5, 9),
      w2 = R.int(10, 15),
      p1 = R() * TAU,
      p2 = R() * TAU;
    Q = Q.map((q, i) => {
      const a = Q.at(i - 1),
        b = Q[(i + 1) % n],
        l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const o = amp * (Math.sin((i / n) * TAU * w1 + p1) + 0.6 * Math.sin((i / n) * TAU * w2 + p2));
      return [q[0] - ((b[1] - a[1]) / l) * o, q[1] + ((b[0] - a[0]) / l) * o];
    });
    for (let k = 0; k < 5; k++)
      Q = Q.map((q, i) => {
        const a = Q.at(i - 1),
          b = Q[(i + 1) % n];
        return [(a[0] + q[0] * 2 + b[0]) / 4, (a[1] + q[1] * 2 + b[1]) / 4];
      });
    if (R() < 0.5) Q.reverse();
    return resample(Q, STEP);
  }

  function measure(Q) {
    const n = Q.length,
      a = new Float32Array(n),
      k = new Float32Array(n);
    const x = Float32Array.from(Q, q => q[0]),
      z = Float32Array.from(Q, q => q[1]);
    for (let i = 0; i < n; i++) {
      const p = (i + n - 1) % n,
        q = (i + 1) % n;
      a[i] = Math.atan2(z[q] - z[p], x[q] - x[p]);
    }
    for (let i = 0; i < n; i++) {
      let d = a[(i + 2) % n] - a[(i + n - 2) % n];
      d = Math.atan2(Math.sin(d), Math.cos(d));
      k[i] = d / (4 * STEP);
    }
    return { n, x, z, a, k };
  }

  function generate(cfg, seed, size) {
    for (let attempt = 0; attempt < 900; attempt++) {
      const t = tryTrack(cfg, rng(cfg.id + ':' + seed + ':' + attempt), size || 0, attempt);
      if (t) {
        t.seed = seed;
        t.attempt = attempt;
        return t;
      }
    }
    throw Error('no track');
  }

  function tryTrack(cfg, R, size, attempt) {
    const plan = globalThis.Plans[cfg.id],
      table = { x: 0, z: 0, a: 0, hx: plan.hx - plan.r, hz: plan.hz - plan.r, r: plan.r };
    let Q = centreline(R, cfg, Math.min(size || R.int(6, 14), plan.most || 99), plan);
    let m = measure(Q);
    const n = m.n,
      W = cfg.width;
    if (n * STEP < 430 || n * STEP > 3400) return null;
    for (let i = 0; i < n; i++) if (Math.abs(m.k[i]) > 1 / (W * 0.5 + 2)) return null;
    for (let i = 0; i < n; i += 2)
      for (let j = i + 24; j < n; j += 2) {
        if (n - j + i < 24) continue;
        if (Math.hypot(m.x[i] - m.x[j], m.z[i] - m.z[j]) < W + 13) return null;
      }
    for (let i = 0; i < n; i += 2) if (sd(table, m.x[i], m.z[i]) > -W / 2 - 1) return null;
    // The places where the track has something to cross: one long gap, or the walls of the house.
    const seams = plan.walls || (plan.gap ? [{ from: -999, to: 999, ...plan.gap }] : []),
      side = (w, x, z) => (w.x != null ? x - w.x : z - w.z),
      along = (w, x, z) => {
        const u = w.x != null ? z : x;
        return u > w.from && u < w.to;
      };
    // 2. Start line goes in the calmest stretch.
    let best = 1e9,
      s0 = 0;
    for (let i = 0; i < n; i++) {
      let c = 0;
      for (let j = -20; j < 12; j++) c += Math.abs(m.k[(i + j + n) % n]);
      for (let j = -26; j < 26; j += 4) {
        const q = (i + j + n) % n;
        if (seams.some(w => along(w, m.x[q], m.z[q]) && Math.abs(side(w, m.x[q], m.z[q])) < 9)) c += 1;
      }
      if (c < best) {
        best = c;
        s0 = i;
      }
    }
    Q = Q.slice(s0).concat(Q.slice(0, s0));
    m = measure(Q);
    const T = {
      ...m,
      step: STEP,
      L: n * STEP,
      W,
      cfg,
      R,
      plan,
      table,
      ramps: [],
      pits: [],
      planks: [],
      patches: [],
      solids: (plan.solids || []).slice(),
      loose: [],
      props: [],
      movers: [],
      pulls: [],
      waters: plan.waters || [],
      chasms: [],
    };
    T.wet = (x, z, pad = 0) => T.waters.some(w => sd(w, x, z) < pad);
    T.at = (i, off = 0) => {
      i = ((Math.round(i) % n) + n) % n;
      return { x: m.x[i] - Math.sin(m.a[i]) * off, z: m.z[i] + Math.cos(m.a[i]) * off, a: m.a[i], i };
    };
    T.distTo = (x, z) => {
      let d = 1e9;
      for (let i = 0; i < n; i += 2) d = Math.min(d, (x - m.x[i]) ** 2 + (z - m.z[i]) ** 2);
      return Math.sqrt(d);
    };

    // 3. Racing line: lean toward the inside of each bend, smoothed.
    const line = new Float32Array(n),
      unsafe = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      let c = 0;
      for (let j = -8; j <= 8; j++) c += m.k[(i + j + n) % n];
      line[i] = clamp((c / 17) * 90, -1, 1) * (W / 2 - 3.4);
    }
    T.line = line;
    T.unsafe = unsafe;
    const bend = (i, lo, hi) => {
      let c = 0;
      for (let j = lo; j <= hi; j++) c = Math.max(c, Math.abs(m.k[(i + j + n) % n]));
      return c;
    };
    const steer = (i, lo, hi, off) => {
      for (let j = lo - 8; j <= hi + 4; j++) {
        const e = clamp(Math.min(j - lo + 8, hi + 4 - j) / 6, 0, 1),
          q = (i + j + n) % n;
        line[q] += (off - line[q]) * e;
      }
    };
    const mark = (i, lo, hi) => {
      for (let j = lo; j <= hi; j++) unsafe[(i + j + n) % n] = 1;
    };

    // 4. Cross the gap by ramp or bridge, and the walls by doorway or window. Each crossing must be square and straight.
    const taken = new Uint8Array(n),
      hold = (i, lo, hi) => {
        for (let j = lo; j <= hi; j++) taken[(i + j + n) % n] = 1;
      };
    const atS = s => {
      const f = s / STEP,
        a = T.at(Math.floor(f)),
        b = T.at(Math.floor(f) + 1),
        t = f - Math.floor(f);
      return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, a: a.a };
    };
    const room = cfg.rooms && Object.fromEntries(cfg.rooms.map(r => [r.id, r])),
      zoneAt = (x, z) => {
        if (!room) return cfg;
        const a = plan.areas.find(a => x >= a.x0 && x < a.x1 && z >= a.z0 && z < a.z1);
        return room[(a || plan.areas[0]).id];
      };
    T.zoneAt = zoneAt;
    T.zw = Array.from({ length: n }, (_, i) => zoneAt(m.x[i], m.z[i]));
    if (room) {
      const seen = new Set(T.zw);
      if (seen.size < 6 || !seen.has(room.cavity) || !(seen.has(room.garden) || seen.has(room.sand))) return null;
    }
    T.doors = [];
    T.walls = [];
    const half = 6.5;
    let bad = false;
    for (const w of seams) {
      const X = [];
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n,
          a = side(w, m.x[i], m.z[i]),
          b = side(w, m.x[j], m.z[j]);
        if (a * b > 0 || a === b || !along(w, m.x[i], m.z[i])) continue;
        const sq = Math.abs(w.x != null ? Math.cos(m.a[i]) : Math.sin(m.a[i]));
        if (i < 20 || i > n - 22) return null;
        if (plan.walls ? sq < 0.95 || bend(i, -3, 4) > 0.045 : sq < 0.97 || bend(i, -8, 10) > 0.03) return null;
        X.push((i + a / (a - b)) * STEP);
      }
      const reach = W / 2 + (plan.walls ? 4 : half + 2);
      for (let i = 0; i < n; i++)
        if (
          along(w, m.x[i], m.z[i]) &&
          Math.abs(side(w, m.x[i], m.z[i])) < reach &&
          !X.some(x => Math.abs(x / STEP - i) < 13)
        )
          return null;
      if (plan.gap) {
        if (X.length < 2) return null;
        const pit = { x: w.x || 0, z: w.z || 0, a: w.x != null ? 0 : Math.PI / 2, hx: half, hz: 900, r: 0, chasm: 1 };
        T.pits.push(pit);
        T.chasms.push(pit);
      }
      X.forEach((s, k) => {
        if (bad) return;
        const i = Math.round(s / STEP),
          c = atS(s);
        if (plan.gap) {
          hold(i, -14, 16);
          if (R() < 0.72) {
            T.ramps.push({ ...atS(s - half - 8.6), len: 8, hw: W / 2 - 1, h: 2.6, big: 1 });
            steer(i, -10, 9, 0);
            mark(i, -15, 9);
          } else {
            T.planks.push({ x: c.x, z: c.z, a: c.a, hx: half + 3.4, hz: R.range(4, 5), r: 0 });
            steer(i, -9, 8, 0);
            mark(i, -9, 9);
          }
          return;
        }
        // Doorways and windows are the usual ways through a wall. The hollow wall has mouse holes, and now and then
        // there is a cat flap, a hamster tube or a hole somebody has knocked through.
        let way =
          w.kind === 'cavity' || (w.kind === 'outside' && Math.abs(c.z) < 30)
            ? 'mouse'
            : w.kind === 'fence'
              ? 'gate'
              : w.kind === 'outside'
                ? k === 0
                  ? 'window'
                  : R.pick(['window', 'window', 'flap', 'flap', 'breach'])
                : R() < 0.6
                  ? 'door'
                  : R.pick(['tube', 'tube', 'breach']);
        if (way === 'tube' && bend(i, -8, 8) > 0.02) way = 'door';
        const leap = way === 'window';
        if (leap && bend(i, -9, 9) > 0.03) return (bad = true);
        hold(i, leap ? -10 : -5, leap ? 14 : 6);
        T.doors.push({ i: i + 2, x: c.x, z: c.z, a: c.a, w: T.zw[(i + 3) % n], way });
        steer(i, leap ? -8 : -4, leap ? 7 : 3, 0);
        mark(i, leap ? -10 : -3, leap ? 9 : 3);
        if (way === 'tube')
          for (const q of [-1, 1]) {
            const u = q * (W / 2 + 1.8);
            T.solids.push({
              x: c.x - Math.sin(c.a) * u,
              z: c.z + Math.cos(c.a) * u,
              a: c.a,
              hx: 12,
              hz: 0,
              r: 0.7,
              h: 7,
            });
          }
        if (leap) {
          const out = T.zw[(i + n - 3) % n];
          T.ramps.push({ ...atS(s - 11.2), len: 9, hw: W / 2 - 1, h: 2.8, big: 1, w: out });
          T.ramps.push({ ...atS(s - 2.25), len: 4.5, hw: W / 2, h: 2.8, h0: 2.8, sill: 1 });
        }
      });
      if (bad) return null;
      if (plan.walls) {
        const holes = X.map(s => {
          const c = atS(s);
          return w.x != null ? c.z : c.x;
        }).sort((a, b) => a - b);
        let from = w.from;
        for (const u of [...holes, null]) {
          const to = u == null ? w.to : u - W / 2 - 1.6;
          if (to - from > 1) {
            const h = (to - from) / 2 - 1.2,
              c = (from + to) / 2,
              b = w.x != null ? { x: w.x, z: c, hx: 0, hz: h } : { x: c, z: w.z, hx: h, hz: 0 };
            const solid = { ...b, a: 0, r: 1.2, h: w.kind === 'fence' ? 3 : 7 };
            T.solids.push(solid);
            T.walls.push({ ...solid, kind: w.kind });
          }
          from = u + W / 2 + 1.6;
        }
      }
    }
    T.doors.sort((a, b) => a.i - b.i);
    // Pockets and plugholes stay where the room has them. If one is on the track, the computer drivers steer round it.
    for (const p of plan.holes || []) {
      T.pits.push({ x: p.x, z: p.z, a: 0, hx: 0, hz: 0, r: p.r, round: 1, pocket: p.pocket });
      if (!p.pocket) T.pulls.push({ x: p.x, z: p.z, r: p.r + 6, f: cfg.suction || 0 });
      let d = 1e9,
        at = 0;
      for (let i = 0; i < n; i++) {
        const q = Math.hypot(p.x - m.x[i], p.z - m.z[i]);
        if (q < d) {
          d = q;
          at = i;
        }
      }
      if (d > W / 2 + p.r + 1) continue;
      if (at < 16 || at > n - 12) return null;
      const lat = -(p.x - m.x[at]) * Math.sin(m.a[at]) + (p.z - m.z[at]) * Math.cos(m.a[at]);
      steer(at, -5, 5, -(Math.sign(lat) || 1) * (W / 2 - 4));
      mark(at, -7, 5);
      hold(at, -8, 6);
    }
    // A prop with a mass can be shunted about; one without is a fixture.
    const sized = (d, s) => d.map((v, i) => (i < 4 ? v * s : v)),
      small = plan.size || 1;
    const add = (name, [hx, hz, r, h, mass, roll], x, z, a, w = cfg, s = 1) => {
      const p = { name, x, z, a, v: R.int(0, 1), w, s };
      T.props.push(p);
      if (mass) {
        p.loose = T.loose.length;
        T.loose.push({ name, x, z, a, r: r + Math.max(hx, hz) * 0.6, h, mass, roll: !!roll });
      } else T.solids.push({ x, z, a, hx, hz, r, h });
    };
    // 5. Hazards, drawn from this world's own weighted deck.
    const deckOf = c => {
        const deck = [];
        for (const [k, w] of Object.entries(c.hazards)) for (let i = 0; i < w; i++) deck.push(k);
        return deck;
      },
      decks = new Map();
    let last = '',
      i = 34;
    while (i < n - 34) {
      let clash = false;
      for (let j = -7; j <= 17; j++) if (taken[(i + j + n) % n]) clash = true;
      if (clash) {
        i += 4;
        continue;
      }
      const C = T.zw[i];
      if (!decks.has(C)) decks.set(C, deckOf(C));
      const deck = decks.get(C);
      let type = R.pick(deck);
      if (type === last) type = R.pick(deck);
      if (T.waters.some(w => Math.abs(sd(w, m.x[i], m.z[i])) < 9)) {
        i += 4;
        continue;
      }
      const straight = bend(i, -7, 20) < 0.019;
      if (type === 'jump' && !straight) type = 'block';
      if (type === 'patch' && !C.patches) type = 'block';
      if (T.wet(m.x[i], m.z[i])) type = 'none';
      let used = 0;
      if (type === 'none') used = 6;
      else if (type === 'jump') {
        const off = R.sign() * R.range(0, W / 2 - 5);
        T.ramps.push({ ...T.at(i, off), i, len: 7, hw: R.range(3.4, 5), h: 1.7 });
        mark(i, -4, 6);
        used = 12;
      } else if (type === 'patch') {
        const P = R.pick(C.patches),
          side = R.sign(),
          off = side * R.range(0, W / 2 - 1),
          q = T.at(i, off);
        T.patches.push({ ...q, r: R.range(2.8, 5.4), kind: P.kind, color: P.color, seed: R() });
        if (P.kind === 'sticky') steer(i, -2, 2, -side * (W / 2 - 4));
        used = 5;
      } else if (type === 'mover') {
        const q = T.at(i);
        T.movers.push({
          x: q.x,
          z: q.z,
          a: q.a,
          amp: W / 2 - 1.5,
          w: R.range(0.7, 1.3),
          ph: R() * TAU,
          r: C.mover.r,
          h: C.mover.h,
          w0: C,
        });
        mark(i, -3, 3);
        used = 7;
      } else {
        const side = R.sign(),
          k = R.int(1, 3);
        for (let j = 0; j < k; j++) {
          const name = R.pick(C.blocks),
            d = sized(C.props[name], small),
            q = T.at(i + j * 2, side * (W / 2 - 1.2 - j * R.range(1.6, 2.6)));
          add(name, d, q.x, q.z, R() * TAU, C, small);
        }
        steer(i, -3, 3 + k * 2, -side * (W / 2 - 4.5));
        mark(i, -3, k * 2 + 2);
        used = 6;
      }
      last = type;
      i += used + R.int(C.space[0], C.space[1]);
    }

    // 6. Furnish the room. The furniture never moves from its place; the few loose things land where they like.
    const placed = [];
    const spots = (d, x, z, a) => {
      const [hx, hz, r] = d,
        longX = hx >= hz,
        half = longX ? hx : hz,
        rad = (longX ? hz : hx) + r,
        n = half ? Math.max(1, Math.ceil((half * 2) / Math.max(rad, 1.5))) : 0;
      return Array.from({ length: n + 1 }, (_, q) => {
        const u = n ? half * ((q / n) * 2 - 1) : 0;
        return [
          x + Math.cos(a) * (longX ? u : 0) - Math.sin(a) * (longX ? 0 : u),
          z + Math.sin(a) * (longX ? u : 0) + Math.cos(a) * (longX ? 0 : u),
          rad,
        ];
      });
    };
    const clear = pts =>
      pts.every(
        ([x, z, r]) =>
          sd(table, x, z) < -r - 0.5 &&
          T.distTo(x, z) > W / 2 + 1.8 + r &&
          T.pits.every(p => sd(p, x, z) > r + 0.5) &&
          T.walls.every(p => sd(p, x, z) > r + 0.5),
      );
    for (const [name, x, z, a, id] of plan.items) {
      const Z = id ? room[id] : cfg,
        d = sized(Z.props[name], plan.big),
        pts = spots(d, x, z, a);
      if (!clear(pts)) continue;
      placed.push(...pts);
      add(name, d, x, z, a, Z, plan.big);
    }
    for (let k = 0, t = 0; k < plan.scatter && t < 900; t++) {
      const x = R.range(-1, 1) * plan.hx,
        z = R.range(-1, 1) * plan.hz,
        a = R() * TAU,
        Z = zoneAt(x, z),
        wet = T.wet(x, z),
        names = Object.keys(Z.props).filter(q => Z.props[q][4] && !!Z.floats?.includes(q) === wet);
      if (!names.length) continue;
      const name = R.pick(names),
        d = sized(Z.props[name], small),
        pts = spots(d, x, z, a);
      if (!clear(pts) || pts.some(p => placed.some(o => Math.hypot(o[0] - p[0], o[1] - p[1]) < o[2] + p[2] + 1)))
        continue;
      if (pts.some(p => T.waters.some(w => Math.abs(sd(w, p[0], p[1])) < p[2] + 1.5))) continue;
      placed.push(...pts);
      add(name, d, x, z, a, Z, small);
      k++;
    }
    if (room)
      for (const o of T.ramps) {
        if (o.w) continue;
        o.w = zoneAt(o.x, o.z);
      }
    return T;
  }
  globalThis.TrackGen = { generate, rng, hash, sd, clamp, STEP };
})();
