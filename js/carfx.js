// Tutto ciò che un'auto lascia dietro di sé mentre corre: scie di luce, acqua smossa, fiammate, scintille.

import { Trails, Flames, Streaks } from './trails.js';
import { racerModel } from './cars.js';
import { clamp, hex } from './config.js';

const cols = new Map(), col = c => { if (!cols.has(c)) cols.set(c, hex(c)); return cols.get(c); }; let ids = 0;

export class CarFx {
  constructor(scene) { this.glow = new Trails({ n: 24, len: 30, step: 1 / 60 }); this.wake = new Trails({ n: 28, len: 36, step: 1 / 25, flat: true }); this.flames = new Flames(36); this.streaks = new Streaks(460); scene.add(this.glow.o, this.wake.o, this.flames.o, this.streaks.o); this.rich = 1; }
  clear() { this.glow.clear(); this.wake.clear(); }
  // list: gli stessi mezzi che disegna la flotta
  draw(list, dt, cx, cz) {
    const F = this.flames; F.begin(); let n = 0;
    for (const d of list) {
      const v = d.v, D = Math.hypot(v.pos.x - cx, v.pos.z - cz); if (D > 120 || n > 11) continue; n++; const s = Math.sin(v.yaw), c = Math.cos(v.yaw), sp = Math.abs(v.speed), S = v.S, id = (v.fxId ||= ++ids) * 8, M = racerModel(v.kind), b = v.remote ? (v.fxB = (v.fxB || 0) + ((v.boosting ? 1 : 0) - (v.fxB || 0)) * Math.min(1, dt * 7)) : v.nb || 0, N = col(d.neon ?? 0x19dfff), on = d.lamps === false || d.flicker ? 0 : 1, y = v.h + v.heave * 0.35, z0 = -S.hl;
      // luci di coda che si allungano
      const a = on * clamp(b * 0.95 + clamp((sp - 30) / 20, 0, 1) * 0.30 + (v.slip > 0.5 ? 0.22 : 0), 0, 1), mx = b * 0.10; for (const e of [-1, 1]) { const x = e * S.hw * 0.74; this.glow.feed(id + (e > 0 ? 1 : 0), v.pos.x + s * z0 + c * x, y + M.yt, v.pos.z + c * z0 - s * x, a, 0.045 + 0.040 * b, 1.25 * (1 - mx) + N[0] * mx, 0.05 + N[1] * mx, 0.06 + N[2] * mx); }
      // acqua smossa dalle ruote posteriori
      if (M.slots.length && D < 75 && this.rich) { const g = v.air > 0.06 || sp < 4 ? 0 : clamp(sp / 34, 0, 1) * 0.30 + Math.min(1, v.slip) * 0.75 + (v.brake && sp > 9 ? 0.16 : 0), z1 = -S.hl * 0.6; for (const e of [-1, 1]) { const x = e * S.hw * 0.83; this.wake.feed(id + (e > 0 ? 1 : 0), v.pos.x + s * z1 + c * x, v.gy + v.curb + 0.035 + z1 * (v.slope || 0), v.pos.z + c * z1 - s * x, g, 0.15 + Math.min(1, v.slip) * 0.10, 0, 0, 0); } }
      // scarichi: fiamma lunga col turbo, scoppio secco a ogni cambiata
      v.pop = Math.max(0, (v.pop || 0) - dt); if (v.gear > (v.fxG || 0) && v.fxG > 0 && sp > 12) v.pop = 0.10; if (b < 0.35 && (v.fxWas || 0) > 0.6) { v.pop = 0.26; v.fxWas = 0; } if (b > 0.6) v.fxWas = b; v.fxG = v.gear;
      const I = Math.max(b, v.pop > 0 ? 1 : 0); if (I > 0.05) { const L = v.pop > 0 && b < 0.4 ? 0.45 + Math.random() * 0.5 : (0.65 + 0.95 * b) * (0.8 + Math.random() * 0.4), hot = b > 0.4; for (const e of [-1, 1]) { const x = e * S.hw * 0.5, z = z0 - 0.04; F.add(v.pos.x + s * z + c * x, y + (M.slots.length ? 0.30 : 0.52), v.pos.z + c * z - s * x, -s, 0.03, -c, L, I * (0.75 + Math.random() * 0.4), hot ? 0.16 + N[0] * 0.25 : 1, hot ? 0.36 + N[1] * 0.25 : 0.36, hot ? 1.1 : 0.06, Math.random()); } }
    }
    F.end(); this.glow.update(dt); this.wake.update(dt); this.streaks.update(dt);
  }
  // schizzi tesi dietro le ruote
  drops(v, n) { const s = Math.sin(v.yaw), c = Math.cos(v.yaw), L = v.S.hl, W = v.S.hw, y = v.gy + v.curb; for (let i = 0; i < n; i++) { const e = Math.random() < 0.5 ? -1 : 1, z = -L * (Math.random() < 0.7 ? 0.62 : -0.62), x = e * W * 0.95, o = 0.6 + Math.random() * 2.6; this.streaks.emit(v.pos.x + s * z + c * x, y + 0.10, v.pos.z + c * z - s * x, v.vel.x * (0.30 + Math.random() * 0.35) + c * e * o, 1.4 + Math.random() * 3.2, v.vel.z * (0.30 + Math.random() * 0.35) - s * e * o, 0.25 + Math.random() * 0.35, 0.010 + Math.random() * 0.010, 1.0, 0, -1, y); } }
  // urto: scintille dal punto di contatto, e schegge se è forte
  bump(v, k, nx, nz) {
    const s = Math.sin(v.yaw), c = Math.cos(v.yaw); if (nx === undefined) { nx = -s; nz = -c; } const f = nx * s + nz * c, l = nx * c - nz * s, e = Math.abs(f) * v.S.hl + Math.abs(l) * v.S.hw, x = v.pos.x - nx * e, z = v.pos.z - nz * e, floor = v.gy + v.curb + 0.02; this.streaks.sparks(Math.min(46, Math.round(6 + k * 3.4)), x, v.h + 0.5, z, nx, nz, v.vel.x, v.vel.z, floor, clamp(k / 9, 0.55, 1.3));
    if (k > 6) for (let i = 0; i < 16; i++) this.streaks.emit(x, v.h + 0.7 + Math.random() * 0.4, z, v.vel.x * 0.5 + (Math.random() - 0.5) * 8, 1 + Math.random() * 4, v.vel.z * 0.5 + (Math.random() - 0.5) * 8, 0.7 + Math.random() * 0.5, 0.02, 0.9, 1.2, 1.4, floor, 0.3);
  }
}
