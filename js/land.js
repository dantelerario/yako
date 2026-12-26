// Il mondo fuori città, disegnato a piastrelle: terreno, strade bagnate, boschi, ponti, acqua, luoghi da riconoscere da lontano.

import * as THREE from 'three';
import { rng, clamp, lerp, hex, DISTRICTS } from './config.js';
import { mat, propMaterial, U } from './shaders.js';
import { Bag, letGo } from './bag.js';
import { MIR } from './ground.js';
import { Grass } from './grass.js';
import { buildings, skyline } from './layout.js';
import {
  HALF,
  SEA,
  TILE,
  STEP,
  NT,
  EDGE,
  VOLC,
  FALLS,
  ways,
  loops,
  GATES,
  LINKS,
  terrain,
  surf,
  height as quick,
  tileH,
  tileProps,
  macro,
  paddy,
  landZone,
  nearWays,
  riverX,
  shoreX,
  fbm
} from './world.js';

export const SPAN = 4400; // lato in metri della mappa di luci e quote
const sm = t => {
    t = clamp(t, 0, 1);
    return t * t * (3 - 2 * t);
  },
  bump = (x, z, a, b, r) => Math.exp(-((x - a) ** 2 + (z - b) ** 2) / (r * r));
const near = (x, z, m) => {
  let k = 1e9;
  nearWays(x, z, (r, i, f, d) => {
    k = Math.min(k, Math.abs(d) - r.w[i]);
  });
  return k < m;
};

// ---------------------------------------------------------------- arredi lungo le strade: servono sia ai modelli sia alla mappa delle luci
const things = new Map(),
  lights = [];
const put = (t, x, z, o = {}) => {
  const k = Math.floor(x / TILE) * 1000 + Math.floor(z / TILE);
  let a = things.get(k);
  if (!a) things.set(k, (a = []));
  a.push({ t, x, z, y: o.y ?? terrain(x, z), ...o });
};
const lamp = (x, z, r, c, k) => {
  const q = typeof c === 'number' ? hex(c) : c;
  lights.push(x, z, r, q[0] * k, q[1] * k, q[2] * k);
};
function furnish() {
  for (const r of ways) {
    const L = r.kind,
      R = rng(r.n * 31 + r.id.length),
      side = (q, d) => [r.x[q] + r.tz[q] * d, r.z[q] - r.tx[q] * d],
      yaw = q => Math.atan2(r.tx[q], r.tz[q]),
      free = (x, z) => {
        let ok = true;
        nearWays(x, z, (o, i, f, d) => {
          if (Math.abs(d) < o.w[i] + 0.6) ok = false;
        });
        return ok;
      };
    for (let q = 2; q < r.n - 2; q++) {
      const z = landZone(r.x[q], r.z[q]),
        D = DISTRICTS[z],
        y = r.y[q],
        c = Math.max(Math.abs(r.x[q]), Math.abs(r.z[q]));
      if (c < 655) continue;
      if (q % 8 === 0 && L !== 'sterrato')
        for (const s of [-1, 1]) {
          const p = side(q, s * (r.w[q] + 0.75)),
            C = D.pal[s > 0 ? 0 : 1];
          if (free(...p)) {
            put('paletto', p[0], p[1], { y, c: C });
            lamp(...side(q, s * (r.w[q] - 0.4)), 8.5, C, 0.62);
          }
        }
      if (L === 'sterrato' && q % 12 === 0) {
        const s = q % 24 ? 1 : -1,
          p = side(q, s * (r.w[q] + 0.6));
        if (free(...p)) {
          put('fiaccola', p[0], p[1], { y });
          lamp(p[0], p[1], 9, [1, 0.42, 0.12], 0.6);
        }
      }
      if (r.br[q]) {
        if (q % 6 === 0) for (const s of [-1, 1]) lamp(...side(q, s * r.w[q]), 9, D.pal[2], 0.4);
        continue;
      }
      if ((L === 'anello' || L === 'raccordo') && q % 22 === 11) {
        const s = Math.floor(q / 22) % 2 ? 1 : -1,
          p = side(q, s * (r.w[q] + 1.5));
        if (free(...p)) {
          put('lampione', p[0], p[1], { y, a: yaw(q) + (s > 0 ? Math.PI : 0), c: D.lamp });
          lamp(...side(q, s * (r.w[q] - 2)), 17, D.lamp, 0.62);
        }
      }
      if (L === 'pista' && q % 40 === 20) {
        const s = Math.floor(q / 40) % 2 ? 1 : -1,
          p = side(q, s * (r.w[q] + 1.7));
        if (free(...p)) {
          put('lanterna', p[0], p[1], { y, c: D.lamp, z });
          lamp(...side(q, s * (r.w[q] - 1)), 15, D.lamp, 0.6);
        }
      }
      if ((L === 'pista' || L === 'anello') && q % 190 === 95 && Math.abs(r.k[q]) < 0.012) {
        put('torii', r.x[q], r.z[q], { y, a: yaw(q), w: r.w[q], c: D.pal[Math.floor(q / 190) % 3] });
        for (const s of [-1, 1]) lamp(...side(q, s * r.w[q]), 16, D.pal[Math.floor(q / 190) % 3], 0.75);
      }
      if (L !== 'sterrato' && q % 130 === 60 && R() < 0.8) {
        const s = R() < 0.5 ? 1 : -1,
          p = side(q, s * (r.w[q] + 2.7));
        if (free(...p) && !r.br[q]) {
          put('distributori', p[0], p[1], { y, a: yaw(q) + (s > 0 ? -Math.PI / 2 : Math.PI / 2), c: D.pal[R.int(0, 3)], n: R.int(2, 4) });
          lamp(...side(q, s * (r.w[q] + 0.6)), 12, [0.75, 0.92, 1], 0.75);
        }
      }
      if ((L === 'anello' || L === 'pista') && q % 260 === 200) {
        const s = R() < 0.5 ? 1 : -1,
          p = side(q, s * (r.w[q] + 9));
        if (!near(p[0], p[1], 4)) {
          put('cartello', p[0], p[1], { a: yaw(q) + (s > 0 ? -1.2 : 1.2) + Math.PI, c: D.pal[R.int(0, 4)], c2: D.pal[R.int(0, 4)] });
          lamp(...side(q, s * (r.w[q] + 5)), 24, D.pal[0], 0.55);
        }
      }
    }
  }
  // ---- luoghi
  const P = (t, x, z, o = {}, l) => {
      put(t, x, z, o);
      if (l) for (const [dx, dz, r, c, k] of l) lamp(x + dx, z + dz, r, c, k);
    },
    by = (id, f, d) => {
      const r = loops[id],
        q = r.at(Math.round(f * r.n));
      return [r.x[q] + r.tz[q] * d, r.z[q] - r.tx[q] * d];
    };
  P('pagoda', ...by('tengu', 0.61, -34), {}, [[0, 0, 42, 0xffa050, 0.9]]);
  P('pagoda', ...by('tengu', 0.02, 40), { s: 0.7 }, [[0, 0, 30, 0xffa050, 0.8]]);
  P('albergo', ...by('yuki', 0.03, 46), {}, [[0, 0, 60, 0xffb060, 0.9]]);
  P('ghiaccio', ...by('yuki', 0.5, -36), {}, [[0, 0, 46, 0x7fe0ff, 1]]);
  P('faro', 1668, 205, {}, [[0, 0, 34, 0xffe0a0, 0.8]]);
  for (const [x, z] of [
    [1290, -420],
    [1420, -430],
    [1360, -260],
    [1480, -120],
    [1430, 330],
    [1500, 700]
  ])
    P('eolica', x, z);
  P('porto', ...by('shio', 0.62, 60), {}, [[0, 0, 60, 0xffa52a, 0.8]]);
  P('kakashi', ...by('tanada', 0.33, 70), {}, [[0, 0, 60, 0xff5a2a, 0.7]]);
  for (const f of [0.04, 0.16, 0.5, 0.76]) P('fattoria', ...by('tanada', f, f === 0.5 ? 30 : -30), {}, [[0, 0, 26, 0xffb060, 0.9]]);
  P('onsen', ...by('jigoku', 0.03, 38), {}, [[0, 0, 46, 0xff7a30, 1]]);
  P('geotermica', ...by('jigoku', 0.36, 55), {}, [[0, 0, 60, 0xffa040, 0.9]]);
  P('diga', riverX(610), 610, { y: SEA }, [[0, -20, 70, 0xbfe0ff, 0.8]]);
  P('drago', riverX(-300), -300, { y: SEA + 40 }, [[0, 0, 90, 0x19e3ff, 0.8]]);
  P('stazione', ...by('ryu', 0.02, -32), {}, [[0, 0, 34, 0xb35cff, 0.8]]);
  for (let k = 0; k < 40; k++) {
    const a = k * 2.4,
      r = 30 + k * 7;
    lamp(VOLC.x + Math.cos(a) * r * 0.4, VOLC.z + Math.sin(a) * r * 0.4, 60, [1, 0.24, 0.04], 0.35);
  }
  for (const [a, l] of LAVA)
    for (let d = 60; d < l; d += 14) {
      const [x, z] = lavaAt(a, d);
      lamp(x, z, 22, [1, 0.26, 0.05], 0.8);
    }
}
// colate: direzione e lunghezza
const LAVA = [
  [0.35, 340],
  [1.35, 240],
  [2.3, 300],
  [3.45, 230],
  [4.4, 330],
  [5.35, 260]
];
const lavaAt = (a, d) => {
  const w = a + 0.22 * Math.sin(d / 47 + a * 3) + 0.1 * Math.sin(d / 19);
  return [VOLC.x + Math.cos(w) * d, VOLC.z + Math.sin(w) * d];
};
function lava(x, z) {
  const d = Math.hypot(x - VOLC.x, z - VOLC.z);
  if (d > 360) return 0;
  let m = 1 - sm((d - 34) / 16);
  for (const [a, l] of LAVA) {
    if (d > l || d < 40) continue;
    const [lx, lz] = lavaAt(a, d);
    m = Math.max(m, (1 - sm((Math.hypot(x - lx, z - lz) - 5 + d * 0.006) / 7)) * sm((l - d) / 60));
  }
  return m;
}

// ---------------------------------------------------------------- materiali
const RIP = `vec2 rip2(vec2 p, float sp){ vec2 c = floor(p); float h = h21(c), k = uTime * sp + h * 7., ph = fract(k);
vec2 d = fract(p) - .5 - (h22(c + floor(k)) - .5) * .5; float r = length(d) + 1e-4, w = r - ph * .42;
return d / r * sin(w * 70.) * exp(-abs(w) * 24.) * (1. - ph) * step(r, .5); }`;
// quali piastrelle sono già in scena: lì il profilo lontano e le strade lontane non si disegnano
const MT = 64,
  TILES = `uniform sampler2D uTiles; float shown(vec2 p){ return texelFetch(uTiles, ivec2(floor(p / ${TILE}.)) + ${MT / 2}, 0).r; }`;
const SEEN = 'if (min(min(shown(vP.xz + 4.), shown(vP.xz - 4.)), min(shown(vP.xz + vec2(4.,-4.)), shown(vP.xz + vec2(-4.,4.)))) > .5) discard;';
function terrainMaterial(far) {
  return mat({
    uniforms: {},
    vert: `attribute vec4 aC; attribute vec2 aE; varying vec3 vP, vN; varying vec4 vC; varying vec2 vE; void main(){ vP = position; vN = normal;
    vC = aC; vE = aE; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`,
    frag: `varying vec3 vP, vN; varying vec4 vC; varying vec2 vE; ${far ? TILES : ''} ${RIP}
      void main(){ vec3 e = cameraPosition - vP; float dist = length(e);
      ${far ? SEEN : ''} vec3 V = e / dist, N = normalize(vN);
        vec4 n1 = texture2D(uNoise, vP.xz * .043), n2 = texture2D(uNoise, vP.xz * .31), n3 = texture2D(uNoise, vP.xz * 1.3);
        float nr = smoothstep(120., 14., dist);
        vec3 al = pow(vC.rgb, vec3(2.2)); float ptc = smoothstep(.40, .62, n1.g * .65 + n2.b * .4), snow = smoothstep(.45, .62, min(al.r, al.b));
        vec4 n4 = texture2D(uNoise, vP.xz * .0091 + .3);
        al = mix(al * mix(.40, 1.30, n4.g) * (.55 + .75 * n2.r), al * vec3(1.25,.92,.70) * (.5 + .5 * n2.g), ptc * .75 * (1. - snow));
        al *= mix(1., .45 + 1.15 * smoothstep(.25, .75, n3.b * .6 + n3.r * .5), nr);
        al = mix(al, al * vec3(1.5,1.35,.75) + vec3(.012,.012,.0), smoothstep(.60, .74, n4.r) * .6 * (1. - snow));
        vec3 B = normalize(N + vec3(n2.r - .5, 0., n2.b - .5) * .55 + vec3(n3.g - .5, 0., n3.r - .5) * .5 * nr);
        float steep = smoothstep(.80, .55, N.y); if (steep > .01) { vec2 sq = vec2(vP.x * .8 + vP.z * .6, vP.y);
        float s1 = texture2D(uNoise, sq * vec2(.012, .11)).g, s2 = texture2D(uNoise, sq * vec2(.05, .37)).r, ck = texture2D(uNoise, sq * vec2(.16,
        .03)).b; float st = (.45 + 1.1 * smoothstep(.3,.7,s1)) * (.65 + .7 * s2) * mix(1., .45, smoothstep(.62,.74,ck));
        al = mix(al, al * st * 1.15, steep); B = normalize(B + vec3((s2 - .5) * 1.1, (s1 - .5) * .9, (ck - .5) * 1.1) * steep); }
        float pad = smoothstep(.45, .8, vC.a); vec3 col = al * lightAt(vP, B) * 1.6;
        col += envAt(vP, reflect(-V, B)) * (.03 + .35 * pow(1. - max(dot(V, B), 0.), 4.)) * (.25 + .5 * n1.a); {
        float pw = smoothstep(.62, .70, n1.a * .6 + n2.g * .45) * smoothstep(.93, .985, N.y) * smoothstep(200., 60., dist) * (1. - snow);
        if (pw > .01) { vec3 W = normalize(vec3((n3.r - .5) * .06, 1., (n3.g - .5) * .06)); float fr = .05 + .95 * pow(1. - max(dot(V, W), 0.), 4.);
        col = mix(col, col * .35 + (envAt(vP, reflect(-V, W)) + skyTone(.5) * 1.4 + uAmb * .35) * fr, pw); } }
        if (pad > .01) { // risaie allagate: specchio scuro con file di piantine
          vec2 rp = (rip2(vP.xz * 1.6, 1.1) + rip2(vP.xz * 2.6 + 4., 1.4)) * smoothstep(50., 8., dist);
          vec3 W = normalize(vec3(rp.x * .25 + (n2.r - .5) * .03, 1., rp.y * .25 + (n2.g - .5) * .03));
          float fr = .08 + .92 * pow(1. - max(dot(V, W), 0.), 3.);
          vec3 w = vec3(.010,.016,.022) + (envAt(vP, reflect(-V, W)) * .8 + skyTone(.4) * 1.1 + uAmb * .20) * fr;
          vec2 q = abs(fract(vP.xz * vec2(.9, .45)) - .5); float pl = smoothstep(.16, .08, length(q)) * smoothstep(90., 20., dist);
          w = mix(w, vec3(.05,.12,.04) * (lightAt(vP, vec3(0.,1.,0.)) * 2. + .05), pl * .8); col = mix(col, w, pad); }
        float lv = vE.x + (n2.g - .5) * .5 * step(.04, vE.x); if (lv > .3) {
        float cr = smoothstep(.34, .8, lv), f = texture2D(uNoise, vP.xz * .11 + vec2(uTime * .012, -uTime * .02)).g;
        col = mix(col, mix(vec3(.9,.05,.005), vec3(4.6,1.25,.16), smoothstep(.38,.72,f + cr * .22)) * (.4 + 1.3 * cr), smoothstep(.3,.42,lv)); }
        gl_FragColor = vec4(fogIt(col, vP), 1.); }`
  });
}
function roadMaterial(far) {
  return mat({
    uniforms: MIR,
    vert: `attribute vec4 aInf; uniform mat4 uReflM; varying vec3 vP, vN; varying vec4 vI, vR; void main(){ vP = position; vN = normal; vI = aInf;
    vR = uReflM * vec4(position, 1.); gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`,
    frag: `uniform sampler2D uRefl; uniform int uTaps; uniform vec4 uPlane; varying vec3 vP, vN; varying vec4 vI, vR; ${far ? TILES : ''} ${RIP}
      float line(float x, float c, float w, float aa){ return smoothstep(w * .5 + aa, w * .5 - aa, abs(x - c)); }
      void main(){ ${far ? 'if (shown(vP.xz) > .5) discard;' : ''}
      float u = vI.x, v = vI.y, hw = vI.z, kind = vI.w, au = abs(u), dist = length(vP - cameraPosition), aa = max(fwidth(u), .004);
      vec3 V = (cameraPosition - vP) / dist;
        vec4 n1 = texture2D(uNoise, vP.xz * .23), n2 = texture2D(uNoise, vP.xz * .019), n3 = texture2D(uNoise, vP.xz * .9);
        float pud = smoothstep(.50,.60, n2.g * .72 + n1.a * .2 + n1.g * .12), mark = 0.; vec3 al;
        if (kind > 2.5) { al = vec3(.075,.058,.040) * (.5 + .9 * n3.r + .4 * n1.b); float rut = exp(-14. * (au - 1.1) * (au - 1.1));
        pud = max(pud * .6, rut * .55 * smoothstep(.4,.6,n1.g)); al *= 1. - .4 * rut; }
        else { al = vec3(.020,.021,.024) * (.65 + .7 * n3.r + .3 * n1.b);
        mark = max(line(u, 0., .15, aa) * (kind > .5 && kind < 1.5 ? 1. : step(fract(v / 9.), .5)), line(au, hw - .45, .15, aa));
        mark *= .5 + .5 * smoothstep(.3,.62, n1.b + n3.r * .18);
        al = mix(al, kind > .5 && kind < 1.5 && au < 1. ? vec3(.50,.36,.08) : vec3(.42,.43,.42), mark); if (kind > 1.5) {
        float s = smoothstep(.42,.66, n1.g * .7 + n2.b * .5 + smoothstep(.55,1.,au / hw) * .35 - .3 * exp(-6. * (au - 1.7) * (au - 1.7)));
        al = mix(al, vec3(.40,.44,.52) * (.7 + .5 * n3.r), s); pud *= 1. - s; mark *= 1. - s; } }
        float sh = smoothstep(hw + .05, hw + .5, au);
        al = mix(al, (kind > 1.5 && kind < 2.5 ? vec3(.30,.34,.42) : vec3(.05,.046,.04)) * (.5 + n3.r), sh); pud *= 1. - .7 * sh;
        float near = smoothstep(46., 6., dist); vec2 mic = (n3.rg - .5) * .10, rip = vec2(0.);
        if (near > .01) rip = (rip2(vP.xz * 1.9, 1.1) + rip2(vP.xz * 2.7 + 5.3, 1.4)) * near;
        vec2 wav = (texture2D(uNoise, vP.xz * .16 + uTime * .013).gb + texture2D(uNoise, vP.xz * .13 - uTime * .011).bg - 1.) * .05, dn = mix(mic
        * near + wav, wav * .5 + rip * .28, pud); vec3 N = normalize(vN + vec3(dn.x, 0., dn.y));
        vec3 col = al * lightAt(vP, N) * 1.6; float dev = abs(dot(vP, uPlane.xyz) + uPlane.w), ok = exp(-dev * dev * .9), fr = .05 + .95
        * pow(1. - max(dot(V, N), 0.), 3.6), k = mix(.17, .90, fr) * mix(.55, 1.12, pud) * (1. - .35 * mark) * (kind > 2.5 ? .6 : 1.) * (1. - .7
        * sh);
        vec3 r = envAt(vP, reflect(-V, N)) * .55 + uAmb * .10; if (ok > .02) { vec2 uv = vR.xy / vR.w + dn * vec2(.55, .9) / (1. + dist * .035);
        float rough = mix(.62, .06, pud), j = (h21(gl_FragCoord.xy) - .5) * .8, tw = 0.; vec3 m = vec3(0.); for (int i = 0; i < 7; i++) {
        if (i >= uTaps) break; float t = (float(i) + .5 + j) / float(uTaps) - .5, w = 1. - abs(t) * 1.3;
        m += min(textureLod(uRefl, clamp(uv + vec2(t * rough * .012, t * rough * .30), .002, .998), rough * 3.6).rgb, 9.) * w; tw += w; }
        r = mix(r, m / tw, ok); }
        col += r * k; vec3 at = min(al, vec3(.07));
        col += (at * 1.6 + .012) * neonAt(vP, 1.) * uTop * 1.5 + at * uTop * (vec3(.10,.12,.16) + uAmb * .8);
        if (kind > 1.5 && kind < 2.5) col *= 1. - .30 * uTop; gl_FragColor = vec4(fogIt(col, vP), 1.); }`
  });
}
function waterMaterial() {
  return mat({
    vert: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
    frag: `varying vec3 vP; void main(){ vec3 e = cameraPosition - vP; float d = length(e); vec3 V = e / d;
    vec2 a = texture2D(uNoise, vP.xz * .021 + uTime * .006).gb, b = texture2D(uNoise, vP.xz * .067 - uTime * .011).rg, c = texture2D(uNoise, vP.xz
    * .23 + uTime * .03).bg; vec2 n = (a - .5) * .5 + (b - .5) * .35 + (c - .5) * .25 * smoothstep(160., 20., d);
    vec3 N = normalize(vec3(n.x, 1., n.y)); float fr = .04 + .96 * pow(1. - max(dot(V, N), 0.), 4.); vec3 R = reflect(-V, N);
  vec3 col = vec3(.004,.012,.020) + vec3(.01,.03,.045) * (uAmb * 2. + neonAt(vP, 3.)) + (envAt(vP, R) * .9 + skyTone(max(R.y, 0.)) * 2. + uAmb
  * .35) * fr; float cr = smoothstep(.62,.80, a.x * .6 + b.y * .5); col += vec3(.5,.6,.7) * cr * .10 * (uAmb * 2. + .05 + neonAt(vP, 2.));
  gl_FragColor = vec4(fogIt(col, vP), 1.); }`
  });
}

// ---------------------------------------------------------------- colore del terreno in un vertice
const mixc = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)],
  GR = [72, 92, 58],
  WOOD = [66, 74, 46],
  RED = [104, 66, 44],
  ROCK = [104, 106, 116],
  SNOW = [206, 216, 232],
  ASH = [58, 50, 50],
  SAND = [120, 108, 88],
  MUD = [74, 66, 46],
  TERR = [88, 104, 52];
function paint(x, z, y, ny, out, o) {
  const f = fbm(x / 60, z / 60, 3),
    sn = sm((bump(x, z, 1270, -1500, 640) * 1.5 - 0.35 + (y - 90) / 260 + f * 0.25) * 2),
    ash = sm((bump(x, z, VOLC.x, VOLC.z, 520) * 1.5 - 0.35 + f * 0.2) * 2),
    pd = paddy(x, z),
    red = bump(x, z, -500, -1500, 700) * sm(f * 3 + 0.4);
  let c = mixc(GR, WOOD, clamp(0.5 + f, 0, 1));
  c = mixc(c, RED, red * 0.7);
  c = mixc(c, TERR, pd);
  c = mixc(c, ASH, ash);
  c = mixc(c, ROCK, sm((0.86 - ny) / 0.16) * (1 - pd * 0.7));
  if (pd > 0.5) c = mixc(c, MUD, sm((0.93 - ny) / 0.1));
  c = mixc(c, SNOW, sn * sm((ny - 0.55) / 0.2));
  c = mixc(c, SAND, sm((SEA + 5 - y) / 4) * (ny > 0.7 ? 1 : 0.3));
  out[o] = c[0];
  out[o + 1] = c[1];
  out[o + 2] = c[2];
  out[o + 3] = pd > 0.6 && ny > 0.992 && f > -0.32 ? 255 : 0;
}

// ---------------------------------------------------------------- modelli semplici
const cone = (b, x, y, z, r, h, c, e = 0, seg = 6) => b.cyl(x, y, z, r, 0.02, h, c, e, seg, false);
// palco di rami di una conifera: orlo a punte, scuro dentro e chiaro fuori
function bough(b, x, y, z, r, h, c, seg = 10, tw = 0, e = 0) {
  const k = (v, f) => (Math.min(255, ((v >> 16) & 255) * f) << 16) | (Math.min(255, ((v >> 8) & 255) * f) << 8) | Math.min(255, (v & 255) * f),
    C0 = b.col(k(c, 0.5), e),
    C1 = b.col(k(c, 1.35), e),
    C2 = b.col(k(c, 0.8), e),
    f = b.count;
  for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * 6.2832 + tw,
      q = i % 2 ? 0.62 : 1 - 0.13 * ((i * 7) % 3),
      s = Math.sin(a),
      o = Math.cos(a);
    b.v(x + s * r * q, y - (i % 2 ? 0 : r * 0.17), z + o * r * q, s * 0.8, 0.6, o * 0.8, i % 2 ? C2 : C1);
  }
  const t = b.v(x, y + h, z, 0, 1, 0, C0);
  for (let i = 0; i < seg; i++) b.tri(f + i, f + i + 1, t);
}
// chioma fatta di mazzetti di foglie, chiari in cima e scuri sotto
function leaves(b, x, y, z, rx, ry, n, sz, cols, seed, e = 0) {
  let k = seed * 9301 + 1;
  const r = () => {
    k = (k * 16807 + 11) % 2147483647;
    return k / 2147483647;
  };
  for (let i = 0; i < n; i++) {
    const u = r() * 6.2832,
      w = r() * 2 - 1,
      q = Math.sqrt(1 - w * w),
      d = 0.55 + 0.45 * Math.sqrt(r()),
      nx = q * Math.sin(u),
      nz = q * Math.cos(u),
      cx = x + nx * rx * d,
      cy = y + w * ry * d,
      cz = z + nz * rx * d,
      s = sz * (0.7 + r() * 0.7),
      a = r() * 6.2832,
      tl = r() * 1.2 - 0.6,
      c0 = cols[Math.floor(r() * cols.length)],
      f = 0.42 + 0.5 * (w * 0.5 + 0.5) + r() * 0.35,
      c = b.col((Math.min(255, ((c0 >> 16) & 255) * f) << 16) | (Math.min(255, ((c0 >> 8) & 255) * f) << 8) | Math.min(255, (c0 & 255) * f), e);
    let ax = Math.cos(a),
      az = Math.sin(a),
      ay = tl;
    const ux = -az * 0.5 + nx * 0.2,
      uy = 0.85 - Math.abs(w) * 0.5,
      uz = ax * 0.5 + nz * 0.2,
      o = b.count,
      N = [nx * 0.8, w * 0.6 + 0.35, nz * 0.8];
    for (const [p, h] of [
      [-1, 0],
      [0, -0.75],
      [1, 0],
      [0, 0.75]
    ])
      b.v(cx + (ax * p + ux * h) * s, cy + (ay * p * 0.5 + uy * h) * s, cz + (az * p + uz * h) * s, ...N, c);
    b.face(o);
  }
}
const PLANT = {
  cedro(b, p) {
    const s = p.s,
      h = 11 * s + p.q * 5;
    b.cyl(p.x, p.y - 0.6, p.z, 0.34 * s, 0.2 * s, h * 0.42, 0x4a3628, 0, 5, false);
    const c = p.q > 0.4 ? 0x24452e : 0x1c3a30;
    for (let k = 0; k < 6; k++) bough(b, p.x, p.y + h * (0.17 + k * 0.137), p.z, (2.65 - k * 0.4) * s, h * 0.27, c, 10, p.a + k * 1.3);
  },
  abete(b, p) {
    const s = p.s,
      h = 8.5 * s + p.q * 5;
    b.cyl(p.x, p.y - 0.6, p.z, 0.3 * s, 0.2 * s, h * 0.3, 0x3a3030, 0, 5, false);
    for (let k = 0; k < 4; k++) {
      const y = p.y + h * (0.14 + k * 0.2),
        r = (2.5 - k * 0.5) * s,
        a = p.a + k * 1.3;
      bough(b, p.x, y, p.z, r, h * 0.31, 0x35524f, 10, a);
      bough(b, p.x, y + h * 0.03, p.z, r * 0.9, h * 0.285, k % 2 ? 0x9aaac0 : 0xacbacf, 10, a, 0.02);
    }
  },
  acero(b, p) {
    const s = p.s,
      h = 3.2 * s,
      C = [
        [0xd8431c, 0xb5301a, 0xe8662a],
        [0xe2741e, 0xc85418, 0xf09a34],
        [0xb42a26, 0x8a1c20, 0xd0402a],
        [0xd89a24, 0xc07a1c, 0xecb840]
      ][Math.floor(p.a) % 4];
    b.cyl(p.x, p.y - 0.5, p.z, 0.3 * s, 0.17 * s, h + 0.6, 0x3e2e26, 0, 6, false);
    for (let k = 0; k < 4; k++) {
      const a = p.a + k * 1.7,
        d = (1.25 + (k % 2) * 0.5) * s,
        y = p.y + h + (0.5 + ((k * 0.37 + p.q) % 0.9)) * s;
      b.beam([p.x, p.y + h * 0.82, p.z], [p.x + Math.cos(a) * d, y, p.z + Math.sin(a) * d], 0.13 * s, 0x3e2e26);
      leaves(b, p.x + Math.cos(a) * d, y, p.z + Math.sin(a) * d, 1.45 * s, 0.95 * s, 17, 0.52 * s, C, p.a + k, 0.03);
    }
    leaves(b, p.x, p.y + h + 1.7 * s, p.z, 1.9 * s, 1.35 * s, 30, 0.58 * s, C, p.a + 9, 0.04);
  },
  ciliegio(b, p) {
    const s = p.s,
      h = 2.7 * s,
      C = [0xf09ac0, 0xe07aa8, 0xf8b8d4];
    b.cyl(p.x, p.y - 0.5, p.z, 0.3 * s, 0.18 * s, h + 0.6, 0x34262c, 0, 6, false);
    for (let k = 0; k < 4; k++) {
      const a = p.a + k * 1.6,
        X = p.x + Math.cos(a) * 1.5 * s,
        Y = p.y + h + (0.9 + (k % 3) * 0.35) * s,
        Z = p.z + Math.sin(a) * 1.5 * s;
      b.beam([p.x, p.y + h * 0.8, p.z], [X, Y, Z], 0.13 * s, 0x34262c);
      leaves(b, X, Y + 0.2 * s, Z, 1.55 * s, 0.95 * s, 24, 0.5 * s, C, p.a + k, 0.13);
    }
  },
  pino(b, p) {
    const s = p.s,
      h = 5 * s + p.q * 3,
      dx = Math.cos(p.a) * 1.4 * s,
      dz = Math.sin(p.a) * 1.4 * s,
      C = [0x2c5a44, 0x1f4434, 0x3c6a4a];
    b.beam([p.x, p.y - 0.4, p.z], [p.x + dx * 0.5, p.y + h * 0.5, p.z + dz * 0.3], 0.44 * s, 0x4a3a30);
    b.beam([p.x + dx * 0.5, p.y + h * 0.5, p.z + dz * 0.3], [p.x + dx, p.y + h, p.z + dz], 0.3 * s, 0x4a3a30);
    for (let k = 0; k < 4; k++) {
      const X = p.x + dx * (0.6 + k * 0.3) + Math.cos(p.a + k * 2.2) * s * 1.2,
        Y = p.y + h * (0.66 + k * 0.14),
        Z = p.z + dz * (0.6 + k * 0.3) + Math.sin(p.a + k * 2.2) * s * 1.2;
      leaves(b, X, Y, Z, (2.1 - k * 0.3) * s, 0.42 * s, 24, 0.55 * s, C, p.a + k);
    }
  },
  bambu(b, p) {
    for (let k = 0; k < 6; k++) {
      const a = p.a + k * 1.05,
        r = 0.5 + (k % 3) * 0.5,
        h = 7 * p.s + (k % 4);
      b.beam(
        [p.x + Math.cos(a) * r, p.y - 0.3, p.z + Math.sin(a) * r],
        [p.x + Math.cos(a) * r * 2.1, p.y + h, p.z + Math.sin(a) * r * 2.1],
        0.15,
        0x6a9a4a,
        0.03
      );
      leaves(
        b,
        p.x + Math.cos(a) * r * 1.8,
        p.y + h * 0.84,
        p.z + Math.sin(a) * r * 1.8,
        0.95,
        1.7,
        13,
        0.42,
        [0x5a8a3e, 0x3f6e34, 0x7aa04a],
        p.a + k,
        0.01
      );
    }
  },
  secco(b, p) {
    const h = 4 * p.s;
    b.cyl(p.x, p.y - 0.4, p.z, 0.26, 0.1, h, 0x2a2422, 0, 5, false);
    for (let k = 0; k < 3; k++) {
      const a = p.a + k * 2.1;
      b.beam(
        [p.x, p.y + h * (0.45 + k * 0.17), p.z],
        [p.x + Math.cos(a) * 1.4, p.y + h * (0.75 + k * 0.17), p.z + Math.sin(a) * 1.4],
        0.12,
        0x2a2422
      );
    }
  },
  masso(b, p) {
    const s = p.s * 1.5;
    b.ball(p.x, p.y + 0.35 * s, p.z, s * (0.9 + p.q * 0.4), s * 0.8, s * 1.1, 0x6a6c74, 0, 6, 4);
  },
  cespuglio(b, p) {
    leaves(b, p.x, p.y + 0.45, p.z, 1.15 * p.s, 0.75 * p.s, 34, 0.38 * p.s, [0x3a6240, 0x2a4a34, 0x54744a], p.a);
  },
  casa(b, p) {
    house(b, p.x, p.y, p.z, p.a, 7, 5.4, 0x5a4634);
  }
};
function house(b, x, y, z, a, w, d, c, roof = 0x2a2e36, glow = 0xffb860) {
  const s = Math.sin(a),
    k = Math.cos(a),
    P = (u, h, v) => [x + u * k + v * s, y + h, z - u * s + v * k],
    n = (u, v) => [u * k + v * s, 0.7, -u * s + v * k];
  b.setKind();
  b.box(x, y - 1.2, z, w, 4.1, d, c, 0, a);
  const R = b.col(roof),
    W = w / 2 + 0.7,
    D = d / 2 + 0.9;
  b.quad(P(-W, 2.8, D), P(W, 2.8, D), P(W * 0.8, 5.4, 0), P(-W * 0.8, 5.4, 0), n(0, 0.7), R);
  b.quad(P(W, 2.8, -D), P(-W, 2.8, -D), P(-W * 0.8, 5.4, 0), P(W * 0.8, 5.4, 0), n(0, -0.7), R);
  for (const g of [-1, 1]) b.quad(P(g * W, 2.8, -D), P(g * W, 2.8, D), P(g * W * 0.8, 5.4, 0), P(g * W * 0.8, 5.4, 0), n(g * 0.7, 0), R);
  for (const v of [-1, 1])
    for (let u = -w / 2 + 1; u < w / 2; u += 1.7) {
      const q = P(u, 0.5, v * (d / 2 + 0.03));
      b.box(q[0], q[1], q[2], 1.1, 1.5, 0.05, glow, 1.5, a);
    }
}
const THING = {
  paletto(b, p) {
    b.box(p.x, p.y - 0.8, p.z, 0.13, 1.6, 0.13, 0x2c3038);
    b.box(p.x, p.y + 0.8, p.z, 0.17, 0.2, 0.17, p.c, 4.4);
  },
  fiaccola(b, p) {
    b.cyl(p.x, p.y - 0.4, p.z, 0.09, 0.07, 1.7, 0x4a3626, 0, 5, false);
    b.setKind(3, p.x % 1);
    b.ball(p.x, p.y + 1.5, p.z, 0.17, 0.27, 0.17, 0xff8a2a, 7, 5, 4);
    b.setKind();
  },
  lampione(b, p) {
    b.cyl(p.x, p.y - 0.6, p.z, 0.13, 0.09, 8, 0x3a3f48, 0, 6, false);
    const dx = Math.cos(p.a) * 2.2,
      dz = -Math.sin(p.a) * 2.2;
    b.beam([p.x, p.y + 7.3, p.z], [p.x + dx, p.y + 7.6, p.z + dz], 0.12, 0x3a3f48);
    b.box(p.x + dx, p.y + 7.45, p.z + dz, 0.9, 0.1, 0.34, p.c, 7, p.a, 'nsewb');
  },
  lanterna(b, p) {
    b.cyl(p.x, p.y - 0.6, p.z, 0.42, 0.34, 0.95, 0x6a6c70, 0, 6);
    b.cyl(p.x, p.y + 0.3, p.z, 0.2, 0.2, 1, 0x6a6c70, 0, 6, false);
    b.setKind(3, p.z % 1);
    b.box(p.x, p.y + 1.3, p.z, 0.62, 0.62, 0.62, p.c, 4.4);
    b.setKind();
    b.cyl(p.x, p.y + 1.92, p.z, 0.78, 0.1, 0.42, 0x55575c, 0, 6);
  },
  torii(b, p) {
    const k = Math.cos(p.a),
      s = Math.sin(p.a),
      W = p.w + 1.5,
      Q = (u, y) => [p.x + k * u, p.y + y, p.z - s * u];
    for (const g of [-1, 1]) {
      const q = Q(g * W, 0);
      b.cyl(q[0], p.y - 2, q[2], 0.42, 0.34, 9.6, 0x1c1e26, 0, 8, false);
      for (let i = 0; i < 4; i++) b.cyl(q[0], p.y + 0.8 + i * 1.7, q[2], 0.46, 0.46, 0.12, p.c, 4.2, 8, false);
    }
    b.beam(Q(-W - 1, 6.1), Q(W + 1, 6.1), 0.42, 0x1c1e26);
    b.beam(Q(-W - 1.9, 7.75), Q(W + 1.9, 7.75), 0.6, 0x1c1e26);
    b.beam(Q(-W - 1.9, 7.38), Q(W + 1.9, 7.38), 0.13, p.c, 6);
    b.beam(Q(-W - 1, 5.82), Q(W + 1, 5.82), 0.1, p.c, 6);
  },
  distributori(b, p) {
    const k = Math.cos(p.a),
      s = Math.sin(p.a),
      C = [0xe8f4ff, 0xff4a5e, 0x35b0ff, 0xf4e6c0];
    for (let i = 0; i < p.n; i++) {
      const u = (i - (p.n - 1) / 2) * 1.25,
        x = p.x + k * u,
        z = p.z - s * u;
      b.box(x, p.y - 0.3, z, 1.1, 2.2, 0.8, C[i % 4], 0.12, p.a);
      b.box(x + s * 0.42, p.y + 0.75, z + k * 0.42, 0.92, 0.95, 0.04, 0xf0fbff, 3.4, p.a);
      b.box(x + s * 0.42, p.y + 0.25, z + k * 0.42, 0.92, 0.3, 0.04, p.c, 2.6, p.a);
    }
    b.box(p.x, p.y + 2.1, p.z, p.n * 1.25 + 0.6, 0.12, 1.5, 0x2a2e36, 0, p.a);
  },
  cartello(b, p) {
    const k = Math.cos(p.a),
      s = Math.sin(p.a);
    for (const g of [-1, 1])
      b.beam([p.x + k * 3.4 * g, p.y - 2, p.z - s * 3.4 * g], [p.x + k * 3.4 * g, p.y + 4.4, p.z - s * 3.4 * g], 0.24, 0x3a3f48);
    b.box(p.x, p.y + 4, p.z, 10, 4.6, 0.3, 0x0a0c12, 0, p.a);
    const F = (u, y, w, h, c, e) => b.box(p.x + k * u + s * 0.2, p.y + y, p.z - s * u + k * 0.2, w, h, 0.06, c, e, p.a);
    F(0, 4.15, 9.6, 0.12, p.c, 5);
    F(0, 8.35, 9.6, 0.12, p.c, 5);
    b.setKind(5, 0.1);
    F(-3.4, 4.8, 2, 2.9, p.c2, 2.6);
    b.setKind(5, 0.4);
    F(-0.9, 4.8, 2, 2.9, p.c, 2.6);
    b.setKind(5, 0.7);
    F(1.6, 4.8, 2, 2.9, p.c2, 2.6);
    b.setKind(2, 0.3);
    F(3.8, 5.4, 1.1, 1.8, 0xffffff, 2.2);
    b.setKind();
  },
  pagoda(b, p) {
    const S = p.s || 1,
      y = p.y;
    b.box(p.x, y - 3, p.z, 13 * S, 4, 13 * S, 0x5a5c62);
    for (let k = 0; k < 5; k++) {
      const w = (9.4 - k * 1.1) * S,
        h = y + 1 + k * 5.2 * S;
      b.box(p.x, h, p.z, w, 3.2 * S, w, 0x8a2a1c);
      b.box(p.x, h + 0.6 * S, p.z, w + 0.08, 1.7 * S, w * 0.7, 0xffb050, 1.7);
      b.box(p.x, h + 0.6 * S, p.z, w * 0.7, 1.7 * S, w + 0.08, 0xffb050, 1.7);
      b.cyl(p.x, h + 3.1 * S, p.z, w * 1.02, w * 0.5, 1.7 * S, 0x22303a, 0, 4);
      b.cyl(p.x, h + 3.0 * S, p.z, w * 1.03, w * 1.03, 0.14, 0xff5a2a, 2.6, 4, false);
    }
    b.cyl(p.x, y + 27 * S, p.z, 0.3, 0.05, 7 * S, 0xffd27a, 1.6, 6, false);
  },
  albergo(b, p) {
    for (let k = -1; k <= 1; k++) house(b, p.x + k * 13, terrain(p.x + k * 13, p.z), p.z + Math.abs(k) * 5, 0, 12, 9, 0x6a5040, 0xd0dcec, 0xffc070);
    b.box(p.x, p.y + 6, p.z + 5, 9, 2.4, 0.3, 0x10141c);
    b.box(p.x, p.y + 6.3, p.z + 5.2, 8.2, 0.3, 0.1, 0xff4fa0, 6);
    b.box(p.x, p.y + 7.6, p.z + 5.2, 8.2, 0.3, 0.1, 0x7fe0ff, 6);
  },
  ghiaccio(b, p) {
    const R = rng(9);
    for (let k = 0; k < 16; k++) {
      const a = k * 2.4,
        r = 2 + k * 0.75,
        x = p.x + Math.cos(a) * r,
        z = p.z + Math.sin(a) * r,
        h = 15 - k * 0.6 + R() * 5;
      b.cyl(x, terrain(x, z) - 1, z, 1.5, 0.1, h, k % 3 ? 0x5ac8ff : 0xb090ff, 0.55, 5, false);
    }
  },
  faro(b, p) {
    const y = p.y;
    b.cyl(p.x, y - 3, p.z, 3.4, 2.2, 21, 0xe8e6e0, 0.05, 14, false);
    for (let k = 0; k < 3; k++) b.cyl(p.x, y + 1 + k * 5.6, p.z, 3.3 - k * 0.34, 3.1 - k * 0.34, 2.4, 0xc02a22, 0.1, 14, false);
    b.cyl(p.x, y + 18, p.z, 3, 3, 0.4, 0x2a2e36, 0, 14);
    b.cyl(p.x, y + 18.4, p.z, 1.6, 1.6, 2.6, 0xfff0c0, 6, 10, false);
    b.cyl(p.x, y + 21, p.z, 2.2, 0.2, 1.6, 0xc02a22, 0, 12);
    house(b, p.x - 9, terrain(p.x - 9, p.z + 4), p.z + 4, 0.4, 7, 5, 0xb8b4aa);
  },
  eolica(b, p) {
    b.cyl(p.x, p.y - 2, p.z, 1.5, 0.8, 50, 0xc8d0d8, 0.02, 10, false);
    b.box(p.x, p.y + 47, p.z - 0.6, 2, 2, 5.4, 0xc8d0d8);
    b.setKind(2, (p.x * 0.013) % 1);
    b.box(p.x, p.y + 49, p.z, 0.6, 0.6, 0.6, 0xff2010, 8);
    b.setKind();
  },
  porto(b, p) {
    const C = [0x1f5a9a, 0xc23a22, 0x2a7a4a, 0xd8a21a];
    for (let k = 0; k < 18; k++) {
      const x = p.x + ((k % 6) - 3) * 7.4,
        z = p.z + Math.floor(k / 6) * 9 - 9;
      if (near(x, z, 6)) continue;
      const y = terrain(x, z);
      if (y < SEA + 1) continue;
      for (let h = 0; h <= k % 3; h++) b.box(x, y - 0.6 + h * 2.6, z, 6.2, 2.5, 2.5, C[(k + h) % 4], 0.03);
    }
  },
  kakashi(b, p) {
    // spaventapasseri alto quaranta metri: un vecchio robot da cantiere lasciato a guardia delle risaie
    const y = p.y - 2,
      M = 0x4a5058,
      N = 0x353a42,
      O = 0xc86a1c;
    const B = (x, h, z, w, t, d, c, e = 0, a = 0) => b.box(p.x + x, y + h, p.z + z, w, t, d, c, e, a);
    for (const s of [-1, 1]) {
      B(s * 4, 0, 0, 4.4, 2.4, 6, N);
      B(s * 4, 2.4, 0, 2.6, 8, 2.8, M);
      B(s * 4, 10, 0, 3.4, 1.6, 3.6, O);
      B(s * 3.6, 11.4, 0, 2.8, 8, 3, M);
    }
    B(0, 19, 0, 9.4, 3, 5.4, N);
    B(0, 22, 0, 12, 10, 7.4, M);
    B(0, 24.5, 3.8, 5, 4, 0.5, O, 0.1);
    B(0, 25.6, 4.1, 3, 1.6, 0.2, 0xff7a1a, 4);
    for (const s of [-1, 1]) {
      B(s * 11, 28.4, 0, 10, 2.8, 2.8, M);
      B(s * 18.6, 28, 0, 6, 3.4, 3.4, O);
      B(s * 23, 28.4, 0, 3, 2.6, 2.6, N);
      B(s * 14, 26.4, 0, 0.6, 2, 0.6, 0x8a8f96);
    }
    B(0, 32, 0, 3, 2, 3, N);
    B(0, 33.6, 0, 6, 5, 5.4, M);
    for (const s of [-1, 1]) B(s * 1.5, 35.6, 2.75, 1.5, 0.8, 0.2, 0xff3a1a, 8);
    b.cyl(p.x, y + 38.2, p.z, 8.4, 0.4, 4.6, 0xb08a4a, 0.04, 14);
    b.setKind(2, 0.2);
    B(0, 42.8, 0, 0.5, 0.5, 0.5, 0xff2010, 8);
    b.setKind();
  },
  fattoria(b, p) {
    house(b, p.x, p.y, p.z, p.x % 3, 10, 7, 0x5a4634, 0x6a5a3a);
    const x = p.x + 10,
      z = p.z + 5;
    if (!near(x, z, 6)) house(b, x, terrain(x, z), z, 1.2, 6, 5, 0x4a3a30);
  },
  onsen(b, p) {
    for (let k = 0; k < 4; k++) {
      const a = k * 1.57 + 0.5,
        x = p.x + Math.cos(a) * 13,
        z = p.z + Math.sin(a) * 13;
      if (!near(x, z, 7)) house(b, x, terrain(x, z), z, -a, 10, 6.4, 0x5a3626, 0x26303a, 0xff9a4a);
    }
    b.cyl(p.x, p.y - 0.5, p.z, 6, 6, 0.9, 0x6a625a, 0, 14, false);
    b.cyl(p.x, p.y + 0.1, p.z, 5.6, 5.6, 0.1, 0x3ab0b0, 0.35, 14);
  },
  geotermica(b, p) {
    for (const [x, z, h] of [
      [-12, 0, 20],
      [2, 6, 24],
      [15, -3, 18]
    ]) {
      const y = terrain(p.x + x, p.z + z);
      b.cyl(p.x + x, y - 2, p.z + z, 6, 4, h * 0.7, 0x8a8c90, 0, 14, false);
      b.cyl(p.x + x, y - 2 + h * 0.7, p.z + z, 4, 4.8, h * 0.3, 0x8a8c90, 0, 14, false);
      b.setKind(2, x % 1);
      b.cyl(p.x + x, y - 2 + h, p.z + z, 4.9, 4.9, 0.3, 0xff3a1a, 3, 14, false);
      b.setKind();
    }
  },
  diga(b, p) {
    const W = 62;
    for (let k = -10; k < 10; k++) {
      const u = k / 10,
        x = p.x + (u + 0.05) * W,
        a = -u * 0.5,
        z = p.z - 9 * (1 - u * u);
      b.box(x, SEA - 6, z, W / 9.6, 58, 6, 0x7a7e84, 0, a);
      b.box(x, SEA + 52, z, W / 9.6, 1.2, 7.4, 0x55595f, 0, a);
      if (k % 2 === 0) b.box(x, SEA + 53.2, z - 3.4, 0.5, 0.6, 0.5, 0xbfe0ff, 7);
    }
    for (const u of [-0.3, 0, 0.3]) b.box(p.x + u * W, SEA + 1, p.z - 12, 5, 9, 1, 0x0a0c12);
  },
  drago(b, p) {
    let q = null;
    for (let k = 0; k <= 64; k++) {
      const t = k / 64,
        z = p.z - 150 + t * 300,
        x = riverX(z) + Math.sin(t * 16) * 15,
        y = SEA + 62 + Math.sin(t * 11 + 1) * 13;
      const r = 0.5 + 3 * Math.sin(Math.PI * Math.min(1, t * 1.06)) ** 0.7;
      if (q) {
        b.setKind(5, t);
        b.beam(q, [x, y, z], r * 0.8, k % 4 === 0 ? 0xffffff : 0x19e3ff, 1.5);
        if (k % 3 === 0) b.beam([x, y + r * 0.4, z], [x, y + r * 1.5, z - 2], 0.4, 0xb35cff, 4);
      }
      q = [x, y, z];
    }
    b.setKind(5, 1);
    const [x, y, z] = q;
    b.box(x, y - 2.4, z + 2, 5, 4.6, 8, 0x19e3ff, 1.6);
    b.setKind();
    for (const s of [-1, 1]) {
      b.box(x + s * 1.7, y + 0.6, z + 6.1, 0.9, 0.7, 0.2, 0xff3b2a, 8);
      b.beam([x + s * 1.6, y + 2, z], [x + s * 4, y + 6.4, z - 5], 0.5, 0xfff04a, 4);
      b.beam([x + s * 2, y - 1, z + 6], [x + s * 7, y - 3, z + 1], 0.2, 0xfff04a, 5);
    }
  },
  stazione(b, p) {
    house(b, p.x, p.y, p.z, 0.8, 11, 6, 0x4a4650, 0x2a2440, 0xc8a0ff);
    b.box(p.x, p.y + 6, p.z, 0.3, 7, 0.3, 0x3a3f48);
    b.setKind(5, 0.3);
    b.box(p.x, p.y + 12, p.z, 3.4, 3.4, 0.3, 0xb35cff, 3.4, 0.8);
    b.setKind();
  }
};

// ---------------------------------------------------------------- mondo
const kindOf = r => (r.kind === 'sterrato' ? 3 : r.id === 'yuki' ? 2 : r.kind === 'pista' ? 1 : 0),
  roadGeo = R => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(R.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(R.n, 3));
    g.setAttribute('aInf', new THREE.Float32BufferAttribute(R.a, 4));
    g.setIndex(R.i);
    return g;
  };
export class Land {
  constructor(renderer, bake) {
    this.group = new THREE.Group();
    this.tiles = new Map();
    this.mask = new THREE.DataTexture(new Uint8Array(MT * MT), MT, MT, THREE.RedFormat);
    this.mask.needsUpdate = true;
    this.tm = terrainMaterial(false);
    this.fm = terrainMaterial(true);
    this.rm = roadMaterial(false);
    this.fr = roadMaterial(true);
    this.pm = propMaterial();
    this.moving = [];
    this.built = 0;
    for (const m of [this.fm, this.fr]) m.uniforms.uTiles = { value: this.mask };
    furnish();
    U.uLand.value = bake(renderer, lights, 2048, SPAN);
    // quote del suolo a bassa risoluzione, per sapere negli shader quanto si è alti da terra
    const n = 512,
      h = new Uint16Array(n * n);
    this.low = new Float32Array(n * n);
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const x = ((i + 0.5) / n - 0.5) * SPAN,
          z = ((j + 0.5) / n - 0.5) * SPAN,
          y = Math.max(Math.abs(x), Math.abs(z)) < 700 ? 0 : quick(x, z);
        this.low[j * n + i] = y;
        h[j * n + i] = THREE.DataUtils.toHalfFloat(y);
      }
    const t = new THREE.DataTexture(h, n, n, THREE.RedFormat, THREE.HalfFloatType);
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    U.uGroundH.value = t;
    this.far();
    const w = new THREE.Mesh(new THREE.PlaneGeometry(5200, 5200).rotateX(-Math.PI / 2).translate(0, SEA, 0), waterMaterial());
    w.frustumCulled = false;
    this.group.add((this.water = w));
    this.special();
    this.glow();
  }
  far() {
    // profilo lontano delle montagne
    const n = 150,
      S = 4800,
      g = new THREE.BufferGeometry(),
      p = new Float32Array((n + 1) ** 2 * 3),
      c = new Uint8Array((n + 1) ** 2 * 4),
      nm = new Float32Array((n + 1) ** 2 * 3),
      e = new Uint8Array((n + 1) ** 2 * 2),
      ix = [],
      H = (x, z) => (Math.max(Math.abs(x), Math.abs(z)) < 700 ? -14 : quick(clamp(x, -HALF, HALF), clamp(z, -HALF, HALF)));
    const hh = new Float32Array((n + 1) ** 2);
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) hh[j * (n + 1) + i] = H((i / n - 0.5) * S, (j / n - 0.5) * S);
    // la maglia è larga 32 metri e salta le trincee: dove coprirebbe una strada si abbassa quanto basta a lasciarla libera
    const yy = hh.slice(),
      LOW = 1.5;
    for (const r of ways)
      for (let q = 0; q < r.n; q++)
        for (const k of [-1, -0.5, 0, 0.5, 1]) {
          const d = k * (r.w[q] + 1),
            u = ((r.x[q] + r.tz[q] * d) / S + 0.5) * n,
            v = ((r.z[q] - r.tx[q] * d) / S + 0.5) * n,
            i = Math.floor(u),
            j = Math.floor(v),
            a = u - i,
            b = v - j,
            w = n + 1,
            o = j * w + i,
            T =
              a + b < 1
                ? [
                    [o, 1 - a - b],
                    [o + 1, a],
                    [o + w, b]
                  ]
                : [
                    [o + w + 1, a + b - 1],
                    [o + w, 1 - a],
                    [o + 1, 1 - b]
                  ];
          let y = 0;
          for (const [c, m] of T) y += yy[c] * m;
          const over = y - LOW - (r.y[q] - (r.br[q] ? 3 : 1.2));
          if (over > 0) for (const [c] of T) yy[c] -= over;
        }
    for (let j = 0; j <= n; j++)
      for (let i = 0; i <= n; i++) {
        const k = j * (n + 1) + i,
          x = (i / n - 0.5) * S,
          z = (j / n - 0.5) * S,
          y = hh[k],
          dx = (hh[j * (n + 1) + Math.min(n, i + 1)] - hh[j * (n + 1) + Math.max(0, i - 1)]) / ((2 * S) / n),
          dz = (hh[Math.min(n, j + 1) * (n + 1) + i] - hh[Math.max(0, j - 1) * (n + 1) + i]) / ((2 * S) / n),
          l = Math.hypot(dx, dz, 1);
        p.set([x, yy[k] - LOW, z], k * 3);
        nm.set([-dx / l, 1 / l, -dz / l], k * 3);
        paint(x, z, y, 1 / l, c, k * 4);
        c[k * 4 + 3] = 0;
        e[k * 2] = lava(x, z) * 255;
        if (i < n && j < n) {
          const w = n + 1;
          ix.push(k, k + w, k + 1, k + 1, k + w, k + w + 1);
        }
      }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nm, 3));
    g.setAttribute('aC', new THREE.BufferAttribute(c, 4, true));
    g.setAttribute('aE', new THREE.BufferAttribute(e, 2, true));
    g.setIndex(ix);
    const m = new THREE.Mesh(g, this.fm);
    m.frustumCulled = false;
    m.renderOrder = 1;
    m.layers.set(1);
    this.group.add((this.farMesh = m)); // dopo ciò che è vicino: quello che resta nascosto non costa
    // le strade viste da lontano, una striscia ogni 8 metri: la via continua anche oltre le piastrelle costruite
    const R = { p: [], n: [], a: [], i: [] };
    for (const r of ways) {
      const kind = kindOf(r),
        end = r.closed ? r.n : r.n - 1;
      for (let s = 0; s < end; s += 4) {
        if (Math.max(Math.abs(r.x[s]), Math.abs(r.z[s])) < 704) continue;
        const e = Math.min(end, s + 4),
          b = R.p.length / 3;
        for (const Q of [s, e]) {
          const q = r.at(Q);
          for (const [k, ex, dr] of [
            [-1, 2.7, -3],
            [-1, 0, 0],
            [1, 0, 0],
            [1, 2.7, -3]
          ]) {
            const w = k * (r.w[q] + ex),
              x = r.x[q] + r.tz[q] * w,
              z = r.z[q] - r.tx[q] * w;
            R.p.push(x, (r.closed ? r.y[q] : surf(r, q, x, z) - 0.06) + dr, z);
            R.n.push(0, 1, 0);
            R.a.push(w, Q * r.ds, r.w[q], kind);
          }
        }
        for (let k = 0; k < 3; k++) R.i.push(b + k, b + k + 4, b + k + 1, b + k + 1, b + k + 4, b + k + 5);
      }
    }
    const o = new THREE.Mesh(roadGeo(R), this.fr);
    o.frustumCulled = false;
    o.renderOrder = 1;
    o.layers.set(1);
    this.group.add((this.farRoad = o));
  }
  build(tx, tz) {
    const x0 = tx * TILE,
      z0 = tz * TILE,
      w = NT + 1,
      T = tileH(tx, tz),
      g = new THREE.BufferGeometry(),
      n = w * w + 4 * w,
      p = new Float32Array(n * 3),
      nm = new Int8Array(n * 4),
      c = new Uint8Array(n * 4),
      e = new Uint8Array(n * 2),
      ix = [];
    let lo = 1e9,
      hi = -1e9;
    const H = (i, j) => (i >= 0 && j >= 0 && i <= NT && j <= NT ? T[j * w + i] : terrain(x0 + i * STEP, z0 + j * STEP));
    for (let j = 0; j < w; j++)
      for (let i = 0; i < w; i++) {
        const k = j * w + i,
          x = x0 + i * STEP,
          z = z0 + j * STEP,
          y = T[k],
          dx = (H(i + 1, j) - H(i - 1, j)) / (2 * STEP),
          dz = (H(i, j + 1) - H(i, j - 1)) / (2 * STEP),
          l = Math.hypot(dx, dz, 1);
        lo = Math.min(lo, y);
        hi = Math.max(hi, y);
        p[k * 3] = x;
        p[k * 3 + 1] = y;
        p[k * 3 + 2] = z;
        nm[k * 4] = (-dx / l) * 127;
        nm[k * 4 + 1] = 127 / l;
        nm[k * 4 + 2] = (-dz / l) * 127;
        paint(x, z, y, 1 / l, c, k * 4);
        e[k * 2] = lava(x, z) * 255;
        if (i < NT && j < NT) ix.push(k, k + w, k + 1, k + 1, k + w, k + w + 1);
      }
    let q = w * w;
    for (const [a, b] of [
      [i => i, 0],
      [i => NT * w + i, 0],
      [i => i * w, 1],
      [i => i * w + NT, 1]
    ]) {
      const s = q;
      for (let i = 0; i < w; i++) {
        const k = a(i);
        p[q * 3] = p[k * 3];
        p[q * 3 + 1] = p[k * 3 + 1] - 26;
        p[q * 3 + 2] = p[k * 3 + 2];
        nm.set(nm.subarray(k * 4, k * 4 + 4), q * 4);
        c.set(c.subarray(k * 4, k * 4 + 4), q * 4);
        if (i < NT) {
          const k2 = a(i + 1);
          ix.push(k, k2, s + i, k2, s + i + 1, s + i, k, s + i, k2, k2, s + i, s + i + 1);
        }
        q++;
      }
      void b;
    }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nm, 4, true));
    g.setAttribute('aC', new THREE.BufferAttribute(c, 4, true));
    g.setAttribute('aE', new THREE.BufferAttribute(e, 2, true));
    g.setIndex(ix);
    const sph = new THREE.Sphere(new THREE.Vector3(x0 + TILE / 2, (lo + hi) / 2, z0 + TILE / 2), Math.hypot(TILE * 0.71, (hi - lo) / 2 + 26));
    g.boundingSphere = sph;
    const t = { x: x0 + TILE / 2, z: z0 + TILE / 2, list: [], hi };
    const add = (geo, m, layer) => {
      geo.boundingSphere = sph;
      const o = new THREE.Mesh(letGo(geo), m);
      o.matrixAutoUpdate = false;
      if (layer) o.layers.set(layer);
      this.group.add(o);
      t.list.push(o);
    };
    add(g, this.tm);
    // strade
    const R = { p: [], n: [], a: [], i: [] },
      bag = new Bag();
    bag.setKind();
    for (const r of ways) {
      const kind = kindOf(r);
      for (let s = 0; s < (r.closed ? r.n : r.n - 1); s++) {
        const mx = r.x[s],
          mz = r.z[s];
        if (mx < x0 || mx >= x0 + TILE || mz < z0 || mz >= z0 + TILE) continue;
        this.strip(r, s, kind, R);
        if (r.br[s]) this.bridge(r, s, bag);
      }
    }
    if (R.p.length) add(roadGeo(R), this.rm, 1);
    for (const o of things.get(tx * 1000 + tz) || []) THING[o.t](bag, o);
    for (const o of tileProps(tx, tz)) PLANT[o.t](bag, o);
    if (bag.count) add(bag.geometry(), this.pm);
    return t;
  }
  strip(r, s, kind, R) {
    const j = r.at(s + 1),
      cut = r.kind === 'raccordo' || r.kind === 'sterrato';
    if (cut) {
      let hide = false;
      nearWays((r.x[s] + r.x[j]) / 2, (r.z[s] + r.z[j]) / 2, (o, i, f, d) => {
        if (o !== r && o.closed && Math.abs(d) < o.w[i] - 1.2) hide = true;
      });
      if (hide) return;
    }
    const dy = (r.y[j] - r.y[s]) / r.ds,
      l = Math.hypot(1, dy),
      base = R.p.length / 3,
      off = r.br[s]
        ? [-1, 0, 1].map(k => [k, 0])
        : [
            [-1, 2.7, -0.55],
            [-1, 0.35],
            [-1, 0],
            [0, 0],
            [1, 0],
            [1, 0.35],
            [1, 2.7, -0.55]
          ];
    // dove il terreno scende più del bordo, una scarpata chiude il vuoto sotto la strada
    if (!r.br[s])
      for (const k of [-1, 1])
        if (
          [s, j].some(q => {
            const w = k * (r.w[q] + 2.7),
              x = r.x[q] + r.tz[q] * w,
              z = r.z[q] - r.tx[q] * w;
            if (r.y[q] - 0.55 - terrain(x, z) < 0.3) return false;
            let ok = true;
            nearWays(x, z, (o, i, f, d) => {
              if (o !== r && Math.abs(d) < o.w[i] + 0.5) ok = false;
            });
            return ok;
          })
        )
          off[k < 0 ? 'unshift' : 'push']([k, 3.1, 'giù']);
    for (const q of [s, j])
      for (const [k, ex, dr] of off) {
        const w = k * (r.w[q] + ex),
          x = r.x[q] + r.tz[q] * w,
          z = r.z[q] - r.tx[q] * w,
          y = r.closed ? r.y[q] : surf(r, q, x, z) - 0.04;
        R.p.push(x, dr === 'giù' ? Math.min(y - 0.6, terrain(x, z) - 0.5) : y + (dr || 0), z);
        R.n.push((-r.tx[s] * dy) / l, 1 / l, (-r.tz[s] * dy) / l);
        R.a.push(w, (q === s ? s : s + 1) * r.ds, r.w[q], kind);
      }
    const m = off.length;
    for (let k = 0; k < m - 1; k++) R.i.push(base + k, base + k + m, base + k + 1, base + k + 1, base + k + m, base + k + m + 1);
  }
  bridge(r, s, b) {
    // impalcato, parapetti, stralli e piloni
    const j = r.at(s + 1),
      P = (q, d, y) => [r.x[q] + r.tz[q] * d, r.y[q] + y, r.z[q] - r.tx[q] * d],
      D = DISTRICTS[landZone(r.x[s], r.z[s])];
    for (const g of [-1, 1]) {
      const w = r.w[s] + 0.5,
        w2 = r.w[j] + 0.5,
        n = [r.tz[s] * g, 0, -r.tx[s] * g];
      b.quad(P(s, g * w, -1.3), P(j, g * w2, -1.3), P(j, g * w2, 0.15), P(s, g * w, 0.15), n, b.col(0x50555e));
      b.quad(
        P(s, g * (w + 0.02), -0.7),
        P(j, g * (w2 + 0.02), -0.7),
        P(j, g * (w2 + 0.02), -0.52),
        P(s, g * (w + 0.02), -0.52),
        n,
        b.col(D.pal[0], 4.4)
      );
      if (s % 3 === 0) b.box(...P(s, g * w, 0), 0.14, 1.1, 0.14, 0x3a3f48);
      b.beam(P(s, g * w, 1.1), P(j, g * w2, 1.1), 0.1, 0x8a9098);
      b.quad(P(s, g * w, 0), P(j, g * w2, 0), P(j, g * (w2 - 0.6), 0), P(s, g * (w - 0.6), 0), [0, 1, 0], b.col(0x50555e));
    }
    b.quad(P(s, -r.w[s] - 0.5, -1.3), P(s, r.w[s] + 0.5, -1.3), P(j, r.w[j] + 0.5, -1.3), P(j, -r.w[j] - 0.5, -1.3), [0, -1, 0], b.col(0x3a3e46));
    let a = s,
      e = s;
    while (r.br[r.at(a - 1)] && s - a < 200) a--;
    while (r.br[r.at(e + 1)] && e - s < 200) e++;
    const N = e - a,
      t = s - a,
      T0 = Math.round(N * 0.2),
      T1 = Math.round(N * 0.8);
    if (t === T0 || t === T1)
      for (const g of [-1, 1]) {
        const q = P(s, g * (r.w[s] + 1.1), 0),
          y0 = Math.max(SEA - 3, macro(q[0], q[2]) - 4);
        b.box(q[0], y0, q[2], 1.5, r.y[s] + 25 - y0, 1.5, 0x5a6068, 0, Math.atan2(r.tx[s], r.tz[s]));
        for (let k = 0; k < 6; k++) b.box(q[0], r.y[s] + 3 + k * 3.8, q[2], 1.6, 0.16, 1.6, D.pal[1], 4.6);
        if (g < 0) {
          b.beam(P(s, -r.w[s] - 1, 21), P(s, r.w[s] + 1, 21), 1, 0x5a6068);
          b.beam(P(s, -r.w[s] - 1, 14), P(s, r.w[s] + 1, 14), 0.8, 0x5a6068);
        }
      }
    const hang = u => {
      const m = (T0 + T1) / 2,
        h = (T1 - T0) / 2;
      return u >= T0 && u <= T1
        ? 2.4 + 21 * ((u - m) / h) ** 2
        : u < T0
          ? 23.4 * Math.max(0, u / T0) + 1
          : 23.4 * Math.max(0, (N - u) / (N - T1)) + 1;
    };
    for (const g of [-1, 1]) {
      b.beam(P(s, g * (r.w[s] + 1.1), hang(t)), P(j, g * (r.w[j] + 1.1), hang(t + 1)), 0.26, D.pal[2], 1.9);
      if (s % 5 === 0) b.beam(P(s, g * (r.w[s] + 1.1), 0), P(s, g * (r.w[s] + 1.1), hang(t)), 0.07, 0x9aa0a8, 0.1);
    }
  }
  special() {
    // parti che si muovono: pale, faro, cascata, fascio
    const b = new Bag();
    b.setKind();
    for (let k = 0; k < 3; k++) {
      const a = k * 2.0944;
      b.beam([0, 0, 0], [Math.sin(a) * 21, Math.cos(a) * 21, 0], 0.9, 0xd8e0e8, 0.03);
      b.beam([Math.sin(a) * 16, Math.cos(a) * 16, 0.4], [Math.sin(a) * 21, Math.cos(a) * 21, 0.4], 0.22, 0x2fe6ff, 5);
    }
    b.ball(0, 0, 0.6, 1.3, 1.3, 1.3, 0xd8e0e8, 0, 8, 6);
    const g = b.geometry();
    g.computeBoundingSphere();
    for (const l of things.values())
      for (const p of l)
        if (p.t === 'eolica') {
          const o = new THREE.Mesh(g, this.pm);
          o.position.set(p.x, p.y + 48, p.z + 2.6);
          this.group.add(o);
          this.moving.push(t => {
            o.rotation.z = t * 0.9 + p.x;
            o.updateMatrix();
          });
          o.matrixAutoUpdate = false;
        } else if (p.t === 'faro') {
          const cg = new THREE.ConeGeometry(17, 190, 20, 1, true).translate(0, -95, 0).rotateX(-Math.PI / 2),
            m = mat({
              transparent: true,
              depthWrite: false,
              side: THREE.DoubleSide,
              blending: THREE.AdditiveBlending,
              vert: `varying float vL; varying vec3 vP; void main(){ vL = abs(position.z) / 190.; vec4 w = modelMatrix * vec4(position, 1.);
              vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
              frag: `varying float vL; varying vec3 vP; void main(){ float n = texture2D(uNoise, vP.xz * .05 + uTime * .05).b;
              gl_FragColor = vec4(vec3(1.,.93,.75) * pow(1. - vL, 2.) * .16 * (.6 + .8 * n), 1.); }`
            }),
            o = new THREE.Mesh(cg, m);
          o.position.set(p.x, p.y + 19.6, p.z);
          o.layers.set(1);
          this.group.add(o);
          this.moving.push(t => {
            o.rotation.y = t * 0.7;
            o.updateMatrix();
          });
          o.matrixAutoUpdate = false;
        }
    {
      const n = 24,
        x = riverX(FALLS + 10),
        W = 30,
        y1 = terrain(x, FALLS - 40),
        G = new THREE.PlaneGeometry(W * 2, y1 - SEA, n, 8),
        m = mat({
          side: THREE.DoubleSide,
          transparent: true,
          vert: `varying vec2 vQ; varying vec3 vP; void main(){ vQ = uv; vec4 w = modelMatrix * vec4(position, 1.);
          w.z += 7. * (1. - uv.y) * (1. - uv.y) + sin(uv.x * 30.) * .8; vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
          frag: `varying vec2 vQ; varying vec3 vP; void main(){
          float a = texture2D(uNoise, vec2(vQ.x * 3.1, vQ.y * .7 + uTime * .28)).g, b = texture2D(uNoise, vec2(vQ.x * 7.3, vQ.y * 1.3 + uTime
          * .5)).b; float f = smoothstep(.25,.75,a * .6 + b * .5);
          vec3 c = mix(vec3(.05,.10,.14), vec3(.55,.68,.78), f) * (uAmb * 3. + .06 + neonAt(vP, 3.)) + vec3(.02,.09,.13) * f;
          gl_FragColor = vec4(fogIt(c, vP), smoothstep(0.,.12,vQ.x) * smoothstep(1.,.88,vQ.x) * (.75 + .25 * f)); }`
        }),
        o = new THREE.Mesh(G, m);
      o.position.set(x, (y1 + SEA) / 2 + 1, FALLS + 4);
      this.group.add(o);
    }
  }
  // la città vista da lontano: un tappeto di luci, più il bagliore del cratere
  glow() {
    const R = rng(77),
      a = [],
      c = [],
      add = (x, y, z, s, h, k, m = 0) => {
        a.push(x, y, z, s);
        c.push(h[0] * k, h[1] * k, h[2] * k, m);
      };
    for (const b of buildings) {
      if (R() < 0.42) continue;
      const p = hex(b.D.pal[R.int(0, 4)]),
        w = R() < 0.4 ? [1, 0.72, 0.42] : p;
      add(b.x + R.range(-6, 6), b.h * R.range(0.15, 1), b.z + R.range(-6, 6), R.range(7, 15), w, R.range(0.35, 1));
      if (b.h > 60) add(b.x, b.h + 2, b.z, 9, [1, 0.08, 0.05], 1.4);
    }
    for (const s of skyline)
      for (let k = 0; k < 3; k++)
        add(s.x + R.range(-9, 9), s.h * R.range(0.1, 0.98), s.z + R.range(-9, 9), R.range(6, 12), k ? [1, 0.78, 0.5] : [0.4, 0.8, 1], 0.5);
    for (const [x, z, h] of [
      [-250, -300, [1, 0.25, 0.6]],
      [250, -250, [0.2, 0.6, 1]],
      [-220, 260, [1, 0.45, 0.15]],
      [260, 240, [0.6, 0.25, 1]],
      [0, 0, [0.15, 0.8, 1]]
    ])
      add(x, 60, z, 620, h, 0.13, 1);
    add(VOLC.x, 175, VOLC.z, 330, [1, 0.24, 0.04], 0.55, 2);
    add(VOLC.x, 150, VOLC.z, 120, [1, 0.42, 0.1], 0.9, 2);
    const g = new THREE.InstancedBufferGeometry(),
      q = new THREE.PlaneGeometry(2, 2);
    g.index = q.index;
    g.setAttribute('position', q.attributes.position);
    g.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(a), 4));
    g.setAttribute('iC', new THREE.InstancedBufferAttribute(new Float32Array(c), 4));
    g.instanceCount = a.length / 4;
    const m = mat({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vert: `attribute vec4 iA, iC; varying vec2 vQ; varying vec3 vC; varying float vM; void main(){ vQ = position.xy; vM = iC.w;
      float o = max(abs(cameraPosition.x), abs(cameraPosition.z)); vec4 p = viewMatrix * vec4(iA.xyz, 1.);
      float d = length(p.xyz), tw = iC.w > .5 ? 1. : .8 + .2 * sin(uTime * 2. + iA.x);
      vC = iC.rgb * tw * exp(-d * .00075) * (iC.w > 1.5 ? smoothstep(60., 260., d) : smoothstep(720., 960., o)); p.xyz *= 1. - min(.6, 45. / d);
      p.xy += position.xy * iA.w * (iC.w > .5 ? 1. : max(.5, d * .00075)); gl_Position = projectionMatrix * p;
      if (dot(vC, vec3(1.)) < .002) gl_Position = vec4(2.,2.,2.,1.); }`,
      frag: `varying vec2 vQ; varying vec3 vC; varying float vM; void main(){ float r = length(vQ), k = max(0., 1. - r);
      gl_FragColor = vec4(vC * (vM > .5 ? k * k * .8 : k * k * k * .9 + pow(k, 12.) * 2.5), 1.); }`
    });
    const o = new THREE.Mesh(g, m);
    o.frustumCulled = false;
    o.renderOrder = 4;
    o.layers.set(1);
    this.group.add(o);
  }
  lawn(per) {
    if (this.grass) {
      this.group.remove(this.grass.mesh);
      this.grass.dispose();
      this.grass = null;
    }
    if (per) {
      this.grass = new Grass(per);
      this.group.add(this.grass.mesh);
    }
  }
  // mostra ciò che serve attorno a un punto; costruisce al massimo "budget" piastrelle
  update(x, z, R, budget) {
    const c = Math.max(Math.abs(x), Math.abs(z));
    this.group.visible = c > 420 || R > 500;
    if (!this.group.visible) return 0;
    const N = Math.ceil(R / TILE),
      cx = Math.floor(x / TILE),
      cz = Math.floor(z / TILE),
      miss = [];
    this.group.visible = true;
    for (let i = cx - N; i <= cx + N; i++)
      for (let j = cz - N; j <= cz + N; j++) {
        if (i >= -6 && i < 6 && j >= -6 && j < 6 && !(i === -6 || i === 5 || j === -6 || j === 5)) continue;
        if (Math.max(Math.abs(i + 0.5), Math.abs(j + 0.5)) * TILE - TILE / 2 > EDGE + 60) continue;
        const d = Math.hypot((i + 0.5) * TILE - x, (j + 0.5) * TILE - z);
        if (d > R + 40) continue;
        if (!this.tiles.has(i * 1000 + j)) miss.push([d, i, j]);
      }
    miss.sort((a, b) => a[0] - b[0]);
    for (const [, i, j] of miss.splice(0, budget)) {
      this.tiles.set(i * 1000 + j, this.build(i, j));
      this.built++;
    }
    if (this.tiles.size > 260)
      for (const [k, t] of this.tiles)
        if (Math.hypot(t.x - x, t.z - z) > R + 520) {
          for (const o of t.list) {
            this.group.remove(o);
            o.geometry.dispose();
          }
          this.tiles.delete(k);
        }
    return miss.length;
  }
  cull(x, z, R, mark) {
    const M = mark ? (this.mark ||= new Uint8Array(MT * MT)) : null;
    M?.fill(0);
    for (const t of this.tiles.values()) {
      const v = Math.hypot(t.x - x, t.z - z) < R + 90;
      for (const o of t.list) o.visible = v;
      if (v && M) M[(Math.floor(t.z / TILE) + MT / 2) * MT + Math.floor(t.x / TILE) + MT / 2] = 255;
    }
    if (!M) return;
    const D = this.mask.image.data;
    if (M.some((v, i) => v !== D[i])) {
      D.set(M);
      this.mask.needsUpdate = true;
    }
  }
  tick(time) {
    for (const f of this.moving) f(time);
  }
}
export { GATES, LINKS, shoreX };
