// Nastro di strada: asse campionato ogni 2 metri con tangente, larghezza, quota, curvatura e muretti ai lati.

import { clamp } from './config.js';

const DS = 2;

export class Ribbon {
  // pts: spezzata fitta di [x, z, mezza larghezza]
  constructor(pts, closed) {
    // ricampionamento a passo costante
    const src = closed ? [...pts, pts[0]] : pts; let tot = 0; const cum = [0]; for (let k = 1; k < src.length; k++) { tot += Math.hypot(src[k][0] - src[k - 1][0], src[k][1] - src[k - 1][1]); cum.push(tot); }
    const N = this.n = closed ? Math.round(tot / DS) : Math.max(2, Math.round(tot / DS) + 1); this.closed = closed; this.len = tot; this.ds = closed ? tot / N : tot / (N - 1); const F = () => new Float32Array(N); this.x = F(); this.z = F(); this.tx = F(); this.tz = F(); this.w = F(); this.y = F(); this.k = F(); this.wl = new Uint8Array(N).fill(1); this.wr = new Uint8Array(N).fill(1); this.br = F(); let j = 0;
    for (let q = 0; q < N; q++) { const s = q * this.ds; while (j < cum.length - 2 && cum[j + 1] < s) j++; const t = (s - cum[j]) / Math.max(cum[j + 1] - cum[j], 1e-6); this.x[q] = src[j][0] + (src[j + 1][0] - src[j][0]) * t; this.z[q] = src[j][1] + (src[j + 1][1] - src[j][1]) * t; this.w[q] = src[j][2] + (src[j + 1][2] - src[j][2]) * t; }
    for (let q = 0; q < N; q++) { const a = this.at(q - 1), c = this.at(q + 1), dx = this.x[c] - this.x[a], dz = this.z[c] - this.z[a], l = Math.hypot(dx, dz) || 1; this.tx[q] = dx / l; this.tz[q] = dz / l; }
    for (let q = 0; q < N; q++) { const a = this.at(q - 2), c = this.at(q + 2); this.k[q] = (this.tx[c] * this.tz[a] - this.tz[c] * this.tx[a]) / (4 * this.ds); }
    const mn = this.w.slice(); for (let q = 0; q < N; q++) { let m2 = 99; for (let e = -5; e <= 5; e++) m2 = Math.min(m2, this.w[this.at(q + e)]); mn[q] = m2; } for (let q = 0; q < N; q++) { let s = 0; for (let e = -3; e <= 3; e++) s += mn[this.at(q + e)]; this.w[q] = s / 7; }
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let q = 0; q < N; q++) { x0 = Math.min(x0, this.x[q]); x1 = Math.max(x1, this.x[q]); z0 = Math.min(z0, this.z[q]); z1 = Math.max(z1, this.z[q]); } this.box = [x0 - 14, x1 + 14, z0 - 14, z1 + 14];
  }
  at(q) { return this.closed ? ((q % this.n) + this.n) % this.n : clamp(q, 0, this.n - 1); }
  // quota lisciata: niente spigoli fra un campione e l'altro
  yAt(q) { const i = Math.floor(q), t = q - i, a = this.y[this.at(i - 1)], b = this.y[this.at(i)], c = this.y[this.at(i + 1)], d = this.y[this.at(i + 2)]; return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a))); }
  closedDelta(a, b) { let d = a - b; const L = this.len; if (d > L / 2) d -= L; else if (d < -L / 2) d += L; return d; }
  // proiezione: indice frazionario, scarto laterale (sinistra positiva)
  locate(x, z, hint, y) {
    let b = -1, bd = 1e12; const N = this.n, test = q => { const i = this.at(q), dx = x - this.x[i], dz = z - this.z[i]; let d = dx * dx + dz * dz; if (y !== undefined) { const e = y - this.y[i]; if (Math.abs(e) > 2.4) d += e * e * 40; } if (d < bd) { bd = d; b = i; } };
    if (hint >= 0) for (let e = -14; e <= 14; e++) test(Math.round(hint) + e); if (hint === undefined || hint < 0 || bd > 900) { for (let q = 0; q < N; q += 3) test(q); const c = b; for (let e = -3; e <= 3; e++) test(c + e); }
    const dx = x - this.x[b], dz = z - this.z[b], f = (dx * this.tx[b] + dz * this.tz[b]) / this.ds, d = dx * this.tz[b] - dz * this.tx[b]; return { i: b, f: clamp(f, -1, 1), d, s: (b + clamp(f, -1, 1)) * this.ds };
  }
  sample(s, d = 0) { let q = s / this.ds; if (this.closed) q = ((q % this.n) + this.n) % this.n; else q = clamp(q, 0, this.n - 1.001); const i = Math.floor(q), t = q - i, j = this.at(i + 1), tx = this.tx[i] + (this.tx[j] - this.tx[i]) * t, tz = this.tz[i] + (this.tz[j] - this.tz[i]) * t; return { x: this.x[i] + (this.x[j] - this.x[i]) * t + tz * d, z: this.z[i] + (this.z[j] - this.z[i]) * t - tx * d, y: this.y[i] + (this.y[j] - this.y[i]) * t, yaw: Math.atan2(tx, tz), w: this.w[i] + (this.w[j] - this.w[i]) * t }; }
}

// curva morbida (Catmull-Rom centripeta) che passa per i punti [x, z, { w }]
export function spline(P, closed, w0) {
  const n = P.length, out = [], g = k => closed ? P[(k % n + n) % n] : k < 0 ? [2 * P[0][0] - P[1][0], 2 * P[0][1] - P[1][1], P[0][2]] : k >= n ? [2 * P[n - 1][0] - P[n - 2][0], 2 * P[n - 1][1] - P[n - 2][1], P[n - 1][2]] : P[k], W = p => p[2]?.w ?? w0, marks = [];
  for (let k = 0; k < (closed ? n : n - 1); k++) {
    const a = g(k - 1), b = g(k), c = g(k + 1), d = g(k + 2), D = (p, q) => Math.max(1e-3, Math.sqrt(Math.hypot(p[0] - q[0], p[1] - q[1]))), t0 = 0, t1 = D(a, b), t2 = t1 + D(b, c), t3 = t2 + D(c, d), S = Math.max(6, Math.ceil(Math.hypot(b[0] - c[0], b[1] - c[1]) / 1.6)); marks.push(out.length);
    for (let q = 0; q < S; q++) { const t = t1 + (t2 - t1) * q / S, r = []; for (const i of [0, 1]) { const A1 = ((t1 - t) * a[i] + (t - t0) * b[i]) / (t1 - t0), A2 = ((t2 - t) * b[i] + (t - t1) * c[i]) / (t2 - t1), A3 = ((t3 - t) * c[i] + (t - t2) * d[i]) / (t3 - t2), B1 = ((t2 - t) * A1 + (t - t0) * A2) / (t2 - t0), B2 = ((t3 - t) * A2 + (t - t1) * A3) / (t3 - t1); r.push(((t2 - t) * B1 + (t - t1) * B2) / (t2 - t1)); } out.push([r[0], r[1], W(b) + (W(c) - W(b)) * q / S]); }
  }
  if (!closed) out.push([P[n - 1][0], P[n - 1][1], W(P[n - 1])]); return { pts: out, marks };
}
