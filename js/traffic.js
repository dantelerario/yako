// Traffico: corsie a sinistra, semafori, svolte, distanza di sicurezza, clacson, urti.

import * as THREE from 'three';
import { ways, surf } from './world.js';
import { rng, clamp, damp, signalState, wrapAngle, lerp } from './config.js';
import { roads, node, nodes, laneOffset, N, bounds, onRoad, collidersNear, posts } from './layout.js';
import { TYPES, carInstances, carLights } from './cars.js';
import { dent } from './player.js';

const R = rng(7331), tot = TYPES.reduce((a, t) => a + t.weight, 0);
const pickType = () => { let r = R() * tot; for (let i = 0; i < TYPES.length; i++) { r -= TYPES[i].weight; if (r <= 0) return i; } return 0; };
// direzione di marcia -> quota laterale (sinistra)
const laneCoord = (axis, dir, road, lane) => { const o = laneOffset(road, lane); return road.c + (axis === 1 ? dir : -dir) * o; };
const yawOf = (axis, dir) => axis === 1 ? (dir > 0 ? 0 : Math.PI) : (dir > 0 ? Math.PI / 2 : -Math.PI / 2);
const HEAD = [[0, 1], [0, -1], [1, 1], [1, -1]];
let shut = null; // incroci chiusi dalla gara in corso
export function closeRoads(track) { if (!track) { shut = null; return; } shut = new Set(); const M = track.main; for (const n of nodes) { const p = M.locate(n.x, n.z); if (Math.abs(p.d) < M.w[p.i] + Math.max(n.hx, n.hz) + 3 && Math.hypot(M.x[p.i] - n.x, M.z[p.i] - n.z) < 26) shut.add(n.id); } for (const m of track.movers) if (m.t === 'cross') for (const n of nodes) if (Math.hypot(n.x - m.x, n.z - m.z) < 100 && (Math.abs(n.x - m.x) < 3 || Math.abs(n.z - m.z) < 3)) shut.add(n.id); }
// contatto fra due rettangoli orientati: quanto si sovrappongono (negativo se sono staccati) e da che parte separarli, dal secondo verso il primo
const HIT = { pen: 0, nx: 0, nz: 0 };
export function boxes(ax, az, ay, ahl, ahw, bx, bz, by, bhl, bhw) {
  const dx = ax - bx, dz = az - bz, as = Math.sin(ay), ac = Math.cos(ay), bs = Math.sin(by), bc = Math.cos(by), ff = Math.abs(as * bs + ac * bc), fr = Math.abs(as * bc - ac * bs); let best = 1e9;
  for (let k = 0; k < 4; k++) { const x = k === 0 ? as : k === 1 ? ac : k === 2 ? bs : bc, z = k === 0 ? ac : k === 1 ? -as : k === 2 ? bc : -bs, d = dx * x + dz * z, ra = k === 0 ? ahl : k === 1 ? ahw : k === 2 ? ahl * ff + ahw * fr : ahl * fr + ahw * ff, rb = k === 2 ? bhl : k === 3 ? bhw : k === 0 ? bhl * ff + bhw * fr : bhl * fr + bhw * ff, o = ra + rb - Math.abs(d); if (o < best) { best = o; const g = d >= 0 ? 1 : -1; HIT.nx = x * g; HIT.nz = z * g; } }
  HIT.pen = best; return HIT;
}
const NONE = [0, 0, 0, 0], KEEP = ['x', 'z', 'yaw', 's', 'mode', 'axis', 'road', 'dir', 'lane', 'next', 'bz', 'blink', 'hold'], SOON = { x: 0, z: 0, yaw: 0 };
const isShut = n => shut && n && shut.has(n.id);

export class Agent { // un veicolo che segue il grafo stradale; usato anche dal pilota automatico
  constructor() { this.x = this.z = 0; this.yaw = 0; this.v = 0; this.stuck = 0; this.free = 0; this.vx = this.vz = this.w = 0; this.brake = 0; this.blink = 0; this.honk = 0; this.cruise = 11; this.hold = 0; this.busy = null; this.L = 4.6; this.W = 1.8; }
  onLane(axis, road, dir, lane, s) { this.axis = axis; this.road = road; this.dir = dir; this.lane = Math.min(lane, road.lanes - 1); this.s = s; this.mode = 'lane'; this.next = null; this.sync(); this.yaw = yawOf(axis, dir); }
  sync() { const q = laneCoord(this.axis, this.dir, this.road, this.lane); if (this.axis === 0) { this.x = this.s; this.z = q; } else { this.x = q; this.z = this.s; } }
  ahead() { // prossimo incrocio lungo la corsia e distanza dalla linea d'arresto
    const cross = roads[1 - this.axis]; let best = null; for (const r of cross) { const d = (r.c - this.s) * this.dir; if (d > r.hw - 2 && (!best || d < best.d)) best = { d, r }; } if (!best) return null;
    return { n: this.axis === 0 ? node(best.r.i, this.road.i) : node(this.road.i, best.r.i), stop: best.d - best.r.hw - 6.6 - this.L / 2, enter: best.d - best.r.hw, cross: best.r };
  }
  options(n) { const o = []; for (const [ax, dir] of HEAD) { const m = ax === 0 ? node(n.i + dir, n.j) : node(n.i, n.j + dir); if (!m || isShut(m) || (ax === this.axis && dir === -this.dir)) continue; const d = wrapAngle(yawOf(ax, dir) - yawOf(this.axis, this.dir)); o.push({ ax, dir, turn: Math.abs(d) < 0.1 ? 0 : d > 0 ? 1 : -1 }); } return o; }
  begin(n, o) { // imbocca l'incrocio con una curva di Bézier
    const road = roads[o.ax][o.ax === 0 ? n.j : n.i], lane = o.turn === 0 ? Math.min(this.lane, road.lanes - 1) : o.turn > 0 ? road.lanes - 1 : 0, q = laneCoord(o.ax, o.dir, road, lane), cr = roads[1 - o.ax][o.ax === 0 ? n.i : n.j], out = cr.c + o.dir * (cr.hw + 1);
    const b = o.ax === 0 ? { x: out, z: q } : { x: q, z: out }, a = { x: this.x, z: this.z };
    const c = this.axis === o.ax ? { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 } : this.axis === 0 ? { x: b.x, z: a.z } : { x: a.x, z: b.z };
    let len = 0, px = a.x, pz = a.z; for (let k = 1; k <= 12; k++) { const t = k / 12, u = 1 - t, x = u * u * a.x + 2 * u * t * c.x + t * t * b.x, z = u * u * a.z + 2 * u * t * c.z + t * t * b.z; len += Math.hypot(x - px, z - pz); px = x; pz = z; }
    this.mode = 'turn'; return this.bz = { a, b, c, len, t: 0, ax: o.ax, dir: o.dir, road, lane, turn: o.turn };
  }
  move(dt) {
    if (this.mode === 'turn') { const B = this.bz; B.t += this.v * dt / B.len; const t = Math.min(1, B.t), u = 1 - t; this.x = u * u * B.a.x + 2 * u * t * B.c.x + t * t * B.b.x; this.z = u * u * B.a.z + 2 * u * t * B.c.z + t * t * B.b.z; const dx = u * (B.c.x - B.a.x) + t * (B.b.x - B.c.x), dz = u * (B.c.z - B.a.z) + t * (B.b.z - B.c.z); this.yaw = Math.atan2(dx, dz); if (B.t >= 1) { this.onLane(B.ax, B.road, B.dir, B.lane, B.ax === 0 ? B.b.x : B.b.z); this.blink = 0; } }
    else { this.s += this.dir * this.v * dt; this.sync(); const y = yawOf(this.axis, this.dir); this.yaw += wrapAngle(y - this.yaw) * Math.min(1, dt * 6); }
  }
  // istantanea per annullare un passo che finirebbe addosso a qualcuno
  save() { const q = this.sv ??= {}; for (const k of KEEP) q[k] = this[k]; q.t = this.bz ? this.bz.t : 0; }
  load() { const q = this.sv; for (const k of KEEP) this[k] = q[k]; if (this.bz) this.bz.t = q.t; }
  // dove sarà fra un po', seguendo la curva
  soon(tau, min) {
    const d = Math.max(min, this.v) * tau, o = SOON; o.yaw = this.yaw; if (this.mode !== 'turn') { o.x = this.x + Math.sin(this.yaw) * d; o.z = this.z + Math.cos(this.yaw) * d; return o; }
    const B = this.bz, q = B.t + d / B.len, t = Math.min(1, q), u = 1 - t, ex = q > 1 ? (q - 1) * B.len : 0; o.yaw = Math.atan2(u * (B.c.x - B.a.x) + t * (B.b.x - B.c.x), u * (B.c.z - B.a.z) + t * (B.b.z - B.c.z)); o.x = u * u * B.a.x + 2 * u * t * B.c.x + t * t * B.b.x + Math.sin(o.yaw) * ex; o.z = u * u * B.a.z + 2 * u * t * B.c.z + t * t * B.b.z + Math.cos(o.yaw) * ex; return o;
  }
  get rank() { return this.mode === 'turn' ? (this.bz.turn ? 1 : 2) + this.bz.t * 0.5 : 0; }
  // decide accelerazione e svolte; gap = spazio libero davanti
  think(dt, time, gap, choose, oncoming) {
    let target = this.cruise, stopAt = 1e9; this.wantTurn = 0;
    if (this.mode === 'lane') {
      const A = this.ahead();
      if (A && A.n) {
        if (!this.next || this.next.n !== A.n) { const op = this.options(A.n); if (!op.length) { this.ok = false; return { room: 0, stopAt: 0 }; } this.next = { n: A.n, o: choose(op, A.n, this) }; }
        const o = this.next.o; if (A.enter < 38 && o.turn) { this.blink = o.turn; }
        const st = signalState(this.axis, A.n.phase, time);
        if (A.stop > -2.5 && (st === 2 || (st === 1 && A.stop > this.v * this.v / 11))) stopAt = Math.max(0, A.stop);
        if (o.turn && A.enter < 24) target = Math.min(target, 5.4 + A.enter * 0.25);
        if (A.enter < 0.6 + this.v * dt) { if (o.turn < 0 && oncoming(this)) { const op = this.options(A.n).filter(q => q.turn >= 0); if (op.length) this.next.o = op.find(q => q.turn === 0) || op[0]; } const B = this.begin(A.n, this.next.o); if (this.busy && this.busy(this, B.b) && this.hold < 5) { this.mode = 'lane'; this.bz = null; this.hold += dt; this.v = 0; this.brake = 1; return { room: 0, stopAt: 0 }; } this.hold = 0; this.next = null; }
      }
    } else if (this.bz.turn) target = Math.min(target, 6.2);
    const room = Math.min(gap - 2.2, stopAt); let a = 2.6 * (1 - Math.pow(this.v / Math.max(target, 0.1), 4)); if (this.v > target) a = Math.max(-3.2, (target - this.v) * 1.6);
    if (room < 60) { const need = this.v * this.v / (2 * Math.max(room, 0.15)); if (need > 1.5 || room < 1) a = Math.min(a, -Math.min(9, need * 1.12)); else a = Math.min(a, 1.2 * (room / 12)); if (room < 0.4) a = -9; }
    this.v = Math.max(0, this.v + a * dt); this.brake = damp(this.brake, a < -0.8 || (this.v < 0.3 && room < 6) ? 1 : 0, 14, dt); return { room, stopAt };
  }
}

export class Traffic {
  constructor(scene, material, quality) {
    this.max = quality.cars; this.cars = []; this.meshes = TYPES.map(t => { const m = carInstances(t.geo, material, this.max); scene.add(m); return m; }); this.lights = carLights(this.max + 1); scene.add(this.lights.pools, this.lights.glare); this.acc = 0; this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.p = new THREE.Vector3(); this.one = new THREE.Vector3(1, 1, 1); this.e = new THREE.Euler(0, 0, 0, 'YXZ'); this.onHonk = () => {}; this.onCrash = () => {}; this.onNear = () => {}; this.radius = 240; this.extra = [];
    for (let i = 0; i < this.max; i++) { const c = new Agent(); c.busy = (me, b) => this.cars.some(o => o !== me && o.ok && (Math.abs(o.x - b.x) + Math.abs(o.z - b.z) < me.L / 2 + o.L / 2 + 1.5 && o.v < 4 || (o.mode === 'turn' && Math.abs(o.bz.b.x - b.x) + Math.abs(o.bz.b.z - b.z) < 1.5))); this.dress(c); this.cars.push(c); }
  }
  dress(c) { c.type = pickType(); const t = TYPES[c.type]; c.L = t.L; c.W = t.W; c.paint = R.pick(t.paints).map(v => v * R.range(0.85, 1.15)); c.seed = R(); c.near = 0; c.dmg = null; }
  spawn(c, px, pz, near) {
    for (let k = 0; k < 24; k++) {
      const axis = R.chance(0.5) ? 0 : 1, road = R.pick(roads[axis]); if (!road.avenue && R.chance(0.25)) continue; const off = Math.abs(road.c - (axis === 0 ? pz : px)); if (off > this.radius) continue;
      const lo = axis === 0 ? bounds.x0 : bounds.z0, hi = axis === 0 ? bounds.x1 : bounds.z1, along = Math.sqrt(this.radius ** 2 - off ** 2), P = axis === 0 ? px : pz; const s = clamp(P + R.range(-along, along), lo + 14, hi - 14), x = axis === 0 ? s : road.c, z = axis === 0 ? road.c : s, d = Math.hypot(x - px, z - pz);
      if (!near && d < this.radius * 0.72) continue; if (near && d < 26) continue; const cr = roads[1 - axis].some(r => Math.abs(r.c - s) < r.hw + 9); if (cr) continue; if (shut) { const cs = roads[1 - axis]; let i = 0; while (i < N - 1 && cs[i + 1].c < s) i++; const A = axis === 0 ? node(i, road.i) : node(road.i, i), B = axis === 0 ? node(i + 1, road.i) : node(road.i, i + 1); if (isShut(A) || isShut(B)) continue; }
      const dir = R.chance(0.5) ? 1 : -1; c.onLane(axis, road, dir, R.int(0, road.lanes - 1), s); if (this.cars.some(o => o !== c && o.road && Math.abs(o.x - c.x) + Math.abs(o.z - c.z) < 11)) continue;
      c.cruise = (road.avenue ? 13.5 : 10) * R.range(0.82, 1.16); c.v = c.cruise * 0.8; c.stuck = c.free = c.blink = c.jam = c.rev = 0; c.back = null; c.haz = 0; c.ok = true; c.y = 0; return true;
    } c.ok = false; c.x = 9999; c.z = 9999; return false;
  }
  populate(px, pz) { for (const c of this.cars) { this.dress(c); c.road = null; } for (const c of this.cars) this.spawn(c, px, pz, true); }

  update(dt, time, player, hidden) {
    const px = player.pos.x, pz = player.pos.z, ps = Math.sin(player.yaw), pc = Math.cos(player.yaw), cars = this.cars;
    for (let i = 0; i < cars.length; i++) {
      const c = cars[i], dx = c.x - px, dz = c.z - pz, D = Math.hypot(dx, dz); if (!c.ok || D > this.radius * 1.12) { this.dress(c); if (!this.spawn(c, px, pz, false)) continue; }
      if (c.free > 0) { // dopo un urto scivola, poi si riallinea
        this.slide(c, dt); if (c.free <= 0) { c.back = { x: c.x, z: c.z, yaw: c.yaw, t: 0, wait: 0 }; if (c.mode === 'lane') c.s = clamp(c.axis === 0 ? c.x : c.z, c.axis === 0 ? bounds.x0 + 4 : bounds.z0 + 4, c.axis === 0 ? bounds.x1 - 4 : bounds.z1 - 4); c.v = 0; }
        continue;
      }
      if (c.back) { if (D > 60 && c.back.wait > 3) c.ok = false; c.v = 0; c.brake = 0; c.move(0); this.home(c, dt, player, c.mode === 'lane' ? yawOf(c.axis, c.dir) : c.yaw, hidden); continue; }
      c.haz = 0;
      const s = Math.sin(c.yaw), k = Math.cos(c.yaw); let gap = 200, byPlayer = false;
      const probe = (ox, oz, half, wide, ov) => { const f = ox * s + oz * k; if (f < 0.5 || f > 55) return 1e9; const l = Math.abs(ox * k - oz * s); return l < wide ? f - half - c.L / 2 : 1e9; };
      for (const o of cars) { if (o === c || !o.ok) continue; const ex = o.x - c.x, ez = o.z - c.z; if (ex * ex + ez * ez > 3000) continue; const dy = Math.abs(wrapAngle(o.yaw - c.yaw)); if (dy > 2.4 && o.mode === 'lane' && c.mode === 'lane') continue; const g = probe(ex, ez, o.L / 2 * Math.abs(Math.cos(dy)) + o.W / 2 * Math.abs(Math.sin(dy)), 1.35 + 0.35 * Math.abs(Math.sin(dy)) * 2); if (g < gap) gap = g; }
      if (!hidden) { const ex = px - c.x, ez = pz - c.z; if (ex * ex + ez * ez < 3000) { const g = probe(ex, ez, 2.2, 1.75); if (g < gap) { gap = g; byPlayer = true; } } }
      for (const v of this.extra) { const ex = v.pos.x - c.x, ez = v.pos.z - c.z; if (ex * ex + ez * ez > 3000) continue; const g = probe(ex, ez, v.S.hl, 1.75); if (g < gap) gap = g; }
      const cross = this.crossing(c, i); if (cross < gap) gap = cross; c.save();
      const r = c.think(dt, time, gap, op => { const w = op.map(o => o.turn === 0 ? 5 : o.turn > 0 ? 2 : 1.3); let q = R() * w.reduce((a, b) => a + b, 0); for (let i = 0; i < op.length; i++) { q -= w[i]; if (q <= 0) return op[i]; } return op[0]; }, a => this.oncoming(a)); if (c.rev > 0) { c.rev -= dt; c.v = -1.5; c.brake = 0; } c.move(dt); if (c.mode === 'turn' && c.bz.t < 0) c.bz.t = 0; const shutIn = this.blocked(c, player, hidden); if (shutIn) { c.load(); c.v = 0; c.brake = 1; if (c.rev > 0) c.rev = 0; } else if (c.rev > 0 || c.v < 0) c.v = 0;
      if ((shutIn || cross < 3) && c.v < 0.4 && !byPlayer) { c.jam = (c.jam || 0) + dt; if (c.jam > 2.2 + (i % 5) * 0.9) { c.jam = 0; c.rev = 1.1; } } else if (c.v > 2) c.jam = 0;
      if (c.v < 0.4 && gap < 6 && r.stopAt > 100) { c.stuck += dt; if (byPlayer && c.stuck > 2.2 && c.honk <= 0) { c.honk = R.range(3, 7); this.onHonk(c); } if ((D > 45 || dx * ps + dz * pc < -14) && !byPlayer && (c.stuck > 16 || (gap < 0.3 && c.stuck > 4 && !byPlayer))) c.ok = false; } else c.stuck = 0; c.honk -= dt;
      if (hidden) continue;
      this.graze(c, player, dx, dz, D, ps, pc);
    }
  }
  // agli incroci: fra poco due traiettorie si toccano? Chi ha meno diritto frena prima
  crossing(c, i) {
    let near = 1e9; const cars = this.cars; for (let j = 0; j < cars.length; j++) {
      const o = cars[j]; if (j === i || !o.ok || o.free > 0 || o.back || (c.mode === 'lane' && o.mode === 'lane')) continue; const dx = o.x - c.x, dz = o.z - c.z; if (dx * dx + dz * dz > 700) continue; const still = o.v < 1.2, a = c.rank + i * 1e-3, b = o.rank + j * 1e-3; if (!still && a > b) continue; if (!still && Math.abs(wrapAngle(o.yaw - c.yaw)) < 0.3) continue;
      for (const tau of [0.35, 0.8, 1.3, 1.9]) { const p = c.soon(tau, 2.5), x = p.x, z = p.z, y = p.yaw; let ox = o.x, oz = o.z, oy = o.yaw; if (!still) { const q = o.soon(tau, 0); ox = q.x; oz = q.z; oy = q.yaw; } const m = still ? 0.05 : 0.35; if (boxes(x, z, y, c.L / 2 + m, c.W / 2 + m, ox, oz, oy, o.L / 2, o.W / 2).pen > 0 && (ox - c.x) * Math.sin(c.yaw) + (oz - c.z) * Math.cos(c.yaw) > 0) { near = Math.min(near, Math.max(2.5, c.v) * tau + 0.9); break; } }
    } return near;
  }
  // il passo appena fatto entra in un'altra auto?
  blocked(c, p, hidden) {
    const mx = c.x - c.sv.x, mz = c.z - c.sv.z, hl = c.L / 2, hw = c.W / 2, hit = (x, z, yaw, l, w) => { if (Math.abs(x - c.x) + Math.abs(z - c.z) > (hl + l) * 1.5) return false; const h = boxes(c.x, c.z, c.yaw, hl, hw, x, z, yaw, l, w); if (h.pen < 0.03) return false; const was = h.pen, d = mx * h.nx + mz * h.nz; return d < 0 || was > boxes(c.sv.x, c.sv.z, c.sv.yaw, hl, hw, x, z, yaw, l, w).pen + 1e-4; };
    for (const o of this.cars) if (o !== c && o.ok && hit(o.x, o.z, o.yaw, o.L / 2, o.W / 2)) return true; for (const v of this.extra) if (hit(v.pos.x, v.pos.z, v.yaw, v.S.hl, v.S.hw)) return true; return !hidden && hit(p.pos.x, p.pos.z, p.yaw, p.S.hl, p.S.hw);
  }
  // scivolata dopo un urto: si ferma contro i muri e spinge le altre auto, senza passarci attraverso
  slide(c, dt) {
    c.free -= dt; const f = Math.exp(-2.6 * dt); c.vx *= f; c.vz *= f; c.w *= Math.exp(-3 * dt); c.x += c.vx * dt; c.z += c.vz * dt; c.yaw += c.w * dt; c.v = 0; c.brake = 1; c.haz = 1; this.walls(c);
    for (const o of this.cars) { if (o === c || !o.ok || Math.abs(o.x - c.x) + Math.abs(o.z - c.z) > (o.L + c.L) * 0.75) continue; const h = boxes(c.x, c.z, c.yaw, c.L / 2, c.W / 2, o.x, o.z, o.yaw, o.L / 2, o.W / 2); if (h.pen <= 0) continue; const { nx, nz, pen } = h, ov = o.free > 0 ? 0 : o.v, ox = o.free > 0 ? o.vx : Math.sin(o.yaw) * ov, oz = o.free > 0 ? o.vz : Math.cos(o.yaw) * ov, rn = (c.vx - ox) * nx + (c.vz - oz) * nz; c.x += nx * pen * 0.6; c.z += nz * pen * 0.6; o.x -= nx * pen * 0.4; o.z -= nz * pen * 0.4; if (rn < -0.8) { const J = -rn * 0.6; c.vx += nx * J; c.vz += nz * J; o.vx = ox - nx * J; o.vz = oz - nz * J; o.w = (o.free > 0 ? o.w : 0) + (R() - 0.5) * J * 0.2; o.free = Math.max(o.free, 1.3); o.back = null; } }
  }
  walls(c) {
    c.pin = 0; if (Math.max(Math.abs(c.x), Math.abs(c.z)) > 860) return; const s = Math.sin(c.yaw), k = Math.cos(c.yaw), r = c.W / 2, e = c.L / 2 - r;
    for (const o of [e, 0, -e]) {
      const hit = (dx, dz, pen) => { c.x += dx * pen; c.z += dz * pen; const vn = c.vx * dx + c.vz * dz; if (vn < 0) { c.vx -= dx * vn * 1.2; c.vz -= dz * vn * 1.2; } c.pin = 1; c.px = dx; c.pz = dz; }, x = c.x + s * o, z = c.z + k * o;
      for (const b of collidersNear(x, z)) { const px = clamp(x, b.x0, b.x1), pz = clamp(z, b.z0, b.z1), dx = x - px, dz = z - pz, d = Math.hypot(dx, dz); if (d === 0) { const q = [x - b.x0, b.x1 - x, z - b.z0, b.z1 - z], m = Math.min(...q), i = q.indexOf(m); hit(i === 0 ? -1 : i === 1 ? 1 : 0, i === 2 ? -1 : i === 3 ? 1 : 0, m + r); } else if (d < r) hit(dx / d, dz / d, r - d); }
      for (const p of posts) { const dx = x - p.x, dz = z - p.z; if (Math.abs(dx) > 3 || Math.abs(dz) > 3) continue; const d = Math.hypot(dx, dz), q = r + p.r; if (d < q && d > 0) hit(dx / d, dz / d, q - d); }
    }
  }
  // torna in corsia piano, e aspetta se c'è qualcuno in mezzo. In c.x, c.z, yaw c'è già il punto d'arrivo
  home(c, dt, p, yaw, hidden) {
    const B = c.back, x1 = c.x, z1 = c.z, y1 = yaw ?? c.yaw, T = Math.max(1.4, Math.hypot(x1 - B.x, z1 - B.z) / 3.5), at = t => { const k = t * t * (3 - 2 * t); c.x = lerp(B.x, x1, k); c.z = lerp(B.z, z1, k); c.yaw = B.yaw + wrapAngle(y1 - B.yaw) * k; }; at(Math.min(1, B.t + dt / T)); let clear = hidden || boxes(p.pos.x, p.pos.z, p.yaw, p.S.hl + 0.5, p.S.hw + 0.4, c.x, c.z, c.yaw, c.L / 2, c.W / 2).pen <= 0;
    if (clear) for (const o of this.cars) if (o !== c && o.ok && Math.abs(o.x - c.x) + Math.abs(o.z - c.z) < 9 && boxes(o.x, o.z, o.yaw, o.L / 2 + 0.2, o.W / 2 + 0.1, c.x, c.z, c.yaw, c.L / 2, c.W / 2).pen > 0) { clear = false; if (B.wait > 4 && c.mode === 'lane' && !c.rw) { c.s = clamp(c.s + c.dir * 4, c.axis === 0 ? bounds.x0 + 4 : bounds.z0 + 4, c.axis === 0 ? bounds.x1 - 4 : bounds.z1 - 4); B.wait = 2.5; } break; }
    if (clear) { B.t += dt / T; c.haz = 1; if (B.t >= 1) { c.back = null; c.haz = 0; } } else { B.wait += dt; c.haz = 1; at(B.t); }
  }
  // fuori città poche auto seguono le strade panoramiche, tenendo la sinistra
  rural(dt, player, on) {
    const px = player.pos.x, pz = player.pos.z, ps = Math.sin(player.yaw), pc = Math.cos(player.yaw), want = on ? Math.min(18, this.max >> 1) : 0; this.cars.forEach((c, i) => {
      if (i >= want) { c.ok = false; c.rw = null; c.x = c.z = 9999; return; } let d = Math.hypot(c.x - px, c.z - pz);
      if (!c.rw || !c.ok || d > 420) { this.dress(c); c.ok = false; c.rw = null; c.back = null; for (let k = 0; k < 14 && !c.ok; k++) { const r = ways[Math.floor(R() * ways.length)]; if (r.kind === 'sterrato' || r.id.startsWith('bivio')) continue; const q = Math.floor(R() * r.n), e = Math.hypot(r.x[q] - px, r.z[q] - pz); if (e < (c.seen ? 210 : 70) || e > 400) continue; c.rw = r; c.rd = R() < 0.5 ? 1 : -1; c.rs = q * r.ds; c.cruise = R.range(13, 20); c.v = c.cruise; c.ok = true; c.free = c.blink = 0; c.haz = 0; c.back = null; } c.seen = true; if (!c.ok) { c.x = c.z = 9999; return; } }
      const r = c.rw; if (c.free > 0) { this.slide(c, dt); if (c.free <= 0) { c.back = { x: c.x, z: c.z, yaw: c.yaw, t: 0, wait: 0 }; c.rs = r.locate(c.x, c.z).s; c.v = 0; c.haz = 0; } }
      else { let gap = 200; const f0 = Math.sin(c.yaw), f1 = Math.cos(c.yaw), see = (ox, oz, m) => { const ex = ox - c.x, ez = oz - c.z, f = ex * f0 + ez * f1; if (f > 0 && f < 60 && Math.abs(ex * f1 - ez * f0) < 2) gap = Math.min(gap, f - m); }; see(px, pz, 5); for (const o of this.cars) if (o !== c && o.ok && o.rd === c.rd) see(o.x, o.z, 5.5); const q = Math.round(c.rs / r.ds); let k = 0; for (let e = 0; e < 24; e += 4) k = Math.max(k, Math.abs(r.k[r.at(q + e * c.rd)])); const tv = Math.min(c.cruise, Math.sqrt(6 / Math.max(k, 1e-3)), Math.max(0, (gap - 3) * 0.7)); c.brake = tv < c.v - 0.6 ? 1 : 0; c.v += clamp(tv - c.v, -8 * dt, 3 * dt); if (c.back) c.v = 0; c.rs += c.rd * c.v * dt; if (r.closed) c.rs = (c.rs + r.len) % r.len; else if (c.rs < 4 || c.rs > r.len - 4) { c.ok = false; return; } const p = r.sample(c.rs, 2.5 * c.rd); c.x = p.x; c.z = p.z; c.yaw = c.rd > 0 ? p.yaw : p.yaw + Math.PI; c.vx = f0 * c.v; c.vz = f1 * c.v; if (c.back) this.home(c, dt, player, null); }
      const Q = c.rs / r.ds; c.y = surf(r, clamp(Q, 1, r.n - 2), c.x, c.z); c.sl = c.rd * (r.y[r.at(Math.round(Q) + 2)] - r.y[r.at(Math.round(Q) - 2)]) / (4 * r.ds); const dx = c.x - px, dz = c.z - pz; d = Math.hypot(dx, dz); if (Math.abs(player.y - c.y) < 1.6) this.graze(c, player, dx, dz, d, ps, pc);
    });
  }
  calm() { for (const c of this.cars) { c.rw = null; c.seen = false; c.ok = false; c.y = c.sl = 0; c.x = c.z = 9999; } }
  oncoming(a) { for (const o of this.cars) { if (!o.ok || o === a || o.mode !== 'lane' || o.axis !== a.axis || o.road !== a.road || o.dir === a.dir) continue; const d = (o.s - a.s) * a.dir; if (d > 0 && d < 34 && o.v > 1.5) return true; } return false; }
  // sfiorata: vicinissimi a tutta velocità, senza toccarsi
  graze(c, p, dx, dz, D) { if (D > c.L / 2 + 5) { c.near = 0; return; } if (c.near || Math.abs(p.speed) < 14) return; const h = boxes(p.pos.x, p.pos.z, p.yaw, p.S.hl, p.S.hw, c.x, c.z, c.yaw, c.L / 2, c.W / 2).pen, rel = Math.hypot(p.vel.x - Math.sin(c.yaw) * c.v, p.vel.z - Math.cos(c.yaw) * c.v); if (h <= 0 && h > -0.75 && rel > 14) { c.near = 1; this.onNear(-h, rel); } }
  nearby(x, z, r = 18) { const o = []; for (const c of this.cars) if (c.ok && Math.abs(c.x - x) < r && Math.abs(c.z - z) < r) o.push(c); return o; }
  // Contatto con un'auto guidata, da chiamare a ogni passo fisso della fisica: a qualunque velocità nessuno passa attraverso.
  // fixed: chi guida non si sposta (pilota automatico). Restituisce la forza dell'urto più forte.
  solve(p, list, fixed) {
    let top = 0; for (const c of list) {
      if (!c.ok || Math.abs(p.y - (c.y || 0)) > 1.5) continue; const dx = c.x - p.pos.x, dz = c.z - p.pos.z, reach = c.L / 2 + p.S.hl + 0.5; if (dx * dx + dz * dz > reach * reach) continue; const { pen, nx, nz } = boxes(p.pos.x, p.pos.z, p.yaw, p.S.hl, p.S.hw, c.x, c.z, c.yaw, c.L / 2, c.W / 2); if (pen <= 0) continue;
      const cs = Math.sin(c.yaw), cc = Math.cos(c.yaw), stuck = c.free > 0 && c.pin && -(nx * c.px + nz * c.pz) < -0.4, cm = stuck ? 60 : c.L > 6 ? 3 : 1.05, mass = fixed ? 0 : cm / (cm + p.S.m), kp = fixed ? 0 : stuck ? 1 : 0.5; p.pos.x += nx * pen * kp; p.pos.z += nz * pen * kp; c.x -= nx * pen * (1 - kp); c.z -= nz * pen * (1 - kp); c.near = 2;
      const vx = c.free > 0 ? c.vx : cs * c.v, vz = c.free > 0 ? c.vz : cc * c.v, rn = (p.vel.x - vx) * nx + (p.vel.z - vz) * nz; if (!(c.free > 0)) { c.vx = vx; c.vz = vz; c.w = 0; } c.free = Math.max(c.free, 1.1); c.back = null; if (rn >= 0) continue; const J = -rn * 1.22;
      p.vel.x += nx * J * mass; p.vel.z += nz * J * mass; c.free = 1.7; c.vx -= nx * J * (1 - mass); c.vz -= nz * J * (1 - mass); c.w = clamp(c.w + (nx * cc - nz * cs) * J * 0.12 * (R() < 0.5 ? 1 : 0.6), -2.4, 2.4); const ps = Math.sin(p.yaw), pc = Math.cos(p.yaw), arm = (c.x - p.pos.x) * ps + (c.z - p.pos.z) * pc; if (!fixed) p.yawV += clamp((nx * pc - nz * ps) * Math.sign(arm) * J * 0.05, -0.9, 0.9);
      if (-rn > 1.4) { dent(p, nx, nz, -rn); dent(c, -nx, -nz, -rn); p.hit = Math.min(1, -rn / 14); p.heaveV += 0.12; if (-rn > top) { top = -rn; this.last = c; } }
    } return top;
  }
  draw(dt, cam, player, neon, neonI, lampsOn) {
    const F = this.p.set(0, 0, -1).transformDirection(cam.matrixWorld), fx = F.x, fz = F.z, ex = cam.position.x, ez = cam.position.z; // salta ciò che sta dietro la camera
    const cnt = TYPES.map(() => 0), L = this.lights; let n = 0;
    for (const c of this.cars) { if (!c.ok) continue; const x = c.x, z = c.z, yaw = c.yaw;
      if ((x - ex) * fx + (z - ez) * fz < -9) continue;
      const T = TYPES[c.type], m = this.meshes[c.type], i = cnt[c.type]++, y = c.rw ? c.y : c.free > 0 ? (onRoad(x, z) ? 0 : 0.15) : 0, sl = c.rw ? c.sl || 0 : 0; this.e.set(c.brake * 0.012 - Math.atan(sl), yaw, 0); this.m.compose(this.p.set(x, y, z), this.q.setFromEuler(this.e), this.one); m.setMatrixAt(i, this.m); const g = m.geometry.attributes; g.iPaint.setXYZW(i, c.paint[0], c.paint[1], c.paint[2], c.seed); g.iDmg.setXYZW(i, ...(c.dmg || NONE)); g.iState.setXYZW(i, c.brake, c.haz ? (Math.floor(performance.now() / 350) % 2 ? 1 : -1) : c.blink, 1, 0); L.set(n++, x, y, z, yaw, T.L / 2, T.W / 2, c.brake, 1, T.yh, T.yt, null, 0, sl, 0); }
    this.meshes.forEach((m, i) => { m.count = cnt[i]; if (cnt[i]) { m.instanceMatrix.needsUpdate = true; m.geometry.attributes.iDmg.needsUpdate = m.geometry.attributes.iPaint.needsUpdate = m.geometry.attributes.iState.needsUpdate = true; } });
    L.commit(n); void player; void neon; void neonI; void lampsOn;
  }
}
export { yawOf, laneCoord };
