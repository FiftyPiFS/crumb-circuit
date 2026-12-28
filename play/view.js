// Everything you see: builds a 3D set from a generated track and draws the race on WebGPU.
import * as THREE from 'three/webgpu';
import {
  uv,
  float,
  vec2,
  vec3,
  positionWorld,
  time,
  sin,
  cos,
  abs,
  max,
  normalView,
  length,
  step,
  mix,
  uniform,
  smoothstep,
} from 'three/tsl';
import { DECOR } from './decor.js';
import { WORLDS, MODELS, TRICK_PROPS, Kit, roundRect, canvas } from './worlds.js';
const { clamp, rng } = TrackGen;
const PI = Math.PI,
  TAU = PI * 2;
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
const M = new THREE.Matrix4(),
  Q = new THREE.Quaternion(),
  E = new THREE.Euler(),
  V1 = new THREE.Vector3(),
  V2 = new THREE.Vector3(),
  S1 = new THREE.Vector3(),
  COL = new THREE.Color();

const i2 = R => R() < 0.5;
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
    this.dprs = [Math.min(devicePixelRatio || 1, 2), Math.min(devicePixelRatio || 1, 1.4), 1, 0.75];
    this.q = 0;
    this.slow = 0;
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
    this.r.setPixelRatio(this.dprs[this.q]);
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
    this.tex = [];
    this.gh = null;
    const set = (this.set = new THREE.Group());
    this.scene.add(set);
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

    const rooms = !!W.rooms,
      zones = rooms ? [...new Set(T.zw)] : [W];
    // --- the surface, with real holes cut through it ---
    const t = T.table,
      ex = W.kind === 'wall' ? 6 : 0;
    const box = (p, g = 0) => {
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
    const round = p => {
      const o = [];
      for (let i = 0; i < 28; i++)
        o.push([p.x - t.x + Math.cos((i / 28) * TAU) * p.r, p.z - t.z + Math.sin((i / 28) * TAU) * p.r]);
      return o;
    };
    const cutouts = [
      ...T.pits.filter(p => !p.chasm && !T.wet(p.x, p.z)).map(p => [p, p.round ? round(p) : box(p)]),
      ...T.waters.map(p => [p, box(p)]),
    ];
    const geos = pieces.map(P => {
      const sh = path(P, THREE.Shape);
      for (const [p, H] of cutouts) if (inside(P, p.x - t.x, p.z - t.z)) sh.holes.push(path(H));
      const g = new THREE.ExtrudeGeometry(sh, { depth: 3.5, bevelEnabled: false, curveSegments: 14 });
      g.rotateX(PI / 2);
      g.translate(t.x, 0, t.z);
      return g;
    });
    const S = 1024,
      looks = {},
      sides = {};
    this.gmaps = [];
    const surface = W => {
      const gt = this.mkTex(
          canvas(S, S, g => W.ground(g, S, R)),
          1 / W.tile,
        ),
        top = new THREE.MeshStandardNodeMaterial({ map: gt, roughness: W.rough });
      gt.w = W;
      this.gmaps.push(gt);
      if (W.water) {
        top.map = null;
        top.colorNode = this.waterNode();
      } else if (W.rough > 0.8) {
        top.bumpMap = gt;
        top.bumpScale = W.id === 'pool' ? 0.6 : 2.2;
      }
      return top;
    };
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
      looks[k] ||= surface(Z);
      const side = (sides[Z.id] ||= new THREE.MeshStandardMaterial({
        color: Z.water ? '#ffffff' : Z.side,
        roughness: 0.7,
      }));
      this.add(new THREE.Mesh(g, [looks[k], side]), W.kind === 'table' || W.piece);
    });
    this.furnish(T, W, R);
    if (rooms) this.signs(T);
    this.basins(T, W, box, path);
    const ft = this.mkTex(
      canvas(512, 512, g => W.floor(g, 512, R)),
      17,
    );
    const fl = this.add(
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
      fl.material.colorNode = this.waterNode();
    }
    if (W.lava) {
      fl.material.emissive.set('#ff5a14');
      fl.material.emissiveMap = ft;
      fl.material.emissiveIntensity = 0.8;
    }
    fl.rotation.x = -PI / 2;
    fl.position.set(t.x, W.wetPit ? -1.6 : W.lava ? -4 : -62, t.z);
    this.scene.background = new THREE.Color(W.side).multiplyScalar(L.night ? 0.12 : 0.4);

    // --- the course itself ---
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
        (roads[W.id] ||= this.mkTex(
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
      const road = this.add(new THREE.Mesh(rg, rm));
      road.renderOrder = 1;
      road.frustumCulled = true;
    }
    this.startLine(T);
    this.patches(T, W);
    this.structures(T, W, R);

    // --- edge markers you can plough through ---
    const spots = [];
    for (const s of [-1, 1]) {
      let lx = 1e9,
        lz = 1e9;
      for (let i = 0; i < n; i += 0.5) {
        const Z = T.zw[Math.floor(i)],
          g = Z.edge.gap,
          p = this.lerpAt(i, (s * T.W) / 2);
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
    this.spots = spots;
    this.edges = [];
    for (let i = 0, e; i < spots.length; i = e) {
      const Z = spots[i].Z;
      e = i;
      while (e < spots.length && e < i + 64 && spots[e].Z === Z) e++;
      const eg = edgeOf(Z),
        L = spots.slice(i, e),
        m = this.inst(eg, L.length, this.toy, true);
      L.forEach((p, j) => {
        p.m = m;
        p.j = j;
        m.setColorAt(j, COL.set(R.pick(Z.edge.tint)));
        this.put(m, j, p.x, 0, p.z, p.a);
      });
      this.bound(m, L);
      this.edges.push(m);
    }
    // scattered crumbs, shavings, grass
    for (const Z of zones) {
      const lk = new Kit();
      Z.litter.build(lk);
      const lm = this.inst(lk.done(), Z.litter.n, this.matte);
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
        this.put(lm, k++, x, 0, z, R() * TAU, R.range(0.7, 1.5));
      }
      lm.count = k;
    }

    // --- household clutter: one instanced mesh per kind ---
    const groups = {};
    T.props.forEach(p => (groups[p.w.id + p.name + p.v] ||= []).push(p));
    this.loose = [];
    const tile = p => Math.floor((p.x - t.x + 900) / 120) * 100 + Math.floor((p.z - t.z + 900) / 120);
    for (const all of Object.values(groups)) {
      const kit = new Kit();
      all[0].w.build[all[0].name](kit, R, all[0].v);
      const pg = kit.done(),
        byTile = {};
      for (const p of all) (byTile[tile(p)] ||= []).push(p);
      for (const list of Object.values(byTile)) {
        const m = this.inst(pg, list.length, this.toy, true);
        this.bound(m, list);
        list.forEach((p, i) => {
          this.put(m, i, p.x, 0, p.z, p.a, p.s);
          if (p.loose != null)
            this.loose.push({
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
    this.movers = T.movers.map(m => {
      const kit = new Kit();
      (m.w0 || W).mover.build(kit);
      const o = this.add(new THREE.Mesh(kit.done(), this.toy), true);
      o.position.set(m.x, 0, m.z);
      return o;
    });

    // --- cars ---
    this.cars = race.cars.map(c => {
      const g = new THREE.Group(),
        ms = {};
      set.add(g);
      for (const id of new Set(zones.map(z => z.vehicle))) {
        const kit = new Kit();
        MODELS[id](kit, c.color, c.helmet || '#ffffff');
        const m = (ms[id] = new THREE.Mesh(kit.done(), this.paint));
        m.castShadow = m.receiveShadow = true;
        m.frustumCulled = false;
        g.add(m);
      }
      if (L.night) {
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
    const sg = new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2);
    this.skN = race.cars.length > 4 ? 1200 : 700;
    this.skI = 0;
    this.skid = this.inst(
      sg,
      this.skN,
      new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: W.id === 'bath' ? 0.3 : 0.34,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
      }),
    );
    this.skid.renderOrder = 2;
    for (let i = 0; i < this.skN; i++) {
      this.skid.setColorAt(i, COL.set(W.skid));
      this.put(this.skid, i, 0, -300, 0, 0, 0.001);
    }
    this.pN = 260;
    this.pI = 0;
    this.parts = Array.from({ length: this.pN }, () => ({ t: 0 }));
    this.pm = this.inst(
      new THREE.IcosahedronGeometry(0.5, 1),
      this.pN,
      new THREE.MeshStandardMaterial({ roughness: 0.8 }),
    );
    for (let i = 0; i < this.pN; i++) {
      this.pm.setColorAt(i, COL.set('#fff'));
      this.put(this.pm, i, 0, -300, 0, 0, 0.001);
    }
    this.sh = Array.from({ length: 6 }, () => {
      const m = this.add(
        new THREE.Mesh(
          new THREE.SphereGeometry(0.5, 12, 10),
          new THREE.MeshStandardMaterial({ color: '#ff7a1a', roughness: 0.3 }),
        ),
        true,
      );
      m.visible = false;
      return m;
    });
    // the trick's set piece waits far below the table, so its shaders are ready before it is needed
    this.bigs = {};
    this.discs = {};
    this.bubs = [];
    for (const kind of new Set(zones.map(z => z.trick.kind))) {
      if (TRICK_PROPS[kind]) {
        const a = new Kit(),
          b = new Kit();
        TRICK_PROPS[kind](a, b);
        const big = (this.bigs[kind] = new THREE.Group()),
          mat =
            kind === 'wave'
              ? new THREE.MeshStandardNodeMaterial({
                  vertexColors: true,
                  roughness: 0.12,
                  transparent: true,
                  opacity: 0.9,
                })
              : this.toy;
        for (const k of [a, b])
          if (k.P.length) {
            const m = new THREE.Mesh(k.done(), mat);
            m.castShadow = true;
            m.frustumCulled = false;
            big.add(m);
          }
        big.position.y = -500;
        set.add(big);
      }
      if (kind === 'bog' || kind === 'soak') {
        this.discs[kind] = [];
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
          const d = this.add(new THREE.Mesh(new THREE.CircleGeometry(4.4, 36).rotateX(-PI / 2), m));
          d.position.y = -500;
          d.renderOrder = 2;
          this.discs[kind].push(d);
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
        this.bubs = race.cars.map(() => {
          const b = this.add(new THREE.Mesh(g, m), false, false);
          b.position.y = -500;
          b.renderOrder = 6;
          return b;
        });
      }
    }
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

  // the furniture round the edge, the markings on top, and the ground outside
  furnish(T, W, R) {
    const flat = new Kit(),
      solid = new Kit(),
      glass = new Kit(),
      moving = [],
      tint = (color, x, z, w, d, opacity) => {
        const m = this.add(
          new THREE.Mesh(
            new THREE.PlaneGeometry(w, d).rotateX(-PI / 2),
            new THREE.MeshStandardMaterial({ color, transparent: true, opacity, depthWrite: false, roughness: 1 }),
          ),
        );
        m.position.set(x, 0.012, z);
      };
    DECOR[W.id]({ flat, solid, glass, moving, tint, T, plan: T.plan, R });
    if (flat.P.length) this.add(new THREE.Mesh(flat.done(), this.matte));
    this.add(new THREE.Mesh(solid.done(), this.toy), true);
    if (glass.P.length) {
      const m = this.add(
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
    this.flaps = moving.map(d => {
      const k = new Kit();
      k.b('#ffb84a', 0.3, 10.6, d.w, 0, -5.3, 0);
      k.b('#fff3dc', 0.36, 5, d.w * 0.5, 0, -5, 0);
      const pivot = new THREE.Group(),
        m = new THREE.Mesh(k.done(), this.toy);
      m.castShadow = true;
      pivot.add(m);
      this.set.add(pivot);
      pivot.position.set(d.x, 11.4, d.z);
      pivot.rotation.y = -d.a;
      return { ...d, m, swing: 0 };
    });
    if (['sand', 'garden', 'pond', 'house'].includes(W.id)) {
      const lawn = WORLDS.find(w => w.id === 'garden'),
        sh = roundRect(900, 900, 1);
      sh.holes.push(roundRect(T.plan.hx + 4, T.plan.hz + 4, 1, THREE.Path));
      const m = this.add(
        new THREE.Mesh(
          new THREE.ShapeGeometry(sh).rotateX(-PI / 2),
          new THREE.MeshStandardMaterial({
            map: this.mkTex(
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
  waterNode(murk) {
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
    ).add(abs(this.uSway).mul(w).mul(0.4));
  }
  // sunken sinks: steel rim and walls, with water just below the worktop
  basins(T, W, box, path) {
    if (!T.waters.length) return;
    const pond = W.id === 'pond',
      steel = new THREE.MeshStandardMaterial(
        pond ? { color: '#a39b8e', roughness: 0.85 } : { color: '#cdd4dd', metalness: 0.85, roughness: 0.24 },
      ),
      water = new THREE.MeshStandardNodeMaterial({ roughness: 0.42 });
    water.colorNode = this.waterNode(pond);
    for (const p of T.waters) {
      const ring = path(box(p, pond ? 2.6 : 1.5), THREE.Shape);
      ring.holes.push(path(box(p, -0.15)));
      const g = new THREE.ExtrudeGeometry(ring, {
        depth: 5,
        bevelEnabled: true,
        bevelSize: 0.12,
        bevelThickness: 0.12,
        bevelSegments: 2,
      });
      g.rotateX(PI / 2);
      g.translate(T.table.x, 0.02, T.table.z);
      this.add(new THREE.Mesh(g, steel), true);
      const sh = path(box(p, 0.1), THREE.Shape);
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
      this.add(new THREE.Mesh(w, water));
    }
  }
  startLine(T) {
    const c = canvas(256, 64, g => {
      for (let i = 0; i < 16; i++)
        for (let j = 0; j < 4; j++) {
          g.fillStyle = (i + j) % 2 ? '#ffffff' : '#17171c';
          g.fillRect(i * 16, j * 16, 16, 16);
        }
    });
    const g = new THREE.PlaneGeometry(T.W, T.W / 4).rotateX(-PI / 2).rotateY(PI / 2),
      p = T.at(0),
      m = this.add(
        new THREE.Mesh(
          g,
          new THREE.MeshStandardMaterial({
            map: this.mkTex(c),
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
    const b = this.add(new THREE.Mesh(k.done(), this.toy), true);
    b.position.set(p.x, 0, p.z);
    b.rotation.y = -p.a;
  }
  patches(T, W) {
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
      const m = this.add(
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
        const d = this.add(new THREE.Mesh(new THREE.SphereGeometry(p.r * 0.16, 14, 8), m.material));
        d.scale.y = 0.25;
        const a = R() * TAU;
        d.position.set(p.x + Math.cos(a) * p.r * 1.35, 0.05, p.z + Math.sin(a) * p.r * 1.35);
      }
    }
  }
  structures(T, W, R) {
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
      const m = this.add(new THREE.Mesh(k.done(), this.toy), true);
      m.position.set(r.x, 0, r.z);
      m.rotation.y = -r.a;
    }
    for (const p of T.planks) {
      const W = p.w || this.W,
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
      const m = this.add(new THREE.Mesh(k.done(), this.toy), true);
      m.position.set(p.x, 0, p.z);
      m.rotation.y = -p.a;
    }
    for (const p of T.pits)
      if (p.round && !p.pocket) {
        const W = p.w || this.W,
          m = this.add(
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
          this.add(new THREE.Mesh(k.done(), this.toy)).position.set(p.x, 0, p.z);
          this.swirl(p);
        }
      }
  }
  // the room's name on the floor, just inside each doorway
  signs(T) {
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
      const m = this.add(
        new THREE.Mesh(
          new THREE.PlaneGeometry(17, 4.25).rotateX(-PI / 2),
          new THREE.MeshStandardMaterial({
            map: this.mkTex(c),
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
  swirl(p) {
    const u = uv().sub(0.5),
      r = length(u).mul(2),
      m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, color: '#e8fdff' });
    const g = new THREE.CircleGeometry(p.r + 6, 40).rotateX(-PI / 2);
    const ang = positionWorld.z.sub(p.z).atan(positionWorld.x.sub(p.x));
    m.opacityNode = smoothstep(0.2, 0.9, sin(ang.mul(3).add(r.mul(11)).sub(time.mul(5))))
      .mul(float(1).sub(r))
      .mul(step(p.r / (p.r + 6), r))
      .mul(0.75);
    const s = this.add(new THREE.Mesh(g, m));
    s.position.set(p.x, 0.06, p.z);
    s.renderOrder = 2;
  }

  puff(x, y, z, n, color, sp = 6, size = 0.8, life = 0.6, up = 5) {
    for (let i = 0; i < n; i++) {
      const k = (this.pI = (this.pI + 1) % this.pN),
        p = this.parts[k],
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
      this.pm.setColorAt(k, COL.set(Array.isArray(color) ? color[i % color.length] : color));
    }
    this.pcol = true;
  }
  fling(x, y, z, vx, vy, vz, color, size, life, g = 8) {
    const k = (this.pI = (this.pI + 1) % this.pN);
    Object.assign(this.parts[k], { x, y, z, vx, vy, vz, t: life, life, size, g });
    this.pm.setColorAt(k, COL.set(color));
    this.pcol = true;
  }
  trick(race, dt) {
    const q = race.effect,
      s = race.sway || 0,
      b = q && this.bigs[q.kind];
    if (!q) {
      for (const k in this.bigs) this.bigs[k].position.y = -500;
      for (const d of [...Object.values(this.discs).flat(), ...this.bubs]) d.position.y = -500;
      return;
    }
    const o = race.cars[q.k],
      R = Math.random,
      fx = this.focus.x,
      fz = this.focus.z,
      n = dt * 60;
    if (q.kind === 'slide')
      for (const g of this.gmaps)
        if (g.w.trick.kind === 'slide') {
          g.offset.x -= (q.x * 18 * s * dt) / g.w.tile;
          g.offset.y -= (q.z * 18 * s * dt) / g.w.tile;
        }
    if (q.kind === 'gust') {
      const gx = fx + this.lead.x * 0.6,
        gz = fz + this.lead.z * 0.6,
        gd = Math.min(17, 17 * Math.max(0.75, this.w / this.h));
      b.position.set(gx - q.x * gd, 0, gz - q.z * gd);
      b.rotation.y = -Math.atan2(q.z, q.x);
      const e = Math.min(1, q.t * 6, (q.dur - q.t) * 6);
      b.scale.setScalar(Math.max(0.01, e * 0.72));
      b.children[1].position.set(1.2, 9, 0);
      b.children[1].rotation.x += dt * 34;
      for (let i = 0; i < 2 * n; i++) {
        const w = (R() - 0.5) * 46,
          d = -20 + R() * 34;
        this.fling(
          gx + q.x * d - q.z * w,
          1 + R() * 5,
          gz + q.z * d + q.x * w,
          q.x * 62,
          1,
          q.z * 62,
          i % 3 ? '#ffffff' : '#cfe9fb',
          0.3 + R() * 0.5,
          0.55,
          2,
        );
      }
    } else if (q.kind === 'wave') {
      const f = q.t * 62 - 45;
      b.position.set(q.ox + q.x * f, -3.6 + 3.5 * s, q.oz + q.z * f);
      b.rotation.y = -Math.atan2(q.z, q.x);
      for (let i = 0; i < 3 * n; i++) {
        const w = (R() - 0.5) * 90;
        this.fling(
          b.position.x + q.x * 3 - q.z * w,
          3,
          b.position.z + q.z * 3 + q.x * w,
          q.x * 45,
          5 + R() * 6,
          q.z * 45,
          '#ffffff',
          0.5 + R() * 0.6,
          0.45,
          26,
        );
      }
    } else if (q.kind === 'bubble')
      race.cars.forEach((c, i) => {
        const d = this.bubs[i];
        if (c.k === q.k || c.state !== 'run') {
          d.position.y = -500;
          return;
        }
        d.position.set(c.x, c.y + 1.2 + 2.4 * s, c.z);
        d.scale.setScalar(Math.max(0.01, s * (1 + Math.sin(q.t * 9 + i) * 0.04)));
        if (R() < 0.25 * n)
          this.fling(
            c.x + (R() - 0.5) * 8,
            1,
            c.z + (R() - 0.5) * 8,
            0,
            5 + R() * 5,
            0,
            '#e8faff',
            0.3 + R() * 0.7,
            0.8,
            0,
          );
      });
    else if (q.kind === 'ripple') {
      const T = this.T,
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
        this.shake = 0.9;
        this.puff(p.x, 0.5, p.z, 40, ['#ffffff', '#a8e6d5'], 16, 1, 0.8, 20);
      }
      if (u >= 1 && q.t < 1.4) {
        const r = (q.t - 0.3) * 46;
        for (let i = 0; i < 6 * n; i++) {
          const a = R() * TAU;
          this.fling(
            q.ox + Math.cos(a) * r,
            0.3,
            q.oz + Math.sin(a) * r,
            Math.cos(a) * 30,
            4 + R() * 5,
            Math.sin(a) * 30,
            i % 2 ? '#ffffff' : '#c8f0e0',
            0.6 + R() * 0.6,
            0.38,
            24,
          );
        }
      }
    } else if (q.kind === 'magnet') {
      b.position.set(o.x - Math.cos(o.a) * 4.6, o.y + 2.6 + Math.sin(q.t * 9) * 0.3, o.z - Math.sin(o.a) * 4.6);
      b.rotation.y = -o.a - PI / 2;
      b.scale.setScalar(Math.max(0.01, s * 0.72));
      if (R() < 0.5 * n) {
        const a = R() * TAU,
          r = 16;
        this.fling(
          o.x + Math.cos(a) * r,
          1.5,
          o.z + Math.sin(a) * r,
          -Math.cos(a) * 34,
          1,
          -Math.sin(a) * 34,
          i2(R) ? '#8fd8ff' : '#ffffff',
          0.4,
          0.42,
          2,
        );
      }
    } else if (q.kind === 'quake') {
      const side = o.lat > 0 ? 1 : -1,
        T = this.T,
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
    } else if (this.discs[q.kind])
      race.cars.forEach((c, i) => {
        const d = this.discs[q.kind][i];
        if (c.k === q.k || c.state !== 'run' || c.air) {
          d.position.y = -500;
          return;
        }
        d.position.set(c.x, 0.08, c.z);
        d.scale.setScalar(Math.max(0.01, s));
        if (q.kind === 'soak') {
          this.cars[i].wet = 0.5;
          this.cars[i].wetc = '#6fb4d6';
          for (let j = 0; j < 1.4 * n; j++)
            this.fling(
              c.x + (R() - 0.5) * 7 - 9,
              15 + R() * 3,
              c.z + (R() - 0.5) * 7 + 5,
              22,
              -26,
              -12,
              R() < 0.5 ? '#ffffff' : '#9adcf5',
              0.35 + R() * 0.4,
              0.5,
              20,
            );
        } else if (R() < 0.4 * n) this.puff(c.x, 0.2, c.z, 1, '#e2b56e', 5, 0.9, 0.5, 5);
      });
  }
  mark(car, i, x, z, w, color) {
    // lay a tyre mark segment
    const p = car.skid?.[i];
    if (p) {
      const dx = x - p[0],
        dz = z - p[1],
        l = Math.hypot(dx, dz);
      if (l < 0.7) return;
      if (l < 5) {
        const k = (this.skI = (this.skI + 1) % this.skN);
        E.set(0, -Math.atan2(dz, dx), 0);
        Q.setFromEuler(E);
        M.compose(V1.set((x + p[0]) / 2, 0.06, (z + p[1]) / 2), Q, S1.set(l + 0.15, 1, w));
        this.skid.setMatrixAt(k, M);
        this.skid.setColorAt(k, COL.set(color));
        this.skd = true;
      }
    }
    (car.skid ||= [])[i] = [x, z];
  }
  event(e) {
    const c = e.c,
      W = c?.zw || this.W,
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
      this.puff(c.x, 1, c.z, 5, dust, 9, 0.6, 0.4);
      if (c.human) this.shake = Math.min(1, this.shake + e.v / 60);
    } else if (e.type === 'land') {
      this.puff(c.x, 0.3, c.z, 9, dust, 11, 0.8, 0.5, 3);
      if (c.human) this.shake = Math.min(1, this.shake + 0.3);
    } else if (e.type === 'splash')
      this.puff(c.x, 0, c.z, 26, W.lava ? ['#ff7a1a', '#ffd23a', '#d42a08'] : ['#ffffff', '#a8e6f5'], 9, 0.9, 0.8, 20);
    else if (e.type === 'shore') {
      if (Math.hypot(c.vx, c.vz) > 12) this.puff(c.x, 0, c.z, 12, '#ffffff', 10, 0.7, 0.5, 11);
    } else if (e.type === 'pop') this.puff(c.x, 1, c.z, 16, [c.color, '#ffffff'], 12, 0.9, 0.5, 8);
    else if (e.type === 'boom') this.puff(e.x, 1.2, e.z, 16, ['#ff7a1a', '#ffd23a', '#ffffff'], 13, 0.9, 0.5, 9);
    else if (e.type === 'fire')
      this.puff(c.x + Math.cos(c.a) * 3.4, 1.8, c.z + Math.sin(c.a) * 3.4, 5, '#ffffff', 5, 0.7, 0.35, 3);
    else if (e.type === 'patch') this.puff(c.x, 0.3, c.z, 9, e.p.color, 9, 0.5, 0.5, 8);
    else if (e.type === 'pot') this.puff(e.o.x, 0, e.o.z, 12, ['#ffd23a', '#ffffff'], 8, 0.6, 0.7, 14);
    else if (e.type === 'finish' && c.human)
      this.puff(c.x, 3, c.z, 90, ['#e5342b', '#ffc21a', '#1f6fd6', '#27a349', '#ff6fa8'], 26, 0.7, 1.8, 24);
    else if (e.type === 'trick') {
      if (W.trick.kind === 'tip' || W.trick.kind === 'slide') this.shake = 1;
      this.puff(c.x, 0.5, c.z, 14, [c.color, '#fff'], 20, 0.7, 0.5, 3);
    } else if (e.type === 'stamp') {
      this.shake = 1;
      this.stomp = true;
      const big = this.bigs.quake;
      if (big) this.puff(big.position.x, 0.4, big.position.z, 26, dust, 24, 1.2, 0.6, 5);
    } else if (e.type === 'room') this.puff(c.x, 1.2, c.z, 18, ['#ffffff', c.color, '#ffd23a'], 10, 0.9, 0.5, 9);
    else if (e.type === 'spawn') this.puff(c.x, 1, c.z, 6, '#ffffff', 6, 0.5, 0.4);
  }

  // cfg: {targets, wide, shared}
  frame(dt, cfg) {
    const race = this.race,
      T = this.T;
    if (!this.set) return;
    this.quality(dt);
    this.trick(race, dt);
    race.cars.forEach((c, k) => {
      const W = c.zw,
        v = this.cars[k],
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
            this.mark(
              v,
              s > 0 ? 1 : 0,
              c.x - cs * 1.4 - sn * s * wide,
              c.z - sn * 1.4 + cs * s * wide,
              foam ? 0.7 : W.vehicle === 'tank' ? 0.8 : W.vehicle === 'truck' ? 0.75 : 0.42,
              v.wet > 0 ? v.wetc : foam ? '#ffffff' : W.skid,
            );
        else v.skid = null;
        if ((c.slip > 11 && Math.random() < dt * 34) || (sp > 14 && (foam || W.soft) && Math.random() < dt * 16))
          this.puff(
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
    // markers scatter when hit
    const sway = race.sway || 0,
      stomp = this.stomp;
    this.stomp = false;
    for (let i = 0; i < this.spots.length; i++) {
      const p = this.spots[i];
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
    for (const l of this.loose) {
      const B = l.m.boundingSphere,
        far = Math.hypot(l.o.x - B.center.x, l.o.z - B.center.z) + 8;
      if (far > B.radius && !l.o.gone) B.radius = far;
      const o = l.o;
      if (o.gone || (!o.vx && !o.vz && !o.fall)) {
        if (o.gone && !l.hid) {
          l.hid = 1;
          this.put(l.m, l.i, 0, -400, 0, 0, 0.001);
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
    T.movers.forEach((m, i) => {
      if (m.px == null) return;
      const o = this.movers[i];
      o.position.set(m.px, Math.abs(Math.sin(race.t * 7 + i)) * 0.18, m.pz);
      const a = Math.atan2(Math.cos(m.a) * m.dir, -Math.sin(m.a) * m.dir);
      let d = -a - o.rotation.y;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      o.rotation.y += d * Math.min(1, dt * 7);
      o.rotation.z = Math.sin(race.t * 9 + i) * 0.05;
    });
    // cat flaps swing as cars push through
    for (const f of this.flaps) {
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
    this.sh.forEach((m, i) => {
      const s = race.shells[i];
      m.visible = !!s;
      if (s) m.position.set(s.x, 1.7, s.z);
    });
    this.parts.forEach((p, i) => {
      if (p.t <= -1) return;
      p.t -= dt;
      if (p.t <= 0) {
        p.t = -1;
        this.put(this.pm, i, 0, -300, 0, 0, 0.001);
        return;
      }
      p.vy -= p.g * dt;
      p.x += p.vx * dt;
      p.y = Math.max(0.1, p.y + p.vy * dt);
      p.z += p.vz * dt;
      p.vx *= 1 - 2 * dt;
      p.vz *= 1 - 2 * dt;
      this.put(this.pm, i, p.x, p.y, p.z, i, p.size * Math.min(1, (p.t / p.life) * 1.6));
    });
    this.pm.instanceMatrix.needsUpdate = true;
    if (this.pcol) {
      this.pm.instanceColor.needsUpdate = true;
      this.pcol = false;
    }
    if (this.skd) {
      this.skid.instanceMatrix.needsUpdate = true;
      this.skid.instanceColor.needsUpdate = true;
      this.skd = false;
    }

    // --- camera: high and tipped back so the clutter has height ---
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
      view = cfg.wide
        ? 78
        : cfg.shared
          ? (race.cars.length > 4 ? 62 : 56) - 24 * (cfg.squeeze || 0)
          : asp < 1
            ? 56
            : 62,
      half = Math.tan((15 * PI) / 180),
      D = Math.min(view / 2 / half / Math.min(1, asp), 230),
      tip = 0.5;
    const tx = this.focus.x + this.lead.x,
      tz = this.focus.z + this.lead.z + (cfg.shiftZ || 0) * D * half;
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
    this.cam.up.copy(V2.set(V2.x, V2.y * 0.0 + 0.001, 0));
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
    this.r.render(this.scene, this.cam);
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
  // drop resolution if the device can't hold the frame rate
  quality(dt) {
    if (dt > 0.024 && dt < 0.2) this.slow++;
    else this.slow = Math.max(0, this.slow - 0.5);
    if (this.slow > 70 && this.q < this.dprs.length - 1) {
      this.slow = 0;
      this.q++;
      this.resize();
    }
  }
}
export { WORLDS, LIGHTS };
