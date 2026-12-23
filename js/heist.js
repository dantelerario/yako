// Guardie e ladri online: i ladri raccolgono sacchi sparsi per la città, le guardie li fermano con le volanti.
// Ognuno decide per la propria auto (presa di un sacco, arresto) e lo dice agli altri; l'arbitro tiene il tempo.

import { rng } from './config.js';
import { nodes, curbSpot, KOBAN } from './layout.js';

export const LAST = 240, FREE = 4.4;
// chi fa cosa: a ogni partita si gira, così prima o poi tocca a tutti
export function roles(ids, turn) { const n = ids.length, g = Math.max(1, Math.floor((n + (turn % 2 && n % 2 ? 1 : 0)) / 2)), o = {}; ids.forEach((id, i) => { o[id] = (i + turn * g) % n < g ? 'G' : 'L'; }); return o; }

export class Heist {
  constructor(cfg, me) {
    this.role = cfg.roles?.[me] === 'G' ? 'G' : 'L'; this.roles = cfg.roles || {}; this.at = cfg.at; this.k = 0; this.jail = 0; this.hold = 0; this.grab = 0; this.over = null; const L = Object.values(this.roles).filter(r => r === 'L').length, R = rng(cfg.seed >>> 0); this.L = L; this.goalB = 2 + 2 * L; this.goalA = 1 + L; this.free = 0;
    this.spots = []; let x = -KOBAN.x * 0.4, z = -KOBAN.z * 0.4; for (let i = 0; i < this.goalB + 2; i++) { const s = curbSpot(R, 190, 430, x, z); this.spots.push(s); x = s.x; z = s.z; } this.R = R;
  }
  get cop() { return this.role === 'G'; }
  get bag() { return this.spots[Math.min(this.k, this.spots.length - 1)]; }
  isCop(id) { return this.roles[id] === 'G'; }
  // partenza: le guardie dal posto di polizia, i ladri lontani, vicino al primo sacco
  home(i) { if (this.cop) return { x: KOBAN.out.x, z: KOBAN.out.z + 14 + i * 8, yaw: KOBAN.out.yaw }; return this.away([{ x: KOBAN.x, z: KOBAN.z }], i); }
  away(from, i = 0) { const L = nodes.map(n => ({ n, d: Math.min(900, ...from.map(f => Math.hypot(n.x - f.x, n.z - f.z))) - Math.hypot(n.x - this.bag.x, n.z - this.bag.z) * 0.5 })).sort((a, b) => b.d - a.d), n = L[Math.min(L.length - 1, i * 2)].n; return { x: n.x + 2.4, z: n.z, yaw: 0 }; }
  time(now) { return (now - this.at) / 1000; } // negativo prima del via
  // il ladro alla guida: sta prendendo il sacco? lo stanno fermando? Restituisce 'sacco', 'preso' o niente
  me(dt, p, cops) {
    if (this.cop || this.over) return null; this.free = Math.max(0, this.free - dt); const b = this.bag, v = Math.abs(p.speed), d = Math.hypot(b.x - p.pos.x, b.z - p.pos.z); this.dist = d; this.grab = d < 8 && v < 9 ? this.grab + dt : 0;
    const near = cops.some(c => Math.hypot(c.x - p.pos.x, c.z - p.pos.z) < 7.6); this.hold = near && v < FREE && !this.free ? this.hold + dt : Math.max(0, this.hold - dt * 1.5); if (this.hold > 1.6) { this.hold = 0; return 'preso'; } if (this.grab > 0.7) { this.grab = 0; return 'sacco'; } return null;
  }
  took(n) { if (n !== this.k || this.over) return false; this.k++; return true; }
  // finita? L: vincono i ladri, G: vincono le guardie
  verdict(t) { if (this.k >= this.goalB) return 'L'; if (this.jail >= this.goalA) return 'G'; if (t > LAST) return this.k / this.goalB >= this.jail / this.goalA ? 'L' : 'G'; return null; }
}
