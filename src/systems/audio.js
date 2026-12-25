// Áudio completo do jogo, 100% sintetizado com Web Audio API (sem arquivos, sem dependências).
// Grafo: fontes -> barramentos (sfx / música / ambiente) -> master -> compressor -> limitador -> saída.

const num = (v, d = 0) => (Number.isFinite(v) ? v : d);
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, num(v, a)));
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

// Ajuste suave de AudioParam, protegido contra NaN e chamadas redundantes
function ramp(ctx, p, v, tc = 0.05) {
  if (!Number.isFinite(v) || (p._v !== undefined && Math.abs(p._v - v) < 1e-4)) return;
  p._v = v;
  p.setTargetAtTime(v, ctx.currentTime, tc);
}

// Gerador pseudoaleatório com semente (mulberry32)
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Perfil de cada motor: faixa de frequência de explosão, harmônicos, filtro e volume
const ENGINES = {
  car:   { lo: 34, hi: 190, sub: 0.55, high: 0.16, noise: 0.20, cut: 280, open: 1900, body: 110, level: 0.12, rough: 0.30, harm: [1, .7, .45, .5, .22, .25, .1, .12, .06] },
  sport: { lo: 46, hi: 310, sub: 0.40, high: 0.30, noise: 0.22, cut: 380, open: 3400, body: 160, level: 0.12, rough: 0.22, harm: [1, .8, .75, .55, .5, .35, .3, .22, .18, .12, .1] },
  moto:  { lo: 52, hi: 390, sub: 0.25, high: 0.28, noise: 0.16, cut: 450, open: 3600, body: 230, level: 0.095, rough: 0.40, harm: [1, .9, .5, .65, .4, .45, .2, .2, .15] },
  truck: { lo: 23, hi: 92,  sub: 0.80, high: 0.10, noise: 0.40, cut: 200, open: 900,  body: 75,  level: 0.155, rough: 0.45, harm: [1, .85, .7, .45, .4, .25, .2, .15] },
  boat:  { lo: 30, hi: 130, sub: 0.65, high: 0.08, noise: 0.50, cut: 240, open: 900,  body: 90,  level: 0.125, rough: 0.50, harm: [1, .6, .5, .3, .2, .1] },
};

// Intervalo mínimo (s) entre sons iguais
const RATE = { crash: 0.06, scrape: 0.12, step: 0.09, step_sand: 0.09, step_water: 0.09, horn: 0.15, horn_truck: 0.3, thunder: 1.2, splash: 0.1, shove: 0.1, yell: 0.15, checkpoint: 0.15 };
const MAX_VOICES = 24;

// Rádios: progressões e padrões próprios. Acorde = [fundamental MIDI, intervalos]
const M7 = [0, 4, 7, 11], m7 = [0, 3, 7, 10], M9 = [0, 4, 11, 14], m9 = [0, 3, 10, 14], D7 = [0, 4, 10, 14], m6 = [0, 3, 7, 9], maj = [0, 4, 7, 12], min = [0, 3, 7, 12];
const RADIOS = [
  { style: 'synth', bpm: 102, seed: 887, swing: 0, scale: [0, 3, 5, 7, 10], tonic: 69,
    progs: [[[45, m9], [41, M7], [48, M9], [43, maj]], [[38, m9], [41, M9], [45, m7], [40, m7]], [[41, M7], [43, maj], [40, m7], [45, m9]]] },
  { style: 'bossa', bpm: 68, seed: 943, swing: 0.04, scale: [0, 2, 4, 7, 9], tonic: 74,
    progs: [[[50, M9], [47, D7], [52, m9], [45, D7]], [[43, M7], [43, m6], [42, m7], [47, D7]], [[52, m9], [45, D7], [50, M9], [47, m7]]] },
  { style: 'baile', bpm: 130, seed: 1019, swing: 0, scale: [0, 3, 5, 6, 7, 10], tonic: 64,
    progs: [[[40, min], [40, min], [43, maj], [38, maj]], [[40, min], [36, maj], [40, min], [47, min]]] },
  { style: 'dub', bpm: 74, seed: 1065, swing: 0.16, scale: [0, 2, 3, 7, 10], tonic: 67,
    progs: [[[43, m7], [43, m7], [48, m7], [50, m7]], [[43, m7], [41, maj], [39, M7], [41, maj]], [[48, m9], [43, m7], [48, m9], [50, D7]]] },
];
const FORM = ['intro', 'main', 'main', 'build', 'main', 'break', 'build', 'main']; // 4 compassos cada

export class AudioSystem {
  constructor() {
    this.ctx = null;
    this.radioAlways = false;
    this.station = 0;
    this.stations = [
      { id: 'off', name: 'Rádio desligada', desc: 'Só o som das ruas' },
      { id: 'neon', name: 'Neon Litoral 88.7', desc: 'Synthwave para a orla à noite' },
      { id: 'brisa', name: 'Brisa Mansa 94.3', desc: 'Bossa e lounge ao pôr do sol' },
      { id: 'cais', name: 'Batidão do Cais 101.9', desc: 'Baile eletrônico e percussão pesada' },
      { id: 'mare', name: 'Maré Dub 106.5', desc: 'Dub e reggae sem pressa' },
    ];
    this.volumes = { master: 0.9, sfx: 1, music: 0.8, ambient: 0.8 };
    this._voices = [];
    this._last = {};
    this._inVehicle = false;
    this._paused = false;
    this._sirenOn = false;
    this._kind = null;
    this._t = 0;
    this._timer = null;
    this._seq = null;
    this._amb = { horn: 5, bird: 3, frog: 2 };
  }

  // Cria (na primeira vez) ou retoma o contexto; chamar em um gesto do usuário
  resume() {
    if (!this.ctx) {
      const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!AC) return;
      try {
        this.ctx = new AC();
        this._build();
      } catch (e) {
        console.warn('Áudio indisponível:', e);
        this.ctx = null;
        return;
      }
    }
    if (this.ctx.state === 'suspended') this.ctx.resume()?.catch(() => {});
    if (!this._timer) {
      this._timer = setInterval(() => this._schedule(), 60);
      this._timer?.unref?.();
    }
  }

  setVolumes(v = {}) {
    for (const k of Object.keys(this.volumes)) if (Number.isFinite(v[k])) this.volumes[k] = clamp(v[k]);
    if (this.ctx) this._applyVolumes();
  }

  // ---------- construção do grafo ----------
  _gain(value = 0, dest) {
    const g = this.ctx.createGain();
    g.gain.value = value;
    if (dest) g.connect(dest);
    return g;
  }

  _filter(type, freq, q = 0.7, dest) {
    const f = this.ctx.createBiquadFilter();
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    if (dest) f.connect(dest);
    return f;
  }

  _osc(type, freq, dest) {
    const o = this.ctx.createOscillator();
    if (typeof type === 'string') o.type = type; else o.setPeriodicWave(type);
    o.frequency.value = freq;
    if (dest) o.connect(dest);
    o.start();
    return o;
  }

  _loop(buf, dest) {
    const s = this.ctx.createBufferSource();
    s.buffer = buf; s.loop = true;
    if (dest) s.connect(dest);
    s.start(0, Math.random() * buf.duration);
    return s;
  }

  _panner(dest, ref = 8, rolloff = 1.1) {
    const p = this.ctx.createPanner();
    p.panningModel = 'equalpower'; p.distanceModel = 'inverse';
    p.refDistance = ref; p.rolloffFactor = rolloff; p.maxDistance = 600;
    p.connect(dest);
    return p;
  }

  _place(p, x, y, z, smooth = true) {
    if (![x, y, z].every(Number.isFinite)) return;
    if (p.positionX) {
      if (smooth) { ramp(this.ctx, p.positionX, x); ramp(this.ctx, p.positionY, y); ramp(this.ctx, p.positionZ, z); }
      else { p.positionX.value = x; p.positionY.value = y; p.positionZ.value = z; }
    } else p.setPosition(x, y, z);
  }

  _noiseBuffer(color) {
    const len = this.ctx.sampleRate * 3;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (color === 'white') d[i] = w * 0.8;
      else if (color === 'pink') {
        b0 = 0.99765 * b0 + w * 0.099; b1 = 0.963 * b1 + w * 0.2965; b2 = 0.57 * b2 + w * 1.0527;
        d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.18;
      } else { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.2; }
    }
    // emenda o fim com o começo para o loop não estalar
    const fade = 2048;
    for (let i = 0; i < fade; i++) {
      const k = i / fade;
      d[len - fade + i] = d[len - fade + i] * (1 - k) + d[i] * k;
    }
    return buf;
  }

  _curve(fn) {
    const c = new Float32Array(1025);
    for (let i = 0; i < c.length; i++) c[i] = fn(i / 512 - 1);
    return c;
  }

  _build() {
    const ctx = this.ctx;
    this.noise = { white: this._noiseBuffer('white'), pink: this._noiseBuffer('pink'), brown: this._noiseBuffer('brown') };

    // saída: compressor suave, limitador rápido e teto rígido em 0.97
    const ceil = ctx.createWaveShaper();
    ceil.curve = this._curve((x) => {
      const a = Math.abs(x);
      return a < 0.75 ? x : Math.sign(x) * (0.75 + 0.22 * Math.tanh((a - 0.75) / 0.22));
    });
    ceil.connect(ctx.destination);
    this.output = ceil;
    const lim = ctx.createDynamicsCompressor();
    lim.threshold.value = -4; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.002; lim.release.value = 0.12;
    lim.connect(ceil);
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 12; comp.ratio.value = 3; comp.attack.value = 0.008; comp.release.value = 0.25;
    comp.connect(lim);

    this.master = this._gain(0, comp);
    this.sfxBus = this._gain(1, this.master);
    this.musicBus = this._gain(1, this.master);
    this.ambBus = this._gain(1, this.master);
    this.world = this._gain(1, this.sfxBus);   // loops do mundo (zerados na pausa)
    this.nature = this._gain(1, this.ambBus);

    this._buildEngine();
    this._buildLoops();
    this._buildSpatial();
    this._buildMusic();
    this._applyVolumes();
  }

  _applyVolumes() {
    const v = this.volumes, c = this.ctx;
    ramp(c, this.master.gain, v.master, 0.08);
    ramp(c, this.sfxBus.gain, v.sfx, 0.08);
    ramp(c, this.musicBus.gain, v.music, 0.08);
    ramp(c, this.ambBus.gain, v.ambient, 0.08);
  }

  _buildEngine() {
    const out = this._gain(0, this.world);
    const body = this._filter('peaking', 110, 1.1, out);
    body.gain.value = 7;
    const lp = this._filter('lowpass', 400, 1.3, body);
    const hp = this._filter('highpass', 28, 0.7, lp);
    const shaper = this.ctx.createWaveShaper();
    shaper.curve = this._curve((x) => Math.tanh(2.2 * x + 0.35 * x * x) / Math.tanh(2.6)); // assimétrico
    shaper.oversample = '2x';
    shaper.connect(hp);
    const drive = this._gain(0.5, shaper);
    const pulse = this._gain(1, drive); // modulado para o "borbulhar" das explosões
    const main = this._osc('sawtooth', 40, this._gain(0.45, pulse));
    const subG = this._gain(0.5, pulse), highG = this._gain(0.2, pulse), noiseG = this._gain(0.2, pulse);
    const sub = this._osc('triangle', 20, subG);
    const high = this._osc('sawtooth', 80, highG);
    const bp = this._filter('bandpass', 200, 0.9, noiseG);
    this._loop(this.noise.pink, bp);
    const lfoDepth = this._gain(0.3, pulse.gain);
    const lfo = this._osc('sine', 10, lfoDepth);
    this.eng = { out, body, lp, drive, main, sub, high, subG, highG, noiseG, bp, lfo, lfoDepth, waves: {} };
    for (const [k, p] of Object.entries(ENGINES)) {
      const re = new Float32Array(p.harm.length + 1), im = new Float32Array(p.harm.length + 1);
      p.harm.forEach((a, i) => { im[i + 1] = a * Math.cos(i * 1.7); re[i + 1] = a * Math.sin(i * 1.7); });
      this.eng.waves[k] = this.ctx.createPeriodicWave(re, im);
    }
  }

  // loop de ruído filtrado com volume próprio
  _bed(color, type, freq, q, dest) {
    const g = this._gain(0, dest);
    const f = this._filter(type, freq, q, g);
    this._loop(this.noise[color], f);
    return { g, f };
  }

  _buildLoops() {
    const w = this.world, n = this.nature;
    this.wind = this._bed('pink', 'bandpass', 500, 0.5, w);
    this.roll = this._bed('brown', 'lowpass', 300, 0.7, w);
    this.wake = this._bed('white', 'bandpass', 1800, 0.5, w);
    this.skid = this._bed('white', 'bandpass', 1150, 9, w);
    this.skid2 = this._bed('white', 'bandpass', 1850, 12, this.skid.g);
    this.skid2.g.gain.value = 0.8;
    const sq = this._gain(0.05, this.skid.g);
    this.skidOsc = this._osc('triangle', 900, sq);
    const vib = this._gain(35, this.skidOsc.frequency);
    this._osc('sine', 23, vib);

    this.city = this._bed('brown', 'lowpass', 260, 0.5, n);
    this.cityMid = this._bed('pink', 'bandpass', 620, 0.6, n);
    this.sea = this._bed('pink', 'lowpass', 700, 0.4, n);
    this.foam = this._bed('white', 'highpass', 2500, 0.4, n);
    this.rain = this._bed('white', 'highpass', 900, 0.4, n);
    this.rainLow = this._bed('pink', 'lowpass', 900, 0.5, n);

    // grilos: senoide recortada por dois LFOs quadrados (trinado + grupos)
    this.crickets = this._gain(0, n);
    for (const [f, trill, group] of [[4350, 31, 1.9], [3870, 27, 1.3]]) {
      const grp = this._gain(0.5, this.crickets);
      const am = this._gain(0.5, grp);
      this._osc('sine', f, am);
      this._osc('square', trill, this._gain(0.45, am.gain));
      this._osc('square', group, this._gain(0.45, grp.gain));
    }
  }

  _buildSpatial() {
    // sirenes: dois osciladores com varredura lenta
    this.sirens = [0, 1, 2].map((i) => {
      const pan = this._panner(this.world, 14, 1);
      const g = this._gain(0, pan);
      const lp = this._filter('lowpass', 2600, 0.8, g);
      const a = this._osc('square', 900, this._gain(0.35, lp));
      const b = this._osc('sawtooth', 904, this._gain(0.45, lp));
      const depth = this._gain(330);
      depth.connect(a.frequency); depth.connect(b.frequency);
      this._osc('triangle', 0.27 + i * 0.045, depth);
      return { pan, g };
    });

    const hp = this._panner(this.world, 22, 1);
    const hg = this._gain(0, hp);
    const chop = this._gain(0.55, hg);
    this._osc('sawtooth', 11.5, this._gain(0.45, chop.gain));
    this._loop(this.noise.brown, this._filter('lowpass', 520, 1, chop));
    this._osc('sine', 62, this._gain(0.5, chop));
    this._osc('sine', 410, this._gain(0.03, hg)); // turbina
    this.heli = { pan: hp, g: hg };

    this.traffic = [0, 1, 2, 3].map(() => {
      const pan = this._panner(this.world, 6, 1.3);
      const g = this._gain(0, pan);
      const lp = this._filter('lowpass', 500, 0.8, g);
      const a = this._osc('sawtooth', 60, this._gain(0.45, lp));
      const b = this._osc('triangle', 30, this._gain(0.6, lp));
      this._loop(this.noise.brown, this._gain(0.5, lp));
      return { pan, g, lp, a, b };
    });
  }

  // ---------- atualização por quadro ----------
  update(dt, s) {
    const ctx = this.ctx;
    if (!ctx || !s) return;
    dt = clamp(dt, 0, 0.25);
    this._t += dt;
    const t = this._t;
    this._paused = !!s.paused;
    const v = s.vehicle || null;
    this._inVehicle = !!v;
    ramp(ctx, this.world.gain, this._paused ? 0 : 1, 0.06);
    ramp(ctx, this.nature.gain, this._paused ? 0 : v ? 0.65 : 1, 0.2);

    const L = s.listener || {};
    const lx = num(L.x), ly = num(L.y), lz = num(L.z);
    let fx = num(L.fx), fz = num(L.fz, -1);
    if (Math.hypot(fx, fz) < 1e-3) { fx = 0; fz = -1; }
    const l = ctx.listener;
    if (l.positionX) {
      ramp(ctx, l.positionX, lx); ramp(ctx, l.positionY, ly); ramp(ctx, l.positionZ, lz);
      ramp(ctx, l.forwardX, fx); ramp(ctx, l.forwardZ, fz);
    } else { l.setPosition(lx, ly, lz); l.setOrientation(fx, 0, fz, 0, 1, 0); }
    this._lpos = { x: lx, y: ly, z: lz };

    this._updateVehicle(v, s);
    this._updateAmbient(dt, t, s, v);

    const sirens = s.sirens || [];
    this.sirens.forEach((voice, i) => {
      const p = sirens[i];
      if (p) this._place(voice.pan, p.x, num(p.y, ly), p.z, voice.g.gain._v > 0);
      ramp(ctx, voice.g.gain, p ? 0.17 : 0, 0.15);
    });
    this._sirenOn = sirens.length > 0 && !this._paused;

    const h = s.helicopter;
    if (h) this._place(this.heli.pan, h.x, num(h.y, ly + 40), h.z, this.heli.g.gain._v > 0);
    ramp(ctx, this.heli.g.gain, h ? 0.5 : 0, 0.4);

    const cars = s.traffic || [];
    this.traffic.forEach((voice, i) => {
      const c = cars[i];
      if (c) {
        const rpm = clamp(c.rpm);
        this._place(voice.pan, c.x, ly, c.z, voice.g.gain._v > 0);
        const f = 36 + rpm * 110 + i * 3;
        ramp(ctx, voice.a.frequency, f, 0.1);
        ramp(ctx, voice.b.frequency, f * 0.5, 0.1);
        ramp(ctx, voice.lp.frequency, 260 + rpm * 900, 0.1);
      }
      ramp(ctx, voice.g.gain, c ? 0.11 : 0, 0.15);
    });

    this._schedule();
  }

  _updateVehicle(v, s) {
    const ctx = this.ctx, e = this.eng;
    const kind = v ? (ENGINES[v.kind] ? v.kind : 'car') : this._kind;
    const p = ENGINES[kind || 'car'];
    if (v && kind !== this._kind) {
      this._kind = kind;
      e.main.setPeriodicWave(e.waves[kind]);
      ramp(ctx, e.body.frequency, p.body);
    }
    const rpm = clamp(v?.rpm), thr = clamp(v?.throttle), speed = v ? Math.abs(num(v.speed)) : 0;
    const f = p.lo + (p.hi - p.lo) * Math.pow(rpm, 1.1);
    ramp(ctx, e.main.frequency, f, 0.045);
    ramp(ctx, e.sub.frequency, f * 0.5, 0.045);
    ramp(ctx, e.high.frequency, f * 2.01, 0.045);
    ramp(ctx, e.subG.gain, p.sub * (1 - 0.35 * rpm));
    ramp(ctx, e.highG.gain, p.high * (0.3 + 0.7 * rpm) * (0.5 + 0.5 * thr));
    ramp(ctx, e.noiseG.gain, p.noise * (0.5 + thr));
    ramp(ctx, e.bp.frequency, f * 4 + 100);
    ramp(ctx, e.lfo.frequency, f * 0.25 + 3, 0.045);
    ramp(ctx, e.lfoDepth.gain, p.rough * (1 - 0.8 * rpm));
    ramp(ctx, e.drive.gain, 0.4 + 0.45 * thr);
    ramp(ctx, e.lp.frequency, p.cut + p.open * (0.65 * thr + 0.35 * rpm * rpm), 0.08);
    ramp(ctx, e.out.gain, v ? p.level * (0.55 + 0.25 * thr + 0.2 * rpm) : 0, v ? 0.08 : 0.2);

    const boat = kind === 'boat';
    const ground = !!v && v.onGround !== false;
    const slip = ground && !boat ? clamp(v.slip) * clamp(speed / 8) : 0;
    ramp(ctx, this.skid.g.gain, slip > 0.08 ? slip * 0.34 : 0, 0.05);
    ramp(ctx, this.skid.f.frequency, 980 + slip * 380);
    ramp(ctx, this.skidOsc.frequency, 760 + slip * 260 + speed * 2);
    const sp = clamp(speed / 60);
    ramp(ctx, this.wind.g.gain, sp * sp * 0.3, 0.15);
    ramp(ctx, this.wind.f.frequency, 300 + sp * 1100, 0.15);
    ramp(ctx, this.roll.g.gain, ground && !boat ? clamp(speed / 30) * (kind === 'truck' ? 0.22 : 0.15) * (1 + num(s.rural) * 0.4) : 0, 0.08);
    ramp(ctx, this.roll.f.frequency, 180 + speed * 9 + num(s.rural) * 300);
    const wet = v ? (boat ? clamp(speed / 25) * 0.2 : ground ? clamp(s.rain) * clamp(speed / 30) * 0.08 : 0) : 0;
    ramp(ctx, this.wake.g.gain, wet, 0.15);
  }

  _updateAmbient(dt, t, s, v) {
    const ctx = this.ctx;
    const city = clamp(s.cityness), night = clamp(s.night), rural = clamp(s.rural), rain = clamp(s.rain);
    const near = s.inWater ? 1 : clamp(1 - num(s.seaDist, 1e4) / 140);
    ramp(ctx, this.city.g.gain, city * (0.16 - 0.06 * night), 0.5);
    ramp(ctx, this.cityMid.g.gain, city * (0.055 - 0.03 * night), 0.5);
    // ondas: duas oscilações lentas de períodos diferentes
    const swell = Math.pow(0.5 + 0.5 * Math.sin(t * 0.78 + Math.sin(t * 0.23) * 1.4), 2);
    ramp(ctx, this.sea.g.gain, near * near * (0.07 + 0.22 * swell), 0.2);
    ramp(ctx, this.sea.f.frequency, 420 + 900 * swell, 0.2);
    ramp(ctx, this.foam.g.gain, near * near * near * swell * swell * 0.045, 0.2);
    ramp(ctx, this.rain.g.gain, rain * 0.08, 0.6);
    ramp(ctx, this.rainLow.g.gain, rain * 0.11, 0.6);
    ramp(ctx, this.crickets.gain, night * rural * (1 - rain) * 0.035, 0.8);
    if (this._paused) return;

    // eventos esporádicos: buzinas distantes, aves e sapos
    const a = this._amb;
    if ((a.horn -= dt) <= 0) {
      a.horn = 5 + Math.random() * 14;
      if (city > 0.35) this._play('far_horn', { gain: city * (1 - night * 0.5), pitch: 0.8 + Math.random() * 0.4 }, this.nature);
    }
    if ((a.bird -= dt) <= 0) {
      a.bird = 2 + Math.random() * 6;
      const day = (1 - night) * (1 - rain);
      if (day > 0.4 && !v) {
        if (near > 0.2 && Math.random() < 0.6) this._play('gull', { gain: near * day, pitch: 0.9 + Math.random() * 0.25 }, this.nature);
        else this._play('bird', { gain: day * (1 - city * 0.6), pitch: 0.8 + Math.random() * 0.5 }, this.nature);
      }
    }
    if ((a.frog -= dt) <= 0) {
      a.frog = 0.6 + Math.random() * 3;
      if (night * rural > 0.3) this._play('frog', { gain: night * rural, pitch: 0.75 + Math.random() * 0.6 }, this.nature);
    }
  }

  // ---------- efeitos pontuais ----------
  // envelope sem estalos: ataque linear e queda exponencial
  _env(g, t, peak, a, dur) {
    peak = Math.max(0.0002, num(peak));
    a = Math.min(a, dur * 0.9);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.gain.linearRampToValueAtTime(0, t + dur + 0.01);
  }

  // nota: oscilador com glide e filtro opcionais
  _tone(dest, t, { type = 'sine', f = 440, f2, dur = 0.2, g = 0.3, a = 0.005, lp, bp, q = 1, vib = 0, det = 0 }) {
    const ctx = this.ctx;
    const o = ctx.createOscillator(), amp = ctx.createGain();
    o.type = type; o.detune.value = det;
    o.frequency.setValueAtTime(Math.max(1, f), t);
    if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(1, f2), t + dur);
    this._env(amp, t, g, a, dur);
    let head = o;
    const nodes = [o, amp];
    if (lp || bp) {
      const fl = this._filter(lp ? 'lowpass' : 'bandpass', lp || bp, q);
      head.connect(fl); head = fl; nodes.push(fl);
    }
    head.connect(amp); amp.connect(dest);
    if (vib) {
      const l = ctx.createOscillator(), d = ctx.createGain();
      l.frequency.value = 5.5; d.gain.value = vib;
      l.connect(d); d.connect(o.frequency); l.start(t); l.stop(t + dur + 0.05);
      nodes.push(l, d);
    }
    o.start(t); o.stop(t + dur + 0.05);
    o.onended = () => nodes.forEach((n) => n.disconnect());
    return t + dur + 0.05;
  }

  // rajada de ruído filtrado
  _burst(dest, t, { color = 'white', type = 'bandpass', f = 1000, f2, q = 1, dur = 0.2, g = 0.3, a = 0.004 }) {
    const s = this.ctx.createBufferSource(), amp = this.ctx.createGain();
    const fl = this._filter(type, f, q);
    s.buffer = this.noise[color]; s.loop = true;
    fl.frequency.setValueAtTime(f, t);
    if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur);
    this._env(amp, t, g, a, dur);
    s.connect(fl); fl.connect(amp); amp.connect(dest);
    s.start(t, Math.random() * 2); s.stop(t + dur + 0.05);
    s.onended = () => [s, fl, amp].forEach((n) => n.disconnect());
    return t + dur + 0.05;
  }

  play(name, opts = {}) {
    this._play(name, opts, this.sfxBus);
  }

  _play(name, { pos, gain = 1, pitch = 1 } = {}, bus) {
    const ctx = this.ctx;
    if (!ctx || ctx.state === 'closed' || !Object.hasOwn(SOUNDS, name)) return;
    const now = ctx.currentTime;
    if (now - (this._last[name] ?? -9) < (RATE[name] ?? 0.035)) return;
    this._voices = this._voices.filter((v) => {
      if (v.end > now) return true;
      v.out.disconnect(); v.pan?.disconnect();
      return false;
    });
    if (this._voices.length >= MAX_VOICES) return;
    this._last[name] = now;
    const out = this._gain(clamp(gain, 0, 2));
    let pan = null;
    if (pos && [pos.x, pos.z].every(Number.isFinite)) {
      pan = this._panner(bus, 7, 1);
      this._place(pan, pos.x, num(pos.y, this._lpos?.y ?? 0), pos.z, false);
      out.connect(pan);
    } else out.connect(bus);
    const k = clamp(pitch, 0.25, 4), t0 = now + 0.008;
    let end = t0;
    const v = {
      r: Math.random,
      tone: (o, d = 0) => { end = Math.max(end, this._tone(out, t0 + d, { ...o, f: o.f * k, f2: o.f2 && o.f2 * k })); },
      noise: (o, d = 0) => { end = Math.max(end, this._burst(out, t0 + d, { ...o, f: o.f * k, f2: o.f2 && o.f2 * k })); },
      seq: (notes, step, o) => notes.forEach((m, i) => v.tone({ ...o, f: mtof(m) }, i * step)),
    };
    SOUNDS[name](v);
    this._voices.push({ out, pan, end: end + 0.1 });
  }

  // ---------- rádio ----------
  setStation(i) {
    const n = this.stations.length;
    const idx = ((Math.round(num(i)) % n) + n) % n;
    if (idx !== this.station) {
      this.station = idx;
      this._seq = null;
      if (this.ctx && (this._inVehicle || this.radioAlways)) { // chiado de sintonia
        this._burst(this.musicBus, this.ctx.currentTime + 0.01, { f: 2200, f2: 700, q: 2, dur: 0.22, g: 0.07 });
      }
    }
    return this.stations[this.station];
  }

  nextStation() {
    return this.setStation(this.station + 1);
  }

  _buildMusic() {
    const ctx = this.ctx;
    this.radioDuck = this._gain(1, this.musicBus);
    this.radioGate = this._gain(0, this.radioDuck);
    const trim = this._gain(1.25, this.radioGate);
    this.drumBus = this._gain(1, trim);
    this.pump = this._gain(1, trim); // sidechain: baixo, acordes e melodia
    const ir = ctx.createBuffer(2, Math.floor(ctx.sampleRate * 1.8), ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
    }
    const verb = ctx.createConvolver();
    verb.buffer = ir;
    verb.connect(this._gain(0.5, trim));
    this.verbSend = this._gain(1, verb);
    this.delay = ctx.createDelay(1.5);
    const fb = this._gain(0.42, this.delay);
    const dlp = this._filter('lowpass', 1800, 0.5, fb);
    this.delay.connect(dlp);
    this.delay.connect(this._gain(0.55, trim));
    this.delaySend = this._gain(1, this.delay);
  }

  _schedule() {
    const ctx = this.ctx;
    if (!ctx) return;
    ramp(ctx, this.radioDuck.gain, this._sirenOn ? 0.55 : this._paused ? 0.6 : 1, 0.3);
    const on = this.station > 0 && (this._inVehicle || this.radioAlways) && ctx.state === 'running';
    if (!on) {
      if (this._seq) { // cancela a abertura agendada do portão
        this.radioGate.gain.cancelScheduledValues(ctx.currentTime);
        this.radioGate.gain._v = undefined;
      }
      ramp(ctx, this.radioGate.gain, 0, 0.08);
      this._seq = null;
      return;
    }
    const now = ctx.currentTime;
    const st = RADIOS[this.station - 1];
    if (!this._seq) {
      const gate = this.radioGate.gain;
      gate.cancelScheduledValues(now);
      gate.setTargetAtTime(0, now, 0.02);
      gate.setTargetAtTime(1, now + 0.28, 0.12); // abre depois que as notas antigas passaram
      gate._v = undefined;
      this.delay.delayTime.setValueAtTime((60 / st.bpm) * 0.75, now + 0.2);
      this._seq = { step: 0, time: now + 0.3, rnd: seeded(st.seed), cycle: -1 };
    } else if (this.radioGate.gain._v === 0) {
      ramp(ctx, this.radioGate.gain, 1, 0.1);
    }
    const q = this._seq;
    if (q.time < now) q.time = now + 0.05; // aba ficou em segundo plano
    const len = 60 / st.bpm / 4;
    while (q.time < now + 0.2) {
      this._step(st, q, q.time + (q.step % 2 ? st.swing * len : 0), len);
      q.time += len;
      q.step++;
    }
  }

  // motivo melódico de 2 compassos, gerado pela semente: [passo, grau, duração]
  _motif(rnd, style) {
    const grid = style === 'baile' ? [0, 3, 6, 10, 16, 19, 22, 24, 27] : [0, 2, 4, 6, 8, 11, 12, 14, 16, 19, 20, 22, 24, 26, 28];
    const notes = [];
    let deg = 2 + Math.floor(rnd() * 4);
    for (const s of grid) {
      if (rnd() > 0.55) continue;
      deg = Math.round(clamp(deg + Math.floor(rnd() * 5) - 2, 0, 9));
      notes.push([s, deg, 2 + Math.floor(rnd() * 3)]);
    }
    if (!notes.length) notes.push([0, 4, 4]);
    return notes;
  }

  _step(st, q, t, len) {
    const s = q.step % 16, bar = Math.floor(q.step / 16);
    const sec = FORM[Math.floor(bar / 4) % FORM.length];
    const cycle = Math.floor(bar / (FORM.length * 4));
    if (s === 0 && bar % 4 === 0) {
      if (cycle !== q.cycle) {
        q.cycle = cycle;
        q.motif = this._motif(q.rnd, st.style);
        q.alt = this._motif(q.rnd, st.style);
      }
      q.prog = st.progs[(cycle + (sec === 'break' ? 1 : 0)) % st.progs.length];
      q.fill = Math.floor(q.rnd() * 3);
    }
    const [root, iv] = q.prog[bar % q.prog.length];
    const chord = iv.map((x) => root + 12 + x);
    const main = sec === 'main', drums = sec !== 'break' && !(sec === 'intro' && bar % 4 < 2);
    const has = (...a) => a.includes(s);
    const r = q.rnd;
    const kick = (g = 0.55) => {
      this._tone(this.drumBus, t, { f: 140, f2: 42, dur: 0.22, g, a: 0.002 });
      const p = this.pump.gain;
      p.setTargetAtTime(st.style === 'bossa' || st.style === 'dub' ? 0.82 : 0.55, t, 0.008);
      p.setTargetAtTime(1, t + 0.05, 0.08);
    };
    const hat = (g, dur = 0.04, f = 8000) => this._burst(this.drumBus, t, { type: 'highpass', f, dur, g, a: 0.002 });
    const snare = (g = 0.22) => {
      this._burst(this.drumBus, t, { f: 1900, q: 0.8, dur: 0.17, g });
      this._tone(this.drumBus, t, { type: 'triangle', f: 210, f2: 150, dur: 0.1, g: g * 0.6 });
      this._burst(this.verbSend, t, { f: 2200, dur: 0.12, g: g * 0.5 });
    };
    const rim = (g) => this._tone(this.drumBus, t, { type: 'triangle', f: 1750, f2: 1500, dur: 0.045, g, a: 0.002 });
    const bass = (m, steps, g = 0.3, type = 'triangle', lp = 600) =>
      this._tone(this.pump, t, { type, f: mtof(m), dur: len * steps, g, a: 0.012, lp });
    const stab = (notes, steps, g, opt = {}, send) => notes.forEach((m, i) => {
      const o = { type: 'sawtooth', f: mtof(m), dur: len * steps, g, a: 0.012, lp: 1800, det: (i % 2 ? 6 : -6), ...opt };
      this._tone(this.pump, t, o);
      if (send) this._tone(send, t, { ...o, g: g * 0.6 });
    });
    const lead = (opt, g) => {
      const motif = bar % 8 >= 6 ? q.alt : q.motif;
      const pos = q.step % 32;
      for (const [ns, deg, d] of motif) {
        if (ns !== pos) continue;
        const m = st.tonic + 12 * Math.floor(deg / st.scale.length) + st.scale[deg % st.scale.length];
        const o = { f: mtof(m), dur: len * d * 1.2, g, ...opt };
        this._tone(this.pump, t, o);
        this._tone(this.delaySend, t, { ...o, g: g * 0.35 });
        this._tone(this.verbSend, t, { ...o, g: g * 0.3 });
      }
    };
    // virada no fim das seções "build"
    if (sec === 'build' && bar % 4 === 3) {
      if (s >= 8 && (s % 2 === 0 || s >= 12)) snare(0.06 + (s - 8) * 0.018);
      if (s === 0) this._burst(this.pump, t, { f: 400, f2: 5000, q: 2, dur: len * 16, g: 0.07, a: len * 15 });
    }
    const quiet = sec === 'build' && bar % 4 === 3 && s >= 8;

    if (st.style === 'synth') {
      if (drums && !quiet) {
        if (has(0, 8) || (main && q.fill === 1 && s === 11)) kick(0.55);
        if (has(4, 12) && sec !== 'intro') snare(0.2);
        if (s % 2 === 0) hat(s % 4 === 2 ? 0.09 : 0.045, s === 14 && q.fill === 2 ? 0.2 : 0.04);
      }
      if (s % 2 === 0 && sec !== 'intro') bass(root + (s % 8 === 6 ? 12 : 0), 1.7, sec === 'break' ? 0.1 : 0.2, 'sawtooth', 520);
      if (s === 0) stab(chord, 16, 0.038, { a: len * 3, lp: 1400 }, this.verbSend);
      if ((main || sec === 'break') && s % 2 === 1) this._tone(this.delaySend, t, { type: 'square', f: mtof(chord[((s - 1) / 2) % chord.length] + 12), dur: len, g: 0.022, lp: 3000 });
      if (main || sec === 'break') lead({ type: 'sawtooth', lp: 2600, vib: 4, a: 0.02 }, 0.075);
    } else if (st.style === 'bossa') {
      if (drums && !quiet) {
        if (has(0, 8)) kick(0.3);
        if (has(6, 14)) kick(0.15);
        if ([0, 6, 12, 20, 26].includes(q.step % 32)) rim(0.09); // clave de dois compassos
        hat(s % 4 === 2 ? 0.045 : 0.022, 0.05, 6000); // chocalho
      }
      if (has(0, 8)) bass(root + (s ? 7 : 0) - (root > 48 ? 12 : 0), 5.5, 0.28);
      if (has(6, 14)) bass(root + 7 - 12, 1.8, 0.16);
      if ((bar % 2 ? [2, 6, 10, 12] : [0, 3, 6, 10, 14]).includes(s) && (sec !== 'intro' || r() > 0.4)) {
        stab(chord.slice(1), 2.6, 0.055, { type: 'sine', lp: 0, det: 0, a: 0.008 }, this.verbSend);
        stab(chord.slice(1), 0.9, 0.012, { type: 'triangle', lp: 3200 }); // ataque das cordas
      }
      if (sec !== 'intro') lead({ type: sec === 'break' ? 'triangle' : 'sine', vib: 6, a: 0.05 }, 0.11);
    } else if (st.style === 'baile') {
      if (drums && !quiet) {
        if (has(0, 3, 7, 10) || (q.fill > 0 && s === 14)) kick(has(0, 10) ? 0.65 : 0.45);
        if (has(4, 12)) snare(0.2);
        if (has(6, 11, 13)) this._tone(this.drumBus, t, { f: s === 13 ? 330 : 240, f2: 160, dur: 0.11, g: 0.2 });
        if (s % 2 === 0 || (main && r() > 0.7)) hat(0.05, 0.03);
        if (main && has(2, 5, 8, 15)) rim(0.07);
      } else if (has(4, 12)) rim(0.1);
      if (has(0, 3, 7, 10) && sec !== 'intro' && sec !== 'break') {
        this._tone(this.pump, t, { f: mtof(root) * 1.5, f2: mtof(root - (s === 10 ? 2 : 0)), dur: len * 2.8, g: 0.3, a: 0.008 });
      }
      if ((main && has(2, 11)) || (sec === 'break' && s === 0)) stab([chord[0] + 12, chord[2] + 12], sec === 'break' ? 14 : 1.5, 0.045, { type: 'square', lp: 2200 }, this.delaySend);
      if (main || sec === 'build') lead({ type: 'square', bp: 1500, q: 1.4, a: 0.006 }, 0.11);
    } else {
      if (drums && !quiet) {
        if (s === 8) { kick(0.6); rim(0.16); }
        if (main && s === 0 && q.fill) kick(0.25);
        if (s % 2 === 0) hat(s % 4 === 2 ? 0.055 : 0.025, 0.05, 7000);
        if (s === 14 && q.fill === 2 && bar % 2) snare(0.12);
      }
      if (has(2, 6, 10, 14) && (s % 8 === 2 || sec !== 'intro')) {
        const send = r() > 0.82 ? this.delaySend : null;
        if (s === 6 || s === 14) stab(chord, 0.9, 0.04, { type: 'square', lp: 1500 }, send);
        else stab(chord, 0.7, 0.022, { type: 'square', lp: 1000 }, send);
      }
      if (sec !== 'intro' || bar % 4 >= 2) {
        const line = bar % 2 ? { 0: 0, 4: 7, 6: 10, 8: 12, 12: 7 } : { 0: 0, 3: 0, 6: 3, 10: 5, 12: 7 };
        if (line[s] !== undefined) bass(root - (root >= 46 ? 12 : 0) + (line[s] === 3 && iv[1] === 4 ? 4 : line[s]), 2.7, 0.36, 'sine', 500);
      }
      if (main || sec === 'break') lead({ type: 'square', lp: 1600, vib: 5, a: 0.04 }, 0.055);
    }
  }
}

// Receitas dos efeitos: v.tone / v.noise (objeto, atraso) e v.seq (notas MIDI)
const footstep = (v, f, g, dur) => v.noise({ color: 'pink', type: 'lowpass', f: f * (0.85 + v.r() * 0.3), dur, g });
const horn = (v, freqs, dur, g) => freqs.forEach((f) => v.tone({ type: 'sawtooth', f, dur, g, a: 0.02, lp: f * 5 }));
const door = (v, f) => {
  v.noise({ color: 'brown', type: 'lowpass', f, dur: 0.14, g: 0.45 });
  v.tone({ f: f * 0.22, f2: 45, dur: 0.12, g: 0.25 });
};

const SOUNDS = {
  step: (v) => { footstep(v, 900, 0.22, 0.07); v.tone({ f: 110, f2: 60, dur: 0.06, g: 0.09 }); },
  step_sand: (v) => v.noise({ color: 'pink', f: 2200 + v.r() * 600, q: 0.6, dur: 0.14, g: 0.2, a: 0.025 }),
  step_water: (v) => { v.noise({ f: 1400, f2: 500, q: 0.8, dur: 0.18, g: 0.18, a: 0.015 }); v.tone({ f: 500, f2: 900, dur: 0.07, g: 0.04 }, 0.05); },
  jump: (v) => { v.noise({ color: 'pink', f: 500, f2: 1300, dur: 0.16, g: 0.14, a: 0.04 }); v.tone({ type: 'triangle', f: 140, f2: 230, dur: 0.11, g: 0.1 }); },
  land: (v) => { footstep(v, 500, 0.45, 0.16); v.tone({ f: 95, f2: 40, dur: 0.18, g: 0.35 }); },
  crash: (v) => {
    v.tone({ f: 120, f2: 30, dur: 0.4, g: 0.55, a: 0.002 });
    v.noise({ color: 'brown', type: 'lowpass', f: 1600, f2: 200, dur: 0.55, g: 0.6 });
    v.noise({ f: 2600, q: 0.7, dur: 0.22, g: 0.3 });
    for (let i = 0; i < 4; i++) v.tone({ type: 'triangle', f: 900 + v.r() * 2800, dur: 0.1 + v.r() * 0.2, g: 0.05 }, 0.02 + v.r() * 0.16);
  },
  scrape: (v) => { v.noise({ f: 2400 + v.r() * 800, q: 5, dur: 0.28, g: 0.2, a: 0.03 }); v.noise({ color: 'brown', type: 'lowpass', f: 700, dur: 0.25, g: 0.2, a: 0.03 }); },
  horn: (v) => horn(v, [392, 494], 0.55, 0.13),
  horn_truck: (v) => horn(v, [147, 185, 220], 1.1, 0.16),
  far_horn: (v) => horn(v, [330, 415], 0.3 + v.r() * 0.4, 0.012),
  bell: (v) => [0, 0.16].forEach((d) => { v.tone({ f: 1760, dur: 0.5, g: 0.13 }, d); v.tone({ f: 4230, dur: 0.25, g: 0.04 }, d); }),
  shop_bell: (v) => { v.seq([88, 84], 0.14, { dur: 0.7, g: 0.13 }); v.seq([107, 103], 0.14, { dur: 0.25, g: 0.025 }); },
  door_open: (v) => { v.noise({ f: 3000, q: 3, dur: 0.04, g: 0.2 }); door(v, 600); },
  door_close: (v) => { door(v, 420); v.noise({ f: 2200, q: 3, dur: 0.05, g: 0.18 }, 0.02); },
  ui_move: (v) => v.tone({ type: 'triangle', f: 720, dur: 0.05, g: 0.1 }),
  ui_ok: (v) => v.seq([76, 83], 0.06, { type: 'triangle', dur: 0.12, g: 0.14 }),
  ui_back: (v) => v.seq([76, 69], 0.06, { type: 'triangle', dur: 0.11, g: 0.13 }),
  cash: (v) => { v.noise({ f: 5000, q: 1.5, dur: 0.07, g: 0.14 }); v.seq([93, 98], 0.075, { dur: 0.35, g: 0.12 }); v.seq([105, 110], 0.075, { dur: 0.2, g: 0.03 }); },
  pickup: (v) => v.tone({ type: 'triangle', f: 520, f2: 1250, dur: 0.17, g: 0.17 }),
  checkpoint: (v) => v.seq([79, 86], 0.09, { type: 'triangle', dur: 0.3, g: 0.17 }),
  mission_start: (v) => { v.seq([57, 64, 69, 71], 0.11, { type: 'sawtooth', dur: 0.45, g: 0.1, lp: 2200 }); v.tone({ f: 55, dur: 0.9, g: 0.3 }, 0.33); },
  mission_pass: (v) => {
    v.seq([62, 69, 66, 74, 76], 0.13, { type: 'square', dur: 0.3, g: 0.07, lp: 2600 });
    [62, 69, 74, 78].forEach((m) => v.tone({ type: 'sawtooth', f: mtof(m), dur: 1.3, g: 0.06, a: 0.03, lp: 2000 }, 0.68));
  },
  mission_fail: (v) => v.seq([64, 60, 57, 51], 0.24, { type: 'sawtooth', dur: 0.55, g: 0.11, lp: 1100, vib: 4 }),
  busted: (v) => {
    v.seq([70, 64, 70, 64], 0.2, { type: 'square', dur: 0.2, g: 0.08, lp: 2000 });
    v.tone({ type: 'sawtooth', f: 98, f2: 65, dur: 1.3, g: 0.18, lp: 600 }, 0.8);
  },
  wasted: (v) => {
    v.tone({ f: 90, f2: 28, dur: 2, g: 0.45 });
    [45, 51, 56].forEach((m) => v.tone({ type: 'sawtooth', f: mtof(m), f2: mtof(m - 3), dur: 2.2, g: 0.07, a: 0.25, lp: 700 }));
  },
  splash: (v) => {
    v.noise({ color: 'pink', type: 'lowpass', f: 3500, f2: 350, dur: 0.7, g: 0.55, a: 0.015 });
    for (let i = 0; i < 5; i++) v.tone({ f: 300 + v.r() * 600, f2: 1100, dur: 0.06, g: 0.04 }, 0.1 + v.r() * 0.4);
  },
  shove: (v) => { footstep(v, 700, 0.4, 0.13); v.tone({ f: 130, f2: 70, dur: 0.1, g: 0.22 }); },
  yell: (v) => {
    const f = 210 + v.r() * 120;
    [850, 1300].forEach((bp) => v.tone({ type: 'sawtooth', f, f2: f * 1.45, dur: 0.38, g: 0.16, a: 0.04, bp, q: 5, vib: 9 }));
  },
  whistle: (v) => { v.tone({ f: 1500, f2: 2300, dur: 0.18, g: 0.12, a: 0.03 }); v.tone({ f: 2100, f2: 1400, dur: 0.28, g: 0.12, a: 0.03 }, 0.22); },
  thunder: (v) => {
    v.noise({ type: 'highpass', f: 1200, dur: 0.25, g: 0.22 });
    v.noise({ color: 'brown', type: 'lowpass', f: 600, f2: 70, dur: 3.2, g: 0.6, a: 0.05 }, 0.08);
    v.noise({ color: 'brown', type: 'lowpass', f: 220, dur: 2.4, g: 0.45, a: 0.4 }, 0.7);
  },
  refuel: (v) => {
    v.noise({ f: 900, f2: 1600, q: 2, dur: 1.2, g: 0.11, a: 0.15 });
    for (let i = 0; i < 9; i++) v.tone({ f: 180 + v.r() * 160, f2: 420, dur: 0.08, g: 0.08 }, i * 0.12);
  },
  spray: (v) => v.noise({ type: 'highpass', f: 3500 + v.r() * 900, dur: 0.6, g: 0.14, a: 0.05 }),
  engine_start: (v) => {
    for (let i = 0; i < 4; i++) {
      v.tone({ type: 'sawtooth', f: 65, f2: 48, dur: 0.1, g: 0.14, lp: 500 }, i * 0.13);
      v.noise({ f: 1500, q: 2, dur: 0.07, g: 0.07 }, i * 0.13);
    }
    v.tone({ type: 'sawtooth', f: 45, f2: 110, dur: 0.3, g: 0.22, a: 0.06, lp: 450 }, 0.52);
    v.tone({ type: 'sawtooth', f: 110, f2: 40, dur: 0.45, g: 0.18, lp: 400 }, 0.8);
  },
  phone: (v) => [0, 0.5].forEach((d) => [81, 85, 88, 85, 81, 88].forEach((m, i) => v.tone({ type: 'triangle', f: mtof(m), dur: 0.07, g: 0.12 }, d + i * 0.06))),
  countdown: (v) => v.tone({ type: 'square', f: 440, dur: 0.16, g: 0.11, lp: 2000 }),
  go: (v) => [880, 1320].forEach((f) => v.tone({ type: 'square', f, dur: 0.55, g: 0.08, lp: 3500 })),
  // ambiente
  gull: (v) => [0, 0.26, 0.5].forEach((d) => v.tone({ type: 'sawtooth', f: 1500, f2: 950, dur: 0.22, g: 0.025, a: 0.04, bp: 1800, q: 3 }, d)),
  bird: (v) => { const f = 2600 + v.r() * 1400; for (let i = 0; i < 3; i++) v.tone({ f, f2: f * (i % 2 ? 0.75 : 1.3), dur: 0.08, g: 0.02, a: 0.01 }, i * 0.11); },
  frog: (v) => [0, 0.14].forEach((d) => v.tone({ type: 'square', f: 420, f2: 310, dur: 0.1, g: 0.025, a: 0.012, bp: 800, q: 4 }, d)),
};
