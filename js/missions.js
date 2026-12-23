// Consegne notturne: tre proposte sempre aperte, un carico alla volta, pagamento secondo tempo e cura.

import { rng, clamp, DISTRICTS } from './config.js';
import { curbSpot, route } from './layout.js';
import { worldRoute, landSpot, inCity } from './world.js';

const R = rng((Date.now() ^ 0x5bd1e995) >>> 0);
export const JOBS = [
  { what: 'Ramen per il piano 41', who: 'Signora Oda', line: 'Il brodo deve arrivare caldo. Se arriva fuori dalla ciotola, non arrivare.', ok: 'Ancora fumante. Sei un artista.', frag: 1.5, pay: 1.0 },
  { what: 'Un ricordo usato, sigillato', who: 'Banca dei ricordi', line: 'È l’estate di qualcun altro. Non ascoltarla.', ok: 'Intatto. Il cliente sta già piangendo.', frag: 1.1, pay: 1.5 },
  { what: 'Mano sinistra, taglia M', who: 'Officina protesi Kiba', line: 'Si muove un po’. È normale. Credo.', ok: 'Ha salutato quando ho aperto la scatola. Ottimo segno.', frag: 0.7, pay: 1.2 },
  { what: 'Dodici ombrelli trasparenti', who: 'Emporio Amefuri', line: 'Qui li perdono tutti. Ne servono altri entro stanotte.', ok: 'Già venduti nove. Torna domani.', frag: 0.3, pay: 0.8 },
  { what: 'Pesce rosso, vivo', who: 'Bancarella Kingyo', line: 'Si chiama Presidente. Frena piano.', ok: 'Presidente nuota. Presidente ti ringrazia.', frag: 2.0, pay: 1.5 },
  { what: 'Nastri di una radio spenta', who: 'Un ascoltatore', line: 'Trasmettevano fino al 1987. Poi solo pioggia.', ok: 'Senti? Sotto il fruscio c’è una voce.', frag: 0.8, pay: 1.1 },
  { what: 'Sakè per il santuario', who: 'Il guardiano', line: 'Gli dèi aspettano, ma non volentieri.', ok: 'Lascialo sotto il torii. Hanno già sete.', frag: 1.2, pay: 1.1 },
  { what: 'Batteria da taxi, calda', who: 'Turno 3, stazione Minato', line: 'Ho quattro clienti a bordo e nessuna luce.', ok: 'Riparto. Tieni la corsia e tieni il resto.', frag: 0.4, pay: 1.0 },
  { what: 'Lettera scritta a mano', who: 'Nessun mittente', line: 'Carta vera. Non farla bagnare.', ok: 'Nessuno scrive più. Grazie.', frag: 0.6, pay: 1.3 },
  { what: 'Neon rotto, kanji «notte»', who: 'Maestro Hoshi', line: 'Lo riaccendo entro l’alba, se me lo porti intero.', ok: 'Un tubo solo da rifare. Bravo.', frag: 1.8, pay: 1.4 },
  { what: 'Cuscino per capsula 209', who: 'Albergo a capsule', line: 'L’ospite dice che il vecchio russa.', ok: 'Silenzio totale al terzo piano. Mancia inclusa.', frag: 0.2, pay: 0.7 },
  { what: 'Torta con ottantotto candeline', who: 'Figlia della signora Mori', line: 'Se crolla dico che è arte moderna.', ok: 'In piedi! Restaci anche tu.', frag: 1.9, pay: 1.5 },
  { what: 'Chiave di un distributore', who: 'Tecnico di zona', line: 'Trecento lattine e nessuno che le liberi.', ok: 'Prendine una. Il caffè caldo è a destra.', frag: 0.2, pay: 0.8 },
  { what: 'Cartuccia senza etichetta', who: 'Sala giochi Tengoku', line: 'Dicono che ci sia dentro una città dove c’è il sole.', ok: 'Funziona. Però piove anche lì.', frag: 0.7, pay: 1.2 }
];

// richieste strane dei clienti: chi le esaudisce prende mezza paga in più
const ASKS = { drift: { n: [60, 90, 130, 180], say: n => `E voglio vederti arrivare di traverso: almeno ${n} metri di derapata.`, info: a => `Derapa per ${a.n} m: ${Math.floor(a.v)}` }, speed: { n: [130, 145, 160, 170], say: n => `Ah, e tocca i ${n}. Voglio sentirlo dal rumore.`, info: a => `Tocca i ${a.n} km/h: ${Math.floor(a.v)}` }, jump: { n: [14, 20, 28], say: n => `E fammi un salto di ${n} metri. Per me conta.`, info: a => `Salta ${a.n} m: ${Math.floor(a.v)}` } };
export const askInfo = a => (a.ok ? 'Richiesta esaudita' : ASKS[a.k].info(a));

export class Missions {
  constructor() { this.offers = []; this.job = null; this.path = null; this.streak = 0; this.done = 0; this.on = true; this.cb = {}; this.tick = 0; this.last = []; this.start = 0; }
  newJob() { let j; do j = R.pick(JOBS); while (this.last.includes(j)); this.last.push(j); if (this.last.length > 6) this.last.shift(); return j; }
  refill(x, z) { while (this.on && this.offers.length < 3) { const near = this.offers.length === 0 && !this.done; const s = curbSpot(R, near ? 60 : 90, near ? 130 : 330, x, z); if (this.offers.some(o => Math.hypot(o.x - s.x, o.z - s.z) < 60)) continue; const far = this.done + this.start > 1 && !this.offers.some(o => o.far) && R() < 0.45 ? landSpot(R) : null; this.offers.push({ ...s, far, job: this.newJob() }); } }
  // fuori città le proposte sono carichi da riportare in centro
  rural(x, z) { this.offers = this.offers.filter(o => o.land); let k = 0; while (this.on && this.offers.length < 3 && k++ < 80) { const s = landSpot(R), d = Math.hypot(s.x - x, s.z - z); if (d < 120 || d > 1100 || this.offers.some(o => Math.hypot(o.x - s.x, o.z - s.z) < 160)) continue; this.offers.push({ ...s, far: curbSpot(R, 0, 500, 0, 0), job: this.newJob() }); } }
  take(o) {
    const d = o.far || curbSpot(R, 220, 620, o.x, o.z), p = worldRoute(o.x, o.z, d.x, d.z, route), len = p.length_m; this.offers = [];
    this.job = { ...o.job, x: d.x, z: d.z, y: d.y || 0, key: d.key, len, limit: Math.round(o.far || o.land ? len / 19 + 26 : len / 12.5 + 16), t: 0, health: 1, base: Math.round((320 + len * 1.15) * o.job.pay / 10) * 10, hits: 0 }; this.path = p; if (this.done + this.start > 0 && R() < 0.62) { const k = o.far || o.land ? R.pick(['drift', 'speed', 'jump']) : R.pick(['drift', 'speed']), n = R.pick(ASKS[k].n); this.job.ask = { k, n, v: 0, ok: false, say: ASKS[k].say(n) }; } this.fly = 0; this.cb.taken?.(this.job, DISTRICTS[d.key]);
  }
  damage(imp) { if (!this.job) return; const d = clamp((imp - 1.2) * 0.028 * this.job.frag, 0, 0.5); if (d <= 0) return; this.job.health = Math.max(0, this.job.health - d); this.job.hits++; this.cb.damage?.(this.job, d); }
  deliver() {
    const j = this.job, left = j.limit - j.t, late = left < 0, q = late ? 0.4 : 1, tip = late ? 0 : Math.round(j.base * 0.5 * clamp(left / (j.limit * 0.45), 0, 1) / 10) * 10, care = Math.round(j.base * (0.45 * j.health + 0.55) * q / 10) * 10, perfect = j.health > 0.985 && !late;
    this.streak = perfect ? this.streak + 1 : 0; const bonus = perfect ? Math.round(j.base * 0.15 * Math.min(this.streak, 5) / 10) * 10 : 0, wish = j.ask?.ok ? Math.round(j.base * 0.5 / 10) * 10 : 0, total = care + tip + bonus + wish; this.done++; this.job = null; this.path = null; this.cb.done?.({ j, total, care, tip, bonus, wish, late, perfect, streak: this.streak });
  }
  drop() { this.job = null; this.path = null; this.streak = 0; }
  update(dt, p) {
    if (!this.on) { this.offers = []; this.path = null; return; } const x = p.pos.x, z = p.pos.z, v = Math.abs(p.speed); this.hint = null;
    if (this.job) { this.job.t += dt; const a = this.job.ask; if (a && !a.ok) { if (a.k === 'drift' && p.slip > 0.18 && v > 7) a.v += v * dt; else if (a.k === 'speed') a.v = Math.max(a.v, v * 3.78); else if (a.k === 'jump') { if (p.air > 0.06) { this.fly += v * dt; } else { a.v = Math.max(a.v, this.fly); this.fly = 0; } } if (a.v >= a.n) { a.ok = true; this.cb.wish?.(a); } } const d = Math.hypot(this.job.x - x, this.job.z - z); this.dist = d; if (d < 7) { if (v < 6) this.deliver(); else this.hint = 'Rallenta per consegnare'; } else if (d < 34 && v > 13) this.hint = 'Ci sei quasi, frena'; }
    else { const town = inCity(x, z, 60); if (town) { this.offers = this.offers.filter(o => !o.land); this.refill(x, z); } else this.rural(x, z); for (const o of this.offers) { const d = Math.hypot(o.x - x, o.z - z); if (d < 6.5) { if (v < 6) { this.take(o); break; } this.hint = 'Rallenta per caricare'; } } this.offers = this.offers.filter(o => Math.hypot(o.x - x, o.z - z) < (o.land ? 1300 : 460)); }
    this.tick -= dt; if (this.tick <= 0) { this.tick = 0.4; let g = this.job; if (!g && this.offers.length) g = this.offers.reduce((a, b) => Math.hypot(a.x - x, a.z - z) < Math.hypot(b.x - x, b.z - z) ? a : b); this.goal = g; this.path = g ? worldRoute(x, z, g.x, g.z, route) : null; }
  }
}
