// I circuiti: percorsi chiusi che seguono strade, vicoli e parchi della città.
// Ogni pista è un nastro campionato ogni 2 metri con asse, larghezza e quota; le scorciatoie sono nastri aperti.

import { roads, alleyAt, special } from './layout.js';
import { clamp } from './config.js';

const DS = 2, V = i => roads[1][i], H = j => roads[0][j];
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
      items: [{ t: 'deck', on: 0, from: 0.16, to: 0.86, h: 5.6, up: 46 }, { t: 'pad', on: 0, f: 0.5 }, { t: 'pad', on: 9, f: 0.7 }, { t: 'pad', on: 6, f: 0.3, side: -0.4 }, { t: 'ramp', on: 6, f: 0.62, h: 1.2 }, { t: 'puddle', on: 3, f: 0.5 }, { t: 'pad', on: 3, f: 0.75 }] },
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
      items: [{ t: 'ball', on: 6, f: 0.32, kind: 'demolizione', every: 3.8 }, { t: 'cross', node: [11, 10], kind: 'treno', every: 17, off: 8 }, { t: 'pad', on: 1, f: 0.2 }, { t: 'pad', on: 2, f: 0.4 }, { t: 'ramp', on: 1, f: 0.42, h: 1.4 }, { t: 'steam', on: 8, f: 0.5 }, { t: 'puddle', on: 0, f: 0.55 }, { t: 'pad', on: 0, f: 0.75 }] },
    { id: 'gp', jp: '夜行大賞', name: 'Gran premio Yakō', key: 'kasumi', laps: 2, stars: 3, sub: 'Tutta la città in un giro solo. Quasi tre chilometri.',
      way: [n(2, 1), n(8, 1), n(8, 4), n(10, 4), n(10, 7), n(8, 7), n(8, 10), n(4, 10), n(4, 7), n(2, 7), n(2, 4), n(3, 4), n(3, 2), n(2, 2)], start: [0, 0.25],
      cuts: [],
      items: [{ t: 'deck', on: 4, from: 0.14, to: 0.86, h: 5.6, up: 46 }, { t: 'pad', on: 0, f: 0.55 }, { t: 'ramp', on: 0, f: 0.7, h: 1.4 }, { t: 'cross', node: [8, 2], kind: 'treno', every: 16, off: 4 }, { t: 'pad', on: 4, f: 0.5 }, { t: 'ball', on: 7, f: 0.42, kind: 'palla', every: 3.6 }, { t: 'steam', on: 6, f: 0.3 }, { t: 'pad', on: 7, f: 0.7 }, { t: 'ramp', on: 8, f: 0.4, h: 1.2 }, { t: 'puddle', on: 9, f: 0.5 }, { t: 'pad', on: 12, f: 0.5 }] }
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

export class Ribbon {
  constructor(way, closed, freeW = 5.2) {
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
    // ricampionamento a passo costante
    const src = closed ? [...pts, pts[0]] : pts; let tot = 0; const cum = [0]; for (let k = 1; k < src.length; k++) { tot += Math.hypot(src[k][0] - src[k - 1][0], src[k][1] - src[k - 1][1]); cum.push(tot); }
    const N = this.n = closed ? Math.round(tot / DS) : Math.max(2, Math.round(tot / DS) + 1); this.closed = closed; this.len = tot; this.ds = closed ? tot / N : tot / (N - 1); const F = () => new Float32Array(N); this.x = F(); this.z = F(); this.tx = F(); this.tz = F(); this.w = F(); this.y = F(); this.k = F(); let j = 0;
    for (let q = 0; q < N; q++) { const s = q * this.ds; while (j < cum.length - 2 && cum[j + 1] < s) j++; const t = (s - cum[j]) / Math.max(cum[j + 1] - cum[j], 1e-6); this.x[q] = src[j][0] + (src[j + 1][0] - src[j][0]) * t; this.z[q] = src[j][1] + (src[j + 1][1] - src[j][1]) * t; this.w[q] = src[j][2] + (src[j + 1][2] - src[j][2]) * t; }
    for (let q = 0; q < N; q++) { const a = this.at(q - 1), c = this.at(q + 1), dx = this.x[c] - this.x[a], dz = this.z[c] - this.z[a], l = Math.hypot(dx, dz) || 1; this.tx[q] = dx / l; this.tz[q] = dz / l; }
    for (let q = 0; q < N; q++) { const a = this.at(q - 2), c = this.at(q + 2); this.k[q] = (this.tx[c] * this.tz[a] - this.tz[c] * this.tx[a]) / (4 * this.ds); }
    const mn = this.w.slice(); for (let q = 0; q < N; q++) { let m2 = 99; for (let e = -5; e <= 5; e++) m2 = Math.min(m2, this.w[this.at(q + e)]); mn[q] = m2; } for (let q = 0; q < N; q++) { let s = 0; for (let e = -3; e <= 3; e++) s += mn[this.at(q + e)]; this.w[q] = s / 7; }
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let q = 0; q < N; q++) { x0 = Math.min(x0, this.x[q]); x1 = Math.max(x1, this.x[q]); z0 = Math.min(z0, this.z[q]); z1 = Math.max(z1, this.z[q]); } this.box = [x0 - 14, x1 + 14, z0 - 14, z1 + 14];
  }
  at(q) { return this.closed ? ((q % this.n) + this.n) % this.n : clamp(q, 0, this.n - 1); }
  closedDelta(a, b) { let d = a - b; const L = this.len; if (d > L / 2) d -= L; else if (d < -L / 2) d += L; return d; }
  // proiezione: indice frazionario, scarto laterale (sinistra positiva)
  locate(x, z, hint, y) {
    let b = -1, bd = 1e12; const N = this.n, test = q => { const i = this.at(q), dx = x - this.x[i], dz = z - this.z[i]; let d = dx * dx + dz * dz; if (y !== undefined) { const e = y - this.y[i]; if (Math.abs(e) > 2.4) d += e * e * 40; } if (d < bd) { bd = d; b = i; } };
    if (hint >= 0) for (let e = -14; e <= 14; e++) test(Math.round(hint) + e); if (hint === undefined || hint < 0 || bd > 900) { for (let q = 0; q < N; q += 3) test(q); const c = b; for (let e = -3; e <= 3; e++) test(c + e); }
    const dx = x - this.x[b], dz = z - this.z[b], f = (dx * this.tx[b] + dz * this.tz[b]) / this.ds, d = dx * this.tz[b] - dz * this.tx[b]; return { i: b, f: clamp(f, -1, 1), d, s: (b + clamp(f, -1, 1)) * this.ds };
  }
  sample(s, d = 0) { let q = s / this.ds; if (this.closed) q = ((q % this.n) + this.n) % this.n; else q = clamp(q, 0, this.n - 1.001); const i = Math.floor(q), t = q - i, j = this.at(i + 1), tx = this.tx[i] + (this.tx[j] - this.tx[i]) * t, tz = this.tz[i] + (this.tz[j] - this.tz[i]) * t; return { x: this.x[i] + (this.x[j] - this.x[i]) * t + tz * d, z: this.z[i] + (this.z[j] - this.z[i]) * t - tx * d, y: this.y[i] + (this.y[j] - this.y[i]) * t, yaw: Math.atan2(tx, tz), w: this.w[i] + (this.w[j] - this.w[i]) * t }; }
}

export class Track {
  constructor(d, rev) {
    this.d = d; this.rev = rev; const m = d.way.length; let way = d.way.slice(); if (rev) way = way.reverse(); this.main = new Ribbon(way, true); const M = this.main;
    const spot = (on, f) => { const a = d.way[on], c = d.way[(on + 1) % m], x = a.x + (c.x - a.x) * f, z = a.z + (c.z - a.z) * f; return M.locate(x, z).s; };
    // l'indice 0 del nastro diventa la linea di partenza
    const S0 = spot(...d.start), sh = Math.round(S0 / M.ds); for (const k of ['x', 'z', 'tx', 'tz', 'w', 'y', 'k']) { const A = M[k].slice(); for (let q = 0; q < M.n; q++) M[k][q] = A[(q + sh) % M.n]; }
    this.cuts = d.cuts.map(c => { let w = c.way.slice(); if (rev) w.reverse(); const r = new Ribbon(w, false, 3); const a = M.locate(r.x[0], r.z[0]), e = M.locate(r.x[r.n - 1], r.z[r.n - 1]); return { r, s0: a.s, s1: e.s < a.s ? e.s + M.len : e.s }; });
    this.items = []; const sg = rev ? -1 : 1;
    for (const it of d.items) {
      if (it.t === 'deck') { let a = spot(it.on, it.from), e = spot(it.on, it.to); if (rev) [a, e] = [e, a]; const up = it.up; for (let q = 0; q < M.n; q++) { let s = q * M.ds; if (s < a - 1 && e < a) s += M.len; const E = e < a ? e + M.len : e; if (s < a || s > E) continue; const sm = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }; M.y[q] = it.h * Math.min(sm((s - a) / up), sm((E - s) / up)); M.w[q] = Math.min(M.w[q], 5.6); } this.deck = { a, e, h: it.h }; continue; }
      const s = it.node ? M.locate(V(it.node[0]).c, H(it.node[1]).c).s : spot(it.on, it.f), p = M.sample(s); this.items.push({ ...it, s, d: (it.side || 0) * (p.w - 1.4) * sg, x: p.x, z: p.z, yaw: p.yaw, w: p.w });
    }
    this.ramps = this.items.filter(i => i.t === 'ramp').map(i => ({ ...i, len: 5 + i.h * 5.5, hw: i.w * (i.half || 1) })); this.pads = this.items.filter(i => i.t === 'pad'); this.puddles = this.items.filter(i => i.t === 'puddle'); this.steam = this.items.filter(i => i.t === 'steam'); this.movers = this.items.filter(i => i.t === 'cross' || i.t === 'ball');
    this.line();
  }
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
  speeds(aLat, brake, vmax) { const M = this.main, N = M.n, v = new Float32Array(N); for (let q = 0; q < N; q++) v[q] = Math.min(vmax, Math.sqrt(aLat / Math.max(this.kap[q], 1e-4))); for (let r = 0; r < 2; r++) for (let q = N - 1; q >= 0; q--) { const nx = v[M.at(q + 1)]; v[q] = Math.min(v[q], Math.sqrt(nx * nx + 2 * brake * M.ds)); } return v; }
  // posizione di un veicolo: nastro più "interno", scarto, spinta verso la pista
  where(x, z, st) {
    const M = this.main, a = M.locate(x, z, st.i, st.y); st.i = a.i; let best = { r: M, i: a.i, f: a.f, d: a.d, s: a.s, in: M.w[a.i] - Math.abs(a.d), cut: null };
    for (const c of this.cuts) { const B = c.r.box; if (x < B[0] || x > B[1] || z < B[2] || z > B[3]) continue; const q = c.r.locate(x, z), ins = c.r.w[q.i] - Math.abs(q.d), end = (q.i === 0 && q.f < -0.4) || (q.i === c.r.n - 1 && q.f > 0.4); if (!end && ins > best.in) best = { r: c.r, i: q.i, f: q.f, d: q.d, in: ins, cut: c, s: c.s0 + (c.s1 - c.s0) * q.s / c.r.len }; }
    best.s = ((best.s % M.len) + M.len) % M.len; return best;
  }
  // quota del suolo in un punto della pista
  height(p) { const r = p.r, j = r.at(p.i + (p.f >= 0 ? 1 : -1)), a = Math.abs(p.f); let y = r.y[p.i] + (r.y[j] - r.y[p.i]) * a; if (p.cut) return y; for (const m of this.ramps) { let e = p.s - m.s; if (e < -this.len / 2) e += this.len; if (e > this.len / 2) e -= this.len; if (e >= -m.len && e <= 0 && Math.abs(p.d - m.d) < m.hw) { const t = (e + m.len) / m.len; y += m.h * t * (0.55 + 0.45 * t); } } return y; }
  // griglia di partenza
  grid(k) { const row = Math.floor(k / 2), s = -(7 + row * 8.5 + (k % 2) * 3.2), p = this.main.sample(s + this.len); return this.main.sample(s + this.len, (k % 2 ? -1 : 1) * p.w * 0.42); }
  outline(n = 160) { const o = []; for (let q = 0; q < n; q++) { const p = this.main.sample(q / n * this.len); o.push([p.x, p.z]); } return o; }
}

export const TRACKS = defs();
const cache = new Map();
export function getTrack(id, rev = false) { const k = id + (rev ? '~' : ''); if (!cache.has(k)) cache.set(k, new Track(TRACKS.find(t => t.id === id), rev)); return cache.get(k); }

// Vero se il punto cade sul tracciato di qualche pista: la città lascia libero quello spazio.
const all = TRACKS.map(t => getTrack(t.id));
export function onTrack(x, z, m = 0) { for (const t of all) for (const r of [t.main, ...t.cuts.map(c => c.r)]) { const B = r.box; if (x < B[0] || x > B[1] || z < B[2] || z > B[3]) continue; const p = r.locate(x, z); if (Math.abs(p.d) < r.w[p.i] + m) return true; } return false; }
