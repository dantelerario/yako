// Classi C, B, A, S: quanto va forte davvero ogni mezzo, misurato in pista, e quanto lo cambia l'officina.
// Tutto si conta in percento sul giro: 0 è il riferimento, 5 vuol dire cinque punti più lento.
// Dentro una classe, fra la più veloce e la più lenta, ci sono al massimo due punti e mezzo.

import { clamp } from './config.js';
import { vehicle } from './vehicles.js';

// distacchi misurati su dieci piste con «tools/prova.py auto»
export const LAP = {
  zero: 0,
  volante: 1.2,
  kage: 1.5,
  kappa: 3.8,
  tofu: 5,
  kuroi: 5.1,
  kaze: 5.1,
  yatai: 5.1,
  oni: 5.2,
  mame: 5.2,
  taxi: 5.7,
  raijin: 8.4,
  bus: 10.7
};
export const CLASSES = ['S', 'A', 'B', 'C'];
export const SPAN = { S: [-0.5, 2], A: [3.5, 6], B: [6.9, 9.4], C: [9.5, 12] }; // il migliore e il peggiore ammessi
// Officina in gara: più misurata che in città, dove serve anche a scappare. GAIN: quanto si guadagna sul giro
export const RUP = { engine: [1, 1.04, 1.08, 1.12], tyres: [1, 1.04, 1.08, 1.125], cell: [1, 1.15, 1.32, 1.5] };
const GAIN = { engine: [0, 0.9, 1.6, 2.4], tyres: [0, 1.2, 1.9, 2.8], cell: [0, 0.4, 0.7, 0.9] };
const gain = up => {
  const g = GAIN.engine[up.engine] + GAIN.tyres[up.tyres] + GAIN.cell[up.cell];
  return g * (1 - 0.022 * g); // tutti insieme rendono un po' meno
};

// Dove sta un mezzo con quei potenziamenti: classe, distacco, taratura f.
// Quello che avanza oltre il migliore della classe si taglia, finché non basta per salire in quella dopo.
export function rate(id, up = null) {
  const raw = (LAP[id] ?? 6) - (up ? gain(up) : 0),
    cls = CLASSES.find(c => raw <= SPAN[c][1]) || 'C',
    p = clamp(raw, ...SPAN[cls]);
  return { cls, p, raw, f: (100 + raw) / (100 + p), cut: raw < p, prep: { up: up ? { ...up } : null, f: (100 + raw) / (100 + p) } };
}
// quanto manca, in punti sul giro, alla classe sopra; null se è già la più alta
export function missing(R) {
  const n = CLASSES[CLASSES.indexOf(R.cls) - 1];
  return n ? { cls: n, by: R.raw - SPAN[n][1] } : null;
}
// Prepara un mezzo per correre in una classe. u, fra 0 e 1: dove si piazza dentro la classe.
// even: proprio in quel punto, anche se il mezzo in classe ci starebbe già da solo (online, armi pari)
export function fit(id, cls, u = 0.5, even = false) {
  const nat = LAP[id] ?? 6,
    [a, b] = SPAN[cls],
    p = !even && nat >= a && nat <= b ? nat : a + 0.6 + u * (b - a - 0.7);
  return { up: null, f: (100 + nat) / (100 + p) };
}

// i numeri di guida di un mezzo preparato
export function prepared(id, prep) {
  const S = vehicle(id);
  if (!prep) return S;
  const up = prep.up || {},
    f = clamp(Number.isFinite(prep.f) ? prep.f : 1, 0.85, 1.2),
    e = RUP.engine[up.engine] || 1,
    g = RUP.tyres[up.tyres] || 1,
    c = RUP.cell[up.cell] || 1;
  return { ...S, v: S.v * f * (1 + (e - 1) * 0.35), a: S.a * f * f * e, g: S.g * f * f * g, t: S.t * c };
}
