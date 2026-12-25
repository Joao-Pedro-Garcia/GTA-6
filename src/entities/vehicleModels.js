// Modelos 3D dos veículos: carroceria em loft (com caixas de roda recortadas), cabine, interior, faróis e danos.
import * as THREE from 'three';
import { Batch } from '../world/batch.js';
import { hull } from '../world/city.js';
import { lerp, clamp } from '../util.js';
const std = (o) => new THREE.MeshStandardMaterial(o);
let MAT = null; const paints = new Map(), cache = new Map();
export function vehicleMaterials() {
  return (MAT ||= { trim: std({ vertexColors: true, roughness: 0.55, metalness: 0.15 }), chrome: std({ vertexColors: true, roughness: 0.2, metalness: 0.95 }), glass: std({ color: 0x223038, roughness: 0.04, metalness: 0.6, transparent: true, opacity: 0.7, side: THREE.DoubleSide }), wheel: std({ vertexColors: true, roughness: 0.6, metalness: 0.3 }),
    headOff: std({ color: 0xe8eef2, roughness: 0.1, metalness: 0.4 }), headOn: std({ color: 0xffffff, emissive: 0xfff0d0, emissiveIntensity: 5 }), tailOff: std({ color: 0x6b0d0d, roughness: 0.2, emissive: 0xff1010, emissiveIntensity: 0.08 }), tailOn: std({ color: 0x8a1010, emissive: 0xff1818, emissiveIntensity: 1.3 }), brake: std({ color: 0xff2020, emissive: 0xff1c1c, emissiveIntensity: 5 }),
    sirR: std({ color: 0x5a0a0a, emissive: 0xff2020, emissiveIntensity: 0 }), sirB: std({ color: 0x0a145a, emissive: 0x2050ff, emissiveIntensity: 0 }), neon: new THREE.MeshBasicMaterial({ vertexColors: true }), wood: std({ vertexColors: true, roughness: 0.8 }), paint: null });
}
export function paintMat(c) { if (!paints.has(c)) paints.set(c, new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.32, metalness: 0.45, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.15, side: THREE.DoubleSide })); return paints.get(c); }

// interpola tabela [[t,v],...] com suavização
const tab = (T, t) => { if (t <= T[0][0]) return T[0][1]; for (let i = 1; i < T.length; i++) if (t <= T[i][0]) { const k = (t - T[i - 1][0]) / (T[i][0] - T[i - 1][0]); return lerp(T[i - 1][1], T[i][1], k * k * (3 - 2 * k)); } return T[T.length - 1][1]; };
// Perfis: t vai de 0 (traseira) a 1 (dianteira). deck = topo da lataria; cab = [t0 base traseira, t1 teto tras., t2 teto diant., t3 base diant.]
const SHAPE = {
  sport: { deck: [[0, 0.8], [0.06, 0.86], [0.2, 0.84], [0.45, 0.78], [0.66, 0.74], [0.9, 0.58], [1, 0.44]], wid: [[0, 0.86], [0.1, 0.99], [0.25, 1], [0.5, 0.94], [0.8, 0.99], [0.95, 0.84], [1, 0.66]], cab: [0.08, 0.33, 0.47, 0.68], low: 0.17, spoiler: true, intr: 2 },
  cabrio: { deck: [[0, 0.76], [0.08, 0.84], [0.3, 0.83], [0.62, 0.8], [0.9, 0.68], [1, 0.52]], wid: [[0, 0.84], [0.12, 0.98], [0.5, 0.97], [0.85, 0.96], [1, 0.72]], cab: null, low: 0.19, intr: 2, wind: 0.6 },
  sedan: { deck: [[0, 0.88], [0.05, 0.98], [0.24, 0.97], [0.68, 0.93], [0.93, 0.82], [1, 0.62]], wid: [[0, 0.86], [0.08, 0.97], [0.5, 1], [0.9, 0.96], [1, 0.76]], cab: [0.13, 0.27, 0.53, 0.7], low: 0.21, intr: 4 },
  hatch: { deck: [[0, 0.86], [0.05, 0.96], [0.3, 0.97], [0.72, 0.95], [0.93, 0.84], [1, 0.62]], wid: [[0, 0.88], [0.08, 0.98], [0.5, 1], [0.9, 0.95], [1, 0.74]], cab: [0.0, 0.1, 0.54, 0.75], low: 0.2, intr: 4 },
  suv: { deck: [[0, 1.0], [0.05, 1.12], [0.3, 1.14], [0.7, 1.12], [0.94, 1.02], [1, 0.78]], wid: [[0, 0.92], [0.06, 0.98], [0.5, 1], [0.92, 0.97], [1, 0.82]], cab: [0.01, 0.07, 0.55, 0.71], low: 0.3, intr: 4, rails: true },
  pickup: { deck: [[0, 1.08], [0.4, 1.1], [0.72, 1.12], [0.95, 1.04], [1, 0.8]], wid: [[0, 0.95], [0.06, 0.98], [0.5, 1], [0.93, 0.98], [1, 0.84]], cab: [0.36, 0.4, 0.6, 0.73], low: 0.36, intr: 4, bed: true },
  van: { deck: [[0, 1.15], [0.6, 1.16], [0.82, 1.14], [0.95, 1.02], [1, 0.72]], wid: [[0, 0.96], [0.06, 0.99], [0.5, 1], [0.93, 0.97], [1, 0.8]], cab: [0, 0.02, 0.7, 0.9], low: 0.24, intr: 2, panel: true },
};
function loftBody(spec, S) { // geometria pintada, suave
  const { L, W, r, wb } = spec, NZ = 46, prof = 9, P = [], N = [], I = [], hw = W / 2, ar = r + 0.075, zw = wb / 2;
  const rows = []; for (let i = 0; i <= NZ; i++) { let z = -L / 2 + (L * i) / NZ; rows.push(z); }
  const yLow = (z) => { let y = S.low + 0.1 * Math.pow(Math.abs(z) / (L / 2), 6); for (const c of [zw, -zw]) { const d = Math.abs(z - c); if (d < ar) y = Math.max(y, r + Math.sqrt(ar * ar - d * d) * 0.98); } return y; };
  for (const c of [zw, -zw]) for (const d of [-ar, -ar * 0.94, -ar * 0.75, -ar * 0.4, 0, ar * 0.4, ar * 0.75, ar * 0.94, ar]) rows.push(c + d); rows.sort((a, b) => a - b);
  for (const z of rows) { const t = z / L + 0.5, w = hw * tab(S.wid, t), dk = tab(S.deck, t), lo = Math.min(yLow(z), dk - 0.06), mid = lerp(lo, dk, 0.55);
    const flare = [zw, -zw].reduce((a, c) => Math.max(a, 1 - Math.abs(z - c) / (ar * 1.5)), 0) * 0.035;
    const pr = [[w * 0.78, lo], [w * 0.97 + flare, lo + 0.015], [w + flare, lerp(lo, dk, 0.28)], [w + flare * 0.6, mid], [w * 0.985, lerp(lo, dk, 0.78)], [w * 0.95, dk - 0.05], [w * 0.86, dk - 0.008], [w * 0.5, dk + 0.022], [0, dk + 0.032]];
    for (const [x, y] of pr) P.push(x, y, z); for (let k = pr.length - 2; k >= 0; k--) P.push(-pr[k][0], pr[k][1], z); }
  const M = prof * 2 - 1; for (let i = 0; i < rows.length - 1; i++) for (let k = 0; k < M - 1; k++) { const a = i * M + k; I.push(a, a + 1, a + M, a + 1, a + M + 1, a + M); }
  const cap = (i, f) => { const o = i * M, c = P.length / 3; const y = (P[o * 3 + 1] + P[(o + prof - 1) * 3 + 1]) / 2; P.push(0, y, P[o * 3 + 2]); for (let k = 0; k < M - 1; k++) f ? I.push(c, o + k, o + k + 1) : I.push(c, o + k + 1, o + k); }; 
  const g0 = new THREE.BufferGeometry(); cap(rows.length - 1, false); cap(0, true); g0.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g0.setIndex(I); g0.computeVertexNormals(); void N; return g0;
}
function cabin(b, spec, S) {
  const { L, W, H } = spec, [t0, t1, t2, t3] = S.cab, z = (t) => (t - 0.5) * L, hw = W / 2 * 0.9, rw = W / 2 * 0.7, y0 = tab(S.deck, t0) - 0.02, y3 = tab(S.deck, t3) - 0.02, ym = tab(S.deck, (t1 + t2) / 2) - 0.03, yr = H;
  const A = [hw * 0.92, y0, z(t0)], B = [rw * 0.94, yr - 0.03, z(t1)], C = [rw, yr, z(t2)], D = [hw * 0.93, y3, z(t3)], E = [hw, ym, z(t1)], F = [hw, ym, z(t2)], m = (p) => [-p[0], p[1], p[2]];
  b.quad('glass', D, m(D), m(C), C); b.quad('glass', m(A), A, B, m(B));
  const zs = (z(t1) + z(t2)) / 2, E2 = [hw, ym, zs], B2 = [rw * 0.98, yr - 0.01, zs];
  for (const f of [(p) => p, m]) { const q = (m1, a, c, d, e, col) => (f === m ? b.quad(m1, f(c), f(a), f(e), f(d), null, col) : b.quad(m1, a, c, d, e, null, col)); const sm = S.panel ? 'paint' : 'glass';
    q('glass', F, E2, B2, C); q(sm, E2, E, B, B2); (f === m ? b.tri('glass', f(D), f(F), f(C)) : b.tri('glass', F, D, C)); (f === m ? b.tri(sm, f(E), f(A), f(B)) : b.tri(sm, A, E, B));
    // colunas
    const pil = (a, c, w) => { const o = 0.012, X = (p, dz) => { const s = f(p); return [s[0] + Math.sign(s[0]) * o, s[1] + 0.004, s[2] + dz]; }; f === m ? b.quad('paint', X(a, -w), X(a, w), X(c, w), X(c, -w)) : b.quad('paint', X(a, w), X(a, -w), X(c, -w), X(c, w)); }; pil(E2, B2, 0.045); pil(D, C, 0.05); pil(A, B, 0.07); if (S === SHAPE.suv || S === SHAPE.sedan) pil(E, B, 0.04); }
  // teto levemente abaulado
  const n = 5; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const P = (u, v) => { const zz = lerp(B[2] - 0.03, C[2] + 0.03, v), w = lerp(B[0], C[0], v) + 0.025; return [(u * 2 - 1) * w, lerp(B[1], C[1], v) + 0.012 + 0.045 * (1 - (u * 2 - 1) ** 2) * (1 - (v * 2 - 1) ** 4), zz]; }; b.quad('paint', P((j + 1) / n, i / n), P(j / n, i / n), P(j / n, (i + 1) / n), P((j + 1) / n, (i + 1) / n)); }
  if (S.rails) for (const s of [-1, 1]) b.box('chrome', s * rw * 0.9, yr + 0.03, (B[2] + C[2]) / 2, 0.05, 0.06, (C[2] - B[2]) * 0.86, 0xb8c0c4);
}
function interior(b, spec, S) {
  const { L, W } = spec, c = S.cab || [0.2, 0.3, 0.45, 0.62], z = (t) => (t - 0.5) * L, y = tab(S.deck, 0.5); b.box('trim', 0, S.low + 0.03, z((c[0] + c[3]) / 2), W * 0.8, 0.12, (c[3] - c[0]) * L * 0.92, 0x16181a);
  const fz = z(c[2]) - 0.45, col = 0x3a2f28; for (const x of [-0.38, 0.38]) for (const zz of S.intr > 2 ? [fz, fz - 0.95] : [fz]) { b.box('trim', x, y - 0.5, zz, 0.5, 0.16, 0.5, col); b.box('trim', x, y - 0.38, zz - 0.28, 0.48, 0.62, 0.13, col); b.box('trim', x, y + 0.24, zz - 0.28, 0.24, 0.16, 0.1, col); }
  const yd = Math.min(y, tab(S.deck, c[3] + 0.02)) - 0.3; b.box('trim', 0, yd, z(c[3]) - 0.42, W * 0.72, 0.2, 0.3, 0x1a1c1f); const g = b.buf('trim'); void g; b.cyl('trim', 0.38, y - 0.18, z(c[3]) - 0.55, 0.17, 0.17, 0.035, 12, 0x0c0d0e);
}
function details(b, spec, S) {
  const { L, W, wb, r } = spec, hw = W / 2, zf = L / 2, y = (t) => tab(S.deck, t), wf = hw * tab(S.wid, 0.985), wr = hw * tab(S.wid, 0.01), hy = lerp(S.low, y(0.99), 0.7), ty = lerp(S.low, y(0.01), 0.72), low = S === SHAPE.sport || S === SHAPE.cabrio;
  for (const s of [-1, 1]) {
    b.at(s * wf * 0.74, hy - 0.04, zf - 0.085, s * 0.35); b.box('head', 0, 0, 0, wf * 0.42, low ? 0.085 : 0.17, 0.16); b.box('chrome', 0, -0.02, -0.02, wf * 0.46, low ? 0.12 : 0.21, 0.15, 0x30353a);
    b.at(s * wr * 0.7, ty - 0.05, -zf + 0.05, -s * 0.2); b.box('tail', 0, 0, 0, wr * 0.46, low ? 0.08 : 0.17, 0.14); b.at(0, 0, 0);
    const mz = S.cab ? (S.cab[3] - 0.5) * L - 0.32 : (0.6 - 0.5) * L, my = y(0.62) + 0.06; b.box('trim', s * (hw + 0.09), my, mz, 0.2, 0.13, 0.09, 0x181a1c); b.box('trim', s * (hw - 0.02), my, mz, 0.12, 0.04, 0.04, 0x181a1c);
    // vãos das portas, maçanetas, soleira
    const dz = S.cab ? [(S.cab[3] - 0.5) * L - 0.22, ((S.cab[1] + S.cab[2]) / 2 - 0.5) * L, S.intr > 2 ? (S.cab[1] - 0.5) * L + 0.05 : null] : [0.45, -0.55]; const w2 = (z) => hw * tab(S.wid, z / L + 0.5);
    for (const z of dz) if (z !== null && Math.abs(Math.abs(z) - wb / 2) > r * 0.6) b.box('trim', s * (w2(z) + 0.002), S.low + 0.1, z, 0.012, y(z / L + 0.5) - S.low - 0.2, 0.014, 0x0a0a0b);
    for (const z of dz.slice(1)) if (z !== null) b.box('chrome', s * (w2(z) + 0.012), lerp(S.low, y(0.5), 0.76), z + 0.16, 0.03, 0.03, 0.15, 0xc8ced2);
    b.box('trim', s * hw * 0.955, S.low - 0.03, 0, 0.08, 0.1, wb - r * 2.5, 0x141516); b.cyl('chrome', s * wr * 0.55, S.low + 0.02, -zf - 0.01, 0.045, 0.045, 0.05, 8, 0x9aa0a4);
  }
  b.box('trim', 0, S.low + 0.06, zf - 0.09, wf * 1.45, (hy - S.low) * 0.62, 0.17, 0x101214); for (let k = 0; k < 3; k++) b.box('chrome', 0, S.low + 0.12 + k * (hy - S.low) * 0.17, zf - 0.075, wf * 1.1, 0.018, 0.16, 0x8a9298);
  b.box('trim', 0, S.low + 0.05, -zf + 0.08, wr * 1.6, 0.16, 0.18, 0x141618); b.box('trim', 0, ty - 0.24, -zf + 0.03, 0.4, 0.13, 0.1, 0xe8e8e0); b.box('trim', 0, S.low + 0.1, zf - 0.02, 0.4, 0.12, 0.05, 0xe8e8e0);
  // assoalho e caixas de roda
  b.box('trim', 0, S.low, 0, W * 0.72, 0.05, L * 0.9, 0x0c0d0e, 1, 1, { bottom: true }); for (const z of [wb / 2, -wb / 2]) b.box('trim', 0, S.low, z, W * 0.76, Math.min(r * 1.35, Math.min(y((z - r) / L + 0.5), y((z + r) / L + 0.5)) - S.low - 0.09), r * 2.1, 0x08090a);
  if (S.spoiler) { b.box('paint', 0, y(0.04) + 0.2, -zf + 0.22, W * 0.82, 0.035, 0.3); for (const s of [-0.55, 0.55]) b.box('trim', s, y(0.04), -zf + 0.24, 0.04, 0.21, 0.16, 0x141618); }
  if (S.wind) { const z = (S.wind - 0.5) * L; b.quad('glass', [hw * 0.86, y(0.6), z], [-hw * 0.86, y(0.6), z], [-hw * 0.72, H0(spec), z - 0.42], [hw * 0.72, H0(spec), z - 0.42]); b.box('chrome', 0, H0(spec) - 0.02, z - 0.43, hw * 1.46, 0.035, 0.035, 0xd0d5d8); b.box('trim', 0, y(0.4) + 0.034, -0.32, W * 0.72, 0.01, 1.15, 0x101112); }
  if (S.bed) { const z0 = -zf + 0.12, z1 = (S.cab[0] - 0.5) * L - 0.05, m = (z0 + z1) / 2, l = z1 - z0; b.box('trim', 0, y(0.2) + 0.036, m, W * 0.78, 0.01, l, 0x1c1e20); for (const s of [-1, 1]) b.box('paint', s * W * 0.43, y(0.2) - 0.02, m, 0.1, 0.13, l); b.box('paint', 0, y(0.1) - 0.02, z0, W * 0.86, 0.13, 0.08); for (const s of [-0.7, 0.7]) b.cyl('chrome', s, y(0.3), z1 - 0.1, 0.035, 0.035, 0.62, 6, 0xc8ced2); }
}
const H0 = (s) => s.H;
function wheelGeo(r, w, moto) {
  const b = new Batch(), seg = 20, rr = r * (moto ? 0.74 : 0.66); const ring = (r0, x0, r1, x1, c) => { for (let i = 0; i < seg; i++) { const a = (i / seg) * 6.2832, d = ((i + 1) / seg) * 6.2832; const P = (R, x, q) => [x, Math.cos(q) * R, Math.sin(q) * R]; b.quad('wheel', P(r0, x0, a), P(r1, x1, a), P(r1, x1, d), P(r0, x0, d), null, c); b.quad('wheel', P(r0, x0, d), P(r1, x1, d), P(r1, x1, a), P(r0, x0, a), null, c); } };
  const h = w / 2; ring(r, -h * 0.8, r, h * 0.8, 0x17181a); for (const s of [-1, 1]) { ring(r, s * h * 0.8, r * 0.93, s * h, 0x1b1c1e); ring(r * 0.93, s * h, rr, s * h, 0x202124); ring(rr, s * h, rr * 0.95, s * h * 0.62, 0xb8c0c4); ring(rr * 0.95, s * h * 0.3, 0.02, s * h * 0.3, 0x2a2d30); }
  const n = moto ? 6 : 5; for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832, c = Math.cos(a), s = Math.sin(a), wd = 0.055; for (const sd of [-1, 1]) { const x = sd * h * 0.7, A = [x, c * 0.05 - s * wd, s * 0.05 + c * wd], B = [x, c * 0.05 + s * wd, s * 0.05 - c * wd], C = [x * 0.96, c * rr * 0.96 + s * wd * 0.7, s * rr * 0.96 - c * wd * 0.7], D = [x * 0.96, c * rr * 0.96 - s * wd * 0.7, s * rr * 0.96 + c * wd * 0.7]; b.quad('wheel', A, B, C, D, null, 0xc8d0d4); b.quad('wheel', D, C, B, A, null, 0xc8d0d4); } }
  const g = b.geometry('wheel'); return g;
}
function bike(b, s) {
  const r = s.r, z = s.wb / 2; b.box('trim', 0, r - 0.05, 0.02, 0.26, 0.3, 0.44, 0x2a2d30); b.cyl('chrome', 0, r + 0.1, 0.08, 0.14, 0.12, 0.22, 10, 0x9aa2a8); // motor
  const Q = (x, y0, z0, w0, h0, y1, z1, w1, h1, col, m = 'paint') => { const a = [[-w0, y0 - h0, z0], [w0, y0 - h0, z0], [w0, y0 + h0, z0], [-w0, y0 + h0, z0]], c = [[-w1, y1 - h1, z1], [w1, y1 - h1, z1], [w1, y1 + h1, z1], [-w1, y1 + h1, z1]]; for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; b.quad(m, a[j].map((v, k) => v + (k ? 0 : x)), a[i].map((v, k) => v + (k ? 0 : x)), c[i].map((v, k) => v + (k ? 0 : x)), c[j].map((v, k) => v + (k ? 0 : x)), null, col); b.quad(m, a[i].map((v, k) => v + (k ? 0 : x)), a[j].map((v, k) => v + (k ? 0 : x)), c[j].map((v, k) => v + (k ? 0 : x)), c[i].map((v, k) => v + (k ? 0 : x)), null, col); } };
  Q(0, 0.82, -0.02, 0.13, 0.1, 0.9, 0.34, 0.17, 0.12); Q(0, 0.9, 0.34, 0.17, 0.12, 0.78, 0.56, 0.1, 0.13); Q(0, 0.78, 0.56, 0.1, 0.13, 0.86, 0.72, 0.07, 0.07); // tanque + carenagem
  Q(0, 0.8, -0.02, 0.12, 0.05, 0.84, -0.45, 0.12, 0.045, 0x141516, 'trim'); Q(0, 0.86, -0.42, 0.1, 0.05, 0.98, -0.82, 0.03, 0.03); Q(0, 0.45, 0.3, 0.14, 0.12, 0.4, -0.16, 0.12, 0.09);
  for (const q of [-0.09, 0.09]) { Q(q, r, z, 0.022, 0.022, 0.86, z - 0.26, 0.022, 0.022, 0xc8ced2, 'chrome'); Q(q, r, -z, 0.03, 0.03, r + 0.12, -0.12, 0.035, 0.05, 0x3a3f44, 'trim'); } b.box('trim', 0, 0.98, z - 0.32, 0.68, 0.035, 0.035, 0x141516); for (const q of [-0.29, 0.29]) b.box('trim', q, 0.97, z - 0.34, 0.12, 0.05, 0.05, 0x0c0d0e);
  b.quad('glass', [0.12, 0.92, 0.62], [-0.12, 0.92, 0.62], [-0.1, 1.12, 0.46], [0.1, 1.12, 0.46]); b.box('head', 0, 0.76, 0.7, 0.16, 0.1, 0.07); b.box('tail', 0, 0.93, -0.83, 0.13, 0.05, 0.05); Q(0.16, 0.42, -0.1, 0.05, 0.05, 0.55, -0.72, 0.06, 0.06, 0xb8c0c4, 'chrome');
}
function truck(b, s) {
  const L = s.L, W = s.W, zf = L / 2; b.box('trim', 0, 0.62, -0.2, W * 0.42, 0.26, L * 0.94, 0x202326); b.box('paint', 0, 0.75, zf - 0.95, W, 1.15, 1.9); b.box('paint', 0, 1.9, zf - 1.05, W * 0.96, 0.95, 1.66, 0xffffff, 1, 1, { noSides: true }); b.box('paint', 0, 2.75, zf - 1.1, W * 0.97, 0.16, 1.72);
  const g = (a, c, d, e) => b.quad('glass', a, c, d, e); g([W * 0.47, 1.9, zf - 0.1], [-W * 0.47, 1.9, zf - 0.1], [-W * 0.45, 2.76, zf - 0.32], [W * 0.45, 2.76, zf - 0.32]); for (const q of [-1, 1]) { g([q * W * 0.48, 1.9, zf - 0.12], [q * W * 0.48, 1.9, zf - 1.3], [q * W * 0.47, 2.76, zf - 1.3], [q * W * 0.47, 2.76, zf - 0.34]); b.box('paint', q * W * 0.47, 1.9, zf - 1.58, 0.08, 0.88, 0.6); b.box('trim', q * (W / 2 + 0.16), 1.75, zf - 0.3, 0.2, 0.55, 0.1, 0x16181a); b.box('head', q * W * 0.37, 0.95, zf + 0.01, 0.42, 0.2, 0.06); b.box('tail', q * W * 0.4, 0.75, -zf + 0.02, 0.34, 0.14, 0.05); b.box('chrome', q * W * 0.4, 0.5, zf - 2.3, 0.5, 0.42, 0.95, 0xb8c0c4); b.box('trim', q * W * 0.44, 0.52, -zf + 0.5, 0.36, 0.34, 0.04, 0x141516); }
  b.box('paint', 0, 1.9, zf - 1.84, W * 0.96, 0.95, 0.06); b.box('trim', 0, 0.5, zf - 0.02, W * 0.98, 0.34, 0.16, 0x25282b); for (let i = 0; i < 4; i++) b.box('chrome', 0, 1.18 + i * 0.13, zf + 0.01, W * 0.56, 0.05, 0.04, 0xa8b0b4);
  const bz = -0.98, bl = L - 2.1; b.box('trim', 0, 0.92, bz, W, 2.4, bl, 0xf2f0ea); for (let i = 0; i < 9; i++) for (const q of [-1, 1]) b.box('chrome', q * (W / 2 + 0.01), 0.95, bz - bl / 2 + 0.3 + i * (bl - 0.6) / 8, 0.03, 2.34, 0.05, 0xc0c8cc); for (const q of [-1, 1]) { b.box('trim', q * (W / 2 + 0.012), 1.9, bz, 0.02, 0.5, bl * 0.8, 0x2a9d9a); b.box('trim', q * (W / 2 + 0.014), 1.7, bz, 0.02, 0.12, bl * 0.8, 0xe8573a); } b.box('trim', 0, 1, -zf + 0.03, 0.05, 2.25, 0.06, 0x33383c); b.box('trim', 0, 1, zf - 1.1, W * 0.8, 0.5, 0.6, 0x1a1c1f); for (const q of [-0.55, 0.55]) b.box('trim', q, 1.4, zf - 1.5, 0.5, 0.9, 0.16, 0x2a2622);
}
function boats(b, s) {
  if (s.body === 'speedboat') { hull(b, s.L, s.W, 0.95, 0xffffff, 0xd8b890); b.box('paint', 0, 0.86, 0.9, s.W * 0.72, 0.36, 1.1); b.quad('glass', [0.86, 1.18, 1.3], [-0.86, 1.18, 1.3], [-0.72, 1.7, 0.85], [0.72, 1.7, 0.85]); for (const x of [-0.5, 0.5]) { b.box('trim', x, 0.84, -0.3, 0.55, 0.32, 0.5, 0xf2ead8); b.box('trim', x, 1.1, -0.58, 0.55, 0.5, 0.12, 0xf2ead8); } b.box('trim', 0, 0.84, -2.2, 1.7, 0.36, 0.7, 0xf2ead8); for (const x of [-0.4, 0.4]) { b.box('trim', x, 0.6, -3.65, 0.42, 0.75, 0.5, 0x22272b); b.box('chrome', x, -0.4, -3.65, 0.1, 1, 0.22, 0xb0b8bc); } b.cyl('trim', 0.5, 1.12, 0.32, 0.18, 0.18, 0.04, 12, 0x101112); b.box('head', 0, 0.98, 3.25, 0.2, 0.06, 0.1); b.box('tail', 0, 1, -3.4, 0.2, 0.06, 0.06); for (const x of [-1, 1]) b.cyl('chrome', x * 1.0, 0.9, 1.4, 0.025, 0.025, 0.4, 5, 0xd8dde0); }
  else { hull(b, s.L, s.W, 1.35, 0x2a6b7a, 0xb89870); b.box('trim', 0, 1.2, 0.6, 2, 1.9, 2.6, 0xf7f3e8); b.box('paint', 0, 3.1, 0.6, 2.4, 0.14, 3.1); b.box('glass', 0, 2.1, 1.92, 1.7, 0.7, 0.05); for (const x of [-1.01, 1.01]) b.box('glass', x, 2.1, 0.8, 0.04, 0.65, 1.7); b.cyl('trim', 0, 3.2, -0.2, 0.06, 0.04, 2.6, 6, 0xd8a84a); b.box('trim', 0, 1.25, -2.4, 1.5, 0.45, 1.3, 0xe07a2a); b.cyl('chrome', 0.9, 1.25, -3.8, 0.05, 0.05, 1.8, 6, 0xc8ced2); b.box('head', 0, 3.3, 1.6, 0.25, 0.1, 0.1); b.box('tail', 0, 1.5, -4.6, 0.3, 0.1, 0.06); }
}
function livery(b, spec, S) {
  const y = spec.H; if (spec.livery === 'taxi') { b.box('neon', 0, y + 0.06, -0.15, 0.6, 0.18, 0.24, 0xffd98a); for (const s of [-1, 1]) for (let i = 0; i < 12; i++) b.box('trim', s * (spec.W / 2 + 0.008), 0.66 + (i % 2) * 0.09, -1.1 + i * 0.19, 0.012, 0.09, 0.19, 0x141516); }
  else { b.box('trim', 0, y + 0.05, -0.1, 1.15, 0.05, 0.28, 0x16181a); b.box('sirR', -0.32, y + 0.1, -0.1, 0.5, 0.12, 0.24); b.box('sirB', 0.32, y + 0.1, -0.1, 0.5, 0.12, 0.24); for (const s of [-1, 1]) { b.box('trim', s * (spec.W / 2 + 0.006), lerp(S.low, tab(S.deck, 0.5), 0.42), 0, 0.012, 0.2, 2.1, spec.livery === 'tactical' ? 0x20262c : 0xf2f4f6); b.box('trim', s * (spec.W / 2 + 0.007), lerp(S.low, tab(S.deck, 0.5), 0.36), 0, 0.012, 0.05, 2.1, 0x2ac4c0); } for (const x of [-0.42, 0.42]) b.box('trim', x, S.low + 0.08, spec.L / 2 + 0.05, 0.07, 0.5, 0.07, 0x16181a); for (const k of [0.16, 0.34, 0.52]) b.box('trim', 0, S.low + k, spec.L / 2 + 0.07, 1.25, 0.05, 0.05, 0x16181a); }
}
export function vehicleGeo(id, spec) {
  if (cache.has(id)) return cache.get(id); const M = vehicleMaterials(), b = new Batch(), out = { parts: [], wheel: null }; let body = null;
  if (spec.kind === 'moto') bike(b, spec); else if (spec.kind === 'boat') boats(b, spec); else if (spec.body === 'truck') truck(b, spec); else { const S = SHAPE[spec.body]; body = loftBody(spec, S); if (S.cab) cabin(b, spec, S); interior(b, spec, S); details(b, spec, S); if (spec.livery) livery(b, spec, S); }
  if (body) out.parts.push(['body', body]); for (const m of b.b.keys()) { const g = b.geometry(m); out.parts.push([m, g]); } void M;
  if (spec.r) out.wheel = wheelGeo(spec.r, spec.kind === 'moto' ? 0.16 : spec.body === 'truck' ? 0.34 : spec.r * 0.68, spec.kind === 'moto'); cache.set(id, out); return out;
}
export class VehicleModel {
  constructor(id, spec, color) {
    const M = vehicleMaterials(), geo = vehicleGeo(id, spec); this.spec = spec; this.root = new THREE.Group(); this.tilt = new THREE.Group(); this.root.add(this.tilt); this.meshes = {}; this.color = color;
    for (const [n, g] of geo.parts) { const m = new THREE.Mesh(g, n === 'body' || n === 'paint' ? paintMat(color) : n === 'head' ? M.headOff : n === 'tail' ? M.tailOff : M[n]); m.castShadow = n === 'body' || n === 'paint' || n === 'trim'; m.receiveShadow = m.castShadow; if (n === 'glass') m.renderOrder = 3; this.tilt.add(m); this.meshes[n] = m; }
    if (spec.livery === 'police' || spec.livery === 'tactical') { this.sirR = M.sirR.clone(); this.sirB = M.sirB.clone(); this.meshes.sirR.material = this.sirR; this.meshes.sirB.material = this.sirB; }
    this.wheels = []; if (geo.wheel) for (let i = 0; i < (spec.kind === 'moto' ? 2 : 4); i++) { const m = new THREE.Mesh(geo.wheel, M.wheel); m.castShadow = true; m.rotation.order = 'YXZ'; (spec.kind === 'moto' ? this.tilt : this.root).add(m); this.wheels.push(m); } this.dented = false; this.state = '';
  }
  setColor(c) { this.color = c; for (const n of ['body', 'paint']) if (this.meshes[n]) this.meshes[n].material = paintMat(c); }
  update(body, lights, braking, siren, t) {
    const y = -body.comY; this.root.position.copy(body.pos); this.root.quaternion.copy(body.quat); this.tilt.position.y = y; this.tilt.rotation.z = body.moto ? -body.lean : 0;
    for (let i = 0; i < this.wheels.length; i++) { const k = body.moto ? i * 2 : i, w = body.wheels[k], m = this.wheels[i], cy = body.mountY - body.rest + Math.min(w.comp, body.rest); m.position.set(body.moto ? 0 : w.x, body.moto ? this.spec.r : cy, w.z); m.rotation.set(w.spin, w.front ? body.steer : 0, 0); }
    const M = MAT, st = (lights ? 'L' : '') + (braking ? 'B' : ''); if (st !== this.state) { this.state = st; if (this.meshes.head) this.meshes.head.material = lights ? M.headOn : M.headOff; if (this.meshes.tail) this.meshes.tail.material = braking ? M.brake : lights ? M.tailOn : M.tailOff; }
    if (this.sirR) { const a = siren ? Math.sin(t * 14) : -1; this.sirR.emissiveIntensity = siren ? (a > 0 ? 9 : 0.2) : 0; this.sirB.emissiveIntensity = siren ? (a < 0 ? 9 : 0.2) : 0; }
  }
  // Amassa a lataria perto do ponto de impacto (coordenadas de mundo)
  dent(p, dir, amt) {
    if (!this.dented) { for (const n of ['body', 'paint', 'trim', 'glass', 'head', 'tail', 'chrome']) if (this.meshes[n]) this.meshes[n].geometry = this.meshes[n].geometry.clone(); this.dented = true; }
    this.root.updateMatrixWorld(); const l = this.tilt.worldToLocal(p.clone()), d = dir.clone().applyQuaternion(this.root.quaternion.clone().conjugate()), R = 0.95 + amt * 0.3; l.y = clamp(l.y, 0.3, this.spec.H * 0.8);
    for (const n of ['body', 'paint', 'trim', 'glass', 'head', 'tail', 'chrome']) { const m = this.meshes[n]; if (!m) continue; const a = m.geometry.attributes.position; let ch = false; for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i), z = a.getZ(i), q = Math.hypot(x - l.x, (y - l.y) * 0.8, z - l.z); if (q > R) continue; const k = (1 - q / R) ** 2 * amt * (0.7 + 0.6 * Math.abs(Math.sin(x * 23 + z * 17 + y * 31))); a.setXYZ(i, clamp(x + d.x * k, -this.spec.W, this.spec.W), y + d.y * k - k * 0.12, z + d.z * k); ch = true; } if (ch) { a.needsUpdate = true; if (n === 'body') m.geometry.computeVertexNormals(); } }
  }
  repair() { if (!this.dented) return; const g = cache.get(this.id) || [...cache.values()].find((q) => q.parts.length && this.geoRef === q); void g; this.dented = false; for (const [n, geo] of this.src) { this.meshes[n].geometry.dispose(); this.meshes[n].geometry = geo; } }
  static make(id, spec, color) { const m = new VehicleModel(id, spec, color); m.src = cache.get(id).parts.filter(([n]) => ['body', 'paint', 'trim', 'glass', 'head', 'tail', 'chrome'].includes(n)); return m; }
  dispose() { if (this.dented) for (const [n] of this.src) this.meshes[n].geometry.dispose(); this.sirR?.dispose(); this.sirB?.dispose(); }
}
