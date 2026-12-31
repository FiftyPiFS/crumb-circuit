// Race rules, vehicle physics and computer drivers. No rendering in here either.
(() => {
  const { sd, clamp } = TrackGen;
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  const GRAV = 42;
  // How people's cars differ from the computer's: more grip, softer lock, and optional steering help.
  const HELP = { look: 0.5, point: 0.57, steer: 0.5, in: 7, out: 15, gripK: 1.25, gripAdd: 1.6, speed: 1 };

  // top speed, acceleration, turn rate, grip (low = slides), mass, collision radius, speed kept off the track
  const VEHICLES = {
    hatch: { name: 'Runabouts', top: 42, acc: 36, turn: 3.3, grip: 6.5, mass: 1, r: 1.7, off: 0.72 },
    gt: { name: 'Sports cars', top: 50, acc: 38, turn: 3.2, grip: 5.6, mass: 1.1, r: 1.7, off: 0.62 },
    formula: { name: 'Racing cars', top: 56, acc: 46, turn: 3.7, grip: 8.5, mass: 0.8, r: 1.7, off: 0.5 },
    boat: { name: 'Speedboats', top: 43, acc: 26, turn: 3.1, grip: 2.7, mass: 1, r: 1.8, off: 0.85 },
    buggy: { name: 'Dune buggies', top: 44, acc: 34, turn: 3.6, grip: 4.2, mass: 0.8, r: 1.7, off: 0.8 },
    truck: { name: 'Big wheels', top: 40, acc: 32, turn: 3.2, grip: 5.4, mass: 1.6, r: 2, off: 0.92 },
    rod: { name: 'Hot rods', top: 53, acc: 50, turn: 3.1, grip: 3.9, mass: 1.2, r: 1.8, off: 0.65 },
    hover: { name: 'Hovercraft', top: 46, acc: 31, turn: 3.4, grip: 3.6, mass: 0.9, r: 1.9, off: 0.9 },
    tank: { name: 'Tanks', top: 31, acc: 40, turn: 3, grip: 11, mass: 2.4, r: 2.1, off: 0.9, pivot: 1, gun: 1 },
  };

  class Race {
    // drivers: [{skill, human}]. mode: race | duel | trial | show
    constructor(track, vehicle, drivers, { laps = 3, mode = 'race', band = 1 } = {}) {
      Object.assign(this, {
        track,
        V: VEHICLES[vehicle],
        laps,
        mode,
        band,
        t: 0,
        clock: 0,
        count: 3.2,
        shells: [],
        effect: null,
        events: [],
        done: false,
        finishers: 0,
      });
      const T = track;
      this.vmax = new Float32Array(T.n);
      for (let i = 0; i < T.n; i++) {
        const V = VEHICLES[T.cfg.rooms ? T.zw[i].vehicle : vehicle];
        this.vmax[i] = Math.min(V.top, (V.turn * Math.min(1, 0.5 + V.grip * 0.055)) / Math.max(1e-4, Math.abs(T.k[i])));
      }
      this.vehicle = vehicle;
      const brake = 46;
      for (let p = 0; p < 2; p++)
        for (let i = T.n - 1; i >= 0; i--) {
          const n = this.vmax[(i + 1) % T.n];
          this.vmax[i] = Math.min(this.vmax[i], Math.sqrt(n * n + 2 * brake * T.step));
        }
      this.loose = T.loose.map(o => ({ ...o, y: 0, vx: 0, vz: 0, vy: 0, w: 0, rx: 0, rz: 0 }));
      this.cars = drivers.map((d, k) => {
        const c = {
          k,
          skill: 0.7,
          ...d,
          x: 0,
          z: 0,
          y: 0,
          a: 0,
          vx: 0,
          vz: 0,
          vy: 0,
          w: 0,
          i: 0,
          dist: 0,
          lat: 0,
          state: 'run',
          timer: 0,
          safe: 0,
          spin: 0,
          ghost: 0,
          cool: 1,
          lane: drivers.length > 4 ? ((k % 4) - 1.5) * 1.7 : (k % 2 ? 1 : -1) * 1.6,
          stuck: 0,
          off: 0,
          charge: 0.25,
          air: false,
          time: 0,
          lap: 0,
          lapStart: 0,
          best: 0,
          slip: 0,
        };
        const row = mode === 'duel' ? Math.floor(k / 4) * 3 : Math.floor(k / 2) * 4;
        this.place(c, -5 - row, this.slot(k, drivers.length));
        c.dist = (-5 - row) * T.step;
        return c;
      });
    }
    slot(k, n) {
      return n === 1
        ? 0
        : this.mode === 'duel'
          ? ((k % 4) - (Math.min(4, n - (k - (k % 4))) - 1) / 2) * 3.8
          : (k % 2 ? 1 : -1) * this.track.W * 0.22;
    }
    // In the whole-house course each doorway swaps your vehicle for that room's own.
    dress(c) {
      const w = this.track.zw[c.i];
      if (c.zw === w) return;
      const was = c.V;
      c.zw = w;
      c.V = VEHICLES[this.track.cfg.rooms ? w.vehicle : this.vehicle];
      if (was && this.track.cfg.rooms) this.emit('room', c, { w });
    }
    place(c, i, off, v = 0) {
      const p = this.track.at(i, off);
      Object.assign(c, {
        x: p.x,
        z: p.z,
        a: p.a,
        i: p.i,
        safe: p.i,
        y: 0,
        vy: 0,
        w: 0,
        vx: Math.cos(p.a) * v,
        vz: Math.sin(p.a) * v,
        state: 'run',
        air: false,
        stuck: 0,
        off: 0,
        spin: 0,
      });
      this.dress(c);
    }
    emit(type, c, data) {
      this.events.push({ type, c, ...data });
    }
    order() {
      return this.cars.slice().sort((a, b) => (a.time || 1e9) - (b.time || 1e9) || b.dist - a.dist);
    }
    kill(c, how) {
      if (c.state !== 'run') return;
      c.state = how;
      c.timer = how === 'pop' ? 0.55 : 0.95;
      this.emit(how, c);
    }
    respawn(c) {
      const T = this.track;
      let i = c.safe,
        g = 0;
      // caught by the same hazard three times running: set down on the far side of it instead
      const last = c.lastDeath,
        same = last != null && Math.min((c.safe - last + T.n) % T.n, (last - c.safe + T.n) % T.n) < 14;
      c.fails = same ? (c.fails || 0) + 1 : 1;
      c.lastDeath = c.safe;
      const on = c.human && c.fails >= 3;
      if (on) {
        c.fails = 0;
        i = (i + 1) % T.n;
        while (!T.unsafe[i] && g++ < 24) i = (i + 1) % T.n;
        g = 0;
      }
      while (T.unsafe[i] && g++ < T.n) i = (i + (on ? 1 : T.n - 1)) % T.n;
      let d = i - c.i;
      if (d > T.n / 2) d -= T.n;
      if (d < -T.n / 2) d += T.n;
      c.dist += d * T.step;
      this.place(c, i, 0, 0);
      c.ghost = 1.8;
      c.wait = c.human ? 0.35 : 0.1;
      c.st = 0;
      this.emit('spawn', c);
    }
    // Shared screen: everyone lines up again where the leader was.
    regroup(leader, grid = this.cars) {
      const T = this.track;
      let i = leader.safe,
        g = 0;
      while ((T.unsafe[i] || T.unsafe[(i + T.n - 3) % T.n]) && g++ < T.n) i = (i + T.n - 1) % T.n;
      let d = i - leader.i;
      if (d > T.n / 2) d -= T.n;
      if (d < -T.n / 2) d += T.n;
      const base = leader.dist + d * T.step;
      grid.forEach((c, k) => {
        const back = Math.floor(k / 4) * 3;
        this.place(c, i - back, this.slot(k, grid.length));
        c.dist = base - back * T.step;
        c.ghost = 0;
      });
      this.shells.length = 0;
      this.effect = null;
      this.count = 1.3;
    }
    drive(c, dt) {
      const T = this.track,
        V = c.V,
        sp = Math.hypot(c.vx, c.vz),
        look = Math.round((5 + sp * 0.2) / T.step);
      let lane = c.lane;
      for (const o of this.cars)
        if (o !== c && o.state === 'run') {
          const d = o.dist - c.dist;
          if (d > 0 && d < 9 && Math.abs(o.lat - c.lat) < 3) lane += (c.lat >= o.lat ? 1 : -1) * 3;
        }
      const j = (c.i + look) % T.n;
      if (T.unsafe[j] || T.unsafe[c.i]) lane *= 0.2;
      const p = T.at(j, clamp(T.line[j] + lane, -T.W / 2 + 2, T.W / 2 - 2));
      const e = wrap(Math.atan2(p.z - c.z, p.x - c.x) - c.a);
      const wobble = Math.sin(this.t * 1.7 + c.k * 2) * (1 - c.skill) * 0.5;
      const inp = { steer: clamp(e * 3.2 + wobble, -1, 1), gas: 1, brake: 0 };
      let lim = this.vmax[(c.i + 3) % T.n] * (0.86 + c.skill * 0.16);
      if (Math.abs(e) > 1) lim = Math.min(lim, V.top * 0.45);
      if (sp > lim * 1.04) {
        inp.gas = 0;
        inp.brake = sp > lim * 1.2 ? 1 : 0;
      }
      if (V.gun && c.cool <= 0)
        for (const o of this.cars)
          if (o !== c && o.state === 'run' && !o.ghost) {
            const dx = o.x - c.x,
              dz = o.z - c.z,
              d = Math.hypot(dx, dz);
            if (d < 26 && Math.abs(wrap(Math.atan2(dz, dx) - c.a)) < 0.13) inp.fire = Math.random() < c.skill * 0.05;
          }
      if (c.charge >= 1 && this.mode !== 'show') {
        const near = this.cars.some(o => o !== c && o.state === 'run' && Math.abs(o.dist - c.dist) < 34);
        if (near && Math.random() < dt * (0.25 + c.skill * 0.5)) inp.trick = 1;
      }
      return inp;
    }
    // The trick: each world's own way of upsetting everyone but the driver who set it off.
    playTrick(c, inp) {
      if (c.charge < 1 || this.effect) return;
      let a;
      {
        let k = 0;
        for (let j = 4; j < 22; j++) k += this.track.k[(c.i + j) % this.track.n];
        const s = inp.point != null ? wrap(inp.point - c.a) * 2 : inp.steer || 0,
          side = Math.abs(s) > 0.4 && c.human ? Math.sign(s) : -Math.sign(k) || 1;
        a = c.a + (side * Math.PI) / 2;
      }
      c.charge = 0;
      const p = c.zw.trick || { kind: 'tip', dur: 1.5 };
      this.effect = {
        x: Math.cos(a),
        z: Math.sin(a),
        t: 0,
        k: c.k,
        kind: p.kind,
        dur: p.dur,
        ox: c.x,
        oz: c.z,
        beat: 0,
      };
      this.emit('trick', c);
    }
    // How far through a passing wave a point is: 0 outside it, 1 on the crest.
    crest(x, z) {
      const q = this.effect;
      if (!q || q.kind !== 'wave') return 0;
      const d = (x - q.ox) * q.x + (z - q.oz) * q.z - (q.t * 62 - 45);
      return Math.abs(d) < 8 ? Math.cos(((d / 8) * Math.PI) / 2) ** 2 : 0;
    }
    // Drift, in units a second, that the current trick gives anything at this spot. sign: 1 pulls to a magnet, -1 pushes.
    field(x, z, sway, sign = 1) {
      const q = this.effect;
      if (!q || !sway) return [0, 0];
      if (q.kind === 'ripple') {
        const dx = x - q.ox,
          dz = z - q.oz,
          d = Math.hypot(dx, dz) || 1,
          e = Math.abs(d - Math.max(0, q.t - 0.3) * 46);
        if (q.t < 0.3 || e > 7) return [0, 0];
        const f = (50 * (1 - e / 7)) / d;
        return [dx * f, dz * f];
      }
      if (q.kind === 'magnet') {
        const o = this.cars[q.k],
          dx = o.x - x,
          dz = o.z - z,
          d = Math.hypot(dx, dz);
        if (d > 48 || d < 6) return [0, 0];
        const f = (15 * sway * sign) / d;
        return [dx * f, dz * f];
      }
      const f =
        q.kind === 'tip' || q.kind === 'slide'
          ? 18 * sway
          : q.kind === 'gust'
            ? 14 * sway
            : q.kind === 'wave'
              ? 52 * this.crest(x, z)
              : 0;
      return [q.x * f, q.z * f];
    }
    // Loose clutter: shunted by cars, rolls, bounces off fixtures, drops down holes.
    stepLoose(dt, sway) {
      const T = this.track,
        t = T.table;
      for (const o of this.loose) {
        if (o.gone) continue;
        if (o.fall) {
          o.vy -= GRAV * dt;
          o.y += o.vy * dt;
          o.x += o.vx * dt;
          o.z += o.vz * dt;
          if (o.y < -45) o.gone = 1;
          continue;
        }
        if (sway) {
          const f = this.field(o.x, o.z, sway),
            g = (o.roll ? 2.8 : 2.1) * dt;
          o.vx += f[0] * g;
          o.vz += f[1] * g;
        }
        if (this.stamp) {
          o.vy = 11;
          o.vx += (Math.random() - 0.5) * 14;
          o.vz += (Math.random() - 0.5) * 14;
          o.w = (Math.random() - 0.5) * 8;
        }
        if (o.vy || o.y > 0) {
          o.vy -= GRAV * dt;
          o.y += o.vy * dt;
          if (o.y <= 0) {
            o.y = 0;
            o.vy = 0;
          }
        }
        for (const c of this.cars)
          if (c.state === 'run' && c.y < o.h && !c.ghost) {
            const dx = o.x - c.x,
              dz = o.z - c.z,
              d = Math.hypot(dx, dz) || 0.01,
              pen = o.r + c.V.r - d;
            if (pen <= 0) continue;
            const nx = dx / d,
              nz = dz / d,
              m = c.V.mass / (c.V.mass + o.mass);
            o.x += nx * pen * m;
            o.z += nz * pen * m;
            c.x -= nx * pen * (1 - m);
            c.z -= nz * pen * (1 - m);
            const vn = (o.vx - c.vx) * nx + (o.vz - c.vz) * nz;
            if (vn < 0) {
              o.vx -= nx * vn * m * 1.75;
              o.vz -= nz * vn * m * 1.75;
              c.vx += nx * vn * (1 - m) * 1.5;
              c.vz += nz * vn * (1 - m) * 1.5;
              o.by = c.k;
              o.w += (Math.random() - 0.5) * -vn * 0.6;
              if (vn < -8) this.emit('knock', c, { v: -vn, o });
            }
          }
        const sp = Math.hypot(o.vx, o.vz);
        if (sp < 0.05) {
          o.vx = o.vz = 0;
          continue;
        }
        const f = Math.exp(-(o.roll ? 0.75 : 3.4) * dt);
        o.vx *= f;
        o.vz *= f;
        o.w *= f;
        o.x += o.vx * dt;
        o.z += o.vz * dt;
        if (!o.roll) o.a += o.w * dt;
        for (const b of T.solids)
          if (Math.abs(o.x - b.x) + Math.abs(o.z - b.z) < b.hx + b.hz + b.r * 1.5 + o.r + 3) this.bump(o, b, 0.6, o.r);
        for (const q of this.loose)
          if (q !== o && !q.fall && !q.gone) {
            const dx = q.x - o.x,
              dz = q.z - o.z,
              d = Math.hypot(dx, dz) || 0.01,
              pen = o.r + q.r - d;
            if (pen <= 0) continue;
            const nx = dx / d,
              nz = dz / d,
              m = o.mass / (o.mass + q.mass);
            q.x += nx * pen * m;
            q.z += nz * pen * m;
            o.x -= nx * pen * (1 - m);
            o.z -= nz * pen * (1 - m);
            const vn = (q.vx - o.vx) * nx + (q.vz - o.vz) * nz;
            if (vn < 0) {
              q.vx -= nx * vn * m * 1.8;
              q.vz -= nz * vn * m * 1.8;
              o.vx += nx * vn * (1 - m) * 1.8;
              o.vz += nz * vn * (1 - m) * 1.8;
              q.by = o.by;
              if (vn < -8) this.emit('click', null, { v: -vn, o });
            }
          }
        if (T.cfg.kind === 'wall') this.fence(o, o.r, 0.7);
        if (o.y <= 0 && this.void(o.x, o.z)) {
          o.fall = 1;
          o.vy = 0;
          const c = this.cars[o.by];
          if (c && this.mode !== 'trial') c.charge = Math.min(1, c.charge + 0.34);
          this.emit('pot', c || null, { o });
        }
      }
    }
    // Keep something inside the room's outer edge, rounded corners included. Returns how hard it hit.
    fence(o, r, bounce) {
      const t = this.track.table,
        dx = o.x - t.x,
        dz = o.z - t.z,
        u = Math.abs(dx) - t.hx,
        v = Math.abs(dz) - t.hz,
        corner = u > 0 && v > 0,
        d = corner ? Math.hypot(u, v) : Math.max(u, v),
        // in a tight corner the two walls meet square
        room = Math.max(t.r - r, corner ? 0 : t.r - r);
      if (d <= room) return 0;
      const nx = corner ? (u / d) * Math.sign(dx) : u >= v ? Math.sign(dx) : 0,
        nz = corner ? (v / d) * Math.sign(dz) : u >= v ? 0 : Math.sign(dz);
      o.x -= nx * (d - room);
      o.z -= nz * (d - room);
      const hit = o.vx * nx + o.vz * nz;
      if (hit <= 0) return 0;
      o.vx -= nx * hit * (1 + bounce);
      o.vz -= nz * hit * (1 + bounce);
      return hit;
    }
    ground(x, z) {
      for (const r of this.track.ramps) {
        const dx = x - r.x,
          dz = z - r.z,
          c = Math.cos(r.a),
          s = Math.sin(r.a),
          u = dx * c + dz * s,
          v = -dx * s + dz * c;
        if (u >= 0 && u <= r.len && Math.abs(v) < r.hw) return (r.h0 || 0) + ((r.h - (r.h0 || 0)) * u) / r.len;
      }
      return 0;
    }
    void(x, z) {
      const T = this.track;
      for (const p of T.planks) if (sd(p, x, z) < 0.5) return false;
      for (const p of T.pits) if (sd(p, x, z) < -0.5) return true;
      return T.cfg.kind === 'table' && sd(T.table, x, z) > 0.4;
    }
    bump(c, b, power = 0.45, cr = c.V.r) {
      const cs = Math.cos(b.a || 0),
        sn = Math.sin(b.a || 0),
        dx = c.x - b.x,
        dz = c.z - b.z;
      const u = dx * cs + dz * sn,
        v = -dx * sn + dz * cs,
        qu = clamp(u, -b.hx, b.hx),
        qv = clamp(v, -b.hz, b.hz);
      let nu = u - qu,
        nv = v - qv,
        d = Math.hypot(nu, nv),
        pen;
      if (d > 1e-4) {
        nu /= d;
        nv /= d;
        pen = b.r + cr - d;
      } else {
        const pu = b.hx - Math.abs(u),
          pv = b.hz - Math.abs(v);
        if (pu < pv) {
          nu = Math.sign(u) || 1;
          nv = 0;
          pen = pu + b.r + cr;
        } else {
          nu = 0;
          nv = Math.sign(v) || 1;
          pen = pv + b.r + cr;
        }
      }
      if (pen <= 0) return 0;
      const nx = nu * cs - nv * sn,
        nz = nu * sn + nv * cs;
      c.x += nx * pen;
      c.z += nz * pen;
      const vn = c.vx * nx + c.vz * nz;
      if (vn >= 0) return 0;
      c.vx -= nx * vn * (1 + power);
      c.vz -= nz * vn * (1 + power);
      if (vn < -9 && c.k != null) this.emit('hit', c, { v: -vn });
      return -vn;
    }
    step(dt, inputs) {
      this.t += dt;
      this.moveMovers();
      if (this.count > 0 && this.countdown(dt)) return;
      this.clock += dt;
      const human = this.cars.find(c => c.human && c.state !== 'out');
      this.stepEffect(dt);
      this.stepLoose(dt, this.sway);
      let front = -1e9;
      for (const c of this.cars) if (c.state !== 'out') front = Math.max(front, c.dist);
      for (const c of this.cars) if (c.state !== 'out') this.stepCar(c, dt, inputs, human, front);
      this.bumpCars();
      this.stepShells(dt);
    }
    // Things that cross the track swing to and fro.
    moveMovers() {
      const T = this.track;
      for (const m of T.movers) {
        const o = Math.sin(this.t * m.w + m.ph) * m.amp;
        m.px = m.x - Math.sin(m.a) * o;
        m.pz = m.z + Math.cos(m.a) * o;
        m.dir = Math.cos(this.t * m.w + m.ph) > 0 ? 1 : -1;
      }
    }
    // Counts down to the start. True while it's still running.
    countdown(dt) {
      const b = Math.ceil(this.count);
      this.count -= dt;
      const n = Math.ceil(this.count);
      if (n < b) this.emit(n <= 0 ? 'go' : 'beep', null, { n });
      return this.count > 0;
    }
    // The trick being played: how strong it is just now (sway), and when it stamps.
    stepEffect(dt) {
      let sway = 0;
      this.stamp = false;
      if (this.effect) {
        const q = this.effect;
        q.t += dt;
        const u = q.t / q.dur;
        if (u >= 1) this.effect = null;
        else
          sway =
            q.kind === 'tip' || q.kind === 'slide'
              ? Math.max(0, Math.sin(Math.PI * Math.min(1, u * 1.15)))
              : clamp(Math.min(u, 1 - u) * 6, 0, 1);
        if (q.kind === 'quake' && q.beat < 2 && q.t > 0.22 + q.beat * 0.72) {
          q.beat++;
          this.stamp = true;
          this.emit('stamp', this.cars[q.k]);
        }
      }
      this.sway = sway;
    }
    // One car for one step. The order matters: each part works on what the last one left.
    stepCar(c, dt, inputs, human, front) {
      c.cool -= dt;
      c.ghost = Math.max(0, c.ghost - dt);
      if (c.state !== 'run') return this.stepWreck(c, dt);
      if (c.wait > 0) return this.stepWait(c, dt);
      // What this car is trying to do in this step, and how well it can. A doorway can swap c.V part way through,
      // so V is the vehicle it started the step in.
      const auto = !c.human || c.time > 0,
        now = { auto, inp: auto ? this.drive(c, dt) : inputs[c.k] || {}, V: c.V };
      this.steering(c, dt, now);
      this.pace(c, now, human);
      this.wade(c, now);
      this.stepCharge(c, dt, front);
      if (now.inp.trick) this.playTrick(c, { ...now.inp, point: now.point });
      if (this.sway && c.k !== this.effect.k) this.sufferTrick(c, dt, now);
      this.surface(c, dt, now);
      this.motion(c, dt, now);
      this.height(c, dt);
      if (this.fellIn(c)) return;
      this.progress(c, dt);
      if (c.off > 0.5) return this.kill(c, 'pop');
      this.hitThings(c, now.V);
      if (now.V.gun && now.inp.fire && c.cool <= 0 && c.spin <= 0) this.fire(c);
      c.stuck = Math.hypot(c.vx, c.vz) < 4 && (auto || now.gas) ? c.stuck + dt : 0;
      if (c.stuck > (auto ? 1.3 : 3)) return this.kill(c, 'pop');
      this.countLap(c);
    }
    // Falling, sinking or popped, until it is time to come back.
    stepWreck(c, dt) {
      c.timer -= dt;
      if (c.state === 'fall') {
        c.vy -= GRAV * 1.3 * dt;
        c.y += c.vy * dt;
        c.x += c.vx * dt;
        c.z += c.vz * dt;
        c.vx *= 0.985;
        c.vz *= 0.985;
        c.a += dt * 5;
      } else {
        c.vx = c.vz = 0;
        if (c.state === 'splash') c.y -= dt * 3;
      }
      if (c.timer <= 0) this.respawn(c);
    }
    // Held for a moment after coming back, then sent off rolling.
    stepWait(c, dt) {
      c.wait -= dt;
      if (c.wait <= 0) {
        c.vx = Math.cos(c.a) * 18;
        c.vz = Math.sin(c.a) * 18;
      }
    }
    // Turns the controls into steering and gas, with steering help for people who want it.
    steering(c, dt, now) {
      const T = this.track;
      const { auto, inp } = now;
      let steer = inp.steer || 0,
        gas = inp.gas || 0;
      const help = !auto && inp.help !== false && c.spin <= 0;
      let ideal = 0,
        point = inp.point; // a copy: one set of inputs is used for several steps
      if (help) {
        // where the course goes from here, keeping roughly the line you chose
        const look = Math.round((8 + Math.hypot(c.vx, c.vz) * HELP.look) / T.step),
          near = (c.i + look) % T.n,
          p = T.at(
            near,
            T.unsafe[near] || T.unsafe[(near + 5) % T.n] ? T.line[near] : clamp(c.lat * 0.55, -T.W * 0.3, T.W * 0.3),
          );
        ideal = wrap(Math.atan2(p.z - c.z, p.x - c.x) - c.a);
        if (point != null && Math.abs(wrap(point - c.a - ideal)) < 1)
          point = c.a + ideal + wrap(point - c.a - ideal) * (1 - HELP.point);
      }
      if (point != null) {
        const e = wrap(point - c.a);
        steer = clamp(e * 3, -1, 1);
        if (Math.abs(e) > 2 && Math.hypot(c.vx, c.vz) > 14) gas = 0.1;
      } else if (!auto) {
        // keys and sticks wind on and off lock instead of snapping to it
        const to = steer,
          from = c.st || 0,
          rate = Math.abs(to) < Math.abs(from) || to * from < 0 ? HELP.out : HELP.in;
        steer = from + clamp(to - from, -rate * dt, rate * dt);
        c.st = steer;
        if (help && Math.abs(ideal) < 1.2 && c.vf > 4)
          steer = clamp(steer + clamp(ideal * 2.4, -1, 1) * HELP.steer * (1 - 0.6 * Math.abs(to)), -1, 1);
      }
      Object.assign(now, { steer, gas, brake: inp.brake || 0, help, ideal, point });
    }
    // Top speed, grip and turning for this car. Computer drivers ease off when ahead of a person,
    // and push on when behind.
    pace(c, now, human) {
      const { auto } = now;
      let { top, grip, turn } = now.V;
      if (!auto) {
        grip = grip * HELP.gripK + HELP.gripAdd;
        turn *= 1.06;
      }
      if (auto && this.mode !== 'show') {
        top *= 0.84 + 0.15 * c.skill;
        if (human && !human.time) {
          const g = c.dist - human.dist;
          top *= 1 + this.band * (g > 0 ? -clamp((g - 14) / 160, 0, 0.13) : clamp((-g - 14) / 160, 0, 0.08));
        }
      }
      Object.assign(now, { top, grip, turn });
    }
    // Water is slippery but quick.
    wade(c, now) {
      const T = this.track;
      const wz = T.waters.length > 0 && !c.air && T.wet(c.x, c.z);
      if (wz) {
        now.grip *= 0.62;
        now.top *= 1.07;
      }
      if (wz !== !!c.wz) {
        c.wz = wz;
        this.emit('shore', c, { wz });
      }
    }
    // The trick charges with time, and faster for sliding or being behind.
    stepCharge(c, dt, front) {
      const full = c.charge >= 1;
      if (this.mode !== 'trial')
        c.charge = Math.min(
          1,
          c.charge +
            dt *
              Math.min(1, 5 / this.cars.length) *
              (0.04 + (c.slip > 7 ? 0.11 : 0) + clamp((front - c.dist) / 60, 0, 1) * 0.035),
        );
      if (!full && c.charge >= 1 && c.human) this.emit('charged', c);
    }
    // What someone else's trick does to this car.
    sufferTrick(c, dt, now) {
      const sway = this.sway,
        q = this.effect,
        f = this.field(c.x, c.z, sway, c.dist > this.cars[q.k].dist ? 1 : -1);
      c.x += f[0] * dt;
      c.z += f[1] * dt;
      if (q.kind === 'ripple' && (f[0] || f[1])) {
        c.vx *= 1 - 2.6 * dt;
        c.vz *= 1 - 2.6 * dt;
      }
      if (q.kind === 'bog' && !c.air) now.top *= 1 - 0.27 * sway;
      else if (q.kind === 'bubble') {
        now.top *= 1 - 0.34 * sway;
        now.turn *= 1 - 0.25 * sway;
        now.grip *= 1 - 0.3 * sway;
      } else if (q.kind === 'soak' && !c.air) {
        now.grip *= 1 - 0.66 * sway;
        now.turn *= 1 - 0.22 * sway;
      }
      if (this.stamp && !c.air && !c.ghost) {
        c.air = true;
        c.vy = 12.5;
        c.vx *= 0.8;
        c.vz *= 0.8;
      }
    }
    // What the car is driving on: bends ahead, the verge, spills, and the pull of plugholes.
    surface(c, dt, now) {
      const T = this.track;
      now.ease = 1e9; // steering help also lifts off for bends you would otherwise overshoot
      if (now.help && !c.air && Math.abs(now.ideal) < 1.4)
        now.ease = this.vmax[(c.i + 4) % T.n] * HELP.speed * (Math.abs(now.ideal) > 0.5 ? 0.8 : 1);
      now.offroad = Math.abs(c.lat) > T.W / 2 + 1;
      if (now.offroad) now.top *= now.V.off;
      if (!c.air)
        for (const p of T.patches)
          if (Math.hypot(c.x - p.x, c.z - p.z) < p.r) {
            if (p.kind === 'slick') {
              now.grip *= 0.14;
              now.turn *= 0.55;
            } else now.top *= 0.42;
            if (c.patch !== p) {
              c.patch = p;
              this.emit('patch', c, { p });
            }
          }
      if (c.patch && Math.hypot(c.x - c.patch.x, c.z - c.patch.z) > c.patch.r) c.patch = null;
      if (!c.air)
        for (const p of T.pulls)
          if (p.f) {
            const dx = p.x - c.x,
              dz = p.z - c.z,
              d = Math.hypot(dx, dz);
            if (d < p.r && d > 0.1) {
              const f = (p.f * (1 - d / p.r) * dt) / d;
              c.vx += dx * f - dz * f * 0.6;
              c.vz += dz * f + dx * f * 0.6;
            }
          }
    }
    // Turns, grips, speeds up, slows down and moves the car.
    motion(c, dt, now) {
      const V = now.V;
      let vf = c.vx * Math.cos(c.a) + c.vz * Math.sin(c.a);
      if (c.spin > 0) {
        c.spin -= dt;
        c.a += dt * 11;
        now.gas = 0;
        c.vx *= 1 - 2 * dt;
        c.vz *= 1 - 2 * dt;
      }
      const bite = V.pivot ? 0.55 + 0.45 * Math.min(1, Math.abs(vf) / 14) : clamp(Math.abs(vf) / 11, 0, 1);
      c.w += (now.steer * now.turn * bite * (vf < -1 ? -1 : 1) * (c.air ? 0.35 : 1) - c.w) * Math.min(1, dt * 12);
      c.a += c.w * dt;
      c.steer = now.steer;
      const cs = Math.cos(c.a),
        sn = Math.sin(c.a);
      vf = c.vx * cs + c.vz * sn;
      let vs = -c.vx * sn + c.vz * cs;
      if (!c.air && c.spin <= 0) {
        const lost = Math.abs(vs) * (1 - Math.exp(-now.grip * dt));
        vs *= Math.exp(-now.grip * dt);
        if (vf > 0) vf += lost * 0.35;
        if (vf > now.ease) {
          now.gas = 0;
          vf = Math.max(now.ease, vf - 34 * dt);
        }
        if (now.brake) vf = vf > 0 ? vf - 62 * dt : Math.max(-13, vf - 22 * dt);
        else if (now.gas) {
          if (vf < now.top) vf += V.acc * now.gas * dt * (1 - 0.75 * Math.max(0, vf / now.top) ** 2) * (vf < 0 ? 2 : 1);
        } else vf -= Math.sign(vf) * Math.min(Math.abs(vf), 13 * dt);
        if (vf > now.top) vf += (now.top - vf) * Math.min(1, dt * (now.offroad ? 3 : 4));
      }
      c.slip = c.air ? 0 : Math.abs(vs);
      c.vf = vf;
      c.vx = cs * vf - sn * vs;
      c.vz = sn * vf + cs * vs;
      c.x += c.vx * dt;
      c.z += c.vz * dt;
    }
    // Ramps launch you, gravity brings you back.
    height(c, dt) {
      const gy = this.ground(c.x, c.z);
      if (c.air || c.y > gy + 0.25) {
        c.air = true;
        c.vy -= GRAV * dt;
        c.y += c.vy * dt;
        if (c.y <= gy) {
          if (gy === 0 && this.void(c.x, c.z)) {
            c.y = 0;
          } else {
            c.y = gy;
            if (c.vy < -9) this.emit('land', c, { v: -c.vy });
            c.vy = 0;
          }
          c.air = false;
        }
      } else {
        c.vy = clamp((gy - c.y) / dt, 0, 13);
        if (gy < c.y) c.vy = c.lastVy || 0;
        c.lastVy = gy > 0 ? c.vy : 0;
        if (gy >= c.y) c.y = gy;
        else c.air = true;
      }
    }
    // Over a hole or off the edge.
    fellIn(c) {
      if (c.air || c.y > 0.02 || !this.void(c.x, c.z)) return false;
      const T = this.track;
      c.vy = 0;
      const wet = !T.cfg.rooms && (T.cfg.wetPit || T.cfg.lava || T.cfg.id === 'bath' || T.wet(c.x, c.z));
      this.kill(c, wet ? 'splash' : 'fall');
      return true;
    }
    // How far round the loop. It only looks nearby, so shortcuts never count.
    progress(c, dt) {
      const T = this.track;
      let bi = c.i,
        bd = 1e9;
      for (let j = -5; j <= 9; j++) {
        const q = (c.i + j + T.n) % T.n,
          d = (c.x - T.x[q]) ** 2 + (c.z - T.z[q]) ** 2;
        if (d < bd) {
          bd = d;
          bi = q;
        }
      }
      let di = bi - c.i;
      if (di > T.n / 2) di -= T.n;
      if (di < -T.n / 2) di += T.n;
      c.i = bi;
      c.dist += di * T.step;
      this.dress(c);
      c.lat = -(c.x - T.x[bi]) * Math.sin(T.a[bi]) + (c.z - T.z[bi]) * Math.cos(T.a[bi]);
      if (!c.air && Math.abs(c.lat) < T.W / 2 && !T.unsafe[bi]) c.safe = bi;
      c.off = Math.abs(c.lat) > T.W / 2 + 12 ? c.off + dt : 0;
    }
    // Solid things, moving things and the walls.
    hitThings(c, V) {
      const T = this.track;
      for (const b of T.solids)
        if (c.y < b.h && Math.abs(c.x - b.x) + Math.abs(c.z - b.z) < b.hx + b.hz + b.r * 1.5 + 4) this.bump(c, b);
      for (const m of T.movers) if (c.y < m.h) this.bump(c, { x: m.px, z: m.pz, a: 0, hx: 0, hz: 0, r: m.r }, 0.9);
      if (T.cfg.kind === 'wall') {
        const v = this.fence(c, V.r, 0.5);
        if (v > 9) this.emit('hit', c, { v });
      }
    }
    fire(c) {
      const cs = Math.cos(c.a),
        sn = Math.sin(c.a);
      c.cool = 1;
      this.shells.push({
        x: c.x + cs * 3,
        z: c.z + sn * 3,
        vx: cs * 70 + c.vx * 0.3,
        vz: sn * 70 + c.vz * 0.3,
        t: 0.75,
        k: c.k,
      });
      this.emit('fire', c);
    }
    countLap(c) {
      const lap = Math.floor(c.dist / this.track.L);
      if (lap > c.lap && !c.time) {
        const lt = this.clock - c.lapStart;
        c.lapStart = this.clock;
        c.best = c.best ? Math.min(c.best, lt) : lt;
        c.lap = lap;
        if (lap >= this.laps && this.mode !== 'duel' && this.mode !== 'show') {
          c.time = this.clock;
          c.place = ++this.finishers;
          this.emit('finish', c);
        } else this.emit('lap', c, { lt });
      }
    }
    // Cars push each other apart.
    bumpCars() {
      for (let i = 0; i < this.cars.length; i++)
        for (let j = i + 1; j < this.cars.length; j++) {
          const a = this.cars[i],
            b = this.cars[j];
          if (a.state !== 'run' || b.state !== 'run' || a.ghost || b.ghost || Math.abs(a.y - b.y) > 1.4) continue;
          const dx = b.x - a.x,
            dz = b.z - a.z,
            d = Math.hypot(dx, dz) || 0.01,
            pen = a.V.r + b.V.r - d;
          if (pen <= 0) continue;
          const nx = dx / d,
            nz = dz / d;
          a.x -= (nx * pen) / 2;
          a.z -= (nz * pen) / 2;
          b.x += (nx * pen) / 2;
          b.z += (nz * pen) / 2;
          const vn = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
          if (vn < 0) {
            const q = vn * 0.8;
            a.vx += nx * q;
            a.vz += nz * q;
            b.vx -= nx * q;
            b.vz -= nz * q;
            if (vn < -8) this.emit('hit', a.human ? a : b, { v: -vn });
          }
        }
    }
    stepShells(dt) {
      const T = this.track;
      for (const s of this.shells) {
        s.t -= dt;
        s.x += s.vx * dt;
        s.z += s.vz * dt;
        for (const c of this.cars)
          if (c.k !== s.k && c.state === 'run' && !c.ghost && s.t > 0 && Math.hypot(c.x - s.x, c.z - s.z) < 2.5) {
            c.spin = 0.8;
            s.t = 0;
            this.emit('boom', c, { x: s.x, z: s.z });
          }
        for (const b of T.solids)
          if (s.t > 0 && b.h > 1.4 && sd(b, s.x, s.z) < 0.2) {
            s.t = 0;
            this.emit('boom', null, { x: s.x, z: s.z });
          }
      }
      this.shells = this.shells.filter(s => s.t > 0);
    }
  }
  globalThis.Sim = { HELP, Race, VEHICLES, wrap };
})();
