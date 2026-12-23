// Dinamica dei veicoli: arcade su bagnato, con salti, urti contro muri, barriere, ostacoli e altre auto.

import * as THREE from 'three';
import { clamp, damp, lerp, wrapAngle } from './config.js';
import { collidersNear, posts, onRoad, bounds } from './layout.js';
import { vehicle } from './vehicles.js';

export const UP = { engine: [1, 1.10, 1.20, 1.32], tyres: [1, 1.10, 1.20, 1.30], cell: [1, 1.35, 1.7, 2.1] }; // potenziamenti, solo in città
const G = 24;

export class Vehicle {
  constructor(id = 'kuroi') {
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.up = { engine: 0, tyres: 0, cell: 0 }; this.lights = true; this.id = 0; this.setKind(id); this.clear();
    this.onHit = () => {}; this.onLand = () => {}; this.onPad = () => {};
  }
  setKind(id) { this.S = vehicle(id); this.kind = this.S.id; }
  clear() {
    this.vel.set(0, 0, 0); this.yaw = this.yaw || 0; this.yawV = 0; this.steer = 0; this.speed = 0; this.side = 0; this.boost = 1; this.boosting = false; this.rpm = 0.1; this.gear = 1; this.throttle = 0; this.brake = 0; this.slip = 0; this.drift = 0;
    this.pitch = 0; this.roll = 0; this.heave = 0; this.heaveV = 0; this.wheelA = 0; this.y = 0; this.gy = 0; this.vy = 0; this.curb = 0; this.air = 0; this.hit = 0; this.reverse = false; this.padT = 0; this.wet = 0; this.st = { i: -1 }; this.stF = { i: -1 }; this.stR = { i: -1 }; this.W = null; this.spin = 0; this.near = 0;
  }
  place(x, z, yaw, y = 0) { this.clear(); this.pos.set(x, 0, z); this.yaw = yaw; this.gy = y; this.y = y; this.curb = onRoad(x, z) || y > 1 ? 0 : 0.15; }
  get h() { return this.y + this.curb; } // quota delle ruote

  // R: null in città, altrimenti { track, time } in gara
  step(dt, inp, R = null) {
    const S = this.S, city = !R, eng = city ? UP.engine[this.up.engine] : 1, tyr = city ? UP.tyres[this.up.tyres] : 1, cell = (city ? UP.cell[this.up.cell] : 1) * S.t;
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw); let vf = this.vel.x * s + this.vel.z * c, vl = this.vel.x * c - this.vel.z * s;
    const fly = this.air > 0.05, sp = Math.abs(vf), vmax = S.v * (0.9 + 0.1 * eng), wet = this.wet > 0 ? 0.62 : 1;
    const maxS = lerp(0.62, 0.095, Math.pow(clamp(sp / 46, 0, 1), 0.62)) * S.s; this.steer = damp(this.steer, inp.steer * maxS, inp.steer ? 8.5 * S.s : 12, dt);
    const thr = inp.throttle, brk = inp.brake; this.boosting = inp.boost && thr > 0.1 && this.boost > 0.02 && vf > 3 && !fly;
    this.boost = clamp(this.boost + (this.boosting ? -dt * 0.30 / cell : dt * 0.062 * (1 + this.drift)), 0, 1);
    let a = 0; const pad = this.padT > 0, top = vmax * (this.boosting ? 1.26 : 1) * (pad ? 1.24 : 1); this.padT = Math.max(0, this.padT - dt); this.wet = Math.max(0, this.wet - dt);
    if (!fly) {
      if (thr > 0) a += vf < -0.5 ? 18 * thr : thr * (S.a * eng + (this.boosting ? 7 : 0) + (pad ? 22 : 0)) * Math.max(0, 1 - Math.pow(Math.max(vf, 0) / top, 2.2)) * (wet < 1 ? 0.8 : 1);
      if (brk > 0) a -= vf > 0.6 ? 19 * brk * lerp(1, tyr, 0.5) * wet : vf > -12 ? 8 * brk : 0;
      if (!thr && !brk) a -= Math.sign(vf) * Math.min(1.6 + sp * 0.05, sp / dt * 0.5); if (vf > top) a -= (vf - top) * 1.3; if (inp.hand) a -= Math.sign(vf) * Math.min(5.5, sp / dt * 0.5); if (wet < 1) a -= sp * 0.10;
    }
    vf += a * dt; this.reverse = vf < -0.4; const grip = S.g / 17 * tyr * wet;
    // la rotazione non supera ciò che le gomme reggono; il freno a mano toglie il limite
    const hold = inp.hand ? 9 : (thr > 0.5 ? S.g : S.g * 1.14) * tyr * wet / Math.max(sp, 6), want = clamp(vf * Math.tan(this.steer) / 2.6, -hold, hold), sliding = inp.hand || Math.abs(vl) > 4.6;
    const lat = (inp.hand ? 1.15 : sliding ? S.k * 0.40 : S.k) * grip;
    if (fly) this.yawV *= Math.exp(-0.5 * dt); else { this.yawV = damp(this.yawV, want * (inp.hand && sp > 6 ? 1.8 : 1) - clamp(vl * 0.018, -0.3, 0.3) * (sliding ? 1 : 0), inp.hand ? 5 : 9, dt); if (this.spin > 0) this.spin -= dt; else this.yawV = clamp(this.yawV, inp.hand ? -2.6 : -2.1, inp.hand ? 2.6 : 2.1); }
    if (!fly) { const keep = Math.exp(-lat * dt), lost = Math.abs(vl) * (1 - keep); vl *= keep; vf += Math.sign(vf) * lost * 0.12; }
    this.yaw += this.yawV * dt; this.vel.set(s * vf + c * vl, 0, c * vf - s * vl); this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt;
    const s2 = Math.sin(this.yaw), c2 = Math.cos(this.yaw); this.speed = this.vel.x * s2 + this.vel.z * c2; this.side = this.vel.x * c2 - this.vel.z * s2;
    this.slip = fly ? 0 : clamp((Math.abs(this.side) - 2.6) / 5, 0, 1); this.drift = this.slip > 0.12 && Math.abs(this.speed) > 8 ? Math.min(1, this.drift + dt * 2) : Math.max(0, this.drift - dt * 3);
    this.throttle = damp(this.throttle, thr, 8, dt); this.brake = brk > 0 && vf > 0.5 ? brk : inp.hand ? 0.7 : 0;
    const ground = R ? this.onRace(dt, R) : (this.collide(), 0); this.vertical(dt, ground, a, inp);
    const g = [0, 11, 19, 28, 38, 50, 74], v = Math.abs(this.speed); let Q = 1; while (Q < 6 && v > g[Q]) Q++; this.gear = Q; const r = (v - g[Q - 1] * 0.62) / (g[Q] - g[Q - 1] * 0.62); this.rpm = damp(this.rpm, clamp(0.14 + r * 0.8 + (thr ? 0.05 : 0) + (fly ? 0.25 : 0), 0.12, 1), 9, dt); this.hit = Math.max(0, this.hit - dt * 2);
  }
  // salti, atterraggi e molleggio
  vertical(dt, gy, a) {
    const sp = Math.abs(this.speed), gv = clamp((gy - this.gy) / dt, -24, 0.4 * sp + 0.6); this.gy = gy; this.vy -= G * dt; const ny = this.y + this.vy * dt;
    if (ny <= gy) { const hitV = gv - this.vy; if (this.air > 0.18 && hitV > 2) { this.heaveV -= Math.min(4.5, hitV * 0.45); this.onLand(hitV, this.air); } this.air = 0; this.y = gy; this.vy = gv; } else { this.y = ny; if (ny - gy > 0.05) this.air += dt; }
    const road = this.y > 1 || onRoad(this.pos.x, this.pos.z), k = this.curb; this.curb = damp(this.curb, road ? 0 : 0.15, 22, dt); if (Math.abs(this.curb - k) > 0.004) this.heaveV += (this.curb - k) * 9;
    this.heaveV += (-this.heave * 170 - this.heaveV * 9) * dt; this.heave = clamp(this.heave + this.heaveV * dt, -0.16, 0.22);
    const nose = this.air > 0.08 ? clamp(-this.vy * 0.035, -0.22, 0.26) : -Math.atan2(gv, Math.max(sp, 4)) + clamp(-a * 0.0055, -0.06, 0.075); this.pitch = damp(this.pitch, nose, this.air ? 5 : 9, dt); this.roll = damp(this.roll, this.air > 0.08 ? this.roll : clamp(this.yawV * this.speed * 0.0062, -0.13, 0.13), 7, dt); this.wheelA += this.speed / 0.345 * dt;
  }

  // ---- in gara: barriere, rampe, pedane, pozzanghere, ostacoli
  onRace(dt, R) {
    const T = R.track, r = this.S.hw, L = this.S.hl - 0.75; this.st.y = this.stF.y = this.stR.y = this.y; let s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    for (const [st, o] of [[this.stF, L], [this.stR, -L]]) { const w = T.where(this.pos.x + s * o, this.pos.z + c * o, st), lim = r - w.in; if (lim > 0) { const e = -Math.sign(w.d), nx = w.r.tz[w.i] * e, nz = -w.r.tx[w.i] * e; this.push(nx, nz, Math.min(lim, 1.2), o, 'wall'); } }
    const W = this.W = T.where(this.pos.x, this.pos.z, this.st), low = this.y - this.gy < 0.5;
    if (low && !W.cut) {
      for (const p of T.pads) { const e = T.main.closedDelta(W.s, p.s); if (Math.abs(e) < 2.6 && Math.abs(W.d - p.d) < 2.3 && this.padT < 0.35) { if (this.padT <= 0) { this.onPad(); this.boost = Math.min(1, this.boost + 0.12); } this.padT = 0.75; } }
      for (const p of T.puddles) { const e = T.main.closedDelta(W.s, p.s); if (Math.abs(e) < 5.5 && Math.abs(W.d - p.d) < p.w * 0.8) this.wet = 0.22; }
      for (const p of T.steam) { const st = steamState(p, R.time); if (st.on && Math.abs(T.main.closedDelta(W.s, p.s)) < 2 && Math.abs(W.d - p.d) < 2) { this.vy = Math.max(this.vy, 7.6); this.y += 0.06; this.air = Math.max(this.air, 0.06); this.yawV += (this.pos.x * 7 % 1 - 0.5) * 0.5; this.onPad('steam'); } }
    }
    for (const m of T.movers) this.strike(moverState(m, R.time, T), dt);
    return T.height(W);
  }
  strike(m) {
    if (!m.on || this.y > (m.h || 3)) return; const dx = this.pos.x - m.x, dz = this.pos.z - m.z; if (Math.abs(dx) + Math.abs(dz) > m.R + 6) return; const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    for (const o of [this.S.hl - 0.8, 0, -(this.S.hl - 0.8)]) {
      const x = this.pos.x + s * o, z = this.pos.z + c * o, r = this.S.hw; let nx, nz, pen;
      if (m.r) { const ex = x - m.x, ez = z - m.z, d = Math.hypot(ex, ez) || 1; pen = m.r + r - d; nx = ex / d; nz = ez / d; }
      else { const ms = Math.sin(m.yaw), mc = Math.cos(m.yaw), ex = x - m.x, ez = z - m.z, f = ex * ms + ez * mc, l = ex * mc - ez * ms, qf = clamp(f, -m.hl, m.hl), ql = clamp(l, -m.hw, m.hw); let df = f - qf, dl = l - ql, d = Math.hypot(df, dl); if (d === 0) { dl = Math.sign(l) || 1; d = 1; pen = m.hw - Math.abs(l) + r; df = 0; } else pen = r - d; df /= d; dl /= d; nx = df * ms + dl * mc; nz = df * mc - dl * ms; }
      if (pen <= 0) continue; this.pos.x += nx * pen; this.pos.z += nz * pen; const vn = (this.vel.x - m.vx) * nx + (this.vel.z - m.vz) * nz; if (vn < 0) { const J = -vn * (1.35 / Math.sqrt(Math.max(this.S.m, 0.8))); this.vel.x += nx * J; this.vel.z += nz * J; if (-vn > 2) { this.spin = 0.7; this.yawV += clamp((c * nx - s * nz) * o * -vn * 0.10, -4, 4); this.vy = Math.max(this.vy, Math.min(4.5, -vn * 0.22)); this.hit = Math.min(1, -vn / 12); this.onHit(-vn, 'mover', nx, nz); } }
    }
  }

  // ---- in città: palazzi e pali
  collide() {
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw), L = Math.max(0.8, this.S.hl - 0.85), r = this.S.hw + 0.01;
    for (const o of [L, 0, -L]) {
      const x = this.pos.x + s * o, z = this.pos.z + c * o;
      for (const b of collidersNear(x, z)) { const px = clamp(x, b.x0, b.x1), pz = clamp(z, b.z0, b.z1); let dx = x - px, dz = z - pz, d = Math.hypot(dx, dz);
        if (d === 0) { const e = [x - b.x0, b.x1 - x, z - b.z0, b.z1 - z], m = Math.min(...e), i = e.indexOf(m); this.push(i === 0 ? -1 : i === 1 ? 1 : 0, i === 2 ? -1 : i === 3 ? 1 : 0, m + r, o, 'wall'); } else if (d < r) this.push(dx / d, dz / d, r - d, o, 'wall'); }
      for (const p of posts) { const dx = x - p.x, dz = z - p.z; if (Math.abs(dx) > 3 || Math.abs(dz) > 3) continue; const d = Math.hypot(dx, dz), R = r + p.r; if (d < R && d > 0) this.push(dx / d, dz / d, R - d, o, 'post'); }
    }
    this.pos.x = clamp(this.pos.x, bounds.x0 - 3, bounds.x1 + 3); this.pos.z = clamp(this.pos.z, bounds.z0 - 3, bounds.z1 + 3);
  }
  push(nx, nz, pen, arm, kind) {
    this.pos.x += nx * pen; this.pos.z += nz * pen; const vn = this.vel.x * nx + this.vel.z * nz; if (vn >= 0) return;
    const imp = -vn; this.vel.x += nx * imp * 1.28; this.vel.z += nz * imp * 1.28; const tx = -nz, tz = nx, vt = this.vel.x * tx + this.vel.z * tz; this.vel.x -= tx * vt * 0.045; this.vel.z -= tz * vt * 0.045;
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw); this.yawV += clamp((c * nx - s * nz) * arm * imp * 0.055, -1.2, 1.2); if (imp > 1.6) { this.hit = Math.min(1, imp / 12); this.heaveV += Math.min(0.9, imp * 0.05); this.onHit(imp, kind, nx, nz); }
  }
}

// Urto fra due auto. Chi è "remoto" (altro giocatore in rete) non viene spostato: ci pensa il suo computer.
export function bump(a, b) {
  const dx = a.pos.x - b.pos.x, dz = a.pos.z - b.pos.z, D = Math.hypot(dx, dz); if (D > a.S.hl + b.S.hl + 0.4 || Math.abs(a.y - b.y) > 1.15) return 0;
  const as = Math.sin(a.yaw), ac = Math.cos(a.yaw), bs = Math.sin(b.yaw), bc = Math.cos(b.yaw); let best = 1e9, nx = 0, nz = 0;
  for (const [x, z] of [[as, ac], [ac, -as], [bs, bc], [bc, -bs]]) { const d = dx * x + dz * z, ra = a.S.hl * Math.abs(as * x + ac * z) + a.S.hw * Math.abs(ac * x - as * z), rb = b.S.hl * Math.abs(bs * x + bc * z) + b.S.hw * Math.abs(bc * x - bs * z), o = ra + rb - Math.abs(d); if (o < best) { best = o; const g = d > 0 ? 1 : -1; nx = x * g; nz = z * g; } }
  if (best <= 0) return 0; const ma = b.remote ? 0.999 : b.S.m / (a.S.m + b.S.m), mb = a.remote ? 0.999 : 1 - ma, wa = a.remote ? 0 : ma, wb = b.remote ? 0 : mb;
  a.pos.x += nx * best * wa; a.pos.z += nz * best * wa; b.pos.x -= nx * best * wb; b.pos.z -= nz * best * wb; const rn = (a.vel.x - b.vel.x) * nx + (a.vel.z - b.vel.z) * nz; if (rn >= 0) return 0; const J = -rn * 1.35, sa = b.S.m / (a.S.m + b.S.m), sb = 1 - sa;
  if (!a.remote) { a.vel.x += nx * J * sa; a.vel.z += nz * J * sa; } if (!b.remote) { b.vel.x -= nx * J * sb; b.vel.z -= nz * J * sb; }
  const armA = -(dx * as + dz * ac), armB = dx * bs + dz * bc; if (!a.remote) a.yawV += clamp((nx * ac - nz * as) * Math.sign(armA) * J * sa * 0.07, -1.4, 1.4); if (!b.remote) b.yawV -= clamp((nx * bc - nz * bs) * Math.sign(armB) * J * sb * 0.07, -1.4, 1.4);
  if (-rn > 1.5) { for (const v of [a, b]) if (!v.remote) { v.hit = Math.min(1, -rn / 14); v.heaveV += 0.35; } } return -rn;
}

// ---- ostacoli mobili: posizione calcolata dal tempo di gara, quindi uguale per tutti in rete
export function steamState(p, t) { const q = ((t + (p.off || 0)) % 3.4 + 3.4) % 3.4; return { on: q < 0.75, q, warn: q > 2.7 }; }
export function moverState(m, t, T) {
  const lx = Math.cos(m.yaw), lz = -Math.sin(m.yaw);
  if (m.t === 'cross') { const V = m.kind === 'treno' ? 19 : 15, hl = m.kind === 'treno' ? 21 : 3.3, q = ((t + (m.off || 0)) % m.every + m.every) % m.every, u = -72 - hl + V * q, on = u < 72 + hl; return { on, x: m.x + lx * u, z: m.z + lz * u, yaw: m.yaw + Math.PI / 2, hl, hw: m.kind === 'treno' ? 1.45 : 1.15, vx: lx * V, vz: lz * V, R: hl + 2, u, V, eta: (-hl - m.w - u) / V, clear: (hl + m.w - u) / V, h: 3.4 }; }
  const r = m.kind === 'demolizione' ? 1.35 : 1.55, A = m.w - (m.kind === 'demolizione' ? -0.6 : r), w = 6.2832 / m.every, ph = (t + (m.off || 0)) * w, u = Math.sin(ph) * A, du = Math.cos(ph) * A * w; return { on: true, x: m.x + lx * u, z: m.z + lz * u, r, vx: lx * du, vz: lz * du, u, A, ph, R: r, h: 3.2 };
}
export { wrapAngle };
