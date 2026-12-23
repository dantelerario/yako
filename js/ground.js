// Asfalto bagnato: riflesso planare deformato da pozzanghere e cerchi di pioggia, segnaletica, marciapiedi.

import * as THREE from 'three';
import { mat } from './shaders.js';
import { roads, blocks, bounds, N, RIM_SW } from './layout.js';

// uniform condivisi fra asfalto di città e strade del mondo
export const MIR = { uRefl: { value: null }, uReflM: { value: new THREE.Matrix4() }, uTaps: { value: 5 }, uPlane: { value: new THREE.Vector4(0, 1, 0, 0) } };
export const REFLECT_LAYER = 1; // oggetti visibili solo nel passaggio principale

function stopTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 512; const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, 128, 512); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '900 112px "Zen Kaku Gothic New","Noto Sans CJK JP","Hiragino Kaku Gothic ProN","Yu Gothic",sans-serif';
  [...'止まれ'].forEach((t, i) => { g.save(); g.translate(64, 85 + i * 171); g.scale(1, 1.42); g.fillText(t, 0, 0); g.restore(); });
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t;
}

export function buildGround(quality) {
  const pos = [], inf = [], len = [], nor = [], idx = [];
  const quad = (p, uv, hw, kind, L, n = [0, 1, 0]) => {
    const b = pos.length / 3;
    for (let k = 0; k < 4; k++) { pos.push(...p[k]); inf.push(uv[k][0], uv[k][1], hw, kind); len.push(L); nor.push(...n); }
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  };
  // rettangolo orizzontale; u attraversa la strada, v la percorre
  const flat = (x0, x1, z0, z1, y, axis, c, hw, kind) => {
    const P = [[x0, y, z0], [x0, y, z1], [x1, y, z1], [x1, y, z0]];
    const L = axis === 1 ? z1 - z0 : x1 - x0;
    quad(P, P.map(([x, , z]) => axis === 1 ? [x - c, z - z0] : [z - c, x - x0]), hw, kind, L);
  };
  for (let a = 0; a < 2; a++) for (const r of roads[a]) {
    const cross = roads[1 - a];
    for (let k = 0; k < N - 1; k++) {
      const s0 = cross[k].c + cross[k].hw, s1 = cross[k + 1].c - cross[k + 1].hw;
      const kind = r.median ? 0.3 : r.avenue ? 0.2 : 0.1;
      if (a === 1) flat(r.c - r.hw, r.c + r.hw, s0, s1, 0, 1, r.c, r.hw, kind);
      else flat(s0, s1, r.c - r.hw, r.c + r.hw, 0, 0, r.c, r.hw, kind);
    }
  }
  for (const v of roads[1]) for (const h of roads[0]) flat(v.c - v.hw, v.c + v.hw, h.c - h.hw, h.c + h.hw, 0, 1, v.c, v.hw, 1);
  const slab = (r, kind) => {
    const y = 0.15;
    flat(r.x0, r.x1, r.z0, r.z1, y, 1, r.x0, 1, kind);
    const side = (ax, az, bx, bz, n) => { const L = Math.hypot(bx - ax, bz - az); quad([[ax, 0, az], [bx, 0, bz], [bx, y, bz], [ax, y, az]], [[0, 0], [L, 0], [L, y], [0, y]], 1, 3, L, n); };
    side(r.x1, r.z0, r.x0, r.z0, [0, 0, -1]); side(r.x0, r.z1, r.x1, r.z1, [0, 0, 1]);
    side(r.x0, r.z0, r.x0, r.z1, [-1, 0, 0]); side(r.x1, r.z1, r.x1, r.z0, [1, 0, 0]);
  };
  for (const b of blocks) {
    slab(b.outer, b.kind === 'city' ? 2 : b.kind === 'plaza' ? 5 : 6);
    if (b.alley) flat(b.alley.x0, b.alley.x1, b.alley.z0, b.alley.z1, 0.158, b.alley.axis, b.alley.c, b.alley.w / 2, 4);
  }
  const B = bounds, s = 101;
  slab({ x0: B.x0 - s, x1: B.x1 + s, z0: B.z0 - s, z1: B.z0 }, 2); slab({ x0: B.x0 - s, x1: B.x1 + s, z0: B.z1, z1: B.z1 + s }, 2);
  slab({ x0: B.x0 - s, x1: B.x0, z0: B.z0, z1: B.z1 }, 2); slab({ x0: B.x1, x1: B.x1 + s, z0: B.z0, z1: B.z1 }, 2);

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aInf', new THREE.Float32BufferAttribute(inf, 4)); g.setAttribute('aLen', new THREE.Float32BufferAttribute(len, 1)); g.setIndex(idx);

  MIR.uTaps.value = quality.taps; const uniforms = { ...MIR, uStop: { value: stopTexture() } };
  const m = mat({
    uniforms, side: THREE.DoubleSide,
    vert: /* glsl */`
      attribute vec4 aInf; attribute float aLen; uniform mat4 uReflM;
      varying vec3 vP, vN; varying vec4 vI, vR; varying float vL;
      void main(){ vP = position; vN = normal; vI = aInf; vL = aLen; vR = uReflM * vec4(position, 1.); gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`,
    frag: /* glsl */`
      uniform sampler2D uRefl, uStop; uniform int uTaps; uniform float uFlood; uniform vec4 uPools[4];
      varying vec3 vP, vN; varying vec4 vI, vR; varying float vL;
      vec2 ripple(vec2 p, float sp){
        vec2 c = floor(p); float h = h21(c), k = uTime * sp + h * 7., ph = fract(k);
        vec2 d = fract(p) - .5 - (h22(c + floor(k)) - .5) * .5; float r = length(d) + 1e-4, w = r - ph * .42;
        return d / r * sin(w * 70.) * exp(-abs(w) * 24.) * (1. - ph) * step(r, .5);
      }
      float line(float x, float c, float w, float aa){ return smoothstep(w * .5 + aa, w * .5 - aa, abs(x - c)); }
      void main(){
        float kind = vI.w, dist = length(vP - cameraPosition);
        vec3 V = (cameraPosition - vP) / dist;
        vec4 n1 = texture2D(uNoise, vP.xz * .23), n2 = texture2D(uNoise, vP.xz * .019), n3 = texture2D(uNoise, vP.xz * .9);
        float mark = 0., wet = .55, u = vI.x, v = vI.y, hw = vI.z, au = abs(u);
        vec3 al;
        float aaU = max(fwidth(u), .004), aaV = max(fwidth(v), .004);
        float pud = smoothstep(.50 - .10 * uFlood,.60 - .08 * uFlood, n2.g * .72 + n1.a * .2 + n1.g * .12), deep = 0.; for (int i = 0; i < 4; i++) if (uPools[i].z > .5) { float q = length(vP.xz - uPools[i].xy) + (n2.b - .5) * 5. + (n1.g - .5) * 1.6; deep = max(deep, smoothstep(uPools[i].z, uPools[i].z - 1.6, q)); } if (kind > 1.5) deep *= .0;
        if (kind < .95) { // carreggiata
          al = vec3(.018,.019,.022) * (.65 + .7 * n3.r * smoothstep(40., 8., dist) + .3 * n1.b);
          float ends = min(v, vL - v);
          float body = step(7.4, ends);
          float dash = smoothstep(.5 + aaV * .12, .5 - aaV * .12, abs(fract(v / 9.) - .5) * 2.);
          if (kind < .15) { mark = line(u, 0., .16, aaU) * body * step(fract(v / 6.), .55); mark = max(mark, line(au, hw - .55, .13, aaU) * step(5.6, ends)); }
          else if (kind < .25) { mark = max(line(au, .14, .12, aaU) * body, line(au, 3.65, .14, aaU) * dash * body); mark = max(mark, line(au, hw - .45, .15, aaU) * step(5.6, ends)); }
          else { mark = max(line(au, 5.3, .14, aaU) * dash * body, max(line(au, hw - .45, .15, aaU), line(au, 1.55, .14, aaU)) * step(5.6, ends)); if (au < 1.42 && ends > 7.) { al = vec3(.06,.055,.05); } }
          // strisce e linea d'arresto
          float zebra = step(1.1, ends) * step(ends, 4.9) * smoothstep(.27 + aaU, .27 - aaU, abs(fract(u / .95) - .5)) * step(au, hw - .4);
          mark = max(mark, zebra);
          float inSide = v < vL * .5 ? -1. : 1.; // chi arriva all'estremo v=L tiene la sinistra
          mark = max(mark, line(ends, 6.35, .42, aaV) * step(kind > .25 ? 1.5 : .2, u * inSide * uAx()) * step(au, hw - .5));
          if (kind < .15 && ends > 7.2 && ends < 14.2) {
            float side = u * inSide * uAx(); vec2 q = vec2((side - 1.9) / 1.7 + .5, (ends - 7.2) / 7.);
            if (q.x > 0. && q.x < 1.) mark = max(mark, texture2D(uStop, 1. - q).r);
          }
          mark *= .55 + .45 * smoothstep(.3,.62, n1.b + n3.r * .18);
          float rut = exp(-25. * (fract(au / 3.5 + .27) - .5) * (fract(au / 3.5 + .27) - .5));
          pud = max(pud, .45 * rut * smoothstep(.42,.6, n1.g));
        } else if (kind < 1.5) al = vec3(.018,.019,.022) * (.65 + .6 * n3.r + .3 * n1.b);
        else if (kind < 2.5) { // marciapiede
          vec2 q = vP.xz / .9; vec2 f = abs(fract(q) - .5); float aa = max(fwidth(q.x), fwidth(q.y));
          float jo = smoothstep(.5 - .03 - aa, .5 - .01, max(f.x, f.y)) * smoothstep(.6,.2,aa);
          al = vec3(.044,.043,.043) * (.6 + .5 * h21(floor(q)) + .3 * n1.b) * (1. - .6 * jo); pud *= .75;
        } else if (kind < 3.5) { al = vec3(.10,.098,.09); pud = 0.; }
        else if (kind < 4.5) { vec2 q = vec2(u / .6, v / .3 + step(1., mod(floor(u / .6), 2.)) * .5); vec2 f = abs(fract(q) - .5); al = vec3(.045,.040,.038) * (.5 + .8 * h21(floor(q))) * (1. - .5 * smoothstep(.42,.5,max(f.x,f.y)) * smoothstep(40.,10.,dist)); }
        else if (kind < 5.5) { vec2 q = vP.xz / 1.6; vec2 f = abs(fract(q) - .5); al = mix(vec3(.05,.052,.06), vec3(.09,.09,.1), step(.5, h21(floor(q)))) * (1. - .5 * smoothstep(.46,.5,max(f.x,f.y))); }
        else { al = vec3(.060,.056,.048) * (.5 + .9 * n3.r) ; pud *= .8; }
        pud = max(pud, deep); mark *= 1. - .72 * deep; al *= 1. - .55 * deep;
        al = mix(al, vec3(.42,.43,.42), mark);

        vec3 N = vN;
        float near = smoothstep(46., 6., dist);
        vec2 mic = (n3.rg - .5) * .10 + (texture2D(uNoise, vP.xz * 2.7 + .3).rb - .5) * .10;
        vec2 rip = vec2(0.);
        if (near > .01 && vN.y > .5) rip = (ripple(vP.xz * 1.9, 1.1) + ripple(vP.xz * 2.7 + 5.3, 1.4) + ripple(vP.xz * 3.9 + 1.7, 1.7)) * near;
        vec2 wav = (texture2D(uNoise, vP.xz * .16 + uTime * .013).gb + texture2D(uNoise, vP.xz * .13 - uTime * .011).bg - 1.) * .05;
        vec2 dn = mix(mic * near + wav, wav * (.5 + 1.5 * deep) + rip * (.28 + .3 * deep), pud);
        if (vN.y > .5) N = normalize(vec3(dn.x, 1., dn.y));

        vec3 lit = lightAt(vP, N);
        vec3 col = al * lit * 1.5;
        if (vN.y > .5) {
          vec2 uv = vR.xy / vR.w; uv += dn * vec2(.55, .9) / (1. + dist * .035);
          float rough = mix(.62, .06, pud); rough *= 1. - .2 * mark;
          vec3 r = vec3(0.); float tw = 0.; float j = (h21(gl_FragCoord.xy) - .5) * .8;
          for (int i = 0; i < 7; i++) {
            if (i >= uTaps) break;
            float t = (float(i) + .5 + j) / float(uTaps) - .5, w = 1. - abs(t) * 1.3;
            vec2 q = uv + vec2(t * rough * .012, t * rough * .30);
            r += min(textureLod(uRefl, clamp(q, .002, .998), rough * 3.6).rgb, 9.) * w; tw += w;
          }
          r /= tw;
          float nv = max(dot(V, vec3(0.,1.,0.)), 0.), fr = .05 + .95 * pow(1. - nv, 3.6);
          float k = mix(.17, .90, fr) * mix(.55, 1.12, pud); if (kind > 1.5) k *= .72;
          k *= 1. - .35 * mark;
          col += r * k * (1. + .55 * deep); { float foam = smoothstep(.0, .5, deep) * smoothstep(1., .5, deep); col += lit * foam * .16 * (.4 + n3.r); if (deep > .01) { float wv = texture2D(uNoise, vP.xz * .07 + vec2(uTime * .02, -uTime * .013)).g + texture2D(uNoise, vP.xz * .11 - uTime * .017).b; col = mix(col, col * .82 + vec3(.006,.020,.026) + neonAt(vP, 2.5) * .16, deep); col += (neonAt(vP, 2.) * .30 + vec3(.012,.018,.022)) * smoothstep(1.06, 1.16, wv) * smoothstep(1.30, 1.18, wv) * deep; } }
          col += neonAt(vP, .5) * .035 * (1. - pud); col += (al * 1.6 + .012) * neonAt(vP, 1.) * uTop * 1.5 + al * uTop * vec3(.10,.12,.16);
        } else col += envAt(vP, reflect(-V, N)) * .05;
        gl_FragColor = vec4(fogIt(col, vP), 1.);
      }`.replace(/uAx\(\)/g, 'vAx')
  });
  // verso della corsia: per le strade lungo Z chi avanza tiene +x, lungo X tiene -z
  const ax = new Float32Array(pos.length / 3); let q = 0;
  for (let a = 0; a < 2; a++) for (let r = 0; r < N * (N - 1); r++) for (let k = 0; k < 4; k++) ax[q++] = a === 1 ? 1 : -1;
  g.setAttribute('aAx', new THREE.BufferAttribute(ax, 1));
  m.vertexShader = m.vertexShader.replace('attribute float aLen;', 'attribute float aLen, aAx; varying float vAx;').replace('vP = position;', 'vP = position; vAx = aAx;');
  m.fragmentShader = m.fragmentShader.replace('uniform int uTaps;', 'uniform int uTaps; varying float vAx;');
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.layers.set(REFLECT_LAYER);

  const refl = new Mirror();
  return { mesh, mirror: refl, uniforms };
}

class Mirror {
  constructor() {
    this.cam = new THREE.PerspectiveCamera(); this.rt = null; this.bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    this.look = new THREE.Vector3(); this.up = new THREE.Vector3(); this.p = new THREE.Vector3();
  }
  resize(w, h) {
    this.rt?.dispose();
    this.rt = new THREE.WebGLRenderTarget(Math.max(64, w | 0), Math.max(64, h | 0), { type: THREE.HalfFloatType, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: true });
  }
  render(renderer, scene, camera, uniforms, P = null) { // P: { x, y, z, n } punto e normale del piano, altrimenti il suolo della città
    const c = this.cam; camera.updateMatrixWorld();
    this.p.setFromMatrixPosition(camera.matrixWorld);
    this.look.set(0, 0, -1).transformDirection(camera.matrixWorld); this.up.set(0, 1, 0).transformDirection(camera.matrixWorld);
    // camera specchiata rispetto a y=0, con l'alto ribaltato per restare destrorsa
    const n = this.n ||= new THREE.Vector3(); if (P) n.copy(P.n); else n.set(0, 1, 0); const d = P ? -(n.x * P.x + n.y * P.y + n.z * P.z) : 0, k = -2 * (this.p.dot(n) + d); uniforms.uPlane.value.set(n.x, n.y, n.z, d);
    c.position.copy(this.p).addScaledVector(n, k); this.look.addScaledVector(n, -2 * this.look.dot(n)); this.up.addScaledVector(n, -2 * this.up.dot(n)).negate(); c.up.copy(this.up); c.lookAt(this.look.add(c.position));
    c.near = camera.near; c.far = 520; c.projectionMatrix.copy(camera.projectionMatrix); c.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    c.updateMatrixWorld(true); c.matrixWorldInverse.copy(c.matrixWorld).invert(); c.layers.set(0);
    uniforms.uReflM.value.copy(this.bias).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    const old = renderer.getRenderTarget();
    renderer.setRenderTarget(this.rt); renderer.render(scene, c); renderer.setRenderTarget(old);
    uniforms.uRefl.value = this.rt.texture;
  }
}
