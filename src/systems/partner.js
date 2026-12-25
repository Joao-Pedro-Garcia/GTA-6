// Parceiro: o outro protagonista vive no mundo, conversa, segue a pé e embarca como passageiro.
import { Ped } from '../entities/peds.js';
import { seat } from '../entities/player.js';
import { dampAngle } from '../util.js';
const NAME = { nara: 'Nara', teo: 'Téo' }, CHAT = [['nara', 'Quando a poeira baixar, eu reabro a oficina do pai.', 'teo', 'E eu te arrumo o primeiro cliente: eu.'], ['teo', 'Essa cidade fica bonita vista do mar.', 'nara', 'De longe tudo fica bonito, Téo.'], ['nara', 'Você ainda enjoa em curva?', 'teo', 'Só quando é você que dirige.'], ['teo', 'Aposto uma moqueca que a gente é seguido.', 'nara', 'Então olha pra trás e para de falar.'], ['nara', 'Primo, você acredita no Ciro?', 'teo', 'Acredito no dinheiro dele. Nele, não.']];
export class Partner {
  constructor(G) { this.G = G; this.state = 'stay'; this.chatT = 40; this.ci = 0; }
  get id() { return this.G.player.hero === 'nara' ? 'teo' : 'nara'; }
  spawn(x, z) { if (this.p) this.G.peds.remove(this.p); const p = (this.p = new Ped(this.G, x, z, this.G.player.lookFor(this.id))); p.keep = true; p.st = 'script'; p.anim = 'idle'; p.brave = 2; p.partner = true; p.dodge = () => {}; p.scare = () => {}; this.G.peds.list.push(p); return p; }
  follow() { this.state = 'follow'; } stay() { this.state = 'stay'; if (this.v) this.alight(this.v); }
  toggle() { const G = this.G, p = this.p; if (this.lock) return G.ui.toast(`${NAME[this.id]} já está com você nesta missão.`); if (this.state === 'follow') { this.stay(); G.ui.sub(NAME[this.id], 'Beleza, espero por aqui.', 2.5); } else if (p && p.d < 30) { this.follow(); G.ui.sub(NAME[this.id], 'Tô contigo. Bora.', 2.5); } else G.ui.toast(`${NAME[this.id]} está longe. Pressione T para trocar.`); }
  board(v) { const s = v.spec; if (!this.p || this.p.d > 25 || s.body === 'jamanta') return; this.want = v; }
  alight(v) { this.want = null; if (!this.v) return; const o = this.v.body.obb, p = this.p; this.v = null; p.x = o.x - o.c * (o.hx + 0.7); p.z = o.z + o.s * (o.hx + 0.7); p.y = this.G.world.floorAt(p.x, p.z, v ? v.pos.y + 0.3 : 3, 0.8); p.riding = false; p.char.root.rotation.set(0, 0, 0); }
  update(dt) {
    const G = this.G, p = this.p, P = G.player; if (!p) return; if (this.v && (this.v.gone || P.vehicle !== this.v)) this.alight(this.v);
    if (this.v) { seat(p.char, this.v, 1, dt); p.x = this.v.pos.x; p.z = this.v.pos.z; p.y = this.v.pos.y; p.d = 0; this.chatT -= dt; if (this.chatT < 0 && !G.missions.busy && !G.police.level && P.vehicle.speed > 6) { this.chatT = 55; const c = CHAT[this.ci++ % CHAT.length]; G.ui.sub(NAME[c[0]], c[1], 3.6); G.ui.sub(NAME[c[2]], c[3], 3.6); } return; }
    if (this.state !== 'follow') { p.v = 0; p.anim = 'idle'; return; } let tx = P.pos.x, tz = P.pos.z, near = 2.4; const w = this.want; if (w && !w.gone && P.vehicle === w) { const o = w.body.obb; tx = o.x - o.c * (o.hx + 0.6); tz = o.z + o.s * (o.hx + 0.6); near = 0.7; const d = Math.hypot(tx - p.x, tz - p.z); this.wt = (this.wt || 0) + dt; if (d < 1.2 || (this.wt > 4 && p.d < 30)) { this.v = w; this.want = null; this.wt = 0; p.riding = true; G.audio.play('door_close', { pos: w.pos }); return; } } else if (P.vehicle && !w && p.d < 22) this.board(P.vehicle);
    const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz); if (d > 70 && !P.vehicle) { p.x = P.pos.x - Math.sin(G.cam.yaw) * 7; p.z = P.pos.z - Math.cos(G.cam.yaw) * 7; p.y = P.pos.y; } if (d > near) { p.go(dx / d, dz / d, d > 7 ? 7 : d > 3.5 ? 4.2 : 2, dt); p.anim = p.v > 2.8 ? 'run' : 'walk'; } else { p.v = 0; p.anim = 'idle'; p.yaw = dampAngle(p.yaw, Math.atan2(P.pos.x - p.x, P.pos.z - p.z), 4, dt); } }
}
export { NAME };
