// Câmera em terceira pessoa: órbita suave, anticolisão, perseguição de veículos, capô, tremor e FOV dinâmico.
import * as THREE from 'three';
import { clamp, damp, dampAngle, wrapAngle } from '../util.js';
import { terrainHeight, WATER } from '../world/map.js';
export class Cam {
  constructor(G) { this.G = G; this.c = G.camera; this.yaw = 0; this.pitch = 0.18; this.dist = 4; this.t = new THREE.Vector3(); this.shake = 0; this.view = 0; this.idle = 9; this.fov = 62; this.cine = null; this.d = 4; }
  snap(y) { this.yaw = y; this.pitch = 0.16; this.first = true; } enter() { this.idle = 9; } exit() { this.pitch = 0.2; }
  update(dt) {
    const G = this.G, P = G.player, I = G.input, v = P.vehicle, c = this.c; this.shake = Math.max(0, this.shake - dt * 1.8);
    if (this.cine) { const q = this.cine; q.t += dt; q.fn(c, q.t, dt); return; }
    if (G.control && I.pressed('view')) this.view = (this.view + 1) % 3; const lx = I.look.x, ly = I.look.y; if (G.control) { this.yaw -= lx; this.pitch = clamp(this.pitch + ly * (G.settings.invert ? -1 : 1), -0.55, 1.25); } if (Math.abs(lx) + Math.abs(ly) > 0.0006) this.idle = 0; else this.idle += dt;
    let h, want, fov = G.settings.fov, tx, ty, tz, yaw = this.yaw;
    if (v) {
      const b = v.body, sp = b.vel.length(), s = v.spec; if (this.idle > 1.1 && sp > 2) { let a = b.yaw; if (sp > 5 && !b.moto) { const va = Math.atan2(b.vel.x, b.vel.z); if (Math.abs(wrapAngle(va - b.yaw)) < 1.2) a = b.yaw + wrapAngle(va - b.yaw) * 0.45; } if (b.speed < -2) a = b.yaw; this.yaw = dampAngle(this.yaw, a, 3.2 + sp * 0.03, dt); this.pitch = damp(this.pitch, 0.17, 1.6, dt); } yaw = I.back ? b.yaw + Math.PI : this.yaw;
      if (this.view === 2) { c.position.set(0, s.H - b.comY + (b.moto ? 0.42 : 0.12), b.moto ? 0.25 : s.L * 0.1).applyQuaternion(b.quat).add(b.pos); const dir = new THREE.Vector3(Math.sin(yaw), -this.pitch * 0.5 + 0.06, Math.cos(yaw)); c.up.set(0, 1, 0); c.lookAt(c.position.clone().add(dir)); this.setFov(fov + 8 + sp * 0.22, dt); this.jit(sp); this.first = true; return; }
      h = s.H * 0.72 + 0.35; want = (s.L * 0.92 + 2.3) * (this.view === 1 ? 1.5 : 1) + sp * 0.035; tx = b.pos.x; ty = b.pos.y - b.comY + h; tz = b.pos.z; fov += clamp(sp * 0.34, 0, 20);
    } else { h = P.state === 'swim' ? 1.5 : P.crouch ? 1.05 : 1.55; want = [3.5, 5.4, 2.1][this.view]; const rs = Math.cos(yaw) * -0.42, rz = Math.sin(yaw) * 0.42; tx = P.pos.x + rs; ty = P.pos.y + h; tz = P.pos.z + rz; const hs = Math.hypot(P.vel.x, P.vel.z); if (hs > 6) fov += 5; if (this.idle > 2.5 && hs > 2 && Math.abs(I.x) > 0.3) this.yaw = dampAngle(this.yaw, P.yaw, 0.7, dt); }
    const k = this.first ? 1e3 : v ? 26 : 17; this.t.set(damp(this.t.x, tx, k, dt), damp(this.t.y, ty, this.first ? 1e3 : 11, dt), damp(this.t.z, tz, k, dt)); if (v) { this.t.x = tx; this.t.z = tz; } this.first = false; const cp = Math.cos(this.pitch), dx = -Math.sin(yaw) * cp, dy = Math.sin(this.pitch), dz = -Math.cos(yaw) * cp;
    const hit = G.world.ray(this.t.x, this.t.y, this.t.z, dx, dy, dz, want + 0.35) - 0.35, D = Math.max(0.45, Math.min(want, hit)); this.d = D < this.d ? damp(this.d, D, 24, dt) : damp(this.d, D, 4.5, dt); this.d = Math.min(this.d, D + 0.2); c.position.set(this.t.x + dx * this.d, this.t.y + dy * this.d, this.t.z + dz * this.d); const g = Math.max(terrainHeight(c.position.x, c.position.z) + 0.3, WATER + 0.45); if (c.position.y < g) c.position.y = g; c.up.set(0, 1, 0); c.lookAt(this.t); P.char.root.visible = this.d > 0.75; this.setFov(fov, dt); this.jit(v ? v.body.vel.length() : 0);
  }
  setFov(f, dt) { this.fov = damp(this.fov, f, 5, dt); if (Math.abs(this.c.fov - this.fov) > 0.02) { this.c.fov = this.fov; this.c.updateProjectionMatrix(); } }
  jit(sp) { const a = this.shake * 0.05 * (this.G.settings.shake ? 1 : 0) + (sp > 35 ? (sp - 35) * 0.0002 : 0); if (a) { this.c.position.x += (Math.random() - 0.5) * a * 2; this.c.position.y += (Math.random() - 0.5) * a * 2; this.c.rotateZ((Math.random() - 0.5) * a * 0.4); } }
}
