// Visuali di guida e passaggi morbidi fra una e l'altra.

import { clamp, damp, lerp, rng, wrapAngle } from './config.js';
import { collidersNear, posts } from './layout.js';
import { save } from './save.js';
import { V3, input, my } from './state.js';
import { terrain } from './world.js';
import * as THREE from 'three';

export function keepOut(px, pz, cx, cz) {
  // accorcia la distanza se la camera entra in un muro o ha davanti un pilone
  const lx = cx - px,
    lz = cz - pz,
    L = Math.hypot(lx, lz) || 1;
  let lim = 1;
  for (const p of posts) {
    const ex = p.x - px,
      ez = p.z - pz,
      f = (ex * lx + ez * lz) / L;
    if (f < 2.9 || f > L + 0.6 || Math.abs(ex * lz - ez * lx) / L > p.r + 0.25) continue;
    lim = Math.min(lim, (f - p.r - 0.35) / L);
  }
  cx = px + lx * lim;
  cz = pz + lz * lim;
  for (let k = 0; k < 8; k++) {
    let bad = false;
    for (const b of collidersNear(cx, cz))
      if (cx > b.x0 - 0.45 && cx < b.x1 + 0.45 && cz > b.z0 - 0.45 && cz < b.z1 + 0.45) {
        bad = true;
        break;
      }
    if (!bad) return lim * (1 - k / 8);
    cx = lerp(cx, px, 1 / (8 - k));
    cz = lerp(cz, pz, 1 / (8 - k));
  }
  return 0.12;
}
const RC = rng(99);
export const CUT = Math.log(12.5);
export const HIGH = Math.log(320);
export class View {
  constructor(k, v = null) {
    this.k = k;
    this.v = v;
    this.cam = new THREE.PerspectiveCamera(62, 1, 0.3, 3400);
    this.cam.layers.enable(1);
    this.mode = 0;
    this.snap = true;
    this.yaw = 0;
    this.dist = 1;
    this.orb = { x: 0, y: 0 };
    this.look = new V3();
    this.vel = new V3();
    this.old = new V3();
    this.cut = HIGH;
    this.top = 0;
    this.shake = 0;
    this.cine = null;
    this.rect = [0, 0, 1, 1];
    this.haze = new THREE.Color(0.03, 0.02, 0.05);
    this.amb = new THREE.Color(0, 0, 0);
    this.fog = 0.0042;
    this.boost = 0;
  }
  fov(dt, v) {
    if (this.cam.aspect < 1) v += 12;
    this.cam.fov = this.snap ? v : damp(this.cam.fov, v, 5, dt);
  }
  aim(dt, back) {
    const p = this.v,
      cam = this.cam,
      cl = this.look,
      sp = Math.abs(p.speed),
      O = this.k ? { x: 0, y: 0, idle: 9 } : input.orbit;
    if (!this.k) {
      O.idle += dt;
      if (O.idle > 1.6 && sp > 4) {
        O.x = damp(O.x, 0, 2.2, dt);
        O.y = damp(O.y, 0, 2.2, dt);
      }
    }
    this.orb.x = damp(this.orb.x, O.x, 14, dt);
    this.orb.y = damp(this.orb.y, O.y, 14, dt);
    const bob = p.h + p.heave * 0.4,
      m = this.mode,
      s = Math.sin(p.yaw),
      c = Math.cos(p.yaw);
    if (m === 4) {
      // dall'alto, come nei giochi di corse di una volta
      const fix = save.set.top === 'fissa',
        want = fix ? Math.PI : p.yaw + (back ? Math.PI : 0);
      if (this.snap) this.yaw = want;
      this.yaw += wrapAngle(want - this.yaw) * (1 - Math.exp(-(fix ? 9 : 2.5) * dt));
      const y = this.yaw + this.orb.x,
        wide = cam.aspect < 1.1 ? 1.32 : 1,
        h = (26 + sp * 0.16 + this.orb.y * 14) * wide,
        D = (fix ? 11 : 14.5) * wide,
        a = (this.lead ||= new V3());
      const lx = p.vel.x * (fix ? 0.24 : 0.15),
        lz = p.vel.z * (fix ? 0.24 : 0.15);
      if (this.snap) a.set(lx, p.y, lz);
      a.x = damp(a.x, lx, 2.6, dt);
      a.z = damp(a.z, lz, 2.6, dt);
      a.y = damp(a.y, p.gy, 4, dt);
      cl.set(p.pos.x + a.x + Math.sin(y) * 3.4, a.y + 0.6, p.pos.z + a.z + Math.cos(y) * 3.4);
      cam.position.set(cl.x - Math.sin(y) * D, a.y + h, cl.z - Math.cos(y) * D);
      cam.up.set(0, 1, 0);
      this.lift(p, 5);
      this.fov(dt, 46 + Math.min(6, sp * 0.1) + 2 * this.boost);
      return;
    }
    if (m >= 2) {
      const o = m === 2 ? p.S.eye || [Math.min(1.15, p.S.hl * 0.5), 1.02] : [p.S.hl + 0.12, 0.52],
        y = p.yaw + (back ? Math.PI : 0) + this.orb.x,
        f = back ? -p.S.hl - 0.2 : o[0];
      cam.position.set(p.pos.x + s * f, o[1] + bob, p.pos.z + c * f);
      cl.set(cam.position.x + Math.sin(y) * 10, cam.position.y - 0.35 + p.pitch * -14 + this.orb.y * -4, cam.position.z + Math.cos(y) * 10);
      cam.up.set(c * -p.roll * 0.5, 1, s * p.roll * 0.5);
      this.fov(dt, 74 + sp * 0.26);
      return;
    }
    const big = Math.max(0, p.S.hl - 2.3),
      vy = sp > 3 && p.speed > 0 ? Math.atan2(p.vel.x, p.vel.z) : p.yaw,
      want = p.yaw + wrapAngle(vy - p.yaw) * 0.45;
    if (this.snap) this.yaw = want;
    this.yaw += wrapAngle(want - this.yaw) * (1 - Math.exp(-(my.auto ? 2.6 : 4.6) * dt));
    const y = this.yaw + this.orb.x + (back ? Math.PI : 0),
      far = (m === 1 ? 10.5 : 6.3) + big * 1.6,
      D = (far + 0.7 * this.boost + sp * 0.018) * (1 - this.orb.y * 0.1),
      h = (m === 1 ? 3.7 : 2.05) + big * 0.7 + this.orb.y * 5;
    let cx = p.pos.x - Math.sin(y) * D,
      cz = p.pos.z - Math.cos(y) * D;
    const k = p.y > 1.2 ? 1 : keepOut(p.pos.x, p.pos.z, cx, cz);
    this.dist = k < this.dist ? k : damp(this.dist, k, 3, dt);
    if (this.snap) this.dist = k;
    cx = lerp(p.pos.x, cx, this.dist);
    cz = lerp(p.pos.z, cz, this.dist);
    this.vh = this.snap ? p.y : damp(this.vh ?? p.y, p.y, p.air ? 5 : 11, dt);
    const sl = (this.sl = this.snap ? p.slope : damp(this.sl || 0, p.air > 0.1 ? 0 : p.slope, 5, dt)),
      dr = back ? -1 : 1;
    cam.position.set(cx, h + this.vh + p.curb * 0.6 + (1 - this.dist) * 1.3 - sl * D * 0.75 * dr, cz);
    cl.set(p.pos.x + Math.sin(y) * 4.5, 1.05 + big * 0.3 + this.vh + sl * 3.4 * dr, p.pos.z + Math.cos(y) * 4.5);
    this.lift(p, 0.9);
    cam.up.set(0, 1, 0);
    this.fov(dt, 62 + Math.min(16, sp * 0.27) + 4.5 * this.boost);
  }
  lift(p, m) {
    if (p.city) return;
    const c = this.cam.position,
      y = terrain(c.x, c.z) + m;
    if (c.y < y) c.y = y;
  }
  film(dt) {
    // camere a bordo strada che aspettano il passaggio dell'auto
    const p = this.v,
      cam = this.cam,
      C = this.cine,
      d = C.p ? Math.hypot(C.p.x - p.pos.x, C.p.z - p.pos.z) : 1e9;
    C.t -= dt;
    const past = C.p && (p.pos.x - C.p.x) * Math.sin(p.yaw) + (p.pos.z - C.p.z) * Math.cos(p.yaw) > 16;
    if (C.t <= 0 || past || d > 60) {
      const kind = RC(),
        v = Math.max(6, Math.abs(p.speed));
      C.t = 7;
      const s = Math.sin(p.yaw),
        c = Math.cos(p.yaw);
      C.k = kind < 0.55 ? 'road' : kind < 0.8 ? 'side' : 'high';
      if (C.k === 'side') {
        C.sd = RC() < 0.5 ? -1 : 1;
        C.p = new V3(p.pos.x, 0, p.pos.z);
      } else {
        const a = clamp(v * 1.7, 12, 34),
          sd = RC() < 0.5 ? -1 : 1,
          off = C.k === 'high' ? 1 : 5.2,
          x = p.pos.x + s * a + c * sd * off,
          z = p.pos.z + c * a - s * sd * off,
          k = keepOut(p.pos.x, p.pos.z, x, z);
        C.p = new V3(lerp(p.pos.x, x, k), (C.k === 'high' ? 7.4 : RC.range(0.5, 1.5)) + p.y, lerp(p.pos.z, z, k));
      }
      C.f = C.k === 'high' ? 46 : RC.range(30, 48);
    }
    if (C.k === 'side') {
      const y = p.yaw + C.sd * (1.15 + Math.sin(C.t * 0.5) * 0.35),
        D = 3.3 + p.S.hl,
        x = p.pos.x + Math.sin(y) * D,
        z = p.pos.z + Math.cos(y) * D,
        k = keepOut(p.pos.x, p.pos.z, x, z);
      cam.position.set(lerp(p.pos.x, x, k), 0.85 + p.y, lerp(p.pos.z, z, k));
      C.p.set(p.pos.x, 0, p.pos.z);
    } else cam.position.copy(C.p);
    this.look.set(p.pos.x, 0.75 + p.y, p.pos.z);
    cam.up.set(0, 1, 0);
    cam.fov = C.f + (cam.aspect < 1 ? 14 : 0);
    this.lift(p, 0.6);
  }
}
// passaggi morbidi fra le inquadrature: la camera gira attorno all'auto invece di saltare
const calmCam = self.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const polar = (p, x, y, z) => {
  const dx = x - p.pos.x,
    dz = z - p.pos.z;
  return { a: Math.atan2(dx, dz) - p.yaw, r: Math.hypot(dx, dz), h: y - p.h };
};
export function glide(w, d) {
  if (calmCam || !w.v || w.snap) return;
  const c = w.cam.position,
    l = w.look;
  w.tr = { t: 1, d, from: polar(w.v, c.x, c.y, c.z), at: polar(w.v, l.x, l.y, l.z), f: w.cam.fov };
}
// arrivo in scena: da davanti all'auto, o dall'alto, fin dietro
export function entrance(w, high) {
  if (calmCam || !w.v) return;
  w.tr = {
    t: 1,
    d: high ? 2.3 : 2.6,
    soft: true,
    f: high ? 50 : 40,
    at: { a: 0, r: 0.4, h: high ? 1 : 0.7 },
    from: high ? { a: Math.PI - 0.9, r: 17, h: 15 } : { a: 1.75, r: 9.5 + w.v.S.hl, h: 4.6 }
  };
}
export function blend(w, dt) {
  const T = w.tr,
    p = w.v,
    cam = w.cam;
  T.t -= dt / T.d;
  if (T.t <= 0) {
    w.tr = null;
    return;
  }
  const u = 1 - T.t,
    k = 1 - (T.soft ? 1 - Math.pow(1 - u, 3) : u * u * (3 - 2 * u)),
    c = cam.position,
    l = w.look,
    mix = (o, q) => {
      const A = polar(p, o.x, o.y, o.z),
        a = A.a + wrapAngle(q.a - A.a) * k + p.yaw,
        r = lerp(A.r, q.r, k);
      o.set(p.pos.x + Math.sin(a) * r, p.h + lerp(A.h, q.h, k), p.pos.z + Math.cos(a) * r);
    };
  mix(c, T.from);
  if (!T.soft) c.y += Math.sin(Math.PI * u) * 0.5;
  {
    const q = T.at;
    l.set(lerp(l.x, p.pos.x + Math.sin(q.a + p.yaw) * q.r, k), lerp(l.y, p.h + q.h, k), lerp(l.z, p.pos.z + Math.cos(q.a + p.yaw) * q.r, k));
  }
  cam.fov = lerp(cam.fov, T.f, k);
  cam.up.lerp(UP, k).normalize();
  if (p.city) {
    const q = keepOut(p.pos.x, p.pos.z, c.x, c.z);
    if (q < 1 && c.y - p.h < 9) {
      c.x = lerp(p.pos.x, c.x, q);
      c.z = lerp(p.pos.z, c.z, q);
    }
  }
  w.lift(p, 0.7);
}
const UP = new V3(0, 1, 0);
