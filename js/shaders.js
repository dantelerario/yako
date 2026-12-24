// Uniform condivisi e funzioni GLSL comuni: luce neon, foschia, fari, cielo.

import * as THREE from 'three';
import { MAP, SIGNAL_CYCLE } from './config.js';

export const U = {
  uTime: { value: 0 }, uNeon: { value: null }, uNoise: { value: null }, uMapInv: { value: 1 / MAP },
  uHeadP: { value: new THREE.Vector3() }, uHeadD: { value: new THREE.Vector3(0, 0, 1) }, uHead: { value: 0 },
  uFlash: { value: 0 }, uHaze: { value: new THREE.Color(0.03, 0.02, 0.05) }, uFogD: { value: 0.0042 }, uInterior: { value: 1 }, uCutH: { value: 9999 }, uTop: { value: 0 }, uCount: { value: -1 },
  uLand: { value: null }, uGroundH: { value: null }, uLandInv: { value: 1 / 4400 }, uAmb: { value: new THREE.Color(0, 0, 0) }, uClip: { value: new THREE.Vector4(0, 0, 0, 1) }, uFlood: { value: 0 }, uMist: { value: 0 }, uPools: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }
};

export const COMMON = /* glsl */`
uniform sampler2D uNeon, uNoise, uLand, uGroundH;
uniform float uLandInv, uTime, uMapInv, uHead, uFlash, uFogD, uInterior, uCutH, uTop, uCount, uMist;
uniform vec3 uHeadP, uHeadD, uHaze, uAmb; uniform vec4 uClip;
float h11(float p){ p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 h22(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(.1031,.1030,.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
// dentro la città la sua mappa di luci, fuori quella del mondo
vec3 neonAt(vec3 p, float lod){ vec2 u = p.xz * uMapInv; vec3 c = max(abs(u.x), abs(u.y)) < .49 ? textureLod(uNeon, u + .5, lod).rgb : textureLod(uLand, p.xz * uLandInv + .5, max(lod - 1., 0.)).rgb; return c / (1. + .85 * max(c.r, max(c.g, c.b))); }
float aground(vec3 p){ return max(p.y - textureLod(uGroundH, p.xz * uLandInv + .5, 0.).r, 0.); } // altezza da terra
vec3 skyTone(float up){ return mix(uHaze * .55 + vec3(.004,.006,.012), vec3(.005,.008,.015), smoothstep(-.05,.7,up)) + uFlash * vec3(.35,.42,.6); }
vec3 headAt(vec3 p, vec3 n){
  vec3 L = p - uHeadP; float d = length(L); L /= max(d, .01);
  float c = dot(L, uHeadD), spot = smoothstep(.80,.99,c) + .22 * smoothstep(.45,.9,c);
  return vec3(1.,.95,.86) * uHead * spot / (1. + d * d * .0065) * max(dot(-L, n) * .85 + .15, 0.);
}
// luce incidente su una superficie: neon della zona, cielo, lampi, fari del giocatore
vec3 lightAt(vec3 p, vec3 n){
  float hf = exp(-aground(p) * .055);
  vec3 a = neonAt(p + n * 3.5, 1.5) * hf * .56 + neonAt(p + n * 14., 4.) * (.07 + .18 * hf);
  return a + skyTone(n.y) * (.75 + .6 * n.y) + uAmb * (.62 + .38 * n.y) + headAt(p, n);
}
// ambiente riflesso dalle superfici lucide
vec3 envAt(vec3 p, vec3 r){
  float hz = exp(-abs(r.y) * 1.9);
  vec3 a = neonAt(p + r * 8., 1.5) * 1.1 + neonAt(p + r * 26., 3.) * 1.3;
  float br = texture2D(uNoise, vec2(r.x * .35 + p.x * .011, r.z * .35 + p.z * .011)).b;
  a *= smoothstep(.36,.66,br) * 2.2;
  float u = smoothstep(-.16, .10, r.y); return a * hz * mix(.30, 1., u) + skyTone(r.y) * u;
}
vec3 fogIt(vec3 c, vec3 p){
  vec3 v = p - cameraPosition; float d = length(v);
  float f = 1. - exp(-pow(d * uFogD, 1.25));
  vec3 mid = cameraPosition + v * min(1., 70. / max(d, 1.));
  float up = clamp(p.y / (190. + 260. * uMist), 0., 1.);
  vec3 fc = uHaze * .42 + vec3(.004,.007,.014) + neonAt(mid, 5.) * .10 + neonAt(p, 5.5) * .07;
  if (uMist > .01) fc += uMist * (vec3(.020,.024,.032) + uHaze * .55 + neonAt(mid, 4.5) * .34 + neonAt(p, 5.) * .20); // nella nebbia le insegne diventano aloni
  fc = mix(fc, uHaze * .26 + vec3(.004,.007,.014) + uMist * vec3(.016,.019,.026), up) + uFlash * vec3(.22,.27,.4);
  return mix(c, fc, f);
}
`;

export function mat(opts) {
  const { uniforms = {}, vert, frag, ...rest } = opts;
  return new THREE.ShaderMaterial({ uniforms: Object.assign({}, U, uniforms), vertexShader: COMMON + vert, fragmentShader: COMMON + frag, ...rest });
}

// ----------------------------------------------------------------- edifici
export function buildingMaterial(fac) {
  return mat({
    uniforms: { uFac: { value: fac } },
    vert: /* glsl */`
      attribute vec4 iPos, iSize, iMisc; // iMisc: lit, seed, celle x, celle y ; iPos.w = strato
      attribute vec4 iEdge;
      varying vec3 vP, vN; varying vec2 vC, vUv; flat varying vec4 vM, vE; flat varying vec3 vS; flat varying float vL, vT;
      void main(){
        // nella vista dall'alto i palazzi si accorciano: si vede la strada oltre i tetti
        float hh = min(iSize.y, uCutH - iPos.y), kh = max(hh, .001) / iSize.y; vec3 q = position * vec3(iSize.x, max(hh, .001), iSize.z); vP = q + iPos.xyz; vN = normal; vT = kh;
        float nu = abs(normal.x) > .5 ? iSize.w : iMisc.z;
        vUv = abs(normal.y) > .5 ? uv : vec2(uv.x, uv.y * kh); vC = vec2(vUv.x * nu, vUv.y * iMisc.w); vM = iMisc; vE = iEdge; vL = iPos.w; vS = iSize.xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); if (hh < .4) gl_Position = vec4(2., 2., 2., 1.);
      }`,
    frag: /* glsl */`
      uniform highp sampler2DArray uFac;
      varying vec3 vP, vN; varying vec2 vC, vUv; flat varying vec4 vM, vE; flat varying vec3 vS; flat varying float vL, vT;
      vec3 roomTint(float h){ return h < .34 ? vec3(1.,.72,.40) : h < .62 ? vec3(1.,.88,.68) : h < .84 ? vec3(.72,.88,1.) : h < .9 ? vec3(1.,.32,.55) : h < .95 ? vec3(.30,.85,1.) : vec3(.75,.42,1.); }
      void main(){
        vec3 V = normalize(cameraPosition - vP), N = vN, col;
        if (N.y > .5) {
          vec3 a = vec3(.03) * (.6 + texture2D(uNoise, vP.xz * .1).b);
          col = a * lightAt(vP, N) * 2. + skyTone(.4) * .35;
          if (vT < .999) { // tetto tagliato: pianta dell'edificio, lucernari, bordo acceso
            vec2 m = (vUv - .5) * vS.xz, e2 = vS.xz * .5 - abs(m); float e = min(e2.x, e2.y); vec2 c = floor(m / 2.6), f = abs(fract(m / 2.6) - .5); float h = h21(c + vM.y * 91.);
            float tl = smoothstep(.02, .0, abs(f.x - .5) * .5) + smoothstep(.02, .0, abs(f.y - .5) * .5); col = vec3(.020,.024,.034) * (.7 + .7 * h) * (1. - .35 * min(tl, 1.)) + neonAt(vP, 3.) * .11 + envAt(vP, reflect(-V, N)) * .16;
            float k2 = h21(c + 3.7), bx = step(f.x, .30) * step(f.y, .24); col += roomTint(h21(c + 7.)) * step(.76, h) * step(f.x, .36) * step(f.y, .30) * .42 * step(2., e) * (.75 + .25 * sin(uTime * (.4 + h) + h * 40.)); col = mix(col, vec3(.10,.105,.115) * (.5 + lightAt(vP, N)), step(k2, .16) * bx * step(1.5, e) * step(h, .76)); col += vec3(1.,.08,.05) * step(.985, k2) * step(length(f), .10) * 5. * step(.5, fract(uTime * .6 + h));
            col += (vE.a > 0. ? vE.rgb * 1.5 : roomTint(vM.y) * .30) * smoothstep(.42, .30, e) * smoothstep(.05, .12, e); }
        } else {
          vec4 t = texture(uFac, vec3(vC * .25 + floor(vM.y * vec2(97., 61.)) * .25, vL));
          vec3 al = pow(t.rgb, vec3(2.2));
          vec2 cell = floor(vC); float sd = vM.y * 311. + N.x * 7. + N.z * 13.;
          float far = smoothstep(.12, .6, max(fwidth(vC.x), fwidth(vC.y)));
          float h = h21(cell + sd), on = step(1. - vM.x, h);
          // interi piani accesi negli uffici
          float fl = step(.86, h21(vec2(cell.y, sd))); if (vL == 0. || vL == 5.) on = max(on, fl * step(.12, h));
          float h2 = h21(cell * 1.7 + sd + 3.1);
          vec3 tint = roomTint(vL == 0. || vL == 5. ? .5 + h2 * .36 : h2);
          float dim = .30 + .85 * h21(cell + 9.); dim *= dim; vec3 room = tint * dim;
          vec3 T = vec3(-N.z, 0., N.x) * -1.;
          if (uInterior > .5 && far < .9 && on > .5) {
            vec3 rd = vec3(dot(-V, T), -V.y, dot(-V, -N)); rd.z = max(rd.z, .02); rd *= vec3(.32,.30,.24);
            vec2 f = fract(vC);
            vec3 tt = vec3(((rd.x > 0. ? 1. : 0.) - f.x) / rd.x, ((rd.y > 0. ? 1. : 0.) - f.y) / rd.y, 1. / rd.z);
            float m = min(tt.x, min(tt.y, tt.z)); vec3 q = vec3(f, 0.) + rd * m;
            float sh = mix(1.15, .45, q.z);
            vec3 c = tint * .5 * sh;
            if (tt.y <= tt.x && tt.y <= tt.z) c = rd.y > 0. ? tint * (.4 + 2.2 * step(.32, q.x) * step(q.x, .68) * step(.2, q.z) * step(q.z, .7)) : tint * .16 * sh;
            else if (tt.z <= tt.x) { float p = h21(floor(q.xy * vec2(5.,4.)) + cell); c *= .55 + .9 * step(.62, p); }
            room = mix(c * 1.5 * dim, room, far);
          }
          float lit = mix(on, vM.x * .8, far * .85);
          vec3 wall = al * lightAt(vP, N) * 1.25;
          // riflessi del vetro bagnato
          vec3 R = reflect(-V, N); float fr = .06 + .94 * pow(1. - max(dot(V, N), 0.), 4.);
          vec3 glass = vec3(.004,.006,.010) + envAt(vP, R) * fr * .7 + al * lightAt(vP, N) * .05;
          glass += room * al * lit * .78 * (vP.y < 5. ? .8 : 1.);
          col = mix(wall, glass, t.a);
          float drip = texture2D(uNoise, vec2(dot(vP, T) * .7, vP.y * .035 + uTime * .05)).b;
          col += (1. - t.a) * envAt(vP, R) * fr * .22 * smoothstep(.5,.75,drip);
          // profili led sugli spigoli delle torri
          if (vE.a > 0.) {
            float wx = abs(N.x) > .5 ? vS.z : vS.x, ex = min(vUv.x, 1. - vUv.x) * wx, ey = (vT - vUv.y) * vS.y;
            float aa = max(fwidth(vUv.x * wx), .02);
            float e = smoothstep(.30 + aa, .22, ex) * step(6., vP.y) * (.55 + .45 * sin(vP.y * .16 - uTime * 1.4 + vM.y * 40.));
            e = max(e, smoothstep(.75 + aa, .55, ey));
            col += vE.rgb * e * vE.a * mix(1., .5, far);
          }
        }
        gl_FragColor = vec4(fogIt(col, vP), 1.);
      }`
  });
}

// ----------------------------------------------------------------- insegne
export function signMaterial(atlas) {
  return mat({
    uniforms: { uSign: { value: atlas } },
    vert: /* glsl */`
      attribute vec4 iPos, iSize, iUV, iAnim; attribute vec2 iRot; // iPos.w seme, iSize.w intensita, iAnim: modo, passo, n, strato
      varying vec2 vUv; varying vec3 vP, vN; varying float vFace; flat varying vec4 vA, vR, vW; flat varying vec2 vI;
      void main(){ vW = vec4(iSize.xy, iRot);
        vec3 q = position * iSize.xyz, n = normal; vFace = abs(n.z);
        q = vec3(q.x * iRot.x + q.z * iRot.y, q.y, -q.x * iRot.y + q.z * iRot.x);
        n = vec3(n.x * iRot.x + n.z * iRot.y, n.y, -n.x * iRot.y + n.z * iRot.x);
        vP = q + iPos.xyz; vN = n; vUv = uv; vA = iAnim; vR = iUV; vI = vec2(iPos.w, iSize.w);
        gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
      }`,
    frag: /* glsl */`
      uniform highp sampler2DArray uSign;
      varying vec2 vUv; varying vec3 vP, vN; varying float vFace; flat varying vec4 vA, vR, vW; flat varying vec2 vI;
      float cap(vec2 p, vec2 c, vec2 h, float r){ vec2 q = abs(p - c) - h + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
      vec3 inShop(vec2 u, float lod){ return pow(textureLod(uSign, vec3(vR.xy + clamp(u, .004, .996) * vR.zw, vA.w), lod).rgb, vec3(2.2)); }
      // vetrina: stanza vera dietro il vetro, con pareti, pavimento lucido e gente che si muove
      vec3 shopRoom(vec3 V, float dist, float sd){
        vec3 X = vec3(vW.z, 0., -vW.w), rd = vec3(dot(-V, X), -V.y, dot(-V, -vN)); rd.z = max(rd.z, .10); float W = vW.x, H = vW.y, top = .79 * H, D = vA.y; vec2 dr = (texture2D(uNoise, vec2(vUv.x * W * .33, vUv.y * .10 + uTime * .035)).rg - .5) * .05 * smoothstep(26., 8., dist); vec3 o = vec3(vUv * vW.xy + dr, 0.);
        vec3 t = vec3(((rd.x > 0. ? W : 0.) - o.x) / rd.x, ((rd.y > 0. ? top : 0.) - o.y) / rd.y, D / rd.z); float m = min(t.z, min(t.x, t.y)); vec3 q = o + rd * m, avg = inShop(vec2(.5,.45), 6.), c; float lod = clamp(log2(dist * .055), 0., 4.);
        if (m == t.z) c = inShop(vec2(q.x / W, q.y / H), lod); else if (m == t.x) c = inShop(vec2(rd.x > 0. ? .94 - q.z / D * .10 : .06 + q.z / D * .10, q.y / H), lod + 1.5) * (.42 + .4 * q.z / D);
        else if (rd.y > 0.) { float l = smoothstep(.36, .30, abs(fract(q.x / W * 4.) - .5)) * smoothstep(.12, .06, abs(fract(q.z / D * 2.) - .5)); c = avg * .55 + (avg + .35) * l * 1.6; }
        else c = avg * .34 * (.8 + .4 * step(.5, fract(q.x * .8)) * step(.5, fract(q.z * .8))) + inShop(vec2(q.x / W, (D - q.z) * .5 / H), 3.) * .34;
        c *= mix(1., .72 + .28 * q.z / D, .8);
        if (dist < 90.) for (int i = 0; i < 3; i++) { float s = float(i), h = h11(sd * 91. + s * 7.3), h2 = h11(sd * 37. + s * 3.1 + 5.); if (h > .62) continue; float z = D * (.38 + .15 * s), tt = z / rd.z; if (tt > m) continue; vec2 p = o.xy + rd.xy * tt; float w = uTime * (.05 + .05 * h2) + h * 30., x = W * (.5 + .38 * sin(w)), dir = cos(w); p.x -= x; float mv = smoothstep(.25, .7, abs(dir)) * step(.45, h2), st = uTime * 5. + h * 9.; p.y -= (h2 - .5) * .14 + .02 * sin(uTime * .8 + h * 20.) - .1;
          p.x += (p.y - .9) * .05 * sin(uTime * .7 + h * 12.); float leg = sin(st) * .16 * mv, b = min(min(length((p - vec2(0., 1.53)) * vec2(1.1, .95)) - .105, cap(p, vec2(0., 1.12), vec2(.185, .30), .13)), min(cap(p, vec2(.075 + leg * .5 * (.9 - p.y), .46), vec2(.075, .48), .06), cap(p, vec2(-.075 - leg * .5 * (.9 - p.y), .46), vec2(.075, .48), .06))); b = min(b, cap(p, vec2(.20 * sign(h2 - .5), 1.05), vec2(.05, .27), .05));
          float aa = max(dist * .0016, .006), k = smoothstep(aa, -aa, b); vec3 cl = .62 * (p.y > 1.58 || p.y > 1.42 && abs(p.x) > .085 ? vec3(.02) : p.y > 1.42 ? vec3(.40,.25,.18) : p.y > .86 ? mix(vec3(.06,.08,.14), vec3(h, fract(h * 7.), fract(h * 13.)) * .5, .55) : vec3(.03,.032,.045)); c = mix(c, cl * (avg * 1.2 + .05) + avg * .16 * smoothstep(-.045, .0, b), k); }
        // montanti e davanzale
        float n = vA.z, fx = abs(fract(vUv.x * n + .5) - .5) * W / n, fa = max(dist * .0016, .004), fr = max(smoothstep(.045 + fa, .045 - fa, fx), smoothstep(.13 + fa, .13 - fa, vUv.y * H)); fr = max(fr, smoothstep(.05 + fa, .05 - fa, top - vUv.y * H)); return mix(c, vec3(.045,.048,.055) * lightAt(vP, vN) + avg * .03, fr); }
      void main(){
        vec3 col; float a = 1.;
        if (vFace > .5) {
          vec2 uv = vUv; float I = vI.y, sd = vI.x;
          vec2 gx = dFdx(vUv) * vR.zw, gy = dFdy(vUv) * vR.zw;
          vec4 R = vR;
          if (vA.x > 2.5 && vA.x < 3.5) { // maxischermo
            float per = 7., k = floor(uTime / per + sd * 9.), tr = fract(uTime / per + sd * 9.);
            float g = step(.965, tr) + step(tr, .012);
            float row = floor(uv.y * 26.);
            uv.x = fract(uv.x + g * (h21(vec2(row, floor(uTime * 24.))) - .5) * .35);
            R.x += vA.y * (mod(k + floor(sd * 50.), vA.z));
            uv.y = clamp(uv.y + .006 * sin(uTime * .7 + uv.x * 3.), 0.003, .997);
          }
          vec4 t = textureGrad(uSign, vec3(R.xy + uv * R.zw, vA.w), gx, gy);
          a = t.a; col = pow(t.rgb, vec3(2.2));
          if (vA.x > .5 && vA.x < 1.5) { float q = h11(floor(uTime * 17.) + sd * 91.); float bad = step(.55, sin(uTime * .37 + sd * 40.)); I *= mix(1., step(.35, q) * .9 + .1, bad); }
          else if (vA.x > 1.5 && vA.x < 2.5) I *= .72 + .28 * sin(uTime * (1.2 + sd * 3.) + sd * 30.);
          else if (vA.x > 2.5 && vA.x < 3.5) {
            vec2 px = vUv * vec2(150., 150.); float fd = smoothstep(.35,.9, max(fwidth(px.x), fwidth(px.y)));
            float dots = smoothstep(.62,.25, length(fract(px) - .5)); col *= mix(.35 + 1.5 * dots, 1., fd);
            col *= .92 + .08 * sin(vUv.y * 300. - uTime * 9.); I *= smoothstep(0., .02, vUv.x) * smoothstep(1., .98, vUv.x);
          }
          if (vA.x > 3.5) { // vetrina: vetro bagnato e parallasse leggera
            vec3 V = normalize(cameraPosition - vP); vec3 Rr = reflect(-V, vN); float fr = .05 + .95 * pow(1. - max(dot(V, vN), 0.), 4.);
            float ds = length(cameraPosition - vP); if (vA.y > .1 && uv.y < .785) col = shopRoom(V, ds, sd); else if (vA.y < .1) col += col * lightAt(vP, vN) * 1.3; col = col * I + envAt(vP, Rr) * fr * .8;
          } else {
            vec3 al = col; col = col * I + al * lightAt(vP, vN) * .25;
          }
          if (a < .4 || vP.y > uCutH + 1.4) discard;
        } else {
          if (vP.y > uCutH + 1.4) discard;
          col = vec3(.05,.052,.06) * lightAt(vP, vN) * 1.6;
        }
        gl_FragColor = vec4(fogIt(col, vP), 1.);
      }`
  });
}

// ----------------------------------------------------------------- arredi (colori ai vertici)
export function propMaterial(extra = {}) {
  return mat({
    vert: /* glsl */`
      attribute vec4 aCol, aKind; varying vec3 vP, vN, vC; varying float vE, vPap;
      float sig(float axis, float ph, float lamp){
        float t = mod(uTime + ph * ${SIGNAL_CYCLE.toFixed(1)} + axis * ${(SIGNAL_CYCLE / 2).toFixed(1)}, ${SIGNAL_CYCLE.toFixed(1)});
        float s = t < 9.5 ? 0. : t < 11.5 ? 1. : 2.; return abs(s - lamp) < .5 ? 1. : .015; }
      void main(){
        vP = (modelMatrix * vec4(position, 1.)).xyz; vN = normalize(mat3(modelMatrix) * normal); vC = pow(aCol.rgb, vec3(2.2)); vE = aCol.a * 8.; vPap = 0.;
        float k = floor(aKind.x * 255. + .5), p = aKind.y;
        if (k == 1.) vE *= sig(floor(aKind.z * 255. + .5), p, floor(aKind.w * 255. + .5));   // semaforo
        else if (k == 2.) vE *= .3 + .7 * step(.5, fract(uTime * .5 + p));                    // lampeggio lento
        else if (k == 3.) { vE *= .86 + .09 * sin(uTime * 3. + p * 40.) + .05 * sin(uTime * 11. + p * 90.); if (aKind.z > .002) { vPap = 1.; float a = uTime * 1.25 + p * 60.; vP += vec3(sin(a), 0., cos(a * .83)) * .055; } }   // lanterna di carta mossa dal vento
        else if (k == 5.) vE *= .22 + 1.1 * smoothstep(.0, .25, fract(uTime * 1.9 - p)) * smoothstep(.75, .4, fract(uTime * 1.9 - p));   // onda
        else if (k == 6.) vE *= step(p * 10. - .5, uCount) * step(0., uCount) ;  // semaforo di partenza
        else if (k == 7.) vE *= step(.5, fract(uTime * 1.1 + p));
        else if (k == 4.) { vec3 q = vec3(sin(uTime * 1.3 + p * 60.), 0., cos(uTime * 1.1 + p * 50.)) * .05; vP += q; }
        gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
      }`,
    frag: /* glsl */`
      varying vec3 vP, vN, vC; varying float vE, vPap;
      void main(){
        if (vP.y > uCutH + 1.6 || dot(vec4(vP, 1.), uClip) < 0.) discard;
        vec3 N = normalize(vN) * (gl_FrontFacing ? 1. : -1.), V = normalize(cameraPosition - vP);
        float fr = .04 + .5 * pow(1. - max(dot(V, N), 0.), 4.);
        vec3 col = vC * lightAt(vP, N) * 1.3 + envAt(vP, reflect(-V, N)) * fr * .5 + vC * vE * (vPap > .5 ? mix(1., (.30 + .95 * pow(abs(dot(N, V)), 1.3)) * (.86 + .14 * step(.22, fract(vP.y * 15.))), smoothstep(60., 14., length(cameraPosition - vP))) : 1.);
        gl_FragColor = vec4(fogIt(col, vP), 1.);
      }`, side: THREE.DoubleSide, ...extra
  });
}
