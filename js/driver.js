// Chi guida le altre auto: bravura per livello, carattere di ogni rivale, traiettoria, sorpassi, trappole, turbo.
// La gara (race.js) chiede a ogni passo che comandi dare; qui dentro non si muove niente.

import { clamp, wrapAngle } from './config.js';
import { moverState } from './player.js';
import { COST, DUR } from './traps.js';

export const LEVELS = ['facile', 'media', 'dura', 'difficile'];
export const LEVEL = { facile: 'Tranquilli', media: 'Svegli', dura: 'Agguerriti', difficile: 'Spietati' };
// il valore salvato nei duelli vinti: 1, 2 e 3 sono quelli di sempre, il livello nuovo sta in mezzo
export const RANK = { facile: 1, media: 2, dura: 2.5, difficile: 3 };

// v velocità, g tenuta sfruttata, err imprecisione, cut scorciatoie, boost turbo, trap trappole
export const SKILL = {
  facile: { v: 0.855, g: 0.774, err: 0.97, cut: 0, boost: 0.25, trap: 0.05 },
  media: { v: 0.913, g: 0.854, err: 0.6, cut: 0.15, boost: 0.6, trap: 0.16 },
  dura: { v: 0.947, g: 0.888, err: 0.42, cut: 0.25, boost: 0.8, trap: 0.24 },
  difficile: { v: 0.972, g: 0.92, err: 0.3, cut: 0.35, boost: 1, trap: 0.34 },
  prova: { v: 0.92, g: 0.86, err: 0.6, cut: 0.15, boost: 0.6, trap: 0.16 } // il pilota medio di tools/prova.py: non si tocca
};

// Il carattere. 1 vuol dire «come tutti», 0 «mai».
//   v, g      passo, e quanto osa in curva              err   sbavature: tiene male la linea e ogni tanto stacca tardi
//   pass      voglia di sorpassare                      block si sposta davanti a chi arriva da dietro
//   hold      non cede la traiettoria: chi c'è si sposti ram   cerca il contatto quando è affiancato
//   tow       resta in scia e aspetta                   trap  uso delle trappole
//   thin      più svelto dove la strada è stretta       fly   non alza il piede su salti e ponti
//   slide     entra in curva col freno a mano           save  tiene il turbo da parte e poi lo usa tutto insieme
//   clean     lascia spazio quando passa e quando segue
//   wide      usa tutta la strada: entra largo, sfiora la corda, esce largo
//   top       quanto spinge in rettilineo
const PLAIN = {
  v: 1,
  g: 1,
  err: 1,
  pass: 1,
  block: 0,
  hold: 0,
  ram: 0,
  tow: 0,
  trap: 1,
  thin: 0,
  fly: 0,
  slide: 0,
  save: 0,
  clean: 0,
  wide: 0,
  top: 1,
  cut: 1
};
export const STYLE = {
  Goro: { v: 1.06, g: 0.94, err: 0.6, pass: 0.5, block: 1, trap: 0.4, cut: 0 },
  Akane: { v: 1.02, top: 0.9, g: 1.24, err: 0.1, pass: 1, trap: 0.3, clean: 1, wide: 1 },
  Mika: { v: 0.988, g: 0.995, err: 2.1, pass: 2.2, trap: 1, cut: 2.2 },
  Ryo: { v: 1.07, g: 1.03, err: 1, pass: 1.2, ram: 1, trap: 1.2 },
  'Signora Kato': { v: 0.997, g: 0.985, err: 0.15, pass: 0.3, hold: 1, trap: 0.5, cut: 0 },
  'Ispettore Oba': { v: 0.985, g: 0.99, err: 0.05, pass: 0.8, trap: 3, cut: 0, clean: 0.7 },
  Nadia: { v: 0.993, g: 0.995, err: 0.12, pass: 0.9, thin: 1, trap: 0.7, clean: 0.6 },
  Sora: { v: 0.995, g: 0.98, err: 0.6, pass: 1, fly: 1 },
  'Tetsuo K.': { v: 1.008, g: 1.02, err: 0.6, pass: 1, slide: 1 },
  Hana: { v: 0.985, g: 0.99, err: 0.7, pass: 1, save: 1 },
  Jiro: { v: 1.014, g: 1.0, err: 0.4, pass: 0.55, tow: 1, block: 0.7, trap: 0.8 },
  Yakō: { v: 1.01, g: 1.03, err: 0, pass: 1.3, trap: 1.4 }
};
export const styleOf = name => ({ ...PLAIN, ...(STYLE[String(name || '').replace('Il cugino di ', '')] || {}) });

const GRAV = 24, // la stessa dei salti in player.js
  CALM = 25, // secondi senza trappole dei rivali dopo il via
  BALL = 1.55;
// fuori combattimento, passata la botta: lampeggia e ci si passa attraverso
export const dazed = r => r.ko > 0 && r.ko < 2.1;
const at = (M, s) => ((Math.round(s / M.ds) % M.n) + M.n) % M.n;

// Velocità oltre la quale, saltando da qui, si atterra fuori strada: rampe e dossi. Una volta per pista.
function leaps(T) {
  if (T._leap) return T._leap;
  const M = T.main,
    out = new Float32Array(M.n).fill(999),
    H = q => T.height({ r: M, i: M.at(q), f: 0, d: 0, s: M.at(q) * M.ds, cut: null });
  const h = Float32Array.from({ length: M.n }, (_, q) => H(q)),
    miss = (q, v) => {
      // volo in linea retta da q: quanto si finisce lontano dal centro prima di toccare terra
      const i0 = M.at(q),
        rise = ((h[i0] - h[M.at(q - 1)]) / M.ds) * v;
      let worst = 0,
        up = 0;
      for (let d = M.ds; d < 80; d += M.ds) {
        const t = d / v,
          y = h[i0] + rise * t - (GRAV * t * t) / 2,
          j = M.at(q + Math.round(d / M.ds));
        if (y < h[j] - 0.02) break;
        up = t;
        const x = M.x[i0] + M.tx[i0] * d,
          z = M.z[i0] + M.tz[i0] * d;
        worst = Math.max(worst, Math.abs((x - M.x[j]) * M.tz[j] - (z - M.z[j]) * M.tx[j]) - (M.w[j] - 3.2));
      }
      return up > 0.12 ? worst : -9;
    };
  for (let q = 0; q < M.n; q++) {
    if (miss(q, 62) <= 0) continue;
    let v = 60;
    while (v > 18 && miss(q, v) > 0) v -= 2;
    out[q] = v;
  }
  return (T._leap = out);
}

// Il profilo di velocità di un pilota: curve, frenate, salti, strettoie
function profile(T, S, sk, st) {
  const M = T.main,
    N = M.n,
    grip = T.d.grip || 1,
    lat = S.g * sk.g * 0.96 * grip,
    brake = 14 * grip,
    top = S.v * (st.save ? 1.34 : 1.22) * st.top,
    leap = leaps(T),
    p = new Float32Array(N);
  for (let q = 0; q < N; q++) {
    // sui dossi l'auto si alleggerisce e tiene meno: conta anche la curva in verticale
    const drop = Math.max(0, -(M.y[M.at(q + 5)] - 2 * M.y[q] + M.y[M.at(q - 5)]) / (25 * M.ds * M.ds)),
      bend = T.kap[q] < 0.0012 ? T.kap[q] : T.kap[q] + (lat * drop) / GRAV;
    const slim = clamp((5.6 - M.w[q]) / 1.4, 0, 1), // 1 dove la strada è davvero stretta
      k = 1 + st.thin * (slim * 0.17 - (1 - slim) * 0.015) - (1 - st.thin) * slim * 0.02,
      br = M.br[q] ? 1 + st.fly * 0.07 : 1;
    p[q] = Math.min(top, Math.sqrt((lat * k * k) / Math.max(bend, 1e-4)) * br, leap[q] * (st.fly ? 1.04 : 0.97));
  }
  for (let r = 0; r < 2; r++)
    for (let q = N - 1; q >= 0; q--) {
      const n = M.at(q + 1),
        up = (M.y[n] - M.y[q]) / M.ds;
      p[q] = Math.min(p[q], Math.sqrt(p[n] * p[n] + 2 * Math.max(5, brake + 12 * up) * M.ds));
    }
  return p;
}

// R: la gara, r: chi corre, k: posto in griglia. Usa il generatore della gara, così la stessa gara si ripete uguale
export function makeBrain(R, r, k) {
  const L = SKILL[R.o.diff || 'media'],
    q = R.R,
    st = styleOf(r.name),
    v = r.v.S,
    T = R.track;
  const sk = {
    ...L,
    v: L.v * st.v * (0.985 + 0.03 * q()) * (r.level || 1),
    g: L.g * st.g * (0.975 + 0.04 * q()) * (r.level || 1),
    err: L.err * st.err,
    cut: L.cut * st.cut,
    trap: L.trap * st.trap
  };
  if (T.land) sk.g = Math.min(sk.g, 0.96 / (sk.v * sk.v)); // sui monti un bordo può essere il vuoto: nessuno va oltre la tenuta
  const W = r.v.W || T.where(r.v.pos.x, r.v.pos.z, r.v.st);
  return {
    sk,
    st,
    prof: profile(T, v, sk, st),
    bias: 0,
    wob: q() * 9,
    eye: q(),
    red: 0.8 + q() * 0.3 * L.err,
    cut: null,
    cutLap: -1,
    k,
    lane: W.d, // corsia di partenza: si tiene fino alla prima curva
    turn: firstTurn(T),
    late: 0,
    lateT: 3 + q() * 8,
    slide: 0,
    rest: 0,
    leap: -9,
    towed: 0,
    towT: -9,
    side: 0
  };
}
// metri dal via alla prima curva vera
function firstTurn(T) {
  if (T._turn) return T._turn;
  const M = T.main;
  let s = 30;
  while (s < 420 && T.kap[M.at(Math.round(s / M.ds))] < 0.011) s += M.ds;
  return (T._turn = s);
}

// ---------------------------------------------------------------- una decisione
export function think(R, r, dt) {
  const T = R.track,
    M = T.main,
    v = r.v,
    A = r.ai,
    st = A.st,
    W = v.W || T.where(v.pos.x, v.pos.z, v.st),
    inp = { steer: 0, throttle: 1, brake: 0, hand: false, boost: false },
    sp = Math.max(0, v.speed),
    look = 5.5 + sp * 0.36;
  const P = { tx: undefined, tz: 0, vt: undefined, cap: 999, slow: 1, care: 1 };
  shortcut(R, r, W, look, P);

  // dove stare: traiettoria ideale, più quello che impongono gli altri, più le proprie sbavature
  const C = crowd(R, r, W, sp),
    q0 = at(M, W.s + look),
    wide = C.alone && M.w[q0] > 4.8 ? st.wide : 0,
    room = M.w[q0] - 1.5 + wide * 0.35;
  A.bias += (C.want - A.bias) * Math.min(1, dt * (C.quick || 2.5));
  P.cap = Math.min(P.cap, C.cap);
  if (C.jab) {
    const i = at(M, W.s + 6 + sp * 0.16),
      d = clamp(C.want + (R.track.off[i] || 0), 1.2 - M.w[i], M.w[i] - 1.2);
    P.tx = M.x[i] + M.tz[i] * d;
    P.tz = M.z[i] - M.tx[i] * d;
  }
  const wob = Math.sin(R.time * 0.7 + A.wob) * 0.6 * A.sk.err;
  let o = (C.at ?? T.off[q0] * (1 + wide * 0.25) + A.bias + wob) + (A.late > 0 ? -Math.sign(M.k[q0]) * 1.1 : 0);
  // alla partenza ognuno tiene la sua corsia fino alla prima curva, poi scivola sulla linea
  const run = r.prog;
  if (run < A.turn + 90 && r.lap < 2) {
    const h = clamp((A.turn + 90 - run) / 90, 0, 1);
    o = o * (1 - h) + (A.lane + clamp(A.bias, -1, 1)) * h;
  }
  o = clamp(o, -room, room);
  if (P.tx === undefined) {
    P.tx = M.x[q0] + M.tz[q0] * o;
    P.tz = M.z[q0] - M.tx[q0] * o;
  }
  const F = R.fury && !r.finish ? R.fury.aim(r, W, sp) : null;
  if (F && F.d !== null && !W.cut) {
    const i = M.at(Math.round((W.s + 3 + sp * 0.22) / M.ds)),
      d = clamp(F.d, 1.2 - M.w[i], M.w[i] - 1.2);
    P.tx = M.x[i] + M.tz[i] * d;
    P.tz = M.z[i] - M.tx[i] * d;
  }
  movers(R, A, W, sp, look, P);
  fallen(R, A, W, look, P);
  traps(R, r, dt);

  if (v.red && v.r01 > A.red && R.R() < 0.5) v.want = true;
  const da = wrapAngle(Math.atan2(P.tx - v.pos.x, P.tz - v.pos.z) - v.yaw);
  inp.steer = clamp(da * 3.0 - v.yawV * 0.1, -1, 1);

  // quanto andare
  const band = R.band || 0,
    qi = at(M, W.s + sp * 0.14),
    lap = clamp((band - r.prog) / 320, -0.05, 0.08);
  let tgt = P.vt ?? A.prof[qi] * A.sk.v * (1 + lap);
  if (A.late > 0) tgt *= 1.09;
  if (F) tgt = clamp(F.v, 9, tgt * 1.16);
  if (r.pace) tgt = r.pace > 2 ? Math.min(tgt, r.pace) : tgt * r.pace;
  tgt = Math.min(tgt, P.cap) * P.slow * P.care;
  if (Math.abs(da) > 0.9) tgt = Math.min(tgt, 11);
  if (sp > tgt + 1.2) {
    inp.throttle = 0;
    inp.brake = clamp((sp - tgt) / 5, 0.25, 1);
  } else if (sp > tgt) inp.throttle = 0.25;
  if (P.slow === 0) {
    inp.throttle = 0;
    inp.brake = sp < 0.8 ? 0 : 1;
  }
  turbo(R, r, qi, inp);
  if (!F) slips(R, A, M, W, sp, dt);
  if (st.slide && !F) slideIn(R, A, T, W, sp, dt, inp, da);
  if (T.land && !W.cut) edge(M, v, W, sp, inp);
  freeSelf(R, r, sp, P.slow, dt, inp);
  return inp;
}

// scorciatoia: rallenta, infila il vicolo, segue il suo asse; se la manca lascia perdere
function shortcut(R, r, W, look, P) {
  const T = R.track,
    M = T.main,
    A = r.ai,
    v = r.v;
  for (const c of T.cuts)
    if (!W.cut && A.cutLap !== r.lap) {
      const e = M.closedDelta(c.s0, W.s);
      if (e > 0 && e < 40) {
        A.cutLap = r.lap;
        A.cut = R.R() < A.sk.cut ? c : null;
      }
    }
  if (!A.cut) return;
  const c = A.cut,
    past = M.closedDelta(W.s, c.s0);
  if (W.cut === c) {
    const q = c.r.locate(v.pos.x, v.pos.z).s;
    if (q > c.r.len - 9) A.cut = null;
    else {
      const p = c.r.sample(q + look * 0.8);
      P.tx = p.x;
      P.tz = p.z;
      P.vt = q > 12 && q < c.r.len - 26 ? 24 : 12.5;
    }
  } else if (past > 9 || past < -60) A.cut = null;
  else {
    const p = c.r.sample(clamp(past + look * 0.9, 0, 16));
    if (past > -26) {
      P.tx = p.x;
      P.tz = p.z;
    }
    P.vt = past > -20 ? 12.5 : past > -40 ? 20 : undefined;
  }
}

// gli altri: sorpassare, stare in scia, chiudere la porta, spingere, tenere la distanza
function crowd(R, r, W, sp) {
  const A = r.ai,
    st = A.st,
    v = r.v,
    M = R.track.main,
    s = Math.sin(v.yaw),
    c = Math.cos(v.yaw),
    out = { want: 0, cap: 999, quick: 0, at: null },
    stops = [],
    early = R.time < 22 || r.prog < A.turn + 120,
    straight = Math.abs(M.k[at(M, W.s + 14)]) < 0.006,
    zip = funnel(R, W),
    // si sperona dove c'è posto: nei tornanti e nelle strettoie una botta ferma tutti
    fight = st.ram && !early && !R.calm && calmRoad(M, W),
    base = R.track.off[at(M, W.s + 8)] || 0,
    to = (d, m = 3.6) => clamp(d - base, -m, m); // scarto dalla traiettoria per stare a d metri dal centro
  A.charge = false;
  A.zip = zip;
  A.mood = ''; // cosa sta facendo rispetto agli altri: lo legge tools/prova.py
  let near = 1e9,
    behind = 1e9;
  out.alone = true;
  for (const o of R.racers) {
    if (o === r || o.out) continue;
    const dx = o.v.pos.x - v.pos.x,
      dz = o.v.pos.z - v.pos.z,
      f = dx * s + dz * c,
      l = dx * c - dz * s;
    if (f > 60 || f < -30 || Math.abs(o.v.y - v.y) > 4) continue;
    if (f < 32 && f > -14) out.alone = false;
    const L = o.v.S.hl + v.S.hl,
      wide = o.v.S.hw + v.S.hw,
      gap = f - L,
      his = Math.max(0, o.v.speed),
      own = o.v.W?.d ?? 0;
    // chi è fermo o fuori combattimento è un ostacolo: ci si gira attorno, non ci si mette in coda
    // davanti a una trappola aperta c'è un solo varco: si passa in fila, uno alla volta
    if (zip) {
      const e = M.closedDelta(o.s, W.s);
      if (e > 0 && e < 24 && !(o.ko > 0)) out.cap = Math.min(out.cap, Math.max(his + (e - L - 3) * 0.9, zip > 15 ? 9 : e - L > 1.5 ? 6.5 : 4));
      continue;
    }
    if ((o.ko > 0 || his < 4) && R.time > 5) {
      if (dazed(o)) continue;
      const e = M.closedDelta(o.s, W.s);
      if (e > -3 && e < 62) stops.push([own - wide - 0.35, own + wide + 0.35, e - L, his]);
      continue;
    }
    if (f > 0 && f < near && Math.abs(l) < wide + 0.5) {
      near = f;
      const reach = (6 + sp * 0.35) * (0.7 + 0.3 * st.pass),
        w = M.w[W.i],
        right = w - own - o.v.S.hw,
        left = w + own - o.v.S.hw,
        need = v.S.hw * 2 + 0.7; // spazio ai due lati di chi sta davanti
      let sd = A.side && R.time - A.sideT < 1.2 ? A.side : l > 0 ? -1 : 1;
      if ((sd > 0 ? right : left) < need && (sd > 0 ? left : right) > (sd > 0 ? right : left)) sd = -sd;
      const fits = (sd > 0 ? right : left) > need * (st.pass > 1.5 ? 0.75 : 1);
      // in scia finché non ha turbo e rettilineo per passare d'un fiato
      if (st.tow && gap < 10 && straight && v.boost > 0.5 && R.time - A.towed > 5 && R.time > A.leap + 5) A.leap = R.time + 2.5;
      if (st.tow && gap > 0.5 && gap < 36 && his > sp - 7 && his > 6 && R.time > A.leap) {
        A.mood = 'scia';
        if (R.time - A.towT > 1.5) A.towed = R.time;
        A.towT = R.time;
        out.want = to(own); // in scia: si mette dietro e si fa tirare
        out.quick = 5;
      } else if (fight && gap < 22 && R.time > A.rest && (!o.isAI || R.time % 9 < 6)) {
        A.mood = 'sperona';
        out.want = to(own + (l > 0 ? -0.5 : 0.5), 4.4); // punta lo spigolo posteriore
        out.quick = 5;
        A.charge = gap < 18;
      } else if (f < reach && his < sp + 2 && !st.hold && (fits || st.pass > 1.5)) {
        A.side = sd;
        A.sideT = R.time;
        A.mood = 'sorpassa';
        out.want = to(own + sd * (wide + 0.6 + st.clean * 0.8), 4.2);
        out.quick = st.pass > 1.5 ? 4 : 0;
      }
      // distanza: si frena prima del paraurti di chi è davanti. Chi non cede la linea, dopo il via, spinge
      if (Math.abs(l) < wide - 0.1 && (early || (!st.hold && !st.ram))) {
        const keep = early ? 2.6 : 0.8 + st.clean * 1.6;
        out.cap = Math.min(out.cap, his + Math.max(-7, (gap - keep) * (early ? 0.75 : 1.5)));
      }
    } else if (f < 0 && -f < behind) {
      behind = -f;
      const rush = sp - his < 4;
      // ti aspetta: rallenta quanto basta a farsi raggiungere, poi si butta di lato
      if (fight && -f < 26 && -f > L * 0.7 && R.time > A.rest && R.time % 15 < (o.isAI ? 3 : 8))
        out.cap = Math.min(out.cap, Math.max(12, his - clamp((-f - L * 0.5) * 0.35, 1, 5)));
      if (st.block && !early && -f > L * 0.8 && -f < 30 && rush && Math.abs(M.k[at(M, W.s + 14)]) < 0.03 && !(out.want && near < 16)) {
        A.mood = 'blocca';
        const w = o.v.W,
          drift = w ? o.v.vel.x * M.tz[w.i] - o.v.vel.z * M.tx[w.i] : 0; // dove si sta spostando
        out.want = to(own + clamp(drift * 0.55, -1.8, 1.8)) * st.block; // chiude la porta
        out.quick = 7;
      }
    }
    // affiancati
    if (st.ram && Math.abs(f) < L + 0.4 && Math.abs(l) < wide + 0.25) A.rest = R.time + 0.9; // una botta, poi riprende fiato
    if (Math.abs(f) < L * (st.ram ? 1.2 : 0.8) && Math.abs(l) < wide + (st.ram ? 5 : 2.6) && !early) {
      if (fight && R.time > A.rest && (!o.isAI || Math.abs(l) < wide + 1.6)) {
        A.mood = 'sperona';
        out.want = to(own - Math.sign(l) * 1.4, 5);
        out.quick = 10;
        out.jab = true; // sterzata secca, non una deviazione
      } else if (!st.hold && Math.abs(l) < wide + 0.5) out.want = clamp(A.bias - Math.sign(l) * 0.9, -3, 3);
    } else if (early && Math.abs(f) < L * 0.9 && Math.abs(l) < wide + 0.4) out.want = clamp(A.bias - Math.sign(l) * 0.7, -1.6, 1.6);
  }
  if (near > 40) A.side = 0;
  if (stops.length) around(M, W, v, stops, out);
  if (st.hold && !early) {
    out.want = 0;
    out.quick = 8;
  }
  return out;
}

// niente curve strette né strettoie nei prossimi 24 metri
function calmRoad(M, W) {
  for (let e = 0; e <= 24; e += 6) {
    const i = at(M, W.s + e);
    if (Math.abs(M.k[i]) > 0.042 || M.w[i] < 4.2) return false;
  }
  return true;
}
// una trappola caduta da poco che stringe la strada qui davanti
function funnel(R, W) {
  for (const [n, t] of R.fired) {
    const p = R.track.traps[n],
      a = R.time - t;
    if (a < 0.4 || a > DUR || p.kind === 'gas') continue;
    const e = R.track.main.closedDelta(p.s, W.s);
    if (e > -2 && e < 80) return Math.max(1, e);
  }
  return 0;
}
// il varco più vicino fra le auto ferme e i bordi
function around(M, W, v, stops, out) {
  const w = M.w[W.i] - v.S.hw - 0.25,
    near = Math.min(...stops.map(q => q[2])),
    free = d => Math.abs(d) <= w && !stops.some(q => q[2] < near + 9 && d > q[0] && d < q[1]);
  let best = null;
  for (const d of [W.d, 0, ...stops.flatMap(q => [q[0] - 0.05, q[1] + 0.05])])
    if (free(d) && (best === null || Math.abs(d - W.d) < Math.abs(best - W.d))) best = d;
  if (best === null) {
    out.cap = Math.min(out.cap, 6 + Math.max(0, near) * 0.7); // chiuso: piano, finché non si sposta qualcuno
    return;
  }
  out.at = best;
  out.cap = Math.min(out.cap, Math.abs(best - W.d) < 0.4 ? 26 + Math.max(0, near) : 11 + Math.max(0, near) * 0.9);
}

// ostacoli mobili: rallenta se il treno sta per passare, sceglie in tempo il lato libero delle palle
function movers(R, A, W, sp, look, P) {
  const T = R.track,
    M = T.main;
  for (const m of R.calm ? [] : T.movers) {
    let e = M.closedDelta(m.s, W.s);
    if (Math.abs(e) > 130) continue;
    const st = moverState(m, R.time, T);
    if (st.storm) e += st.es;
    if (e < 0 || e > 110 || (st.bolt && !st.warn)) continue;
    const eta = e / Math.max(sp, 6);
    if (m.t === 'cross') {
      if (!st.on || st.eta > eta + 0.7 || st.clear < eta - 0.4 || e < 4) continue;
      // si arriva al passaggio quando il treno se n'è andato, invece di fermarsi tutti lì davanti
      const calm = (e - 5) / Math.max(st.clear + 0.25, 0.3);
      if (e < 9 && calm < 4) P.slow = 0;
      else P.cap = Math.min(P.cap, Math.max(calm, 5.6));
      continue;
    }
    if (m.t !== 'ball') {
      if (e > 34 || A.sk.err > 0.9) continue;
      const i = at(M, m.s),
        d = (st.u > 0 ? -1 : 1) * (m.w - 1.9),
        k = clamp(1.4 - Math.abs(e - 14) / 24, 0, 1) * 0.6;
      P.tx += (M.x[i] + M.tz[i] * d - P.tx) * k;
      P.tz += (M.z[i] - M.tx[i] * d - P.tz) * k;
      continue;
    }
    // la palla va da un bordo all'altro: si calcola dove sarà, si sceglie un lato e lo si tiene
    if (e > 95 || A.sk.err > 1.4) continue;
    const u = moverState(m, R.time + eta, T).u,
      i = at(M, m.s),
      w = M.w[i] - 1.7,
      need = BALL + 1.7,
      cur = W.d,
      fit = sd => (sd > 0 ? u + need <= w : u - need >= -w),
      wall = sd => !T.land || !!(sd > 0 ? M.wl : M.wr)[i];
    if (A.ball !== m.s || (!fit(A.ballSide) && e > 24)) {
      const cost = sd => (fit(sd) ? 0 : 9) + (wall(sd) ? 0 : 2) + Math.abs(cur - (u + sd * need)) * 0.6;
      A.ball = m.s;
      A.ballSide = cost(1) < cost(-1) ? 1 : -1;
    }
    const sd = A.ballSide,
      lim = clamp(u + sd * need, -w, w),
      go = sd > 0 ? Math.max(lim, Math.min(cur, w)) : Math.min(lim, Math.max(cur, -w)),
      off = Math.abs(go - cur),
      j = at(M, W.s + Math.min(look, Math.max(e, 7))),
      k = clamp(1.35 - e / 95, 0, 0.95);
    P.tx += (M.x[j] + M.tz[j] * go - P.tx) * k;
    P.tz += (M.z[j] - M.tx[j] * go - P.tz) * k;
    P.cap = Math.min(P.cap, (fit(sd) ? (wall(sd) ? 34 : 26) : 16) - Math.min(off, 4) * 2 + e * (wall(sd) ? 0.34 : 0.27));
  }
}

// trappole scattate: chi ha riflessi si butta dal lato libero e alza il piede
function fallen(R, A, W, look, P) {
  const T = R.track,
    M = T.main;
  for (const [n, t] of R.fired) {
    const a = R.time - t,
      p = T.traps[n],
      mate = R.sprung?.get(n) && R.sprung.get(n) !== 'me'; // fra rivali ci si vede arrivare: le trappole sono per chi gioca
    if (a > DUR || a < (mate ? 0.1 : 0.35 + A.sk.err * 0.7)) continue;
    const e = M.closedDelta(p.s, W.s);
    if (e < -5 || e > (mate ? 90 : 64)) continue;
    const known = mate || a > 1.8;
    if (!known || p.kind === 'gas') P.care = Math.min(P.care, 0.62 + Math.abs(e) / 170);
    if (p.kind === 'gas') continue;
    // il varco è stretto: ci si allinea in tempo, e chi non è allineato rallenta davvero
    const off = Math.abs(W.d - p.gap),
      k = clamp((known ? 1.9 : 1.5) - Math.abs(e - 8) / 40, 0, known ? 0.98 : 0.92);
    if (known && e > -1) P.cap = Math.min(P.cap, off > 1.3 ? 8 + e * 0.42 : 20 + e * 0.35);
    // sguardo corto: subito dopo una curva la corda porterebbe dall'altra parte
    const i = at(M, W.s + Math.min(3.5 + (look - 5.5) * 0.62, Math.max(e, 5)));
    P.tx += (M.x[i] + M.tz[i] * p.gap - P.tx) * k;
    P.tz += (M.z[i] - M.tx[i] * p.gap - P.tz) * k;
  }
}
// far scattare una trappola: mai appena partiti, e solo se davanti c'è chi gioca e quasi nessun altro
function traps(R, r, dt) {
  const A = r.ai;
  if (!R.trapsOn || (A.eye -= dt) > 0) return;
  A.eye = 0.5;
  if (R.time < CALM || r.v.boost < COST || R.time - R.aiTrap < 9) return;
  const a = R.aim(r);
  // l'ispettore le usa su chiunque, purché sia uno solo; gli altri aspettano chi gioca
  if (!a || (r.isAI && !(a.h ? a.n < 3 : A.st.trap > 2 && a.n === 1))) return;
  if (R.R() < A.sk.trap * 1.5) {
    R.aiTrap = R.time;
    R.spring(r);
  }
}

// Turbo. Hana aspetta di averlo pieno e poi non lo molla finché dura; Sora lo spende su salti e ponti
function turbo(R, r, qi, inp) {
  const A = r.ai,
    v = r.v,
    M = R.track.main,
    st = A.st,
    on = r.boosting;
  const air = st.fly && (M.br[qi] || M.br[M.at(qi + 12)] || jumpNear(R.track, M, qi)),
    low = st.save ? (on ? 0.02 : 0.93) : air ? 0.1 : A.charge ? 0.08 : on ? 0.36 : 0.35,
    go = st.save ? 0.93 : air ? 0.14 : st.fly ? 0.9 : A.charge || (st.tow && R.time < A.leap) ? 0.2 : 0.62;
  if (A.sk.boost <= 0 || v.boost < low || inp.throttle === 0) {
    r.boosting = false;
    return;
  }
  const long = st.save && on,
    far = long ? 22 : 70,
    min = long ? Math.max(17, v.speed * 0.68) : v.S.v * 0.98;
  for (let e = 0; e < far; e += 8)
    if (A.prof[M.at(qi + ((e / M.ds) | 0))] < min) {
      if (!long) return;
      r.boosting = false;
      return;
    }
  if ((v.boost > go || on) && R.time > 2) {
    r.boosting = true;
    inp.boost = !(A.sk.boost < 0.5 && r.lap === 0);
  }
}
// una rampa nei prossimi 70 metri
function jumpNear(T, M, q) {
  return T.items.some(i => {
    if (i.t !== 'ramp') return false;
    const e = M.closedDelta(i.s, q * M.ds);
    return e > -4 && e < 70;
  });
}

// sbavature: ogni tanto una staccata in ritardo, che porta largo
function slips(R, A, M, W, sp, dt) {
  A.late = Math.max(0, A.late - dt);
  A.lateT -= dt * A.sk.err;
  if (A.lateT > 0 || A.sk.err < 0.2) return;
  const near = Math.abs(M.k[at(M, W.s + 12 + sp * 0.8)]) > 0.018 && Math.abs(M.k[W.i]) < 0.008;
  if (!near || R.time < 20) return;
  A.late = 0.55 + R.R() * 0.4;
  A.lateT = 5 + R.R() * 9;
}

// Tetsuo: un colpo di freno a mano all'ingresso delle curve vere, poi gas tenendo il muso dentro
function slideIn(R, A, T, W, sp, dt, inp, da) {
  const M = T.main,
    k = M.k[at(M, W.s + 4 + sp * 0.3)];
  A.slide -= dt;
  if (A.slide > 0) {
    inp.hand = true;
    inp.brake = 0;
    inp.steer = clamp(inp.steer * 1.5 + Math.sign(da) * 0.25, -1, 1);
  } else if (A.slide > -0.7 && Math.abs(k) > 0.01) {
    inp.throttle = 1;
    inp.brake = 0;
  } else if (A.slide < -1.1 && Math.abs(k) > 0.013 && sp > 13 && sp < 40 && R.time > 8 && Math.abs(da) > 0.07 && W.in > 1.9) A.slide = 0.3;
}

// Fuori città il bordo è vuoto: si guarda dove si sarà fra poco, e se è troppo in là si torna dentro e si alza il piede
function edge(M, v, W, sp, inp) {
  if (sp < 8 || v.air > 0.05) return;
  const i = W.i,
    lat = v.vel.x * M.tz[i] - v.vel.z * M.tx[i],
    t = 0.62,
    dr = lat * t + 0.5 * (v.yawV * sp - M.k[i] * sp * sp) * t * t,
    j = at(M, W.s + sp * t);
  for (const e of [-1, 1]) {
    const wall = (e > 0 ? M.wl : M.wr)[j],
      left = M.w[j] - v.S.hw - e * (W.d + dr) - (wall ? -0.6 : 0.9);
    if (left > 0) continue;
    const q = clamp(-left / 1.8, 0, 1);
    inp.steer = inp.steer * (1 - q * 0.9) - e * q * 0.9;
    if (!wall) {
      inp.boost = false;
      if (left < -0.5 && sp > 16) {
        inp.throttle = 0;
        inp.brake = Math.max(inp.brake, clamp(-left * 0.35, 0.15, 0.7));
      }
    }
  }
}

// se resta incastrato, marcia indietro e poi rimessa in pista
function freeSelf(R, r, sp, slow, dt, inp) {
  if (r.esc > 0) {
    r.esc -= dt;
    inp.throttle = 0;
    inp.brake = 1;
    inp.steer = -inp.steer;
  } else if (sp < (r.ai.zip ? 2.2 : 1.5) && slow > 0.1 && R.time > 1) {
    r.stuck += dt;
    if (r.stuck > (r.ai.zip ? 0.3 : 0.8)) {
      r.stuck = 0;
      r.tries = (r.tries || 0) + 1;
      if (r.tries > 2) {
        r.tries = 0;
        R.reset(r);
      } else r.esc = r.ai.zip ? 0.6 : 0.9;
    }
  } else {
    r.stuck = Math.max(0, r.stuck - dt);
    if (sp > 12) r.tries = 0;
  }
}
