// The ten rooms: surfaces, props, hazards and vehicles, all modelled in code.
import * as THREE from 'three/webgpu';
const PI = Math.PI,
  TAU = PI * 2;
const TOY = ['#e5342b', '#f5a800', '#1f6fd6', '#27a349', '#ff6fa8', '#ff6b1a', '#7a4bd1', '#12b5b0'];

// Kit merges primitives into one vertex-coloured geometry, so each kind of prop is a single draw call.
export class Kit {
  constructor() {
    this.P = [];
    this.N = [];
    this.C = [];
  }
  add(g, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    if (g.index) g = g.toNonIndexed();
    g.applyMatrix4(
      new THREE.Matrix4().compose(
        new THREE.Vector3(x, y, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
        new THREE.Vector3(sx, sy, sz),
      ),
    );
    const c = new THREE.Color(color),
      P = g.attributes.position.array,
      N = g.attributes.normal.array;
    for (let i = 0; i < P.length; i++) {
      this.P.push(P[i]);
      this.N.push(N[i]);
    }
    for (let i = 0; i < P.length / 3; i++) this.C.push(c.r, c.g, c.b);
    return this;
  }
  b(c, w, h, d, x, y, z, ry, rz, rx) {
    return this.add(new THREE.BoxGeometry(w, h, d), c, x, y, z, rx, ry, rz);
  }
  c(c, rt, rb, h, x, y, z, rx, rz, seg = 20, ry) {
    return this.add(new THREE.CylinderGeometry(rt, rb, h, seg), c, x, y, z, rx, ry, rz);
  }
  s(c, r, x, y, z, sx = 1, sy = 1, sz = 1) {
    return this.add(
      new THREE.SphereGeometry(r, ...(r < 0.5 ? [8, 6] : r < 1.3 ? [12, 8] : [18, 12])),
      c,
      x,
      y,
      z,
      0,
      0,
      0,
      sx,
      sy,
      sz,
    );
  }
  t(c, R, r, x, y, z, rx = PI / 2, ry = 0, arc = TAU, rz = 0) {
    return this.add(new THREE.TorusGeometry(R, r, 8, 22, arc), c, x, y, z, rx, ry, rz);
  }
  l(c, pts, x, y, z) {
    return this.add(
      new THREE.LatheGeometry(
        pts.map(p => new THREE.Vector2(p[0], p[1])),
        28,
      ),
      c,
      x,
      y,
      z,
    );
  }
  // side profile (x,y) pulled across z
  e(c, pts, depth, x = 0, y = 0, z = 0, bevel = 0.12) {
    const s = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1])));
    return this.add(
      new THREE.ExtrudeGeometry(s, {
        depth: depth - bevel * 2,
        bevelSize: bevel,
        bevelThickness: bevel,
        bevelSegments: 2,
        curveSegments: 6,
      }),
      c,
      x,
      y,
      z - depth / 2 + bevel,
    );
  }
  // rounded slab lying flat
  r(c, w, h, d, rad, x = 0, y = 0, z = 0, ry = 0) {
    return this.add(slab(w / 2, d / 2, rad, h, Math.min(0.18, h * 0.3)), c, x, y, z, 0, ry, 0);
  }
  done() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3));
    return g;
  }
}
export function roundRect(hw, hd, r, Cls = THREE.Shape) {
  const s = new Cls();
  r = Math.min(r, hw, hd);
  s.moveTo(-hw + r, -hd);
  s.lineTo(hw - r, -hd);
  s.quadraticCurveTo(hw, -hd, hw, -hd + r);
  s.lineTo(hw, hd - r);
  s.quadraticCurveTo(hw, hd, hw - r, hd);
  s.lineTo(-hw + r, hd);
  s.quadraticCurveTo(-hw, hd, -hw, hd - r);
  s.lineTo(-hw, -hd + r);
  s.quadraticCurveTo(-hw, -hd, -hw + r, -hd);
  return s;
}
function slab(hw, hd, r, h, bv) {
  const g = new THREE.ExtrudeGeometry(roundRect(hw - bv, hd - bv, r), {
    depth: h - bv * 2,
    bevelSize: bv,
    bevelThickness: bv,
    bevelSegments: 2,
    curveSegments: 5,
  });
  g.rotateX(-PI / 2);
  g.translate(0, bv, 0);
  return g;
}

// ---------- surface painting ----------
const canvas = (w, h, f) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h || w;
  f(c.getContext('2d'), w, h || w);
  return c;
};
const speck = (g, S, R, n, cols, lo, hi, al = 0.3) => {
  for (let i = 0; i < n; i++) {
    g.globalAlpha = al * R();
    g.fillStyle = R.pick(cols);
    const r = R.range(lo, hi);
    g.fillRect(R() * S, R() * S, r, r);
  }
  g.globalAlpha = 1;
};
const wood = (base, dark, planks) => (g, S, R) => {
  const h = S / planks;
  for (let p = 0; p < planks; p++) {
    g.save();
    g.beginPath();
    g.rect(0, p * h, S, h);
    g.clip();
    g.fillStyle = base;
    g.fillRect(0, p * h, S, h);
    g.globalAlpha = R() * 0.16;
    g.fillStyle = dark;
    g.fillRect(0, p * h, S, h);
    g.strokeStyle = dark;
    const ph = R() * TAU;
    for (let i = 0; i < 26; i++) {
      g.globalAlpha = R.range(0.05, 0.28);
      g.lineWidth = R.range(1, 4);
      const y = p * h + (i / 26) * h;
      g.beginPath();
      for (let x = 0; x <= S; x += S / 32)
        g.lineTo(
          x,
          y + Math.sin((x / S) * TAU + ph) * h * 0.05 + Math.sin((x / S) * TAU * 2 + ph * 2 + i * 0.2) * h * 0.03,
        );
      g.stroke();
    }
    g.globalAlpha = 0.55;
    g.fillStyle = dark;
    g.fillRect(0, p * h, S, 3);
    g.restore();
  }
  g.globalAlpha = 1;
};
const tiles = (a, b, n) => (g, S) => {
  const q = S / n;
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      g.fillStyle = (i + j) % 2 ? a : b;
      g.fillRect(i * q, j * q, q, q);
    }
  g.strokeStyle = '#0003';
  g.lineWidth = 4;
  for (let i = 0; i < n; i++) {
    g.strokeRect(i * q, -9, q, S + 20);
    g.strokeRect(-9, i * q, S + 20, q);
  }
};

const blob = (g, x, y, r, R) => {
  g.beginPath();
  const p = R() * TAU;
  for (let i = 0; i <= 20; i++) {
    const a = (i / 20) * TAU,
      q = r * (1 + 0.18 * Math.sin(a * 3 + p));
    g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
  }
  g.fill();
};

// ---------- vehicles (pointing along +x). c: paint, d: driver helmet ----------
const wheel = (k, x, z, r, w, hub = '#d8dce2') => {
  k.c('#17171c', r, r, w, x, r, z, PI / 2, 0, 18);
  k.c(hub, r * 0.55, r * 0.55, w + 0.06, x, r, z, PI / 2, 0, 12);
};
const lamps = (k, x, y, w, s = 0.2) => {
  for (const q of [-1, 1]) k.s('#fff6d0', s, x, y, q * w, 0.6, 1, 1);
};
const helmet = (k, d, x, y, z = 0, r = 0.42) => {
  k.s(d, r, x, y, z);
  k.b('#15151c', 0.2, r * 0.6, r * 1.3, x + r * 0.72, y + 0.05, z);
};
export const MODELS = {
  hatch(k, c, d) {
    k.e(
      c,
      [
        [-2, 0.45],
        [2.05, 0.45],
        [2.15, 0.95],
        [1.1, 1.15],
        [-1.95, 1.2],
      ],
      1.95,
    );
    k.e(
      '#1d2a3a',
      [
        [-1.85, 1.15],
        [1, 1.12],
        [0.35, 1.78],
        [-1.5, 1.82],
      ],
      1.66,
    );
    k.r(c, 1.9, 0.16, 1.6, 0.3, -0.6, 1.76, 0);
    k.b('#fff', 4, 0.02, 0.34, 0.05, 1.21, 0.45);
    k.b('#fff', 1.7, 0.02, 0.34, -0.6, 1.93, 0.45);
    k.c('#fff', 0.5, 0.5, 0.03, 1.35, 1.12, -0.3);
    lamps(k, 2.1, 0.85, 0.68);
    for (const q of [-1, 1]) k.b('#ff3b30', 0.06, 0.22, 0.4, -2.03, 0.95, q * 0.7);
    k.b('#e8e8ee', 0.18, 0.2, 1.9, 2.15, 0.5, 0);
    wheel(k, -1.25, 1, 0.5, 0.42);
    wheel(k, -1.25, -1, 0.5, 0.42);
    wheel(k, 1.3, 1, 0.5, 0.42);
    wheel(k, 1.3, -1, 0.5, 0.42);
  },
  gt(k, c, d) {
    k.e(
      c,
      [
        [-2.2, 0.35],
        [2.3, 0.3],
        [2.35, 0.55],
        [1, 0.95],
        [-1.6, 1.08],
        [-2.25, 0.98],
      ],
      2.05,
    );
    k.e(
      '#16202e',
      [
        [-1.7, 1],
        [0.95, 0.9],
        [0.15, 1.42],
        [-0.85, 1.46],
      ],
      1.55,
    );
    k.r(c, 1, 0.12, 1.3, 0.3, -0.35, 1.42, 0);
    k.b('#fff', 1.9, 0.03, 0.22, 1.35, 0.86, 0.3, 0, -0.27);
    k.b('#fff', 1.9, 0.03, 0.22, 1.35, 0.86, -0.3, 0, -0.27);
    k.b(c, 0.5, 0.1, 2.1, -2.1, 1.55, 0);
    for (const q of [-1, 1]) {
      k.b('#222', 0.12, 0.5, 0.12, -2.05, 1.28, q * 0.7);
      k.b('#ff3b30', 0.06, 0.16, 0.5, -2.28, 0.8, q * 0.65);
    }
    lamps(k, 2.15, 0.62, 0.75, 0.18);
    wheel(k, -1.35, 1.02, 0.5, 0.5);
    wheel(k, -1.35, -1.02, 0.5, 0.5);
    wheel(k, 1.35, 1.02, 0.46, 0.44);
    wheel(k, 1.35, -1.02, 0.46, 0.44);
  },
  formula(k, c, d) {
    k.e(
      c,
      [
        [-2.1, 0.3],
        [2.5, 0.3],
        [2.6, 0.45],
        [0.6, 0.85],
        [-0.4, 0.95],
        [-1, 1.45],
        [-2.1, 0.8],
      ],
      0.82,
    );
    k.r(c, 1.9, 0.42, 1.7, 0.3, -0.7, 0.28, 0);
    k.b('#fff', 1.4, 0.03, 0.3, 1.5, 0.72, 0, 0, -0.2);
    k.b(c, 0.6, 0.1, 2.2, 2.45, 0.32, 0);
    k.b('#fff', 0.55, 0.3, 0.08, 2.45, 0.45, 1.1);
    k.b('#fff', 0.55, 0.3, 0.08, 2.45, 0.45, -1.1);
    k.b(c, 0.6, 0.1, 1.9, -2.2, 1.45, 0);
    k.b('#1a1a20', 0.6, 0.75, 0.08, -2.2, 1.15, 0.95);
    k.b('#1a1a20', 0.6, 0.75, 0.08, -2.2, 1.15, -0.95);
    helmet(k, d, -0.05, 1.15, 0, 0.38);
    wheel(k, -1.55, 1.12, 0.58, 0.62, '#f3c300');
    wheel(k, -1.55, -1.12, 0.58, 0.62, '#f3c300');
    wheel(k, 1.55, 1.12, 0.5, 0.46, '#f3c300');
    wheel(k, 1.55, -1.12, 0.5, 0.46, '#f3c300');
  },
  boat(k, c, d) {
    const s = new THREE.Shape();
    s.moveTo(-2.2, -1);
    s.lineTo(0.4, -1.05);
    s.quadraticCurveTo(2, -0.8, 2.8, 0);
    s.quadraticCurveTo(2, 0.8, 0.4, 1.05);
    s.lineTo(-2.2, 1);
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.55, bevelSize: 0.14, bevelThickness: 0.14, bevelSegments: 2 });
    g.rotateX(-PI / 2);
    k.add(g, '#fff', 0, 0.05, 0);
    const g2 = new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelSize: 0.06, bevelThickness: 0.06 });
    g2.rotateX(-PI / 2);
    k.add(g2, c, 0, 0.82, 0, 0, 0, 0, 0.95, 1, 0.92);
    k.r('#5a3218', 1.7, 0.12, 1.3, 0.3, -0.7, 0.98, 0);
    k.e(
      '#8fd8ff',
      [
        [0.3, 1],
        [0.9, 1],
        [0.35, 1.5],
      ],
      1.4,
      0,
      0,
      0,
      0.04,
    );
    helmet(k, d, -0.5, 1.45);
    k.b('#fff', 1.4, 0.03, 0.22, 1.7, 1.02, 0);
    k.r('#222', 0.7, 0.8, 0.7, 0.2, -2.35, 0.5, 0);
    k.b('#ddd', 0.5, 0.12, 0.5, -2.35, 1.32, 0);
  },
  buggy(k, c, d) {
    k.e(
      c,
      [
        [-1.6, 0.6],
        [1.5, 0.55],
        [2.1, 0.8],
        [1.2, 1.05],
        [-1.4, 1.1],
      ],
      1.25,
    );
    k.c('#c8ccd4', 0.32, 0.32, 0.9, -1.7, 1, 0, 0, PI / 2);
    k.r('#26262c', 1.2, 0.16, 1.05, 0.2, -0.35, 1.02, 0);
    for (const q of [-0.62, 0.62]) {
      k.c('#f4f4f4', 0.07, 0.07, 1.25, -0.95, 1.6, q, 0, -0.15, 8);
      k.c('#f4f4f4', 0.07, 0.07, 1.25, 0.45, 1.55, q, 0, 0.45, 8);
      k.c('#f4f4f4', 0.07, 0.07, 1.1, -0.3, 2.12, q, 0, PI / 2, 8);
    }
    k.c('#f4f4f4', 0.07, 0.07, 1.3, -0.85, 2.12, 0, PI / 2, 0, 8);
    k.c('#f4f4f4', 0.07, 0.07, 1.3, 0.22, 2.12, 0, PI / 2, 0, 8);
    helmet(k, d, -0.3, 1.55);
    lamps(k, 1.7, 1.1, 0.4, 0.22);
    wheel(k, -1.3, 1.1, 0.72, 0.72, c);
    wheel(k, -1.3, -1.1, 0.72, 0.72, c);
    wheel(k, 1.35, 1, 0.58, 0.5, c);
    wheel(k, 1.35, -1, 0.58, 0.5, c);
  },
  truck(k, c, d) {
    k.e(
      c,
      [
        [-2.1, 1.25],
        [2.1, 1.25],
        [2.15, 1.8],
        [0.95, 1.95],
        [-2.1, 1.95],
      ],
      1.9,
    );
    k.e(
      '#1d2a3a',
      [
        [-0.7, 1.9],
        [1, 1.9],
        [0.6, 2.65],
        [-0.6, 2.7],
      ],
      1.6,
    );
    k.r(c, 1.4, 0.16, 1.6, 0.25, 0, 2.62, 0);
    k.b('#26262c', 1.25, 0.12, 1.5, -1.4, 1.98, 0);
    k.c('#e8e8ee', 0.08, 0.08, 1.7, -0.75, 2.95, 0, PI / 2, 0, 8);
    for (const q of [-0.5, 0, 0.5]) k.s('#fff6d0', 0.17, -0.65, 2.98, q);
    k.b('#e8e8ee', 0.2, 0.35, 1.9, 2.2, 1.3, 0);
    lamps(k, 2.18, 1.65, 0.65);
    k.b('#fff', 1.1, 0.02, 0.5, 1.5, 1.94, 0, 0, -0.08);
    for (const x of [-1.4, 1.4])
      for (const z of [-1.25, 1.25]) {
        wheel(k, x, z, 0.92, 0.82, c);
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * TAU;
          k.b('#17171c', 0.22, 0.2, 0.9, x + Math.cos(a) * 0.93, 0.92 + Math.sin(a) * 0.93, z, 0, a);
        }
      }
  },
  rod(k, c, d) {
    k.e(
      c,
      [
        [-2, 0.5],
        [1.9, 0.45],
        [2, 0.85],
        [0.7, 1.1],
        [-2, 1.15],
      ],
      1.35,
    );
    k.e(
      c,
      [
        [-1.8, 1.1],
        [0.2, 1.1],
        [0, 1.95],
        [-1.5, 1.98],
      ],
      1.45,
    );
    k.e(
      '#141d29',
      [
        [-1.55, 1.2],
        [0.28, 1.2],
        [0.08, 1.8],
        [-1.35, 1.82],
      ],
      1.52,
      0,
      0,
      0,
      0.04,
    );
    k.b('#ccd0d8', 0.9, 0.5, 0.7, 1.1, 1.3, 0);
    for (const q of [-1, 1])
      for (let i = 0; i < 4; i++) k.c('#ccd0d8', 0.08, 0.08, 0.7, 0.7 + i * 0.26, 1.25, q * 0.6, q * 0.9, 0, 8);
    k.c('#ccd0d8', 0.28, 0.2, 0.4, 1.1, 1.75, 0);
    for (const q of [-1, 1]) {
      k.e(
        '#ffb400',
        [
          [-0.9, 0.6],
          [1.6, 0.7],
          [-0.2, 0.76],
          [1.2, 0.9],
          [-0.9, 1],
        ],
        0.06,
        0.1,
        0,
        q * 0.7,
        0.01,
      );
    }
    k.b('#e8e8ee', 0.15, 0.7, 0.7, 2.02, 0.8, 0);
    lamps(k, 1.9, 1.05, 0.62, 0.22);
    wheel(k, -1.4, 1.05, 0.78, 0.72);
    wheel(k, -1.4, -1.05, 0.78, 0.72);
    wheel(k, 1.5, 0.95, 0.46, 0.36);
    wheel(k, 1.5, -0.95, 0.46, 0.36);
  },
  hover(k, c, d) {
    k.r('#24262b', 4.7, 0.85, 3, 1.2, 0, 0.02, 0);
    k.t('#33363d', 0.01, 0.01, 0, 0, 0);
    k.r(c, 4.2, 0.5, 2.5, 1.05, 0.05, 0.8, 0);
    k.r('#fff', 2, 0.08, 1.1, 0.4, 1.05, 1.28, 0);
    k.e(
      '#1d2a3a',
      [
        [-0.4, 1.25],
        [0.9, 1.25],
        [0.5, 1.85],
        [-0.2, 1.9],
      ],
      1.3,
      0,
      0,
      0,
      0.06,
    );
    helmet(k, d, -0.75, 1.75, 0, 0.42);
    k.t('#e8ecf2', 0.98, 0.17, -1.85, 2.15, 0, 0, PI / 2);
    for (let i = 0; i < 3; i++) k.b('#ffd23a', 0.08, 1.8, 0.24, -1.85, 2.15, 0, 0, 0, (i * PI) / 3);
    k.s('#e5342b', 0.22, -1.75, 2.15, 0);
    for (const q of [-0.4, 0.4]) k.b(c, 0.6, 1.5, 0.08, -2.35, 2.1, q);
    lamps(k, 2.05, 1.1, 0.75, 0.18);
  },
  tank(k, c, d) {
    for (const q of [-1, 1]) {
      k.r('#24262b', 4.4, 0.95, 0.8, 0.45, 0, 0, q * 1.2);
      for (let i = 0; i < 9; i++) k.b('#3a3d44', 0.16, 0.1, 0.84, -1.9 + i * 0.475, 0.98, q * 1.2);
      for (let i = 0; i < 4; i++) k.c('#9aa0aa', 0.32, 0.32, 0.9, -1.4 + i * 0.93, 0.42, q * 1.2, PI / 2);
    }
    k.e(
      c,
      [
        [-2, 0.55],
        [2, 0.55],
        [2.2, 0.9],
        [1.4, 1.35],
        [-1.9, 1.35],
      ],
      1.7,
    );
    k.c(c, 0.95, 1.1, 0.7, -0.3, 1.7, 0);
    k.c('#24262b', 0.17, 0.17, 2.4, 1.6, 1.75, 0, 0, PI / 2, 12);
    k.c(c, 0.26, 0.26, 0.4, 2.8, 1.75, 0, 0, PI / 2, 12);
    k.c('#fff', 0.42, 0.42, 0.12, -0.6, 2.08, 0);
    helmet(k, d, -0.6, 2.25, 0, 0.34);
    k.c('#ddd', 0.03, 0.03, 1.4, -1, 2.6, 0.6, 0, 0, 5);
  },
};

// ---------- worlds ----------
// props: name -> [halfX, halfZ, rounding, height, mass (loose if set), rolls]
export const WORLDS = [
  {
    id: 'breakfast',
    piece: true,
    trick: {
      kind: 'slide',
      btn: 'Yank',
      name: 'Cloth yank',
      does: 'Pulls the tablecloth sideways and takes your rivals with it.',
      dur: 1.5,
    },
    name: 'Breakfast table',
    vehicle: 'hatch',
    kind: 'table',
    ui: '#2f7fd0',
    width: 18,
    wobble: 2.5,
    space: [9, 22],
    hazards: { jump: 1, patch: 4, mover: 1, block: 3 },
    patches: [
      { kind: 'slick', color: '#fbfaf3' },
      { kind: 'sticky', color: '#c9650e' },
      { kind: 'sticky', color: '#b3122e' },
    ],
    blocks: ['sugar', 'berry'],
    crash: 'crunch',
    A: ['Marmalade', 'Soggy', 'Butter-side', 'Eight o’clock', 'Crusty', 'Two-sugar'],
    B: ['Mile', 'Dash', 'Scramble', 'Circuit', 'Ring', 'Loop'],
    props: {
      knife: [5, 0, 0.7, 0.7],
      cereal: [3, 1, 0.4, 10],
      rack: [4, 1.6, 0.6, 3.6],
      fruit: [0, 0, 6.6, 4.4],
      plate: [0, 0, 7.4, 1],
      bowl: [0, 0, 5.6, 3.6],
      mug: [0, 0, 3.6, 5.6],
      jam: [0, 0, 2.6, 5],
      toast: [1.7, 1.7, 0.8, 1],
      spoon: [5, 0, 0.7, 0.7],
      fork: [5, 0, 0.7, 0.7],
      eggcup: [0, 0, 2, 4.6],
      milk: [2, 2, 0.4, 8],
      sugar: [0, 0, 1.1, 1.8, 0.45],
      berry: [0, 0, 1.2, 2, 0.3, 1],
      orange: [0, 0, 2.5, 5, 1, 1],
    },
    build: {
      knife(k) {
        k.r('#d5dbe3', 6.4, 0.24, 1.05, 0.5, 2.6, 0.1);
        k.r('#c9d0da', 4.8, 0.4, 0.8, 0.35, -3, 0.1);
      },
      cereal(k) {
        k.r('#f08a1d', 6.8, 10, 2.8, 0.2);
        k.b('#fff6da', 6.86, 3.6, 2.86, 0, 6.4, 0);
        k.t('#d9281e', 1.3, 0.42, 0, 6.4, 1.45, 0);
        k.t('#d9281e', 1.3, 0.42, 0, 6.4, -1.45, 0);
        k.b('#ffd23a', 6.2, 0.1, 2.3, 0, 10.02, 0);
        k.b('#b85f0a', 6.2, 0.12, 0.16, 0, 10.04, 0);
      },
      rack(k) {
        k.r('#cfd6df', 9, 0.4, 4, 0.3);
        for (let i = 0; i < 4; i++) {
          k.r('#a5662c', 0.9, 3.6, 3.8, 0.25, -3 + i * 2, 0.4, 0);
          k.b('#e9b366', 0.95, 2.9, 3.1, -3 + i * 2, 2.2, 0);
          k.t('#dfe4ea', 1.9, 0.1, -4 + i * 2, 2.2, 0, 0, PI / 2);
        }
      },
      fruit(k) {
        k.l('#3f77b5', [
          [0, 0.1],
          [3.4, 0.1],
          [5, 1.6],
          [6.6, 3.6],
          [6.2, 3.6],
          [4.6, 1.9],
          [0, 0.8],
        ]);
        k.s('#f28a1c', 2.2, -2.2, 3.6, 1.4);
        k.s('#d9281e', 2.1, 2, 3.5, 1.9);
        k.s('#7fb52e', 2.1, 0.2, 3.6, -2.4);
        k.s('#f28a1c', 2, 3, 3.3, -1.4);
        k.c('#5a3a1c', 0.12, 0.12, 1, 2, 5.8, 1.9);
        k.t('#ffd93a', 3, 0.75, -0.4, 4.6, 0.4, PI / 2 - 0.2, 0, 2.2);
      },
      plate(k, R, v) {
        k.l(v ? '#fdfdfb' : '#cfe4f4', [
          [0, 0.25],
          [4.4, 0.25],
          [5.2, 0.5],
          [7.2, 0.95],
          [7.3, 0.75],
          [5, 0.05],
          [0, 0.05],
        ]);
        k.t('#2f6fc0', 6.6, 0.12, 0, 0.86, 0);
        if (v) {
          k.s('#fff', 3, 0.3, 0.35, 0, 1, 0.16, 0.85);
          k.s('#ffb300', 1.2, 0, 0.65, 0.1, 1, 0.55, 1);
          k.r('#8f2f1c', 1.1, 0.3, 5, 0.5, 3.6, 0.35, 0, 0.2);
          k.r('#a83a22', 1.1, 0.3, 5, 0.5, -3.7, 0.35, 0, -0.15);
        } else
          for (let i = 0; i < 3; i++) {
            k.c('#d9973f', 3, 3.1, 0.5, 0.2 * i, 0.6 + i * 0.5, 0.1 * i);
            if (i === 2) {
              k.b('#ffe88a', 1.3, 0.5, 1.3, 0.4, 2.05, 0.2, 0.4);
              k.c('#a5520d', 1.9, 2.1, 0.06, 0.4, 1.88, 0.2);
            }
          }
      },
      bowl(k, R, v) {
        k.l(v ? '#e5342b' : '#f3b21c', [
          [0, 0.1],
          [2.5, 0.1],
          [2.7, 0.5],
          [4.6, 2],
          [5.5, 3.6],
          [5.2, 3.6],
          [4.3, 2.2],
          [0, 1],
        ]);
        k.c('#fffdf4', 5, 4.8, 0.1, 0, 3, 0);
        for (let i = 0; i < 16; i++) {
          const a = R() * TAU,
            r = R() * 4;
          k.t(
            R.pick(['#d99a3c', '#e5b05a', '#c98528']),
            0.55,
            0.24,
            Math.cos(a) * r,
            3.15,
            Math.sin(a) * r,
            PI / 2 + R.range(-0.4, 0.4),
            R.range(-0.4, 0.4),
          );
        }
      },
      mug(k, R, v) {
        const c = R.pick(TOY);
        k.l(c, [
          [0, 0.05],
          [2.8, 0.05],
          [3, 0.4],
          [3, 5.5],
          [2.7, 5.5],
          [2.7, 0.8],
          [0, 0.8],
        ]);
        k.c(v ? '#4a2410' : '#b5743a', 2.7, 2.7, 0.1, 0, 4.7, 0);
        k.t(c, 1.5, 0.38, 3.2, 2.9, 0, 0);
        k.t('#fff', 3.02, 0.16, 0, 4.4, 0);
        k.t('#fff', 3.02, 0.16, 0, 1.2, 0);
      },
      jam(k, R, v) {
        k.c(v ? '#9c1030' : '#d9790f', 2.3, 2.3, 3.6, 0, 1.9, 0);
        k.c('#e02f3a', 2.45, 2.45, 0.9, 0, 4.4, 0);
        for (let i = 0; i < 6; i++) k.t('#fff', 2.46, 0.05, 0, 4.05 + i * 0.14, 0);
        k.c('#fff8e8', 2.34, 2.34, 1.7, 0, 1.9, 0);
      },
      toast(k) {
        k.r('#a8642a', 5, 0.9, 4.6, 1);
        k.r('#edbd74', 4.4, 0.14, 4, 0.8, 0, 0.85, 0);
        k.b('#ffe88a', 1.5, 0.45, 1.5, 0.4, 1.15, 0.1, 0.5);
      },
      spoon(k) {
        k.s('#d5dae2', 1.5, 4.3, 0.5, 0, 1.25, 0.3, 0.85);
        k.s('#8d95a3', 1.25, 4.3, 0.66, 0, 1.2, 0.2, 0.8);
        k.r('#d5dae2', 7.5, 0.35, 0.55, 0.25, -1.2, 0.3, 0);
        k.s('#d5dae2', 0.6, -5, 0.5, 0, 1.4, 0.4, 0.8);
      },
      fork(k) {
        k.r('#d5dae2', 7, 0.35, 0.55, 0.25, -1.8, 0.3, 0);
        k.r('#d5dae2', 1.8, 0.3, 1.7, 0.4, 2.3, 0.35, 0);
        for (let i = 0; i < 4; i++) k.b('#d5dae2', 2.4, 0.25, 0.22, 4.2, 0.5, -0.7 + i * 0.46);
      },
      eggcup(k, R) {
        k.l(R.pick(TOY), [
          [0, 0.05],
          [1.7, 0.05],
          [1.6, 0.3],
          [0.6, 0.8],
          [0.6, 1.3],
          [1.6, 2],
          [1.8, 3],
          [1.6, 3],
          [0, 2],
        ]);
        k.s('#f0c9a0', 1.55, 0, 3.4, 0, 1, 1.25, 1);
      },
      milk(k) {
        k.b('#fdfdfd', 4.2, 6.2, 4.2, 0, 3.1, 0);
        k.b('#2f7fd0', 4.26, 2.2, 4.26, 0, 2, 0);
        k.e(
          '#fdfdfd',
          [
            [-2.1, 0],
            [2.1, 0],
            [0, 1.6],
          ],
          4.2,
          0,
          6.2,
          0,
          0.02,
        );
        k.b('#2f7fd0', 0.3, 0.8, 4.2, 0, 8, 0);
        k.s('#fff', 0.9, 0, 2.4, 2.1, 1, 1, 0.1);
      },
      sugar(k) {
        k.r('#fffefa', 1.9, 1.8, 1.9, 0.15);
      },
      berry(k) {
        k.s('#d8142c', 1.1, 0, 1, 0, 1, 1, 1);
        for (let i = 0; i < 5; i++)
          k.b('#2f8f35', 0.7, 0.1, 0.25, Math.cos(i * 1.26) * 0.4, 2, Math.sin(i * 1.26) * 0.4, -i * 1.26);
      },
      orange(k) {
        k.s('#ff8a0f', 2.5, 0, 2.5, 0);
        k.c('#3c7a24', 0.3, 0.3, 0.15, 0, 5, 0);
      },
    },
    edge: {
      gap: 3.4,
      build(k) {
        k.t('#dda147', 0.72, 0.34, 0, 0.36, 0);
      },
      r: 0.8,
      tint: ['#ffffff', '#ffe2b0', '#e9b574'],
    },
    litter: {
      n: 130,
      build(k) {
        k.b('#c98d4b', 0.4, 0.22, 0.34, 0, 0.1, 0);
      },
    },
    mover: {
      r: 2.1,
      h: 3.4,
      build(k) {
        k.s('#fff7ea', 1.7, 0, 1.7, 0, 1.3, 1, 1);
        k.b('#e5342b', 1, 0.8, 2, 0, 0.4, 0.0);
        k.s('#ffb300', 0.5, 1.7, 2.5, 0);
        k.s('#fff7ea', 1.1, 1.5, 3, 0);
        k.s('#e5342b', 0.5, 1.4, 4, 0, 1, 0.7, 0.4);
        k.e(
          '#ff8a0f',
          [
            [0, 0],
            [0.8, 0.2],
            [0, 0.4],
          ],
          0.4,
          2.4,
          2.8,
          0,
          0.05,
        );
        for (const q of [-0.5, 0.5]) k.s('#111', 0.17, 2.3, 3.3, q);
        k.c('#c9ccd4', 0.12, 0.12, 1.4, -1, 1.8, 1.9, PI / 2);
        k.t('#c9ccd4', 0.5, 0.16, -1, 1.8, 2.8, 0);
      },
    },
    tile: 34,
    ground(g, S, R) {
      const [a, b] = R.pick([
        ['#2f7fd0', '#9cc9ef'],
        ['#d8323c', '#f3a3a5'],
        ['#1f9a77', '#97d6c0'],
        ['#e08a00', '#f8cf86'],
      ]);
      g.fillStyle = '#fffdf6';
      g.fillRect(0, 0, S, S);
      const q = S / 8;
      for (let i = 0; i < 8; i += 2) {
        g.globalAlpha = 0.5;
        g.fillStyle = b;
        g.fillRect(i * q, 0, q, S);
        g.fillRect(0, i * q, S, q);
      }
      g.globalAlpha = 0.75;
      g.fillStyle = a;
      for (let i = 0; i < 8; i += 2) for (let j = 0; j < 8; j += 2) g.fillRect(i * q, j * q, q, q);
      g.globalAlpha = 0.1;
      g.fillStyle = '#000';
      for (let i = 0; i < S; i += 4) {
        g.fillRect(i, 0, 1, S);
        g.fillRect(0, i, S, 1);
      }
      g.globalAlpha = 1;
    },
    road: [
      '#c98f52',
      0.86,
      (g, W, H, R) => {
        g.strokeStyle = '#e7b678';
        g.lineWidth = 5;
        g.globalAlpha = 0.5;
        for (let y = 0; y < H; y += 16) {
          g.beginPath();
          g.moveTo(0, y);
          g.lineTo(W, y);
          g.stroke();
        }
        g.strokeStyle = '#9a6330';
        g.lineWidth = 3;
        for (let x = 0; x < W; x += W / 9) {
          g.beginPath();
          g.moveTo(x, 0);
          g.lineTo(x, H);
          g.stroke();
        }
        g.globalAlpha = 1;
      },
    ],
    side: '#f3e2c4',
    rough: 0.85,
    floor: tiles('#c9b79c', '#e8dcc4', 4),
    skid: '#5a4632',
  },

  {
    id: 'desk',
    piece: true,
    trick: {
      kind: 'gust',
      btn: 'Fan',
      name: 'Desk fan',
      does: 'Blows rivals and loose paper across the desk.',
      dur: 2.4,
    },
    name: 'Homework desk',
    vehicle: 'gt',
    kind: 'table',
    ui: '#d98200',
    width: 18,
    wobble: 1.5,
    space: [8, 20],
    hazards: { jump: 2, patch: 2, mover: 1, block: 3 },
    patches: [
      { kind: 'slick', color: '#16307d' },
      { kind: 'sticky', color: '#f1efe4' },
    ],
    blocks: ['rubber', 'die'],
    crash: 'crunch',
    A: ['Long Division', 'Detention', 'Late Essay', 'Spelling', 'Compass', 'Inkblot'],
    B: ['Dash', 'Ring', 'Raceway', 'Bends', 'Relay', 'Loop'],
    props: {
      laptop: [9, 5.4, 0.6, 1.4],
      mouse: [0.8, 0, 1.5, 1.4],
      lamp: [0, 0, 4.2, 12],
      books: [6, 4, 0.4, 4.4],
      pencil: [6, 0, 0.7, 1.3],
      pot: [0, 0, 3, 8],
      tape: [0, 0, 3, 2.2],
      stapler: [3.4, 0.6, 0.6, 2.6],
      calc: [2.6, 3.8, 0.5, 1],
      notes: [1.9, 1.9, 0.3, 1.4],
      globe: [0, 0, 3.4, 8],
      sharp: [0.8, 0.8, 0.5, 1.6, 0.5],
      rubber: [0, 0, 1.2, 1.4, 0.4],
      die: [0, 0, 1.2, 1.8, 0.4],
      paper: [0, 0, 1.8, 3, 0.15, 1],
    },
    build: {
      laptop(k) {
        k.r('#c3c9d2', 19.2, 0.9, 12, 0.8);
        k.r('#30343c', 17, 0.12, 6, 0.3, 0, 0.88, -1.6);
        for (let i = 0; i < 12; i++)
          for (let j = 0; j < 4; j++) k.b('#f3f4f6', 1.1, 0.16, 1.1, -7.6 + i * 1.38, 1.02, -3.8 + j * 1.42);
        k.r('#aab1bc', 5.6, 0.1, 3.2, 0.3, 0, 0.88, 3.8);
        k.add(new THREE.BoxGeometry(19.2, 0.5, 12.4), '#c3c9d2', 0, 5.6, -8.6, PI / 2 - 0.5);
        k.add(new THREE.BoxGeometry(17.8, 0.1, 10.8), '#2c7fd0', 0, 5.7, -8.24, PI / 2 - 0.5);
        k.add(new THREE.BoxGeometry(8, 0.1, 5), '#ffffff', -3, 6.2, -7.9, PI / 2 - 0.5);
        k.add(new THREE.BoxGeometry(5, 0.1, 3.4), '#ffd23a', 4.6, 4.6, -8.7, PI / 2 - 0.5);
      },
      mouse(k) {
        k.s('#f4f5f7', 1.6, 0, 0.5, 0, 0.8, 0.6, 1.25);
        k.b('#8b929d', 0.1, 0.1, 1.4, 0, 1.44, -0.9);
      },
      lamp(k) {
        k.c('#d9281e', 4, 4.2, 0.9, 0, 0.45, 0);
        k.c('#dfe3e8', 0.35, 0.35, 11, 0, 6, 0);
        k.c('#dfe3e8', 0.3, 0.3, 6.5, 0, 11, 2.4, 1.1);
        k.add(new THREE.ConeGeometry(3.4, 4, 22, 1, true), '#d9281e', 0, 11, 5.6, -0.3);
        k.s('#fff3c4', 1.4, 0, 10.2, 5.8);
      },
      books(k, R) {
        let y = 0;
        for (let i = 0; i < 3; i++) {
          const w = 12.6 - i * 1.4,
            d = 8.6 - i,
            c = R.pick(TOY),
            a = R.range(-0.12, 0.12);
          k.r(c, w, 0.22, d, 0.2, 0, y, 0, a);
          k.b('#f6f0de', w - 0.5, 1, d - 0.5, 0.1, y + 0.7, 0, a);
          k.r(c, w, 0.22, d, 0.2, 0, y + 1.2, 0, a);
          if (i === 2) {
            k.b('#fff', w * 0.5, 0.04, d * 0.22, 0, y + 1.44, -1, a);
            k.b('#fff', w * 0.34, 0.04, 0.3, 0, y + 1.44, 1.2, a);
          }
          y += 1.44;
        }
      },
      pencil(k, R) {
        const c = R.pick(['#f5b400', '#e5342b', '#1f6fd6', '#27a349']);
        k.c(c, 0.65, 0.65, 10, 0, 0.65, 0, 0, PI / 2, 6);
        k.c('#e9c48e', 0.1, 0.65, 1.7, 5.85, 0.65, 0, 0, -PI / 2, 6);
        k.c('#222', 0.02, 0.25, 0.6, 6.45, 0.65, 0, 0, -PI / 2, 6);
        k.c('#c0c4cc', 0.68, 0.68, 0.8, -5.2, 0.65, 0, 0, PI / 2, 14);
        k.c('#ff8fa8', 0.62, 0.62, 0.9, -6, 0.65, 0, 0, PI / 2, 14);
      },
      pot(k, R) {
        k.l(R.pick(TOY), [
          [0, 0.05],
          [2.7, 0.05],
          [2.9, 5],
          [2.6, 5],
          [2.4, 0.5],
          [0, 0.5],
        ]);
        for (let i = 0; i < 7; i++) {
          const a = i * 0.9,
            c = TOY[i];
          k.c(c, 0.3, 0.3, 5.6, Math.cos(a) * 1.7, 5, Math.sin(a) * 1.7, Math.sin(a) * 0.16, -Math.cos(a) * 0.16, 6);
          k.c(
            '#e9c48e',
            0.05,
            0.3,
            0.8,
            Math.cos(a) * 2.2,
            8.1,
            Math.sin(a) * 2.2,
            Math.sin(a) * 0.16,
            -Math.cos(a) * 0.16,
            6,
          );
        }
      },
      tape(k) {
        k.l('#e8d28e', [
          [1.7, 0],
          [2.9, 0],
          [2.9, 2],
          [1.7, 2],
          [1.7, 0],
        ]);
        k.l('#1f6fd6', [
          [1.4, 0.1],
          [1.72, 0.1],
          [1.72, 2.1],
          [1.4, 2.1],
          [1.4, 0.1],
        ]);
      },
      stapler(k, R) {
        const c = R.pick(TOY);
        k.r('#2a2a30', 8, 0.4, 1.9, 0.5);
        k.e(
          c,
          [
            [-3.8, 1],
            [3.9, 0.9],
            [3.9, 1.7],
            [2.8, 2.3],
            [-3.4, 2.5],
          ],
          1.7,
        );
        k.b('#d0d4da', 6.8, 0.4, 1.1, 0.3, 0.75, 0);
      },
      calc(k) {
        k.r('#2b3440', 6, 0.9, 8.4, 0.6);
        k.b('#b6d8a8', 4.6, 0.08, 1.6, 0, 0.95, -2.7);
        for (let i = 0; i < 4; i++)
          for (let j = 0; j < 4; j++)
            k.r(i === 3 ? '#ff7a1a' : '#eef1f4', 0.95, 0.3, 0.9, 0.2, -1.75 + i * 1.18, 0.85, -0.9 + j * 1.25);
      },
      notes(k, R) {
        k.b(R.pick(['#ffe45c', '#ff9ec2', '#9be38b', '#8fd2ff']), 4, 1.3, 4, 0, 0.65, 0);
        k.b('#333', 2.4, 0.02, 0.16, -0.1, 1.32, -0.8);
        k.b('#333', 2.8, 0.02, 0.16, 0.1, 1.32, 0);
        k.b('#333', 1.6, 0.02, 0.16, -0.5, 1.32, 0.8);
      },
      globe(k) {
        k.c('#6a3f1f', 2.4, 2.8, 0.6, 0, 0.3, 0);
        k.c('#c9a24a', 0.25, 0.25, 1.4, 0, 1.2, 0);
        k.s('#2b86d9', 3, 0, 4.9, 0);
        for (const [x, y, z, s] of [
          [1.4, 6.5, 1.4, 1.4],
          [-1.6, 5.8, 1.7, 1.2],
          [0.4, 7.2, -1.4, 1.2],
          [-1.9, 6.4, -1, 1.3],
          [1.8, 4.6, 1.6, 1],
        ])
          k.s('#45ab4d', s, x, y, z, 1, 0.8, 1);
        k.t('#c9a24a', 3.35, 0.16, 0, 4.9, 0, 0);
      },
      sharp(k) {
        k.e(
          '#c0c6d0',
          [
            [-1.2, 0],
            [1.2, 0],
            [1.2, 1.6],
            [-1.2, 1.2],
          ],
          1.6,
          0,
          0,
          0,
          0.05,
        );
        k.c('#222', 0.5, 0.5, 0.1, 1.22, 0.7, 0, 0, PI / 2);
        k.b('#eef', 1.9, 0.06, 0.5, 0, 1.46, 0, 0, 0.16);
      },
      rubber(k) {
        k.r('#f4f4f6', 2.4, 1.2, 1.5, 0.3);
        k.r('#1f6fd6', 1.4, 1.3, 1.6, 0.1, -0.5, 0, 0);
      },
      die(k) {
        k.r('#fdfdfd', 1.9, 1.9, 1.9, 0.35);
        for (const [x, z] of [
          [0.5, 0.5],
          [-0.5, -0.5],
          [0.5, -0.5],
          [-0.5, 0.5],
          [0, 0],
        ])
          k.c('#e5342b', 0.2, 0.2, 0.05, x, 1.9, z);
      },
      paper(k, R) {
        k.add(new THREE.IcosahedronGeometry(1.8, 1), '#f7f5ee', 0, 1.6, 0, 1, 2, 0, 1, 0.9, 1.1);
      },
    },
    edge: {
      gap: 4.2,
      build(k) {
        k.c('#ffffff', 0.55, 0.55, 0.5, 0, 0.5, 0);
        k.c('#ffffff', 0.8, 0.55, 0.3, 0, 0.9, 0);
        k.c('#c9ccd4', 0.08, 0.08, 0.5, 0, 0.2, 0, 0, 0, 6);
      },
      r: 0.8,
      tint: ['#e5342b', '#1f6fd6', '#ffc21a', '#27a349'],
    },
    litter: {
      n: 90,
      build(k) {
        k.b('#ff9db4', 0.7, 0.1, 0.16, 0, 0.06, 0);
      },
    },
    mover: {
      r: 2,
      h: 3,
      build(k) {
        k.r('#7ed0e8', 3, 1.4, 2.4, 0.5, 0, 0.8, 0);
        k.r('#e5342b', 1.6, 1.4, 1.6, 0.3, 0.6, 2, 0);
        for (const q of [-0.4, 0.4]) {
          k.s('#fff', 0.4, 1.5, 3, q);
          k.s('#111', 0.18, 1.85, 3, q);
        }
        for (const x of [-1, 1]) for (const z of [-1.1, 1.1]) k.c('#222', 0.6, 0.6, 0.5, x, 0.6, z, PI / 2);
        k.c('#c9ccd4', 0.1, 0.1, 1, -1.9, 1.5, 0, 0, PI / 2);
        k.t('#ffc21a', 0.6, 0.16, -2.6, 1.5, 0, PI / 2);
      },
    },
    tile: 60,
    ground(g, S, R) {
      const [a, b] = R.pick([
        ['#c98a4b', '#7a4418'],
        ['#a8602f', '#5a2a0e'],
        ['#dcb27a', '#a06c33'],
        ['#7e4a2c', '#3c1c0c'],
      ]);
      wood(a, b, 4)(g, S, R);
    },
    road: [
      '#fdfdf8',
      0.93,
      (g, W, H) => {
        g.strokeStyle = '#8fc4ea';
        g.lineWidth = 2;
        g.globalAlpha = 0.6;
        for (let x = 0; x <= W; x += W / 12) {
          g.beginPath();
          g.moveTo(x, 0);
          g.lineTo(x, H);
          g.stroke();
        }
        for (let y = 0; y < H; y += H / 12) {
          g.beginPath();
          g.moveTo(0, y);
          g.lineTo(W, y);
          g.stroke();
        }
        g.globalAlpha = 1;
      },
    ],
    side: '#8a5226',
    rough: 0.45,
    floor: tiles('#5d6f86', '#657890', 2),
    skid: '#33333a',
  },

  {
    id: 'pool',
    trick: {
      kind: 'tip',
      btn: 'Tip',
      name: 'Table tip',
      does: 'Tilts the table, so cars and balls roll to one side.',
      dur: 1.5,
    },
    name: 'Pool table',
    vehicle: 'formula',
    kind: 'wall',
    ui: '#0a8f5a',
    width: 19,
    wobble: 1,
    space: [9, 24],
    deep: true,
    hazards: { block: 5, jump: 2, patch: 1 },
    patches: [{ kind: 'slick', color: '#5fa8e8' }],
    blocks: ['ball', 'stripe'],
    crash: 'clack',
    A: ['Side Pocket', 'Black Ball', 'Snookered', 'Chalk Dust', 'Two Shots', 'Corner Bag'],
    B: ['Break', 'Speedway', 'Double', 'Run-out', 'Circuit', 'Ring'],
    props: {
      rack: [0, 0, 6.2, 1.4],
      cue: [15, 0, 0.6, 1.2],
      rest: [9, 0, 0.8, 1.4],
      chalk: [0.8, 0.8, 0.4, 2, 0.5],
      pint: [0, 0, 2.7, 7],
      mat: [2.6, 2.6, 0.5, 0.4],
      ball: [0, 0, 1.7, 3.4, 0.7, 1],
      stripe: [0, 0, 1.7, 3.4, 0.7, 1],
      eight: [0, 0, 1.7, 3.4, 0.7, 1],
    },
    build: {
      rack(k) {
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * TAU;
          k.r('#8a4a1e', 11, 1.3, 0.9, 0.3, Math.cos(a) * 3.2, 0, -Math.sin(a) * 3.2, a + PI / 2);
          k.c('#8a4a1e', 0.5, 0.5, 1.3, Math.cos(a + PI / 3) * 6.2, 0.65, -Math.sin(a + PI / 3) * 6.2);
        }
        let n = 0;
        for (let r = 0; r < 3; r++)
          for (let i = 0; i <= r; i++) k.s(TOY[n++], 1.25, 1.9 - r * 1.9, 1.25, (i - r / 2) * 2.3);
      },
      cue(k) {
        k.c('#e6c188', 0.3, 0.42, 18, 6.5, 0.6, 0, 0, -PI / 2);
        k.c('#23120c', 0.42, 0.62, 11, -8, 0.6, 0, 0, -PI / 2);
        k.c('#c9a24a', 0.47, 0.47, 0.4, -2.4, 0.6, 0, 0, PI / 2);
        k.c('#fff', 0.32, 0.32, 0.6, 15.3, 0.6, 0, 0, PI / 2);
        k.c('#2b86d9', 0.3, 0.3, 0.3, 15.7, 0.6, 0, 0, PI / 2);
        for (let i = 0; i < 5; i++) k.c('#e5342b', 0.56, 0.56, 0.3, -11 + i * 0.7, 0.6, 0, 0, PI / 2);
      },
      rest(k) {
        k.c('#7a4a22', 0.35, 0.35, 17, -0.5, 0.6, 0, 0, PI / 2);
        k.b('#e0b848', 0.3, 2.4, 0.5, 8.6, 1, 0.5, 0, 0, 0.8);
        k.b('#e0b848', 0.3, 2.4, 0.5, 8.6, 1, -0.5, 0, 0, -0.8);
      },
      chalk(k) {
        k.r('#1a4fa0', 2.2, 2, 2.2, 0.15);
        k.c('#6fb2ee', 0.75, 0.75, 0.1, 0, 1.98, 0);
      },
      pint(k) {
        k.l('#e89a1c', [
          [0, 0.1],
          [1.9, 0.1],
          [2.5, 5.2],
          [0, 5.2],
        ]);
        k.c('#fff8e6', 2.6, 2.5, 1, 0, 5.7, 0);
        k.t('#ffffff', 2.55, 0.1, 0, 6.3, 0);
      },
      mat(k, R) {
        k.r(R.pick(TOY), 6, 0.35, 6, 0.8);
        k.t('#fff', 1.9, 0.16, 0, 0.36, 0);
        k.s('#fff', 0.7, 0, 0.34, 0, 1, 0.15, 1);
      },
      ball(k, R) {
        const c = R.pick(TOY);
        k.s(c, 1.7, 0, 1.7, 0);
        k.s('#fff', 0.75, 0, 2.75, 0, 1, 0.92, 1);
        k.s('#111', 0.22, 0, 3.36, 0, 1, 0.5, 1.4);
      },
      stripe(k, R) {
        k.s('#fffdf4', 1.7, 0, 1.7, 0);
        k.s(R.pick(TOY), 1.72, 0, 1.7, 0, 1.005, 0.55, 1.005);
        k.s('#111', 0.22, 0, 3.4, 0, 1, 0.4, 1.4);
      },
      eight(k) {
        k.s('#15151a', 1.7, 0, 1.7, 0);
        k.s('#fff', 0.75, 0, 2.75, 0, 1, 0.92, 1);
        k.s('#111', 0.22, 0, 3.36, 0, 1, 0.5, 1.4);
      },
    },
    edge: {
      gap: 3.6,
      build(k) {
        k.c('#ffffff', 0.5, 0.55, 0.2, 0, 0.1, 0);
      },
      r: 0.5,
      tint: ['#ffffff', '#cfe6ff'],
    },
    litter: {
      n: 60,
      build(k) {
        k.s('#a8d0f4', 0.24, 0, 0.05, 0, 1, 0.4, 1);
      },
    },
    tile: 40,
    ground(g, S, R) {
      const c = R.pick([
        ['#0b8a55', '#067044', '#12a166'],
        ['#14619c', '#0d4d80', '#2378b8'],
        ['#96203a', '#7a162c', '#ad2f4b'],
        ['#0b8a55', '#067044', '#12a166'],
      ]);
      g.fillStyle = c[0];
      g.fillRect(0, 0, S, S);
      speck(g, S, R, 26000, [c[1], c[2]], 1, 3, 0.5);
    },
    road: ['#ffffff', 0.13],
    side: '#0a5c3b',
    rough: 0.95,
    floor: wood('#6b4526', '#3a2010', 6),
    skid: '#04331f',
  },

  {
    id: 'bath',
    trick: {
      kind: 'wave',
      btn: 'Wave',
      name: 'Big wave',
      does: 'Sends a wave across the tub that sweeps boats aside.',
      dur: 2.1,
    },
    name: 'Bathtub',
    vehicle: 'boat',
    kind: 'wall',
    ui: '#0b8fb8',
    width: 20,
    wobble: 3,
    space: [9, 22],
    suction: 52,
    deep: true,
    hazards: { jump: 2, mover: 2, block: 3, patch: 1 },
    patches: [{ kind: 'sticky', color: '#ffffff' }],
    blocks: ['duckling', 'bob'],
    crash: 'crunch',
    A: ['Rubber Duck', 'Plughole', 'Soapy', 'Overflow', 'Behind-the-ears', 'Lukewarm'],
    B: ['Regatta', 'Rapids', 'Sprint', 'Straits', 'Splash', 'Channel'],
    props: {
      duck: [0, 0, 4.2, 8],
      soap: [2.6, 1.2, 1, 1.6, 1.2],
      sponge: [3, 2, 0.8, 2.6, 0.9],
      bottle: [4.4, 0, 1.9, 3.6],
      foam: [0, 0, 4.4, 1.4],
      whale: [2.8, 0, 2.6, 4.4],
      loofah: [3.4, 0, 1.6, 3],
      duckling: [0, 0, 1.5, 3, 0.5],
      bob: [0, 0, 1.4, 2.8, 0.4, 1],
      sail: [1.8, 0, 1.4, 6, 0.9],
    },
    build: {
      duck(k, R, v) {
        duck(k, 2.6, v ? '#ffcf1a' : '#ffd94a');
      },
      duckling(k) {
        duck(k, 0.95, '#ffcf1a');
      },
      soap(k, R) {
        k.r(R.pick(['#ff9ec2', '#bfe8a8', '#f6efe0']), 7.2, 1.5, 4.4, 1.6);
        k.r('#ffffff', 4.4, 0.12, 2.2, 0.8, 0, 1.46, 0);
      },
      sponge(k) {
        k.r('#ffc93a', 7.4, 1.8, 5.4, 0.8);
        k.r('#27a349', 7.4, 0.7, 5.4, 0.8, 0, 1.8, 0);
        for (let i = 0; i < 10; i++) k.s('#d89a12', 0.3, -3 + i * 0.7, 1, (i % 2 ? 1 : -1) * 2.65, 1, 1, 0.3);
      },
      bottle(k, R) {
        const c = R.pick(TOY);
        k.c(c, 1.8, 1.8, 7.5, -1, 1.5, 0, 0, PI / 2);
        k.s(c, 1.8, 2.75, 1.5, 0, 0.5, 1, 1);
        k.c('#fff', 0.8, 0.8, 1.4, 4, 1.5, 0, 0, PI / 2);
        k.c('#fff', 1.83, 1.83, 3.6, -1, 1.5, 0, 0, PI / 2);
      },
      foam(k, R) {
        for (let i = 0; i < 22; i++) {
          const a = R() * TAU,
            r = Math.sqrt(R()) * 3.6;
          k.s(R.pick(['#ffffff', '#eef8ff', '#e2f2fb']), R.range(0.7, 1.5), Math.cos(a) * r, 0.1, Math.sin(a) * r);
        }
      },
      whale(k) {
        k.s('#3a7fd0', 2.9, 0, 1.4, 0, 1.55, 0.95, 1);
        k.s('#dff0ff', 2.6, 0.5, 0.6, 0, 1.5, 0.7, 0.98);
        k.s('#3a7fd0', 1.2, -4.7, 2.8, 1, 0.8, 0.3, 1.2);
        k.s('#3a7fd0', 1.2, -4.7, 2.8, -1, 0.8, 0.3, 1.2);
        for (const q of [-1, 1]) k.s('#111', 0.3, 3.3, 2, q * 1.6);
        k.c('#8fd8ff', 0.7, 0.2, 1.4, 0.5, 4.6, 0);
      },
      loofah(k) {
        k.c('#e2bf83', 1.5, 1.5, 8, 0, 1, 0, 0, PI / 2, 12);
        for (let i = 0; i < 9; i++) k.t('#c99f5c', 1.52, 0.14, -3.6 + i * 0.9, 1, 0, 0, PI / 2);
      },
      bob(k) {
        k.s('#fff', 1.4, 0, 1, 0);
        k.s('#e5342b', 1.43, 0, 1.35, 0, 1, 0.75, 1);
        k.c('#fff', 0.15, 0.15, 1, 0, 2.7, 0);
      },
      sail(k, R) {
        const c = R.pick(TOY);
        k.r(c, 5.6, 1.2, 2.2, 1);
        k.c('#e6c188', 0.14, 0.14, 6, 0, 3.6, 0);
        k.e(
          '#fff',
          [
            [0.2, 0],
            [2.4, 0],
            [0.2, 4.6],
          ],
          0.1,
          0,
          1.8,
          0,
          0.02,
        );
        k.e(
          '#ffe45c',
          [
            [-0.2, 0],
            [-2, 0],
            [-0.2, 3.8],
          ],
          0.1,
          0,
          1.8,
          0,
          0.02,
        );
      },
    },
    edge: {
      gap: 3.2,
      build(k) {
        k.s('#ffffff', 0.62, 0, 0.15, 0);
        k.s('#f2fbff', 0.4, 0.6, 0.1, 0.3);
        k.s('#e6f6ff', 0.34, -0.5, 0.1, -0.35);
      },
      r: 0.9,
      tint: ['#ffffff', '#dff4ff'],
    },
    litter: {
      n: 90,
      build(k) {
        k.s('#eafaff', 0.4, 0, 0.05, 0);
      },
    },
    mover: {
      r: 2.4,
      h: 5,
      build(k) {
        duck(k, 1.5, '#ffcf1a');
        k.t('#e5342b', 1.75, 0.35, 0, 0.5, 0);
      },
    },
    tile: 46,
    water: true,
    ground(g, S) {
      g.fillStyle = '#17a3c4';
      g.fillRect(0, 0, S, S);
    },
    road: ['#07627f', 0.5],
    side: '#0b7f9c',
    rough: 0.12,
    floor: tiles('#dcebef', '#9cc3cf', 4),
    skid: '#ffffff',
  },

  {
    id: 'sand',
    trick: {
      kind: 'bog',
      btn: 'Sink',
      name: 'Quicksand',
      does: 'Softens the sand under your rivals and slows them down.',
      dur: 2.6,
    },
    name: 'Sandpit',
    vehicle: 'buggy',
    kind: 'wall',
    ui: '#e0791b',
    width: 18,
    wobble: 4,
    space: [8, 19],
    hazards: { jump: 4, patch: 2, mover: 1, block: 2 },
    patches: [
      { kind: 'sticky', color: '#a87436' },
      { kind: 'slick', color: '#59b6d8' },
    ],
    blocks: ['shell', 'pebble'],
    crash: 'crunch',
    A: ['Bucket', 'Dune', 'Moat', 'Ice-lolly', 'Seagull', 'Sandcastle'],
    B: ['Rally', 'Scramble', 'Run', 'Loop', 'Stages', 'Thousand'],
    props: {
      castle: [3.4, 3.4, 1, 8],
      bucket: [0, 0, 3.4, 6],
      spade: [6, 0, 1.4, 1.2],
      star: [0, 0, 2.6, 1],
      beach: [0, 0, 3.6, 7.2, 0.5, 1],
      flop: [3.2, 0, 1.6, 1.4, 0.6],
      lolly: [3, 0, 1, 1],
      rake: [6, 0, 1.4, 1],
      shell: [0, 0, 1.3, 1.3, 0.5],
      pebble: [0, 0, 1.2, 1.3, 0.8],
      towel: [6, 4, 0.3, 0.2],
    },
    build: {
      castle(k, R) {
        const c = '#d9ab62',
          d = '#c8984e';
        k.b(c, 6.4, 3.4, 6.4, 0, 1.7, 0);
        for (const x of [-1, 1])
          for (const z of [-1, 1]) {
            k.c(d, 1.4, 1.9, 5.4, x * 3, 2.7, z * 3, 0, 0, 14);
            for (let i = 0; i < 6; i++)
              k.b(
                c,
                0.55,
                0.6,
                0.55,
                x * 3 + Math.cos(i * 1.05) * 1.1,
                5.6,
                z * 3 + Math.sin(i * 1.05) * 1.1,
                -i * 1.05,
              );
          }
        k.c(d, 1.5, 2.1, 3, 0, 4.8, 0, 0, 0, 14);
        k.c('#7a4a22', 0.1, 0.1, 3, 0, 7.4, 0, 0, 0, 6);
        k.e(
          R.pick(TOY),
          [
            [0, 0],
            [1.9, 0.6],
            [0, 1.2],
          ],
          0.1,
          0,
          7.6,
          0,
          0.01,
        );
        k.s('#5f3f1c', 1, 0, 0.8, 3.2, 1, 1.3, 0.15);
      },
      bucket(k, R) {
        const c = R.pick(TOY);
        k.l(c, [
          [0, 0.05],
          [2.2, 0.05],
          [3.1, 5.4],
          [3.4, 5.4],
          [3.4, 5.9],
          [2.8, 5.9],
          [2, 0.6],
          [0, 0.6],
        ]);
        k.c('#dcb16a', 2.7, 2.6, 0.4, 0, 5, 0);
        k.s('#dcb16a', 2.5, 0, 5.1, 0, 1, 0.35, 1);
        k.t('#fff', 3.1, 0.14, 0, 5.8, 0, -0.5, 0, PI);
      },
      spade(k, R) {
        const c = R.pick(TOY);
        k.r(c, 4.6, 0.5, 3.4, 1, 4.4, 0.3, 0);
        k.c('#e6c188', 0.4, 0.4, 8, -1.6, 0.6, 0, 0, PI / 2);
        k.r(c, 0.8, 0.7, 2.8, 0.3, -6, 0.3, 0);
      },
      star(k, R) {
        const c = R.pick(['#ff7a4a', '#e8486a', '#f5a03a']);
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * TAU;
          k.add(
            new THREE.ConeGeometry(0.95, 3, 8),
            c,
            Math.cos(a) * 1.4,
            0.35,
            -Math.sin(a) * 1.4,
            0,
            a,
            -PI / 2,
            0.5,
            1,
            1,
          );
          for (let j = 0; j < 3; j++)
            k.s('#ffe0c4', 0.16, Math.cos(a) * (0.6 + j * 0.6), 0.8 - j * 0.14, -Math.sin(a) * (0.6 + j * 0.6));
        }
        k.s(c, 1, 0, 0.4, 0, 1, 0.55, 1);
      },
      beach(k) {
        const cs = ['#e5342b', '#fff', '#ffc21a', '#fff', '#1f6fd6', '#fff'];
        for (let i = 0; i < 6; i++)
          k.add(new THREE.SphereGeometry(3.5, 5, 14, (i / 6) * TAU, TAU / 6), cs[i], 0, 3.5, 0);
        k.c('#fff', 0.7, 0.7, 0.1, 0, 6.98, 0);
      },
      flop(k, R) {
        const c = R.pick(TOY);
        k.r(c, 8.6, 0.7, 3.2, 1.5);
        k.r('#fff', 8, 0.1, 2.7, 1.3, 0, 0.68, 0);
        k.b(c, 2.6, 0.25, 0.4, 1.6, 1.2, 0.7, 0.5);
        k.b(c, 2.6, 0.25, 0.4, 1.6, 1.2, -0.7, -0.5);
      },
      lolly(k, R) {
        k.r(R.pick(['#ff5b8a', '#7bd13c', '#ff8a1a']), 5, 0.9, 2, 0.8, 1.3, 0, 0);
        k.r('#e6c188', 3, 0.3, 0.7, 0.2, -2.6, 0.3, 0);
      },
      rake(k) {
        k.c('#27a349', 0.35, 0.35, 9, -1.4, 0.5, 0, 0, PI / 2);
        k.b('#27a349', 0.5, 0.5, 4.4, 3.4, 0.6, 0);
        for (let i = 0; i < 6; i++) k.b('#27a349', 1.4, 0.3, 0.3, 4.2, 0.4, -1.9 + i * 0.76);
      },
      shell(k, R) {
        const c = R.pick(['#ffd9c4', '#ffeedd', '#f4b6a4']);
        for (let i = 0; i < 7; i++) {
          const a = -1 + i / 3;
          k.s(
            c,
            0.32,
            Math.cos(a) * 0.7,
            0.3,
            Math.sin(a) * 0.7,
            1 + Math.cos(a) * 1.6,
            1.4,
            1 + Math.abs(Math.sin(a)),
          );
        }
        k.s(c, 0.5, -0.3, 0.4, 0);
      },
      pebble(k, R) {
        k.s(R.pick(['#8b8f99', '#b9b1a4', '#6d6a72']), 1.2, 0, 0.5, 0, 1.1, 0.7, 0.9);
      },
      towel(k, R) {
        const c = R.pick(TOY);
        k.r('#fff', 13, 0.2, 9, 0.4);
        for (let i = 0; i < 5; i++) k.b(c, 1.3, 0.03, 9, -5 + i * 2.5, 0.21, 0);
      },
    },
    edge: {
      gap: 3.8,
      build(k) {
        k.s('#ffffff', 0.62, 0, 0.22, 0, 1.1, 0.7, 0.85);
      },
      r: 0.7,
      tint: ['#8d8892', '#c4bcae', '#ffe3d2', '#75727c'],
    },
    litter: {
      n: 170,
      build(k) {
        k.s('#fff0dc', 0.22, 0, 0.05, 0, 1.4, 0.5, 1);
      },
    },
    mover: {
      r: 2.1,
      h: 2.6,
      build(k) {
        k.s('#e8452c', 1.6, 0, 1.2, 0, 0.9, 0.65, 1.3);
        for (const q of [-1, 1]) {
          k.s('#e8452c', 0.8, 1.5, 0.8, q * 2, 1.2, 0.7, 0.7);
          k.c('#e8452c', 0.12, 0.12, 1, 0.7, 2.2, q * 0.5);
          k.s('#fff', 0.3, 0.7, 2.8, q * 0.5);
          k.s('#111', 0.16, 0.95, 2.85, q * 0.5);
          for (let i = 0; i < 3; i++) k.b('#c23218', 0.2, 0.2, 1.6, -0.8 + i * 0.7, 0.6, q * 2, 0, 0, q * 0.5);
        }
      },
    },
    tile: 44,
    ground(g, S, R) {
      g.fillStyle = '#ecca8a';
      g.fillRect(0, 0, S, S);
      g.lineWidth = 5;
      for (let i = 0; i < 28; i++) {
        g.strokeStyle = i % 2 ? '#d9b06a' : '#f8dda6';
        g.globalAlpha = 0.5;
        g.beginPath();
        for (let x = 0; x <= S; x += 16) g.lineTo(x, (i / 28) * S + Math.sin((x / S) * TAU * 2 + i * 0.5) * 9);
        g.stroke();
      }
      speck(g, S, R, 22000, ['#b98a48', '#fff0c8', '#8a6636'], 1, 3, 0.5);
    },
    road: ['#a8733a', 0.42],
    side: '#c99a55',
    rough: 1,
    floor: (g, S, R) => {
      g.fillStyle = '#3fb2d8';
      g.fillRect(0, 0, S, S);
      speck(g, S, R, 500, ['#bff0ff'], 4, 20, 0.4);
    },
    wetPit: true,
    skid: '#8a5f2c',
  },

  {
    id: 'garden',
    trick: {
      kind: 'soak',
      btn: 'Hose',
      name: 'Hosepipe',
      does: 'Soaks the track, so your rivals lose grip.',
      dur: 2.6,
    },
    name: 'Back garden',
    vehicle: 'truck',
    kind: 'wall',
    ui: '#3f8f1f',
    width: 19,
    wobble: 4,
    space: [8, 19],
    hazards: { jump: 3, patch: 4, mover: 2, block: 3 },
    patches: [
      { kind: 'sticky', color: '#5a3a1c' },
      { kind: 'slick', color: '#6fb4d6' },
    ],
    blocks: ['stone', 'conker'],
    crash: 'crunch',
    A: ['Slug', 'Compost', 'Hosepipe', 'Gnome', 'Dandelion', 'Lawn-edge'],
    B: ['Trail', 'Hill Climb', 'Bog', 'Rumble', 'Track', 'Derby'],
    props: {
      pot: [0, 0, 3.6, 7],
      gnome: [0, 0, 2.6, 9],
      can: [2.6, 0, 3, 7],
      mush: [0, 0, 2.6, 5],
      daisy: [0, 0, 1.6, 4.6],
      log: [5, 0, 1.6, 3.4],
      tuft: [0, 0, 2, 3],
      trowel: [4.6, 0, 1.2, 1.2],
      tennis: [0, 0, 1.8, 3.6, 0.3, 1],
      stone: [0, 0, 1.5, 1.7, 1],
      conker: [0, 0, 1.1, 2, 0.3, 1],
      leaf: [2, 0, 1.4, 0.3, 0.1],
    },
    build: {
      pot(k, R) {
        k.l('#c8623a', [
          [0, 0.05],
          [2.5, 0.05],
          [3.2, 4.4],
          [3.6, 4.4],
          [3.6, 5.6],
          [3.1, 5.6],
          [3, 4.6],
          [0, 4.6],
        ]);
        k.c('#4a2e18', 3, 3, 0.1, 0, 4.9, 0);
        const c = R.pick(['#ff5b8a', '#ffc21a', '#e5342b', '#b06cf0']);
        for (let i = 0; i < 7; i++) {
          const a = i * 0.9,
            r = i ? 1.9 : 0;
          k.s('#3f9a34', 0.9, Math.cos(a) * r, 5.5, Math.sin(a) * r);
          for (let j = 0; j < 5; j++)
            k.s(
              c,
              0.42,
              Math.cos(a) * r + Math.cos(j * 1.257) * 0.5,
              6.5,
              Math.sin(a) * r + Math.sin(j * 1.257) * 0.5,
              1,
              0.4,
              1,
            );
          k.s('#fff3b0', 0.3, Math.cos(a) * r, 6.65, Math.sin(a) * r);
        }
      },
      gnome(k) {
        k.c('#2f63c8', 1.6, 2.1, 3.4, 0, 2, 0);
        k.s('#f3c39c', 1.35, 0, 4.6, 0);
        k.s('#fff', 1.4, 0, 3.7, 0.6, 1, 1.2, 0.8);
        k.add(new THREE.ConeGeometry(1.7, 4.2, 20), '#e5342b', 0, 7.2, -0.1, -0.08);
        k.s('#f3a07c', 0.35, 0, 4.6, 1.4);
        for (const q of [-0.5, 0.5]) k.s('#111', 0.15, q, 5, 1.2);
        for (const q of [-1, 1]) {
          k.s('#2f63c8', 0.8, q * 1.8, 2.8, 0.4, 0.8, 1.5, 0.8);
          k.s('#4a2e18', 0.8, q * 0.8, 0.4, 0.7, 1, 0.7, 1.4);
        }
        k.t('#2a1a0c', 1.9, 0.2, 0, 1.8, 0);
      },
      can(k, R) {
        const c = R.pick(['#27a07a', '#e5342b', '#6f8fa8']);
        k.l(c, [
          [0, 0.05],
          [2.9, 0.05],
          [2.6, 5],
          [2.2, 5],
          [2.4, 0.5],
          [0, 0.5],
        ]);
        k.c('#7ec8e6', 2.3, 2.3, 0.1, 0, 4.4, 0);
        k.c(c, 0.35, 0.6, 5.4, 4, 3.6, 0, 0, -0.85);
        k.c(c, 1, 0.5, 0.7, 6.2, 5.6, 0, 0, -0.85);
        k.t(c, 2.2, 0.3, -1.6, 4.6, 0, 0, 0, PI * 1.1, 0.8);
      },
      mush(k) {
        k.c('#fff3e0', 0.8, 1.1, 2.8, 0, 1.4, 0);
        k.s('#d8232c', 2.6, 0, 2.7, 0, 1, 0.75, 1);
        for (let i = 0; i < 9; i++) {
          const a = i * 2.4,
            r = 0.4 + i * 0.22;
          k.s(
            '#fff',
            0.36,
            Math.cos(a) * r,
            2.7 + Math.sqrt(Math.max(0, 6.76 - r * r)) * 0.75,
            Math.sin(a) * r,
            1,
            0.5,
            1,
          );
        }
      },
      daisy(k) {
        for (const [x, z, h] of [
          [0, 0, 4],
          [1.6, 0.8, 3],
          [-1, 1.2, 2.6],
        ]) {
          k.c('#3f9a34', 0.13, 0.13, h, x, h / 2, z, 0, 0, 6);
          for (let i = 0; i < 9; i++) {
            const a = (i / 9) * TAU;
            k.s('#fff', 0.55, x + Math.cos(a) * 0.85, h, z + Math.sin(a) * 0.85, 1, 0.25, 1);
          }
          k.s('#ffc21a', 0.55, x, h + 0.1, z, 1, 0.5, 1);
        }
        k.s('#3f9a34', 1, 0, 0.2, 0, 1.6, 0.3, 1.2);
      },
      log(k) {
        k.c('#6e4a2a', 1.6, 1.6, 12, 0, 1.5, 0, 0, PI / 2, 14);
        for (const q of [-1, 1]) {
          k.c('#dcb67c', 1.45, 1.45, 0.1, q * 6.02, 1.5, 0, 0, PI / 2);
          k.t('#a8743c', 0.8, 0.08, q * 6.08, 1.5, 0, 0, PI / 2);
        }
        k.c('#6e4a2a', 0.5, 0.6, 1.6, 2, 3, 0.6, 0.4);
        k.s('#5fa83a', 1.4, -2, 2.7, 0.2, 1.5, 0.35, 0.8);
      },
      tuft(k, R) {
        for (let i = 0; i < 14; i++) {
          const a = R() * TAU,
            r = R() * 1.2;
          k.add(
            new THREE.ConeGeometry(0.25, R.range(2, 3.6), 4),
            R.pick(['#4fa52e', '#6cc03e', '#3b8a24']),
            Math.cos(a) * r,
            1.2,
            Math.sin(a) * r,
            Math.sin(a) * 0.4,
            0,
            -Math.cos(a) * 0.4,
          );
        }
      },
      trowel(k) {
        k.e(
          '#c2c8d2',
          [
            [0, -1.3],
            [3.6, -1],
            [5, 0],
            [3.6, 1],
            [0, 1.3],
          ],
          0.3,
          0,
          0,
          0,
          0.05,
        );
        k.c('#e5342b', 0.55, 0.6, 4, -3.6, 0.7, 0, 0, PI / 2);
        k.c('#c2c8d2', 0.2, 0.2, 1.8, -0.9, 0.6, 0, 0, PI / 2);
      },
      tennis(k) {
        k.s('#d6ea3a', 1.8, 0, 1.8, 0);
        k.t('#fff', 1.62, 0.1, 0, 2.5, 0, 1.2);
        k.t('#fff', 1.62, 0.1, 0, 1.1, 0, 1.9);
      },
      stone(k, R) {
        k.add(
          new THREE.IcosahedronGeometry(1.5, 1),
          R.pick(['#8d9099', '#a79f94', '#747882']),
          0,
          0.6,
          0,
          R() * 3,
          R() * 3,
          0,
          1.1,
          0.8,
          1,
        );
      },
      conker(k) {
        k.s('#7a2f10', 1.05, 0, 1, 0);
        k.s('#e4c49a', 0.55, 0, 1.75, 0, 1, 0.6, 1);
      },
      leaf(k, R) {
        const c = R.pick(['#d9661a', '#c93a1c', '#e0a01c']);
        k.s(c, 1.6, 0, 0.12, 0, 1.6, 0.06, 0.9);
        k.b('#7a3a10', 5.4, 0.1, 0.14, -0.3, 0.24, 0);
      },
    },
    edge: {
      gap: 3.6,
      build(k) {
        k.s('#ffffff', 0.8, 0, 0.3, 0, 1.15, 0.7, 0.85);
      },
      r: 0.8,
      tint: ['#8d9099', '#b9b1a4', '#e6dfd2', '#747882'],
    },
    litter: {
      n: 420,
      build(k) {
        for (let i = 0; i < 4; i++)
          k.add(
            new THREE.ConeGeometry(0.12, 1.3, 3),
            i % 2 ? '#6cc03e' : '#4fa52e',
            i * 0.2 - 0.3,
            0.5,
            (i % 2) * 0.3,
            i * 0.2 - 0.3,
            0,
            0.3 - i * 0.2,
          );
      },
    },
    mover: {
      r: 2.2,
      h: 3,
      build(k) {
        k.r('#c9a878', 5, 0.7, 1.7, 0.8, 0.3, 0, 0);
        k.s('#b5651d', 1.7, -0.3, 1.9, 0, 1, 1, 0.7);
        k.t('#7a3f10', 0.95, 0.25, -0.3, 1.9, 0.95, 0);
        k.t('#7a3f10', 0.95, 0.25, -0.3, 1.9, -0.95, 0);
        k.s('#c9a878', 0.75, 2.5, 0.9, 0, 1, 1.2, 0.9);
        for (const q of [-0.35, 0.35]) {
          k.c('#c9a878', 0.1, 0.1, 1.1, 2.8, 2, q, 0, -0.2, 6);
          k.s('#111', 0.2, 2.9, 2.6, q);
        }
      },
    },
    tile: 40,
    ground(g, S, R) {
      g.fillStyle = '#4d9a2c';
      g.fillRect(0, 0, S, S);
      const cs = ['#3b8420', '#5fb038', '#76c44a', '#2f7019'];
      g.lineWidth = 3;
      for (let i = 0; i < 9000; i++) {
        g.strokeStyle = R.pick(cs);
        g.globalAlpha = 0.55;
        const x = R() * S,
          y = R() * S;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + R.range(-7, 7), y - R.range(6, 18));
        g.stroke();
      }
      g.globalAlpha = 1;
    },
    road: [
      '#8a5a2e',
      0.92,
      (g, W, H, R) => {
        for (let i = 0; i < 2600; i++) {
          g.globalAlpha = 0.35;
          g.fillStyle = R.pick(['#5e3a18', '#a87a46', '#c79a64']);
          g.fillRect(R() * W, R() * H, R.range(2, 7), R.range(2, 5));
        }
        g.globalAlpha = 1;
      },
    ],
    side: '#6b4423',
    rough: 1,
    floor: (g, S, R) => {
      g.fillStyle = '#4a8fa8';
      g.fillRect(0, 0, S, S);
      speck(g, S, R, 500, ['#bfe6f0'], 4, 18, 0.35);
    },
    wetPit: true,
    skid: '#4a2c12',
  },

  {
    id: 'bench',
    piece: true,
    trick: {
      kind: 'magnet',
      btn: 'Magnet',
      name: 'Magnet',
      does: 'Pulls back rivals ahead of you and pushes away rivals behind.',
      dur: 2,
    },
    name: 'Workbench',
    vehicle: 'rod',
    kind: 'table',
    ui: '#c4321f',
    width: 18,
    wobble: 2,
    space: [8, 19],
    hazards: { jump: 2, patch: 4, mover: 2, block: 3 },
    patches: [
      { kind: 'slick', color: '#0d0d12' },
      { kind: 'sticky', color: '#e0a92c' },
    ],
    blocks: ['nut', 'cell'],
    crash: 'clang',
    A: ['Sawdust', 'Oil Slick', 'Left-handed Spanner', 'Loose Nut', 'Three-inch Nail', 'Grease'],
    B: ['Strip', 'Drag', 'Speedway', 'Shakedown', 'Oval', 'Burnout'],
    props: {
      spanner: [6, 0, 1.4, 1],
      driver: [5.4, 0, 1.1, 2.2],
      hammer: [5.4, 0, 1.8, 2.6],
      tin: [0, 0, 3.8, 6.6],
      saw: [0, 0, 5.4, 0.8],
      measure: [1.8, 1.8, 0.8, 2.6],
      drill: [5, 0, 0.7, 1.4],
      offcut: [4, 1.6, 0.2, 2],
      glue: [3, 0, 1.3, 2.6],
      nut: [0, 0, 1.4, 1.3, 0.8],
      cell: [0.8, 0, 0.9, 1.8, 0.7],
      bearing: [0, 0, 1.3, 2.6, 1.2, 1],
    },
    build: {
      spanner(k) {
        const c = '#b9c0cb';
        k.r(c, 9.4, 0.6, 1.3, 0.4, 0, 0.1, 0);
        k.t(c, 1.5, 0.55, 5.6, 0.5, 0, PI / 2, 0, TAU * 0.74, 0);
        k.t(c, 1.3, 0.5, -5.6, 0.5, 0);
      },
      driver(k, R) {
        const c = R.pick(TOY);
        k.c(c, 0.95, 1.05, 4.6, -3.4, 1.1, 0, 0, PI / 2, 8);
        k.s(c, 1, -5.6, 1.1, 0, 0.6, 1, 1);
        k.c('#c2c8d2', 0.32, 0.32, 6, 1.9, 1.1, 0, 0, PI / 2);
        k.b('#c2c8d2', 1, 0.2, 1, 5.2, 1.1, 0);
        k.c('#17171c', 1.06, 1.06, 0.5, -2, 1.1, 0, 0, PI / 2, 8);
      },
      hammer(k) {
        k.c('#d9a055', 0.5, 0.6, 9.6, -1.4, 1, 0, 0, PI / 2);
        k.r('#4a4f5a', 1.9, 2, 4, 0.3, 4.4, 0, 0);
        k.c('#6a707c', 0.95, 0.95, 1.1, 4.4, 1, 2.3, PI / 2);
        k.b('#4a4f5a', 1.4, 0.7, 1.8, 4.4, 1.2, -2.6, 0, 0, 0.3);
        k.c('#e5342b', 0.68, 0.7, 3.4, -4.8, 1, 0, 0, PI / 2);
      },
      tin(k, R) {
        const c = R.pick(TOY);
        k.c('#c2c8d2', 3.6, 3.6, 6, 0, 3, 0, 0, 0, 28);
        k.c(c, 3.65, 3.65, 3.6, 0, 2.9, 0, 0, 0, 28);
        k.t('#dfe3ea', 3.5, 0.24, 0, 6, 0);
        k.c(c, 3.2, 3.2, 0.1, 0, 5.8, 0, 0, 0, 28);
        k.s(c, 0.7, 2.6, 6, 1.6, 1.8, 0.3, 1);
        k.t('#9aa0aa', 3.7, 0.1, 0, 5, 0, 0.9, 0, PI);
      },
      saw(k) {
        k.c('#c9ced8', 4.9, 4.9, 0.3, 0, 0.4, 0, 0, 0, 32);
        for (let i = 0; i < 22; i++) {
          const a = (i / 22) * TAU;
          k.b('#dfe3ea', 1, 0.34, 0.5, Math.cos(a) * 5, 0.4, Math.sin(a) * 5, -a + 0.7);
        }
        k.c('#e5342b', 2.2, 2.2, 0.1, 0, 0.58, 0, 0, 0, 28);
        k.c('#1a1a1f', 0.6, 0.6, 0.12, 0, 0.62, 0);
      },
      measure(k) {
        k.r('#ffc21a', 5, 2.4, 5, 1.2);
        k.r('#1a1a1f', 3.2, 0.1, 3.2, 1, 0, 2.38, 0);
        k.b('#ffe68a', 3, 0.1, 1, 3.8, 0.3, 1.7);
        k.b('#c2c8d2', 0.15, 0.7, 1.1, 5.3, 0.3, 1.7);
      },
      drill(k) {
        k.c('#aeb5c0', 0.6, 0.6, 10, 0, 0.65, 0, 0, PI / 2);
        for (let i = 0; i < 9; i++) k.t('#e0b848', 0.6, 0.16, -0.6 + i * 0.6, 0.65, 0, 0, PI / 2 + 0.5);
        k.add(new THREE.ConeGeometry(0.6, 1, 14), '#e0b848', 5.4, 0.65, 0, 0, 0, -PI / 2);
      },
      offcut(k) {
        k.b('#e3b878', 8.4, 2, 3.6, 0, 1, 0);
        for (let i = 0; i < 4; i++) k.b('#c49352', 8.42, 0.06, 0.12, 0, 2, -1.2 + i * 0.8);
        k.c('#4a4f5a', 0.3, 0.3, 0.5, 2.6, 2.1, 0);
        k.c('#4a4f5a', 0.3, 0.3, 0.5, -2.6, 2.1, 0.5);
      },
      glue(k) {
        k.c('#fdfdfd', 1.3, 1.3, 5, -0.8, 1.3, 0, 0, PI / 2);
        k.add(new THREE.ConeGeometry(1.2, 1.8, 16), '#ff7a1a', 2.6, 1.3, 0, 0, 0, -PI / 2);
        k.c('#1f6fd6', 1.33, 1.33, 2.4, -0.8, 1.3, 0, 0, PI / 2);
      },
      nut(k) {
        k.c('#a9b0bc', 1.4, 1.4, 1.1, 0, 0.55, 0, 0, 0, 6);
        k.c('#2a2d34', 0.72, 0.72, 1.14, 0, 0.55, 0);
      },
      cell(k) {
        k.c('#c98a2a', 0.85, 0.85, 1.1, 1.1, 0.85, 0, 0, PI / 2);
        k.c('#1b1b21', 0.85, 0.85, 2.2, -0.55, 0.85, 0, 0, PI / 2);
        k.c('#c2c8d2', 0.35, 0.35, 0.3, 1.8, 0.85, 0, 0, PI / 2);
      },
      bearing(k) {
        k.s('#d3d8e2', 1.3, 0, 1.3, 0);
      },
    },
    edge: {
      gap: 4,
      build(k) {
        k.c('#ffffff', 0.68, 0.5, 0.3, 0, 0.55, 0, 0, 0, 14);
        k.b('#33363e', 0.9, 0.06, 0.16, 0, 0.71, 0);
        k.c('#ffffff', 0.22, 0.12, 0.5, 0, 0.2, 0, 0, 0, 8);
      },
      r: 0.7,
      tint: ['#e6e9f0', '#e2b84c'],
    },
    litter: {
      n: 220,
      build(k) {
        k.t('#f0cc90', 0.35, 0.08, 0, 0.12, 0, 1.2, 0, 4);
      },
    },
    mover: {
      r: 2.1,
      h: 3.4,
      build(k) {
        k.r('#8f97a6', 3, 2, 2.4, 0.3, 0, 0.9, 0);
        k.r('#ff7a1a', 1.8, 1.2, 1.8, 0.3, 0.3, 2.8, 0);
        for (const q of [-0.4, 0.4]) k.s('#7ff0ff', 0.3, 1.2, 3.4, q);
        for (const q of [-1, 1]) k.r('#24262b', 3.4, 1, 0.6, 0.4, 0, 0, q * 1.2);
        k.c('#ddd', 0.06, 0.06, 1.2, 0, 4.5, 0);
        k.s('#e5342b', 0.25, 0, 5.1, 0);
      },
    },
    tile: 50,
    ground(g, S, R) {
      const [a, b] = R.pick([
        ['#b98d5a', '#6b4522'],
        ['#8e8478', '#4a4138'],
        ['#a56a3a', '#562b10'],
      ]);
      wood(a, b, 5)(g, S, R);
      for (let i = 0; i < 9; i++) {
        g.globalAlpha = 0.13;
        g.fillStyle = '#1a0f08';
        blob(g, R() * S, R() * S, R.range(20, 70), R);
      }
      g.globalAlpha = 1;
      speck(g, S, R, 3000, ['#f0d8a8'], 1, 4, 0.5);
    },
    road: [
      '#2d3138',
      0.88,
      (g, W, H) => {
        g.fillStyle = '#fff';
        g.globalAlpha = 0.06;
        for (let i = 0; i < 12; i++)
          for (let j = 0; j < 12; j++) {
            g.save();
            g.translate(((i + 0.5) * W) / 12, ((j + 0.5) * H) / 12);
            g.rotate((i + j) % 2 ? 0.8 : -0.8);
            g.fillRect(-W / 38, -3, W / 19, 6);
            g.restore();
          }
        g.globalAlpha = 0.8;
        g.fillStyle = '#ffc21a';
        g.fillRect(W * 0.035, 0, W * 0.02, H);
        g.fillRect(W * 0.945, 0, W * 0.02, H);
        g.globalAlpha = 1;
      },
    ],
    side: '#7a4f28',
    rough: 0.7,
    floor: (g, S, R) => {
      g.fillStyle = '#6b6e74';
      g.fillRect(0, 0, S, S);
      speck(g, S, R, 4000, ['#55585e', '#85888e'], 2, 9, 0.5);
    },
    skid: '#0c0c10',
  },

  {
    id: 'carpet',
    piece: true,
    trick: {
      kind: 'quake',
      btn: 'Stomp',
      name: 'Giant stomp',
      does: 'Stamps twice, bouncing your rivals into the air.',
      dur: 1.6,
    },
    name: 'Playroom floor',
    vehicle: 'tank',
    kind: 'table',
    ui: '#7a4bd1',
    width: 19,
    wobble: 2,
    space: [8, 18],
    hazards: { jump: 3, patch: 2, mover: 2, block: 5 },
    patches: [
      { kind: 'sticky', color: '#ff6fa8' },
      { kind: 'slick', color: '#ff9a3c' },
    ],
    blocks: ['cube', 'domino'],
    crash: 'crunch',
    A: ['Bedtime', 'Tidy-up', 'Block Tower', 'Lost Marble', 'Nap', 'Toybox'],
    B: ['Front', 'Offensive', 'Skirmish', 'Assault', 'Charge', 'Standoff'],
    props: {
      teddy: [0, 0, 4, 8],
      tower: [0, 0, 2.4, 9],
      brick: [3, 1.4, 0.3, 3],
      train: [4.6, 0, 1.7, 4.6],
      drum: [0, 0, 3.6, 4.4],
      crayon: [4, 0, 0.8, 1.6],
      rings: [0, 0, 3, 6.4],
      xylo: [4.6, 2.2, 0.5, 1.6],
      cube: [0.6, 0.6, 0.6, 2.4, 0.5],
      domino: [0.2, 0.5, 0.5, 2.8, 0.3],
      marble: [0, 0, 1.3, 2.6, 0.5, 1],
      top: [0, 0, 1.9, 3, 0.6],
    },
    build: {
      teddy(k, R, v) {
        const c = v ? '#b5763c' : '#e3b06e',
          l = '#f2d8ae';
        k.s(c, 3.1, 0, 2.6, 0, 1, 0.95, 0.9);
        k.s(l, 2, 0, 2.6, 1.4, 1, 1, 0.8);
        k.s(c, 2.3, 0, 6.2, 0.2);
        k.s(l, 1, 0, 5.8, 2.1, 1.1, 0.85, 0.8);
        k.s('#2a1a10', 0.35, 0, 6.2, 2.8);
        for (const q of [-1, 1]) {
          k.s('#111', 0.27, q * 0.8, 6.9, 2.1);
          k.s(c, 0.95, q * 1.8, 8, 0);
          k.s(l, 0.55, q * 1.8, 8, 0.6);
          k.s(c, 1.2, q * 1.9, 0.9, 2.4, 0.9, 0.9, 1.4);
          k.s(l, 0.7, q * 1.9, 1, 3.9, 1, 1, 0.4);
          k.s(c, 1, q * 3, 3.4, 0.8, 0.8, 1.4, 0.8);
          k.s('#e5342b', 0.7, q * 0.8, 4.4, 2.2, 1.2, 0.8, 0.5);
        }
      },
      tower(k, R) {
        for (let i = 0; i < 3; i++)
          block(k, 3.6 - i * 0.5, R.pick(TOY), 0, i * 3.1 - (i === 2 ? 0.3 : 0), 0, R() * 1.5);
      },
      brick(k, R) {
        const c = R.pick(TOY);
        k.r(c, 6.6, 2.4, 3.4, 0.15);
        for (let i = 0; i < 4; i++)
          for (let j = 0; j < 2; j++) k.c(c, 0.52, 0.52, 0.5, -2.4 + i * 1.6, 2.6, -0.8 + j * 1.6);
      },
      train(k) {
        k.r('#1f6fd6', 9.6, 0.8, 3, 0.5, 0, 0.8, 0);
        k.c('#e5342b', 1.35, 1.35, 5, 1.6, 2.9, 0, 0, PI / 2);
        k.c('#ffc21a', 1.45, 1.45, 0.4, 4, 2.9, 0, 0, PI / 2);
        k.c('#24262b', 0.7, 0.45, 1.6, 3, 4.6, 0);
        k.b('#27a349', 3, 3.4, 2.8, -2.8, 3.2, 0);
        k.b('#1d2a3a', 1.6, 1.3, 2.84, -2.8, 3.8, 0);
        k.r('#ffc21a', 3.6, 0.35, 3.4, 0.3, -2.8, 4.9, 0);
        for (const x of [-3.2, 0, 3.2]) for (const z of [-1.5, 1.5]) wheel(k, x, z, 0.95, 0.4, '#ffc21a');
      },
      drum(k, R) {
        k.c('#e5342b', 3.4, 3.4, 3.6, 0, 1.9, 0, 0, 0, 28);
        k.t('#fff', 3.45, 0.28, 0, 0.3, 0);
        k.t('#fff', 3.45, 0.28, 0, 3.7, 0);
        k.c('#fff8e8', 3.3, 3.3, 0.2, 0, 3.75, 0);
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * TAU;
          k.b('#ffc21a', 0.14, 3.6, 0.14, Math.cos(a) * 3.45, 2, Math.sin(a) * 3.45, -a, 0, i % 2 ? 0.35 : -0.35);
        }
        k.c('#e6c188', 0.16, 0.16, 5.6, 0.5, 4.1, 0.4, 0, PI / 2 - 0.05);
        k.s('#e6c188', 0.45, 3.3, 4.2, 0.4);
      },
      crayon(k, R) {
        const c = R.pick(TOY);
        k.c(c, 0.8, 0.8, 6.6, -0.6, 0.8, 0, 0, PI / 2);
        k.c(c, 0.3, 0.78, 1.4, 3.4, 0.8, 0, 0, -PI / 2);
        k.c('#fff', 0.82, 0.82, 0.3, 1.7, 0.8, 0, 0, PI / 2);
        k.c('#fff', 0.82, 0.82, 0.3, -3, 0.8, 0, 0, PI / 2);
      },
      rings(k) {
        k.c('#fff3e0', 2.9, 3, 0.6, 0, 0.3, 0);
        k.c('#fff3e0', 0.5, 0.5, 6, 0, 3, 0);
        ['#e5342b', '#ff7a1a', '#ffc21a', '#27a349', '#1f6fd6'].forEach((c, i) =>
          k.t(c, 2.1 - i * 0.27, 0.62, 0, 1.1 + i * 1.05, 0),
        );
        k.s('#7a4bd1', 0.8, 0, 6.2, 0);
      },
      xylo(k) {
        k.b('#e6c188', 10.4, 0.7, 0.6, 0, 0.4, -1.3, 0.08);
        k.b('#e6c188', 10.4, 0.7, 0.6, 0, 0.4, 1.3, -0.08);
        TOY.forEach((c, i) => k.r(c, 1, 0.35, 5.6 - i * 0.35, 0.3, -4.4 + i * 1.25, 0.8, 0));
        k.c('#fff', 0.12, 0.12, 6, 0.5, 1.6, 0.4, 0, PI / 2 - 0.1, 8);
        k.s('#e5342b', 0.5, 3.4, 1.8, 0.4);
      },
      cube(k, R) {
        block(k, 2.4, R.pick(TOY), 0, 0, 0, 0);
      },
      domino(k) {
        k.r('#1a1a20', 1, 2.8, 2, 0.1);
        for (const [y, z] of [
          [2.2, 0.45],
          [1.8, -0.45],
          [0.9, 0.45],
          [0.5, -0.45],
          [0.7, 0],
        ])
          for (const q of [-1, 1]) k.s('#fff', 0.18, q * 0.5, y, z, 0.4, 1, 1);
        k.b('#fff', 1.04, 0.08, 1.6, 0, 1.4, 0);
      },
      marble(k, R) {
        k.s(R.pick(['#5fd0c8', '#8ab8ff', '#b6f08a']), 1.3, 0, 1.3, 0);
        k.s('#fff', 0.5, 0, 2.35, 0, 1.6, 0.4, 0.5);
        k.t(R.pick(TOY), 1.28, 0.1, 0, 1.3, 0, 0.7);
      },
      top(k) {
        k.l('#e5342b', [
          [0, 0],
          [0.2, 0.4],
          [1.9, 1.7],
          [1.7, 2],
          [0.3, 2.3],
          [0.25, 3],
          [0, 3],
        ]);
        k.t('#ffc21a', 1.75, 0.2, 0, 1.8, 0);
      },
    },
    edge: {
      gap: 3.8,
      build(k) {
        k.r('#ffffff', 1.8, 0.8, 0.9, 0.1);
        k.c('#ffffff', 0.27, 0.27, 0.3, -0.42, 0.9, 0, 0, 0, 10);
        k.c('#ffffff', 0.27, 0.27, 0.3, 0.42, 0.9, 0, 0, 0, 10);
      },
      r: 1,
      tint: TOY.slice(0, 6),
    },
    litter: {
      n: 70,
      build(k) {
        k.r('#ffc21a', 0.8, 0.4, 0.8, 0.1);
        k.c('#ffc21a', 0.24, 0.24, 0.2, 0, 0.45, 0);
      },
    },
    mover: {
      r: 2.2,
      h: 5,
      build(k) {
        k.c('#e5342b', 1.4, 1.9, 2.6, 0, 1.6, 0);
        k.s('#ffe0bd', 1.2, 0, 3.7, 0);
        k.c('#24262b', 1.1, 1.1, 1.8, 0, 5, 0);
        for (const q of [-1, 1]) {
          k.c('#e5342b', 0.35, 0.35, 1.8, 0.4, 2, q * 1.7);
          k.b('#ffc21a', 0.1, 2, 0.3, 1.35, 1.6, q * 0.5, 0, -0.2);
          k.s('#111', 0.16, 1.1, 3.9, q * 0.4);
          k.s('#24262b', 0.7, 0.3, 0.35, q * 0.8, 1.3, 0.6, 1);
        }
        k.c('#c9ccd4', 0.1, 0.1, 1, -2.2, 2, 0, 0, PI / 2);
        k.t('#c9ccd4', 0.55, 0.16, -3, 2, 0, PI / 2);
      },
    },
    tile: 42,
    ground(g, S, R) {
      const p = R.pick([
        ['#5b3fae', '#4c3399', '#ffcf3a', '#ff7ab0', '#49c6c0'],
        ['#1b6f8c', '#155c76', '#ffd24a', '#ff8a5c', '#a8e05f'],
        ['#c13b5a', '#a92f4d', '#ffd98a', '#7fd6e8', '#fff0f0'],
      ]);
      g.fillStyle = p[0];
      g.fillRect(0, 0, S, S);
      for (let i = 0; i < 26; i++) {
        g.fillStyle = R.pick(p.slice(2));
        g.globalAlpha = 0.75;
        const x = R.range(50, S - 50),
          y = R.range(50, S - 50),
          r = R.range(12, 32);
        if (R() < 0.5) {
          g.beginPath();
          for (let j = 0; j < 10; j++) {
            const a = (j / 10) * TAU,
              q = j % 2 ? r * 0.45 : r;
            g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
          }
          g.fill();
        } else {
          g.beginPath();
          g.arc(x, y, r * 0.7, 0, TAU);
          g.fill();
        }
      }
      g.globalAlpha = 1;
      speck(g, S, R, 26000, [p[1], '#ffffff', '#000000'], 2, 4, 0.28);
    },
    road: [
      '#5a5f6b',
      0.95,
      (g, W, H) => {
        g.fillStyle = '#fff';
        g.globalAlpha = 0.85;
        for (let i = 0; i < 6; i++) g.fillRect(W * 0.485, (i * H) / 6, W * 0.03, H / 11);
        g.fillRect(W * 0.04, 0, W * 0.015, H);
        g.fillRect(W * 0.945, 0, W * 0.015, H);
        g.globalAlpha = 1;
      },
    ],
    side: '#a08a70',
    rough: 1,
    floor: (g, S, R) => {
      g.fillStyle = '#d42a08';
      g.fillRect(0, 0, S, S);
      for (let i = 0; i < 170; i++) {
        g.globalAlpha = 0.55;
        g.fillStyle = R.pick(['#ff7a1a', '#ffb21a', '#a81806', '#ff4a10']);
        blob(g, R() * S, R() * S, R.range(8, 42), R);
      }
      g.globalAlpha = 1;
    },
    lava: true,
    skid: '#2a2c33',
  },

  {
    id: 'sink',
    piece: true,
    trick: {
      kind: 'bubble',
      btn: 'Bubbles',
      name: 'Washing-up bubbles',
      does: 'Traps your rivals in bubbles, which slow them down.',
      dur: 1.9,
    },
    name: 'Kitchen worktop',
    vehicle: 'hover',
    kind: 'table',
    ui: '#4a5a6a',
    width: 20,
    wobble: 2.5,
    space: [8, 19],
    suction: 36,
    hazards: { jump: 3, patch: 4, mover: 2, block: 3 },
    patches: [
      { kind: 'slick', color: '#e8c23a' },
      { kind: 'sticky', color: '#c4161c' },
      { kind: 'sticky', color: '#5a2a12' },
    ],
    blocks: ['sprout', 'cork'],
    crash: 'crunch',
    floats: ['sponge', 'pot', 'suds', 'ladle'],
    A: ['Washing-up', 'Soggy Sprout', 'Limescale', 'Rolling Pin', 'Dishcloth', 'Boil-over'],
    B: ['Crossing', 'Regatta', 'Dash', 'Slipway', 'Ferry', 'Circuit'],
    props: {
      pan: [2.6, 0, 5, 3],
      board: [6, 4, 0.5, 1.6],
      pin: [6, 0, 1.3, 2.6],
      mill: [0, 0, 2, 8.4],
      whisk: [5, 0, 1.6, 2.6],
      bottle: [0, 0, 2.2, 8],
      kettle: [0, 0, 4.2, 7.6],
      tile: [2.4, 2.4, 0.4, 0.4],
      lemon: [0, 0, 1.7, 3.2, 0.5, 1],
      egg: [0, 0, 1.3, 2.4, 0.3, 1],
      sprout: [0, 0, 1.2, 2.3, 0.35, 1],
      cork: [0.5, 0, 0.8, 1.7, 0.2],
      sponge: [3, 2, 0.8, 2.6, 0.8],
      pot: [0, 0, 4.4, 3, 2],
      suds: [0, 0, 4.2, 1.6],
      ladle: [5, 0, 1.6, 1.4],
    },
    build: {
      pan(k) {
        k.l('#2a2d34', [
          [0, 0.1],
          [3.9, 0.1],
          [4.9, 2.4],
          [5.1, 2.4],
          [4.2, 0],
          [0, 0],
        ]);
        k.c('#3a3e47', 4, 4, 0.1, 0, 0.3, 0, 0, 0, 28);
        k.r('#17171c', 7, 0.8, 1.3, 0.5, 7.6, 1.7, 0);
        k.s('#fff', 2.4, -0.6, 0.5, 0.3, 1.1, 0.14, 1);
        k.s('#ffb300', 1, -0.4, 0.7, 0.2, 1, 0.55, 1);
      },
      board(k) {
        k.r('#c98d4b', 13, 1.2, 9, 1);
        k.r('#b07536', 12, 0.06, 8, 0.8, 0, 1.18, 0);
        for (let i = 0; i < 6; i++)
          k.c(i % 2 ? '#ff8a1a' : '#ff9d3a', 1, 1, 0.4, -3.6 + i * 1.3, 1.45, -1.4 + (i % 3) * 0.5);
        k.e(
          '#dfe4ec',
          [
            [-4, 0],
            [3, 0],
            [3, 1.6],
            [-2.6, 1.6],
          ],
          0.16,
          0,
          1.3,
          2.4,
          0.02,
        );
        k.r('#17171c', 3.4, 0.5, 0.9, 0.3, 4.6, 1.3, 2.4);
      },
      pin(k) {
        k.c('#dcae6e', 1.3, 1.3, 9, 0, 1.3, 0, 0, PI / 2);
        for (const q of [-1, 1]) {
          k.c('#a8642a', 0.5, 0.6, 2.6, q * 5.8, 1.3, 0, 0, PI / 2);
          k.s('#a8642a', 0.62, q * 7, 1.3, 0);
        }
      },
      mill(k, R) {
        const c = R.pick(['#7a3f1a', '#e5342b', '#f4f4f6']);
        k.l(c, [
          [0, 0.05],
          [1.9, 0.05],
          [1.6, 2],
          [1, 3.6],
          [1.5, 5.4],
          [1.3, 6.2],
          [0, 6.2],
        ]);
        k.s(c, 1.5, 0, 7, 0, 1, 0.8, 1);
        k.s('#dfe4ec', 0.4, 0, 8.3, 0);
        k.t('#dfe4ec', 1.4, 0.14, 0, 6.2, 0);
      },
      whisk(k) {
        for (let i = 0; i < 4; i++) k.t('#dfe4ec', 1.5, 0.1, 3.6, 1.6, 0, (i * PI) / 4, 0);
        k.c('#dfe4ec', 0.16, 0.5, 2, 1.2, 1.5, 0, 0, PI / 2);
        k.c('#e5342b', 0.55, 0.6, 6, -2.8, 1.2, 0, 0, PI / 2);
      },
      bottle(k) {
        k.c('#3fae3a', 1.9, 2.1, 5.4, 0, 2.7, 0);
        k.s('#3fae3a', 1.9, 0, 5.4, 0, 1, 0.6, 1);
        k.c('#fff', 0.7, 0.9, 1.4, 0, 6.8, 0);
        k.c('#ffd23a', 0.3, 0.5, 0.9, 0, 7.8, 0);
        k.c('#fff', 2.08, 2.1, 2.4, 0, 2.6, 0);
        k.s('#ffd23a', 0.9, 0, 2.6, 2, 1, 1, 0.2);
      },
      kettle(k, R) {
        const c = R.pick(TOY);
        k.l(c, [
          [0, 0.05],
          [3.7, 0.05],
          [4, 1.4],
          [3.4, 4.2],
          [1.8, 5.4],
          [0, 5.6],
        ]);
        k.s('#17171c', 0.6, 0, 6, 0);
        k.t('#17171c', 2.8, 0.34, 0, 5, 0, 0, 0, PI);
        k.c(c, 0.4, 0.9, 3, 4.2, 3.8, 0, 0, -0.7);
      },
      tile(k, R) {
        k.r(R.pick(['#8a4f9e', '#e08a2a', '#2b86d9']), 5.6, 0.35, 5.6, 0.3);
        k.t('#fff', 1.7, 0.14, 0, 0.36, 0);
        for (let i = 0; i < 4; i++)
          k.s('#fff', 0.5, Math.cos((i * PI) / 2) * 1.7, 0.36, Math.sin((i * PI) / 2) * 1.7, 1, 0.2, 1);
      },
      lemon(k) {
        k.s('#ffd92e', 1.6, 0, 1.6, 0, 1.12, 1, 1);
        k.s('#ffd92e', 0.5, 1.75, 1.6, 0);
        k.s('#8fae3a', 0.22, -1.8, 1.6, 0);
      },
      egg(k) {
        k.s('#f0c9a0', 1.2, 0, 1.2, 0, 1.22, 1, 1);
      },
      sprout(k) {
        k.s('#7cbf3f', 1.15, 0, 1.15, 0);
        for (let i = 0; i < 5; i++) {
          const a = i * 1.26;
          k.s(i % 2 ? '#93d354' : '#69ab32', 0.85, Math.cos(a) * 0.42, 1.35, Math.sin(a) * 0.42, 0.9, 1, 0.9);
        }
      },
      cork(k) {
        k.c('#d6a566', 0.8, 0.7, 2.2, 0, 0.8, 0, 0, PI / 2);
        k.c('#8a2338', 0.72, 0.72, 0.1, 1.12, 0.8, 0, 0, PI / 2);
      },
      sponge(k) {
        k.r('#ffc93a', 7.4, 1.8, 5.4, 0.8);
        k.r('#27a349', 7.4, 0.7, 5.4, 0.8, 0, 1.8, 0);
      },
      pot(k, R) {
        const c = R.pick(TOY);
        k.l(c, [
          [0, 0.05],
          [3.6, 0.05],
          [4, 0.6],
          [4.1, 2.8],
          [3.7, 2.8],
          [3.6, 0.7],
          [0, 0.7],
        ]);
        for (const q of [-1, 1]) k.t('#17171c', 0.9, 0.26, q * 4.5, 2.2, 0);
        k.c('#c9501c', 3.6, 3.6, 0.1, 0, 1.4, 0);
      },
      suds(k, R) {
        for (let i = 0; i < 24; i++) {
          const a = R() * TAU,
            r = Math.sqrt(R()) * 3.5;
          k.s(R.pick(['#ffffff', '#eef8ff', '#e2f2fb']), R.range(0.6, 1.5), Math.cos(a) * r, 0.1, Math.sin(a) * r);
        }
      },
      ladle(k) {
        k.s('#dfe4ec', 1.7, 4.4, 0.5, 0, 1, 0.5, 1);
        k.s('#8d95a3', 1.4, 4.4, 0.75, 0, 1, 0.4, 1);
        k.r('#dfe4ec', 8, 0.3, 0.6, 0.25, -1, 0.5, 0);
      },
    },
    edge: {
      gap: 3.8,
      build(k) {
        k.s('#ffffff', 0.72, 0, 0.3, 0, 1, 0.8, 1);
        k.c('#1d1420', 0.74, 0.74, 0.2, 0, 0.35, 0);
        k.c('#ffffff', 0.1, 0.1, 0.8, 0, 1.1, 0, 0, 0, 6);
        k.s('#ffffff', 0.24, 0, 1.55, 0);
      },
      r: 0.8,
      tint: ['#ff5a1a', '#ffd23a'],
    },
    litter: {
      n: 120,
      build(k) {
        k.s('#ffffff', 0.2, 0, 0.05, 0, 1.3, 0.5, 1);
      },
    },
    mover: {
      r: 2.1,
      h: 2.8,
      build(k) {
        k.s('#9a8f8a', 1.7, -0.2, 1.2, 0, 1.35, 0.85, 0.9);
        k.s('#9a8f8a', 1.1, 1.9, 1.3, 0, 1.2, 0.9, 0.9);
        k.s('#ff9db4', 0.25, 3.2, 1.3, 0);
        for (const q of [-1, 1]) {
          k.s('#ffb8c8', 0.6, 1.4, 2.2, q * 0.8, 0.35, 1, 1);
          k.s('#111', 0.17, 2.6, 1.8, q * 0.45);
        }
        k.t('#ff9db4', 1.8, 0.12, -2.6, 0.3, 1.6, PI / 2, 0, PI * 0.8, PI);
      },
    },
    tile: 52,
    ground(g, S, R) {
      const v = R.int(0, 2);
      if (v === 0) wood('#c9975a', '#7e4f22', 12)(g, S, R);
      else {
        const [a, b, c] = v === 1 ? ['#e9e6e1', '#bdb6ae', '#ffffff'] : ['#3b4048', '#5b626c', '#23262b'];
        g.fillStyle = a;
        g.fillRect(0, 0, S, S);
        speck(g, S, R, 15000, [b, c], 2, 6, 0.55);
        g.strokeStyle = b;
        for (let i = 0; i < 8; i++) {
          g.globalAlpha = 0.4;
          g.lineWidth = R.range(2, 7);
          g.beginPath();
          let x = R() * S,
            y = R() * S;
          g.moveTo(x, y);
          for (let j = 0; j < 7; j++) g.lineTo((x += R.range(-60, 110)), (y += R.range(-70, 70)));
          g.stroke();
        }
        g.globalAlpha = 1;
      }
    },
    road: [
      '#d8322a',
      0.8,
      (g, W, H) => {
        const q = W / 6;
        g.fillStyle = '#fff';
        g.globalAlpha = 0.55;
        for (let i = 0; i < 6; i += 2) {
          g.fillRect(i * q, 0, q, H);
        }
        for (let j = 0; j < H; j += q * 2) g.fillRect(0, j, W, q);
        g.globalAlpha = 1;
      },
    ],
    side: '#8f97a3',
    rough: 0.4,
    floor: tiles('#b9a78c', '#a08e74', 4),
    skid: '#5f6670',
  },

  {
    id: 'pond',
    trick: {
      kind: 'ripple',
      btn: 'Frog',
      name: 'Giant frog',
      does: 'Lands next to you and sends out a ripple that pushes rivals away.',
      dur: 1.7,
    },
    name: 'Garden pond',
    vehicle: 'hover',
    kind: 'wall',
    ui: '#2f7d6b',
    width: 20,
    wobble: 4,
    space: [7, 17],
    suction: 34,
    hazards: { jump: 4, patch: 3, mover: 2, block: 3 },
    patches: [
      { kind: 'sticky', color: '#5a3a1c' },
      { kind: 'slick', color: '#6f9a2e' },
    ],
    blocks: ['stone', 'conker'],
    crash: 'crunch',
    floats: ['lily', 'lotus', 'reeds', 'duckling'],
    A: ['Lily Pad', 'Tadpole', 'Bulrush', 'Dragonfly', 'Goldfish', 'Newt'],
    B: ['Crossing', 'Paddle', 'Shallows', 'Regatta', 'Splash', 'Loop'],
    props: {
      gnome: [0, 0, 2.6, 9],
      lantern: [0, 0, 2.6, 8],
      pot: [0, 0, 3.6, 7],
      bench: [5, 1, 0.6, 5],
      can: [2.6, 0, 3, 7],
      daisy: [0, 0, 1.6, 4.6],
      tuft: [0, 0, 2, 3],
      tennis: [0, 0, 1.8, 3.6, 0.3, 1],
      stone: [0, 0, 1.5, 1.7, 1],
      conker: [0, 0, 1.1, 2, 0.3, 1],
      lily: [0, 0, 2.7, 0.7, 0.3],
      lotus: [0, 0, 2.3, 2, 0.4],
      reeds: [0, 0, 1.8, 8],
      duckling: [0, 0, 1.5, 3, 0.5],
    },
    build: {
      lantern(k) {
        const c = '#a7a29a',
          d = '#8b867e';
        k.c(d, 1.8, 2.3, 1, 0, 0.5, 0, 0, 0, 6);
        k.c(c, 0.8, 1, 3, 0, 2.4, 0, 0, 0, 6);
        k.c(d, 1.8, 1.3, 0.7, 0, 4.2, 0, 0, 0, 6);
        k.b('#ffdf7a', 1.7, 1.3, 1.7, 0, 5.1, 0);
        for (const x of [-1, 1]) for (const z of [-1, 1]) k.b(c, 0.35, 1.4, 0.35, x * 0.95, 5.1, z * 0.95);
        k.add(new THREE.ConeGeometry(2.9, 1.6, 6), d, 0, 6.6, 0);
        k.s(c, 0.5, 0, 7.6, 0);
      },
      bench(k) {
        for (let i = 0; i < 3; i++) k.b('#b5763c', 11.4, 0.35, 0.9, 0, 2.6, -1 + i);
        for (let i = 0; i < 2; i++) k.b('#b5763c', 11.4, 0.8, 0.3, 0, 3.7 + i * 1.1, -1.7);
        for (const q of [-1, 1]) {
          k.b('#33363d', 0.4, 2.6, 2.6, q * 4.8, 1.3, 0);
          k.b('#33363d', 0.4, 2.6, 0.4, q * 4.8, 3.8, -1.9);
        }
      },
      lily(k, R) {
        k.add(
          new THREE.CylinderGeometry(2.6, 2.4, 0.22, 26, 1, false, 0.3, TAU - 0.6),
          R.pick(['#4d9a3a', '#3d8a34']),
          0,
          0.1,
          0,
        );
        for (let i = 0; i < 7; i++)
          k.b('#8cc76a', 2.2, 0.03, 0.08, Math.cos(i * 0.8 + 1) * 1.2, 0.23, -Math.sin(i * 0.8 + 1) * 1.2, i * 0.8 + 1);
      },
      lotus(k, R) {
        k.c('#4d9a3a', 2.2, 2, 0.2, 0, 0.1, 0);
        const c = R.pick(['#ff9ec2', '#ffffff', '#ffd9ea']);
        for (const [n, r, y, t] of [
          [8, 1.1, 0.5, 0.9],
          [6, 0.6, 0.9, 0.45],
        ])
          for (let i = 0; i < n; i++) {
            const a = (i / n) * TAU;
            k.add(
              new THREE.SphereGeometry(0.75, 10, 8),
              c,
              Math.cos(a) * r,
              y,
              -Math.sin(a) * r,
              0,
              a,
              t,
              0.32,
              1.2,
              0.6,
            );
          }
        k.s('#ffd23a', 0.45, 0, 1, 0);
      },
      reeds(k, R) {
        for (let i = 0; i < 9; i++) {
          const a = R() * TAU,
            r = R() * 1.3,
            h = R.range(4.5, 7),
            x = Math.cos(a) * r,
            z = Math.sin(a) * r;
          k.c('#5a9a3a', 0.1, 0.16, h, x, h / 2, z, R.range(-0.08, 0.08), R.range(-0.08, 0.08), 5);
          if (i % 2) k.c('#6b3d1c', 0.34, 0.34, 1.7, x, h, z, 0, 0, 8);
        }
      },
      duckling(k) {
        duck(k, 0.95, '#ffcf1a');
      },
    },
    edge: {
      gap: 3.6,
      build(k) {
        k.s('#ffffff', 0.8, 0, 0.3, 0, 1.15, 0.7, 0.85);
      },
      r: 0.8,
      tint: ['#f4f0e6', '#d9d2c4', '#b9c4c0'],
    },
    litter: {
      n: 320,
      build(k) {
        for (let i = 0; i < 4; i++)
          k.add(
            new THREE.ConeGeometry(0.12, 1.3, 3),
            i % 2 ? '#6cc03e' : '#4fa52e',
            i * 0.2 - 0.3,
            0.5,
            (i % 2) * 0.3,
            i * 0.2 - 0.3,
            0,
            0.3 - i * 0.2,
          );
      },
    },
    mover: {
      r: 2,
      h: 2.6,
      build(k) {
        k.s('#6b4a2e', 1.8, -0.3, 1.2, 0, 1.15, 0.8, 1);
        for (let i = 0; i < 46; i++) {
          const a = i * 2.4,
            u = 0.15 + (i / 46) * 0.8,
            r = Math.sqrt(1 - u * u) * 1.75;
          k.add(
            new THREE.ConeGeometry(0.13, 0.9, 4),
            i % 2 ? '#e0c9a0' : '#8a6a48',
            -0.4 + Math.cos(a) * r * 1.1,
            1.1 + u * 1.5,
            Math.sin(a) * r,
            Math.sin(a) * 0.9,
            0,
            -Math.cos(a) * 0.9,
          );
        }
        k.add(new THREE.ConeGeometry(0.85, 1.9, 14), '#d9b48a', 2, 0.95, 0, 0, 0, -PI / 2);
        k.s('#111', 0.24, 2.95, 0.95, 0);
        for (const q of [-1, 1]) k.s('#111', 0.17, 2, 1.45, q * 0.5);
      },
    },
    tile: 46,
    ground(g, S, R) {
      g.fillStyle = '#5aa63a';
      g.fillRect(0, 0, S, S);
      const cs = ['#478f2c', '#6bbb46', '#82cc58', '#3b7d24'];
      g.lineWidth = 3;
      for (let i = 0; i < 8000; i++) {
        g.strokeStyle = R.pick(cs);
        g.globalAlpha = 0.5;
        const x = R() * S,
          y = R() * S;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + R.range(-6, 6), y - R.range(6, 16));
        g.stroke();
      }
      for (let i = 0; i < 60; i++) {
        g.globalAlpha = 0.9;
        g.fillStyle = R.pick(['#ffffff', '#ffe45c', '#ffc4dd']);
        g.beginPath();
        g.arc(R() * S, R() * S, R.range(3, 6), 0, TAU);
        g.fill();
      }
      g.globalAlpha = 1;
    },
    road: [
      '#cbbfae',
      0.96,
      (g, W, H, R) => {
        const q = W / 4;
        for (let j = 0; j * q * 0.75 < H; j++)
          for (let i = -1; i < 5; i++) {
            g.fillStyle = R.pick(['#d8cdbc', '#c4b6a2', '#b9aa98', '#cfc6bc', '#d9c3a8']);
            const x = i * q + ((j % 2) * q) / 2;
            g.fillRect(x + 3, j * q * 0.75 + 3, q - 6, q * 0.75 - 6);
          }
        g.globalAlpha = 0.25;
        for (let i = 0; i < 1600; i++) {
          g.fillStyle = R.pick(['#8a7d6b', '#fff']);
          g.fillRect(R() * W, R() * H, 3, 3);
        }
        g.globalAlpha = 1;
      },
    ],
    side: '#6b4423',
    rough: 0.95,
    floor: (g, S) => {
      g.fillStyle = '#123c34';
      g.fillRect(0, 0, S, S);
    },
    wetPit: true,
    skid: '#7a6a55',
  },
];
{
  const by = id => WORLDS.find(w => w.id === id),
    g = by('garden').build;
  for (const k of ['gnome', 'pot', 'can', 'daisy', 'tuft', 'tennis', 'stone', 'conker']) by('pond').build[k] = g[k];
}

function duck(k, s, c) {
  k.s(c, s * 1.3, 0, s * 0.7, 0, 1.25, 0.85, 1);
  k.s(c, s * 0.55, -s * 1.5, s * 1.35, 0, 1.2, 0.7, 0.8);
  k.s(c, s * 0.85, s * 0.85, s * 2, 0);
  k.s('#ff7a1a', s * 0.42, s * 1.7, s * 1.9, 0, 1.2, 0.4, 1);
  for (const q of [-1, 1]) {
    k.s('#111', s * 0.13, s * 1.45, s * 2.3, q * s * 0.42);
    k.s(c, s * 0.75, -s * 0.2, s, q * s * 1.05, 1.2, 0.7, 0.4);
  }
}
function block(k, s, c, x, y, z, ry) {
  k.r('#f3d9a8', s, s, s, 0.2, x, y, z, ry);
  const h = s / 2,
    f = s * 0.7;
  k.b(c, f, 0.06, f, x, y + s, z, ry);
  k.b('#fff', f * 0.5, 0.08, f * 0.16, x, y + s + 0.02, z, ry);
  k.b('#fff', f * 0.16, 0.08, f * 0.6, x, y + s + 0.02, z, ry);
  for (let i = 0; i < 4; i++) {
    const a = ry + (i * PI) / 2;
    k.b(c, f, f, 0.06, x + Math.sin(a) * h, y + h, z + Math.cos(a) * h, a);
  }
}

// Big set pieces for the tricks. Each returns { body, spin } geometry, standing at the origin.
export const TRICK_PROPS = {
  gust(k, k2) {
    k.c('#2b86d9', 5, 5.6, 1, 0, 0.5, 0, 0, 0, 28);
    k.c('#e8ecf2', 0.7, 0.9, 8, 0, 4.5, 0);
    k.s('#2b86d9', 2, -1.4, 9, 0, 1.3, 1, 1);
    for (const x of [0.4, 2.2]) k.t('#e8ecf2', 5.6, 0.22, x, 9, 0, 0, PI / 2);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      k.c('#e8ecf2', 0.08, 0.08, 5.6, 2.3, 9 + Math.cos(a) * 2.8, Math.sin(a) * 2.8, a, 0, 6);
    }
    for (let i = 0; i < 4; i++) {
      const a = (i * PI) / 2;
      k2.add(
        new THREE.SphereGeometry(1.5, 14, 8),
        '#ffd23a',
        0,
        Math.cos(a) * 2.6,
        Math.sin(a) * 2.6,
        a,
        0,
        0,
        0.16,
        1.7,
        0.9,
      );
    }
    k2.s('#e5342b', 0.9, 0.3, 0, 0);
  },
  ripple(k) {
    const c = '#58b53a',
      l = '#d9f0a0';
    k.s(c, 6, 0, 4, 0, 1.15, 0.72, 1.05);
    k.s(l, 5.2, 1.4, 3.2, 0, 1.05, 0.62, 1);
    k.s(c, 4.2, 4.6, 5.6, 0, 1, 0.72, 1.15);
    for (const q of [-1, 1]) {
      k.s(c, 1.6, 5.2, 8.4, q * 2.6);
      k.s('#fffbe0', 1.2, 5.8, 8.7, q * 2.8);
      k.s('#111', 0.65, 6.7, 8.9, q * 2.9, 0.6, 1, 0.8);
      k.s(c, 3, -2.6, 2.4, q * 5.4, 1.5, 0.8, 0.8);
      k.s(c, 1.6, 2.4, 0.8, q * 6.4, 1.7, 0.4, 1);
      k.s(c, 1.3, 5, 0.8, q * 4.4, 1.5, 0.5, 1);
    }
    k.t('#2c6b1c', 3.6, 0.16, 4.9, 5, 0, PI / 2, 0, PI * 0.8, PI * -0.4);
    for (let i = 0; i < 6; i++)
      k.s('#3f9428', 0.8, -2 + (i % 3) * 1.6, 7.6 - (i % 3) * 0.2, (i < 3 ? -1 : 1) * 2.2, 1, 0.4, 1);
  },
  magnet(k) {
    k.t('#e5342b', 2.6, 0.95, 0, 0, 0, PI / 2, 0, PI, PI);
    for (const q of [-1, 1]) {
      k.c('#e5342b', 0.95, 0.95, 2, q * 2.6, 0, 1, PI / 2);
      k.c('#dfe4ec', 0.97, 0.97, 1.4, q * 2.6, 0, 2.6, PI / 2);
    }
  },
  quake(k) {
    k.s('#ffd23a', 4, 0, 2.6, 0, 1, 0.7, 1.1);
    k.s('#ffd23a', 3.6, 0, 2.2, 5.4, 1.05, 0.62, 1.3);
    k.s('#e5342b', 3, 0, 2.2, 8.2, 1.06, 0.7, 0.8);
    for (let i = 0; i < 7; i++) k.c(i % 2 ? '#1f6fd6' : '#ffd23a', 3.3, 3.3, 3.2, 0, 5 + i * 3.2, -0.6, 0, 0, 24);
  },
  wave(k) {
    const L = 190;
    for (const [c, w, h, x] of [
      ['#0c86a8', 6.5, 3, 0],
      ['#3fc0d6', 4.6, 3.7, 0.7],
    ]) {
      const p = [];
      for (let i = 0; i <= 14; i++) {
        const u = i / 14;
        p.push([x - w + u * w * 1.7, Math.sin(PI * u ** 1.5) * h]);
      }
      k.e(c, p, L, 0, 0, 0, 0.05);
    }
    for (let i = 0; i < 95; i++) {
      const z = -L / 2 + i * 2,
        q = Math.sin(i * 2.4);
      k.add(
        new THREE.SphereGeometry(1.15 + q * 0.3, 9, 6),
        i % 3 ? '#ffffff' : '#dff6fc',
        1.6 + q * 0.5,
        3 + Math.cos(i * 1.7) * 0.4,
        z,
        0,
        0,
        0,
        1.2,
        0.75,
        1.2,
      );
    }
  },
};
for (const w of WORLDS) {
  w.mover ||= { r: 2, h: 3 };
  w.soft = ['sand', 'garden', 'carpet', 'pond'].includes(w.id);
}
// Each room of the whole house is that room's rules on an ordinary floor.
const boards = (a, b) => (g, S, R) => wood(a, b, 6)(g, S, R);
const FLOORS = {
  breakfast: { name: 'Kitchen', trick: 'Rug pull', ground: tiles('#e9e4da', '#b8c9d6', 4), tile: 46, rough: 0.5 },
  desk: { name: 'Study', ground: boards('#c08a52', '#7a4a20'), tile: 62, rough: 0.6 },
  bath: { name: 'Bathroom' },
  carpet: { name: 'Playroom' },
  pool: { name: 'Games room', trick: 'Floor tilt' },
  garden: { name: 'Garden' },
  bench: {
    name: 'Garage',
    ground: (g, S, R) => {
      g.fillStyle = '#8b8d91';
      g.fillRect(0, 0, S, S);
      speck(g, S, R, 16000, ['#75777c', '#a3a5a9'], 2, 5, 0.5);
    },
    tile: 60,
  },
};
// Inside the hollow wall
const CAVITY = {
  ...WORLDS.find(w => w.id === 'bench'),
  id: 'cavity',
  name: 'Inside the wall',
  ui: '#6b4a35',
  ground: boards('#7d6248', '#46321f'),
  tile: 40,
  rough: 0.95,
  hazards: { mover: 3, block: 2 },
  blocks: ['nut'],
  floats: [],
  props: { cheese: [0, 0, 4, 3.4], bobbin: [0, 0, 2.4, 4.4], nut: [0, 0, 1.4, 1.3, 0.8] },
  build: {
    nut: WORLDS.find(w => w.id === 'bench').build.nut,
    cheese(k) {
      k.c('#ffc93a', 4.4, 4.4, 3.2, 0, 1.6, 0, 0, 0, 3);
      k.c('#e8a51c', 1, 1, 0.1, 0.6, 3.22, 0.4);
      k.c('#e8a51c', 0.6, 0.6, 0.1, -1.2, 3.22, -0.9);
      k.c('#e8a51c', 0.5, 0.5, 0.1, 1.9, 3.22, 1.2);
    },
    bobbin(k) {
      k.c('#e2bf8a', 2.4, 2.4, 0.6, 0, 0.3, 0);
      k.c('#c73a5e', 1.8, 1.8, 3.4, 0, 2.2, 0);
      k.c('#e2bf8a', 2.4, 2.4, 0.6, 0, 4.1, 0);
      k.c('#3a2a1a', 0.6, 0.6, 0.1, 0, 4.42, 0);
    },
  },
  mover: {
    r: 1.7,
    h: 2.6,
    build(k) {
      k.s('#9a9aa3', 1.5, 0, 1.2, 0, 1.45, 0.85, 0.95);
      k.s('#a9a9b2', 0.95, 2, 1.3, 0, 1.15, 0.9, 0.9);
      for (const q of [-1, 1]) {
        k.s('#f0a9b8', 0.62, 1.6, 2.1, q * 0.72, 0.35, 1, 1);
        k.s('#16161c', 0.16, 2.75, 1.6, q * 0.4);
      }
      k.s('#f07f98', 0.22, 3.1, 1.3, 0);
      k.t('#f0a9b8', 1.6, 0.14, -3, 0.5, 0.9, PI / 2, 0, 2.4);
    },
  },
};
// The whole house: one course that crosses several rooms.
export const HOUSE = {
  ...WORLDS[0],
  id: 'house',
  name: 'The whole house',
  rooms: [
    ...WORLDS.filter(w => w.id !== 'pond' && w.id !== 'sink').map(w => {
      const { trick, ...floor } = FLOORS[w.id] || {};
      return { ...w, ...floor, trick: trick ? { ...w.trick, name: trick } : w.trick };
    }),
    CAVITY,
  ],
  kind: 'wall',
  piece: true,
  ui: '#7a2f8f',
  width: 20,
  wobble: 2,
  hazards: {},
  crash: 'crunch',
  A: ['Upstairs', 'Rainy Day', 'Bank Holiday', 'Every Last', 'Sofa-to-Sink', 'No Shoes'],
  B: ['Downstairs', 'Marathon', 'Expedition', 'Thousand', 'Grand Tour', 'Hallway'],
  floor: (g, S, R) => wood('#b98352', '#6d4424', 6)(g, S, R),
  side: '#b99a78',
};
export const ALL = [...WORLDS, HOUSE];
export const worldById = id => ALL.find(w => w.id === id);
export { canvas };
