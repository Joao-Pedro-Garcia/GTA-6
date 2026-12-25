// Dados do mundo: costa, relevo, malha viária (grafo), quarteirões e pontos de interesse.
// Não depende de Three.js, então roda também nos testes em Node.
import { clamp, smooth, fbm, noise2, rng, segDist, lerp } from '../util.js';

export const WATER = -1.7;
export const CURB = 0.16;
export const LANE = 3.6;
export const BOUNDS = { minX: -1420, maxX: 1300, minZ: -1240, maxZ: 1420 };

/* ---------- Costa e relevo ---------- */
export const RIVER_X = -210;
const RIVER_HALF = 26;
export const LAKE = { x: -835, z: 190, r: 95 };
const riverX = (z) => RIVER_X + Math.sin(z * 0.006) * 7;

export function coastDist(x, z) {
  // positivo = terra; negativo = mar
  const n = (fbm(x * 0.006, z * 0.006, 3) - 0.5) * 60;
  const wild = smooth(-560, -700, x) + smooth(-680, -800, z);
  const w = clamp(wild, 0, 1);
  const east = 640 + Math.sin(z * 0.004) * 16 + n * 0.25 * w - x;
  const west = x + 1240 + n;
  const north = z + 1060 + n;
  // porto ao sudeste (cais reto) e aeroporto ao sudoeste
  const south = x > RIVER_X ? 895 - z : 1120 - z + n * 0.6;
  return Math.min(east, west, north, south);
}
const isPort = (x, z) => x > -170 && x < 600 && z > 700;

function rawHeight(x, z) {
  const d = coastDist(x, z);
  let h;
  if (isPort(x, z) && z > 860) h = d > 0 ? 0 : -9; // cais vertical
  else if (d < 0) h = Math.max(-14, -2.4 + d * 0.11);
  else h = lerp(-2.4, 0, smooth(0, 52, d));
  const hillMask = Math.max(smooth(-560, -720, x) * smooth(560, 420, z), smooth(-660, -800, z)) * smooth(30, 160, d);
  if (hillMask > 0) h += hillMask * (Math.pow(fbm(x * 0.0042 + 9, z * 0.0042 + 3, 3), 1.6) * 46 - 5);
  const dl = Math.hypot(x - LAKE.x, (z - LAKE.z) * 1.2) - LAKE.r;
  if (dl < 90) h = lerp(-5, h, smooth(-26, 80, dl));
  if (z > -760) { const dr = Math.abs(x - riverX(z)); if (dr < RIVER_HALF + 14) h = Math.min(h, lerp(-7, h, smooth(RIVER_HALF - 9, RIVER_HALF + 9, dr))); }
  return h;
}

// Malha de altura única: física, terreno e estradas usam os mesmos triângulos.
export const CELL = 8;
const GX = Math.ceil((BOUNDS.maxX - BOUNDS.minX) / CELL) + 1;
const GZ = Math.ceil((BOUNDS.maxZ - BOUNDS.minZ) / CELL) + 1;
const grid = new Float32Array(GX * GZ);
for (let j = 0; j < GZ; j++) for (let i = 0; i < GX; i++) grid[j * GX + i] = rawHeight(BOUNDS.minX + i * CELL, BOUNDS.minZ + j * CELL);
export const heightGrid = { data: grid, w: GX, h: GZ };

export function terrainHeight(x, z) {
  const fx = (x - BOUNDS.minX) / CELL, fz = (z - BOUNDS.minZ) / CELL;
  if (fx < 0 || fz < 0 || fx >= GX - 1 || fz >= GZ - 1) return -14;
  const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * GX + i;
  const a = grid[k], b = grid[k + 1], c = grid[k + GX], d = grid[k + GX + 1];
  return u + v < 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
}

/* ---------- Malha viária ---------- */
export const nodes = []; // {id,x,z,edges:[], signal}
export const edges = []; // {id,a,b,pts:[{x,z}],len,w,kind,bridge}
const nodeAt = new Map();
function node(x, z) {
  const k = Math.round(x) + ',' + Math.round(z);
  if (!nodeAt.has(k)) { const n = { id: nodes.length, x, z, edges: [], signal: false }; nodes.push(n); nodeAt.set(k, n); }
  return nodeAt.get(k);
}
function edge(a, b, opt = {}) {
  const pts = opt.pts || [{ x: a.x, z: a.z }, { x: b.x, z: b.z }];
  let len = 0; const cum = [0];
  for (let i = 1; i < pts.length; i++) { len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z); cum.push(len); }
  const e = { id: edges.length, a: a.id, b: b.id, pts, cum, len, w: 14, kind: 'street', speed: 13, bridge: false, ...opt, };
  e.pts = pts; edges.push(e); a.edges.push(e.id); b.edges.push(e.id); return e;
}
export const AVE = [-480, -380, -280, -140, -40, 60, 160, 260, 360, 460, 556];
export const STR = [-600, -480, -360, -240, -120, 0, 120, 240, 360, 480, 600];
export const BRIDGES = [-360, 0, 360];
export const STREET_NAMES = {
  x: ['Rua das Garças', 'Rua dos Ipês', 'Marginal Oeste', 'Marginal Leste', 'Av. Atlântida', 'Av. Central', 'Rua Coral', 'Av. do Farol', 'Rua Jangada', 'Av. dos Hibiscos', 'Av. Beira-Neon'],
  z: ['Rua Norte', 'Rua Maresia', 'Ponte da Alvorada', 'Rua Pitanga', 'Rua Flamboyant', 'Ponte do Meio-Dia', 'Rua Sambaqui', 'Rua Tucano', 'Ponte do Poente', 'Rua Mangue', 'Rua do Cais'],
};
for (const x of AVE) for (let j = 0; j < STR.length; j++) if (j) edge(node(x, STR[j - 1]), node(x, STR[j]), { w: x === 60 || x === 556 ? 18 : 14 });
for (const z of STR) for (let i = 1; i < AVE.length; i++) {
  const cross = AVE[i - 1] === -280;
  if (cross && !BRIDGES.includes(z)) continue;
  edge(node(AVE[i - 1], z), node(AVE[i], z), cross ? { bridge: true, w: 16, kind: 'bridge', speed: 15 } : {});
}
// Porto e aeroporto
for (const x of [-40, 160, 360]) edge(node(x, 600), node(x, 760));
edge(node(-40, 760), node(160, 760)); edge(node(160, 760), node(360, 760));
edge(node(-280, 600), node(-280, 740)); edge(node(-480, 600), node(-480, 740)); edge(node(-480, 740), node(-280, 740));

function spline(ctrl, step = 12) {
  const out = [];
  for (let i = 0; i < ctrl.length - 1; i++) {
    const p0 = ctrl[Math.max(0, i - 1)], p1 = ctrl[i], p2 = ctrl[i + 1], p3 = ctrl[Math.min(ctrl.length - 1, i + 2)];
    const n = Math.max(2, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      const f = (a, b, c, d) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3);
      out.push({ x: f(p0[0], p1[0], p2[0], p3[0]), z: f(p0[1], p1[1], p2[1], p3[1]) });
    }
  }
  const l = ctrl[ctrl.length - 1]; out.push({ x: l[0], z: l[1] }); return out;
}
function curve(ctrl, opt) { const pts = spline(ctrl); return edge(node(...ctrl[0]), node(...ctrl[ctrl.length - 1]), { pts, kind: 'highway', w: 14, speed: 23, ...opt }); }
curve([[-480, -360], [-560, -365], [-680, -420], [-800, -440], [-900, -380]]);
curve([[-900, -380], [-1010, -320], [-1070, -200], [-1060, -60], [-1000, 20]]);
curve([[-1000, 20], [-1040, 120], [-1050, 230], [-990, 340], [-890, 390]]);
curve([[-890, 390], [-780, 410], [-660, 380], [-560, 362], [-480, 360]]);
curve([[-480, 0], [-580, 5], [-700, 40], [-820, 30], [-920, 0], [-1000, 20]], { kind: 'rural', w: 11, speed: 17 });
curve([[-900, -380], [-880, -500], [-900, -640], [-820, -760], [-680, -800]], { kind: 'rural', w: 11, speed: 17 });
curve([[-680, -800], [-520, -830], [-380, -770], [-280, -700], [-280, -600]], { kind: 'rural', w: 11, speed: 17 });
curve([[-680, -800], [-560, -900], [-380, -930], [-180, -900], [0, -860], [180, -800], [260, -700], [260, -600]], { kind: 'highway' });

for (const n of nodes) n.signal = n.edges.length >= 3 && n.edges.every((e) => edges[e].kind !== 'rural' && edges[e].kind !== 'highway') && n.x > -500 && n.z < 620;

export function pointAt(e, s) {
  s = clamp(s, 0, e.len);
  let i = 1; while (i < e.cum.length - 1 && e.cum[i] < s) i++;
  const p = e.pts[i - 1], q = e.pts[i], L = e.cum[i] - e.cum[i - 1] || 1, t = (s - e.cum[i - 1]) / L;
  return { x: p.x + (q.x - p.x) * t, z: p.z + (q.z - p.z) * t, dx: (q.x - p.x) / L, dz: (q.z - p.z) / L };
}
// Posição na faixa: dir=+1 segue a→b, -1 b→a. Mão direita (como no Brasil).
export function lanePoint(e, s, dir, lane = 0) {
  const p = pointAt(e, dir > 0 ? s : e.len - s), dx = p.dx * dir, dz = p.dz * dir;
  const off = e.w >= 14 ? 2.1 + lane * 3.4 - (e.w < 16 && lane ? 0.4 : 0) : 2.6;
  return { x: p.x - dz * off, z: p.z + dx * off, dx, dz };
}

/* índice espacial de trechos de rua */
const SEG = 40, segIndex = new Map();
for (const e of edges) for (let i = 1; i < e.pts.length; i++) {
  const a = e.pts[i - 1], b = e.pts[i], pad = e.w / 2 + 6;
  for (let gx = Math.floor((Math.min(a.x, b.x) - pad) / SEG); gx <= Math.floor((Math.max(a.x, b.x) + pad) / SEG); gx++)
    for (let gz = Math.floor((Math.min(a.z, b.z) - pad) / SEG); gz <= Math.floor((Math.max(a.z, b.z) + pad) / SEG); gz++) {
      const k = gx * 4096 + gz; if (!segIndex.has(k)) segIndex.set(k, []); segIndex.get(k).push([e, i]);
    }
}
export function roadAt(x, z, extra = 0) {
  const l = segIndex.get(Math.floor(x / SEG) * 4096 + Math.floor(z / SEG)); if (!l) return null;
  let best = null, bd = 1e9;
  for (const [e, i] of l) {
    const a = e.pts[i - 1], b = e.pts[i], r = segDist(x, z, a.x, a.z, b.x, b.z);
    if (r.d < e.w / 2 + extra && r.d < bd) { bd = r.d; best = { e, d: r.d, s: e.cum[i - 1] + r.t * (e.cum[i] - e.cum[i - 1]) }; }
  }
  return best;
}
export function nearestEdge(x, z) {
  let best = null, bd = 1e9;
  for (const e of edges) for (let i = 1; i < e.pts.length; i++) {
    const a = e.pts[i - 1], b = e.pts[i], r = segDist(x, z, a.x, a.z, b.x, b.z);
    if (r.d < bd) { bd = r.d; best = { e, d: r.d, s: e.cum[i - 1] + r.t * (e.cum[i] - e.cum[i - 1]) }; }
  }
  return best;
}
export const nearestNode = (x, z) => nodes.reduce((b, n) => (Math.hypot(n.x - x, n.z - z) < Math.hypot(b.x - x, b.z - z) ? n : b));

// Caminho A* entre nós → lista de nós
export function findPath(from, to) {
  const g = new Map([[from, 0]]), prev = new Map(), open = new Set([from]), T = nodes[to];
  const f = (n) => g.get(n) + Math.hypot(nodes[n].x - T.x, nodes[n].z - T.z);
  while (open.size) {
    let cur = -1, bf = 1e9; for (const n of open) { const v = f(n); if (v < bf) { bf = v; cur = n; } }
    if (cur === to) { const out = [cur]; while (prev.has(cur)) { cur = prev.get(cur); out.push(cur); } return out.reverse(); }
    open.delete(cur);
    for (const ei of nodes[cur].edges) {
      const e = edges[ei], o = e.a === cur ? e.b : e.a, c = g.get(cur) + e.len;
      if (c < (g.get(o) ?? 1e9)) { g.set(o, c); prev.set(o, cur); open.add(o); }
    }
  }
  return [];
}
// Polilinha GPS do ponto A ao B
export function gpsRoute(ax, az, bx, bz) {
  const A = nearestEdge(ax, az), B = nearestEdge(bx, bz), pts = [];
  const cut = (e, s0, s1) => { const o = [], n = Math.max(1, Math.ceil(Math.abs(s1 - s0) / 14)); for (let i = 0; i <= n; i++) { const p = pointAt(e, s0 + ((s1 - s0) * i) / n); o.push({ x: p.x, z: p.z }); } return o; };
  if (A.e === B.e) return [...cut(A.e, A.s, B.s), { x: bx, z: bz }];
  let best = null;
  for (const na of [A.e.a, A.e.b]) for (const nb of [B.e.a, B.e.b]) {
    const path = findPath(na, nb); if (!path.length) continue;
    let L = (na === A.e.a ? A.s : A.e.len - A.s) + (nb === B.e.a ? B.s : B.e.len - B.s);
    for (let i = 1; i < path.length; i++) L += edgeBetween(path[i - 1], path[i]).len;
    if (!best || L < best.L) best = { L, path, na, nb };
  }
  if (!best) return [];
  pts.push(...cut(A.e, A.s, best.na === A.e.a ? 0 : A.e.len));
  for (let i = 1; i < best.path.length; i++) { const e = edgeBetween(best.path[i - 1], best.path[i]); pts.push(...(e.a === best.path[i - 1] ? cut(e, 0, e.len) : cut(e, e.len, 0))); }
  pts.push(...cut(B.e, best.nb === B.e.a ? 0 : B.e.len, B.s), { x: bx, z: bz });
  return pts;
}
export function edgeBetween(a, b) { for (const i of nodes[a].edges) { const e = edges[i]; if (e.a === b || e.b === b) return e; } return null; }

/* ---------- Pontes ---------- */
export const DECK = { x0: -270, x1: -150, rise: 5.2 };
export function deckHeight(x, z) {
  if (x < DECK.x0 || x > DECK.x1) return null;
  for (const bz of BRIDGES) if (Math.abs(z - bz) < 11) { const t = (x - DECK.x0) / (DECK.x1 - DECK.x0); return Math.pow(Math.sin(t * Math.PI), 2) * DECK.rise + 0.02; }
  return null;
}

/* ---------- Quarteirões ---------- */
export const blocks = []; // {x0,x1,z0,z1,type,seed}
const TYPE = (cx, cz) => {
  if (cx < -280) return cz < -300 ? 'industrial' : cz > 60 && cx < -380 ? 'suburb' : cz > 180 ? 'suburb' : cx < -380 ? 'suburb' : 'lowrise';
  if (cx < -40) return Math.abs(cz) < 260 ? 'midrise' : 'lowrise';
  if (cx < 260) return Math.abs(cz) < 330 ? 'tower' : 'midrise';
  if (cx < 460) return 'deco';
  return cz > 360 ? 'villa' : 'hotel';
};
for (let i = 1; i < AVE.length; i++) for (let j = 1; j < STR.length; j++) {
  if (AVE[i - 1] === -280) continue;
  const w0 = AVE[i - 1] === 60 || AVE[i - 1] === 556 ? 9 : 7, w1 = AVE[i] === 60 || AVE[i] === 556 ? 9 : 7;
  const b = { x0: AVE[i - 1] + w0, x1: AVE[i] - w1, z0: STR[j - 1] + 7, z1: STR[j] - 7, seed: i * 97 + j * 1013 };
  b.type = TYPE((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2); b.id = blocks.length; blocks.push(b);
}
const byCenter = (x, z) => blocks.find((b) => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1);
// Quarteirões especiais
const special = [
  [10, -60, 'park'], [110, 60, 'plaza'], [-90, 300, 'park'], [-430, 180, 'park'],
  [-330, -180, 'gas'], [310, -60, 'gas'], [-90, 540, 'gas'],
  [-330, 60, 'mechanic'], [210, 420, 'dealer'], [10, 180, 'hospital'], [110, -180, 'policehq'], [310, 180, 'parking'],
];
for (const [x, z, t] of special) byCenter(x, z).type = t;
export const blockIndex = (x, z) => {
  for (let i = 1; i < AVE.length; i++) if (x < AVE[i]) { if (x < AVE[0]) return null; for (let j = 1; j < STR.length; j++) if (z < STR[j]) { if (z < STR[0]) return null; const b = blockGrid[i * 16 + j]; return b && x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 ? b : null; } return null; }
  return null;
};
const blockGrid = []; for (const b of blocks) { const i = AVE.findIndex((a) => a > b.x0), j = STR.findIndex((a) => a > b.z0); blockGrid[i * 16 + j] = b; }

/* ---------- Altura do chão para física ---------- */
export function groundHeight(x, z, y = 1e9) {
  const dk = deckHeight(x, z); if (dk !== null && y > dk - 1.4) return dk;
  const pier = pierHeight(x, z); if (pier !== null && y > pier - 1.2) return pier;
  const t = terrainHeight(x, z);
  return x > -480 && x < 556 && z > -600 && z < 600 && blockIndex(x, z) ? t + CURB : t;
}
export const PIERS = [
  { x0: 596, x1: 760, z0: -304, z1: -296 }, { x0: 640, x1: 740, z0: -364, z1: -358 }, { x0: 640, x1: 740, z0: -244, z1: -238 },
  { x0: 634, x1: 640, z0: -364, z1: -238 }, { x0: 590, x1: 800, z0: 236, z1: 248 },
];
export function pierHeight(x, z) { for (const p of PIERS) if (x >= p.x0 && x <= p.x1 && z >= p.z0 && z <= p.z1) return 0.25; return null; }
export const surfaceAt = (x, z) => {
  if (deckHeight(x, z) !== null || pierHeight(x, z) !== null) return 'road';
  if (roadAt(x, z)) return 'road';
  if (blockIndex(x, z)) return 'walk';
  if (x < -300 && x > -900 && z > 760 && z < 1010 || isPort(x, z) && z < 892) return 'road';
  const h = terrainHeight(x, z); return h < -0.12 && coastDist(x, z) < 60 ? 'sand' : 'grass';
};
export const AIRPORT = { x0: -880, x1: -300, z0: 770, z1: 1000, runwayZ: 955, gate: { x: -380, z: 770 } };
export const PORT = { x0: -120, x1: 560, z0: 700, z1: 892 };
export function districtName(x, z) {
  if (coastDist(x, z) < -4) return 'Oceano Atlântico';
  if (z > 740 && x < -200) return 'Aeroporto Gaivota';
  if (z > 640 && x > -200) return 'Porto Velho';
  if (x < -560) return Math.hypot(x - LAKE.x, z - LAKE.z) < 160 ? 'Lagoa do Jacaré' : z < -520 ? 'Serra Verde' : 'Vale do Buriti';
  if (z < -640) return 'Serra Verde';
  if (x < -250) return z < -300 ? 'Distrito Fabril' : 'Jardim das Garças';
  if (x < -150) return 'Rio Sereno';
  if (x < -40) return 'Lapa Velha';
  if (x < 260) return Math.abs(z) < 330 ? 'Centro Financeiro' : 'Bela Vista';
  if (x < 460) return 'Bairro Coral';
  if (z < -200 && x > 590) return 'Marina Sereia';
  return z > 360 ? 'Mansões da Orla' : 'Praia Neon';
}

/* ---------- Pontos de interesse ---------- */
const P = (id, type, name, x, z, extra) => ({ id, type, name, x, z, ...extra });
export const POIS = [
  P('food1', 'restaurant', 'Cantina da Dalva', 367 + 3, -180, { face: -1 }), P('food2', 'restaurant', 'Quiosque Maré Mansa', 572, 60, {}),
  P('food3', 'restaurant', 'Lanchonete Km 12', -770, 52, {}),
  P('shop1', 'market', 'Mercadinho Bom Preço', -137 + 7, 60, {}), P('shop2', 'market', 'Empório Coral', 370, 300, {}),
  P('cloth1', 'clothes', 'Ateliê Tropical', 370, -300, {}), P('cloth2', 'clothes', 'Boutique Centro', 73, -300, {}),
  P('gas1', 'gas', 'Posto Farol Oeste', -330, -180), P('gas2', 'gas', 'Posto Farol Leste', 310, -60), P('gas3', 'gas', 'Posto Farol Sul', -90, 540), P('gas4', 'gas', 'Posto da Serra', -905, -352),
  P('mech1', 'mechanic', 'Oficina do Bira', -330, 60), P('deal1', 'dealer', 'Horizonte Motors', 210, 420),
  P('garage1', 'garage', 'Garagem da Nara', -368, 312), P('garage2', 'garage', 'Garagem da Orla', 445, 420),
  P('prop1', 'property', 'Casa do Jardim', -368, 280, { price: 0, income: 0 }), P('prop2', 'property', 'Apartamento Coral', 370, 60, { price: 9000, income: 120 }),
  P('prop3', 'property', 'Quiosque próprio', 572, 180, { price: 16000, income: 260 }), P('prop4', 'property', 'Mansão da Orla', 545, 430, { price: 60000, income: 700 }),
  P('hospital', 'hospital', 'Hospital Santa Maré', 10, 126), P('police', 'police', 'Delegacia Central', 110, -126),
];
for (const p of POIS) if (p.id === 'food1') p.x = 370;
export const COLLECT = [ // conchas neon escondidas
  [758, -300], [795, 242], [-835, 60], [-1000, -100], [-680, -860], [-590, 960], [500, 870], [-210, -500], [10, -60], [-90, 300], [-430, 180], [620, 520],
].map(([x, z], i) => ({ id: i, x, z }));
export { noise2, rng };
