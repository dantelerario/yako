// Disegna i mezzi guidati da persone e avversari: una mesh istanziata per modello, ruote che sterzano, luci e neon.

import * as THREE from 'three';
import { hex } from './config.js';
import { mat } from './shaders.js';
import { racerModel, tunedModel, carInstances, carLights } from './cars.js';
import { vehicle } from './vehicles.js';

const CAP = 10, m4 = new THREE.Matrix4(), w4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
const clip = (x, m) => Math.max(-m, Math.min(m, x)), cols = new Map(), col = c => { if (!cols.has(c)) cols.set(c, hex(c)); return cols.get(c); };

export class Fleet {
  constructor(scene, material) { this.scene = scene; this.mat = material; this.kinds = new Map(); this.lights = carLights(CAP + 2); scene.add(this.lights.pools, this.lights.glare); }
  kind(id, sig) { const key = id + (sig && sig !== '0000000' ? sig.slice(0, 5) + '0' + sig[6] : ''); if (!this.kinds.has(key)) { const M = tunedModel(id, vehicle(id), key === id ? null : sig), own = M.body.attributes.iPaint ? M.body.clone() : M.body, body = carInstances(own, this.mat, CAP), wheel = carInstances(M.wheel.attributes.iPaint ? M.wheel.clone() : M.wheel, this.mat, CAP * 4); this.scene.add(body, wheel); this.kinds.set(key, { M, body, wheel, n: 0 }); } return this.kinds.get(key); }
  // toglie le combinazioni provate in garage e non più in uso
  prune(all) { for (const [k, K] of this.kinds) if (/\d/.test(k) && (all || !K.n)) { this.scene.remove(K.body, K.wheel); for (const m of [K.body, K.wheel]) { m.geometry.dispose(); m.dispose(); } this.kinds.delete(k); } }
  // list: [{ v, paint, neon, blink, flicker, lamps }]
  draw(list, time) {
    const dt = Math.min(0.1, Math.max(0, time - (this.t ?? time))); this.t = time; for (const k of this.kinds.values()) k.n = 0; let n = 0;
    for (const it of list) {
      const v = it.v; if (it.flicker && Math.sin(time * 40) > 0.2) continue; const K = this.kind(v.kind, it.sig), M = K.M, i = K.n; if (i >= CAP) continue; K.n++; const y = v.h + v.heave * 0.35 + (M.hover ? M.hover + Math.sin(time * 3 + i) * 0.04 : 0), P = col(it.paint), N = col(it.neon), on = it.lamps === false ? 0 : 1;
      const sp = Math.abs(v.speed), hot = v.heat = Math.max(0, Math.min(1, (v.heat || 0) + (v.brake && sp > 7 ? 0.9 * dt : -0.42 * dt))), b1 = v.nb ?? (v.boosting ? 1 : 0), jig = Math.sin(time * 71 + i) * 0.0035 * b1 + Math.sin(time * 38 + i * 2) * 0.0012;
      // la scocca si muove più delle ruote: affonda in frenata, si siede in accelerazione, si corica in curva
      e.set(v.pitch + clip((v.lp || 0) * 0.75, 0.06) - 0.012 * b1, v.yaw, v.roll + clip((v.lr || 0) * 0.7, 0.07) + jig * 0.6); m4.compose(p.set(v.pos.x, y + jig, v.pos.z), q.setFromEuler(e), one); K.body.setMatrixAt(i, m4); let a = K.body.geometry.attributes; a.iPaint.setXYZW(i, P[0], P[1], P[2], 0.37 + i * 0.13); a.iNeon.setXYZ(i, N[0], N[1], N[2]); const gl = it.glow ?? 1; { const d = v.dmg; if (d) a.iDmg.setXYZW(i, d[0], d[1], d[2], d[3]); else a.iDmg.setXYZW(i, 0, 0, 0, 0); const k = it.skin; a.iSkin.setXYZ(i, k ? k[0] : 0, k ? k[1] : 0, k ? k[2] : 0); a.iSkin.needsUpdate = true; } a.iState.setXYZW(i, v.brake ? 1 : 0, it.blink || 0, on ? (v.reverse ? 2 : 1) : 0, gl);
      const up = Math.atan(v.slope || 0); if (v.air > 0.08) e.set(v.pitch, v.yaw, v.roll); else e.set(-up + (v.pitch + up) * 0.3, v.yaw, Math.atan(v.bank || 0)); m4.compose(p.set(v.pos.x, v.h, v.pos.z), q.setFromEuler(e), one); a = K.wheel.geometry.attributes; M.slots.forEach((s, k) => { const j = i * 4 + k; e.set(v.wheelA * 0.345 / M.r, s[2] > 0 ? v.steer * 1.15 : 0, 0); w4.compose(p.set(s[0], s[1] - (v.air > 0.08 ? 0.09 : 0), s[2]), q.setFromEuler(e), one).premultiply(m4); K.wheel.setMatrixAt(j, w4); a.iPaint.setXYZW(j, P[0], P[1], P[2], 0.4); a.iNeon.setXYZ(j, N[0], N[1], N[2]); a.iState.setXYZW(j, hot, 0, 1, gl); });
      const sh = Math.max(0, 1 - (v.y - v.gy) * 0.35); if (n < CAP + 2) this.lights.set(n++, v.pos.x, v.gy + v.curb, v.pos.z, v.yaw, v.S.hl, v.S.hw, v.brake, on * sh * (v.dmg ? 1 - 0.55 * Math.max(0, Math.min(1, (v.dmg[0] - 0.4) * 3)) : 1), M.yh, M.yt, N, (0.5 + 0.6 * (v.nb ?? (v.boosting ? 1 : 0)) + (v.padT > 0 ? 0.5 : 0)) * sh * gl, v.slope, v.bank);
    }
    for (const K of this.kinds.values()) { K.body.visible = K.wheel.visible = K.n > 0; K.body.count = K.n; K.wheel.count = K.M.slots.length ? K.n * 4 : 0; if (K.n) for (const m of [K.body, K.wheel]) { m.instanceMatrix.needsUpdate = true; for (const k of ['iPaint', 'iNeon', 'iState', 'iDmg']) m.geometry.attributes[k].needsUpdate = true; } }
    this.lights.commit(n);
  }
}

// Fantasma del miglior giro: la sagoma dell'auto come ologramma
export class Ghost {
  constructor(scene) { this.mat = mat({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vert: 'varying vec3 vP, vN; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }', frag: 'varying vec3 vP, vN; void main(){ vec3 V = normalize(cameraPosition - vP); float f = pow(1. - abs(dot(V, normalize(vN))), 1.5); float s = .6 + .4 * sin(vP.y * 40. - uTime * 9.); gl_FragColor = vec4(vec3(.25,.95,1.) * (.10 + .7 * f) * s, 1.); }' }); this.mesh = null; this.scene = scene; }
  show(kind) { this.hide(); this.mesh = new THREE.Mesh(racerModel(kind).body, this.mat); this.mesh.frustumCulled = false; this.scene.add(this.mesh); }
  hide() { if (this.mesh) { this.scene.remove(this.mesh); this.mesh = null; } }
  // rec: [t, x, z, y, yaw, ...] ogni 0,1 s
  set(rec, t) { if (!this.mesh) return; const n = rec.length / 4, k = t / 0.1, i = Math.floor(k); this.mesh.visible = t >= 0 && i < n - 1; if (!this.mesh.visible) return; const f = k - i, a = i * 4, b = a + 4; let dy = rec[b + 3] - rec[a + 3]; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); this.mesh.position.set(rec[a] + (rec[b] - rec[a]) * f, rec[a + 2] + (rec[b + 2] - rec[a + 2]) * f, rec[a + 1] + (rec[b + 1] - rec[a + 1]) * f); this.mesh.rotation.y = rec[a + 3] + dy * f; }
}
