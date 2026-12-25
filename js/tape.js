// Il nastro: tiene gli ultimi secondi di gara e li fa scorrere all'indietro. Tiene anche i riflessi, cioè il tempo rallentato.

import { wrapAngle } from './config.js';
import { gift } from './fame.js';

const RATE = 0.1,
  KEEP = 90,
  BACK = 6.5; // un'istantanea ogni decimo, nove secondi in tutto; quanto si torna indietro al massimo
const RN = [
    's',
    'prog',
    'lap',
    'lapAt',
    'best',
    'finish',
    'out',
    'wrong',
    'stuck',
    'ghostT',
    'pts',
    'fall',
    'tries',
    'esc',
    'lane',
    'ko',
    'kos',
    'hp',
    'wrecks',
    'pos'
  ],
  SN = ['total', 'chain', 't', 'idle', 'best', 'mult', 'wall'],
  TN = ['time', 'cutT', 'endT', 'wait', 'aiTrap', 'band', 'state', 'ko'];
const AI = ['bias', 'cut', 'cutLap', 'eye', 'late', 'lateT', 'slide', 'side', 'sideT', 'rest', 'leap', 'towed', 'towT'];
const car = v => {
  const o = {
    n: {},
    p: [v.pos.x, v.pos.y, v.pos.z],
    u: [v.vel.x, v.vel.y, v.vel.z],
    st: v.st.i,
    f: v.stF.i,
    r: v.stR.i,
    dmg: v.dmg ? v.dmg.slice() : null,
    src: v.src
  };
  for (const k in v) {
    const t = typeof v[k];
    if (t === 'number' || t === 'boolean') o.n[k] = v[k];
  }
  return o;
};
const put = (v, o) => {
  for (const k in o.n) if (k !== 'manual' && k !== 'dry' && k !== 'aid' && k !== 'remote' && k !== 'id') v[k] = o.n[k];
  v.pos.set(...o.p);
  v.vel.set(...o.u);
  v.st.i = o.st;
  v.stF.i = o.f;
  v.stR.i = o.r;
  v.dmg = o.dmg ? o.dmg.slice() : null;
  v.src = o.src;
};

export class Tape {
  constructor() {
    this.L = [];
    this.race = null;
    this.run = null;
    this.left = 0;
  }
  // quante volte si può usare in questa gara
  start(race, save, ok) {
    this.L.length = 0;
    this.race = race;
    this.run = null;
    this.t = 0;
    this.left = ok ? { facile: 5, media: 3, dura: 3, difficile: 2 }[race.o.diff || 'media'] + gift.nastro(save) : 0;
    this.max = this.left;
  }
  stop() {
    this.race = null;
    this.run = null;
    this.L.length = 0;
  }
  get can() {
    return !!this.race && this.left > 0 && !this.run && this.L.length > 12 && this.race.time > 1.5;
  }
  shot() {
    const R = this.race,
      o = {
        r: {},
        fired: [...R.fired],
        q: R.racers.map(r => {
          const e = { n: {}, times: r.times.length, soft: null, v: car(r.v) };
          for (const k of RN) if (r[k] !== undefined) e.n[k] = r[k];
          if (r.ai) e.ai = Object.fromEntries(AI.map(k => [k, r.ai[k]]));
          if (r.score) {
            e.sc = {};
            for (const k of SN) e.sc[k] = r.score[k];
          }
          return e;
        })
      };
    for (const k of TN) o.r[k] = R[k];
    return o;
  }
  rec(dt) {
    if (!this.race || this.run || !this.max || this.race.time < 0 || this.race.over) return;
    this.t += dt;
    if (this.t < RATE) return;
    this.t %= RATE;
    this.L.push(this.shot());
    if (this.L.length > KEEP) this.L.shift();
  }
  go() {
    if (!this.can) return false;
    this.left--;
    const now = this.shot();
    this.L.push(now);
    this.from = this.L.length - 1;
    this.run = { at: this.L.length - 1, min: Math.max(0, this.L.length - 1 - BACK / RATE), v: 0, t: 0 };
    return true;
  }
  // scorre indietro; ritorna vero finché dura. hold: il tasto è ancora premuto
  back(dt, hold) {
    const Q = this.run,
      R = this.race;
    if (!Q) return false;
    Q.t += dt;
    Q.v = Math.min(26, Q.v + 60 * dt);
    Q.at = Math.max(Q.min, Q.at - Q.v * dt);
    const i = Math.floor(Q.at),
      f = Q.at - i,
      a = this.L[i],
      b = this.L[Math.min(i + 1, this.L.length - 1)];
    this.apply(R, a, b, f);
    if ((!hold && this.from - Q.at >= 28) || Q.at <= Q.min + 1e-6 || Q.t > 4) {
      this.apply(R, a, a, 0);
      this.L.length = i + 1;
      this.run = null;
      this.t = 0;
      return false;
    }
    return true;
  }
  apply(R, a, b, f) {
    for (const k of TN)
      if (a.r[k] !== undefined) R[k] = a.r[k];
      else delete R[k];
    R.time = a.r.time + (b.r.time - a.r.time) * f;
    R.acc = 0;
    R.fired = new Map(a.fired);
    R.racers.forEach((r, i) => {
      const e = a.q[i],
        g = b.q[i];
      for (const k of RN)
        if (e.n[k] !== undefined) r[k] = e.n[k];
        else delete r[k];
      r.times.length = Math.min(r.times.length, e.times);
      r.soft = null;
      if (r.ai && e.ai) Object.assign(r.ai, e.ai);
      if (r.score && e.sc) Object.assign(r.score, e.sc);
      put(r.v, e.v);
      if (f > 0) {
        const v = r.v,
          q = g.v;
        if (Math.hypot(q.p[0] - e.v.p[0], q.p[2] - e.v.p[2]) < 12) {
          v.pos.x += (q.p[0] - v.pos.x) * f;
          v.pos.z += (q.p[2] - v.pos.z) * f;
          v.yaw += wrapAngle(q.n.yaw - v.yaw) * f;
          v.y += (q.n.y - v.y) * f;
          v.gy += (q.n.gy - v.gy) * f;
          v.pitch += (q.n.pitch - v.pitch) * f;
          v.roll += (q.n.roll - v.roll) * f;
          v.wheelA += (q.n.wheelA - v.wheelA) * f;
        }
      }
      r.v.W = null;
      r.v.W = R.track.where(r.v.pos.x, r.v.pos.z, r.v.st);
    });
    R.rank();
  }
}

// ---------------------------------------------------------------- riflessi e rallentatori
export class Reflex {
  constructor() {
    this.v = 1;
    this.on = false;
    this.k = 1;
    this.cut = 0;
    this.len = 3.2;
  }
  start(save) {
    this.v = 1;
    this.on = false;
    this.k = 1;
    this.cut = 0;
    this.len = 3.2 * gift.riflessi(save);
  }
  flip() {
    if (this.on) {
      this.on = false;
      return 0;
    }
    if (this.v < 0.25) return -1;
    this.on = true;
    return 1;
  }
  // colpo di scena breve: una speronata riuscita, una volante fuori uso
  hit(t = 0.55) {
    this.cut = Math.max(this.cut, t);
  }
  feed(q) {
    this.v = Math.min(1, this.v + q);
  }
  // dt vero in ingresso, dt della simulazione in uscita
  step(dt, ok) {
    if (!ok) {
      this.on = false;
      this.cut = 0;
      this.k = 1;
      return dt;
    }
    if (this.on) {
      this.v -= dt / this.len;
      if (this.v <= 0) {
        this.v = 0;
        this.on = false;
      }
    } else this.v = Math.min(1, this.v + dt / 26);
    this.cut = Math.max(0, this.cut - dt);
    const want = this.on ? 0.36 : this.cut > 0 ? 0.3 : 1;
    this.k += (want - this.k) * (1 - Math.exp(-(want < this.k ? 16 : 6) * dt));
    if (Math.abs(this.k - want) < 0.01) this.k = want;
    return dt * this.k;
  }
}
