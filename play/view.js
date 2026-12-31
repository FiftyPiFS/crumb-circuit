// Everything you see. Builds a 3D set from a generated track, and draws the race on WebGPU. Each part has its own file.
import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import { Quality } from './quality.js';
import { basins, buildFloor, buildSurface, furnish, signs } from './ground.js';
import { buildRoad, patches, startLine, structures } from './course.js';
import {
  buildLitter,
  buildMarkers,
  buildMovers,
  buildProps,
  moveFlaps,
  moveMarkers,
  moveMovers,
  moveProps,
} from './clutter.js';
import { buildCars, buildSkids, moveCars, sendSkids } from './cars.js';
import { buildParticles, buildShells, moveParticles, moveShells, showEvent } from './effects.js';
import { buildTricks, showTrick } from './tricks.js';
import { E, M, Q, S1, V1, V2 } from './scratch.js';
import { Kit, MODELS } from './worlds.js';
const { rng } = TrackGen;
const PI = Math.PI;

const LIGHTS = {
  day: { sun: '#fff4e0', si: 3.1, sky: '#dcecff', gnd: '#b59a7a', hi: 1.0, env: 0.5, dir: [-0.55, 1, 0.38] },
  golden: { sun: '#ffbf7a', si: 3.6, sky: '#ffd9c0', gnd: '#8a6a7a', hi: 0.85, env: 0.42, dir: [0.95, 0.85, 0.3] },
  lamp: {
    sun: '#ffdca8',
    si: 1.7,
    sky: '#6f86d6',
    gnd: '#2a2440',
    hi: 0.8,
    env: 0.2,
    dir: [-0.3, 1, -0.45],
    night: true,
  },
};
export class View {
  async init(cv) {
    this.cv = cv;
    const r = (this.r = new THREE.WebGPURenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' }));
    await r.init();
    this.gpu = !!r.backend.isWebGPUBackend;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 0.94;
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(30, 1, 20, 520);
    this.small = Math.min(innerWidth, innerHeight) < 600;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    this.dprs = [dpr, ...[1.4, 1, 0.75].filter(v => v < dpr)];
    this.quality = new Quality(this.dprs.length);
    // a little studio of soft boxes, for reflections on the toys
    const st = new THREE.Scene();
    st.background = new THREE.Color('#8f98a8');
    const box = (c, i, w, h, d, x, y, z) => {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i) }),
      );
      m.position.set(x, y, z);
      st.add(m);
    };
    box('#ffffff', 9, 8, 0.3, 5, -3, 9, 0);
    box('#cfe2ff', 4, 0.3, 6, 9, 10, 4, 0);
    box('#ffe2c0', 4, 9, 5, 0.3, 0, 4, -10);
    box('#6a5a4a', 1, 30, 0.3, 30, 0, -6, 0);
    try {
      const p = new THREE.PMREMGenerator(r);
      this.scene.environment = p.fromScene(st, 0.03).texture;
    } catch (e) {
      console.warn('no reflections', e);
    }
    this.sun = new THREE.DirectionalLight('#fff', 3);
    this.sun.castShadow = true;
    const s = this.sun.shadow;
    s.mapSize.set(this.small ? 1536 : 2048, this.small ? 1536 : 2048);
    s.bias = -0.0006;
    s.normalBias = 0.06;
    s.radius = 2.5;
    this.hemi = new THREE.HemisphereLight('#fff', '#888', 1);
    this.scene.add(this.sun, this.sun.target, this.hemi);
    this.uSway = uniform(0);
    this.focus = new THREE.Vector3();
    this.effectA = 0;
    this.shake = 0;
    this.spots = [];
    this.resize();
  }
  resize() {
    const w = this.cv.clientWidth || innerWidth,
      h = this.cv.clientHeight || innerHeight;
    if (!this.quality) return; // still starting up, and init() ends with a resize
    this.r.setPixelRatio(this.dprs[this.quality.level]);
    this.r.setSize(w, h, false);
    this.cam.aspect = w / h;
    this.cam.updateProjectionMatrix();
    this.w = w;
    this.h = h;
  }
  clear() {
    if (!this.set) return;
    this.scene.remove(this.set);
    this.set.traverse(o => {
      if (o.isInstancedMesh) o.dispose();
      if (o.geometry) o.geometry.dispose();
      if (o.material) for (const m of [].concat(o.material)) m.dispose();
    });
    for (const t of this.tex) t.dispose();
    this.set = null;
  }
  mkTex(cv, sx, sy) {
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    if (sx) t.repeat.set(sx, sy || sx);
    this.tex.push(t);
    return t;
  }
  add(o, cast, recv = true) {
    o.castShadow = !!cast;
    o.receiveShadow = recv;
    o.frustumCulled = false;
    this.set.add(o);
    return o;
  }
  load(race, look) {
    this.clear();
    this.quality.settle();
    this.tex = [];
    this.gh = null;
    this.set = new THREE.Group();
    this.scene.add(this.set);
    const T = race.track,
      W = T.cfg,
      R = rng('set' + T.seed + W.id);
    this.race = race;
    this.T = T;
    this.W = W;
    const L = LIGHTS[look.light || 'day'];
    this.L = L;
    this.sun.color.set(L.sun);
    this.sun.intensity = L.si;
    this.hemi.color.set(L.sky);
    this.hemi.groundColor.set(L.gnd);
    this.hemi.intensity = L.hi;
    this.scene.environmentIntensity = L.env;
    this.dir = new THREE.Vector3(...L.dir).normalize();
    this.toy = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.04 });
    this.matte = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.8 });
    this.paint = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.22, metalness: 0.1 });

    const zones = W.rooms ? [...new Set(T.zw)] : [W];
    // The order matters: each step draws from the same random numbers, and see-through things are drawn in this order.
    buildSurface(this, T, W, R);
    furnish(this, T, W, R);
    if (W.rooms) signs(this, T);
    basins(this, T, W);
    buildFloor(this, T, W, R);
    buildRoad(this, T, R);
    startLine(this, T);
    patches(this, T, W);
    structures(this, T, W, R);
    buildMarkers(this, T, R);
    buildLitter(this, T, W, R, zones);
    buildProps(this, race, R);
    buildMovers(this, T, W);
    buildCars(this, race, zones);
    buildSkids(this, race, W);
    buildParticles(this);
    buildShells(this);
    buildTricks(this, race, zones);
    this.focus.set(race.cars[0].x, 0, race.cars[0].z);
    this.lead = new THREE.Vector3();
  }
  lerpAt(i, off) {
    const a = this.T.at(Math.floor(i), off),
      b = this.T.at(Math.floor(i) + 1, off),
      f = i % 1;
    return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, a: a.a };
  }
  inst(g, n, mat, cast) {
    const m = new THREE.InstancedMesh(g, mat, Math.max(1, n));
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.count = n;
    return this.add(m, cast, mat !== this.matte);
  }
  bound(m, L) {
    let x = 0,
      z = 0;
    for (const p of L) {
      x += p.x / L.length;
      z += p.z / L.length;
    }
    let r = 0;
    for (const p of L) r = Math.max(r, Math.hypot(p.x - x, p.z - z));
    m.boundingSphere = new THREE.Sphere(new THREE.Vector3(x, 2, z), r + 26);
    m.frustumCulled = true;
  }
  put(m, i, x, y, z, a = 0, s = 1, sx) {
    E.set(0, -a, 0);
    Q.setFromEuler(E);
    M.compose(V1.set(x, y, z), Q, S1.set(sx || s, s, s));
    m.setMatrixAt(i, M);
  }
  event(e) {
    showEvent(this, e);
  }

  // cfg: {targets, shared, squeeze}
  frame(dt, cfg) {
    const race = this.race;
    if (!this.set) return;
    if (this.quality.frame(dt)) this.resize(); // drop resolution if the device can't hold the frame rate
    showTrick(this, race, dt);
    moveCars(this, race, dt);
    moveMarkers(this, race, dt);
    moveProps(this, race, dt);
    moveMovers(this, race, dt);
    moveFlaps(this, race, dt);
    moveShells(this, race);
    moveParticles(this, dt);
    sendSkids(this);
    this.moveCamera(dt, cfg);
    this.r.render(this.scene, this.cam);
  }
  // High and tipped back, so the clutter has height.
  moveCamera(dt, cfg) {
    const race = this.race,
      sway = race.sway || 0;
    const tg = cfg.targets.filter(Boolean);
    let x = 0,
      z = 0,
      w = 0,
      vx = 0,
      vz = 0;
    tg.forEach((c, i) => {
      const q = i ? 0.5 / (tg.length - 1) : 1;
      x += c.x * q;
      z += c.z * q;
      w += q;
    });
    if (w) {
      x /= w;
      z /= w;
      vx = tg[0].vx;
      vz = tg[0].vz;
      if (tg[0].state !== 'run') vx = vz = 0;
    }
    const la = cfg.shared ? 0.12 : 0.34,
      e = 1 - Math.exp(-dt * 2.6);
    this.lead.x += (vx * la - this.lead.x) * e;
    this.lead.z += (vz * la * 1.05 - this.lead.z) * e;
    const f = 1 - Math.exp(-dt * (cfg.shared ? 5 : 11));
    this.focus.x += (x - this.focus.x) * f;
    this.focus.z += (z - this.focus.z) * f;
    const asp = this.w / this.h,
      across = cfg.shared ? (race.cars.length > 4 ? 62 : 56) - 24 * (cfg.squeeze || 0) : asp < 1 ? 56 : 62,
      half = Math.tan((15 * PI) / 180),
      D = Math.min(across / 2 / half / Math.min(1, asp), 230),
      tip = 0.5;
    const tx = this.focus.x + this.lead.x,
      tz = this.focus.z + this.lead.z;
    this.shake = Math.max(0, this.shake - dt * 2.6);
    const sk = this.calm ? 0 : this.shake * this.shake * 0.8;
    const jx = (Math.random() - 0.5) * sk,
      jz = (Math.random() - 0.5) * sk;
    // Pool only: lean the camera so the whole table appears to tip
    this.uSway.value = sway;
    const ang = race.effect?.kind === 'tip' ? sway * (this.calm ? 0.05 : 0.2) : 0;
    if (race.effect) this.tv = [race.effect.x, race.effect.z];
    V1.set(0, D * Math.cos(tip), D * Math.sin(tip));
    V2.set(0, 1, 0);
    if (ang > 0.001) {
      S1.set(-this.tv[1], 0, this.tv[0]);
      V1.applyAxisAngle(S1, ang);
      V2.applyAxisAngle(S1, ang * 1.2);
    }
    this.cam.up.set(V2.x, 1, 0).normalize();
    this.cam.position.set(tx + V1.x + jx, V1.y, tz + V1.z + jz);
    this.cam.lookAt(tx + jx, 0, tz + jz);
    this.cam.updateMatrixWorld();
    const ext = Math.min(100, D * half * Math.max(1, asp) * 1.25 + 6),
      sc = this.sun.shadow.camera;
    if (Math.abs(sc.right - ext) > 1) {
      sc.left = sc.bottom = -ext;
      sc.right = sc.top = ext;
      sc.near = 10;
      sc.far = 420;
      sc.updateProjectionMatrix();
    }
    const sn = ext / 512;
    this.sun.target.position.set(Math.round(tx / sn) * sn, 0, Math.round(tz / sn) * sn);
    this.sun.position.copy(this.sun.target.position).addScaledVector(this.dir, 180);
    this.sun.target.updateMatrixWorld();
  }
  ghostCar(W, color) {
    const kit = new Kit();
    MODELS[W.vehicle](kit, color, '#ffffff');
    this.gh = this.add(
      new THREE.Mesh(
        kit.done(),
        new THREE.MeshBasicMaterial({ color: '#cfefff', transparent: true, opacity: 0.38, depthWrite: false }),
      ),
      false,
      false,
    );
    this.gh.visible = false;
  }
  ghostAt(x, z, a, on) {
    if (!this.gh) return;
    this.gh.visible = on && x != null;
    this.gh.position.set(x || 0, 0.05, z || 0);
    this.gh.rotation.y = -a || 0;
  }
  onScreen(c, m = 1) {
    V1.set(c.x, 1, c.z).project(this.cam);
    return Math.abs(V1.x) < m && Math.abs(V1.y) < m;
  }
  screen(c) {
    V1.set(c.x, 3, c.z).project(this.cam);
    return [((V1.x + 1) / 2) * this.w, ((1 - V1.y) / 2) * this.h];
  }
}
