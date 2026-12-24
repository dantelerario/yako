// Catena finale: bloom a piramide, gocce sull'obiettivo, tono, vignettatura, grana.

import * as THREE from 'three';

const VS = 'varying vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }';

export class Post {
  constructor(renderer, quality) {
    this.r = renderer; this.q = quality;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.tri = new THREE.Mesh(g); this.tri.frustumCulled = false; this.sc = new THREE.Scene(); this.sc.add(this.tri); this.cam = new THREE.Camera();
    const M = (frag, uniforms, extra = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...extra });
    this.down = M(`varying vec2 vUv; uniform sampler2D tD; uniform vec2 px; uniform float first;
      vec3 S(vec2 o){ vec3 c = min(texture2D(tD, vUv + o * px).rgb, 60.); if (first > .5) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(.75, 2.2, l); c /= 1. + max(max(c.r, c.g), c.b) * .045; } return c; }
      void main(){ vec3 a = S(vec2(-2,2)), b = S(vec2(0,2)), c = S(vec2(2,2)), d = S(vec2(-2,0)), e = S(vec2(0)), f = S(vec2(2,0)), g = S(vec2(-2,-2)), h = S(vec2(0,-2)), i = S(vec2(2,-2)), j = S(vec2(-1,1)), k = S(vec2(1,1)), l = S(vec2(-1,-1)), m = S(vec2(1,-1));
        gl_FragColor = vec4(e * .125 + (a + c + g + i) * .03125 + (b + d + f + h) * .0625 + (j + k + l + m) * .125, 1.); }`, { tD: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } });
    this.up = M(`varying vec2 vUv; uniform sampler2D tD; uniform vec2 px; uniform float k; vec3 S(float x, float y){ return texture2D(tD, vUv + vec2(x, y) * px).rgb; }
      void main(){ vec3 c = S(0.,0.) * 4. + (S(-1.,0.) + S(1.,0.) + S(0.,1.) + S(0.,-1.)) * 2. + S(-1.,-1.) + S(1.,-1.) + S(-1.,1.) + S(1.,1.); gl_FragColor = vec4(c / 16. * k, 1.); }`, { tD: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 1 } }, { blending: THREE.AdditiveBlending, transparent: true });
    this.fin = M(`varying vec2 vUv; uniform sampler2D tD, tB, uNoise; uniform float uTime, uLens, uCA, uFade, uBoost, uAspect, uGrain, uBloom, uTilt; uniform vec4 uFx; uniform float uLook; // uFx: nastro che scorre, tempo rallentato, esposizione
      float h1(float p){ p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
      vec3 h3(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(.1031,.1030,.0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }
      vec3 drops(vec2 uv, float sz, float sp){ // xy = spostamento, z = maschera
        vec2 g = uv * sz; g.x *= uAspect; float col = floor(g.x); g.y += uTime * sp * (.35 + h1(col * 7.1)) + h1(col) * 9.; vec2 id = floor(g); vec3 h = h3(id); vec2 f = fract(g) - .5; vec2 o = (h.xy - .5) * .55; vec2 d = f - o; float r = (.05 + .13 * h.z) * step(.78, h.y); float l = length(d * vec2(1., .82)); float m = smoothstep(r, r * .45, l); return vec3(d * m * step(.001, r) / max(r, .01), m); }
      vec3 tone(vec3 x){ x *= .84; return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
      void main(){ vec2 uv = vUv, c = uv - .5; vec2 off = vec2(0.); float mk = 0., vb = 0.;
        if (uFx.x > .01) { float l = floor(uv.y * 240.), n = h1(l + floor(uTime * 40.) * 3.7), bar = smoothstep(.06, .0, abs(fract(uv.y + uTime * 1.7) - .5) - .02) + smoothstep(.03, .0, abs(fract(uv.y * 1.3 - uTime * 1.1) - .3)); off.x += ((n - .5) * .006 + bar * (n - .3) * .05) * uFx.x; vb = (bar * n * .30 + (n > .985 ? .25 : 0.)) * uFx.x; }
        if (uLens > .01) { vec3 a = drops(uv, 9., .05), b = drops(uv + .37, 17., .025); off -= (a.xy * .040 + b.xy * .020) * uLens; mk = max(a.z, b.z * .8) * uLens; }
        uv += off; float r2 = dot(c, c); vec2 ca = c * r2 * uCA; 
        vec3 col = vec3(texture2D(tD, uv + ca).r, texture2D(tD, uv).g, texture2D(tD, uv - ca).b);
        if (uBoost > .02) { float e = smoothstep(.05, .42, r2) * uBoost; if (e > .01) { float j = fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584)))); vec3 s = min(col, 6.); for (int i = 0; i < 7; i++) s += min(texture2D(tD, uv - c * e * (float(i) + j) * .0085).rgb, 6.); col = mix(col, s / 8., min(1., e * 1.6)); } }
        if (uTilt > .01) { float t = smoothstep(.16, .5, abs(uv.y - .47)) * uTilt; if (t > .01) { vec3 s = col; float w = 1.; for (int i = 0; i < 8; i++) { float a = float(i) * .7854 + .3, r = t * (i < 4 ? .0035 : .0065); s += texture2D(tD, uv + vec2(cos(a), sin(a) * uAspect) * r).rgb; w += 1.; } col = s / w; } }
        vec3 bl = texture2D(tB, uv).rgb; col += bl * uBloom; col *= 1. + mk * .06;
        col *= 1. - r2 * (.85 + .7 * uFx.y); col = tone(col * uFx.z);
        float l = dot(col, vec3(.2126,.7152,.0722)); col = mix(vec3(l), col, 1.20); col = mix(col, col * vec3(.90,.99,1.10) + vec3(.0,.004,.011), smoothstep(.45,.0,l));
        col = mix(col, vec3(dot(col, vec3(.2126,.7152,.0722))) * vec3(.80,.98,1.16), .55 * uFx.y); if (uFx.x > .01) col = mix(col, vec3(dot(col, vec3(.3,.6,.1))) * vec3(1.05,.95,1.1), .45 * uFx.x) + vb;
        if (uLook > .5) { float g = dot(col, vec3(.2126,.7152,.0722)); if (uLook < 1.5) col = mix(vec3(g), col, .85) * vec3(1.10,1.0,.86) + vec3(-.002,.004,.012) * (1. - g); else if (uLook < 2.5) col = vec3(smoothstep(.0, .75, g) * .95); else if (uLook < 3.5) col = mix(vec3(.004,.02,.07), vec3(.80,.94,1.), smoothstep(0., .7, g)); else if (uLook < 4.5) col = clamp(mix(vec3(g), col, 1.75) * 1.10, 0., 1.); else if (uLook < 5.5) col = mix(vec3(.03,.0,.05), vec3(1.,.30,.42), smoothstep(.0,.55,g)) + vec3(.0,.6,.5) * smoothstep(.45,.95,g); else { col = floor(col * 7. + h1(dot(gl_FragCoord.xy, vec2(.7548,.5698))) - .2) / 7.; col *= .86 + .14 * sin(vUv.y * 900.); } }
        col = pow(max(col, 0.), vec3(1. / 2.2)); col += (h1(dot(gl_FragCoord.xy, vec2(.7548,.5698)) + fract(uTime) * 91.) - .5) * uGrain; gl_FragColor = vec4(col * uFade, 1.); }`,
      { tD: { value: null }, tB: { value: null }, uNoise: { value: null }, uTime: { value: 0 }, uLens: { value: 0.45 }, uCA: { value: 0.010 }, uFade: { value: 1 }, uBoost: { value: 0 }, uAspect: { value: 1.6 }, uGrain: { value: 0.03 }, uBloom: { value: 0.30 }, uTilt: { value: 0 }, uFx: { value: new THREE.Vector4(0, 0, 1, 0) }, uLook: { value: 0 } });
  }
  resize(w, h) {
    this.w = w; this.h = h; this.main?.dispose(); (this.m || []).forEach(t => t.dispose());
    this.main = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: this.q.msaa, depthBuffer: true });
    this.m = []; let a = w, b = h; for (let i = 0; i < this.q.bloom; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); this.m.push(new THREE.WebGLRenderTarget(a, b, { type: THREE.HalfFloatType, depthBuffer: false })); }
    this.fin.uniforms.uAspect.value = w / h;
  }
  pass(mat, target, clear) { this.tri.material = mat; this.r.setRenderTarget(target); if (clear) this.r.clear(); this.r.render(this.sc, this.cam); }
  finish() {
    const auto = this.r.autoClear; this.r.autoClear = false; let src = this.main;
    this.m.forEach((t, i) => { this.down.uniforms.tD.value = src.texture; this.down.uniforms.px.value.set(1 / src.width, 1 / src.height); this.down.uniforms.first.value = i ? 0 : 1; this.pass(this.down, t); src = t; });
    for (let i = this.m.length - 1; i > 0; i--) { this.up.uniforms.tD.value = this.m[i].texture; this.up.uniforms.px.value.set(1 / this.m[i].width, 1 / this.m[i].height); this.up.uniforms.k.value = 0.86; this.pass(this.up, this.m[i - 1]); }
    this.fin.uniforms.tD.value = this.main.texture; this.fin.uniforms.tB.value = this.m[0].texture; this.pass(this.fin, null); this.r.autoClear = auto;
  }
}
