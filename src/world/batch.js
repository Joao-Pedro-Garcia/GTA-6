// Acumulador de geometria por material; gera malhas únicas por região (poucas draw calls).
import * as THREE from 'three';
import { ASSETS } from './assets.js';
const col = new THREE.Color();
export class Batch {
  constructor() { this.b = new Map(); this.ox = 0; this.oy = 0; this.oz = 0; this.c = 1; this.s = 0; }
  at(x, y, z, yaw = 0) { this.ox = x; this.oy = y; this.oz = z; this.c = Math.cos(yaw); this.s = Math.sin(yaw); this.yaw = yaw; return this; }
  buf(m) { let b = this.b.get(m); if (!b) this.b.set(m, (b = { p: [], n: [], u: [], c: [], i: [] })); return b; }
  world(x, z) { return [this.ox + x * this.c + z * this.s, this.oz - x * this.s + z * this.c]; }
  v(b, x, y, z, nx, ny, nz, u, v, r, g, bl) { b.p.push(this.ox + x * this.c + z * this.s, this.oy + y, this.oz - x * this.s + z * this.c); b.n.push(nx * this.c + nz * this.s, ny, -nx * this.s + nz * this.c); b.u.push(u, v); b.c.push(r, g, bl); }
  // quad com cantos a,b,c,d (anti-horário visto de fora)
  quad(m, a, b, c, d, uv, color = 0xffffff) {
    const B = this.buf(m), k = B.p.length / 3; col.set(color);
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const [u0, v0, u1, v1] = uv || [0, 0, 1, 1];
    this.v(B, ...a, nx, ny, nz, u0, v0, col.r, col.g, col.b); this.v(B, ...b, nx, ny, nz, u1, v0, col.r, col.g, col.b); this.v(B, ...c, nx, ny, nz, u1, v1, col.r, col.g, col.b); this.v(B, ...d, nx, ny, nz, u0, v1, col.r, col.g, col.b);
    B.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  // caixa com UV em metros (us/vs = metros por repetição); y0 = base
  box(m, x, y0, z, w, h, d, color = 0xffffff, us = 4, vs = us, o = {}) {
    const a = x - w / 2, b = x + w / 2, c = z - d / 2, e = z + d / 2, y1 = y0 + h, uo = o.uo || 0, V0 = o.v0 ?? y0 / vs, V1 = V0 + h / vs, U = (l) => (o.fit ? Math.max(1, Math.round(l / us)) : l / us);
    if (!o.noSides) {
      this.quad(m, [a, y0, e], [b, y0, e], [b, y1, e], [a, y1, e], [uo, V0, uo + U(w), V1], color);
      this.quad(m, [b, y0, c], [a, y0, c], [a, y1, c], [b, y1, c], [uo, V0, uo + U(w), V1], color);
      this.quad(m, [b, y0, e], [b, y0, c], [b, y1, c], [b, y1, e], [uo, V0, uo + U(d), V1], color);
      this.quad(m, [a, y0, c], [a, y0, e], [a, y1, e], [a, y1, c], [uo, V0, uo + U(d), V1], color);
    }
    if (o.top !== false) this.quad(o.topMat || m, [a, y1, e], [b, y1, e], [b, y1, c], [a, y1, c], [0, 0, w / us, d / us], o.topColor ?? color);
    if (o.bottom) this.quad(m, [a, y0, c], [b, y0, c], [b, y0, e], [a, y0, e], [0, 0, w / us, d / us], color);
  }
  cyl(m, x, y0, z, r0, r1, h, seg = 8, color = 0xffffff, cap = true) {
    const B = this.buf(m), k = B.p.length / 3; col.set(color); const sl = (r0 - r1) / h;
    for (let i = 0; i <= seg; i++) { const a = (i / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), l = Math.hypot(1, sl);
      this.v(B, x + c * r0, y0, z + s * r0, c / l, sl / l, s / l, i / seg * 2, 0, col.r, col.g, col.b); this.v(B, x + c * r1, y0 + h, z + s * r1, c / l, sl / l, s / l, i / seg * 2, h / 2, col.r, col.g, col.b); }
    for (let i = 0; i < seg; i++) { const j = k + i * 2; B.i.push(j, j + 1, j + 3, j, j + 3, j + 2); }
    if (cap && r1 > 0.01) { const q = B.p.length / 3; this.v(B, x, y0 + h, z, 0, 1, 0, 0.5, 0.5, col.r, col.g, col.b); for (let i = 0; i <= seg; i++) { const a = (i / seg) * Math.PI * 2; this.v(B, x + Math.cos(a) * r1, y0 + h, z + Math.sin(a) * r1, 0, 1, 0, 0.5 + Math.cos(a) * 0.5, 0.5 + Math.sin(a) * 0.5, col.r, col.g, col.b); } for (let i = 1; i <= seg; i++) B.i.push(q, q + i + 1, q + i); }
  }
  // insere um modelo do Blender na posição/rotação atual; tint multiplica a cor
  asset(name, x = 0, y = 0, z = 0, yaw = 0, s = 1, tint) {
    if (!ASSETS.has(name)) { console.info('modelo ausente:', name); return this; }
    const S = [this.ox, this.oy, this.oz, this.c, this.s], [wx, wz] = this.world(x, z), y0 = this.oy + y, a = Math.atan2(this.s, this.c) + yaw; this.ox = wx; this.oy = y0; this.oz = wz; this.c = Math.cos(a); this.s = Math.sin(a); if (tint !== undefined) col.set(tint); else col.setRGB(1, 1, 1);
    for (const { m, g } of ASSETS.get(name)) { const B = this.buf(m), k = B.p.length / 3, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, C = g.attributes.color; for (let i = 0; i < P.count; i++) this.v(B, P.getX(i) * s, P.getY(i) * s, P.getZ(i) * s, N.getX(i), N.getY(i), N.getZ(i), U.getX(i), U.getY(i), C.getX(i) * col.r, C.getY(i) * col.g, C.getZ(i) * col.b); const I = g.index.array; for (let i = 0; i < I.length; i++) B.i.push(I[i] + k); }
    [this.ox, this.oy, this.oz, this.c, this.s] = S; return this;
  }
  // tubo contínuo por centros {x,y,z,r}
  tube(m, P, seg = 8, color = 0xffffff) {
    const B = this.buf(m), k = B.p.length / 3; col.set(color); let L = 0;
    P.forEach((p, i) => { if (i) L += Math.hypot(p.x - P[i - 1].x, p.y - P[i - 1].y, p.z - P[i - 1].z); for (let j = 0; j <= seg; j++) { const a = (j / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); this.v(B, p.x + c * p.r, p.y, p.z + s * p.r, c, 0.05, s, (j / seg) * 2, L / 1.2, col.r, col.g, col.b); } });
    for (let i = 0; i < P.length - 1; i++) for (let j = 0; j < seg; j++) { const a = k + i * (seg + 1) + j, b = a + seg + 1; B.i.push(a, b, b + 1, a, b + 1, a + 1); }
  }
  // telhado de quatro águas / duas águas
  hip(m, x, y, z, w, d, h, color, ridge = 0.4, over = 0.6) {
    const a = x - w / 2 - over, b = x + w / 2 + over, c = z - d / 2 - over, e = z + d / 2 + over, t = y + h, us = 2.4;
    const long = w >= d, rl = (long ? w : d) * ridge / 2, p = long ? [x - rl, t, z] : [x, t, z - rl], q = long ? [x + rl, t, z] : [x, t, z + rl];
    const L = Math.hypot((long ? d : w) / 2, h) / us;
    if (long) { this.quad(m, [a, y, e], [b, y, e], q, p, [0, 0, w / us, L], color); this.quad(m, [b, y, c], [a, y, c], p, q, [0, 0, w / us, L], color); this.tri(m, [b, y, e], [b, y, c], q, color, d / us, L); this.tri(m, [a, y, c], [a, y, e], p, color, d / us, L); }
    else { this.quad(m, [b, y, e], [b, y, c], p, q, [0, 0, d / us, L], color); this.quad(m, [a, y, c], [a, y, e], q, p, [0, 0, d / us, L], color); this.tri(m, [a, y, e], [b, y, e], q, color, w / us, L); this.tri(m, [b, y, c], [a, y, c], p, color, w / us, L); }
    this.quad('plaster', [a, y, c], [b, y, c], [b, y, e], [a, y, e], [0, 0, 4, 4], 0xe8e2d6);
  }
  tri(m, a, b, c, color, uw = 1, vh = 1) {
    const B = this.buf(m), k = B.p.length / 3; col.set(color); const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    this.v(B, ...a, nx, ny, nz, 0, 0, col.r, col.g, col.b); this.v(B, ...b, nx, ny, nz, uw, 0, col.r, col.g, col.b); this.v(B, ...c, nx, ny, nz, uw / 2, vh, col.r, col.g, col.b); B.i.push(k, k + 1, k + 2);
  }
  geometry(m) {
    const b = this.b.get(m), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(b.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3)); g.setIndex(b.i); return g;
  }
  meshes(M, { cast = true, receive = true } = {}) {
    const out = []; for (const [m, b] of this.b) { if (!b.i.length) continue; const g = this.geometry(m); g.computeBoundingSphere(); const me = new THREE.Mesh(g, M[m]); me.castShadow = cast && !['mark', 'pool', 'neon', 'glassy', 'poolWater', 'lawn', 'walk', 'promenade'].includes(m); me.receiveShadow = receive && m !== 'pool' && m !== 'neon'; if (m === 'pool') me.renderOrder = 2; me.matrixAutoUpdate = false; me.name = m; out.push(me); } return out;
  }
}
