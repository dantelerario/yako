// Polizia in città: chi investe un passante viene ricercato. Le volanti seguono le strade, poi la scia di chi scappa;
// se riescono a bloccarlo scatta l'arresto, se le perde di vista abbastanza a lungo è salvo.

import { clamp, wrapAngle, rng } from './config.js';
import { nodes, route, collidersNear } from './layout.js';
import { inCity } from './world.js';
import { Vehicle, draftOf } from './player.js';

const R = rng((Date.now() ^ 0x51ed270b) >>> 0), MAXV = [0.86, 0.94, 1.0], CALM = [8, 11, 14], HOLD = 1.8;
const CHAT = ['Volante 3, lo vedo. Mi metto in coda.', 'Centrale, va forte. Molto forte. Quasi mi piace.', 'Chiudete l’incrocio. No, l’altro incrocio.', 'Piove, scivola tutto, e io ho lasciato il ramen a metà.', 'Attenzione, il soggetto guida come nei film. Non fatelo anche voi.'];
// c'è un muro fra due punti?
const clear = (ax, az, bx, bz) => { const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 3); for (let k = 1; k < n; k++) { const x = ax + (bx - ax) * k / n, z = az + (bz - az) * k / n; for (const b of collidersNear(x, z)) if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) return false; } return true; };

export class Police {
  constructor() { this.units = [0, 1, 2].map(k => ({ k, v: new Vehicle('volante'), on: false, wait: 0 })); this.cb = {}; this.shade = 1; this.reset(); }
  reset() { this.level = 0; this.t = 0; this.cool = 0; this.hold = 0; this.trail = []; this.stats = { peds: 0, rams: 0, t: 0 }; this.near = 1e9; this.talk = 0; this.met = false; this.chase = 0; this.tr = -9; for (const u of this.units) { u.on = false; u.path = null; u.ko = 0; } }
  get active() { return this.level > 0; }
  get on() { return this.units.filter(u => u.on); }

  crime() { this.stats.peds++; this.raise(this.stats.peds >= 5 ? 3 : this.stats.peds >= 3 ? 2 : 1); }
  rammed(k) { if (!this.level || k < 4 || this.t - (this.tr ?? -9) < 1) return; this.tr = this.t; this.stats.rams++; if (this.stats.rams % 4 === 0) this.raise(this.level + 1); }
  raise(n) { n = clamp(n, 1, 3); const was = this.level; this.cool = 0; if (n <= was) return; this.level = n; if (!was) { this.t = 0; this.trail = []; this.units.forEach(u => { u.on = false; u.wait = 2.2 + u.k * 1.6; }); } else this.units[n - 1].wait = 1.5; this.cb.wanted?.(n, was); }

  // entra in scena da un incrocio lontano dalla vista, mai addosso a chi scappa
  enter(u, p) {
    const px = p.pos.x, pz = p.pos.z; if (!inCity(px, pz, 40)) return false; const s = Math.sin(p.yaw), c = Math.cos(p.yaw); let b = null, bs = -1e9; for (const n of nodes) { const dx = n.x - px, dz = n.z - pz, d = Math.hypot(dx, dz); if (d < 75 || d > 170 || this.units.some(o => o !== u && o.on && Math.hypot(o.v.pos.x - n.x, o.v.pos.z - n.z) < 40)) continue; const f = (dx * s + dz * c) / d, q = R() * 0.6 - d / 170 + f * 0.25 - (f > 0.75 && clear(px, pz, n.x, n.z) ? 1.5 : 0); if (q > bs) { bs = q; b = n; } }
    if (!b) return false; const P = route(b.x, b.z, px, pz), q = P[1] || { x: px, z: pz }, yaw = Math.atan2(q.x - b.x, q.z - b.z), v = u.v; v.dmg = null; v.place(b.x + Math.cos(yaw) * 2.2, b.z - Math.sin(yaw) * 2.2, yaw); v.vel.set(Math.sin(yaw) * 14, 0, Math.cos(yaw) * 14); v.speed = 14; v.boost = 0.6; u.on = true; u.ko = 0; u.path = null; u.stuck = u.tries = u.back = 0; u.told = false; return true;
  }

  // a ogni fotogramma: chi è in strada e con quali comandi
  plan(dt, p, cars) {
    if (!this.level) return []; this.t += dt; this.stats.t += dt; const T = this.trail, e = T[T.length - 1]; if (!e || Math.hypot(p.pos.x - e[0], p.pos.z - e[1]) > 3) { T.push([p.pos.x, p.pos.z]); if (T.length > 130) T.shift(); }
    const out = []; for (const u of this.units) {
      if (u.ko > 0) { u.ko -= dt; if (u.ko <= 0) { u.on = false; u.wait = 8; } else out.push({ v: u.v, u, inp: { steer: u.v.yawV > 0 ? 1 : -1, throttle: 0, brake: 0, hand: true } }); continue; } if (u.k >= this.level) { u.on = false; continue; } if (!u.on) { u.wait -= dt; if (u.wait > 0 || (this.cool > 4 && this.t > 8)) continue; if (!this.enter(u, p)) { u.wait = 1; continue; } }
      const d = Math.hypot(u.v.pos.x - p.pos.x, u.v.pos.z - p.pos.z); if (d > 290 || u.tries > 3) { u.on = false; u.wait = 2.5 + R() * 2; continue; } u.d = d; u.v.draft += (draftOf(u.v, p.pos.x, p.pos.z, p.yaw, p.speed) - u.v.draft) * Math.min(1, dt * 5); out.push({ v: u.v, u, inp: this.think(u, dt, p, cars) });
    } return out;
  }
  think(u, dt, p, cars) {
    const v = u.v, x = v.pos.x, z = v.pos.z, sp = Math.max(0, v.speed), d = u.d, o = { steer: 0, throttle: 1, brake: 0, hand: false, boost: false }, top = v.S.v * MAXV[this.level - 1], ps = Math.sin(p.yaw), pc = Math.cos(p.yaw), slow = Math.abs(p.speed) < 5; let tx, tz, want = top;
    if (this.held) { o.throttle = 0; o.brake = sp > 0.5 ? 1 : 0; return o; }
    u.look = (u.look || 0) - dt; if (u.look <= 0) { u.look = 0.2; u.see = d < 75 && clear(x, z, p.pos.x, p.pos.z); }
    if (u.see && d < 26) { // a contatto: ognuna va al suo posto, davanti, dietro e di fianco, per chiudere la strada
      const f = (x - p.pos.x) * ps + (z - p.pos.z) * pc, l = (x - p.pos.x) * pc - (z - p.pos.z) * ps; if (Math.abs(l) > 0.8 || !u.side) u.side = u.k === 1 ? -Math.sign(l || 1) : Math.sign(l || 1); const wd = p.S.hw + v.S.hw, sd = u.side, len = p.S.hl + v.S.hl; let a, b;
      if (slow) { [a, b] = [[p.S.hl + 2.2, 0.6], [-p.S.hl - 3.2, 0], [0.4, (p.S.hw + 1.6) * sd]][u.k]; }
      else { // una supera e frena davanti, una resta dietro, una stringe di fianco
        const sp0 = Math.max(0, p.speed), gap = -f - len, fast = Math.max(8, sp0) * 0.55; if (u.k === 1) { a = f + fast + 4; b = 0; want = gap < 0.6 && Math.abs(l) < wd ? sp0 - 1.5 : sp0 + Math.min(10, 1 + gap * 0.6); }
        else if (f < (u.k ? 0.5 : len + 1.5)) { a = f + fast + 4; b = sd * (wd + (f > -len ? 0.25 : 0.7)); want = gap < 1 && Math.abs(l) < wd ? sp0 - 1 : sp0 + (f > -len ? 5.5 : 3 + d * 0.5); if (u.k && f > -1) want = sp0 + 0.5; } else { a = f + fast + 4; b = 0; want = f > 14 ? sp0 - 11 : sp0 * 0.86 - 5; } want = Math.min(want, top * 1.05); }
      tx = p.pos.x + ps * a + pc * b; tz = p.pos.z + pc * a - ps * b; if (slow) { const e = Math.hypot(tx - x, tz - z); want = e < 2.2 ? 0 : clamp(e * 1.15, 0, 13); }
    } else {
      const T = this.trail; let b = -1, bd = 15 * 15; for (let i = 0; i < T.length; i++) { const e = (T[i][0] - x) ** 2 + (T[i][1] - z) ** 2; if (e <= bd) { bd = e; b = i; } } const L = 8 + sp * 0.45;
      if (b >= 0 && T.length > 4) { let i = b, l = 0; while (i < T.length - 1 && l < L) { l += Math.hypot(T[i + 1][0] - T[i][0], T[i + 1][1] - T[i][1]); i++; } tx = T[i][0]; tz = T[i][1]; let far = 0, a0 = null; for (let k = b; k + 2 < T.length && far < 14 + sp * 1.4; k += 2) { const a = Math.atan2(T[k + 2][0] - T[k][0], T[k + 2][1] - T[k][1]); far += 6; if (a0 !== null) { const bend = Math.abs(wrapAngle(a - a0)) / 6; if (bend > 0.02) want = Math.min(want, Math.sqrt(v.S.g * 0.92 / bend + 2 * 11 * Math.max(0, far - 8))); } a0 = a; } if (l < L) { tx += ps * (L - l); tz += pc * (L - l); } u.path = null; }
      else { // troppo lontana dalla scia: la strada più breve, un incrocio alla volta
        u.re = (u.re || 0) - dt; if (!u.path || u.re <= 0) { u.re = 1.4; u.path = route(x, z, p.pos.x, p.pos.z); u.pi = 0; } const P = u.path; let i = u.pi; while (i < P.length - 2 && ((P[i + 1].x - x) * (P[i + 1].x - P[i].x) + (P[i + 1].z - z) * (P[i + 1].z - P[i].z)) / (Math.hypot(P[i + 1].x - P[i].x, P[i + 1].z - P[i].z) || 1) < 7) i++; u.pi = i; const A = P[i], B = P[i + 1] || A, C = P[i + 2], dx = B.x - A.x, dz = B.z - A.z, l = Math.hypot(dx, dz) || 1, f = ((x - A.x) * dx + (z - A.z) * dz) / l; let g = f + L; const rem = l - f; if (g > l && C) { const ex = C.x - B.x, ez = C.z - B.z, m = Math.hypot(ex, ez) || 1, k = Math.min(g - l, m); tx = B.x + ex / m * k; tz = B.z + ez / m * k; } else { g = Math.min(g, l); tx = A.x + dx / l * g; tz = A.z + dz / l * g; } if (C) want = Math.min(want, Math.sqrt(110 + 2 * 11 * Math.max(0, rem - 9))); }
      o.boost = d > 70 && want > v.S.v * 0.9 && v.boost > 0.05; if (d > 70) v.boost = Math.max(v.boost, 0.3);
    }
    // si sposta per non finire addosso al traffico
    if (!u.see || d > 18) { const s = Math.sin(v.yaw), c = Math.cos(v.yaw); let off = 0; for (const q of cars) { if (!q.ok) continue; const ex = q.x - x, ez = q.z - z, f = ex * s + ez * c, l = ex * c - ez * s; if (f > 0 && f < 10 + sp * 0.8 && Math.abs(l) < 2.5) off = l > 0 ? -3 : 3; } u.off = (u.off || 0) + (off - (u.off || 0)) * Math.min(1, dt * 4); tx += c * u.off; tz -= s * u.off; } else u.off = 0;
    const da = wrapAngle(Math.atan2(tx - x, tz - z) - v.yaw); o.steer = clamp(da * 3 - v.yawV * 0.1, -1, 1); if (Math.abs(da) > 0.8) want = Math.min(want, 9); if (sp > want + 1) { o.throttle = 0; o.brake = clamp((sp - want) / 5, 0.25, 1); if (want < 0.5 && sp < 0.6) o.brake = 0; } else if (sp > want) o.throttle = 0.2; if (v.red && v.r01 > 0.9) v.want = true; if (Math.abs(da) > 1.9 && sp < 8 && d < 26 && !slow) { o.throttle = 0; o.brake = 1; o.steer = -o.steer; }
    if (u.back > 0) { u.back -= dt; o.throttle = 0; o.brake = 1; o.steer = -o.steer; } else if (Math.abs(v.speed) < 1.2 && want > 3) { u.stuck += dt; if (u.stuck > 0.9) { u.stuck = 0; u.back = 0.9; u.tries++; } } else if (sp > 9) { u.stuck = 0; u.tries = 0; } return o;
  }

  // dopo la fisica: è bloccato, è fuggito?
  after(dt, p) {
    if (!this.level || this.held) return; let near = 1e9, n = 0, seen = false; for (const u of this.on) { if (u.ko > 0) continue; const d = Math.hypot(u.v.pos.x - p.pos.x, u.v.pos.z - p.pos.z); near = Math.min(near, d); if (d < 7.2 + Math.max(0, p.S.hl - 2.3)) n++; if (d < 45 || (d < 120 && u.see)) seen = true; } this.near = near; this.seen = seen; if (seen) this.met = true;
    if (n && Math.abs(p.speed) < 4.4) { this.hold += dt * (n > 1 ? 1.4 : 1); if (this.hold >= HOLD) { this.held = true; this.cb.busted?.(this.stats); return; } } else this.hold = Math.max(0, this.hold - dt * 1.5);
    if (seen || (!this.met && this.t < 40)) this.cool = 0; else { this.cool += dt; if (this.cool >= CALM[this.level - 1] * this.shade) { const s = { ...this.stats, level: this.level }; this.reset(); this.cb.lost?.(s); return; } }
    if (this.met) this.chase = (this.chase || 0) + (seen ? dt : 0); if (this.level < 3 && this.chase > this.level * 70) this.raise(this.level + 1);
    this.talk -= dt; if (this.t > 9 && this.talk <= 0 && near < 90) { this.talk = 17 + R() * 9; this.cb.chat?.(CHAT[this.ci = ((this.ci ?? Math.floor(R() * CHAT.length)) + 1) % CHAT.length]); }
  }
  get calm() { return this.level ? this.cool / (CALM[this.level - 1] * this.shade) : 0; }
  get grip() { return this.hold / HOLD; }
  stop() { this.held = false; this.reset(); }
}
