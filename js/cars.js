// Modelli delle auto generati da profili laterali estrusi, più shader della carrozzeria bagnata.

import * as THREE from 'three';
import { mat } from './shaders.js';
import { Bag } from './bag.js';
import { hex } from './config.js';

const K = { body: 0, head: 1, tail: 2, neon: 3, blinkL: 4, blinkR: 5, sign: 6, rev: 7, glass: 8 };
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

class CarBag extends Bag {
  // paint: 1 = prende il colore dell'auto; gloss 0..1
  mk(kind, paint = 0, gloss = 0.5) { this.kind = [kind, paint * 255, Math.round(gloss * 255), 0]; return this; }
  // profilo chiuso [[z,y],...] estruso in larghezza, deformabile
  loft(prof, hw, def, hexCol, cols = 8, skip = () => false) {
    const n = prof.length, c = this.col(hexCol), P = [];
    for (let i = 0; i < n; i++) { P.push([]); for (let j = 0; j <= cols; j++) { const u = j / cols * 2 - 1, v = new THREE.Vector3(Math.sign(u) * Math.pow(Math.abs(u), 0.8) * hw, prof[i][1], prof[i][0]); def(v, u); P[i].push(v); } }
    let cz = 0, cy = 0; for (const [z, y] of prof) { cz += z / n; cy += y / n; }
    let area = 0; for (let i = 0; i < n; i++) { const a = prof[i], b = prof[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
    const sg = area > 0 ? 1 : -1, F = [], e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
    for (let i = 0; i < n; i++) { F.push([]); const q = (i + 1) % n; for (let j = 0; j < cols; j++) { e1.subVectors(P[q][j], P[i][j]); e2.subVectors(P[i][j + 1], P[i][j]); F[i].push(new THREE.Vector3().crossVectors(e2, e1).multiplyScalar(sg).normalize()); } }
    // verso l'esterno: confronto con la normale 2D del profilo
    { const i = 0, q = 1, dz = prof[q][0] - prof[i][0], dy = prof[q][1] - prof[i][1], ny = -dz * sg, nz = dy * sg; const f = F[0][cols >> 1]; if (f.y * ny + f.z * nz < 0) F.forEach(r => r.forEach(v => v.negate())); }
    const vn = (i, j, face) => { const s = new THREE.Vector3(), ref = F[face][Math.min(j, cols - 1)]; for (const a of [i, (i + n - 1) % n]) for (const b of [j - 1, j]) if (b >= 0 && b < cols && F[a][b].dot(ref) > 0.8) s.add(F[a][b]); return s.lengthSq() ? s.normalize() : ref; };
    for (let i = 0; i < n; i++) { const q = (i + 1) % n; if (skip(prof[i], prof[q])) continue; for (let j = 0; j < cols; j++) { const b = this.count; for (const [a, o] of [[i, j], [i, j + 1], [q, j + 1], [q, j]]) { const nn = vn(a, o, i), p = P[a][o]; this.v(p.x, p.y, p.z, nn.x, nn.y, nn.z, c); } this.i.push(b, b + 1, b + 2, b, b + 2, b + 3); } }
    const tri = THREE.ShapeUtils.triangulateShape(prof.map(p => new THREE.Vector2(p[0], p[1])), []);
    for (const [j, s] of [[0, -1], [cols, 1]]) { const b = this.count; for (let i = 0; i < n; i++) { const p = P[i][j], nn = new THREE.Vector3(s, (p.y - 0.55) * 0.35, p.z * 0.05).normalize(); this.v(p.x, p.y, p.z, nn.x, nn.y, nn.z, c); } for (const t of tri) this.i.push(b + t[0], b + t[1], b + t[2]); }
  }
  wheel(x, y, z, r, w, rim, neon) {
    const seg = neon ? 24 : 12; this.mk(K.body, 0, 0.12);
    const ring = (r0, x0, r1, x1, col, e, nx) => { const c = this.col(col, e), b = this.count; for (let k = 0; k <= seg; k++) { const a = k / seg * 6.2832, s = Math.sin(a), q = Math.cos(a), f = nx !== undefined; this.v(x + x0, y + s * r0, z + q * r0, f ? nx : 0, f ? 0 : s, f ? 0 : q, c); this.v(x + x1, y + s * r1, z + q * r1, f ? nx : 0, f ? 0 : s, f ? 0 : q, c); } for (let k = 0; k < seg; k++) { const q = b + k * 2; this.i.push(q, q + 1, q + 3, q, q + 3, q + 2); } };
    ring(r, -w / 2, r, w / 2, 0x101114, 0);
    for (const s of neon ? [-1, 1] : [Math.sign(x)]) { // nel traffico si vede solo la faccia esterna
      this.mk(K.body, 0, 0.12); ring(r, s * w / 2, r * 0.68, s * w / 2, 0x15161a, 0, s);
      this.mk(K.body, 0, 0.9); ring(r * 0.68, s * w / 2, r * 0.6, s * (w / 2 - 0.035), rim, 0, s); ring(r * 0.6, s * (w / 2 - 0.09), 0, s * (w / 2 - 0.07), 0x0b0c0f, 0, s);
      for (let k = 0; k < 5; k++) { const a = k / 5 * 6.2832; this.beam([x + s * (w / 2 - 0.05), y, z], [x + s * (w / 2 - 0.045), y + Math.sin(a) * r * 0.62, z + Math.cos(a) * r * 0.62], 0.055, rim); }
      if (neon) { this.mk(K.neon, 0, 0); ring(r * 0.70, s * (w / 2 + 0.004), r * 0.655, s * (w / 2 + 0.004), 0xffffff, 1, s); }
    }
  }
}

const arch = (pts, zc, yb, yw, ra) => { const a0 = Math.asin((yb - yw) / ra); for (let k = 0; k <= 8; k++) { const a = Math.PI - a0 + (a0 * 2 - Math.PI) * (k / 8); pts.push([zc + Math.cos(a) * ra, yw + Math.sin(a) * ra]); } };

// Coupé cuneiforme del giocatore. Muso verso +Z.
export function playerModel() {
  const b = new CarBag(), HW = 0.97, zr = -1.36, zf = 1.4, yb = 0.2;
  const prof = [[-2.18, yb + 0.12]]; arch(prof, zr, yb, 0.34, 0.44); arch(prof, zf, yb, 0.34, 0.43);
  prof.push([2.14, yb - 0.02], [2.27, 0.3], [2.3, 0.44], [2.22, 0.55], [1.7, 0.67], [1.0, 0.79], [0.1, 0.86], [-1.0, 0.9], [-1.9, 0.95], [-2.2, 0.93], [-2.25, 0.8], [-2.17, 0.5]);
  const def = (v, u) => { const a = Math.abs(u); let w = 1 - 0.13 * ss(1.1, 2.3, v.z) * (0.4 + 0.6 * a) - 0.05 * ss(-1.2, -2.25, v.z); w *= v.y < 0.42 ? 0.965 : v.y > 0.7 ? 0.95 - 0.05 * ss(0.7, 0.95, v.y) : 1; v.x *= w; if (v.y > 0.5) { v.y -= 0.075 * Math.pow(a, 5) * ss(0.5, 0.7, v.y); if (v.z > 0.9) v.y += 0.035 * ss(0.45, 0.8, a) * ss(2.25, 1.6, v.z) * (a < 0.95 ? 1 : 0); } if (v.z > 2) v.z -= 0.16 * a * a; if (v.z < -2) v.z += 0.09 * a * a; };
  b.mk(K.body, 1, 0.95); b.loft(prof, HW, def, 0xffffff, 12);
  b.mk(K.body, 0, 0.2); b.box(0, 0.16, 0, 1.3, 0.42, 3.9, 0x08090b); b.box(0, 0.13, 0.02, 1.72, 0.08, 1.8, 0x0b0c0f);
  // abitacolo
  const gh = [[1.02, 0.76], [0.42, 1.0], [-0.02, 1.155], [-0.42, 1.185], [-0.82, 1.165], [-1.35, 1.04], [-1.86, 0.9], [-1.86, 0.8], [1.02, 0.7]];
  const gd = off => (v, u) => { const t = ss(0.74, 1.18, v.y); v.x *= 0.87 - 0.24 * t; v.y -= 0.05 * Math.pow(Math.abs(u), 4) * t; v.y += off; if (v.z > 0.3) v.z -= 0.12 * u * u; };
  b.mk(K.glass, 0, 1); b.loft(gh, HW, gd(0), 0x05070a, 10);
  b.mk(K.body, 1, 0.95); b.loft([[0.0, 1.155], [-0.42, 1.187], [-0.84, 1.167], [-0.84, 1.13], [-0.42, 1.14], [0.0, 1.12]], HW * 1.004, gd(0.012), 0xffffff, 10);
  const side = (z0, y0, z1, y1, t) => { for (const s of [-1, 1]) { const X = y => s * HW * (0.87 - 0.24 * ss(0.74, 1.18, y)); b.beam([X(y0), y0 - 0.02, z0 - (z0 > 0.3 ? 0.12 : 0)], [X(y1), y1 - 0.03, z1 - (z1 > 0.3 ? 0.12 : 0)], t, 0xffffff); } };
  side(1.0, 0.78, 0.0, 1.155, 0.06); side(-0.82, 1.17, -1.84, 0.92, 0.075); side(0.0, 1.16, -0.82, 1.172, 0.05); side(-0.52, 0.9, -0.62, 1.175, 0.09);
  // lamelle posteriori
  b.mk(K.body, 0, 0.55); for (let k = 0; k < 5; k++) { const t = k / 5, z = -0.98 - t * 0.8, y = 1.135 - t * 0.215; b.box(0, y, z, 1.16 + t * 0.2, 0.022, 0.135, 0x0e0f13); }
  // muso
  b.mk(K.body, 0, 0.5); b.box(0, 0.24, 2.17, 1.5, 0.15, 0.1, 0x07080a); b.box(0, 0.17, 2.1, 1.44, 0.035, 0.22, 0x101216);
  b.mk(K.head, 0, 0); b.box(0, 0.47, 2.2, 1.16, 0.022, 0.05, 0xffffff, 1.6); for (const s of [-1, 1]) { b.box(s * 0.66, 0.425, 2.13, 0.3, 0.075, 0.09, 0xf4faff, 7, s * 0.24); b.box(s * 0.63, 0.29, 2.15, 0.1, 0.05, 0.05, 0xfff0d0, 2.5); }
  b.mk(K.blinkL, 0, 0); b.box(0.84, 0.44, 1.98, 0.09, 0.05, 0.14, 0xff9a1a, 6); b.mk(K.blinkR, 0, 0); b.box(-0.84, 0.44, 1.98, 0.09, 0.05, 0.14, 0xff9a1a, 6);
  b.mk(K.body, 0, 0.7); for (const s of [-1, 1]) for (let k = 0; k < 4; k++) b.box(s * 0.36, 0.79 - k * 0.012, 1.05 + k * 0.1, 0.34, 0.02, 0.045, 0x0a0b0e);
  // coda: fascia luminosa a segmenti
  b.mk(K.body, 0, 0.85); b.box(0, 0.6, -2.19, 1.68, 0.21, 0.07, 0x060608); b.box(0, 0.24, -2.14, 1.6, 0.24, 0.1, 0x0c0d10); for (let k = -3; k <= 3; k++) b.box(k * 0.17, 0.2, -2.19, 0.025, 0.2, 0.16, 0x15161a);
  b.mk(K.tail, 0, 0); for (let r = 0; r < 2; r++) for (let k = 0; k < 14; k++) { const x = (k - 6.5) * 0.114; if (r === 0 && Math.abs(x) < 0.3) continue; b.box(x, 0.635 + r * 0.085, -2.235 + 0.05 * (x / 0.8) ** 2, 0.1, 0.055, 0.03, 0xff1220, 3.4, 0, 'nt'); } b.box(0, 1.075, -1.3, 0.4, 0.018, 0.02, 0xff1220, 2.4);
  b.mk(K.blinkL, 0, 0); b.box(0.835, 0.63, -2.16, 0.07, 0.145, 0.05, 0xff8a14, 5); b.mk(K.blinkR, 0, 0); b.box(-0.835, 0.63, -2.16, 0.07, 0.145, 0.05, 0xff8a14, 5); b.mk(K.rev, 0, 0); for (const s of [-1, 1]) b.box(s * 0.22, 0.645, -2.232, 0.11, 0.05, 0.03, 0xffffff, 3);
  b.mk(K.sign, 0, 0); b.box(0, 0.45, -2.205, 0.44, 0.13, 0.02, 0xe9ecdf, 0.35, 0, 'n');
  b.mk(K.body, 0, 0.9); for (const s of [-1, 1]) for (const o of [0.42, 0.56]) { b.beam([s * o, 0.29, -2.1], [s * o, 0.3, -2.29], 0.085, 0x8a8e94); }
  // alettone
  b.mk(K.body, 1, 0.9); b.box(0, 1.12, -2.04, 1.74, 0.035, 0.3, 0xffffff); for (const s of [-1, 1]) { b.box(s * 0.62, 0.92, -2.02, 0.045, 0.2, 0.2, 0xffffff); b.box(s * 0.88, 1.06, -2.04, 0.03, 0.14, 0.34, 0xffffff); }
  b.mk(K.tail, 0, 0); b.box(0, 1.128, -2.196, 1.3, 0.016, 0.012, 0xff1220, 2.2, 0, 'n');
  // fianchi
  b.mk(K.neon, 0, 0); for (const s of [-1, 1]) { b.box(s * 0.925, 0.235, 0.03, 0.018, 0.022, 1.74, 0xffffff, 1); b.box(s * 0.958, 0.56, -0.05, 0.008, 0.012, 1.7, 0xffffff, 0.35); }
  b.mk(K.body, 0, 0.6); for (const s of [-1, 1]) { b.beam([s * 0.93, 0.8, 0.52], [s * 0.93, 0.27, 0.6], 0.014, 0x050506); b.beam([s * 0.935, 0.84, -0.62], [s * 0.935, 0.27, -0.7], 0.014, 0x050506); b.box(s * 0.925, 0.6, -0.86, 0.03, 0.17, 0.3, 0x07080a); }
  b.mk(K.body, 1, 0.9); for (const s of [-1, 1]) { b.box(s * 0.98, 0.86, 0.66, 0.2, 0.1, 0.13, 0xffffff); }
  const w = new CarBag(); w.wheel(0, 0, 0, 0.345, 0.27, 0x9aa0a8, true);
  return { body: b.geometry(), wheel: w.geometry(), wheels: [[0.8, 0.345, zf], [-0.8, 0.345, zf], [0.81, 0.345, zr], [-0.81, 0.345, zr]], half: [0.98, 2.26] };
}

function lamps(b, W, zf, zr, yh, yt, o = {}) {
  const X = W / 2; b.mk(K.head, 0, 0); for (const s of [-1, 1]) b.box(s * (X - 0.24), yh, zf, o.hw || 0.3, o.hh || 0.13, 0.05, 0xfff6e4, 7);
  b.mk(K.tail, 0, 0); for (const s of [-1, 1]) b.box(s * (X - 0.2), yt, zr, o.tw || 0.28, o.th || 0.14, 0.05, 0xff1a14, 2.6); if (o.bar) b.box(0, yt + 0.05, zr, W - 0.7, 0.035, 0.05, 0xff1a14, 2.2);
  b.mk(K.blinkL, 0, 0); b.box(X - 0.05, yh, zf - 0.08, 0.1, 0.1, 0.14, 0xff9a1a, 6); b.box(X - 0.05, yt, zr + 0.06, 0.1, 0.12, 0.12, 0xff8a14, 5); b.mk(K.blinkR, 0, 0); b.box(-X + 0.05, yh, zf - 0.08, 0.1, 0.1, 0.14, 0xff9a1a, 6); b.box(-X + 0.05, yt, zr + 0.06, 0.1, 0.12, 0.12, 0xff8a14, 5);
  b.mk(K.sign, 0, 0); b.box(0, yt - 0.28, zr - 0.01, 0.36, 0.13, 0.03, 0xe9ecdf, 0.3, 0, 'n');
}
const saloon = (L, W, H, o = {}) => {
  const b = new CarBag(), z0 = -L / 2, z1 = L / 2, wr = 0.32, zr = z0 + L * 0.2, zf = z1 - L * 0.185, yb = 0.22, hood = o.hood || H * 0.62, deck = o.deck || H * 0.66;
  const p = [[z0 + 0.06, yb + 0.08]]; arch(p, zr, yb, wr, wr + 0.07); arch(p, zf, yb, wr, wr + 0.07); p.push([z1 - 0.05, yb], [z1, 0.42], [z1 - 0.03, hood - 0.16], [z1 - 0.2, hood - 0.05], [o.cowl || L * 0.2, hood + 0.04], [0, deck], [z0 + 0.15, deck], [z0, deck - 0.14], [z0 + 0.02, 0.5]);
  const def = (v, u) => { const a = Math.abs(u); v.x *= 1 - 0.07 * ss(z1 - 0.8, z1, v.z) - 0.05 * ss(z0 + 0.7, z0, v.z) - (v.y > 0.6 ? 0.04 : 0); if (v.y > 0.6) v.y -= 0.04 * Math.pow(a, 5); if (v.z > z1 - 0.3) v.z -= 0.09 * a * a; };
  b.mk(K.body, 1, 0.85); b.loft(p, W / 2, def, 0xffffff, 6);
  const c0 = o.cowl || L * 0.2, r0 = c0 - (o.rake || 0.62), r1 = o.r1 ?? z0 + L * 0.28, e = o.end ?? z0 + L * 0.12;
  const g = [[c0, hood], [r0, H - 0.05], [(r0 + r1) / 2, H], [r1, H - 0.04], [e, deck - 0.02], [e, deck - 0.1], [c0, hood - 0.08]], gd = k => (v, u) => { const t = ss(hood, H, v.y); v.x *= 0.93 - 0.17 * t; v.y -= 0.04 * Math.pow(Math.abs(u), 4) * t; v.y += k; };
  b.mk(K.glass, 0, 1); b.loft(g, W / 2, gd(0), 0x07090c, 6); b.mk(K.body, 1, 0.85); b.loft([[r0, H - 0.05], [(r0 + r1) / 2, H], [r1, H - 0.04], [r1, H - 0.09], [r0, H - 0.1]], W / 2 * 1.01, gd(0.012), 0xffffff, 6);
  for (const s of [-1, 1]) { const X = y => s * W / 2 * (0.94 - 0.17 * ss(hood, H, y)); b.beam([X(hood), hood, c0], [X(H), H - 0.06, r0], 0.055, 0xffffff); b.beam([X(deck), deck - 0.03, e], [X(H), H - 0.06, r1], 0.075, 0xffffff); const m = (r0 + r1) / 2; b.beam([X(hood), hood, m + 0.05], [X(H), H - 0.03, m], 0.07, 0xffffff); b.box(s * (W / 2 + 0.03), hood + 0.02, c0 - 0.25, 0.18, 0.1, 0.12, 0xffffff); }
  b.mk(K.body, 0, 0.2); b.box(0, 0.17, 0, W * 0.68, 0.4, L * 0.86, 0x08090b); b.mk(K.body, 0, 0.4); b.box(0, 0.24, z1 - 0.02, W * 0.86, 0.16, 0.1, 0x101114); b.box(0, 0.26, z0 + 0.03, W * 0.86, 0.16, 0.1, 0x101114);
  for (const s of [-1, 1]) { b.wheel(s * (W / 2 - 0.12), wr, zf, wr, 0.2, 0x8a8e94); b.wheel(s * (W / 2 - 0.12), wr, zr, wr, 0.2, 0x8a8e94); }
  lamps(b, W, z1 - 0.02, z0 + 0.0, hood - 0.24, deck - 0.27, o.l || {});
  return b;
};

export const TYPES = [];
{
  const add = (name, bag, L, W, H, weight, paints, o = {}) => TYPES.push({ name, geo: bag.geometry(), L, W, H, weight, paints: paints.map(hex), yh: o.yh || 0.6, yt: o.yt || 0.7, ...o });
  { const b = saloon(4.55, 1.72, 1.46, { l: { tw: 0.4 } }); b.mk(K.sign, 0, 0); b.box(0, 1.46, -0.25, 0.62, 0.17, 0.2, 0xffe9a0, 3.2); b.mk(K.body, 0, 0.8); b.box(0.83, 0.62, 0, 0.02, 0.12, 2.6, 0xf4f0e0); b.box(-0.83, 0.62, 0, 0.02, 0.12, 2.6, 0xf4f0e0); b.mk(K.sign, 0, 0); b.box(0.36, 1.02, 0.86, 0.24, 0.08, 0.03, 0xff3010, 4); add('taxi', b, 4.55, 1.72, 1.46, 26, [0x141a52, 0xe2b81c, 0x0c5a34, 0x11131a, 0xd6601a]); }
  add('sedan', saloon(4.7, 1.8, 1.42, { l: { bar: true } }), 4.7, 1.8, 1.42, 24, [0xc8ccd2, 0x1a1c22, 0x5a6470, 0x8a1420, 0x203a6a, 0xeceef0]);
  add('coupe', saloon(4.3, 1.8, 1.24, { hood: 0.76, deck: 0.86, rake: 0.8, r1: -0.55, end: -1.75, l: { bar: true, hh: 0.09, tw: 0.4 } }), 4.3, 1.8, 1.24, 14, [0xd01a2a, 0xe8e8ea, 0xe8b810, 0x3a1a6a, 0x0a7a8a, 0x101014], { yh: 0.52, yt: 0.6 });
  { const b = saloon(3.4, 1.48, 1.84, { hood: 1.0, deck: 1.02, cowl: 1.42, rake: 0.34, r1: -1.52, end: -1.66, l: { tw: 0.16, th: 0.3 } }); add('kei', b, 3.4, 1.48, 1.84, 18, [0xf0f0ea, 0xbfd6dc, 0xe8c6c8, 0xb8c89a, 0x30343c], { yh: 0.76, yt: 0.75 }); }
  { // autocarro decorato
    const b = new CarBag(), W = 2.15; b.mk(K.body, 1, 0.85);
    const def = v => { if (v.z > 3) v.x *= 0.97; if (v.y > 1.6) v.x *= 0.95; }; b.loft([[1.55, 0.5], [3.2, 0.5], [3.28, 1.0], [3.2, 1.35], [2.95, 2.25], [1.55, 2.3]], W / 2, def, 0xffffff, 4);
    b.mk(K.glass, 0, 1); b.box(0, 1.4, 3.08, W * 0.84, 0.72, 0.16, 0x07090c); for (const s of [-1, 1]) b.box(s * W * 0.482, 1.4, 2.45, 0.05, 0.62, 0.95, 0x07090c);
    b.mk(K.body, 0, 0.7); b.box(0, 0.78, -0.95, 2.2, 2.15, 4.7, 0xb9bec4); b.mk(K.body, 0, 0.3); b.box(0, 0.45, -0.6, 1.1, 0.34, 6.2, 0x111216);
    const c = [0xff2d6f, 0x19dfff, 0xffe04a, 0x35ff9e, 0xff7a1f]; b.mk(K.sign, 0, 0); for (const s of [-1, 1]) { for (let k = 0; k < 13; k++) { b.box(s * 1.12, 0.84, 1.25 - k * 0.37, 0.04, 0.09, 0.14, c[k % 5], 4); b.box(s * 1.12, 2.82, 1.25 - k * 0.37, 0.04, 0.06, 0.1, c[(k + 2) % 5], 3.4); } b.box(s * 1.115, 1.5, -0.95, 0.02, 0.05, 4.3, c[0], 1.6); b.box(s * 1.115, 2.3, -0.95, 0.02, 0.05, 4.3, c[1], 1.6); } for (let k = -4; k <= 4; k++) { b.box(k * 0.24, 2.36, 2.7, 0.13, 0.09, 0.1, c[(k + 5) % 5], 5); b.box(k * 0.25, 2.8, -3.32, 0.12, 0.07, 0.04, c[(k + 6) % 5], 3.5); } b.box(0, 2.46, 2.35, 1.3, 0.36, 0.14, 0xffc070, 1.8);
    b.mk(K.body, 0, 0.95); b.box(0, 0.5, 3.24, 2.1, 0.34, 0.14, 0xc8ccd0); b.box(0, 1.1, -3.31, 0.03, 1.7, 0.02, 0x40444a);
    for (const s of [-1, 1]) { b.wheel(s * 0.93, 0.42, 2.35, 0.42, 0.26, 0xb0b4b8); b.wheel(s * 0.9, 0.42, -2.0, 0.42, 0.34, 0xb0b4b8); } lamps(b, 2.1, 3.3, -3.33, 0.62, 0.6, { hw: 0.34, hh: 0.2, tw: 0.4 });
    add('camion', b, 6.6, 2.2, 2.95, 9, [0x1f3a9a, 0xb81e28, 0xf0f0f0, 0x10704a], { yh: 0.72, yt: 0.68 }); }
  { // autobus
    const b = new CarBag(), L = 9.6, W = 2.42; b.mk(K.body, 1, 0.8); b.loft([[-L / 2, 0.4], [L / 2, 0.4], [L / 2 + 0.05, 1.0], [L / 2 - 0.02, 1.15], [-L / 2, 1.15]], W / 2, () => {}, 0xffffff, 4); b.loft([[-L / 2, 2.3], [L / 2 - 0.12, 2.3], [L / 2 - 0.2, 2.86], [L / 2 - 0.5, 2.98], [-L / 2 + 0.2, 2.98], [-L / 2, 2.8]], W / 2, () => {}, 0xffffff, 4);
    b.mk(K.sign, 0, 0); b.box(0, 1.15, 0, W - 0.08, 1.16, L - 0.16, 0xfff0cc, 0.62, 0, 'nsew'); b.mk(K.body, 0, 0.4); for (let k = -5; k <= 5; k++) b.box(0, 1.15, k * 0.88, W - 0.02, 1.16, 0.09, 0x202328, 0, 0, 'ew'); b.box(0, 0.42, 0, W * 0.8, 0.1, L * 0.96, 0x0a0b0d); for (let k = 0; k < 14; k++) b.box((k % 2 ? 1 : -1) * 0.82, 1.2, -3.9 + k * 0.56, 0.42, 0.55 + (k * 7 % 4) * 0.05, 0.4, 0x15131a, 0, 0, 'nsewt');
    b.mk(K.glass, 0, 1); b.box(0, 1.18, L / 2 - 0.02, W - 0.24, 1.06, 0.06, 0x0a0c10); b.mk(K.sign, 0, 0); b.box(0, 2.42, L / 2 - 0.12, 1.7, 0.3, 0.1, 0xff9a2a, 3.6); b.box(0, 2.4, -L / 2, 1.1, 0.28, 0.06, 0xff9a2a, 3); b.box(0, 1.25, -L / 2 - 0.01, 1.9, 0.9, 0.02, 0x9ac8e8, 0.25, 0, 'n');
    for (const s of [-1, 1]) { b.wheel(s * 1.06, 0.46, 2.9, 0.46, 0.28, 0xa0a4a8); b.wheel(s * 1.03, 0.46, -2.7, 0.46, 0.34, 0xa0a4a8); } lamps(b, W, L / 2 + 0.05, -L / 2 - 0.02, 0.66, 0.72, { hw: 0.36, hh: 0.2, tw: 0.24, th: 0.34 });
    add('autobus', b, L, W, 3.0, 5, [0x1f6a4a, 0xe8e2cc, 0x9a1f2a, 0x24428a], { yh: 0.76, yt: 0.86 }); }
}

export function carMaterial() {
  return mat({
    side: THREE.DoubleSide,
    vert: /* glsl */`
      attribute vec4 aCol, aKind; attribute vec4 iPaint, iState; // iState: freno, freccia, luci (2 = retromarcia), accento ; iPaint.w = seme
      attribute vec3 iNeon; varying vec3 vP, vN, vC, vO; varying vec4 vK; varying float vPaint;
      void main(){ vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.); vP = w.xyz; vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal); vO = position + iPaint.w * 17.;
        float k = floor(aKind.x * 255. + .5), e = aCol.a * 8.; vec3 c = pow(aCol.rgb, vec3(2.2)); vPaint = aKind.y; c = mix(c, iPaint.rgb, vPaint);
        float blink = step(.5, fract(uTime * 1.4 + iPaint.w));
        if (k == 1.) e *= min(iState.z, 1.); else if (k == 2.) e *= (.62 + 2.1 * iState.x) * max(min(iState.z, 1.), iState.x);
        else if (k == 3.) { c = iNeon; e *= 4.2 * iState.w; } else if (k == 4.) e *= .02 + blink * step(.5, iState.y) ; else if (k == 5.) e *= .02 + blink * step(iState.y, -.5);
        else if (k == 7.) e *= step(1.5, iState.z); vC = c; vK = vec4(k, aKind.z, e, 0.);
        gl_Position = projectionMatrix * viewMatrix * w; }`,
    frag: /* glsl */`
      varying vec3 vP, vN, vC, vO; varying vec4 vK; varying float vPaint;
      void main(){ vec3 V = normalize(cameraPosition - vP), N = normalize(vN); float d = length(cameraPosition - vP);
        float nr = smoothstep(26., 5., d);
        // gocce e rivoli sulla carrozzeria
        vec2 q = abs(N.y) > .6 ? vO.xz * 2.3 : vec2(vO.z * 2.3, vO.y * 1.1 + uTime * .10); vec4 t = texture2D(uNoise, q), t2 = texture2D(uNoise, q * 3.7);
        vec2 b = (t2.rb - .5) * smoothstep(.45,.75, t.b); N = normalize(N + vec3(b.x, 0., b.y) * .34 * nr); if (dot(N, V) < 0.) N = reflect(N, V);
        float fr = pow(1. - max(dot(V, N), 0.), 4.), g = vK.y; vec3 R = reflect(-V, N);
        vec3 L = lightAt(vP, N); float under = smoothstep(-.9, .2, N.y);
        vec3 col = vC * L * (1.25 - .5 * g) * (.35 + .65 * under);
        col += envAt(vP, R) * mix(.03, mix(.30, 1.15, fr), g) * (vK.x > 7.5 ? 1.25 : 1.) * mix(vec3(1.), .45 + vC, vPaint * .6);
        col += pow(max(R.y, 0.), 40.) * g * (skyTone(1.) * 4. + neonAt(vP, 1.) * .8);
        vec3 bead = neonAt(vP, 1.) * smoothstep(.83,.95, t2.r) * smoothstep(.5,.7,t.b) * nr * .5; col += bead * g;
        col += vC * vK.z; gl_FragColor = vec4(fogIt(col, vP), 1.); }`
  });
}

export function carInstances(geo, material, cap) {
  const g = geo; const m = new THREE.InstancedMesh(g, material, cap); m.frustumCulled = false; m.count = 0;
  g.setAttribute('iPaint', new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4)); g.setAttribute('iState', new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4)); g.setAttribute('iNeon', new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3));
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); g.attributes.iState.setUsage(THREE.DynamicDrawUsage); g.attributes.iPaint.setUsage(THREE.DynamicDrawUsage); g.attributes.iNeon.setUsage(THREE.DynamicDrawUsage);
  return m;
}

// Luci delle auto: chiazze sull'asfalto e bagliori verso chi guarda.
export function carLights(cap) {
  const pool = new THREE.InstancedBufferGeometry(); // 2 quad: anteriore bianco, posteriore rosso
  pool.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 0, 1, -1, 0, 1, -1, 1, 0, 1, 1, 0, 1, 1, 1, -1, 1, 1, -1, 2, 0, 1, 2, 0, 1, 2, 1, -1, 2, 1], 3)); pool.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7, 8, 9, 10, 8, 10, 11]);
  const A = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4), B = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4), C = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
  for (const a of [A, B, C]) a.setUsage(THREE.DynamicDrawUsage); pool.setAttribute('iA', A); pool.setAttribute('iB', B); pool.setAttribute('iC', C); pool.instanceCount = 0;
  // iA: x,y,z,yaw ; iB: mezza lunghezza, mezza larghezza, freno, luci ; iC: neon sotto scocca rgb, intensita
  const pm = mat({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    vert: `attribute vec4 iA, iB, iC; varying vec2 vQ; varying vec3 vC, vP; void main(){ float k = position.y; vQ = vec2(position.x, position.z); vec3 l;
        if (k < .5) { l = vec3(position.x * (1.2 + 3.6 * position.z), 0., iB.x - .2 + position.z * 15.); vC = vec3(1.,.93,.80) * .19 * iB.w; } else if (k < 1.5) { l = vec3(position.x * (1.5 + position.z), 0., -iB.x + .3 - position.z * 4.6); vC = vec3(1.,.05,.03) * (.10 + .42 * iB.z) * max(iB.w, iB.z); }
        else { l = vec3(position.x * (iB.y + 1.5), 0., (position.z - .5) * (iB.x * 2. + 2.8)); vC = iC.rgb * iC.w; }
        float c = cos(iA.w), s = sin(iA.w); vP = iA.xyz + vec3(l.x * c + l.z * s, .022, -l.x * s + l.z * c); vQ.y = k > 1.5 ? position.z * 2. - 1. : position.z; vC *= 1.; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); if (dot(vC, vec3(1.)) < .001) gl_Position = vec4(2.,2.,2.,1.); vQ.x += k > 1.5 ? 10. : k > .5 ? 5. : 0.; }`,
    frag: `varying vec2 vQ; varying vec3 vC, vP; void main(){ vec2 q = vQ; float a; if (q.x > 7.) { q.x -= 10.; vec2 e = abs(q); float d = length(max(e - vec2(.35,.55), 0.) / vec2(.65,.45)); a = pow(max(0., 1. - d), 1.8); } else if (q.x > 2.5) { q.x -= 5.; a = pow(max(0., 1. - abs(q.x)), 1.4) * pow(max(1. - q.y, 0.), 1.8); } else { float tx = (abs(q.x) - .34) * 3.4, two = exp(-tx * tx); a = two * smoothstep(0.,.10,q.y) * pow(max(1. - q.y, 0.), 1.7) * 1.5; }
      float n = texture2D(uNoise, vP.xz * .9).r; float f = exp(-pow(length(vP - cameraPosition) * uFogD, 1.25)); gl_FragColor = vec4(vC * a * (.6 + .6 * n) * f, 1.); }` });
  const pools = new THREE.Mesh(pool, pm); pools.frustumCulled = false; pools.renderOrder = 2; pools.layers.set(1);

  const gl = new THREE.InstancedBufferGeometry(), p = []; const ix = []; for (let k = 0; k < 4; k++) { const b = p.length / 3; for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) p.push(x, y, k); ix.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  const D = new THREE.InstancedBufferAttribute(new Float32Array(cap * 2), 2); D.setUsage(THREE.DynamicDrawUsage);
  gl.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); gl.setIndex(ix); gl.setAttribute('iA', A); gl.setAttribute('iB', B); gl.setAttribute('iD', D); gl.instanceCount = 0;
  const gm = mat({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vert: `attribute vec4 iA, iB; attribute vec2 iD; varying vec2 vQ; varying vec3 vC; void main(){ float k = position.z, fr = step(k, 1.5), sd = mod(k, 2.) * 2. - 1.; vec3 l = vec3(sd * (iB.y - .24), fr > .5 ? iD.x : iD.y, fr > .5 ? iB.x + .05 : -iB.x - .05); float c = cos(iA.w), s = sin(iA.w); vec3 w = iA.xyz + vec3(l.x * c + l.z * s, l.y, -l.x * s + l.z * c); vec3 f = vec3(s, 0., c) * (fr * 2. - 1.); vec3 v = cameraPosition - w; float d = length(v); float fac = max(0., dot(v / d, f)); 
        float I = fr > .5 ? iB.w * pow(fac, 3.) * 1.5 : (.30 + .9 * iB.z) * max(iB.w, iB.z) * pow(fac, 1.5); float sz = (fr > .5 ? .55 + .030 * d : .30 + .014 * d); vec4 q = viewMatrix * vec4(w + v / d * .35, 1.); q.xy += position.xy * sz * vec2(1.25, 1.); vQ = position.xy; vC = (fr > .5 ? vec3(1.,.95,.86) : vec3(1.,.06,.04)) * I * exp(-pow(d * uFogD * .7, 1.2)); gl_Position = projectionMatrix * q; }`,
    frag: `varying vec2 vQ; varying vec3 vC; void main(){ float r = length(vQ), a = max(0., 1. - r); float st = exp(-abs(vQ.y) * 26.) * a * .45; gl_FragColor = vec4(vC * (a * a * a * .55 + pow(a, 14.) * 3. + st), 1.); }` });
  const glare = new THREE.Mesh(gl, gm); glare.frustumCulled = false; glare.renderOrder = 9;
  return { pools, glare, A, B, C, D, set(i, x, y, z, yaw, hl, hw, brake, on, yh, yt, nc, ni) { A.setXYZW(i, x, y, z, yaw); B.setXYZW(i, hl, hw, brake, on); C.setXYZW(i, nc ? nc[0] : 0, nc ? nc[1] : 0, nc ? nc[2] : 0, ni || 0); D.setXY(i, yh, yt); }, commit(n) { pool.instanceCount = gl.instanceCount = n; A.needsUpdate = B.needsUpdate = C.needsUpdate = D.needsUpdate = true; } };
}
