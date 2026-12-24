// Scie: luci di coda che restano nell'aria, solchi nell'acqua dietro le ruote, fiammate degli scarichi, scintille e gocce tese dalla velocità.

import * as THREE from 'three';
import { mat } from './shaders.js';

const quad = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };
const dyn = (n, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * k), k); a.setUsage(THREE.DynamicDrawUsage); return a; };

// Nastri che seguono un punto: ogni chiave ha la sua storia recente
export class Trails {
  constructor({ n = 24, len = 30, step = 1 / 60, flat = false }) {
    this.n = n; this.len = len; this.step = step; this.flat = flat; this.t = 0; this.free = Array.from({ length: n }, (_, i) => i); this.map = new Map();
    const V = n * (len + 1) * 2, g = new THREE.BufferGeometry(), A = (k, s) => { const a = new THREE.BufferAttribute(new Float32Array(V * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a.array; }, side = new Float32Array(V), ix = [];
    this.p = A('position', 3); this.d = A('aT', 3); this.k = A('aK', 3); this.c = A('aC', 3); for (let i = 0; i < n; i++) for (let j = 0; j <= len; j++) { const b = (i * (len + 1) + j) * 2; side[b] = -1; side[b + 1] = 1; if (j < len) ix.push(b, b + 1, b + 3, b, b + 3, b + 2); } g.setAttribute('aS', new THREE.BufferAttribute(side, 1)); g.setIndex(ix); this.g = g;
    const m = mat({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, ...(flat ? { polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -14 } : {}),
      vert: `attribute vec3 aT, aK, aC; attribute float aS; varying vec3 vC, vP; varying vec3 vK; void main(){ vec3 V = cameraPosition - position, s = ${flat ? 'normalize(vec3(aT.z, 0., -aT.x) + 1e-5)' : 'normalize(cross(aT, V) + 1e-5)'}; vP = position + s * aS * aK.x; vK = vec3(aS, aK.y, aK.z); vC = aC; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`,
      frag: flat ? `varying vec3 vC, vP; varying vec3 vK; void main(){ if (vK.y < .004) discard; float x = vK.x, n = texture2D(uNoise, vP.xz * 1.35).b, n2 = texture2D(uNoise, vP.xz * .47).r, e = exp(-pow((abs(x) - .62) * 4.2, 2.)) + .45 * exp(-x * x * 5.); float a = vK.y * e * smoothstep(.30 + .30 * vK.z, .74, n * .7 + n2 * .4); gl_FragColor = vec4(fogIt((neonAt(vP, 1.) * .95 + skyTone(.4) * 2.6 + uAmb * .5 + headAt(vP, vec3(0.,1.,0.)) * .5 + vC) * a, vP) * step(.004, a), 1.); }`
        : `varying vec3 vC, vP; varying vec3 vK; void main(){ float x = vK.x, a = vK.y; gl_FragColor = vec4((vC * exp(-x * x * 4.5) * 1.5 + (vC * .5 + vec3(.30,.10,.07)) * exp(-x * x * 34.) * .9 * (1. - vK.z)) * a * exp(-length(vP - cameraPosition) * uFogD * .8), 1.); }` });
    this.o = new THREE.Mesh(g, m); this.o.frustumCulled = false; this.o.renderOrder = flat ? 3 : 12; if (flat) this.o.layers.set(1);
  }
  // punto attuale della scia: a = forza, w = mezza larghezza
  feed(key, x, y, z, a, w, r, g, b) {
    let R = this.map.get(key); if (!R) { if (a <= 0.004 || !this.free.length) return; R = { i: this.free.pop(), h: new Float32Array(this.len * 5), q: 0, x, y, z, a: 0, w, c: [r, g, b] }; for (let k = 0; k < this.len; k++) { R.h[k * 5] = x; R.h[k * 5 + 1] = y; R.h[k * 5 + 2] = z; } this.map.set(key, R); }
    if (Math.abs(x - R.x) + Math.abs(z - R.z) + Math.abs(y - R.y) > 9) for (let k = 0; k < this.len; k++) { R.h[k * 5] = x; R.h[k * 5 + 1] = y; R.h[k * 5 + 2] = z; R.h[k * 5 + 3] = 0; }
    R.x = x; R.y = y; R.z = z; R.a = a; R.w = w; R.c[0] = r; R.c[1] = g; R.c[2] = b; R.on = 2;
  }
  clear() { for (const R of this.map.values()) this.free.push(R.i); this.map.clear(); }
  update(dt) {
    const L = this.len; this.t += Math.min(dt, 0.1); const shift = Math.floor(this.t / this.step); this.t -= shift * this.step; let any = false;
    for (const [key, R] of this.map) {
      if (R.on > 0) R.on--; if (!R.on) R.a = 0; let live = R.a; for (let s = 0; s < shift; s++) { R.q = (R.q + L - 1) % L; const o = R.q * 5; R.h[o] = R.x; R.h[o + 1] = R.y; R.h[o + 2] = R.z; R.h[o + 3] = R.a; R.h[o + 4] = R.w; }
      const f = this.t / this.step, base = R.i * (L + 1); let px = R.x, py = R.y, pz = R.z;
      for (let j = 0; j <= L; j++) { let x, y, z, a, w, age = 0; if (!j) { x = R.x; y = R.y; z = R.z; a = R.a; w = R.w; } else { const o = ((R.q + j - 1) % L) * 5; x = R.h[o]; y = R.h[o + 1]; z = R.h[o + 2]; age = Math.min(1, (j - 1 + f) / (L - 1)); a = R.h[o + 3]; w = R.h[o + 4]; live = Math.max(live, a); const e = 1 - age; a *= this.flat ? e : e * e; }
        const v = (base + j) * 2; for (const b of [v, v + 1]) { this.p[b * 3] = x; this.p[b * 3 + 1] = y; this.p[b * 3 + 2] = z; let tx = px - x, ty = py - y, tz = pz - z; if (!j) { const o = R.q * 5; tx = x - R.h[o]; ty = y - R.h[o + 1]; tz = z - R.h[o + 2]; } this.d[b * 3] = tx; this.d[b * 3 + 1] = ty; this.d[b * 3 + 2] = tz; this.k[b * 3] = w * (this.flat ? 1 + age * 0.9 : 1 - age * 0.75); this.k[b * 3 + 1] = a; this.k[b * 3 + 2] = age; this.c[b * 3] = R.c[0]; this.c[b * 3 + 1] = R.c[1]; this.c[b * 3 + 2] = R.c[2]; } px = x; py = y; pz = z; }
      if (live < 0.004) { for (let b = base * 2; b < (base + L + 1) * 2; b++) this.k[b * 3 + 1] = 0; this.free.push(R.i); this.map.delete(key); } any = true;
    }
    if (any) for (const k of ['position', 'aT', 'aK', 'aC']) this.g.attributes[k].needsUpdate = true; this.o.visible = any;
  }
}

// Fiammate: lingue che escono dagli scarichi
export class Flames {
  constructor(n = 32) {
    this.n = n; const g = quad(); this.A = dyn(n, 4); this.B = dyn(n, 4); this.C = dyn(n, 4); g.setAttribute('iA', this.A); g.setAttribute('iB', this.B); g.setAttribute('iC', this.C); g.instanceCount = 0; this.g = g;
    this.o = new THREE.Mesh(g, mat({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vert: 'attribute vec4 iA, iB, iC; varying vec2 vQ; varying vec4 vC; varying float vI; void main(){ vec3 d = iB.xyz, V = cameraPosition - iA.xyz, s = normalize(cross(d, V) + 1e-5); float end = 1. - abs(dot(normalize(V), d)); vec3 p = iA.xyz + d * position.y * iA.w * (.55 + .45 * end) + s * position.x * (.15 + .07 * iB.w) + normalize(V) * .06; vQ = position.xy; vC = iC; vI = iB.w; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }',
      frag: 'varying vec2 vQ; varying vec4 vC; varying float vI; void main(){ float y = vQ.y, n = texture2D(uNoise, vec2(vQ.x * .10 + vC.w, y * .34 - uTime * 3.1)).b, w = (.30 + .55 * smoothstep(0., .22, y)) * (1. - y * y) * (.65 + .7 * n), x = abs(vQ.x) / max(w, .02), b = smoothstep(1., .1, x), core = smoothstep(.55, .0, x) * smoothstep(.85, .1, y); vec3 c = mix(vC.rgb, vec3(1.,.34,.06), smoothstep(.30, .90, y)) * b * 2.6 + vec3(.70,.86,1.) * core * 4.6; gl_FragColor = vec4(c * vI, 1.); }' })); this.o.frustumCulled = false; this.o.renderOrder = 13; this.k = 0;
  }
  begin() { this.k = 0; }
  add(x, y, z, dx, dy, dz, len, I, r, g, b, seed) { const i = this.k; if (i >= this.n) return; this.k++; this.A.setXYZW(i, x, y, z, len); this.B.setXYZW(i, dx, dy, dz, I); this.C.setXYZW(i, r, g, b, seed); }
  end() { this.g.instanceCount = this.k; this.o.visible = this.k > 0; if (this.k) this.A.needsUpdate = this.B.needsUpdate = this.C.needsUpdate = true; }
}

// Scintille e gocce: tratti allungati lungo la loro velocità
export class Streaks {
  constructor(n = 420) {
    this.n = n; this.i = 0; this.p = new Float32Array(n * 3); this.v = new Float32Array(n * 3); this.l = new Float32Array(n); this.t = new Float32Array(n).fill(1); this.w = new Float32Array(n); this.c = new Float32Array(n * 3); this.f = new Float32Array(n); this.b = new Float32Array(n); this.live = 0;
    const g = quad(); this.A = dyn(n, 4); this.B = dyn(n, 4); this.C = dyn(n, 4); g.setAttribute('iA', this.A); g.setAttribute('iB', this.B); g.setAttribute('iC', this.C); g.instanceCount = 0; this.g = g;
    this.o = new THREE.Mesh(g, mat({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vert: 'attribute vec4 iA, iB, iC; varying vec2 vQ; varying vec3 vC; void main(){ vec3 V = cameraPosition - iA.xyz, s = normalize(cross(iB.xyz, V) + 1e-5); float d = length(V), w = max(iA.w, d * .0011); vec3 p = iA.xyz - iB.xyz * position.y * iB.w + s * position.x * w; vQ = position.xy; vC = iC.a > .5 ? iC.rgb : (neonAt(iA.xyz, 1.) * 1.3 + skyTone(.5) * 2. + uAmb * .4 + headAt(iA.xyz, normalize(V)) * .6) * iC.r; vC *= min(1., iA.w / w); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }',
      frag: 'varying vec2 vQ; varying vec3 vC; void main(){ gl_FragColor = vec4(vC * (1. - vQ.x * vQ.x) * (1. - vQ.y) * (1. - vQ.y * .5), 1.); }' })); this.o.frustumCulled = false; this.o.renderOrder = 16; this.o.layers.set(1);
  }
  // rgb < 0 su b = goccia d'acqua illuminata dalle insegne
  emit(x, y, z, vx, vy, vz, life, w, r, g = 0, b = -1, floor = y - 1, bounce = 0) { const i = this.i = (this.i + 1) % this.n, k = i * 3; this.p[k] = x; this.p[k + 1] = y; this.p[k + 2] = z; this.v[k] = vx; this.v[k + 1] = vy; this.v[k + 2] = vz; this.l[i] = life; this.t[i] = 0; this.w[i] = w; this.c[k] = r; this.c[k + 1] = g; this.c[k + 2] = b; this.f[i] = floor; this.b[i] = bounce; }
  sparks(n, x, y, z, nx, nz, vx, vz, floor, k = 1) { for (let i = 0; i < n; i++) { const a = (Math.random() - 0.5) * 2.4, s = Math.sin(a), c = Math.cos(a), q = (2 + Math.random() * 9) * k, h = Math.random(); this.emit(x + (Math.random() - 0.5) * 0.5, y + (Math.random() - 0.5) * 0.4, z + (Math.random() - 0.5) * 0.5, vx * (0.35 + Math.random() * 0.45) + (nx * c - nz * s) * q, 0.6 + Math.random() * 5.5 * k, vz * (0.35 + Math.random() * 0.45) + (nz * c + nx * s) * q, 0.28 + Math.random() * 0.6, 0.012 + Math.random() * 0.012, 5.5, 2.1 + h * 2.2, 0.35 + h * 1.6, floor, 0.45); } }
  update(dt) {
    let m = 0; for (let i = 0; i < this.n; i++) { if (this.t[i] >= 1) continue; const k = i * 3; this.t[i] += dt / this.l[i]; if (this.t[i] >= 1) continue; const f = Math.exp(-1.1 * dt); this.v[k] *= f; this.v[k + 2] *= f; this.v[k + 1] -= 11 * dt; this.p[k] += this.v[k] * dt; this.p[k + 1] += this.v[k + 1] * dt; this.p[k + 2] += this.v[k + 2] * dt; if (this.p[k + 1] < this.f[i]) { if (this.b[i] > 0) { this.p[k + 1] = this.f[i]; this.v[k + 1] = Math.abs(this.v[k + 1]) * this.b[i]; } else { this.t[i] = 1; continue; } }
      const a = 1 - this.t[i], w = this.c[k + 2] < 0; this.A.setXYZW(m, this.p[k], this.p[k + 1], this.p[k + 2], this.w[i]); this.B.setXYZW(m, this.v[k], this.v[k + 1], this.v[k + 2], w ? 0.022 : 0.030); if (w) this.C.setXYZW(m, this.c[k] * Math.min(1, a * 2), 0, 0, 0); else this.C.setXYZW(m, this.c[k] * a, this.c[k + 1] * a * a, this.c[k + 2] * a * a * a, 1); m++; }
    this.g.instanceCount = m; this.o.visible = m > 0; if (m) for (const a of [this.A, this.B, this.C]) { a.clearUpdateRanges(); a.addUpdateRange(0, m * 4); a.needsUpdate = true; }
  }
}
