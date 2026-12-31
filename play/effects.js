// Particles and tank shells, and what each event in the race looks like.
import * as THREE from 'three/webgpu';
import { COL } from './scratch.js';
const TAU = Math.PI * 2;

export function buildParticles(view) {
  view.pN = 260;
  view.pI = 0;
  view.parts = Array.from({ length: view.pN }, () => ({ t: 0 }));
  view.pm = view.inst(
    new THREE.IcosahedronGeometry(0.5, 1),
    view.pN,
    new THREE.MeshStandardMaterial({ roughness: 0.8 }),
  );
  for (let i = 0; i < view.pN; i++) {
    view.pm.setColorAt(i, COL.set('#fff'));
    view.put(view.pm, i, 0, -300, 0, 0, 0.001);
  }
}

export function buildShells(view) {
  view.sh = Array.from({ length: 6 }, () => {
    const m = view.add(
      new THREE.Mesh(
        new THREE.SphereGeometry(0.5, 12, 10),
        new THREE.MeshStandardMaterial({ color: '#ff7a1a', roughness: 0.3 }),
      ),
      true,
    );
    m.visible = false;
    return m;
  });
}

// A burst of particles.
export function puff(view, x, y, z, n, color, sp = 6, size = 0.8, life = 0.6, up = 5) {
  for (let i = 0; i < n; i++) {
    const k = (view.pI = (view.pI + 1) % view.pN),
      p = view.parts[k],
      a = Math.random() * TAU,
      s = Math.random() * sp;
    Object.assign(p, {
      x,
      y,
      z,
      vx: Math.cos(a) * s,
      vz: Math.sin(a) * s,
      vy: Math.random() * up,
      t: life * (0.6 + Math.random() * 0.6),
      life,
      size: size * (0.5 + Math.random()),
      g: up * 2.4,
    });
    view.pm.setColorAt(k, COL.set(Array.isArray(color) ? color[i % color.length] : color));
  }
  view.pcol = true;
}

// One particle, sent a given way.
export function fling(view, x, y, z, vx, vy, vz, color, size, life, g = 8) {
  const k = (view.pI = (view.pI + 1) % view.pN);
  Object.assign(view.parts[k], { x, y, z, vx, vy, vz, t: life, life, size, g });
  view.pm.setColorAt(k, COL.set(color));
  view.pcol = true;
}

export function moveShells(view, race) {
  view.sh.forEach((m, i) => {
    const s = race.shells[i];
    m.visible = !!s;
    if (s) m.position.set(s.x, 1.7, s.z);
  });
}

export function moveParticles(view, dt) {
  view.parts.forEach((p, i) => {
    if (p.t <= -1) return;
    p.t -= dt;
    if (p.t <= 0) {
      p.t = -1;
      view.put(view.pm, i, 0, -300, 0, 0, 0.001);
      return;
    }
    p.vy -= p.g * dt;
    p.x += p.vx * dt;
    p.y = Math.max(0.1, p.y + p.vy * dt);
    p.z += p.vz * dt;
    p.vx *= 1 - 2 * dt;
    p.vz *= 1 - 2 * dt;
    view.put(view.pm, i, p.x, p.y, p.z, i, p.size * Math.min(1, (p.t / p.life) * 1.6));
  });
  view.pm.instanceMatrix.needsUpdate = true;
  if (view.pcol) {
    view.pm.instanceColor.needsUpdate = true;
    view.pcol = false;
  }
}

// Shows something that happened in the race.
export function showEvent(view, e) {
  const c = e.c,
    W = c?.zw || view.W,
    dust = {
      sand: '#ecca8a',
      garden: '#7a5228',
      bath: '#ffffff',
      breakfast: '#fff3dc',
      pool: '#bfe6cf',
      bench: '#e0b878',
      desk: '#ffffff',
      carpet: '#cbb8ff',
      sink: '#ffffff',
      pond: '#d8cdbc',
      cavity: '#cdb79a',
    }[W.id];
  if (e.type === 'hit') {
    puff(view, c.x, 1, c.z, 5, dust, 9, 0.6, 0.4);
    if (c.human) view.shake = Math.min(1, view.shake + e.v / 60);
  } else if (e.type === 'land') {
    puff(view, c.x, 0.3, c.z, 9, dust, 11, 0.8, 0.5, 3);
    if (c.human) view.shake = Math.min(1, view.shake + 0.3);
  } else if (e.type === 'splash')
    puff(view, c.x, 0, c.z, 26, W.lava ? ['#ff7a1a', '#ffd23a', '#d42a08'] : ['#ffffff', '#a8e6f5'], 9, 0.9, 0.8, 20);
  else if (e.type === 'shore') {
    if (Math.hypot(c.vx, c.vz) > 12) puff(view, c.x, 0, c.z, 12, '#ffffff', 10, 0.7, 0.5, 11);
  } else if (e.type === 'pop') puff(view, c.x, 1, c.z, 16, [c.color, '#ffffff'], 12, 0.9, 0.5, 8);
  else if (e.type === 'boom') puff(view, e.x, 1.2, e.z, 16, ['#ff7a1a', '#ffd23a', '#ffffff'], 13, 0.9, 0.5, 9);
  else if (e.type === 'fire')
    puff(view, c.x + Math.cos(c.a) * 3.4, 1.8, c.z + Math.sin(c.a) * 3.4, 5, '#ffffff', 5, 0.7, 0.35, 3);
  else if (e.type === 'patch') puff(view, c.x, 0.3, c.z, 9, e.p.color, 9, 0.5, 0.5, 8);
  else if (e.type === 'pot') puff(view, e.o.x, 0, e.o.z, 12, ['#ffd23a', '#ffffff'], 8, 0.6, 0.7, 14);
  else if (e.type === 'finish' && c.human)
    puff(view, c.x, 3, c.z, 90, ['#e5342b', '#ffc21a', '#1f6fd6', '#27a349', '#ff6fa8'], 26, 0.7, 1.8, 24);
  else if (e.type === 'trick') {
    if (W.trick.kind === 'tip' || W.trick.kind === 'slide') view.shake = 1;
    puff(view, c.x, 0.5, c.z, 14, [c.color, '#fff'], 20, 0.7, 0.5, 3);
  } else if (e.type === 'stamp') {
    view.shake = 1;
    view.stomp = true;
    const big = view.bigs.quake;
    if (big) puff(view, big.position.x, 0.4, big.position.z, 26, dust, 24, 1.2, 0.6, 5);
  } else if (e.type === 'room') puff(view, c.x, 1.2, c.z, 18, ['#ffffff', c.color, '#ffd23a'], 10, 0.9, 0.5, 9);
  else if (e.type === 'spawn') puff(view, c.x, 1, c.z, 6, '#ffffff', 6, 0.5, 0.4);
}
