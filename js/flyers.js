// Traffico in volo: mezzi veri che seguono i viali a mezz'aria, si inclinano in curva e lampeggiano.

import * as THREE from 'three';
import { rng, hex, clamp } from './config.js';
import { roads, N } from './layout.js';
import { racerModel, carInstances, carLights } from './cars.js';

const PAINT = [0xc8ccd2, 0x14161e, 0xd8a21a, 0x8a1420, 0x1a4a8a, 0xe8e8ea, 0x2a7a5a].map(hex), NEON = [0x19dfff, 0xff2d8f, 0xffb02a, 0x35ff9e, 0xb35cff].map(hex);
const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), p = new THREE.Vector3(), one = new THREE.Vector3(1.25, 1.25, 1.25), R = rng(8123);

export class Flyers {
  constructor(scene, material, n) {
    this.n = n; const g = racerModel('zero').body.clone(); for (const k of ['iPaint', 'iState', 'iNeon', 'iDmg', 'iSkin']) if (g.attributes[k]) g.deleteAttribute(k); this.mesh = carInstances(g, material, n); this.lights = carLights(n); this.lights.pools.visible = false; scene.add(this.mesh, this.lights.glare); this.scene = scene;
    this.list = Array.from({ length: n }, (_, i) => { const a = i % 2, r = 1 + R.int(0, N - 3), k = 1 + R.int(0, N - 3), d = R.chance(0.5) ? 1 : -1, c = roads[a][r].c, o = roads[1 - a][k].c + R.range(-40, 40), f = { i: a ? r : k, j: a ? k : r, a, d, lane: R.range(2.5, 4.5), y: 13 + R.int(0, 3) * 5 + R() * 3, v: R.range(13, 24), yaw: a ? (d > 0 ? 0 : Math.PI) : d * Math.PI / 2, roll: 0, x: a ? c : o, z: a ? o : c, pa: R.pick(PAINT), ne: R.pick(NEON), s: R() }; f.h = f.y; this.next(f); return f; });
  }
  // prossimo incrocio: dritto quasi sempre, a volte si gira
  next(f) { const turn = R.chance(0.3); if (turn) { f.a = 1 - f.a; f.d = R.chance(0.5) ? 1 : -1; } const k = f.a ? 'j' : 'i'; if (f[k] + f.d < 0 || f[k] + f.d > N - 1) f.d = -f.d; f[k] += f.d; if (R.chance(0.35)) f.y = clamp(f.y + R.range(-5, 5), 13, 32); }
  update(dt, time, cam, show) {
    this.mesh.visible = this.lights.glare.visible = show; if (!show) return; const A = this.mesh.geometry.attributes; let k = 0;
    for (const f of this.list) {
      const tx = roads[1][f.i].c + (f.a ? f.lane * f.d * -1 : 0), tz = roads[0][f.j].c + (f.a ? 0 : f.lane * f.d), dx = tx - f.x, dz = tz - f.z, D = Math.hypot(dx, dz); if (D < 11) { this.next(f); }
      let h = Math.atan2(dx, dz) - f.yaw; h = Math.atan2(Math.sin(h), Math.cos(h)); const w = clamp(h * 1.9, -1.15, 1.15), slow = 1 - 0.45 * Math.min(1, Math.abs(h)); f.yaw += w * dt; f.roll += (-w * 0.42 - f.roll) * Math.min(1, dt * 2.5); f.h += clamp(f.y - f.h, -2, 2) * dt * 0.6; f.x += Math.sin(f.yaw) * f.v * slow * dt; f.z += Math.cos(f.yaw) * f.v * slow * dt;
      if (Math.abs(f.x - cam.x) + Math.abs(f.z - cam.z) > 420) continue; const y = f.h + Math.sin(time * 0.9 + f.s * 30) * 0.35; e.set(-0.03 + Math.sin(time * 0.7 + f.s * 9) * 0.02, f.yaw, f.roll); this.mesh.setMatrixAt(k, m4.compose(p.set(f.x, y, f.z), q.setFromEuler(e), one)); A.iPaint.setXYZW(k, ...f.pa, 0.3 + f.s * 0.5); A.iNeon.setXYZ(k, ...f.ne); A.iState.setXYZW(k, Math.abs(h) > 0.5 ? 1 : 0, 0, 1, 1); this.lights.set(k, f.x, y, f.z, f.yaw, 2.4, 1.0, 0, 1, 0.55, 0.8, f.ne, 0, 0, 0); k++;
    }
    this.mesh.count = k; this.mesh.instanceMatrix.needsUpdate = true; for (const n of ['iPaint', 'iNeon', 'iState']) A[n].needsUpdate = true; this.lights.commit(k);
  }
  dispose() { this.scene.remove(this.mesh, this.lights.glare); this.mesh.geometry.dispose(); this.mesh.dispose(); }
}
