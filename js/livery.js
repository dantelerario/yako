// Livree: finitura della vernice, disegno e secondo colore. Valgono per tutte le auto e si comprano una volta sola.

import { gift } from './fame.js';

export const PATTERN = [['Tinta unita', 0], ['Due toni', 1200], ['Onde', 2600], ['Scacchi', 2200], ['Saette', 2400], ['Koi', 3200], ['Petali', -1, 'Finisci la sesta notte'], ['Daruma', -1, 'Trova tutti i daruma'], ['Gran turismo', 1800]];
export const FINISH = [['Lucida', 0], ['Opaca', 1500], ['Metallizzata', 1800], ['Perlata', 3600], ['Cromata', 5200], ['Oro notturno', -1, 'Finisci la carriera'], ['Carbonio', 4200]];
export const TINTS = [0xf4f0e6, 0x0a0b0e, 0xc4141f, 0xe0a010, 0x1546b8, 0x0e8f7a, 0x7a2bb0, 0xf08ab4, 0xe05a14, 0x7ff7e0];
export const PLAIN = [0, 0, 0xf4f0e6];
export const cleanSkin = s => (Array.isArray(s) && s.length === 3 && s.every(Number.isFinite) ? [Math.min(PATTERN.length - 1, Math.max(0, s[0] | 0)), Math.min(FINISH.length - 1, Math.max(0, s[1] | 0)), s[2] & 0xffffff] : null);
export const cost = (list, n, save) => Math.round(list[n][1] * gift.mercato(save) / 10) * 10;
export const owns = (save, k, n) => n === 0 || save.skinOwn.includes(k + n);
export const randomSkin = (R, k) => (R() < k ? [[0, 1, 1, 2, 3, 4, 5, 8, 8][Math.floor(R() * 9)], [0, 0, 1, 2, 2, 3, 6][Math.floor(R() * 7)], TINTS[Math.floor(R() * TINTS.length)]] : null);

// vS: x disegno, y finitura; vT: secondo colore. p: punto sulla carrozzeria, top: 1 sulle superfici orizzontali
export const LIVERY = /* glsl */`
  float seig(vec2 p){ float m = 1.; for (int k = 0; k < 2; k++) { vec2 q = p; q.x += k == 0 ? 0. : .5; float row = floor(q.y); q.x += mod(row, 2.) * .5; vec2 f = vec2(fract(q.x) - .5, q.y - row); if (k == 1) continue; float d = length(vec2(f.x, f.y) * vec2(1., .62)); float a = fract(d * 3.4), w = max(fwidth(d * 3.4), .02); m = mix(smoothstep(.5 - w, .5 + w, a) * smoothstep(1., 1. - w * 2., a), .5, smoothstep(.35, .8, w)); } return m; }
  float flower(vec2 p, float n){ vec2 c = floor(p * n), h = h22(c + 3.), f = fract(p * n) - .5 - (h - .5) * .4; float a = atan(f.y, f.x) + h.x * 6.28, r = length(f), s = .20 + .10 * h.y, e = s * (.72 + .28 * abs(cos(a * 2.5))) * (1. - .16 * smoothstep(.9, 1., cos(a * 5.))); return step(.36, h21(c + 11.)) * smoothstep(e, e - .035, r) * smoothstep(.02, .05, r); }
  vec4 skin(vec3 p, float id, float top){ // rgb non usato: x = quanto secondo colore, y = nero, z = oro
    vec2 s = vec2(p.z, p.y), t = vec2(p.x, p.z), q = top > .5 ? t : s; float w = .012;
    if (id < 1.5) return vec4(smoothstep(w, -w, p.y - .60 - .05 * p.z), 0., 0., 0.);
    if (id < 2.5) return vec4(seig(q * vec2(2.7, 4.3)) * smoothstep(1.5, -.4, p.z), 0., 0., 0.);
    if (id < 3.5) { vec2 g = q * 6.2, c = floor(g); float fade = smoothstep(.9, -1.6, p.z + (h21(c) - .5) * 1.5); return vec4(mod(c.x + c.y, 2.) * step(.5, fade), 0., 0., 0.); }
    if (id < 4.5) { float u = top > .5 ? p.z * 1.0 + abs(p.x) * .5 : p.z, z = abs(fract(u * .85) - .5) * 2., y = top > .5 ? abs(p.x) - .46 : p.y - .66, d = abs(y - (z - .5) * .30); return vec4(smoothstep(.075, .060, d), smoothstep(.105, .090, d) * (1. - smoothstep(.075, .060, d)) * .8, 0., 0.); }
    if (id < 5.5) { float a = textureLod(uNoise, q * .085 + p.x * .02, 2.5).r, b = textureLod(uNoise, q * .10 + 5.3, 2.5).b; return vec4(smoothstep(.50, .515, a), smoothstep(.58, .595, b), 0., 0.); }
    if (id < 6.5) return vec4(max(flower(q, 2.6), flower(q + 4.7, 4.6)) * smoothstep(-2.6, .2, -p.z + .6), 0., 0., 0.);
    if (id < 7.5) { vec2 c = top > .5 ? vec2(abs(p.x) - .34, p.z - 1.35) : vec2(abs(p.z) - 1.25, p.y - .30); float r = length(c), a = atan(c.y, c.x); float sw = smoothstep(.022, .010, abs(r - .46 - .05 * cos(a * 5.))) + smoothstep(.016, .006, abs(r - .58 - .06 * cos(a * 5. + 1.))); float eye = top > .5 && p.z > .8 ? smoothstep(.17, .16, r) : 0., pu = top > .5 && p.z > .8 && p.x > 0. ? smoothstep(.09, .08, r) : 0.; return vec4(eye, pu, clamp(sw, 0., 1.) * (1. - eye), 0.); }
    float st = top > .5 ? smoothstep(.17, .16, abs(p.x + .22)) + smoothstep(.035, .025, abs(p.x + .47)) : 0., ro = smoothstep(.275, .265, length(top > .5 ? vec2(p.x + .05, p.z - 1.35) : vec2(p.z - .12, p.y - .66))); float band = top > .5 ? 0. : smoothstep(.05, .04, abs(p.y - .36)) * step(-1.6, p.z); return vec4(clamp(st + ro + band, 0., 1.), 0., 0., 0.);
  }`;
