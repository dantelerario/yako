// Linea di guida: la traiettoria ideale stesa sull'asfalto, verde dove si può spingere, ambra e rossa dove bisogna frenare.

import * as THREE from 'three';
import { mat } from './shaders.js';

const N = 56, GAP = 2.6;
export class IdealLine {
  constructor() {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.A = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); this.B = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); for (const [n, a] of [['iA', this.A], ['iB', this.B]]) { a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); } g.instanceCount = 0; this.g = g; this.prof = new Map(); this.st = {};
    const m = mat({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6, // iA: x, y, z, yaw ; iB: frenata 0..1, distanza, pendenza
      vert: 'attribute vec4 iA, iB; varying vec2 vQ; varying vec2 vK; void main(){ float c = cos(iA.w), s = sin(iA.w); vec2 l = position.xz * vec2(.36, 1.02); vQ = position.xz; vK = iB.xy; gl_Position = projectionMatrix * viewMatrix * vec4(iA.x + l.x * c + l.y * s, iA.y + .045 + l.y * iB.z, iA.z - l.x * s + l.y * c, 1.); }',
      frag: 'varying vec2 vQ; varying vec2 vK; void main(){ float y = vQ.y + abs(vQ.x) * .55; float a = smoothstep(.72, .55, abs(y - .1)) * smoothstep(1., .82, abs(vQ.x)); vec3 c = mix(mix(vec3(.05,.85,.40), vec3(1.,.55,.05), smoothstep(.02, .42, vK.x)), vec3(1.,.05,.08), smoothstep(.40, .85, vK.x)); gl_FragColor = vec4(c * a * .95 * smoothstep(142., 60., vK.y) * smoothstep(4., 11., vK.y), 1.); }' });
    this.o = new THREE.Mesh(g, m); this.o.frustumCulled = false; this.o.renderOrder = 3; this.o.layers.set(1); this.o.visible = false;
  }
  hide() { this.o.visible = false; this.g.instanceCount = 0; }
  // only: mostra soltanto i tratti in cui si frena
  set(T, v, only) {
    const M = T.main, W = v.W; if (!W || W.cut) return this.hide(); const g = T.d.grip || 1, key = T.d.id + (T.rev ? '~' : '') + v.kind; let P = this.prof.get(key); if (!P) { if (this.prof.size > 6) this.prof.clear(); this.prof.set(key, P = T.speeds(v.S.g * 0.92 * g, 13.5 * g, v.S.v * 1.3)); }
    const sp = Math.max(0, v.speed), s0 = Math.ceil(W.s / GAP) * GAP; let n = 0, px = null; for (let k = 0; k < N; k++) { const s = s0 + k * GAP, i = M.at(Math.round(s / M.ds)), o = T.off[i] * 0.94, p = M.sample(s, o), y = T.height({ r: M, i, f: 0, d: o, s: ((s % M.len) + M.len) % M.len, cut: null }), e = s - W.s, q = Math.max(0, Math.min(1, (sp - P[i]) / 9)), yaw = px ? Math.atan2(p.x - px.x, p.z - px.z) : p.yaw, sl = px ? (y - px.y) / GAP : 0; if (!only || q > 0.02) { this.A.setXYZW(n, p.x, y, p.z, yaw); this.B.setXYZW(n, q, e, sl, 0); n++; } px = { x: p.x, z: p.z, y }; }
    this.g.instanceCount = n; this.o.visible = n > 0; this.A.needsUpdate = this.B.needsUpdate = true;
  }
}
