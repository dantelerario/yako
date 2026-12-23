// Turno in taxi: un solo orologio, clienti che alzano l'ombrello sul marciapiede, mance per chi guida come piace a loro.

import { rng, clamp, DISTRICTS } from './config.js';
import { curbSpot, route } from './layout.js';
import { inCity } from './world.js';
import { Missions } from './missions.js';

const R = rng((Date.now() ^ 0x2f6e2b1) >>> 0);
// umore: cosa lo fa salire e cosa lo fa scendere, al secondo o a evento
const MOODS = {
  fretta: { say: ['Di corsa! L’ultimo treno non aspetta me.', 'Ho lasciato il gas acceso. Forse. Vai!', 'Se arrivo prima di mia moglie, raddoppio la mancia.'], ask: 'Ha fretta: tieni alta la velocità', v: 30, up: 0.055, down: 0.05 },
  brivido: { say: ['Fammi sentire vivo. Curva di traverso, se riesci.', 'Il dottore dice niente emozioni. Il dottore non è qui.', 'Voglio poterlo raccontare. Derapa!'], ask: 'Vuole il brivido: derapa, salta, sfiora le altre auto', drift: 0.16, near: 0.16, jump: 0.2, down: 0.012 },
  calma: { say: ['Piano, per favore. Ho una zuppa in mano.', 'Sto componendo un haiku. Silenzio e niente scossoni.', 'Il gatto dorme. Se si sveglia, scendo.'], ask: 'Vuole calma: niente urti e niente derapate', up: 0.035, hit: 2.4, drift: -0.10, fast: 33 }
};
const WHO = ['Signora Mori', 'Un salaryman', 'Due studentesse', 'Il maestro Hoshi', 'Una cantante enka', 'Signor Kimura', 'Un robot di servizio', 'La cuoca del Tanuki', 'Un pescatore', 'Una hacker con l’ombrello', 'Il nonno di Sora', 'Un attore in costume'];
const OK = ['Meglio della giostra. Ecco, tieni il resto.', 'Cinque stelle. E non do mai cinque stelle.', 'Sei sicuro di non volere il mio numero? Per il taxi, dico.'], MEH = ['Arrivati. Suppongo.', 'La prossima volta prendo il treno.', 'Mi tremano le ginocchia. Non in senso buono.'];

export class Taxi extends Missions {
  constructor() { super(); this.taxi = true; this.reset(); }
  reset() { this.offers = []; this.job = null; this.path = null; this.clock = 70; this.cash = 0; this.n = 0; this.over = false; this.best = 0; this.warn = false; this.seen = 0; }
  // clienti a varie distanze: verde vicino, ambra medio, rosa lontano
  refill(x, z) {
    let k = 0; while (this.offers.length < 4 && k++ < 60) { const near = this.offers.length < 2, s = curbSpot(R, near ? 40 : 90, near ? 120 : 260, x, z); if (this.offers.some(o => Math.hypot(o.x - s.x, o.z - s.z) < 45)) continue; const q = Math.floor(R() * 3), len = [[180, 330], [330, 560], [560, 900]][q], t = curbSpot(R, len[0], len[1], s.x, s.z); if (!t) continue; const mood = R.pick(Object.keys(MOODS)); let who; do who = R.pick(WHO); while (this.offers.some(o => o.job.what === who)); this.offers.push({ ...s, to: t, q, mood, job: { what: who }, coat: R.pick([[0.5, 0.05, 0.12], [0.55, 0.36, 0.05], [0.06, 0.2, 0.5], [0.4, 0.4, 0.42]]), seed: R() }); this.cb.crowd?.(); }
  }
  take(o) {
    const d = o.to, p = route(o.x, o.z, d.x, d.z), len = p.length_m, M = MOODS[o.mood]; this.offers = []; this.clock += 4; this.job = { what: o.job.what, x: d.x, z: d.z, y: 0, key: d.key, len, t: 0, limit: 1e9, health: 0.5, mood: o.mood, base: Math.round((260 + len * 1.25) / 10) * 10, say: R.pick(M.say), ask: null, info: M.ask, hits: 0 }; this.path = p; this.fly = 0; this.cb.taken?.(this.job, DISTRICTS[d.key]); this.cb.crowd?.();
  }
  nudge(k) { if (this.job) this.job.health = clamp(this.job.health + k, 0, 1); }
  near() { const M = this.job && MOODS[this.job.mood]; if (M?.near) this.nudge(M.near); }
  damage(imp) { if (!this.job || imp < 1.6) return; const M = MOODS[this.job.mood], d = clamp(imp * 0.012 * (M.hit || 1), 0.02, 0.4); this.job.hits++; this.nudge(-d); this.cb.damage?.(this.job, d); }
  deliver() { const j = this.job, m = j.health, tip = Math.round(j.base * 1.3 * m * m / 10) * 10, more = Math.round(6 + j.len / 24 + m * 5), total = Math.round((j.base + tip) * (this.perk || 1) / 10) * 10; this.n++; this.clock += more; this.cash += total; this.job = null; this.path = null; this.cb.done?.({ taxi: true, j, total, tip, more, line: m > 0.72 ? R.pick(OK) : m < 0.35 ? R.pick(MEH) : 'Grazie. Tieni pure l’ombrello.' }); }
  drop() { this.job = null; this.path = null; this.cb.crowd?.(); }
  update(dt, p) {
    if (!this.on || this.over) return; const x = p.pos.x, z = p.pos.z, v = Math.abs(p.speed); this.hint = null; this.clock -= dt; if (this.clock < 10 && !this.warn) { this.warn = true; this.cb.late?.(); } else if (this.clock > 14) this.warn = false; if (this.clock <= 0) { this.clock = 0; this.over = true; this.job = null; this.path = null; this.offers = []; this.cb.end?.({ n: this.n, cash: this.cash }); return; }
    const j = this.job; if (j) {
      j.t += dt; const M = MOODS[j.mood]; if (M.v) this.nudge(v > M.v ? M.up * dt : v < 14 ? -M.down * dt : 0); if (M.fast) this.nudge(v > M.fast ? -0.05 * dt : v > 5 ? M.up * dt : 0); if (p.slip > 0.18 && v > 7 && M.drift) this.nudge(M.drift * dt); if (j.mood === 'brivido') { this.nudge(-M.down * dt); if (p.air > 0.06) this.fly += v * dt; else { if (this.fly > 8) this.nudge(M.jump); this.fly = 0; } }
      const d = Math.hypot(j.x - x, j.z - z); this.dist = d; if (d < 7) { if (v < 6) this.deliver(); else this.hint = 'Accosta per farlo scendere'; } else if (d < 34 && v > 13) this.hint = 'Ci sei quasi, frena';
    } else { if (inCity(x, z, 60)) this.refill(x, z); for (const o of this.offers) { const d = Math.hypot(o.x - x, o.z - z); if (d < 7) { if (v < 6) { this.take(o); break; } this.hint = 'Accosta per farlo salire'; } } const n = this.offers.length; this.offers = this.offers.filter(o => Math.hypot(o.x - x, o.z - z) < 330); if (this.offers.length !== n) this.cb.crowd?.(); }
    this.tick -= dt; if (this.tick <= 0) { this.tick = 0.4; let g = this.job; if (!g && this.offers.length) g = this.offers.reduce((a, b) => (Math.hypot(a.x - x, a.z - z) < Math.hypot(b.x - x, b.z - z) ? a : b)); this.goal = g; this.path = g ? route(x, z, g.x, g.z) : null; }
  }
}
