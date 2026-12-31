// What each room's trick looks like.
import * as THREE from 'three/webgpu';
import { abs, float, length, mix, normalView, sin, smoothstep, time, uv, vec3 } from 'three/tsl';
import { Kit, TRICK_PROPS } from './worlds.js';
import { fling, puff } from './effects.js';
const { clamp } = TrackGen;
const PI = Math.PI,
  TAU = PI * 2;

// Each trick's set piece waits far below the table, so its shaders are ready before it is needed.
export function buildTricks(view, race, zones) {
  // the trick's set piece waits far below the table, so its shaders are ready before it is needed
  view.bigs = {};
  view.discs = {};
  view.bubs = [];
  for (const kind of new Set(zones.map(z => z.trick.kind))) {
    if (TRICK_PROPS[kind]) {
      const a = new Kit(),
        b = new Kit();
      TRICK_PROPS[kind](a, b);
      const big = (view.bigs[kind] = new THREE.Group()),
        mat =
          kind === 'wave'
            ? new THREE.MeshStandardNodeMaterial({
                vertexColors: true,
                roughness: 0.12,
                transparent: true,
                opacity: 0.9,
              })
            : view.toy;
      for (const k of [a, b])
        if (k.P.length) {
          const m = new THREE.Mesh(k.done(), mat);
          m.castShadow = true;
          m.frustumCulled = false;
          big.add(m);
        }
      big.position.y = -500;
      view.set.add(big);
    }
    if (kind === 'bog' || kind === 'soak') {
      view.discs[kind] = [];
      for (let i = 0; i < race.cars.length; i++) {
        const u = uv().sub(0.5),
          r = length(u).mul(2),
          m = new THREE.MeshStandardNodeMaterial({
            transparent: true,
            depthWrite: false,
            color: kind === 'bog' ? '#8f5d24' : '#7cc4e4',
            roughness: kind === 'bog' ? 1 : 0.05,
          });
        m.opacityNode = smoothstep(1, 0.75, r).mul(
          kind === 'bog'
            ? sin(r.mul(17).add(time.mul(7)))
                .mul(0.22)
                .add(0.62)
            : float(0.7),
        );
        const d = view.add(new THREE.Mesh(new THREE.CircleGeometry(4.4, 36).rotateX(-PI / 2), m));
        d.position.y = -500;
        d.renderOrder = 2;
        view.discs[kind].push(d);
      }
    }
    if (kind === 'bubble') {
      const m = new THREE.MeshStandardNodeMaterial({ transparent: true, depthWrite: false, roughness: 0.05 });
      const f = float(1).sub(abs(normalView.z));
      m.colorNode = mix(
        vec3(0.75, 0.95, 1),
        vec3(1, 0.55, 0.85),
        sin(f.mul(9).add(time.mul(2)))
          .mul(0.5)
          .add(0.5),
      );
      m.opacityNode = f.pow(2).mul(0.85).add(0.12);
      const g = new THREE.SphereGeometry(3.5, 28, 20);
      view.bubs = race.cars.map(() => {
        const b = view.add(new THREE.Mesh(g, m), false, false);
        b.position.y = -500;
        b.renderOrder = 6;
        return b;
      });
    }
  }
}

// The tablecloth is pulled along.
function slide(view, { q, s, dt }) {
  for (const g of view.gmaps)
    if (g.w.trick.kind === 'slide') {
      g.offset.x -= (q.x * 18 * s * dt) / g.w.tile;
      g.offset.y -= (q.z * 18 * s * dt) / g.w.tile;
    }
}

// A fan blows across the track.
function gust(view, { q, b, n, dt }) {
  const fx = view.focus.x,
    fz = view.focus.z;
  const gx = fx + view.lead.x * 0.6,
    gz = fz + view.lead.z * 0.6,
    gd = Math.min(17, 17 * Math.max(0.75, view.w / view.h));
  b.position.set(gx - q.x * gd, 0, gz - q.z * gd);
  b.rotation.y = -Math.atan2(q.z, q.x);
  const e = Math.min(1, q.t * 6, (q.dur - q.t) * 6);
  b.scale.setScalar(Math.max(0.01, e * 0.72));
  b.children[1].position.set(1.2, 9, 0);
  b.children[1].rotation.x += dt * 34;
  for (let i = 0; i < 2 * n; i++) {
    const w = (Math.random() - 0.5) * 46,
      d = -20 + Math.random() * 34;
    fling(
      view,
      gx + q.x * d - q.z * w,
      1 + Math.random() * 5,
      gz + q.z * d + q.x * w,
      q.x * 62,
      1,
      q.z * 62,
      i % 3 ? '#ffffff' : '#cfe9fb',
      0.3 + Math.random() * 0.5,
      0.55,
      2,
    );
  }
}

// A wave rolls through.
function wave(view, { q, s, b, n }) {
  const f = q.t * 62 - 45;
  b.position.set(q.ox + q.x * f, -3.6 + 3.5 * s, q.oz + q.z * f);
  b.rotation.y = -Math.atan2(q.z, q.x);
  for (let i = 0; i < 3 * n; i++) {
    const w = (Math.random() - 0.5) * 90;
    fling(
      view,
      b.position.x + q.x * 3 - q.z * w,
      3,
      b.position.z + q.z * 3 + q.x * w,
      q.x * 45,
      5 + Math.random() * 6,
      q.z * 45,
      '#ffffff',
      0.5 + Math.random() * 0.6,
      0.45,
      26,
    );
  }
}

// Everyone else is caught in a bubble.
function bubble(view, { race, q, s, n }) {
  race.cars.forEach((c, i) => {
    const d = view.bubs[i];
    if (c.k === q.k || c.state !== 'run') {
      d.position.y = -500;
      return;
    }
    d.position.set(c.x, c.y + 1.2 + 2.4 * s, c.z);
    d.scale.setScalar(Math.max(0.01, s * (1 + Math.sin(q.t * 9 + i) * 0.04)));
    if (Math.random() < 0.25 * n)
      fling(
        view,
        c.x + (Math.random() - 0.5) * 8,
        1,
        c.z + (Math.random() - 0.5) * 8,
        0,
        5 + Math.random() * 5,
        0,
        '#e8faff',
        0.3 + Math.random() * 0.7,
        0.8,
        0,
      );
  });
}

// Something heavy drops in and sends out a ring.
function ripple(view, { q, b, o, n }) {
  const T = view.T,
    side = o.lat > 0 ? 1 : -1,
    p = (q.at ||= T.at(o.i + 2, side * (T.W / 2 + 7))),
    u = q.t / 0.3,
    h = u < 1 ? (1 - u * u) * 46 : Math.max(0, (q.t - 1.25) * 110),
    sq = u >= 1 ? 1 - 0.3 * Math.exp(-(q.t - 0.3) * 7) * Math.cos((q.t - 0.3) * 26) : 1;
  b.position.set(p.x, h, p.z);
  b.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
  b.rotation.y = -PI / 2 + 0.25 * side;
  if (u >= 1 && !q.plop) {
    q.plop = 1;
    view.shake = 0.9;
    puff(view, p.x, 0.5, p.z, 40, ['#ffffff', '#a8e6d5'], 16, 1, 0.8, 20);
  }
  if (u >= 1 && q.t < 1.4) {
    const r = (q.t - 0.3) * 46;
    for (let i = 0; i < 6 * n; i++) {
      const a = Math.random() * TAU;
      fling(
        view,
        q.ox + Math.cos(a) * r,
        0.3,
        q.oz + Math.sin(a) * r,
        Math.cos(a) * 30,
        4 + Math.random() * 5,
        Math.sin(a) * 30,
        i % 2 ? '#ffffff' : '#c8f0e0',
        0.6 + Math.random() * 0.6,
        0.38,
        24,
      );
    }
  }
}

// A magnet follows the car and pulls.
function magnet(view, { q, s, b, o, n }) {
  b.position.set(o.x - Math.cos(o.a) * 4.6, o.y + 2.6 + Math.sin(q.t * 9) * 0.3, o.z - Math.sin(o.a) * 4.6);
  b.rotation.y = -o.a - PI / 2;
  b.scale.setScalar(Math.max(0.01, s * 0.72));
  if (Math.random() < 0.5 * n) {
    const a = Math.random() * TAU,
      r = 16;
    fling(
      view,
      o.x + Math.cos(a) * r,
      1.5,
      o.z + Math.sin(a) * r,
      -Math.cos(a) * 34,
      1,
      -Math.sin(a) * 34,
      Math.random() < 0.5 ? '#8fd8ff' : '#ffffff',
      0.4,
      0.42,
      2,
    );
  }
}

// Something stamps beside the track.
function quake(view, { q, b, o }) {
  const side = o.lat > 0 ? 1 : -1,
    T = view.T,
    p = (q.at ||= T.at(o.i + 5, side * (T.W / 2 + 7.5))),
    u = (q.t - 0.22) / 0.72,
    f =
      q.t < 0.22
        ? 1 - q.t / 0.22
        : u < 1
          ? Math.sin(PI * clamp((u - 0.18) / 0.82, 0, 1)) * 0.5
          : Math.max(0, (u - 1.25) * 1.6);
  b.position.set(p.x, f * 34, p.z);
  b.rotation.y = -p.a + PI / 2;
}

// Boggy ground or a soaking under everyone else.
function puddles(view, { race, q, s, n }) {
  race.cars.forEach((c, i) => {
    const d = view.discs[q.kind][i];
    if (c.k === q.k || c.state !== 'run' || c.air) {
      d.position.y = -500;
      return;
    }
    d.position.set(c.x, 0.08, c.z);
    d.scale.setScalar(Math.max(0.01, s));
    if (q.kind === 'soak') {
      view.cars[i].wet = 0.5;
      view.cars[i].wetc = '#6fb4d6';
      for (let j = 0; j < 1.4 * n; j++)
        fling(
          view,
          c.x + (Math.random() - 0.5) * 7 - 9,
          15 + Math.random() * 3,
          c.z + (Math.random() - 0.5) * 7 + 5,
          22,
          -26,
          -12,
          Math.random() < 0.5 ? '#ffffff' : '#9adcf5',
          0.35 + Math.random() * 0.4,
          0.5,
          20,
        );
    } else if (Math.random() < 0.4 * n) puff(view, c.x, 0.2, c.z, 1, '#e2b56e', 5, 0.9, 0.5, 5);
  });
}

// Tipping has nothing to draw: it only moves the camera.
const SHOW = { slide, gust, wave, bubble, ripple, magnet, quake, bog: puddles, soak: puddles };

export function showTrick(view, race, dt) {
  const q = race.effect;
  if (!q) {
    for (const k in view.bigs) view.bigs[k].position.y = -500;
    for (const d of [...Object.values(view.discs).flat(), ...view.bubs]) d.position.y = -500;
    return;
  }
  // q: the trick being played, s: how strong it is just now, b: its set piece, o: the car that played it,
  // n: frames passed, at 60 a second
  SHOW[q.kind]?.(view, { race, dt, q, s: race.sway || 0, b: view.bigs[q.kind], o: race.cars[q.k], n: dt * 60 });
}
