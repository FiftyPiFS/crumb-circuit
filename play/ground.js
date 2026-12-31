// The table or floor, its water, and the furniture and ground round it.
import * as THREE from 'three/webgpu';
import { abs, cos, float, length, mix, positionWorld, sin, time, vec2, vec3 } from 'three/tsl';
import { canvas, Kit, roundRect, WORLDS } from './worlds.js';
import { DECOR } from './decor.js';
const PI = Math.PI,
  TAU = PI * 2;

// The outline of a rounded box, measured from the middle of the table. g makes it bigger.
const outline = (T, W, p, g = 0) => {
  const t = T.table;
  if (W.id === 'pond' && T.waters.includes(p)) {
    // natural banks: walk the outline and let it wander
    const Q = roundRect(p.hx + p.r + g, p.hz + p.r + g, p.r + g, THREE.Path).getSpacedPoints(
        Math.round((p.hx + p.hz) * 1.3 + p.r * 2) + 24,
      ),
      o = [];
    for (let i = 0; i < Q.length - 1; i++) {
      const A = Q[(i + Q.length - 2) % (Q.length - 1)],
        B = Q[(i + 1) % (Q.length - 1)],
        l = Math.hypot(B.x - A.x, B.y - A.y) || 1,
        f = 2 * Math.sin((Q[i].x + p.x) * 0.13) + 1.7 * Math.sin((Q[i].y + p.z) * 0.17 + 1);
      o.push([p.x - t.x + Q[i].x + ((B.y - A.y) / l) * f, p.z - t.z + Q[i].y - ((B.x - A.x) / l) * f]);
    }
    return o;
  }
  const c = Math.cos(p.a),
    s = Math.sin(p.a);
  return roundRect(p.hx + p.r + g, p.hz + p.r + g, p.r + g, THREE.Path)
    .getPoints(6)
    .map(q => [p.x - t.x + q.x * c - q.y * s, p.z - t.z + q.x * s + q.y * c]);
};

// The part of an outline on one side of a line.
const cut = (P, nx, nz, d) => {
  const o = [];
  for (let i = 0; i < P.length; i++) {
    const A = P[i],
      B = P[(i + 1) % P.length],
      u = A[0] * nx + A[1] * nz - d,
      v = B[0] * nx + B[1] * nz - d;
    if (u <= 0) o.push(A);
    if (u * v < 0) {
      const f = u / (u - v);
      o.push([A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f]);
    }
  }
  return o;
};

const path = (P, C = THREE.Path) => {
  const h = new C();
  P.forEach((q, i) => (i ? h.lineTo(q[0], q[1]) : h.moveTo(q[0], q[1])));
  return h;
};

const inside = (P, x, z) => {
  let c = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++)
    if (P[i][1] > z !== P[j][1] > z && x < ((P[j][0] - P[i][0]) * (z - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0])
      c = !c;
  return c;
};

const circle = (t, p) => {
  const o = [];
  for (let i = 0; i < 28; i++)
    o.push([p.x - t.x + Math.cos((i / 28) * TAU) * p.r, p.z - t.z + Math.sin((i / 28) * TAU) * p.r]);
  return o;
};

// The top of the table, or the floor of a room.
const surface = (view, W, R) => {
  const S = 1024,
    gt = view.mkTex(
      canvas(S, S, g => W.ground(g, S, R)),
      1 / W.tile,
    ),
    top = new THREE.MeshStandardNodeMaterial({ map: gt, roughness: W.rough });
  gt.w = W;
  view.gmaps.push(gt);
  if (W.water) {
    top.map = null;
    top.colorNode = waterNode(view);
  } else if (W.rough > 0.8) {
    top.bumpMap = gt;
    top.bumpScale = W.id === 'pool' ? 0.6 : 2.2;
  }
  return top;
};

// The table or floor, with real holes cut through it.
export function buildSurface(view, T, W, R) {
  const rooms = !!W.rooms;
  const t = T.table,
    ex = W.kind === 'wall' ? 6 : 0;
  let pieces = [
    roundRect(t.hx + t.r + ex, t.hz + t.r + ex, t.r + ex)
      .getPoints(6)
      .map(q => [q.x, q.y]),
  ];
  for (const p of T.chasms) {
    const nx = Math.cos(p.a),
      nz = Math.sin(p.a),
      d = (p.x - t.x) * nx + (p.z - t.z) * nz;
    pieces = pieces.flatMap(P => [cut(P, nx, nz, d - p.hx), cut(P, -nx, -nz, -d - p.hx)]).filter(P => P.length > 2);
  }
  if (rooms)
    pieces = T.plan.areas.map(a => [
      [a.x0, a.z0],
      [a.x1, a.z0],
      [a.x1, a.z1],
      [a.x0, a.z1],
    ]);
  const cutouts = [
    ...T.pits.filter(p => !p.chasm && !T.wet(p.x, p.z)).map(p => [p, p.round ? circle(t, p) : outline(T, W, p)]),
    ...T.waters.map(p => [p, outline(T, W, p)]),
  ];
  const geos = pieces.map(P => {
    const sh = path(P, THREE.Shape);
    for (const [p, H] of cutouts) if (inside(P, p.x - t.x, p.z - t.z)) sh.holes.push(path(H));
    const g = new THREE.ExtrudeGeometry(sh, { depth: 3.5, bevelEnabled: false, curveSegments: 14 });
    g.rotateX(PI / 2);
    g.translate(t.x, 0, t.z);
    return g;
  });
  const looks = {},
    sides = {};
  view.gmaps = [];
  geos.forEach((g, i) => {
    let Z = W,
      k = W.piece ? i % 3 : 0;
    if (rooms) {
      let x = 0,
        z = 0;
      for (const q of pieces[i]) {
        x += q[0] / pieces[i].length;
        z += q[1] / pieces[i].length;
      }
      Z = T.zoneAt(t.x + x, t.z + z);
      k = Z.id;
    }
    looks[k] ||= surface(view, Z, R);
    const side = (sides[Z.id] ||= new THREE.MeshStandardMaterial({
      color: Z.water ? '#ffffff' : Z.side,
      roughness: 0.7,
    }));
    view.add(new THREE.Mesh(g, [looks[k], side]), W.kind === 'table' || W.piece);
  });
}

// The ground far below the table.
export function buildFloor(view, T, W, R) {
  const t = T.table;
  const ft = view.mkTex(
    canvas(512, 512, g => W.floor(g, 512, R)),
    17,
  );
  const fl = view.add(
    new THREE.Mesh(
      new THREE.PlaneGeometry(2500, 2500),
      new THREE.MeshStandardMaterial({
        map: ft,
        roughness: W.wetPit ? 0.15 : 0.7,
        color: W.kind === 'table' ? '#8c8c94' : '#ffffff',
      }),
    ),
  );
  if (W.wetPit) {
    fl.material = new THREE.MeshStandardNodeMaterial({ roughness: 0.4 });
    fl.material.colorNode = waterNode(view);
  }
  if (W.lava) {
    fl.material.emissive.set('#ff5a14');
    fl.material.emissiveMap = ft;
    fl.material.emissiveIntensity = 0.8;
  }
  fl.rotation.x = -PI / 2;
  fl.position.set(t.x, W.wetPit ? -1.6 : W.lava ? -4 : -62, t.z);
  view.scene.background = new THREE.Color(W.side).multiplyScalar(view.L.night ? 0.12 : 0.4);
}

// Cuts big scenery into tiles, so that the parts off screen can be skipped. Small scenery stays whole:
// skipping parts of it saves less than drawing it in more pieces costs.
function inTiles(g, size = 60) {
  const P = g.attributes.position.array;
  if (P.length / 9 < 20000) return [g];
  const tiles = new Map();
  for (let i = 0; i < P.length; i += 9) {
    const x = Math.floor((P[i] + P[i + 3] + P[i + 6]) / 3 / size),
      z = Math.floor((P[i + 2] + P[i + 5] + P[i + 8]) / 3 / size),
      key = x + ',' + z;
    if (!tiles.has(key)) tiles.set(key, []);
    tiles.get(key).push(i);
  }
  return [...tiles.values()].map(list => {
    const part = new THREE.BufferGeometry();
    for (const [name, { array }] of Object.entries(g.attributes)) {
      const out = new Float32Array(list.length * 9);
      list.forEach((from, k) => out.set(array.subarray(from, from + 9), k * 9));
      part.setAttribute(name, new THREE.BufferAttribute(out, 3));
    }
    return part;
  });
}

// The furniture round the edge, the markings on top, and the ground outside.
export function furnish(view, T, W, R) {
  const flat = new Kit(),
    solid = new Kit(),
    glass = new Kit(),
    moving = [],
    tint = (color, x, z, w, d, opacity) => {
      const m = view.add(
        new THREE.Mesh(
          new THREE.PlaneGeometry(w, d).rotateX(-PI / 2),
          new THREE.MeshStandardMaterial({ color, transparent: true, opacity, depthWrite: false, roughness: 1 }),
        ),
      );
      m.position.set(x, 0.012, z);
    };
  DECOR[W.id]({ flat, solid, glass, moving, tint, T, plan: T.plan, R });
  if (flat.P.length) view.add(new THREE.Mesh(flat.done(), view.matte));
  for (const g of inTiles(solid.done())) view.add(new THREE.Mesh(g, view.toy), true).frustumCulled = true;
  if (glass.P.length) {
    const m = view.add(
      new THREE.Mesh(
        glass.done(),
        new THREE.MeshStandardMaterial({
          vertexColors: true,
          transparent: true,
          opacity: 0.32,
          roughness: 0.08,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      ),
    );
    m.renderOrder = 5;
  }
  view.flaps = moving.map(d => {
    const k = new Kit();
    k.b('#ffb84a', 0.3, 10.6, d.w, 0, -5.3, 0);
    k.b('#fff3dc', 0.36, 5, d.w * 0.5, 0, -5, 0);
    const pivot = new THREE.Group(),
      m = new THREE.Mesh(k.done(), view.toy);
    m.castShadow = true;
    pivot.add(m);
    view.set.add(pivot);
    pivot.position.set(d.x, 11.4, d.z);
    pivot.rotation.y = -d.a;
    return { ...d, m, swing: 0 };
  });
  if (['sand', 'garden', 'pond', 'house'].includes(W.id)) {
    const lawn = WORLDS.find(w => w.id === 'garden'),
      sh = roundRect(900, 900, 1);
    sh.holes.push(roundRect(T.plan.hx + 4, T.plan.hz + 4, 1, THREE.Path));
    const m = view.add(
      new THREE.Mesh(
        new THREE.ShapeGeometry(sh).rotateX(-PI / 2),
        new THREE.MeshStandardMaterial({
          map: view.mkTex(
            canvas(1024, 1024, g => lawn.ground(g, 1024, R)),
            1 / lawn.tile,
          ),
          roughness: 1,
        }),
      ),
    );
    m.position.y = -0.4;
  }
}

// Rippling water, as a colour for a material.
function waterNode(view, murk) {
  const p = positionWorld.xz
    .mul(TAU / 30)
    .mod(TAU)
    .sub(250);
  let c = float(1),
    q = p;
  const tm = time.mul(0.55).add(23);
  for (let i = 0; i < 4; i++) {
    const t = tm.mul(1 - 3.5 / (i + 1));
    q = p.add(vec2(cos(t.sub(q.x)).add(sin(t.add(q.y))), sin(t.sub(q.y)).add(cos(t.add(q.x)))));
    c = c.add(float(1).div(length(vec2(p.x.div(sin(q.x.add(t)).div(0.005)), p.y.div(cos(q.y.add(t)).div(0.005))))));
  }
  const w = abs(float(1.17).sub(c.div(4).pow(1.4)))
      .pow(8)
      .clamp(0, 1),
    deep = sin(positionWorld.x.mul(0.05))
      .mul(cos(positionWorld.z.mul(0.06)))
      .mul(0.5)
      .add(0.5);
  return mix(
    murk
      ? mix(vec3(0.02, 0.2, 0.17), vec3(0.05, 0.33, 0.24), deep)
      : mix(vec3(0.01, 0.27, 0.4), vec3(0.02, 0.42, 0.5), deep),
    vec3(0.62, 0.95, 0.97),
    w.mul(murk ? 0.45 : 0.8),
  ).add(abs(view.uSway).mul(w).mul(0.4));
}

// Sunken sinks: steel rim and walls, with water just below the worktop.
export function basins(view, T, W) {
  if (!T.waters.length) return;
  const pond = W.id === 'pond',
    steel = new THREE.MeshStandardMaterial(
      pond ? { color: '#a39b8e', roughness: 0.85 } : { color: '#cdd4dd', metalness: 0.85, roughness: 0.24 },
    ),
    water = new THREE.MeshStandardNodeMaterial({ roughness: 0.42 });
  water.colorNode = waterNode(view, pond);
  for (const p of T.waters) {
    const ring = path(outline(T, W, p, pond ? 2.6 : 1.5), THREE.Shape);
    ring.holes.push(path(outline(T, W, p, -0.15)));
    const g = new THREE.ExtrudeGeometry(ring, {
      depth: 5,
      bevelEnabled: true,
      bevelSize: 0.12,
      bevelThickness: 0.12,
      bevelSegments: 2,
    });
    g.rotateX(PI / 2);
    g.translate(T.table.x, 0.02, T.table.z);
    view.add(new THREE.Mesh(g, steel), true);
    const sh = path(outline(T, W, p, 0.1), THREE.Shape);
    for (const h of T.pits)
      if (h.round && TrackGen.sd(p, h.x, h.z) < 0) {
        const o = new THREE.Path();
        o.absarc(h.x - T.table.x, h.z - T.table.z, h.r, 0, TAU);
        sh.holes.push(o);
      }
    const w = new THREE.ShapeGeometry(sh, 8);
    w.rotateX(PI / 2);
    const I = w.index.array;
    for (let i = 0; i < I.length; i += 3) [I[i], I[i + 1]] = [I[i + 1], I[i]];
    w.computeVertexNormals();
    if (w.attributes.normal.getY(0) < 0) {
      for (let i = 0; i < I.length; i += 3) [I[i], I[i + 1]] = [I[i + 1], I[i]];
      w.computeVertexNormals();
    }
    w.translate(T.table.x, -0.38, T.table.z);
    view.add(new THREE.Mesh(w, water));
  }
}

// The room's name on the floor, just inside each doorway.
export function signs(view, T) {
  for (const d of T.doors) {
    const p = T.at(d.i + (d.way === 'window' ? 10 : 4)),
      c = canvas(1024, 256, g => {
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.font = '900 118px "Titan One", system-ui, sans-serif';
        g.lineJoin = 'round';
        g.lineWidth = 30;
        g.strokeStyle = d.w.ui;
        g.strokeText(d.w.name, 512, 128, 960);
        g.fillStyle = '#fff';
        g.fillText(d.w.name, 512, 128, 960);
      });
    const m = view.add(
      new THREE.Mesh(
        new THREE.PlaneGeometry(17, 4.25).rotateX(-PI / 2),
        new THREE.MeshStandardMaterial({
          map: view.mkTex(c),
          transparent: true,
          depthWrite: false,
          roughness: 0.8,
          polygonOffset: true,
          polygonOffsetFactor: -6,
          polygonOffsetUnits: -6,
        }),
      ),
    );
    m.position.set(p.x, 0.1, p.z);
    m.renderOrder = 3;
  }
}
