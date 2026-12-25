// Fichas técnicas. Unidades SI. Todos os modelos e nomes são fictícios.
const S = (o) => ({ kind: 'car', mu: 1.05, drive: 'r', brake: 1, spring: 1, tank: 50, price: 0, steer: 0.6, ...o });
export const SPECS = {
  raio: S({ name: 'Raio GT', cls: 'Esportivo', audio: 'sport', mass: 1350, L: 4.5, W: 1.98, H: 1.18, wb: 2.65, r: 0.35, power: 330e3, fmax: 11500, top: 74, mu: 1.32, spring: 1.35, body: 'sport', price: 48000, tank: 60 }),
  veleiro: S({ name: 'Veleiro S', cls: 'Conversível', audio: 'sport', mass: 1280, L: 4.35, W: 1.86, H: 1.2, wb: 2.5, r: 0.34, power: 220e3, fmax: 9000, top: 62, mu: 1.2, spring: 1.2, body: 'cabrio', price: 26000 }),
  maraja: S({ name: 'Marajá', cls: 'Sedã', mass: 1520, L: 4.75, W: 1.84, H: 1.45, wb: 2.8, r: 0.34, power: 125e3, fmax: 6800, top: 52, drive: 'f', body: 'sedan', price: 9500 }),
  joana: S({ name: 'Joaninha', cls: 'Compacto', mass: 1080, L: 3.85, W: 1.72, H: 1.5, wb: 2.45, r: 0.31, power: 75e3, fmax: 5200, top: 44, drive: 'f', body: 'hatch', price: 5200, tank: 42 }),
  jatoba: S({ name: 'Jatobá', cls: 'SUV', mass: 2150, L: 4.85, W: 1.98, H: 1.78, wb: 2.85, r: 0.4, power: 190e3, fmax: 11000, top: 53, drive: 'a', mu: 1.0, spring: 0.95, body: 'suv', price: 18500, tank: 75 }),
  sertao: S({ name: 'Sertão 4x4', cls: 'Caminhonete', mass: 2080, L: 5.35, W: 1.96, H: 1.82, wb: 3.25, r: 0.42, power: 165e3, fmax: 10800, top: 48, drive: 'a', mu: 0.98, spring: 0.9, body: 'pickup', price: 15800, tank: 78 }),
  mula: S({ name: 'Mula', cls: 'Furgão', mass: 2250, L: 5.2, W: 2.02, H: 2.3, wb: 3.2, r: 0.36, power: 105e3, fmax: 8200, top: 41, drive: 'f', mu: 0.92, body: 'van', price: 11000, tank: 70 }),
  jamanta: S({ name: 'Jamanta 14T', cls: 'Caminhão', audio: 'truck', mass: 7800, L: 8.2, W: 2.45, H: 3.3, wb: 5.0, r: 0.5, power: 240e3, fmax: 27000, top: 33, mu: 0.85, spring: 0.9, steer: 0.62, body: 'truck', price: 32000, tank: 180 }),
  colibri: S({ name: 'Colibri 600', cls: 'Moto', kind: 'moto', audio: 'moto', mass: 260, L: 2.1, W: 0.62, H: 1.1, wb: 1.42, r: 0.31, power: 72e3, fmax: 2150, top: 66, mu: 1.2, spring: 1.1, steer: 0.5, body: 'moto', price: 7800, tank: 17 }),
  taxi: S({ name: 'Táxi', cls: 'Serviço', mass: 1540, L: 4.75, W: 1.84, H: 1.45, wb: 2.8, r: 0.34, power: 120e3, fmax: 6800, top: 48, drive: 'f', body: 'sedan', livery: 'taxi' }),
  ronda: S({ name: 'Ronda', cls: 'Polícia', mass: 1680, L: 4.85, W: 1.9, H: 1.46, wb: 2.85, r: 0.35, power: 235e3, fmax: 10200, top: 63, mu: 1.2, spring: 1.2, body: 'sedan', livery: 'police' }),
  blindado: S({ name: 'Baluarte', cls: 'Polícia tática', mass: 2700, L: 5.0, W: 2.05, H: 1.95, wb: 2.95, r: 0.43, power: 290e3, fmax: 15500, top: 58, drive: 'a', mu: 1.12, spring: 1.1, body: 'suv', livery: 'tactical', tank: 90 }),
  tainha: S({ name: 'Tainha 24', cls: 'Lancha', kind: 'boat', audio: 'boat', mass: 1600, L: 7.2, W: 2.4, H: 1.5, power: 210e3, fmax: 12500, top: 30, body: 'speedboat', price: 22000, tank: 120 }),
  saveiro: S({ name: 'Traineira', cls: 'Barco de pesca', kind: 'boat', audio: 'boat', mass: 5200, L: 9.4, W: 3.2, H: 2.6, power: 160e3, fmax: 17000, top: 13, body: 'trawler', price: 14000, tank: 200 }),
};
export const PAINTS = [0xd8dde0, 0x15181c, 0x7d868c, 0xa81f24, 0x1d4e89, 0x0f7f7a, 0xe07a1f, 0xe9c33b, 0x3f6b3a, 0xe58fb0, 0x5a3f8c, 0xf2ead8];
export const TRAFFIC = ['maraja', 'maraja', 'joana', 'joana', 'joana', 'jatoba', 'jatoba', 'sertao', 'taxi', 'taxi', 'mula', 'raio', 'veleiro', 'jamanta', 'colibri', 'colibri'];
