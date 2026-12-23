// Auto del giocatore: dinamica arcade su bagnato, urti contro muri, piloni e traffico.

import * as THREE from 'three';
import { clamp, damp, lerp, wrapAngle } from './config.js';
import { collidersNear, posts, onRoad, bounds } from './layout.js';

export const UP = { // potenziamenti: 0..3
  engine: [1, 1.12, 1.24, 1.38], tyres: [1, 1.14, 1.28, 1.42], cell: [1, 1.35, 1.7, 2.1]
};

export class Player {
  constructor() {
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.yaw = 0; this.yawV = 0; this.steer = 0; this.speed = 0; this.side = 0;
    this.boost = 1; this.boosting = false; this.rpm = 0.1; this.gear = 1; this.throttle = 0; this.brake = 0; this.slip = 0; this.drift = 0;
    this.pitch = 0; this.roll = 0; this.heave = 0; this.heaveV = 0; this.wheelA = 0; this.y = 0; this.hit = 0; this.lights = true; this.reverse = false; this.air = 0; this.up = { engine: 0, tyres: 0, cell: 0 };
    this.onHit = () => {};
  }
  place(x, z, yaw) { this.pos.set(x, 0, z); this.yaw = yaw; this.vel.set(0, 0, 0); this.yawV = 0; this.speed = this.side = 0; this.y = onRoad(x, z) ? 0 : 0.15; }
  fwd(o) { return o.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }

  step(dt, inp) {
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw), eng = UP.engine[this.up.engine], grip = UP.tyres[this.up.tyres];
    let vf = this.vel.x * s + this.vel.z * c, vl = this.vel.x * c - this.vel.z * s; // avanti, sinistra
    const vmax = 46 * (0.9 + 0.1 * eng), sp = Math.abs(vf);
    // sterzo: più lento e più stretto con la velocità
    const maxS = lerp(0.60, 0.085, Math.pow(clamp(sp / 46, 0, 1), 0.62)); this.steer = damp(this.steer, inp.steer * maxS, inp.steer ? 7.5 : 11, dt);
    const thr = inp.throttle, brk = inp.brake; this.boosting = inp.boost && thr > 0.1 && this.boost > 0.02 && vf > 3;
    this.boost = clamp(this.boost + (this.boosting ? -dt * 0.30 / UP.cell[this.up.cell] : dt * 0.055 * (1 + this.drift)), 0, 1);
    let a = 0; const top = vmax * (this.boosting ? 1.32 : 1);
    if (thr > 0) a += vf < -0.5 ? 16 * thr : thr * (this.boosting ? 15 : 9.4) * eng * Math.max(0, 1 - Math.pow(Math.max(vf, 0) / top, 1.7));
    if (brk > 0) a -= vf > 0.6 ? 17 * brk * lerp(1, grip, 0.5) : vf > -11 ? 7 * brk : 0;
    if (!thr && !brk) a -= Math.sign(vf) * Math.min(1.5 + sp * 0.045, sp / dt * 0.5);
    if (vf > top) a -= (vf - top) * 1.2; if (inp.hand) a -= Math.sign(vf) * Math.min(5.5, sp / dt * 0.5);
    vf += a * dt; this.reverse = vf < -0.4;
    // aderenza laterale
    // la rotazione non supera ciò che le gomme reggono; il freno a mano toglie il limite
    const hold = inp.hand ? 9 : (inp.throttle > 0.5 ? 15.5 : 18) * (0.6 + 0.4 * grip) / Math.max(sp, 6), want = clamp(vf * Math.tan(this.steer) / 2.75, -hold, hold), sliding = inp.hand || Math.abs(vl) > 4.2 / 1;
    const lat = (inp.hand ? 1.15 : sliding ? 2.7 : 7.2) * grip * (this.y > 0.05 ? 0.85 : 1);
    this.yawV = damp(this.yawV, want * (inp.hand && sp > 6 ? 1.75 : 1) + clamp(vl * 0.018, -0.3, 0.3) * (sliding ? -1 : 0), inp.hand ? 5 : 8, dt);
    const lim = inp.hand ? 2.5 : 1.9; this.yawV = clamp(this.yawV, -lim, lim);
    const keep = Math.exp(-lat * dt), lost = Math.abs(vl) * (1 - keep); vl *= keep; vf += Math.sign(vf) * lost * 0.12;
    this.yaw += this.yawV * dt;
    // la velocità resta nel mondo mentre l'auto ruota: è questo che fa scivolare la coda
    this.vel.set(s * vf + c * vl, 0, c * vf - s * vl);
    this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt;
    const s2 = Math.sin(this.yaw), c2 = Math.cos(this.yaw); this.speed = this.vel.x * s2 + this.vel.z * c2; this.side = this.vel.x * c2 - this.vel.z * s2;
    this.slip = clamp((Math.abs(this.side) - 2.9) / 5, 0, 1); this.drift = this.slip > 0.12 && Math.abs(this.speed) > 8 ? Math.min(1, this.drift + dt * 2) : Math.max(0, this.drift - dt * 3);
    this.throttle = damp(this.throttle, thr, 8, dt); this.brake = brk > 0 && vf > 0.5 ? brk : inp.hand ? 0.7 : 0;
    this.collide(dt);
    // assetto
    const ay = onRoad(this.pos.x, this.pos.z) ? 0 : 0.15, k = this.y; this.y = damp(this.y, ay, 22, dt); if (Math.abs(this.y - k) > 0.004) this.heaveV += (this.y - k) * 9;
    this.heaveV += (-this.heave * 160 - this.heaveV * 13) * dt; this.heave += this.heaveV * dt;
    this.pitch = damp(this.pitch, clamp(-a * 0.0032, -0.035, 0.045), 6, dt); this.roll = damp(this.roll, clamp(this.yawV * this.speed * 0.0040, -0.075, 0.075), 6, dt); this.wheelA += this.speed / 0.345 * dt;
    // cambio e giri, solo per il suono e il quadro
    const g = [0, 11, 19, 28, 38, 50, 70], v = Math.abs(this.speed); let G = 1; while (G < 6 && v > g[G]) G++; this.gear = G; const r = (v - g[G - 1] * 0.62) / (g[G] - g[G - 1] * 0.62); this.rpm = damp(this.rpm, clamp(0.14 + r * 0.8 + (thr ? 0.05 : 0), 0.12, 1), 9, dt);
    this.hit = Math.max(0, this.hit - dt * 2);
  }

  collide() {
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    for (const o of [1.4, 0, -1.4]) {
      const x = this.pos.x + s * o, z = this.pos.z + c * o, r = 0.98;
      for (const b of collidersNear(x, z)) { const px = clamp(x, b.x0, b.x1), pz = clamp(z, b.z0, b.z1); let dx = x - px, dz = z - pz, d = Math.hypot(dx, dz);
        if (d === 0) { const e = [x - b.x0, b.x1 - x, z - b.z0, b.z1 - z], m = Math.min(...e), i = e.indexOf(m); this.push(i === 0 ? -1 : i === 1 ? 1 : 0, i === 2 ? -1 : i === 3 ? 1 : 0, m + r, o, 'wall'); } else if (d < r) this.push(dx / d, dz / d, r - d, o, 'wall'); }
      for (const p of posts) { const dx = x - p.x, dz = z - p.z; if (Math.abs(dx) > 3 || Math.abs(dz) > 3) continue; const d = Math.hypot(dx, dz), R = r + p.r; if (d < R && d > 0) this.push(dx / d, dz / d, R - d, o, 'post'); }
    }
    this.pos.x = clamp(this.pos.x, bounds.x0 - 3, bounds.x1 + 3); this.pos.z = clamp(this.pos.z, bounds.z0 - 3, bounds.z1 + 3);
  }
  push(nx, nz, pen, arm, kind) {
    this.pos.x += nx * pen; this.pos.z += nz * pen; const vn = this.vel.x * nx + this.vel.z * nz; if (vn >= 0) return;
    const imp = -vn; this.vel.x += nx * imp * 1.28; this.vel.z += nz * imp * 1.28; const tx = -nz, tz = nx, vt = this.vel.x * tx + this.vel.z * tz; this.vel.x -= tx * vt * 0.06; this.vel.z -= tz * vt * 0.06;
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw); this.yawV += clamp((c * nx - s * nz) * arm * imp * 0.055, -1.2, 1.2);
    if (imp > 1.6) { this.hit = Math.min(1, imp / 12); this.heaveV += Math.min(0.5, imp * 0.03); this.onHit(imp, kind, nx, nz); }
  }
}
export { wrapAngle };
