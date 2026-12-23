// Pattuglia: la volante la guidi tu. La centrale segnala un'auto in fuga, tu la insegui, la stanchi e la fermi.

import { rng, clamp } from './config.js';
import { nodes, route } from './layout.js';
import { Vehicle, draftOf } from './player.js';
import { Police } from './police.js';

const R = rng((Date.now() ^ 0x3c6ef372) >>> 0);
const GANG = [['Kenta', 'mame', 0xe0a010], ['Occhi di gatto', 'tofu', 0xe8e6df], ['Tasso', 'taxi', 0x11131a], ['Rumi', 'kuroi', 0x0d2f86], ['Il Conte', 'kaze', 0xe8e6df], ['Medusa', 'kappa', 0x0c6b5c], ['Doppio Turno', 'yatai', 0xd2541a], ['Gorilla', 'oni', 0x15171d], ['Senza Nome', 'kage', 0x6a1f8a], ['Aria', 'zero', 0xf4f0ff]];
const WHY = ['Ha bruciato tre rossi e un carretto di patate dolci.', 'Auto rubata davanti al santuario. Il proprietario piange.', 'È scappato da un ristorante senza pagare. Undici ciotole.', 'Corsa clandestina. Stava anche vincendo.', 'Ha preso a noleggio duecento film e non li ha mai restituiti.', 'Trasporta neon di contrabbando. Si vede da lontano.', 'Guida contromano dalle nove. Dice che è una filosofia.', 'Ha rubato la statua del gatto portafortuna. Rivogliamo il gatto.'];
const DONE = ['Va bene, va bene. Però guidi bene, eh.', 'Mi fermo. Tanto avevo finito la benzina.', 'Le manette sono strette. La pioggia pure.', 'Complimenti. Nessuno mi aveva mai tamponato con tanto garbo.', 'Dica a mia madre che ho perso per colpa del semaforo.'];

export class Patrol {
  constructor() { this.on = false; this.v = new Vehicle('kaze'); this.cb = {}; this.offers = []; this.job = null; this.path = null; this.prey = null; this.reset(); }
  reset() { this.n = 0; this.miss = 0; this.cash = 0; this.wait = 3.5; this.prey = null; this.path = null; this.aidT = 0; this.tick = 0; this.order = []; }
  start() { this.reset(); this.on = true; } stop() { this.on = false; this.prey = null; this.path = null; }
  // una nuova segnalazione, più tosta a ogni arresto
  spawn(p) {
    const s = Math.sin(p.yaw), c = Math.cos(p.yaw), L = nodes.filter(n => { const d = Math.hypot(n.x - p.pos.x, n.z - p.pos.z); return d > 110 && d < 240; }); if (!L.length) return; L.sort((a, b) => ((b.x - p.pos.x) * s + (b.z - p.pos.z) * c) - ((a.x - p.pos.x) * s + (a.z - p.pos.z) * c)); const n = L[Math.floor(R() * Math.min(4, L.length))];
    const k = Math.min(GANG.length - 1, Math.floor(this.n * 0.8 + R() * 2.4)), [name, veh, paint] = GANG[k], v = this.v; v.setKind(veh); v.dmg = null; const q = route(n.x, n.z, n.x + (n.x - p.pos.x), n.z + (n.z - p.pos.z))[1] || n, yaw = Math.atan2(q.x - n.x, q.z - n.z) || 0; v.place(n.x + Math.cos(yaw) * 2.2, n.z - Math.sin(yaw) * 2.2, yaw); v.vel.set(Math.sin(yaw) * 12, 0, Math.cos(yaw) * 12); v.speed = 12;
    this.H = new Police(); this.H.level = clamp(1 + Math.floor(this.n / 2), 1, 3); this.u = { k: 0, v, stuck: 0, tries: 0, back: 0 }; this.goal = null; const hp = Math.min(170, 78 + this.n * 11); this.prey = { name, veh, paint, neon: [0xff2d7a, 0x35ff9e, 0xffb020, 0xb35cff][k % 4], hp, max: hp, t: 0, limit: 100 + this.n * 3, state: 'fuga', seen: false, d: 200, skill: Math.min(1, 0.72 + this.n * 0.04) }; this.cb.call?.(this.prey, WHY[(this.w = ((this.w ?? Math.floor(R() * WHY.length)) + 1) % WHY.length)], n);
  }
  // comandi del fuggitivo, a ogni fotogramma
  plan(dt, p, cars) {
    if (!this.on) return null; const P = this.prey; if (!P) { this.wait -= dt; if (this.wait <= 0) { this.wait = 1; this.spawn(p); } return null; } const v = this.v, idle = { steer: 0, throttle: 0, brake: v.speed > 0.4 ? 1 : 0, hand: false }; if (P.state !== 'fuga') return idle;
    const x = v.pos.x, z = v.pos.z; if (!this.goal || Math.hypot(this.goal.pos.x - x, this.goal.pos.z - z) < 48) { let b = null, bs = -1e9; for (let i = 0; i < 9; i++) { const n = nodes[Math.floor(R() * nodes.length)], d = Math.hypot(n.x - x, n.z - z); if (d < 130) continue; const ax = n.x - x, az = n.z - z, q = -((p.pos.x - x) * ax + (p.pos.z - z) * az) / (d * Math.max(8, Math.hypot(p.pos.x - x, p.pos.z - z))) + R() * 0.9; if (q > bs) { bs = q; b = n; } } if (b) { this.goal = { pos: { x: b.x, z: b.z }, vel: { x: 0, z: 0 }, yaw: 0, speed: 20, S: p.S }; this.u.path = null; } }
    if (!this.goal) return idle; const u = this.u, near = P.d < 75; u.d = near && this.n > 3 ? 90 : 60; u.see = false; u.look = 9; v.draft += (draftOf(v, p.pos.x, p.pos.z, p.yaw, p.speed) - v.draft) * Math.min(1, dt * 5); const o = this.H.think(u, dt, this.goal, cars), top = v.S.v * (P.seen ? P.skill : 0.42); if (v.speed > top) o.throttle = 0; if (u.tries > 3) { u.tries = 0; this.goal = null; } return o;
  }
  // speronata: più è forte, più lo stanca
  hit(k) { const P = this.prey; if (P?.state === 'fuga' && k > 1.6) { P.hp -= Math.min(34, k * 2.5); P.seen = true; } }
  after(dt, p) {
    if (!this.on) return; this.aidT = Math.max(0, this.aidT - dt); const P = this.prey, v = this.v; if (!P) { this.path = null; return; } P.d = Math.hypot(v.pos.x - p.pos.x, v.pos.z - p.pos.z); this.tick -= dt; if (this.tick <= 0) { this.tick = 0.5; this.path = P.state === 'fuga' && P.d > 26 ? route(p.pos.x, p.pos.z, v.pos.x, v.pos.z) : null; }
    if (P.state === 'fuga') {
      if (P.seen || P.d < 70) { if (!P.seen) { P.seen = true; this.cb.seen?.(P); } P.t += dt; } else P.t += dt * 0.4; if (P.d < 15) P.hp -= dt * 2.4; if (v.flat > 0) P.hp -= dt * 3; P.pin = Math.abs(v.speed) < 3.5 && P.d < 9 && P.seen ? (P.pin || 0) + dt : 0; if (P.pin > 1.6) P.hp = 0;
      if (P.hp <= 0) { P.hp = 0; P.state = 'resa'; P.s = 0; this.cb.yield?.(P); } else if (P.t > P.limit || P.d > 460) { this.miss++; this.cb.lost?.(P, this.miss); this.prey = null; this.path = null; this.wait = 4.5; this.goal = null; if (this.miss >= 3) this.cb.end?.({ n: this.n, cash: this.cash }); }
    } else if (P.state === 'resa') { P.s += dt; if ((Math.abs(v.speed) < 1 && P.d < 14 && P.s > 0.6) || P.s > 9) { this.n++; const fast = clamp(1 - P.t / P.limit, 0, 1), pay = Math.round((450 + this.n * 110) * (1 + fast) / 10) * 10; this.cash += pay; P.state = 'preso'; P.s = 0; this.cb.caught?.(P, pay, fast, DONE[Math.floor(R() * DONE.length)]); } }
    else { P.s += dt; if (P.s > 5.5 || P.d > 70) { this.prey = null; this.wait = 3; this.goal = null; } }
  }
}
