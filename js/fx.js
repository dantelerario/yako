// Effetti: acqua sollevata dalle ruote, vapore dai tombini, colonne di luce, percorso sull'asfalto.

import * as THREE from 'three';
import { rng } from './config.js';
import { mat } from './shaders.js';
import { roads, N } from './layout.js';

const quadGeo = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };

export class Spray {
  constructor(n = 420) {
    this.n = n; this.i = 0; this.p = new Float32Array(n * 3); this.v = new Float32Array(n * 3); this.l = new Float32Array(n); this.t = new Float32Array(n).fill(1); this.s = new Float32Array(n); this.c = new Float32Array(n);
    const g = quadGeo(); this.A = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); this.B = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); for (const a of [this.A, this.B]) a.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iA', this.A); g.setAttribute('iB', this.B); g.instanceCount = n;
    const m = mat({ transparent: true, depthWrite: false,
      vert: `attribute vec4 iA, iB; varying vec2 vQ; varying vec3 vC; varying float vA, vS; void main(){ vQ = position.xy; vS = iB.w; vec4 q = viewMatrix * vec4(iA.xyz, 1.); float a = iB.w * 40.; vec2 o = mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy; q.xy += o * iA.w; vA = iB.x; vC = neonAt(iA.xyz, 1.5) * 1.1 + skyTone(.6) * 2.2 + vec3(1.,.06,.04) * max(iB.y, 0.) + vec3(.012); if (iB.y < 0.) vC *= .16; gl_Position = projectionMatrix * q; if (iB.x < .003) gl_Position = vec4(2.,2.,2.,1.); }`,
      frag: `varying vec2 vQ; varying vec3 vC; varying float vA, vS; void main(){ float r = dot(vQ, vQ); if (r > 1.) discard; float n = texture2D(uNoise, vQ * .16 + vS * 3.).b; float a = (1. - r) * (1. - r) * smoothstep(.25,.75,n) * vA; gl_FragColor = vec4(vC, a); }` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 15; this.mesh.layers.set(1);
  }
  emit(x, y, z, vx, vy, vz, size, life, red = 0) { const i = this.i = (this.i + 1) % this.n, k = i * 3; this.p[k] = x; this.p[k + 1] = y; this.p[k + 2] = z; this.v[k] = vx; this.v[k + 1] = vy; this.v[k + 2] = vz; this.s[i] = size; this.l[i] = life; this.t[i] = 0; this.c[i] = red; (this.f ||= new Float32Array(this.n))[i] = y - 0.12; }
  update(dt) {
    for (let i = 0; i < this.n; i++) { const k = i * 3; this.t[i] += dt / Math.max(this.l[i], 0.01); if (this.t[i] >= 1) { this.B.setX(i, 0); continue; } const f = Math.exp(-2.4 * dt); this.v[k] *= f; this.v[k + 2] *= f; this.v[k + 1] -= this.c[i] < 0 ? -1.4 * dt : 3.2 * dt; this.p[k] += this.v[k] * dt; this.p[k + 1] = Math.max(this.f[i], this.p[k + 1] + this.v[k + 1] * dt); this.p[k + 2] += this.v[k + 2] * dt; const t = this.t[i]; this.A.setXYZW(i, this.p[k], this.p[k + 1], this.p[k + 2], this.s[i] * (0.5 + 2.1 * t)); this.B.setXYZW(i, 0.34 * (1 - t) * Math.min(1, t * 9), this.c[i] * (1 - t), 0, (i * 0.37) % 1); }
    this.A.needsUpdate = this.B.needsUpdate = true;
  }
}

export function buildSteam() {
  const R = rng(31), a = []; for (let i = 0; i < N; i++) for (let j = 0; j < N - 1; j++) { const v = roads[1][i], h0 = roads[0][j], h1 = roads[0][j + 1]; if (R.chance(0.55)) { const x = v.c + R.range(-0.4, 0.4) * v.hw, z = R.range(h0.c + h0.hw + 10, h1.c - h1.hw - 10); for (let k = 0; k < 7; k++) a.push(x, z, k / 7, R()); } if (R.chance(0.45)) { const v2 = roads[0][i], a0 = roads[1][j], a1 = roads[1][j + 1], z = v2.c + R.range(-0.4, 0.4) * v2.hw, x = R.range(a0.c + a0.hw + 10, a1.c - a1.hw - 10); for (let k = 0; k < 7; k++) a.push(x, z, k / 7, R()); } }
  const g = quadGeo(); g.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(a), 4)); g.instanceCount = a.length / 4;
  const m = mat({ transparent: true, depthWrite: false, vert: `attribute vec4 iA; varying vec2 vQ; varying vec3 vC; varying float vA; varying vec2 vS; void main(){ float t = fract(uTime * .16 + iA.z); vec3 p = vec3(iA.x, .1 + t * 4.6, iA.y) + vec3(sin(uTime * .4 + iA.w * 9.) * .5 + t * 1.6, 0., t * .8) * t; float D = length(p - cameraPosition); vec4 q = viewMatrix * vec4(p, 1.); q.xy += position.xy * (.35 + 1.75 * t); vQ = position.xy; vS = vec2(iA.w, t); vA = .30 * smoothstep(0.,.12,t) * pow(1. - t, 1.4) * smoothstep(1.5, 6., D) * exp(-D * .010); vC = neonAt(p, 1.5) * 1.0 + skyTone(.5) * 2. + headAt(p, normalize(uHeadP - p)) * .30; gl_Position = projectionMatrix * q; if (D > 190.) gl_Position = vec4(2.,2.,2.,1.); }`,
    frag: `varying vec2 vQ; varying vec3 vC; varying float vA; varying vec2 vS; void main(){ float r = dot(vQ, vQ); if (r > 1.) discard; float n = texture2D(uNoise, vQ * .14 + vS.x * 5. - vec2(0., vS.y * .3)).g; gl_FragColor = vec4(vC, vA * (1. - r) * smoothstep(.28,.70,n) * 1.5); }` });
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 14; o.layers.set(1); return o;
}

// Colonna di luce che segna ritiri e consegne
export class Beacon {
  constructor() {
    const g = new THREE.CylinderGeometry(1, 1, 1, 40, 1, true); g.translate(0, 0.5, 0); this.u = { uCol: { value: new THREE.Color(1, 0.6, 0.1) }, uA: { value: 1 }, uY: { value: 0 } };
    const m = mat({ uniforms: this.u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, vert: 'varying vec3 vP; varying vec2 vQ; void main(){ vQ = uv; vP = (modelMatrix * vec4(position,1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP,1.); }',
      frag: 'uniform vec3 uCol; uniform float uA, uY; varying vec3 vP; varying vec2 vQ; void main(){ float y = max(vP.y - uY, 0.); float a = exp(-y * .085) * .42 + exp(-y * 2.2) * 2.2; a += smoothstep(.16,.0, abs(fract(y * .22 - uTime * .35) - .5) * 2.) * .5 * exp(-y * .16); a *= .8 + .2 * sin(vQ.x * 125.7); float d = length(vP - cameraPosition); gl_FragColor = vec4(uCol * a * uA * smoothstep(2., 9., d) * exp(-d * .0022), 1.); }' });
    this.o = new THREE.Mesh(g, m); this.o.scale.set(4.2, 70, 4.2); this.o.frustumCulled = false; this.o.renderOrder = 10; this.o.visible = false;
  }
  show(x, z, col, r = 4.2, y = 0) { this.o.position.set(x, y, z); this.u.uY.value = y; this.o.scale.set(r, 70, r); this.u.uCol.value.setRGB(...col); this.o.visible = true; }
  hide() { this.o.visible = false; }
}

// Frecce del navigatore stese sull'asfalto
export class RouteLine {
  constructor() {
    this.max = 70; const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.A = new THREE.InstancedBufferAttribute(new Float32Array(this.max * 4), 4); this.A.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iA', this.A); this.Y = new THREE.InstancedBufferAttribute(new Float32Array(this.max * 2), 2); this.Y.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iY', this.Y); g.instanceCount = 0; this.g = g;
    const m = mat({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6, vert: 'attribute vec4 iA; attribute vec2 iY; varying vec2 vQ; varying float vD; void main(){ float c = cos(iA.z), s = sin(iA.z); vec2 l = position.xz * vec2(.62,.62); vQ = position.xz; vD = iA.w; gl_Position = projectionMatrix * viewMatrix * vec4(iA.x + l.x * c + l.y * s, .035 + iY.x + l.y * iY.y, iA.y - l.x * s + l.y * c, 1.); }',
      frag: 'varying vec2 vQ; varying float vD; void main(){ float y = vQ.y + abs(vQ.x) * .85 - .25; float a = smoothstep(.30,.20, abs(y)) * smoothstep(1.,.9, abs(vQ.x)); float p = .35 + .65 * smoothstep(.0,.35, fract(vD * .035 - uTime * .9)) * smoothstep(1.,.5, fract(vD * .035 - uTime * .9)); gl_FragColor = vec4(vec3(.10,.95,.85) * a * p * 1.25 * smoothstep(170., 60., vD) * smoothstep(3., 9., vD), 1.); }' });
    this.o = new THREE.Mesh(g, m); this.o.frustumCulled = false; this.o.renderOrder = 3; this.o.layers.set(1);
  }
  set(path, x, z) { // path: punti del navigatore dal giocatore alla meta
    let n = 0, acc = 0, next = 6; if (path) for (let i = 1; i < path.length && n < this.max; i++) { const a = path[i - 1], b = path[i], dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz) || 1, yaw = Math.atan2(dx, dz), ox = Math.cos(yaw) * 2, oz = -Math.sin(yaw) * 2; while (next < acc + L && n < this.max) { const t = (next - acc) / L; const ya = a.y || 0, yb = b.y || 0; this.Y.setXY(n, ya + (yb - ya) * t + (ya || yb ? 0.12 : 0), (yb - ya) / L); this.A.setXYZW(n++, a.x + dx * t + ox, a.z + dz * t + oz, yaw, next); next += 2.6; } acc += L; if (acc > 175) break; } void x; void z;
    this.g.instanceCount = n; this.A.needsUpdate = this.Y.needsUpdate = true; this.o.visible = n > 0;
  }
}
