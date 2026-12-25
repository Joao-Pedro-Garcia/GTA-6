// Texturas PBR procedurais (canvas): cor, normal, rugosidade/metal e emissão. Nenhum arquivo externo.
import * as THREE from 'three';
import { rng, fbm, noise2 } from '../util.js';

const mk = (w, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: true })]; };
const css = (r, g, b) => `rgb(${r | 0},${g | 0},${b | 0})`, gray = (v) => css(v, v, v);
let ANISO = 8;
export const setAniso = (a) => { ANISO = a; };
function tex(c, srgb, rep = true) {
  const t = new THREE.CanvasTexture(c); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = ANISO; return t;
}
function speckle(g, w, h, amt, seed, scale = 1) { // ruído fino multiplicativo
  const d = g.getImageData(0, 0, w, h), p = d.data, r = rng(seed);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, n = (r() - 0.5) * amt + (noise2((x / w) * 16 * scale, (y / h) * 16 * scale) - 0.5) * amt * 1.6;
    p[i] += n; p[i + 1] += n; p[i + 2] += n;
  }
  g.putImageData(d, 0, 0);
}
function normalFrom(hc, strength) {
  const w = hc.width, h = hc.height, src = hc.getContext('2d').getImageData(0, 0, w, h).data, [c, g] = mk(w, h), out = g.createImageData(w, h), o = out.data;
  const H = (x, y) => src[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let nx = (H(x - 1, y) - H(x + 1, y)) * strength, ny = (H(x, y + 1) - H(x, y - 1)) * strength; const l = Math.hypot(nx, ny, 1), i = (y * w + x) * 4;
    o[i] = (nx / l * 0.5 + 0.5) * 255; o[i + 1] = (ny / l * 0.5 + 0.5) * 255; o[i + 2] = (1 / l * 0.5 + 0.5) * 255; o[i + 3] = 255;
  }
  g.putImageData(out, 0, 0); return tex(c, false);
}
// layers: desenha simultaneamente em cor, altura, ORM e emissão
function layered(w, h, fn, { ns = 3, noise = 10, seed = 1 } = {}) {
  const [cc, c] = mk(w, h), [hc, hg] = mk(w, h), [oc, o] = mk(w, h), [ec, e] = mk(w, h);
  e.fillStyle = '#000'; e.fillRect(0, 0, w, h); hg.fillStyle = gray(128); hg.fillRect(0, 0, w, h); o.fillStyle = css(255, 215, 0); o.fillRect(0, 0, w, h);
  const R = (x, y, ww, hh, col, height, rough, metal) => {
    if (col) { c.fillStyle = col; c.fillRect(x, y, ww, hh); }
    if (height !== undefined) { hg.fillStyle = gray(height); hg.fillRect(x, y, ww, hh); }
    if (rough !== undefined) { o.fillStyle = css(255, rough * 255, (metal || 0) * 255); o.fillRect(x, y, ww, hh); }
  };
  fn({ c, h: hg, o, e, R, r: rng(seed) }); if (noise) speckle(c, w, h, noise, seed + 5);
  return { map: tex(cc, true), normalMap: normalFrom(hc, ns), orm: tex(oc, false), emissiveMap: tex(ec, true) };
}
const WARM = ['#ffd9a0', '#ffc98a', '#fff0cf', '#cfe6ff', '#ffb870', '#ffe3b0'];
function windowGlass(L, x, y, w, h, lit, o = {}) {
  const { c, e, R, r } = L;
  R(x, y, w, h, null, 70, 0.08, o.metal ?? 0.55);
  const g = c.createLinearGradient(x, y, x + w * 0.4, y + h); g.addColorStop(0, o.top || '#5d7686'); g.addColorStop(1, o.bot || '#22313b'); c.fillStyle = g; c.fillRect(x, y, w, h);
  if (r() < 0.55) { c.fillStyle = `rgba(225,215,195,${0.25 + r() * 0.35})`; const k = r() * 0.7; c.fillRect(x, y, w, h * k); } // persiana
  if (lit) { const col = r.pick(WARM); e.globalAlpha = 0.45 + r() * 0.55; const g2 = e.createLinearGradient(x, y, x, y + h); g2.addColorStop(0, col); g2.addColorStop(1, '#6b4a26'); e.fillStyle = g2; e.fillRect(x, y, w, h);
    if (r() < 0.6) { e.fillStyle = 'rgba(20,12,8,.75)'; const px = x + r() * w * 0.7; e.fillRect(px, y + h * 0.55, w * 0.2, h * 0.45); } e.globalAlpha = 1; }
}
const S = 512, B = S / 4;
const FACADES = {
  glass: () => layered(S, S, (L) => {
    const { R, r } = L; R(0, 0, S, S, '#aab4ba', 150, 0.35, 0.8);
    for (let j = 0; j < 4; j++) { R(0, j * B, S, 20, '#8d979d', 170, 0.4, 0.7);
      for (let i = 0; i < 8; i++) windowGlass(L, i * 64 + 3, j * B + 22, 58, B - 24, r() < 0.3, { metal: 0.9, top: '#7fa3b5', bot: '#3a5566' }); }
  }, { ns: 2, noise: 4, seed: 11 }),
  office: () => layered(S, S, (L) => {
    const { R, r } = L; R(0, 0, S, S, '#e4ded2', 160, 0.85);
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const x = i * B, y = j * B; R(x + 12, y + 30, B - 24, B - 46, '#c9c1b2', 110, 0.8); windowGlass(L, x + 17, y + 35, 45, B - 56, r() < 0.32); windowGlass(L, x + 66, y + 35, 45, B - 56, r() < 0.32); R(x + 8, y + B - 16, B - 16, 6, '#f2ecdf', 220, 0.8); }
    for (let j = 0; j < 4; j++) R(0, j * B + 4, S, 4, '#bdb4a4', 90, 0.9);
  }, { ns: 3, seed: 21 }),
  deco: () => layered(S, S, (L) => {
    const { R, r } = L; R(0, 0, S, S, '#f5efe6', 140, 0.9);
    for (let j = 0; j < 4; j++) { const y = j * B; for (const k of [6, 14, 22]) R(0, y + k, S, 4, '#ffffff', 215, 0.8);
      for (let i = 0; i < 4; i++) { const x = i * B; if (i % 2 === 0) { R(x + 14, y + 40, 100, 66, '#ddd3c4', 100, 0.8); windowGlass(L, x + 18, y + 44, 92, 58, r() < 0.36, { top: '#6fa5a8', bot: '#274a50' }); R(x + 62, y + 44, 4, 58, '#f8f8f4', 150, 0.6); }
        else { R(x + 34, y + 38, 60, 86, '#ddd3c4', 100, 0.8); windowGlass(L, x + 38, y + 42, 52, 82, r() < 0.36, { top: '#6fa5a8', bot: '#274a50' }); } }
      R(0, y + B - 8, S, 5, '#e5dccd', 180, 0.85); }
  }, { ns: 3, seed: 31 }),
  brick: () => layered(S, S, (L) => {
    const { c, h, R, r } = L; R(0, 0, S, S, '#c9b9a8', 90, 0.95);
    for (let y = 0; y < 64; y++) for (let x = -1; x < 16; x++) { const v = 0.82 + r() * 0.26, ox = (y % 2) * 16; c.fillStyle = css(205 * v, 150 * v, 126 * v); c.fillRect(x * 32 + ox + 1, y * 8 + 1, 30, 6); h.fillStyle = gray(150 + r() * 30); h.fillRect(x * 32 + ox + 1, y * 8 + 1, 30, 6); }
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const x = i * B + 32, y = j * B + 32; R(x - 6, y - 8, 76, 88, '#e8dfd0', 190, 0.8); windowGlass(L, x, y, 64, 72, r() < 0.4); R(x + 30, y, 4, 72, '#efe9df', 160, 0.6); R(x, y + 34, 64, 4, '#efe9df', 160, 0.6); R(x - 10, y + 76, 84, 8, '#d8cdbb', 225, 0.8); }
  }, { ns: 3, seed: 41 }),
  house: () => layered(S, S, (L) => {
    const { R, r } = L; for (let y = 0; y < 32; y++) { R(0, y * 16, S, 16, css(240 - (y % 3) * 4, 236, 228), 150 + (y % 2) * 8, 0.85); R(0, y * 16 + 14, S, 2, '#b9b2a6', 60, 0.95); }
    for (let j = 0; j < 4; j++) for (const i of [0, 2]) { const x = i * B + 40, y = j * B + 30; R(x - 8, y - 8, 116, 80, '#ffffff', 210, 0.7); windowGlass(L, x, y, 100, 64, r() < 0.5); R(x + 48, y, 4, 64, '#fff', 170, 0.6); R(x, y + 30, 100, 3, '#fff', 170, 0.6); }
  }, { ns: 2.5, seed: 51 }),
  metal: () => layered(S, S, (L) => {
    const { c, R, r } = L; for (let x = 0; x < 64; x++) { const k = x % 4; R(x * 8, 0, 8, S, gray([205, 222, 205, 180][k]), [120, 200, 120, 60][k], 0.55, 0.35); }
    for (let i = 0; i < 26; i++) { const x = r() * S, l = 60 + r() * 240, g = c.createLinearGradient(0, 0, 0, l); g.addColorStop(0, 'rgba(120,62,28,.5)'); g.addColorStop(1, 'rgba(120,62,28,0)'); c.save(); c.translate(x, r() * S * 0.4); c.fillStyle = g; c.fillRect(0, 0, 4 + r() * 12, l); c.restore(); }
    for (const y of [0, 255]) R(0, y, S, 5, '#8c9094', 230, 0.6, 0.4);
  }, { ns: 2.5, seed: 61 }),
};
function storefront() { // 1 andar × 4 vãos (16 m × 4 m)
  return layered(1024, 256, (L) => {
    const { c, e, R, r } = L; R(0, 0, 1024, 256, '#8a8178', 140, 0.7);
    const goods = ['#d8574a', '#e0a63a', '#4a9d8e', '#5b7bb0', '#d9cfc0', '#b0507e'];
    for (let i = 0; i < 4; i++) { const x = i * 256; R(x, 0, 256, 34, '#2c2b2d', 190, 0.5, 0.3); R(x, 0, 14, 256, '#5b5550', 210, 0.7);
      const g = e.createLinearGradient(0, 40, 0, 230); g.addColorStop(0, '#ffe2b5'); g.addColorStop(1, '#8a5a30'); e.fillStyle = g; e.fillRect(x + 20, 44, 230, 180);
      R(x + 20, 44, 230, 180, '#2a343a', 60, 0.08, 0.5);
      for (let k = 0; k < 16; k++) { const gx = x + 26 + r() * 200, gh = 20 + r() * 60, gw = 10 + r() * 22; c.fillStyle = r.pick(goods); c.globalAlpha = 0.75; c.fillRect(gx, 224 - gh, gw, gh); c.globalAlpha = 1; e.fillStyle = 'rgba(30,14,8,.55)'; e.fillRect(gx, 224 - gh, gw, gh); }
      for (const m of [94, 170]) { R(x + m, 44, 5, 180, '#c9c5bd', 200, 0.3, 0.8); e.fillStyle = '#000'; e.fillRect(x + m, 44, 5, 180); }
      if (i % 2) { R(x + 99, 60, 71, 176, '#3c4a50', 90, 0.1, 0.5); R(x + 160, 130, 5, 34, '#e8e2d2', 220, 0.2, 0.9); }
      R(x + 14, 226, 242, 30, '#6d655d', 170, 0.7); }
  }, { ns: 2.5, seed: 71 });
}
function ground(w, base, vary, seed, extra, ns = 2) {
  const [c, g] = mk(w), [hc, hg] = mk(w), d = g.createImageData(w, w), q = hg.createImageData(w, w), r = rng(seed);
  for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) {
    // ruído periódico: mistura de bordas para repetir sem emenda
    const u = x / w, v = y / w, f = (a, b) => fbm(a * 10 + seed, b * 10, 4); const n = f(u, v) * (1 - u) * (1 - v) + f(u - 1, v) * u * (1 - v) + f(u, v - 1) * (1 - u) * v + f(u - 1, v - 1) * u * v;
    const k = (n - 0.5) * vary * 2 + (r() - 0.5) * vary, i = (y * w + x) * 4; for (let z = 0; z < 3; z++) d.data[i + z] = base[z] + k; d.data[i + 3] = 255;
    q.data[i] = q.data[i + 1] = q.data[i + 2] = 128 + k * 2; q.data[i + 3] = 255;
  }
  g.putImageData(d, 0, 0); hg.putImageData(q, 0, 0); extra?.(g, hg, r, w); return { map: tex(c, true), normalMap: normalFrom(hc, ns) };
}
function roadTex(kind) { // u: largura (14 m), v: 16 m
  return ground(512, [74, 75, 79], 15, 7 + kind.length, (g, h, r, w) => {
    g.strokeStyle = 'rgba(45,45,48,.4)'; for (let i = 0; i < (kind === 'plain' ? 2 : 5); i++) { g.lineWidth = 1 + r() * 2; g.beginPath(); let x = r() * w, y = r() * w; g.moveTo(x, y); for (let k = 0; k < 9; k++) { x += (r() - 0.5) * 60; y += (r() - 0.5) * 60; g.lineTo(x, y); } g.stroke(); }
    for (let i = 0; i < 3; i++) { g.fillStyle = 'rgba(58,58,62,.4)'; g.fillRect(r() * w, r() * w, 40 + r() * 70, 60 + r() * 90); }
    if (kind !== 'plain') for (const x of [0.22, 0.36, 0.64, 0.78]) { const q = g.createLinearGradient((x - 0.05) * w, 0, (x + 0.05) * w, 0); q.addColorStop(0, 'rgba(25,25,27,0)'); q.addColorStop(0.5, 'rgba(25,25,27,.32)'); q.addColorStop(1, 'rgba(25,25,27,0)'); g.fillStyle = q; g.fillRect((x - 0.05) * w, 0, 0.1 * w, w); }
    if (kind === 'plain') return;
    g.globalAlpha = 0.86; g.fillStyle = '#e2b23c'; g.fillRect(w * 0.487, 0, 5, w); g.fillRect(w * 0.506, 0, 5, w);
    g.fillStyle = '#dcdcd6'; g.fillRect(w * 0.035, 0, 6, w); g.fillRect(w * 0.955, 0, 6, w);
    if (kind === 'wide') for (const x of [0.262, 0.732]) { g.fillRect(w * x, 0, 5, w * 0.22); g.fillRect(w * x, w * 0.5, 5, w * 0.22); }
    g.globalAlpha = 1; g.globalCompositeOperation = 'destination-out'; g.globalCompositeOperation = 'source-over';
  }, 1.6);
}
function leafTex(kind) {
  const [c, g] = mk(256), r = rng(kind.length * 9);
  if (kind === 'palm') { // folha: nervura central + folíolos
    g.strokeStyle = '#7d8a3c'; g.lineWidth = 5; g.beginPath(); g.moveTo(0, 128); g.lineTo(256, 128); g.stroke();
    for (let i = 0; i < 46; i++) { const x = 6 + i * 5.4, l = 112 * Math.sin(Math.min(1, (i + 5) / 22) * Math.PI / 2) * (i > 34 ? 1 - (i - 34) / 15 : 1); for (const s of [-1, 1]) { g.fillStyle = css(84 + r() * 44, 138 + r() * 52, 52 + r() * 24); g.beginPath(); g.moveTo(x, 128); g.lineTo(x + 22 + r() * 8, 128 + s * l); g.lineTo(x + 7, 128 + s * 4); g.fill(); } }
  } else for (let i = 0; i < 330; i++) { const a = r() * 7, d = Math.sqrt(r()) * 112, x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d, k = 0.65 + r() * 0.5; g.save(); g.translate(x, y); g.rotate(r() * 7); g.fillStyle = css(104 * k, 156 * k, 66 * k); g.beginPath(); g.ellipse(0, 0, 11 + r() * 4, 4.5 + r() * 2, 0, 0, 7); g.fill(); g.restore(); }
  const t = tex(c, true, false); return t;
}
export function glowTex() { const [c, g] = mk(128), q = g.createRadialGradient(64, 64, 0, 64, 64, 64); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(0.3, 'rgba(255,255,255,.42)'); q.addColorStop(0.65, 'rgba(255,255,255,.1)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); return tex(c, true, false); }
export function beamTex() { const [c, g] = mk(128, 256); const d = g.createImageData(128, 256); for (let y = 0; y < 256; y++) for (let x = 0; x < 128; x++) { const t = y / 256, w = 0.12 + t * 0.42, u = Math.abs(x / 128 - 0.5) / w, a = Math.max(0, 1 - u * u) * Math.min(1, t * 8) * Math.pow(1 - t, 1.5), i = (y * 128 + x) * 4; d.data[i] = d.data[i + 1] = d.data[i + 2] = 255; d.data[i + 3] = a * 255; } g.putImageData(d, 0, 0); return tex(c, true, false); }
export function smokeTex() { const [c, g] = mk(128), r = rng(4); for (let i = 0; i < 26; i++) { const a = r() * 7, d = r() * 32, x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d, s = 14 + r() * 18, q = g.createRadialGradient(x, y, 0, x, y, s); q.addColorStop(0, 'rgba(255,255,255,.2)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); } return tex(c, true, false); }
export function waterNormal() {
  const w = 256, [c, g] = mk(w), d = g.createImageData(w, w), H = new Float32Array(w * w), r = rng(3), W = [];
  for (let i = 0; i < 26; i++) W.push([r.int(-7, 7), r.int(-7, 7), r() * 7, 0.4 + r()]);
  for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) { let s = 0; for (const [a, b, p, k] of W) s += (k * (1 - Math.abs(Math.sin(((a * x + b * y) / w) * Math.PI + p)))) / (1 + Math.hypot(a, b) * 0.35); H[y * w + x] = s; }
  for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) { const nx = (H[y * w + ((x + w - 1) % w)] - H[y * w + ((x + 1) % w)]) * 1.1, ny = (H[((y + w - 1) % w) * w + x] - H[((y + 1) % w) * w + x]) * 1.1, l = Math.hypot(nx, ny, 1), i = (y * w + x) * 4; d.data[i] = (nx / l * 0.5 + 0.5) * 255; d.data[i + 1] = (ny / l * 0.5 + 0.5) * 255; d.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; d.data[i + 3] = 255; }
  g.putImageData(d, 0, 0); return tex(c, false);
}
// Letreiros: um atlas com nomes fictícios
export const SIGNS = ['HOTEL MARÉ', 'CORAL PALACE', 'FAROL HOTEL', 'BAR DO SOL', 'CAFÉ JANGADA', 'CLUBE ÓRBITA', 'PENSÃO AURORA', 'LOJA 21', 'FARMÁCIA VIDA', 'BANCO LITORAL', 'NEON BOWL', 'PIZZARIA DUAS LUAS', 'CINE ESTRELA', 'SUSHI ONDA', 'LAVANDERIA', 'DISCO MARINHA',
  'CANTINA DA DALVA', 'MARÉ MANSA', 'KM 12', 'BOM PREÇO', 'EMPÓRIO CORAL', 'ATELIÊ TROPICAL', 'BOUTIQUE CENTRO', 'POSTO FAROL', 'OFICINA DO BIRA', 'HORIZONTE MOTORS', 'GARAGEM', 'HOSPITAL', 'POLÍCIA', 'AEROPORTO GAIVOTA', 'PORTO VELHO', 'À VENDA'];
const NEON = ['#ff4fa3', '#3fe0ff', '#ffd23f', '#7dff9a', '#ff7a45', '#b98bff'];
function signAtlas() { // 2 colunas × 16 linhas
  const [c, g] = mk(1024, 2048), [ec, e] = mk(1024, 2048); g.fillStyle = '#17181d'; g.fillRect(0, 0, 1024, 2048); e.fillStyle = '#000'; e.fillRect(0, 0, 1024, 2048);
  SIGNS.forEach((s, i) => { const x = (i % 2) * 512, y = (i >> 1) * 128, col = NEON[i % NEON.length]; for (const q of [g, e]) { q.save(); q.beginPath(); q.rect(x, y, 512, 128); q.clip(); q.font = `900 ${s.length > 13 ? 44 : s.length > 9 ? 58 : 76}px "Trebuchet MS",Verdana,sans-serif`; q.textAlign = 'center'; q.textBaseline = 'middle'; q.strokeStyle = col; q.lineWidth = 6; q.globalAlpha = 0.85; q.strokeRect(x + 12, y + 12, 488, 104); q.globalAlpha = 1; q.shadowColor = col; q.shadowBlur = 16; q.fillStyle = i % 3 ? '#fff6ea' : col; q.fillText(s, x + 256, y + 68, 460); q.restore(); } });
  return { map: tex(c, true, false), emissiveMap: tex(ec, true, false) };
}
export const signUV = (i) => { const u = (i % 2) * 0.5, v = 1 - ((i >> 1) + 1) / 16; return [u + 0.004, v + 0.001, u + 0.496, v + 0.0615]; };

export function createMaterials() {
  const M = {}, std = (o) => new THREE.MeshStandardMaterial(o);
  const fac = (t, o = {}) => std({ map: t.map, normalMap: t.normalMap, roughnessMap: t.orm, metalnessMap: t.orm, roughness: 1, metalness: 1, emissiveMap: t.emissiveMap, emissive: 0xffffff, emissiveIntensity: 0, vertexColors: true, ...o });
  for (const k in FACADES) M[k] = fac(FACADES[k]());
  M.store = fac(storefront());
  const plaster = ground(256, [235, 233, 228], 12, 91, null, 1.2), conc = ground(256, [186, 183, 176], 20, 92, null, 1.6);
  M.plaster = std({ ...plaster, roughness: 0.88, vertexColors: true }); M.concrete = std({ ...conc, roughness: 0.92, vertexColors: true });
  M.roof = std({ ...ground(256, [128, 124, 119], 26, 93, null, 2), roughness: 0.95, vertexColors: true });
  M.tile = std({ ...ground(256, [214, 120, 84], 16, 94, (g, h, r, w) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { g.fillStyle = `rgba(60,20,10,${0.1 + r() * 0.2})`; g.fillRect(x * 16, y * 16 + 12, 16, 4); const q = h.createLinearGradient(x * 16, 0, x * 16 + 16, 0); q.addColorStop(0, '#444'); q.addColorStop(0.5, '#ddd'); q.addColorStop(1, '#444'); h.fillStyle = q; h.fillRect(x * 16, y * 16, 16, 13); h.fillStyle = '#222'; h.fillRect(x * 16, y * 16 + 13, 16, 3); } }, 2.5), roughness: 0.8, vertexColors: true });
  M.paint = std({ roughness: 0.55, metalness: 0.05, vertexColors: true }); M.steel = std({ roughness: 0.38, metalness: 0.85, vertexColors: true });
  M.glassy = std({ color: 0x8fb6c4, roughness: 0.06, metalness: 0.7, transparent: true, opacity: 0.55, side: THREE.DoubleSide });
  M.lampGlow = std({ color: 0x222222, emissive: 0xffd6a0, emissiveIntensity: 0, vertexColors: false });
  M.neon = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: true });
  const sg = signAtlas(); M.sign = std({ ...sg, emissive: 0xffffff, emissiveIntensity: 0.3, roughness: 0.4, side: THREE.DoubleSide });
  M.road = std({ ...roadTex('std'), roughness: 0.92 }); M.roadWide = std({ ...roadTex('wide'), roughness: 0.92 }); M.roadPlain = std({ ...roadTex('plain'), roughness: 0.92 });
  M.mark = std({ color: 0xd6d6d0, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  M.walk = std({ ...ground(512, [178, 172, 162], 14, 95, (g, h, r, w) => { for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { g.fillStyle = `rgba(${r() < 0.5 ? '255,250,240' : '60,55,50'},${r() * 0.1})`; g.fillRect(i * 128, j * 128, 128, 128); } g.fillStyle = h.fillStyle = 'rgba(40,38,36,.7)'; for (let i = 0; i < 4; i++) { g.fillRect(i * 128, 0, 3, w); g.fillRect(0, i * 128, w, 3); h.fillRect(i * 128, 0, 4, w); h.fillRect(0, i * 128, w, 4); } }, 2), roughness: 0.88, vertexColors: true });
  // calçadão com ondas (padrão próprio em três cores)
  M.promenade = std({ ...ground(512, [214, 205, 188], 9, 96, (g, h, r, w) => { for (let k = 0; k < 4; k++) { g.fillStyle = k % 2 ? 'rgba(38,120,122,.62)' : 'rgba(196,92,84,.55)'; g.beginPath(); for (let x = 0; x <= w; x += 8) g.lineTo(x, k * 128 + 40 + Math.sin((x / w) * Math.PI * 4) * 22); for (let x = w; x >= 0; x -= 8) g.lineTo(x, k * 128 + 82 + Math.sin((x / w) * Math.PI * 4 + 0.7) * 22); g.fill(); } }, 1.2), roughness: 0.85, vertexColors: true });
  M.grassTex = ground(512, [128, 128, 128], 44, 97, null, 1.4);
  M.lawn = std({ map: M.grassTex.map, normalMap: M.grassTex.normalMap, roughness: 0.96, vertexColors: true });
  M.wood = std({ ...ground(256, [168, 128, 90], 18, 98, (g, h, r, w) => { for (let i = 0; i < 8; i++) { g.fillStyle = `rgba(50,30,15,${r() * 0.25})`; g.fillRect(0, i * 32, w, 32); g.fillStyle = h.fillStyle = '#2a1c12'; g.fillRect(0, i * 32, w, 2); h.fillRect(0, i * 32, w, 3); } }, 2), roughness: 0.85, vertexColors: true });
  const leaf = (k, o) => std({ map: leafTex(k), alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.75, vertexColors: true, ...o });
  M.palm = leaf('palm'); M.leaves = leaf('broad'); M.bark = std({ ...ground(128, [142, 122, 98], 34, 99, (g, h, r, w) => { for (let i = 0; i < 8; i++) { g.fillStyle = 'rgba(50,38,26,.5)'; g.fillRect(0, i * 16, w, 3); h.fillStyle = '#333'; h.fillRect(0, i * 16, w, 4); } }, 2.4), roughness: 0.95, vertexColors: true });
  M.pool = new THREE.MeshBasicMaterial({ map: glowTex(), color: 0xffb870, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6, fog: false });
  M.poolWater = std({ color: 0x35c3d6, roughness: 0.05, metalness: 0.1, emissive: 0x1a8a9c, emissiveIntensity: 0.25 });
  M.night = ['glass', 'office', 'deco', 'brick', 'house', 'store'];
  for (const k of ['road', 'roadWide', 'roadPlain']) { M[k].polygonOffset = true; M[k].polygonOffsetFactor = -2; M[k].polygonOffsetUnits = -2; }
  return M;
}
