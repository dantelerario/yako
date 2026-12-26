// Accumulatore di geometria con colore ed emissione per vertice: un solo draw per blocco di città.
// I vertici vanno subito nei formati che servono alla scheda grafica, 24 byte l'uno: con elenchi normali l'avvio ne chiedeva otto volte tanti.

import * as THREE from 'three';

// Allunga (o accorcia) un vettore senza tenerne due copie, dove il browser lo sa fare
const size = (A, n) => {
  if (A.buffer.transfer) return new A.constructor(A.buffer.transfer(n * A.BYTES_PER_ELEMENT));
  const B = new A.constructor(n);
  B.set(n < A.length ? A.subarray(0, n) : A);
  return B;
};
// Quello che è già sulla scheda grafica non serve più qui: si lascia andare appena caricato
export function letGo(g) {
  const drop = function () {
    this.array = null;
  };
  for (const a of [g.index, ...Object.values(g.attributes)]) a?.onUpload(drop);
  return g;
}

export class Bag {
  constructor() {
    this.count = 0; // vertici
    this.ni = 0;
    this.p = new Float32Array(0);
    this.n = new Int8Array(0);
    this.c = new Uint8Array(0);
    this.k = new Uint8Array(0);
    this.ix = new Uint32Array(0);
    this.kind = [0, 0, 0, 0];
  }
  col(hex, e = 0) {
    return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255, Math.min(255, Math.round(e * 32))];
  }
  setKind(k = 0, a = 0, b = 0, c = 0) {
    this.kind = [k, Math.round(a * 255), b, c];
    return this;
  }
  room(n) {
    this.p = size(this.p, n * 3);
    this.n = size(this.n, n * 4);
    this.c = size(this.c, n * 4);
    this.k = size(this.k, n * 4);
  }
  v(x, y, z, nx, ny, nz, c) {
    const q = this.count++,
      a = q * 3,
      b = q * 4,
      K = this.kind;
    if (b >= this.n.length) this.room(Math.max(64, Math.ceil(q * 1.4)));
    const { p, n, c: C, k } = this;
    p[a] = x;
    p[a + 1] = y;
    p[a + 2] = z;
    n[b] = nx * 127;
    n[b + 1] = ny * 127;
    n[b + 2] = nz * 127;
    for (let i = 0; i < 4; i++) {
      C[b + i] = c[i];
      k[b + i] = K[i];
    }
    return q;
  }
  // un triangolo, dagli indici dei suoi vertici
  tri(a, b, c) {
    const q = this.ni;
    if (q + 3 > this.ix.length) this.ix = size(this.ix, Math.max(96, 3 * Math.ceil(q * 0.47)));
    this.ix[q] = a;
    this.ix[q + 1] = b;
    this.ix[q + 2] = c;
    this.ni = q + 3;
  }
  // due triangoli sui quattro vertici che cominciano da q
  face(q) {
    this.tri(q, q + 1, q + 2);
    this.tri(q, q + 2, q + 3);
  }
  quad(a, b, c, d, n, col) {
    const q = this.count;
    for (const o of [a, b, c, d]) this.v(o[0], o[1], o[2], n[0], n[1], n[2], col);
    this.face(q);
  }
  // parallelepipedo centrato in x,z con base in y; r = rotazione attorno a Y
  box(x, y, z, w, h, d, hex, e = 0, r = 0, faces = 'nsewt') {
    const c = this.col(hex, e),
      cs = Math.cos(r),
      sn = Math.sin(r),
      X = w / 2,
      Z = d / 2,
      f = faces || 'nsewt';
    for (const L of SIDES) {
      if (!f.includes(L[0])) continue;
      const q = this.count,
        [, V, a, b, g] = L,
        nx = a * cs + g * sn,
        nz = -a * sn + g * cs;
      for (let i = 0; i < 12; i += 3) {
        const s = V[i] * X,
          t = V[i + 2] * Z;
        this.v(x + s * cs + t * sn, y + V[i + 1] * h, z - s * sn + t * cs, nx, b, nz, c);
      }
      this.face(q);
    }
  }
  // tronco di cono verticale
  cyl(x, y, z, r0, r1, h, hex, e = 0, seg = 8, cap = true) {
    const c = this.col(hex, e),
      b = this.count,
      L = Math.hypot(h, r0 - r1) || 1,
      ny = (r0 - r1) / L,
      nr = h / L;
    for (let k = 0; k <= seg; k++) {
      const a = (k / seg) * Math.PI * 2,
        s = Math.sin(a),
        q = Math.cos(a);
      this.v(x + s * r0, y, z + q * r0, s * nr, ny, q * nr, c);
      this.v(x + s * r1, y + h, z + q * r1, s * nr, ny, q * nr, c);
    }
    for (let k = 0; k < seg; k++) {
      const q = b + k * 2;
      this.tri(q, q + 2, q + 3);
      this.tri(q, q + 3, q + 1);
    }
    if (!cap) return;
    const m = this.v(x, y + h, z, 0, 1, 0, c),
      f = this.count;
    for (let k = 0; k <= seg; k++) {
      const a = (k / seg) * Math.PI * 2;
      this.v(x + Math.sin(a) * r1, y + h, z + Math.cos(a) * r1, 0, 1, 0, c);
    }
    for (let k = 0; k < seg; k++) this.tri(m, f + k, f + k + 1);
  }
  // trave tra due punti, sezione quadrata
  beam(a, b, t, hex, e = 0) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(),
      u = Math.abs(d.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0),
      s = new THREE.Vector3().crossVectors(d, u).normalize(),
      q = new THREE.Vector3().crossVectors(s, d),
      c = this.col(hex, e),
      h = t / 2;
    const P = (o, i, j) => [o[0] + s.x * i * h + q.x * j * h, o[1] + s.y * i * h + q.y * j * h, o[2] + s.z * i * h + q.z * j * h];
    for (const [i, j, k, l, n] of [
      [1, -1, 1, 1, s],
      [1, 1, -1, 1, q],
      [-1, 1, -1, -1, s.clone().negate()],
      [-1, -1, 1, -1, q.clone().negate()]
    ])
      this.quad(P(a, i, j), P(b, i, j), P(b, k, l), P(a, k, l), [n.x, n.y, n.z], c);
  }
  ball(x, y, z, rx, ry, rz, hex, e = 0, seg = 8, rows = 6) {
    const c = this.col(hex, e),
      b = this.count;
    for (let j = 0; j <= rows; j++) {
      const v = (j / rows) * Math.PI,
        sy = Math.cos(v),
        sr = Math.sin(v);
      for (let i = 0; i <= seg; i++) {
        const a = (i / seg) * Math.PI * 2,
          nx = Math.sin(a) * sr,
          nz = Math.cos(a) * sr;
        this.v(x + nx * rx, y + sy * ry, z + nz * rz, nx, sy, nz, c);
      }
    }
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < seg; i++) {
        const q = b + j * (seg + 1) + i,
          w = q + seg + 1;
        this.tri(q, w, w + 1);
        this.tri(q, w + 1, q + 1);
      }
  }
  geometry() {
    const g = new THREE.BufferGeometry(),
      N = this.count,
      put = (name, A, n, unit) => g.setAttribute(name, new THREE.BufferAttribute(A, n, unit));
    this.room(N);
    put('position', this.p, 3);
    put('normal', this.n, 4, true);
    put('aCol', this.c, 4, true);
    put('aKind', this.k, 4, true);
    const ix = this.ix.subarray(0, this.ni);
    g.setIndex(new THREE.BufferAttribute(N > 65535 ? size(this.ix, this.ni) : new Uint16Array(ix), 1));
    this.p = this.n = this.c = this.k = this.ix = null;
    return g;
  }
}
// facce: lato, quattro angoli (metà larghezza, altezza, metà profondità), direzione verso cui guarda
const SIDES = [
  ['s', [-1, 0, 1, 1, 0, 1, 1, 1, 1, -1, 1, 1], 0, 0, 1],
  ['n', [1, 0, -1, -1, 0, -1, -1, 1, -1, 1, 1, -1], 0, 0, -1],
  ['e', [1, 0, 1, 1, 0, -1, 1, 1, -1, 1, 1, 1], 1, 0, 0],
  ['w', [-1, 0, -1, -1, 0, 1, -1, 1, 1, -1, 1, -1], -1, 0, 0],
  ['t', [-1, 1, 1, 1, 1, 1, 1, 1, -1, -1, 1, -1], 0, 1, 0],
  ['b', [-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 0, -1, 0]
];
