// Protótipos de objetos repetidos (instanciados por região), modelados no Blender.
import { Batch } from './batch.js';
import { ASSETS } from './assets.js';
const NAMES = ['lamp', 'bench', 'bin', 'hydrant', 'sign', 'umbrella', 'cone', 'fence', 'rock', 'busStop', 'planter', 'palmA', 'palmB', 'palmC', 'treeA', 'treeB', 'treeC', 'bush', 'flower', 'crop', 'agave', 'grassTuft', 'tallGrass', 'rockB'];
const FLAT = new Set(['pool', 'neon', 'glassy', 'lampGlow']);
export function createProps(M) {
  const P = {}; for (const n of NAMES) P[n] = ASSETS.get(n).map(({ m, g }) => ({ g, m: M[m], cast: !FLAT.has(m), name: m }));
  const b = new Batch(); b.quad('pool', [-7, 0.09, 9.2], [7, 0.09, 9.2], [7, 0.09, -4.8], [-7, 0.09, -4.8]); P.lampPool = b.meshes(M).map((m) => ({ g: m.geometry, m: m.material, cast: false, name: 'pool' })); return P;
}
// [raio do colisor, altura, força de quebra (0 = sólido)]
export const PROP_COL = { palmA: [0.28, 8], palmB: [0.28, 6], palmC: [0.3, 10], treeA: [0.34, 5], treeB: [0.3, 4], treeC: [0.4, 6], lamp: [0.14, 7, 7000], bin: [0.3, 1, 900], hydrant: [0.2, 0.8, 2500], sign: [0.06, 2.4, 1500], bench: [0.6, 0.9, 2500], umbrella: [0.1, 2.2, 600], cone: [0.2, 0.7, 60], fence: [1.2, 1.2, 1800], rock: [0.95, 0.9], rockB: [0.75, 1.2], busStop: [0.9, 2.6], planter: [0.5, 0.9] };
