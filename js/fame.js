// Fama, talenti, trofei, sfide del giorno. Qui non c'è grafica: solo conti, che si provano anche fuori dal gioco.

import { rng } from './config.js';

// ---------------------------------------------------------------- livelli
export const TOP = 40, need = l => 500 + 190 * l + 11 * l * l; // fama per passare dal livello l al successivo
export function levelOf(xp) { let l = 1; while (l < TOP && xp >= need(l)) { xp -= need(l); l++; } return { l, at: l >= TOP ? 1 : xp / need(l), left: l >= TOP ? 0 : Math.ceil(need(l) - xp) }; }
const RANK = [[1, 'Faro spento', '灯'], [5, 'Faccia nota', '顔'], [10, 'Voce di strada', '声'], [15, 'Nome sul muro', '名'], [20, 'Ombra veloce', '影'], [26, 'Padrone della pioggia', '雨'], [33, 'Leggenda di neon', '伝'], [40, 'Yakō', '夜']];
export const rankOf = l => RANK.filter(r => l >= r[0]).pop();

// ---------------------------------------------------------------- talenti: un punto a livello
export const TALENTS = {
  scia: ['Risucchio', '吸', 'In scia il turbo si carica più in fretta', ['+20%', '+40%', '+60%']], riflessi: ['Riflessi', '瞬', 'Il tempo rallentato dura di più', ['+30%', '+60%', '+100%']], nastro: ['Nastro lungo', '戻', 'Più riavvolgimenti in ogni gara', ['+1', '+2', '+3']],
  pugno: ['Pugno', '拳', 'Buttare fuori i rivali è più facile e carica più turbo', ['+15%', '+30%']], corazza: ['Corazza', '鎧', 'La carrozzeria si ammacca meno', ['−25%', '−50%']], scatto: ['Scatto', '発', 'La partenza perfetta spinge di più', ['+30%', '+60%']],
  catena: ['Mano ferma', '鎖', 'Le catene durano di più', ['+0,5 s', '+1 s', '+1,5 s']], fiuto: ['Nome che gira', '噂', 'Più fama da tutto', ['+8%', '+16%', '+25%']], ombra: ['Ombra', '隠', 'Le volanti ti perdono prima', ['−15%', '−30%', '−45%']],
  mercato: ['Parlantina', '商', 'Sconti su auto usate, pezzi e riparazioni', ['−5%', '−10%', '−15%']], viaggi: ['Scorciatoie', '抜', 'Viaggiare fra i covi costa meno', ['metà prezzo', 'gratis']], occhio: ['Occhio di daruma', '眼', 'I daruma vicini compaiono sulla mappa', ['a 150 m', 'a 400 m']]
};
export const spent = p => Object.keys(TALENTS).reduce((a, k) => a + (p[k] || 0), 0);
export const points = save => Math.max(0, levelOf(save.fame).l - 1 - spent(save.talents));
const T = (save, k, v) => v[Math.min(save.talents?.[k] || 0, v.length - 1)];
export const gift = {
  scia: s => T(s, 'scia', [1, 1.2, 1.4, 1.6]), riflessi: s => T(s, 'riflessi', [1, 1.3, 1.6, 2]), nastro: s => T(s, 'nastro', [0, 1, 2, 3]), pugno: s => T(s, 'pugno', [1, 1.15, 1.3]), corazza: s => T(s, 'corazza', [1, 0.75, 0.5]), scatto: s => T(s, 'scatto', [1, 1.3, 1.6]),
  catena: s => T(s, 'catena', [0, 0.5, 1, 1.5]), fiuto: s => T(s, 'fiuto', [1, 1.08, 1.16, 1.25]), ombra: s => T(s, 'ombra', [1, 0.85, 0.7, 0.55]), mercato: s => T(s, 'mercato', [1, 0.95, 0.9, 0.85]), viaggi: s => T(s, 'viaggi', [1, 0.5, 0]), occhio: s => T(s, 'occhio', [0, 150, 400])
};

// ---------------------------------------------------------------- catena di abilità
export const SKILLS = { drift: 'Derapata', near: 'Sfiorato', scia: 'In scia', volo: 'Volo', vmax: 'A tavoletta', contro: 'Contromano', cambio: 'Cambiata perfetta', giro: 'Giravolta', daruma: 'Daruma', muro: 'A un pelo', fuori: 'Volante fuori uso', radar: 'Impresa' };
export class Chain {
  constructor() { this.hold = 2.6; this.clear(); this.cb = {}; }
  clear() { this.pts = 0; this.kinds = new Set(); this.t = 0; this.last = ''; this.n = 0; this.run = {}; }
  get mult() { return Math.min(8, 1 + Math.max(0, this.kinds.size - 1) * 0.5 + Math.floor(this.n / 4) * 0.5); }
  get total() { return Math.round(this.pts * this.mult / 5) * 5; }
  // abilità secca: vale una volta
  hit(k, pts) { this.pts += pts; this.kinds.add(k); this.n++; this.t = this.hold; this.last = k; this.cb.hit?.(k, pts); }
  // abilità continua: si accumula finché dura, e conta come una dopo mezzo secondo
  flow(k, perSec, dt) { const r = this.run[k] ||= { t: 0, on: false }; r.seen = true; r.t += dt; if (r.t < 0.35) return; if (!r.on) { r.on = true; this.kinds.add(k); this.n++; this.cb.hit?.(k, 0); } this.pts += perSec * dt; this.t = Math.max(this.t, this.hold); this.last = k; }
  step(dt) { for (const k in this.run) { const r = this.run[k]; if (r.seen) r.seen = false; else delete this.run[k]; } if (!this.pts) return 0; this.t -= dt; if (this.t > 0) return 0; const v = this.total, m = this.mult, n = this.kinds.size; this.clear(); if (v < 60) return 0; this.cb.bank?.(v, m, n); return v; }
  crash() { const v = this.total; this.clear(); if (v >= 60) this.cb.lost?.(v); return v; }
}

// ---------------------------------------------------------------- la notte: fama ancora da mettere al sicuro
export const FEVER = [0, 1500, 4500, 10000, 18000]; // soglie: più ne porti addosso, più ti cercano e più vale
export class Night {
  constructor() { this.pot = 0; this.best = 0; this.t = 0; this.spot = 60; }
  get fever() { let f = 0; for (let i = 0; i < FEVER.length; i++) if (this.pot >= FEVER[i]) f = i; return f; }
  mult(police = 0) { return Math.min(6, 1 + this.fever * 0.5 + police); }
  add(v) { const f = this.fever; this.pot += v; return this.fever > f; }
  bank(police = 0) { const v = Math.round(this.pot * this.mult(police)); this.pot = 0; this.spot = 60; this.top = 0; return v; }
  lose() { const v = this.pot; this.pot = 0; this.spot = 60; this.top = 0; return v; }
}

// ---------------------------------------------------------------- numeri della carriera. note(chiave, quanto) è l'unico modo di contarli
export const STATS = { km: ['Strada percorsa', v => `${big(Math.round(v))} km`], gare: ['Gare corse', String], vinte: ['Gare vinte', String], podi: ['Podi', String], ko: ['Rivali buttati fuori', String], near: ['Auto sfiorate', String], drift: ['Metri di traverso', v => `${big(Math.round(v))} m`], volo: ['Volo più lungo', v => `${Math.round(v)} m`, 1], vmax: ['Velocità massima', v => `${Math.round(v)} km/h`, 1], catena: ['Catena migliore', v => big(Math.round(v)), 1], notte: ['Notte più ricca', v => `${big(Math.round(v))} di fama`, 1], fughe: ['Fughe riuscite', String], arresti: ['Volte in manette', String], crolli: ['Crolli sulla polizia', String], consegne: ['Consegne', String], corse: ['Corse in taxi', String], prese: ['Arresti in pattuglia', String], duelli: ['Duelli vinti', String], daruma: ['Daruma trovati', String], stelle: ['Stelle nelle imprese', String], foto: ['Foto scattate', String], giorni: ['Sfide del giorno', String], online: ['Gare online', String] };
export const isMax = k => !!STATS[k]?.[2];

// ---------------------------------------------------------------- trofei
export const TROPHIES = [
  ['prima', 'Prima pioggia', 'Finisci una gara', '雨', s => s.gare >= 1], ['vinci', 'Davanti a tutti', 'Vinci una gara', '勝', s => s.vinte >= 1], ['vinci25', 'Abitudine', 'Vinci 25 gare', '常', s => s.vinte >= 25], ['ko', 'Permesso', 'Butta fuori un rivale', '拳', s => s.ko >= 1], ['ko50', 'Demolizioni', 'Butta fuori 50 rivali', '壊', s => s.ko >= 50],
  ['near', 'Distanza di sicurezza', 'Sfiora 50 auto', '際', s => s.near >= 50], ['near500', 'Fra una goccia e l’altra', 'Sfiora 500 auto', '間', s => s.near >= 500], ['drift', 'Di traverso', 'Derapa per 2 km', '滑', s => s.drift >= 2000], ['drift30', 'Non va mai dritto', 'Derapa per 30 km', '流', s => s.drift >= 30000],
  ['volo', 'Senza patente di volo', 'Salta 40 metri', '飛', s => s.volo >= 40], ['v230', 'La lancetta trema', 'Tocca i 230 km/h', '速', s => s.vmax >= 230], ['catena', 'Tutto in un fiato', 'Una catena da 5.000', '鎖', s => s.catena >= 5000], ['catena2', 'Poesia', 'Una catena da 25.000', '詩', s => s.catena >= 25000],
  ['notte', 'Notte buona', 'Metti al sicuro 10.000 di fama in un colpo', '夜', s => s.notte >= 10000], ['notte2', 'Notte leggendaria', 'Metti al sicuro 60.000 di fama in un colpo', '伝', s => s.notte >= 60000], ['fuga', 'Mai visto', 'Semina la polizia', '逃', s => s.fughe >= 1], ['fuga20', 'Fantasma', 'Semina la polizia 20 volte', '霊', s => s.fughe >= 20], ['manette', 'Foto segnaletica', 'Fatti arrestare', '捕', s => s.arresti >= 1], ['crollo', 'Lavori in corso', 'Fai crollare un’impalcatura su una volante', '工', s => s.crolli >= 1],
  ['consegne', 'Puntuale', 'Fai 10 consegne', '荷', s => s.consegne >= 10], ['taxi', 'Tassista di notte', 'Porta 25 clienti', '客', s => s.corse >= 25], ['pattuglia', 'Dall’altra parte', 'Fai 10 arresti in pattuglia', '警', s => s.prese >= 10], ['duelli', 'Sguardo cattivo', 'Vinci 10 duelli', '挑', s => s.duelli >= 10], ['daruma', 'Primo occhio', 'Trova 10 daruma', '達', s => s.daruma >= 10], ['darumat', 'Secondo occhio', 'Trova tutti i daruma', '磨', (s, x) => s.daruma >= x.daruma],
  ['stelle', 'Cacciatore di stelle', 'Prendi 30 stelle nelle imprese', '星', s => s.stelle >= 30], ['stellet', 'Cielo sereno', 'Prendi tutte le stelle', '空', (s, x) => s.stelle >= x.stelle], ['notti', 'Metà della notte', 'Finisci sei notti di carriera', '半', (s, x) => x.notti >= 6], ['nottit', 'Alba', 'Finisci le dodici notti', '暁', (s, x) => x.notti >= 12], ['scuola', 'Promosso', 'Prendi la patente alla scuola guida', '免', (s, x) => x.scuola >= 8], ['scuolat', 'Primo della classe', 'Tutti ori alla scuola guida', '金', (s, x) => x.ori >= 8],
  ['garage', 'Posto auto', 'Possiedi otto mezzi', '車', (s, x) => x.auto >= 8], ['garaget', 'Collezionista', 'Possiedi tutti i mezzi', '全', (s, x) => x.auto >= x.mezzi], ['foto', 'Sorridi', 'Scatta una foto', '写', s => s.foto >= 1], ['giorni', 'Tutti i giorni', 'Completa le sfide per 7 giorni', '週', s => s.giorni >= 7], ['liv20', 'Ombra veloce', 'Arriva al livello 20', '影', (s, x) => x.lv >= 20], ['liv40', 'Yakō', 'Arriva al livello 40', '行', (s, x) => x.lv >= 40], ['online', 'In compagnia', 'Corri una gara online', '友', s => s.online >= 1], ['km', 'Mille chilometri', 'Percorri 1.000 km', '道', s => s.km >= 1000]
].map(([id, name, how, jp, ok]) => ({ id, name, how, jp, ok }));

// ---------------------------------------------------------------- sfide del giorno: uguali per tutti, cambiano a mezzanotte
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const hash = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const big = n => n.toLocaleString('it-IT', { useGrouping: 'always' });
const POOL = [['near', [15, 25, 40], n => `Sfiora ${n} auto in giro libero`], ['drift', [250, 400, 700], n => `Derapa per ${n} metri`], ['vinte', [1, 2], n => (n > 1 ? `Vinci ${n} gare` : 'Vinci una gara')], ['ko', [3, 5, 8], n => `Butta fuori ${n} rivali`], ['consegne', [2, 3], n => `Fai ${n} consegne`], ['corse', [4, 6], n => `Porta ${n} clienti in taxi`], ['prese', [2, 3], n => `Fai ${n} arresti in pattuglia`], ['fughe', [1, 2], n => (n > 1 ? `Semina la polizia ${n} volte` : 'Semina la polizia')], ['duelli', [1, 2], n => (n > 1 ? `Vinci ${n} duelli in strada` : 'Vinci un duello in strada')], ['daruma', [2, 4], n => `Trova ${n} daruma`], ['km', [12, 20, 30], n => `Percorri ${n} km`], ['catena', [2500, 6000], n => `Fai una catena da ${big(n)}`], ['notte', [5000, 12000], n => `Metti al sicuro ${big(n)} di fama in un colpo`], ['volo', [20, 32], n => `Salta ${n} metri`], ['gare', [3, 4], n => `Corri ${n} gare`]];
export function dayPlan(key, left = {}) {
  const R = rng(hash('yako' + key)), a = POOL.filter(p => !(p[0] === 'daruma' && left.daruma === 0)), T3 = []; while (T3.length < 3) { const p = a.splice(Math.floor(R() * a.length), 1)[0], n = p[1][Math.floor(R() * p[1].length)]; T3.push({ k: p[0], n, text: p[2](n), max: isMax(p[0]) }); } return { key, tasks: T3, seed: hash('gara' + key) };
}
// lo stato della giornata: riparte da zero quando cambia la data e conta i giorni di fila
export function dayState(save, key = dayKey(), left) {
  let D = save.daily; if (!D || D.key !== key) { const y = new Date(key + 'T12:00:00'); y.setDate(y.getDate() - 1); const ok = D && D.all && D.key === dayKey(y); D = save.daily = { key, v: [0, 0, 0], got: [false, false, false], all: false, race: 0, streak: ok ? D.streak || 0 : 0 }; } D.plan = undefined; return { D, plan: dayPlan(key, left) };
}
export function dayNote(save, k, v, key = dayKey()) { // ritorna gli obiettivi appena completati
  const { D, plan } = dayState(save, key), out = []; plan.tasks.forEach((t, i) => { if (t.k !== k || D.got[i]) return; D.v[i] = t.max ? Math.max(D.v[i], v) : D.v[i] + v; if (D.v[i] >= t.n) { D.got[i] = true; out.push(t); } }); if (out.length && D.got.every(Boolean) && !D.all) { D.all = true; D.streak = (D.streak || 0) + 1; out.all = true; } return out;
}
