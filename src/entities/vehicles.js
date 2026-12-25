// Gerência de veículos: criação, simulação, colisões, danos, combustível, água, efeitos.
import * as THREE from 'three';
import { VehicleBody, waveHeight } from './vehicleBody.js';
import { VehicleModel } from './vehicleModels.js';
import { SPECS, PAINTS } from './vehicleSpecs.js';
import { terrainHeight, WATER, surfaceAt } from '../world/map.js';
import { clamp } from '../util.js';
const p = new THREE.Vector3(), d = new THREE.Vector3(); let UID = 1;
export class Vehicle {
  constructor(id, x, z, yaw, o = {}) { this.uid = UID++; this.id = id; this.spec = SPECS[id]; this.body = new VehicleBody(this.spec, x, z, yaw, o.y); this.color = o.color ?? PAINTS[Math.floor(Math.random() * PAINTS.length)]; if (this.spec.livery) this.color = { taxi: 0xf2b632, police: 0x1c3f66, tactical: 0x20262c }[this.spec.livery]; if (id === 'jamanta' && o.color === undefined) this.color = [0xd8dde0, 0xa81f24, 0x1d4e89][UID % 3]; this.model = VehicleModel.make(id, this.spec, this.color); this.health = 100; this.fuel = this.spec.tank * (0.45 + Math.random() * 0.5); this.driver = null; this.lights = false; this.siren = false; this.up = { motor: 0, freio: 0, pneu: 0, ...(o.up || {}) }; this.owned = o.owned || null; this.keep = !!o.keep; this.age = 0; this.sunk = 0; this.dist = 1e3; this.applyUp(); }
  applyUp() { this.body.powerMul = 1 + this.up.motor * 0.16; this.body.brakeMul = 1 + this.up.freio * 0.14; this.body.gripMul = 1 + this.up.pneu * 0.07; }
  get pos() { return this.body.pos; } get speed() { return this.body.vel.length(); }
}
export class Vehicles {
  constructor(G) { this.G = G; this.list = []; }
  spawn(id, x, z, yaw, o) { const v = new Vehicle(id, x, z, yaw, o); v.body.onImpact = (px, py, pz, dv, other) => this.impact(v, px, py, pz, dv, other); v.dist = Math.hypot(x - this.G.player.pos.x, z - this.G.player.pos.z); this.list.push(v); this.G.scene.add(v.model.root); v.model.update(v.body, false, false, false, 0); return v; }
  remove(v) { const i = this.list.indexOf(v); if (i >= 0) this.list.splice(i, 1); this.G.scene.remove(v.model.root); v.model.dispose(); v.gone = true; }
  clearAt(x, z, r) { for (const v of [...this.list]) if (!v.keep && !v.owned && v !== this.G.player.vehicle && Math.hypot(v.pos.x - x, v.pos.z - z) < r) this.remove(v); }
  impact(v, x, y, z, dv, other) {
    if (dv < 1.1 || v.age < 0.5) return; const G = this.G, pl = v === G.player.vehicle, near = Math.hypot(x - G.player.pos.x, z - G.player.pos.z) < 90, o = other && other.owner; void o;
    const dmg = clamp((dv - 1.6) * (pl ? 1.35 : 2.6), 0, 34); v.health = Math.max(0, v.health - dmg); if (near && dv > 2.2) { p.set(x, y + 0.2, z); d.set(v.pos.x - x, 0, v.pos.z - z).normalize(); v.model.dent(p, d, clamp(dv * 0.045, 0.06, 0.42)); }
    if (near && G.time - (this.lastFx || 0) > 0.06) { this.lastFx = G.time; G.audio.play('crash', { pos: { x, y, z }, gain: clamp(dv / 9, 0.12, 1), pitch: 1.2 - clamp(dv / 40, 0, 0.4) }); G.fx.burst('spark', x, y + 0.3, z, Math.min(14, dv * 1.6 | 0), 2, 1, 3); if (dv > 5) { G.fx.burst('glass', x, y + 0.6, z, 14, 1.6, 1, 3); G.fx.burst('smoke', x, y, z, 5, 1, 1); } }
    if (pl) { G.cam.shake = Math.min(1, G.cam.shake + dv * 0.05); if (dv > 7 && !v.body.boat) G.player.hurt((dv - 7) * 2.1, 'batida'); if (v.body.moto && dv > 8) G.player.eject(v, dv); G.missions.onEvent('crash', { dv }); }
    const ov = other && this.list.find((q) => q.body === other); if (ov && pl && dv > 2 && ov.driver) { G.police.crime(ov.driver === 'cop' ? 16 : 5, v.pos, ov.driver === 'cop' ? 'Colisão com viatura' : 'Colisão'); if (ov.ai) ov.ai.anger = 5; G.peds.alarm(x, z, 22, 6); }
    if (v.ai && dv > 2.5) v.ai.stun = 1.4;
  }
  update(dt) {
    const G = this.G, P = G.player.pos, L = this.list, n = Math.max(1, Math.min(8, Math.ceil(dt * 118))), h = dt / n;
    for (const v of L) { v.age += dt; const b = v.body; b.wet = G.sky.wet; v.dist = Math.hypot(v.pos.x - P.x, v.pos.z - P.z); if (!v.driver) { b.input.throttle = b.input.brake = b.input.steer = 0; b.input.hand = !b.boat; } b.engineOn = v.health > 0 && v.fuel > 0 && !v.flooded && !!v.driver; }
    for (let s = 0; s < n; s++) {
      for (const v of L) { if (v.dist > 160 && s % 2) continue; v.body.step(v.dist > 160 ? h * (s + 1 < n || n === 1 ? (n === 1 ? 1 : 2) : 1) : h); v.body.collideStatic(G.world); }
      for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) VehicleBody.pair(L[i].body, L[j].body);
    }
    const night = G.sky.night > 0.35 || G.sky.rain > 0.4;
    for (const v of [...L]) {
      const b = v.body, s = v.spec, pl = v === G.player.vehicle, near = v.dist < 110;
      // combustível: consumo por potência
      if (pl && b.engineOn) { v.fuel = Math.max(0, v.fuel - dt * (0.006 + b.input.throttle * s.power * 1.15e-7 + Math.abs(b.speed) * 0.0006)); if (v.fuel === 0 && !v.warn) { v.warn = true; G.ui.toast('Tanque vazio. Use um galão (I) ou empurre a sorte a pé.', 'bad'); } if (v.fuel > 0) v.warn = false; }
      // água
      if (!b.boat) { const wd = WATER - (v.pos.y - 0.3); if (wd > 0 && terrainHeight(v.pos.x, v.pos.z) < WATER) { if (!v.sunk && near) { G.audio.play('splash', { pos: v.pos, gain: 1 }); G.fx.burst('splash', v.pos.x, WATER + 0.2, v.pos.z, 34, 2.4, 2.4, 7); } v.sunk += dt; b.vel.multiplyScalar(Math.exp(-2.2 * dt)); b.ang.multiplyScalar(Math.exp(-2 * dt)); if (v.sunk < 5) b.vel.y += (clamp(wd - 0.2, -0.5, 1) * 14 + 9.0) * dt * clamp(1 - v.sunk / 5, 0, 1); if (v.sunk > 1.6) v.flooded = true; if (v.sunk > 30 && !pl) { v.owned ? this.G.economy.lost(v) : 0; this.remove(v); continue; } } }
      const lights = night && !!v.driver || v.lights; if (v.dist < 420) { v.model.root.visible = true; v.model.setDist(pl ? 0 : v.dist); v.model.update(b, lights, !!v.driver && (b.input.brake > 0.1 && b.speed > 0.5 || b.input.hand && pl), v.siren, G.time); v.lit = lights; } else v.model.root.visible = false;
      if (!near) continue;
      if (b.boat && b.grounded) for (let k = 0; k < 7; k++) { if (Math.random() > b.vel.length() * 0.06) continue; const bx = v.pos.x - b.fx * s.L * 0.48 + (Math.random() - 0.5) * 1.6 * Math.abs(b.fz), bz = v.pos.z - b.fz * s.L * 0.48 + (Math.random() - 0.5) * 1.6 * Math.abs(b.fx), y = waveHeight(bx, bz, performance.now() / 1000); G.fx.emit('splash', bx, y + 0.1, bz, 0, 1.5 + b.vel.length() * 0.12, 0, 1.6, 1.1); if (b.vel.length() > 8) for (const q of [-1, 1]) G.fx.emit('splash', v.pos.x + b.fx * s.L * 0.2 + b.fz * q * s.W * 0.5, y + 0.2, v.pos.z + b.fz * s.L * 0.2 - b.fx * q * s.W * 0.5, b.fz * q * 3, 1.6, -b.fx * q * 3, 1.2, 0.5); }
      if (!b.boat && b.sleep < 0.5) for (const w of b.wheels) { const sp = Math.abs(b.speed); if (w.contact && w.slip > 0.35 && b.surface === 'road') { G.fx.skid(w, w.slip * (1 - b.wet * 0.7), v.id === 'jamanta' ? 0.17 : 0.11); if (Math.random() < dt * 26 * w.slip && b.wet < 0.5) G.fx.emit('smoke', w.gx, w.gy + 0.2, w.gz, 0, 0.3, 0, 1.2); } else w.sk = null; if (w.contact && sp > 5 && (b.surface === 'grass' || b.surface === 'sand') && Math.random() < dt * 9) G.fx.emit('dust', w.gx, w.gy + 0.15, w.gz, 0, 0.5, 0, 1.1); if (w.contact && b.wet > 0.4 && sp > 9 && !w.front && Math.random() < dt * 22) G.fx.emit('spray', w.gx, w.gy + 0.2, w.gz, b.vel.x * 0.3, 0.8, b.vel.z * 0.3, 1.1); }
      if (v.health < 38 && Math.random() < dt * (v.health < 12 ? 16 : 6)) G.fx.emit(v.health < 14 ? 'dark' : 'smoke', v.pos.x + b.fx * s.L * 0.36, v.pos.y + 0.55, v.pos.z + b.fz * s.L * 0.36, b.vel.x * 0.5, 0.8, b.vel.z * 0.5, 1.2);
      if (pl && v.health === 0 && !v.deadMsg) { v.deadMsg = true; G.ui.toast('Motor fundido. Saia e procure outro veículo ou use um kit de reparo.', 'bad'); }
      if (b.upY < 0.25 && b.vel.length() < 1.5 && pl) { v.flip = (v.flip || 0) + dt; if (v.flip > 1.2) G.ui.hint('X — desvirar o veículo'); } else v.flip = 0;
    }
  }
  nearest(x, z, r, f = () => true) { let b = null, bd = r; for (const v of this.list) { if (!f(v)) continue; const e = v.body.obb, dx = x - e.x, dz = z - e.z, lx = Math.abs(dx * e.c - dz * e.s), lz = Math.abs(dx * e.s + dz * e.c), q = Math.hypot(Math.max(0, lx - e.hx), Math.max(0, lz - e.hz)); if (q < bd) { bd = q; b = v; } } return b; }
  surf(v) { return surfaceAt(v.pos.x, v.pos.z); }
}
