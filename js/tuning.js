// Elaborazioni: pezzi estetici, voto dell'auto e servizi fotografici per le copertine.

import { roads, special } from './layout.js';
import { loops } from './world.js';

// [nome, prezzo, punti di stile]
export const PARTS = {
  wing: ['Alettone', ['Di serie', 0, 0], ['A labbro', 900, 4], ['GT', 2400, 10], ['A torre', 5200, 17]],
  kit: ['Carrozzeria', ['Di serie', 0, 0], ['Minigonne', 1200, 5], ['Allargata', 3800, 12], ['Bōsōzoku', 7500, 20]],
  rims: ['Cerchi', ['Di serie', 0, 0], ['Oro', 900, 4], ['Cromati', 1800, 8], ['Al neon', 3600, 13]],
  roof: ['Tetto', ['Di serie', 0, 0], ['Presa d’aria', 800, 3], ['Barra di fari', 1900, 8], ['Insegna', 4200, 14]],
  vinyl: ['Grafica', ['Nessuna', 0, 0], ['Doppia striscia', 700, 4], ['Fiamme', 2200, 9], ['Circuito', 4800, 15]],
  glow: ['Effetto neon', ['Fisso', 0, 0], ['Respiro', 1000, 4], ['Stroboscopio', 2000, 7], ['Arcobaleno', 4500, 12]],
  tail: ['Scarico', ['Di serie', 0, 0], ['Doppio', 600, 3], ['Sputafiamme', 2600, 6], ['Canne alzate', 4000, 9]]
};
export const KEYS = Object.keys(PARTS), STOCK = '0'.repeat(KEYS.length);
export const cleanSig = s => (typeof s === 'string' && /^[0-3]{7}$/.test(s) ? s : STOCK);
export const level = (sig, k) => +cleanSig(sig)[KEYS.indexOf(k)];
export const withPart = (sig, k, n) => { const a = [...cleanSig(sig)]; a[KEYS.indexOf(k)] = String(n); return a.join(''); };
export const grade = sig => KEYS.reduce((s, k) => s + PARTS[k][level(sig, k) + 1][2], 0) / 10; // voto da 0 a 10
// aspetto casuale per gli avversari: più sono bravi, più l'auto è curata
export const randomSig = (R, k = 0.5) => KEYS.map(q => (R() < k * 0.75 ? 1 + Math.floor(R() * (R() < k ? 3 : 2)) : 0)).join('');

// neon sotto scocca: colore e intensità nel tempo
const RAIN = Array.from({ length: 36 }, (_, i) => { const h = i / 6, f = v => Math.round(255 * Math.min(1, Math.max(0, v))), t = [Math.abs(h - 3) - 1, 2 - Math.abs(h - 2), 2 - Math.abs(h - 4)]; return (f(t[0]) << 16) | (f(t[1]) << 8) | f(t[2]); });
export const glow = (sig, neon, t) => { const m = level(sig, 'glow'); return m === 1 ? [neon, 0.45 + 0.75 * (0.5 + 0.5 * Math.sin(t * 2.4)) ** 1.5] : m === 2 ? [neon, (t * 2.6) % 1 < 0.35 || ((t * 2.6) % 1 > 0.5 && (t * 2.6) % 1 < 0.62) ? 1.35 : 0.12] : m === 3 ? [RAIN[Math.floor(t * 9) % 36], 1.1] : [neon, 1]; };

// ---------------------------------------------------------------- copertine
const V = i => roads[1][i].c, H = j => roads[0][j].c, on = (id, f, d = 0) => { const r = loops[id], i = Math.round(f * r.n); return { x: r.x[i] + r.tz[i] * d, z: r.z[i] - r.tx[i] * d, y: r.y[i], yaw: Math.atan2(r.tx[i], r.tz[i]) }; }, mid = k => { const I = special(k).inner; return [(I.x0 + I.x1) / 2, (I.z0 + I.z1) / 2]; };
const luna = mid('luna');
// need: voto minimo; at: dove si scatta; back: cosa si deve vedere dietro l'auto
export const COVERS = [
  { id: 'amemichi', jp: '雨道', name: 'Amemichi', need: 1.5, pay: 2500, place: 'sotto le insegne di Denki-gai', at: { x: V(6) + 5.5, z: (H(1) + H(2)) / 2, y: 0, yaw: 0 }, back: [V(6), H(1) - 60], lines: ['Chi guida di notte?', 'Dieci trucchi per la pioggia', 'Il parcheggio che non c’è'] },
  { id: 'nureji', jp: '濡路', name: 'Nureji', need: 3, pay: 4500, place: 'davanti ai torii di Miyamae', at: { x: (V(3) + V(4)) / 2 + 22, z: H(2) - 3, y: 0, yaw: Math.PI / 2 }, back: [(V(3) + V(4)) / 2 - 40, H(2)], lines: ['Santuari e cavalli', 'Neon fatti in casa', 'Prova: gomme da tempesta'] },
  { id: 'gaito', jp: '街灯', name: 'Gaitō', need: 4.5, pay: 7500, place: 'sotto la ruota del luna park', at: { x: luna[0] - 10, z: H(10) - 3, y: 0, yaw: Math.PI / 2 }, back: [luna[0] - 20, luna[1] + 20], lines: ['Speciale: luci sotto scocca', 'La ruota gira ancora', 'Kei car, grande cuore'] },
  { id: 'kosoku', jp: '光速', name: 'Kōsoku', need: 6, pay: 12000, place: 'al faro di Capo Marea', at: on('shio', loops.shio.locate(1590, 190).i / loops.shio.n, 3), back: [1668, 205], lines: ['La costa a tavoletta', 'Dieci motori da sentire', 'Intervista a un fanale'] },
  { id: 'togeya', jp: '峠夜', name: 'Tōgeya', need: 8, pay: 20000, place: 'in cima al Passo Tengu', at: on('tengu', 0.60, 3), back: [0, 0], lines: ['I re dei tornanti', 'La città vista da lassù', 'Freni: quanto durano?'] },
  { id: 'choten', jp: '頂点', name: 'Chōten', need: 9.5, pay: 35000, place: 'sul bordo del cratere', at: on('jigoku', 0.30, 3), back: [-1330, 1430], lines: ['Numero da collezione', 'L’auto dell’anno', 'Oltre non si va'] }
];
