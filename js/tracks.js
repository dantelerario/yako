// I circuiti: percorsi chiusi che seguono strade, vicoli e parchi della città.
// Ogni pista è un nastro campionato ogni 2 metri con asse, larghezza e quota; le scorciatoie sono nastri aperti.

import { roads, alleyAt, special } from './layout.js';
import { clamp } from './config.js';
import { Ribbon } from './ribbon.js';
import { loops, DIRT, ground, surf } from './world.js';
import { placeTraps } from './traps.js';

const V = i => roads[1][i], H = j => roads[0][j];
// punti di passaggio
const n = (i, j) => ({ x: V(i).c, z: H(j).c, i, j });
const v = (i, z, r) => ({ x: V(i).c, z, r });             // sulla strada verticale i
const h = (j, x, r) => ({ x, z: H(j).c, r });             // sulla strada orizzontale j
const b = (kind, fx, fz, r) => { const I = special(kind).inner; return { x: I.x0 + (I.x1 - I.x0) * fx, z: I.z0 + (I.z1 - I.z0) * fz, r }; };
const bx = (kind, fx) => { const I = special(kind).inner; return I.x0 + (I.x1 - I.x0) * fx; }, bz = (kind, fz) => { const I = special(kind).inner; return I.z0 + (I.z1 - I.z0) * fz; };
const mid = (a, q, f = 0.5) => a + (q - a) * f;

const defs = () => {
  const A = (i, j) => alleyAt(i, j).c;
  return [
    { id: 'denki', jp: '電気環', name: 'Anello elettrico', key: 'denki', laps: 3, stars: 1, sub: 'Insegne ovunque e curve larghe: la pista per cominciare.',
      way: [n(5, 1), n(7, 1), n(7, 2), n(8, 2), n(8, 3), n(7, 3), n(7, 4), n(5, 4)], start: [0, 0.35],
      cuts: [{ way: [h(2, A(7, 2) - 15, 0), h(2, A(7, 2), 9), h(3, A(7, 2), 9), h(3, A(7, 2) - 15, 0)] }],
      items: [{ t: 'ramp', on: 7, f: 0.42, h: 1.25 }, { t: 'pad', on: 0, f: 0.7 }, { t: 'pad', on: 7, f: 0.72, side: 0.4 }, { t: 'puddle', on: 6, f: 0.35 }, { t: 'cross', node: [5, 2], kind: 'camion', every: 11, off: 3 }, { t: 'pad', on: 3, f: 0.55 }] },
    { id: 'torii', jp: '千本鳥居', name: 'Mille torii', key: 'miya', laps: 3, stars: 1, sub: 'Dentro il bosco del santuario, sotto i portali rossi.',
      way: [n(2, 2), n(4, 2), v(4, bz('shrine', 0.16), 14), b('shrine', 0.20, 0.16, 13), b('shrine', 0.20, 0.54, 13), b('shrine', 0.72, 0.54, 13), h(4, bx('shrine', 0.72), 13), n(1, 4), n(1, 2)], start: [0, 0.3],
      cuts: [{ way: [b('shrine', 0.62, 0.16, 0), b('shrine', 0.46, 0.16, 10), b('shrine', 0.46, 0.54, 10), b('shrine', 0.62, 0.54, 0)] }],
      items: [{ t: 'ramp', on: 7, f: 0.45, h: 1.3 }, { t: 'pad', on: 0, f: 0.8 }, { t: 'pad', on: 6, f: 0.5 }, { t: 'steam', on: 6, f: 0.72, side: -0.4 }, { t: 'steam', on: 6, f: 0.78, side: 0.4, off: 1.6 }, { t: 'puddle', on: 0, f: 0.6 }] },
    { id: 'kasumi', jp: '霞特急', name: 'Kasumi espresso', key: 'kasumi', laps: 3, stars: 2, sub: 'Sopraelevata fra le torri: qui conta la velocità.',
      way: [n(7, 5), n(10, 5), n(10, 6), n(11, 6), n(11, 7), n(10, 7), n(10, 8), n(8, 8), n(8, 7), n(7, 7)], start: [9, 0.35],
      cuts: [{ way: [h(6, A(10, 6) - 15, 0), h(6, A(10, 6), 9), h(7, A(10, 6), 9), h(7, A(10, 6) - 15, 0)] }],
      items: [{ t: 'deck', on: 0, from: 0.16, to: 0.86, h: 5.6, up: 46 }, { t: 'pad', on: 0, f: 0.5 }, { t: 'pad', on: 9, f: 0.7 }, { t: 'pad', on: 6, f: 0.3, side: -0.4 }, { t: 'ramp', on: 6, f: 0.62, h: 1.2 }, { t: 'puddle', on: 3, f: 0.5 }, { t: 'pad', on: 3, f: 0.75 }, { t: 'bolt', on: 7, f: 0.5, every: 4.4 }] },
    { id: 'edo', jp: '江戸夜行', name: 'Notte a Edo', key: 'edo', laps: 3, stars: 2, sub: 'Strade strette fra case di legno e salti sulle gobbe.',
      way: [n(1, 5), n(3, 5), n(3, 6), n(4, 6), n(4, 7), n(2, 7), n(2, 8), n(0, 8), n(0, 6), n(1, 6)], start: [0, 0.35],
      cuts: [{ way: [h(6, A(3, 6) - 15, 0), h(6, A(3, 6), 9), h(7, A(3, 6), 9), h(7, A(3, 6) - 15, 0)] }],
      items: [{ t: 'ramp', on: 7, f: 0.30, h: 1.1 }, { t: 'ramp', on: 7, f: 0.46, h: 1.1 }, { t: 'pad', on: 4, f: 0.7 }, { t: 'pad', on: 6, f: 0.5 }, { t: 'steam', on: 0, f: 0.72 }, { t: 'puddle', on: 4, f: 0.5 }, { t: 'ball', on: 7, f: 0.72, kind: 'daruma', every: 4.2 }, { t: 'pad', on: 0, f: 0.55 }] },
    { id: 'molo', jp: '第九埠頭', name: 'Molo 9', key: 'minato', laps: 3, stars: 2, sub: 'Fra i container del porto, con il treno merci che taglia la strada.',
      way: [n(8, 1), n(11, 1), n(11, 4), h(4, bx('docks', 0.82), 13), b('docks', 0.82, 0.80, 13), b('docks', 0.18, 0.80, 13), b('docks', 0.18, 0.46, 13), b('docks', 0.62, 0.46, 13), h(3, bx('docks', 0.62), 13), n(8, 3)], start: [0, 0.3],
      cuts: [{ way: [b('docks', 0.72, 0.80, 0), b('docks', 0.56, 0.80, 10), b('docks', 0.56, 0.46, 9), b('docks', 0.62, 0.40, 0)] }],
      items: [{ t: 'cross', node: [11, 2], kind: 'treno', every: 15, off: 5 }, { t: 'ramp', on: 1, f: 0.70, h: 1.45 }, { t: 'pad', on: 0, f: 0.62 }, { t: 'pad', on: 1, f: 0.60 }, { t: 'puddle', on: 8, f: 0.5 }, { t: 'pad', on: 8, f: 0.7 }, { t: 'ramp', on: 5, f: 0.5, h: 0.9 }] },
    { id: 'luna', jp: '雨の遊園地', name: 'Luna park', key: 'yuen', laps: 3, stars: 2, sub: 'Sotto la ruota panoramica, schivando le palle giganti.',
      way: [n(1, 8), n(5, 8), n(5, 9), h(9, bx('luna', 0.84), 12), b('luna', 0.84, 0.22, 13), b('luna', 0.20, 0.22, 13), b('luna', 0.20, 0.58, 13), b('luna', 0.74, 0.58, 13), h(10, bx('luna', 0.74), 13), n(1, 10)], start: [0, 0.28],
      cuts: [{ way: [b('luna', 0.66, 0.22, 0), b('luna', 0.50, 0.22, 10), b('luna', 0.50, 0.58, 10), b('luna', 0.64, 0.58, 0)] }],
      items: [{ t: 'ball', on: 0, f: 0.62, kind: 'palla', every: 3.4 }, { t: 'ball', on: 0, f: 0.78, kind: 'palla', every: 3.4, off: 1.7 }, { t: 'ramp', on: 9, f: 0.5, h: 1.5 }, { t: 'pad', on: 9, f: 0.28 }, { t: 'pad', on: 0, f: 0.45 }, { t: 'pad', on: 8, f: 0.4 }] },
    { id: 'lanterne', jp: '赤提灯小路', name: 'Mille lanterne', key: 'yokocho', laps: 3, stars: 3, sub: 'Vicoli larghi quanto un’auto e mezza. Niente panico.',
      way: [n(8, 8), v(8, A(7, 9), 9.5), v(7, A(7, 9), 9.5), n(7, 10), n(5, 10), n(5, 9), n(4, 9), n(4, 8)], start: [7, 0.45],
      cuts: [{ way: [h(9, A(4, 8) + 15, 0), h(9, A(4, 8), 9), h(8, A(4, 8), 9), h(8, A(4, 8) + 15, 0)] }],
      items: [{ t: 'pad', on: 7, f: 0.62 }, { t: 'pad', on: 4, f: 0.45 }, { t: 'steam', on: 1, f: 0.5 }, { t: 'steam', on: 7, f: 0.8, side: 0.4 }, { t: 'ramp', on: 3, f: 0.6, h: 1.1 }, { t: 'puddle', on: 3, f: 0.35 }] },
    { id: 'fabbrica', jp: '鉄火工場', name: 'Ferro e fuoco', key: 'kojo', laps: 3, stars: 3, sub: 'Tubi, fiamme e una palla da demolizione in mezzo alla pista.',
      way: [n(8, 8), n(11, 8), n(11, 11), n(9, 11), v(9, bz('factory', 0.82), 13), b('factory', 0.78, 0.82, 13), b('factory', 0.78, 0.50, 13), b('factory', 0.22, 0.50, 13), h(9, bx('factory', 0.22), 13), n(8, 9)], start: [0, 0.3],
      cuts: [{ way: [b('factory', 0.30, 0.82, 0), b('factory', 0.44, 0.82, 10), b('factory', 0.44, 0.50, 10), b('factory', 0.34, 0.50, 0)] }],
      items: [{ t: 'ball', on: 6, f: 0.32, kind: 'demolizione', every: 3.8 }, { t: 'cross', node: [11, 10], kind: 'treno', every: 17, off: 8 }, { t: 'pad', on: 1, f: 0.2 }, { t: 'pad', on: 2, f: 0.4 }, { t: 'ramp', on: 1, f: 0.42, h: 1.4 }, { t: 'cross', on: 8, f: 0.42, kind: 'carrello', every: 5.8 }, { t: 'puddle', on: 0, f: 0.55 }, { t: 'pad', on: 0, f: 0.75 }] },
    { id: 'gp', jp: '夜行大賞', name: 'Gran premio Yakō', key: 'kasumi', laps: 2, stars: 3, sub: 'Tutta la città in un giro solo. Quasi tre chilometri.',
      way: [n(2, 1), n(8, 1), n(8, 4), n(10, 4), n(10, 7), n(8, 7), n(8, 10), n(4, 10), n(4, 7), n(2, 7), n(2, 4), n(3, 4), n(3, 2), n(2, 2)], start: [0, 0.25],
      cuts: [],
      items: [{ t: 'deck', on: 4, from: 0.14, to: 0.86, h: 5.6, up: 46 }, { t: 'pad', on: 0, f: 0.55 }, { t: 'ramp', on: 0, f: 0.7, h: 1.4 }, { t: 'cross', node: [8, 2], kind: 'treno', every: 16, off: 4 }, { t: 'pad', on: 4, f: 0.5 }, { t: 'ball', on: 7, f: 0.42, kind: 'palla', every: 3.6 }, { t: 'steam', on: 6, f: 0.3 }, { t: 'pad', on: 7, f: 0.7 }, { t: 'ramp', on: 8, f: 0.4, h: 1.2 }, { t: 'puddle', on: 9, f: 0.5 }, { t: 'pad', on: 12, f: 0.5 }] },
    // ---- Street X: circuiti stretti e chiusi, buoni anche per le gare di derapata
    { id: 'xporto', only: 'x', jp: '箱庭', name: 'Cortile dei container', key: 'minato', laps: 4, stars: 2, sub: 'Serpentina fra le pile di container: più curve che rettilinei.',
      way: [b('docks', 0.10, 0.10, 11), b('docks', 0.90, 0.10, 11), b('docks', 0.90, 0.37, 11), b('docks', 0.38, 0.37, 11), b('docks', 0.38, 0.64, 11), b('docks', 0.90, 0.64, 11), b('docks', 0.90, 0.91, 11), b('docks', 0.10, 0.91, 12)], start: [7, 0.4], cuts: [], items: [{ t: 'puddle', on: 4, f: 0.5 }] },
    { id: 'xforno', only: 'x', jp: '溶鉱炉', name: 'Piazzale della fonderia', key: 'kojo', laps: 5, stars: 3, sub: 'Corto, stretto, senza un attimo per respirare.',
      way: [b('factory', 0.10, 0.10, 11), b('factory', 0.52, 0.10, 11), b('factory', 0.52, 0.38, 11), b('factory', 0.90, 0.38, 11), b('factory', 0.90, 0.90, 12), b('factory', 0.52, 0.90, 11), b('factory', 0.52, 0.65, 11), b('factory', 0.10, 0.65, 12)], start: [7, 0.4], cuts: [], items: [{ t: 'puddle', on: 3, f: 0.5 }] },
    { id: 'xgiostra', only: 'x', jp: '回転木馬', name: 'Dietro le giostre', key: 'yuen', laps: 4, stars: 1, sub: 'Curve larghe sotto le montagne russe: il posto giusto per imparare a derapare.',
      way: [b('luna', 0.09, 0.09, 13), b('luna', 0.91, 0.09, 14), b('luna', 0.91, 0.91, 14), b('luna', 0.62, 0.91, 13), b('luna', 0.62, 0.36, 13), b('luna', 0.36, 0.36, 12), b('luna', 0.36, 0.63, 12), b('luna', 0.09, 0.63, 12)], start: [0, 0.4], cuts: [], items: [{ t: 'puddle', on: 1, f: 0.5 }] },
    // ---- accelerazione: un viale intero, il resto dell'anello serve a fermarsi
    { id: 'dviale', only: 'drag', dist: 800, jp: '零番大路', name: 'Viale Zero', key: 'denki', laps: 1, stars: 1, sub: 'Ottocento metri dritti sotto le insegne.',
      way: [n(0, 6), n(12, 6), n(12, 5), n(0, 5)], start: [0, 0.07], cuts: [], items: [{ t: 'pad', on: 0, f: 0.34, side: 0.885 }, { t: 'pad', on: 0, f: 0.34, side: -0.885 }, { t: 'pad', on: 0, f: 0.56, side: 0.295 }] },
    { id: 'dbaia', only: 'drag', dist: 850, jp: '湾岸線', name: 'Lungobaia', key: 'minato', laps: 1, stars: 2, sub: 'Pozzanghere e pedane su corsie diverse: conviene spostarsi.',
      way: [n(10, 12), n(10, 0), n(11, 0), n(11, 12)], start: [0, 0.07], cuts: [], items: [{ t: 'pad', on: 0, f: 0.30, side: 0.295 }, { t: 'puddle', on: 0, f: 0.38, side: 0.885 }, { t: 'puddle', on: 0, f: 0.44, side: -0.295 }, { t: 'pad', on: 0, f: 0.52, side: -0.885 }, { t: 'pad', on: 0, f: 0.66, side: 0.885 }] },
    { id: 'dmiya', only: 'drag', dist: 850, jp: '鳥居直線', name: 'Dritto al santuario', key: 'miya', laps: 1, stars: 3, sub: 'Un camion attraversa a metà strada. Guarda i lampeggianti prima di fidarti.',
      way: [n(2, 0), n(2, 12), n(1, 12), n(1, 0)], start: [0, 0.07], cuts: [], items: [{ t: 'cross', node: [2, 5], kind: 'camion', every: 11, off: 4.9 }, { t: 'pad', on: 0, f: 0.28, side: -0.295 }, { t: 'puddle', on: 0, f: 0.36, side: 0.295 }, { t: 'pad', on: 0, f: 0.60, side: 0.885 }, { t: 'pad', on: 0, f: 0.60, side: -0.885 }] }
  ];
};

// raggio massimo che lascia fuori spigoli dei palazzi, lampioni e pali
function cornerR(p, w) {
  const a = V(p.i), q = H(p.j), pts = [[a.hw + a.sw, q.hw + q.sw], [a.hw + 0.7, q.hw + 6], [a.hw + 6, q.hw + 0.7]];
  let r = 30; for (; r > 7; r -= 0.5) if (pts.every(([x, z]) => Math.hypot(r - x, r - z) <= r - w - 0.55)) break; return Math.min(r, 27);
}
const roadW = r => (r.avenue ? 7.5 : 4.95);
function segW(a, c) { // larghezza del tratto fra due punti
  if (Math.abs(a.x - c.x) < 0.5) { const r = roads[1].find(q => Math.abs(q.c - a.x) < 0.5); if (r) return roadW(r); }
  if (Math.abs(a.z - c.z) < 0.5) { const r = roads[0].find(q => Math.abs(q.c - a.z) < 0.5); if (r) return roadW(r); }
  return 0;
}

// spezzata fitta con gli incroci raccordati ad arco
export function cityPath(way, closed, freeW = 5.2) {
  const m = way.length, segs = closed ? m : m - 1, W = []; for (let k = 0; k < segs; k++) { const a = way[k], c = way[(k + 1) % m]; W.push(segW(a, c) || (a.x === c.x || a.z === c.z ? (Math.abs(a.x - c.x) + Math.abs(a.z - c.z) > 0 && (a.r === 9 || a.r === 9.5) ? 2.95 : freeW) : freeW)); }
  const pts = []; // spezzata fitta con archi raccordati
  const put = (x, z, w) => pts.push([x, z, w]);
  for (let k = 0; k < m; k++) {
    const c = way[k]; if (!closed && (k === 0 || k === m - 1)) { put(c.x, c.z, W[Math.min(k, segs - 1)]); continue; }
    const a = way[(k + m - 1) % m], d = way[(k + 1) % m], w0 = W[(k + segs - 1) % segs], w1 = W[k % segs]; let ux = a.x - c.x, uz = a.z - c.z, vx = d.x - c.x, vz = d.z - c.z; const L0 = Math.hypot(ux, uz) || 1, L1 = Math.hypot(vx, vz) || 1; ux /= L0; uz /= L0; vx /= L1; vz /= L1;
    const cos = clamp(ux * vx + uz * vz, -1, 1), ang = Math.acos(cos); if (ang > 3.1) { put(c.x, c.z, Math.min(w0, w1)); continue; }
    let r = c.r ?? (c.i !== undefined ? cornerR(c, Math.max(w0, w1)) : 14); let T = r / Math.tan(ang / 2); const cap = Math.min(L0, L1) * 0.5 - 0.5; if (T > cap) { T = cap; r = T * Math.tan(ang / 2); }
    const bx = ux + vx, bz = uz + vz, bl = Math.hypot(bx, bz), cd = r / Math.sin(ang / 2), ox = c.x + bx / bl * cd, oz = c.z + bz / bl * cd, sx = c.x + ux * T, sz = c.z + uz * T, ex = c.x + vx * T, ez = c.z + vz * T; const a0 = Math.atan2(sz - oz, sx - ox); let da = Math.atan2(ez - oz, ex - ox) - a0; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI; const st = Math.max(4, Math.ceil(Math.abs(da) * r / 1.2)); for (let q = 0; q <= st; q++) { const t = q / st, A = a0 + da * t; put(ox + Math.cos(A) * r, oz + Math.sin(A) * r, w0 + (w1 - w0) * t); }
  }
  return pts;
}

// Fuori città: percorsi del mondo aperto, con salite, strapiombi e fondi diversi. Le posizioni sono frazioni del giro.
const LAND = [
  { id: 'tengu', jp: '天狗峠', name: 'Passo Tengu', key: 'tengu', laps: 2, stars: 2, sub: 'Tornanti fra i cedri. In cima si vede tutta la città, se hai il tempo di guardare.',
    items: [{ t: 'pad', f: 0.035 }, { t: 'pad', f: 0.30, side: 0.4 }, { t: 'ball', f: 0.385, kind: 'masso', every: 4.4 }, { t: 'puddle', f: 0.20 }, { t: 'ramp', f: 0.545, h: 1.5 }, { t: 'pad', f: 0.52 }, { t: 'ball', f: 0.665, kind: 'masso', every: 3.9 }, { t: 'pad', f: 0.80 }, { t: 'cross', f: 0.845, kind: 'carrello', every: 6.2 }, { t: 'puddle', f: 0.885 }, { t: 'pad', f: 0.955 }] },
  { id: 'yuki', jp: '雪嵐', name: 'Bufera', key: 'yuki', laps: 2, stars: 3, grip: 0.86, sub: 'Neve marcia sotto la pioggia: si frena prima, si salta lontano.',
    items: [{ t: 'pad', f: 0.04 }, { t: 'ball', f: 0.17, kind: 'neve', every: 4.6 }, { t: 'pad', f: 0.255 }, { t: 'ramp', f: 0.285, h: 1.7 }, { t: 'ball', f: 0.455, kind: 'neve', every: 4 }, { t: 'pad', f: 0.565 }, { t: 'bolt', f: 0.635, every: 4.4 }, { t: 'pad', f: 0.700 }, { t: 'ramp', f: 0.735, h: 2.3 }, { t: 'pad', f: 0.90, side: -0.4 }] },
  { id: 'shio', jp: '潮岬', name: 'Capo Marea', key: 'shio', laps: 2, stars: 2, sub: 'Scogliere, ponti sul mare e un faro che ti guarda passare.',
    items: [{ t: 'pad', f: 0.045 }, { t: 'puddle', f: 0.14 }, { t: 'steam', f: 0.255, side: -0.4 }, { t: 'steam', f: 0.27, side: 0.4, off: 1.5 }, { t: 'pad', f: 0.235 }, { t: 'pad', f: 0.41 }, { t: 'ramp', f: 0.495, h: 1.7 }, { t: 'ball', f: 0.575, kind: 'boa', every: 4.2 }, { t: 'storm', f: 0.345, amp: 24, every: 13 }, { t: 'puddle', f: 0.68 }, { t: 'pad', f: 0.76 }, { t: 'ramp', f: 0.94, h: 1.4 }] },
  { id: 'tanada', jp: '千枚田', name: 'Mille risaie', key: 'tanada', laps: 2, stars: 1, sub: 'Dossi, gradoni e acqua ferma: si sta più in aria che a terra.',
    items: [{ t: 'pad', f: 0.03 }, { t: 'pad', f: 0.17 }, { t: 'puddle', f: 0.30 }, { t: 'pad', f: 0.355 }, { t: 'ramp', f: 0.455, h: 1.4 }, { t: 'ball', f: 0.545, kind: 'daruma', every: 4.4 }, { t: 'storm', f: 0.245, amp: 26, every: 12 }, { t: 'pad', f: 0.63 }, { t: 'puddle', f: 0.72 }, { t: 'ramp', f: 0.80, h: 1.5 }, { t: 'pad', f: 0.90 }] },
  { id: 'jigoku', jp: '地獄谷', name: 'Valle Inferno', key: 'jigoku', laps: 2, stars: 3, sub: 'Attorno al cratere, fra colate di lava e soffioni che ti sparano in aria.',
    items: [{ t: 'steam', f: 0.10, side: 0.35 }, { t: 'steam', f: 0.115, side: -0.35, off: 1.3 }, { t: 'pad', f: 0.075 }, { t: 'ball', f: 0.235, kind: 'lava', every: 3.8 }, { t: 'pad', f: 0.30 }, { t: 'ramp', f: 0.43, h: 1.6 }, { t: 'steam', f: 0.52, side: 0.3 }, { t: 'pad', f: 0.585 }, { t: 'cross', f: 0.365, kind: 'carrello', every: 5.4 }, { t: 'ball', f: 0.69, kind: 'lava', every: 4.2 }, { t: 'steam', f: 0.83, side: -0.3 }, { t: 'pad', f: 0.925 }] },
  { id: 'ryu', jp: '竜の谷', name: 'Gola del drago', key: 'ryu', laps: 2, stars: 3, sub: 'Due ponti sospesi e un orlo senza muretto. Sotto, ottanta metri di niente.',
    items: [{ t: 'pad', f: 0.035 }, { t: 'pad', f: 0.125 }, { t: 'puddle', f: 0.245 }, { t: 'ramp', f: 0.345, h: 1.5 }, { t: 'pad', f: 0.395 }, { t: 'ball', f: 0.47, kind: 'masso', every: 4.2 }, { t: 'pad', f: 0.565 }, { t: 'bolt', f: 0.635, every: 4.2 }, { t: 'ramp', f: 0.715, h: 1.6 }, { t: 'puddle', f: 0.79 }, { t: 'pad', f: 0.91 }] },
  { id: 'anello', jp: '大環状', name: 'Grande anello', key: 'kasumi', laps: 1, stars: 2, sub: 'Più di sette chilometri attorno alla città, tutti da percorrere a tavoletta.',
    items: [{ t: 'pad', f: 0.03 }, { t: 'ramp', f: 0.115, h: 1.5 }, { t: 'pad', f: 0.10 }, { t: 'puddle', f: 0.16 }, { t: 'pad', f: 0.24 }, { t: 'ball', f: 0.29, kind: 'palla', every: 3.6 }, { t: 'storm', f: 0.355, amp: 30, every: 13 }, { t: 'pad', f: 0.42 }, { t: 'ramp', f: 0.47, h: 1.6 }, { t: 'puddle', f: 0.55 }, { t: 'pad', f: 0.59 }, { t: 'bolt', f: 0.63, every: 4 }, { t: 'ball', f: 0.69, kind: 'palla', every: 3.4 }, { t: 'pad', f: 0.76 }, { t: 'ramp', f: 0.84, h: 1.6 }, { t: 'pad', f: 0.92 }] }
].map(d => ({ ...d, land: true }));

// percorso all'incontrario
function flipped(r) { const o = Object.create(Ribbon.prototype); Object.assign(o, r); const n = r.n; for (const k of ['x', 'z', 'w', 'y', 'k', 'br']) o[k] = Float32Array.from({ length: n }, (_, q) => r[k][(n - q) % n] * (k === 'k' ? -1 : 1)); if (!r.closed) for (const k of ['x', 'z', 'w', 'y', 'br']) o[k] = Float32Array.from(r[k]).reverse(); o.tx = Float32Array.from({ length: n }, (_, q) => -r.tx[r.closed ? (n - q) % n : n - 1 - q]); o.tz = Float32Array.from({ length: n }, (_, q) => -r.tz[r.closed ? (n - q) % n : n - 1 - q]); return o; }
// dove serve un muretto: ponti, esterno delle curve, qualche tratto davanti ai dirupi. Il resto è aperto, e si può cadere.
function fences(r, stars = 2) {
  const n = r.n, thr = -[0.0042, 0.0062, 0.0085][stars - 1]; for (const [W, sd] of [[r.wl, 1], [r.wr, -1]]) { const a = new Uint8Array(n); for (let q = 0; q < n; q++) { let k = 0; for (let e = -4; e <= 12; e += 4) k += r.k[r.at(q + e)] / 5; if (r.br[q] || k * sd < thr || (r.closed && q * r.ds < 40) || q * r.ds > r.len - 70) a[q] = 1; if (r.br[q]) for (const e of [-18, 18, -34, 34]) a[r.at(q + e)] = 1; } // il muretto comincia ben prima del ponte: chi va largo lì sotto ha il vuoto
    for (let q = 0; q < n; q++) { let m = 0; for (let e = -9; e <= 9; e++) m = Math.max(m, a[r.at(q + e)]); W[q] = m; } }
}

export class Track {
  constructor(d, rev) {
    this.d = d; this.rev = rev; if (d.land) return this.outside(); const m = d.way.length; let way = d.way.slice(); if (rev) way = way.reverse(); this.main = new Ribbon(cityPath(way, true), true); const M = this.main;
    const spot = (on, f) => { const a = d.way[on], c = d.way[(on + 1) % m], x = a.x + (c.x - a.x) * f, z = a.z + (c.z - a.z) * f; return M.locate(x, z).s; };
    // l'indice 0 del nastro diventa la linea di partenza
    const S0 = spot(...d.start), sh = Math.round(S0 / M.ds); for (const k of ['x', 'z', 'tx', 'tz', 'w', 'y', 'k']) { const A = M[k].slice(); for (let q = 0; q < M.n; q++) M[k][q] = A[(q + sh) % M.n]; }
    this.cuts = d.cuts.map(c => { let w = c.way.slice(); if (rev) w.reverse(); const r = new Ribbon(cityPath(w, false, 3), false); const a = M.locate(r.x[0], r.z[0]), e = M.locate(r.x[r.n - 1], r.z[r.n - 1]); return { r, s0: a.s, s1: e.s < a.s ? e.s + M.len : e.s }; });
    this.items = []; const sg = rev ? -1 : 1;
    for (const it of d.items) {
      if (it.t === 'deck') { let a = spot(it.on, it.from), e = spot(it.on, it.to); if (rev) [a, e] = [e, a]; const up = it.up; for (let q = 0; q < M.n; q++) { let s = q * M.ds; if (s < a - 1 && e < a) s += M.len; const E = e < a ? e + M.len : e; if (s < a || s > E) continue; const sm = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }; M.y[q] = it.h * Math.min(sm((s - a) / up), sm((E - s) / up)); M.w[q] = Math.min(M.w[q], 5.6); } this.deck = { a, e, h: it.h }; continue; }
      const s = it.node ? M.locate(V(it.node[0]).c, H(it.node[1]).c).s : spot(it.on, it.f), p = M.sample(s); this.items.push({ ...it, s, d: (it.side || 0) * (p.w - 1.4) * sg, x: p.x, z: p.z, yaw: p.yaw, w: p.w });
    }
    this.sort();
    this.line();
  }
  sort() { this.ramps = this.items.filter(i => i.t === 'ramp').map(i => ({ ...i, len: 5 + i.h * 5.5, hw: i.w * (i.half || 1) })); this.pads = this.items.filter(i => i.t === 'pad'); this.puddles = this.items.filter(i => i.t === 'puddle'); this.steam = this.items.filter(i => i.t === 'steam'); this.movers = this.items.filter(i => ['cross', 'ball', 'storm', 'bolt'].includes(i.t)); }
  get traps() { return this._tr ||= this.d.only ? [] : placeTraps(this); }
  outside() { // pista del mondo aperto: il nastro esiste già, si aggiungono ostacoli, scorciatoia e muretti
    const d = this.d, rev = this.rev, src = loops[d.id], M = this.main = rev ? flipped(src) : flipped(flipped(src)); this.land = true; M.wl = new Uint8Array(M.n); M.wr = new Uint8Array(M.n); fences(M, d.stars);
    const c = DIRT[d.id]; this.cuts = []; if (c) { const r = rev ? flipped(c) : c; r.wl = new Uint8Array(r.n); r.wr = new Uint8Array(r.n); const a = M.locate(r.x[0], r.z[0]), e = M.locate(r.x[r.n - 1], r.z[r.n - 1]); this.cuts.push({ r, s0: a.s, s1: e.s < a.s ? e.s + M.len : e.s }); }
    this.items = d.items.map(it => { const s = (rev ? 1 - it.f : it.f) * M.len, p = M.sample(s); return { ...it, s, d: (it.side || 0) * (p.w - 1.4) * (rev ? -1 : 1), x: p.x, z: p.z, y: p.y, yaw: p.yaw, w: p.w }; }); this.sort(); this.line();
  }
  // quota sotto un punto qualunque: strada, bordo o terreno
  floor(w, x, z) { return this.land && w.in < -0.2 ? ground(x, z, this._g ||= {}).y : this.height(w); }
  get len() { return this.main.len; }
  // traiettoria ideale e profilo di velocità per gli avversari
  line() {
    const M = this.main, N = M.n, o = new Float32Array(N), lim = q => Math.max(0.2, M.w[q] - 1.7); const X = q => M.x[q] + M.tz[q] * o[q], Z = q => M.z[q] - M.tx[q] * o[q];
    // curvatura minima: ogni punto cerca la posizione che raddrizza i suoi vicini, dai passi larghi ai fini
    for (const [step, rounds] of [[10, 90], [5, 90], [3, 70], [1, 40]]) for (let it = 0; it < rounds; it++) for (let q = 0; q < N; q++) { const a = M.at(q - step), c = M.at(q + step), a2 = M.at(q - 2 * step), c2 = M.at(q + 2 * step), mx = (4 * (X(a) + X(c)) - X(a2) - X(c2)) / 6, mz = (4 * (Z(a) + Z(c)) - Z(a2) - Z(c2)) / 6, t = (mx - M.x[q]) * M.tz[q] - (mz - M.z[q]) * M.tx[q]; o[q] = clamp(o[q] + (t - o[q]) * 0.5, -lim(q), lim(q)); }
    const kap = new Float32Array(N); for (let q = 0; q < N; q++) { const a = M.at(q - 3), c = M.at(q + 3), ax = X(q) - X(a), az = Z(q) - Z(a), bx = X(c) - X(q), bz = Z(c) - Z(q), cr = ax * bz - az * bx, la = Math.hypot(ax, az), lb = Math.hypot(bx, bz), lc = Math.hypot(X(c) - X(a), Z(c) - Z(a)); kap[q] = Math.abs(2 * cr / Math.max(la * lb * lc, 1e-3)); }
    this.off = o; this.kap = kap;
  }
  // profilo di velocità per un certo carico laterale e frenata
  speeds(aLat, brake, vmax) { const M = this.main, N = M.n, v = new Float32Array(N); for (let q = 0; q < N; q++) v[q] = Math.min(vmax, Math.sqrt(aLat / Math.max(this.kap[q], 1e-4))); for (let r = 0; r < 2; r++) for (let q = N - 1; q >= 0; q--) { const nx = v[M.at(q + 1)]; const g = (M.y[M.at(q + 1)] - M.y[q]) / M.ds; v[q] = Math.min(v[q], Math.sqrt(nx * nx + 2 * Math.max(5, brake + 12 * g) * M.ds)); } return v; }
  // posizione di un veicolo: nastro più "interno", scarto, spinta verso la pista
  where(x, z, st) {
    const M = this.main, a = M.locate(x, z, st.i, st.y); st.i = a.i; let best = { r: M, i: a.i, f: a.f, d: a.d, s: a.s, in: M.w[a.i] - Math.abs(a.d), cut: null };
    for (const c of this.cuts) { const B = c.r.box; if (x < B[0] || x > B[1] || z < B[2] || z > B[3]) continue; const q = c.r.locate(x, z), ins = c.r.w[q.i] - Math.abs(q.d), end = (q.i === 0 && q.f < -0.4) || (q.i === c.r.n - 1 && q.f > 0.4); if (!end && ins > best.in) best = { r: c.r, i: q.i, f: q.f, d: q.d, in: ins, cut: c, s: c.s0 + (c.s1 - c.s0) * q.s / c.r.len }; }
    best.s = ((best.s % M.len) + M.len) % M.len; return best;
  }
  // quota del suolo in un punto della pista
  height(p) { const r = p.r, j = r.at(p.i + (p.f >= 0 ? 1 : -1)), a = Math.abs(p.f); let y = this.land ? r.yAt(p.i + p.f) : r.y[p.i] + (r.y[j] - r.y[p.i]) * a; if (p.cut) return this.land ? surf(r, p.i + p.f, r.x[p.i] + r.tx[p.i] * p.f * r.ds + r.tz[p.i] * p.d, r.z[p.i] + r.tz[p.i] * p.f * r.ds - r.tx[p.i] * p.d) : y; for (const m of this.ramps) { let e = p.s - m.s; if (e < -this.len / 2) e += this.len; if (e > this.len / 2) e -= this.len; if (e >= -m.len && e <= 0 && Math.abs(p.d - m.d) < m.hw) { const t = (e + m.len) / m.len; y += m.h * t * (0.55 + 0.45 * t); } } return y; }
  // griglia di partenza
  grid(k) { const row = Math.floor(k / 2), s = -(7 + row * 8.5 + (k % 2) * 3.2), p = this.main.sample(s + this.len); return this.main.sample(s + this.len, (k % 2 ? -1 : 1) * p.w * 0.42); }
  outline(n = 160) { const o = []; for (let q = 0; q < n; q++) { const p = this.main.sample(q / n * this.len); o.push([p.x, p.z]); } return o; }
}

export const TRACKS = [...defs(), ...LAND];
const cache = new Map();
export function getTrack(id, rev = false) { const k = id + (rev ? '~' : ''); if (!cache.has(k)) cache.set(k, new Track(TRACKS.find(t => t.id === id), rev)); return cache.get(k); }

// quali piste si possono scegliere in ogni modalità
export const tracksFor = mode => TRACKS.filter(t => mode === 'streetx' ? t.only === 'x' || ['lanterne', 'edo', 'denki'].includes(t.id) : mode === 'derapata' ? t.only === 'x' || (t.land && t.id !== 'anello') : mode === 'accelerazione' ? t.only === 'drag' : mode === 'duello' ? t.land && t.id !== 'anello' : !t.only);

// Vero se il punto cade sul tracciato di qualche pista: la città lascia libero quello spazio.
const all = TRACKS.filter(t => !t.land).map(t => getTrack(t.id));
export function onTrack(x, z, m = 0) { for (const t of all) for (const r of [t.main, ...t.cuts.map(c => c.r)]) { const B = r.box; if (x < B[0] || x > B[1] || z < B[2] || z > B[3]) continue; const p = r.locate(x, z); if (Math.abs(p.d) < r.w[p.i] + m) return true; } return false; }
