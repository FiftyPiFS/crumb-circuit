// The track itself: road, start line, spills, ramps and bridges.
import * as THREE from 'three/webgpu';
import { abs, float, length, max, mix, positionWorld, sin, smoothstep, step, time, uv, vec2 } from 'three/tsl';
import { canvas, Kit } from './worlds.js';
const { rng } = TrackGen;
const PI = Math.PI,
  TAU = PI * 2;

// The road, in lengths.
export function buildRoad(view, T, R) {
  const n = T.n,
    hw = T.W / 2 + 0.6,
    pos = [],
    uvs = [],
    reps = Math.round(T.L / (hw * 4));
  for (let i = 0; i <= n; i++) {
    const a = T.at(i, -hw),
      b = T.at(i, hw),
      v = (i / n) * reps;
    pos.push(a.x, 0.03, a.z, b.x, 0.03, b.z);
    uvs.push(0, v, 1, v);
  }
  const roads = {},
    roadOf = W =>
      (roads[W.id] ||= view.mkTex(
        canvas(512, 1024, (g, w, h) => {
          g.fillStyle = W.road[0];
          g.fillRect(0, 0, w, h);
          W.road[2]?.(g, w, h, R);
        }),
      ));
  for (let from = 0, end; from < n; from = end) {
    // in lengths, so each one only has to know about its own holes and can be skipped off screen
    end = Math.min(n, from + 110);
    const Z = T.zw[from];
    for (let i = from; i < end; i++)
      if (T.zw[i] !== Z) {
        end = i;
        break;
      }
    const to = end,
      rg = new THREE.BufferGeometry(),
      idx = [];
    for (let i = 0; i < to - from; i++) {
      const o = i * 2;
      idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2);
    }
    rg.setAttribute('position', new THREE.Float32BufferAttribute(pos.slice(from * 6, to * 6 + 6), 3));
    rg.setAttribute('uv', new THREE.Float32BufferAttribute(uvs.slice(from * 4, to * 4 + 4), 2));
    rg.setIndex(idx);
    rg.computeVertexNormals();
    if (rg.attributes.normal.getY(0) < 0) {
      rg.setIndex(idx.map((_, i) => idx[i - (i % 3) + 2 - (i % 3)]));
      rg.computeVertexNormals();
    }
    const near = (p, pad = 14) => {
      for (let i = from; i <= to; i += 3) if (TrackGen.sd(p, T.x[i % n], T.z[i % n]) < pad) return true;
      return false;
    };
    const rm = new THREE.MeshStandardNodeMaterial({
      map: roadOf(Z),
      transparent: true,
      depthWrite: false,
      roughness: Z.rough,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const dist = p => {
      const d = positionWorld.xz.sub(vec2(p.x, p.z)),
        c = Math.cos(p.a),
        s = Math.sin(p.a),
        qx = abs(d.x.mul(c).add(d.y.mul(s))).sub(p.hx),
        qz = abs(d.y.mul(c).sub(d.x.mul(s))).sub(p.hz);
      return length(vec2(max(qx, 0), max(qz, 0)));
    };
    let mask = smoothstep(0, 0.02, uv().x).mul(smoothstep(0, 0.02, float(1).sub(uv().x)));
    for (const p of T.pits) if (near(p)) mask = mask.mul(step(p.r || 0.001, dist(p)));
    for (const p of T.waters) if (near(p)) mask = mask.mul(mix(0.16, 1, step(p.r + 1.4, dist(p))));
    rm.opacityNode = mask.mul(Z.road[1]);
    const road = view.add(new THREE.Mesh(rg, rm));
    road.renderOrder = 1;
    road.frustumCulled = true;
  }
}

export function startLine(view, T) {
  const c = canvas(256, 64, g => {
    for (let i = 0; i < 16; i++)
      for (let j = 0; j < 4; j++) {
        g.fillStyle = (i + j) % 2 ? '#ffffff' : '#17171c';
        g.fillRect(i * 16, j * 16, 16, 16);
      }
  });
  const g = new THREE.PlaneGeometry(T.W, T.W / 4).rotateX(-PI / 2).rotateY(PI / 2),
    p = T.at(0),
    m = view.add(
      new THREE.Mesh(
        g,
        new THREE.MeshStandardMaterial({
          map: view.mkTex(c),
          roughness: 0.6,
          transparent: true,
          opacity: 0.94,
          polygonOffset: true,
          polygonOffsetFactor: -5,
          polygonOffsetUnits: -5,
        }),
      ),
    );
  m.position.set(p.x, 0.05, p.z);
  m.rotation.y = -p.a;
  m.renderOrder = 2;
  const k = new Kit();
  for (const s of [-1, 1]) {
    k.c('#e6c188', 0.28, 0.28, 9, 0, 4.5, s * (T.W / 2 + 1.2));
    k.s('#e5342b', 0.6, 0, 9.2, s * (T.W / 2 + 1.2));
  }
  const cols = ['#e5342b', '#ffc21a', '#1f6fd6', '#27a349'];
  for (let i = 0; i < 12; i++) {
    const u = (i / 11) * 2 - 1,
      y = 7.4 + u * u * 1.4;
    k.add(new THREE.ConeGeometry(0.75, 1.7, 3), cols[i % 4], 0, y - 0.8, u * T.W * 0.47, PI, 0, 0, 0.14, 1, 1);
  }
  k.t('#fff', T.W * 1.0, 0.06, 0, T.W + 7.2, 0, 0, PI / 2, 1.02, -PI / 2 - 0.51);
  const b = view.add(new THREE.Mesh(k.done(), view.toy), true);
  b.position.set(p.x, 0, p.z);
  b.rotation.y = -p.a;
}

// Spills.
export function patches(view, T, W) {
  for (const p of T.patches) {
    const R = rng(p.seed * 1e6),
      s = new THREE.Shape(),
      a1 = R() * TAU,
      a2 = R() * TAU;
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * TAU,
        r = p.r * (1 + 0.1 * Math.sin(a * 3 + a1) + 0.07 * Math.sin(a * 5 + a2)),
        x = Math.cos(a) * r,
        y = Math.sin(a) * r;
      i ? s.lineTo(x, y) : s.moveTo(x, y);
    }
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelSize: 0.35, bevelThickness: 0.16, bevelSegments: 4 });
    g.rotateX(-PI / 2);
    const m = view.add(
      new THREE.Mesh(
        g,
        new THREE.MeshStandardMaterial({
          color: p.color,
          roughness: 0.06,
          metalness: 0.05,
          transparent: true,
          opacity: W.id === 'pool' ? 0.55 : 0.93,
        }),
      ),
    );
    m.position.set(p.x, -0.02, p.z);
    m.renderOrder = 2;
    if (R() < 0.7) {
      const d = view.add(new THREE.Mesh(new THREE.SphereGeometry(p.r * 0.16, 14, 8), m.material));
      d.scale.y = 0.25;
      const a = R() * TAU;
      d.position.set(p.x + Math.cos(a) * p.r * 1.35, 0.05, p.z + Math.sin(a) * p.r * 1.35);
    }
  }
}

// Ramps, bridges and plugholes.
export function structures(view, T, W, R) {
  for (const r of T.ramps) {
    if (r.sill) continue;
    const k = new Kit(),
      w = r.hw * 2,
      c = (r.w || W).ui;
    k.e(
      c,
      [
        [0, 0],
        [r.len, 0],
        [r.len, r.h],
        [0, 0.06],
      ],
      w,
      0,
      0,
      0,
      0.04,
    );
    const sl = Math.atan2(r.h, r.len),
      n = Math.max(1, Math.round(w / 6));
    for (let j = 0; j < n; j++)
      for (let i = 0; i < 2; i++)
        for (const q of [-1, 1]) {
          const x = 2.4 + i * 2.6,
            z = (j - (n - 1) / 2) * 5.4 + q * 0.85;
          k.add(
            new THREE.BoxGeometry(2.3, 0.08, 0.6).rotateY(q * 0.75),
            '#ffffff',
            x,
            (x * r.h) / r.len + 0.1,
            z,
            0,
            0,
            sl,
          );
        }
    const m = view.add(new THREE.Mesh(k.done(), view.toy), true);
    m.position.set(r.x, 0, r.z);
    m.rotation.y = -r.a;
  }
  for (const p of T.planks) {
    const W = p.w || view.W,
      k = new Kit(),
      L = p.hx * 2 + 1.4,
      w = p.hz * 2 + 0.8,
      c = W.id === 'desk' ? '#ffd84a' : W.id === 'bench' || W.id === 'sink' ? '#b9c0cb' : '#dcae6e';
    k.r(c, L, 0.5, w, 0.3, 0, -0.38, 0);
    if (W.id === 'desk')
      for (let i = 0; i < L * 2 - 2; i++)
        k.b('#3a2c10', 0.09, 0.03, i % 5 ? 0.8 : 1.6, -L / 2 + 1 + i * 0.5, 0.13, w / 2 - (i % 5 ? 0.5 : 0.9));
    else
      for (let i = 0; i < 4; i++)
        k.b(W.id === 'bench' ? '#8d95a3' : '#b98745', L - 0.6, 0.03, 0.1, 0, 0.125, -w / 2 + ((i + 0.7) * w) / 4.4);
    const m = view.add(new THREE.Mesh(k.done(), view.toy), true);
    m.position.set(p.x, 0, p.z);
    m.rotation.y = -p.a;
  }
  for (const p of T.pits)
    if (p.round && !p.pocket) {
      const W = p.w || view.W,
        m = view.add(
          new THREE.Mesh(
            new THREE.TorusGeometry(p.r + 0.1, 0.38, 10, 36).rotateX(PI / 2),
            new THREE.MeshStandardMaterial(
              T.wet(p.x, p.z) || W.id === 'bath'
                ? { color: '#dfe6ee', metalness: 0.9, roughness: 0.15 }
                : { color: '#d9b04a', metalness: 0.7, roughness: 0.3 },
            ),
          ),
          true,
        );
      m.position.set(p.x, 0.1, p.z);
      if (W.id === 'bath' || T.wet(p.x, p.z)) {
        const k = new Kit();
        for (let i = 0; i < 3; i++) k.b('#c6cfd9', p.r * 2, 0.25, 0.35, 0, -0.9, 0, (i * PI) / 3);
        k.c('#02161c', p.r, p.r, 0.1, 0, -1.4, 0);
        view.add(new THREE.Mesh(k.done(), view.toy)).position.set(p.x, 0, p.z);
        swirl(view, p);
      }
    }
}

// Water going down a plughole.
function swirl(view, p) {
  const u = uv().sub(0.5),
    r = length(u).mul(2),
    m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, color: '#e8fdff' });
  const g = new THREE.CircleGeometry(p.r + 6, 40).rotateX(-PI / 2);
  const ang = positionWorld.z.sub(p.z).atan(positionWorld.x.sub(p.x));
  m.opacityNode = smoothstep(0.2, 0.9, sin(ang.mul(3).add(r.mul(11)).sub(time.mul(5))))
    .mul(float(1).sub(r))
    .mul(step(p.r / (p.r + 6), r))
    .mul(0.75);
  const s = view.add(new THREE.Mesh(g, m));
  s.position.set(p.x, 0.06, p.z);
  s.renderOrder = 2;
}
