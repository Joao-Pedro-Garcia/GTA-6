// Veículos modelados no Blender: materiais, dois níveis de detalhe, luzes, rodas e lataria que amassa.
import * as THREE from 'three';
import { ASSETS } from '../world/assets.js';
import { clamp } from '../util.js';
const std = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, ...o });
let MAT = null; const paints = new Map(), DENT = ['body', 'paint', 'trim', 'glass', 'head', 'tail', 'chrome'];
export function vehicleMaterials() {
  return (MAT ||= { trim: std({ roughness: 0.62, metalness: 0.05 }), chrome: std({ roughness: 0.2, metalness: 0.92 }), glass: new THREE.MeshPhysicalMaterial({ color: 0x141c20, roughness: 0.03, metalness: 0.2, transparent: true, opacity: 0.6, side: THREE.DoubleSide, envMapIntensity: 1.6 }), wheel: std({ roughness: 0.45, metalness: 0.45 }), neon: new THREE.MeshBasicMaterial({ vertexColors: true }), lampGlow: std({ emissive: 0xffd6a0, emissiveIntensity: 0.6 }),
    headOff: std({ color: 0xe8eef2, roughness: 0.3, metalness: 0.1 }), headOn: std({ color: 0xffffff, emissive: 0xfff0d0, emissiveIntensity: 5 }), tailOff: std({ color: 0x8a1212, roughness: 0.12, emissive: 0xff1010, emissiveIntensity: 0.1 }), tailOn: std({ color: 0x8a1010, emissive: 0xff1818, emissiveIntensity: 1.3 }), brake: std({ color: 0xff2020, emissive: 0xff1c1c, emissiveIntensity: 5 }),
    sirR: std({ color: 0x8a1414, roughness: 0.15, emissive: 0xff2020, emissiveIntensity: 0 }), sirB: std({ color: 0x14248a, roughness: 0.15, emissive: 0x2050ff, emissiveIntensity: 0 }) });
}
export function paintMat(c) { if (!paints.has(c)) paints.set(c, new THREE.MeshPhysicalMaterial({ color: c, vertexColors: true, roughness: 0.34, metalness: 0.4, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 1.15 })); return paints.get(c); }
export class VehicleModel {
  constructor(id, spec, color) {
    const M = vehicleMaterials(); this.id = id; this.spec = spec; this.color = color; this.root = new THREE.Group(); this.tilt = new THREE.Group(); this.near = new THREE.Group(); this.far = new THREE.Group(); this.tilt.add(this.near, this.far); this.root.add(this.tilt); this.meshes = {}; this.lod = {};
    const add = (list, grp, map) => { for (const { m, g } of list) { const me = new THREE.Mesh(g, m === 'body' || m === 'paint' ? paintMat(color) : m === 'head' ? M.headOff : m === 'tail' ? M.tailOff : M[m] || M.trim); me.castShadow = m === 'body' || m === 'paint' || m === 'trim'; me.receiveShadow = me.castShadow; if (m === 'glass') me.renderOrder = 3; grp.add(me); map[m] = me; } };
    add(ASSETS.get(id), this.near, this.meshes); add(ASSETS.get(id + '_lod'), this.far, this.lod); this.far.visible = false;
    if (this.meshes.sirR) { this.sirR = M.sirR.clone(); this.sirB = M.sirB.clone(); for (const q of [this.meshes, this.lod]) { if (q.sirR) q.sirR.material = this.sirR; if (q.sirB) q.sirB.material = this.sirB; } }
    this.wheels = []; const w = ASSETS.get(id + '_wheel'); if (w) for (let i = 0; i < (spec.kind === 'moto' ? 2 : 4); i++) { const m = new THREE.Mesh(w[0].g, M.wheel); m.castShadow = true; m.receiveShadow = true; m.rotation.order = 'YXZ'; (spec.kind === 'moto' ? this.tilt : this.root).add(m); this.wheels.push(m); } this.src = DENT.filter((n) => this.meshes[n]).map((n) => [n, this.meshes[n].geometry]); this.dented = false; this.state = '';
  }
  static make(id, spec, color) { return new VehicleModel(id, spec, color); }
  setColor(c) { this.color = c; for (const q of [this.meshes, this.lod]) for (const n of ['body', 'paint']) if (q[n]) q[n].material = paintMat(c); }
  setDist(d) { const f = d > (this.dented ? 95 : 48); if (f !== this.far.visible) { this.far.visible = f; this.near.visible = !f; } }
  update(body, lights, braking, siren, t) {
    const y = -body.comY; this.root.position.copy(body.pos); this.root.quaternion.copy(body.quat); this.tilt.position.y = y; this.tilt.rotation.z = body.moto ? -body.lean : 0;
    for (let i = 0; i < this.wheels.length; i++) { const k = body.moto ? i * 2 : i, w = body.wheels[k], m = this.wheels[i], cy = body.mountY - body.rest + Math.min(w.comp, body.rest); m.position.set(body.moto ? 0 : w.x, body.moto ? this.spec.r : cy, w.z); m.rotation.set(w.spin, w.front ? body.steer : 0, 0); }
    const M = MAT, st = (lights ? 'L' : '') + (braking ? 'B' : ''); if (st !== this.state) { this.state = st; for (const q of [this.meshes, this.lod]) { if (q.head) q.head.material = lights ? M.headOn : M.headOff; if (q.tail) q.tail.material = braking ? M.brake : lights ? M.tailOn : M.tailOff; } }
    if (this.sirR) { const a = siren ? Math.sin(t * 14) : -1; this.sirR.emissiveIntensity = siren ? (a > 0 ? 9 : 0.2) : 0; this.sirB.emissiveIntensity = siren ? (a < 0 ? 9 : 0.2) : 0; }
  }
  // Amassa a lataria perto do ponto de impacto (coordenadas de mundo)
  dent(p, dir, amt) {
    if (!this.dented) { for (const [n] of this.src) this.meshes[n].geometry = this.meshes[n].geometry.clone(); this.dented = true; } this.root.updateMatrixWorld(); const l = this.tilt.worldToLocal(p.clone()), d = dir.clone().applyQuaternion(this.root.quaternion.clone().conjugate()), R = 0.95 + amt * 0.3; l.y = clamp(l.y, 0.3, this.spec.H * 0.8);
    for (const [n] of this.src) { const a = this.meshes[n].geometry.attributes.position, A = a.array; let ch = false; for (let i = 0; i < A.length; i += 3) { const x = A[i], y = A[i + 1], z = A[i + 2], q = Math.hypot(x - l.x, (y - l.y) * 0.8, z - l.z); if (q > R) continue; const k = (1 - q / R) ** 2 * amt * (0.7 + 0.6 * Math.abs(Math.sin(x * 23 + z * 17 + y * 31))); A[i] = clamp(x + d.x * k, -this.spec.W, this.spec.W); A[i + 1] = y + d.y * k - k * 0.12; A[i + 2] = z + d.z * k; ch = true; } if (ch) { a.needsUpdate = true; if (n === 'body') this.meshes[n].geometry.computeVertexNormals(); } } }
  repair() { if (!this.dented) return; this.dented = false; for (const [n, g] of this.src) { this.meshes[n].geometry.dispose(); this.meshes[n].geometry = g; } }
  dispose() { if (this.dented) for (const [n] of this.src) this.meshes[n].geometry.dispose(); this.sirR?.dispose(); this.sirB?.dispose(); }
}
