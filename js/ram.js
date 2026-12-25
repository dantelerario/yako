// Speronate: chi spinge un rivale contro un muro, nel traffico o nel vuoto lo butta fuori per qualche secondo e si riprende il turbo.
// Qui sta anche la Furia, la gara in cui conta solo quello.

import { clamp } from './config.js';
import { gift } from './fame.js';

export const FURY = { time: 120, hp: 100, lives: 3, goals: { facile: [9, 6, 3], media: [12, 8, 5], dura: [13, 9, 6], difficile: [15, 11, 7] } };
export const furyMedal = (kos, diff) => ['oro', 'argento', 'bronzo'][FURY.goals[diff || 'media'].findIndex(g => kos >= g)] || null;
const SPIN = 2.5;

export class Ram {
  constructor() {
    this.race = null;
    this.cb = {};
  }
  // mine: chi guida davvero su questo schermo
  start(race, save, mine) {
    // nei duelli e nelle prove a punti conta solo la guida
    this.race =
      ['gara', 'campionato', 'inseguimento', 'furia', 'streetx'].includes(race.mode) || ['ko', 'prima'].includes(race.o.lesson?.k) ? race : null;
    this.mine = mine;
    this.k = gift.pugno(save);
    this.trap = null; // quella dell'altra gara non deve colpire in questa
    this.fury = race.mode === 'furia';
    for (const r of race.racers) {
      r.ko = 0;
      r.kos = 0;
      r.hp = FURY.hp;
      r.wrecks = 0;
      r.by = null;
      r.safe = 0;
    }
    race.fury = this.fury ? this : null;
  }
  stop() {
    this.race = null;
  }
  live(r) {
    return r && !r.out && !(r.ko > 0) && !r.finish && !(r.ghostT > 0);
  }
  // contatto fra due auto in gara
  touch(a, b, k) {
    const R = this.race;
    if (!R || R.time < 1 || R.over) return;
    for (const [me, him] of [
      [a, b],
      [b, a]
    ]) {
      if (!this.live(me) || !this.live(him)) continue;
      const dx = him.v.pos.x - me.v.pos.x,
        dz = him.v.pos.z - me.v.pos.z,
        d = Math.hypot(dx, dz) || 1,
        mine = this.mine(me),
        sm = him.v.S.m / (me.v.S.m + him.v.S.m),
        J = k * 1.35,
        push = (me.v.vel.x * dx + me.v.vel.z * dz) / d + J * sm,
        his = (him.v.vel.x * dx + him.v.vel.z * dz) / d - J * (1 - sm); // velocità di prima dell'urto: chi andava più forte verso l'altro è l'aggressore

      if (mine && him.isAI) {
        const pw = k * Math.sqrt(clamp(me.v.S.m / him.v.S.m, 0.5, 2.2)) * this.k * (me.v.boosting ? 1.25 : 1) * (this.fury ? 1.15 : 1);
        if (Math.abs(push) < Math.abs(his) || R.time < (him.safe || 0)) continue;
        him.by = { r: me, t: R.time, pw: Math.max(pw, him.by && R.time - him.by.t < 0.8 ? him.by.pw : 0) };
        if (pw > (this.fury ? 11.5 : 14.5)) this.out(him, me, 'colpo');
      } else if (this.fury && mine && k > 2.2) this.hurt(me, (k - 1.6) * 2.4 * Math.sqrt(clamp(him.v.S.m / me.v.S.m, 0.6, 1.8)), him);
    }
  }
  // un'auto ha urtato qualcosa: muro, ostacolo, trappola
  crash(r, k, kind) {
    const R = this.race;
    if (!R || R.time < 1 || R.over || !this.live(r)) return;
    const by = r.by;
    if (r.isAI) {
      if (by && R.time - by.t < 1.5 && by.pw > 2.4 && k > (this.fury ? 5 : 6.2)) return this.out(r, by.r, kind === 'wall' ? 'muro' : 'ostacolo');
      const T = this.trap;
      // solo chi sta davvero sotto la trappola: treni e massi di passaggio non contano
      if (!T || R.time - T.t > 3.2 || Math.abs(R.track.main.closedDelta(T.s, r.s)) > 45 || !['mover', 'boom', 'lava'].includes(kind) || k <= 3)
        return;
      if (T.r === r) return this.out(r, null, 'trappola'); // nella propria trappola: resta fuori, ma il punto non è di nessuno
      if (this.live(T.r)) return this.out(r, T.r, 'trappola');
    } else if (this.fury && this.mine(r) && k > 3) this.hurt(r, (k - 2.4) * 1.9, null);
  }
  fell(r) {
    const by = r.by;
    if (this.race && r.isAI && by && this.race.time - by.t < 4 && this.live(r)) this.out(r, by.r, 'vuoto');
  }
  hurt(r, d, by) {
    r.hp = Math.max(0, r.hp - d);
    if (r.hp <= 0) {
      r.wrecks++;
      if (by) by.kos++;
      this.spin(r, null);
      this.cb.wrecked?.(r, by);
    }
  }
  spin(r, me) {
    const v = r.v;
    r.ko = SPIN;
    r.by = null;
    v.spin = 1.4;
    v.boost = Math.min(v.boost, 0.2);
    v.vel.multiplyScalar(0.72);
    const e = me ? Math.sign((v.pos.x - me.v.pos.x) * Math.cos(v.yaw) - (v.pos.z - me.v.pos.z) * Math.sin(v.yaw)) || 1 : 1;
    v.yawV += e * 5.2;
    v.vy = Math.max(v.vy, 3.4);
    v.y += 0.05;
    v.air = Math.max(v.air, 0.06);
    v.dmg = (v.dmg || [0, 0, 0, 0]).map(q => Math.min(1, q + 0.45));
  }
  // me: chi l'ha buttato fuori, o null se ha fatto tutto da solo
  out(r, me, how) {
    this.spin(r, me);
    r.safe = this.race.time + (this.fury ? 5 : 11);
    if (me) me.kos++;
    this.cb.out?.(r, me, how);
  }
  // ogni fotogramma: chi è fuori combattimento torna in pista
  step(dt) {
    const R = this.race;
    if (!R) return;
    for (const r of R.racers)
      if (r.ko > 0) {
        r.ko -= dt;
        if (r.ko <= 0) {
          r.ko = 0;
          R.reset(r);
          r.v.boost = r.isAI ? 0.5 : 0.6;
          if (this.fury) {
            if (r.isAI) this.back(r);
            else r.hp = FURY.hp;
          }
          if (!r.isAI || !this.fury) {
            const v = r.v,
              q = 13;
            v.vel.set(Math.sin(v.yaw) * q, 0, Math.cos(v.yaw) * q);
            v.speed = q;
          }
          this.cb.back?.(r);
        }
      }
    if (!this.fury || R.over) return;
    const H = R.racers.filter(r => !r.isAI);
    for (const r of R.racers)
      if (r.isAI && !(r.ko > 0) && H.length) {
        const h = H.reduce((a, b) => (Math.abs(R.track.main.closedDelta(r.s, b.s)) < Math.abs(R.track.main.closedDelta(r.s, a.s)) ? b : a)),
          e = R.track.main.closedDelta(r.s, h.s);
        r.away = e > 95 || e < -150 ? (r.away || 0) + dt : 0;
        if (r.away > 2.2) {
          r.away = 0;
          this.back(r);
        }
      }
  }
  // un rivale rientra poco dietro chi guida, già lanciato
  back(r) {
    const R = this.race,
      T = R.track,
      H = R.racers.filter(q => !q.isAI && !(q.ko > 0));
    if (!H.length) return;
    const h = H[Math.floor(Math.random() * H.length)];
    let s = h.s - 34;
    for (let k = 0; k < 8; k++) {
      const p = T.main.sample(s);
      if (R.racers.every(o => o === r || Math.hypot(o.v.pos.x - p.x, o.v.pos.z - p.z) > 9)) break;
      s -= 11;
    }
    const p = T.main.sample(s, (Math.random() - 0.5) * 3),
      v = r.v,
      b = v.boost,
      q = Math.max(14, h.v.speed * 1.02);
    v.place(p.x, p.z, p.yaw, p.y);
    v.st.i = v.stF.i = v.stR.i = T.main.at(Math.round((((s % T.len) + T.len) % T.len) / T.main.ds));
    v.boost = Math.max(b, 0.5);
    v.vel.set(Math.sin(p.yaw) * q, 0, Math.cos(p.yaw) * q);
    v.speed = q;
    const d = T.main.closedDelta(((s % T.len) + T.len) % T.len, h.s);
    r.s = ((s % T.len) + T.len) % T.len;
    r.prog = h.prog + d;
    r.ghostT = 0.8;
    r.soft = null;
    if (r.ai) {
      r.ai.cut = null;
      r.ai.bias = 0;
    }
  }
  // guida dei rivali nella Furia: cercano il contatto. Ritorna bersaglio laterale e velocità voluta
  aim(r, W, sp) {
    const R = this.race,
      M = R.track.main;
    let h = null,
      bd = 1e9;
    for (const q of R.racers) {
      if (q.isAI || q.ko > 0 || q.out) continue;
      const e = M.closedDelta(q.s, W.s);
      if (Math.abs(e) < bd) {
        bd = Math.abs(e);
        h = q;
      }
    }
    if (!h) return null;
    const e = M.closedDelta(h.s, W.s),
      hd = h.v.W?.d ?? 0,
      hs = Math.max(0, h.v.speed),
      len = h.v.S.hl + r.v.S.hl,
      sd = r.k % 2 ? 1 : -1,
      hot = Math.sin(R.time * 0.9 + r.k * 2.1) > -0.35;
    let d = null,
      v = null;
    if (Math.abs(e) < 46) {
      d = hd + (Math.abs(e) < len + 1.5 ? 0 : sd * (hot ? 1.2 : 2.6));
      if (!hot && Math.abs(e) < len + 3) d = hd + sd * 3.4;
      v = hs + clamp(e * 0.55 + (hot ? 2.4 : -0.8), -7, 11);
    } else v = e > 0 ? hs + 10 : hs - 9;
    void sp;
    return { d, v };
  }
}
