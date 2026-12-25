// Scuola guida: otto prove brevi, ognuna insegna una cosa sola. Tre medaglie per prova.

import { getTrack } from './tracks.js';
import { vehicle } from './vehicles.js';
import { draftOf } from './player.js';

const it = n => Math.round(n).toLocaleString('it-IT', { useGrouping: 'always' }),
  sec = t => `${t.toFixed(2).replace('.', ',')} s`;
export const LESSONS = [
  {
    id: 'via',
    jp: '発',
    name: 'La partenza',
    how: 'Prima del via porta i giri fra il 60 e l’84% e tienili lì. Poi 220 metri a tavoletta.',
    tch: 'Prima del via tieni il Gas finché l’anello è verde, poi non mollare.',
    track: 'dviale',
    veh: 'kuroi',
    k: 'tempo',
    a: 4,
    len: 220,
    still: true,
    lim: 25,
    s: [5.6, 6.1, 7]
  },
  {
    id: 'stop',
    jp: '止',
    name: 'Frenare in tempo',
    how: 'Accelera e fermati nel riquadro, a 260 metri. Conta la distanza dalla linea.',
    track: 'dviale',
    veh: 'kuroi',
    k: 'stop',
    a: 4,
    len: 260,
    still: true,
    lim: 24,
    s: [1.5, 4, 9]
  },
  {
    id: 'curve',
    jp: '曲',
    name: 'Dentro, fuori',
    how: 'Frena dritto, entra largo, tocca l’interno ed esci col gas aperto. La linea a terra ti mostra come.',
    track: 'torii',
    veh: 'mame',
    k: 'tempo',
    f0: 0.22,
    len: 620,
    v0: 20,
    lim: 70,
    line: true,
    k3: [0.96, 1.05, 1.2]
  },
  {
    id: 'cambio',
    jp: '段',
    name: 'A orecchio',
    how: 'Cambia marcia con {shift} appena la lancetta entra nel rosso. Conta solo quante cambiate perfette fai in 750 metri.',
    tch: 'Tocca Marcia appena diventa rossa. Conta quante cambiate perfette fai in 750 metri.',
    track: 'dviale',
    veh: 'oni',
    k: 'marce',
    a: 4,
    len: 750,
    still: true,
    lim: 45,
    drag: true,
    s: [5, 4, 3],
    up: true
  },
  {
    id: 'scia',
    jp: '吸',
    name: 'Nella scia',
    how: 'Resta incollato dietro al furgone: mezzo minuto, conta quanti secondi passi al riparo.',
    track: 'anello',
    veh: 'kaze',
    k: 'scia',
    f0: 0.16,
    len: 1500,
    v0: 28,
    lim: 32,
    lead: 'tofu',
    s: [17, 12, 6],
    up: true
  },
  {
    id: 'lato',
    jp: '滑',
    name: 'Di traverso',
    how: 'Un colpo di freno a mano entrando in curva, poi gas e sterzo per restare di lato. Quaranta secondi.',
    track: 'xgiostra',
    veh: 'kaze',
    k: 'drift',
    f0: 0.02,
    len: 9e9,
    v0: 12,
    lim: 40,
    s: [3000, 1600, 700],
    up: true
  },
  {
    id: 'salto',
    jp: '飛',
    name: 'Senza terra',
    how: 'Il dosso è fra trecento metri. Tieni il turbo per l’ultimo tratto, poi vola: vale il salto più lungo.',
    track: 'anello',
    veh: 'kuroi',
    k: 'volo',
    f0: 0.018,
    len: 420,
    v0: 36,
    lim: 16,
    s: [30, 22, 14],
    up: true
  },
  {
    id: 'spinta',
    jp: '拳',
    name: 'Le cattive maniere',
    how: 'Butta fuori tre rivali: turbo, fiancata, muro. Conta il tempo.',
    track: 'edo',
    veh: 'raijin',
    k: 'ko',
    f0: 0.1,
    len: 9e9,
    v0: 24,
    lim: 95,
    need: 3,
    s: [24, 42, 95]
  }
];
export const lesson = id => LESSONS.find(l => l.id === id);
// tempo di riferimento della sezione, dal profilo ideale dell'auto della prova
function par(L) {
  const T = getTrack(L.track),
    S = vehicle(L.veh),
    M = T.main;
  let t = 0;
  if (L.still) {
    let v = 0,
      x = 0;
    while (x < L.len) {
      const a = S.a * Math.max(0, 1 - Math.pow(v / S.v, 2.2)) * 1.0 + 0.4;
      v += a / 60;
      x += v / 60;
      t += 1 / 60;
    }
    return t;
  }
  const P = T.speeds(S.g * 0.95, 14, S.v * 1.05);
  let v = L.v0;
  for (let s = L.f0 * M.len, e = s + L.len; s < e; s += M.ds) {
    const w = P[M.at(Math.round(s / M.ds))];
    v = Math.min(w, Math.sqrt(v * v + 2 * S.a * Math.max(0.05, 1 - Math.pow(v / S.v, 2.2)) * M.ds));
    t += M.ds / Math.max(4, v);
  }
  return t;
}
export const goals = L => L.s || (L.s = L.k3.map(k => Math.round(par(L) * k * 100) / 100));
export const show = (L, v) =>
  L.k === 'tempo' || L.k === 'ko'
    ? sec(v)
    : L.k === 'stop'
      ? `${v.toFixed(1).replace('.', ',')} m`
      : L.k === 'scia'
        ? `${v.toFixed(1).replace('.', ',')} s`
        : L.k === 'marce'
          ? `${v} ${v === 1 ? 'cambiata' : 'cambiate'}`
          : L.k === 'volo'
            ? `${Math.round(v)} m`
            : `${it(v)} punti`;
export const medalOf = (L, v) => {
  if (v === null) return 0;
  const g = goals(L),
    i = g.findIndex(q => (L.up ? v >= q : v <= q));
  return i < 0 ? 0 : 3 - i;
}; // 3 oro, 2 argento, 1 bronzo

export class School {
  constructor() {
    this.L = null;
  }
  // rivali che servono alla prova
  grid(L) {
    return L.k === 'scia'
      ? [{ name: 'Furgone', veh: L.lead, paint: 0xf0f0ea, neon: 0x35ff9e, kind: 'ai', id: 'ai0' }]
      : L.k === 'ko'
        ? [
            ['Goro', 'kuroi', 0x1f3a9a],
            ['Mika', 'mame', 0xffa0c8],
            ['Jiro', 'taxi', 0xe2b81c],
            ['Hana', 'yatai', 0xd01a2a]
          ].map(([name, veh, paint], i) => ({ name, veh, paint, neon: 0xff3b2a, kind: 'ai', id: 'ai' + i }))
        : [];
  }
  start(race, L, me) {
    this.L = L;
    this.race = race;
    this.me = me;
    this.s0 = L.a ?? L.f0 * race.track.len;
    this.v = 0;
    this.fly = 0;
    this.best = 0;
    this.out = null;
    this.t0 = null;
    this.shifts = 0;
    const T = race.track,
      set = (r, s, d, v) => {
        const p = T.main.sample(s, d),
          q = r.v;
        q.place(p.x, p.z, p.yaw, p.y);
        q.st.i = q.stF.i = q.stR.i = T.main.at(Math.round((((s % T.len) + T.len) % T.len) / T.main.ds));
        if (v) {
          q.vel.set(Math.sin(p.yaw) * v, 0, Math.cos(p.yaw) * v);
          q.speed = v;
        }
        r.s = ((s % T.len) + T.len) % T.len;
        r.prog = r.s;
        r.lap = 1;
        q.boost = 0.6;
      };
    set(me, this.s0, L.drag ? 1.8 : 0, 0);
    this.go = false;
    this.put = () => {
      if (!L.still) set(me, this.s0, 0, L.v0);
      race.racers
        .filter(r => r !== me)
        .forEach((r, i) => set(r, this.s0 + (L.k === 'scia' ? 15 : 22 + i * 14), (i % 2 ? 1 : -1) * (L.k === 'scia' ? 0 : 1.8), L.v0));
    };
    if (!L.still) this.put();
    me.v.manual = !!L.drag;
    me.v.dry = L.k === 'marce';
    race.racers.forEach(r => {
      r.pace = L.k === 'scia' && r !== me ? 31 : L.k === 'ko' && r !== me ? 0.8 : 0;
    });
    if (L.k === 'drift') me.v.boost = 0.4;
  }
  stop() {
    this.L = null;
    this.race = null;
  }
  dist() {
    const M = this.race.track.main;
    return M.closedDelta(this.me.s, ((this.s0 % M.len) + M.len) % M.len);
  }
  shifted(q) {
    if (this.L?.k === 'marce' && q > 0 && this.go) this.shifts++;
  }
  // ritorna { v, medal } quando la prova finisce. v: null se non è valida
  step(dt) {
    const L = this.L,
      R = this.race,
      v = this.me.v;
    if (!L || this.out) return null;
    const t = R.time;
    if (t < 0) {
      if (!L.still) {
        v.vel.set(0, 0, 0);
      }
      return null;
    }
    if (!this.go) {
      this.go = true;
      this.put();
      this.trav = 0;
      this.ls = this.me.s;
      return null;
    }
    const M = R.track.main;
    this.trav += Math.max(-4, Math.min(8, M.closedDelta(this.me.s, this.ls)));
    this.ls = this.me.s;
    const x = this.trav,
      sp = Math.abs(v.speed),
      end = q => (this.out = { v: q, medal: medalOf(L, q) });
    this.x = x;
    this.t = t;
    if (L.k === 'tempo') {
      this.v = t;
      if (x >= L.len) return end(t);
      if (t > L.lim) return end(null);
    } else if (L.k === 'stop') {
      this.v = L.len - x;
      if (sp < 0.35 && x > 40) return end(Math.abs(L.len - x));
      if (t > L.lim || x > L.len + 30) return end(null);
    } else if (L.k === 'marce') {
      this.v = this.shifts;
      if (x >= L.len) return end(this.shifts);
      if (t > L.lim) return end(null);
    } else if (L.k === 'scia') {
      const o = R.racers.find(r => r !== this.me);
      if (draftOf(v, o.v.pos.x, o.v.pos.z, o.v.yaw, o.v.speed) > 0.3) this.v += dt;
      if (t > L.lim) return end(this.v);
    } else if (L.k === 'drift') {
      this.v = this.me.score?.live || 0;
      if (t > L.lim) {
        this.me.score?.bank();
        return end(this.me.score?.total || 0);
      }
    } else if (L.k === 'volo') {
      if (v.air > 0.05) this.fly += sp * dt;
      else {
        this.best = Math.max(this.best, this.fly);
        this.fly = 0;
      }
      this.v = Math.max(this.best, this.fly);
      if ((x >= L.len || t > L.lim) && !this.fly) return end(this.best);
    } else if (L.k === 'ko') {
      this.v = t;
      if (this.me.kos >= L.need) return end(t);
      if (t > L.lim) return end(null);
    }
    return null;
  }
  // riga da mostrare: titolo, numero grande, traguardo
  text() {
    const L = this.L,
      g = goals(L),
      q = L.k === 'stop' ? `${Math.max(0, this.v).toFixed(0)} m` : L.k === 'ko' ? `${this.me.kos}/${L.need}` : show(L, this.v || 0),
      names = ['oro', 'argento', 'bronzo'],
      i = L.k === 'stop' ? 0 : g.findIndex(s => (L.up ? this.v < s : this.v <= s));
    let goal;
    if (L.up) {
      const n = [2, 1, 0].find(k => this.v < g[k]);
      goal = n === undefined ? 'oro!' : `${names[n]} a ${show(L, g[n])}`;
    } else goal = L.k === 'stop' ? 'fermati a zero' : i < 0 ? 'fuori tempo' : `${names[i]} entro ${show(L, g[i])}`;
    return {
      name: L.name,
      big: L.k === 'ko' ? `${q}   ${sec(this.v || 0)}` : q,
      goal: ['scia', 'drift'].includes(L.k) ? `${goal}, ancora ${Math.max(0, Math.ceil(L.lim - (this.t || 0)))} s` : goal
    };
  }
}
