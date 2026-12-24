// Quello che galleggia nell'aria: petali vicino ai ciliegi, foglie d'acero, neve, braci del vulcano, lucciole.

import * as THREE from 'three';
import { rng } from './config.js';
import { mat } from './shaders.js';

const B = [27, 11, 27];
// colore, colore 2, misura, caduta (m/s), deriva, 0 opaco / 1 luminoso, forma: 0 petalo, 1 tondo, 2 foglia ; quota massima dal suolo
const TYPES = {
  petali: { a: [1.0, 0.46, 0.66], b: [1.0, 0.72, 0.84], s: 0.105, f: 0.95, d: 1.1, g: 0, m: 0, h: 30, n: 1 }, foglie: { a: [0.85, 0.22, 0.05], b: [0.90, 0.48, 0.08], s: 0.135, f: 1.3, d: 1.7, g: 0, m: 2, h: 30, n: 0.7 }, neve: { a: [0.85, 0.92, 1.0], b: [1, 1, 1], s: 0.050, f: 1.7, d: 1.4, g: 0, m: 1, h: 30, n: 1 },
  braci: { a: [1.0, 0.30, 0.04], b: [1.0, 0.62, 0.14], s: 0.034, f: -1.0, d: 1.3, g: 1, m: 1, h: 30, n: 0.8 }, lucciole: { a: [0.55, 1.0, 0.22], b: [0.25, 1.0, 0.75], s: 0.052, f: 0, d: 0.5, g: 2, m: 1, h: 3.6, n: 1 }
};

export class Motes {
  constructor(n, sakura) {
    const g = new THREE.InstancedBufferGeometry(), R = rng(17), a = new Float32Array(n * 4); for (let i = 0; i < a.length; i++) a[i] = R(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('iA', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n;
    this.u = { uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() }, uK: { value: new THREE.Vector4() }, uM: { value: new THREE.Vector4() }, uO: { value: new THREE.Vector3() }, uE: { value: new THREE.Vector3() } }; this.k = 0; this.now = null; this.off = new THREE.Vector3(); this.n = n; this.g = g;
    this.o = new THREE.Mesh(g, mat({ uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vert: `attribute vec4 iA; uniform vec3 uA, uB, uO, uE; uniform vec4 uK, uM; varying vec2 vQ; varying vec3 vC; varying float vI; void main(){ const vec3 B = vec3(${B.map(v => v.toFixed(1)).join(',')}); vec3 p = uE + (fract(iA.xyz + uO - uE / B) - .5) * B; float t = uTime * (.8 + iA.w) + iA.w * 60.; p += vec3(sin(t * 1.3 + iA.x * 9.), .35 * sin(t * 1.9), cos(t * 1.1 + iA.z * 9.)) * uK.z * .55;
        float ag = aground(p), d = length(p - cameraPosition); vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), u = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]); if (uM.x < .5) { float a = t * 2.1, b = t * 1.4 + iA.z * 20.; r = vec3(cos(a), .3 * sin(b), sin(a)); u = normalize(vec3(-sin(a) * cos(b), sin(b), cos(a) * cos(b))); }
        float s = max(uK.x * (.7 + .7 * iA.y), d * .0008); vQ = position.xy; vec3 c = mix(uA, uB, iA.w); vI = uM.y * smoothstep(${(B[0] / 2).toFixed(1)}, ${(B[0] * 0.36).toFixed(1)}, max(abs(p.x - uE.x), abs(p.z - uE.z))) * smoothstep(.5, 1.6, d) * smoothstep(uM.z, uM.z * .7, ag); float bl = uM.x > 1.5 ? smoothstep(.1, .9, sin(t * 1.3 + iA.x * 40.)) : .55 + .45 * sin(t * 9.); vC = uM.x > .5 ? c * bl * 5. : c * (lightAt(p, vec3(0.,1.,0.)) * 1.5 + neonAt(p, 1.) * .5 + headAt(p, normalize(uHeadP - p)) * .9); p += (r * position.x + u * position.y * .72) * s; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); if (vI < .01) gl_Position = vec4(2.,2.,2.,1.); }`,
      frag: 'uniform vec4 uM; varying vec2 vQ; varying vec3 vC; varying float vI; void main(){ vec2 q = vQ; float a; if (uM.w < .5) { float n = length(vec2(q.x * (1.35 - .5 * q.y), q.y)); a = smoothstep(1., .85, n) * step(.0, .92 - q.y + abs(q.x) * .9); } else if (uM.w < 1.5) a = pow(max(1. - dot(q, q), 0.), 1.5); else { float an = atan(q.y, q.x), r = length(q); a = smoothstep(.04, -.04, r - (.42 + .50 * pow(abs(cos(an * 2.5 + 1.57)), 1.6))); } if (a < .02) discard; gl_FragColor = vec4(vC, a * vI); }' })); this.o.frustumCulled = false; this.o.renderOrder = 17; this.o.layers.set(1); this.o.visible = false;
    this.trees = new Set(); for (let i = 0; i < sakura.length; i += 4) this.trees.add(Math.floor(sakura[i] / 26) * 1000 + Math.floor(sakura[i + 2] / 26));
  }
  want(zone, land, x, z) { if (land) return { tengu: 'foglie', yuki: 'neve', tanada: 'lucciole', jigoku: 'braci', ryu: 'lucciole', shio: null }[zone] || null; const i = Math.floor(x / 26), j = Math.floor(z / 26); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (this.trees.has((i + a) * 1000 + j + b)) return 'petali'; return null; }
  update(dt, cam, look, zone, land, wind) {
    const w = this.want(zone, land, look.x, look.z); if (w !== this.now) { this.k = Math.max(0, this.k - dt * 1.2); if (this.k <= 0) this.now = w; } else this.k = Math.min(1, this.k + dt * 0.7); const T = TYPES[this.now]; this.o.visible = !!T && this.k > 0.01; if (!T) return;
    const u = this.u; u.uA.value.setRGB(...T.a); u.uB.value.setRGB(...T.b); u.uK.value.set(T.s, T.f, T.d, 0); u.uM.value.set(T.g, this.k, T.h, T.m); this.off.x = (this.off.x + 0.9 * wind * T.d * dt / B[0]) % 1; this.off.y = (this.off.y - T.f * dt / B[1]) % 1; this.off.z = (this.off.z + 0.5 * wind * T.d * dt / B[2]) % 1; u.uO.value.copy(this.off); const dx = look.x - cam.x, dz = look.z - cam.z, l = Math.hypot(dx, dz) || 1; u.uE.value.set(cam.x + dx / l * 10.5, cam.y + 2.2, cam.z + dz / l * 10.5); this.g.instanceCount = Math.round(this.n * T.n);
  }
}
