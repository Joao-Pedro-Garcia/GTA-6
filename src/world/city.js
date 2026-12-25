// Construção do mundo: terreno, ruas e regiões carregadas sob demanda com LOD distante.
import * as THREE from 'three';
import * as MAP from './map.js';
import { Batch } from './batch.js';
import { createProps, PROP_COL } from './props.js';
import { SIGNS, signUV } from './textures.js';
import { rng, clamp, smooth, fbm, hash2 } from '../util.js';

const { AVE, STR, blocks, nodes, edges, CURB, WATER, BOUNDS, CELL } = MAP;
const CX = 200, CZ = 240; const cid = (x, z) => Math.floor((x + 1500) / CX) * 64 + Math.floor((z + 1320) / CZ);
const PASTEL = [0xf6c9c4, 0xbfe3d6, 0xf7e3b0, 0xc9d8f0, 0xf4d3e2, 0xd8ecc8, 0xfff4e2, 0xf5b99a, 0xaed9dc], BRICK = [0xffffff, 0xf0d8c8, 0xe8d0b8, 0xd8c0b8, 0xf4e4d0], CONC = [0xf2efe8, 0xdfe3e6, 0xe9dcc8, 0xcfd6da, 0xf5ead8], ROOF = [0xffffff, 0xe8b8a0, 0xc8d0d8, 0xb8a090];
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), SC = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

export class City {
  constructor(scene, world, M) {
    this.scene = scene; this.world = world; this.M = M; this.props = createProps(M); this.chunks = new Map(); this.radius = 430; this.propRadius = 260; this.debris = []; this.colliderCount = 0;
    this.blocksOf = new Map(); for (const b of blocks) { const k = cid((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2); (this.blocksOf.get(k) || this.blocksOf.set(k, []).get(k)).push(b); }
    this.signalMats = [0, 1].map(() => [0xff2a1a, 0xffb020, 0x28ff78].map((c) => new THREE.MeshStandardMaterial({ color: 0x15171a, emissive: c, emissiveIntensity: 0 })));
    this.terrain(); this.roads(); this.structures();
    for (let x = BOUNDS.minX + 60; x < 800; x += CX) for (let z = BOUNDS.minZ + 60; z < 1200; z += CZ) this.ensure(cid(x, z));
    this.far();
  }
  ensure(k) { if (!this.chunks.has(k)) { const i = Math.floor(k / 64), j = k % 64; this.chunks.set(k, { k, cx: i * CX - 1500 + CX / 2, cz: j * CZ - 1320 + CZ / 2, x0: i * CX - 1500, z0: j * CZ - 1320, state: 0, group: null, props: null, far: null, lamps: [] }); } return this.chunks.get(k); }

  /* ---------- terreno ---------- */
  terrain() {
    const { data, w, h } = MAP.heightGrid, N = 30, geoM = (this.terrainMat = new THREE.MeshStandardMaterial({ map: this.M.grassTex.map, normalMap: this.M.grassTex.normalMap, roughness: 0.96, vertexColors: true }));
    const c = new THREE.Color(), t = new THREE.Color();
    for (let gj = 0; gj < h - 1; gj += N) for (let gi = 0; gi < w - 1; gi += N) {
      const ni = Math.min(N, w - 1 - gi), nj = Math.min(N, h - 1 - gj); let mx = -99; const p = [], nn = [], u = [], cc = [], ix = [];
      for (let j = 0; j <= nj; j++) for (let i = 0; i <= ni; i++) {
        const x = BOUNDS.minX + (gi + i) * CELL, z = BOUNDS.minZ + (gj + j) * CELL, a = data[(gj + j) * w + gi + i]; mx = Math.max(mx, a);
        const H = (q, r) => data[clamp(gj + j + r, 0, h - 1) * w + clamp(gi + i + q, 0, w - 1)], nx = H(-1, 0) - H(1, 0), nz = H(0, -1) - H(0, 1), l = Math.hypot(nx, 2 * CELL, nz);
        const inCity = x >= -484 && x <= 566 && z >= -606 && z <= 606; const drop = MAP.roadAt(x, z, 7) || (inCity && MAP.blockIndex(x, z)) ? 0.14 : 0;
        p.push(x, a - drop, z); nn.push(nx / l, 2 * CELL / l, nz / l); u.push(x / 9, z / 9);
        const cd = MAP.coastDist(x, z), v = fbm(x * 0.02, z * 0.02, 3); c.setRGB(0.34 + v * 0.18, 0.46 + v * 0.12, 0.17); c.lerp(t.setRGB(0.62, 0.55, 0.28), smooth(0.45, 0.75, fbm(x * 0.007 + 40, z * 0.007, 3)) * 0.6);
        if (l > 0 && 2 * CELL / l < 0.93) c.lerp(t.setRGB(0.5, 0.42, 0.32), 0.7);
        if (cd < 62 && !(z > 690 && x > -170)) c.lerp(t.setRGB(1.55, 1.38, 1.02), smooth(64, 46, cd)); if (a < WATER - 0.2) c.lerp(t.setRGB(0.75, 0.72, 0.52), 0.75);
        if (z > 690 && x > -170 || z > 760 && z < 1010 && x < -290 && x > -890) c.setRGB(0.5, 0.5, 0.5);
        cc.push(c.r * 1.25, c.g * 1.25, c.b * 1.25);
      }
      if (mx < -9) continue;
      for (let j = 0; j < nj; j++) for (let i = 0; i < ni; i++) { const k = j * (ni + 1) + i; ix.push(k, k + ni + 1, k + 1, k + 1, k + ni + 1, k + ni + 2); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(cc, 3)); g.setIndex(ix);
      const m = new THREE.Mesh(g, geoM); m.receiveShadow = true; m.matrixAutoUpdate = false; this.scene.add(m);
    }
  }

  /* ---------- ruas, cruzamentos, pontes, semáforos ---------- */
  roads() {
    const batches = new Map(), B = (x, z) => { const k = cid(x, z); if (!batches.has(k)) batches.set(k, new Batch()); return batches.get(k); };
    const strip = (b, mat, pts, w, hf, vs = 16, lift = 0.035) => {
      const buf = b.buf(mat), n = Math.max(2, Math.ceil(w / 3.6)); let s = 0; const base = buf.p.length / 3;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i], a = pts[Math.max(0, i - 1)], c = pts[Math.min(pts.length - 1, i + 1)], L = Math.hypot(c.x - a.x, c.z - a.z) || 1, dx = (c.x - a.x) / L, dz = (c.z - a.z) / L; if (i) s += Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z);
        for (let k = 0; k <= n; k++) { const o = (k / n - 0.5) * w, x = p.x - dz * o, z = p.z + dx * o; b.v(buf, x, hf(x, z) + lift, z, 0, 1, 0, k / n, s / vs, 1, 1, 1); }
        if (i) for (let k = 0; k < n; k++) { const q = base + (i - 1) * (n + 1) + k; buf.i.push(q, q + 1, q + n + 1, q + 1, q + n + 2, q + n + 1); }
      }
    };
    const H = (x, z) => MAP.terrainHeight(x, z), D = (x, z) => Math.max(MAP.deckHeight(clamp(x, MAP.DECK.x0, MAP.DECK.x1), MAP.BRIDGES.reduce((a, b) => (Math.abs(b - z) < Math.abs(a - z) ? b : a))) ?? 0, 0);
    const half = (n, horiz) => { let w = 7; for (const ei of nodes[n].edges) { const e = edges[ei], q = e.pts[0], r = e.pts[e.pts.length - 1]; if ((Math.abs(q.x - r.x) < 1) !== horiz) continue; w = Math.max(w, e.w / 2); } return w; };
    for (const e of edges) {
      const grid = e.pts.length === 2; let s0 = 0, s1 = e.len; const horiz = Math.abs(e.pts[0].z - e.pts[1].z) < 1;
      if (grid) { s0 = nodes[e.a].x === 60 || nodes[e.a].x === 556 ? (horiz ? 9 : 7) : 7; s1 = e.len - (nodes[e.b].x === 60 || nodes[e.b].x === 556 ? (horiz ? 9 : 7) : 7); }
      const pts = []; const n = Math.ceil((s1 - s0) / 7); for (let i = 0; i <= n; i++) pts.push(MAP.pointAt(e, s0 + ((s1 - s0) * i) / n));
      if (e.bridge) this.bridge(e, pts, strip, B, D);
      else for (let i = 0; i < pts.length - 1; i += 14) strip(B(pts[i].x, pts[i].z), e.w === 18 ? 'roadWide' : 'road', pts.slice(i, i + 15), e.w, H);
      if (grid) for (const [nid, s] of [[e.a, s0 + 1], [e.b, s1 - 4]]) { if (!nodes[nid].signal) continue; const p = MAP.pointAt(e, s), b = B(p.x, p.z); // faixa de pedestres + linha de retenção
        const W = e.w - 1.4; for (let k = 0; k < 9; k++) { const o = (k / 8 - 0.5) * (W - 0.6), y = 0.05; const X = (l, q) => [p.x + p.dx * l - p.dz * (o + q), y, p.z + p.dz * l + p.dx * (o + q)]; b.quad('mark', X(0, 0.3), X(3, 0.3), X(3, -0.3), X(0, -0.3)); } }
    }
    for (const n of nodes) { if (n.edges.some((e) => edges[e].pts.length > 2) && n.x < -485 || n.x < -490 || n.z < -610) { strip(B(n.x, n.z), 'roadPlain', [{ x: n.x - 5, z: n.z }, { x: n.x + 5, z: n.z }], 9, H, 16, 0.045); continue; }
      const w = n.x === 60 || n.x === 556 ? 18 : 14; strip(B(n.x, n.z), 'roadPlain', [{ x: n.x - w / 2, z: n.z }, { x: n.x + w / 2, z: n.z }], 14, H, 14); if (n.signal) this.signal(B(n.x, n.z), n, w / 2); }
    // orla: calçadão
    const P = B(575, 0); for (let z = -600; z < 600; z += 100) { const b = B(575, z + 50); b.at(0, 0, 0); b.box('promenade', 576, -0.6, z + 50, 21, 0.62 + CURB, 100, 0xffffff, 10); }
    this.world.box('static', 576, 0, 10.5, 600, -2, CURB, 0); void P;
    for (const [k, b] of batches) for (const m of b.meshes(this.M, { cast: false })) { if (m.name === 'paint' || m.name === 'concrete') m.castShadow = true; this.scene.add(m); void k; }
    // lâmpadas dos semáforos (6 malhas globais)
    for (let ph = 0; ph < 2; ph++) for (let c = 0; c < 3; c++) { const l = this.lampPts?.[ph]?.[c]; if (!l) continue; const g = new THREE.SphereGeometry(0.14, 8, 6), im = new THREE.InstancedMesh(g, this.signalMats[ph][c], l.length); l.forEach((p, i) => im.setMatrixAt(i, M4.makeTranslation(...p))); im.frustumCulled = false; this.scene.add(im); }
  }
  signal(b, n, hw) {
    this.lampPts ||= [[[], [], []], [[], [], []]]; const par = (AVE.indexOf(n.x) + STR.indexOf(n.z)) & 1;
    for (const [sx, sz, axis] of [[1, 1, 0], [-1, -1, 0], [1, -1, 1], [-1, 1, 1]]) { // axis 0: controla fluxo N-S; 1: L-O
      const x = n.x + sx * (hw + 0.9), z = n.z + sz * 7.9; b.at(x, CURB, z); b.cyl('paint', 0, 0, 0, 0.13, 0.09, 6.2, 8, 0x2b3136);
      // braço sobre a pista; foco voltado para quem chega
      const ax = axis ? 0 : -sx, az = axis ? -sz : 0, L = 5.2; b.box('paint', ax * L / 2, 6, az * L / 2, Math.abs(ax) * L + 0.12, 0.12, Math.abs(az) * L + 0.12, 0x2b3136);
      const hx = ax * (L - 0.4), hz = az * (L - 0.4), f = axis ? [sx, 0] : [0, sz]; b.box('paint', hx, 5.25, hz, 0.42, 1.25, 0.42, 0x17191c);
      const ph = axis ^ par; [0, 1, 2].forEach((c) => this.lampPts[ph][c].push([x + hx + f[0] * 0.2, CURB + 6.25 - c * 0.37, z + hz + f[1] * 0.2]));
      this.world.pole('static', x, z, 0.14, 0, 6);
    }
    b.at(0, 0, 0);
  }
  bridge(e, pts, strip, B, D) {
    const b = B(-210, pts[0].z), z = pts[0].z, W = 21; const P = []; for (let x = -273; x <= -147; x += 6) P.push({ x, z }); strip(b, 'roadWide', P, 16, D, 16, 0.05);
    for (let i = 0; i < P.length - 1; i++) { const a = P[i].x, c = P[i + 1].x, y0 = D(a, z), y1 = D(c, z);
      for (const s of [-1, 1]) { const zi = z + s * 8, zo = z + s * 10.4, h = 0.2; const q = (A, C, m = 'concrete', col = 0xffffff) => (s > 0 ? b.quad(m, A[0], A[1], C[1], C[0], [0, 0, 2, 1], col) : b.quad(m, A[1], A[0], C[0], C[1], [0, 0, 2, 1], col));
        q([[a, y0 + h, zo], [c, y1 + h, zo]], [[a, y0 + h, zi], [c, y1 + h, zi]]); q([[a, y0 - 1.1, zo], [c, y1 - 1.1, zo]], [[a, y0 + h, zo], [c, y1 + h, zo]], 'concrete', 0xeeeeee); s > 0 ? b.quad('concrete', [c, y1, zi], [a, y0, zi], [a, y0 + h, zi], [c, y1 + h, zi]) : b.quad('concrete', [a, y0, zi], [c, y1, zi], [c, y1 + h, zi], [a, y0 + h, zi]);
        const ry0 = y0 + h, ry1 = y1 + h, yr = Math.max(ry0, ry1); for (const k of [0.55, 1.05]) { const zz = zo - s * 0.15; b.quad('paint', [a, ry0 + k, zz + 0.05], [c, ry1 + k, zz + 0.05], [c, ry1 + k + 0.09, zz + 0.05], [a, ry0 + k + 0.09, zz + 0.05], null, 0xe9eef0); b.quad('paint', [c, ry1 + k, zz - 0.05], [a, ry0 + k, zz - 0.05], [a, ry0 + k + 0.09, zz - 0.05], [c, ry1 + k + 0.09, zz - 0.05], null, 0xe9eef0); }
        b.box('paint', a, ry0, zo - s * 0.15, 0.14, 1.15, 0.14, 0xe9eef0); this.world.box('static', (a + c) / 2, zo, 3.1, 0.2, Math.min(y0, y1) - 1, yr + 1.1); }
      b.quad('concrete', [a, y0 - 1.1, z - 10.4], [c, y1 - 1.1, z - 10.4], [c, y1 - 1.1, z + 10.4], [a, y0 - 1.1, z + 10.4], [0, 0, 1, 3], 0xb8b8b8); }
    for (const x of [-236, -184]) { b.at(0, 0, 0); b.box('concrete', x, -7, z, 2.4, 7 + D(x, z) - 1, 17, 0xd8d4cc, 4); this.world.box('static', x, z, 1.2, 8.5, -8, D(x, z) - 1.2); }
    void W;
  }

  /* ---------- píeres, aeroporto e porto (fixos, com LOD natural) ---------- */
  structures() {
    const b = new Batch(), W = this.world;
    for (const p of MAP.PIERS) { const w = p.x1 - p.x0, d = p.z1 - p.z0, cx = (p.x0 + p.x1) / 2, cz = (p.z0 + p.z1) / 2; b.box('wood', cx, 0, cz, w, 0.25, d, 0xffffff, 3, 3, { bottom: true }); for (let x = p.x0 + 2; x < p.x1; x += 9) for (const z of [p.z0 + 0.4, p.z1 - 0.4]) { b.cyl('bark', x, -9, z, 0.22, 0.22, 10.1, 6, 0xb8a890); } }
    // pequeno farol no píer sul
    b.cyl('plaster', 792, 0.2, 242, 2.6, 1.7, 13, 14, 0xffffff); for (const y of [3, 7, 11]) b.cyl('paint', 792, y, 242, 2.42 - y * 0.06, 2.3 - y * 0.06, 1.8, 14, 0xd8574a, false); b.cyl('glassy', 792, 13.2, 242, 1.4, 1.4, 2, 10, 0xffffff); b.cyl('paint', 792, 15.2, 242, 1.9, 0.2, 1.4, 12, 0xd8574a); W.pole('static', 792, 242, 2.6, 0, 16);
    // aeroporto
    const A = MAP.AIRPORT; b.quad('roadPlain', [-890, 0.06, 980], [-300, 0.06, 980], [-300, 0.06, 930], [-890, 0.06, 930], [0, 0, 40, 4], 0xffffff); for (let x = -870; x < -320; x += 24) b.quad('mark', [x, 0.09, 955.5], [x + 13, 0.09, 955.5], [x + 13, 0.09, 954.5], [x, 0.09, 954.5]); for (const s of [-872, -318]) for (let k = 0; k < 8; k++) b.quad('mark', [s - 8, 0.09, 936 + k * 5 + 2.6], [s + 8, 0.09, 936 + k * 5 + 2.6], [s + 8, 0.09, 936 + k * 5], [s - 8, 0.09, 936 + k * 5]);
    b.quad('roadPlain', [-700, 0.05, 930], [-300, 0.05, 930], [-300, 0.05, 790], [-700, 0.05, 790], [0, 0, 28, 10], 0xffffff);
    b.box('glass', -500, 0, 792, 130, 12.8, 26, 0xe8f4f8, 12.8, 12.8, { topMat: 'roof' }); b.box('paint', -500, 12.8, 794, 138, 1.1, 36, 0xf2f4f5); b.box('sign', -500, 14, 781, 26, 6, 0.4, 0xffffff, 1, 1, { noSides: true, top: false }); this.sign(b, 29, -500, 16.4, 776, 0, 28, 5); W.box('static', -500, 792, 65, 13, 0, 13);
    b.cyl('concrete', -410, 0, 800, 3.2, 2.6, 26, 12, 0xf2efe8); b.cyl('glassy', -410, 26, 800, 5, 5.8, 4, 12); b.cyl('paint', -410, 30, 800, 6.2, 5.4, 0.8, 12, 0xe8574a); W.pole('static', -410, 800, 3.2, 0, 30);
    for (const x of [-660, -620]) { b.box('metal', x, 0, 806, 34, 11, 30, 0xdfe6ea, 12.8); b.hip('metal', x, 11, 806, 34, 30, 4, 0xb8c4cc, 1, 0.4); W.box('static', x, 806, 17, 15, 0, 14); }
    this.plane(b, -560, 850, 0.4, 1, 0x2a9d9a); this.plane(b, -480, 852, -0.2, 1, 0xe8574a); this.plane(b, -640, 860, 2.4, 0.45, 0xf2c14e); this.plane(b, -400, 860, 2.8, 0.45, 0x5b7bb0); b.at(0, 0, 0);
    // porto
    b.quad('roadPlain', [-150, 0.05, 893], [580, 0.05, 893], [580, 0.05, 702], [-150, 0.05, 702], [0, 0, 50, 13], 0xffffff); b.box('concrete', 215, -9, 895, 760, 9.4, 3, 0xd8d4cc, 6); W.box('static', 215, 895, 380, 1.5, -9, 0.4);
    const r = rng(77), CC = [0xb8452f, 0x2f6b8a, 0x3f7f56, 0xd89a2e, 0x8a8f94, 0x6b4f8a]; for (let i = 0; i < 9; i++) for (let j = 0; j < 3; j++) { const x = 20 + i * 52 + (j % 2) * 6, z = 792 + j * 24, h = r.int(1, 4); if (r() < 0.18 || (x > 300 && x < 345)) continue; for (let k = 0; k < h; k++) b.box('metal', x, k * 2.6, z, 12.2, 2.55, 2.5, r.pick(CC), 12.8, 12.8, { uo: k * 0.3 }); if (r() < 0.6) { b.box('metal', x, 0, z + 2.8, 12.2, 2.55, 2.5, r.pick(CC), 12.8); W.box('static', x, z + 2.8, 6.1, 1.25, 0, 2.6); } W.box('static', x, z, 6.1, 1.25, 0, h * 2.6); }
    for (const x of [90, 250, 410]) { for (const sx of [-8, 8]) { for (const z of [866, 888]) { b.box('paint', x + sx, 0, z, 1.1, 28, 1.1, 0xe07a2a); W.box('static', x + sx, z, 0.55, 0.55, 0, 28); } b.box('paint', x + sx, 27, 877, 1.1, 1.3, 23, 0xe07a2a); b.box('paint', x + sx, 14, 877, 0.7, 0.9, 22, 0xe07a2a); } b.box('paint', x, 28.2, 898, 2.2, 1.8, 74, 0xe07a2a); b.box('paint', x, 28.2, 870, 7, 4, 9, 0xf2efe8); b.box('paint', x, 38, 878, 1.2, 1.2, 1.2, 0xe07a2a); for (const [z1, z2] of [[878, 930], [878, 864]]) b.quad('paint', [x - 0.2, 39, z1], [x + 0.2, 39, z1], [x + 0.2, 30, z2], [x - 0.2, 30, z2], null, 0x33373b); b.cyl('paint', x, 30, 878, 0.4, 0.3, 9, 6, 0xe07a2a); }
    // cargueiro atracado
    b.box('paint', 250, WATER - 2, 913, 130, 8, 24, 0x7a2f2a); b.box('paint', 250, WATER + 6, 913, 130, 1.4, 24, 0xe8e6df); b.box('office', 200, WATER + 7.4, 913, 14, 16, 20, 0xffffff, 12.8); b.cyl('paint', 192, WATER + 22, 913, 2, 1.7, 6, 10, 0xe07a2a); for (let i = 0; i < 7; i++) for (let k = 0; k < 3; k++) for (let q = 0; q < 6; q++) if (r() < 0.8) b.box('metal', 219 + i * 13, WATER + 7.4 + k * 2.6, 904.5 + q * 3, 12.2, 2.55, 2.5, r.pick(CC), 12.8, 12.8, { uo: q * 0.2 }); W.box('static', 250, 913, 65, 12, -6, 6);
    for (const [x, z] of [[-90, 730], [480, 730]]) { b.box('metal', x, 0, z, 60, 10, 34, 0xc8d4d8, 12.8, 12.8, { top: false }); b.hip('metal', x, 10, z, 60, 34, 5, 0x8a979e, 1, 0.5); b.box('paint', x, 0, z + 17.1, 14, 6, 0.3, 0x55606a); W.box('static', x, z, 30, 17, 0, 15); } this.sign(b, 30, 160, 9, 771, Math.PI, 14, 3); b.box('paint', 153, 0, 771, 0.4, 8, 0.4, 0x3a4046); b.box('paint', 167, 0, 771, 0.4, 8, 0.4, 0x3a4046);
    // barcos atracados na marina
    for (let i = 0; i < 9; i++) for (const [z, s] of [[-361, 1], [-241, -1]]) { if (i === 3 && s > 0) continue; this.boat(b, 650 + i * 10.4, z + s * 8, s > 0 ? 0 : Math.PI, 0.8 + hash2(i, z) * 0.35, [0xffffff, 0xf2ead8, 0xbfd8e0, 0x1f3a56][Math.floor(hash2(z, i) * 4)]); W.box('static', 650 + i * 10.4, z + s * 8, 1.5, 4.4, -4, 1.2); } b.at(0, 0, 0);
    // fazendas
    this.farms = [[-735, 215], [-690, -180], [-960, -130], [-905, 250], [-640, 250]].filter(([x, z]) => !MAP.roadAt(x, z, 22)); for (const [x, z] of this.farms) { const y = Math.min(...[[-9, -7], [9, -7], [9, 7], [-9, 7]].map(([a, c]) => MAP.terrainHeight(x + a, z + c))) - 0.3, yy = y; b.at(x, yy, z); b.box('wood', 0, 0, 0, 16, 7, 12, 0xc4574a, 4, 4, { top: false }); b.hip('metal', 0, 7, 0, 16, 12, 4.5, 0xd8dde0, 1, 0.6); b.box('paint', 0, 0, 6.05, 4.5, 4.6, 0.2, 0xf2ead8); b.box('wood', 0, 0.1, 6.12, 3.9, 4.1, 0.2, 0xa8463a, 2); b.cyl('steel', 13, 0, -2, 2.6, 2.6, 11, 14, 0xdfe6ea, false); b.cyl('steel', 13, 11, -2, 2.6, 0.3, 1.8, 14, 0xc8d0d4); b.at(0, 0, 0); W.box('static', x, z, 8, 6, y, y + 11); W.pole('static', x + 13, z - 2, 2.6, y, y + 12); }
    for (const [x, z] of this.farms) { const hx = x - 24, hz = z + 6, y = MAP.terrainHeight(hx, hz) - 0.3; if (MAP.roadAt(hx, hz, 12)) continue; b.at(hx, y, hz); b.box('house', 0, 0, 0, 12.8, 3.8, 9.6, 0xfff4e2, 12.8, 12.8, { top: false }); b.hip('tile', 0, 3.8, 0, 12.8, 9.6, 2.8, 0xffffff); W.box('static', hx, hz, 6.4, 4.8, y, y + 6); } b.at(0, 0, 0);
    // lanchonete rural e posto da serra
    { const x = -770, z = 68, y = MAP.terrainHeight(x, z) - 0.2; b.at(x, y, z); b.box('store', 0, 0, 0, 16, 4, 10, 0xe8574a, 16, 4, { topMat: 'roof' }); b.box('paint', 0, 4, 0, 17, 0.6, 11, 0xf7f3e8); this.sign(b, 18, x, y + 6.2, z - 5, 0, 8, 2.4); b.at(0, 0, 0); W.box('static', x, z, 8, 5, y, y + 5); }
    { const x = -905, z = -352, y = MAP.terrainHeight(x, z); this.gas(b, x, z, y - 0.1, 'static'); } b.at(0, 0, 0);
    for (const m of b.meshes(this.M)) this.scene.add(m);
  }
  sign(b, i, x, y, z, yaw, w, h) { const o = [b.ox, b.oy, b.oz, b.yaw || 0]; b.at(x, y, z, yaw); const [u0, v0, u1, v1] = signUV(i); b.quad('sign', [w / 2, -h / 2, -0.02], [-w / 2, -h / 2, -0.02], [-w / 2, h / 2, -0.02], [w / 2, h / 2, -0.02], [u0, v0, u1, v1]); b.quad('sign', [-w / 2, -h / 2, 0.02], [w / 2, -h / 2, 0.02], [w / 2, h / 2, 0.02], [-w / 2, h / 2, 0.02], [u0, v0, u1, v1]); b.at(...o); }
  plane(b, x, z, yaw, s, c) { b.at(x, 0, z, yaw); const y = 3.4 * s, L = 30 * s, R = 1.9 * s; // fuselagem ao longo de z
    const ring = (z0, r0, y0, z1, r1, y1, col) => { for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.2832, d = ((i + 1) / 12) * 6.2832; b.quad('paint', [Math.cos(a) * r0, y0 + Math.sin(a) * r0, z0], [Math.cos(a) * r1, y1 + Math.sin(a) * r1, z1], [Math.cos(d) * r1, y1 + Math.sin(d) * r1, z1], [Math.cos(d) * r0, y0 + Math.sin(d) * r0, z0], null, i > 7 && i < 11 ? c : col); } };
    ring(L * 0.5, 0.05, y - 0.3 * s, L * 0.44, R * 0.7, y - 0.15 * s, 0xf7f7f4); ring(L * 0.44, R * 0.7, y - 0.15 * s, L * 0.34, R, y, 0xf7f7f4); ring(L * 0.34, R, y, -L * 0.22, R, y, 0xf7f7f4); ring(-L * 0.22, R, y, -L * 0.5, R * 0.3, y + 1 * s, 0xf7f7f4);
    for (const q of [-1, 1]) { const wing = (z0, z1, w, zt, yy, tip) => { const A = [0, yy, z0], B = [q * w, yy + tip, zt], C = [q * w, yy + tip, zt - 1.6 * s], D = [0, yy, z1]; b.quad('paint', A, B, C, D, null, 0xdfe4e6); b.quad('paint', D, C, B, A, null, 0xc4ccd0); }; wing(L * 0.12, -L * 0.1, 15 * s, -L * 0.12, y - 0.8 * s, 1.2 * s); wing(-L * 0.36, -L * 0.47, 5.4 * s, -L * 0.48, y + 1.2 * s, 0.3 * s); b.at(x, 0, z, yaw); b.box('steel', q * 5 * s, y - 2.4 * s, 0.5 * s, 1.5 * s, 1.5 * s, 3.4 * s, 0xb8c0c4); b.box('paint', q * 1.6 * s, 0, -1.5 * s, 0.3 * s, y - R * 0.7, 0.9 * s, 0x2a2d30); }
    b.quad('paint', [0.12, y + 1.2 * s, -L * 0.34], [0.12, y + 1.4 * s, -L * 0.48], [0.12, y + 6.4 * s, -L * 0.53], [0.12, y + 6.4 * s, -L * 0.46], null, c); b.quad('paint', [-0.12, y + 1.4 * s, -L * 0.48], [-0.12, y + 1.2 * s, -L * 0.34], [-0.12, y + 6.4 * s, -L * 0.46], [-0.12, y + 6.4 * s, -L * 0.53], null, c); b.box('paint', 0, 0, L * 0.36, 0.3 * s, y - R * 0.6, 0.7 * s, 0x2a2d30);
    this.world.box('static', x, z, R + 0.6, L * 0.42, 0, y + R, yaw); }
  boat(b, x, z, yaw, s, col) { b.at(x, WATER, z, yaw); const L = 8.6 * s, W = 2.8 * s; hull(b, L, W, 1.15 * s, col, 0xd8c8a8); b.box('paint', 0, 1.1 * s, -0.4, W * 0.62, 1.1 * s, L * 0.32, 0xf7f7f4); b.box('glassy', 0, 1.35 * s, L * 0.14, W * 0.6, 0.7 * s, 0.9, 0xffffff); b.cyl('steel', 0, 2 * s, -0.8, 0.04, 0.02, 2.4 * s, 5, 0xdddddd); }
  gas(b, x, z, y, grp) { const W = this.world; b.at(x, y, z); b.box('concrete', 0, 0, 0, 26, 0.1, 18, 0xd8d8d4, 4); for (const px of [-8, 8]) for (const pz of [-3.6, 3.6]) { b.box('paint', px, 0, pz, 0.5, 5.2, 0.5, 0xf2f2ee); W.box(grp, x + px, z + pz, 0.25, 0.25, y, y + 5); }
    b.box('paint', 0, 5.2, 0, 24, 1.1, 14, 0xf7f7f2); b.box('neon', 0, 5.35, 0, 24.15, 0.28, 14.15, 0xff7a3d); b.box('neon', 0, 5.75, 0, 24.15, 0.18, 14.15, 0x2ac4c0); for (const px of [-8, 0, 8]) b.box('lampGlow', px, 5.16, 0, 2.4, 0.06, 1.2);
    for (const px of [-8, 0, 8]) { b.box('concrete', px, 0.1, 0, 1.2, 0.18, 5, 0xe8e4dc); for (const pz of [-1.3, 1.3]) { b.box('paint', px, 0.28, pz, 0.7, 1.7, 0.9, 0xe8573a); b.box('paint', px, 1.98, pz, 0.74, 0.3, 0.94, 0xf7f7f2); b.box('glassy', px, 1.3, pz, 0.74, 0.45, 0.6); } W.box(grp, x + px, z, 0.6, 2.5, y, y + 2.3); } this.sign(b, 23, x, y + 7.4, z - 7, 0, 9, 2.2); b.at(0, 0, 0); }

  /* ---------- quarteirões (detalhe sob demanda) ---------- */
  mass(ctx, mat, x, y, z, w, h, d, color, us = 12.8, vs = 12.8, o = {}) { // volume principal: geometria + colisor + LOD
    if (ctx.far) { ctx.far.push([mat, x, y, z, w, h, d, color, us, vs]); return; }
    ctx.b.box(mat, x, y, z, w, h, d, color, us, vs, { topMat: 'roof', topColor: 0xffffff, fit: true, v0: 0, ...o }); this.world.box(ctx.g, x, z, w / 2, d / 2, y - 0.5, y + h);
  }
  prop(ctx, type, x, y, z, yaw = 0, s = 1) { if (ctx.far) return; const c = ctx.chunk; (c.list[type] ||= []).push([x, y, z, yaw, s]); if (type === 'lamp') { c.list.lampPool ||= []; c.list.lampPool.push([x, y, z, yaw, 1]); c.lamps.push([x + Math.sin(yaw) * 2.2, y + 7.2, z + Math.cos(yaw) * 2.2]); } }
  roofDetail(ctx, x, y, z, w, d, r) {
    const b = ctx.b; if (ctx.far) return; for (const [px, pz, pw, pd] of [[0, d / 2 - 0.15, w, 0.3], [0, -d / 2 + 0.15, w, 0.3], [w / 2 - 0.15, 0, 0.3, d - 0.6], [-w / 2 + 0.15, 0, 0.3, d - 0.6]]) b.box('plaster', x + px, y, z + pz, pw, 0.9, pd, 0xf2eee6, 4);
    const n = 1 + (w * d > 300 ? 3 : 1); for (let i = 0; i < n; i++) { const px = x + r.range(-0.3, 0.3) * w, pz = z + r.range(-0.3, 0.3) * d; if (r() < 0.65) { b.box('steel', px, y, pz, 2.2, 1.4, 1.7, 0xc4ccd0); b.cyl('paint', px, y + 1.4, pz, 0.6, 0.6, 0.12, 10, 0x33383c); } else { for (const q of [-0.7, 0.7]) b.box('paint', px + q, y, pz, 0.12, 1.4, 1.4, 0x4a4038); b.cyl('wood', px, y + 1.4, pz, 1.2, 1.2, 2, 10, 0xb8a088); b.cyl('paint', px, y + 3.4, pz, 1.35, 0.1, 0.8, 10, 0x55483c); } }
  }
  storefront(ctx, x, y, z, w, d, r, tint) { // térreo com vitrines, toldos e letreiro
    this.mass(ctx, 'store', x, y, z, w, 4, d, tint, 16, 4, { topMat: 'plaster' }); if (ctx.far) return;
    const b = ctx.b; b.box('plaster', x, y + 3.9, z, w + 0.7, 0.45, d + 0.7, 0xf7f2e8, 4); const A = [0xe8574a, 0x2a9d9a, 0xf2c14e, 0x5b7bb0, 0xf29ab0], c = r.pick(A);
    for (const [yaw, len, off] of [[0, w, d / 2], [Math.PI, w, d / 2], [Math.PI / 2, d, w / 2], [-Math.PI / 2, d, w / 2]]) { const n = Math.floor(len / 8); b.at(x, y, z, yaw); for (let i = 0; i < n; i++) { if (r() < 0.45) continue; const px = (i + 0.5 - n / 2) * 8; for (let k = 0; k < 6; k++) b.quad('paint', [px - 3 + k, 2.75, off + 1.5], [px - 2 + k, 2.75, off + 1.5], [px - 2 + k, 3.4, off + 0.05], [px - 3 + k, 3.4, off + 0.05], null, k % 2 ? 0xffffff : c); }
      if (r() < 0.7) { const sx = r.range(-0.25, 0.25) * len, [wx, wz] = b.world(sx, off + 0.32); this.sign(b, r.int(0, 15), wx, y + 4.9, wz, yaw, 6, 1.5); } b.at(0, 0, 0); }
  }
  balconies(ctx, x, y, z, w, h, d, floor, col) { if (ctx.far) return; const b = ctx.b; for (let f = 1; f * floor < h - 1; f++) { const yy = y + f * floor; for (const s of [-1, 1]) { b.box('plaster', x + s * (w / 2 + 0.7), yy - 0.18, z, 1.4, 0.18, d * 0.82, col, 4); b.box('glassy', x + s * (w / 2 + 1.36), yy, z, 0.05, 1, d * 0.82); } } }
  setback(b, x, y, z, w, d, col) { b.box('plaster', x, y - 0.35, z, w + 0.8, 0.6, d + 0.8, col, 4); }
  buildBlock(ctx, bl) {
    const r = rng(bl.seed), b = ctx.b, y = CURB, cx = (bl.x0 + bl.x1) / 2, cz = (bl.z0 + bl.z1) / 2, W = bl.x1 - bl.x0, D = bl.z1 - bl.z0, T = bl.type, near = !ctx.far;
    const soft = ['suburb', 'villa', 'park'].includes(T);
    if (near) { const e = 4.4; if (soft) { for (const [x, z, w, d] of [[cx, bl.z0 + e / 2, W, e], [cx, bl.z1 - e / 2, W, e], [bl.x0 + e / 2, cz, e, D - 2 * e], [bl.x1 - e / 2, cz, e, D - 2 * e]]) b.box('walk', x, -0.3, z, w, 0.3 + y, d, 0xffffff, 4); b.box('lawn', cx, -0.3, cz, W - 2 * e, 0.29 + y, D - 2 * e, 0x9cc45a, 6); } else b.box('walk', cx, -0.3, cz, W, 0.3 + y, D, 0xffffff, 4);
      // mobiliário urbano
      const lx = [bl.x0 + 0.9, bl.x1 - 0.9]; for (let z = bl.z0 + 14; z < bl.z1 - 8; z += 30) { this.prop(ctx, 'lamp', lx[0], y, z, -Math.PI / 2); this.prop(ctx, 'lamp', lx[1], y, z + 14, Math.PI / 2); }
      const palm = T === 'deco' || T === 'hotel' || T === 'villa' || T === 'tower'; for (let z = bl.z0 + 8; z < bl.z1 - 5; z += 15) for (const x of lx) { if (r() < 0.72) this.prop(ctx, palm ? r.pick(['palmA', 'palmB', 'palmC']) : r.pick(['treeA', 'treeB']), x + (x < cx ? 0.5 : -0.5), y, z + r.range(-2, 2) + 3, r() * 6, r.range(0.8, 1.05)); }
      for (let x = bl.x0 + 10; x < bl.x1 - 8; x += 17) { const q = r(); this.prop(ctx, q < 0.3 ? 'bin' : q < 0.5 ? 'hydrant' : q < 0.75 ? 'bench' : 'sign', x, y, bl.z0 + 1, q < 0.75 ? 0 : Math.PI); if (r() < 0.6) this.prop(ctx, r.pick(['bench', 'bin', 'flower']), x + 5, y, bl.z1 - 1, Math.PI); } }
    const inner = { x0: bl.x0 + 5, x1: bl.x1 - 5, z0: bl.z0 + 5, z1: bl.z1 - 5 };
    const pois = MAP.POIS.filter((p) => p.x > bl.x0 - 2 && p.x < bl.x1 + 2 && p.z > bl.z0 - 4 && p.z < bl.z1 + 4);
    const lots = (nx, nz, gap, fn) => { const w = (inner.x1 - inner.x0) / nx, d = (inner.z1 - inner.z0) / nz; for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const lx = inner.x0 + (i + 0.5) * w, lz = inner.z0 + (j + 0.5) * d; const gar = pois.find((p) => p.type === 'garage' && Math.abs(p.x - lx) < w / 2 + 6 && Math.abs(p.z - lz) < d / 2); if (gar) { this.garage(ctx, gar, lx < cx ? -1 : 1); continue; } fn(lx, lz, w - gap, d - gap, i, j); } };
    if (T === 'tower') lots(r() < 0.5 ? 1 : 2, 2, 3, (x, z, w, d) => {
      const cen = 1 - Math.min(1, Math.hypot(cx - 100, cz) / 420), h0 = (48 + r() * 60) * (0.5 + cen * 1.25), H = Math.round(h0 / 3.2) * 3.2, gl = r() < 0.55, mat = gl ? 'glass' : 'office', col = gl ? r.pick([0xffffff, 0xd8ecf4, 0xf4e4d0, 0xc8e4dc]) : r.pick(CONC);
      this.storefront(ctx, x, y, z, w, d, r, 0xe8e4dc); this.mass(ctx, mat, x, y + 4, z, w - 1, 6.4, d - 1, col); if (near) this.roofDetail(ctx, x, y + 10.4, z, w - 1, d - 1, r);
      let tw = w * r.range(0.62, 0.8), td = d * r.range(0.62, 0.82), yy = y + 10.4, left = H; const tiers = H > 70 ? r.int(2, 3) : 1;
      for (let k = 0; k < tiers; k++) { const h = k === tiers - 1 ? left : Math.round((left * r.range(0.45, 0.62)) / 3.2) * 3.2; this.mass(ctx, mat, x, yy, z, tw, h, td, col); if (near) { this.setback(b, x, yy + h, z, tw, td, 0xf2efe8); if (gl) for (const s of [-1, 1]) b.box('steel', x + s * (tw / 2 + 0.1), yy, z, 0.5, h, 1.2, 0xdfe6ea); else for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) b.box('plaster', x + sx * tw / 2, yy, z + sz * td / 2, 1.1, h + 0.6, 1.1, 0xf7f2e8, 4); } yy += h; left -= h; if (k < tiers - 1) { tw *= 0.76; td *= 0.76; } }
      if (near) { this.roofDetail(ctx, x, yy, z, tw, td, r); if (H > 80) { b.cyl('steel', x, yy, z, 0.5, 0.12, 14 + r() * 14, 6, 0xd8dde0); } if (r() < 0.6) { const nc = r.pick([0xff4fa3, 0x3fe0ff, 0xffd23f, 0x9a7dff]); b.box('neon', x, yy + 0.35, z, tw + 0.95, 0.25, td + 0.95, nc); } if (r() < 0.5) this.sign(b, r.int(0, 15), x, yy + 4, z - td / 2 + 0.6, 0, Math.min(16, tw * 0.8), 4); }
    });
    else if (T === 'midrise' || T === 'lowrise') lots(2, T === 'midrise' ? 3 : 4, 1.2, (x, z, w, d) => { const H = 3.2 * (T === 'midrise' ? r.int(4, 11) : r.int(1, 4)), mat = r.pick(['brick', 'brick', 'office', 'deco']), col = mat === 'brick' ? r.pick(BRICK) : mat === 'deco' ? r.pick(PASTEL) : r.pick(CONC); this.storefront(ctx, x, y, z, w, d, r, r.pick([0xffffff, 0xd8c8b8, 0xc8d4d0])); const bw = w - (r() < 0.4 ? 4 : 0.6), bd = d - 0.6; this.mass(ctx, mat, x, y + 4.3, z, bw, H, bd, col); if (near) { this.setback(b, x, y + 4.3 + H, z, bw, bd, 0xf2eee6); this.roofDetail(ctx, x, y + 4.5 + H, z, bw, bd, r); if (mat !== 'office' && r() < 0.5) this.balconies(ctx, x, y + 4.3, z, bw, H, bd, 3.2, 0xf7f2e8); } });
    else if (T === 'deco' || T === 'hotel') lots(T === 'hotel' ? 1 : 2, T === 'hotel' ? 2 : 3, 3, (x, z, w, d) => {
      const H = 3.2 * (T === 'hotel' ? r.int(6, 17) : r.int(2, 7)), col = r.pick(PASTEL), acc = r.pick(PASTEL), bw = T === 'hotel' ? w * 0.6 : w - 1, bd = d - 2; this.storefront(ctx, x, y, z, T === 'hotel' ? w * 0.72 : w, d, r, 0xffffff); this.mass(ctx, 'deco', x, y + 4.3, z, bw, H, bd, col); if (!near) return;
      this.setback(b, x, y + 4.3 + H, z, bw, bd, acc); this.balconies(ctx, x, y + 4.3, z, bw, H, bd, 3.2, 0xffffff); // torre central decorativa com letreiro
      const f = cx > 300 && T === 'hotel' ? 1 : r() < 0.5 ? 1 : -1; b.box('plaster', x + f * (bw / 2 + 0.6), y + 4, z, 1.6, H + 5, 3.4, acc, 4); b.box('neon', x + f * (bw / 2 + 1.45), y + 5, z - 1.5, 0.14, H + 3.4, 0.14, 0xff4fa3); b.box('neon', x + f * (bw / 2 + 1.45), y + 5, z + 1.5, 0.14, H + 3.4, 0.14, 0x3fe0ff);
      this.sign(b, r.int(0, 15), x + f * (bw / 2 + 1.5), y + H + 6.6, z, Math.PI / 2, 7.5, 1.9); this.roofDetail(ctx, x, y + 4.5 + H, z, bw, bd, r); for (const yy of [0.9, 1.5]) b.box('neon', x, y + 4.3 + H + yy * 0.4 - 0.2, z, bw + 0.95, 0.09, bd + 0.95, r.pick([0xff4fa3, 0x3fe0ff, 0xffd23f]));
      if (T === 'hotel') { b.box('poolWater', x + w * 0.44, y + 0.02, z, w * 0.13, 0.05, d * 0.5); for (let k = 0; k < 4; k++) this.prop(ctx, 'palmB', x + w * 0.45, y, z - d * 0.4 + k * d * 0.26, r() * 6); }
    });
    else if (T === 'villa' || T === 'suburb') lots(T === 'villa' ? 1 : 2, T === 'villa' ? 2 : 4, 2, (x, z, w, d, i) => {
      const v = T === 'villa', col = r.pick(v ? [0xfffaf0, 0xf7e9d8, 0xeef2f2] : PASTEL), hw = v ? 27 : 14, hd = v ? 18 : 11, f = v ? 1 : i ? 1 : -1, hx = x - f * (v ? 10 : 4), H = v ? 6.4 : r() < 0.35 ? 6.4 : 3.5; this.mass(ctx, 'house', hx, y, z, hw, H, hd, col, 12.8, 12.8, { top: false }); if (!near) return;
      const rc = r.pick(ROOF); if (v) { this.setback(b, hx, y + H, z, hw + 1, hd + 1, 0xffffff); b.box('roof', hx, y + H + 0.2, z, hw, 0.2, hd); b.box('glassy', hx + hw / 2 + 0.1, y + 0.4, z, 0.1, 5.4, hd * 0.6); b.box('house', hx - 6, y + H, z, 10, 3.2, 10, col, 12.8); b.box('plaster', hx + hw / 2 + 2.5, y + 3.1, z, 5, 0.25, hd * 0.8, 0xffffff, 4); b.box('concrete', x + 24, y - 0.05, z, 18, 0.12, 14, 0xf2ead8, 3); b.box('poolWater', x + 24, y + 0.05, z, 13, 0.05, 7); for (let k = 0; k < 5; k++) this.prop(ctx, 'palmA', x + 14 + k * 5, y, z + (k % 2 ? 9 : -9.5), r() * 6); for (let k = 0; k < 3; k++) this.prop(ctx, 'umbrella', x + 17 + k * 6, y + 0.06, z + 5.4, 0); }
      else { b.hip('tile', hx, y + H, z, hw, hd, 2.6, rc); b.box('plaster', hx + f * (hw / 2 + 1.2), y + 2.7, z - 1.5, 2.6, 0.2, 5, 0xffffff, 4); for (const q of [-3.6, 0.6]) b.box('plaster', hx + f * (hw / 2 + 2.2), y, z + q, 0.22, 2.7, 0.22, 0xffffff); b.box('paint', hx + f * (hw / 2 + 0.05), y, z - 1.5, 0.12, 2.2, 1.1, 0x6b4a36); b.box('concrete', x + f * (w / 2 - 4), y - 0.06, z + d / 2 - 4.5, 13, 0.1, 3.4, 0xe0dcd4, 4); }
      for (let k = 0; k < 4; k++) this.prop(ctx, r.pick(['bush', 'flower', 'bush']), hx + f * (hw / 2 + 0.9), y, z + r.range(-hd / 2, hd / 2), r() * 6, r.range(0.8, 1.3)); if (r() < 0.7) this.prop(ctx, r.pick(['treeA', 'treeB', 'palmB']), x - f * w * 0.36, y, z + r.range(-4, 4), r() * 6); if (!v && r() < 0.6) for (let k = 0; k < 3; k++) this.prop(ctx, 'fence', x + (k - 1) * 3.1, y, z - d / 2 - 0.4, 0);
    });
    else if (T === 'industrial') lots(1, 3, 5, (x, z, w, d) => { const col = r.pick([0xb8c8cc, 0xd8c8a8, 0xa8b8a0, 0xd0a890]), H = r.range(7, 11), ab = r() < 0.3; this.mass(ctx, 'metal', x - 8, y, z, w - 20, H, d - 6, col, 12.8, 12.8, { top: false }); if (!near) return; b.hip('metal', x - 8, y + H, z, w - 20, d - 6, 3.4, ab ? 0xa87858 : 0xb8c0c4, 1, 0.4); for (const q of [-9, 9]) { b.box('paint', x - 8 + (w - 20) / 2 + 0.06, y, z + q * (d / 34), 0.15, 4.6, 5, 0x55606a); } b.box('neon', x - 8 + (w - 20) / 2 + 0.1, y + 5.2, z, 0.1, 0.12, 6, 0xffe0a8);
      const tx = x + w / 2 - 6; if (r() < 0.6) { b.cyl('steel', tx, y, z - 4, 3, 3, 7, 16, 0xe0e4e6); this.world.pole(ctx.g, tx, z - 4, 3, 0, 7); } else for (let k = 0; k < 3; k++) { b.box('metal', tx, y + k * 2.6 * (k < 2 ? 1 : 0), z - 6 + (k === 2 ? 3 : 0), 6, 2.5, 2.5, r.pick([0xb8452f, 0x2f6b8a, 0x3f7f56]), 12.8); } this.world.box(ctx.g, tx, z - 5, 3, 1.4, 0, 5); if (ab) for (let k = 0; k < 6; k++) this.prop(ctx, 'bush', x + r.range(-0.4, 0.4) * w, y, z + d / 2 - r() * 2, r() * 6, 1.4); });
    else if (T === 'park' || T === 'plaza') { if (near) { const pl = T === 'plaza'; for (const a of [[W - 9, 3.4], [3.4, D - 9]]) b.box('promenade', cx, y - 0.02, cz, a[0], 0.05, a[1], 0xf4ead8, 10); b.cyl('concrete', cx, y, cz, 6, 5.8, 0.7, 24, 0xe8e0d0); b.cyl('poolWater', cx, y + 0.5, cz, 5.3, 5.3, 0.24, 24); b.cyl('concrete', cx, y, cz, 0.9, 0.6, 2.4, 12, 0xe8e0d0); b.cyl('concrete', cx, y + 2.4, cz, 0.5, 2, 0.5, 16, 0xe8e0d0); this.world.pole(ctx.g, cx, cz, 6, 0, 0.75); if (pl) { for (let k = 0; k < 6; k++) { const a = k * 1.047, px = cx + Math.cos(a) * 16, pz = cz + Math.sin(a) * 16; b.at(px, y, pz, -a); b.box('steel', 0, 0, 0, 0.4, 5 + k * 0.8, 2.2, 0xe8e0d0); b.box('neon', 0.24, 0.4, 0, 0.05, 4.4 + k * 0.8, 0.2, k % 2 ? 0x3fe0ff : 0xff4fa3); b.at(0, 0, 0); this.world.pole(ctx.g, px, pz, 0.8, 0, 6); } }
        for (let k = 0; k < (pl ? 16 : 46); k++) { const x = r.range(inner.x0 + 3, inner.x1 - 3), z = r.range(inner.z0 + 3, inner.z1 - 3); if (Math.hypot(x - cx, z - cz) < 20 && pl || Math.hypot(x - cx, z - cz) < 9 || Math.abs(x - cx) < 3.5 || Math.abs(z - cz) < 3.5) continue; this.prop(ctx, r.pick(['treeA', 'treeC', 'treeB', 'palmA', 'bush', 'flower', 'bush']), x, y, z, r() * 6, r.range(0.8, 1.2)); } for (let k = 0; k < 4; k++) this.prop(ctx, 'bench', cx + (k < 2 ? -8 : 8), y, cz + (k % 2 ? 2.6 : -2.6), k % 2 ? Math.PI : 0); } }
    else if (T === 'gas') { this.mass(ctx, 'store', cx, y, cz + 34, 30, 4, 12, 0xffffff, 16, 4); if (near) { this.gas(b, cx, cz, y, ctx.g); b.box('paint', cx, y + 4, cz + 34, 31, 1.1, 13, 0xff7a3d); for (let k = 0; k < 5; k++) this.prop(ctx, 'treeB', inner.x0 + 4 + k * 17, y, inner.z1 - 2, k); b.quad('road', [bl.x0, y + 0.012, cz + 18], [bl.x1, y + 0.012, cz + 18], [bl.x1, y + 0.012, cz - 18], [bl.x0, y + 0.012, cz - 18], [0.05, 0, 0.48, 3]); this.mass(ctx, 'brick', cx, y, cz - 38, 60, 9.6, 14, 0xf4e4d0); } else this.mass(ctx, 'brick', cx, y, cz - 38, 60, 9.6, 14, 0xf4e4d0); }
    else if (T === 'mechanic') { this.mass(ctx, 'metal', cx, y, cz + 24, 40, 7, 18, 0x9ac4c0); this.mass(ctx, 'brick', cx, y, cz - 32, 56, 6.4, 20, 0xf0d8c8); if (near) { for (const q of [-12, 0, 12]) { b.box('paint', cx + q, y, cz + 14.95, 9, 5, 0.2, 0x22272b); b.box('neon', cx + q, y + 5.1, cz + 14.9, 9, 0.12, 0.2, 0xffd23f); } this.sign(b, 24, cx, y + 8.6, cz + 15.4, 0, 14, 3); b.box('roadPlain', cx, y - 0.08, cz - 2, 60, 0.1, 30); for (let k = 0; k < 5; k++) this.prop(ctx, 'cone', cx - 16 + k * 8, y, cz + 11, 0); for (let k = 0; k < 4; k++) for (let t = 0; t < 3; t++) { b.cyl('paint', cx + 24 + (k % 2) * 0.9, y + t * 0.24, cz + 16 + (k >> 1) * 0.9, 0.38, 0.38, 0.23, 12, 0x1c1d1f); } } }
    else if (T === 'dealer') { this.mass(ctx, 'glass', cx, y, cz + 28, 54, 6.4, 24, 0xf4f8fa, 12.8, 12.8); if (near) { b.box('paint', cx, y + 6.4, cz + 27, 58, 0.9, 30, 0xf7f7f4); b.box('neon', cx, y + 6.6, cz + 27, 58.1, 0.2, 30.1, 0x3fe0ff); this.sign(b, 25, cx, y + 9.2, cz + 13, 0, 18, 3.6); for (const q of [-24, -8, 8, 24]) b.cyl('concrete', cx + q, y, cz - 28, 3.6, 3.6, 0.25, 24, 0xffffff); for (let k = 0; k < 6; k++) this.prop(ctx, 'palmA', inner.x0 + 3 + k * 14, y, inner.z0 + 3, k); } }
    else if (T === 'hospital' || T === 'policehq') { const h = T === 'hospital'; this.mass(ctx, 'office', cx, y, cz + 8, 62, h ? 25.6 : 16, 54, h ? 0xffffff : 0xc8d4e0); this.mass(ctx, 'glass', cx, y, cz - 26, 34, 6.4, 14, 0xffffff); if (near) { b.box('paint', cx, y + 6.4, cz - 30, 40, 0.7, 24, h ? 0xe8f0f0 : 0x2f4a6b); for (const q of [-18, 18]) b.box('concrete', cx + q, y, cz - 41, 0.9, 6.4, 0.9, 0xffffff); this.sign(b, h ? 27 : 28, cx, y + 8.8, cz - 33, 0, 15, 3.2); this.roofDetail(ctx, cx, y + (h ? 25.6 : 16), cz + 8, 62, 54, r); if (h) { b.box('neon', cx, y + 19, cz - 19.2, 1.4, 5, 0.2, 0xff4a4a); b.box('neon', cx, y + 20.8, cz - 19.2, 5, 1.4, 0.2, 0xff4a4a); } for (let k = 0; k < 6; k++) this.prop(ctx, h ? 'palmB' : 'treeB', inner.x0 + 4 + k * 14, y, inner.z0 + 4, k); } }
    else if (T === 'parking') { if (near) { b.box('roadPlain', cx, y - 0.08, cz, W - 10, 0.095, D - 10); for (let k = 0; k < 24; k++) for (const s of [-1, 1]) b.box('mark', cx + s * 26, y + 0.016, inner.z0 + 6 + k * 3.6, 5.4, 0.01, 0.12); for (let k = 0; k < 4; k++) this.prop(ctx, 'treeB', cx, y, inner.z0 + 12 + k * 22, k); } }
    // letreiros das lojas com interação
    if (near) { const map = { food1: 16, shop1: 19, shop2: 20, cloth1: 21, cloth2: 22 }; for (const p of pois) if (map[p.id] !== undefined) { const wx = p.x + 1.62 + (p.x < 75 && p.x > 60 ? 0.0 : 0); this.sign(b, map[p.id], Math.max(wx, bl.x0 + 4.5), y + 5.3, p.z, Math.PI / 2, 8, 2); b.box('neon', bl.x0 + 4.7, y + 3.55, p.z, 0.1, 0.12, 8, 0x3fe0ff); } }
  }
  garage(ctx, p, side) { const x = p.x - side * 11, y = CURB; this.mass(ctx, 'plaster', x, y, p.z, 14, 5, 13, 0xf7e3c8, 4, 4); if (ctx.far) return; const b = ctx.b; b.box('paint', x + side * 7.06, y, p.z, 0.2, 3.8, 8, 0x3f5a66); for (let k = 1; k < 5; k++) b.box('paint', x + side * 7.18, y + k * 0.76, p.z, 0.05, 0.05, 8, 0x22303a); b.box('neon', x + side * 7.2, y + 4.1, p.z, 0.1, 0.12, 8.4, 0xff4fa3); b.box('concrete', p.x - side * 1, y - 0.07, p.z, 8, 0.1, 8, 0xe0dcd4, 4); this.sign(b, 26, x + side * 7.3, y + 5.6, p.z, Math.PI / 2, 5.5, 1.4); }

  /* ---------- regiões naturais ---------- */
  nature(ctx, c) {
    const r = rng(c.k * 7 + 3), add = (type, x, z, s = 1) => this.prop(ctx, type, x, MAP.terrainHeight(x, z) - 0.05, z, r() * 6.28, s);
    for (let i = 0; i < 190; i++) { const x = c.x0 + r() * CX, z = c.z0 + r() * CZ; if (x > -492 && x < 645 && z > -612 && z < 1000 || MAP.roadAt(x, z, 5)) continue; if (x < -280 && x > -900 && z > 755 && z < 1015) continue; const h = MAP.terrainHeight(x, z), cd = MAP.coastDist(x, z); if (h < WATER + 0.8 || this.farms.some(([a, q]) => Math.hypot(x - a, z - q) < 46)) continue;
      const dens = fbm(x * 0.011, z * 0.011, 3); if (cd < 58) { if (r() < 0.16) add(r.pick(['palmA', 'palmC', 'palmB']), x, z); continue; } if (dens < 0.42 && r() < 0.86) { if (r() < 0.25) add('bush', x, z, 1 + r()); continue; } add(r.pick(['treeA', 'treeC', 'treeB', 'treeC', 'palmA', 'bush', 'bush', 'rock']), x, z, r.range(0.8, 1.35)); }
    for (const [fx, fz] of this.farms) if (fx >= c.x0 && fx < c.x0 + CX && fz >= c.z0 && fz < c.z0 + CZ) { for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) { const x = fx - 18 + i * 4.8, z = fz - 42 + j * 2.9; if (!MAP.roadAt(x, z, 4)) add('crop', x, z); } for (let i = 0; i < 14; i++) { const x = fx - 21 + i * 3.1, z = fz - 14; if (!MAP.roadAt(x, z, 3)) { const y = MAP.terrainHeight(x, z); this.prop(ctx, 'fence', x, y, z, 0); } } }
    // praia: palmeiras, guarda-sóis, quiosques
    if (c.x0 + CX > 566 && c.x0 < 640) for (let i = 0; i < 90; i++) { const z = c.z0 + r() * CZ, x = 588 + r() * 32; if (z < -600 || z > 600 || (z > -310 && z < -290) || (z > 230 && z < 254)) continue; if (x < 594) { if (r() < 0.5) add(r.pick(['palmA', 'palmC']), x, z); } else if (r() < 0.55) add('umbrella', x, z); }
    if (c.x0 + CX > 566 && c.x0 < 640) for (let z = Math.ceil(c.z0 / 28) * 28; z < c.z0 + CZ; z += 28) if (z > -590 && z < 590) { this.prop(ctx, 'lamp', 566.4, CURB, z, -Math.PI / 2); if (z % 56) this.prop(ctx, 'bench', 584, CURB, z + 5, Math.PI / 2); else this.prop(ctx, 'palmA', 583, CURB, z + 9, z); }
    for (const p of MAP.POIS) if ((p.id === 'food2' || p.id === 'prop3') && p.x >= c.x0 && p.x < c.x0 + CX && p.z >= c.z0 && p.z < c.z0 + CZ && ctx.b) { const b = ctx.b, x = p.x + 6, y = CURB; b.box('wood', x, y, p.z, 5, 3, 7, 0xf2d8a8, 3); b.hip('palm', x, y + 3, p.z, 5, 7, 2, 0xe8d090, 0.3, 1.3); b.box('paint', x - 2.7, y + 1, p.z, 0.6, 0.12, 6, 0xf7f3e8); if (p.id === 'food2') this.sign(b, 17, x - 2.6, y + 3.4, p.z, Math.PI / 2, 5.5, 1.4); this.world.box(ctx.g, x, p.z, 2.5, 3.5, 0, 3); }
    // margens do rio
    if (c.x0 < -140 && c.x0 + CX > -280) for (let i = 0; i < 40; i++) { const x = r() < 0.5 ? r.range(-271, -254) : r.range(-166, -149), z = c.z0 + r() * CZ; if (z < -590 || z > 590 || MAP.BRIDGES.some((q) => Math.abs(z - q) < 13) || MAP.terrainHeight(x, z) < -0.3) continue; add(r.pick(['palmB', 'bush', 'treeB', 'flower']), x, z); }
    // rodovia: postes
    for (const e of edges) if (e.kind === 'highway') for (let s = 20; s < e.len; s += 46) { const p = MAP.pointAt(e, s); if (p.x < c.x0 || p.x >= c.x0 + CX || p.z < c.z0 || p.z >= c.z0 + CZ) continue; const o = e.w / 2 + 1.4, x = p.x - p.dz * o, z = p.z + p.dx * o; this.prop(ctx, 'lamp', x, MAP.terrainHeight(x, z), z, Math.atan2(p.dz, -p.dx)); }
  }

  /* ---------- LOD distante ---------- */
  far() {
    for (const [k, bs] of this.blocksOf) { const c = this.ensure(k), b = new Batch(), ctx = { far: [], chunk: c }; for (const bl of bs) this.buildBlock(ctx, bl); for (const [mat, x, y, z, w, h, d, col, us, vs] of ctx.far) b.box(mat, x, y, z, w, h, d, col, us, vs, { topMat: 'roof', topColor: 0xffffff, fit: true, v0: 0 }); c.far = new THREE.Group(); for (const m of b.meshes(this.M, { cast: false })) c.far.add(m); this.scene.add(c.far); c.far.visible = true; }
  }

  /* ---------- streaming ---------- */
  update(px, pz, budget = 1) {
    this.sinceScan = (this.sinceScan || 0) + 1;
    if (this.job) { this.stepJob(); if (budget < 2) return; }
    if (this.sinceScan < 12 && budget < 2) return; this.sinceScan = 0;
    let best = null, bd = 1e9;
    for (const c of this.chunks.values()) { const d = Math.hypot(Math.max(0, Math.abs(px - c.cx) - CX / 2), Math.max(0, Math.abs(pz - c.cz) - CZ / 2)); c.d = d; if (c.state === 0 && d < this.radius && d < bd) { bd = d; best = c; } else if (c.state === 2 && d > this.radius + 130) this.unload(c); if (c.props) c.props.visible = d < this.propRadius; }
    if (best && !this.job) this.startJob(best);
  }
  startJob(c) { c.state = 1; c.list = {}; c.lamps = []; const ctx = { chunk: c, b: new Batch(), g: 'c' + c.k }; const tasks = [() => this.nature(ctx, c)]; for (const bl of this.blocksOf.get(c.k) || []) tasks.push(() => this.buildBlock(ctx, bl)); tasks.push(() => this.finish(c, ctx)); this.job = tasks; }
  stepJob() { this.job.shift()(); if (!this.job.length) this.job = null; }
  loadAll(px, pz) { for (let i = 0; i < 400; i++) { this.update(px, pz, 2); if (!this.job) { this.sinceScan = 99; this.update(px, pz, 2); if (!this.job) break; } } }
  finish(c, ctx) {
    c.group = new THREE.Group(); for (const m of ctx.b.meshes(this.M)) c.group.add(m); c.props = new THREE.Group(); c.trees = new THREE.Group(); c.inst = {};
    for (const type in c.list) { const l = c.list[type], big = /palm[ABC]|tree/.test(type); const ims = this.props[type].map((q) => { const im = new THREE.InstancedMesh(q.g, q.m, l.length); im.castShadow = q.cast && !['bush', 'flower', 'crop', 'cone'].includes(type); im.receiveShadow = q.name !== 'pool'; if (q.name === 'pool') im.renderOrder = 2; return im; });
      l.forEach(([x, y, z, yaw, s], i) => { M4.compose(V.set(x, y, z), Q.setFromAxisAngle(UP, yaw), SC.set(s, s, s)); for (const im of ims) im.setMatrixAt(i, M4); const pc = PROP_COL[type]; if (!pc) return; const col = this.world.pole(ctx.g, x, z, pc[0] * s, y - 0.5, y + pc[1] * s, pc[2] ? { breakF: pc[2] } : null); if (pc[2]) col.onBreak = (v) => this.break(c, type, i, v); });
      for (const im of ims) { im.computeBoundingSphere(); (big ? c.trees : c.props).add(im); } c.inst[type] = ims; }
    c.group.add(c.trees, c.props); this.scene.add(c.group); if (c.far) c.far.visible = false; c.props.visible = c.d < this.propRadius; c.state = 2; c.list = null;
  }
  break(c, type, i, vel) { const ims = c.inst?.[type]; if (!ims) return; const m = new THREE.Matrix4(), g = new THREE.Group(); ims[0].getMatrixAt(i, m); for (const q of this.props[type]) { const me = new THREE.Mesh(q.g, q.m); me.castShadow = true; g.add(me); } m.decompose(g.position, g.quaternion, g.scale); this.scene.add(g); const zero = new THREE.Matrix4().makeScale(0, 0, 0); zero.setPosition(m.elements[12], -50, m.elements[14]); for (const im of ims) { im.setMatrixAt(i, zero); im.instanceMatrix.needsUpdate = true; } if (type === 'lamp') for (const im of c.inst.lampPool || []) { im.setMatrixAt(i, zero); im.instanceMatrix.needsUpdate = true; }
    this.debris.push({ g, v: new THREE.Vector3(vel.x * 0.75, 2.5 + Math.random() * 2, vel.z * 0.75), ax: new THREE.Vector3(vel.z, 0, -vel.x).normalize(), w: type === 'lamp' ? 2 : 6, t: 0, rest: false }); if (type === 'hydrant') this.onHydrant?.(m.elements[12], m.elements[14]); }
  unload(c) { this.scene.remove(c.group); c.group.traverse((o) => { if (o.isInstancedMesh) o.dispose(); else if (o.isMesh) o.geometry.dispose(); }); this.world.removeGroup('c' + c.k); c.group = c.props = c.trees = null; c.inst = null; c.lamps = []; c.state = 0; if (c.far) c.far.visible = true; }
  tick(dt, time, night) {
    for (let i = this.debris.length - 1; i >= 0; i--) { const d = this.debris[i]; d.t += dt; if (!d.rest) { d.v.y -= 12 * dt; d.g.position.addScaledVector(d.v, dt); d.g.rotateOnWorldAxis(d.ax, d.w * dt); const h = MAP.groundHeight(d.g.position.x, d.g.position.z, d.g.position.y + 1) + 0.15; if (d.g.position.y < h) { d.g.position.y = h; d.v.y = 0; d.v.multiplyScalar(0.6); d.w *= 0.5; if (d.v.length() < 0.6) d.rest = true; } } if (d.t > 14) { this.scene.remove(d.g); this.debris.splice(i, 1); } }
    const M = this.M; for (const k of M.night) M[k].emissiveIntensity = night * (k === 'store' ? 0.95 : 0.8); M.lampGlow.emissiveIntensity = night * 5; M.pool.opacity = night * 0.34; M.pool.visible = night > 0.02; M.neon.color.setScalar(0.75 + night * 1.5); M.sign.emissiveIntensity = 0.25 + night * 1.5; M.poolWater.emissiveIntensity = 0.2 + night * 0.9;
    const s = signalState(time); for (let p = 0; p < 2; p++) for (let c = 0; c < 3; c++) this.signalMats[p][c].emissiveIntensity = s[p] === c ? 3.2 : 0.02;
  }
  lampsNear(x, z, n) { const o = []; for (const c of this.chunks.values()) if (c.state === 2 && c.d < 60) for (const l of c.lamps) { const d = (l[0] - x) ** 2 + (l[2] - z) ** 2; if (d < 2500) o.push([d, l]); } return o.sort((a, b) => a[0] - b[0]).slice(0, n).map((q) => q[1]); }
}
// casco simples: proa em +z
export function hull(b, L, W, H, col, deck) {
  const N = 8, P = []; for (let i = 0; i <= N; i++) { const t = i / N, w = (W / 2) * (t < 0.55 ? 1 : Math.cos(((t - 0.55) / 0.45) * 1.52)), z = -L / 2 + t * L, k = 0.45 * t * t; P.push([w, z, k]); }
  for (let i = 0; i < N; i++) { const [w0, z0, k0] = P[i], [w1, z1, k1] = P[i + 1]; b.quad('paint', [w0, H + k0, z0], [w0 * 0.72, -0.4 + k0, z0], [w1 * 0.72, -0.4 + k1, z1], [w1, H + k1, z1], null, col); b.quad('paint', [-w0 * 0.72, -0.4 + k0, z0], [-w0, H + k0, z0], [-w1, H + k1, z1], [-w1 * 0.72, -0.4 + k1, z1], null, col); b.quad('wood', [-w0, H + k0 - 0.12, z0], [w0, H + k0 - 0.12, z0], [w1, H + k1 - 0.12, z1], [-w1, H + k1 - 0.12, z1], [0, 0, 1, 1], deck); for (const s of [-1, 1]) { const A = [s * (w0 + 0.04), H + k0 - 0.06, z0], B = [s * (w1 + 0.04), H + k1 - 0.06, z1], C = [s * (w1 + 0.04), H + k1 + 0.09, z1], D = [s * (w0 + 0.04), H + k0 + 0.09, z0]; s < 0 ? b.quad('paint', A, B, C, D, null, 0x2a9d9a) : b.quad('paint', B, A, D, C, null, 0x2a9d9a); } }
  b.quad('paint', [W * 0.36, -0.4, -L / 2], [-W * 0.36, -0.4, -L / 2], [-W / 2, H, -L / 2], [W / 2, H, -L / 2], null, col);
}
// fase 0/1 → 0 vermelho, 1 amarelo, 2 verde
export function signalState(t) { const c = t % 28; return [c < 11 ? 2 : c < 13 ? 1 : 0, c >= 14 && c < 25 ? 2 : c >= 25 && c < 27 ? 1 : 0]; }
export const signalFor = (n, horiz, t) => signalState(t)[(horiz ? 1 : 0) ^ ((AVE.indexOf(n.x) + STR.indexOf(n.z)) & 1)];
