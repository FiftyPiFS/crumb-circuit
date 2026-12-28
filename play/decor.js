// Everything that makes a room read as a real object: place mats, chairs, cushions, taps, fences and walls.
// It is only for looks. Anything a car can hit is in plans.js.
import * as THREE from 'three/webgpu';
import { roundRect } from './worlds.js';
const PI = Math.PI,
  TAU = PI * 2;

// a flat rounded sheet lying on the surface. Keep y under 0.03, where the track is drawn.
const sheet = (k, c, x, z, w, d, r = 1, a = 0, y = 0.01) =>
  k.add(new THREE.ShapeGeometry(roundRect(w / 2, d / 2, r), 5).rotateX(-PI / 2), c, x, y, z, 0, -a, 0);
const disc = (k, c, x, z, r, y = 0.012) => k.add(new THREE.CircleGeometry(r, 32).rotateX(-PI / 2), c, x, y, z);
const hoop = (k, c, x, z, r, w, from = 0, arc = TAU, y = 0.014) =>
  k.add(new THREE.RingGeometry(r - w / 2, r + w / 2, 48, 1, from, arc).rotateX(-PI / 2), c, x, y, z);
// a frame round a rounded rectangle, from height y up to y + h
const frame = (k, c, hx, hz, r, thick, y, h) => {
  const s = roundRect(hx + thick, hz + thick, r + thick);
  s.holes.push(roundRect(hx, hz, r, THREE.Path));
  const g = new THREE.ExtrudeGeometry(s, {
    depth: h - 0.6,
    bevelSize: 0.5,
    bevelThickness: 0.3,
    bevelSegments: 3,
    curveSegments: 18,
  });
  k.add(g.rotateX(-PI / 2), c, 0, y + 0.3, 0);
};
// draw a small model turned to face angle a: put(part) is called with coordinates in the model's own space
const turned = (k, x, z, a, build) => {
  const part = new k.constructor();
  build(part);
  if (part.P.length) {
    const g = part.done(),
      m = new THREE.Matrix4().makeRotationY(-a).setPosition(x, 0, z),
      from = k.P.length;
    g.applyMatrix4(m);
    const p = g.attributes.position.array,
      n = g.attributes.normal.array;
    for (let i = 0; i < p.length; i++) {
      k.P[from + i] = p[i];
      k.N[from + i] = n[i];
    }
    for (const c of part.C) k.C.push(c);
  }
};
const chair = (k, x, z, a, wood, seat) =>
  turned(k, x, z, a, q => {
    q.r(seat, 44, 3, 40, 5, 0, -28, 14);
    for (const s of [-1, 1]) {
      q.c(wood, 1.7, 1.9, 74, s * 19, -26, 33);
      q.c(wood, 1.7, 1.7, 32, s * 19, -45, -2);
    }
    for (let i = 0; i < 3; i++) q.r(wood, 38, 4, 2, 0.8, 0, -14 + i * 9, 33);
  });
const flower = (k, x, z, c, h) => {
  k.c('#3f8f2a', 0.14, 0.14, h, x, h / 2, z, 0, 0, 5);
  for (let i = 0; i < 5; i++)
    k.s(c, 0.62, x + Math.cos(i * 1.257) * 0.72, h, z + Math.sin(i * 1.257) * 0.72, 1, 0.5, 1);
  k.s('#ffd23a', 0.48, x, h + 0.2, z);
};
// flower beds and a fence round a garden
const beds = ({ solid: k, flat, R }, hx, hz, gap) => {
  frame(k, '#8a6238', hx, hz, 2, 2.2, -1, 2.6);
  frame(k, '#5b3a20', hx + 2.6, hz + 2.6, 2, 21, -1, 1.7);
  const cols = ['#ff6fa8', '#ffffff', '#ffc21a', '#e5342b', '#b98cf0'];
  const row = (x, z) => {
    if (gap != null && Math.abs(x - gap) < 12) return;
    if (R() < 0.36) k.s(R.pick(['#3b8a2a', '#4fa337', '#2f7422']), R.range(3, 5), x, 1.6, z, 1, 0.8, 1);
    else for (let i = 0; i < 3; i++) flower(k, x + R.range(-3, 3), z + R.range(-4, 4), R.pick(cols), R.range(2.4, 4.6));
  };
  for (let x = -hx; x <= hx; x += 10) for (const s of [-1, 1]) row(x, s * (hz + 12));
  for (let z = -hz; z <= hz; z += 10) for (const s of [-1, 1]) row(s * (hx + 12), z);
  const board = (x, z, a, h) => {
    k.b('#b98a55', 7, h, 1.2, x, h / 2 - 1, z, a);
    k.c('#b98a55', 0, 4.4, 2.6, x, h + 0.2, z, 0, 0, 4, a + PI / 4);
  };
  for (let x = -hx - 24; x <= hx + 24; x += 8.2) board(x, -hz - 26, 0, 17);
  for (let z = -hz - 24; z <= hz + 24; z += 8.2) for (const s of [-1, 1]) board(s * (hx + 26), z, PI / 2, 14);
};
const bank = (k, R, x, hz) => {
  for (const s of [-1, 1])
    for (let z = -hz; z < hz; z += 2.7) {
      const r = R.range(0.9, 1.7);
      k.s(R.pick(['#9b9a98', '#b5afa4', '#7f8287', '#cbc4b6']), r, x + s * (6.6 + r * 0.25), -0.35, z, 1.2, 0.62, 1);
    }
};

export const DECOR = {
  breakfast({ flat, solid, R, plan }) {
    const [mat, trim] = R.pick([
      ['#e8b23a', '#c98d1c'],
      ['#fff3dc', '#d9281e'],
      ['#2f6f9f', '#9cc9ef'],
    ]);
    for (const [x, z, a] of plan.places) {
      sheet(flat, trim, x, z, 47, 33, 2.4, a, 0.008);
      sheet(flat, mat, x, z, 45, 31, 1.8, a, 0.014);
      const out = [-Math.sin(a), Math.cos(a)],
        edge = Math.abs(out[1]) > 0.5 ? plan.hz : plan.hx,
        side = Math.abs(out[1]) > 0.5 ? x : z;
      if (Math.abs(out[1]) > 0.5) chair(solid, side, Math.sign(out[1]) * (edge + 4), a, '#b27a42', '#d9281e');
      else chair(solid, Math.sign(out[0]) * (edge + 4), side, a, '#b27a42', '#d9281e');
    }
    // the runner down the middle
    sheet(flat, trim, 0, 0, 300, 36, 1, 0, 0.006);
    sheet(flat, '#fffdf6', 0, 0, 296, 32, 1, 0, 0.011);
    for (const s of [-1, 1]) sheet(flat, trim, 0, s * 12.5, 296, 1.4, 0.4, 0, 0.016);
    for (const x of [-1, 1])
      for (const z of [-1, 1]) solid.c('#a86f3a', 6, 4.5, 60, x * (plan.hx - 26), -33, z * (plan.hz - 24));
  },

  desk({ flat, solid, plan, R }) {
    for (const s of [-1, 1]) {
      const a = s > 0 ? 0 : PI,
        far = s * 45,
        near = s * 126;
      sheet(flat, '#2d4b6b', 0, far + s * 8, 86, 40, 3, 0, 0.008);
      sheet(flat, '#3a5f86', 0, far + s * 8, 83, 37, 2.4, 0, 0.014);
      for (const [x, z, t] of [
        [-62, near - s * 4, 0.12],
        [122, near, -0.1],
        [-184, near - s * 6, 0.2],
      ]) {
        sheet(flat, '#fbfaf2', s * x, z, 21, 29, 0.4, a + t, 0.009);
        turned(flat, s * x, z, a + t, q => {
          for (let i = 0; i < 9; i++)
            sheet(q, i === 0 ? '#e5342b' : '#9cc4e4', 0, -10 + i * 2.6, 17, i ? 0.22 : 0.4, 0.1, 0, 0.016);
        });
      }
      chair(solid, 0, s * (plan.hz + 8), a, '#4a4f59', '#1f6fd6');
      solid.r('#6e4120', 52, 56, 130, 1.5, s * 190, -60, s * 92);
      for (let i = 0; i < 3; i++) {
        solid.r('#8a5226', 46, 15, 1.4, 0.6, s * 190, -22 - i * 17, s * (92 + 65.6));
        solid.r('#d9b04a', 10, 1.4, 1.6, 0.6, s * 190, -15 - i * 17, s * (92 + 67));
      }
      for (const z of [22, 152]) solid.b('#4a2c14', 5, 58, 5, -s * 218, -33, s * z);
    }
  },

  pool({ flat, solid: k, plan }) {
    const { hx, hz } = plan,
      line = '#f1f5ec';
    sheet(flat, line, -hx / 2, 0, 0.7, hz * 2, 0.1);
    hoop(flat, line, -hx / 2, 0, 38, 0.7, PI / 2, PI);
    for (const x of [-hx / 2, 0, hx / 2]) disc(flat, line, x, 0, 1);
    // cushions stop short of the pockets, as they do on a real table
    const cushion = (len, x, z, a) =>
      turned(k, x, z, a, q => {
        q.e(
          '#0c7a4a',
          [
            [-len / 2, 0],
            [len / 2, 0],
            [len / 2 - 4, 3.2],
            [-len / 2 + 4, 3.2],
          ],
          3.4,
          0,
          0,
          1.7,
        );
      });
    for (const s of [-1, 1]) {
      for (const q of [-1, 1])
        cushion(hx - 19, (q * (hx + 1)) / 2, s * (hz + (s > 0 ? 0 : 3.4) - (s > 0 ? 0 : 3.4)), s > 0 ? 0 : PI);
      cushion(hz * 2 - 21, s * hx, 0, s > 0 ? -PI / 2 : PI / 2);
    }
    frame(k, '#6b3214', hx + 3.4, hz + 3.4, 6, 13, -5, 8.4);
    frame(k, '#8a4a22', hx + 5.4, hz + 5.4, 6, 8, 3.1, 0.7);
    for (const s of [-1, 1]) {
      for (let i = -7; i <= 7; i++)
        if (i % 7 || !i) if (i) k.s('#f3e6c4', 0.8, (i * hx) / 8, 3.95, s * (hz + 9.4), 1, 0.25, 1.5);
      for (let i = -3; i <= 3; i++) k.s('#f3e6c4', 0.8, s * (hx + 9.4), 3.95, (i * hz) / 4, 1.5, 0.25, 1);
    }
    // a cue left along the top rail
    k.c('#e6c188', 0.8, 1.7, 250, -70, 5.6, -hz - 9, 0, PI / 2);
    k.c('#3a1c0c', 1.75, 2, 70, -230, 5.6, -hz - 9, 0, PI / 2);
    for (const p of plan.holes) {
      const z = p.z + Math.sign(p.z) * (p.x ? 1.5 : 1);
      k.c('#050806', p.r, p.r, 0.5, p.x + Math.sign(p.x) * 1.5, 3.9, z);
      k.t('#d9b04a', p.r + 0.4, 0.7, p.x + Math.sign(p.x) * 1.5, 4.1, z);
    }
    for (const x of [-1, 0, 1]) for (const z of [-1, 1]) k.c('#4f2410', 9, 6, 56, x * (hx - 14), -33, z * (hz - 6));
  },

  bath({ solid: k, plan }) {
    const { hx, hz, r } = plan;
    frame(k, '#f4f7fa', hx - 0.4, hz - 0.4, r, 4, -30, 32);
    frame(k, '#ffffff', hx + 1, hz + 1, r, 15, -2, 5.4);
    frame(k, '#e9eef3', hx - 2, hz - 2, r, 17, -56, 54);
    const y = 3.4,
      x = -hx - 9;
    // taps, spout and overflow at the plughole end
    k.c('#d3dae2', 2, 2.6, 7, x, y + 3.5, 8);
    k.c('#d3dae2', 1.6, 1.6, 15, x + 7, y + 7, 8, 0, PI / 2);
    k.c('#d3dae2', 1.7, 1.5, 4, x + 14.5, y + 5.4, 8);
    for (const s of [-1, 1]) {
      k.c('#d3dae2', 1.8, 2.4, 4.4, x, y + 2.2, 8 + s * 17);
      k.r('#d3dae2', 8, 1.2, 1.8, 0.6, x, y + 4.8, 8 + s * 17);
      k.r('#d3dae2', 1.8, 1.2, 8, 0.6, x, y + 4.8, 8 + s * 17);
      k.s(s > 0 ? '#e5342b' : '#1f6fd6', 1, x, y + 6.2, 8 + s * 17, 1, 0.4, 1);
    }
    k.c('#cfd6de', 4.6, 4.6, 1, -hx + 1, -1.2, 8, 0, PI / 2);
    // bottles and soap along the far side
    const shelf = -hz - 9;
    for (const [px, c, cap, h] of [
      [-120, '#ff8ac0', '#ffffff', 17],
      [-108, '#2fb0c9', '#ffd23a', 14],
      [-20, '#8fd14a', '#3f8f1f', 15],
      [112, '#f5a800', '#e5342b', 16],
      [124, '#7a4bd1', '#ffffff', 13],
    ]) {
      k.c(c, 3.6, 3.8, h, px, y + h / 2, shelf);
      k.c(cap, 1.6, 1.6, 2.6, px, y + h + 1.3, shelf);
      k.r('#ffffff', 4.4, h * 0.4, 0.3, 0.2, px, y + h * 0.28, shelf + 3.7);
    }
    k.r('#dfe6ee', 17, 1.2, 10, 3, 40, y, shelf);
    k.r('#f7a8c4', 11, 2.6, 6, 2.4, 40, y + 1, shelf);
    k.r('#3aa0c8', 26, 2.4, 11, 2, -64, y, hz + 9);
    k.r('#e9f6fb', 26, 0.3, 2, 0.6, -64, y + 2.35, hz + 9);
    k.r('#fff', 130, 2, 74, 12, 30, -60, hz + 70);
    k.r('#ff9d7a', 118, 0.6, 62, 10, 30, -58.2, hz + 70);
  },

  sand({ solid: k, plan, R }) {
    const { hx, hz } = plan;
    frame(k, '#c4925a', hx, hz, 1, 11, -3, 6);
    for (const x of [-1, 1])
      for (const z of [-1, 1])
        turned(k, x * (hx - 6), z * (hz - 6), Math.atan2(z, x), q => {
          for (let i = 0; i < 3; i++) q.r('#d8a96e', 5, 1.2, 38 - i * 12, 0.5, i * 5.4 + 2, 3, 0);
        });
    bank(k, R, 0, hz);
    for (let i = 0; i < 46; i++) {
      const a = R() * TAU,
        x = Math.cos(a) * (hx + R.range(34, 80)),
        z = Math.sin(a) * (hz + R.range(40, 80));
      if (Math.abs(x) > hx + 14 || Math.abs(z) > hz + 14) flower(k, x, z, R.pick(['#ffffff', '#ffe45c']), 2);
    }
  },

  garden(o) {
    const { tint, solid, plan, R } = o,
      x = plan.gap.x;
    // mowing stripes
    for (let i = 0, u = -plan.hx; u < plan.hx; i++, u += 24.4) {
      const to = Math.min(plan.hx, u + 24.4),
        cuts =
          u < x + 6.5 && to > x - 6.5
            ? [
                [u, x - 6.5],
                [x + 6.5, to],
              ]
            : [[u, to]];
      if (i % 2) for (const [a, b] of cuts) if (b - a > 0.5) tint('#eaff9a', (a + b) / 2, 0, b - a, plan.hz * 2, 0.17);
    }
    beds(o, plan.hx, plan.hz, x);
    bank(solid, R, x, plan.hz);
  },

  pond(o) {
    const { tint, plan, solid, R } = o;
    for (let i = 0, u = -plan.hz; u < plan.hz; i++, u += 23.8)
      if (i % 2)
        for (const s of [-1, 1]) {
          // stripes stop at the water
          const z = u + 11.9,
            q = Math.max(0, Math.abs(z) - 16),
            w = q < 98 ? 58 + Math.sqrt(98 * 98 - q * q) + 5 : 0;
          tint('#eaff9a', (s * (w + plan.hx)) / 2, z, plan.hx - w, 23.8, 0.15);
        }
    beds(o, plan.hx, plan.hz);
    // a small jetty
    for (let i = 0; i < 6; i++) solid.r('#b98a55', 4, 0.7, 13, 0.3, -146 + i * 4.6, 0.35, -28);
  },

  bench({ flat, solid: k, plan }) {
    const { hx, hz } = plan;
    for (const s of [-1, 1]) {
      // peg holes, and a scale along the edge of each jaw
      for (let i = 0; i < 13; i++) for (const z of [26, 160]) disc(flat, '#24170c', -216 + i * 36, s * z, 1.7, 0.012);
      sheet(flat, '#f2c230', 0, s * 11, hx * 2 - 6, 5, 0.4, 0, 0.008);
      for (let i = -115; i <= 115; i++)
        sheet(flat, '#2b2210', i * 2, s * (i % 5 ? 9.4 : 10.1), 0.24, i % 5 ? 1.5 : 3, 0.1, 0, 0.015);
      for (const x of [-1, 1]) {
        k.r('#e0701c', 9, 5, 26, 2, x * (hx + 4), -4.4, s * (hz - 40));
        k.c('#2a2d33', 2, 2, 30, x * (hx + 16), -3, s * 46, 0, PI / 2);
        k.c('#2a2d33', 1.1, 1.1, 26, x * (hx + 30), -3, s * 46);
        k.s('#e0701c', 2.4, x * (hx + 30), 10, s * 46);
        k.b('#3a3e46', 7, 60, 7, x * (hx - 20), -34, s * (hz - 18));
      }
    }
    for (const x of [-1, 1]) k.b('#3a3e46', 10, 7, hz * 2 - 30, x * (hx - 42), -7.4, 0);
  },

  carpet({ flat, solid: k, plan, R }) {
    const { hx, hz } = plan,
      [a, b] = R.pick([
        ['#ffd23a', '#ffffff'],
        ['#ff8a5c', '#ffe9c4'],
      ]);
    for (const s of [-1, 1]) {
      const w = hx - 6.5,
        x = s * (6.5 + w / 2);
      // border stripes and a fringe, so each side reads as one rug
      for (const [c, inset, t] of [
        [a, 3, 2.4],
        [b, 7.4, 1.2],
      ]) {
        for (const q of [-1, 1]) {
          sheet(flat, c, x, q * (hz - inset), w - inset * 2 + t, t, 0.2, 0, 0.012);
          sheet(flat, c, x + q * (w / 2 - inset), 0, t, hz * 2 - inset * 2 + t, 0.2, 0, 0.012);
        }
      }
      for (let i = 0; i < 56; i++)
        for (const q of [-1, 1])
          k.r('#fff1d6', 1, 0.3, 5, 0.3, x - w / 2 + 3 + (i * (w - 6)) / 55, -0.6, q * (hz + 2), R.range(-0.2, 0.2));
    }
    // the rest of the bedroom, standing in the lava
    const y = -4;
    k.b('#cfe3ea', hx * 2 + 220, 60, 4, 0, 26, -hz - 62);
    k.b('#ffffff', hx * 2 + 220, 9, 6, 0, y + 4.5, -hz - 60);
    k.r('#e9d2a8', 96, 30, 26, 1.5, -150, y, -hz - 44);
    for (let i = 0; i < 15; i++)
      k.b(
        R.pick(['#e5342b', '#1f6fd6', '#27a349', '#ffc21a', '#7a4bd1']),
        4.6,
        R.range(12, 19),
        15,
        -192 + i * 6,
        y + 38,
        -hz - 44,
      );
    k.r('#d98a4a', 64, 22, 34, 2, 10, y, -hz - 40);
    k.r('#1f6fd6', 66, 4, 36, 2, 10, y + 21, -hz - 40);
    k.r('#b27a42', 120, 14, 44, 3, 168, y, -hz - 38);
    k.r('#ffffff', 114, 8, 40, 4, 168, y + 13, -hz - 38);
    k.r('#7a4bd1', 84, 3, 42, 3, 154, y + 20, -hz - 38);
    k.r('#fff6e4', 24, 6, 30, 5, 212, y + 20, -hz - 38);
    for (const s of [-1, 1]) {
      k.r('#ff8a5c', 34, 9, 34, 12, s * (hx + 44), y, 60 * s);
      k.r('#49c6c0', 26, 8, 26, 9, s * (hx + 40), y, -70 * s);
    }
  },

  sink({ flat, solid: k, plan, R }) {
    const { hx, hz } = plan,
      z = -hz;
    k.b('#eef1f0', hx * 2 + 60, 76, 3, 0, 34, z - 1.6);
    const tile = R.pick(['#bfe3e6', '#f7dc8a', '#cfe6bf']);
    for (let i = 0; i < 38; i++)
      for (let j = 0; j < 3; j++)
        k.r(R() < 0.14 ? '#ffffff' : tile, 14.6, 14.6, 0.7, 0.5, -hx + 8 + i * 15.2, 0.5 + j * 15.2, z + 0.2);
    // worktop lip and cupboards
    k.r('#ffffff', hx * 2, 58, 6, 1, 0, -62, hz - 6);
    for (let i = 0; i < 8; i++) k.r('#d3dae2', 20, 2, 3, 1, -hx + 40 + i * 70, -16, hz - 2);
    // swan-neck tap between the two bowls
    k.c('#d3dae2', 3.4, 4, 2, 0, 1, z + 13);
    k.c('#d3dae2', 1.7, 1.7, 14, 0, 8, z + 13);
    k.t('#d3dae2', 7, 1.7, 0, 15, z + 20, 0, PI / 2, PI);
    k.c('#d3dae2', 1.7, 1.9, 4, 0, 13, z + 27);
    for (const s of [-1, 1]) {
      k.c('#d3dae2', 1.4, 1.8, 3.4, s * 11, 1.7, z + 13);
      k.r('#d3dae2', 7, 1.1, 1.6, 0.5, s * 11, 3.4, z + 13);
      k.s(s > 0 ? '#1f6fd6' : '#e5342b', 0.8, s * 11, 4.7, z + 13, 1, 0.4, 1);
    }
    // draining board
    sheet(flat, '#b9c2cc', -172, 0, 96, 122, 6, 0, 0.007);
    for (let i = 0; i < 11; i++) sheet(flat, '#e6ebf0', -172, -50 + i * 10, 84, 2, 1, 0, 0.013);
    // hob
    sheet(flat, '#d3dae2', 176, 0, 118, 122, 5, 0, 0.007);
    sheet(flat, '#17181d', 176, 0, 114, 118, 4, 0, 0.012);
    for (const [x, q, r] of [
      [149, -29, 17],
      [204, -29, 22],
      [149, 29, 22],
      [204, 29, 17],
    ])
      for (const [c, d] of [
        ['#6a2a22', 0],
        ['#b8392a', 4],
        ['#6a2a22', 8],
      ])
        hoop(flat, c, x, q, r - d, 1, 0, TAU, 0.018);
  },

  house({ solid: k, flat, glass, T, plan, R, moving }) {
    const { hx, hz } = plan,
      paper = {
        bath: '#a9dbe6',
        breakfast: '#f6d98a',
        carpet: '#cdb8f2',
        bench: '#c9c4bb',
        desk: '#a9c8e8',
        pool: '#9fcfae',
        cavity: '#8a6a4c',
        garden: '#c0603c',
        sand: '#c0603c',
      };
    // a cut-away wall: papered on each side, white along the top, skirting at the foot
    const wall = (x, z, len, a, near, far, h = 7) =>
      turned(k, x, z, a, q => {
        q.b(far, len, h, 1.1, 0, h / 2, -0.62);
        q.b(near, len, h, 1.1, 0, h / 2, 0.62);
        q.b('#fdfbf5', len + 0.2, 0.5, 2.9, 0, h + 0.2, 0);
        for (const s of [-1, 1])
          if ((s > 0 ? near : far) !== paper.cavity) q.b('#ffffff', len, 1.7, 0.4, 0, 0.85, s * 1.3);
      });
    for (const w of T.walls) {
      const upright = w.hz > w.hx,
        len = Math.max(w.hx, w.hz) * 2 + 2.4;
      if (w.kind === 'fence') {
        k.b('#b98a55', len, 1.6, 1.2, w.x, 1.4, w.z);
        for (let u = -len / 2 + 2; u < len / 2; u += 4) k.b('#c99a62', 2.6, 4, 0.7, w.x + u, 2, w.z + 0.8);
        continue;
      }
      const at = d => paper[T.zoneAt(upright ? w.x + d : w.x, upright ? w.z : w.z + d).id];
      // turned a quarter, the wall's near side faces west
      upright ? wall(w.x, w.z, len, PI / 2, at(-4), at(4)) : wall(w.x, w.z, len, 0, at(4), at(-4));
      if (w.kind === 'cavity') {
        const s = w.z < 0 ? 1 : -1;
        for (let u = -len / 2 + 3; u < len / 2; u += 19) k.b('#a5825a', 2.4, 6.6, 2, w.x + u, 3.3, w.z + s * 2.2);
        if (s > 0) k.c('#c9793a', 0.7, 0.7, len, w.x, 4.6, w.z + 3.6, 0, PI / 2, 10);
        else
          for (const [i, c] of ['#e5342b', '#1f6fd6', '#27a349'].entries())
            k.c(c, 0.3, 0.3, len, w.x, 1 + i * 0.75, w.z - 3.5, 0, PI / 2, 6);
      }
    }
    // outside walls: brick round the house, a fence round the garden
    const o = 4;
    for (const s of [-1, 1]) {
      k.b('#b5573a', 168 + hx + 8, 8, 5, (168 - hx) / 2, 3.4, s * (hz + 2.6));
      k.b('#fdfbf5', 168 + hx + 9, 0.6, 6, (168 - hx) / 2, 7.6, s * (hz + 2.6));
      for (let x = 172; x < hx + 4; x += 5) k.b('#b98a55', 4, s < 0 ? 11 : 6, 1, x, s < 0 ? 4.5 : 2, s * (hz + 2));
    }
    k.b('#b5573a', 5, 8, hz * 2 + 10, -hx - 2.6, 3.4, 0);
    k.b('#fdfbf5', 6, 0.6, hz * 2 + 10, -hx - 2.6, 7.6, 0);
    for (let z = -hz; z < hz + 3; z += 5) k.b('#b98a55', 1, 8, 4, hx + 2, 3, z);
    // rugs
    sheet(flat, '#ff8a5c', 70, -134, 150, 92, 8, 0, 0.008);
    sheet(flat, '#fff1d6', 70, -134, 142, 84, 6, 0, 0.013);
    sheet(flat, '#49c6c0', 70, -134, 138, 80, 5, 0, 0.018);
    sheet(flat, '#c4303a', -98, 122, 92, 60, 4, 0, 0.008);
    sheet(flat, '#f3d9a8', -98, 122, 84, 52, 3, 0, 0.014);

    const half = T.W / 2 + 1.6;
    for (const d of T.doors)
      turned(k, d.x, d.z, d.a, q => {
        const post = (c, h, w = 2.4) => {
          for (const s of [-1, 1]) q.b(c, w + 0.8, h, 1.6, 0, h / 2, s * (half + 0.4));
        };
        if (d.way === 'door') {
          post('#ffffff', 10);
          q.r('#c9a45c', 4, 0.12, half * 2, 0.1, 0, 0.02, 0);
          q.r('#8a5a2e', 1.4, 8.6, 22, 0.3, 3, 0.2, half + 13);
          q.s('#e8c04a', 0.9, 4.2, 5, half + 21);
        } else if (d.way === 'window') {
          q.r('#ffffff', 5.4, 0.5, half * 2 + 6, 0.3, 0, 2.3, 0);
          q.b('#efe9dc', 4.4, 2.4, half * 2, 0, 1.2, 0);
          post('#ffffff', 15, 3);
          for (const s of [-1, 1]) {
            for (let i = 0; i < 4; i++) q.c('#e5342b', 0.9, 1.1, 14, -3.4, 7.4, s * (half + 1.6 + i * 1.7));
            for (const [y, h] of [
              [3.4, 0.7],
              [14, 0.7],
            ])
              q.b('#ffffff', 11, h, 0.6, 7, y, s * (half + 1));
            for (const x of [1.8, 12.4]) q.b('#ffffff', 0.7, 11, 0.6, x, 8.7, s * (half + 1));
            turned(glass, d.x, d.z, d.a, g => g.b('#cfefff', 10, 10, 0.2, 7, 8.7, s * (half + 1)));
          }
        } else if (d.way === 'mouse') {
          q.add(new THREE.TorusGeometry(half + 0.3, 1.1, 8, 26, PI), '#2c1c10', 0, 0, 0, 0, PI / 2, 0, 1, 0.72, 1);
          for (let i = 0; i < 9; i++) {
            const a = ((i + 0.5) / 9) * PI;
            q.c(
              '#d8b88a',
              0,
              0.7,
              1.6,
              0,
              Math.sin(a) * (half + 1.4) * 0.72,
              Math.cos(a) * (half + 1.4),
              a + PI / 2,
              0,
              4,
            );
          }
          for (let i = 0; i < 8; i++)
            q.b('#d8b88a', 0.9, 0.2, 0.4, R.range(-5, 5), 0.1, (R() < 0.5 ? -1 : 1) * (half - R() * 2.4), R() * 3);
        } else if (d.way === 'flap') {
          post('#5b3a20', 12, 3);
          q.b('#5b3a20', 3.2, 1.8, half * 2 + 3, 0, 12, 0);
          moving.push({ x: d.x, z: d.z, a: d.a, w: half * 2 - 1 });
          q.r('#c9a45c', 4, 0.12, half * 2, 0.1, 0, 0.02, 0);
        } else if (d.way === 'breach') {
          for (const s of [-1, 1])
            for (let i = 0; i < 15; i++) {
              const y = i % 5;
              if (i < 10)
                q.b(
                  R.pick(['#c0603c', '#a94f30', '#d07450']),
                  3,
                  1.25,
                  3.2,
                  0,
                  0.65 + y * 1.35,
                  s * (half + 1.7 - (i % 2) * 1.6 + y * 0.3),
                  R.range(-0.08, 0.08),
                );
              else
                q.b(
                  R.pick(['#c0603c', '#a94f30']),
                  3,
                  1.3,
                  1.6,
                  R.range(-7, 7),
                  0.65,
                  s * (half + R.range(0, 5)),
                  R() * 3,
                );
            }
        } else if (d.way === 'gate') {
          post('#8a6238', 7);
          q.r('#c9a45c', 3, 0.1, half * 2, 0.1, 0, 0.02, 0);
        } else if (d.way === 'tube') {
          for (const x of [-12.5, -6, 0, 6, 12.5])
            q.add(
              new THREE.TorusGeometry(half + 0.2, 0.7, 8, 28, PI),
              x % 6 ? '#ffd23a' : '#e5342b',
              x,
              0,
              0,
              0,
              PI / 2,
              0,
              1,
              0.8,
              1,
            );
          turned(glass, d.x, d.z, d.a, g =>
            g.add(
              new THREE.CylinderGeometry(half, half, 25, 30, 1, true, -PI / 2, PI),
              '#8fd8ff',
              0,
              0,
              0,
              0,
              0,
              PI / 2,
              0.8,
              1,
              1,
            ),
          );
        }
      });
  },
};
