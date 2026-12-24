// Cielo basso, pioggia, schizzi, carpe olografiche, treno e veicoli in volo.

import * as THREE from 'three';
import { rng } from './config.js';
import { mat, propMaterial } from './shaders.js';
import { MIR } from './ground.js';
import { Bag } from './bag.js';
import { RAIL, bounds, roads } from './layout.js';

export const RAIN = { uOff: { value: new THREE.Vector3() }, uCen: { value: new THREE.Vector3() }, uRel: { value: new THREE.Vector3(0, -20, 0) }, uPx: { value: 0.001 }, uAmt: { value: 1 } };
const BOX = new THREE.Vector3(46, 26, 46), WIND = new THREE.Vector3(2.4, -21, 1.3);

export function buildSky() {
  const m = mat({ side: THREE.BackSide, depthWrite: false, vert: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * viewMatrix * vec4(position * 900. + cameraPosition, 1.); }',
    frag: `varying vec3 vD; void main(){ vec3 d = normalize(vD); float up = max(d.y, 0.); vec2 q = d.xz / (up + .16);
      float a = texture2D(uNoise, q * .045 + uTime * .0016).g, b = texture2D(uNoise, q * .13 - uTime * .0028).b; float cl = smoothstep(.28,.72, a * .72 + b * .34);
      vec3 low = uHaze * .42 + vec3(.004,.007,.014) + neonAt(cameraPosition + vec3(d.x,0.,d.z) * 90., 5.5) * .15;
      vec3 c = mix(low, vec3(.006,.009,.018) + uHaze * .10, smoothstep(0.,.55,up)); float out1 = smoothstep(750., 1000., max(abs(cameraPosition.x), abs(cameraPosition.z))); if (out1 > 0.) { float to = max(dot(normalize(d.xz + 1e-5), normalize(-cameraPosition.xz)), 0.); c += out1 * (vec3(.20,.07,.17) * pow(to, 5.) + vec3(.03,.05,.09) * pow(to, 2.)) * exp(-up * 6.5) * (.7 + .8 * cl) * .55 + out1 * uAmb * .10 * (1. - up); } c += (uHaze * .26 + vec3(.008,.008,.014)) * cl * smoothstep(.02,.35,up) * (1. - .55 * up);
      if (out1 > 0.) { float rim = smoothstep(.30,.62, a) * smoothstep(.80,.50, a), hi = smoothstep(.0, .12, up); vec2 wq = q + (vec2(b, a) - .5) * 1.6; float b2 = texture2D(uNoise, wq * .017 - uTime * .0009).r * .50 + texture2D(uNoise, wq * .047 + uTime * .0012).g * .30 + texture2D(uNoise, wq * .15 - uTime * .002).b * .20, dk = smoothstep(.30, .72, b2); c = mix(c, c * .62, out1 * dk); c += out1 * hi * (uAmb * .22 + uHaze * .16 + vec3(.010,.014,.024)) * (rim * rim * 1.1 + cl * .12) * (1. - .68 * dk) * (1. - .5 * up); } float bolt = uFlash * (.25 + 1.7 * cl * smoothstep(.1,.5,a)); c += bolt * vec3(.36,.44,.68); gl_FragColor = vec4(c, 1.); }` });
  const o = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), m); o.frustumCulled = false; o.renderOrder = -10; return o;
}

export function buildRain(quality) {
  const R = rng(3), g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const a = new Float32Array(quality.rain * 4); for (let i = 0; i < a.length; i++) a[i] = R(); g.setAttribute('iA', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = quality.rain;
  const m = mat({ uniforms: RAIN, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vert: `attribute vec4 iA; uniform vec3 uOff, uCen, uRel; uniform float uPx, uAmt; varying vec3 vC; varying vec2 vQ; const vec3 B = vec3(${BOX.x.toFixed(1)}, ${BOX.y.toFixed(1)}, ${BOX.z.toFixed(1)});
      void main(){ vec3 p = uCen + (fract(iA.xyz + uOff - uCen / B) - .5) * B; float L = clamp(length(uRel) * .021, .25, 1.5) * (.6 + .8 * iA.w); vec3 dir = normalize(uRel);
        vec3 q = p - dir * L * position.y; vec3 v = q - cameraPosition; float d = length(v); vec3 s = normalize(cross(dir, v)); float w0 = .0055 + .004 * iA.w, w = max(w0, d * uPx * .75); q += s * w * position.x;
        float inside = smoothstep(.5,.40, abs(fract(iA.x + uOff.x - uCen.x / B.x) - .5)) * smoothstep(.5,.40, abs(fract(iA.z + uOff.z - uCen.z / B.z) - .5));
        vec3 l = p - uHeadP; float hd = length(l); float cone = smoothstep(.86,.985, dot(l / max(hd,.1), uHeadD)); 
        vC = (neonAt(p, 1.) * exp(-aground(p) * .05) * .62 + skyTone(.3) * 1.7 + vec3(.016,.018,.022) + vec3(1.,.95,.86) * uHead * cone * .55 / (1. + hd * hd * .016)) * min(1., w0 / w) * inside * smoothstep(.6, 2.2, d) * step(iA.w, uAmt) * mix(1., .40, smoothstep(23., 58., length(uRel))); vQ = position.xy; gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.); if (p.y < textureLod(uGroundH, p.xz * uLandInv + .5, 0.).r - .4) gl_Position = vec4(2.,2.,2.,1.); }`,
    frag: 'varying vec3 vC; varying vec2 vQ; void main(){ gl_FragColor = vec4(vC * (1. - abs(vQ.x)) * smoothstep(0.,.25,vQ.y) * smoothstep(1.,.4,vQ.y) * 2.1, 1.); }' });
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 20; o.layers.set(1); return o;
}

export function buildSplash(quality) {
  const R = rng(4), g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const a = new Float32Array(quality.splash * 4); for (let i = 0; i < a.length; i++) a[i] = R(); g.setAttribute('iA', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = quality.splash;
  const m = mat({ uniforms: { ...RAIN, uPlane: MIR.uPlane }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vert: `attribute vec4 iA; uniform vec4 uPlane; uniform vec3 uCen; varying vec3 vC; varying vec3 vQ; void main(){ float k = uTime * 3.4 + iA.w * 11., ph = fract(k), id = floor(k); vec2 r = h22(iA.xy * 91.7 + id); vec2 c = uCen.xz; vec2 p2 = c + (fract(r - c / 40.) - .5) * 40.; vec3 p = vec3(p2.x, .02 - (uPlane.x * p2.x + uPlane.z * p2.y + uPlane.w) / uPlane.y, p2.y);
        vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]); float s = .025 + .05 * ph; vec3 q = p + right * position.x * s + vec3(0., position.y * (.02 + .09 * sin(ph * 3.14)), 0.); vC = (neonAt(p, .5) * .8 + skyTone(.3) + headAt(p, vec3(0.,1.,0.)) * .7) * (1. - ph); vQ = vec3(position.xy, ph); gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.); }`,
    frag: 'varying vec3 vC, vQ; void main(){ float x = abs(vQ.x), y = vQ.y; float c = exp(-x * x * 9.) * exp(-y * 3.2) * 1.3 + exp(-(x - .55) * (x - .55) * 60. - (y - .55) * (y - .55) * 14.) * .7; gl_FragColor = vec4(vC * c * .8, 1.); }' });
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 19; o.layers.set(1); return o;
}

// Due carpe di luce che nuotano sopra la piazza: il corpo segue la traiettoria punto per punto.
export function buildKoi(c) {
  const S = 56, A = 18, p = [], ix = [];
  for (let i = 0; i <= S; i++) for (let j = 0; j <= A; j++) { const s = i / S, a = j / A * Math.PI * 2; p.push(s, a, 0); }
  for (let i = 0; i < S; i++) for (let j = 0; j < A; j++) { const q = i * (A + 1) + j, w = q + A + 1; ix.push(q, w, w + 1, q, w + 1, q + 1); }
  // pinne: z = 1 pettorali, 2 dorsale
  for (const sd of [-1, 1]) for (let i = 0; i < 9; i++) { const b = p.length / 3; const u0 = i / 9, u1 = (i + 1) / 9; for (const [u, r] of [[u0, 0], [u1, 0], [u1, 1], [u0, 1]]) p.push(u, r, sd); ix.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  for (let i = 0; i < 12; i++) { const b = p.length / 3; for (const [u, r] of [[i / 12, 0], [(i + 1) / 12, 0], [(i + 1) / 12, 1], [i / 12, 1]]) p.push(u, r, 2); ix.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.setAttribute('iK', new THREE.InstancedBufferAttribute(new Float32Array([0, 1, 0.5, 0, 0.27, 0.6]), 2)); g.instanceCount = 3;
  const m = mat({ uniforms: { uC: { value: new THREE.Vector3(c.x, 0, c.z) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vert: `attribute vec2 iK; uniform vec3 uC; varying vec3 vP, vN, vQ; varying float vK;
      vec3 path(float t){ float a = t * .105 + iK.x * 6.2832, r = 12.5 + 3. * sin(a * 2. + iK.x * 9.); return uC + vec3(cos(a) * r, 17. + iK.x * 9. + 3.2 * sin(a * 1.5 + iK.x * 5.), sin(a) * r); }
      vec3 body(float s, vec2 o){ float t = uTime * 1.35 - s * 13.; vec3 c = path(t), f = normalize(path(t + .4) - path(t - .4)), sd = normalize(cross(vec3(0.,1.,0.), f)), up = cross(f, sd); c += sd * sin(uTime * 3.1 - s * 7.) * .85 * s * s; return c + sd * o.x + up * o.y; }
      vec2 prof(float s){ float b = pow(sin(3.1416 * pow(clamp(s * 1.12, 0., 1.), .60)), .8); float w = 1.55 * b + .05, h = 1.9 * b + .30; float tl = smoothstep(.80, 1., s); h = mix(h, 2.7, tl); w = mix(w, .03, smoothstep(.72,.9,s)); return vec2(w, h); }
      void main(){ vec3 q; vec2 e; vQ = position; vK = iK.y;
        if (position.z == 0.) { vec2 r = prof(position.x); e = vec2(sin(position.y), cos(position.y)); q = body(position.x, e * r); vec3 q2 = body(position.x, e * r * 1.05); vN = normalize(q2 - q + 1e-4); }
        else if (position.z == 2.) { float s = .26 + position.x * .36; vec2 r = prof(s); q = body(s + position.y * .05, vec2(0., r.y * .92 + position.y * 1.5 * sin(3.1416 * pow(position.x, .6)))); vN = vec3(0.,1.,0.); }
        else { float s = .24 + position.x * .10 + position.y * .11; vec2 r = prof(.27); float fl = sin(uTime * 2.2 + iK.x * 20.) * .5; q = body(s, vec2(position.z * (r.x * .85 + position.y * 2.9 * sqrt(position.x + .1)), -.7 + position.y * (fl - .7))); vN = vec3(0.,1.,0.); }
        vP = q; gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.); }`,
    frag: `varying vec3 vP, vN, vQ; varying float vK; void main(){ vec3 v = cameraPosition - vP; float d = length(v); float fr = pow(1. - abs(dot(normalize(vN), v / d)), 1.6);
      float s = vQ.x; vec3 A = vec3(.10,.85,1.), B = mix(vec3(1.,.55,.10), vec3(1.,.16,.12), step(.5, vK)); float spot = smoothstep(.50,.58, texture2D(uNoise, vec2(s * .55 + vK * .37, vQ.y * .055 + .2)).g); vec3 c = mix(A, B, vQ.z == 0. ? spot * smoothstep(.08,.14,s) : .25);
      float sc = 0.; if (vQ.z == 0.) { vec2 q = vec2(s * 30., vQ.y * 2.865); q.y += .5 * mod(floor(q.x), 2.); vec2 f = fract(q) - .5; sc = smoothstep(.10,.0, abs(length(f + vec2(.25,0.)) - .5)) * smoothstep(.9,.8,s) * smoothstep(.12,.2,s); vec2 ey = vec2(s - .075, abs(sin(vQ.y)) - .93); sc += 2.5 * smoothstep(.02,.0, abs(length(ey * vec2(3.,.8)) - .035)); } else sc = smoothstep(.25,.0, abs(fract(vQ.x * 9.) - .5)) * .5;
      float ray = smoothstep(.8,1.,s) * smoothstep(.3,.0, abs(fract(vQ.y * 5.) - .5)) * .5; float scan = .62 + .38 * sin(vP.y * 16. - uTime * 7.); float gl = step(.985, h21(vec2(floor(vP.y * 3.), floor(uTime * 11.)))); 
      float I = (.16 + fr * 1.15 + sc * .5 + ray) * scan * (1. + gl * 2.) * (.9 + .1 * sin(uTime * 23.)); gl_FragColor = vec4(c * I * .85 * exp(-pow(d * uFogD, 1.3)), 1.); }` });
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 8; return o;
}

// Traffico aereo: scie luminose sopra i viali
export function buildAir() {
  const R = rng(66), n = 130, a = new Float32Array(n * 4), b = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { const ax = R.chance(0.5) ? 1 : 0, rd = R.pick(roads[ax].filter(r => r.avenue || R.chance(0.3))), dir = R.chance(0.5) ? 1 : -1; a.set([ax, rd.c + dir * R.range(3, 9), 34 + R.int(0, 5) * 15 + R() * 3, R()], i * 4); b.set([dir * R.range(17, 34), R(), 0, 0], i * 4); }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('iA', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(b, 4)); g.instanceCount = n;
  const m = mat({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vert: `attribute vec4 iA, iB; varying vec2 vQ; varying vec3 vC; varying float vF; void main(){ float s = (fract(iA.w + uTime * iB.x / 1100.) - .5) * 1100.; vec3 d = iA.x > .5 ? vec3(0.,0.,sign(iB.x)) : vec3(sign(iB.x),0.,0.); vec3 p = iA.x > .5 ? vec3(iA.y, iA.z, s) : vec3(s, iA.z, iA.y); p.y += sin(uTime * .5 + iB.y * 30.) * .8;
        vec3 v = p - cameraPosition; float D = length(v); vec3 sd = normalize(cross(d, v)); float w = max(.75, D * .004); vec3 q = p - d * (position.y * 7. - 1.5) + sd * position.x * w; vQ = position.xy; vF = dot(d, normalize(-v)); vC = vec3(1.) * exp(-pow(D * uFogD * .75, 1.2)); gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.); }`,
    frag: `varying vec2 vQ; varying vec3 vC; varying float vF; void main(){ vec3 c = mix(vec3(1.,.08,.05), vec3(.85,.95,1.), smoothstep(-.15,.15,vF)); float a = pow(1. - abs(vQ.x), 3.) * (vF > 0. ? smoothstep(.5,.0,vQ.y) : smoothstep(.2,.9,vQ.y) * smoothstep(1.,.92,vQ.y)); gl_FragColor = vec4(c * a * 2.4 * vC, 1.); }` });
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 7; return o;
}

export function buildTrains() {
  const list = [];
  for (const dir of [-1, 1]) {
    const bag = new Bag(), y = RAIL.y, L = 13.4, cars = 4; bag.setKind();
    for (let k = 0; k < cars; k++) { const z = (k - (cars - 1) / 2) * (L + 0.7); bag.box(0, y + 0.25, z, 2.7, 0.9, L, 0x8d97a2, 0, 0, 'nsewb'); bag.box(0, y + 1.15, z, 2.6, 1.25, L - 0.2, 0xeaf4ff, 0.75, 0, 'nsew'); bag.box(0, y + 2.4, z, 2.7, 0.6, L, 0x8d97a2); bag.box(0, y + 0.95, z, 2.76, 0.16, L, dir > 0 ? 0xff2d5a : 0x19dfff, 3.2, 0, 'ew');
      for (let q = -L / 2 + 0.6; q < L / 2; q += 1.62) bag.box(0, y + 1.15, z + q, 2.66, 1.25, q % 3 < 0.4 ? 0.5 : 0.22, 0x3a4048, 0, 0, 'ew'); for (let q = 0; q < 11; q++) bag.box((q % 2 ? 1 : -1) * 0.95, y + 1.2, z - L / 2 + 1.2 + q * 1.1, 0.4, 0.85 + (q * 7 % 5) * 0.06, 0.42, 0x15131a, 0, 0, 'ew'); }
    const e = (cars / 2) * (L + 0.7) - 0.35; for (const s of [-1, 1]) { bag.box(0, y + 1.2, s * e, 2.2, 1.1, 0.08, 0x0a0c10); for (const o of [-0.95, 0.95]) bag.box(o, y + 0.55, s * (e + 0.03), 0.34, 0.18, 0.06, s === dir ? 0xffffff : 0xff2010, 8); }
    const g = bag.geometry(); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, y, 0), 36); const o = new THREE.Mesh(g, propMaterial()); o.position.x = RAIL.road.c + dir * 1.9; list.push({ o, dir, s: dir > 0 ? 0.1 : 0.55, speed: 19 });
  }
  return { objs: list.map(t => t.o), update(dt) { const L = bounds.z1 - bounds.z0 + 520; for (const t of list) { t.s = (t.s + dt * t.speed / L) % 1; t.o.position.z = t.dir * (t.s - 0.5) * L; } }, near(p) { let d = 1e9; for (const t of list) d = Math.min(d, Math.hypot(t.o.position.x - p.x, 9 - p.y, Math.max(0, Math.abs(t.o.position.z - p.z) - 27))); return d; } };
}

const off = new THREE.Vector3(), fwd = new THREE.Vector3();
// vento e quantità di pioggia cambiano col meteo
export function wind(k) { WIND.x = 2.4 * k; WIND.z = 1.3 * k; WIND.y = -21 - 2.5 * Math.min(2, k); }
export function updateRain(dt, camera, camVel, height) {
  off.x = (off.x + WIND.x * dt / BOX.x) % 1; off.y = (off.y + WIND.y * dt / BOX.y) % 1; off.z = (off.z + WIND.z * dt / BOX.z) % 1; RAIN.uOff.value.copy(off);
  camera.getWorldDirection(fwd); RAIN.uCen.value.copy(camera.position).addScaledVector(fwd, 14); RAIN.uRel.value.copy(WIND).sub(camVel); RAIN.uPx.value = 2 * Math.tan(camera.fov * Math.PI / 360) / height;
}
