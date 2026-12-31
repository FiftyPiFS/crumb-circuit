// The cars and their tyre marks.
import * as THREE from 'three/webgpu';
import { abs, float, smoothstep, uv } from 'three/tsl';
import { Kit, MODELS } from './worlds.js';
import { COL, E, M, Q, S1, V1 } from './scratch.js';
import { puff } from './effects.js';
const { clamp } = TrackGen;
const PI = Math.PI;

export function buildCars(view, race, zones) {
  view.cars = race.cars.map(c => {
    const g = new THREE.Group(),
      ms = {};
    view.set.add(g);
    for (const id of new Set(zones.map(z => z.vehicle))) {
      const kit = new Kit();
      MODELS[id](kit, c.color, c.helmet || '#ffffff');
      const m = (ms[id] = new THREE.Mesh(kit.done(), view.paint));
      m.castShadow = m.receiveShadow = true;
      m.frustumCulled = false;
      g.add(m);
    }
    if (view.L.night) {
      const lg = new THREE.PlaneGeometry(15, 9);
      lg.rotateX(-PI / 2);
      const lm = new THREE.MeshBasicNodeMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        color: '#ffe9b0',
      });
      const u = uv();
      lm.opacityNode = smoothstep(0, 0.16, u.x)
        .mul(float(1).sub(u.x))
        .mul(smoothstep(u.x.mul(0.42).add(0.08), 0, abs(u.y.sub(0.5))))
        .mul(0.62);
      const l = new THREE.Mesh(lg, lm);
      l.position.set(9.2, 0.12, 0);
      l.renderOrder = 4;
      g.add(l);
    }
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(2.7, 3.1, 36).rotateX(-PI / 2),
      new THREE.MeshBasicMaterial({ color: c.color, transparent: true, opacity: 0.85, depthWrite: false }),
    );
    ring.position.y = 0.45;
    ring.renderOrder = 3;
    ring.visible = !!c.human;
    g.add(ring);
    return { g, ms, ring, roll: 0, pitch: 0, a: c.a, skid: null, wet: 0 };
  });
}

// Tyre marks. The oldest is reused once they run out.
export function buildSkids(view, race, W) {
  const sg = new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2);
  view.skN = race.cars.length > 4 ? 1200 : 700;
  view.skI = 0;
  view.skid = view.inst(
    sg,
    view.skN,
    new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: W.id === 'bath' ? 0.3 : 0.34,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    }),
  );
  view.skid.renderOrder = 2;
  for (let i = 0; i < view.skN; i++) {
    view.skid.setColorAt(i, COL.set(W.skid));
    view.put(view.skid, i, 0, -300, 0, 0, 0.001);
  }
}

export function moveCars(view, race, dt) {
  race.cars.forEach((c, k) => {
    const W = c.zw,
      v = view.cars[k],
      g = v.g;
    for (const id in v.ms) v.ms[id].visible = id === W.vehicle;
    const boat = W.vehicle === 'boat',
      gone = c.state === 'pop' || c.state === 'out';
    g.visible = !gone && !(c.ghost > 0 && Math.floor(c.ghost * 9) % 2);
    let y = c.y;
    if (boat && !c.air && c.state === 'run') y += Math.sin(race.t * 3 + k) * 0.12 - 0.15 + race.crest(c.x, c.z) * 3;
    else if (race.effect?.kind === 'bog' && c.k !== race.effect.k && !c.air && c.state === 'run')
      y -= 0.55 * race.sway;
    if (W.vehicle === 'hover' && !c.air && c.state === 'run')
      y += Math.sin(race.t * 5 + k * 2) * 0.1 + (c.wz ? -0.3 : 0.12);
    if (race.effect?.kind === 'bubble' && c.k !== race.effect.k && c.state === 'run') {
      y += 2.4 * race.sway;
    }
    g.position.set(c.x, y, c.z);
    const slope = !c.air && c.y > 0.02 ? 0.26 : c.air ? clamp(c.vy * 0.022, -0.35, 0.3) : 0;
    v.pitch += (slope - v.pitch) * Math.min(1, dt * 14);
    v.roll += (clamp(c.w * (c.vf || 0) * 0.0016, -0.16, 0.16) - v.roll) * Math.min(1, dt * 9);
    const acc = boat ? clamp((c.vf || 0) / 300, 0, 0.12) : 0;
    if (c.state === 'fall') {
      v.pitch -= dt * 5;
      v.roll += dt * 3;
    }
    E.set((boat ? 1 : -1) * v.roll, -c.a, v.pitch + acc, 'YXZ');
    g.rotation.copy(E);
    v.ring.visible = !!c.human && !c.air && c.state === 'run';
    v.ring.rotation.x = 0;
    if (c.state === 'run' && !c.air) {
      const cs = Math.cos(c.a),
        sn = Math.sin(c.a),
        wide = W.vehicle === 'tank' ? 1.2 : 1,
        sp = Math.hypot(c.vx, c.vz);
      if (c.patch) {
        v.wet = 1.1;
        v.wetc = c.patch.color;
      }
      v.wet -= dt;
      const foam = boat || c.wz,
        lay =
          (c.slip > 9 && W.vehicle !== 'hover') ||
          v.wet > 0 ||
          (sp > 5 && c.wz) ||
          (sp > 5 && (W.id === 'sand' || W.id === 'garden' || W.vehicle === 'tank' || boat));
      if (lay)
        for (const s of [-1, 1])
          mark(
            view,
            v,
            s > 0 ? 1 : 0,
            c.x - cs * 1.4 - sn * s * wide,
            c.z - sn * 1.4 + cs * s * wide,
            foam ? 0.7 : W.vehicle === 'tank' ? 0.8 : W.vehicle === 'truck' ? 0.75 : 0.42,
            v.wet > 0 ? v.wetc : foam ? '#ffffff' : W.skid,
          );
      else v.skid = null;
      if ((c.slip > 11 && Math.random() < dt * 34) || (sp > 14 && (foam || W.soft) && Math.random() < dt * 16))
        puff(
          view,
          c.x - cs * 2,
          0.4,
          c.z - sn * 2,
          1,
          foam ? '#ffffff' : W.id === 'sand' ? '#ecca8a' : W.id === 'garden' ? '#8a6236' : '#f2f2f2',
          3,
          boat ? 0.9 : 0.8,
          0.5,
          3,
        );
    } else v.skid = null;
  });
}

// Passes new tyre marks to the graphics card.
export function sendSkids(view) {
  if (view.skd) {
    view.skid.instanceMatrix.needsUpdate = true;
    view.skid.instanceColor.needsUpdate = true;
    view.skd = false;
  }
}
// Lay a tyre mark segment.
function mark(view, car, i, x, z, w, color) {
  const p = car.skid?.[i];
  if (p) {
    const dx = x - p[0],
      dz = z - p[1],
      l = Math.hypot(dx, dz);
    if (l < 0.7) return;
    if (l < 5) {
      const k = (view.skI = (view.skI + 1) % view.skN);
      E.set(0, -Math.atan2(dz, dx), 0);
      Q.setFromEuler(E);
      M.compose(V1.set((x + p[0]) / 2, 0.06, (z + p[1]) / 2), Q, S1.set(l + 0.15, 1, w));
      view.skid.setMatrixAt(k, M);
      view.skid.setColorAt(k, COL.set(color));
      view.skd = true;
    }
  }
  (car.skid ||= [])[i] = [x, z];
}
