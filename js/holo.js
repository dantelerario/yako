// Insegne olografiche ai bordi della strada, daruma di carta e impalcature: gli oggetti nuovi della città.

import * as THREE from 'three';
import { mat, propMaterial } from './shaders.js';
import { Bag } from './bag.js';
import { icon } from './icons.js';

const CELLS = ['covo', 'velo', 'drift', 'volo', 'usato', 'rig', 'altro', 'meta'];
function atlas() {
  const c = document.createElement('canvas'), S = 128; c.width = S * 4; c.height = S * 2; const g = c.getContext('2d'); g.strokeStyle = '#fff';
  CELLS.forEach((k, i) => { const x = (i % 4) * S, y = (i >> 2) * S; icon(g, k, x + S / 2, y + S / 2, 84, 2.4); g.lineWidth = 5; g.strokeRect(x + 11, y + 11, S - 22, S - 22); }); const t = new THREE.CanvasTexture(c); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.colorSpace = THREE.NoColorSpace; return t;
}
// cartelli che guardano sempre chi arriva: { x, y, z, s, g, c: [r, g, b] }
export class Holo {
  constructor(cap = 24) {
    this.cap = cap; const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.A = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); this.B = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); for (const [n, a] of [['iA', this.A], ['iB', this.B]]) { a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); } g.instanceCount = 0; this.g = g;
    const m = mat({ uniforms: { uG: { value: atlas() } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vert: `attribute vec4 iA, iB; varying vec2 vQ, vU; varying vec3 vC; varying float vA; void main(){ vec3 c = iA.xyz; vec2 d = normalize(cameraPosition.xz - c.xz + vec2(1e-4)); float D = length(cameraPosition - c), s = iA.w * (1. + clamp((D - 40.) / 160., 0., 1.) * .9); c.y += .08 * sin(uTime * 1.6 + iA.x); vec3 w = c + vec3(d.y, 0., -d.x) * position.x * s + vec3(0., 1., 0.) * position.y * s; vQ = position.xy; float g = iB.w; vU = (vec2(mod(g, 4.), 1. - floor(g / 4.)) + position.xy * .5 + .5) / vec2(4., 2.); vC = iB.rgb; vA = smoothstep(2.5, 7., D) * smoothstep(250., 170., D); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); if (vA < .01) gl_Position = vec4(2., 2., 2., 1.); }`,
      frag: `uniform sampler2D uG; varying vec2 vQ, vU; varying vec3 vC; varying float vA; void main(){ float t = texture2D(uG, vU).r, e = max(abs(vQ.x), abs(vQ.y)), sc = .78 + .22 * sin(vQ.y * 46. + uTime * 7.), sw = smoothstep(.10, 0., abs(fract(vQ.y * .5 + .5 - uTime * .22) - .5) - .0); float fl = step(.04, h11(floor(uTime * 13.) + vC.r * 9.)); vec3 c = vC * (t * 1.7 * sc + .05 * smoothstep(.98, .8, e) + sw * .06 * step(e, .9)) + vec3(.30) * t; float a = max(t, .50 * step(e, .86)) * vA; gl_FragColor = vec4((c + vec3(.004,.006,.010)) * (.72 + .28 * fl), a); }` });
    this.o = new THREE.Mesh(g, m); this.o.frustumCulled = false; this.o.renderOrder = 11; this.o.layers.set(1);
  }
  set(L) { const n = Math.min(this.cap, L.length); for (let i = 0; i < n; i++) { const q = L[i]; this.A.setXYZW(i, q.x, q.y, q.z, q.s); this.B.setXYZW(i, q.c[0], q.c[1], q.c[2], q.g); } this.g.instanceCount = n; this.o.visible = n > 0; this.A.needsUpdate = this.B.needsUpdate = true; }
}

// il daruma: tondo, rosso, con un occhio solo dipinto
export class Darumas {
  constructor(cap = 10) {
    this.cap = cap; const P = [[0.02, 0], [0.34, 0.02], [0.50, 0.16], [0.56, 0.38], [0.52, 0.62], [0.40, 0.84], [0.22, 0.97], [0.0, 1.0]].map(p => new THREE.Vector2(p[0], p[1])), l = new THREE.LatheGeometry(P, 18), g = new THREE.InstancedBufferGeometry(); g.setIndex(l.index); g.setAttribute('position', l.attributes.position); g.setAttribute('normal', l.attributes.normal); this.A = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); this.A.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iA', this.A); g.instanceCount = 0; this.g = g;
    const m = mat({ vert: `attribute vec4 iA; varying vec3 vP, vN, vO; void main(){ float a = atan(cameraPosition.x - iA.x, cameraPosition.z - iA.z) + .55 * sin(uTime * .8 + iA.w), r = sin(uTime * 2.4 + iA.x) * .16, c = cos(a), s = sin(a); vec3 q = position, n = normal; q.xy = vec2(q.x * cos(r) - q.y * sin(r), q.x * sin(r) + q.y * cos(r)); vO = position; vP = iA.xyz + vec3(q.x * c + q.z * s, q.y + .12, -q.x * s + q.z * c) * vec3(1.15); vN = vec3(n.x * c + n.z * s, n.y, -n.x * s + n.z * c); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`,
      frag: `varying vec3 vP, vN, vO; void main(){ if (dot(vec4(vP, 1.), uClip) < 0.) discard; vec3 N = normalize(vN), V = normalize(cameraPosition - vP); float a = atan(vO.x, vO.z), y = vO.y; vec3 c = vec3(.75,.015,.03); vec2 f = vec2(a * .62, (y - .60) * 1.15); float face = smoothstep(.30, .285, length(f)); c = mix(c, vec3(.92,.86,.74), face);
        float el = length(f - vec2(-.115, .055)), er = length(f - vec2(.115, .055)); c = mix(c, vec3(1.), face * smoothstep(.085, .078, min(el, er))); c = mix(c, vec3(.01), face * max(smoothstep(.05, .044, el), smoothstep(.012, .0, abs(er - .08) - .004))); c = mix(c, vec3(.02), face * smoothstep(.018, .008, abs(length((f - vec2(sign(f.x) * .12, -.02)) * vec2(1., .8)) - .17)) * step(.06, f.y)); c = mix(c, vec3(.6,.02,.02), face * smoothstep(.02, .01, abs(f.y + .14 + f.x * f.x * 3.)) * step(abs(f.x), .10));
        float gold = smoothstep(.016, .008, abs(abs(y - .27 + .05 * cos(a * 3.)) - .045)) * (1. - face); c = mix(c, vec3(1.,.62,.12), gold); float rim = pow(1. - max(dot(N, V), 0.), 2.5); vec3 L = lightAt(vP, N); L /= 1. + .9 * max(L.r, max(L.g, L.b)); vec3 o = c * (L * 1.1 + .20) + envAt(vP, reflect(-V, N)) * .05 + (vec3(1.,.10,.08) * rim * .32 + vec3(1.,.6,.1) * gold * .55) * (.8 + .2 * sin(uTime * 4.)); gl_FragColor = vec4(fogIt(o, vP), 1.); }` });
    this.o = new THREE.Mesh(g, m); this.o.frustumCulled = false; this.o.visible = false;
  }
  set(L) { const n = Math.min(this.cap, L.length); for (let i = 0; i < n; i++) this.A.setXYZW(i, L[i].x, L[i].y || 0, L[i].z, i * 1.7 + (L[i].n || 0)); this.g.instanceCount = n; this.o.visible = n > 0; this.A.needsUpdate = true; }
}

// impalcatura a cavallo della via: due torri di tubi e una passerella carica che può venire giù. w: mezza larghezza della strada
export function rigParts(w) {
  const m = propMaterial(), X = w + 1.0, H = 6.3, t = new Bag(), pipe = 0x9a8a5a, warn = (b, x, y, z, k) => { b.setKind(7, k); b.box(x, y, z, 0.2, 0.24, 0.2, 0xffb020, 6); b.setKind(); }; t.setKind();
  for (const e of [-1, 1]) { for (const f of [-1, 1]) for (const l of [0, 1.1]) t.cyl(e * (X + l), 0.1, f * 0.9, 0.055, 0.055, H + 1, pipe, 0, 5, false); for (const y of [2, 4, 6]) { for (const f of [-1, 1]) t.beam([e * X, y, f * 0.9], [e * (X + 1.1), y, f * 0.9], 0.07, pipe); for (const l of [0, 1.1]) t.beam([e * (X + l), y, -0.9], [e * (X + l), y, 0.9], 0.07, pipe); t.box(e * (X + 0.55), y - 0.06, 0, 1.1, 0.06, 1.8, 0x6a5236, 0, 0, 'nsewtb'); } t.beam([e * X, 0.2, 0.9], [e * X, 4, -0.9], 0.05, pipe); t.beam([e * X, 4, 0.9], [e * X, 0.2, -0.9], 0.05, pipe); for (let k = 0; k < 6; k++) t.box(e * X, 0.9 + (k % 2) * 0.22, (k - 2.5) * 0.3, 0.05, 0.2, 0.3, k % 2 ? 0x101216 : 0xffc020, k % 2 ? 0 : 0.7, 0, 'nsewt'); warn(t, e * X, 2.2, 1.0, e > 0 ? 0 : 0.5); }
  const b = new Bag(); b.setKind(); for (const f of [-0.9, 0.9]) for (const y of [0, 0.75]) b.beam([-X, y, f], [X, y, f], 0.10, pipe); const n = Math.round(X); for (let k = 0; k < n; k++) { const a = -X + 2 * X * k / n, c = -X + 2 * X * (k + 1) / n; for (const f of [-0.9, 0.9]) b.beam([a, k % 2 ? 0.75 : 0, f], [c, k % 2 ? 0 : 0.75, f], 0.06, pipe); } b.box(0, 0.75, 0, 2 * X, 0.08, 1.9, 0x6a5236, 0, 0, 'nsewtb');
  for (let k = 0; k < 5; k++) b.box((k - 2) * X * 0.36, 0.83, (k % 2 - 0.5) * 0.6, 1.5, 0.35 + (k * 7 % 3) * 0.22, 0.9, [0x7a7f86, 0x8a4a2a, 0x5a6470][k % 3]); for (let k = 0; k < 4; k++) b.cyl(-X * 0.72 + k * 0.2, 0.92, 0.4, 0.09, 0.09, 1.2, 0x7a7f86, 0, 6); for (let k = 0; k < 8; k++) b.box((k - 3.5) * X * 0.22, 0.10, 0.98, X * 0.22, 0.34, 0.04, k % 2 ? 0x101216 : 0xffc020, k % 2 ? 0 : 0.9); for (let k = 0; k < 8; k++) b.box((k - 3.5) * X * 0.22, 0.10, -0.98, X * 0.22, 0.34, 0.04, k % 2 ? 0x101216 : 0xffc020, k % 2 ? 0 : 0.9);
  for (const e of [-0.8, 0, 0.8]) warn(b, e * X, 0.62, 1.05, 0.3 + e * 0.3); const tower = new THREE.Mesh(t.geometry(), m), deck = new THREE.Mesh(b.geometry(), m), o = new THREE.Group(); deck.position.y = H; for (const q of [tower, deck]) q.frustumCulled = false; o.add(tower, deck); return { o, deck, H, X };
}
