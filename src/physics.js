// Colisores estáticos (caixas orientadas e cilindros) em grade espacial + consultas.
import { groundHeight } from './world/map.js';
import { clamp } from './util.js';

const CS = 20;
const key = (i, j) => i * 8192 + j;
export class StaticWorld {
  constructor() { this.cells = new Map(); this.groups = new Map(); this.stamp = 0; }
  // yaw em radianos; hx/hz meia-extensão
  box(group, x, z, hx, hz, y0, y1, yaw = 0, extra) {
    const c = { t: 0, x, z, hx, hz, y0, y1, c: Math.cos(yaw), s: Math.sin(yaw), q: 0, ...extra };
    const r = yaw ? Math.hypot(hx, hz) : 0; this._add(group, c, yaw ? r : hx, yaw ? r : hz); return c;
  }
  pole(group, x, z, r, y0, y1, extra) { const c = { t: 1, x, z, r, hx: r, hz: r, y0, y1, c: 1, s: 0, q: 0, ...extra }; this._add(group, c, r, r); return c; }
  _add(group, c, ex, ez) {
    c.cells = [];
    for (let i = Math.floor((c.x - ex) / CS); i <= Math.floor((c.x + ex) / CS); i++)
      for (let j = Math.floor((c.z - ez) / CS); j <= Math.floor((c.z + ez) / CS); j++) {
        const k = key(i, j); let l = this.cells.get(k); if (!l) this.cells.set(k, (l = [])); l.push(c); c.cells.push(k);
      }
    if (!this.groups.has(group)) this.groups.set(group, []); this.groups.get(group).push(c);
  }
  remove(c) { for (const k of c.cells) { const l = this.cells.get(k); if (!l) continue; const i = l.indexOf(c); if (i >= 0) l.splice(i, 1); if (!l.length) this.cells.delete(k); } c.dead = true; }
  removeGroup(g) { const l = this.groups.get(g); if (l) for (const c of l) if (!c.dead) this.remove(c); this.groups.delete(g); }
  near(x, z, r, fn) {
    const st = ++this.stamp;
    for (let i = Math.floor((x - r) / CS); i <= Math.floor((x + r) / CS); i++) for (let j = Math.floor((z - r) / CS); j <= Math.floor((z + r) / CS); j++) {
      const l = this.cells.get(key(i, j)); if (!l) continue;
      for (let n = 0; n < l.length; n++) { const c = l[n]; if (c.q !== st) { c.q = st; fn(c); } }
    }
  }
  // Altura pisável (terreno + topo de caixas) logo abaixo de y+step
  floorAt(x, z, y, step = 0.55) {
    let h = groundHeight(x, z, y);
    this.near(x, z, 0.1, (c) => {
      if (c.t || c.y1 > y + step || c.y1 <= h) return;
      const dx = x - c.x, dz = z - c.z, lx = dx * c.c - dz * c.s, lz = dx * c.s + dz * c.c;
      if (Math.abs(lx) <= c.hx + 0.12 && Math.abs(lz) <= c.hz + 0.12) h = c.y1;
    });
    return h;
  }
  // Empurra um cilindro vertical para fora dos obstáculos. p={x,z}
  pushOut(p, r, y, h, step = 0.55) {
    let hit = null;
    for (let it = 0; it < 2; it++) this.near(p.x, p.z, r + 0.5, (c) => {
      if (c.y1 <= y + step || c.y0 >= y + h) return;
      const dx = p.x - c.x, dz = p.z - c.z;
      if (c.t) { const d = Math.hypot(dx, dz), m = r + c.r; if (d < m) { const k = d > 1e-4 ? m / d : 0; p.x = c.x + (k ? dx * k : m); p.z = c.z + dz * k; hit = c; } return; }
      const lx = dx * c.c - dz * c.s, lz = dx * c.s + dz * c.c;
      const qx = clamp(lx, -c.hx, c.hx), qz = clamp(lz, -c.hz, c.hz);
      let nx = lx - qx, nz = lz - qz; const d = Math.hypot(nx, nz);
      if (d >= r) return;
      if (d > 1e-5) { const k = (r - d) / d; nx *= k; nz *= k; }
      else { const ax = c.hx - Math.abs(lx), az = c.hz - Math.abs(lz); if (ax < az) { nx = (lx < 0 ? -1 : 1) * (ax + r); nz = 0; } else { nx = 0; nz = (lz < 0 ? -1 : 1) * (az + r); } }
      p.x += nx * c.c + nz * c.s; p.z += -nx * c.s + nz * c.c; hit = c;
    });
    return hit;
  }
  // Raio 3D contra colisores e terreno; devolve distância (ou max)
  ray(ox, oy, oz, dx, dy, dz, max, ignorePoles = true) {
    let best = max; const st = ++this.stamp, steps = Math.ceil(max / (CS * 0.5));
    for (let s = 0; s <= steps; s++) {
      const t = (s / steps) * max; if (t > best + CS) break;
      const i = Math.floor((ox + dx * t) / CS), j = Math.floor((oz + dz * t) / CS);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        const l = this.cells.get(key(i + a, j + b)); if (!l) continue;
        for (const c of l) {
          if (c.q === st) continue; c.q = st; if (c.t && ignorePoles) continue; if (c.noCam) continue;
          const rx = ox - c.x, rz = oz - c.z, lx = rx * c.c - rz * c.s, lz = rx * c.s + rz * c.c, vx = dx * c.c - dz * c.s, vz = dx * c.s + dz * c.c;
          let t0 = 0, t1 = best;
          const ax = [[lx, vx, -c.hx, c.hx], [oy, dy, c.y0, c.y1], [lz, vz, -c.hz, c.hz]];
          let ok = true;
          for (const [o, v, lo, hi] of ax) {
            if (Math.abs(v) < 1e-7) { if (o < lo || o > hi) { ok = false; break; } continue; }
            let a0 = (lo - o) / v, a1 = (hi - o) / v; if (a0 > a1) [a0, a1] = [a1, a0];
            t0 = Math.max(t0, a0); t1 = Math.min(t1, a1); if (t0 > t1) { ok = false; break; }
          }
          if (ok && t0 < best) best = t0;
        }
      }
    }
    return best;
  }
  sees(a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, d = Math.hypot(dx, dy, dz) || 1;
    return this.ray(a.x, a.y, a.z, dx / d, dy / d, dz / d, d) >= d - 0.6;
  }
}

// SAT 2D entre duas caixas orientadas {x,z,hx,hz,c,s}. Devolve {nx,nz,depth,px,pz} com normal de B para A.
const ax = [0, 0, 0, 0, 0, 0, 0, 0];
export function obbHit(A, B) {
  const dx = A.x - B.x, dz = A.z - B.z;
  // eixos: local x = (c,-s) ; local z = (s,c)
  ax[0] = A.c; ax[1] = -A.s; ax[2] = A.s; ax[3] = A.c; ax[4] = B.c; ax[5] = -B.s; ax[6] = B.s; ax[7] = B.c;
  let depth = 1e9, nx = 0, nz = 0;
  for (let i = 0; i < 8; i += 2) {
    const x = ax[i], z = ax[i + 1];
    const ra = A.hx * Math.abs(x * A.c - z * A.s) + A.hz * Math.abs(x * A.s + z * A.c);
    const rb = B.hx * Math.abs(x * B.c - z * B.s) + B.hz * Math.abs(x * B.s + z * B.c);
    const d = dx * x + dz * z, o = ra + rb - Math.abs(d);
    if (o <= 0) return null;
    if (o < depth) { depth = o; const sg = d < 0 ? -1 : 1; nx = x * sg; nz = z * sg; }
  }
  // contato: média dos vértices de cada caixa dentro da outra
  let px = 0, pz = 0, n = 0;
  const verts = (P, Q) => { for (let i = 0; i < 4; i++) {
    const lx = (i & 1 ? 1 : -1) * P.hx, lz = (i & 2 ? 1 : -1) * P.hz, wx = P.x + lx * P.c + lz * P.s, wz = P.z - lx * P.s + lz * P.c;
    const qx = wx - Q.x, qz = wz - Q.z; if (Math.abs(qx * Q.c - qz * Q.s) <= Q.hx + 0.02 && Math.abs(qx * Q.s + qz * Q.c) <= Q.hz + 0.02) { px += wx; pz += wz; n++; }
  } };
  verts(A, B); verts(B, A);
  if (n) { px /= n; pz /= n; } else { px = (A.x + B.x) / 2; pz = (A.z + B.z) / 2; }
  return { nx, nz, depth, px, pz };
}
export function circleHit(A, x, z, r) {
  const dx = x - A.x, dz = z - A.z, lx = dx * A.c - dz * A.s, lz = dx * A.s + dz * A.c;
  const qx = clamp(lx, -A.hx, A.hx), qz = clamp(lz, -A.hz, A.hz), ex = qx - lx, ez = qz - lz, d = Math.hypot(ex, ez);
  if (d >= r || d < 1e-5) return null;
  const nx = ex / d, nz = ez / d;
  return { nx: nx * A.c + nz * A.s, nz: -nx * A.s + nz * A.c, depth: r - d, px: x + (nx * A.c + nz * A.s) * r, pz: z + (-nx * A.s + nz * A.c) * r };
}
