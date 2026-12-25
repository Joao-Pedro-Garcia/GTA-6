// Protótipos de objetos repetidos (instanciados por região).
import { Batch } from './batch.js';
import { rng } from '../util.js';
import * as THREE from 'three';
const G = 0x3a4046;
function build(fn, M, opt) { const b = new Batch(); fn(b); return b.meshes(M, opt).map((m) => ({ g: m.geometry, m: m.material, cast: m.castShadow, name: m.name })); }
function frond(b, x, y, z, a, len, droop, w, tint) { // folha de palmeira em 4 segmentos com queda
  const c = Math.cos(a), s = Math.sin(a), n = 4; let px = x, py = y, pz = z, an = 0.55;
  for (let i = 0; i < n; i++) { const l = len / n, qx = px + c * Math.cos(an) * l, qz = pz + s * Math.cos(an) * l, qy = py + Math.sin(an) * l; const hw = w * 0.5, u0 = i / n, u1 = (i + 1) / n;
    for (const sd of [-1, 1]) { const ex = -s * hw * sd, ez = c * hw * sd, dy = -hw * 0.45; const A = [px, py, pz], B = [qx, qy, qz], D = [qx + ex, qy + dy, qz + ez], E = [px + ex, py + dy, pz + ez]; const v1 = 0.5 + sd * 0.5; sd > 0 ? b.quad('palm', E, D, B, A, [u0, v1, u1, 0.5], tint) : b.quad('palm', A, B, D, E, [u0, 0.5, u1, v1], tint); }
    px = qx; py = qy; pz = qz; an -= droop; }
}
export function createProps(M) {
  const P = {};
  const palm = (h, bend, seed) => build((b) => { const r = rng(seed), n = 7; let x = 0, y = 0;
    for (let i = 0; i < n; i++) { const t = (i + 1) / n, nx = bend * t * t, l = h / n; b.cyl('bark', (x + nx) / 2, y, 0, 0.24 - 0.012 * i + (i ? 0 : 0.09), 0.235 - 0.012 * (i + 1), l + 0.05, 7, 0xd8c8b0, false); x = nx; y += l; }
    b.cyl('bark', x, y - 0.5, 0, 0.18, 0.3, 0.7, 7, 0x9aa66a); for (let i = 0; i < 15; i++) frond(b, x, y, 0, (i / 15) * 6.28 * 2.6 + r() * 0.3, 2.9 + r() * 0.9, 0.36 + (i / 15) * 0.26, 1.15, [0xffffff, 0xe6f0c8, 0xd8e4b0][i % 3]);
    for (let i = 0; i < 4; i++) b.cyl('paint', x + Math.cos(i * 1.6) * 0.3, y - 0.45, Math.sin(i * 1.6) * 0.3, 0.1, 0.13, 0.22, 5, 0x6b5a2a); }, M);
  P.palmA = palm(8.5, 1.1, 1); P.palmB = palm(6.2, -0.7, 2); P.palmC = palm(11.5, 1.8, 3);
  const tree = (h, rad, n, seed, tint) => build((b) => { const r = rng(seed); b.cyl('bark', 0, 0, 0, 0.32, 0.2, h * 0.6, 7, 0xffffff, false);
    for (let i = 0; i < 4; i++) { const a = i * 1.6 + r(); b.quad('bark', [0, h * 0.42, 0], [0.12, h * 0.42, 0.05], [Math.cos(a) * rad * 0.6, h * 0.78, Math.sin(a) * rad * 0.6], [Math.cos(a) * rad * 0.6 - 0.05, h * 0.78, Math.sin(a) * rad * 0.6], [0, 0, 1, 1], 0xffffff); }
    const B = b.buf('leaves'), c = new THREE.Color(); for (let i = 0; i < n; i++) { const u = r() * 2 - 1, a = r() * 6.28, q = Math.pow(r(), 0.4), s = Math.sqrt(1 - u * u) * q * rad, x = Math.cos(a) * s, z = Math.sin(a) * s, y = h * 0.82 + u * q * rad * 0.68, w = 0.75 + r() * 0.6; c.set(tint).multiplyScalar(0.62 + (y - h * 0.5) / h * 0.75 + r() * 0.15);
      const yaw = r() * 6.28, pit = r() * 3, ax = [Math.cos(yaw) * w, 0, Math.sin(yaw) * w], up = [-Math.sin(yaw) * Math.sin(pit) * w, Math.cos(pit) * w, Math.cos(yaw) * Math.sin(pit) * w], k = B.p.length / 3, L = Math.hypot(x, y - h * 0.7, z) || 1, nn = [x / L, (y - h * 0.7) / L * 0.8 + 0.35, z / L];
      for (const [e, f] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) b.v(B, x + ax[0] * e + up[0] * f, y + up[1] * f, z + ax[2] * e + up[2] * f, ...nn, (e + 1) / 2, (f + 1) / 2, c.r, c.g, c.b); B.i.push(k, k + 1, k + 2, k, k + 2, k + 3); } }, M);
  P.treeA = tree(7.5, 3, 80, 4, 0xffffff); P.treeB = tree(5.6, 2.3, 60, 5, 0xe8f2b8); P.treeC = tree(10, 3.5, 100, 6, 0xc4e0b4);
  P.bush = build((b) => { const r = rng(8), B = b.buf('leaves'); for (let i = 0; i < 16; i++) { const a = r() * 6.28, d = r() * 0.6, x = Math.cos(a) * d, z = Math.sin(a) * d, w = 0.6, k = B.p.length / 3, sh = 0.6 + r() * 0.5; for (const [e, f] of [[-1, 0], [1, 0], [1, 1.6], [-1, 1.6]]) b.v(B, x + Math.cos(a * 3) * w * e, f * w, z + Math.sin(a * 3) * w * e, x * 0.5, 0.85, z * 0.5, (e + 1) / 2, f / 1.6, sh, sh, sh); B.i.push(k, k + 1, k + 2, k, k + 2, k + 3); } }, M);
  P.flower = build((b) => { const r = rng(9), B = b.buf('leaves'); for (let i = 0; i < 9; i++) { const a = r() * 6.28, x = Math.cos(a) * 0.4, z = Math.sin(a) * 0.4, k = B.p.length / 3; for (const [e, f] of [[-1, 0], [1, 0], [1, 1.4], [-1, 1.4]]) b.v(B, x + Math.cos(a * 3) * 0.45 * e, f * 0.45, z + Math.sin(a * 3) * 0.45 * e, 0, 1, 0, (e + 1) / 2, f / 1.4, 1.6, 0.55, 1.1); B.i.push(k, k + 1, k + 2, k, k + 2, k + 3); } }, M);
  P.lamp = build((b) => { b.cyl('paint', 0, 0, 0, 0.16, 0.13, 0.7, 8, G); b.cyl('paint', 0, 0.7, 0, 0.085, 0.06, 6.6, 8, G); for (let i = 0; i < 4; i++) { const t = i / 4; b.box('paint', 0, 7.2 + Math.sin(t * 1.5) * 0.45, 0.25 + t * 1.7, 0.09, 0.09, 0.48, G); } b.box('paint', 0, 7.52, 2.2, 0.34, 0.12, 0.8, G); b.box('lampGlow', 0, 7.46, 2.2, 0.26, 0.06, 0.66, 0xffffff); }, M);
  P.lampPool = build((b) => { b.quad('pool', [-7, 0.09, 9.2], [7, 0.09, 9.2], [7, 0.09, -4.8], [-7, 0.09, -4.8]); }, M);
  P.bench = build((b) => { for (const z of [-0.18, 0, 0.18]) b.box('wood', 0, 0.45, z, 1.7, 0.05, 0.14); for (const y of [0.62, 0.8]) b.box('wood', 0, y, -0.32, 1.7, 0.13, 0.04); for (const x of [-0.7, 0.7]) { b.box('paint', x, 0, 0, 0.06, 0.46, 0.5, G); b.box('paint', x, 0.45, -0.3, 0.06, 0.5, 0.05, G); } }, M);
  P.bin = build((b) => { b.cyl('paint', 0, 0, 0, 0.26, 0.3, 0.85, 10, 0x2f6b5a); b.cyl('paint', 0, 0.85, 0, 0.32, 0.22, 0.14, 10, 0x24282c); }, M);
  P.hydrant = build((b) => { b.cyl('paint', 0, 0, 0, 0.17, 0.15, 0.62, 8, 0xd8a52a); b.cyl('paint', 0, 0.62, 0, 0.16, 0.05, 0.16, 8, 0xb8322a); b.box('paint', 0, 0.36, 0, 0.5, 0.13, 0.13, 0xd8a52a); }, M);
  P.sign = build((b) => { b.cyl('steel', 0, 0, 0, 0.035, 0.035, 2.4, 6, 0xb0b4b8); b.box('paint', 0, 2.3, 0.03, 0.95, 0.26, 0.03, 0x1f6b48); b.box('paint', 0, 1.7, 0.03, 0.5, 0.5, 0.03, 0xe8e6df); b.box('paint', 0, 1.78, 0.05, 0.36, 0.1, 0.02, 0xb02a2a); }, M);
  P.umbrella = build((b) => { b.cyl('paint', 0, 0, 0, 0.03, 0.03, 2.3, 6, 0xeeeeee); const cs = [0xe8574a, 0xf7f3e8]; for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283, c = ((i + 1) / 10) * 6.283, p = [Math.cos(a) * 1.35, 1.95, Math.sin(a) * 1.35], q = [Math.cos(c) * 1.35, 1.95, Math.sin(c) * 1.35]; b.tri('paint', q, p, [0, 2.45, 0], cs[i % 2]); b.tri('paint', p, q, [0, 2.42, 0], cs[i % 2]); }
    for (const x of [-0.95, 0.95]) { b.box('wood', x, 0.3, 0.3, 0.62, 0.07, 1.4, 0xf2ead8); b.box('wood', x, 0.36, -0.55, 0.62, 0.5, 0.08, 0xf2ead8); for (const z of [-0.3, 0.9]) b.box('wood', x, 0, z, 0.55, 0.3, 0.06, 0xf2ead8); } }, M);
  P.cone = build((b) => { b.box('paint', 0, 0, 0, 0.42, 0.04, 0.42, 0x222222); b.cyl('paint', 0, 0.04, 0, 0.15, 0.03, 0.62, 10, 0xf06a1c); b.cyl('paint', 0, 0.3, 0, 0.105, 0.078, 0.14, 10, 0xffffff, false); }, M);
  P.fence = build((b) => { for (const x of [-1.5, 0, 1.5]) b.box('wood', x, 0, 0, 0.14, 1.25, 0.14, 0xd8c8b0); for (const y of [0.45, 0.95]) b.box('wood', 0, y, 0, 3.1, 0.12, 0.06, 0xd8c8b0); }, M);
  P.crop = build((b) => { const B = b.buf('leaves'); for (let i = 0; i < 5; i++) for (const a of [0.3, 1.8]) { const x = (i - 2) * 0.9, k = B.p.length / 3; for (const [e, f] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) b.v(B, x + Math.cos(a) * 0.55 * e, f * 1.15, Math.sin(a) * 0.55 * e, 0, 1, 0, (e + 1) / 2, f, 1.25, 1.15, 0.6); B.i.push(k, k + 1, k + 2, k, k + 2, k + 3); } }, M);
  P.rock = build((b) => { const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position, B = b.buf('concrete'), r = rng(3); const map = new Map(); for (let i = 0; i < p.count; i++) { const k = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(2)).join(); if (!map.has(k)) map.set(k, 0.75 + r() * 0.5); const s = map.get(k); p.setXYZ(i, p.getX(i) * s, p.getY(i) * s * 0.7 + 0.2, p.getZ(i) * s); } g.computeVertexNormals(); const n = g.attributes.normal; for (let i = 0; i < p.count; i++) { b.v(B, p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i), p.getX(i), p.getZ(i), 0.75, 0.72, 0.68); B.i.push(i); } }, M);
  return P;
}
// [raio do colisor, altura, força de quebra (0 = sólido)]
export const PROP_COL = { palmA: [0.28, 8], palmB: [0.28, 6], palmC: [0.3, 10], treeA: [0.34, 5], treeB: [0.3, 4], treeC: [0.4, 6], lamp: [0.14, 7, 7000], bin: [0.3, 1, 900], hydrant: [0.2, 0.8, 2500], sign: [0.06, 2.4, 1500], bench: [0.6, 0.9, 2500], umbrella: [0.1, 2.2, 600], cone: [0.2, 0.7, 60], fence: [1.2, 1.2, 1800], rock: [0.9, 1.2] };
