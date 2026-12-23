// Il meteo: piove sempre, ma non sempre allo stesso modo. Temporali, nebbia, pioggerella e strade allagate.

import { rng, lerp } from './config.js';
import * as THREE from 'three';
import { roads, N } from './layout.js';
import { Bag } from './bag.js';
import { propMaterial } from './shaders.js';

export const SKY = {
  pioggia: { name: 'Pioggia', rain: 0.74, wind: 1, fog: 1, flash: 1, flood: 0 },
  pioggerella: { name: 'Pioggerella', say: 'La pioggia si calma un po’. Un po’.', rain: 0.26, wind: 0.6, fog: 0.72, flash: 0.35, flood: 0 },
  temporale: { name: 'Temporale', say: 'Temporale in arrivo dal porto. Tenete giù le antenne.', rain: 1, wind: 3.4, fog: 1.3, flash: 5, flood: 0.45 },
  nebbia: { name: 'Nebbia', say: 'Nebbia fitta. Se non vedete l’insegna, siete già passati.', rain: 0.4, wind: 0.4, fog: 4.8, flash: 0.2, flood: 0 },
  allagata: { name: 'Strade allagate', say: 'I tombini non ce la fanno più: strade allagate in centro.', rain: 1, wind: 1.5, fog: 1.12, flash: 1.6, flood: 1 }
};
const NEXT = [['pioggia', 3], ['temporale', 2], ['nebbia', 2], ['allagata', 2.4], ['pioggerella', 1.4]], pick = r => { let q = r * NEXT.reduce((a, b) => a + b[1], 0); for (const [k, w] of NEXT) { q -= w; if (q <= 0) return k; } return 'pioggia'; };
// le conche dove l'acqua si ferma: sempre le stesse, così si imparano
const R = rng(90210); export const POOLS = (() => { const L = []; for (let k = 0; k < 800 && L.length < 26; k++) { const a = R.chance(0.5) ? 1 : 0, r = R.pick(roads[a]), c = roads[1 - a], q = R.int(0, N - 2), s = R.chance(0.3) ? c[q].c : lerp(c[q].c, c[q + 1].c, R.range(0.25, 0.75)), o = R.range(-0.4, 0.4) * r.hw, x = a === 1 ? r.c + o : s, z = a === 1 ? s : r.c + o; if (L.every(p => Math.hypot(p.x - x, p.z - z) > 95)) L.push({ x, z, r: R.range(6.5, 11), a, hw: r.hw }); } return L; })();
// coni luminosi ai bordi dell'acqua alta: si vedono da lontano
export function floodMarks() { const b = new Bag(); b.setKind(); for (const p of POOLS) for (const e of [-1, 1]) for (const o of [-0.62, 0, 0.62]) { const f = e * (p.r + 1.6), l = o * p.r, x = p.x + (p.a === 1 ? l : f), z = p.z + (p.a === 1 ? f : l); b.box(x, 0.01, z, 0.44, 0.05, 0.44, 0x15171b); b.cyl(x, 0.05, z, 0.17, 0.04, 0.62, 0xff6a1a, 0.5, 7); b.cyl(x, 0.28, z, 0.13, 0.10, 0.14, 0xffffff, 0.8, 7, false); b.box(x, 0.66, z, 0.13, 0.13, 0.13, 0xffa020, 7); } const o = new THREE.Mesh(b.geometry(), propMaterial()); o.frustumCulled = false; o.visible = false; return o; }

export class Weather {
  constructor() { this.now = { ...SKY.pioggia }; this.id = 'pioggia'; this.t = 70; this.cb = {}; this.lock = false; }
  set(id, snap) { if (!SKY[id]) id = 'pioggia'; const was = this.id; this.id = id; if (snap) this.now = { ...SKY[id] }; else if (was !== id && SKY[id].say) this.cb.news?.(SKY[id]); }
  // in rete il cielo è lo stesso per tutti: lo decide l'ora
  shared(sec) { const n = Math.floor(sec / 150), h = Math.abs(Math.sin(n * 127.1 + 3.7) * 43758.5453) % 1; return pick(h); }
  start(id) { this.set(id || 'pioggia', true); this.t = 80 + Math.random() * 60; this.lock = !!id; }
  update(dt, sec) {
    if (sec !== undefined) { const k = this.shared(sec); if (k !== this.id) this.set(k); } else if (!this.lock) { this.t -= dt; if (this.t <= 0) { this.t = 110 + Math.random() * 90; let k; do k = pick(Math.random()); while (k === this.id); this.set(k); } }
    const T = SKY[this.id], q = 1 - Math.exp(-dt / 5); for (const k of ['rain', 'wind', 'fog', 'flash', 'flood']) this.now[k] = lerp(this.now[k], T[k], q);
  }
  // acqua alta sotto le ruote, da 0 a 1
  depth(x, z) { const f = this.now.flood; if (f < 0.12) return 0; for (const p of POOLS) { const dx = x - p.x, dz = z - p.z, r = p.r * f; if (Math.abs(dx) < r && Math.abs(dz) < r) { const d = Math.hypot(dx, dz) / r; if (d < 1) return Math.min(1, (1 - d) * 3) * f; } } return 0; }
  // le quattro conche più vicine, per l'asfalto
  close(x, z, out) { const f = this.now.flood, L = f < 0.05 ? [] : POOLS.map(p => [(p.x - x) ** 2 + (p.z - z) ** 2, p]).sort((a, b) => a[0] - b[0]); for (let i = 0; i < 4; i++) { const p = L[i]?.[1]; out[i].set(p ? p.x : 0, p ? p.z : 0, p ? p.r * f : 0, f); } }
}
