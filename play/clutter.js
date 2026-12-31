// Things on and beside the track: markers, litter, household objects and whatever crosses the road.
import * as THREE from 'three/webgpu';
import { Kit } from './worlds.js';
import { COL, E, M, Q, S1, V1, V2 } from './scratch.js';
const PI = Math.PI,
  TAU = PI * 2;

// Edge markers you can plough through.
export function buildMarkers(view, T, R) {
  const n = T.n;
  const spots = [];
  for (const s of [-1, 1]) {
    let lx = 1e9,
      lz = 1e9;
    for (let i = 0; i < n; i += 0.5) {
      const Z = T.zw[Math.floor(i)],
        g = Z.edge.gap,
        p = view.lerpAt(i, (s * T.W) / 2);
      if (Math.hypot(p.x - lx, p.z - lz) < g) continue;
      lx = p.x;
      lz = p.z;
      if (i > n - 1.5) continue;
      if (T.pits.some(o => TrackGen.sd(o, p.x, p.z) < 0.9)) continue;
      if (T.ramps.some(r => Math.hypot(r.x - p.x, r.z - p.z) < 4 && r.hw > 7)) continue;
      spots.push({
        x: p.x,
        y: 0,
        z: p.z,
        a: p.a + (Z.id === 'breakfast' ? R() * 6 : 0),
        Z,
        rx: 0,
        rz: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        live: 0,
      });
    }
  }
  const egs = {},
    edgeOf = Z => {
      if (!egs[Z.id]) {
        const k = new Kit();
        Z.edge.build(k);
        egs[Z.id] = k.done();
      }
      return egs[Z.id];
    };
  view.spots = spots;
  view.edges = [];
  for (let i = 0, e; i < spots.length; i = e) {
    const Z = spots[i].Z;
    e = i;
    while (e < spots.length && e < i + 64 && spots[e].Z === Z) e++;
    const eg = edgeOf(Z),
      L = spots.slice(i, e),
      m = view.inst(eg, L.length, view.toy, true);
    L.forEach((p, j) => {
      p.m = m;
      p.j = j;
      m.setColorAt(j, COL.set(R.pick(Z.edge.tint)));
      view.put(m, j, p.x, 0, p.z, p.a);
    });
    view.bound(m, L);
    view.edges.push(m);
  }
}

// Scattered crumbs, shavings and grass.
export function buildLitter(view, T, W, R, zones) {
  const t = T.table,
    rooms = !!W.rooms;
  for (const Z of zones) {
    const lk = new Kit();
    Z.litter.build(lk);
    const lm = view.inst(lk.done(), Z.litter.n, view.matte);
    let k = 0;
    for (let q = 0; q < Z.litter.n * (rooms ? 12 : 6) && k < Z.litter.n; q++) {
      const x = t.x + R.range(-1, 1) * (t.hx + 4),
        z = t.z + R.range(-1, 1) * (t.hz + 4);
      if (
        T.distTo(x, z) < T.W / 2 + 1 ||
        T.pits.some(o => TrackGen.sd(o, x, z) < 0.5) ||
        T.wet(x, z, 2) ||
        (rooms && T.zoneAt(x, z) !== Z)
      )
        continue;
      view.put(lm, k++, x, 0, z, R() * TAU, R.range(0.7, 1.5));
    }
    lm.count = k;
  }
}

// Household clutter: one instanced mesh per kind.
export function buildProps(view, race, R) {
  const T = race.track,
    t = T.table;
  const groups = {};
  T.props.forEach(p => (groups[p.w.id + p.name + p.v] ||= []).push(p));
  view.loose = [];
  const tile = p => Math.floor((p.x - t.x + 900) / 120) * 100 + Math.floor((p.z - t.z + 900) / 120);
  for (const all of Object.values(groups)) {
    const kit = new Kit();
    all[0].w.build[all[0].name](kit, R, all[0].v);
    const pg = kit.done(),
      byTile = {};
    for (const p of all) (byTile[tile(p)] ||= []).push(p);
    for (const list of Object.values(byTile)) {
      const m = view.inst(pg, list.length, view.toy, true);
      view.bound(m, list);
      list.forEach((p, i) => {
        view.put(m, i, p.x, 0, p.z, p.a, p.s);
        if (p.loose != null)
          view.loose.push({
            m,
            i,
            o: race.loose[p.loose],
            q: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -p.a, 0)),
            h: (p.w.props[p.name][3] * p.s) / 2,
            s: p.s,
          });
      });
    }
  }
}

// Things that cross the track.
export function buildMovers(view, T, W) {
  view.movers = T.movers.map(m => {
    const kit = new Kit();
    (m.w0 || W).mover.build(kit);
    const o = view.add(new THREE.Mesh(kit.done(), view.toy), true);
    o.position.set(m.x, 0, m.z);
    return o;
  });
}

// Markers scatter when hit.
export function moveMarkers(view, race, dt) {
  const sway = race.sway || 0,
    stomp = view.stomp;
  view.stomp = false;
  for (let i = 0; i < view.spots.length; i++) {
    const p = view.spots[i];
    for (const c of race.cars)
      if (c.state === 'run' && c.y < 1.2) {
        const dx = p.x - c.x,
          dz = p.z - c.z,
          d = dx * dx + dz * dz;
        if (d < 4.4 && p.y < 1) {
          const sp = Math.hypot(c.vx, c.vz);
          if (sp > 4) {
            const l = Math.sqrt(d) || 1;
            p.vx = c.vx * 0.55 + (dx / l) * sp * 0.4;
            p.vz = c.vz * 0.55 + (dz / l) * sp * 0.4;
            p.vy = 3 + Math.random() * sp * 0.22;
            p.sx = (Math.random() - 0.5) * 18;
            p.live = 1;
          }
        }
      }
    if (sway > 0.1 && race.effect) {
      const f = race.field(p.x, p.z, sway),
        g = (race.effect.kind === 'magnet' ? 0.5 : 0.5) * dt * (1 + (i % 3));
      if (f[0] || f[1]) {
        p.vx += f[0] * g;
        p.vz += f[1] * g;
        p.live = 1;
      }
    }
    if (stomp) {
      p.vy = 5 + Math.random() * 6;
      p.live = 1;
    }
    if (!p.live) continue;
    p.vy -= 42 * dt;
    p.x += p.vx * dt;
    p.z += p.vz * dt;
    p.y += p.vy * dt;
    p.rx += (p.sx || 0) * dt;
    if (p.y <= 0) {
      if (race.void(p.x, p.z)) {
        if (p.y < -50) {
          p.live = 0;
        }
      } else {
        p.y = 0;
        p.vy = p.vy < -5 ? -p.vy * 0.35 : 0;
        p.vx *= 0.82;
        p.vz *= 0.82;
        p.sx = (p.sx || 0) * 0.6;
        if (!p.vy) p.rx = Math.round(p.rx / PI) * PI;
        if (Math.abs(p.vx) + Math.abs(p.vz) < 0.3 && !p.vy) p.live = 0;
      }
    }
    E.set(p.rx, -p.a, 0);
    Q.setFromEuler(E);
    M.compose(V1.set(p.x, p.y, p.z), Q, S1.set(1, 1, 1));
    p.m.setMatrixAt(p.j, M);
    p.m.instanceMatrix.needsUpdate = true;
  }
}

export function moveProps(view, race, dt) {
  for (const l of view.loose) {
    const B = l.m.boundingSphere,
      far = Math.hypot(l.o.x - B.center.x, l.o.z - B.center.z) + 8;
    if (far > B.radius && !l.o.gone) B.radius = far;
    const o = l.o;
    if (o.gone || (!o.vx && !o.vz && !o.fall)) {
      if (o.gone && !l.hid) {
        l.hid = 1;
        view.put(l.m, l.i, 0, -400, 0, 0, 0.001);
        l.m.instanceMatrix.needsUpdate = true;
      }
      continue;
    }
    if (o.roll) {
      const s = Math.hypot(o.vx, o.vz);
      if (s > 0.01) {
        V2.set(o.vz / s, 0, -o.vx / s);
        Q.setFromAxisAngle(V2, (s * dt) / l.h);
        l.q.premultiply(Q);
      }
    } else {
      E.set(o.fall ? race.t * 5 : 0, -o.a, 0);
      l.q.setFromEuler(E);
    }
    V2.set(0, -l.h, 0);
    if (o.roll) V2.applyQuaternion(l.q);
    V1.set(o.x + (o.roll ? V2.x : 0), o.y + (o.roll ? V2.y + l.h : 0), o.z + (o.roll ? V2.z : 0));
    M.compose(V1, l.q, S1.set(l.s, l.s, l.s));
    l.m.setMatrixAt(l.i, M);
    l.m.instanceMatrix.needsUpdate = true;
  }
}

export function moveMovers(view, race, dt) {
  view.T.movers.forEach((m, i) => {
    if (m.px == null) return;
    const o = view.movers[i];
    o.position.set(m.px, Math.abs(Math.sin(race.t * 7 + i)) * 0.18, m.pz);
    const a = Math.atan2(Math.cos(m.a) * m.dir, -Math.sin(m.a) * m.dir);
    let d = -a - o.rotation.y;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    o.rotation.y += d * Math.min(1, dt * 7);
    o.rotation.z = Math.sin(race.t * 9 + i) * 0.05;
  });
}

// Cat flaps swing as cars push through.
export function moveFlaps(view, race, dt) {
  for (const f of view.flaps) {
    let push = 0;
    for (const c of race.cars) {
      const u = (c.x - f.x) * Math.cos(f.a) + (c.z - f.z) * Math.sin(f.a),
        v = -(c.x - f.x) * Math.sin(f.a) + (c.z - f.z) * Math.cos(f.a);
      if (c.state === 'run' && Math.abs(v) < f.w / 2 && u > -3 && u < 11)
        push = Math.max(push, 1.35 - Math.max(0, u - 5) * 0.12);
    }
    f.swing += (push - f.swing) * Math.min(1, dt * (push > f.swing ? 22 : 5));
    f.m.rotation.z = f.swing;
  }
}
