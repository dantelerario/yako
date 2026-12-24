// Erba, felci e pennacchi di susuki lungo le strade fuori città: un tappeto che si riempie attorno a chi guida e si piega col vento.

import * as THREE from 'three';
import { rng, clamp } from './config.js';
import { mat } from './shaders.js';
import { SEA, terrain, nearWays, landZone, paddy, fbm, VOLC } from './world.js';

const CELL = 7, N = 13, REACH = (N - 1) / 2 * CELL;
// colore, altezza, quanta ne cresce, quota di pennacchi
const KIND = {
  shio: [[0.20, 0.25, 0.08], 0.74, 1, 0.20], tengu: [[0.12, 0.20, 0.07], 0.62, 0.95, 0.04], tanada: [[0.24, 0.28, 0.07], 0.74, 1, 0.10],
  yuki: [[0.40, 0.40, 0.38], 0.50, 0.34, 0.30], jigoku: [[0.26, 0.17, 0.08], 0.60, 0.46, 0.25], ryu: [[0.17, 0.24, 0.12], 0.76, 1, 0.14]
};

export class Grass {
  constructor(per) {
    this.per = per; const n = N * N * per, g = new THREE.InstancedBufferGeometry(), p = [], ix = [], R = rng(91);
    for (let b = 0; b < 4; b++) { const a = b * 1.571 + R() * 0.9, ox = (R() - 0.5) * 0.34, h = 0.7 + R() * 0.5, o = p.length / 4; for (const [s, t] of [[-1, 0], [1, 0], [-1, 0.36], [1, 0.36], [-1, 0.72], [1, 0.72], [0, 1]]) p.push(s, t * h, a, ox); ix.push(o, o + 1, o + 3, o, o + 3, o + 2, o + 2, o + 3, o + 5, o + 2, o + 5, o + 4, o + 4, o + 5, o + 6); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(p.length / 4 * 3), 3)); g.setAttribute('aB', new THREE.Float32BufferAttribute(p, 4)); g.setIndex(ix);
    this.A = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); this.B = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); this.C = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); for (const a of [this.A, this.B, this.C]) a.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iA', this.A); g.setAttribute('iB', this.B); g.setAttribute('iC', this.C); g.instanceCount = n;
    this.u = { uC: { value: new THREE.Vector2() }, uW: { value: 1 } };
    const m = mat({ uniforms: this.u, side: THREE.DoubleSide,
      vert: `attribute vec4 aB, iA, iB; attribute vec3 iC; uniform vec2 uC; uniform float uW; varying vec3 vP, vC; varying vec2 vT;
        void main(){ float t = aB.y, sc = iA.w * smoothstep(${REACH.toFixed(1)}, ${(REACH * 0.72).toFixed(1)}, length(iA.xz - uC)); float a = aB.z + iB.w * 6.2832, plume = step(.5, iB.x);
          float w = mix(mix(.040, .0, t * t), t < .5 ? .008 : t < .9 ? .030 : .0, plume) * (1. + .6 * fract(iB.w * 7.)); float lean = (.16 + .34 * fract(iB.w * 13.)) * t * t, gust = texture2D(uNoise, iA.xz * .011 - uTime * .045 * uW).r, sway = (sin(uTime * (2.1 + uW) + iB.w * 30. + iA.x * .4) * .07 + (gust - .35) * .55) * uW * t * t;
          vec2 d = vec2(sin(a), cos(a)), s = vec2(d.y, -d.x); vec2 xz = d * lean + s * aB.x * w + vec2(aB.w, .16 * cos(aB.z * 5.)); vec3 p = iA.xyz + vec3(xz.x, t, xz.y) * sc + vec3(.84, -.35 * abs(sway), .54) * vec3(sway, 1., sway) * sc;
          vP = p; vC = mix(iC * .16, iC, smoothstep(.05, .85, t)); if (plume > .5) vC = mix(vC, vec3(.30,.24,.17), smoothstep(.42, .75, t)); vT = vec2(t, plume); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); if (sc < .03) gl_Position = vec4(2., 2., 2., 1.); }`,
      frag: `varying vec3 vP, vC; varying vec2 vT; void main(){ vec3 V = normalize(cameraPosition - vP), up = vec3(0.,1.,0.), H = vP - uHeadP; float d = length(H); vec3 h = headAt(vP, -H / max(d, .1)); vec3 c = vC * (lightAt(vP, up) * 1.25 + h * (.55 + .8 * vT.x)) + envAt(vP, reflect(-V, up)) * .035 * vT.x; gl_FragColor = vec4(fogIt(c, vP), 1.); }` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.layers.set(1); this.slots = new Array(N * N).fill(null); this.mesh.visible = false;
  }
  fill(i, j, k) {
    const { A, B, C, per } = this, R = rng(((i + 900) * 7919 + (j + 900) * 104729) >>> 0), x0 = i * CELL, z0 = j * CELL;
    for (let q = 0; q < per; q++) {
      const at = k * per + q, x = x0 + R() * CELL, z = z0 + R() * CELL, r1 = R(), r2 = R(), r3 = R(); let s = 0; const K = KIND[landZone(x, z)];
      if (Math.max(Math.abs(x), Math.abs(z)) > 676 && r1 < K[2]) { let near = 99; nearWays(x, z, (r, a, f, d) => { near = Math.min(near, Math.abs(d) - r.w[a]); }); const y = terrain(x, z), m = fbm(x / 17 + 9, z / 17, 2); if (near > 1.1 && y > SEA + 1.2 && paddy(x, z) < 0.5 && Math.hypot(x - VOLC.x, z - VOLC.z) > 250 && m > -0.34) { s = K[1] * (0.6 + r2 * 0.8) * (0.8 + clamp(m, -0.3, 0.6)) * (near < 3 ? 0.62 : 1); const pl = r3 < K[3] && near > 2.2; if (pl) s *= 1.9; A.setXYZW(at, x, y - 0.04, z, s); B.setXYZW(at, pl ? 1 : 0, 0, 0, R()); const v = 0.7 + r2 * 0.7, dry = m > 0.28 ? 0.5 : 0; C.setXYZ(at, K[0][0] * v * (1 + dry), K[0][1] * v, K[0][2] * v); } }
      if (!s) A.setXYZW(at, x, -99, z, 0);
    }
  }
  update(x, z, budget, wind) {
    const on = Math.max(Math.abs(x), Math.abs(z)) > 640; this.mesh.visible = on; if (!on) return; this.u.uC.value.set(x, z); this.u.uW.value = wind; const ci = Math.floor(x / CELL), cj = Math.floor(z / CELL), h = (N - 1) / 2, miss = [];
    for (let i = ci - h; i <= ci + h; i++) for (let j = cj - h; j <= cj + h; j++) { const k = (((i % N) + N) % N) * N + (((j % N) + N) % N), id = i * 4096 + j; if (this.slots[k] !== id) miss.push([(i + 0.5 - x / CELL) ** 2 + (j + 0.5 - z / CELL) ** 2, i, j, k, id]); }
    if (!miss.length) return; if (miss.length < 90) miss.sort((a, b) => a[0] - b[0]); else budget = 999; for (const [, i, j, k, id] of miss.splice(0, budget)) { this.slots[k] = id; this.fill(i, j, k); for (const [a, w] of [[this.A, 4], [this.B, 4], [this.C, 3]]) { a.addUpdateRange(k * this.per * w, this.per * w); a.needsUpdate = true; } }
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
