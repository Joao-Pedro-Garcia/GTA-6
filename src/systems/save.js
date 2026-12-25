// Salvamento real em localStorage: versionado, validado, com cópia de segurança e exportação/importação.
const KEY = 'mare-neon.save', BAK = KEY + '.bak', CFG = 'mare-neon.cfg', VER = 1;
export const fresh = () => ({ v: VER, hero: 'nara', money: 350, hour: 16.8, day: 1, done: [], sideDone: {}, pos: { nara: [-364, 290, 1.57], teo: [578, -300, 0] }, health: 100, vehicles: [{ id: 'joana', color: 0x0f7f7a, up: {}, at: 'garage1', health: 100, fuel: 40 }], props: ['prop1'], outfit: { nara: 'base', teo: 'base' }, wardrobe: ['base'], inv: { lanche: 1, energetico: 0, kit: 1, galao: 0 }, shells: [], best: {}, stats: { drive: 0, walk: 0, stolen: 0, hits: 0, arrests: 0, hospital: 0, earned: 0, playtime: 0 }, seenIntro: false });
const num = (v, d, a = -1e9, b = 1e9) => (Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d);
export function validate(o) { // reconstrói a partir do modelo, descartando campos inválidos
  if (!o || typeof o !== 'object' || o.v !== VER) return null; const f = fresh(), arr = (a, t) => (Array.isArray(a) ? a.filter((x) => typeof x === t) : []);
  f.hero = o.hero === 'teo' ? 'teo' : 'nara'; f.money = Math.floor(num(o.money, 350, 0, 1e8)); f.hour = num(o.hour, 16.8, 0, 24); f.day = num(o.day, 1, 1); f.done = arr(o.done, 'string'); f.sideDone = o.sideDone && typeof o.sideDone === 'object' ? o.sideDone : {}; f.health = num(o.health, 100, 20, 100); for (const h of ['nara', 'teo']) { const p = o.pos?.[h]; if (Array.isArray(p) && p.every(Number.isFinite) && Math.abs(p[0]) < 1500 && Math.abs(p[1]) < 1500) f.pos[h] = p.slice(0, 3); if (typeof o.outfit?.[h] === 'string') f.outfit[h] = o.outfit[h]; }
  if (Array.isArray(o.vehicles)) f.vehicles = o.vehicles.filter((v) => v && typeof v.id === 'string').slice(0, 14).map((v) => ({ id: v.id, color: num(v.color, 0xffffff, 0, 0xffffff), up: { motor: num(v.up?.motor, 0, 0, 3), freio: num(v.up?.freio, 0, 0, 3), pneu: num(v.up?.pneu, 0, 0, 3) }, at: typeof v.at === 'string' ? v.at : 'garage1', health: num(v.health, 100, 0, 100), fuel: num(v.fuel, 40, 0, 300) })); f.props = [...new Set(['prop1', ...arr(o.props, 'string')])]; f.wardrobe = [...new Set(['base', ...arr(o.wardrobe, 'string')])]; for (const k in f.inv) f.inv[k] = Math.floor(num(o.inv?.[k], 0, 0, 20)); f.shells = arr(o.shells, 'number'); for (const k in o.best || {}) f.best[k] = num(o.best[k], 999); for (const k in f.stats) f.stats[k] = num(o.stats?.[k], 0, 0, 1e12); f.seenIntro = !!o.seenIntro; return f; }
// em iframes isolados, até ler window.localStorage lança erro
function browserStore() { try { return globalThis.localStorage; } catch { return null; } }
export class Save {
  constructor(store = browserStore()) { this.store = store; this.ok = true; this.data = fresh(); try { store.setItem(KEY + '.t', '1'); store.removeItem(KEY + '.t'); } catch { this.ok = false; } }
  read(k) { try { return validate(JSON.parse(this.store.getItem(k))); } catch { return null; } }
  exists() { return this.ok && !!(this.read(KEY) || this.read(BAK)); }
  load() { const d = this.ok && (this.read(KEY) || this.read(BAK)); if (d) this.data = d; return !!d; }
  write() { if (!this.ok) return false; try { const old = this.store.getItem(KEY); if (old && this.read(KEY)) this.store.setItem(BAK, old); this.store.setItem(KEY, JSON.stringify(this.data)); return true; } catch { return false; } }
  wipe() { this.data = fresh(); try { this.store.removeItem(KEY); this.store.removeItem(BAK); } catch { /* sem armazenamento */ } }
  export() { return btoa(unescape(encodeURIComponent(JSON.stringify(this.data)))); }
  import(s) { try { const d = validate(JSON.parse(decodeURIComponent(escape(atob(s.trim()))))); if (!d) return false; this.data = d; return this.write() || true; } catch { return false; } }
  config(c) { try { if (c) this.store.setItem(CFG, JSON.stringify(c)); else return JSON.parse(this.store.getItem(CFG)) || {}; } catch { return {}; } }
}
