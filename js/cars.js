// Modelli delle auto generati da profili laterali estrusi, più shader della carrozzeria bagnata.

import { LIVERY } from './livery.js';
import * as THREE from 'three';
import { mat } from './shaders.js';
import { Bag } from './bag.js';
import { hex } from './config.js';

const K = { body: 0, head: 1, tail: 2, neon: 3, blinkL: 4, blinkR: 5, sign: 6, rev: 7, glass: 8, blue: 9, red: 10, disc: 11, bus: 12 };
const ss = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

class CarBag extends Bag {
  // paint: 1 = prende il colore dell'auto; gloss 0..1
  mk(kind, paint = 0, gloss = 0.5, eye = 0) {
    this.kind = [kind, paint * 255, Math.round(gloss * 255), Math.round(eye * 100)];
    return this;
  }
  // profilo chiuso [[z,y],...] estruso in larghezza, deformabile
  loft(prof, hw, def, hexCol, cols = 8, skip = () => false) {
    const n = prof.length,
      c = this.col(hexCol),
      P = [];
    for (let i = 0; i < n; i++) {
      P.push([]);
      for (let j = 0; j <= cols; j++) {
        const u = (j / cols) * 2 - 1,
          v = new THREE.Vector3(Math.sign(u) * Math.pow(Math.abs(u), 0.8) * hw, prof[i][1], prof[i][0]);
        def(v, u);
        P[i].push(v);
      }
    }
    let cz = 0,
      cy = 0;
    for (const [z, y] of prof) {
      cz += z / n;
      cy += y / n;
    }
    let area = 0;
    for (let i = 0; i < n; i++) {
      const a = prof[i],
        b = prof[(i + 1) % n];
      area += a[0] * b[1] - b[0] * a[1];
    }
    const sg = area > 0 ? 1 : -1,
      F = [],
      e1 = new THREE.Vector3(),
      e2 = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      F.push([]);
      const q = (i + 1) % n;
      for (let j = 0; j < cols; j++) {
        e1.subVectors(P[q][j], P[i][j]);
        e2.subVectors(P[i][j + 1], P[i][j]);
        F[i].push(new THREE.Vector3().crossVectors(e2, e1).multiplyScalar(sg).normalize());
      }
    }
    // verso l'esterno: confronto con la normale 2D del profilo
    {
      const i = 0,
        q = 1,
        dz = prof[q][0] - prof[i][0],
        dy = prof[q][1] - prof[i][1],
        ny = -dz * sg,
        nz = dy * sg;
      const f = F[0][cols >> 1];
      if (f.y * ny + f.z * nz < 0) F.forEach(r => r.forEach(v => v.negate()));
    }
    const vn = (i, j, face) => {
      const s = new THREE.Vector3(),
        ref = F[face][Math.min(j, cols - 1)];
      for (const a of [i, (i + n - 1) % n]) for (const b of [j - 1, j]) if (b >= 0 && b < cols && F[a][b].dot(ref) > 0.8) s.add(F[a][b]);
      return s.lengthSq() ? s.normalize() : ref;
    };
    for (let i = 0; i < n; i++) {
      const q = (i + 1) % n;
      if (skip(prof[i], prof[q])) continue;
      for (let j = 0; j < cols; j++) {
        const b = this.count;
        for (const [a, o] of [
          [i, j],
          [i, j + 1],
          [q, j + 1],
          [q, j]
        ]) {
          const nn = vn(a, o, i),
            p = P[a][o];
          this.v(p.x, p.y, p.z, nn.x, nn.y, nn.z, c);
        }
        {
          this.tri(b, b + 1, b + 2);
          this.tri(b, b + 2, b + 3);
        }
      }
    }
    const tri = THREE.ShapeUtils.triangulateShape(
      prof.map(p => new THREE.Vector2(p[0], p[1])),
      []
    );
    for (const [j, s] of [
      [0, -1],
      [cols, 1]
    ]) {
      const b = this.count;
      for (let i = 0; i < n; i++) {
        const p = P[i][j],
          nn = new THREE.Vector3(s, (p.y - 0.55) * 0.35, p.z * 0.05).normalize();
        this.v(p.x, p.y, p.z, nn.x, nn.y, nn.z, c);
      }
      for (const t of tri) this.tri(b + t[0], b + t[1], b + t[2]);
    }
  }
  wheel(x, y, z, r, w, rim, neon) {
    const seg = neon ? 24 : 12;
    this.mk(K.body, 0, 0.12);
    const ring = (r0, x0, r1, x1, col, e, nx) => {
      const c = this.col(col, e),
        b = this.count;
      for (let k = 0; k <= seg; k++) {
        const a = (k / seg) * 6.2832,
          s = Math.sin(a),
          q = Math.cos(a),
          f = nx !== undefined;
        this.v(x + x0, y + s * r0, z + q * r0, f ? nx : 0, f ? 0 : s, f ? 0 : q, c);
        this.v(x + x1, y + s * r1, z + q * r1, f ? nx : 0, f ? 0 : s, f ? 0 : q, c);
      }
      for (let k = 0; k < seg; k++) {
        const q = b + k * 2;
        {
          this.tri(q, q + 1, q + 3);
          this.tri(q, q + 3, q + 2);
        }
      }
    };
    ring(r, -w / 2, r, w / 2, 0x101114, 0);
    for (const s of neon ? [-1, 1] : [Math.sign(x)]) {
      // nel traffico si vede solo la faccia esterna
      this.mk(K.body, 0, 0.12);
      ring(r, (s * w) / 2, r * 0.68, (s * w) / 2, 0x15161a, 0, s);
      this.mk(K.body, 0, 0.9);
      ring(r * 0.68, (s * w) / 2, r * 0.6, s * (w / 2 - 0.035), rim, 0, s);
      ring(r * 0.6, s * (w / 2 - 0.09), r * 0.52, s * (w / 2 - 0.088), 0x0b0c0f, 0, s);
      this.mk(neon ? K.disc : K.body, 0, 0.9);
      ring(r * 0.52, s * (w / 2 - 0.085), r * 0.2, s * (w / 2 - 0.085), 0x6a6c70, 0, s);
      this.mk(K.body, 0, 0.6);
      ring(r * 0.2, s * (w / 2 - 0.05), 0, s * (w / 2 - 0.045), 0x1a1c20, 0, s);
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * 6.2832;
        this.beam([x + s * (w / 2 - 0.05), y, z], [x + s * (w / 2 - 0.045), y + Math.sin(a) * r * 0.62, z + Math.cos(a) * r * 0.62], 0.055, rim);
      }
      if (neon) {
        this.mk(K.neon, 0, 0);
        ring(r * 0.7, s * (w / 2 + 0.004), r * 0.655, s * (w / 2 + 0.004), 0xffffff, 1, s);
      }
    }
  }
}

const arch = (pts, zc, yb, yw, ra) => {
  const a0 = Math.asin((yb - yw) / ra);
  for (let k = 0; k <= 8; k++) {
    const a = Math.PI - a0 + (a0 * 2 - Math.PI) * (k / 8);
    pts.push([zc + Math.cos(a) * ra, yw + Math.sin(a) * ra]);
  }
};

// Coupé cuneiforme del giocatore. Muso verso +Z.
export function playerModel() {
  const b = new CarBag(),
    HW = 0.97,
    zr = -1.36,
    zf = 1.4,
    yb = 0.2;
  const prof = [[-2.18, yb + 0.12]];
  arch(prof, zr, yb, 0.34, 0.44);
  arch(prof, zf, yb, 0.34, 0.43);
  prof.push(
    [2.14, yb - 0.02],
    [2.27, 0.3],
    [2.3, 0.44],
    [2.22, 0.55],
    [1.7, 0.67],
    [1.0, 0.79],
    [0.1, 0.86],
    [-1.0, 0.9],
    [-1.9, 0.95],
    [-2.2, 0.93],
    [-2.25, 0.8],
    [-2.17, 0.5]
  );
  const def = (v, u) => {
    const a = Math.abs(u);
    let w = 1 - 0.13 * ss(1.1, 2.3, v.z) * (0.4 + 0.6 * a) - 0.05 * ss(-1.2, -2.25, v.z);
    w *= v.y < 0.42 ? 0.965 : v.y > 0.7 ? 0.95 - 0.05 * ss(0.7, 0.95, v.y) : 1;
    v.x *= w;
    if (v.y > 0.5) {
      v.y -= 0.075 * Math.pow(a, 5) * ss(0.5, 0.7, v.y);
      if (v.z > 0.9) v.y += 0.035 * ss(0.45, 0.8, a) * ss(2.25, 1.6, v.z) * (a < 0.95 ? 1 : 0);
    }
    if (v.z > 2) v.z -= 0.16 * a * a;
    if (v.z < -2) v.z += 0.09 * a * a;
  };
  b.mk(K.body, 1, 0.95);
  b.loft(prof, HW, def, 0xffffff, 12);
  b.mk(K.body, 0, 0.2);
  b.box(0, 0.16, 0, 1.3, 0.42, 3.9, 0x08090b);
  b.box(0, 0.13, 0.02, 1.72, 0.08, 1.8, 0x0b0c0f);
  // abitacolo
  const gh = [
    [1.02, 0.76],
    [0.42, 1.0],
    [-0.02, 1.155],
    [-0.42, 1.185],
    [-0.82, 1.165],
    [-1.35, 1.04],
    [-1.86, 0.9],
    [-1.86, 0.8],
    [1.02, 0.7]
  ];
  const gd = off => (v, u) => {
    const t = ss(0.74, 1.18, v.y);
    v.x *= 0.87 - 0.24 * t;
    v.y -= 0.05 * Math.pow(Math.abs(u), 4) * t;
    v.y += off;
    if (v.z > 0.3) v.z -= 0.12 * u * u;
  };
  b.mk(K.glass, 0, 1, 0.98);
  b.loft(gh, HW, gd(0), 0x05070a, 10);
  b.mk(K.body, 1, 0.95);
  b.loft(
    [
      [0.0, 1.155],
      [-0.42, 1.187],
      [-0.84, 1.167],
      [-0.84, 1.13],
      [-0.42, 1.14],
      [0.0, 1.12]
    ],
    HW * 1.004,
    gd(0.012),
    0xffffff,
    10
  );
  const side = (z0, y0, z1, y1, t) => {
    for (const s of [-1, 1]) {
      const X = y => s * HW * (0.87 - 0.24 * ss(0.74, 1.18, y));
      b.beam([X(y0), y0 - 0.02, z0 - (z0 > 0.3 ? 0.12 : 0)], [X(y1), y1 - 0.03, z1 - (z1 > 0.3 ? 0.12 : 0)], t, 0xffffff);
    }
  };
  side(1.0, 0.78, 0.0, 1.155, 0.06);
  side(-0.82, 1.17, -1.84, 0.92, 0.075);
  side(0.0, 1.16, -0.82, 1.172, 0.05);
  side(-0.52, 0.9, -0.62, 1.175, 0.09);
  // lamelle posteriori
  b.mk(K.body, 0, 0.55);
  for (let k = 0; k < 5; k++) {
    const t = k / 5,
      z = -0.98 - t * 0.8,
      y = 1.135 - t * 0.215;
    b.box(0, y, z, 1.16 + t * 0.2, 0.022, 0.135, 0x0e0f13);
  }
  // muso
  b.mk(K.body, 0, 0.5);
  b.box(0, 0.24, 2.17, 1.5, 0.15, 0.1, 0x07080a);
  b.box(0, 0.17, 2.1, 1.44, 0.035, 0.22, 0x101216);
  b.mk(K.head, 0, 0);
  b.box(0, 0.47, 2.2, 1.16, 0.022, 0.05, 0xffffff, 1.6);
  for (const s of [-1, 1]) {
    b.box(s * 0.66, 0.425, 2.13, 0.3, 0.075, 0.09, 0xf4faff, 7, s * 0.24);
    b.box(s * 0.63, 0.29, 2.15, 0.1, 0.05, 0.05, 0xfff0d0, 2.5);
  }
  b.mk(K.blinkL, 0, 0);
  b.box(0.84, 0.44, 1.98, 0.09, 0.05, 0.14, 0xff9a1a, 6);
  b.mk(K.blinkR, 0, 0);
  b.box(-0.84, 0.44, 1.98, 0.09, 0.05, 0.14, 0xff9a1a, 6);
  b.mk(K.body, 0, 0.7);
  for (const s of [-1, 1]) for (let k = 0; k < 4; k++) b.box(s * 0.36, 0.79 - k * 0.012, 1.05 + k * 0.1, 0.34, 0.02, 0.045, 0x0a0b0e);
  // coda: fascia luminosa a segmenti
  b.mk(K.body, 0, 0.85);
  b.box(0, 0.6, -2.19, 1.68, 0.21, 0.07, 0x060608);
  b.box(0, 0.24, -2.14, 1.6, 0.24, 0.1, 0x0c0d10);
  for (let k = -3; k <= 3; k++) b.box(k * 0.17, 0.2, -2.19, 0.025, 0.2, 0.16, 0x15161a);
  b.mk(K.tail, 0, 0);
  for (let r = 0; r < 2; r++)
    for (let k = 0; k < 14; k++) {
      const x = (k - 6.5) * 0.114;
      if (r === 0 && Math.abs(x) < 0.3) continue;
      b.box(x, 0.635 + r * 0.085, -2.235 + 0.05 * (x / 0.8) ** 2, 0.1, 0.055, 0.03, 0xff1220, 3.4, 0, 'nt');
    }
  b.box(0, 1.075, -1.3, 0.4, 0.018, 0.02, 0xff1220, 2.4);
  b.mk(K.blinkL, 0, 0);
  b.box(0.835, 0.63, -2.16, 0.07, 0.145, 0.05, 0xff8a14, 5);
  b.mk(K.blinkR, 0, 0);
  b.box(-0.835, 0.63, -2.16, 0.07, 0.145, 0.05, 0xff8a14, 5);
  b.mk(K.rev, 0, 0);
  for (const s of [-1, 1]) b.box(s * 0.22, 0.645, -2.232, 0.11, 0.05, 0.03, 0xffffff, 3);
  b.mk(K.sign, 0, 0);
  b.box(0, 0.45, -2.205, 0.44, 0.13, 0.02, 0xe9ecdf, 0.35, 0, 'n');
  b.mk(K.body, 0, 0.9);
  for (const s of [-1, 1])
    for (const o of [0.42, 0.56]) {
      b.beam([s * o, 0.29, -2.1], [s * o, 0.3, -2.29], 0.085, 0x8a8e94);
    }
  // alettone
  b.mk(K.body, 1, 0.9);
  b.box(0, 1.12, -2.04, 1.74, 0.035, 0.3, 0xffffff);
  for (const s of [-1, 1]) {
    b.box(s * 0.62, 0.92, -2.02, 0.045, 0.2, 0.2, 0xffffff);
    b.box(s * 0.88, 1.06, -2.04, 0.03, 0.14, 0.34, 0xffffff);
  }
  b.mk(K.tail, 0, 0);
  b.box(0, 1.128, -2.196, 1.3, 0.016, 0.012, 0xff1220, 2.2, 0, 'n');
  // fianchi
  b.mk(K.neon, 0, 0);
  for (const s of [-1, 1]) {
    b.box(s * 0.925, 0.235, 0.03, 0.018, 0.022, 1.74, 0xffffff, 1);
    b.box(s * 0.958, 0.56, -0.05, 0.008, 0.012, 1.7, 0xffffff, 0.35);
  }
  b.mk(K.body, 0, 0.6);
  for (const s of [-1, 1]) {
    b.beam([s * 0.93, 0.8, 0.52], [s * 0.93, 0.27, 0.6], 0.014, 0x050506);
    b.beam([s * 0.935, 0.84, -0.62], [s * 0.935, 0.27, -0.7], 0.014, 0x050506);
    b.box(s * 0.925, 0.6, -0.86, 0.03, 0.17, 0.3, 0x07080a);
  }
  b.mk(K.body, 1, 0.9);
  for (const s of [-1, 1]) {
    b.box(s * 0.98, 0.86, 0.66, 0.2, 0.1, 0.13, 0xffffff);
  }
  const w = new CarBag();
  w.wheel(0, 0, 0, 0.345, 0.27, 0x9aa0a8, true);
  return {
    body: b.geometry(),
    wheel: w.geometry(),
    wheels: [
      [0.8, 0.345, zf],
      [-0.8, 0.345, zf],
      [0.81, 0.345, zr],
      [-0.81, 0.345, zr]
    ],
    half: [0.98, 2.26]
  };
}

function lamps(b, W, zf, zr, yh, yt, o = {}) {
  const X = W / 2;
  b.mk(K.head, 0, 0);
  for (const s of [-1, 1]) b.box(s * (X - 0.24), yh, zf, o.hw || 0.3, o.hh || 0.13, 0.05, 0xfff6e4, 7);
  b.mk(K.tail, 0, 0);
  for (const s of [-1, 1]) b.box(s * (X - 0.2), yt, zr, o.tw || 0.28, o.th || 0.14, 0.05, 0xff1a14, 2.6);
  if (o.bar) b.box(0, yt + 0.05, zr, W - 0.7, 0.035, 0.05, 0xff1a14, 2.2);
  b.mk(K.blinkL, 0, 0);
  b.box(X - 0.05, yh, zf - 0.08, 0.1, 0.1, 0.14, 0xff9a1a, 6);
  b.box(X - 0.05, yt, zr + 0.06, 0.1, 0.12, 0.12, 0xff8a14, 5);
  b.mk(K.blinkR, 0, 0);
  b.box(-X + 0.05, yh, zf - 0.08, 0.1, 0.1, 0.14, 0xff9a1a, 6);
  b.box(-X + 0.05, yt, zr + 0.06, 0.1, 0.12, 0.12, 0xff8a14, 5);
  b.mk(K.sign, 0, 0);
  b.box(0, yt - 0.28, zr - 0.01, 0.36, 0.13, 0.03, 0xe9ecdf, 0.3, 0, 'n');
}
const saloon = (L, W, H, o = {}) => {
  const b = new CarBag(),
    z0 = -L / 2,
    z1 = L / 2,
    wr = o.wr || 0.32,
    zr = z0 + L * 0.2,
    zf = z1 - L * 0.185,
    yb = 0.22,
    hood = o.hood || H * 0.62,
    deck = o.deck || H * 0.66;
  const p = [[z0 + 0.06, yb + 0.08]];
  arch(p, zr, yb, wr, wr + 0.07);
  arch(p, zf, yb, wr, wr + 0.07);
  p.push(
    [z1 - 0.05, yb],
    [z1, 0.42],
    [z1 - 0.03, hood - 0.16],
    [z1 - 0.2, hood - 0.05],
    [o.cowl || L * 0.2, hood + 0.04],
    [0, deck],
    [z0 + 0.15, deck],
    [z0, deck - 0.14],
    [z0 + 0.02, 0.5]
  );
  const def = (v, u) => {
    const a = Math.abs(u);
    v.x *= 1 - 0.07 * ss(z1 - 0.8, z1, v.z) - 0.05 * ss(z0 + 0.7, z0, v.z) - (v.y > 0.6 ? 0.04 : 0);
    if (v.y > 0.6) v.y -= 0.04 * Math.pow(a, 5);
    if (v.z > z1 - 0.3) v.z -= 0.09 * a * a;
  };
  b.mk(K.body, 1, 0.85);
  b.loft(p, W / 2, def, 0xffffff, 6);
  const c0 = o.cowl || L * 0.2,
    r0 = c0 - (o.rake || 0.62),
    r1 = o.r1 ?? z0 + L * 0.28,
    e = o.end ?? z0 + L * 0.12;
  const g = [
      [c0, hood],
      [r0, H - 0.05],
      [(r0 + r1) / 2, H],
      [r1, H - 0.04],
      [e, deck - 0.02],
      [e, deck - 0.1],
      [c0, hood - 0.08]
    ],
    gd = k => (v, u) => {
      const t = ss(hood, H, v.y);
      v.x *= 0.93 - 0.17 * t;
      v.y -= 0.04 * Math.pow(Math.abs(u), 4) * t;
      v.y += k;
    };
  b.mk(K.glass, 0, 1, H - 0.23);
  b.loft(g, W / 2, gd(0), 0x07090c, 6);
  b.mk(K.body, 1, 0.85);
  b.loft(
    [
      [r0, H - 0.05],
      [(r0 + r1) / 2, H],
      [r1, H - 0.04],
      [r1, H - 0.09],
      [r0, H - 0.1]
    ],
    (W / 2) * 1.01,
    gd(0.012),
    0xffffff,
    6
  );
  for (const s of [-1, 1]) {
    const X = y => ((s * W) / 2) * (0.94 - 0.17 * ss(hood, H, y));
    b.beam([X(hood), hood, c0], [X(H), H - 0.06, r0], 0.055, 0xffffff);
    b.beam([X(deck), deck - 0.03, e], [X(H), H - 0.06, r1], 0.075, 0xffffff);
    const m = (r0 + r1) / 2;
    b.beam([X(hood), hood, m + 0.05], [X(H), H - 0.03, m], 0.07, 0xffffff);
    b.box(s * (W / 2 + 0.03), hood + 0.02, c0 - 0.25, 0.18, 0.1, 0.12, 0xffffff);
  }
  {
    const m = (r0 + r1) / 2,
      X = (W / 2) * 1.004,
      Y = hood - 0.02;
    b.mk(K.body, 0, 0.4);
    for (const s of [-1, 1]) {
      for (const [z, k] of [
        [c0 - 0.36, 0.06],
        [m, 0],
        [Math.max(r1 - 0.05, zr + 0.42), -0.1]
      ])
        b.beam([s * X * 0.985, Y, z], [s * X, 0.3, z + k], 0.013, 0x050506);
      b.box(s * X, 0.27, m - 0.05, 0.012, 0.012, L * 0.42, 0x050506);
      b.mk(K.body, 0, 0.95);
      for (const z of [m + 0.2, r1 + 0.16]) b.box(s * (X + 0.008), Y - 0.12, z, 0.02, 0.03, 0.15, 0x9a9ea4);
      b.mk(K.body, 0, 0.4);
    }
    b.box(0, hood - 0.2, z1 - 0.012, W * 0.5, 0.1, 0.03, 0x08090b);
    for (let k = -3; k <= 3; k++) b.box(k * W * 0.065, hood - 0.2, z1 + 0.004, 0.016, 0.1, 0.012, 0x7a7e84);
  }
  b.mk(K.body, 0, 0.2);
  b.box(0, 0.17, 0, W * 0.68, 0.4, L * 0.86, 0x08090b);
  b.mk(K.body, 0, 0.4);
  b.box(0, 0.24, z1 - 0.02, W * 0.86, 0.16, 0.1, 0x101114);
  b.box(0, 0.26, z0 + 0.03, W * 0.86, 0.16, 0.1, 0x101114);
  if (o.loose)
    b.slots = [
      [W / 2 - 0.1, zf],
      [W / 2 - 0.1, zr]
    ].flatMap(([x, z]) => [
      [x, wr, z],
      [-x, wr, z]
    ]);
  else
    for (const s of [-1, 1]) {
      b.wheel(s * (W / 2 - 0.12), wr, zf, wr, 0.2, 0x8a8e94);
      b.wheel(s * (W / 2 - 0.12), wr, zr, wr, 0.2, 0x8a8e94);
    }
  lamps(b, W, z1 - 0.02, z0 + 0.0, hood - 0.24, deck - 0.27, o.l || {});
  return b;
};

// Autocarro decorato con le sue file di luci
function truck(loose) {
  const b = new CarBag(),
    W = 2.15;
  b.mk(K.body, 1, 0.85);
  const def = v => {
    if (v.z > 3) v.x *= 0.97;
    if (v.y > 1.6) v.x *= 0.95;
  };
  b.loft(
    [
      [1.55, 0.5],
      [3.2, 0.5],
      [3.28, 1.0],
      [3.2, 1.35],
      [2.95, 2.25],
      [1.55, 2.3]
    ],
    W / 2,
    def,
    0xffffff,
    4
  );
  b.mk(K.glass, 0, 1);
  b.box(0, 1.4, 3.08, W * 0.84, 0.72, 0.16, 0x07090c);
  for (const s of [-1, 1]) b.box(s * W * 0.482, 1.4, 2.45, 0.05, 0.62, 0.95, 0x07090c);
  b.mk(K.body, loose ? 1 : 0, 0.7);
  b.box(0, 0.78, -0.95, 2.2, 2.15, 4.7, 0xb9bec4);
  b.mk(K.body, 0, 0.3);
  b.box(0, 0.45, -0.6, 1.1, 0.34, 6.2, 0x111216);
  const c = [0xff2d6f, 0x19dfff, 0xffe04a, 0x35ff9e, 0xff7a1f];
  b.mk(K.sign, 0, 0);
  for (const s of [-1, 1]) {
    for (let k = 0; k < 13; k++) {
      b.box(s * 1.12, 0.84, 1.25 - k * 0.37, 0.04, 0.09, 0.14, c[k % 5], 4);
      b.box(s * 1.12, 2.82, 1.25 - k * 0.37, 0.04, 0.06, 0.1, c[(k + 2) % 5], 3.4);
      if (loose) b.box(s * 1.02, 2.93, 1.25 - k * 0.37, 0.14, 0.05, 0.14, c[(k + 1) % 5], 3.6);
    }
    b.box(s * 1.115, 1.5, -0.95, 0.02, 0.05, 4.3, c[0], 1.6);
    b.box(s * 1.115, 2.3, -0.95, 0.02, 0.05, 4.3, c[1], 1.6);
  }
  for (let k = -4; k <= 4; k++) {
    b.box(k * 0.24, 2.36, 2.7, 0.13, 0.09, 0.1, c[(k + 5) % 5], 5);
    b.box(k * 0.25, 2.8, -3.32, 0.12, 0.07, 0.04, c[(k + 6) % 5], 3.5);
  }
  b.box(0, 2.46, 2.35, 1.3, 0.36, 0.14, 0xffc070, 1.8);
  b.mk(K.body, 0, 0.95);
  b.box(0, 0.5, 3.24, 2.1, 0.34, 0.14, 0xc8ccd0);
  b.box(0, 1.1, -3.31, 0.03, 1.7, 0.02, 0x40444a);
  if (loose)
    b.slots = [
      [0.93, 2.35],
      [0.9, -2.0]
    ].flatMap(([x, z]) => [
      [x, 0.42, z],
      [-x, 0.42, z]
    ]);
  else
    for (const s of [-1, 1]) {
      b.wheel(s * 0.93, 0.42, 2.35, 0.42, 0.26, 0xb0b4b8);
      b.wheel(s * 0.9, 0.42, -2.0, 0.42, 0.34, 0xb0b4b8);
    }
  lamps(b, 2.1, 3.3, -3.33, 0.62, 0.6, { hw: 0.34, hh: 0.2, tw: 0.4 });
  return b;
}
function coach(L, loose) {
  const b = new CarBag(),
    W = 2.42;
  b.mk(K.body, 1, 0.8);
  b.loft(
    [
      [-L / 2, 0.4],
      [L / 2, 0.4],
      [L / 2 + 0.05, 1.0],
      [L / 2 - 0.02, 1.15],
      [-L / 2, 1.15]
    ],
    W / 2,
    () => {},
    0xffffff,
    4
  );
  b.loft(
    [
      [-L / 2, 2.3],
      [L / 2 - 0.12, 2.3],
      [L / 2 - 0.2, 2.86],
      [L / 2 - 0.5, 2.98],
      [-L / 2 + 0.2, 2.98],
      [-L / 2, 2.8]
    ],
    W / 2,
    () => {},
    0xffffff,
    4
  );
  b.mk(K.bus, 0, 0.9);
  b.box(0, 1.15, 0, W - 0.08, 1.16, L - 0.16, 0xfff0cc, 0.62, 0, 'nsew');
  b.mk(K.body, 0, 0.4);
  const n = Math.floor(L / 1.76);
  for (let k = -n; k <= n; k++) b.box(0, 1.15, k * 0.88, W - 0.02, 1.16, 0.09, 0x202328, 0, 0, 'ew');
  b.box(0, 0.42, 0, W * 0.8, 0.1, L * 0.96, 0x0a0b0d);
  for (let k = 0; k < L * 1.4; k++)
    b.box((k % 2 ? 1 : -1) * 0.82, 1.2, -L * 0.41 + k * 0.56, 0.42, 0.55 + ((k * 7) % 4) * 0.05, 0.4, 0x15131a, 0, 0, 'nsewt');
  b.mk(K.glass, 0, 1);
  b.box(0, 1.18, L / 2 - 0.02, W - 0.24, 1.06, 0.06, 0x0a0c10);
  b.mk(K.sign, 0, 0);
  b.box(0, 2.42, L / 2 - 0.12, 1.7, 0.3, 0.1, 0xff9a2a, 3.6);
  b.box(0, 2.4, -L / 2, 1.1, 0.28, 0.06, 0xff9a2a, 3);
  b.mk(K.body, 0, 0.4);
  b.box(0, 1.18, -L / 2 - 0.012, 2.06, 1.04, 0.02, 0x101216, 0, 0, 'n');
  b.mk(K.bus, 0, 0.9);
  b.box(0, 1.25, -L / 2 - 0.03, 1.9, 0.9, 0.02, 0xfff0cc, 0.62, 0, 'n');
  const zf = L * 0.302,
    zr = -L * 0.281;
  if (loose) {
    b.slots = [
      [1.06, zf],
      [1.03, zr]
    ].flatMap(([x, z]) => [
      [x, 0.46, z],
      [-x, 0.46, z]
    ]);
    b.mk(K.body, 0, 0.5);
    b.box(0, 2.98, -L * 0.2, 1.4, 0.2, 1.6, 0xc8ccd0);
    b.box(0, 2.98, L * 0.22, 0.8, 0.12, 0.8, 0x8a8e94);
  } else
    for (const s of [-1, 1]) {
      b.wheel(s * 1.06, 0.46, zf, 0.46, 0.28, 0xa0a4a8);
      b.wheel(s * 1.03, 0.46, zr, 0.46, 0.34, 0xa0a4a8);
    }
  lamps(b, W, L / 2 + 0.05, -L / 2 - 0.02, 0.66, 0.72, { hw: 0.36, hh: 0.2, tw: 0.24, th: 0.34 });
  return b;
}

// Numeri di gara a pixel, da leggere dall'alto
const PIX = ['757', '262', '747', '717', '551', '617', '677', '711', '777', '771'].map(
  (_, d) =>
    [
      [7, 5, 5, 5, 7],
      [2, 6, 2, 2, 7],
      [7, 1, 7, 4, 7],
      [7, 1, 7, 1, 7],
      [5, 5, 7, 1, 1],
      [7, 4, 7, 1, 7],
      [7, 4, 7, 5, 7],
      [7, 1, 1, 1, 1],
      [7, 5, 7, 5, 7],
      [7, 5, 7, 1, 7]
    ][d]
);
function number(b, txt, x, y, z, s, col = 0xffffff, e = 0.5) {
  b.mk(K.sign, 0, 0);
  const n = txt.length,
    w = s * 0.2;
  [...txt].forEach((ch, i) =>
    PIX[+ch].forEach((row, r) => {
      for (let q = 0; q < 3; q++)
        if ((row >> (2 - q)) & 1) b.box(x - ((i - (n - 1) / 2) * 4 + q - 1) * w, y, z - (r - 2) * w, w * 0.96, 0.014, w * 0.96, col, e, 0, 't');
    })
  );
}

// I mezzi guidabili: carrozzeria, ruote staccate e posizione delle luci
const BUILD = {
  kuroi() {
    const m = playerModel();
    return { bagGeo: m.body, slots: m.wheels, r: 0.345, w: 0.27, yh: 0.45, yt: 0.66 };
  },
  taxi() {
    const b = saloon(4.55, 1.76, 1.46, { l: { tw: 0.4 }, loose: 1, wr: 0.34 });
    b.mk(K.sign, 0, 0);
    b.box(0, 1.46, -0.05, 0.62, 0.17, 0.2, 0xffe9a0, 3.2);
    b.mk(K.body, 0, 0.8);
    for (const s of [-1, 1]) b.box(s * 0.85, 0.62, 0, 0.02, 0.12, 2.6, 0xf4f0e0);
    number(b, '36', 0, 1.475, -0.62, 0.52, 0x101014, 0);
    return { b, r: 0.34, w: 0.24, yh: 0.66, yt: 0.7 };
  },
  mame() {
    const b = saloon(3.4, 1.52, 1.8, {
      hood: 1.0,
      deck: 1.02,
      cowl: 1.42,
      rake: 0.34,
      r1: -1.52,
      end: -1.66,
      loose: 1,
      wr: 0.33,
      l: { tw: 0.16, th: 0.3 }
    });
    b.mk(K.body, 0, 0.5);
    for (const x of [-0.5, 0.5]) b.box(x, 1.83, 0, 0.05, 0.05, 1.7, 0x9aa0a8);
    b.box(0, 1.87, 0.1, 1, 0.12, 0.9, 0x3a2a1c);
    number(b, '7', 0, 1.99, 0.1, 0.7);
    return { b, r: 0.33, w: 0.26, yh: 0.76, yt: 0.75 };
  },
  tofu() {
    const b = new CarBag(),
      W = 1.5;
    b.mk(K.body, 1, 0.8);
    b.loft(
      [
        [0.45, 0.42],
        [1.62, 0.36],
        [1.7, 0.7],
        [1.66, 1.0],
        [1.36, 1.72],
        [0.5, 1.76],
        [0.42, 1.0]
      ],
      W / 2,
      v => {
        if (v.y > 1.1) v.x *= 0.93;
      },
      0xffffff,
      5
    );
    b.mk(K.glass, 0, 1);
    b.beam([-0.58, 1.36, 1.545], [0.58, 1.36, 1.545], 0.5, 0x07090c);
    for (const s of [-1, 1]) b.box(s * 0.715, 1.12, 0.98, 0.04, 0.46, 0.72, 0x07090c);
    b.mk(K.body, 1, 0.6);
    b.box(0, 0.62, -0.62, W, 0.1, 2.1, 0xffffff);
    for (const s of [-1, 1]) b.box(s * 0.72, 0.72, -0.62, 0.05, 0.3, 2.1, 0xffffff);
    b.box(0, 0.72, -1.66, W, 0.3, 0.05, 0xffffff);
    b.mk(K.body, 0, 0.2);
    b.box(0, 0.36, -0.1, 0.8, 0.28, 3, 0x0a0b0d);
    for (const [x, z, c] of [
      [-0.36, -0.1, 0xe9e2cc],
      [0.36, -0.1, 0xe9e2cc],
      [-0.36, -0.82, 0xe9e2cc],
      [0.36, -0.82, 0xb8c8d0],
      [0, -1.32, 0x8a5a30]
    ])
      b.box(x, 0.72, z, 0.62, 0.42, 0.6, c);
    b.mk(K.sign, 0, 0);
    b.ball(0.55, 1.42, -1.5, 0.15, 0.2, 0.15, 0xff4a2a, 2.6, 8, 5);
    b.mk(K.body, 0, 0.3);
    b.box(0.55, 0.9, -1.6, 0.04, 0.8, 0.04, 0x3a2a1c);
    number(b, '13', 0, 1.775, 0.92, 0.5, 0x101014, 0);
    lamps(b, W, 1.7, -1.7, 0.66, 0.62, { tw: 0.2 });
    b.slots = [
      [0.64, 1.02],
      [0.64, -1.0]
    ].flatMap(([x, z]) => [
      [x, 0.32, z],
      [-x, 0.32, z]
    ]);
    return { b, r: 0.32, w: 0.22, yh: 0.72, yt: 0.66 };
  },
  kaze() {
    const b = saloon(4.24, 1.74, 1.3, {
      hood: 0.78,
      deck: 0.9,
      cowl: 0.72,
      rake: 0.72,
      r1: -0.72,
      end: -1.5,
      loose: 1,
      wr: 0.33,
      l: { bar: true, hh: 0.1, tw: 0.4 }
    });
    b.mk(K.body, 0, 0.6);
    for (const s of [-1, 1]) b.box(s * 0.865, 0.3, 0, 0.03, 0.2, 2.5, 0x101114);
    b.box(0, 0.86, 1.35, 1.3, 0.02, 1.1, 0x0c0d10);
    b.mk(K.body, 1, 0.8);
    b.box(0, 1.12, -1.92, 1.56, 0.04, 0.32, 0xffffff);
    for (const s of [-1, 1]) b.box(s * 0.6, 0.9, -1.92, 0.05, 0.24, 0.2, 0xffffff);
    number(b, '86', 0, 1.315, -0.28, 0.56, 0x101014, 0);
    return { b, r: 0.33, w: 0.25, yh: 0.55, yt: 0.64 };
  },
  kappa() {
    const b = new CarBag();
    b.mk(K.body, 1, 0.8);
    b.loft(
      [
        [-1.3, 0.42],
        [1.2, 0.36],
        [1.72, 0.5],
        [1.6, 0.66],
        [0.7, 0.84],
        [-0.9, 0.82],
        [-1.35, 0.7]
      ],
      0.55,
      (v, u) => {
        v.x *= 1 - 0.35 * ss(0.4, 1.7, v.z);
      },
      0xffffff,
      6
    );
    b.mk(K.body, 0, 0.3);
    b.box(0, 0.84, -0.12, 0.84, 0.1, 0.9, 0x0a0b0d);
    for (const x of [-0.24, 0.24]) {
      b.box(x, 0.8, -0.35, 0.36, 0.5, 0.16, 0x1a1c22);
    }
    b.box(0, 0.66, -1.35, 0.7, 0.46, 0.55, 0x6a6e74);
    b.mk(K.body, 0, 0.8);
    const C = 0xd8dce0;
    for (const s of [-1, 1]) {
      b.beam([s * 0.5, 0.8, 0.65], [s * 0.42, 1.48, 0.2], 0.065, C);
      b.beam([s * 0.42, 1.48, 0.2], [s * 0.42, 1.5, -0.62], 0.065, C);
      b.beam([s * 0.42, 1.5, -0.62], [s * 0.5, 0.7, -1.4], 0.065, C);
      b.beam([s * 0.3, 0.55, 1.12], [s * 0.86, 0.4, 1.12], 0.07, 0x3a3e44);
      b.beam([s * 0.4, 0.55, -1.0], [s * 0.86, 0.42, -1.0], 0.07, 0x3a3e44);
      b.beam([s * 0.2, 0.9, -1.55], [s * 0.22, 1.25, -1.8], 0.09, 0x9a9ea4);
    }
    for (const z of [0.2, -0.62]) b.beam([-0.42, 1.49, z], [0.42, 1.49, z], 0.065, C);
    b.mk(K.body, 1, 0.8);
    b.box(0, 1.52, -0.21, 0.8, 0.03, 0.78, 0xffffff);
    number(b, '4', 0, 1.555, -0.21, 0.62);
    b.mk(K.head, 0, 0);
    for (let k = -1.5; k <= 1.5; k++) b.box(k * 0.2, 1.52, 0.26, 0.15, 0.12, 0.06, 0xfff6e0, 6);
    lamps(b, 1.0, 1.66, -1.62, 0.56, 0.7, { hw: 0.16, tw: 0.12, th: 0.1 });
    b.slots = [
      [0.86, 1.12, 0.4],
      [0.86, -1.0, 0.44]
    ].flatMap(([x, z, r]) => [
      [x, r, z],
      [-x, r, z]
    ]);
    return { b, r: 0.42, w: 0.34, yh: 0.6, yt: 0.75 };
  },
  yatai() {
    const b = saloon(3.5, 1.56, 1.72, {
      hood: 0.98,
      deck: 1.0,
      cowl: 1.44,
      rake: 0.36,
      r1: -1.56,
      end: -1.7,
      loose: 1,
      wr: 0.33,
      l: { tw: 0.16, th: 0.3 }
    });
    b.mk(K.sign, 0, 0);
    for (const s of [-1, 1]) {
      b.box(s * 0.74, 0.98, -0.45, 0.1, 0.56, 1.7, 0xffd08a, 1.1, 0, 'ew');
      for (let q = 0; q < 5; q++) {
        b.mk(K.body, 0, 0.1);
        b.box(s * 0.82, 1.28, -1.16 + q * 0.355, 0.03, 0.34, 0.31, q % 2 ? 0xc2121f : 0xf4efe2, 0.12);
        b.mk(K.sign, 0, 0);
      }
      b.ball(s * 0.86, 1.36, 0.72, 0.13, 0.17, 0.13, 0xff4a2a, 2.6, 8, 5);
    }
    b.mk(K.body, 0, 0.7);
    b.cyl(0, 1.72, -0.35, 0.34, 0.66, 0.36, 0xc2121f, 0.05, 18, false);
    b.mk(K.sign, 0, 0);
    b.cyl(0, 2.02, -0.35, 0.6, 0.6, 0.02, 0xf0b860, 0.45, 18);
    b.box(0.2, 2.05, -0.2, 0.3, 0.05, 0.24, 0xfff4e0, 0.4, 0.4);
    b.box(0.2, 2.09, -0.2, 0.12, 0.03, 0.12, 0xffa020, 0.8, 0.4);
    b.box(-0.22, 2.05, -0.5, 0.34, 0.04, 0.2, 0xc8705a, 0.25, -0.5);
    b.box(-0.28, 2.05, -0.12, 0.1, 0.22, 0.32, 0x143a22, 0.05);
    for (const o of [0, 0.09]) b.beam([0.55 + o, 2.32, -0.95], [-0.1 + o, 2.06, 0.05], 0.045, 0x8a5a30);
    return { b, r: 0.33, w: 0.25, yh: 0.74, yt: 0.74 };
  },
  oni() {
    const b = saloon(4.8, 1.96, 1.2, {
      hood: 0.84,
      deck: 0.92,
      cowl: 0.35,
      rake: 0.6,
      r1: -1.05,
      end: -1.85,
      loose: 1,
      wr: 0.37,
      l: { bar: true, hh: 0.12, tw: 0.5 }
    });
    b.mk(K.body, 0, 0.6);
    b.box(0, 0.86, 1.2, 0.66, 0.2, 0.7, 0x15161a);
    b.box(0, 1.04, 1.42, 0.5, 0.05, 0.3, 0x9aa0a8);
    for (const x of [-0.24, 0.24]) b.box(x, 0.885, 1.3, 0.2, 0.012, 2.1, 0x101114);
    for (const x of [-0.24, 0.24]) {
      b.box(x, 1.225, -0.6, 0.2, 0.012, 0.9, 0x101114);
      b.box(x, 0.93, -2.05, 0.2, 0.012, 0.5, 0x101114);
    }
    b.mk(K.body, 0, 0.95);
    for (const s of [-1, 1]) for (let k = 0; k < 4; k++) b.beam([s * 0.88, 0.6, 0.95 - k * 0.2], [s * 1.0, 0.42, 0.8 - k * 0.2], 0.09, 0xb8bcc2);
    b.mk(K.body, 1, 0.8);
    b.box(0, 1.02, -2.2, 1.7, 0.05, 0.28, 0xffffff);
    number(b, '9', 0, 1.225, -0.6, 0.62);
    return { b, r: 0.38, w: 0.32, yh: 0.6, yt: 0.66 };
  },
  raijin() {
    const b = truck(true);
    number(b, '51', 0, 2.94, -0.9, 1.3);
    return { b, r: 0.44, w: 0.3, yh: 0.72, yt: 0.68, scale: [0.97, 0.95, 0.83] };
  },
  bus() {
    const b = coach(7.3, true);
    number(b, '88', 0, 3.0, 0.2, 1.3);
    return { b, r: 0.47, w: 0.3, yh: 0.76, yt: 0.86, scale: [0.95, 0.94, 0.96] };
  },
  kage() {
    const b = saloon(4.74, 1.84, 1.38, { l: { bar: true }, loose: 1, wr: 0.35 });
    b.mk(K.body, 0, 0.7);
    for (const s of [-1, 1]) b.box(s * 0.9, 0.42, 0, 0.03, 0.42, 1.9, 0xf2f2ee);
    b.box(0, 1.38, -0.2, 1.24, 0.05, 0.3, 0x101216);
    b.mk(K.red, 0, 0);
    b.box(0.36, 1.43, -0.2, 0.5, 0.13, 0.26, 0xff1a1a, 7);
    b.mk(K.blue, 0, 0);
    b.box(-0.36, 1.43, -0.2, 0.5, 0.13, 0.26, 0x2a5aff, 8);
    b.mk(K.body, 0, 0.5);
    b.box(0, 0.36, 2.42, 1.1, 0.36, 0.08, 0x0e0f12);
    number(b, '09', 0, 1.4, -0.75, 0.5);
    return { b, r: 0.35, w: 0.26, yh: 0.62, yt: 0.7 };
  },
  // bianca sopra e nera sotto, barra lampeggiante a tutta larghezza e paraurti da speronamento
  volante() {
    const b = saloon(4.74, 1.84, 1.42, { l: { bar: true }, loose: 1, wr: 0.35 });
    b.mk(K.body, 0, 0.75);
    for (const s of [-1, 1]) {
      b.box(s * 0.905, 0.3, 0, 0.035, 0.44, 1.86, 0x0b0c10);
      b.box(s * 0.9, 0.5, 1.98, 0.03, 0.2, 0.62, 0x0b0c10);
      b.box(s * 0.9, 0.5, -1.98, 0.03, 0.24, 0.62, 0x0b0c10);
    }
    b.mk(K.sign, 0, 0);
    for (const s of [-1, 1]) b.box(s * 0.926, 0.6, 0, 0.012, 0.05, 1.8, 0x7ff7e0, 2.2, 0, 'ew');
    b.mk(K.body, 0, 0.7);
    b.box(0, 1.41, -0.18, 1.36, 0.06, 0.34, 0x101216);
    b.box(0, 1.47, -0.18, 0.16, 0.13, 0.28, 0x1a1c22);
    b.mk(K.red, 0, 0);
    b.box(0.38, 1.47, -0.18, 0.56, 0.15, 0.28, 0xff1a1a, 8);
    b.mk(K.blue, 0, 0);
    b.box(-0.38, 1.47, -0.18, 0.56, 0.15, 0.28, 0x2a5aff, 9);
    b.mk(K.body, 0, 0.6);
    b.box(0, 0.3, 2.44, 1.3, 0.12, 0.1, 0x15161a);
    for (const x of [-0.42, 0.42]) b.box(x, 0.24, 2.45, 0.1, 0.46, 0.1, 0x15161a);
    b.box(0, 0.62, 2.42, 1.0, 0.07, 0.07, 0x15161a);
    number(b, '110', 0, 0.955, 1.42, 0.52, 0x101014, 0);
    number(b, '110', 0, 1.435, -0.86, 0.5, 0x101014, 0);
    return { b, r: 0.35, w: 0.26, yh: 0.62, yt: 0.7 };
  },
  zero() {
    const b = new CarBag();
    b.mk(K.body, 1, 0.98);
    b.loft(
      [
        [-2.0, 0.42],
        [1.3, 0.3],
        [2.1, 0.4],
        [1.9, 0.52],
        [0.9, 0.7],
        [-0.6, 0.86],
        [-1.7, 0.84],
        [-2.08, 0.66]
      ],
      0.9,
      (v, u) => {
        const a = Math.abs(u);
        v.x *= (1 - 0.62 * ss(0.2, 2.1, v.z)) * (1 - 0.12 * ss(-1.2, -2.1, v.z));
        v.y -= 0.12 * Math.pow(a, 3) * ss(0.4, 0.8, v.y);
      },
      0xffffff,
      12
    );
    b.mk(K.glass, 0, 1);
    b.loft(
      [
        [1.2, 0.6],
        [0.6, 0.86],
        [-0.1, 1.06],
        [-0.8, 1.02],
        [-1.5, 0.84],
        [-1.5, 0.7],
        [1.2, 0.5]
      ],
      0.5,
      (v, u) => {
        v.x *= 1 - 0.45 * ss(0.7, 1.1, v.y) - 0.3 * ss(0.2, 1.2, v.z);
        v.y -= 0.05 * u * u;
      },
      0x05070a,
      8
    );
    b.mk(K.body, 0, 0.7);
    for (const [x, z] of [
      [0.82, 0.95],
      [-0.82, 0.95],
      [0.86, -1.3],
      [-0.86, -1.3]
    ]) {
      b.cyl(x, 0.3, z, 0.36, 0.4, 0.24, 0x15171c, 0, 16);
      b.beam([x * 0.5, 0.52, z], [x, 0.44, z], 0.12, 0x2a2e36);
    }
    b.mk(K.neon, 0, 0);
    for (const [x, z] of [
      [0.82, 0.95],
      [-0.82, 0.95],
      [0.86, -1.3],
      [-0.86, -1.3]
    ]) {
      b.cyl(x, 0.545, z, 0.3, 0.3, 0.012, 0xffffff, 1, 16);
      b.cyl(x, 0.27, z, 0.34, 0.34, 0.03, 0xffffff, 1, 16, false);
    }
    b.box(0, 0.88, -1.15, 0.05, 0.02, 1.3, 0xffffff, 1);
    b.mk(K.body, 1, 0.9);
    for (const s of [-1, 1]) {
      b.beam([s * 0.6, 0.8, -1.6], [s * 0.72, 1.22, -2.0], 0.05, 0xffffff);
    }
    b.box(0, 1.22, -2.0, 1.6, 0.03, 0.26, 0xffffff);
    b.mk(K.tail, 0, 0);
    b.box(0, 0.66, -2.08, 1.3, 0.05, 0.04, 0xff1220, 3.4);
    b.mk(K.head, 0, 0);
    for (const s of [-1, 1]) b.box(s * 0.26, 0.44, 1.98, 0.22, 0.05, 0.06, 0xf4faff, 7);
    number(b, '0', 0.0, 0.905, -1.68, 0.36);
    b.slots = [];
    return { b, r: 0.1, w: 0.1, yh: 0.46, yt: 0.68, hover: 0.16 };
  }
};
const models = new Map();
// ---- elaborazioni: i pezzi si adattano alla sagoma vera di ogni mezzo
function relief(g, hl, hw) {
  // altezza della carrozzeria vista dall'alto, a quadretti di 8 cm
  const c = 0.08,
    W = Math.ceil((hw * 2) / c) + 2,
    L = Math.ceil((hl * 2) / c) + 6,
    H = new Float32Array(W * L),
    P = g.attributes.position.array,
    I = g.index.array;
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 3,
      b = I[t + 1] * 3,
      d = I[t + 2] * 3,
      n = Math.min(40, Math.ceil(Math.max(Math.hypot(P[a] - P[b], P[a + 2] - P[b + 2]), Math.hypot(P[a] - P[d], P[a + 2] - P[d + 2])) / c) + 1);
    for (let i = 0; i <= n; i++)
      for (let j = 0; j <= n - i; j++) {
        const u = i / n,
          v = j / n,
          w = 1 - u - v,
          x = Math.round((P[a] * w + P[b] * u + P[d] * v + hw) / c),
          z = Math.round((P[a + 2] * w + P[b + 2] * u + P[d + 2] * v + hl) / c) + 2;
        if (x < 0 || z < 0 || x >= W || z >= L) continue;
        const y = P[a + 1] * w + P[b + 1] * u + P[d + 1] * v;
        if (y > H[z * W + x]) H[z * W + x] = y;
      }
  }
  return (x, z) => {
    const i = Math.min(W - 1, Math.max(0, Math.round((x + hw) / c))),
      j = Math.min(L - 1, Math.max(0, Math.round((z + hl) / c) + 2));
    return H[j * W + i];
  };
}
function fuse(a, b) {
  const g = new THREE.BufferGeometry();
  for (const k of ['position', 'normal', 'aCol', 'aKind']) {
    const A = a.attributes[k],
      B = b.attributes[k],
      o = new A.array.constructor(A.array.length + B.array.length);
    o.set(A.array);
    o.set(B.array, A.array.length);
    g.setAttribute(k, new THREE.BufferAttribute(o, A.itemSize, A.normalized));
  }
  const n = a.attributes.position.count,
    I = a.index.array,
    J = b.index.array,
    o = new (n + b.attributes.position.count > 65535 ? Uint32Array : Uint16Array)(I.length + J.length);
  o.set(I);
  for (let i = 0; i < J.length; i++) o[I.length + i] = J[i] + n;
  g.setIndex(new THREE.BufferAttribute(o, 1));
  return g;
}
function extras(base, slots, r, S, sig) {
  const [wing, kit, , roof, vinyl, , tail] = [...sig].map(Number),
    b = new CarBag(),
    hl = S.hl,
    hw = S.hw,
    top = relief(base, hl, hw),
    big = hl > 2.6;
  let zt = 0,
    yt = 0;
  for (let z = -hl + 0.3; z < hl - 0.3; z += 0.08) {
    const y = Math.max(top(0, z), top(0.2, z));
    if (y > yt + 0.03) {
      yt = y;
      zt = z;
    }
  }
  {
    let a = zt,
      e = zt;
    while (e < hl && Math.abs(top(0, e) - yt) < 0.07) e += 0.08;
    while (a > -hl && Math.abs(top(0, a) - yt) < 0.07) a -= 0.08;
    zt = (a + e) / 2;
  }
  const yb = Math.max(top(0, -hl + 0.2), top(0, -hl + 0.32)),
    W = hw * 1.8;
  if (wing) {
    const z = -hl + 0.22;
    if (wing === 1) {
      b.mk(K.body, 1, 0.9);
      b.box(0, yb - 0.02, z, W * 0.94, 0.08, 0.2, 0xffffff);
      b.box(0, yb + 0.06, z - 0.07, W * 0.94, 0.05, 0.07, 0x101114);
    } else
      for (let k = 0; k < wing - 1; k++) {
        const y = yb + 0.34 + k * 0.32;
        b.mk(K.body, 0, 0.85);
        if (!k) for (const s of [-1, 1]) b.box(s * W * 0.27, yb - 0.04, z, 0.05, 0.4 + (wing - 2) * 0.32, 0.2, 0x15161a);
        b.mk(K.body, k ? 0 : 1, 0.9);
        b.box(0, y, z - 0.03, W * (1.02 - k * 0.1), 0.045, 0.34 - k * 0.06, k ? 0x17181d : 0xffffff);
        b.mk(K.body, 0, 0.8);
        for (const s of [-1, 1]) b.box(s * W * (0.51 - k * 0.05), y - 0.14, z - 0.03, 0.035, 0.32, 0.44, 0x101114);
        if (wing === 3) {
          b.mk(K.neon, 0, 0);
          b.box(0, y + 0.05, z - 0.19 + k * 0.03, W * (0.98 - k * 0.1), 0.022, 0.022, 0xffffff, 1);
        }
      }
  }
  if (kit) {
    const zs = slots.map(s => s[2]),
      zf = Math.max(...zs, hl * 0.55),
      zr = Math.min(...zs, -hl * 0.55),
      len = zf - zr - r * 2 - 0.1;
    b.mk(K.body, 0, 0.6);
    for (const s of [-1, 1]) b.box(s * (hw + 0.01), 0.13, (zf + zr) / 2, 0.07, 0.17, len, 0x101114);
    b.box(0, 0.11, hl - 0.24, hw * 1.86, 0.05, 0.78, 0x101114);
    b.box(0, 0.15, hl - 0.3, hw * 1.2, 0.16, 0.5, 0x101114);
    b.mk(K.neon, 0, 0);
    for (const s of [-1, 1]) b.box(s * (hw + 0.05), 0.2, (zf + zr) / 2, 0.012, 0.022, len, 0xffffff, 1);
    if (kit > 1) {
      b.mk(K.body, 1, 0.9);
      for (const w of slots) {
        const s = Math.sign(w[0]),
          R0 = r + 0.09;
        let q = null;
        for (let k = 0; k <= 9; k++) {
          const a = -0.12 + (k / 9) * 3.38,
            p = [s * (hw + 0.03), w[1] + Math.sin(a) * R0, w[2] + Math.cos(a) * R0];
          if (q) b.beam(q, p, 0.13, 0xffffff);
          q = p;
        }
        b.mk(K.body, 0, 0.9);
        for (let k = 0; k < 4; k++) {
          const a = 0.5 + k * 0.7;
          b.box(s * (hw + 0.1), w[1] + Math.sin(a) * R0 - 0.015, w[2] + Math.cos(a) * R0, 0.02, 0.035, 0.035, 0xb8bcc2);
        }
        b.mk(K.body, 1, 0.9);
      }
      b.mk(K.body, 0, 0.6);
      b.box(0, 0.26, -hl + 0.12, hw * 1.5, 0.05, 0.44, 0x101114);
      for (let k = -2; k <= 2; k++) b.box(k * hw * 0.32, 0.1, -hl + 0.02, 0.03, 0.18, 0.3, 0x101114);
    }
    if (kit > 2) {
      b.mk(K.body, 1, 0.9);
      b.box(0, 0.12, hl + 0.3, hw * 1.7, 0.06, 0.62, 0xffffff);
      b.mk(K.body, 0, 0.95);
      for (const s of [-1, 1]) {
        b.beam([s * hw * 0.6, 0.18, hl + 0.52], [s * hw * 0.5, 0.52, hl - 0.05], 0.03, 0xc8ccd2);
        b.box(s * hw * 0.84, 0.12, hl + 0.3, 0.05, 0.24, 0.62, 0x101114);
      }
      b.box(0, 0.26, hl + 0.06, 0.62, 0.17, 0.09, 0xb8bcc2);
      b.mk(K.neon, 0, 0);
      b.box(0, 0.19, hl + 0.6, hw * 1.66, 0.02, 0.02, 0xffffff, 1);
    }
  }
  if (roof) {
    const y = yt - 0.01,
      z = zt;
    if (roof === 1) {
      b.mk(K.body, 1, 0.9);
      b.box(0, y, z, 0.42, 0.13, 0.6, 0xffffff);
      b.mk(K.body, 0, 0.2);
      b.box(0, y + 0.02, z + 0.305, 0.34, 0.09, 0.02, 0x050506);
    } else if (roof === 2) {
      const w = Math.min(1.5, hw * 1.35);
      b.mk(K.body, 0, 0.8);
      b.box(0, y, z, w, 0.05, 0.07, 0x15161a);
      for (let k = 0; k < 6; k++) {
        const x = ((k - 2.5) * w) / 6;
        b.mk(K.body, 0, 0.6);
        b.box(x, y + 0.05, z, w / 7, 0.16, 0.12, 0x0c0d10);
        b.mk(K.head, 0, 0);
        b.box(x, y + 0.065, z + 0.065, w / 8.4, 0.13, 0.02, 0xfff2cc, 7);
      }
    } else {
      const w = Math.min(1.5, hw * 1.45);
      b.mk(K.body, 0, 0.5);
      b.box(0, y, z, w * 0.7, 0.07, 0.12, 0x15161a);
      b.box(0, y + 0.06, z, w, 0.36, 0.14, 0x0b0c12);
      b.mk(K.neon, 0, 0);
      for (const e of [0.07, 0.4]) b.box(0, y + e, z, w + 0.02, 0.02, 0.17, 0xffffff, 1);
      b.mk(K.sign, 0, 0);
      for (const f of [1, -1])
        for (let k = 0; k < 3; k++) {
          const x = (k - 1) * w * 0.29,
            c = [0xff2d7a, 0xffe04a, 0x35ff9e][k];
          b.box(x, y + 0.13, z + f * 0.075, w * 0.2, 0.035, 0.01, c, 5);
          b.box(x, y + 0.31, z + f * 0.075, w * 0.2, 0.035, 0.01, c, 5);
          b.box(x - w * 0.05 * (k - 1), y + 0.14, z + f * 0.075, 0.035, 0.19, 0.01, c, 5);
          if (k !== 1) b.box(x, y + 0.22, z + f * 0.075, w * 0.15, 0.03, 0.01, c, 5);
        }
    }
  }
  if (vinyl) {
    const strip = (x, z0, z1, w, col, e, n = 1) => {
      const st = 0.09 * Math.sign(z1 - z0),
        N = Math.floor((z1 - z0) / st);
      for (let k = 0; k < N; k++) {
        const a = z0 + k * st,
          d = a + st,
          f = u => w * (n === 1 ? 1 : 1 - Math.pow(u, 1.4)),
          wa = f(k / N) / 2,
          wd = f((k + 1) / N) / 2,
          xa = typeof x === 'function' ? x(k / N) : x,
          xd = typeof x === 'function' ? x((k + 1) / N) : x,
          ya = top(xa, a) + 0.014,
          yd = top(xd, d) + 0.014;
        if (ya < 0.4 || Math.abs(ya - yd) > 0.075) continue;
        const nz = (ya - yd) / st,
          P = [
            [xa - wa, ya, a],
            [xa + wa, ya, a],
            [xd + wd, yd, d],
            [xd - wd, yd, d]
          ];
        if (st < 0) P.reverse();
        b.quad(P[3], P[2], P[1], P[0], [0, 1, nz], b.col(col, e));
      }
    };
    b.mk(K.sign, 0, 0);
    if (vinyl === 1) for (const s of [-1, 1]) strip(s * hw * 0.24, hl - 0.06, -hl + 0.1, hw * 0.26, 0xf4f0e6, 0.12);
    else if (vinyl === 2) {
      for (const [c, k, e] of [
        [0xff3a10, 1, 0.5],
        [0xff9a1a, 0.72, 0.7],
        [0xffe25a, 0.42, 0.9]
      ])
        for (let i = -3; i <= 3; i++) {
          const L = (big ? 2.6 : 1.7) * (0.6 + (0.4 * ((i * 5 + 21) % 4)) / 3) * k,
            x0 = i * hw * 0.27;
          strip(u => x0 + Math.sin(u * 5 + i * 2) * 0.05, hl - 0.05, hl - 0.05 - L, hw * 0.3 * (0.55 + 0.45 * k), c, e, 2);
        }
      for (const s of [-1, 1])
        for (let i = 0; i < 4; i++) {
          const y = 0.42 + i * 0.09;
          b.mk(K.sign, 0, 0);
          b.beam(
            [s * (hw + 0.012), y, hl * 0.5],
            [s * (hw + 0.012), y + 0.05, hl * 0.5 - 0.6 - ((i * 7) % 3) * 0.25],
            0.035,
            i % 2 ? 0xffb02a : 0xff4a14,
            0.8
          );
        }
    } else {
      b.mk(K.neon, 0, 0);
      for (let i = 0; i < 7; i++) {
        const x0 = (i - 3) * hw * 0.25,
          q = 0.25 + ((i * 3) % 5) * 0.12;
        strip(x0, hl - 0.1, hl * (0.55 - q), 0.028, 0xffffff, 0.75);
        strip(x0 + 0.06 * (i % 2 ? 1 : -1), hl * (0.45 - q), -hl + 0.15 + q, 0.028, 0xffffff, 0.75);
        const z = hl * (0.5 - q),
          y = top(x0, z) + 0.02;
        if (y > 0.4) b.box(x0, y, z, 0.09, 0.012, 0.09, 0xffffff, 1, 0, 't');
      }
      for (const s of [-1, 1]) {
        b.box(s * (hw + 0.012), 0.5, 0, 0.012, 0.02, hl * 1.2, 0xffffff, 0.9);
        b.box(s * (hw + 0.012), 0.42, -hl * 0.1, 0.012, 0.1, 0.02, 0xffffff, 0.9);
      }
    }
  }
  if (tail) {
    const x = hw * 0.5;
    b.mk(K.body, 0, 0.95);
    if (tail < 3)
      for (const s of [-1, 1])
        for (const o of tail === 2 ? [0, 0.17] : [0]) {
          b.beam([s * (x + o), 0.24, -hl + 0.25], [s * (x + o), 0.25, -hl - 0.13], 0.13, tail === 2 ? 0x9a6a3a : 0xb8bcc2);
          b.box(s * (x + o), 0.215, -hl - 0.135, 0.085, 0.085, 0.012, 0x050506);
        }
    else
      for (const s of [-1, 1])
        for (let k = 0; k < 3; k++) {
          const X = s * (hw * 0.35 + k * 0.15),
            h = Math.max(yb, 1) + 0.5 + k * 0.22;
          b.beam([X, 0.26, -hl + 0.2], [X, 0.3, -hl - 0.12], 0.08, 0xc8ccd2);
          b.beam([X, 0.3, -hl - 0.12], [X, h, -hl - 0.36], 0.08, 0xc8ccd2);
          b.beam([X, h, -hl - 0.36], [X, h - 0.02, -hl - 0.52], 0.09, 0x15161a);
        }
  }
  return b.count ? b.geometry() : null;
}
const dressed = new Map();
// modello con i pezzi montati; sig: sette cifre, una per categoria
export function tunedModel(id, S, sig) {
  const s = [...(sig || '0000000')];
  s[5] = '0';
  const key = id + s.join('');
  if (/^\D+0+$/.test(key)) return racerModel(id);
  if (dressed.has(key)) return dressed.get(key);
  const M = racerModel(id),
    x = extras(M.body, M.slots, M.r, S, s.join('')),
    o = { ...M, body: x ? fuse(M.body, x) : M.body.clone() },
    rim = +s[2];
  if (rim && M.slots.length) {
    const w = new CarBag();
    w.wheel(0, 0, 0, M.r, M.w || 0.27, rim === 1 ? 0xe0a21a : rim === 2 ? 0xf4f8fc : 0x15161c, true);
    if (rim > 1)
      for (const e of [-1, 1])
        for (let k = 0; k < (rim === 2 ? 10 : 6); k++) {
          const a = (k / (rim === 2 ? 10 : 6)) * 6.2832 + 0.3,
            X = e * ((M.w || 0.27) / 2 - 0.02);
          w.mk(rim === 2 ? K.body : K.neon, 0, 1);
          w.beam(
            [X, Math.sin(a) * M.r * 0.1, Math.cos(a) * M.r * 0.1],
            [X, Math.sin(a) * M.r * 0.6, Math.cos(a) * M.r * 0.6],
            rim === 2 ? 0.05 : 0.03,
            0xffffff,
            rim === 2 ? 0 : 1
          );
        }
    o.wheel = w.geometry();
  }
  if (dressed.size > 48) dressed.delete(dressed.keys().next().value);
  dressed.set(key, o);
  return o;
}
export function racerModel(id) {
  if (models.has(id)) return models.get(id);
  const m = (BUILD[id] || BUILD.kuroi)(),
    body = m.bagGeo || m.b.geometry(),
    slots = m.slots || m.b.slots;
  if (m.scale) {
    body.scale(...m.scale);
    slots.forEach(s => {
      s[0] *= m.scale[0];
      s[2] *= m.scale[2];
    });
  }
  const w = new CarBag();
  w.wheel(0, 0, 0, m.r, m.w, 0x9aa0a8, true);
  const o = { body, wheel: w.geometry(), slots, r: m.r, w: m.w, yh: m.yh, yt: m.yt, hover: m.hover || 0 };
  models.set(id, o);
  return o;
}

export const TYPES = [];
{
  const add = (name, bag, L, W, H, weight, paints, o = {}) =>
    TYPES.push({ name, geo: bag.geometry(), L, W, H, weight, paints: paints.map(hex), yh: o.yh || 0.6, yt: o.yt || 0.7, ...o });
  {
    const b = saloon(4.55, 1.72, 1.46, { l: { tw: 0.4 } });
    b.mk(K.sign, 0, 0);
    b.box(0, 1.46, -0.25, 0.62, 0.17, 0.2, 0xffe9a0, 3.2);
    b.mk(K.body, 0, 0.8);
    b.box(0.83, 0.62, 0, 0.02, 0.12, 2.6, 0xf4f0e0);
    b.box(-0.83, 0.62, 0, 0.02, 0.12, 2.6, 0xf4f0e0);
    b.mk(K.sign, 0, 0);
    b.box(0.36, 1.02, 0.86, 0.24, 0.08, 0.03, 0xff3010, 4);
    add('taxi', b, 4.55, 1.72, 1.46, 26, [0x141a52, 0xe2b81c, 0x0c5a34, 0x11131a, 0xd6601a]);
  }
  add('sedan', saloon(4.7, 1.8, 1.42, { l: { bar: true } }), 4.7, 1.8, 1.42, 24, [0xc8ccd2, 0x1a1c22, 0x5a6470, 0x8a1420, 0x203a6a, 0xeceef0]);
  add(
    'coupe',
    saloon(4.3, 1.8, 1.24, { hood: 0.76, deck: 0.86, rake: 0.8, r1: -0.55, end: -1.75, l: { bar: true, hh: 0.09, tw: 0.4 } }),
    4.3,
    1.8,
    1.24,
    14,
    [0xd01a2a, 0xe8e8ea, 0xe8b810, 0x3a1a6a, 0x0a7a8a, 0x101014],
    { yh: 0.52, yt: 0.6 }
  );
  {
    const b = saloon(3.4, 1.48, 1.84, { hood: 1.0, deck: 1.02, cowl: 1.42, rake: 0.34, r1: -1.52, end: -1.66, l: { tw: 0.16, th: 0.3 } });
    add('kei', b, 3.4, 1.48, 1.84, 18, [0xf0f0ea, 0xbfd6dc, 0xe8c6c8, 0xb8c89a, 0x30343c], { yh: 0.76, yt: 0.75 });
  }
  {
    const b = truck(false);
    add('camion', b, 6.6, 2.2, 2.95, 9, [0x1f3a9a, 0xb81e28, 0xf0f0f0, 0x10704a], { yh: 0.72, yt: 0.68 });
  }
  {
    const L = 9.6,
      W = 2.42,
      b = coach(L, false);
    add('autobus', b, L, W, 3.0, 5, [0x1f6a4a, 0xe8e2cc, 0x9a1f2a, 0x24428a], { yh: 0.76, yt: 0.86 });
  }
}

// Quello che si specchia sulla carrozzeria: le facciate con vetrine e finestre, i lampioni che scorrono sul tetto, la strada bagnata sotto.
const STREET = /* glsl */ `
  vec3 streetEnv(vec3 p, vec3 r){
    vec2 u = abs(p.xz) * uMapInv; if (max(u.x, u.y) > .47) return envAt(p, r) * .8 + uAmb * .30 * smoothstep(-.1, .5, r.y);
    float l = max(length(r.xz), .06), sl = r.y / l; vec2 d = r.xz / l; vec3 h = p + vec3(d.x, sl, d.y) * 9.5;
    float a = h.x * .93 + h.z * 1.07, w = fwidth(a) + fwidth(h.y);
    vec3 nb = neonAt(h, 1.2), c; float k = floor(a / 4.6), f = abs(fract(a / 4.6) - .5), sh = h11(k + 3.7), fd = smoothstep(.5, 2.6, w);
    float shop = smoothstep(.1, .5, h.y) * smoothstep(3.7, 3.0, h.y), pan = mix(smoothstep(.49, .42, f) * (.25 + 1.5 * sh * sh), .62, fd);
    c = nb * shop * pan * 2.9 * (.35 + 1.5 * mix(smoothstep(.25, .75, textureLod(uNoise, vec2(a * .17, h.y * .21), clamp(log2(w * 40.), 0., 6.)).r), .45, fd));
    vec2 q = vec2(a / 1.15, h.y / 2.1), id = floor(q), fq = fract(q);
    float hh = h21(id + 11.), win = step(.60, hh) * step(3.9, h.y) * smoothstep(.06, .34, fq.x) * smoothstep(.94, .66, fq.x) * smoothstep(.12, .40,
    fq.y) * smoothstep(.96, .70, fq.y); win = mix(win, .13 * step(3.9, h.y), smoothstep(.2, .8, w));
    c += (hh > .84 ? vec3(.55,.75,1.) : vec3(1.,.74,.44)) * win * .34 * smoothstep(46., 14., h.y);
    float sg = step(.80, h11(k * 1.7 + 9.)) * smoothstep(3.8, 4.4, h.y) * smoothstep(10.5, 9., h.y) * smoothstep(.34, .24, f);
    c += nb * sg * 3.4 * (1. - fd * .7);
    float dn = smoothstep(.15, -.35, h.y - .2); c = c * (1. - dn) + neonAt(p + vec3(d.x, 0., d.y) * 4., 2.) * dn * .30;
    if (r.y > .10) { vec2 g = p.xz + r.xz * (8.6 - p.y) / r.y; vec2 e = (fract(g / vec2(13.5)) - .5) * 13.5;
    float s = exp(-dot(e, e) * 1.1) * step(.5, h21(floor(g / 13.5))); c += neonAt(vec3(g.x, 0., g.y), 2.) * s * 5. * smoothstep(.10, .3, r.y); }
    return c + skyTone(r.y) * (1. - dn);
  }
  // gocce ferme: scarto della normale e maschera
  vec3 beads(vec2 p, float n){ vec2 c = floor(p * n), h = h22(c); float z = h21(c + 7.3); vec2 d = fract(p * n) - .5 - (h - .5) * .46;
  float r = .08 + .24 * z * z, m = smoothstep(r, r * .55, length(d)) * step(.42, z); return vec3(d / r * m, m); }`;

export function carMaterial() {
  // iSkin: disegno, finitura, secondo colore (un numero solo)
  return mat({
    side: THREE.DoubleSide,
    vert: /* glsl */ `
      attribute vec4 aCol, aKind; attribute vec4 iPaint, iState; // iState: freno, freccia, luci (2 = retromarcia), accento ; iPaint.w = seme
      attribute vec3 iNeon; attribute vec4 iDmg; attribute vec3 iSkin; flat varying vec2 vS; flat varying vec3 vT; varying float vD;
      varying vec3 vP, vN, vC, vO, vL, vE, vG; varying vec4 vK; varying float vPaint;
      void main(){ vec3 q0 = position, n0 = normal; vD = 0.; vS = iSkin.xy;
      vT = pow(vec3(floor(iSkin.z / 65536.), floor(mod(iSkin.z, 65536.) / 256.), mod(iSkin.z, 256.)) / 255., vec3(2.2));
        if (iDmg.x + iDmg.y + iDmg.z + iDmg.w > .01) { // lamiera ammaccata: un campo continuo, così le facce vicine restano unite
          vec4 zw = vec4(smoothstep(.5, 2.1, q0.z), smoothstep(.5, 2.1, -q0.z), smoothstep(.2, .9, q0.x), smoothstep(.2, .9, -q0.x)) * iDmg;
          float d = min(1., zw.x + zw.y + zw.z + zw.w); vec2 sd = vec2(iPaint.w * 9.1, iPaint.w * 5.3);
          vec4 h = textureLod(uNoise, q0.zy * vec2(.19, .26) + q0.x * .13 + sd, 0.), g = textureLod(uNoise, q0.xz * .31 + q0.y * .21 + sd.yx, 0.);
          float hi = smoothstep(.16, .5, q0.y);
          q0.z -= (zw.x - zw.y) * (.05 + .30 * smoothstep(.3, .75, h.x)) * hi; q0.x -= (zw.z - zw.w) * (.03 + .15 * smoothstep(.3, .75, g.y)) * hi;
          q0.y += (g.z - .52) * .26 * d * hi; n0 = normalize(n0 + (vec3(h.y, g.x, h.w) - .5) * 1.5 * d); vD = d; }
        vec4 w = modelMatrix * instanceMatrix * vec4(q0, 1.); mat3 M = mat3(modelMatrix) * mat3(instanceMatrix); vP = w.xyz; vN = normalize(M * n0);
        vO = position + iPaint.w * 17.; vL = q0; vE = transpose(M) * (cameraPosition - (modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.)).xyz);
        vG = iNeon * iState.w;
        float k = floor(aKind.x * 255. + .5), e = aCol.a * 8.; vec3 c = pow(aCol.rgb, vec3(2.2)); vPaint = aKind.y; c = mix(c, iPaint.rgb, vPaint);
        float blink = step(.5, fract(uTime * 1.4 + iPaint.w));
        if (k == 1.) e *= min(iState.z, 1.) * (iDmg.x > .5 && q0.x * (fract(iPaint.w * 3.) - .5) > 0. || iDmg.x > .85 ? .03 : 1.);
        else if (k == 2.) e *= (.62 + 2.1 * iState.x) * max(min(iState.z, 1.), iState.x);
        else if (k == 3.) { c = iNeon; e *= 4.2 * iState.w; } else if (k == 4.) e *= .02 + blink * step(.5, iState.y) ;
        else if (k == 5.) e *= .02 + blink * step(iState.y, -.5);
        else if (k == 7.) e *= step(1.5, iState.z); else if (k == 9.) e *= step(.5, fract(uTime * 2.3)); else if (k == 10.) e *= step(fract(uTime * 2.3), .5);
        else if (k == 11. || k == 12.) e = 0.; vC = c; vK = vec4(k, aKind.z, e, k == 11. ? iState.x : aKind.w * 2.55);
        gl_Position = projectionMatrix * viewMatrix * w; }`,
    frag: /* glsl */ `
      varying vec3 vP, vN, vC, vO, vL, vE, vG; varying vec4 vK; varying float vPaint, vD; flat varying vec2 vS; flat varying vec3 vT;
      ${STREET}${LIVERY}
      float rbox(vec2 p, vec2 c, vec2 h, float r){ vec2 q = abs(p - c) - h + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
      // dietro i vetri: sedili, chi guida, il cruscotto acceso
      vec3 cabin(float eye){ vec3 rd = normalize(vL - vE), c = vec3(.004,.005,.007), amb = neonAt(vP, 3.) * .10 + skyTone(.3) * .5;
      float up = eye - .98; vec4 T = vec4(-.62, -.22, .42, .56);
        for (int i = 0; i < 4; i++) { int j = rd.z > 0. ? 3 - i : i; float z = T[j], t = (z - vL.z) / rd.z; if (t < 0.) continue;
        vec3 q = vL + rd * t; q.y -= up; if (abs(q.x) > .78 || q.y > 1.12 || q.y < .3) continue; float ax = abs(q.x);
          if (j == 0) { float s = min(rbox(vec2(ax, q.y), vec2(.36,.62), vec2(.22,.25), .09), rbox(vec2(ax, q.y), vec2(.36,.985), vec2(.125,.075),
          .05)); c = mix(c, vec3(.05,.045,.05) * (amb * 5. + .02), smoothstep(.012, -.012, s)); }
          else if (j == 1) { float s = min(length((vec2(q.x + .36, q.y) - vec2(0., .985)) * vec2(1.12, 1.)) - .105, rbox(vec2(q.x + .36, q.y),
          vec2(0., .70), vec2(.205, .19), .12)); float m = smoothstep(.012, -.012, s);
          c = mix(c, vec3(.030,.026,.030) * (amb * 5. + .04) + vec3(.010,.050,.055) * smoothstep(1.08, .72, q.y) * step(rd.z, 0.), m); }
          else if (j == 2) { float w = abs(length((vec2(q.x + .36, q.y) - vec2(0., .72))) - .155) - .012; c = mix(c, vec3(.012), smoothstep(.010, -.004, w)); }
          else { float dsh = smoothstep(.80, .77, q.y); c = mix(c, vec3(.010,.011,.013), dsh);
          c += vec3(.10,.95,.85) * smoothstep(.012, -.004, rbox(q.xy, vec2(-.36, .745), vec2(.13, .022), .02)) * 1.1 + vec3(1.,.45,.10)
          * smoothstep(.010, -.004, rbox(q.xy, vec2(.0, .70), vec2(.07, .03), .01)) * .8; } }
        return c; }
      // autobus: luci al neon, sedili e gente che torna a casa
      vec3 saloon(){ vec3 rd = normalize(vL - vE), W = vec3(1.02,.90,.70) * .74; rd = sign(rd) * max(abs(rd), 1e-4);
      vec2 t = vec2((rd.x > 0. ? 1.12 : -1.12) - vL.x, (rd.y > 0. ? 2.27 : .62) - vL.y) / rd.xy; float m = min(t.x, t.y); vec3 q = vL + rd * m, c;
        if (m == t.y) c = rd.y > 0. ? W * (.50 + 2.4 * smoothstep(.17, .11, abs(abs(q.x) - .46)) * step(.12, fract(q.z * .55))) : W * .12; else {
        float f = abs(fract(q.z / .88) - .5), win = step(f, .43) * step(1.2, q.y) * step(q.y, 2.0);
        c = mix(W * (.42 + .2 * step(2.0, q.y)), vec3(.018,.024,.040) + neonAt(vP, 3.) * .10, win);
        if (q.y > 2.02) c = mix(c, vec3(.9,.35,.25) * step(.45, h21(vec2(floor(q.z / .7), 3.))) + vec3(.15,.4,.7) * .5, .6
        * step(abs(fract(q.z / .7) - .5), .46)); }
        for (int i = 0; i < 2; i++) { float x = (i == 0 ? sign(rd.x) : -sign(rd.x)) * .66, tt = (x - vL.x) / rd.x; if (tt < 0. || tt > m) continue;
        vec3 p = vL + rd * tt; float r = floor(p.z / .86), f = p.z / .86 - r - .5; vec2 h = h22(vec2(r + 40., x > 0. ? 5. : 9.) + floor(vO.x / 17.));
        float z = f * .86;
          float body = min(length(vec2(z - .06, (p.y - 1.86 + h.y * .08) * .86)) - .105, rbox(vec2(z, p.y), vec2(.04, 1.42), vec2(.17, .32), .13));
          if (h.x > .42) c = mix(c, vec3(.03,.028,.04) + W * .10 * vec3(h.y, .5, 1. - h.y), smoothstep(.012, -.012, body));
          c = mix(c, W * vec3(.10,.16,.34), smoothstep(.012, -.012, rbox(vec2(z, p.y), vec2(-.24, 1.18), vec2(.075, .46), .05))); }
        return c; }
      void main(){ vec3 V = normalize(cameraPosition - vP), N0 = normalize(vN); if (dot(N0, V) < 0.) N0 = N0 - 2. * dot(N0, V) * V; vec3 N = N0;
      float d = length(cameraPosition - vP), g = vK.y, nr = smoothstep(17., 4., d) * step(.3, g), top = smoothstep(.5, .8, abs(N0.y)), dm = 0.;
        if (nr > .01) { // gocce che stanno ferme sul tetto e rivoli che scendono sui fianchi
          vec2 q = top > .5 ? vO.xz : vec2(vO.z, vO.y);
          float px = fwidth(q.x) + fwidth(q.y), ka = smoothstep(.013, .004, px), kb = smoothstep(.030, .010, px);
          vec3 a = beads(q, 34.) * ka, b = beads(q + 3.1, 15.) * kb; vec2 o = a.xy * .8 + b.xy; dm = max(a.z * .8, b.z);
          if (top < .5) { float cx = vO.z * 11., ci = floor(cx), hc = h11(ci + 2.3);
          float yy = fract(vO.y * .55 + uTime * (.05 + .16 * hc) + hc * 7.), wx = fract(cx) - .5 + .16 * sin(vO.y * 21. + hc * 30.),
          tr = smoothstep(.13, .03, abs(wx)) * step(.55, hc) * smoothstep(0., .10, yy) * smoothstep(.75, .10, yy); o += vec2(wx * 7. * tr, 0.);
          dm = max(dm, tr * .8); }
          N = normalize(N0 + (top > .5 ? vec3(o.x, 0., o.y) : vec3(N0.z * o.x, o.y, -N0.x * o.x)) * .55 * nr); dm *= nr; }
        float nv = max(dot(V, N), 0.), F = .045 + .955 * pow(1. - nv, 5.); vec3 R = reflect(-V, N), R0 = reflect(-V, N0), base = vC;
        float fin = vPaint > .5 ? floor(vS.y + .5) : 0.; if (vPaint > .5 && vS.x > .5 && d < 120.) { vec4 k = skin(vL, floor(vS.x + .5), top);
        base = mix(base, vT, k.x); base = mix(base, vec3(.012,.012,.015), k.y); base = mix(base, vec3(.95,.52,.10), k.z); }
        if (vD > .02) { float s = texture2D(uNoise, vO.zy * 1.1 + vO.x * .7).b, r = texture2D(uNoise, vec2(vO.z * .35, vO.y * 5.) + vO.x).r,
        m = smoothstep(.74 - .30 * vD, .80 - .24 * vD, s) * step(.01, vPaint) * min(1., vD * 2.); base = mix(base, vec3(.12,.125,.13), m * .5);
        base = mix(base, vec3(.02), smoothstep(.66 - .22 * vD, .74 - .20 * vD, texture2D(uNoise, vO.xz * .8 + vO.y).g) * vD * .7 * step(.01,
        vPaint)); base += vec3(.30) * smoothstep(.66, .72, r) * min(1., vD * 1.4) * vPaint; g *= 1. - .5 * vD; }
        vec3 L = lightAt(vP, N0); L /= 1. + .55 * max(L.r, max(L.g, L.b)); float under = smoothstep(-.9, .2, N0.y);
        vec3 env = d < 70. ? streetEnv(vP, R) : envAt(vP, R), col;
        if (vK.x > 7.5 && vK.x < 8.5) { // vetro
          col = vK.w > .2 && d < 32. ? cabin(vK.w) : vec3(.006,.008,.010); col = col * (1. - F) + env * (F * 1.15 + .035) + neonAt(vP, 1.) * dm * .10; }
        else if (vK.x > 11.5) col = (d < 45. ? mix(saloon(), vec3(1.,.87,.60) * .42, smoothstep(26., 45., d)) : vec3(1.,.87,.60) * .42) * (1. - F)
        + env * (F * .9 + .03);
        else if (vPaint > .5) { // smalto: colore, scaglie metalliche, trasparente lucido sopra
          float fl = h21(floor(vO.xz * 260.) + floor(vO.y * 260.)) * smoothstep(7., 2., d), e2 = pow(1. - nv, 2.);
          if (fin == 2.) fl = (fl - .5) * 2.4 + .5;
          if (fin == 3.) base *= .55 + .9 * (.5 + .5 * cos(6.28 * (nv * .85 + vec3(.0, .33, .67)) + vO.z * .4)); if (fin == 6.) {
          vec2 w = vO.zy * 46. + vO.x * 46.; float tw = mod(floor(w.x) + floor(w.y), 2.);
          base = mix(vec3(.012,.013,.016), base * .30, .35 + .35 * tw * smoothstep(9., 3., d)); }
          vec3 soft = neonAt(vP + R0 * 7., 2.6) * exp(-abs(R0.y - .1) * 1.3) * 1.25 + skyTone(R0.y) * 1.4 + uAmb * .5;
          col = base * L * .44 * (.35 + .65 * under) + soft * (base * 1.25 + .012) * (.55 + .45 * e2) * (1. + (fl - .5) * .7) * g + env * (F * 1.25
          + .10) * g; if (fin == 1.) col = base * L * .62 * (.35 + .65 * under) + soft * (base * .75 + .008) + env * F * .22;
          else if (fin == 2.) col += soft * base * (.35 + .5 * fl) * g; else if (fin == 3.) col += soft * base * .6 * g + env * F * .5;
          else if (fin == 4. || fin == 5.) { vec3 tn = fin == 5. ? vec3(1., .66, .22) : mix(vec3(.92,.96,1.), clamp(base * 2.2 + .15, 0., 1.), .55);
          col = env * tn * (1.05 + F) * g + tn * soft * .55 + base * L * .06; } }
        else col = base * L * (1.2 - .5 * g) * (.35 + .65 * under) + env * mix(.03, .16 + F, g) * g * (vK.x < .5 && g > .85 ? base * 2.2 + .25 : vec3(1.));
        col += neonAt(vP, 1.) * dm * smoothstep(.2, .9, 1. - abs(dot(N, N0))) * .5 * g;
        col += vG * (base * .85 + .05) * smoothstep(.62, .14, vL.y) * smoothstep(.75, .1, abs(N0.y - .1)) * .34 * step(vK.x, .5);
        if (vK.x > 10.5) { float h = vK.w; col += vec3(1.,.16,.02) * h * h * (1.6 + 2.6 * h) * (.7 + .3 * sin(length(vL.zy) * 260.)); }
        col += vC * vK.z; gl_FragColor = vec4(fogIt(col, vP), 1.); }`
  });
}

export function carInstances(geo, material, cap) {
  const g = geo;
  const m = new THREE.InstancedMesh(g, material, cap);
  m.frustumCulled = false;
  m.count = 0;
  g.setAttribute('iPaint', new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4));
  g.setAttribute('iState', new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4));
  g.setAttribute('iNeon', new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3));
  g.setAttribute('iDmg', new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('iSkin', new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3).setUsage(THREE.DynamicDrawUsage));
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  g.attributes.iState.setUsage(THREE.DynamicDrawUsage);
  g.attributes.iPaint.setUsage(THREE.DynamicDrawUsage);
  g.attributes.iNeon.setUsage(THREE.DynamicDrawUsage);
  return m;
}

// Luci delle auto: chiazze sull'asfalto e bagliori verso chi guarda.
export function carLights(cap) {
  const pool = new THREE.InstancedBufferGeometry(); // 2 quad: anteriore bianco, posteriore rosso
  pool.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(
      [-1, 0, 0, 1, 0, 0, 1, 0, 1, -1, 0, 1, -1, 1, 0, 1, 1, 0, 1, 1, 1, -1, 1, 1, -1, 2, 0, 1, 2, 0, 1, 2, 1, -1, 2, 1],
      3
    )
  );
  pool.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7, 8, 9, 10, 8, 10, 11]);
  const A = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4),
    B = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4),
    C = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
  for (const a of [A, B, C]) a.setUsage(THREE.DynamicDrawUsage);
  pool.setAttribute('iA', A);
  pool.setAttribute('iB', B);
  pool.setAttribute('iC', C);
  pool.instanceCount = 0;
  // iA: x,y,z,yaw ; iB: mezza lunghezza, mezza larghezza, freno, luci ; iC: neon sotto scocca rgb, intensita
  const pm = mat({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -30,
    vert: `attribute vec4 iA, iB, iC, iD; varying vec2 vQ; varying vec3 vC, vP; void main(){ float k = position.y; vQ = vec2(position.x, position.z); vec3 l;
        if (k < .5) { l = vec3(position.x * (1.2 + 3.6 * position.z), 0., iB.x - .2 + position.z * 15.); vC = vec3(1.,.93,.80) * .19 * iB.w; }
        else if (k < 1.5) { l = vec3(position.x * (1.5 + position.z), 0., -iB.x + .3 - position.z * 4.6);
        vC = vec3(1.,.05,.03) * (.10 + .42 * iB.z) * max(iB.w, iB.z); }
        else { l = vec3(position.x * (iB.y + 1.5), 0., (position.z - .5) * (iB.x * 2. + 2.8)); vC = iC.rgb * iC.w; }
        float c = cos(iA.w), s = sin(iA.w); vP = iA.xyz + vec3(l.x * c + l.z * s, .022 + l.z * iD.z + l.x * iD.w + step(.0001, uAmb.b) * abs(l.z)
        * .011, -l.x * s + l.z * c); vQ.y = k > 1.5 ? position.z * 2. - 1. : position.z; vC *= 1.;
        gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); if (dot(vC, vec3(1.)) < .001) gl_Position = vec4(2.,2.,2.,1.);
        vQ.x += k > 1.5 ? 10. : k > .5 ? 5. : 0.; }`,
    frag: `varying vec2 vQ; varying vec3 vC, vP; void main(){ vec2 q = vQ; float a; if (q.x > 7.) { q.x -= 10.; vec2 e = abs(q);
    float d = length(max(e - vec2(.35,.55), 0.) / vec2(.65,.45)); a = pow(max(0., 1. - d), 1.8); } else if (q.x > 2.5) { q.x -= 5.;
    a = pow(max(0., 1. - abs(q.x)), 1.4) * pow(max(1. - q.y, 0.), 1.8); } else { float tx = (abs(q.x) - .34) * 3.4, two = exp(-tx * tx);
    a = two * smoothstep(0.,.10,q.y) * pow(max(1. - q.y, 0.), 1.7) * 1.5; }
      float n = texture2D(uNoise, vP.xz * .9).r; float f = exp(-pow(length(vP - cameraPosition) * uFogD, 1.25));
      gl_FragColor = vec4(vC * a * (.6 + .6 * n) * f, 1.); }`
  });
  const pools = new THREE.Mesh(pool, pm);
  pools.frustumCulled = false;
  pools.renderOrder = 2;
  pools.layers.set(1);

  const gl = new THREE.InstancedBufferGeometry(),
    p = [];
  const ix = [];
  for (let k = 0; k < 4; k++) {
    const b = p.length / 3;
    for (const [x, y] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1]
    ])
      p.push(x, y, k);
    ix.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const D = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
  D.setUsage(THREE.DynamicDrawUsage);
  gl.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  gl.setIndex(ix);
  gl.setAttribute('iA', A);
  gl.setAttribute('iB', B);
  gl.setAttribute('iD', D);
  pool.setAttribute('iD', D);
  gl.instanceCount = 0;
  const gm = mat({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vert: `attribute vec4 iA, iB, iD; varying vec2 vQ; varying vec3 vC; void main(){
    float k = position.z, fr = step(k, 1.5), sd = mod(k, 2.) * 2. - 1.;
    vec3 l = vec3(sd * (iB.y - .24), fr > .5 ? iD.x : iD.y, fr > .5 ? iB.x + .05 : -iB.x - .05); float c = cos(iA.w), s = sin(iA.w);
    vec3 w = iA.xyz + vec3(l.x * c + l.z * s, l.y + l.z * iD.z + l.x * iD.w, -l.x * s + l.z * c); vec3 f = vec3(s, 0., c) * (fr * 2. - 1.);
    vec3 v = cameraPosition - w; float d = length(v); float fac = max(0., dot(v / d, f));
        float I = fr > .5 ? iB.w * pow(fac, 3.) * 1.5 : (.30 + .9 * iB.z) * max(iB.w, iB.z) * pow(fac, 1.5);
        float sz = (fr > .5 ? .55 + .030 * d : .30 + .014 * d); vec4 q = viewMatrix * vec4(w + v / d * .35, 1.);
        q.xy += position.xy * sz * vec2(1.25, 1.); vQ = position.xy;
        vC = (fr > .5 ? vec3(1.,.95,.86) : vec3(1.,.06,.04)) * I * exp(-pow(d * uFogD * .7, 1.2)); gl_Position = projectionMatrix * q; }`,
    frag: `varying vec2 vQ; varying vec3 vC; void main(){ float r = length(vQ), a = max(0., 1. - r); float st = exp(-abs(vQ.y) * 26.) * a * .45;
    gl_FragColor = vec4(vC * (a * a * a * .55 + pow(a, 14.) * 3. + st), 1.); }`
  });
  const glare = new THREE.Mesh(gl, gm);
  glare.frustumCulled = false;
  glare.renderOrder = 9;
  return {
    pools,
    glare,
    A,
    B,
    C,
    D,
    set(i, x, y, z, yaw, hl, hw, brake, on, yh, yt, nc, ni, sl = 0, bk = 0) {
      A.setXYZW(i, x, y, z, yaw);
      B.setXYZW(i, hl, hw, brake, on);
      C.setXYZW(i, nc ? nc[0] : 0, nc ? nc[1] : 0, nc ? nc[2] : 0, ni || 0);
      D.setXYZW(i, yh, yt, sl, bk);
    },
    commit(n) {
      pool.instanceCount = gl.instanceCount = n;
      A.needsUpdate = B.needsUpdate = C.needsUpdate = D.needsUpdate = true;
    }
  };
}
