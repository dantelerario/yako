// Dinamica dei veicoli: due assi con gomme che scivolano davvero, trasferimento di carico, pendenze, salti, urti.
// Il risultato resta arcade: controsterzo aiutato, testacoda rari, tanta aderenza rispetto al bagnato vero.

import * as THREE from 'three';
import { clamp, damp, lerp, wrapAngle } from './config.js';
import { collidersNear, posts, onRoad } from './layout.js';
import { prepared } from './classes.js';
import { ground, landHits, inCity, EDGE, SEA } from './world.js';

export const UP = { engine: [1, 1.1, 1.2, 1.32], tyres: [1, 1.1, 1.2, 1.3], cell: [1, 1.35, 1.7, 2.1] }; // potenziamenti, solo in città
export const GEARS = [0, 11, 19, 28, 38, 50, 74],
  CLOSE = [0, 9, 15.5, 22.5, 30, 38.5, 74],
  RED = 0.74; // fine marcia in m/s: normale e per l'accelerazione; sopra RED si è nel rosso
const G = 24,
  GS = 12.5; // gravità dei salti e spinta delle pendenze
const tyre = (a, B, C) => Math.sin(C * Math.atan(B * a)),
  sm = t => {
    t = clamp(t, 0, 1);
    return t * t * (3 - 2 * t);
  };

export class Vehicle {
  constructor(id = 'kuroi') {
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.up = { engine: 0, tyres: 0, cell: 0 };
    this.lights = true;
    this.id = 0;
    this.setKind(id);
    this.clear();
    this.onHit = () => {};
    this.onLand = () => {};
    this.onPad = () => {};
    this.onShift = () => {};
    this.manual = this.dry = false;
    this.aid = 0;
  }
  // prep: potenziamenti e taratura di classe, solo in gara
  setKind(id, prep = null) {
    this.S = prepared(id, prep);
    this.kind = this.S.id;
  }
  clear() {
    this.vel.set(0, 0, 0);
    this.yaw = this.yaw || 0;
    this.yawV = 0;
    this.steer = 0;
    this.speed = 0;
    this.side = 0;
    this.boost = 1;
    this.boosting = false;
    this.rpm = 0.1;
    this.gear = 1;
    this.throttle = 0;
    this.brake = 0;
    this.slip = 0;
    this.drift = 0;
    this.pitch = 0;
    this.roll = 0;
    this.heave = 0;
    this.heaveV = 0;
    this.wheelA = 0;
    this.y = 0;
    this.gy = 0;
    this.vy = 0;
    this.curb = 0;
    this.air = 0;
    this.hit = 0;
    this.reverse = false;
    this.padT = 0;
    this.wet = 0;
    this.st = { i: -1 };
    this.stF = { i: -1 };
    this.stR = { i: -1 };
    this.W = null;
    this.spin = 0;
    this.near = 0;
    this.mu = 1;
    this.load = 1;
    this.ax = this.latA = this.slope = this.bank = this.lp = this.lpV = this.lr = this.lrV = this.sr = this.shift = 0;
    this.kick = this.force = this.r01 = this.cool = this.draft = this.cleanT = this.fed = this.blastT = this.limT = 0;
    this.want = this.spent = false;
    this.flat = this.key = this.held = this.wild = this.y0 = this.snap = 0;
    this.bend = false;
    this.nb = 0;
    this.mg = 1;
    this.boost = this.dry ? 0 : 0.6;
    this.city = true;
    this.land = null;
  }
  place(x, z, yaw, y = 0) {
    this.clear();
    this.pos.set(x, 0, z);
    this.yaw = yaw;
    this.gy = y;
    this.y = y;
    this.city = inCity(x, z, 3) && y < 0.5;
    this.curb = !this.city || onRoad(x, z) ? 0 : 0.15;
  }
  get h() {
    return this.y + this.curb;
  } // quota delle ruote

  // cambiata chiesta da chi guida: nel rosso è perfetta e carica il turbo, prima fa solo perdere spinta
  change() {
    if (this.cool > 0 || this.gear > 5 || this.air > 0.05 || this.speed < 3) return;
    this.cool = 0.3;
    const r = this.r01,
      late = this.manual && this.limT > 0.18,
      ok = r > (this.manual ? 0.64 : RED) && !late;
    this.limT = 0;
    if (this.manual) {
      this.mg = Math.min(6, this.gear + 1);
      this.shift = ok ? 0 : late ? 0.12 : 0.14 + (0.64 - r) * 0.8;
    } else if (ok) {
      this.force = this.gear + 1;
      this.shift = 0;
    } else this.shift = 0.28;
    if (ok) {
      this.kick = 0.45;
      this.gain(0.1, 'marcia');
    }
    this.onShift(ok ? 1 : late ? 0 : -1);
  }
  gain(k, why) {
    if (this.dry) return;
    this.boost = Math.min(1, this.boost + k);
    this.src = why;
    this.fed = 0.9;
  }
  // R: null in città, altrimenti { track, time } in gara
  step(dt, inp, R = null) {
    const S = this.S,
      city = !R,
      eng = city ? UP.engine[this.up.engine] : 1,
      tyr = city ? UP.tyres[this.up.tyres] : 1,
      cell = (city ? UP.cell[this.up.cell] : 1) * S.t,
      hand = !!inp.hand;
    const s = Math.sin(this.yaw),
      c = Math.cos(this.yaw);
    let vf = this.vel.x * s + this.vel.z * c,
      vl = this.vel.x * c - this.vel.z * s;
    const fly = this.air > 0.05,
      sp = Math.abs(vf),
      wet = this.wet > 0 ? 0.62 : 1,
      mu = this.mu * wet,
      flat = this.flat > 0 ? 0.68 : 1,
      grip = S.g * 1.07 * (1 + 0.08 * this.aid) * tyr * mu * flat * clamp(this.load, 0.4, 1.45),
      vmax = S.v * (0.9 + 0.1 * eng) * (this.mu < 0.75 ? 0.8 : 1) * (flat < 1 ? 0.55 : 1);
    this.flat = Math.max(0, this.flat - dt);
    const L = S.hl * 1.24,
      la = L * (1 - S.wf),
      lb = L * S.wf;
    let thr = inp.throttle,
      brk = inp.brake;
    // ---- sterzo: l'angolo massimo è quello che le gomme reggono a questa velocità; in sbandata le ruote seguono da sole la direzione di marcia
    const beta = vf > 3 ? Math.atan2(vl, Math.max(sp, 3)) : 0,
      lock = Math.min(0.6, (L * grip) / Math.max(sp * sp, 9) + 0.115) * S.s,
      back = clamp(beta, -0.8, 0.8) * (hand ? 0.12 : 0.74) * sm((Math.abs(beta) - 0.07) / 0.25);
    const A = this.aid,
      tame = A && !hand && this.wild <= 0 ? A : 0;
    this.wild = hand ? 0.5 : Math.abs(beta) > 0.16 ? this.wild : Math.max(0, this.wild - dt);
    let turn = inp.steer,
      cut = 0; // tame: aiuti attivi, sospesi mentre si derapa apposta
    if (A && !fly) {
      // i tasti sono tutto o niente: qui diventano progressivi, tanto più dolci quanto più si corre
      if (inp.dig) {
        const r = Math.abs(turn) < 0.05 || turn * this.key < 0 ? 16 : lerp(16, clamp(7.5 - sp * 0.1, 3.2, 7.5), A);
        this.key += clamp(turn - this.key, -r * dt, r * dt);
        turn = this.key;
      } else this.key = turn;
      const u = Math.abs(inp.steer);
      if (u > 0.75) {
        if (!this.held) {
          this.y0 = this.yaw;
          this.snap = 0.4;
        }
        this.held += dt;
      } else {
        this.held = 0;
        this.bend = false;
      }
      if (vf > 6 && tame) turn = this.guide(turn, u, sp, tame, city, dt);
      if (city && tame && this.held > 0.18 && vf > 12 && (this.bend ||= this.sidestreet(Math.sign(inp.steer), sp)))
        cut = Math.min(1, tame * 1.3) * clamp((this.held - 0.18) * 5, 0, 1) * clamp((sp - 12.5) / 4, 0, 1);
    }
    const aim = clamp(turn * lock + back * (1 + 0.25 * tame), -0.72, 0.72);
    this.steer = damp(this.steer, aim, (Math.abs(aim) > Math.abs(this.steer) ? 9.5 : 14) * S.s, dt);
    if (cut) {
      thr *= 1 - cut;
      if (!brk) brk = cut * 0.9;
    } // in piena curva l'auto alza il piede da sola
    // ---- motore, turbo, freni
    if (!inp.boost) this.spent = false;
    const lit = inp.boost && !this.spent && thr > 0.1 && this.boost > (this.boosting ? 0.002 : 0.06) && vf > 3;
    if (this.boosting && !lit && this.boost <= 0.06) this.spent = true;
    this.boosting = lit;
    this.nb = lit ? Math.min(1, this.nb + dt * 5) : Math.max(0, this.nb - dt * 1.1);
    this.cool = Math.max(0, this.cool - dt);
    this.kick = Math.max(0, this.kick - dt);
    this.fed = Math.max(0, this.fed - dt);
    this.blastT = Math.max(0, this.blastT - dt);
    if (this.want) {
      this.want = false;
      this.change();
    }
    // il turbo si guadagna: scia, derapate, guida pulita, cambiate a tempo
    this.cleanT = this.hit > 0.15 || this.mu < 0.75 ? 0 : this.cleanT + dt;
    const clean = this.cleanT > 2.5 && sp > vmax * 0.62 ? 1 : 0;
    if (this.fed <= 0) this.src = this.boosting ? '' : this.draft > 0.25 ? 'scia' : this.drift > 0.3 ? 'drift' : clean ? 'pulito' : '';
    this.boost = this.dry
      ? 0
      : clamp(
          this.boost + (this.boosting ? (-dt * 0.3) / cell : dt * (0.012 + 0.03 * clean + 0.17 * this.draft * (this.pull || 1) + 0.15 * this.drift)),
          0,
          1
        );
    const pad = this.padT > 0,
      top = vmax * (1 + 0.26 * this.nb) * (pad ? 1.24 : 1) * (1 + 0.035 * this.draft),
      choke = this.manual && vf > CLOSE[this.gear] - 0.25;
    this.padT = Math.max(0, this.padT - dt);
    this.wet = Math.max(0, this.wet - dt);
    this.shift = Math.max(0, this.shift - dt);
    let fx = 0,
      stop = 0,
      drag = 0;
    if (!fly) {
      if (thr > 0)
        fx =
          vf < -0.5
            ? 18 * thr
            : thr *
              (S.a * eng * (this.shift > 0 ? 0.35 : 0.95 + 0.12 * Math.sin(clamp(this.rpm, 0.2, 1) * 2.6)) +
                7 * (lit ? this.nb : 0) +
                (pad ? 22 : 0) +
                (this.kick > 0 ? 6 : 0)) *
              Math.max(0, 1 - Math.pow(Math.max(vf, 0) / top, 2.2)) *
              (mu < 0.8 ? 0.55 + 0.5 * mu : 1);
      this.limT = choke ? this.limT + dt : Math.max(0, this.limT - dt * 0.25);
      if (choke) {
        fx = 0;
        drag += 1.2;
      }
      if (brk > 0) {
        if (vf > 0.6) stop = 19.5 * brk * lerp(1, tyr, 0.5) * lerp(0.35, 1, mu);
        else if (vf > -12) fx = -8 * brk;
      }
      if (!thr && !brk) drag += Math.min(1.5 + sp * 0.045, (sp / dt) * 0.5);
      if (vf > top) drag += Math.min(5.5, (vf - top) * 1.3);
      if (hand) drag += Math.min(5, (sp / dt) * 0.5);
      if (wet < 1) drag += sp * 0.1;
      if (this.mu < 0.75) drag += sp * 0.07;
    }
    // ---- carico sugli assi: in frenata pesa davanti, in accelerazione dietro
    const ax = fx - stop;
    this.ax = damp(this.ax, fly ? 0 : ax, 11, dt);
    const Nf = clamp(S.wf - (this.ax / S.g) * S.cg, 0.2, 0.66),
      Nr = 1 - Nf,
      df = S.d === 'd' ? 1 : S.d === 'a' ? 0.42 : 0,
      pw = S.d === 'p' ? 0.8 : 0.55,
      use = (F, N, q) => Math.sqrt(Math.max(0.2, 1 - ((q * F) / Math.max(grip * N, 1)) ** 2));
    const k = sm((sp - 3) / 5) * (vf > 0 ? 1 : 0);
    let yawA = 0,
      side = 0;
    // finché tieni gas e sterzo la derapata resta aperta
    const hold = (1.06 + (S.k - 6.6) * 0.03) * (1 - (0.34 - (S.k - 4.3) * 0.016) * this.drift * thr * clamp(-beta * inp.steer * 9, 0, 1));
    if (!fly) {
      const v = Math.max(sp, 6),
        sf = this.steer - Math.atan2(vl + this.yawV * la, v),
        sr = -Math.atan2(vl - this.yawV * lb, v);
      this.sr = sr;
      const Ff = grip * Nf * tyre(sf, 17, 1.35) * use(fx * df + stop * 0.62, Nf, 0.5),
        Fr = grip * Nr * hold * tyre(sr, 16, 1.42) * use((fx * (1 - df) + stop * 0.24) * (1 - 0.6 * tame), Nr, pw) * (hand ? 0.16 : 1),
        cd = Math.cos(this.steer);
      side = Ff * cd + Fr;
      yawA = (la * Ff * cd - lb * Fr) / (la * lb * 1.2);
      fx -= Math.abs(Ff * Math.sin(this.steer)) * 0.55;
      // aiuti: niente rotazioni oltre ciò che la strada consente, e il muso torna verso la direzione di marcia
      const wm = ((hand ? 3.2 : 1.45) * grip) / Math.max(sp, 7);
      if (Math.abs(this.yawV) > wm && this.spin <= 0) yawA -= 9 * (this.yawV - Math.sign(this.yawV) * wm);
      const lim = hand ? 1.15 : stop ? 0.2 : lerp(0.62, 0.13, tame);
      if (Math.abs(beta) > lim) yawA += (stop || tame ? 24 : 16) * (beta - Math.sign(beta) * lim);
      yawA -= this.yawV * (0.7 + 1.1 * tame * (1 - Math.abs(turn)));
    }
    if (this.spin > 0) this.spin -= dt;
    if (fly) this.yawV *= Math.exp(-0.5 * dt);
    else this.yawV = lerp(damp(this.yawV, (vf * Math.tan(this.steer)) / L, 13, dt), clamp(this.yawV + yawA * dt, -3.4, 3.4), k);
    if (!fly) {
      vf += (fx - Math.sign(vf) * drag - GS * this.slope) * dt;
      if (stop) vf = Math.max(0, vf - stop * dt);
      vl += (side * k - GS * this.bank) * dt;
      vl *= Math.exp(-11 * (1 - k) * dt);
      if (!thr && !brk && sp < 0.6 && Math.abs(this.slope) < 0.3) vf *= Math.exp(-8 * dt);
    }
    this.reverse = vf < -0.4;
    this.vel.set(s * vf + c * vl, 0, c * vf - s * vl);
    this.yaw += this.yawV * dt;
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    const s2 = Math.sin(this.yaw),
      c2 = Math.cos(this.yaw);
    this.speed = this.vel.x * s2 + this.vel.z * c2;
    this.side = this.vel.x * c2 - this.vel.z * s2;
    this.slip = fly || sp < 5 ? 0 : clamp((Math.abs(this.side) - 1.6 - sp * 0.055) / 5, 0, 1);
    this.drift = this.slip > 0.12 && Math.abs(this.speed) > 8 ? Math.min(1, this.drift + dt * 2) : Math.max(0, this.drift - dt * 3);
    this.throttle = damp(this.throttle, thr, 8, dt);
    this.brake = brk > 0 && vf > 0.5 ? brk : hand ? 0.7 : 0;
    this.latA = damp(this.latA, fly ? 0 : side, 9, dt);
    this.vertical(dt, R ? this.onRace(dt, R) : this.free(dt));
    const g = this.manual ? CLOSE : GEARS,
      v = Math.abs(this.speed);
    let Q = 1;
    if (this.manual) {
      while (this.mg > 1 && v < g[this.mg - 1] * 0.55) this.mg--;
      Q = this.mg;
    } else {
      while (Q < 6 && v > g[Q] + (Q < this.gear ? -0.8 : 0)) Q++;
      if (this.force) {
        if (Q >= this.force || v < g[this.force - 1] * 0.7) this.force = 0;
        else Q = this.force;
      }
      if (Q > this.gear && thr > 0.5 && !this.kick) this.shift = 0.11;
    }
    this.gear = Q;
    const r = (this.r01 = (v - g[Q - 1] * 0.62) / (g[Q] - g[Q - 1] * 0.62));
    this.red = r > (this.manual ? 0.64 : RED) && Q < 6 && thr > 0.4 && !fly && this.cool <= 0 && vf > 3;
    this.rpm = damp(this.rpm, clamp(0.14 + r * 0.8 + (thr ? 0.05 : 0) + (fly ? 0.25 : 0), 0.12, 1), 9, dt);
    this.hit = Math.max(0, this.hit - dt * 2);
  }
  // dalla parte in cui si sterza c'è una via in cui svoltare, o è solo un cambio di corsia?
  sidestreet(e, sp) {
    if (!this.city) return false;
    const q = Math.PI / 2,
      a = Math.round(this.yaw / q) * q,
      s = Math.sin(a),
      c = Math.cos(a),
      x = this.pos.x + c * e * 22,
      z = this.pos.z - s * e * 22;
    for (let f = -9; f < 5 + sp * 0.85; f += 3.5) if (onRoad(x + s * f, z + c * f)) return true;
    return false;
  }
  // mano invisibile: tiene dritta l'auto lungo la via e la scosta dai muri. Chi sterza decide, e più sterza meno viene corretto
  guide(turn, u, sp, k, city, dt) {
    if (!city || !this.city) return turn;
    let free = Math.max(0, 1 - u * 1.6);
    if (onRoad(this.pos.x, this.pos.z)) {
      const q = Math.PI / 2,
        d = wrapAngle(Math.round(this.yaw / q) * q - this.yaw);
      if (this.held && this.snap > 0 && Math.abs(this.yaw - this.y0) > 0.8 && Math.abs(d) < 0.1 + Math.abs(this.yawV) * 0.14) {
        this.snap -= dt;
        free = 1;
        turn *= 1 - 0.95 * k;
      }
      /* finita la svolta l'auto si raddrizza nella via nuova anche se il tasto si lascia tardi */ if (free > 0)
        if (Math.abs(d) < 0.42) turn += clamp(d * 3.4 - this.yawV * 0.55, -0.6, 0.6) * k * free;
    }
    const far = 5 + sp * 0.5;
    let l = 1,
      r = 1;
    for (const e of [-1, 1]) {
      const a = this.yaw + e * 0.16,
        s = Math.sin(a),
        c = Math.cos(a),
        w = this.S.hw * e,
        x0 = this.pos.x + Math.cos(this.yaw) * w,
        z0 = this.pos.z - Math.sin(this.yaw) * w;
      for (let i = 1; i <= 4; i++) {
        const f = i / 4,
          x = x0 + s * far * f,
          z = z0 + c * far * f;
        let hit = false;
        for (const b of collidersNear(x, z))
          if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) {
            hit = true;
            break;
          }
        if (!hit)
          for (const o of posts)
            if (Math.abs(x - o.x) < o.r + 1 && Math.abs(z - o.z) < o.r + 1) {
              hit = true;
              break;
            }
        if (hit) {
          if (e < 0) r = f;
          else l = f;
          break;
        }
      }
    }
    if (l !== r) {
      const g = l < r ? -(1.15 - l) : 1.15 - r,
        against = turn * g < 0 ? 1 - 0.55 * u : 1;
      turn = clamp(turn + g * k * 1.1 * against, -1, 1);
    }
    return turn;
  }
  // salti, atterraggi e sospensioni: la cassa è appesa a molle e smorzatori su beccheggio, rollio e altezza
  vertical(dt, gy) {
    const sp = Math.abs(this.speed),
      gv = clamp((gy - this.gy) / dt, -24, 0.4 * sp + 0.6);
    this.gy = gy;
    this.vy -= G * dt;
    const ny = this.y + this.vy * dt;
    if (ny <= gy) {
      const hitV = gv - this.vy;
      if (this.air > 0.18 && hitV > 2) {
        this.heaveV -= Math.min(4.5, hitV * 0.45);
        this.lpV -= Math.min(1.6, hitV * 0.1);
        this.onLand(hitV, this.air);
      }
      this.load = damp(this.load, this.air > 0.18 ? 1 : clamp(1 + ((hitV / dt - G) / G) * 0.55, 0.45, 1.5), 9, dt);
      this.air = 0;
      this.y = gy;
      this.vy = gv;
    } else {
      this.y = ny;
      if (ny - gy > 0.05) this.air += dt;
    }
    const road = !this.city || onRoad(this.pos.x, this.pos.z),
      k = this.curb;
    this.curb = damp(this.curb, road ? 0 : 0.15, 22, dt);
    if (Math.abs(this.curb - k) > 0.004) this.heaveV += (this.curb - k) * 9;
    const rough = this.flat > 0 && !this.air ? Math.min(sp, 20) * 0.04 : this.mu < 0.75 && !this.air ? Math.min(sp, 25) * 0.05 : 0;
    this.heaveV += (-this.heave * 170 - this.heaveV * 9 + (rough ? Math.sin(this.pos.x * 2.1) * Math.cos(this.pos.z * 1.7) * rough * 22 : 0)) * dt;
    this.heave = clamp(this.heave + this.heaveV * dt, -0.16, 0.22);
    const cg = this.S.cg;
    this.lpV += ((clamp(-this.ax * cg * 0.03, -0.07, 0.085) - this.lp) * 110 - this.lpV * 11) * dt;
    this.lp += this.lpV * dt;
    this.lrV += ((clamp(this.latA * cg * 0.034, -0.15, 0.15) - this.lr) * 85 - this.lrV * 9.5) * dt;
    this.lr += this.lrV * dt;
    const fly = this.air > 0.08;
    this.pitch = damp(this.pitch, fly ? clamp(-this.vy * 0.035 - this.slope * 0.4, -0.3, 0.34) : -Math.atan(this.slope) + this.lp, fly ? 5 : 26, dt);
    this.roll = damp(this.roll, fly ? this.roll : this.lr + Math.atan(this.bank), 26, dt);
    this.wheelA += (this.speed / 0.345) * dt;
  }

  // ---- giro libero: dentro la città strade piatte e palazzi, fuori terreno vero
  free(dt) {
    const x = this.pos.x,
      z = this.pos.z;
    this.city = inCity(x, z, 3);
    if (Math.max(Math.abs(x), Math.abs(z)) < 860) this.collide();
    if (this.city) {
      this.slope = this.bank = 0;
      this.mu = 1;
      this.land = null;
      return 0;
    }
    this.pos.x = clamp(this.pos.x, -EDGE, EDGE);
    this.pos.z = clamp(this.pos.z, -EDGE, EDGE);
    return this.offroad(dt);
  }
  // quota, pendenza e aderenza del terreno sotto le ruote; urta alberi e massi
  offroad(dt, hits = true) {
    const s = Math.sin(this.yaw),
      c = Math.cos(this.yaw),
      x = this.pos.x,
      z = this.pos.z,
      L = this.S.hl * 0.62,
      H = 0.9,
      g = (this.land = ground(x, z, (this._g ||= {}), this.y)),
      t = (this._t ||= {}),
      y = g.y,
      q = (a, b) => ground(x + a, z + b, t, this.y).y;
    const sl = (q(s * L, c * L) - q(-s * L, -c * L)) / (2 * L),
      bk = (q(c * H, -s * H) - q(-c * H, s * H)) / (2 * H);
    this.slope = damp(this.slope, clamp(sl, -1.2, 1.2), 30, dt);
    this.bank = damp(this.bank, clamp(bk, -0.8, 0.8), 30, dt);
    this.mu = g.e < 0.3 ? g.r.mu || 1 : 0.66;
    if (hits && this.y - y < 5)
      landHits(x, z, p => {
        for (const o of [this.S.hl - 0.8, -(this.S.hl - 0.8)]) {
          const dx = this.pos.x + s * o - p.x,
            dz = this.pos.z + c * o - p.z,
            d = Math.hypot(dx, dz),
            R = p.r + this.S.hw;
          if (d < R && d > 0) this.push(dx / d, dz / d, R - d, o, 'post');
        }
      });
    return y;
  }
  get sunk() {
    return this.y < SEA + 0.3;
  }

  // ---- in gara: barriere, rampe, pedane, pozzanghere, ostacoli
  onRace(dt, R) {
    const T = R.track,
      r = this.S.hw,
      L = this.S.hl - 0.75;
    this.city = !T.land && this.y < 1;
    let s = Math.sin(this.yaw),
      c = Math.cos(this.yaw);
    for (const [st, o] of [
      [this.stF, L],
      [this.stR, -L]
    ]) {
      const w = T.where(this.pos.x + s * o, this.pos.z + c * o, st),
        lim = r - w.in;
      if (lim > 0 && lim < 5 && (w.d > 0 ? w.r.wl : w.r.wr)[w.i] && this.y > T.height(w) - 2.5) {
        const e = -Math.sign(w.d),
          nx = w.r.tz[w.i] * e,
          nz = -w.r.tx[w.i] * e;
        this.push(nx, nz, Math.min(lim, 1.2), o, 'wall');
      }
    }
    const W = (this.W = T.where(this.pos.x, this.pos.z, this.st)),
      low = this.y - this.gy < 0.5;
    if (low && !W.cut) {
      for (const p of T.pads) {
        const e = T.main.closedDelta(W.s, p.s);
        if (Math.abs(e) < 2.6 && Math.abs(W.d - p.d) < 2.3 && this.padT < 0.35) {
          if (this.padT <= 0) {
            this.onPad();
            this.gain(0.16, 'pedana');
          }
          this.padT = 0.75;
        }
      }
      for (const p of T.puddles) {
        const e = T.main.closedDelta(W.s, p.s);
        if (Math.abs(e) < 5.5 && Math.abs(W.d - p.d) < p.w * 0.8) this.wet = 0.22;
      }
      for (const p of T.steam) {
        const st = steamState(p, R.time);
        if (st.on && Math.abs(T.main.closedDelta(W.s, p.s)) < 2 && Math.abs(W.d - p.d) < 2) {
          this.vy = Math.max(this.vy, 7.6);
          this.y += 0.06;
          this.air = Math.max(this.air, 0.06);
          this.yawV += (((this.pos.x * 7) % 1) - 0.5) * 0.5;
          this.onPad('steam');
        }
      }
    }
    for (const m of R.calm ? [] : T.movers) {
      const a = moverState(m, R.time, T);
      if (a.storm) this.whirl(a, dt);
      else if (a.bolt) {
        if (a.on) this.boom(a);
      } else this.strike(a);
    }
    for (const b of R.bodies || []) {
      if (b.slick) {
        if (low && Math.abs(T.main.closedDelta(W.s, b.s)) < b.L) this.wet = 0.2;
      } else if (b.geyser) {
        if (low && this.blastT <= 0 && Math.hypot(this.pos.x - b.x, this.pos.z - b.z) < b.R) {
          this.blastT = 1.2;
          this.vy = Math.max(this.vy, 8.2);
          this.y += 0.06;
          this.air = Math.max(this.air, 0.06);
          this.vel.multiplyScalar(0.72);
          this.yawV += (this.pos.x * 7) % 1 > 0.5 ? 1.2 : -1.2;
          this.spin = 0.5;
          this.hit = 0.6;
          this.onHit(6, 'lava');
        }
      } else if (b.blast) this.boom(b);
      else this.strike(b);
    }
    if (W.in < -0.2) return this.offroad(dt); // fuori dai bordi aperti si finisce sul terreno
    const y = T.height(W),
      f = T.height(T.where(this.pos.x + s * L, this.pos.z + c * L, this.stF)),
      q = T.height(T.where(this.pos.x - s * L, this.pos.z - c * L, this.stR));
    this.slope = damp(this.slope, clamp((f - q) / (2 * L), -0.9, 0.9), 30, dt);
    this.bank = damp(this.bank, 0, 20, dt);
    this.mu = W.cut && T.land ? 0.8 : T.d.grip || 1;
    return y;
  }
  // scoppio: spinge via e in alto chi è vicino
  boom(b) {
    if (this.blastT > 0 || Math.abs(this.y - b.y) > 5) return;
    const ex = this.pos.x - b.x,
      ez = this.pos.z - b.z,
      d = Math.hypot(ex, ez);
    if (d > b.R) return;
    const k = 1 - (0.65 * d) / b.R,
      P = ((b.pow || 10) * k) / Math.sqrt(Math.max(0.8, this.S.m)),
      nx = d > 0.3 ? ex / d : 0,
      nz = d > 0.3 ? ez / d : 0;
    this.blastT = 1;
    this.vel.x = this.vel.x * (1 - 0.35 * k) + nx * P;
    this.vel.z = this.vel.z * (1 - 0.35 * k) + nz * P;
    this.vy = Math.max(this.vy, 3 + 5 * k);
    this.y += 0.06;
    this.air = Math.max(this.air, 0.06);
    this.spin = 0.8;
    this.yawV += (nx * Math.cos(this.yaw) - nz * Math.sin(this.yaw) >= 0 ? 1 : -1) * 2.6 * k;
    this.hit = 0.8;
    this.onHit(5 + 7 * k, 'boom', nx, nz);
  }
  // tornado: risucchia da lontano, solleva chi ci finisce dentro
  whirl(m, dt) {
    const ex = m.x - this.pos.x,
      ez = m.z - this.pos.z,
      d = Math.hypot(ex, ez);
    if (d > m.R || Math.abs(this.y - m.y) > 14) return;
    const k = (1 - d / m.R) / Math.sqrt(Math.max(0.8, this.S.m)),
      nx = ex / Math.max(d, 0.5),
      nz = ez / Math.max(d, 0.5);
    this.vel.x += (nx * 11 + nz * 17) * k * dt;
    this.vel.z += (nz * 11 - nx * 17) * k * dt;
    if (d < 3.2 && this.blastT <= 0) {
      this.blastT = 2;
      this.vy = Math.max(this.vy, 10.5 / Math.sqrt(Math.max(0.9, this.S.m)));
      this.y += 0.06;
      this.air = Math.max(this.air, 0.06);
      this.vel.multiplyScalar(0.6);
      this.spin = 1.1;
      this.yawV += 3.4;
      this.hit = 0.7;
      this.onHit(6, 'storm');
    }
  }
  strike(m) {
    if (!m.on || this.y > (m.y || 0) + (m.h || 3)) return;
    const dx = this.pos.x - m.x,
      dz = this.pos.z - m.z;
    if (Math.abs(dx) + Math.abs(dz) > m.R + 6) return;
    const s = Math.sin(this.yaw),
      c = Math.cos(this.yaw);
    for (const o of [this.S.hl - 0.8, 0, -(this.S.hl - 0.8)]) {
      const x = this.pos.x + s * o,
        z = this.pos.z + c * o,
        r = this.S.hw;
      let nx, nz, pen;
      if (m.r) {
        const ex = x - m.x,
          ez = z - m.z,
          d = Math.hypot(ex, ez) || 1;
        pen = m.r + r - d;
        nx = ex / d;
        nz = ez / d;
      } else {
        const ms = Math.sin(m.yaw),
          mc = Math.cos(m.yaw),
          ex = x - m.x,
          ez = z - m.z,
          f = ex * ms + ez * mc,
          l = ex * mc - ez * ms,
          qf = clamp(f, -m.hl, m.hl),
          ql = clamp(l, -m.hw, m.hw);
        let df = f - qf,
          dl = l - ql,
          d = Math.hypot(df, dl);
        if (d === 0) {
          dl = Math.sign(l) || 1;
          d = 1;
          pen = m.hw - Math.abs(l) + r;
          df = 0;
        } else pen = r - d;
        df /= d;
        dl /= d;
        nx = df * ms + dl * mc;
        nz = df * mc - dl * ms;
      }
      if (pen <= 0) continue;
      this.pos.x += nx * pen;
      this.pos.z += nz * pen;
      const vn = (this.vel.x - m.vx) * nx + (this.vel.z - m.vz) * nz;
      if (vn < 0) {
        const J = -vn * (1.35 / Math.sqrt(Math.max(this.S.m, 0.8)));
        this.vel.x += nx * J;
        this.vel.z += nz * J;
        if (-vn > 2) {
          dent(this, nx, nz, -vn);
          this.spin = 0.7;
          this.yawV += clamp((c * nx - s * nz) * o * -vn * 0.1, -4, 4);
          this.vy = Math.max(this.vy, Math.min(4.5, -vn * 0.22));
          this.hit = Math.min(1, -vn / 12);
          this.onHit(-vn, 'mover', nx, nz);
        }
      }
    }
  }

  // ---- in città: palazzi e pali
  collide() {
    const s = Math.sin(this.yaw),
      c = Math.cos(this.yaw),
      L = Math.max(0.8, this.S.hl - 0.85),
      r = this.S.hw + 0.01;
    for (const o of [L, 0, -L]) {
      const x = this.pos.x + s * o,
        z = this.pos.z + c * o;
      for (const b of collidersNear(x, z)) {
        const px = clamp(x, b.x0, b.x1),
          pz = clamp(z, b.z0, b.z1);
        let dx = x - px,
          dz = z - pz,
          d = Math.hypot(dx, dz);
        if (d === 0) {
          const e = [x - b.x0, b.x1 - x, z - b.z0, b.z1 - z],
            m = Math.min(...e),
            i = e.indexOf(m);
          this.push(i === 0 ? -1 : i === 1 ? 1 : 0, i === 2 ? -1 : i === 3 ? 1 : 0, m + r, o, 'wall');
        } else if (d < r) this.push(dx / d, dz / d, r - d, o, 'wall');
      }
      for (const p of posts) {
        const dx = x - p.x,
          dz = z - p.z;
        if (Math.abs(dx) > 3 || Math.abs(dz) > 3) continue;
        const d = Math.hypot(dx, dz),
          R = r + p.r;
        if (d < R && d > 0) this.push(dx / d, dz / d, R - d, o, 'post');
      }
    }
  }
  push(nx, nz, pen, arm, kind) {
    this.pos.x += nx * pen;
    this.pos.z += nz * pen;
    const vn = this.vel.x * nx + this.vel.z * nz;
    if (vn >= 0) return;
    const imp = -vn;
    this.vel.x += nx * imp * 1.28;
    this.vel.z += nz * imp * 1.28;
    const tx = -nz,
      tz = nx,
      vt = this.vel.x * tx + this.vel.z * tz;
    this.vel.x -= tx * vt * 0.045;
    this.vel.z -= tz * vt * 0.045;
    const s = Math.sin(this.yaw),
      c = Math.cos(this.yaw);
    this.yawV += clamp((c * nx - s * nz) * arm * imp * 0.055, -1.2, 1.2) * (1 - 0.5 * this.aid);
    if (this.aid && kind === 'wall') {
      const sg = tx * s + tz * c >= 0 ? 1 : -1,
        d = wrapAngle(Math.atan2(tx * sg, tz * sg) - this.yaw);
      if (Math.abs(d) < 0.7) this.yaw += d * 0.35 * this.aid;
    }
    if (imp > 1.6) {
      dent(this, nx, nz, imp);
      this.hit = Math.min(1, imp / 12);
      this.heaveV += Math.min(0.9, imp * 0.05);
      this.onHit(imp, kind, nx, nz);
    }
  }
}

// ammaccature: ogni zona della carrozzeria ricorda i colpi presi. nx, nz: dall'ostacolo verso l'auto
export const BODY = { on: true, k: 1 };
export function dent(v, nx, nz, k, yaw = v.yaw) {
  if (k < 2.5 || !BODY.on) return;
  const D = (v.dmg ||= [0, 0, 0, 0]),
    s = Math.sin(yaw),
    c = Math.cos(yaw),
    f = -(nx * s + nz * c),
    l = -(nx * c - nz * s),
    q = Math.min(0.34, (k - 2) * 0.021) * BODY.k * (v.tough ?? 1);
  if (f > 0.25) D[0] = Math.min(1, D[0] + q * f);
  else if (f < -0.25) D[1] = Math.min(1, D[1] - q * f);
  if (l > 0.25) D[2] = Math.min(1, D[2] + q * l);
  else if (l < -0.25) D[3] = Math.min(1, D[3] - q * l);
  v.dents = (v.dents || 0) + 1;
}
export const wreck = v => (v.dmg ? v.dmg[0] + v.dmg[1] + v.dmg[2] + v.dmg[3] : 0);

// scia: quanto si è riparati da un'auto davanti, da 0 a 1
export function draftOf(v, x, z, yaw, sp) {
  if (v.speed < 16 || sp < 12) return 0;
  const s = Math.sin(v.yaw),
    c = Math.cos(v.yaw),
    ex = x - v.pos.x,
    ez = z - v.pos.z,
    f = ex * s + ez * c;
  if (f < 3.5 || f > 26) return 0;
  const l = Math.abs(ex * c - ez * s);
  if (l > 2.4 || Math.cos(yaw - v.yaw) < 0.8) return 0;
  return clamp((26 - f) / 14, 0, 1) * clamp((2.4 - l) / 1.2, 0, 1);
}

// Urto fra due auto. Chi è "remoto" (altro giocatore in rete) non viene spostato: ci pensa il suo computer.
export function bump(a, b) {
  const dx = a.pos.x - b.pos.x,
    dz = a.pos.z - b.pos.z,
    D = Math.hypot(dx, dz);
  if (D > a.S.hl + b.S.hl + 0.4 || Math.abs(a.y - b.y) > 1.15) return 0;
  const as = Math.sin(a.yaw),
    ac = Math.cos(a.yaw),
    bs = Math.sin(b.yaw),
    bc = Math.cos(b.yaw);
  let best = 1e9,
    nx = 0,
    nz = 0;
  for (const [x, z] of [
    [as, ac],
    [ac, -as],
    [bs, bc],
    [bc, -bs]
  ]) {
    const d = dx * x + dz * z,
      ra = a.S.hl * Math.abs(as * x + ac * z) + a.S.hw * Math.abs(ac * x - as * z),
      rb = b.S.hl * Math.abs(bs * x + bc * z) + b.S.hw * Math.abs(bc * x - bs * z),
      o = ra + rb - Math.abs(d);
    if (o < best) {
      best = o;
      const g = d > 0 ? 1 : -1;
      nx = x * g;
      nz = z * g;
    }
  }
  if (best <= 0) return 0;
  const ma = b.remote ? 0.999 : b.S.m / (a.S.m + b.S.m),
    mb = a.remote ? 0.999 : 1 - ma,
    wa = a.remote ? 0 : ma,
    wb = b.remote ? 0 : mb;
  a.pos.x += nx * best * wa;
  a.pos.z += nz * best * wa;
  b.pos.x -= nx * best * wb;
  b.pos.z -= nz * best * wb;
  const rn = (a.vel.x - b.vel.x) * nx + (a.vel.z - b.vel.z) * nz;
  if (rn >= 0) return 0;
  const J = -rn * 1.35,
    sa = b.S.m / (a.S.m + b.S.m),
    sb = 1 - sa;
  if (!a.remote) {
    a.vel.x += nx * J * sa;
    a.vel.z += nz * J * sa;
  }
  if (!b.remote) {
    b.vel.x -= nx * J * sb;
    b.vel.z -= nz * J * sb;
  }
  const armA = -(dx * as + dz * ac),
    armB = dx * bs + dz * bc;
  if (!a.remote) a.yawV += clamp((nx * ac - nz * as) * Math.sign(armA) * J * sa * 0.07, -1.4, 1.4);
  if (!b.remote) b.yawV -= clamp((nx * bc - nz * bs) * Math.sign(armB) * J * sb * 0.07, -1.4, 1.4);
  if (-rn > 1.5) {
    dent(a, nx, nz, -rn);
    dent(b, -nx, -nz, -rn);
    for (const v of [a, b])
      if (!v.remote) {
        v.hit = Math.min(1, -rn / 14);
        v.heaveV += 0.35;
      }
  }
  return -rn;
}

// ---- ostacoli mobili: posizione calcolata dal tempo di gara, quindi uguale per tutti in rete
export function steamState(p, t) {
  const q = (((t + (p.off || 0)) % 3.4) + 3.4) % 3.4;
  return { on: q < 0.75, q, warn: q > 2.7 };
}
// mezzi che tagliano la strada: velocità, mezza lunghezza, mezza larghezza, quanto lontano partono, altezza
const CROSS = { treno: [19, 21, 1.45, 72, 3.4], camion: [15, 3.3, 1.15, 72, 3.4], carrello: [21, 4.6, 0.8, 24, 1.7] };
export function moverState(m, t, T) {
  const lx = Math.cos(m.yaw),
    lz = -Math.sin(m.yaw);
  if (m.t === 'cross') {
    const [V, hl, hw, span, h] = CROSS[m.kind],
      q = (((t + (m.off || 0)) % m.every) + m.every) % m.every,
      u = -span - hl + V * q,
      on = u < span + hl;
    return {
      on,
      x: m.x + lx * u,
      z: m.z + lz * u,
      y: T.land ? m.y : 0,
      yaw: m.yaw + Math.PI / 2,
      hl,
      hw,
      vx: lx * V,
      vz: lz * V,
      R: hl + 2,
      u,
      V,
      eta: (-hl - m.w - u) / V,
      clear: (hl + m.w - u) / V,
      h
    };
  }
  if (m.t === 'storm') {
    const a = ((t + (m.off || 0)) / m.every) * 6.2832,
      es = Math.sin(a) * m.amp,
      u = Math.sin(a * 2.3 + 1) * m.w * 0.62,
      p = T.main.sample(m.s + es + T.len, u);
    return { on: true, storm: true, x: p.x, z: p.z, y: T.land ? p.y : 0, R: 12, u, es };
  }
  if (m.t === 'bolt') {
    const c = t + (m.off || 0) + 100,
      n = Math.floor(c / m.every),
      q = c - n * m.every,
      f = v => v - Math.floor(v),
      h = f(Math.sin(n * 12.9898 + m.s) * 43758.5453),
      u = (h * 2 - 1) * (m.w - 1.5),
      p = T.main.sample(m.s + (f(h * 7.13) * 2 - 1) * 10 + T.len, u);
    return { bolt: true, warn: q > 1 && q < 2.5, q, on: q >= 2.5 && q < 2.6, x: p.x, z: p.z, y: T.land ? p.y : 0, R: 4.4, pow: 9, u };
  }
  const r = m.kind === 'demolizione' ? 1.35 : 1.55,
    A = m.w - (m.kind === 'demolizione' ? -0.6 : r),
    w = 6.2832 / m.every,
    ph = (t + (m.off || 0)) * w,
    u = Math.sin(ph) * A,
    du = Math.cos(ph) * A * w;
  return { on: true, x: m.x + lx * u, z: m.z + lz * u, r, vx: lx * du, vz: lz * du, u, A, ph, R: r, h: 3.2, y: m.y || 0 };
}
export { wrapAngle };
