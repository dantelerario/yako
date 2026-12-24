// La gara: griglia, semaforo, giri, posizioni, avversari, eliminazione, cronometro.

import { clamp, wrapAngle, rng, lerp } from './config.js';
import { getTrack } from './tracks.js';
import { Vehicle, bump, moverState, draftOf } from './player.js';
import { bodies, COST, DUR, REARM } from './traps.js';
import { randomSig } from './tuning.js';
import { VEHICLES } from './vehicles.js';
import { FURY } from './ram.js';

export const MODES = { gara: 'Gara singola', campionato: 'Campionato', inseguimento: 'Inseguimento', derapata: 'Derapata', accelerazione: 'Accelerazione', streetx: 'Street X', duello: 'Duello in montagna', furia: 'Furia', cronometro: 'Cronometro' };
const LANE = [-5.4, -1.8, 1.8, 5.4], TRAPPED = ['gara', 'campionato', 'inseguimento', 'furia'], STAG = 16, KO = 130; // corsie dell'accelerazione; duello: distanza iniziale e distacco che chiude la sfida
// ogni passo ha il suo padrone: nome, auto, vernice, bravura
export const BOSSES = { tanada: ['Hana', 'yatai', 0xd01a2a, 0.94], shio: ['Sora', 'kappa', 0x35c06a, 0.96], tengu: ['Akane', 'kaze', 0xe8e6df, 0.98], ryu: ['Nadia', 'kuroi', 0x0d2f86, 1.0], yuki: ['Ispettore Oba', 'kage', 0x15171d, 1.01], jigoku: ['Ryo', 'oni', 0xd2541a, 1.03] };

// Punti derapata: la catena cresce con velocità e angolo, il moltiplicatore con la durata. Un urto la cancella.
export class Score {
  constructor() { this.total = this.chain = this.t = this.idle = this.best = 0; this.mult = 1; this.wall = 0; }
  // along: quanto si va nel senso giusto; edge: metri dal bordo. Ritorna 'presa', 'persa' o null
  step(dt, v, along, edge) {
    const sp = Math.hypot(v.vel.x, v.vel.z), b = Math.abs(Math.atan2(v.side, Math.max(v.speed, 0.1))) * 57.3; if (v.hit > this.wall + 0.1 && this.chain > 0) { const hard = v.hit > 0.34; this.wall = v.hit; if (!hard) { this.t = Math.max(0, this.t - 1.5); return null; } this.chain = this.t = 0; this.mult = 1; return 'persa'; } this.wall = v.hit;
    if (v.air < 0.05 && sp > 7 && b > 9 && b < 80 && along > 0.2) { this.idle = 0; this.t += dt; this.edge = edge < 1.7; this.mult = Math.min(5, 1 + Math.floor(this.t / 1.5)); this.chain += sp * Math.min(b / 26, 1.6) * (this.edge ? 1.5 : 1) * 4 * dt; }
    else if (this.chain > 0 && (this.idle += dt) > 1.1) return this.bank(); return null;
  }
  bank() { const g = Math.round(this.chain * this.mult / 10) * 10; this.chain = this.t = this.idle = 0; this.mult = 1; if (g < 100) return null; this.total += g; this.last = g; this.best = Math.max(this.best, g); return 'presa'; }
  get live() { return Math.round(this.total + this.chain * this.mult); }
}
export const POINTS = [10, 7, 5, 4, 3, 2, 1, 0];
export const RIVALS = [['Akane', 'kaze', 0xe8e6df], ['Goro', 'raijin', 0x1f3a9a], ['Mika', 'mame', 0xffa0c8], ['Ryo', 'oni', 0xd2541a], ['Sora', 'kappa', 0x35c06a], ['Tetsuo K.', 'tofu', 0xf0f0ea], ['Hana', 'yatai', 0xd01a2a], ['Jiro', 'taxi', 0xe2b81c], ['Nadia', 'kuroi', 0x0d2f86], ['Ispettore Oba', 'kage', 0x15171d], ['Signora Kato', 'bus', 0x1f6a4a]];
const SKILL = { facile: { v: 0.80, g: 0.72, err: 1.0, cut: 0, boost: 0.25, trap: 0.05 }, media: { v: 0.92, g: 0.86, err: 0.6, cut: 0.15, boost: 0.6, trap: 0.16 }, difficile: { v: 1.0, g: 0.97, err: 0.3, cut: 0.35, boost: 1, trap: 0.34 } };
const STEP = 1 / 120;

const M0 = (T, s) => T.main.w[T.main.at(Math.round(s / T.main.ds))];
export class Race {
  // entries: [{ name, veh, paint, neon, kind: 'human' | 'ai' | 'remote', id }]
  constructor(o) {
    this.o = o; this.mode = o.mode; this.track = getTrack(o.track, o.rev); this.laps = o.laps || this.track.d.laps; this.time = o.startAt ?? -4.4; this.acc = 0; this.R = rng(o.seed || 1); this.cb = o.cb || {}; this.state = 'grid'; this.over = false; this.cutT = 26; this.elimLen = 24;
    const T = this.track, drift = this.drift = o.mode === 'derapata' || o.lesson?.k === 'drift', drag = this.drag = o.mode === 'accelerazione'; this.pair = o.mode === 'duello'; this.calm = this.pair || drift || o.mode === 'scuola'; this.fury = null; /* niente ostacoli mobili: qui conta solo la guida */ this.dist = drag ? T.d.dist : 0; this.fired = new Map(); this.trapsOn = o.traps !== false && TRAPPED.includes(o.mode) && T.traps.length > 0; this.aiTrap = 0;
    // nelle derapate si va uno alla volta: gli avversari hanno già un punteggio da battere
    let ents = o.entries; this.board = []; if (drift && o.mode !== 'scuola') { const Q = rng((o.seed || 1) ^ 0x5bd1), M = T.main; let a = 0; for (let q = 0; q < M.n; q++) a += Math.min(1, Math.abs(M.k[q]) / 0.022) * M.ds; this.par = a * this.laps * 6.4; const S = { facile: [0.15, 0.42], media: [0.34, 0.80], difficile: [0.65, 1.25] }[o.diff || 'media']; ents = o.entries.filter(e => e.kind !== 'ai' && !e.isAI); const ai = o.entries.filter(e => e.kind === 'ai' || e.isAI); this.board = ai.map((e, k) => ({ ...e, isAI: true, goal: Math.round(this.par * (S[0] + (S[1] - S[0]) * (ai.length > 1 ? k / (ai.length - 1) : 0.6) + (Q() - 0.5) * 0.08) / 10) * 10, pts: 0, w: 0.7 + Q() * 0.7 })); }
    const grid = k => { if (drag) return T.main.sample(T.len - 3 - Math.floor(k / 4) * 9, LANE[[1, 2, 0, 3][k % 4]]); if (this.pair) return T.main.sample(T.len - (k ? 7 + STAG : 7)); return T.grid(k); };
    this.racers = ents.map((e, k) => { const v = e.vehicle || new Vehicle(e.veh); v.setKind(e.veh); v.remote = e.kind === 'remote'; v.manual = drag; v.dry = o.mode === 'streetx'; const g = grid(k); v.place(g.x, g.z, g.yaw, g.y); v.st.i = v.stF.i = v.stR.i = Math.round(((this.track.len + this.sAt(g.x, g.z)) % this.track.len) / this.track.main.ds) % this.track.main.n; const s = this.sAt(g.x, g.z); const r = { ...e, isAI: e.kind === 'ai' || !!e.isAI, v, k, s, prog: s - this.track.len, lap: 0, lapAt: 0, best: 0, times: [], finish: 0, out: false, wrong: 0, stuck: 0, pos: k + 1, ai: null, ghostT: 0, pts: 0, rev: 0, lane: [1, 2, 0, 3][k % 4], score: drift ? new Score() : null }; if (e.kind === 'ai') r.ai = this.brain(r, k); return r; });
    this.rank();
  }
  sAt(x, z) { return this.track.main.locate(x, z).s; }
  brain(r, k) { const S = SKILL[this.o.diff || 'media'], q = this.R; const v = r.v.S, sk = { ...S, v: S.v * (0.975 + 0.05 * q()) * (r.level || 1), g: S.g * (0.96 + 0.07 * q()) * (r.level || 1) }; return { sk, prof: this.track.speeds(v.g * sk.g * 0.96 * (this.track.d.grip || 1), 14 * (this.track.d.grip || 1), v.v * 1.22), bias: 0, wob: q() * 9, eye: q(), red: 0.80 + q() * 0.3 * S.err, cut: null, cutLap: -1, k }; }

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
    const F = this.fury && !r.finish ? this.fury.aim(r, W, sp) : null; if (F && F.d !== null && !W.cut) { const i = M.at(Math.round((W.s + 3 + sp * 0.22) / M.ds)), d = clamp(F.d, 1.2 - M.w[i], M.w[i] - 1.2); tx = M.x[i] + M.tz[i] * d; tz = M.z[i] - M.tx[i] * d; }
    // ostacoli: rallenta se il treno sta per passare, gira al largo dalle palle
    let slow = 1; for (const m of this.calm ? [] : T.movers) { let e = M.closedDelta(m.s, W.s); if (Math.abs(e) > 110) continue; const st = moverState(m, this.time, T); if (st.storm) e += st.es; if (e < 0 || e > 70 || (st.bolt && !st.warn)) continue; if (m.t === 'cross') { const eta = e / Math.max(sp, 4); if (st.on && st.eta < eta + 0.7 && st.clear > eta - 0.4 && e > 4) slow = Math.min(slow, e < 9 ? 0 : clamp((e - 7) / 46, 0.05, 1)); } else if (e < 34) { const eta = e / Math.max(sp, 6), f = m.t === 'ball' ? moverState(m, this.time + eta, T).u : st.u, side = f > 0 ? -1 : 1, d = side * (m.w - 1.6), k = clamp(1.4 - Math.abs(e - 14) / 24, 0, 1), i = M.at(Math.round(m.s / M.ds)); if (A.sk.err < 0.9) { tx += (M.x[i] + M.tz[i] * d - tx) * k * 0.75; tz += (M.z[i] - M.tx[i] * d - tz) * k * 0.75; } } }
    // trappole scattate: chi ha riflessi si butta dal lato libero
    let care = 1; for (const [n, t] of this.fired) { const a = this.time - t, p = T.traps[n]; if (a > DUR || a < 0.35 + A.sk.err * 0.7) continue; const e = M.closedDelta(p.s, W.s); if (e < -5 || e > 64) continue; care = Math.min(care, 0.62 + Math.abs(e) / 170); if (p.kind === 'gas') continue; const k = clamp(1.5 - Math.abs(e - 8) / 40, 0, 0.92), i = M.at(Math.round((W.s + Math.min(look, Math.max(e, 6))) / M.ds)); tx += (M.x[i] + M.tz[i] * p.gap - tx) * k; tz += (M.z[i] - M.tx[i] * p.gap - tz) * k; }
    if (this.trapsOn && (A.eye -= dt) < 0) { A.eye = 0.5; const a = v.boost >= COST && this.time - this.aiTrap > 9 && this.aim(r); if (a && this.R() < A.sk.trap * (a.h ? 1.4 : 0.6)) { this.aiTrap = this.time; this.spring(r); } }
    if (v.red && v.r01 > A.red && this.R() < 0.5) v.want = true;
    const da = wrapAngle(Math.atan2(tx - v.pos.x, tz - v.pos.z) - v.yaw); inp.steer = clamp(da * 3.0 - v.yawV * 0.10, -1, 1);
    const band = this.band || 0, qi = (Math.round((W.s + sp * 0.14) / M.ds) % M.n + M.n) % M.n; let tgt = vt ?? A.prof[qi] * A.sk.v * (1 + clamp((band - r.prog) / 320, -0.05, 0.08)); if (F) tgt = clamp(F.v, 9, tgt * 1.16); if (r.pace) tgt = r.pace > 2 ? Math.min(tgt, r.pace) : tgt * r.pace; tgt *= slow * care; if (Math.abs(da) > 0.9) tgt = Math.min(tgt, 11);
    if (sp > tgt + 1.2) { inp.throttle = 0; inp.brake = clamp((sp - tgt) / 5, 0.25, 1); } else if (sp > tgt) inp.throttle = 0.25; if (slow === 0) { inp.throttle = 0; inp.brake = 1; if (sp < 0.8) inp.brake = 0; }
    if (v.boost > 0.35 && A.sk.boost > 0) { let str = true; for (let e = 0; e < 70 && str; e += 8) if (A.prof[M.at(qi + (e / M.ds | 0))] < v.S.v * 0.98) str = false; if (str && (v.boost > 0.62 || r.boosting) && this.time > 2) { r.boosting = v.boost > 0.36; inp.boost = this.R() < 0.98 || true; } if (A.sk.boost < 0.5 && r.lap === 0) inp.boost = false; } else r.boosting = false;
    // se resta incastrato, marcia indietro e poi rimessa in pista
    if (r.esc > 0) { r.esc -= dt; inp.throttle = 0; inp.brake = 1; inp.steer = -inp.steer; } else if (sp < 1.5 && slow > 0.1 && this.time > 1) { r.stuck += dt; if (r.stuck > 0.8) { r.stuck = 0; r.tries = (r.tries || 0) + 1; if (r.tries > 2) { r.tries = 0; this.reset(r); } else r.esc = 0.9; } } else { r.stuck = Math.max(0, r.stuck - dt); if (sp > 12) r.tries = 0; } return inp;
  }
  // aiuto per chi guida col pollice: accompagna lo sterzo lungo la strada e alza il piede prima delle curve strette. Chi sterza decide sempre
  assist(r, i) {
    const T = this.track, M = T.main, v = r.v, W = v.W, k = i.help, sp = Math.max(0, v.speed); if (!W || W.cut || this.drift || i.hand || v.drift > 0.25 || sp < 7 || r.wrong > 0) return i; const g = T.d.grip || 1, P = r.prof ||= T.speeds(v.S.g * 0.86 * g, 13 * g, v.S.v * 1.3), o = { ...i };
    const d = clamp(W.d, 1.5 - M.w[W.i], M.w[W.i] - 1.5), p = M.sample(W.s + 6 + sp * 0.40, d * 0.8), a = clamp(wrapAngle(Math.atan2(p.x - v.pos.x, p.z - v.pos.z) - v.yaw) * 3 - v.yawV * 0.10, -1, 1), u = Math.abs(i.steer), same = a * i.steer >= 0; o.steer = clamp(i.steer + a * k * (same ? 1 - u : Math.max(0, 1 - 2.2 * u)), -1, 1);
    const q = Math.min(1, k * 1.4), lat = v.vel.x * M.tz[W.i] - v.vel.z * M.tx[W.i], T1 = 0.6, dr = lat * T1 + 0.5 * (v.yawV * sp - M.k[W.i] * sp * sp) * T1 * T1; // dove sarà di lato fra poco
    if (i.dig && u > 0.5 && same) o.steer = Math.sign(i.steer) * Math.min(1, lerp(1, Math.abs(a) * 1.5 + 0.30, q)); // coi tasti: mai più sterzo di quanto serve alla curva
    for (const e of [-1, 1]) { const left = M.w[W.i] - v.S.hw - e * (W.d + dr); if (left < 1) o.steer = lerp(o.steer, -e, q * clamp((1 - left) / 2.4, 0, 0.9)); } // sta per finire contro il bordo: lo scosta
    const top = P[M.at(Math.round((W.s + sp * 0.22) / M.ds))] * lerp(1.22, 1.0, q); if (sp > top + 1) { o.throttle = 0; o.boost = false; if (sp > top + lerp(3, 1.5, q)) o.brake = Math.max(i.brake, clamp((sp - top - 1) / 6, 0, 0.35 + 0.65 * q)); } return o;
  }
  // accelerazione: destra e sinistra cambiano corsia, a tenerla ci pensa l'auto
  strip(r, i, dt) {
    const T = this.track, M = T.main, v = r.v, W = v.W || T.where(v.pos.x, v.pos.z, v.st), sp = Math.max(0, v.speed), A = r.ai, o = { throttle: 1, brake: 0, hand: false, boost: false };
    if (i) { const s = Math.abs(i.steer) > 0.45 ? Math.sign(i.steer) : 0; if (s && s !== r.ls) r.lane = clamp(r.lane + s, 0, 3); r.ls = s; Object.assign(o, { throttle: i.throttle, brake: i.brake, boost: i.boost }); }
    else { if ((v.r01 > A.red || v.limT > 0.1 + A.sk.err * 0.25) && v.gear < 6) v.want = true; if (v.boost > 0.9 && this.time > 2 + A.k) r.boosting = true; if (v.boost < 0.05) r.boosting = false; o.boost = r.boosting && A.sk.boost > 0.5; for (const m of T.movers) { const e = M.closedDelta(m.s, W.s), st = moverState(m, this.time, T); if (e > 4 && e < 110 && st.on) { const eta = e / Math.max(sp, 6); if (st.eta < eta + 0.5 && st.clear > eta - 0.3) { o.throttle = 0; o.brake = e < 60 ? 1 : 0; } } } }
    const p = M.sample(W.s + 9 + sp * 0.5, LANE[r.lane]); o.steer = clamp(wrapAngle(Math.atan2(p.x - v.pos.x, p.z - v.pos.z) - v.yaw) * 3.2 - v.yawV * 0.12, -1, 1); return o;
  }
  // ---- trappole: pronta, a tiro, scatto
  ready(n) { const t = this.fired.get(n); return t === undefined || this.time - t > REARM; }
  aim(r) {
    if (!this.trapsOn || r.out || r.finish || this.time < 6) return null; const M = this.track.main; let b = null;
    for (const p of this.track.traps) { if (!this.ready(p.n)) continue; const e = M.closedDelta(p.s, r.s); if (e < 16 || e > 230) continue; let n = 0, h = false; for (const o of this.racers) { if (o === r || o.out || o.finish) continue; const f = M.closedDelta(p.s, o.s); if (f > -3 && f < 52 && f < e - 6) { n++; if (!o.isAI) h = true; } } if (n && (!b || e < b.e)) b = { p, n, h, e }; } return b;
  }
  spring(r) { const a = this.aim(r); if (!a) return 0; if (r.v.boost < COST) return -1; r.v.boost -= COST; this.fire(a.p.n, this.time, r); return 1; }
  fire(n, t, by) { if (!this.track.traps[n]) return; this.fired.set(n, t); this.cb.trap?.(this.track.traps[n], by, t); }
  // partenza: i giri giusti al via danno uno scatto, troppi fanno pattinare
  launch(r) { const v = r.v, q = r.isAI ? this.R() < 0.75 - SKILL[this.o.diff || 'media'].err * 0.6 ? 1 : 0 : r.rev > 0.60 && r.rev < 0.84 ? 1 : r.rev >= 0.84 ? -1 : 0; if (q > 0) { const p = r.isAI ? 1 : this.o.perk?.scatto || 1; v.kick = 0.9 * p; v.gain(0.2 * p, 'via'); } else if (q < 0 && this.drag) v.shift = 0.55; this.cb.launch?.(r, q); }
  reset(r) { const T = this.track, v = r.v, W = v.W || T.where(v.pos.x, v.pos.z, v.st), b = v.boost, i = W.i; let p = T.main.sample(W.s); r.soft = null; { const near = (x, z) => this.racers.some(o => o !== r && !o.out && Math.hypot(o.v.pos.x - x, o.v.pos.z - z) < o.v.S.hl + v.S.hl + 0.6 && Math.abs(o.v.y - p.y) < 4); let ok = false; for (let k = 0; k < 24 && !ok; k++) { const s = W.s - Math.floor(k / 3) * 6, w = M0(T, s), d = [0, 1, -1][k % 3] * Math.min(2.6, w - 1.4), q = T.main.sample(s, d); if (!near(q.x, q.z)) { p = q; ok = true; } } if (!ok) r.soft = new Set(this.racers.filter(o => o !== r)); } v.place(p.x, p.z, p.yaw, p.y); v.st.i = v.stF.i = v.stR.i = T.main.at(Math.round(W.s / T.main.ds)); v.boost = b; r.stuck = 0; r.ghostT = 1.6; if (r.ai) r.ai.cut = null; void i; }

  update(dt, inputs) { // inputs: Map id corridore -> comandi
    const go = this.time >= 0; const t0 = this.time; this.time += dt; this.acc += dt; for (const k of [3, 2, 1, 0]) if (t0 < -k && this.time >= -k) this.cb.count?.(k); if (this.state === 'grid' && this.time >= 0) this.state = 'race';
    const human = this.racers.filter(r => !r.isAI && !r.out); this.band = human.length ? Math.max(...human.map(r => r.prog)) : 0; const cmd = this.racers.map(r => { if (r.out || r.v.remote) return null; if (r.ko > 0) return { steer: r.v.yawV > 0 ? 1 : -1, throttle: 0, brake: 0, hand: true, boost: false }; if (!go) { const i = inputs.get(r.id); r.rev = clamp(r.rev + (i?.throttle > 0.3 ? 0.62 : -1.2) * dt, 0, 1); return { steer: this.drag ? 0 : i?.steer || 0, throttle: 0, brake: 0, hand: true, boost: false, rev: r.rev }; } if (r.kind === 'ai' || r.finish || this.over) { if (!r.ai) r.ai = this.brain(r, r.k); const i = this.drag && !r.finish ? this.strip(r, null, dt) : this.think(r, dt); if (r.finish || this.over) { i.throttle *= 0.55; i.boost = false; } return i; } const i = inputs.get(r.id) || { steer: 0, throttle: 0, brake: 0 }; return this.drag ? this.strip(r, i, dt) : i.help ? this.assist(r, i) : i; });
    if (t0 < 0 && this.time >= 0) for (const r of this.racers) if (!r.v.remote) this.launch(r);
    for (const r of this.racers) if (!r.v.remote && !r.out) { let d = 0; for (const o of this.racers) if (o !== r && !o.out) d = Math.max(d, draftOf(r.v, o.v.pos.x, o.v.pos.z, o.v.yaw, o.v.speed)); r.v.draft += (d - r.v.draft) * Math.min(1, dt * 5); }
    while (this.acc >= STEP) { this.acc -= STEP; const env = { track: this.track, time: this.time - this.acc, bodies: null, calm: this.calm }; for (const [n, t] of this.fired) if (env.time - t < DUR + 1) bodies(this.track.traps[n], env.time - t, env.bodies ||= []);
      this.racers.forEach((r, k) => { if (cmd[k]) { r.v.step(STEP, cmd[k], env); if (cmd[k].rev) r.v.rpm = Math.max(r.v.rpm, 0.14 + 0.82 * cmd[k].rev); } });
      for (let i = 0; i < this.racers.length; i++) for (let j = i + 1; j < this.racers.length; j++) { const a = this.racers[i], b = this.racers[j]; if (a.out || b.out || (a.v.remote && b.v.remote)) continue; if (a.soft || b.soft) { const q = a.soft?.has(b) ? a : b.soft?.has(a) ? b : null; if (q) { if (Math.hypot(a.v.pos.x - b.v.pos.x, a.v.pos.z - b.v.pos.z) < a.v.S.hl + b.v.S.hl + 0.5) continue; q.soft.delete(q === a ? b : a); if (!q.soft.size) q.soft = null; } } const k = bump(a.v, b.v); if (k > 1.6) this.cb.bump?.(a, b, k); } }
    for (const r of this.racers) { r.ghostT = Math.max(0, r.ghostT - dt); if (r.out) continue; if (!r.v.remote) { this.progress(r, dt); this.lost(r, dt); if (r.score && go && !r.finish && r.v.W) { const W = r.v.W, v = r.v, e = r.score.step(dt, v, (v.vel.x * W.r.tx[W.i] + v.vel.z * W.r.tz[W.i]) / 20, W.in - v.S.hw); r.pts = r.score.live; if (e) this.cb.chain?.(r, e, r.score.last); } } }
    if (this.drift && go) { const L = this.laps * this.track.len, h = Math.max(0, ...this.racers.map(r => (r.finish ? L : r.prog))); for (const b of this.board) b.pts = Math.round(b.goal * Math.pow(clamp(h / L, 0, 1), b.w) / 10) * 10; }
    this.rank(); if (this.mode === 'inseguimento' && go && !this.o.client) this.chase(dt); this.finish(dt);
  }
  progress(r, dt) {
    const T = this.track, v = r.v, W = v.W; if (!W) return; const d = T.main.closedDelta(W.s, r.s); if (Math.abs(d) < 90) r.prog += d; r.s = W.s; const tx = W.r.tx[W.i], tz = W.r.tz[W.i], dot = Math.sin(v.yaw) * tx + Math.cos(v.yaw) * tz; r.wrong = dot < -0.35 && v.speed > 3 ? r.wrong + dt : 0;
    if (this.drag) { if (r.prog >= 0 && !r.lap) { r.lap = 1; r.lapAt = Math.max(0, this.time); } if (r.prog >= this.dist && !r.finish) { r.finish = this.time; r.vmax = v.speed; this.cb.finish?.(r); } return; } const L = Math.floor(r.prog / T.len); if (L > r.lap - 1 && r.prog >= 0) { if (L >= r.lap) { if (r.lap > 0) { const t = this.time - r.lapAt; r.times.push(t); if (!r.best || t < r.best) r.best = t; this.cb.lap?.(r, t); } r.lap = L + 1; r.lapAt = this.time; if (!['cronometro', 'inseguimento', 'furia', 'scuola'].includes(this.mode) && r.lap > this.laps && !r.finish) { r.finish = this.time; if (r.score) { r.score.bank(); r.pts = r.score.total; } this.cb.finish?.(r); } } }
  }
  // fuori dai bordi aperti: dopo un volo nel vuoto, in acqua o troppo lontano si torna in pista
  lost(r, dt) { const v = r.v, W = v.W; if (!W || !this.track.land || r.ghostT > 1) return; const deep = v.sunk || W.in < -24 || (W.in < -1.2 && v.y < W.r.y[W.i] - 9); r.fall = deep ? (r.fall || 0) + dt : 0; if (r.fall > (v.sunk ? 0.25 : 0.7)) { r.fall = 0; this.cb.fall?.(r); this.reset(r); } }
  rank() { if (this.drift) { const o = [...this.racers, ...this.board].sort((a, b) => b.pts - a.pts); o.forEach((r, i) => { r.pos = i + 1; }); this.order = o; return; } if (this.mode === 'furia') { const o = [...this.racers].sort((a, b) => (b.kos || 0) - (a.kos || 0) || (a.isAI ? 1 : 0) - (b.isAI ? 1 : 0) || b.prog - a.prog); o.forEach((r, i) => { r.pos = i + 1; r.pts = r.kos || 0; }); this.order = o; return; } const o = [...this.racers].sort((a, b) => (a.out ? 1 : 0) - (b.out ? 1 : 0) || (a.out ? b.out - a.out : 0) || (a.finish && b.finish ? a.finish - b.finish : a.finish ? -1 : b.finish ? 1 : b.prog - a.prog)); o.forEach((r, i) => { r.pos = i + 1; }); this.order = o; }
  chase(dt) { const live = this.racers.filter(r => !r.out); if (live.length < 2) return; this.cutT -= dt; if (this.cutT <= 0) { this.cutT = this.elimLen; const last = this.order.filter(r => !r.out).pop(); this.eliminate(last); } }
  eliminate(r) { if (r.out) return; r.out = this.time; r.v.vel.set(0, 0, 0); this.rank(); this.cb.out?.(r); if (this.racers.filter(q => !q.out).length === 1) { const w = this.racers.find(q => !q.out); w.finish = this.time; this.rank(); this.cb.finish?.(w); } }
  finish(dt) {
    if (this.over || this.time < 0 || this.mode === 'cronometro' || this.mode === 'scuola' || this.o.client) return; if (this.mode === 'furia') { const h = this.racers.filter(r => !r.isAI); if (this.time >= FURY.time || h.every(r => r.wrecks >= FURY.lives)) this.end(); return; } const h = this.racers.filter(r => !r.isAI);
    if (this.pair) { // vince chi guadagna di più rispetto alla distanza di partenza
      const [a, b] = this.racers, g = a.prog - b.prog - STAG; a.margin = g; b.margin = -g; if (this.ko || this.racers.some(r => r.finish)) { this.endT = (this.endT || 0) + dt; if (this.endT > 1.7) this.end(); } else if (Math.abs(g) > KO && this.time > 4) { this.ko = true; this.cb.ko?.(g > 0 ? a : b); } return; }
    if (this.mode === 'inseguimento') { const live = this.racers.filter(r => !r.out); if (live.length <= 1 || h.every(r => r.out)) { this.endT = (this.endT || 0) + dt; if (this.endT > 1.8) this.end(); } return; }
    if (h.length && h.every(r => r.finish)) this.endT = (this.endT || 0) + dt; else if (h.some(r => r.finish)) { this.wait = (this.wait || 0) + dt; if (this.wait > 40) this.endT = 9; } else if (!h.length && this.racers.every(r => r.finish)) this.endT = 9; if (this.endT > 2.2) this.end();
  }
  end() { if (this.over) return; this.over = true; const lead = this.order[0], T = this.track; for (const r of this.racers) if (!r.finish && !r.out && this.mode !== 'inseguimento' && this.mode !== 'furia' && !this.pair && !this.drift) { const left = (this.dist || this.laps * T.len) - r.prog, pace = Math.max(16, r.prog / Math.max(this.time, 1)); r.est = this.time + left / pace; } void lead; this.cb.end?.(this.order); }
}
export function rivals(n, taken, R, diff) { const pool = RIVALS.filter(r => diff !== 'facile' || !['kage', 'oni'].includes(r[1])), out = []; const a = [...pool]; while (out.length < n && a.length) { const k = Math.floor(R() * a.length), r = a.splice(k, 1)[0]; out.push({ name: r[0], veh: r[1], paint: r[2], neon: [0x19dfff, 0xff2d7a, 0xffb020, 0x35ff9e, 0xb35cff, 0xff3b2a][k % 6], sig: randomSig(R, { facile: 0.25, media: 0.5, difficile: 0.8 }[diff] || 0.5), kind: 'ai', id: 'ai' + out.length }); } void taken; void VEHICLES; return out; }
export const clock = t => { if (!t || !isFinite(t)) return '-:--.-'; const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s.toFixed(2).padStart(5, '0')}`; };
