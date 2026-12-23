// Mondo libero: rivali da sfidare a barra dello spirito e tratti cronometrati.

import { clamp, wrapAngle, rng } from './config.js';
import * as THREE from 'three';
import { roads, node, nodes } from './layout.js';
import { Bag } from './bag.js';
import { propMaterial } from './shaders.js';
import { loops, inCity, nearWays } from './world.js';
import { Ribbon } from './ribbon.js';
import { cityPath, getTrack } from './tracks.js';
import { Vehicle, draftOf } from './player.js';
import { RIVALS } from './race.js';

const R = rng((Date.now() ^ 0x2f6e2b1) >>> 0);
const LINES = ['Lampeggi a me? Va bene, ma poi non piangere.', 'Finalmente qualcuno sveglio a quest’ora.', 'Se resti dietro, spengo le luci e non mi vedi più.', 'Solo fino a quando reggi. Di solito è poco.', 'Questa strada la conosco bagnata, asciutta e in retromarcia.'], LOST = ['Stavolta passi avanti tu.', 'Ho le mani che tremano. Bella guida.', 'Va bene, la strada è tua. Per stanotte.'], WON = ['Torna quando avrai imparato a frenare.', 'Ti si vedeva la paura negli specchietti.', 'Peccato. Eri quasi interessante.'];

// ---------------------------------------------------------------- tratti cronometrati
// [nome, strada, da, a] in frazioni di giro; in città [nome, asse, indice, da, a] in metri lungo il viale
const SPOTS = [
  { id: 'tengu', name: 'Salita del Tengu', loop: 'tengu', a: 0.13, b: 0.42 }, { id: 'yuki', name: 'Discesa bianca', loop: 'yuki', a: 0.56, b: 0.90 }, { id: 'shio', name: 'Ponti sul mare', loop: 'shio', a: 0.20, b: 0.56 }, { id: 'tanada', name: 'Gradoni', loop: 'tanada', a: 0.02, b: 0.33 },
  { id: 'jigoku', name: 'Bordo del cratere', loop: 'jigoku', a: 0.12, b: 0.46 }, { id: 'ryu', name: 'Orlo della gola', loop: 'ryu', a: 0.17, b: 0.52 }, { id: 'nord', name: 'Anello nord', loop: 'anello', a: 0.02, b: 0.19 }, { id: 'viale', name: 'Viale Zero', axis: 0, i: 6, a: -470, b: 470 }, { id: 'baia', name: 'Lungobaia', axis: 1, i: 10, a: 480, b: -480 }
];
const par = s => { // tempo di riferimento dal profilo ideale della pista
  if (s.par) return s.par; if (s.loop) { const T = getTrack(s.loop), v = T.speeds(17.4 * 0.95 * (T.d.grip || 1), 14, 47), n = T.main.n; let t = 0; for (let q = Math.round(s.a * n); q < s.b * n; q++) t += T.main.ds / Math.max(8, v[T.main.at(q)]); return s.par = t; } return s.par = Math.abs(s.b - s.a) / 40; };
export const spots = SPOTS.map(s => { if (s.loop) { const r = loops[s.loop], g = f => { const p = r.sample(f * r.len); return { x: p.x, z: p.z, y: p.y, yaw: p.yaw, w: p.w }; }; return { ...s, p0: g(s.a), p1: g(s.b) }; } const c = roads[s.axis][s.i], y = s.axis ? (s.b > s.a ? 0 : Math.PI) : (s.b > s.a ? Math.PI / 2 : -Math.PI / 2), g = u => ({ x: s.axis ? c.c : u, z: s.axis ? u : c.c, y: 0, yaw: y, w: c.hw }); return { ...s, p0: g(s.a), p1: g(s.b) }; });
export const medals = s => { const p = par(s); return [p * 1.08, p * 1.22, p * 1.45]; };

export class Roam {
  constructor() { this.v = new Vehicle(); this.on = false; this.who = null; this.duel = null; this.trial = null; this.cb = {}; this.wait = 6; this.wins = 0; this.lastHit = 0; this.v.onHit = k => { if (this.duel) this.drain('b', k * 0.9); }; }
  stop() { this.who = null; this.duel = null; this.trial = null; this.on = false; }

  // ---- il rivale: gira tranquillo finché non lo si sfida
  spawn(p) {
    const lv = clamp(0.90 + this.wins * 0.008, 0.90, 1.04), pool = RIVALS.filter(r => r[0] !== this.last && (this.wins > 4 || !['oni', 'kage'].includes(r[1]))), r = pool[Math.floor(R() * pool.length)], town = inCity(p.pos.x, p.pos.z, 0); let b = null;
    if (town) { for (let k = 0; k < 60 && !b; k++) { const n = nodes[Math.floor(R() * nodes.length)], d = Math.hypot(n.x - p.pos.x, n.z - p.pos.z); if (d < 110 || d > 300 || n.i < 1 || n.j < 1 || n.i > 11 || n.j > 11) continue; const h = [[0, 1], [0, -1], [1, 0], [-1, 0]].map(q => q).find(([a, c]) => node(n.i + a, n.j + c)); if (h) b = { x: n.x, z: n.z, yaw: Math.atan2(h[0], h[1]), y: 0 }; } }
    else { const L = Object.values(loops); let bd = 1e9; for (const l of L) { const q = l.locate(p.pos.x, p.pos.z), d = Math.hypot(l.x[q.i] - p.pos.x, l.z[q.i] - p.pos.z); if (d < bd) { bd = d; b = { l, i: q.i }; } } if (bd > 60) return; const dir = R() < 0.7 ? (b.l.tx[b.i] * Math.sin(p.yaw) + b.l.tz[b.i] * Math.cos(p.yaw) >= 0 ? 1 : -1) : R() < 0.5 ? 1 : -1, i = b.l.at(b.i + dir * Math.round(R.range(130, 220) / 2)); b = { x: b.l.x[i], z: b.l.z[i], yaw: Math.atan2(b.l.tx[i] * dir, b.l.tz[i] * dir), y: b.l.y[i] }; }
    if (!b) return; const v = this.v; v.setKind(r[1]); v.dmg = null; v.manual = v.dry = false; v.place(b.x, b.z, b.yaw, b.y); v.vel.set(Math.sin(b.yaw) * 10, 0, Math.cos(b.yaw) * 10); v.speed = 10; v.boost = 0.6; this.path = null; this.who = { name: r[0], veh: r[1], paint: r[2], neon: [0xff3b2a, 0xb35cff, 0xffb020, 0x35ff9e][Math.floor(R() * 4)], lv }; this.trail = null; this.stuck = 0; this.cb.kind?.(r[1]);
  }
  near(p) { return this.who && !this.duel && Math.hypot(this.v.pos.x - p.pos.x, this.v.pos.z - p.pos.z) < 34; }
  challenge(p) {
    if (!this.near(p)) return false; const f = (this.v.pos.x - p.pos.x) * Math.sin(this.v.yaw) + (this.v.pos.z - p.pos.z) * Math.cos(this.v.yaw); this.duel = { a: 100, b: 100, t: 0, lead: f > 0 ? 'b' : 'a', gap: Math.abs(f), pre: 1.2 }; this.trail = []; this.path = null; this.v.boost = 0.8; this.cb.start?.(this.who, LINES[Math.floor(R() * LINES.length)]); return true;
  }
  drain(k, d) { if (this.duel && d > 0) this.duel[k] = Math.max(0, this.duel[k] - d); }
  hurt(k) { if (this.duel && this.duel.t - this.lastHit > 0.3) { this.lastHit = this.duel.t; this.drain('a', k * 0.9); } } // il giocatore ha preso un colpo

  // strada davanti al rivale: fuori città il nastro su cui si trova, in città un percorso a caso fra gli incroci
  route() {
    const v = this.v, x = v.pos.x, z = v.pos.z, s = Math.sin(v.yaw), c = Math.cos(v.yaw);
    if (!inCity(x, z, 0)) { let b = null; nearWays(x, z, (r, i, f, d) => { if (r.kind === 'sterrato') return; const e = Math.abs(d) + (r.closed ? 0 : 6); if (!b || e < b.e) b = { r, i, e }; }); if (!b) return null; const r = b.r, dir = r.tx[b.i] * s + r.tz[b.i] * c >= 0 ? 1 : -1, P = []; for (let k = 0; k < 520; k++) { const q = b.i + dir * k; if (!r.closed && (q < 0 || q >= r.n)) break; const i = r.at(q); P.push([r.x[i] + r.tz[i] * -1.2 * dir, r.z[i] - r.tx[i] * -1.2 * dir, r.w[i]]); } return P.length > 12 ? this.lay(P) : null; }
    // prossimo incrocio nella direzione di marcia, poi a caso senza tornare indietro
    const ax = Math.abs(s) > Math.abs(c) ? [Math.sign(s), 0] : [0, Math.sign(c)]; let n = null, bd = 1e9; for (const q of nodes) { const f = (q.x - x) * ax[0] + (q.z - z) * ax[1], l = Math.abs((q.x - x) * ax[1]) + Math.abs((q.z - z) * ax[0]); if (f > 14 && f + l * 4 < bd) { bd = f + l * 4; n = q; } } if (!n) for (const q of nodes) { const d = Math.hypot(q.x - x, q.z - z); if (d > 10 && d < bd) { bd = d; n = q; } }
    const way = [{ x: ax[0] ? x : n.x, z: ax[0] ? n.z : z }, n]; let d = ax; for (let k = 0; k < 9; k++) { const o = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([a, e]) => !(a === -d[0] && e === -d[1])).map(([a, e]) => ({ m: node(n.i + a, n.j + e), d: [a, e] })).filter(q => q.m && q.m.i > 0 && q.m.j > 0 && q.m.i < 12 && q.m.j < 12); if (!o.length) break; const st = o.find(q => q.d[0] === d[0] && q.d[1] === d[1]), q = st && R() < 0.62 ? st : o[Math.floor(R() * o.length)]; n = q.m; d = q.d; way.push(n); }
    return this.lay(cityPath(way.map(q => ({ x: q.x, z: q.z, i: q.i, j: q.j })), false));
  }
  lay(P) { const r = new Ribbon(P, false), n = r.n, v = new Float32Array(n), g = this.v.S.g * this.who.lv * 0.9; for (let q = 0; q < n; q++) { let k = 0; for (let e = -2; e <= 2; e++) k = Math.max(k, Math.abs(r.k[r.at(q + e)])); v[q] = Math.min(this.v.S.v * 1.15, Math.sqrt(g / Math.max(k, 1e-3))); } v[n - 1] = 9; for (let q = n - 2; q >= 0; q--) v[q] = Math.min(v[q], Math.sqrt(v[q + 1] ** 2 + 2 * 12 * r.ds)); return { r, v }; }

  think(dt, p) {
    const v = this.v, D = this.duel, sp = Math.max(0, v.speed), o = { steer: 0, throttle: 1, brake: 0, hand: false, boost: false }; let tx, tz, want = 15;
    if (D && D.lead === 'a' && this.trail.length > 3) { // insegue la scia del giocatore
      const T = this.trail; let b = 0, bd = 1e9; for (let i = 0; i < T.length; i++) { const d = (T[i][0] - v.pos.x) ** 2 + (T[i][1] - v.pos.z) ** 2; if (d < bd) { bd = d; b = i; } } this.ti = b; const L = 7 + sp * 0.42; let i = b, l = 0; while (i < T.length - 1 && l < L) { l += Math.hypot(T[i + 1][0] - T[i][0], T[i + 1][1] - T[i][1]); i++; } tx = T[i][0]; tz = T[i][1]; let k = 0, far = 0; for (let e = b + 2; e < T.length - 3 && far < 16 + sp * 1.3; e++) { const a1 = Math.atan2(T[e][0] - T[e - 2][0], T[e][1] - T[e - 2][1]), a2 = Math.atan2(T[e + 2][0] - T[e][0], T[e + 2][1] - T[e][1]), dl = Math.hypot(T[e + 2][0] - T[e - 2][0], T[e + 2][1] - T[e - 2][1]) / 2; far += dl / 2; k = Math.max(k, Math.abs(wrapAngle(a2 - a1)) / Math.max(dl, 1) - far * 0.0006); }
      want = Math.min(v.S.v * 1.12 * this.who.lv, Math.sqrt(v.S.g * this.who.lv * 0.95 / Math.max(k, 1e-3))); if (D.gap < 9) want = Math.min(want, Math.max(8, p.speed + 1.5)); if (l < L) { tx += Math.sin(p.yaw) * (L - l); tz += Math.cos(p.yaw) * (L - l); }
    } else {
      if (!this.path || this.pq > this.path.r.n - 26) { this.path = this.route(); this.pq = 0; } if (!this.path) return { ...o, throttle: 0, brake: 0.4 }; const { r, v: V } = this.path, q = r.locate(v.pos.x, v.pos.z, this.pq || undefined); this.pq = q.i; if (Math.abs(q.d) > 22) { this.path = null; return { ...o, throttle: 0.2 }; }
      const t = r.sample(q.s + 6 + sp * 0.38, D ? 0 : 2.2 * (r.closed ? 0 : 0)); tx = t.x; tz = t.z; { const s = Math.sin(v.yaw), c = Math.cos(v.yaw); let off = 0; for (const u of this.cars || []) { if (!u.ok) continue; const ex = u.x - v.pos.x, ez = u.z - v.pos.z, f = ex * s + ez * c, l = ex * c - ez * s; if (f > 0 && f < 9 + sp * 0.8 && Math.abs(l) < 2.6) off = l > 0 ? -3.1 : 3.1; } this.off = (this.off || 0) + (off - (this.off || 0)) * Math.min(1, dt * 4); tx += c * this.off; tz -= s * this.off; } want = V[r.at(Math.round(q.i + sp * 0.16 / r.ds))] * (D ? this.who.lv : 1); if (!D) want = Math.min(want, 14.5); else if (D.gap > 70) want *= 0.93; // chi è molto avanti alza un filo il piede
    }
    const da = wrapAngle(Math.atan2(tx - v.pos.x, tz - v.pos.z) - v.yaw); o.steer = clamp(da * 3 - v.yawV * 0.1, -1, 1); if (Math.abs(da) > 0.9) want = Math.min(want, 9); if (sp > want + 1.2) { o.throttle = 0; o.brake = clamp((sp - want) / 6, 0.25, 1); } else if (sp > want) o.throttle = 0.3; if (D) { if (v.red && v.r01 > 0.88) v.want = true; o.boost = v.boost > 0.3 && want > v.S.v && Math.abs(da) < 0.1; }
    if (this.back > 0) { this.back -= dt; o.throttle = 0; o.brake = 1; o.steer = -o.steer; } else if (sp < 1.5) { this.stuck += dt; if (this.stuck > 1) { this.stuck = 0; this.back = 1; this.tries = (this.tries || 0) + 1; if (this.tries > 2) { this.tries = 0; this.path = null; this.reseat(p); } } } else if (sp > 8) { this.stuck = 0; this.tries = 0; } return o;
  }
  reseat(p) { const v = this.v, x = v.pos.x, z = v.pos.z; let b = null; if (inCity(x, z, 3)) { let bd = 1e9; for (const n of nodes) { const d = Math.hypot(n.x - x, n.z - z); if (d < bd) { bd = d; b = { x: n.x, z: n.z, y: 0, yaw: v.yaw }; } } } else nearWays(x, z, (r, i, f, d) => { if (!b || Math.abs(d) < b.d) b = { x: r.x[i], z: r.z[i], y: r.y[i], d: Math.abs(d), yaw: Math.atan2(r.tx[i], r.tz[i]) }; }); if (!b) { this.who = null; if (this.duel) this.end(true); return; } const bo = v.boost; v.place(b.x, b.z, b.yaw, b.y); v.boost = bo; void p; }

  // a ogni fotogramma: decide che cosa fa il rivale. La fisica la muove chi chiama, insieme a tutte le altre auto; i comandi, o niente se non c'è
  plan(dt, p, calm) {
    if (!this.on) return null; const v = this.v; if (!this.who) { this.wait -= dt; if (this.wait <= 0 && !calm) { this.wait = 3; this.spawn(p); } } if (!this.who) return null;
    const inp = this.think(dt, p); v.draft += (draftOf(v, p.pos.x, p.pos.z, p.yaw, p.speed) - v.draft) * Math.min(1, dt * 5); return this.who ? inp : null;
  }
  // dopo la fisica: distacchi, duello, cronometro
  after(dt, p) {
    if (!this.on) return; const v = this.v;
    if (this.who) {
      if (!v.city && v.sunk) this.reseat(p); if (!this.who) return; const d = Math.hypot(v.pos.x - p.pos.x, v.pos.z - p.pos.z);
      if (!this.duel) { if (d > 480) { this.who = null; this.wait = 4; } else if (d < 60 && !this.told) { this.told = true; this.cb.seen?.(this.who); } else if (d > 160) this.told = false; } else this.fight(dt, p, d);
    }
    this.clock(dt, p);
  }
  fight(dt, p, dist) {
    const D = this.duel, v = this.v; D.t += dt; if (D.pre > 0) { D.pre -= dt; } const L = D.lead === 'a' ? p : v, F = D.lead === 'a' ? v : p, T = this.trail, e = T[T.length - 1]; if (!e || Math.hypot(L.pos.x - e[0], L.pos.z - e[1]) > 3.5) { T.push([L.pos.x, L.pos.z]); if (T.length > 170) T.shift(); }
    const s = Math.sin(L.yaw), c = Math.cos(L.yaw), f = (F.pos.x - L.pos.x) * s + (F.pos.z - L.pos.z) * c; if (f > 2.5 && dist < 26) { D.lead = D.lead === 'a' ? 'b' : 'a'; T.length = 0; this.path = null; this.cb.swap?.(D.lead === 'a'); }
    let b = -1, bd = 1e9; for (let i = 0; i < T.length; i++) { const d = (T[i][0] - F.pos.x) ** 2 + (T[i][1] - F.pos.z) ** 2; if (d < bd) { bd = d; b = i; } } D.gap = b < 0 ? dist : Math.max(dist, (T.length - 1 - b) * 3.6); if (D.pre > 0) return;
    // chi è dietro perde spirito in base al distacco; attaccati ne perde pochissimo anche chi è davanti
    const back = D.lead === 'a' ? 'b' : 'a'; this.drain(back, dt * (0.8 + clamp(D.gap - 6, 0, 130) * 0.115)); if (D.gap < 12) this.drain(D.lead, dt * 1.1); if (dist > 330) D[back] = 0; if (D.a <= 0 || D.b <= 0) this.end(D.b <= 0);
  }
  end(win) { const w = this.who || {}, t = this.duel.t; this.duel = null; this.last = w.name; if (win) this.wins++; this.wait = win ? 14 : 20; this.cb.end?.(win, w, (win ? LOST : WON)[Math.floor(R() * 3)], t); this.gone = 7; this.path = null; this.trail = null; setTimeout(() => { if (!this.duel) this.who = null; }, 9000); }
  abandon() { if (this.duel) this.end(false); }

  // ---- cronometro: si parte passando sotto il portale nel verso giusto
  clock(dt, p) {
    const x = p.pos.x, z = p.pos.z, cross = g => { const s = Math.sin(g.yaw), c = Math.cos(g.yaw), dx = x - g.x, dz = z - g.z, f = dx * s + dz * c, l = Math.abs(dx * c - dz * s), k = g.f ?? f; g.f = f; return k < 0 && f >= 0 && f < 6 && l < g.w + 4 && p.speed > 4 && Math.abs(p.y - g.y) < 6; };
    if (this.trial) { const T = this.trial; T.t += dt; if (cross(T.s.p1)) { const M = medals(T.s), m = M.findIndex(q => T.t <= q); this.trial = null; this.cb.trial?.(T.s, T.t, m < 0 ? 3 : m); return; } if (T.t > par(T.s) * 3) { this.trial = null; this.cb.trial?.(T.s, 0, 4); return; } }
    this.scan = (this.scan || 0) - dt; if (this.scan <= 0) { this.scan = 0.5; this.close = spots.filter(s => Math.hypot(s.p0.x - x, s.p0.z - z) < 260); for (const s of spots) if (!this.close.includes(s)) s.p0.f = undefined; } for (const s of this.close || []) if (cross(s.p0) && this.trial?.s !== s) { s.p1.f = undefined; this.trial = { s, t: 0 }; this.cb.trialGo?.(s, medals(s)); }
  }
}

// portali dei tratti cronometrati: azzurro dove parte il tempo, rosa dove si ferma
export class Gates {
  constructor() {
    const m = propMaterial(); this.o = new THREE.Group(); this.list = [];
    for (const s of spots) for (const [k, g] of [[0, s.p0], [1, s.p1]]) {
      const b = new Bag(), c = k ? 0xff2d7a : 0x19dfff, w = g.w + 1.1; b.setKind(); for (const e of [-1, 1]) { b.box(e * w, -1.5, 0, 0.5, 8, 0.5, 0x15171e); b.setKind(5, 0.1); for (let q = 0; q < 6; q++) b.box(e * w, 0.5 + q, 0, 0.58, 0.14, 0.58, c, 5); b.setKind(); } b.beam([-w, 6.4, 0], [w, 6.4, 0], 0.6, 0x15171e); b.setKind(5, k ? 0.7 : 0.3); b.beam([-w, 6.86, 0], [w, 6.86, 0], 0.16, c, 6); b.beam([-w, 5.98, 0], [w, 5.98, 0], 0.16, c, 6); b.setKind(); const G = b.geometry(); G.computeBoundingSphere(); const o = new THREE.Mesh(G, m); o.position.set(g.x, g.y, g.z); o.rotation.y = g.yaw; o.visible = false; this.o.add(o); this.list.push({ o, s, k });
    }
  }
  update(x, z, trial, on) { for (const l of this.list) l.o.visible = on && Math.hypot(l.o.position.x - x, l.o.position.z - z) < 420 && (l.k ? trial?.s === l.s : true); }
}
