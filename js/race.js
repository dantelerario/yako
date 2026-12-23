// La gara: griglia, semaforo, giri, posizioni, avversari, eliminazione, cronometro.

import { clamp, wrapAngle, rng } from './config.js';
import { getTrack } from './tracks.js';
import { Vehicle, bump, moverState } from './player.js';
import { VEHICLES } from './vehicles.js';

export const MODES = { gara: 'Gara singola', campionato: 'Campionato', inseguimento: 'Inseguimento', cronometro: 'Cronometro' };
export const POINTS = [10, 7, 5, 4, 3, 2, 1, 0];
export const RIVALS = [['Akane', 'kaze', 0xe8e6df], ['Goro', 'raijin', 0x1f3a9a], ['Mika', 'mame', 0xffa0c8], ['Ryo', 'oni', 0xd2541a], ['Sora', 'kappa', 0x35c06a], ['Tetsuo K.', 'tofu', 0xf0f0ea], ['Hana', 'yatai', 0xd01a2a], ['Jiro', 'taxi', 0xe2b81c], ['Nadia', 'kuroi', 0x0d2f86], ['Ispettore Oba', 'kage', 0x15171d], ['Signora Kato', 'bus', 0x1f6a4a]];
const SKILL = { facile: { v: 0.80, g: 0.72, err: 1.0, cut: 0, boost: 0.25 }, media: { v: 0.92, g: 0.86, err: 0.6, cut: 0.15, boost: 0.6 }, difficile: { v: 1.0, g: 0.97, err: 0.3, cut: 0.35, boost: 1 } };
const STEP = 1 / 120;

export class Race {
  // entries: [{ name, veh, paint, neon, kind: 'human' | 'ai' | 'remote', id }]
  constructor(o) {
    this.o = o; this.mode = o.mode; this.track = getTrack(o.track, o.rev); this.laps = o.laps || this.track.d.laps; this.time = o.startAt ?? -4.4; this.acc = 0; this.R = rng(o.seed || 1); this.cb = o.cb || {}; this.state = 'grid'; this.over = false; this.cutT = 26; this.elimLen = 24;
    this.racers = o.entries.map((e, k) => { const v = e.vehicle || new Vehicle(e.veh); v.setKind(e.veh); v.remote = e.kind === 'remote'; const g = this.track.grid(k); v.place(g.x, g.z, g.yaw, g.y); v.st.i = v.stF.i = v.stR.i = Math.round(((this.track.len + this.sAt(g.x, g.z)) % this.track.len) / this.track.main.ds) % this.track.main.n; const s = this.sAt(g.x, g.z); const r = { ...e, isAI: e.kind === 'ai' || !!e.isAI, v, k, s, prog: s - this.track.len, lap: 0, lapAt: 0, best: 0, times: [], finish: 0, out: false, wrong: 0, stuck: 0, pos: k + 1, ai: null, ghostT: 0 }; if (e.kind === 'ai') r.ai = this.brain(r, k); return r; });
    this.rank();
  }
  sAt(x, z) { return this.track.main.locate(x, z).s; }
  brain(r, k) { const S = SKILL[this.o.diff || 'media'], q = this.R; const v = r.v.S, sk = { ...S, v: S.v * (0.975 + 0.05 * q()), g: S.g * (0.96 + 0.07 * q()) }; return { sk, prof: this.track.speeds(v.g * sk.g * 0.96 * (this.track.d.grip || 1), 14 * (this.track.d.grip || 1), v.v * 1.22), bias: 0, wob: q() * 9, cut: null, cutLap: -1, k }; }

  think(r, dt) { // guida automatica: punta la traiettoria ideale, frena in tempo, schiva
    const T = this.track, M = T.main, v = r.v, A = r.ai, W = v.W || T.where(v.pos.x, v.pos.z, v.st), inp = { steer: 0, throttle: 1, brake: 0, hand: false, boost: false }, sp = Math.max(0, v.speed), look = 5.5 + sp * 0.36; let tx, tz, vt;
    for (const c of T.cuts) if (!W.cut && A.cutLap !== r.lap) { const e = M.closedDelta(c.s0, W.s); if (e > 0 && e < 40) { A.cutLap = r.lap; A.cut = this.R() < A.sk.cut ? c : null; } }
    if (A.cut) { // scorciatoia: rallenta, infila il vicolo, segue il suo asse; se la manca lascia perdere
      const c = A.cut, past = M.closedDelta(W.s, c.s0); if (W.cut === c) { const q = c.r.locate(v.pos.x, v.pos.z).s; if (q > c.r.len - 9) A.cut = null; else { const p = c.r.sample(q + look * 0.8); tx = p.x; tz = p.z; vt = q > 12 && q < c.r.len - 26 ? 24 : 12.5; } }
      else if (past > 9 || past < -60) A.cut = null; else { const p = c.r.sample(clamp(past + look * 0.9, 0, 16)); if (past > -26) { tx = p.x; tz = p.z; } vt = past > -20 ? 12.5 : past > -40 ? 20 : undefined; }
    }
    // sorpassi: si sposta di lato se c'è qualcuno davanti
    let want = 0; const s = Math.sin(v.yaw), c = Math.cos(v.yaw); for (const o of this.racers) { if (o === r || o.out) continue; const dx = o.v.pos.x - v.pos.x, dz = o.v.pos.z - v.pos.z, f = dx * s + dz * c, l = dx * c - dz * s; if (f > 0 && f < 6 + sp * 0.35 && Math.abs(l) < 2.3 && o.v.speed < sp + 2) want = l > 0 ? -2.6 : 2.6; }
    A.bias += (want - A.bias) * Math.min(1, dt * 2.5); const wob = Math.sin(this.time * 0.7 + A.wob) * 0.6 * A.sk.err;
    const q0 = (Math.round((W.s + look) / M.ds) % M.n + M.n) % M.n, o = clamp(T.off[q0] + A.bias + wob, -(M.w[q0] - 1.5), M.w[q0] - 1.5); if (tx === undefined) { tx = M.x[q0] + M.tz[q0] * o; tz = M.z[q0] - M.tx[q0] * o; }
    // ostacoli: rallenta se il treno sta per passare, gira al largo dalle palle
    let slow = 1; for (const m of T.movers) { const e = M.closedDelta(m.s, W.s); if (e < 0 || e > 70) continue; const st = moverState(m, this.time, T); if (m.t === 'cross') { const eta = e / Math.max(sp, 4); if (st.on && st.eta < eta + 0.7 && st.clear > eta - 0.4 && e > 4) slow = Math.min(slow, e < 9 ? 0 : clamp((e - 7) / 46, 0.05, 1)); } else if (e < 34) { const eta = e / Math.max(sp, 6), f = moverState(m, this.time + eta, T).u, side = f > 0 ? -1 : 1, d = side * (m.w - 1.6), k = clamp(1.4 - Math.abs(e - 14) / 24, 0, 1), i = M.at(Math.round(m.s / M.ds)); if (A.sk.err < 0.9) { tx += (M.x[i] + M.tz[i] * d - tx) * k * 0.75; tz += (M.z[i] - M.tx[i] * d - tz) * k * 0.75; } } }
    const da = wrapAngle(Math.atan2(tx - v.pos.x, tz - v.pos.z) - v.yaw); inp.steer = clamp(da * 3.0 - v.yawV * 0.10, -1, 1);
    const band = this.band || 0, qi = (Math.round((W.s + sp * 0.14) / M.ds) % M.n + M.n) % M.n; let tgt = vt ?? A.prof[qi] * A.sk.v * (1 + clamp((band - r.prog) / 320, -0.05, 0.08)); tgt *= slow; if (Math.abs(da) > 0.9) tgt = Math.min(tgt, 11);
    if (sp > tgt + 1.2) { inp.throttle = 0; inp.brake = clamp((sp - tgt) / 5, 0.25, 1); } else if (sp > tgt) inp.throttle = 0.25; if (slow === 0) { inp.throttle = 0; inp.brake = 1; if (sp < 0.8) inp.brake = 0; }
    if (v.boost > 0.35 && A.sk.boost > 0) { let str = true; for (let e = 0; e < 70 && str; e += 8) if (A.prof[M.at(qi + (e / M.ds | 0))] < v.S.v * 0.98) str = false; if (str && (v.boost > 0.9 || r.boosting) && this.time > 2) { r.boosting = v.boost > 0.4; inp.boost = this.R() < 0.98 || true; } if (A.sk.boost < 0.5 && r.lap === 0) inp.boost = false; } else r.boosting = false;
    // se resta incastrato, marcia indietro e poi rimessa in pista
    if (r.esc > 0) { r.esc -= dt; inp.throttle = 0; inp.brake = 1; inp.steer = -inp.steer; } else if (sp < 1.5 && slow > 0.1 && this.time > 1) { r.stuck += dt; if (r.stuck > 0.8) { r.stuck = 0; r.tries = (r.tries || 0) + 1; if (r.tries > 2) { r.tries = 0; this.reset(r); } else r.esc = 0.9; } } else { r.stuck = Math.max(0, r.stuck - dt); if (sp > 12) r.tries = 0; } return inp;
  }
  reset(r) { const T = this.track, v = r.v, W = v.W || T.where(v.pos.x, v.pos.z, v.st), p = T.main.sample(W.s), b = v.boost, i = W.i; v.place(p.x, p.z, p.yaw, p.y); v.st.i = v.stF.i = v.stR.i = T.main.at(Math.round(W.s / T.main.ds)); v.boost = b; r.stuck = 0; r.ghostT = 1.6; if (r.ai) r.ai.cut = null; void i; }

  update(dt, inputs) { // inputs: Map id corridore -> comandi
    const go = this.time >= 0; const t0 = this.time; this.time += dt; this.acc += dt; for (const k of [3, 2, 1, 0]) if (t0 < -k && this.time >= -k) this.cb.count?.(k); if (this.state === 'grid' && this.time >= 0) this.state = 'race';
    const human = this.racers.filter(r => !r.isAI && !r.out); this.band = human.length ? Math.max(...human.map(r => r.prog)) : 0; const cmd = this.racers.map(r => { if (r.out || r.v.remote) return null; if (!go) { const i = inputs.get(r.id); return { steer: i?.steer || 0, throttle: 0, brake: 0, hand: true, boost: false, rev: i?.throttle || 0 }; } if (r.kind === 'ai' || r.finish || this.over) { if (!r.ai) r.ai = this.brain(r, r.k); const i = this.think(r, dt); if (r.finish || this.over) { i.throttle *= 0.55; i.boost = false; } return i; } return inputs.get(r.id) || { steer: 0, throttle: 0, brake: 0 }; });
    while (this.acc >= STEP) { this.acc -= STEP; const env = { track: this.track, time: this.time - this.acc };
      this.racers.forEach((r, k) => { if (cmd[k]) { r.v.step(STEP, cmd[k], env); if (cmd[k].rev) r.v.rpm = Math.max(r.v.rpm, 0.2 + 0.6 * cmd[k].rev * (0.7 + 0.3 * Math.sin(this.time * 30))); } });
      for (let i = 0; i < this.racers.length; i++) for (let j = i + 1; j < this.racers.length; j++) { const a = this.racers[i], b = this.racers[j]; if (a.out || b.out || a.ghostT > 0 || b.ghostT > 0 || (a.v.remote && b.v.remote)) continue; const k = bump(a.v, b.v); if (k > 1.6) this.cb.bump?.(a, b, k); } }
    for (const r of this.racers) { r.ghostT = Math.max(0, r.ghostT - dt); if (r.out) continue; if (!r.v.remote) { this.progress(r, dt); this.lost(r, dt); } }
    this.rank(); if (this.mode === 'inseguimento' && go && !this.o.client) this.chase(dt); this.finish(dt);
  }
  progress(r, dt) {
    const T = this.track, v = r.v, W = v.W; if (!W) return; const d = T.main.closedDelta(W.s, r.s); if (Math.abs(d) < 90) r.prog += d; r.s = W.s; const tx = W.r.tx[W.i], tz = W.r.tz[W.i], dot = Math.sin(v.yaw) * tx + Math.cos(v.yaw) * tz; r.wrong = dot < -0.35 && v.speed > 3 ? r.wrong + dt : 0;
    const L = Math.floor(r.prog / T.len); if (L > r.lap - 1 && r.prog >= 0) { if (L >= r.lap) { if (r.lap > 0) { const t = this.time - r.lapAt; r.times.push(t); if (!r.best || t < r.best) r.best = t; this.cb.lap?.(r, t); } r.lap = L + 1; r.lapAt = this.time; if (this.mode !== 'cronometro' && this.mode !== 'inseguimento' && r.lap > this.laps && !r.finish) { r.finish = this.time; this.cb.finish?.(r); } } }
  }
  // fuori dai bordi aperti: dopo un volo nel vuoto, in acqua o troppo lontano si torna in pista
  lost(r, dt) { const v = r.v, W = v.W; if (!W || !this.track.land || r.ghostT > 1) return; const deep = v.sunk || W.in < -24 || (W.in < -1.2 && v.y < W.r.y[W.i] - 9); r.fall = deep ? (r.fall || 0) + dt : 0; if (r.fall > (v.sunk ? 0.25 : 0.7)) { r.fall = 0; this.cb.fall?.(r); this.reset(r); } }
  rank() { const o = [...this.racers].sort((a, b) => (a.out ? 1 : 0) - (b.out ? 1 : 0) || (a.out ? b.out - a.out : 0) || (a.finish && b.finish ? a.finish - b.finish : a.finish ? -1 : b.finish ? 1 : b.prog - a.prog)); o.forEach((r, i) => { r.pos = i + 1; }); this.order = o; }
  chase(dt) { const live = this.racers.filter(r => !r.out); if (live.length < 2) return; this.cutT -= dt; if (this.cutT <= 0) { this.cutT = this.elimLen; const last = this.order.filter(r => !r.out).pop(); this.eliminate(last); } }
  eliminate(r) { if (r.out) return; r.out = this.time; r.v.vel.set(0, 0, 0); this.rank(); this.cb.out?.(r); if (this.racers.filter(q => !q.out).length === 1) { const w = this.racers.find(q => !q.out); w.finish = this.time; this.rank(); this.cb.finish?.(w); } }
  finish(dt) {
    if (this.over || this.time < 0 || this.mode === 'cronometro' || this.o.client) return; const h = this.racers.filter(r => !r.isAI);
    if (this.mode === 'inseguimento') { const live = this.racers.filter(r => !r.out); if (live.length <= 1 || h.every(r => r.out)) { this.endT = (this.endT || 0) + dt; if (this.endT > 1.8) this.end(); } return; }
    if (h.length && h.every(r => r.finish)) this.endT = (this.endT || 0) + dt; else if (h.some(r => r.finish)) { this.wait = (this.wait || 0) + dt; if (this.wait > 40) this.endT = 9; } else if (!h.length && this.racers.every(r => r.finish)) this.endT = 9; if (this.endT > 2.2) this.end();
  }
  end() { if (this.over) return; this.over = true; const lead = this.order[0], T = this.track; for (const r of this.racers) if (!r.finish && !r.out && this.mode !== 'inseguimento') { const left = this.laps * T.len - r.prog, pace = Math.max(16, r.prog / Math.max(this.time, 1)); r.est = this.time + left / pace; } void lead; this.cb.end?.(this.order); }
}
export function rivals(n, taken, R, diff) { const pool = RIVALS.filter(r => diff !== 'facile' || !['kage', 'oni'].includes(r[1])), out = []; const a = [...pool]; while (out.length < n && a.length) { const k = Math.floor(R() * a.length), r = a.splice(k, 1)[0]; out.push({ name: r[0], veh: r[1], paint: r[2], neon: [0x19dfff, 0xff2d7a, 0xffb020, 0x35ff9e, 0xb35cff, 0xff3b2a][k % 6], kind: 'ai', id: 'ai' + out.length }); } void taken; void VEHICLES; return out; }
export const clock = t => { if (!t || !isFinite(t)) return '-:--.-'; const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s.toFixed(2).padStart(5, '0')}`; };
