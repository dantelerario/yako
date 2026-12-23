// Dinamica dei veicoli: due assi con gomme che scivolano davvero, trasferimento di carico, pendenze, salti, urti.
// Il risultato resta arcade: controsterzo aiutato, testacoda rari, tanta aderenza rispetto al bagnato vero.

import * as THREE from 'three';
import { clamp, damp, lerp, wrapAngle } from './config.js';
import { collidersNear, posts, onRoad } from './layout.js';
import { vehicle } from './vehicles.js';
import { ground, landHits, inCity, EDGE, SEA } from './world.js';

export const UP = { engine: [1, 1.10, 1.20, 1.32], tyres: [1, 1.10, 1.20, 1.30], cell: [1, 1.35, 1.7, 2.1] }; // potenziamenti, solo in città
const G = 24, GS = 12.5; // gravità dei salti e spinta delle pendenze
const tyre = (a, B, C) => Math.sin(C * Math.atan(B * a)), sm = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

export class Vehicle {
  constructor(id = 'kuroi') {
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.up = { engine: 0, tyres: 0, cell: 0 }; this.lights = true; this.id = 0; this.setKind(id); this.clear();
    this.onHit = () => {}; this.onLand = () => {}; this.onPad = () => {};
  }
  setKind(id) { this.S = vehicle(id); this.kind = this.S.id; }
  clear() {
    this.vel.set(0, 0, 0); this.yaw = this.yaw || 0; this.yawV = 0; this.steer = 0; this.speed = 0; this.side = 0; this.boost = 1; this.boosting = false; this.rpm = 0.1; this.gear = 1; this.throttle = 0; this.brake = 0; this.slip = 0; this.drift = 0;
    this.pitch = 0; this.roll = 0; this.heave = 0; this.heaveV = 0; this.wheelA = 0; this.y = 0; this.gy = 0; this.vy = 0; this.curb = 0; this.air = 0; this.hit = 0; this.reverse = false; this.padT = 0; this.wet = 0; this.st = { i: -1 }; this.stF = { i: -1 }; this.stR = { i: -1 }; this.W = null; this.spin = 0; this.near = 0; this.mu = 1; this.load = 1; this.ax = this.latA = this.slope = this.bank = this.lp = this.lpV = this.lr = this.lrV = this.sr = this.shift = 0; this.city = true; this.land = null;
  }
  place(x, z, yaw, y = 0) { this.clear(); this.pos.set(x, 0, z); this.yaw = yaw; this.gy = y; this.y = y; this.city = inCity(x, z, 3) && y < 0.5; this.curb = !this.city || onRoad(x, z) ? 0 : 0.15; }
  get h() { return this.y + this.curb; } // quota delle ruote

  // R: null in città, altrimenti { track, time } in gara
  step(dt, inp, R = null) {
    const S = this.S, city = !R, eng = city ? UP.engine[this.up.engine] : 1, tyr = city ? UP.tyres[this.up.tyres] : 1, cell = (city ? UP.cell[this.up.cell] : 1) * S.t, hand = !!inp.hand;
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw); let vf = this.vel.x * s + this.vel.z * c, vl = this.vel.x * c - this.vel.z * s;
    const fly = this.air > 0.05, sp = Math.abs(vf), wet = this.wet > 0 ? 0.62 : 1, mu = this.mu * wet, grip = S.g * 1.07 * tyr * mu * clamp(this.load, 0.4, 1.45), vmax = S.v * (0.9 + 0.1 * eng) * (this.mu < 0.75 ? 0.80 : 1);
    const L = S.hl * 1.24, la = L * (1 - S.wf), lb = L * S.wf, thr = inp.throttle, brk = inp.brake;
    // ---- sterzo: l'angolo massimo è quello che le gomme reggono a questa velocità; in sbandata le ruote seguono da sole la direzione di marcia
    const beta = vf > 3 ? Math.atan2(vl, Math.max(sp, 3)) : 0, lock = Math.min(0.60, L * grip / Math.max(sp * sp, 9) + 0.115) * S.s, back = clamp(beta, -0.8, 0.8) * (hand ? 0.12 : 0.74) * sm((Math.abs(beta) - 0.07) / 0.25);
    const aim = clamp(inp.steer * lock + back, -0.72, 0.72); this.steer = damp(this.steer, aim, (Math.abs(aim) > Math.abs(this.steer) ? 9.5 : 14) * S.s, dt);
    // ---- motore, turbo, freni
    this.boosting = inp.boost && thr > 0.1 && this.boost > 0.02 && vf > 3 && !fly; this.boost = clamp(this.boost + (this.boosting ? -dt * 0.30 / cell : dt * 0.062 * (1 + this.drift)), 0, 1);
    const pad = this.padT > 0, top = vmax * (this.boosting ? 1.26 : 1) * (pad ? 1.24 : 1); this.padT = Math.max(0, this.padT - dt); this.wet = Math.max(0, this.wet - dt); this.shift = Math.max(0, this.shift - dt);
    let fx = 0, stop = 0, drag = 0; if (!fly) {
      if (thr > 0) fx = vf < -0.5 ? 18 * thr : thr * (S.a * eng * (this.shift > 0 ? 0.35 : 0.95 + 0.12 * Math.sin(clamp(this.rpm, 0.2, 1) * 2.6)) + (this.boosting ? 7 : 0) + (pad ? 22 : 0)) * Math.max(0, 1 - Math.pow(Math.max(vf, 0) / top, 2.2)) * (mu < 0.8 ? 0.55 + 0.5 * mu : 1);
      if (brk > 0) { if (vf > 0.6) stop = 19.5 * brk * lerp(1, tyr, 0.5) * lerp(0.35, 1, mu); else if (vf > -12) fx = -8 * brk; }
      if (!thr && !brk) drag += Math.min(1.5 + sp * 0.045, sp / dt * 0.5); if (vf > top) drag += (vf - top) * 1.3; if (hand) drag += Math.min(5, sp / dt * 0.5); if (wet < 1) drag += sp * 0.10; if (this.mu < 0.75) drag += sp * 0.07;
    }
    // ---- carico sugli assi: in frenata pesa davanti, in accelerazione dietro
    const ax = fx - stop; this.ax = damp(this.ax, fly ? 0 : ax, 11, dt); const Nf = clamp(S.wf - this.ax / S.g * S.cg, 0.2, 0.66), Nr = 1 - Nf, df = S.d === 'd' ? 1 : S.d === 'a' ? 0.42 : 0, pw = S.d === 'p' ? 0.80 : 0.55, use = (F, N, q) => Math.sqrt(Math.max(0.2, 1 - (q * F / Math.max(grip * N, 1)) ** 2));
    const k = sm((sp - 3) / 5) * (vf > 0 ? 1 : 0); let yawA = 0, side = 0; const hold = (1.06 + (S.k - 6.6) * 0.03) * (1 - (0.34 - (S.k - 4.3) * 0.016) * this.drift * thr * clamp(-beta * inp.steer * 9, 0, 1)); // finché tieni gas e sterzo la derapata resta aperta
    if (!fly) {
      const v = Math.max(sp, 6), sf = this.steer - Math.atan2(vl + this.yawV * la, v), sr = -Math.atan2(vl - this.yawV * lb, v); this.sr = sr;
      const Ff = grip * Nf * tyre(sf, 17, 1.35) * use(fx * df + stop * 0.62, Nf, 0.5), Fr = grip * Nr * hold * tyre(sr, 16, 1.42) * use(fx * (1 - df) + stop * 0.24, Nr, pw) * (hand ? 0.16 : 1), cd = Math.cos(this.steer);
      side = Ff * cd + Fr; yawA = (la * Ff * cd - lb * Fr) / (la * lb * 1.2); fx -= Math.abs(Ff * Math.sin(this.steer)) * 0.55;
      // aiuti: niente rotazioni oltre ciò che la strada consente, e il muso torna verso la direzione di marcia
      const wm = (hand ? 3.2 : 1.45) * grip / Math.max(sp, 7); if (Math.abs(this.yawV) > wm && this.spin <= 0) yawA -= 9 * (this.yawV - Math.sign(this.yawV) * wm); const lim = hand ? 1.15 : stop ? 0.20 : 0.62; if (Math.abs(beta) > lim) yawA += (stop ? 24 : 16) * (beta - Math.sign(beta) * lim); yawA -= this.yawV * 0.7;
    }
    if (this.spin > 0) this.spin -= dt; if (fly) this.yawV *= Math.exp(-0.5 * dt); else this.yawV = lerp(damp(this.yawV, vf * Math.tan(this.steer) / L, 13, dt), clamp(this.yawV + yawA * dt, -3.4, 3.4), k);
    if (!fly) { vf += (fx - Math.sign(vf) * drag - GS * this.slope) * dt; if (stop) vf = Math.max(0, vf - stop * dt); vl += (side * k - GS * this.bank) * dt; vl *= Math.exp(-11 * (1 - k) * dt); if (!thr && !brk && sp < 0.6 && Math.abs(this.slope) < 0.3) vf *= Math.exp(-8 * dt); }
    this.reverse = vf < -0.4; this.vel.set(s * vf + c * vl, 0, c * vf - s * vl); this.yaw += this.yawV * dt; this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt;
    const s2 = Math.sin(this.yaw), c2 = Math.cos(this.yaw); this.speed = this.vel.x * s2 + this.vel.z * c2; this.side = this.vel.x * c2 - this.vel.z * s2;
    this.slip = fly || sp < 5 ? 0 : clamp((Math.abs(this.side) - 1.6 - sp * 0.055) / 5, 0, 1); this.drift = this.slip > 0.12 && Math.abs(this.speed) > 8 ? Math.min(1, this.drift + dt * 2) : Math.max(0, this.drift - dt * 3);
    this.throttle = damp(this.throttle, thr, 8, dt); this.brake = brk > 0 && vf > 0.5 ? brk : hand ? 0.7 : 0; this.latA = damp(this.latA, fly ? 0 : side, 9, dt);
    this.vertical(dt, R ? this.onRace(dt, R) : this.free(dt));
    const g = [0, 11, 19, 28, 38, 50, 74], v = Math.abs(this.speed); let Q = 1; while (Q < 6 && v > g[Q] + (Q < this.gear ? -0.8 : 0)) Q++; if (Q > this.gear && thr > 0.5) this.shift = 0.11; this.gear = Q; const r = (v - g[Q - 1] * 0.62) / (g[Q] - g[Q - 1] * 0.62); this.rpm = damp(this.rpm, clamp(0.14 + r * 0.8 + (thr ? 0.05 : 0) + (fly ? 0.25 : 0), 0.12, 1), 9, dt); this.hit = Math.max(0, this.hit - dt * 2);
  }
  // salti, atterraggi e sospensioni: la cassa è appesa a molle e smorzatori su beccheggio, rollio e altezza
  vertical(dt, gy) {
    const sp = Math.abs(this.speed), gv = clamp((gy - this.gy) / dt, -24, 0.4 * sp + 0.6); this.gy = gy; this.vy -= G * dt; const ny = this.y + this.vy * dt;
    if (ny <= gy) { const hitV = gv - this.vy; if (this.air > 0.18 && hitV > 2) { this.heaveV -= Math.min(4.5, hitV * 0.45); this.lpV -= Math.min(1.6, hitV * 0.10); this.onLand(hitV, this.air); } this.load = damp(this.load, this.air > 0.18 ? 1 : clamp(1 + (hitV / dt - G) / G * 0.55, 0.45, 1.5), 9, dt); this.air = 0; this.y = gy; this.vy = gv; } else { this.y = ny; if (ny - gy > 0.05) this.air += dt; }
    const road = !this.city || onRoad(this.pos.x, this.pos.z), k = this.curb; this.curb = damp(this.curb, road ? 0 : 0.15, 22, dt); if (Math.abs(this.curb - k) > 0.004) this.heaveV += (this.curb - k) * 9;
    const rough = this.mu < 0.75 && !this.air ? Math.min(sp, 25) * 0.05 : 0; this.heaveV += (-this.heave * 170 - this.heaveV * 9 + (rough ? Math.sin(this.pos.x * 2.1) * Math.cos(this.pos.z * 1.7) * rough * 22 : 0)) * dt; this.heave = clamp(this.heave + this.heaveV * dt, -0.16, 0.22);
    const cg = this.S.cg; this.lpV += ((clamp(-this.ax * cg * 0.030, -0.07, 0.085) - this.lp) * 110 - this.lpV * 11) * dt; this.lp += this.lpV * dt; this.lrV += ((clamp(this.latA * cg * 0.034, -0.15, 0.15) - this.lr) * 85 - this.lrV * 9.5) * dt; this.lr += this.lrV * dt;
    const fly = this.air > 0.08; this.pitch = damp(this.pitch, fly ? clamp(-this.vy * 0.035 - this.slope * 0.4, -0.3, 0.34) : -Math.atan(this.slope) + this.lp, fly ? 5 : 26, dt); this.roll = damp(this.roll, fly ? this.roll : this.lr + Math.atan(this.bank), 26, dt); this.wheelA += this.speed / 0.345 * dt;
  }

  // ---- giro libero: dentro la città strade piatte e palazzi, fuori terreno vero
  free(dt) {
    const x = this.pos.x, z = this.pos.z; this.city = inCity(x, z, 3); if (Math.max(Math.abs(x), Math.abs(z)) < 860) this.collide(); if (this.city) { this.slope = this.bank = 0; this.mu = 1; this.land = null; return 0; }
    this.pos.x = clamp(this.pos.x, -EDGE, EDGE); this.pos.z = clamp(this.pos.z, -EDGE, EDGE); return this.offroad(dt);
  }
  // quota, pendenza e aderenza del terreno sotto le ruote; urta alberi e massi
  offroad(dt, hits = true) {
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw), x = this.pos.x, z = this.pos.z, L = this.S.hl * 0.62, H = 0.9, g = this.land = ground(x, z, this._g ||= {}, this.y), t = this._t ||= {}, y = g.y, q = (a, b) => ground(x + a, z + b, t, this.y).y;
    const sl = (q(s * L, c * L) - q(-s * L, -c * L)) / (2 * L), bk = (q(c * H, -s * H) - q(-c * H, s * H)) / (2 * H); this.slope = damp(this.slope, clamp(sl, -1.2, 1.2), 30, dt); this.bank = damp(this.bank, clamp(bk, -0.8, 0.8), 30, dt); this.mu = g.e < 0.3 ? g.r.mu || 1 : 0.66;
    if (hits && this.y - y < 5) landHits(x, z, p => { for (const o of [this.S.hl - 0.8, -(this.S.hl - 0.8)]) { const dx = this.pos.x + s * o - p.x, dz = this.pos.z + c * o - p.z, d = Math.hypot(dx, dz), R = p.r + this.S.hw; if (d < R && d > 0) this.push(dx / d, dz / d, R - d, o, 'post'); } });
    return y;
  }
  get sunk() { return this.y < SEA + 0.3; }

  // ---- in gara: barriere, rampe, pedane, pozzanghere, ostacoli
  onRace(dt, R) {
    const T = R.track, r = this.S.hw, L = this.S.hl - 0.75; this.city = !T.land && this.y < 1; let s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    for (const [st, o] of [[this.stF, L], [this.stR, -L]]) { const w = T.where(this.pos.x + s * o, this.pos.z + c * o, st), lim = r - w.in; if (lim > 0 && lim < 5 && (w.d > 0 ? w.r.wl : w.r.wr)[w.i] && this.y > T.height(w) - 2.5) { const e = -Math.sign(w.d), nx = w.r.tz[w.i] * e, nz = -w.r.tx[w.i] * e; this.push(nx, nz, Math.min(lim, 1.2), o, 'wall'); } }
    const W = this.W = T.where(this.pos.x, this.pos.z, this.st), low = this.y - this.gy < 0.5;
    if (low && !W.cut) {
      for (const p of T.pads) { const e = T.main.closedDelta(W.s, p.s); if (Math.abs(e) < 2.6 && Math.abs(W.d - p.d) < 2.3 && this.padT < 0.35) { if (this.padT <= 0) { this.onPad(); this.boost = Math.min(1, this.boost + 0.12); } this.padT = 0.75; } }
      for (const p of T.puddles) { const e = T.main.closedDelta(W.s, p.s); if (Math.abs(e) < 5.5 && Math.abs(W.d - p.d) < p.w * 0.8) this.wet = 0.22; }
      for (const p of T.steam) { const st = steamState(p, R.time); if (st.on && Math.abs(T.main.closedDelta(W.s, p.s)) < 2 && Math.abs(W.d - p.d) < 2) { this.vy = Math.max(this.vy, 7.6); this.y += 0.06; this.air = Math.max(this.air, 0.06); this.yawV += (this.pos.x * 7 % 1 - 0.5) * 0.5; this.onPad('steam'); } }
    }
    for (const m of T.movers) this.strike(moverState(m, R.time, T), dt);
    if (W.in < -0.2) return this.offroad(dt); // fuori dai bordi aperti si finisce sul terreno
    const y = T.height(W), f = T.height(T.where(this.pos.x + s * L, this.pos.z + c * L, this.stF)), q = T.height(T.where(this.pos.x - s * L, this.pos.z - c * L, this.stR)); this.slope = damp(this.slope, clamp((f - q) / (2 * L), -0.9, 0.9), 30, dt); this.bank = damp(this.bank, 0, 20, dt); this.mu = W.cut && T.land ? 0.8 : T.d.grip || 1; return y;
  }
  strike(m) {
    if (!m.on || this.y > (m.y || 0) + (m.h || 3)) return; const dx = this.pos.x - m.x, dz = this.pos.z - m.z; if (Math.abs(dx) + Math.abs(dz) > m.R + 6) return; const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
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
  const r = m.kind === 'demolizione' ? 1.35 : 1.55, A = m.w - (m.kind === 'demolizione' ? -0.6 : r), w = 6.2832 / m.every, ph = (t + (m.off || 0)) * w, u = Math.sin(ph) * A, du = Math.cos(ph) * A * w; return { on: true, x: m.x + lx * u, z: m.z + lz * u, r, vx: lx * du, vz: lz * du, u, A, ph, R: r, h: 3.2, y: m.y || 0 };
}
export { wrapAngle };
