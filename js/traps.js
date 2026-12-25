// Trappole di pista: chi insegue le fa scattare con mezza barra di turbo. Solo numeri, uguali per tutti in rete:
// ogni pezzo ha una posizione che dipende soltanto dal tempo passato dallo scatto.

import { clamp, lerp } from './config.js';
import { terrain } from './world.js';

export const COST = 0.5,
  DUR = 9.4,
  REARM = 38; // turbo speso, durata dell'ingombro, attesa prima che torni pronta
export const TRAPS = {
  frana: { name: 'Frana', jp: '崩', n: 7 },
  valanga: { name: 'Valanga', jp: '雪', n: 9 },
  lava: { name: 'Lava', jp: '炎', n: 5 },
  pilone: { name: 'Crollo del pilone', jp: '橋', n: 1 },
  insegna: { name: 'Insegna che cade', jp: '看', n: 1 },
  container: { name: 'Container dalla gru', jp: '荷', n: 4 },
  gas: { name: 'Condotta del gas', jp: '爆', n: 3 }
};
const ease = t => {
  t = clamp(t, 0, 1);
  return t * t * (3 - 2 * t);
};
const KIND = { yuki: 'valanga', jigoku: 'lava' };

// sceglie fino a tre punti: rettilinei, lontani dal via, dagli altri ostacoli e dai cavalcavia
export function placeTraps(T) {
  const M = T.main,
    L = M.len,
    out = [],
    id = T.d.id,
    city = !T.land,
    port = id === 'molo' || id === 'fabbrica';
  const good = (q, br) => {
    const s = q * M.ds;
    if (s < 110 || s > L - 60) return 0;
    let k = 0;
    for (let e = -9; e <= 9; e += 3) {
      const i = M.at(q + e);
      k = Math.max(k, Math.abs(M.k[i]));
      if (!!M.br[i] !== !!br || (city && M.y[i] > 0.05)) return 0;
    }
    if (k > 0.016) return 0;
    for (const it of T.items) {
      const d = Math.abs(M.closedDelta(it.s, s));
      if (d < (it.t === 'pad' || it.t === 'puddle' ? 13 : 30)) return 0;
    }
    for (const p of out) if (Math.abs(M.closedDelta(p.s, s)) < L * 0.16) return 0;
    for (const c of T.cuts) if (s > c.s0 - 16 && s < c.s1 + 16) return 0;
    return 1.2 - k * 40;
  };
  const add = (f, kind, br) => {
    let b = 0,
      bq = -1;
    const c = Math.round(f * M.n),
      R = Math.round(M.n * 0.14);
    for (let e = -R; e <= R; e += 2) {
      const q = M.at(c + e),
        g = good(q, br) * (1 - (Math.abs(e) / R) * 0.6);
      if (g > b) {
        b = g;
        bq = q;
      }
    }
    if (bq < 0) return false;
    const s = bq * M.ds,
      p = M.sample(s),
      w = p.w,
      hi = d => {
        const q = M.sample(s, d);
        return T.land ? terrain(q.x, q.z) : 0;
      },
      a = hi(w + 10),
      z = hi(-w - 10),
      side = br || city ? (out.length % 2 ? -1 : 1) : a > z ? 1 : -1;
    out.push({
      n: out.length,
      kind,
      s,
      w,
      side,
      x: p.x,
      y: city ? 0 : p.y,
      z: p.z,
      yaw: p.yaw,
      gap: -side * (w * 0.62 + 0.4),
      at: (ds, d) => M.sample(s + ds + L, d)
    });
    const P = out[out.length - 1];
    if (T.land && (kind === 'frana' || kind === 'valanga'))
      P.h0 = Array.from({ length: TRAPS[kind].n }, (_, i) => {
        const o = pose(P, i, -1);
        return Math.max(0, terrain(o.x, o.z) - o.gy);
      });
    return true;
  };
  if (T.land) {
    const bq = [];
    for (let q = 0; q < M.n; q++)
      if (M.br[q] && !M.br[M.at(q - 1)]) {
        let e = 0;
        while (M.br[M.at(q + e)]) e++;
        bq.push((q + e / 2) / M.n);
      }
    if (bq.length) add(bq[0], 'pilone', 1);
    const k = KIND[T.d.key] || 'frana';
    for (const f of [0.24, 0.52, 0.78]) if (out.length < 3) add(f, k, 0);
  } else for (const [i, f] of [0.26, 0.54, 0.8].entries()) add(f, (port ? ['container', 'gas', 'container'] : ['insegna', 'gas', 'insegna'])[i], 0);
  return out;
}

// posizione di un pezzo al tempo t dallo scatto (t < 0: in attesa); serve al disegno e agli urti
export function pose(p, i, t, o = {}) {
  const S = p.side,
    w = p.w;
  o.k = 1;
  o.on = false;
  o.roll = 0;
  o.tip = 0;
  const out = clamp((t - DUR) / 0.8, 0, 1);
  if (p.kind === 'frana' || p.kind === 'valanga') {
    const N = TRAPS[p.kind].n,
      r = p.kind === 'frana' ? 1.0 + ((i * 5) % 3) * 0.22 : 1.15 + ((i * 5) % 4) * 0.2,
      u = clamp((t - i * 0.11) / 0.85, 0, 1),
      d0 = S * (w + 7.5 + (i % 3) * 1.6),
      d1 = S * (w - 0.8) - S * (2 * w * 0.6) * (i / (N - 1)),
      ds = (((i * 37) % 11) - 5) * (p.kind === 'frana' ? 1.3 : 1.7),
      d = lerp(d0, d1, u * (1.35 - 0.35 * u)),
      q = p.at(ds, d);
    o.gy = p.y ? q.y : 0;
    o.x = q.x;
    o.z = q.z;
    o.y = o.gy + r * 0.86 + lerp(p.h0?.[i] || 0, 0, Math.min(1, u * u * 1.25)) + (u > 0.8 && u < 1 ? Math.sin((u - 0.8) * 15.7) * 0.5 : 0);
    o.yaw = q.yaw;
    o.r = r;
    o.roll = (d - d0) / r;
    o.k = 1 - out;
    o.on = u > 0.35 && !out && t > 0;
    o.moving = u < 1;
    return o;
  }
  if (p.kind === 'pilone' || p.kind === 'insegna') {
    const L = 2 * w * 0.6 + 1.3,
      u = out ? 1 - out : clamp((t - 0.25) / 0.7, 0, 1),
      a = u * u + (u >= 1 && t < 1.3 ? -0.05 * Math.sin((t - 0.95) * 9) * Math.exp(-(t - 0.95) * 5) : 0),
      b = p.at(0, S * (w + 1.3)),
      m = p.at(0, S * (w + 1.3) - (S * L) / 2);
    o.bx = b.x;
    o.bz = b.z;
    o.x = m.x;
    o.z = m.z;
    o.y = p.y;
    o.yaw = p.yaw;
    o.tip = (a * Math.PI) / 2;
    o.L = L;
    o.on = a > 0.8 && !out;
    o.hl = L / 2;
    o.hw = 0.62;
    o.moving = u < 1;
    return o;
  }
  if (p.kind === 'container') {
    const u = out ? 1 - out : clamp((t - 0.05 - i * 0.16) / 0.62, 0, 1),
      d = S * (w - 1.35) - S * i * 2.55,
      q = p.at((i % 2 ? 1 : -1) * 0.9, d);
    o.x = q.x;
    o.z = q.z;
    o.y = p.y + 11.2 * (1 - u * u);
    o.yaw = q.yaw + (i % 2 ? 0.07 : -0.05);
    o.hl = 2.9;
    o.hw = 1.2;
    o.skip = i * 2.55 > 2 * w * 0.62 - 1.2;
    o.on = o.y < p.y + 2.6 && !out && !o.skip;
    o.moving = u < 1;
    return o;
  }
  if (p.kind === 'lava') {
    const d = [0, 0.8, -0.8, 0.45, -0.45][i] * (w - 1.5),
      q = p.at((i - 2) * 5.5, d),
      T = t - 0.3 - i * 0.17,
      k = ((T % 2.5) + 2.5) % 2.5;
    o.x = q.x;
    o.z = q.z;
    o.y = p.y ? q.y : 0;
    o.on = T > 0 && t < DUR && k < 0.85;
    o.warn = t > 0 && t < DUR && !o.on;
    o.heat = t > 0 && t < DUR ? 1 : 0;
    return o;
  }
  const q = p.at((i - 1) * 8, (i % 2 ? 0.35 : -0.35) * S * w),
    T = t - 0.35 - i * 0.24;
  o.x = q.x;
  o.z = q.z;
  o.y = p.y;
  o.on = T >= 0 && T < 0.1;
  o.heat = T > 0 && t < DUR ? 1 : 0;
  o.boom = T;
  return o;
}

// corpi solidi, getti ed esplosioni attivi in questo istante
export function bodies(p, t, out) {
  if (t < 0 || t > DUR + 0.8) return;
  const N = TRAPS[p.kind].n;
  for (let i = 0; i < N; i++) {
    const a = pose(p, i, t);
    if (!a.on) continue;
    if (p.kind === 'lava') {
      out.push({ geyser: true, x: a.x, z: a.z, y: a.y, R: 1.9 });
      continue;
    }
    if (p.kind === 'gas') {
      out.push({ blast: true, x: a.x, z: a.z, y: a.y, R: 7, pow: 12, id: i });
      continue;
    }
    let vx = 0,
      vz = 0;
    if (a.moving && p.kind !== 'container') {
      const b = pose(p, i, t - 1 / 60);
      vx = (a.x - b.x) * 60;
      vz = (a.z - b.z) * 60;
    }
    out.push(
      a.r
        ? { on: true, x: a.x, z: a.z, y: a.y - a.r, h: a.r * 1.8, r: a.r * 0.92, vx, vz, R: a.r }
        : {
            on: true,
            x: a.x,
            z: a.z,
            y: a.y,
            h: p.kind === 'container' ? 2.6 : 1.7,
            yaw: p.kind === 'container' ? a.yaw : a.yaw + Math.PI / 2,
            hl: a.hl,
            hw: a.hw,
            vx: 0,
            vz: 0,
            R: a.hl + 1
          }
    );
  }
  // il colpo di ciò che cade dall'alto
  if ((p.kind === 'insegna' || p.kind === 'pilone') && t > 0.93 && t < 1.05)
    for (const k of [0.15, 0.5, 0.85]) {
      const q = p.at(0, p.side * (p.w + 1.3) - p.side * (2 * p.w * 0.6 + 1.3) * k);
      out.push({ blast: true, x: q.x, z: q.z, y: p.y, R: 2.1, pow: 7 });
    }
  if (p.kind === 'container')
    for (let i = 0; i < N; i++) {
      const u = t - 0.05 - i * 0.16 - 0.6;
      if (u < 0 || u > 0.1) continue;
      const a = pose(p, i, t);
      if (!a.skip) out.push({ blast: true, x: a.x, z: a.z, y: p.y, R: 3, pow: 7 });
    }
  if (p.kind === 'valanga' && t > 0.5 && t < DUR) out.push({ slick: true, s: p.s, L: 17 });
}
