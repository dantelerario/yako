// Regole della strada: autovelox, incroci con telecamera, posti di blocco con strisce chiodate.

import * as THREE from 'three';
import { rng, signalState } from './config.js';
import { roads, nodes, N, bounds, KOBAN } from './layout.js';
import { Bag } from './bag.js';
import { propMaterial } from './shaders.js';
import { Vehicle } from './player.js';

export const LIMIT = 100, KMH = 3.78; // il tachimetro segna un po' in più, come quelli veri
const R0 = rng(4242), far = (L, x, z, d) => L.every(o => Math.hypot(o.x - x, o.z - z) > d);
// ---- dove stanno: uguali per tutti, sempre negli stessi posti
export const REDS = (() => { const L = [], C = nodes.filter(n => n.i > 0 && n.j > 0 && n.i < N - 1 && n.j < N - 1 && (roads[1][n.i].avenue || roads[0][n.j].avenue)); for (let k = 0; k < 400 && L.length < 12; k++) { const n = R0.pick(C); if (far(L, n.x, n.z, 170)) L.push(n); } return L; })();
export const RADARS = (() => {
  const L = []; for (let k = 0; k < 900 && L.length < 12; k++) { const axis = R0.chance(0.5) ? 1 : 0, r = R0.pick(roads[axis]); if (!r.avenue) continue; const q = R0.int(0, N - 2), a = roads[1 - axis][q], b = roads[1 - axis][q + 1], s = (a.c + a.hw + b.c - b.hw) / 2 + R0.range(-6, 6), x = axis === 1 ? r.c : s, z = axis === 1 ? s : r.c; if (b.c - b.hw - a.c - a.hw < 40 || !far(L, x, z, 190) || !far(REDS, x, z, 60) || Math.hypot(x - KOBAN.x, z - KOBAN.z) < 60) continue; L.push({ x, z, s, axis, r }); } return L;
})();

const FONT = { 0: ['111', '101', '101', '101', '111'], 1: ['010', '110', '010', '010', '111'] };
function digits(bag, t, put, px, col, e) { [...t].forEach((ch, k) => FONT[ch].forEach((row, y) => [...row].forEach((v, x) => { if (v === '1') put((k * 4 + x - t.length * 2 + 0.5) * px, (4 - y) * px, px * 0.86, col, e); }))); }

export class Law {
  constructor() {
    const b = new Bag(); this.points = 0; this.cool = 0; this.last = null; this.cb = {}; this.at = new Map();
    for (const c of RADARS) for (const e of [-1, 1]) { // un palo per lato, ognuno guarda chi arriva dalla sua parte
      const o = e * (c.r.hw + 0.75), s = c.s + e * 5, P = (l, f) => (c.axis === 1 ? [c.x + l, s + f] : [s + f, c.z + l]), dir = c.axis === 1 ? e : -e, [x, z] = P(o, 0), wide = (w, d) => (c.axis === 1 ? [w, d] : [d, w]), box = (l, y, f, w, h, d, col, g = 0) => { const [px, pz] = P(l, f), [W, D] = wide(w, d); b.box(px, y, pz, W, h, D, col, g, 0, 'nsewtb'); }; b.setKind();
      b.cyl(x, 0.15, z, 0.11, 0.08, 4.9, 0x5a5f66, 0, 6); box(o - e * 0.9, 4.8, 0, 2, 0.1, 0.1, 0x5a5f66); box(o - e * 1.7, 4.15, 0, 0.62, 0.62, 0.5, 0xe8b020); const F = -dir * 0.27; box(o - e * 1.7, 4.3, F, 0.34, 0.32, 0.05, 0x0a0b0e); box(o - e * 1.7, 4.37, F * 1.12, 0.16, 0.16, 0.04, 0x2a7bff, 5);
      box(o, 2.9, -dir * 0.10, 1.42, 0.84, 0.10, 0x0b0d12); digits(b, String(LIMIT), (u, y, px, col, g) => { const [px0, pz0] = P(o + u * (c.axis === 1 ? dir : -dir) * -1, -dir * 0.17); const [W, D] = wide(px, 0.03); b.box(px0, 3.04 + y, pz0, W, px, D, col, g, 0, 'nsewtb'); }, 0.112, 0xffb020, 5);
    }
    for (const n of REDS) for (const [sx, sz] of [[1, 1], [-1, -1], [1, -1], [-1, 1]]) { const x = n.x + sx * (n.hx + 2), z = n.z + sz * (n.hz + 2); b.setKind(); b.cyl(x, 0.15, z, 0.08, 0.07, 3.9, 0x5a5f66, 0, 6); b.box(x, 3.7, z, 0.5, 0.5, 0.5, 0xe8b020); b.box(x - sx * 0.12, 3.86, z - sz * 0.12, 0.34, 0.2, 0.34, 0x0a0b0e); b.box(x, 4.22, z, 0.16, 0.1, 0.16, 0xff2a20, 6); }
    const g = b.geometry(); this.o = new THREE.Mesh(g, propMaterial()); this.o.frustumCulled = false;
  }
  reset() { this.points = 0; this.last = null; this.cool = 0; }
  // da chiamare a ogni fotogramma in città: cosa ha combinato chi guida?
  update(dt, p, time, calm) {
    this.cool = Math.max(0, this.cool - dt); this.points = Math.max(0, this.points - dt / 32); const x = p.pos.x, z = p.pos.z, L = this.last, v = Math.abs(p.speed) * KMH; this.last = { x, z }; if (!L || Math.hypot(x - L.x, z - L.z) > 9 || calm) return;
    for (const c of RADARS) { const a = c.axis === 1 ? L.z - c.s : L.x - c.s, b = c.axis === 1 ? z - c.s : x - c.s, l = c.axis === 1 ? x - c.x : z - c.z; if (a * b > 0 || a === b || Math.abs(l) > c.r.hw + 1.5) continue; if (v > LIMIT + 3) this.fine('velox', v > LIMIT + 60 ? 2 : 1, Math.round((100 + (v - LIMIT) * 6) / 10) * 10, v, c); }
    for (const n of REDS) { const q = (X, Z) => Math.abs(X - n.x) < n.hx && Math.abs(Z - n.z) < n.hz; if (!q(x, z) || q(L.x, L.z) || v < 12) continue; const axis = Math.abs(p.vel.x) > Math.abs(p.vel.z) ? 0 : 1; if (signalState(axis, n.phase, time) === 2) this.fine('rosso', 1, 250, v, n); }
  }
  fine(kind, pts, yen, v, at) { if (this.cool > 0) return; this.cool = 1.2; this.points += pts; this.cb.fine?.(kind, yen, v, at); if (this.points >= 2.6) { const n = Math.round(this.points); this.points = 0; this.cb.enough?.(n); } }
}

// Posto di blocco: volanti di traverso, un varco e, quando si fa sul serio, la striscia chiodata nel varco
export class Block {
  constructor() {
    this.cars = [0, 1].map(() => new Vehicle('volante')); this.on = false; this.spikes = false; this.wait = 0; this.o = new THREE.Group(); this.o.visible = false; const m = propMaterial(), W = 5.4;
    const s = new Bag(); s.setKind(); s.box(0, 0.01, 0, W, 0.05, 0.42, 0x15171b); for (let k = 0; k < 18; k++) { const x = (k + 0.5) / 18 * W - W / 2; s.box(x, 0.05, k % 2 ? 0.1 : -0.1, 0.05, 0.10, 0.05, 0xd8dde2); } for (const e of [-1, 1]) s.box(e * (W / 2 + 0.12), 0.02, 0, 0.22, 0.16, 0.5, 0xff2a20, 5); for (let k = 0; k < 6; k++) s.box((k + 0.5) / 6 * W - W / 2, 0.055, 0, 0.42, 0.012, 0.42, k % 2 ? 0xffc020 : 0x15171b, k % 2 ? 0.8 : 0); this.strip = new THREE.Mesh(s.geometry(), m); this.W = W;
    const b = new Bag(); b.setKind(); for (let k = 0; k < 6; k++) b.box((k - 2.5) * 0.3, 0.62, 0, 0.3, 0.26, 0.05, k % 2 ? 0xffffff : 0xe02020, k % 2 ? 0.25 : 0.6); for (const e of [-1, 1]) { b.box(e * 0.78, 0, 0, 0.06, 0.95, 0.06, 0x8a9096); b.box(e * 0.78, 0.02, 0, 0.08, 0.05, 0.6, 0x8a9096); b.box(e * 0.78, 0.95, 0, 0.14, 0.14, 0.14, 0xff3020, 7); } const bg = b.geometry(); this.bars = [0, 1, 2].map(() => new THREE.Mesh(bg, m)); this.o.add(this.strip, ...this.bars); for (const c of this.o.children) c.frustumCulled = false;
  }
  stop() { this.on = false; this.o.visible = false; this.spikes = false; this.wait = 0; this.men = []; }
  // davanti a chi scappa, sulla stessa via, a metà isolato
  place(p, spikes, R = Math.random) {
    const axis = Math.abs(p.vel.x) > Math.abs(p.vel.z) ? 0 : 1, X = axis === 0 ? p.pos.z : p.pos.x, S = axis === 0 ? p.pos.x : p.pos.z, r = roads[axis].reduce((a, b) => (Math.abs(b.c - X) < Math.abs(a.c - X) ? b : a)); if (Math.abs(r.c - X) > r.hw + 2) return false; const dir = (axis === 0 ? p.vel.x : p.vel.z) >= 0 ? 1 : -1, cross = roads[1 - axis], lo = axis === 0 ? bounds.x0 : bounds.z0, hi = axis === 0 ? bounds.x1 : bounds.z1; let s = null; for (let d = 125; d <= 230 && s === null; d += 7) { const q = S + dir * d; if (q < lo + 25 || q > hi - 25) break; if (cross.every(c => Math.abs(c.c - q) > c.hw + 17)) s = q; } if (s === null) return false;
    const yaw = axis === 0 ? (dir > 0 ? Math.PI / 2 : -Math.PI / 2) : dir > 0 ? 0 : Math.PI, gs = R() < 0.5 ? -1 : 1, W = r.hw, at = (l, f) => { const sn = Math.sin(yaw), cs = Math.cos(yaw), x0 = axis === 0 ? s : r.c, z0 = axis === 0 ? r.c : s; return [x0 + cs * l + sn * f, z0 - sn * l + cs * f]; }; Object.assign(this, { on: true, x: axis === 0 ? s : r.c, z: axis === 0 ? r.c : s, yaw, t: 0, past: 0, hit: false, spikes, lost: 0 });
    // il varco è largo poco più di un'auto; se la strada è stretta basta una volante
    const G = 5.2, room = 2 * W - G, two = room > 7, g0 = gs * (W - G / 2), start = -gs * W; this.gap = g0; this.used = two ? this.cars : this.cars.slice(0, 1); this.used.forEach((v, k) => { const l = start + gs * room * (two ? (k + 0.5) / 2 : 0.5), [x, z] = at(l, k * 0.8); v.place(x, z, yaw + Math.PI / 2 * gs + (k ? 0.28 : -0.28)); v.dmg = null; v.boost = 0; });
    this.o.visible = true; this.strip.visible = spikes; { const [x, z] = at(g0, -11); this.strip.position.set(x, 0, z); this.strip.rotation.y = yaw; } this.bars.forEach((b, k) => { const [x, z] = at(start + gs * (1.2 + k * Math.min(3.2, (room - 2) / 2)), -8.5 - k * 0.4); b.position.set(x, 0, z); b.rotation.y = yaw + (k - 1) * 0.12; b.userData.down = 0; b.rotation.z = 0; b.rotation.x = 0; });
    this.men = [[start + gs * 1.4, 4.2], [start + gs * Math.min(room - 1, 5), 4.8]].map(([l, f], k) => { const [x, z] = at(l, f); return { x, z, y: 0, yaw: yaw + Math.PI, umb: k, coat: [0.010, 0.022, 0.075], ph: 0, seed: 0.4 + k * 0.3 }; }); return true;
  }
  get bodies() { return this.on ? this.used : []; }
  // vero la prima volta che qualcuno passa sui chiodi
  update(dt, p) {
    if (!this.on) return null; this.t += dt; const s = Math.sin(this.yaw), c = Math.cos(this.yaw), dx = p.pos.x - this.x, dz = p.pos.z - this.z, f = dx * s + dz * c, l = dx * c - dz * s, d = Math.hypot(dx, dz); let ev = null;
    if (this.spikes && !this.hit && Math.abs(l - this.gap) < this.W / 2 + p.S.hw - 0.2 && f + 11 < p.S.hl && f + 11 > -p.S.hl && p.y < 0.4) { this.hit = true; ev = 'chiodi'; }
    for (const b of this.bars) if (!b.userData.down && Math.hypot(b.position.x - p.pos.x, b.position.z - p.pos.z) < p.S.hl + 0.4 && Math.abs(p.speed) > 2) { b.userData.down = 1; b.userData.v = [p.vel.x * 0.8, p.vel.z * 0.8, 3.2, (Math.random() - 0.5) * 9]; ev ||= 'transenna'; } else if (b.userData.down) { const v = b.userData.v; if (v) { b.position.x += v[0] * dt; b.position.z += v[1] * dt; v[2] -= 14 * dt; b.position.y += v[2] * dt; b.rotation.x += 5 * dt; b.rotation.y += v[3] * dt; if (b.position.y < 0) { b.position.y = 0.05; b.rotation.x = Math.PI / 2; b.userData.v = null; } } }
    if (f > 6 && !this.past) { this.past = this.t; ev ||= 'passato'; } if (d > 280 || (this.past && this.t - this.past > 5 && d > 90) || (!this.past && (f < -20 && Math.abs(l) > 40) && (this.lost += dt) > 5)) this.stop(); return ev;
  }
}
