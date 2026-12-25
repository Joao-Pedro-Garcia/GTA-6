// Texturas PBR procedurais (canvas): cor, normal, rugosidade/metal e emissão. Nenhum arquivo externo.
import * as THREE from 'three';
import { rng, fbm, noise2 } from '../util.js';
import { TEXTURES } from './assets.js';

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
  const fac = (t, o = {}) => std({ map: TEXTURES[`fac_${t}_c`], normalMap: TEXTURES[`fac_${t}_n`], roughnessMap: TEXTURES[`fac_${t}_o`], metalnessMap: TEXTURES[`fac_${t}_o`], roughness: 1, metalness: 1, emissiveMap: TEXTURES[`fac_${t}_e`], emissive: 0xffffff, emissiveIntensity: 0, vertexColors: true, ...o });
  for (const k of ['glass', 'office', 'deco', 'brick', 'house', 'metal', 'store']) M[k] = fac(k);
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
  const leaf = (k, o) => std({ map: TEXTURES[k], alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.75, vertexColors: true, ...o });
  M.palm = leaf('palm'); M.leaves = leaf('leaves'); M.bark = std({ ...ground(128, [142, 122, 98], 34, 99, (g, h, r, w) => { for (let i = 0; i < 8; i++) { g.fillStyle = 'rgba(50,38,26,.5)'; g.fillRect(0, i * 16, w, 3); h.fillStyle = '#333'; h.fillRect(0, i * 16, w, 4); } }, 2.4), roughness: 0.95, vertexColors: true });
  M.pool = new THREE.MeshBasicMaterial({ map: glowTex(), color: 0xffb870, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6, fog: false });
  M.poolWater = std({ color: 0x35c3d6, roughness: 0.05, metalness: 0.1, emissive: 0x1a8a9c, emissiveIntensity: 0.25 });
  M.night = ['glass', 'office', 'deco', 'brick', 'house', 'store'];
  for (const k of ['road', 'roadWide', 'roadPlain']) { M[k].polygonOffset = true; M[k].polygonOffsetFactor = -2; M[k].polygonOffsetUnits = -2; }
  return M;
}
