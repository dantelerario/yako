// Passanti con ombrelli: percorrono i marciapiedi, aspettano il verde, si scansano.

import * as THREE from 'three';
import { rng, signalState, SIGNAL_CYCLE, clamp } from './config.js';
import { blocks, node, N, collidersNear } from './layout.js';
import { mat } from './shaders.js';
import { Bag } from './bag.js';

const R = rng(20491),
  hexl = h => [16, 8, 0].map(s => Math.pow(((h >> s) & 255) / 255, 2.2));
const COATS = [0x15161c, 0x23262e, 0x3a2f28, 0x1b2a44, 0x4a1a20, 0x5a5e66, 0x2a3a30, 0x8a8478, 0xb0202a, 0x1f1f24].map(hexl);
const UMB = [
  [0xdfeaf0, 0.1],
  [0xdfeaf0, 0.12],
  [0x16181e, 0],
  [0x16181e, 0],
  [0x1f3a7a, 0.02],
  [0xb8202c, 0.03],
  [0xe8b020, 0.04],
  [0x19dfff, 0.35],
  [0xff3f9f, 0.35],
  [0x2a5a40, 0.01]
].map(([h, g]) => [hexl(h), g]);
const WALK = 9.5 / SIGNAL_CYCLE;

function geometry(lite) {
  // aKind.x: 0 testa, 1/2 gambe, 3 cappotto, 4/5 braccia, 6 ombrello, 7 asta, 8 borsa, 9 telefono, 10 capelli lunghi, 11 zaino, 12 capelli
  const b = new Bag();
  const tube = (rg, c, S = 8, x = 0) => {
    if (lite) S = Math.max(4, S - 3);
    const q = b.col(c),
      f = b.count;
    for (const [y, rx, rz, z = 0] of rg)
      for (let k = 0; k <= S; k++) {
        const t = (k / S) * 6.2832;
        b.v(x + Math.sin(t) * rx, y, z + Math.cos(t) * rz, Math.sin(t), 0.12, Math.cos(t), q);
      }
    for (let r = 0; r < rg.length - 1; r++)
      for (let k = 0; k < S; k++) {
        const p = f + r * (S + 1) + k,
          w = p + S + 1;
        {
          b.tri(p, p + 1, w + 1);
          b.tri(p, w + 1, w);
        }
      }
  };
  for (const [k, sd] of [
    [1, 1],
    [2, -1]
  ]) {
    const x = sd * 0.088;
    b.setKind(k);
    tube(
      [
        [0.07, 0.052, 0.058],
        [0.3, 0.062, 0.07, -0.012],
        [0.45, 0.064, 0.068]
      ],
      0x181a22,
      6,
      x
    );
    tube(
      [
        [0.45, 0.064, 0.068],
        [0.52, 0.07, 0.074],
        [0.9, 0.092, 0.1]
      ],
      0x181a22,
      6,
      x
    );
    b.box(x, 0, 0.045, 0.1, 0.085, 0.26, 0x0c0c10);
    b.box(x, 0, 0.045, 0.106, 0.022, 0.27, 0x7c8086);
  }
  b.setKind(3);
  tube(
    [
      [0.6, 0.235, 0.185],
      [0.8, 0.215, 0.165],
      [1.02, 0.185, 0.135],
      [1.22, 0.215, 0.145],
      [1.35, 0.225, 0.125],
      [1.41, 0.15, 0.095],
      [1.44, 0.075, 0.07]
    ],
    0xffffff,
    10
  );
  tube(
    [
      [1.4, 0.092, 0.088, 0.004],
      [1.47, 0.088, 0.086, 0.004]
    ],
    0xd8d8d8,
    8
  );
  for (const [k, sd] of [
    [4, 1],
    [5, -1]
  ]) {
    const x = sd * 0.255;
    b.setKind(k);
    tube(
      [
        [0.86, 0.04, 0.043],
        [1.07, 0.047, 0.052]
      ],
      0xffffff,
      6,
      x
    );
    tube(
      [
        [1.07, 0.047, 0.052],
        [1.12, 0.05, 0.056],
        [1.33, 0.062, 0.066],
        [1.39, 0.03, 0.036]
      ],
      0xffffff,
      6,
      x
    );
    b.ball(x, 0.825, 0, 0.037, 0.05, 0.042, 0xb98d74, 0, 6, 4);
  }
  b.setKind(0);
  tube(
    [
      [1.4, 0.05, 0.052],
      [1.5, 0.05, 0.054]
    ],
    0xb98d74,
    6
  );
  b.ball(0, 1.575, 0.006, 0.09, 0.122, 0.104, 0xc49a80, 0, lite ? 6 : 9, lite ? 4 : 7);
  b.box(0, 1.555, 0.105, 0.024, 0.036, 0.022, 0xb98d74);
  b.setKind(12);
  b.ball(0, 1.612, -0.016, 0.104, 0.108, 0.114, 0xffffff, 0, lite ? 6 : 9, lite ? 3 : 5);
  b.setKind(10);
  tube(
    [
      [1.3, 0.075, 0.045, -0.085],
      [1.45, 0.1, 0.07, -0.062],
      [1.6, 0.104, 0.09, -0.036]
    ],
    0xffffff,
    8
  );
  b.setKind(8);
  b.box(0.335, 0.52, 0.02, 0.09, 0.27, 0.33, 0x4a3626);
  b.beam([0.33, 0.78, -0.08], [0.3, 0.84, 0.02], 0.014, 0x2a1c12);
  b.beam([0.33, 0.78, 0.12], [0.3, 0.84, 0.02], 0.014, 0x2a1c12);
  b.setKind(11);
  b.box(0, 0.98, -0.2, 0.29, 0.38, 0.15, 0x2c3a4c);
  b.box(0, 1.02, -0.285, 0.2, 0.15, 0.03, 0x1c2632);
  b.setKind(9);
  b.box(0.09, 1.185, 0.335, 0.072, 0.135, 0.01, 0x9adfff, 2.2, 3.14159);
  b.setKind(7);
  b.beam([-0.155, 1.22, 0.325], [-0.06, 2.2, 0.1], 0.018, 0xc8ccd0);
  b.beam([-0.158, 1.2, 0.33], [-0.15, 1.3, 0.306], 0.034, 0x1a1a1e);
  {
    const c = b.col(0xffffff),
      S = lite ? 8 : 16,
      cx = -0.065,
      cy = 2.17,
      cz = 0.1,
      ring = (r, y) => {
        const f = b.count;
        for (let k = 0; k <= S; k++) {
          const t = (k / S) * 6.2832,
            sc = k % 2 ? 0.965 : 1;
          b.v(
            cx + Math.sin(t) * r * sc,
            cy + y + (k % 2 ? 0.018 : 0) * r * 2 + Math.cos(t) * r * -0.17 + 0.02,
            cz + Math.cos(t) * r * sc,
            Math.sin(t) * (0.25 + r),
            0.85 - r * 0.5,
            Math.cos(t) * (0.25 + r) + 0.12,
            c
          );
        }
        return f;
      };
    b.setKind(6);
    const rs = [ring(0.015, 0.02), ring(0.2, -0.015), ring(0.38, -0.085), ring(0.52, -0.185), ring(0.6, -0.275)];
    for (let q = 0; q < rs.length - 1; q++)
      for (let k = 0; k < S; k++) {
        b.tri(rs[q] + k, rs[q + 1] + k, rs[q + 1] + k + 1);
        b.tri(rs[q] + k, rs[q + 1] + k + 1, rs[q] + k + 1);
      }
  }
  return b.geometry();
}

export class People {
  constructor(scene, quality) {
    this.track = null;
    const n = (this.n = quality.people),
      src = geometry(n < 100),
      g = new THREE.InstancedBufferGeometry();
    g.index = src.index;
    for (const k of Object.keys(src.attributes)) g.setAttribute(k, src.attributes[k]);
    this.a = {};
    for (const k of ['iA', 'iB', 'iC', 'iD']) {
      const t = (this.a[k] = new THREE.InstancedBufferAttribute(new Float32Array((n + 8) * 4), 4));
      t.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(k, t);
    }
    g.instanceCount = n;
    const m = mat({
      side: THREE.DoubleSide,
      vert: `attribute vec4 aCol, aKind, iA, iB, iC, iD; varying vec3 vP, vN, vC; flat varying vec4 vT; varying vec2 vU;
        void rx(inout vec3 q, inout vec3 n, float y0, float z0, float a){ float c = cos(a), s = sin(a); q.y -= y0; q.z -= z0;
        q = vec3(q.x, q.y * c - q.z * s, q.y * s + q.z * c); n = vec3(n.x, n.y * c - n.z * s, n.y * s + n.z * c); q.y += y0; q.z += z0; }
        void main(){ float k = floor(aKind.x * 255. + .5); vec3 q = position, n = normal;
        float sd = iB.w, ph = iB.x, w = max(iB.y, 0.), cheer = step(iB.y, -.5), tel = step(iB.y, -.05) * (1. - cheer), fall = step(iB.z, -.0001),
        umb = step(.5, iB.z), run = smoothstep(1.02, 1.25, w), y0 = position.y;
          float s1 = fract(sd * 5.13), s2 = fract(sd * 7.7), s3 = fract(sd * 13.1), s4 = fract(sd * 23.3); vC = pow(aCol.rgb, vec3(2.2));
          float em = aCol.a * 8.; vU = vec2(0.);
          if (k == 1. || k == 2.) { float a = ph + (k == 1. ? 0. : 3.1416), sw = max(cos(a), 0.), hip = -sin(a) * (.47 + .22 * run) * min(w, 1.1),
          kn = w * (.10 + (.72 + .75 * run) * sw * sqrt(sw)); if (fall > .5) { hip = (k == 1. ? -.7 : .45) + .3 * sin(uTime * 9. + sd * 20.);
          kn = .7; } if (y0 < .47) rx(q, n, .47, 0., kn); rx(q, n, .88, 0., hip);
          vC = y0 > .09 ? mix(vC, vec3(.030,.040,.075) + vec3(.06,.055,.045) * s4, step(.35, s2)) : vC;
          if (s1 > .70 && y0 > .09) vC = mix(vec3(.30,.19,.14), vC, step(.93, s1)); }
          else if (k == 3.) { vC *= iC.rgb; float hem = smoothstep(1.0, .6, y0); q.y -= hem * (s1 > .70 ? .02 : s1 < .3 ? .16 : -.20);
          q.xz *= 1. + hem * (s1 > .70 ? .16 : s1 < .3 ? .06 : -.10);
          q.z += hem * .055 * w * sin(ph * 2. + .6) + hem * .012 * sin(uTime * 2.3 + sd * 40.); vU = vec2(1., y0); }
          else if (k == 4. || k == 5.) { float side = k == 4. ? 1. : -1., a = ph + (k == 4. ? 0. : 3.1416), sh = sin(a) * .42 * w, el = -(.16 + .22
          * w + 1.05 * run); if (k == 5. && umb > .5) { sh = -.62; el = -1.86; } else if (cheer > .5) {
          sh = -2.75 + .32 * sin(uTime * (7. + s1 * 3.) + sd * 30. + side); el = -.35 - .3 * sin(uTime * (7. + s1 * 3.) + sd * 30.); }
          else if (k == 4. && tel > .5) { sh = -.50; el = -1.55; } if (fall > .5) { sh = -1.9 + .5 * sin(uTime * 8. + side * 2.); el = -.6; }
            if (y0 < 1.095) rx(q, n, 1.09, 0., el); rx(q, n, 1.35, 0., sh); if (k == 5. && umb > .5) q.x += .075 * smoothstep(1.3, 1.0, y0);
            if (k == 4. && tel > .5) q.x -= .15 * smoothstep(1.3, 1.0, y0); vC = aCol.r > .95 ? iC.rgb * .92 : vC; }
          else if (k == 6.) { vC = iD.rgb; em = iD.w; vU = vec2(6., atan(position.x + .065, position.z - .10)); float g = uTime * 1.7 + sd * 40.;
          q.xz += vec2(sin(g), cos(g * .8)) * .016 * (q.y - 1.2); } else if (k == 7.) { float g = uTime * 1.7 + sd * 40.;
          q.xz += vec2(sin(g), cos(g * .8)) * .016 * (q.y - 1.2); }
          else if (k == 8.) q *= step(.70, s3) * (1. - fall); else if (k == 11.) q *= step(s3, .20); else if (k == 9.) q *= tel;
          else if (k == 10. || k == 12.) { vec3 hc = s4 < .55 ? vec3(.012,.010,.012) : s4 < .72 ? vec3(.07,.032,.015) : s4 < .80 ? vec3(.32,.31,.33)
            : s4 < .87 ? vec3(.62,.05,.24) : s4 < .93 ? vec3(.03,.28,.42) : vec3(.42,.30,.10); vC = hc;
            if (k == 10.) q *= step(.52, s1); }
          if ((k == 6. || k == 7.) && umb < .5) q = vec3(0.);
          if (k == 0.) vC *= .62 + .55 * s2; if (k == 0. || k == 12. || k == 10.) {
          rx(q, n, 1.45, 0., tel * .42 + .05 * sin(uTime * .6 + sd * 50.) * (1. - w));
          float c = cos(.5 * sin(uTime * .33 + sd * 70.) * (1. - min(w, 1.))), s = sqrt(max(0., 1. - c * c)) * sign(sin(uTime * .33 + sd * 70.));
          q.xz = vec2(q.x * c + q.z * s, -q.x * s + q.z * c); }
          if (k != 1. && k != 2.) { float up = smoothstep(.8, 1.3, y0), t = .11 * sin(ph) * w * up; if (k == 6. || k == 7. || k == 9.) t *= .4;
          q.xz = vec2(q.x * cos(t) + q.z * sin(t), -q.x * sin(t) + q.z * cos(t)); rx(q, n, .88, 0., .035 * w + .17 * run);
          q.x += .016 * sin(uTime * .8 + sd * 30.) * (1. - min(w, 1.)) * smoothstep(.8, 1.5, y0); }
          q.x += .020 * sin(ph) * w; q.y += (abs(cos(ph)) * (.030 + .035 * run) - .020) * w; q.xz *= .93 + .16 * s3; q *= iC.w;
          if (fall > .5) { float c = cos(-iB.z), s = sin(-iB.z); q.y -= .9; q = vec3(q.x, q.y * c - q.z * s, q.y * s + q.z * c);
          n = vec3(n.x, n.y * c - n.z * s, n.y * s + n.z * c); q.y += .9; } float c = cos(iA.w), s = sin(iA.w);
          q = vec3(q.x * c + q.z * s, q.y, -q.x * s + q.z * c); n = vec3(n.x * c + n.z * s, n.y, -n.x * s + n.z * c);
          vP = q + iA.xyz; vN = n; vT = vec4(k, em, sd, tel); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`,
      frag: `varying vec3 vP, vN, vC; flat varying vec4 vT; varying vec2 vU; void main(){ vec3 N = normalize(vN), V = normalize(cameraPosition - vP);
      if (!gl_FrontFacing) N = -N; float fr = pow(1. - abs(dot(V, N)), 3.), k = vT.x; vec3 c;
        if (k == 6.) { float rib = smoothstep(.10, .03, abs(fract(vU.y * 1.2732 + .5) - .5));
        c = vC * (lightAt(vP, vec3(0.,1.,0.)) * .85 + lightAt(vP, -V) * .55) * (1. - .45 * rib) + envAt(vP, reflect(-V, N)) * (.05 + .5 * fr) + vC
        * vT.y * (1. + 1.6 * fr + 1.2 * rib); }
        else { c = vC * lightAt(vP, N) * 1.25 + envAt(vP, reflect(-V, N)) * (.015 + fr * .22) + vC * vT.y;
          // giacche con la striscia di led
          if (vU.x > .5) { c *= .86 + .14 * smoothstep(.02, .035, abs(vU.y - 1.0)); float l = fract(vT.z * 11.7);
          if (l > .84) c += (l > .92 ? vec3(.05,.85,1.) : vec3(1.,.10,.45)) * smoothstep(.016, .006, abs(vU.y - 1.19)) * 2.6; }
          if (k == 0. && vT.w > .5) c += vec3(.18,.42,.55) * max(dot(N, normalize(vec3(0.,-.5,0.) + V * .2 + N * .6)), 0.) * .22; }
        gl_FragColor = vec4(fogIt(c, vP), 1.); }`
    });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
    this.list = Array.from({ length: n }, () => ({}));
    this.crossers = [];
    this.actors = [];
    this.onYelp = () => {};
    this.onHit = null;
    this.rad = 105;
    this.hush = 1.5;
    this.near = [];
  }
  place(p, x, z, first) {
    const L = this.near.length ? this.near : blocks,
      b = R.pick(L),
      side = R.pick(['n', 's', 'e', 'w']);
    p.b = b;
    p.side = side;
    p.dir = R.chance(0.5) ? 1 : -1;
    p.o = R();
    const S = this.span(p);
    p.t = R.range(S[0], S[1]);
    p.wait = 0;
    p.cross = null;
    p.speed = R.range(1.05, 1.75);
    p.ph = R() * 6;
    p.walk = 1;
    p.dx = p.dz = p.vx = p.vz = 0;
    p.h = R.range(0.92, 1.07);
    p.umb = R.chance(0.84) ? 1 : 0;
    p.coat = R.pick(COATS);
    p.u = R.pick(UMB);
    p.seed = R();
    p.slow = R.range(0.5, 1.15);
    p.fall = null;
    p.idle = R.chance(0.13) ? 1e9 : 0;
    this.locate(p);
    p.cheer = 0;
    if (this.track) {
      const M = this.track.main,
        q = M.locate(p.x, p.z),
        D = Math.hypot(M.x[q.i] - p.x, M.z[q.i] - p.z);
      if (this.clash(p.x, p.z)) {
        p.ok = false;
        p.x = 9999;
        return;
      }
      if (D < 15 && R.chance(0.72)) {
        p.cheer = 1;
        p.idle = 1e9;
        p.look = Math.atan2(M.x[q.i] - p.x, M.z[q.i] - p.z);
      }
    }
    const d = Math.hypot(p.x - x, p.z - z);
    p.ok = d < this.rad && (first || d > 42);
    p.yaw = p.cheer ? p.look : p.idle ? R() * 6.28 : p.head;
  }
  clash(x, z) {
    const T = this.track;
    for (const r of [T.main, ...T.cuts.map(c => c.r)]) {
      const B = r.box;
      if (x < B[0] || x > B[1] || z < B[2] || z > B[3]) continue;
      const q = r.locate(x, z);
      if (Math.abs(q.d) < r.w[q.i] + 0.9 && Math.hypot(r.x[q.i] - x, r.z[q.i] - z) < r.w[q.i] + 3) return true;
    }
    return false;
  }
  // tratto percorribile su un lato e quota laterale
  span(p) {
    const o = p.b.outer,
      w = p.b.sw[p.side],
      off = (p.off = 1.3 + p.o * Math.max(0.2, w - 1.9));
    return p.side === 'n' || p.side === 's' ? [o.x0 + off, o.x1 - off] : [o.z0 + off, o.z1 - off];
  }
  locate(p) {
    const o = p.b.outer;
    if (p.side === 'n') {
      p.x = p.t;
      p.z = o.z0 + p.off;
    } else if (p.side === 's') {
      p.x = p.t;
      p.z = o.z1 - p.off;
    } else if (p.side === 'w') {
      p.x = o.x0 + p.off;
      p.z = p.t;
    } else {
      p.x = o.x1 - p.off;
      p.z = p.t;
    }
    p.head = p.side === 'n' || p.side === 's' ? (p.dir > 0 ? Math.PI / 2 : -Math.PI / 2) : p.dir > 0 ? 0 : Math.PI;
  }
  corner(p) {
    // fine del lato: gira l'angolo oppure attraversa
    const horiz = p.side === 'n' || p.side === 's',
      ni = p.b.i + (horiz ? p.dir : 0),
      nj = p.b.j + (horiz ? 0 : p.dir),
      ok = ni >= 0 && nj >= 0 && ni < N - 1 && nj < N - 1;
    if (ok && !this.track && R.chance(0.6)) {
      const nb = blocks[ni * (N - 1) + nj];
      p.cross = {
        nb,
        n: horiz
          ? node(p.b.i + (p.dir > 0 ? 1 : 0), p.b.j + (p.side === 's' ? 1 : 0))
          : node(p.b.i + (p.side === 'e' ? 1 : 0), p.b.j + (p.dir > 0 ? 1 : 0)),
        axis: horiz ? 0 : 1,
        on: false
      };
      const o = p.b.outer;
      p.t = horiz ? (p.dir > 0 ? o.x1 - 0.7 : o.x0 + 0.7) : p.dir > 0 ? o.z1 - 0.7 : o.z0 + 0.7;
      return;
    }
    const from = p.side,
      at = horiz ? (p.dir > 0 ? 'e' : 'w') : p.dir > 0 ? 's' : 'n';
    p.side = at;
    const S = this.span(p);
    p.dir = from === 'n' || from === 'w' ? 1 : -1;
    p.t = p.dir > 0 ? S[0] : S[1];
  }
  // investito: vola, rotola, resta a terra un attimo, poi si rialza senza ombrello e se ne va
  knock(p, v, l) {
    const k = Math.hypot(v.vel.x, v.vel.z),
      s = Math.sin(v.yaw),
      c = Math.cos(v.yaw),
      sd = l >= 0 ? 1 : -1,
      u = 0.35 + 0.3 * R();
    p.fall = {
      t: 0,
      vx: v.vel.x * u + c * sd * (1.5 + k * 0.08),
      vz: v.vel.z * u - s * sd * (1.5 + k * 0.08),
      vy: Math.min(6.5, 1.8 + k * 0.13),
      y: 0.1,
      a: 0.01,
      w: 3 + k * 0.22,
      down: 0,
      lie: R.range(2.6, 4)
    };
    p.umb = 0;
    p.yaw = v.yaw + (R() < 0.5 ? Math.PI : 0);
    p.vx = p.vz = 0;
    this.onHit?.(p, k);
  }
  tumble(p, dt) {
    const f = p.fall;
    f.t += dt;
    const ox = p.x + p.dx,
      oz = p.z + p.dz;
    let nx = ox + f.vx * dt,
      nz = oz + f.vz * dt;
    for (const b of collidersNear(nx, nz))
      if (nx > b.x0 - 0.3 && nx < b.x1 + 0.3 && nz > b.z0 - 0.3 && nz < b.z1 + 0.3) {
        nx = ox;
        nz = oz;
        f.vx *= -0.2;
        f.vz *= -0.2;
        break;
      }
    p.dx = nx - p.x;
    p.dz = nz - p.z;
    if (f.y > 0 || f.vy > 0) {
      f.vy -= 12 * dt;
      f.y = Math.max(0, f.y + f.vy * dt);
      f.a += f.w * dt;
      if (f.y === 0 && f.vy < 0) {
        f.vy = f.vy < -4 ? -f.vy * 0.25 : 0;
        f.vx *= 0.6;
        f.vz *= 0.6;
        f.w *= 0.6;
      }
    } else {
      const g = Math.exp(-5 * dt);
      f.vx *= g;
      f.vz *= g;
      f.down += dt;
      const lie = Math.round((f.a - 1.571) / 6.283) * 6.283 + 1.571;
      if (f.down < f.lie) f.a += (lie - f.a) * Math.min(1, dt * 9);
      else {
        const u = Math.min(1, (f.down - f.lie) / 0.9);
        f.a = 1.571 * (1 - u * u * (3 - 2 * u));
        if (f.down > f.lie + 1.9) p.fall = null;
      }
    }
  }
  update(dt, time, player, cam) {
    const px = player.pos.x,
      pz = player.pos.z;
    this.near = blocks.filter(b => {
      const dx = Math.max(b.outer.x0 - px, 0, px - b.outer.x1),
        dz = Math.max(b.outer.z0 - pz, 0, pz - b.outer.z1);
      return dx * dx + dz * dz < 80 * 80;
    });
    this.crossers.length = 0;
    let j = 0;
    const e = cam.matrixWorld.elements,
      fx = -e[8],
      fz = -e[10],
      cx = cam.position.x,
      cz = cam.position.z;
    const vp = Math.hypot(player.vel.x, player.vel.z),
      { iA, iB, iC, iD } = this.a;
    for (let i = 0; i < this.n; i++) {
      const p = this.list[i];
      if (!p.b) this.place(p, px, pz, true);
      if (Math.hypot(p.x - px, p.z - pz) > this.rad + 12 || !p.ok) this.place(p, px, pz, false);
      if (!p.ok) continue;
      let mv = 0;
      if (p.fall) this.tumble(p, dt);
      else {
        if (p.cross) {
          const st = signalState(p.cross.axis, p.cross.n.phase, time),
            t = (time + p.cross.n.phase * SIGNAL_CYCLE + (p.cross.axis ? SIGNAL_CYCLE / 2 : 0)) % SIGNAL_CYCLE;
          if (!p.cross.on && st === 0 && t < SIGNAL_CYCLE * WALK - 4.5) p.cross.on = true;
          if (p.cross.on) {
            mv = p.speed * (t > SIGNAL_CYCLE * WALK - 2.5 ? 1.9 : 1.15);
            p.t += p.dir * mv * dt;
            this.crossers.push(p);
            const o = p.cross.nb.outer,
              h = p.cross.axis === 0,
              edge = h ? (p.dir > 0 ? o.x0 + 1 : o.x1 - 1) : p.dir > 0 ? o.z0 + 1 : o.z1 - 1;
            if ((p.t - edge) * p.dir > 0) {
              p.b = p.cross.nb;
              p.cross = null;
              const S = this.span(p);
              if (R.chance(0.35)) {
                p.t = p.dir > 0 ? S[0] : S[1];
              }
            }
          }
        } else if (!p.idle) {
          mv = p.speed;
          p.t += p.dir * mv * dt;
          const S = this.span(p);
          if (p.dir > 0 ? p.t > S[1] : p.t < S[0]) this.corner(p);
        }
        if (p.cross) {
          const o = p.b.outer,
            w = p.off;
          if (p.side === 'n') {
            p.x = p.t;
            p.z = o.z0 + w;
          } else if (p.side === 's') {
            p.x = p.t;
            p.z = o.z1 - w;
          } else if (p.side === 'w') {
            p.x = o.x0 + w;
            p.z = p.t;
          } else {
            p.x = o.x1 - w;
            p.z = p.t;
          }
        } else this.locate(p);
        if (this.track && !p.cheer && (p.chk = (p.chk || R()) - dt) < 0) {
          p.chk = 0.6;
          if (this.clash(p.x, p.z)) {
            p.ok = false;
            continue;
          }
        }
        // scansarsi dall'auto
        const ex = p.x + p.dx - px,
          ez = p.z + p.dz - pz,
          d = Math.hypot(ex, ez);
        if (d < 5.5 && vp > 2) {
          const s = Math.sin(player.yaw),
            c = Math.cos(player.yaw),
            l = ex * c - ez * s,
            sg = l >= 0 ? 1 : -1,
            f = (1 - d / 5.5) * 26 * clamp(1.5 - vp / 20, 0.12, 1) * p.slow;
          if (
            this.onHit &&
            player.S &&
            vp > 3.6 &&
            player.y < 1.2 &&
            Math.abs(l) < player.S.hw + 0.24 &&
            Math.abs(ex * s + ez * c) < player.S.hl + 0.25
          )
            this.knock(p, player, l);
          p.vx += c * sg * f * dt * 3;
          p.vz -= s * sg * f * dt * 3;
          mv = Math.max(mv, 3.4);
          if (d < 3.4 && !(p.yelp > time)) {
            p.yelp = time + 4;
            this.onYelp(p);
          }
        }
        if (d < 1.9 && !p.fall) {
          const q = (1.9 - d) / (d || 1);
          p.dx += ex * q;
          p.dz += ez * q;
        }
        const f = Math.exp(-4 * dt);
        p.vx *= f;
        p.vz *= f;
        p.dx = (p.dx + p.vx * dt) * Math.exp(-0.5 * dt);
        p.dz = (p.dz + p.vz * dt) * Math.exp(-0.5 * dt);
        p.dx = clamp(p.dx, -4, 4);
        p.dz = clamp(p.dz, -4, 4);
        const sp = Math.hypot(p.vx, p.vz);
        if (sp > 1) mv = Math.max(mv, sp);
        p.walk += ((mv > 0.1 ? Math.min(1.25, 0.55 + mv * 0.3) : 0) - p.walk) * Math.min(1, dt * 8);
        p.ph += dt * (0.5 + mv * 4.0) * (mv > 0.05 ? 1 : 0);
        if (!p.idle) {
          const h = Math.atan2(Math.sin(p.head - p.yaw), Math.cos(p.head - p.yaw));
          p.yaw += h * Math.min(1, dt * 7);
        }
      }
      const road =
        p.cross &&
        p.cross.on &&
        (() => {
          const o = p.b.outer;
          return p.x > o.x1 || p.x < o.x0 || p.z > o.z1 || p.z < o.z0;
        })();
      p.y = (p.y ?? 0.15) + ((road ? 0 : 0.15) - (p.y ?? 0.15)) * Math.min(1, dt * 14);
      const hop = p.cheer ? Math.max(0, Math.sin(time * (5.5 + p.seed * 2) + p.ph * 9)) * 0.2 : 0;
      if ((p.x + p.dx - cx) * fx + (p.z + p.dz - cz) * fz < -4 || Math.abs(p.x + p.dx - cx) + Math.abs(p.z + p.dz - cz) < this.hush) continue;
      const q = j++,
        F = p.fall,
        a = F ? Math.max(0.001, F.a % 6.283) : 0;
      iA.setXYZW(q, p.x + p.dx, p.y + hop + (F ? F.y - 0.7 * Math.abs(Math.sin(a)) : 0), p.z + p.dz, p.yaw);
      iB.setXYZW(
        q,
        p.ph,
        F ? 0 : p.cheer ? -1 : p.idle && p.walk < 0.05 && p.seed % 0.4 < 0.2 ? -0.2 : p.walk,
        F ? -a : p.cheer && p.seed < 0.5 ? 0 : p.umb,
        p.seed
      );
      iC.setXYZW(q, p.coat[0], p.coat[1], p.coat[2], p.h);
      iD.setXYZW(q, p.u[0][0], p.u[0][1], p.u[0][2], p.u[1]);
    }
    for (const p of this.actors) {
      if (Math.hypot(p.x - cx, p.z - cz) > 140 || j >= this.n + 8) continue;
      const q = j++;
      iA.setXYZW(q, p.x, p.y ?? 0.15, p.z, p.yaw);
      iB.setXYZW(q, p.ph || 0, p.walk || 0, p.umb || 0, p.seed ?? 0.5);
      iC.setXYZW(q, p.coat[0], p.coat[1], p.coat[2], p.h || 1);
      iD.setXYZW(q, 0.75, 0.85, 0.9, 0.12);
    }
    for (const k of ['iA', 'iB', 'iC', 'iD']) this.a[k].needsUpdate = true;
    this.mesh.geometry.instanceCount = j;
  }
  dispose(scene) {
    scene.remove(this.mesh);
    this.mesh.geometry.dispose();
  }
}
