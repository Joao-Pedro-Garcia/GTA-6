// Dinâmica veicular: corpo rígido 3D, suspensão por roda, pneus com curva de atrito, tração, barcos.
import { Vector3, Quaternion } from 'three';
import { clamp, damp, lerp } from '../util.js';
import { groundHeight, surfaceAt, WATER, terrainHeight } from '../world/map.js';
import { obbHit, circleHit } from '../physics.js';

const G = 9.81;
const F = new Vector3(), T = new Vector3(), v1 = new Vector3(), v2 = new Vector3(), v3 = new Vector3(), n = new Vector3(), r = new Vector3();
const fwd = new Vector3(), up = new Vector3(), right = new Vector3(), wf = new Vector3(), wr = new Vector3(), qi = new Quaternion(), dq = new Quaternion();
const GRIP = { road: 1, walk: 0.98, grass: 0.66, sand: 0.52 };
const GEARS = [0.30, 0.46, 0.63, 0.8, 1.02];

export class VehicleBody {
  constructor(spec, x, z, yaw, y) {
    this.spec = spec; const s = spec;
    this.boat = s.kind === 'boat'; this.moto = s.kind === 'moto';
    this.pos = new Vector3(x, 0, z); this.quat = new Quaternion().setFromAxisAngle(v1.set(0, 1, 0), yaw);
    this.vel = new Vector3(); this.ang = new Vector3();
    this.hx = s.W / 2; this.hz = s.L / 2;
    // inércia da caixa (altura efetiva reduzida para estabilidade)
    const h = this.moto ? 1.2 : s.H, w = this.moto ? 1.1 : s.W;
    this.I = new Vector3((s.mass * (s.L * s.L + h * h)) / 12, (s.mass * (s.L * s.L + w * w)) / 12, (s.mass * (w * w + h * h)) / 11);
    this.input = { throttle: 0, brake: 0, steer: 0, hand: false };
    this.steer = 0; this.speed = 0; this.slip = 0; this.rpm = 0; this.gear = 0; this.grounded = 0; this.wet = 0; this.surface = 'road';
    this.gripMul = 1; this.powerMul = 1; this.brakeMul = 1; this.engineOn = true; this.lean = 0; this.sleep = 0; this.airTime = 0; this.shift = 0;
    this.comY = this.boat ? 0.12 : s.r + (this.moto ? 0.34 : 0.22);
    this.rest = 0.34; this.k = (s.mass * G * 2.35 * s.spring); this.c = 2 * Math.sqrt(this.k / 4 * s.mass / 4) * 0.52;
    const tx = this.moto ? 0.2 : s.W / 2 - 0.17;
    this.wheels = [];
    if (!this.boat) for (const [fz, sx] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) this.wheels.push({ x: sx * tx, z: (fz * s.wb) / 2, front: fz > 0, comp: 0, spin: 0, w: 0, contact: false, slip: 0, gx: 0, gy: 0, gz: 0 });
    this.sag = (s.mass * G) / this.k; // compressão estática
    this.mountY = -this.comY + s.r + this.rest - this.sag;
    this.pos.y = (y ?? (this.boat ? WATER : groundHeight(x, z))) + this.comY;
    this.obb = { x, z, hx: this.hx, hz: this.hz, c: Math.cos(yaw), s: Math.sin(yaw) };
    this.axes(); this.onImpact = null;
  }
  axes() {
    fwd.set(0, 0, 1).applyQuaternion(this.quat); up.set(0, 1, 0).applyQuaternion(this.quat); right.set(1, 0, 0).applyQuaternion(this.quat);
    this.fx = fwd.x; this.fy = fwd.y; this.fz = fwd.z; this.upY = up.y; this.yaw = Math.atan2(fwd.x, fwd.z);
    const o = this.obb; o.x = this.pos.x; o.z = this.pos.z; o.c = Math.cos(this.yaw); o.s = Math.sin(this.yaw);
    // capotado: a caixa vista de cima continua cobrindo o corpo
  }
  velAt(p, out) { r.copy(p).sub(this.pos); return out.copy(this.ang).cross(r).add(this.vel); }
  impulse(px, py, pz, ix, iy, iz) {
    const m = this.spec.mass; this.vel.x += ix / m; this.vel.y += iy / m; this.vel.z += iz / m;
    v1.set(px, py, pz).sub(this.pos).cross(v2.set(ix, iy, iz)); this.angImpulse(v1); this.sleep = 0;
  }
  angImpulse(L) { qi.copy(this.quat).conjugate(); L.applyQuaternion(qi); L.x /= this.I.x; L.y /= this.I.y; L.z /= this.I.z; L.applyQuaternion(this.quat); this.ang.add(L); }

  step(dt) {
    const s = this.spec, inp = this.input;
    if (this.sleep > 0.6 && !inp.throttle && !inp.brake && !inp.steer) return;
    this.axes(); F.set(0, -G * s.mass, 0); T.set(0, 0, 0);
    const vf = this.vel.dot(fwd); this.speed = vf;
    if (this.boat) this.stepBoat(dt, vf); else this.stepWheels(dt, vf);
    // arrasto aerodinâmico dimensionado pela velocidade máxima
    const sp = this.vel.length(), top = s.top * Math.cbrt(this.powerMul);
    if (!this.boat) { const cd = (s.power * this.powerMul * 0.86) / (top * top * top); F.addScaledVector(this.vel, -cd * sp - s.mass * 0.012); }
    this.vel.addScaledVector(F, dt / s.mass);
    T.multiplyScalar(dt); this.angImpulse(T);
    this.ang.multiplyScalar(Math.exp(-dt * (this.grounded ? 0.9 : 0.35)));
    const w = this.ang.length(); if (w > 9) this.ang.multiplyScalar(9 / w);
    this.pos.addScaledVector(this.vel, dt);
    if (w > 1e-5) { dq.setFromAxisAngle(v1.copy(this.ang).divideScalar(w), Math.min(w, 9) * dt); this.quat.premultiply(dq).normalize(); }
    if (!this.boat) this.chassisGround(dt);
    if (sp < 0.12 && w < 0.1 && (this.grounded > 2) && !inp.throttle) { this.sleep += dt; if (this.sleep > 0.6) { this.vel.set(0, 0, 0); this.ang.set(0, 0, 0); } } else this.sleep = 0;
    if (!(Number.isFinite(this.pos.x + this.pos.y + this.pos.z + this.quat.w))) { this.pos.set(this.obb.x, groundHeight(this.obb.x, this.obb.z) + 1, this.obb.z); this.quat.identity(); this.vel.set(0, 0, 0); this.ang.set(0, 0, 0); }
    this.axes();
  }

  stepWheels(dt, vf) {
    const s = this.spec, inp = this.input, av = Math.abs(vf);
    // direção: ângulo reduz com a velocidade para manter controle
    const maxA = s.steer * (1 / (1 + av * av * 0.0042)) + 0.035;
    this.steer = damp(this.steer, clamp(inp.steer, -1, 1) * maxA, inp.steer ? 7 : 10, dt);
    // motor e marchas
    let drive = 0, brake = 0;
    if (inp.throttle > 0) { if (vf < -1) brake = inp.throttle; else drive = inp.throttle; }
    if (inp.brake > 0) { if (vf > 1) brake = inp.brake; else drive = -inp.brake * 0.55; }
    if (!this.engineOn) drive = 0;
    const ratio = av / (s.top * 0.98);
    let g = 0; while (g < GEARS.length - 1 && ratio > GEARS[g]) g++;
    if (g > this.gear) { this.gear = g; this.shift = 0.16; } else if (g < this.gear && ratio < GEARS[g] * 0.86) this.gear = g;
    this.shift = Math.max(0, this.shift - dt);
    const g0 = this.gear ? GEARS[this.gear - 1] * 0.62 : 0;
    const rt = this.engineOn ? clamp(0.14 + 0.86 * (ratio - g0) / (GEARS[this.gear] - g0) + (av < 3 ? Math.abs(drive) * 0.35 : 0), 0.12, 1) : 0;
    this.rpm = damp(this.rpm, rt, 9, dt);
    let force = Math.min(s.fmax * (1 + (this.powerMul - 1) * 0.6), (s.power * this.powerMul) / Math.max(av, 4)) * drive;
    if (this.shift > 0) force *= 0.35;
    if (vf < -9 && drive < 0) force = 0;
    this.grounded = 0; let slipMax = 0;
    const surf = this.surface = surfaceAt(this.pos.x, this.pos.z), grip = GRIP[surf] * this.gripMul * (1 - this.wet * (surf === 'road' ? 0.24 : 0.12));
    const roll = surf === 'grass' ? 0.035 : surf === 'sand' ? 0.075 : 0;
    const nd = s.drive === 'a' ? 4 : 2, mw = s.mass / 4;
    let comps = [0, 0, 0, 0];
    for (let i = 0; i < 4; i++) {
      const w = this.wheels[i];
      v1.set(w.x, this.mountY, w.z).applyQuaternion(this.quat).add(this.pos);
      const gh = groundHeight(v1.x, v1.z, v1.y + 0.3);
      const len = (v1.y - gh) / Math.max(0.35, up.y), full = this.rest + s.r;
      w.contact = up.y > 0.25 && len < full;
      if (!w.contact) { w.comp = damp(w.comp, 0, 12, dt); w.slip = 0; w.w = damp(w.w, drive ? vf / s.r + drive * 30 : 0, 2, dt); w.spin += w.w * dt; continue; }
      this.grounded++;
      const comp = Math.min(full - len, this.rest + 0.12);
      n.set(gh - groundHeight(v1.x + 0.5, v1.z, v1.y + 0.3), 0.5, gh - groundHeight(v1.x, v1.z + 0.5, v1.y + 0.3));
      if (Math.abs(n.x) > 0.2 || Math.abs(n.z) > 0.2) n.set(0, 1, 0); // meio-fio: degrau, não rampa
      n.normalize();
      const px = v1.x - up.x * len, py = gh, pz = v1.z - up.z * len;
      v3.set(px, py, pz); this.velAt(v3, v2);
      const vn = v2.dot(n);
      let N = (this.k / 4) * comp - this.c * vn; if (comp > this.rest * 0.92) N += (comp - this.rest * 0.92) * this.k * 2;
      N = clamp(N, 0, s.mass * G * 2.2); w.comp = comp; comps[i] = comp;
      // direções da roda no plano do chão
      wf.copy(fwd); if (w.front) wf.applyAxisAngle(up, -this.steer * -1);
      wf.addScaledVector(n, -wf.dot(n)).normalize(); wr.copy(n).cross(wf);
      const vl = v2.dot(wf), vs = v2.dot(wr);
      const mu = s.mu * grip, D = mu * N;
      // longitudinal
      let Fx = 0; const driven = s.drive === 'a' || (s.drive === 'f') === w.front;
      if (driven) Fx += force / nd;
      if (brake) Fx -= Math.sign(vl) * Math.min(D * 0.94, (brake * s.mass * G * 1.05 * this.brakeMul * (w.front ? 0.6 : 0.4)) / 2) * clamp(Math.abs(vl) / 0.4, 0, 1);
      if (!drive && !brake) Fx -= vl * s.mass * 0.018 + (av < 1.5 ? clamp(vl * mw * 4, -D * 0.4, D * 0.4) : 0);
      Fx -= Math.sign(vl) * roll * N * clamp(Math.abs(vl), 0, 1);
      const locked = inp.hand && !w.front; if (locked) Fx = -Math.sign(vl) * D * 0.62 * clamp(Math.abs(vl) / 0.6, 0, 1);
      // lateral: pico em ~8°, cai suavemente ao derrapar
      const a = Math.atan2(Math.abs(vs), Math.abs(vl) + 0.6), pk = 0.15, curve = a < pk ? Math.sin((a / pk) * Math.PI / 2) : lerp(1, 0.8, clamp((a - pk) / 0.6, 0, 1));
      let Fy = -Math.sign(vs) * Math.min(D * curve * (locked ? 0.5 : 1) * (w.front ? 0.98 : 1.06), Math.abs(vs) * mw * 0.42 / dt);
      const used = Math.hypot(Fx, Fy); if (used > D && used > 0) { const k = D / used; Fx *= k; Fy *= k; }
      w.slip = clamp((a - 0.13) * 3, 0, 1) * clamp((Math.abs(vs) - 1) / 3, 0, 1);
      if (locked && Math.abs(vl) > 3) w.slip = Math.max(w.slip, 0.7);
      if (driven && Math.abs(force / nd) > D * 0.98) w.slip = Math.max(w.slip, 0.55);
      if (brake > 0.8 && av > 8 && w.front) w.slip = Math.max(w.slip, 0.3);
      slipMax = Math.max(slipMax, w.slip);
      const wt = locked ? 0 : vl / s.r + (w.slip > 0.5 && driven ? drive * 25 : 0); w.w = damp(w.w, wt, 20, dt); w.spin += w.w * dt; w.gx = px; w.gy = py; w.gz = pz;
      // forças: normal no contato; atrito aplicado mais perto do CG para rolagem realista sem capotar à toa
      v2.copy(n).multiplyScalar(N); F.add(v2); T.add(r.copy(v3).sub(this.pos).cross(v2));
      v2.copy(wf).multiplyScalar(Fx).addScaledVector(wr, Fy); F.add(v2);
      v3.y = lerp(py, this.pos.y, this.moto ? 0.97 : 0.62); T.add(r.copy(v3).sub(this.pos).cross(v2));
    }
    this.slip = damp(this.slip, slipMax, 14, dt);
    // barra estabilizadora
    if (!this.moto) for (const o of [0, 2]) { const f = (comps[o] - comps[o + 1]) * this.k * 0.16; T.addScaledVector(fwd, -f * this.wheels[o].x * -1 * -1); }
    // controle de estabilidade (guinada) quando não usa freio de mão
    if (this.grounded > 2) {
      const beta = av > 4 ? Math.atan2(this.vel.dot(right), av) : 0, wy = this.ang.dot(up);
      T.addScaledVector(up, -wy * this.I.y * (inp.hand ? 0.25 : 1.1) + (inp.hand ? 0 : beta * this.I.y * 2.2));
      this.airTime = 0;
    } else if (!this.grounded) { this.airTime += dt; T.addScaledVector(up, inp.steer * this.I.y * 0.8); if (up.y > 0.3) { v1.copy(up).cross(v2.set(0, 1, 0)); T.addScaledVector(v1, this.I.x * 1.5); } }
    if (this.moto) {
      // moto: torque giroscópico mantém o corpo em pé; a inclinação é visual
      v1.copy(up).cross(v2.set(0, 1, 0)); const k = this.grounded ? 60 : 12;
      T.addScaledVector(fwd, v1.dot(fwd) * this.I.z * k - this.ang.dot(fwd) * this.I.z * 9);
      const latA = this.ang.y * vf; this.lean = damp(this.lean, clamp(Math.atan2(latA, G), -0.85, 0.85), 7, dt);
    }
  }

  stepBoat(dt, vf) {
    const s = this.spec, inp = this.input; this.grounded = 0;
    const t = performance.now() / 1000; let sub = 0; const area = (s.mass * G) / 0.25;
    for (let i = 0; i < 6; i++) {
      v1.set((i & 1 ? 1 : -1) * s.W * 0.4, -0.3, (i < 2 ? 1 : i < 4 ? 0 : -1) * s.L * 0.4).applyQuaternion(this.quat).add(this.pos);
      const wh = waveHeight(v1.x, v1.z, t), d = wh - v1.y, gh = terrainHeight(v1.x, v1.z) + 0.1;
      if (d > 0) { sub++; this.velAt(v1, v2); const f = Math.min(d, 1.2) * area / 6 - v2.y * s.mass * 0.55; v2.set(0, Math.max(0, f), 0); F.add(v2); T.add(r.copy(v1).sub(this.pos).cross(v2)); }
      if (v1.y < gh) { this.velAt(v1, v2); const f = (gh - v1.y) * s.mass * 14; v3.set(-v2.x * s.mass * 0.8, f - v2.y * s.mass * 0.8, -v2.z * s.mass * 0.8); F.add(v3); T.add(r.copy(v1).sub(this.pos).cross(v3)); }
    }
    this.afloat = sub > 0; const k = sub / 6;
    this.steer = damp(this.steer, inp.steer, 5, dt);
    const thr = this.engineOn ? inp.throttle - inp.brake * 0.45 : 0;
    if (k) {
      this.grounded = 3;
      const f = Math.min(s.fmax, (s.power * this.powerMul) / Math.max(5, Math.abs(vf))) * thr;
      F.addScaledVector(fwd, f); T.addScaledVector(right, -Math.abs(f) * 0.32 * clamp(1 - Math.abs(vf) / s.top, 0, 1));
      const cd = s.fmax * 0.55 / (s.top * s.top); F.addScaledVector(fwd, -vf * Math.abs(vf) * cd - vf * s.mass * 0.05);
      const vl = this.vel.dot(right); F.addScaledVector(right, -vl * s.mass * 1.5);
      T.y += this.steer * this.I.y * clamp(Math.abs(vf) / 7 + Math.abs(thr) * 0.35, 0, 1.15) * 1.6 * (vf < -1 ? -1 : 1) - this.ang.y * this.I.y * 1.7;
      T.addScaledVector(fwd, this.steer * this.I.z * clamp(vf / 12, 0, 1) * 5 * 0.6);
      T.x -= this.ang.x * this.I.x * 2.4; T.z -= this.ang.z * this.I.z * 2.4;
      v1.copy(up).cross(v2.set(0, 1, 0)); T.addScaledVector(v1, this.I.x * 3);
    }
    this.rpm = damp(this.rpm, this.engineOn ? 0.15 + Math.abs(thr) * 0.6 + clamp(vf / s.top, 0, 1) * 0.25 : 0, 4, dt); this.slip = 0;
    if (!this._sl) this.sleep = 0;
  }

  // cantos do chassi contra o chão (capotagem, saltos)
  chassisGround(dt) {
    const s = this.spec; let hit = 0;
    if (this.upY > 0.8 && this.grounded === 4) return;
    for (let i = 0; i < 8; i++) {
      v3.set((i & 1 ? 1 : -1) * s.W * 0.46, i & 2 ? s.H - this.comY - 0.1 : -this.comY + s.r * 0.75, (i & 4 ? 1 : -1) * s.L * 0.45).applyQuaternion(this.quat).add(this.pos);
      const g = groundHeight(v3.x, v3.z, v3.y + 0.8), d = g - v3.y; if (d <= 0) continue;
      this.velAt(v3, v2); const m = s.mass / 4, vy = v2.y;
      const j = Math.max(0, -vy * 1.1 * m * 0.5 + d * m * 14 * dt * 6); const fr = clamp(m * 0.5, 0, (0.55 * j) / (Math.hypot(v2.x, v2.z) + 0.01));
      if (vy < -5 && !hit) this.onImpact?.(v3.x, v3.y, v3.z, -vy * 0.7, null);
      this.impulse(v3.x, v3.y, v3.z, -v2.x * fr, j, -v2.z * fr); this.pos.y += d * 0.12; hit++;
    }
  }

  // Colisão contra colisores estáticos
  collideStatic(world) {
    if (this.sleep > 0.6) return;
    const o = this.obb, y0 = this.pos.y - this.comY + (this.boat ? 0 : 0.32), y1 = y0 + this.spec.H;
    world.near(o.x, o.z, Math.hypot(this.hx, this.hz), (c) => {
      if (c.y1 < y0 || c.y0 > y1) return;
      const h = c.t ? circleHit(o, c.x, c.z, c.r) : obbHit(o, c); if (!h) return;
      if (c.breakF) { // postes leves, lixeiras, cercas: quebram
        const sp = Math.hypot(this.vel.x, this.vel.z);
        if (sp * this.spec.mass > c.breakF) { world.remove(c); c.onBreak?.(this.vel); this.vel.multiplyScalar(1 - clamp(c.breakF / (sp * this.spec.mass), 0, 0.35)); this.onImpact?.(h.px, y0 + 0.5, h.pz, sp * 0.18, null); return; }
      }
      this.resolve(h, null);
    });
  }
  // Resolve contato; other = outro VehicleBody ou null (estático)
  resolve(h, other) {
    const e = 0.12, m1 = this.spec.mass, m2 = other ? other.spec.mass : Infinity, py = Math.min(this.pos.y, other ? other.pos.y : 1e9);
    const tot = 1 / m1 + (other ? 1 / m2 : 0), sh = 1 / m1 / tot;
    this.pos.x += h.nx * h.depth * sh; this.pos.z += h.nz * h.depth * sh; this.obb.x = this.pos.x; this.obb.z = this.pos.z;
    if (other) { other.pos.x -= h.nx * h.depth * (1 - sh); other.pos.z -= h.nz * h.depth * (1 - sh); other.obb.x = other.pos.x; other.obb.z = other.pos.z; }
    const rx = h.px - this.pos.x, rz = h.pz - this.pos.z, ox = other ? h.px - other.pos.x : 0, oz = other ? h.pz - other.pos.z : 0;
    let vx = this.vel.x + this.ang.y * rz, vz = this.vel.z - this.ang.y * rx;
    if (other) { vx -= other.vel.x + other.ang.y * oz; vz -= other.vel.z - other.ang.y * ox; }
    const vn = vx * h.nx + vz * h.nz; if (vn >= 0) return 0;
    const c1 = rz * h.nx - rx * h.nz, c2 = oz * h.nx - ox * h.nz;
    const K = tot + (c1 * c1) / this.I.y + (other ? (c2 * c2) / other.I.y : 0), j = (-(1 + e) * vn) / K;
    const tx = -h.nz, tz = h.nx, vt = vx * tx + vz * tz, ct = rz * tx - rx * tz, ct2 = oz * tx - ox * tz;
    const Kt = tot + (ct * ct) / this.I.y + (other ? (ct2 * ct2) / other.I.y : 0), jt = clamp(-vt / Kt, -0.32 * j, 0.32 * j);
    const ix = h.nx * j + tx * jt, iz = h.nz * j + tz * jt;
    const app = (b, sg, qx, qz) => { b.vel.x += (sg * ix) / b.spec.mass; b.vel.z += (sg * iz) / b.spec.mass; b.ang.y += (sg * (qz * ix - qx * iz)) / b.I.y; b.sleep = 0;
      // um pouco de rolagem/arfagem para o impacto ter peso
      b.ang.x += (sg * iz * 0.22) / b.I.x * 0.6; b.ang.z -= (sg * ix * 0.22) / b.I.x * 0.6; };
    app(this, 1, rx, rz); if (other) app(other, -1, ox, oz);
    const dv1 = j / m1; this.onImpact?.(h.px, py, h.pz, dv1, other); if (other) other.onImpact?.(h.px, py, h.pz, j / m2, this);
    return j;
  }
  static pair(a, b) {
    if (a.sleep > 0.6 && b.sleep > 0.6) return;
    const dx = a.pos.x - b.pos.x, dz = a.pos.z - b.pos.z, R = a.hz + b.hz + 1; if (dx * dx + dz * dz > R * R || Math.abs(a.pos.y - b.pos.y) > (a.spec.H + b.spec.H) * 0.5) return;
    const h = obbHit(a.obb, b.obb); if (h) a.resolve(h, b);
  }
  recover() { this.quat.setFromAxisAngle(v1.set(0, 1, 0), this.yaw); this.pos.y = groundHeight(this.pos.x, this.pos.z, this.pos.y + 2) + this.comY + 0.3; this.vel.set(0, 0, 0); this.ang.set(0, 0, 0); this.sleep = 0; this.axes(); }
}

// Ondas: mesma função no shader da água (world/water.js)
export function waveHeight(x, z, t) {
  return WATER + 0.16 * Math.sin(x * 0.11 + t * 1.1) + 0.12 * Math.sin(z * 0.15 + x * 0.05 + t * 1.45) + 0.07 * Math.sin((x - z) * 0.27 - t * 1.9);
}
