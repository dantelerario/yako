// Accumulatore di geometria con colore ed emissione per vertice: un solo draw per blocco di città.

import * as THREE from 'three';

export class Bag {
  constructor() { this.p = []; this.n = []; this.c = []; this.k = []; this.i = []; this.kind = [0, 0, 0, 0]; }
  get count() { return this.p.length / 3; }
  col(hex, e = 0) { return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255, Math.min(255, Math.round(e * 32))]; }
  setKind(k = 0, a = 0, b = 0, c = 0) { this.kind = [k, Math.round(a * 255), b, c]; return this; }
  v(x, y, z, nx, ny, nz, c) {
    this.p.push(x, y, z); this.n.push(nx * 127, ny * 127, nz * 127, 0); this.c.push(...c); this.k.push(...this.kind);
    return this.p.length / 3 - 1;
  }
  quad(a, b, c, d, n, col) {
    const q = this.v(...a, ...n, col); this.v(...b, ...n, col); this.v(...c, ...n, col); this.v(...d, ...n, col);
    this.i.push(q, q + 1, q + 2, q, q + 2, q + 3);
  }
  // parallelepipedo centrato in x,z con base in y; r = rotazione attorno a Y
  box(x, y, z, w, h, d, hex, e = 0, r = 0, faces = null) {
    const c = this.col(hex, e), cs = Math.cos(r), sn = Math.sin(r), X = w / 2, Z = d / 2;
    const P = (a, b, q) => [x + a * cs + q * sn, y + b, z - a * sn + q * cs], M = (a, b, q) => [a * cs + q * sn, b, -a * sn + q * cs];
    const f = faces || 'nsewt';
    if (f.includes('s')) this.quad(P(-X, 0, Z), P(X, 0, Z), P(X, h, Z), P(-X, h, Z), M(0, 0, 1), c);
    if (f.includes('n')) this.quad(P(X, 0, -Z), P(-X, 0, -Z), P(-X, h, -Z), P(X, h, -Z), M(0, 0, -1), c);
    if (f.includes('e')) this.quad(P(X, 0, Z), P(X, 0, -Z), P(X, h, -Z), P(X, h, Z), M(1, 0, 0), c);
    if (f.includes('w')) this.quad(P(-X, 0, -Z), P(-X, 0, Z), P(-X, h, Z), P(-X, h, -Z), M(-1, 0, 0), c);
    if (f.includes('t')) this.quad(P(-X, h, Z), P(X, h, Z), P(X, h, -Z), P(-X, h, -Z), [0, 1, 0], c);
    if (f.includes('b')) this.quad(P(-X, 0, -Z), P(X, 0, -Z), P(X, 0, Z), P(-X, 0, Z), [0, -1, 0], c);
  }
  // tronco di cono verticale
  cyl(x, y, z, r0, r1, h, hex, e = 0, seg = 8, cap = true) {
    const c = this.col(hex, e), b = this.count, L = Math.hypot(h, r0 - r1) || 1, ny = (r0 - r1) / L, nr = h / L;
    for (let k = 0; k <= seg; k++) { const a = k / seg * Math.PI * 2, s = Math.sin(a), q = Math.cos(a); this.v(x + s * r0, y, z + q * r0, s * nr, ny, q * nr, c); this.v(x + s * r1, y + h, z + q * r1, s * nr, ny, q * nr, c); }
    for (let k = 0; k < seg; k++) { const q = b + k * 2; this.i.push(q, q + 2, q + 3, q, q + 3, q + 1); }
    if (cap) { const m = this.v(x, y + h, z, 0, 1, 0, c), f = this.count; for (let k = 0; k <= seg; k++) { const a = k / seg * Math.PI * 2; this.v(x + Math.sin(a) * r1, y + h, z + Math.cos(a) * r1, 0, 1, 0, c); } for (let k = 0; k < seg; k++) this.i.push(m, f + k, f + k + 1); }
  }
  // trave tra due punti, sezione quadrata
  beam(a, b, t, hex, e = 0) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), u = Math.abs(d.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const s = new THREE.Vector3().crossVectors(d, u).normalize(), q = new THREE.Vector3().crossVectors(s, d), c = this.col(hex, e), h = t / 2;
    const P = (o, i, j) => [o[0] + s.x * i * h + q.x * j * h, o[1] + s.y * i * h + q.y * j * h, o[2] + s.z * i * h + q.z * j * h];
    for (const [i, j, k, l, n] of [[1, -1, 1, 1, s], [1, 1, -1, 1, q], [-1, 1, -1, -1, s.clone().negate()], [-1, -1, 1, -1, q.clone().negate()]])
      this.quad(P(a, i, j), P(b, i, j), P(b, k, l), P(a, k, l), [n.x, n.y, n.z], c);
  }
  ball(x, y, z, rx, ry, rz, hex, e = 0, seg = 8, rows = 6) {
    const c = this.col(hex, e), b = this.count;
    for (let j = 0; j <= rows; j++) { const v = j / rows * Math.PI, sy = Math.cos(v), sr = Math.sin(v); for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2, nx = Math.sin(a) * sr, nz = Math.cos(a) * sr; this.v(x + nx * rx, y + sy * ry, z + nz * rz, nx, sy, nz, c); } }
    for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) { const q = b + j * (seg + 1) + i, w = q + seg + 1; this.i.push(q, w, w + 1, q, w + 1, q + 1); }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(this.n), 4, true));
    g.setAttribute('aCol', new THREE.BufferAttribute(new Uint8Array(this.c), 4, true));
    g.setAttribute('aKind', new THREE.BufferAttribute(new Uint8Array(this.k), 4, true));
    g.setIndex(new THREE.BufferAttribute(this.count > 65535 ? new Uint32Array(this.i) : new Uint16Array(this.i), 1));
    this.p = this.n = this.c = this.k = this.i = null;
    return g;
  }
}
