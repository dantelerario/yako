// Costruisce la città: edifici, insegne, vetrine, arredi, vegetazione, monorotaia, ologramma, mappa della luce.

import * as THREE from 'three';
import { rng, MAP, hex, DISTRICTS } from './config.js';
import { KOBAN, roads, blocks, buildings, skyline, nodes, bounds, alleys, posts, addCollider, onRoad, RAIL, N, districtAt } from './layout.js';
import { FACADE } from './textures.js';
import { buildingMaterial, signMaterial, propMaterial, mat } from './shaders.js';
import { Bag, letGo } from './bag.js';
import { onTrack, getTrack } from './tracks.js';

const CH = 7,
  CS = MAP / CH;
const chunkOf = (x, z) => {
  const a = Math.min(CH - 1, Math.max(0, Math.floor((x + MAP / 2) / CS))),
    b = Math.min(CH - 1, Math.max(0, Math.floor((z + MAP / 2) / CS)));
  return a * CH + b;
};
const NRM = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };

// scritta a pixel presa dal carattere a punti: righe di 0 e 1
function pixels(t) {
  const c = document.createElement('canvas'),
    n = [...t].length,
    W = /[a-z]/i.test(t) ? n * 8 : n * 16;
  c.width = W;
  c.height = 16;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.font = '16px "DotGothic16",monospace';
  g.textBaseline = 'top';
  g.fillStyle = '#fff';
  g.fillText(t, 0, 0);
  const d = g.getImageData(0, 0, W, 16).data;
  return Array.from({ length: 16 }, (_, y) => Array.from({ length: W }, (_, x) => (d[(y * W + x) * 4 + 3] > 120 ? '1' : '0')).join(''));
}
export function buildCity({ facade, atlas, reg }) {
  const R = rng(1987),
    group = new THREE.Group();
  const chunks = Array.from({ length: CH * CH }, () => ({ b: [], s: [], bag: new Bag(), sig: new Bag(), top: 10 }));
  const lights = [],
    halos = [],
    cones = [],
    cables = [];
  const light = (x, z, r, c, i) => lights.push(x, z, r, c[0] * i, c[1] * i, c[2] * i);
  const halo = (x, y, z, s, c, i, blink = 0) => halos.push([x, y, z, s, c[0] * i, c[1] * i, c[2] * i, blink]);
  const bagAt = (x, z) => chunks[chunkOf(x, z)].bag,
    free = (x, z, m = 0.9) => !onTrack(x, z, m);

  // ---- insegne
  const addSign = (x, y, z, w, h, d, ang, r, I, mode = 0, step = 0, n = 0) => {
    const seed = R();
    chunks[chunkOf(x, z)].s.push([x, y, z, seed, w, h, d, I, ...r.uv, mode, step, n, r.layer, Math.cos(ang), Math.sin(ang)]);
  };
  const angOf = f => ({ s: 0, n: Math.PI, e: Math.PI / 2, w: -Math.PI / 2 })[f];
  const pickBy = (list, pal) => {
    // preferisce insegne vicine alla palette del distretto
    let best = null,
      bs = -1;
    const P = hex(R.pick(pal)),
      pl = Math.hypot(...P) + 1e-3;
    for (let t = 0; t < 5; t++) {
      const r = R.pick(list),
        l = Math.hypot(...r.avg) + 1e-3,
        s = (r.avg[0] * P[0] + r.avg[1] * P[1] + r.avg[2] * P[2]) / (l * pl);
      if (s > bs) {
        bs = s;
        best = r;
      }
    }
    return best;
  };
  const glow = (r, pal, k) => {
    // colore di luce: medio dell'insegna, spinto verso la saturazione
    const m = Math.max(...r.avg, 0.001),
      P = hex(R.pick(pal));
    return r.avg.map((v, i) => (Math.pow(v / m, 1.5) * 0.8 + P[i] * 0.35) * k);
  };

  // ---- edifici
  const addBox = (x, y, z, w, h, d, fac, lit, seed, edge) => {
    const F = FACADE[fac],
      c = chunks[chunkOf(x, z)];
    c.b.push([
      x,
      y,
      z,
      fac,
      w,
      h,
      d,
      Math.max(1, Math.round(d / F.cw)),
      lit,
      seed,
      Math.max(1, Math.round(w / F.cw)),
      Math.max(1, Math.round(h / F.fh)),
      ...(edge || [0, 0, 0, 0])
    ]);
    c.top = Math.max(c.top, y + h);
  };
  for (const b of buildings) {
    const D = b.D,
      edge = b.tall && R.chance(0.6) ? [...hex(R.pick(D.pal)), 2.6] : null;
    let topY = b.h,
      tw = b.w,
      td = b.d;
    if (b.h > 34 && R.chance(0.65)) {
      const h1 = b.h * R.range(0.5, 0.75),
        k = R.range(0.62, 0.84);
      addBox(b.x, 0, b.z, b.w, h1, b.d, b.fac, b.lit, b.seed, null);
      addBox(b.x, h1, b.z, b.w * k, b.h - h1, b.d * k, b.fac, b.lit, b.seed * 0.7 + 0.1, edge);
      tw *= k;
      td *= k;
    } else addBox(b.x, 0, b.z, b.w, b.h, b.d, b.fac, b.lit, b.seed, edge);
    const bag = bagAt(b.x, b.z);
    // tetto
    if (b.h < 70) {
      bag.setKind();
      const pr = 0x4a4c50;
      if (D.gable) gable(bag, b, topY, tw, td);
      else if (b.faces.length) {
        bag.box(b.x, topY, b.z - td / 2 + 0.12, tw, 0.8, 0.24, pr, 0, 0, 'nst');
        bag.box(b.x, topY, b.z + td / 2 - 0.12, tw, 0.8, 0.24, pr, 0, 0, 'nst');
        bag.box(b.x - tw / 2 + 0.12, topY, b.z, 0.24, 0.8, td, pr, 0, 0, 'ewt');
        bag.box(b.x + tw / 2 - 0.12, topY, b.z, 0.24, 0.8, td, pr, 0, 0, 'ewt');
      }
      if (!D.gable) {
        if (D.chimneys && b.h < 26 && R.chance(0.3)) chimney(bag, b.x, topY, b.z, R.range(9, 20), 1.1);
        if (R.chance(0.5)) bag.box(b.x + R.range(-0.2, 0.2) * tw, topY, b.z + R.range(-0.2, 0.2) * td, 3.2, 2.7, 3, 0x6a6c70);
        if (R.chance(0.4)) {
          const x = b.x + R.range(-0.3, 0.3) * tw,
            z = b.z + R.range(-0.3, 0.3) * td;
          bag.box(x, topY, z, 1.7, 1.2, 1.7, 0x3a3c40);
          bag.cyl(x, topY + 1.2, z, 1.1, 1.1, 2.2, 0x9aa0a4, 0, 10);
        }
        for (let k = R.int(0, 3); k > 0; k--)
          bag.box(b.x + R.range(-0.36, 0.36) * tw, topY, b.z + R.range(-0.36, 0.36) * td, 1.5, 1.1, 1, 0x9c9d98, 0, R() * 3);
        if (R.chance(0.3)) {
          const x = b.x + R.range(-0.3, 0.3) * tw,
            z = b.z + R.range(-0.3, 0.3) * td,
            h = R.range(4, 9);
          bag.box(x, topY, z, 0.12, h, 0.12, 0x7a7c80);
          for (let q = 0; q < 4; q++) bag.box(x, topY + h - 0.5 - q * 0.55, z, 1.7 - q * 0.25, 0.06, 0.06, 0x8a8c90);
        }
      }
    } else {
      bag.setKind();
      const h = R.range(6, 24);
      bag.box(b.x, topY, b.z, tw * 0.4, 4, td * 0.4, 0x2a2e34);
      bag.box(b.x, topY + 4, b.z, 0.45, h, 0.45, 0x5a5e64);
      halo(b.x, topY + 4 + h, b.z, 7, [1, 0.05, 0.03], 1.8, 0.2 + R() * 0.8);
      halo(b.x + tw / 2, topY, b.z + td / 2, 4, [1, 0.05, 0.03], 1.2, 0.2 + R() * 0.8);
    }
    for (const f of b.faces) dressFace(b, f, bag);
  }

  function gable(bag, b, y, w, d) {
    // tetto a due falde con tegole scure e gronda
    const alongX = b.faces.some(f => f === 'n' || f === 's'),
      L = (alongX ? w : d) + 0.5,
      S = (alongX ? d : w) / 2 + 0.7,
      h = Math.min(3, S * 0.55),
      c = bag.col(0x2a3036),
      P = (l, s, q) => (alongX ? [b.x + l, q, b.z + s] : [b.x + s, q, b.z + l]);
    for (const sd of [-1, 1]) {
      const nn = alongX ? [0, 0.85, sd * 0.5] : [sd * 0.5, 0.85, 0];
      for (let k = 0; k < 3; k++) {
        const a = k / 3,
          e = (k + 1) / 3,
          f = t => y - 0.25 + h * Math.pow(t, 1.25);
        bag.quad(
          P(-L / 2, sd * S * (1 - a), f(a)),
          P(L / 2, sd * S * (1 - a), f(a)),
          P(L / 2, sd * S * (1 - e), f(e)),
          P(-L / 2, sd * S * (1 - e), f(e)),
          nn,
          c
        );
      }
      bag.box(...P(0, sd * (S - 0.05), y - 0.4), alongX ? L : 0.1, 0.16, alongX ? 0.1 : L, 0x1a1e22);
    }
    bag.box(...P(0, 0, y + h - 0.35), alongX ? L : 0.4, 0.3, alongX ? 0.4 : L, 0x1c2024);
    for (const e of [-1, 1]) {
      const q = bag.col(0x5a3c28),
        l = e * (L / 2 - 0.3),
        n = alongX ? [e, 0, 0] : [0, 0, e];
      const a = bag.v(...P(l, -S + 0.6, y - 0.2), ...n, q);
      bag.v(...P(l, S - 0.6, y - 0.2), ...n, q);
      bag.v(...P(l, 0, y + h - 0.3), ...n, q);
      bag.tri(a, a + 1, a + 2);
    }
  }
  function chimney(bag, x, y, z, h, r) {
    for (let k = 0; k < 6; k++)
      bag.cyl(x, y + (h * k) / 6, z, r * (1 - k * 0.06), r * (1 - (k + 1) * 0.06), h / 6, k % 2 ? 0xc8402a : 0xc9c6bc, 0, 10, k === 5);
    halo(x, y + h + 1.6, z, 9, [1, 0.42, 0.08], 1.5, 0);
    halo(x, y + h * 0.66, z, 3.5, [1, 0.05, 0.03], 1.2, 0.5 + R() * 0.4);
  }

  function dressFace(b, f, bag) {
    const D = b.D,
      [nx, nz] = NRM[f],
      W = nx ? b.d : b.w,
      half = nx ? b.w / 2 : b.d / 2;
    const ox = b.x + nx * half,
      oz = b.z + nz * half,
      tx = -nz,
      tz = nx,
      ang = angOf(f);
    const at = (t, o) => [ox + tx * t + nx * o, oz + tz * t + nz * o];
    const dens = D.signs,
      rim = b.block.kind === 'rim';
    // piano terra
    if (D === DISTRICTS.kasumi || (b.tall && R.chance(0.6)) || (D === DISTRICTS.danchi && R.chance(0.45))) {
      const [x, z] = at(0, 0.06),
        c = D === DISTRICTS.kasumi ? 0xbfdcff : 0xffd9b0;
      bag.setKind();
      bag.box(x, 0.4, z, nx ? 0.1 : W * 0.86, 4.2, nz ? 0.1 : W * 0.86, 0x223240, 0.02);
      {
        const n = Math.max(1, Math.round(W / 9)),
          w = (W * 0.86) / n;
        for (let k = 0; k < n; k++) {
          const [sx, sz] = at(-W * 0.43 + w * (k + 0.5), 0.13);
          addSign(sx, 0.2, sz, w, 4.5, 0.08, ang, reg.shop[13], D === DISTRICTS.kasumi ? 0.62 : 0.5, 4, reg.shop[13].deep, reg.shop[13].mull);
        }
      }
      for (let q = -W * 0.43; q <= W * 0.43; q += 2.4) {
        const [px, pz] = at(q, 0.16);
        bag.box(px, 0.15, pz, 0.22, 4.9, 0.22, 0x2a2f36);
      }
      const [px, pz] = at(0, 0.9);
      bag.box(px, 4.9, pz, nx ? 1.9 : W * 0.9, 0.28, nz ? 1.9 : W * 0.9, 0x343a42);
      bag.box(px, 4.84, pz, nx ? 1.5 : W * 0.86, 0.06, nz ? 1.5 : W * 0.86, c, 1.8, 0, 'nsewb');
      for (let q = -W / 2 + 3; q < W / 2; q += 6) {
        const [lx, lz] = at(q, 3);
        light(lx, lz, 9, hex(c), 0.24);
      }
    } else {
      const n = Math.max(1, Math.round(W / 7.4)),
        w = W / n;
      for (let k = 0; k < n; k++) {
        const t = -W / 2 + w * (k + 0.5),
          closed = R.chance(rim ? 0.3 : 0.14),
          r = closed ? reg.shop[4] : reg.shop[(q => (q === 4 || q === 13 ? 1 : q))(R.int(0, 15))];
        const [x, z] = at(t, 0.05),
          sh = Math.min(4, w * 0.52);
        addSign(x, 0.15, z, w - 0.35, sh, 0.1, ang, r, closed ? 0.1 : 0.95, 4, r.deep, r.mull);
        if (!closed) {
          const [lx, lz] = at(t, 3.2);
          light(lx, lz, 9.5, glow(r, D.pal, 1), 0.42);
        }
        bag.setKind();
        if (D === DISTRICTS.yuen)
          for (let q = 0; q < w - 0.4; q += 0.62) {
            const [bx2, bz2] = at(t - w / 2 + 0.3 + q, 0.2),
              c = [0xff4fa0, 0xffe24a, 0x3affe0][Math.round(q / 0.62) % 3];
            bag.setKind(3, (q * 0.21) % 1);
            bag.box(bx2, sh + 0.28, bz2, 0.16, 0.16, 0.16, c, 5);
            bag.setKind();
          }
        const cw = R.pick([0x8a1f24, 0x1f3a6a, 0x2b5a40, 0x6a5a2a, 0x3a3a40]);
        if (R.chance(0.45)) {
          // tenda sporgente
          const a = at(t - w / 2 + 0.3, 0.1),
            q = at(t + w / 2 - 0.3, 0.1),
            a2 = at(t - w / 2 + 0.3, 1.5),
            q2 = at(t + w / 2 - 0.3, 1.5),
            y = sh + 0.45;
          bag.quad([a[0], y, a[1]], [q[0], y, q[1]], [q2[0], y - 0.65, q2[1]], [a2[0], y - 0.65, a2[1]], [nx * 0.4, 0.9, nz * 0.4], bag.col(cw));
          bag.quad(
            [a2[0], y - 0.65, a2[1]],
            [q2[0], y - 0.65, q2[1]],
            [q2[0], y - 0.95, q2[1]],
            [a2[0], y - 0.95, a2[1]],
            [nx, 0, nz],
            bag.col(cw, 0.05)
          );
        }
        if (
          (D === DISTRICTS.yokocho || D === DISTRICTS.miya || D === DISTRICTS.edo
            ? 0.75
            : D === DISTRICTS.danchi || D === DISTRICTS.kojo
              ? 0.05
              : 0.2) > R()
        ) {
          // lanterne
          for (let q = -w / 2 + 0.8; q < w / 2 - 0.4; q += R.range(1.4, 2.2)) {
            const [lx, lz] = at(t + q, 0.75);
            lantern(bag, lx, 2.75, lz, 0.27, R.chance(0.8) ? 0xff3a1c : 0xffd9a0, 2.6);
          }
          const [lx, lz] = at(t, 1.5);
          light(lx, lz, 7, [1, 0.22, 0.07], 0.55);
        }
        if (R.chance(0.24)) {
          const [vx, vz] = at(t + R.range(-0.3, 0.3) * w, 0.55);
          vending(bag, vx, vz, ang);
        }
      }
    }
    // unità esterne e tubi
    bag.setKind();
    if (b.h < 45) {
      for (let k = R.int(1, 4); k > 0; k--) {
        const [x, z] = at(R.range(-0.45, 0.45) * W, 0.28);
        bag.box(x, R.range(4.8, Math.min(b.h - 1, 17)), z, nx ? 0.42 : 0.95, 0.7, nz ? 0.42 : 0.95, 0xb4b4ac);
      }
      if (R.chance(0.6)) {
        const [x, z] = at(R.pick([-0.47, 0.47]) * W, 0.12);
        bag.box(x, 0.15, z, 0.18, b.h, 0.18, 0x6c6860, 0, 0);
      }
    }
    // colonna di insegne a bandiera
    const maxY = Math.min(b.h - 1, 30);
    const flag = (t, y, w, h, r, I, mode) => {
      const [x, z] = at(t, w / 2 + 0.35);
      addSign(x, y, z, w, h, 0.26, ang + Math.PI / 2, r, I, mode);
      bag.setKind();
      const [p, q] = at(t, 0.2);
      for (const k of h > 2 ? [0.2, 0.8] : [0.5]) bag.box(p, y + h * k, q, nx ? 0.5 : 0.08, 0.08, nz ? 0.5 : 0.08, 0x3a3c40, 0, 0, nx ? 'ns' : 'ew');
      return [x, z];
    };
    const mode = () => (R.chance(0.1) ? 1 : R.chance(0.08) ? 2 : 0);
    const flags = R() < dens ? (W > 11 && R() < dens ? 2 : 1) : 0;
    for (let k = 0; k < flags; k++) {
      const t = flags === 2 ? (k ? 0.42 : -0.42) * W : R.pick([-0.43, 0.43, 0]) * W;
      if (R.chance(0.6)) {
        const h = Math.min(R.range(3.4, 9.5), maxY - 4.8);
        if (h < 2.4) continue;
        const r = pickBy(reg.vert, D.pal),
          I = R.range(1.5, 2.6),
          y = R.range(4.4, Math.max(4.6, Math.min(maxY - h, 13)));
        const [x, z] = flag(t, y, h / 4, h, r, I, mode());
        light(x + nx * 0.8, z + nz * 0.8, 7 + h * 1.15, glow(r, D.pal, 1), 0.36 * Math.exp(-(y - 4) * 0.05));
        if (y + h + 3 < maxY && R.chance(0.4)) {
          const r2 = R.pick(reg.icon);
          flag(t, y + h + 0.4, 1.9, 1.9, r2, 2.2, mode());
        }
      } else {
        const hh = R.range(0.95, 1.2),
          ww = hh * R.pick([1.5, 1.8, 2.1]);
        for (let y = 4.6; y < Math.min(maxY, 4.6 + R.int(3, 9) * (hh + 0.14)); y += hh + 0.14) {
          const icon = R.chance(0.25),
            r = pickBy(icon ? reg.icon : reg.hori, D.pal),
            w = icon ? hh : ww * 1.35;
          const [x, z] = flag(t, y, w, icon ? hh : w / 4 > hh ? hh : Math.max(w / 4, 0.62), r, R.range(1.2, 2.1), mode());
          if (y < 11) light(x, z, 7, glow(r, D.pal, 1), 0.16);
        }
      }
    }
    // insegna orizzontale sopra il negozio
    if (R() < dens * 0.75 && b.h > 8) {
      const w = Math.min(W * 0.86, R.range(4.5, 10)),
        h = w / 4,
        r = pickBy(reg.hori, D.pal),
        t = R.range(-0.5, 0.5) * (W - w),
        [x, z] = at(t, 0.22),
        y = 4.75;
      addSign(x, y, z, w, h, 0.3, ang, r, R.range(1.4, 2.3), mode());
      const [lx, lz] = at(t, 3.5);
      light(lx, lz, 8 + w, glow(r, D.pal, 1), 0.34);
    }
    // maxischermi
    if (b.h > 20 && W > 11 && R() < dens * (D === DISTRICTS.denki ? 0.5 : 0.24)) {
      const tall = R.chance(0.55),
        i = R.int(0, tall ? 5 : 3),
        r = tall ? reg.tall[i] : reg.wide[i];
      const w = tall ? Math.min(W * 0.72, 9) : Math.min(W * 0.92, 17),
        h = tall ? w * 1.6 : w * 0.5625,
        y = Math.min(8.2, b.h - h - 1);
      if (y > 5) {
        const first = tall ? reg.tall[0] : reg.wide[0],
          [x, z] = at(0, 0.45);
        addSign(x, y, z, w, h, 0.6, ang, { ...first, uv: first.uv, layer: first.layer }, 1.7, 3, tall ? 320 / 2048 : 0.25, tall ? 6 : 4);
        const [lx, lz] = at(0, 7);
        light(
          lx,
          lz,
          24,
          hex(R.pick(D.pal)).map(v => v * 0.7 + 0.18),
          0.5
        );
        void i;
        void r;
        bag.setKind();
        const q = at(0, 0.35);
        bag.box(q[0], y - 0.25, q[1], nx ? 0.6 : w + 0.5, h + 0.5, nz ? 0.6 : w + 0.5, 0x15171b, 0, 0, 'nsewtb');
      }
    }
    // cartellone sul tetto
    if (b.h < 32 && b.h > 9 && W > 9 && R() < dens * 0.3) {
      const wide = R.chance(0.4),
        w = Math.min(W * 0.9, 13),
        h = wide ? w * 0.5625 : w / 4,
        r = wide ? reg.wide[0] : pickBy(reg.hori, D.pal),
        [x, z] = at(0, -0.8);
      addSign(x, b.h + 1.6, z, w, h, 0.35, ang, r, 1.9, wide ? 3 : 0, wide ? 0.25 : 0, 4);
      bag.setKind();
      for (const k of [-0.4, 0, 0.4]) {
        const q = at(k * w, -1.1);
        bag.box(q[0], b.h, q[1], 0.16, 1.7 + h * 0.8, 0.16, 0x3a3c40);
      }
      const [lx, lz] = at(0, 6);
      light(lx, lz, 20, glow(r, D.pal, 1), 0.2);
    }
  }

  function lantern(bag, x, y, z, s, c, e) {
    // carta tesa su sei lati, con cerchi scuri alle estremità
    const S = 7,
      rg = [
        [0.42, 1.36, 0],
        [0.52, 1.2, 1],
        [0.9, 0.7, 1],
        [1.02, 0, 1],
        [0.9, -0.7, 1],
        [0.52, -1.2, 1],
        [0.42, -1.36, 0]
      ],
      on = bag.col(c, e),
      off = bag.col(0x141216);
    bag.setKind(3, R(), 1);
    const b0 = bag.count;
    for (const [r, h, l] of rg)
      for (let k = 0; k < S; k++) {
        const a = (k / S) * 6.2832,
          sn = Math.sin(a),
          cs = Math.cos(a);
        bag.v(x + sn * r * s, y + h * s, z + cs * r * s, sn * 0.9, h * 0.3, cs * 0.9, l ? on : off);
      }
    for (let q = 0; q < rg.length - 1; q++)
      for (let k = 0; k < S; k++) {
        const a = b0 + q * S + k,
          n = b0 + q * S + ((k + 1) % S);
        {
          bag.tri(a, a + S, n + S);
          bag.tri(a, n + S, n);
        }
      }
    bag.setKind();
  }
  function vending(bag, x, z, ang) {
    const n = R.int(1, 2),
      nx = Math.sin(ang),
      nz = Math.cos(ang),
      tx = Math.cos(ang),
      tz = -Math.sin(ang);
    bag.setKind();
    for (let k = 0; k < n; k++) {
      const cx = x + tx * k * 1.08,
        cz = z + tz * k * 1.08,
        body = R.pick([0xd9dde2, 0xb81f2a, 0x1f4fae, 0xe8e2d0]);
      bag.box(cx, 0.15, cz, 1, 1.86, 0.74, body, 0.02, ang);
      const px = cx + nx * 0.375,
        pz = cz + nz * 0.375;
      bag.box(px, 1.0, pz, 0.88, 0.94, 0.02, 0xeaf6ff, 1.5, ang, 's');
      for (let r = 0; r < 3; r++)
        for (let q = 0; q < 6; q++) {
          const o = (q - 2.5) * 0.138;
          bag.box(
            px + tx * o + nx * 0.015,
            1.05 + r * 0.3,
            pz + tz * o + nz * 0.015,
            0.075,
            0.19,
            0.01,
            R.pick([0xd0202a, 0x1f6fd0, 0x2f9a4a, 0xf0b020, 0x5a2f1a, 0xffffff]),
            0.9,
            ang,
            's'
          );
        }
      bag.box(px, 0.3, pz, 0.6, 0.2, 0.02, 0x101216, 0, ang, 's');
    }
    light(x + nx * 1.4, z + nz * 1.4, 5.5, [0.75, 0.9, 1], 0.42);
  }

  // ---- arredo stradale lungo i marciapiedi
  const curb = (axis, r, side, s, off) => (axis === 0 ? [s, r.c + side * (r.hw + off)] : [r.c + side * (r.hw + off), s]);
  for (let a = 0; a < 2; a++)
    for (const r of roads[a]) {
      const cross = roads[1 - a];
      for (let k = 0; k < N - 1; k++) {
        const s0 = cross[k].c + cross[k].hw + 6,
          s1 = cross[k + 1].c - cross[k + 1].hw - 6;
        for (const side of [-1, 1]) {
          const step = r.avenue ? 27 : 31,
            n = Math.max(1, Math.round((s1 - s0) / step)),
            poles = [];
          for (let q = 0; q <= n; q++) {
            const s = s0 + (s1 - s0) * (q / n),
              [x, z] = curb(a, r, side, s, 0.55),
              D = DISTRICTS[districtAt(...curb(a, r, side, s, 9))],
              bag = bagAt(x, z),
              inX = a === 1 ? -side : 0,
              inZ = a === 0 ? -side : 0;
            if (!free(x, z, 0.35) || (Math.abs(z - KOBAN.z) < KOBAN.hz + 1 && Math.abs(x - KOBAN.x) < 6)) continue;
            const lampHere = r.avenue || (q + (side > 0 ? 1 : 0)) % 2 === 0;
            bag.setKind();
            if (lampHere) {
              const H = r.avenue ? 8.8 : 6.2,
                arm = r.avenue ? 2.5 : 1.5;
              bag.cyl(x, 0.15, z, 0.1, 0.07, H, 0x3b3f45, 0, 6, false);
              bag.beam([x, H, z], [x + inX * arm, H + 0.35, z + inZ * arm], 0.09, 0x3b3f45);
              const lx = x + inX * arm,
                lz = z + inZ * arm,
                c = hex(D.lamp);
              bag.box(lx, H + 0.24, lz, inX ? 0.9 : 0.32, 0.12, inZ ? 0.9 : 0.32, 0x24272c);
              bag.box(lx, H + 0.2, lz, inX ? 0.8 : 0.26, 0.05, inZ ? 0.8 : 0.26, D.lamp, 7.5, 0, 'nsewb');
              light(lx, lz, r.avenue ? 13 : 10, c, 0.5);
              halo(lx, H + 0.1, lz, 3.6, c, 0.5);
              cones.push([lx, H + 0.15, lz, r.avenue ? 5 : 3.6, H, ...c]);
            } else if (D !== DISTRICTS.kasumi) {
              bag.cyl(x, 0.15, z, 0.17, 0.12, 9.6, 0x77736c, 0, 7);
              const wx = a === 1 ? 1.9 : 0.12,
                wz = a === 0 ? 1.9 : 0.12;
              bag.box(x, 8.7, z, wx, 0.12, wz, 0x5a564f);
              bag.box(x, 7.7, z, wx, 0.12, wz, 0x5a564f);
              if (R.chance(0.55)) bag.cyl(x + (a === 1 ? 0.5 : 0), 6.5, z + (a === 0 ? 0.5 : 0), 0.3, 0.3, 0.95, 0x9a9c9a, 0, 8);
              if (R.chance(0.5)) {
                bag.box(x, 2.2, z, 0.36, 1.5, 0.36, R.pick([0xd8c23a, 0xc8482a, 0x2a6ab8]), 0.05);
              }
              poles.push([x, z]);
              if (R.chance(0.45)) {
                const g = R.int(2, 5);
                for (let t = 0; t < g; t++)
                  bag.ball(
                    x + R.range(-0.7, 0.7) + (a === 1 ? side * 0.5 : 0),
                    0.38,
                    z + R.range(-0.7, 0.7) + (a === 0 ? side * 0.5 : 0),
                    0.32,
                    0.27,
                    0.32,
                    R.pick([0x8fb0c8, 0x5a6470, 0xd0d4d8, 0x2a2c32]),
                    0,
                    6,
                    4
                  );
              }
            }
            if (r.avenue && q < n && R.chance(0.5)) {
              const [bx, bz] = curb(a, r, side, s + 5, 1.1);
              if (R.chance(0.35) && free(bx, bz, 1.4))
                vending(bagAt(bx, bz), bx, bz, a === 1 ? (side > 0 ? Math.PI / 2 : -Math.PI / 2) : side > 0 ? 0 : Math.PI);
            }
          }
          for (let q = 1; q < poles.length; q++)
            for (const [y, o] of [
              [8.8, -0.9],
              [8.8, 0],
              [8.8, 0.9],
              [7.8, -0.8],
              [7.8, 0.8],
              [6.7, 0]
            ]) {
              const ox = a === 1 ? o : 0,
                oz = a === 0 ? o : 0;
              cable([poles[q - 1][0] + ox, y, poles[q - 1][1] + oz], [poles[q][0] + ox, y, poles[q][1] + oz], 0.9 + R() * 0.5);
            }
          for (const [px, pz] of poles)
            if (!r.avenue) {
              const o = r.hw * 2 + 3.4;
              for (let q = 0; q < 2; q++) {
                const j = R.range(-7, 7),
                  ex = a === 1 ? -side * o : j,
                  ez = a === 0 ? -side * o : j;
                cable([px, 8.2, pz], [px + ex, R.range(6.5, 9), pz + ez], 0.7);
              }
            }
          // guardrail
          if (r.avenue)
            for (let s = s0 + 3; s < s1 - 6; s += 6) {
              if (R.chance(0.16)) continue;
              const [x, z] = curb(a, r, side, s + 3, 0.2),
                bag = bagAt(x, z);
              if ([-2.8, 0, 2.8].some(o => !free(...curb(a, r, side, s + 3 + o, 0.2), 0.1))) continue;
              bag.setKind();
              bag.box(x, 0.72, z, a === 1 ? 0.06 : 5.7, 0.07, a === 0 ? 0.06 : 5.7, 0xc6cacc);
              bag.box(x, 0.45, z, a === 1 ? 0.05 : 5.7, 0.05, a === 0 ? 0.05 : 5.7, 0xc6cacc);
              for (const o of [-2.8, 0, 2.8]) {
                const [px, pz] = curb(a, r, side, s + 3 + o, 0.2);
                bag.box(px, 0.15, pz, 0.08, 0.62, 0.08, 0xc6cacc);
              }
            }
        }
      }
    }
  function cable(a, b, sag) {
    const n = 6;
    let p = a;
    for (let k = 1; k <= n; k++) {
      const t = k / n,
        q = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t];
      cables.push(...p, ...q);
      p = q;
    }
  }

  // ---- semafori
  for (const n of nodes) {
    const lampCol = [0x25ff9a, 0xffb020, 0xff2a20];
    const arm = (x, z, dx, dz, fx, fz, axis, len) => {
      // palo, direzione del braccio, faccia
      const bag = chunks[chunkOf(x, z)].sig;
      bag.setKind();
      bag.cyl(x, 0.15, z, 0.1, 0.08, 6.1, 0x4a4e54, 0, 6);
      bag.beam([x, 5.7, z], [x + dx * len, 5.95, z + dz * len], 0.1, 0x4a4e54);
      const cx = x + dx * len,
        cz = z + dz * len;
      bag.box(cx + fx * 0.02, 5.5, cz + fz * 0.02, dx ? 1.3 : 0.24, 0.46, dz ? 1.3 : 0.24, 0x2c3036, 0, 0, 'nsewtb');
      for (let k = 0; k < 3; k++) {
        const o = (k - 1) * 0.4 * (dx + dz);
        const lx = cx + (dx ? o : 0) + fx * 0.15,
          lz = cz + (dz ? o : 0) + fz * 0.15;
        bag.setKind(1, n.phase, axis, k);
        bag.box(lx, 5.57, lz, dx ? 0.3 : 0.03, 0.31, dz ? 0.3 : 0.03, lampCol[k], 7.5, 0, 'nsewtb');
      }
      bag.setKind();
      bag.box(x - fx * 0.1, 2.5, z - fz * 0.1, 0.3, 0.6, 0.3, 0x2c3036);
      bag.setKind(1, n.phase, 1 - axis, 2);
      bag.box(x + dx * 0.18, 2.84, z + dz * 0.18, 0.2, 0.2, 0.2, 0xff2a20, 5);
      bag.setKind(1, n.phase, 1 - axis, 0);
      bag.box(x + dx * 0.18, 2.56, z + dz * 0.18, 0.2, 0.2, 0.2, 0x25ff9a, 5);
      bag.setKind();
    };
    const v = roads[1][n.i],
      h = roads[0][n.j],
      e = 0.9;
    if (n.j < N - 1 || true) {
      // chi va verso +z guarda la faccia rivolta a -z, angolo lontano a sinistra (+x)
      if (n.j > 0) arm(n.x + v.hw + e, n.z + h.hw + e, -1, 0, 0, -1, 1, v.avenue ? 4.4 : 2.8);
      if (n.j < N - 1) arm(n.x - v.hw - e, n.z - h.hw - e, 1, 0, 0, 1, 1, v.avenue ? 4.4 : 2.8);
      if (n.i > 0) arm(n.x + v.hw + e, n.z - h.hw - e, 0, 1, -1, 0, 0, h.avenue ? 4.4 : 2.8);
      if (n.i < N - 1) arm(n.x - v.hw - e, n.z + h.hw + e, 0, -1, 1, 0, 0, h.avenue ? 4.4 : 2.8);
    }
  }

  // ---- vicoli
  for (const al of alleys) {
    const along = al.axis === 0,
      len = along ? al.x1 - al.x0 : al.z1 - al.z0,
      D = al.block.D,
      warm = al.block.key === 'yokocho' || al.block.key === 'miya';
    for (let s = 5; s < len - 4; s += R.range(5, 7.5)) {
      const x = along ? al.x0 + s : al.c,
        z = along ? al.c : al.z0 + s,
        bag = bagAt(x, z),
        y = R.range(4.2, 5.4),
        hw = al.w / 2,
        P = o => (along ? [x, z + o] : [x + o, z]);
      const a = P(-hw),
        b = P(hw);
      cable([a[0], y + 0.5, a[1]], [b[0], y + 0.5, b[1]], 0.35);
      const n = 5,
        c0 = warm ? 0xff3a1c : R.pick(D.pal);
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n,
          q = P(-hw + t * al.w);
        lantern(bag, q[0], y + 0.42 - 1.4 * t * (1 - t) - 0.3, q[1], 0.25, k % 2 && warm ? 0xffc880 : c0, 2.8);
      }
      light(x, z, 8.5, warm ? [1, 0.26, 0.08] : hex(c0), 0.62);
      for (const sd of [-1, 1])
        if (R.chance(0.6)) {
          const q = P(sd * (hw - 0.7)),
            h = R.range(2.2, 4),
            r = pickBy(reg.vert, D.pal);
          addSign(q[0], R.range(2.9, 4.6), q[1], h / 4, h, 0.2, along ? Math.PI / 2 : 0, r, 1.9, R.chance(0.2) ? 1 : 0);
          light(q[0], q[1], 6, glow(r, D.pal, 1), 0.3);
        }
      if (R.chance(0.5)) {
        const q = P(R.pick([-1, 1]) * (hw - 0.45));
        bag.setKind();
        for (let k = R.int(1, 3); k > 0; k--)
          bag.box(
            q[0] + R.range(-0.4, 0.4),
            0.15,
            q[1] + R.range(-0.2, 0.2),
            0.5,
            R.range(0.3, 0.9),
            0.4,
            R.pick([0x2a5a9a, 0xb8482a, 0xc8b04a, 0x7a5a3a]),
            0,
            R()
          );
      }
    }
  }

  // ---- ciliegi
  const petals = [];
  const sakura = (x, z, s = 1) => {
    const bag = bagAt(x, z);
    bag.setKind();
    const h = 2.6 * s;
    bag.cyl(x, 0, z, 0.24 * s, 0.15 * s, h, 0x3a2a26, 0, 7, false);
    const tips = [];
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * 6.283 + R(),
        r = R.range(1.2, 2.4) * s,
        p = [x + Math.cos(a) * r, h + R.range(0.7, 1.9) * s, z + Math.sin(a) * r];
      bag.beam([x, h - 0.2, z], p, 0.11 * s, 0x3a2a26);
      tips.push(p);
    }
    tips.push([x, h + 2.1 * s, z]);
    for (const p of tips)
      for (let k = 0; k < 78; k++) {
        const u = R() * 6.283,
          v = Math.acos(2 * R() - 1),
          r = Math.cbrt(R()) * 1.35 * s;
        petals.push(p[0] + Math.sin(v) * Math.cos(u) * r, p[1] + Math.cos(v) * r * 0.7, p[2] + Math.sin(v) * Math.sin(u) * r, R());
      }
    light(x, z, 6 * s, [1, 0.42, 0.6], 0.3);
    bag.box(x + 0.7, 0.15, z, 0.24, 0.2, 0.24, 0xffc8d8, 3);
  };

  // ---- piazza con la carpa olografica
  const PZ = blocks.find(b => b.kind === 'plaza'),
    pc = { x: (PZ.inner.x0 + PZ.inner.x1) / 2, z: (PZ.inner.z0 + PZ.inner.z1) / 2 };
  {
    const bag = bagAt(pc.x, pc.z);
    bag.setKind();
    bag.cyl(pc.x, 0, pc.z, 7.4, 7.2, 0.75, 0x3a3e46, 0, 40);
    bag.cyl(pc.x, 0.75, pc.z, 6.6, 6.6, 0.03, 0x0a2a3a, 0.5, 40);
    bag.cyl(pc.x, 0.75, pc.z, 2.2, 1.5, 1.5, 0x2a2e36, 0, 24);
    bag.cyl(pc.x, 2.25, pc.z, 1.5, 1.5, 0.1, 0x9af4ff, 6, 24);
    for (let k = 0; k < 40; k++) {
      const a = (k / 40) * 6.283;
      bag.box(pc.x + Math.cos(a) * 7.3, 0.5, pc.z + Math.sin(a) * 7.3, 0.12, 0.1, 1.1, 0x19dfff, 4, -a);
    }
    addCollider({ x0: pc.x - 5.6, x1: pc.x + 5.6, z0: pc.z - 5.6, z1: pc.z + 5.6 });
    light(pc.x, pc.z, 34, [0.1, 0.75, 1], 0.75);
    const rx = (PZ.inner.x1 - PZ.inner.x0) / 2 - 5,
      rz = (PZ.inner.z1 - PZ.inner.z0) / 2 - 5;
    for (let k = 0; k < 22; k++) {
      const a = (k / 22) * 6.283 + 0.14,
        m = Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)));
      const x = pc.x + (Math.cos(a) / m) * rx,
        z = pc.z + (Math.sin(a) / m) * rz;
      if (Math.abs(x - pc.x) < 5 || Math.abs(z - pc.z) < 5) continue;
      sakura(x, z, R.range(1, 1.45));
      posts.push({ x, z, r: 0.4 });
    }
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * 6.283 + 0.3,
        x = pc.x + Math.cos(a) * 12.5,
        z = pc.z + Math.sin(a) * 12.5;
      bag.setKind();
      bag.box(x, 0.15, z, 2.2, 0.42, 0.6, 0x55504a, 0, -a + Math.PI / 2);
    }
  }
  // ---- posto di polizia
  {
    const { x, z, hz, d, h } = KOBAN,
      bag = bagAt(x + 2, z),
      W = hz * 2,
      wall = 0xd4d8dc,
      dark = 0x1c2027;
    bag.setKind();
    bag.box(x + d / 2, 0.15, z, d, 0.14, W, 0x5a5e66);
    bag.box(x + d - 0.12, 0.29, z, 0.24, h, W, wall);
    for (const s of [-1, 1]) bag.box(x + d / 2, 0.29, z + s * (hz - 0.12), d, h, 0.24, wall);
    bag.box(x + d / 2, 0.29 + h, z, d + 1.1, 0.28, W + 1.0, dark);
    bag.box(x + d / 2, 0.57 + h, z, d + 0.4, 0.5, W + 0.3, 0x2a2f38);
    // facciata: vetrata, porta aperta, banco con la lampada e un agente al lavoro
    for (const [a, w] of [
      [-hz + 0.35, 0.7],
      [-1.55, 0.22],
      [0.95, 0.22],
      [hz - 0.35, 0.7]
    ])
      bag.box(x + 0.1, 0.29, z + a, 0.2, h, w, wall);
    bag.box(x + 0.1, 0.29, z - 2.6, 0.2, 0.9, 2.0, 0x24407a);
    bag.box(x + 0.1, 0.29, z + 2.3, 0.2, 0.9, 2.6, 0x24407a);
    bag.box(x + 0.1, 2.75, z, 0.2, h - 2.46, W, wall);
    bag.box(x + d - 0.27, 0.4, z, 0.05, 2.9, W - 0.6, 0xf2f6ff, 0.9, 0, 'w');
    bag.box(x + d / 2, 3.35, z, 1.6, 0.05, 5, 0xffffff, 3.4);
    bag.box(x + 2.6, 0.29, z + 2.2, 0.7, 1.0, 2.2, 0x6a4a30);
    bag.box(x + 2.5, 1.29, z + 1.6, 0.3, 0.32, 0.4, 0x7ff7e0, 1.6);
    bag.cyl(x + 3.2, 0.29, z + 2.5, 0.27, 0.2, 1.05, 0x16264a, 0, 8);
    bag.ball(x + 3.2, 1.52, z + 2.5, 0.13, 0.16, 0.14, 0xb98d74, 0, 8, 6);
    bag.box(x + 3.2, 1.62, z + 2.5, 0.34, 0.08, 0.3, 0x101a33);
    // bacheca dei ricercati, stella dorata e lampada rossa
    for (let k = 0; k < 6; k++)
      (bag.box(
        x - 0.012,
        1.42 + (k % 2) * 0.62,
        z - 3.35 + Math.floor(k / 2) * 0.62,
        0.02,
        0.52,
        0.5,
        [0xf4efe2, 0xe8dcc0, 0xf4efe2][k % 3],
        0.35,
        0,
        'w'
      ),
        bag.box(x - 0.026, 1.62 + (k % 2) * 0.62, z - 3.35 + Math.floor(k / 2) * 0.62, 0.01, 0.24, 0.24, 0x3a3038, 0, 0, 'w'));
    {
      const c = bag.col(0xffc04a, 1.1),
        P = Array.from({ length: 10 }, (_, k) => {
          const a = (k / 10) * 6.2832,
            r = k % 2 ? 0.17 : 0.42;
          return [x - 0.16, 4.72 + Math.cos(a) * r, z + Math.sin(a) * r];
        }),
        m = bag.v(x - 0.2, 4.72, z, -1, 0, 0, c),
        f = bag.count;
      for (const p of P) bag.v(...p, -1, 0, 0, c);
      for (let k = 0; k < 10; k++) bag.tri(m, f + k, f + ((k + 1) % 10));
    }
    bag.box(x - 0.1, 3.86, z, 0.16, 1.5, W * 0.96, 0x0d1c44);
    for (const e of [3.86, 5.33]) bag.box(x - 0.2, e, z, 0.04, 0.05, W * 0.96, 0x3f7bff, 5);
    const px = 0.075,
      put = (rows, z0, y0, s, col, e) =>
        rows.forEach((r, j) => {
          let k = 0;
          while (k < r.length) {
            if (r[k] !== '1') {
              k++;
              continue;
            }
            let q = k;
            while (r[q] === '1') q++;
            bag.box(x - 0.19, y0 - (j + 1) * s, z0 + ((k + q) / 2) * s, 0.03, s * 1.02, (q - k) * s, col, e, 0, 'w');
            k = q;
          }
        });
    put(pixels('交番'), z - 3.95, 5.24, px, 0xffffff, 3.2);
    put(pixels('POLIZIA'), z + 0.95, 5.0, 0.052, 0xffffff, 2.6);
    bag.beam([x - 0.05, 3.2, z - 0.3], [x - 0.75, 3.2, z - 0.3], 0.07, dark);
    bag.setKind(3, 0.2);
    bag.ball(x - 0.8, 3.02, z - 0.3, 0.27, 0.27, 0.27, 0xff1420, 5, 12, 8);
    bag.setKind();
    for (const s of [-1, 1]) {
      bag.setKind(7, s > 0 ? 0.5 : 0);
      bag.box(x - 0.5, 0.29 + h + 0.28, z + s * (hz + 0.2), 0.3, 0.22, 0.3, s > 0 ? 0xff1a1a : 0x2a5aff, 7);
      bag.setKind();
    }
    light(x - 1.5, z, 9, [0.75, 0.85, 1], 0.8);
    light(x - 1, z - 0.3, 6, [1, 0.12, 0.1], 0.7);
    light(x - 2, z, 13, [0.2, 0.42, 1], 0.45);
  }
  // ---- santuario
  const SH = blocks.find(b => b.kind === 'shrine'),
    sc = { x: (SH.inner.x0 + SH.inner.x1) / 2, z: (SH.inner.z0 + SH.inner.z1) / 2 };
  const torii = (x, z, w, h, alongX, e = 0.12) => {
    // w luce, alongX: le gambe sono allineate su X
    const bag = bagAt(x, z),
      red = 0xd2301c;
    bag.setKind();
    const P = o => (alongX ? [x + o, z] : [x, z + o]),
      S = (l, y, hh, t, o, c, em) => bag.box(x, y, z, alongX ? l : t, hh, alongX ? t : l, c, em, 0, 'nsewtb');
    for (const o of [-w / 2, w / 2]) {
      const q = P(o);
      bag.cyl(q[0], 0, q[1], h * 0.055, h * 0.045, h, red, e, 12);
      bag.cyl(q[0], 0, q[1], h * 0.075, h * 0.075, 0.5, 0x17171b, 0, 12);
      posts.push({ x: q[0], z: q[1], r: h * 0.055 + 0.1 });
      light(q[0], q[1], 7, [1, 0.3, 0.1], 0.5);
    }
    S(w * 1.18, h * 0.76, h * 0.055, h * 0.06, 0, red, e);
    S(w * 1.36, h * 0.98, h * 0.06, h * 0.085, 0, red, e);
    S(w * 1.44, h * 1.04, h * 0.045, h * 0.12, 0, 0x1a1a20, 0);
    S(w * 0.09, h * 0.81, h * 0.17, h * 0.05, 0, red, e);
  };
  {
    const I = SH.inner,
      fx = f => I.x0 + (I.x1 - I.x0) * f,
      fz = f => I.z0 + (I.z1 - I.z0) * f,
      hx = fx(0.31),
      bz = fz(0.82),
      bag = bagAt(hx, bz);
    bag.setKind();
    sc.x = hx;
    sc.z = bz;
    // edificio principale, tetto a falde curve
    const W = 17,
      Dp = 11;
    bag.box(hx, 0.15, bz, W + 5, 0.9, Dp + 5, 0x56524c);
    bag.box(hx, 1.05, bz, W, 4.4, Dp, 0x7a2a1c, 0.03);
    for (const sd of [-1, 1]) {
      bag.box(hx, 1.4, bz + sd * (Dp / 2 + 0.03), W * 0.8, 3.2, 0.06, 0xffc070, 1.5);
      for (let k = -4; k <= 4; k++) bag.box(hx + k * 1.7, 1.05, bz + sd * (Dp / 2 + 0.2), 0.26, 4.4, 0.26, 0xb02a18, 0.05);
      for (let k = 0; k < 9; k++) bag.box(hx, 1.5 + k * 0.38, bz + sd * (Dp / 2 + 0.08), W * 0.8, 0.05, 0.06, 0x3a1a10);
    }
    const roof = (y, w, d, h, c) => {
      const s = 7;
      for (const sd of [-1, 1])
        for (let k = 0; k < s; k++) {
          const f = t => [(d / 2) * (1 - t), y + h * Math.pow(t, 1.7)],
            [a, ya] = f(k / s),
            [b, yb] = f((k + 1) / s);
          bag.quad(
            [hx - w / 2, ya, bz + sd * a],
            [hx + w / 2, ya, bz + sd * a],
            [hx + w / 2, yb, bz + sd * b],
            [hx - w / 2, yb, bz + sd * b],
            [0, 0.8, sd * 0.6],
            bag.col(c)
          );
        }
    };
    roof(5.2, W + 6, Dp + 8, 4.6, 0x2c3a40);
    bag.box(hx, 9.6, bz, W + 6.4, 0.5, 0.7, 0x1c2226);
    addCollider({ x0: hx - W / 2 - 1.5, x1: hx + W / 2 + 1.5, z0: bz - Dp / 2 - 1.5, z1: bz + Dp / 2 + 2 });
    light(hx, bz + 9, 18, [1, 0.6, 0.25], 0.75);
    light(hx, bz - 9, 18, [1, 0.6, 0.25], 0.75);
    for (let k = -3; k <= 3; k++) for (const sd of [-1, 1]) lantern(bag, hx + k * 2.4, 4.5, bz + sd * (Dp / 2 + 1.6), 0.42, 0xffb04a, 2.6);
    // i mille torii seguono la pista e coprono la scorciatoia
    const T = getTrack('torii'),
      arch2 = (p, w, h) => {
        const bg = bagAt(p.x, p.z),
          red = 0xd2301c,
          rx = Math.cos(p.yaw),
          rz = -Math.sin(p.yaw),
          P = (o, y) => [p.x + rx * o, y, p.z + rz * o];
        bg.setKind();
        for (const o of [-w / 2, w / 2]) {
          const q = P(o, 0);
          bg.cyl(q[0], 0, q[2], h * 0.05, h * 0.042, h, red, 0.14, 9);
          bg.cyl(q[0], 0, q[2], h * 0.07, h * 0.07, 0.5, 0x17171b, 0, 9);
          posts.push({ x: q[0], z: q[2], r: h * 0.05 + 0.1 });
        }
        bg.beam(P(-w * 0.58, h * 0.79), P(w * 0.58, h * 0.79), h * 0.055, red, 0.14);
        bg.beam(P(-w * 0.68, h * 1.0), P(w * 0.68, h * 1.0), h * 0.07, red, 0.14);
        bg.beam(P(-w * 0.71, h * 1.05), P(w * 0.71, h * 1.05), h * 0.055, 0x1a1a20);
        light(p.x, p.z, w * 0.75, [1, 0.28, 0.09], 0.42);
      };
    for (const c of T.cuts)
      for (let q = 5; q < c.r.n - 5; q += 2) {
        const p = c.r.sample(q * c.r.ds);
        arch2(p, p.w * 2 + 1.3, 4.9);
      }
    for (let q = 0; q < T.main.n; q += 9) {
      const p = T.main.sample(q * T.main.ds);
      if (p.x > I.x0 && p.x < I.x1 && p.z > I.z0 && p.z < I.z1) arch2(p, p.w * 2 + 1.7, 7.2);
    }
    for (let q = 4; q < T.main.n; q += 9)
      for (const sd of [-1, 1]) {
        const p = T.main.sample(q * T.main.ds, sd * (T.main.w[q] + 1.5));
        if (p.x < I.x0 + 1 || p.x > I.x1 - 1 || p.z < I.z0 + 1 || p.z > I.z1 - 1 || !free(p.x, p.z, 0.5)) continue;
        const bg = bagAt(p.x, p.z);
        bg.setKind();
        bg.cyl(p.x, 0.15, p.z, 0.36, 0.28, 0.24, 0x77746c, 0, 6);
        bg.cyl(p.x, 0.39, p.z, 0.15, 0.15, 0.95, 0x77746c, 0, 6);
        bg.setKind(3, R());
        bg.box(p.x, 1.34, p.z, 0.44, 0.42, 0.44, 0xffb860, 3);
        bg.setKind();
        bg.cyl(p.x, 1.76, p.z, 0.5, 0.1, 0.34, 0x77746c, 0, 6);
        light(p.x, p.z, 6, [1, 0.55, 0.2], 0.4);
      }
    for (let k = 0; k < 90; k++) {
      const x = R.range(I.x0 + 4, I.x1 - 4),
        z = R.range(I.z0 + 4, I.z1 - 4);
      if (Math.hypot(x - hx, z - bz) < 17 || !free(x, z, 2.6)) continue;
      if (posts.some(p => Math.abs(p.x - x) + Math.abs(p.z - z) < 3.4)) continue;
      sakura(x, z, R.range(1.1, 1.7));
      posts.push({ x, z, r: 0.4 });
    }
  }
  // portali e ciliegi sulle strade di Miyamae
  {
    const r = roads[0][2],
      r2 = roads[1][1];
    torii((roads[1][3].c + roads[1][4].c) / 2, r.c, r.hw * 2 + 3.4, 11, false, 0.2);
    torii(r2.c, (roads[0][2].c + roads[0][3].c) / 2, r2.hw * 2 + 3.4, 11, true, 0.2);
  }
  {
    const r = roads[0][4];
    for (let i = 1; i < 4; i++) {
      const a = roads[1][i].c + roads[1][i].hw + 9,
        b = roads[1][i + 1].c - roads[1][i + 1].hw - 9;
      for (let s = a; s < b; s += 11)
        for (const sd of [-1, 1]) {
          const z = r.c + sd * (r.hw + 1.6);
          if (free(s, z, 0.6)) sakura(s, z, 1.0);
        }
    }
  }

  // ---- porto: container impilati e gru
  const movers = [];
  {
    const B = blocks.find(b => b.kind === 'docks').inner,
      cols = [0xb8342a, 0x1f5a9a, 0xd8a21a, 0x2a7a4a, 0x8a8f96, 0xd8641f, 0x5a3a8a];
    const box = (x, z, n) => {
      const bag = bagAt(x, z);
      bag.setKind();
      for (let k = 0; k < n; k++) {
        const c = R.pick(cols),
          y = 0.15 + k * 2.62;
        bag.box(x, y, z, 12, 2.55, 2.45, c);
        for (let q = -5.5; q <= 5.5; q += 1)
          for (const s of [-1, 1]) bag.box(x + q, y + 0.12, z + s * 1.24, 0.42, 2.3, 0.05, c, 0.02, 0, s > 0 ? 's' : 'n');
        if (R.chance(0.3)) bag.box(x + 6.03, y + 0.9, z, 0.03, 0.5, 1.6, R.pick([0x35ffb0, 0xffa52a, 0x1fd6e0]), 2.4, 0, 'e');
      }
      addCollider({ x0: x - 6, x1: x + 6, z0: z - 1.25, z1: z + 1.25 });
    };
    for (let z = B.z0 + 4; z < B.z1 - 3; z += 2.9)
      for (let x = B.x0 + 8; x < B.x1 - 6; x += 13) {
        let ok = R.chance(0.9);
        for (const [a, e] of [
          [-6, -1.3],
          [6, -1.3],
          [-6, 1.3],
          [6, 1.3],
          [0, 0],
          [-3, 0],
          [3, 0]
        ])
          if (ok && !free(x + a, z + e, 1.0)) ok = false;
        if (ok) box(x, z, R.int(1, 4));
      }
    const gx = B.x0 + (B.x1 - B.x0) * 0.4,
      gz = (B.z0 + B.z1) / 2,
      bag = bagAt(gx, gz);
    bag.setKind();
    const leg = (x, z) => {
      bag.box(x, 0.15, z, 1, 24, 1, 0xd8621a, 0.03);
      light(x, z, 9, [1, 0.6, 0.2], 0.4);
      posts.push({ x, z, r: 0.8 });
    };
    const zs = [B.z0 + 3, B.z1 - 3];
    for (const z of zs) for (const x of [gx - 7, gx + 7]) if (free(x, z, 0.8)) leg(x, z);
    for (const x of [gx - 7, gx + 7]) {
      bag.box(x, 24, gz, 1.4, 1.8, zs[1] - zs[0] + 12, 0xd8621a, 0.03);
      bag.box(x, 23.7, gz, 0.3, 0.14, zs[1] - zs[0] + 10, 0xffc070, 4, 0, 'nsewb');
    }
    bag.box(gx, 25.8, gz - 10, 15.4, 2.6, 4, 0x3a3e44);
    bag.box(gx, 14, gz - 10, 0.12, 10, 0.12, 0x9a9ea4);
    bag.box(gx, 11.4, gz - 10, 12, 2.55, 2.45, 0x1f5a9a);
    halo(gx - 7, 27, gz, 5, [1, 0.05, 0.03], 1.6, 0.4);
    halo(gx + 7, 27, gz, 5, [1, 0.05, 0.03], 1.6, 0.7);
    for (const [a, e] of [
      [0.04, 0.04],
      [0.96, 0.04],
      [0.04, 0.96],
      [0.96, 0.62]
    ]) {
      const x = B.x0 + (B.x1 - B.x0) * a,
        z = B.z0 + (B.z1 - B.z0) * e;
      if (!free(x, z, 0.6)) continue;
      bag.box(x, 0.15, z, 0.4, 15, 0.4, 0x5a5e64);
      bag.box(x, 15, z, 3, 0.7, 0.5, 0xffd090, 7, 0, 'nsewb');
      light(x, z, 30, [1, 0.62, 0.26], 0.5);
      halo(x, 15, z, 8, [1, 0.7, 0.35], 0.8);
    }
  }
  // ---- luna park: ruota panoramica, montagne russe, giostra, bancarelle
  {
    const B = blocks.find(b => b.kind === 'luna').inner,
      W = B.x1 - B.x0,
      Hh = B.z1 - B.z0,
      P = (a, e) => [B.x0 + W * a, B.z0 + Hh * e],
      N3 = [0xff4fa0, 0xffe24a, 0x3affe0, 0x7a5cff, 0xff6a3a];
    const [wx, wz] = P(0.33, 0.82),
      hub = 25,
      rad = 21,
      bag = bagAt(wx, wz);
    bag.setKind();
    for (const sd of [-1, 1])
      for (const e of [-1, 1]) {
        bag.beam([wx + e * 9, 0.1, wz + sd * 4], [wx, hub, wz + sd * 2.2], 0.6, 0xd8dce0, 0.05);
        bag.beam([wx + e * 8.6, 0.6, wz + sd * 4.35], [wx, hub, wz + sd * 2.5], 0.14, 0xff4fa0, 3.4);
      }
    addCollider({ x0: wx - 9.6, x1: wx + 9.6, z0: wz - 4.6, z1: wz + 4.6 });
    light(wx, wz, 32, [1, 0.35, 0.75], 0.75);
    light(wx - 14, wz, 18, [0.2, 0.9, 1], 0.5);
    light(wx + 14, wz, 18, [1, 0.8, 0.2], 0.5);
    const w = new Bag();
    w.setKind();
    const S = 48;
    for (const z of [-1.7, 1.7])
      for (const [q, t, c, e] of [
        [rad, 0.24, 0xffffff, 0.3],
        [rad - 0.7, 0.16, 0x3affe0, 4],
        [rad * 0.62, 0.14, 0xff4fa0, 4]
      ])
        for (let k = 0; k < S; k++) {
          const a = (k / S) * 6.2832,
            d = ((k + 1) / S) * 6.2832;
          w.beam([Math.cos(a) * q, Math.sin(a) * q, z], [Math.cos(d) * q, Math.sin(d) * q, z], t, c, e);
        }
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * 6.2832,
        x = Math.cos(a),
        y = Math.sin(a);
      for (const z of [-1.7, 1.7]) {
        w.beam([0, 0, z * 1.2], [x * rad, y * rad, z], 0.12, 0xe0e4e8, 0.1);
        for (let q = 4; q < rad; q += 2.1) {
          w.setKind(3, (q * 0.07 + k * 0.06) % 1);
          w.box(x * q, y * q - 0.09, z + Math.sign(z) * 0.14, 0.2, 0.2, 0.1, N3[(k + Math.round(q)) % 5], 5);
          w.setKind();
        }
      }
    }
    const wg = w.geometry();
    wg.boundingSphere = new THREE.Sphere(new THREE.Vector3(), rad + 3);
    const wm = new THREE.Mesh(wg, propMaterial());
    wm.position.set(wx, hub, wz);
    const cab = new Bag();
    cab.setKind();
    cab.box(0, -2.5, 0, 1.7, 1.9, 2.3, 0xffffff, 0.12);
    cab.box(0, -1.75, 0, 1.76, 0.9, 2.36, 0xffd9a0, 1.4, 0, 'nsew');
    cab.box(0, -0.6, 0, 1.9, 0.14, 2.5, 0xff4fa0, 1);
    const cg = cab.geometry();
    cg.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, -1.5, 0), 3);
    const cm = propMaterial(),
      cabs = Array.from({ length: 16 }, () => new THREE.Mesh(cg, cm));
    movers.push({
      list: [wm, ...cabs],
      x: wx,
      z: wz,
      update(t) {
        const a = t * 0.11;
        wm.rotation.z = a;
        cabs.forEach((c, k) => {
          const q = a + (k / 16) * 6.2832;
          c.position.set(wx + Math.cos(q) * rad, hub + Math.sin(q) * rad, wz);
        });
      }
    });
    // montagne russe: tubo luminoso che scavalca la pista
    const C = [
        [0.1, 0.08, 9],
        [0.36, 0.05, 15],
        [0.62, 0.1, 8],
        [0.94, 0.07, 17],
        [0.95, 0.36, 7.5],
        [0.93, 0.62, 13],
        [0.95, 0.92, 8.5],
        [0.8, 0.95, 16],
        [0.62, 0.72, 9],
        [0.6, 0.4, 14],
        [0.34, 0.38, 8],
        [0.08, 0.42, 12],
        [0.06, 0.24, 16]
      ].map(([a, e, y]) => {
        const q = P(a, e);
        return new THREE.Vector3(q[0], y, q[1]);
      }),
      curve = new THREE.CatmullRomCurve3(C, true, 'catmullrom', 0.6),
      M = 170,
      pts = curve.getSpacedPoints(M);
    for (let k = 0; k < M; k++) {
      const a = pts[k],
        e = pts[k + 1],
        dx = e.x - a.x,
        dz = e.z - a.z,
        l = Math.hypot(dx, dz) || 1,
        nx = (dz / l) * 0.55,
        nz = (-dx / l) * 0.55,
        bg = bagAt(a.x, a.z);
      bg.setKind();
      for (const sd of [-1, 1])
        bg.beam([a.x + nx * sd, a.y, a.z + nz * sd], [e.x + nx * sd, e.y, e.z + nz * sd], 0.13, sd > 0 ? 0xff4fa0 : 0x3affe0, 4.2);
      bg.beam([a.x, a.y - 0.4, a.z], [e.x, e.y - 0.4, e.z], 0.24, 0xd8dce0, 0.1);
      if (k % 5 === 0 && free(a.x, a.z, 0.7)) {
        bg.cyl(a.x, 0.1, a.z, 0.2, 0.16, a.y - 0.4, 0xc8ccd0, 0.04, 7, false);
        posts.push({ x: a.x, z: a.z, r: 0.3 });
      }
      if (k % 9 === 0) light(a.x, a.z, 12, k % 2 ? [1, 0.3, 0.65] : [0.2, 0.95, 0.9], 0.3);
    }
    const tr = new Bag();
    tr.setKind();
    tr.box(0, 0.1, 0, 1.2, 0.8, 2, 0xffe24a, 0.25);
    tr.box(0, 0.9, 0.2, 0.9, 0.5, 0.5, 0x15131a);
    tr.box(0, 0.35, 1.02, 0.9, 0.14, 0.05, 0xffffff, 6);
    tr.box(0, 0.35, -1.02, 0.9, 0.14, 0.05, 0xff3020, 5);
    const tg = tr.geometry();
    tg.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 3);
    const tm = propMaterial(),
      cars = Array.from({ length: 5 }, () => new THREE.Mesh(tg, tm)),
      v0 = new THREE.Vector3(),
      v1 = new THREE.Vector3();
    movers.push({
      list: cars,
      x: wx,
      z: B.z0 + Hh / 2,
      update(t) {
        cars.forEach((c, k) => {
          const u = (((t * 0.045 - k * 0.0062) % 1) + 1) % 1;
          curve.getPointAt(u, v0);
          curve.getPointAt((u + 0.004) % 1, v1);
          c.position.copy(v0);
          c.lookAt(v1);
        });
      }
    });
    // giostra
    {
      const [x, z] = P(0.9, 0.76);
      if (free(x, z, 7)) {
        const bg = bagAt(x, z);
        bg.setKind();
        bg.cyl(x, 0.1, z, 6.2, 6.2, 0.5, 0xb02a5a, 0.1, 24);
        bg.cyl(x, 5.2, z, 6.9, 0.5, 3, 0xff4fa0, 0.35, 16);
        bg.cyl(x, 0.6, z, 1, 1, 4.6, 0xffe6b0, 1.2, 12);
        for (let k = 0; k < 12; k++) {
          const a = (k / 12) * 6.283,
            px = x + Math.cos(a) * 5.4,
            pz = z + Math.sin(a) * 5.4;
          bg.cyl(px, 0.6, pz, 0.07, 0.07, 4.6, 0xffe24a, 1.4, 5, false);
          bg.box(px, 1.4 + (k % 2) * 0.5, pz, 0.45, 0.8, 1.2, N3[k % 5], 0.4, -a);
          bg.setKind(3, k / 12);
          bg.box(x + Math.cos(a) * 6.8, 5.1, z + Math.sin(a) * 6.8, 0.34, 0.34, 0.34, 0xffe24a, 6);
          bg.setKind();
        }
        addCollider({ x0: x - 5.4, x1: x + 5.4, z0: z - 5.4, z1: z + 5.4 });
        light(x, z, 17, [1, 0.6, 0.35], 0.8);
      }
    }
    for (let k = 0; k < 46; k++) {
      const x = R.range(B.x0 + 3, B.x1 - 3),
        z = R.range(B.z0 + 3, B.z1 - 3);
      if (!free(x, z, 3) || Math.hypot(x - wx, z - wz) < 14) continue;
      if (posts.some(p => Math.abs(p.x - x) + Math.abs(p.z - z) < 4)) continue;
      const bg = bagAt(x, z),
        c = R.pick(N3);
      bg.setKind();
      bg.box(x, 0.15, z, 3, 1.1, 2.2, 0xf0ece4);
      for (let q = 0; q < 6; q++) bg.box(x - 1.45 + q * 0.58, 2.5, z, 0.58, 0.5, 2.7, q % 2 ? 0xffffff : c, 0.25);
      for (const [a, e] of [
        [-1.4, -1],
        [1.4, -1],
        [-1.4, 1],
        [1.4, 1]
      ])
        bg.box(x + a, 0.15, z + e, 0.08, 2.4, 0.08, 0xc8ccd0);
      bg.box(x, 1.5, z, 2.6, 0.9, 1.6, R.pick([0xffd9a0, 0xffa0d0, 0xa0f0ff]), 0.7, 0, 'nsew');
      posts.push({ x, z, r: 1.5 });
      light(x, z, 8, hex(c), 0.45);
    }
  }
  // ---- fabbrica: serbatoi, ciminiere, tralicci di tubi sopra la pista
  {
    const B = blocks.find(b => b.kind === 'factory').inner,
      W = B.x1 - B.x0,
      Hh = B.z1 - B.z0,
      P = (a, e) => [B.x0 + W * a, B.z0 + Hh * e];
    const put = (a, e, r, f) => {
      const [x, z] = P(a, e);
      if (!free(x, z, r + 0.6)) return;
      const bag = bagAt(x, z);
      bag.setKind();
      f(bag, x, z);
      posts.push({ x, z, r });
    };
    const tank = (r, h) => (bag, x, z) => {
      bag.cyl(x, 0.1, z, r, r, h, 0x9aa0a2, 0, 18);
      bag.cyl(x, 0.1 + h, z, r, r * 0.3, r * 0.25, 0x7c8284, 0, 18);
      for (let k = 0; k < 3; k++)
        bag.cyl(x, h * (0.25 + k * 0.28), z, r + 0.08, r + 0.08, 0.16, k === 1 ? 0xff8a1f : 0x5a5e60, k === 1 ? 2.4 : 0, 18, false);
      light(x + r + 2, z, r * 2.2, [1, 0.5, 0.15], 0.4);
    };
    const tower = h => (bag, x, z) => {
      for (let k = 0; k < h / 4; k++) {
        bag.cyl(x, 0.1 + k * 4, z, 1.5, 1.5, 3.4, 0x8d8a80, 0, 12);
        bag.cyl(x, 3.5 + k * 4, z, 2.3, 2.3, 0.12, 0x4a4c4e, 0, 12);
        for (let q = 0; q < 4; q++) {
          const a = q * 1.571 + k;
          bag.box(x + Math.cos(a) * 2.2, 3.7 + k * 4, z + Math.sin(a) * 2.2, 0.22, 0.22, 0.22, 0xffe0a0, 6);
        }
      }
      halo(x, h, z, 5, [1, 0.05, 0.03], 1.5, 0.5);
      light(x, z, 11, [1, 0.78, 0.4], 0.5);
    };
    put(0.86, 0.12, 2.8, (bag, x, z) => {
      chimney(bag, x, 0.1, z, 44, 2.6);
      light(x, z, 26, [1, 0.42, 0.1], 0.6);
    });
    put(0.62, 0.12, 2.6, (bag, x, z) => chimney(bag, x, 0.1, z, 36, 2.3));
    put(0.4, 0.14, 5.5, tank(5.4, 9));
    put(0.92, 0.36, 4.2, tank(4, 12));
    put(0.6, 0.3, 5.4, tank(5.2, 8));
    put(0.9, 0.92, 1.8, tower(30));
    put(0.62, 0.66, 2.4, tower(24));
    put(0.06, 0.1, 1.8, tower(34));
    put(0.08, 0.66, 3.6, tank(3.4, 10));
    put(0.26, 0.66, 2.4, tower(20));
    put(0.5, 0.95, 3, tank(2.8, 7));
    put(0.94, 0.66, 3, tank(2.8, 9));
    put(0.44, 0.32, 1.8, tower(26));
    for (const [a, e, a2, e2, y] of [
      [0.02, 0.66, 0.98, 0.66, 8.2],
      [0.02, 0.34, 0.98, 0.34, 7.6],
      [0.34, 0.02, 0.34, 0.98, 9.2],
      [0.9, 0.02, 0.9, 0.98, 9.8]
    ]) {
      const p = P(a, e),
        q = P(a2, e2),
        n = 14;
      for (let k = 0; k < n; k++) {
        const t = k / n,
          u = (k + 1) / n,
          A = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t],
          E = [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u],
          bag = bagAt(A[0], A[1]);
        bag.setKind();
        const dx = a === a2;
        for (let o = -1; o <= 1; o++)
          bag.beam(
            [A[0] + (dx ? o * 0.7 : 0), y + (o ? 0 : 0.35), A[1] + (dx ? 0 : o * 0.7)],
            [E[0] + (dx ? o * 0.7 : 0), y + (o ? 0 : 0.35), E[1] + (dx ? 0 : o * 0.7)],
            0.42,
            [0xa8442a, 0x9a9c98, 0x3a7a5a][o + 1]
          );
        if (k % 2 === 0 && free(A[0], A[1], 1)) {
          bag.box(A[0], 0.1, A[1], 0.3, y, 0.3, 0x5a5c5e);
          bag.box(A[0], y - 0.3, A[1], dx ? 2.4 : 0.3, 0.2, dx ? 0.3 : 2.4, 0x5a5c5e);
          posts.push({ x: A[0], z: A[1], r: 0.3 });
        }
        if (k % 3 === 1) {
          bag.box(A[0], y - 0.5, A[1], 0.5, 0.12, 0.5, 0xffb060, 6, 0, 'nsewb');
          light(A[0], A[1], 9, [1, 0.55, 0.2], 0.35);
        }
      }
    }
  }

  // ---- monorotaia
  {
    const x = RAIL.road.c,
      y = RAIL.y;
    for (let z = bounds.z0 - 40; z < bounds.z1 + 40; z += 21) {
      const bag = bagAt(x, z);
      bag.setKind();
      for (const o of [-1.9, 1.9]) {
        bag.box(x + o, y - 1.1, z + 10.5, 0.8, 1.1, 21, 0x5b6068, 0, 0, 'ewtb');
        bag.box(x + o * 1.23, y - 0.5, z + 10.5, 0.05, 0.12, 20.6, 0x19dfff, 1.8, 0, 'ew');
      }
    }
    for (const p of posts)
      if (p.pillar) {
        const bag = bagAt(p.x, p.z);
        bag.setKind();
        bag.cyl(p.x, 0, p.z, 0.8, 0.7, y - 2.2, 0x666a70, 0, 12, false);
        bag.box(p.x, y - 2.3, p.z, 5.2, 1.2, 1.3, 0x666a70, 0, 0, 'nsewtb');
        bag.box(p.x, 0.5, p.z, 1.75, 0.5, 1.75, 0xe0b020, 0.1, Math.PI / 4);
        bag.box(p.x, y - 2.36, p.z, 3, 0.05, 0.3, 0xbfe0ff, 5, 0, 'nsewb');
        light(p.x, p.z, 11, [0.55, 0.8, 1], 0.36);
      }
  }

  // ================================================== costruzione delle mesh
  const unit = new THREE.BoxGeometry(1, 1, 1);
  unit.translate(0, 0.5, 0);
  const lod = [],
    signals = [];
  // gli edifici non hanno la faccia inferiore: il riflesso li guarda da sotto
  const shell = unit.clone();
  shell.setIndex(
    [...unit.index.array].filter((_, i) => {
      const f = Math.floor(i / 6);
      return f !== 3;
    })
  );
  const inst = (list, attrs, material, top, unitGeo = unit) => {
    if (!list.length) return null;
    const g = new THREE.InstancedBufferGeometry();
    g.index = unitGeo.index;
    for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, unitGeo.attributes[k]);
    let o = 0;
    for (const [name, n] of attrs) {
      const arr = new Float32Array(list.length * n);
      list.forEach((r, i) => {
        for (let q = 0; q < n; q++) arr[i * n + q] = r[o + q];
      });
      g.setAttribute(name, new THREE.InstancedBufferAttribute(arr, n));
      o += n;
    }
    g.instanceCount = list.length;
    const m = new THREE.Mesh(g, material);
    g.boundingSphere = top;
    return m;
  };
  const bm = buildingMaterial(facade),
    sm = signMaterial(atlas),
    pm = propMaterial();
  chunks.forEach((c, k) => {
    const cx = (Math.floor(k / CH) + 0.5) * CS - MAP / 2,
      cz = ((k % CH) + 0.5) * CS - MAP / 2;
    const sph = h => new THREE.Sphere(new THREE.Vector3(cx, h / 2, cz), Math.hypot(CS * 0.76, h / 2) + 12);
    const b = inst(
      c.b,
      [
        ['iPos', 4],
        ['iSize', 4],
        ['iMisc', 4],
        ['iEdge', 4]
      ],
      bm,
      sph(c.top),
      shell
    );
    if (b) group.add(b);
    const s = inst(
      c.s,
      [
        ['iPos', 4],
        ['iSize', 4],
        ['iUV', 4],
        ['iAnim', 4],
        ['iRot', 2]
      ],
      sm,
      sph(40)
    );
    if (s) group.add(s);
    if (c.sig.count) {
      const g = letGo(c.sig.geometry());
      g.boundingSphere = sph(12);
      const o = new THREE.Mesh(g, pm);
      signals.push(o);
      group.add(o);
      lod.push({ o, x0: cx - CS / 2, x1: cx + CS / 2, z0: cz - CS / 2, z1: cz + CS / 2, far: 0.8, mir: 0.7, sig: true });
    }
    if (c.bag.count) {
      const g = letGo(c.bag.geometry());
      g.boundingSphere = sph(45);
      const o = new THREE.Mesh(g, pm);
      group.add(o);
      lod.push({ o, x0: cx - CS / 2, x1: cx + CS / 2, z0: cz - CS / 2, z1: cz + CS / 2, far: 1, mir: 1 });
    }
    if (s) lod.push({ o: s, x0: cx - CS / 2, x1: cx + CS / 2, z0: cz - CS / 2, z1: cz + CS / 2, far: 1.85, mir: 2.4 });
  });
  // orizzonte
  const far = [];
  for (const s of skyline) {
    const F = FACADE[s.fac];
    far.push([
      s.x,
      0,
      s.z,
      s.fac,
      s.w,
      s.h,
      s.d,
      Math.round(s.d / F.cw),
      s.lit,
      s.seed,
      Math.round(s.w / F.cw),
      Math.round(s.h / F.fh),
      ...(s.seed > 0.6 ? [...hex(R.pick([0xff2d7a, 0x19e3ff, 0x2f8dff, 0xffa52a])), 2.2] : [0, 0, 0, 0])
    ]);
    if (s.h > 110) halo(s.x, s.h + 3, s.z, 10, [1, 0.05, 0.03], 2, 0.2 + R() * 0.8);
  }
  const fm = inst(
    far,
    [
      ['iPos', 4],
      ['iSize', 4],
      ['iMisc', 4],
      ['iEdge', 4]
    ],
    bm,
    new THREE.Sphere(new THREE.Vector3(), 1600),
    shell
  );
  fm.layers.set(1);
  group.add(fm);

  // cavi
  {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(cables, 3));
    const m = mat({
      vert: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position,1.); }',
      frag: 'varying vec3 vP; void main(){ gl_FragColor = vec4(fogIt(vec3(.008) + neonAt(vP,2.) * .05, vP), .85); }',
      transparent: true,
      depthWrite: false
    });
    const l = new THREE.LineSegments(g, m);
    l.frustumCulled = false;
    l.layers.set(1);
    group.add(l);
  }

  // petali
  {
    const q = new THREE.PlaneGeometry(0.23, 0.23),
      cells = new Map(),
      C = 70;
    for (let i = 0; i < petals.length; i += 4) {
      const k = Math.floor(petals[i] / C) + ',' + Math.floor(petals[i + 2] / C);
      let c = cells.get(k);
      if (!c) cells.set(k, (c = []));
      c.push(petals[i], petals[i + 1], petals[i + 2], petals[i + 3]);
    }
    const m = mat({
      side: THREE.DoubleSide,
      vert: `attribute vec4 iP; varying vec3 vP, vC; varying vec2 vUv;
      void main(){ float a = iP.w * 40., b = iP.w * 97.; vec3 q = position; q.xy = mat2(cos(a),sin(a),-sin(a),cos(a)) * q.xy;
      q.yz = mat2(cos(b),sin(b),-sin(b),cos(b)) * q.yz; vUv = uv; q *= step(iP.y, uCutH) * (1.15 + min(length(iP.xyz - cameraPosition), 120.) * .014);
        vP = q + iP.xyz + vec3(sin(uTime * 1.2 + a), sin(uTime * 1.7 + b) * .5, cos(uTime + a)) * .035;
        vC = mix(vec3(.95,.38,.55), vec3(1.,.72,.80), fract(iP.w * 13.)); gl_Position = projectionMatrix * viewMatrix * vec4(vP,1.); }`,
      frag: `varying vec3 vP, vC; varying vec2 vUv; void main(){ vec2 d = vUv - .5; float a = atan(d.y, d.x), r = length(d);
      if (r > .30 + .17 * abs(sin(a * 2.5))) discard;
      vec3 c = vC * (lightAt(vP, vec3(0.,1.,0.)) * 1.5 + vec3(.13,.075,.10) + vec3(.42,.24,.30) * exp(-max(vP.y - 2., 0.) * .55));
      gl_FragColor = vec4(fogIt(c, vP), 1.); }`
    });
    // a riquadri, così si disegnano solo i ciliegi vicini
    for (const c of cells.values()) {
      const g = new THREE.InstancedBufferGeometry();
      g.index = q.index;
      g.setAttribute('position', q.attributes.position);
      g.setAttribute('uv', q.attributes.uv);
      g.setAttribute('iP', new THREE.InstancedBufferAttribute(new Float32Array(c), 4));
      g.instanceCount = c.length / 4;
      let x0 = 1e9,
        x1 = -1e9,
        y0 = 1e9,
        y1 = -1e9,
        z0 = 1e9,
        z1 = -1e9;
      for (let i = 0; i < c.length; i += 4) {
        x0 = Math.min(x0, c[i]);
        x1 = Math.max(x1, c[i]);
        y0 = Math.min(y0, c[i + 1]);
        y1 = Math.max(y1, c[i + 1]);
        z0 = Math.min(z0, c[i + 2]);
        z1 = Math.max(z1, c[i + 2]);
      }
      g.boundingSphere = new THREE.Sphere(
        new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2),
        Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 + 0.5
      );
      const o = new THREE.Mesh(g, m);
      group.add(o);
      lod.push({ o, x0, x1, z0, z1, far: 1.35, mir: 1 });
    }
  }

  group.add(haloMesh(halos), coneMesh(cones));
  for (const m of movers) for (const o of m.list) group.add(o);
  const dyn = new Set(movers.flatMap(m => m.list));
  group.traverse(o => {
    o.matrixAutoUpdate = dyn.has(o);
  });
  // nasconde i dettagli dei blocchi lontani; nel riflesso basta un raggio minore
  const cull = (x, z, mirror, Q, race) => {
    for (const l of lod) {
      if (l.sig && race) {
        l.o.visible = false;
        continue;
      }
      const dx = Math.max(l.x0 - x, 0, x - l.x1),
        dz = Math.max(l.z0 - z, 0, z - l.z1);
      l.o.visible = dx * dx + dz * dz < (mirror ? l.mir * Q.mir : l.far * Q.far) ** 2;
    }
  };
  return { group, cull, lights, plaza: pc, shrine: sc, sakura: petals, movers };
}

// Aloni additivi rivolti alla camera
function haloMesh(list) {
  const g = new THREE.InstancedBufferGeometry(),
    q = new THREE.PlaneGeometry(1, 1);
  g.index = q.index;
  g.setAttribute('position', q.attributes.position);
  const a = new Float32Array(list.length * 4),
    b = new Float32Array(list.length * 4);
  list.forEach((h, i) => {
    a.set(h.slice(0, 4), i * 4);
    b.set(h.slice(4, 8), i * 4);
  });
  g.setAttribute('iA', new THREE.InstancedBufferAttribute(a, 4));
  g.setAttribute('iB', new THREE.InstancedBufferAttribute(b, 4));
  g.instanceCount = list.length;
  const m = mat({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vert: `attribute vec4 iA, iB; varying vec2 vQ; varying vec3 vC; void main(){ vQ = position.xy * 2.; vec4 p = viewMatrix * vec4(iA.xyz, 1.);
    float d = -p.z; float bl = iB.w > 0. ? smoothstep(.2,.9, sin(uTime * (1.4 + iB.w) + iB.w * 60.)) : 1.;
    vC = iB.rgb * bl * exp(-pow(d * uFogD * .62, 1.2)) * step(iA.y, uCutH + 1.) * (1. - .75 * uTop); p.xy += position.xy * iA.w;
    gl_Position = projectionMatrix * p; }`,
    frag: `varying vec2 vQ; varying vec3 vC; void main(){ float r = length(vQ); float a = max(0., 1. - r);
    gl_FragColor = vec4(vC * (a * a * .35 + pow(a, 8.) * 1.6), 1.); }`
  });
  const o = new THREE.Mesh(g, m);
  o.frustumCulled = false;
  o.renderOrder = 5;
  return o;
}

// Coni di luce dei lampioni, visibili nella pioggia
function coneMesh(list) {
  const g = new THREE.InstancedBufferGeometry(),
    c = new THREE.CylinderGeometry(0.06, 1, 1, 24, 1, true);
  c.translate(0, -0.5, 0);
  g.index = c.index;
  g.setAttribute('position', c.attributes.position);
  g.setAttribute('normal', c.attributes.normal);
  const a = new Float32Array(list.length * 4),
    b = new Float32Array(list.length * 4);
  list.forEach((h, i) => {
    a.set(h.slice(0, 4), i * 4);
    b.set(h.slice(4, 8), i * 4);
  });
  g.setAttribute('iA', new THREE.InstancedBufferAttribute(a, 4));
  g.setAttribute('iB', new THREE.InstancedBufferAttribute(b, 4));
  g.instanceCount = list.length;
  const m = mat({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vert: `attribute vec4 iA, iB; varying vec3 vP, vN, vC; varying float vY; void main(){ vP = position * vec3(iA.w, iB.x, iA.w) + iA.xyz;
    vN = normalize(vec3(normal.x, .0, normal.z)); vY = -position.y; vC = iB.yzw * (1. - .7 * uTop);
    gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`,
    frag: `varying vec3 vP, vN, vC; varying float vY; void main(){ vec3 v = cameraPosition - vP; float d = length(v);
    vec3 V = normalize(vec3(v.x, 0., v.z)); float e = pow(abs(dot(V, normalize(vN))), 1.6);
      float n = texture2D(uNoise, gl_FragCoord.xy * vec2(.0021, .00016) * (12. + d) * .12 + vec2(0., uTime * .55)).b;
      float a = pow(e, 1.35) * (pow(max(1. - vY, 0.), 1.6) * 1.1 + .10 * (1. - vY)) * (.86 + .34 * smoothstep(.45,.75,n)) * exp(-d * .016)
      * smoothstep(1.5, 5., d); gl_FragColor = vec4(vC * a * .13, 1.); }`
  });
  const o = new THREE.Mesh(g, m);
  o.frustumCulled = false;
  o.renderOrder = 6;
  o.layers.set(1);
  return o;
}

// Dipinge tutte le luci in una mappa vista dall'alto: ogni superficie vi legge il colore della zona.
export function bakeNeon(renderer, lights, size = 1536, span = MAP) {
  const n = lights.length / 6,
    rt = new THREE.WebGLRenderTarget(size, size, {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
      generateMipmaps: true,
      depthBuffer: false
    });
  const g = new THREE.InstancedBufferGeometry(),
    q = new THREE.PlaneGeometry(2, 2);
  g.index = q.index;
  g.setAttribute('position', q.attributes.position);
  const a = new Float32Array(n * 3),
    b = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    a.set(lights.slice(i * 6, i * 6 + 3), i * 3);
    b.set(lights.slice(i * 6 + 3, i * 6 + 6), i * 3);
  }
  g.setAttribute('iA', new THREE.InstancedBufferAttribute(a, 3));
  g.setAttribute('iC', new THREE.InstancedBufferAttribute(b, 3));
  g.instanceCount = n;
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: `attribute vec3 iA, iC; varying vec2 vQ; varying vec3 vC; void main(){ vQ = position.xy; vC = iC;
    vec2 p = iA.xy + position.xy * iA.z; gl_Position = vec4(p * ${(2 / span).toFixed(8)}, 0., 1.); }`,
    fragmentShader: `varying vec2 vQ; varying vec3 vC; void main(){ float d = 1. - min(1., dot(vQ, vQ)); gl_FragColor = vec4(vC * d * d * d, 1.); }`
  });
  const o = new THREE.Mesh(g, m);
  o.frustumCulled = false;
  const s = new THREE.Scene();
  s.add(o);
  const cam = new THREE.Camera();
  const old = renderer.getRenderTarget(),
    cc = renderer.getClearColor(new THREE.Color()),
    ca = renderer.getClearAlpha();
  renderer.setRenderTarget(rt);
  renderer.setClearColor(0, 1);
  renderer.clear();
  renderer.render(s, cam);
  renderer.setRenderTarget(old);
  renderer.setClearColor(cc, ca);
  g.dispose();
  m.dispose();
  return rt.texture;
}
