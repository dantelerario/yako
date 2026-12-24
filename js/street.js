// La città che ti conosce: fama da mettere al sicuro nei covi, catene di abilità, imprese a stelle,
// daruma da rompere, auto usate in vendita per strada, impalcature da far crollare su chi insegue.

import { clamp, rng, wrapAngle } from './config.js';
import { roads, alleys, posts, districtAt, route, KOBAN, curbSpot } from './layout.js';
import { loops, LINKS, landHits, worldRoute, DIRT } from './world.js';
import { RADARS, REDS, KMH } from './law.js';
import { Vehicle } from './player.js';
import { VEHICLES } from './vehicles.js';
import { Score } from './race.js';
import { Beacon } from './fx.js';
import { Holo, Darumas, rigParts } from './holo.js';
import { Chain, Night, gift, hash } from './fame.js';
import { randomSig, withPart, KEYS } from './tuning.js';

const it = n => Math.round(n).toLocaleString('it-IT', { useGrouping: 'always' }), far = (L, p, d) => L.every(q => Math.hypot(q.x - p.x, q.z - p.z) > d);
// punto lungo una via di città: t da 0 a 1 fra due incroci, l dal centro
const at = (axis, i, k, t = 0.5, l = 0) => { const r = roads[axis][i], a = roads[1 - axis][k], b = roads[1 - axis][k + 1], s = a.c + a.hw + (b.c - b.hw - a.c - a.hw) * t; return { x: axis ? r.c + l : s, z: axis ? s : r.c + l, y: 0, yaw: axis ? 0 : Math.PI / 2, w: r.hw, axis }; };
const on = (id, f, d = 0) => { const r = loops[id], p = r.sample(f * r.len, 0), w = p.w, q = d ? r.sample(f * r.len, d > 0 ? w - d : -w - d) : p; return { x: q.x, z: q.z, y: q.y, yaw: q.yaw, w }; };

// ---------------------------------------------------------------- covi
const den = (id, name, jp, p) => ({ id, name, jp, ...p });
const link = id => { const L = LINKS[id], r = loops[id], q = r.locate(L.a.x, L.a.z); let f = (q.s + 60) / r.len; for (let k = 0; k < 40; k++) { const i = r.at(Math.round(f * r.n)); if (!r.br[i] && Math.abs(r.k[i]) < 0.012) break; f += 6 / r.len; } return on(id, f % 1, 2.2); };
export const DENS = [
  den('piazza', 'Garage della piazza', '家', at(1, 5, 4, 0.7, -4)), den('molo', 'Hangar del molo', '港', at(1, 10, 1, 0.5, 6.6)), den('bagni', 'Bagni di Edo', '湯', at(1, 1, 6, 0.4, -4)), den('ruota', 'Dietro la ruota', '輪', at(0, 9, 2, 0.5, 4)), den('fonderia', 'Vecchia fonderia', '鉄', at(1, 11, 9, 0.5, 4)), den('santuario', 'Sotto il torii', '宮', at(0, 1, 3, 0.5, -4)),
  den('tengu', 'Rifugio dei cedri', '杉', link('tengu')), den('yuki', 'Baita bianca', '白', link('yuki')), den('shio', 'Faro di Shio', '灯', link('shio')), den('tanada', 'Granaio delle risaie', '米', link('tanada')), den('jigoku', 'Terme di zolfo', '硫', link('jigoku')), den('ryu', 'Casello della gola', '関', link('ryu'))
];

// ---------------------------------------------------------------- imprese: tre stelle ciascuna
const speed = (id, name, p, s) => ({ id, name, k: 'velo', p0: p, s, x: p.x, z: p.z, y: p.y }), drift = (id, name, l, a, m, s) => { const f = m / loops[l].len, p0 = on(l, a), p1 = on(l, (a + f) % 1); return { id, name, k: 'drift', loop: l, p0, p1, len: m, s, x: p0.x, z: p0.z, y: p0.y }; }, jump = (id, name, l, f, s) => { const p = on(l, f); return { id, name, k: 'volo', loop: l, p0: p, s, x: p.x, z: p.z, y: p.y }; };
export const FEATS = [
  speed('v-denki', 'Radar pirata, viale est', at(1, 8, 3), [140, 165, 190]), speed('v-baia', 'Radar pirata, Lungobaia', at(1, 10, 6), [140, 170, 195]), speed('v-miya', 'Radar pirata, santuario', at(1, 2, 4), [140, 165, 190]), speed('v-zero', 'Radar pirata, Viale Zero', at(0, 6, 8), [145, 170, 195]), speed('v-sud', 'Radar pirata, viale sud', at(0, 10, 4), [140, 165, 190]),
  speed('v-ring', 'Curva veloce nord', on('anello', 0.115), [160, 185, 205]), speed('v-ring2', 'Rettilineo sul mare', on('anello', 0.30), [160, 185, 205]), speed('v-ring3', 'Discesa ovest', on('anello', 0.80), [160, 185, 205]),
  drift('d-tengu', 'Tornanti di traverso', 'tengu', 0.303, 300, [400, 1200, 2800]), drift('d-yuki', 'Neve di lato', 'yuki', 0.827, 300, [400, 1200, 2800]), drift('d-shio', 'Scogliera', 'shio', 0.735, 300, [400, 1200, 2800]), drift('d-tanada', 'Fra i gradoni', 'tanada', 0.351, 300, [400, 1200, 2800]), drift('d-jigoku', 'Cenere e gomma', 'jigoku', 0.884, 300, [400, 1200, 2800]), drift('d-ryu', 'Orlo sottile', 'ryu', 0.425, 300, [400, 1200, 2800]),
  jump('j-nord', 'Dosso nord', 'anello', 0.06, [14, 26, 36]), jump('j-est', 'Dosso est', 'anello', 0.36, [10, 20, 30]), jump('j-sud', 'Dosso sud', 'anello', 0.62, [9, 18, 28]), jump('j-tengu', 'Salto del Tengu', 'tengu', 0.10, [14, 24, 33]), jump('j-yuki', 'Trampolino bianco', 'yuki', 0.74, [9, 16, 24]), jump('j-shio', 'Sopra le onde', 'shio', 0.10, [16, 27, 36]), jump('j-jigoku', 'Volo di cenere', 'jigoku', 0.17, [6, 11, 16]), jump('j-ryu', 'Oltre la gola', 'ryu', 0.86, [6, 11, 16])
];
export const starsOf = (f, v) => f.s.filter(q => v >= q).length;
export const unit = (f, v) => (f.k === 'velo' ? `${Math.round(v)} km/h` : f.k === 'volo' ? `${Math.round(v)} m` : `${it(v)} punti`);
const TOTAL = FEATS.length * 3;

// ---------------------------------------------------------------- daruma: sempre negli stessi posti, da cercare
export const DARUMA = (() => {
  const R = rng(8817), L = []; const A = alleys.filter((a, i) => i % 3 === 0 && a.x1 - a.x0 > 4.6 && a.z1 - a.z0 > 4.6).slice(0, 18); for (const a of A) { const p = a.axis === 0 ? { x: a.x0 + (a.x1 - a.x0) * R.range(0.3, 0.7), z: a.c } : { x: a.c, z: a.z0 + (a.z1 - a.z0) * R.range(0.3, 0.7) }; if (far(L, p, 60)) L.push({ ...p, y: 0.15 }); }
  for (let k = 0; k < 900 && L.length < 38; k++) { const p = curbSpot(R, 0, 900, 0, 0); if (far(L, p, 92) && far(DENS, p, 26)) L.push({ x: p.x, z: p.z, y: 0 }); }
  for (const id of ['tengu', 'yuki', 'shio', 'tanada', 'jigoku', 'ryu']) { const r = DIRT[id], q = r.sample(r.len * 0.5); L.push({ x: q.x, z: q.z, y: q.y }); for (let k = 0, n = 0; k < 200 && n < 2; k++) { const l = loops[id], i = Math.floor(R() * l.n), s = R.chance(0.5) ? 1 : -1, w = l.w[i]; if (l.br[i]) continue; const p = { x: l.x[i] + l.tz[i] * s * (w - 0.9), z: l.z[i] - l.tx[i] * s * (w - 0.9), y: l.y[i] }; let bad = !far(L, p, 220); landHits(p.x, p.z, t => { if (Math.hypot(t.x - p.x, t.z - p.z) < 3) bad = true; }); if (bad) continue; L.push(p); n++; } }
  for (let k = 0, n = 0; k < 300 && n < 4; k++) { const l = loops.anello, i = Math.floor(R() * l.n), s = R.chance(0.5) ? 1 : -1; if (l.br[i]) continue; const p = { x: l.x[i] + l.tz[i] * s * (l.w[i] - 0.9), z: l.z[i] - l.tx[i] * s * (l.w[i] - 0.9), y: l.y[i] }; if (far(L, p, 420)) { L.push(p); n++; } }
  return L.map((p, n) => ({ ...p, n }));
})();

// ---------------------------------------------------------------- impalcature a cavallo delle vie
export const RIGS = (() => { const R = rng(3390), L = [], busy = [...RADARS, ...REDS, ...DENS.slice(0, 6), ...FEATS.slice(0, 5)]; for (let k = 0; k < 900 && L.length < 10; k++) { const axis = R.chance(0.5) ? 1 : 0, i = R.int(1, 11), q = R.int(1, 10), r = roads[axis][i]; if (r.median) continue; const p = at(axis, i, q, R.range(0.35, 0.65)); if (far(L, p, 170) && far(busy, p, 42) && Math.hypot(p.x - KOBAN.x, p.z - KOBAN.z) > 90) L.push(p); } return L; })();
for (const r of RIGS) for (const e of [-1, 1]) for (const l of [1.0, 2.1]) posts.push({ x: r.x + (r.axis ? e * (r.w + l) : 0), z: r.z + (r.axis ? 0 : e * (r.w + l)), r: 0.3 });

// ---------------------------------------------------------------- auto usate del giorno
export function lotsOf(day, save) {
  const R = rng(hash('usato' + day)), pool = VEHICLES.filter(v => v.price > 0), L = []; for (let k = 0; k < 3; k++) { const v = pool.splice(Math.floor(R() * pool.length), 1)[0], cut = 0.42 + R() * 0.3; let p = null; for (let q = 0; q < 200; q++) { p = curbSpot(R, 80, 560, 0, 0); if (far(L, p, 220) && far(DENS, p, 40) && far(RIGS, p, 30)) break; } const r = roads[p.axis].reduce((a, b) => (Math.abs(b.c - (p.axis ? p.x : p.z)) < Math.abs(a.c - (p.axis ? p.x : p.z)) ? b : a)), sd = (p.axis ? p.x : p.z) > r.c ? 1 : -1, l = r.c + sd * (r.hw + 1.25); L.push({ n: k, x: p.axis ? l : p.x, z: p.axis ? p.z : l, y: 0, yaw: p.axis ? (R.chance(0.5) ? 0 : Math.PI) : (R.chance(0.5) ? 1 : -1) * Math.PI / 2, veh: v.id, full: v.price, price: Math.round(v.price * cut / 100) * 100, sig: v.id === 'zero' ? withPart(randomSig(R, 0.75), 'rims', 0) : randomSig(R, 0.75), paint: R.pick([0xb50f1c, 0xe8e6df, 0x15171d, 0x0d2f86, 0xe0a010, 0x0c6b5c, 0x6a1f8a, 0x8d949c]), key: districtAt(p.x, p.z) }); } return L.filter(l => !save.own.includes(l.veh));
}

const COL = { covo: [0.15, 1, 0.75], velo: [0.2, 0.75, 1], drift: [1, 0.25, 0.6], volo: [1, 0.72, 0.15], usato: [1, 0.55, 0.1], rig: [1, 0.35, 0.05] }, GI = { covo: 0, velo: 1, drift: 2, volo: 3, usato: 4, rig: 5 };

export class Street {
  // K: { save, store, G, hud, sound, player, police, net, diary, earn, spray, fx, views, fleet, act(texts) }
  constructor(K, scene) {
    this.K = K; this.on = false; this.chain = new Chain(); this.night = new Night(); this.night.pot = K.save.pot || 0; this.night.esc = K.save.esc || 0; this.gps = null; this.t = 0; this.last = null; this.live = null; this.fly = 0; this.lots = []; this.day = '';
    this.holo = new Holo(26); this.dar = new Darumas(10); this.col = new Beacon(); this.pin = new Beacon(); this.rigs = RIGS.map(p => ({ ...p, st: 0, t: 0 })); this.wall = [new Vehicle('bus'), new Vehicle('bus')]; scene.add(this.holo.o, this.dar.o, this.col.o, this.pin.o); this.scene = scene; this.spinA = 0;
    this.chain.cb = { hit: () => { this.flash = 0.25; }, bank: (v, m, n) => { const { save, diary, sound } = K; this.night.add(v); save.pot = this.night.pot; diary.note('catena', v); this.show = { v, t: 1.6, n }; sound.ui('near'); this.fever(); }, lost: v => { this.show = { v: -v, t: 1.4 }; if (v > 400) K.sound.tone(220, 0.18, 0.07, 'square', 140); } };
  }
  get active() { return this.on && !this.K.net.on; }
  start(job) { const { save } = this.K; this.on = !this.K.net.on; this.job = job; this.scores = job !== 'pattuglia' && job !== 'guardie'; this.chain.clear(); this.chain.hold = 2.6 + gift.catena(save); this.live = null; this.fly = 0; this.last = null; this.show = null; this.top = 0; this.km = 0; this.parked = 3; this.stock(); this.fv = this.night.fever; for (const r of this.rigs) this.reset(r); if (job !== 'consegne' && job !== 'libera') this.gps = null; }
  stop() { const { save } = this.K; if (this.on) { save.pot = this.night.pot; save.esc = this.night.esc; } this.on = false; this.chain.clear(); this.live = null; this.gps = null; this.holo.set([]); this.dar.set([]); this.col.hide(); this.pin.hide(); for (const r of this.rigs) if (r.P) r.P.o.visible = false; }
  stock() { const d = this.K.diary.day(); if (d === this.day && this.lots.every(l => !this.K.save.own.includes(l.veh))) return; this.day = d; this.lots = lotsOf(d, this.K.save); for (const l of this.lots) { l.v = new Vehicle(l.veh); l.v.place(l.x, l.z, l.yaw); l.v.curb = 0.15; } }
  get mult() { return Math.min(6, 1 + this.night.fever * 0.25 + (this.night.esc || 0) * 0.5); }
  // più fama porti addosso, più in fretta ti riconoscono
  fever() { const f = this.night.fever; if (f > this.fv) { this.fv = f; const { hud, sound, save } = this.K; hud.toast(['', 'La città parla di te', 'Ti stanno cercando', 'Sei su tutte le radio', 'La città intera ti guarda'][f], 'cash'); sound.ui('take'); if (!save.tips.fame) { save.tips.fame = 1; hud.say('Consiglio', 'Hai molta fama addosso. Portala in un covo, la colonna verde con la casa, e fermati: diventa tua. Se ti arrestano prima, la perdi.', 10000); } } }

  hit(k, pts) { if (this.active && this.scores) this.chain.hit(k, pts); }
  crash(k) { if (this.active && k > 5.5) this.chain.crash(); }
  // la polizia ha perso le tracce: la notte vale di più
  escaped(lv) { if (!this.active) return; this.night.esc = (this.night.esc || 0) + lv; this.night.add(120 * lv); this.K.save.pot = this.night.pot; this.K.save.esc = this.night.esc; this.K.hud.toast(`Fuga riuscita: fama ×${this.mult.toFixed(2).replace(/0$/, '').replace('.', ',')}`, 'good'); this.fever(); }
  busted() { const v = this.night.pot; this.night.lose(); this.night.esc = 0; this.fv = 0; this.K.save.pot = this.K.save.esc = 0; this.chain.clear(); this.live = null; return v; }

  update(dt) {
    if (!this.active) return; const { player: p, diary } = this.K, x = p.pos.x, z = p.pos.z, v = Math.abs(p.speed), L = this.last || { x, z, yaw: p.yaw }; this.t += dt; this.last = { x, z, yaw: p.yaw }; const jump = Math.hypot(x - L.x, z - L.z) > 9; if (jump) { this.live = null; this.fly = 0; }
    this.km += v * dt; if (this.km > 250) { diary.note('km', this.km / 1000); this.km = 0; } if (!this.K.auto()) this.skills(dt, p, v, L, jump);
    this.chain.step(dt); if (this.show && (this.show.t -= dt) <= 0) this.show = null; this.flash = Math.max(0, (this.flash || 0) - dt);
    this.feats(dt, p, v, L, jump); this.collect(p, x, z); this.dens(dt, p, v); this.rigged(dt, p); this.watch(dt, p, v);
    if ((this.scan = (this.scan || 0) - dt) <= 0) { this.scan = 0.4; this.list(x, z); }
  }
  skills(dt, p, v, L, jump) {
    if (!this.scores) return; const C = this.chain, { diary } = this.K, sp = Math.hypot(p.vel.x, p.vel.z), b = p.speed > 3 ? Math.abs(Math.atan2(p.side, p.speed)) : 0;
    if (p.slip > 0.2 && v > 9) { C.flow('drift', 26 + sp * Math.min(2.4, b * 4.5), dt); this.side = (this.side || 0) + v * dt; if (this.side > 25) { diary.note('drift', this.side); this.side = 0; } } if (p.draft > 0.45 && v > 17) C.flow('scia', 34, dt); if (v > p.S.v * 1.02 && p.city) C.flow('vmax', 24, dt);
    if (p.air > 0.05) this.fly += v * dt; else { if (this.fly > 9) { C.hit('volo', Math.round(this.fly * 5)); diary.note('volo', this.fly); } this.fly = 0; } if (v * KMH > (this.top || 0) + 2) { this.top = v * KMH; if (this.top > 80) diary.note('vmax', Math.floor(this.top)); }
    // contromano: in Giappone si tiene la sinistra
    if (p.city && v > 14 && !jump) { const s = Math.sin(p.yaw), c = Math.cos(p.yaw), ax = Math.abs(s) > Math.abs(c) ? 0 : 1; if (Math.max(Math.abs(s), Math.abs(c)) > 0.95) { const r = roads[ax].reduce((a, q) => (Math.abs(q.c - (ax ? p.pos.x : p.pos.z)) < Math.abs(a.c - (ax ? p.pos.x : p.pos.z)) ? q : a)), o = (ax ? p.pos.x : p.pos.z) - r.c, left = ax ? Math.sign(c) : -Math.sign(s); if (Math.abs(o) < r.hw && Math.abs(o) > 0.9 && Math.sign(o) !== left) C.flow('contro', 30, dt); } }
    // giravolta: un giro completo su sé stessi mentre si scivola
    const d = wrapAngle(p.yaw - L.yaw); if (b > 0.5 || (p.slip > 0.3 && Math.abs(p.yawV) > 1)) { this.spinA += d; if (Math.abs(this.spinA) > 6) { this.spinA = 0; C.hit('giro', 180); } } else this.spinA *= Math.exp(-3 * dt);
  }

  // ---- imprese
  feats(dt, p, v, L, jump) {
    if (!this.scores) return; const { hud, save, sound } = this.K; if (jump) return;
    const pass = g => { const s = Math.sin(g.yaw), c = Math.cos(g.yaw), a = (L.x - g.x) * s + (L.z - g.z) * c, b = (p.pos.x - g.x) * s + (p.pos.z - g.z) * c, l = Math.abs((p.pos.x - g.x) * c - (p.pos.z - g.z) * s); return l < g.w + 2.5 && Math.abs(p.y - (g.y || 0)) < 7 && a * b <= 0 && a !== b ? Math.sign(b - a) : 0; };
    if (this.live) { const f = this.live.f; if (f.k === 'drift') { const r = loops[f.loop], W = r.locate(p.pos.x, p.pos.z, this.live.i, p.y); this.live.i = W.i; this.live.t += dt; const S = this.live.S; S.step(dt, p, (p.vel.x * r.tx[W.i] + p.vel.z * r.tz[W.i]) * this.live.dir / 20, r.w[W.i] - Math.abs(W.d) - p.S.hw); const v2 = S.live; this.live.v = v2; if (pass(this.live.dir > 0 ? f.p1 : f.p0)) { S.bank(); return this.done(f, S.total); } if (Math.abs(W.d) > r.w[W.i] + 11 || this.live.t > 55) { this.live = null; hud.toast('Impresa interrotta', 'bad'); } return; }
      if (f.k === 'volo') { if (p.air > 0.05) this.live.v += v * dt; else if (this.live.v > 3) return this.done(f, this.live.v); else if (Math.hypot(p.pos.x - f.x, p.pos.z - f.z) > 80) this.live = null; else this.live.v = 0; return; } }
    for (const f of FEATS) { if (Math.abs(f.x - p.pos.x) + Math.abs(f.z - p.pos.z) > (f.k === 'drift' ? 900 : 160)) continue;
      if (f.k === 'velo') { if (pass(f.p0) && v > 8) return this.done(f, v * KMH); } else if (f.k === 'volo') { if (Math.hypot(p.pos.x - f.x, p.pos.z - f.z) < 34 && v > 12) { this.live = { f, v: 0 }; return; } }
      else { const a = pass(f.p0), b = pass(f.p1); if (a > 0 || b < 0) { this.live = { f, dir: a > 0 ? 1 : -1, S: new Score(), t: 0, v: 0, i: -1 }; hud.toast(f.name, 'good'); sound.ui('take'); return; } } }
    void save;
  }
  done(f, v) {
    const { save, hud, sound, diary, earn } = this.K, old = save.feats[f.id] || 0, a = starsOf(f, old), b = starsOf(f, v); this.live = null; if (v < f.s[0] * 0.55 && !old) { if (f.k !== 'volo') hud.toast(`${f.name}: ${unit(f, v)}`); return; } if (v > old) save.feats[f.id] = Math.round(v * 10) / 10; const next = f.s[Math.max(a, b)];
    hud.toast(`${f.name}: ${unit(f, v)} ${'★'.repeat(b)}${'☆'.repeat(3 - b)}`, b > a ? 'cash' : ''); if (b > a) { this.chain.hit('radar', 100 * b); earn((b - a) * 450, 'Impresa'); diary.fame((b - a) * 90, true); diary.note('stelle', b - a); sound.ui('done'); } else { sound.ui('near'); if (next) hud.toast(`Prossima stella: ${unit(f, next)}`); } this.K.store();
  }
  get stars() { return FEATS.reduce((a, f) => a + starsOf(f, this.K.save.feats[f.id] || 0), 0); }

  // ---- daruma
  collect(p, x, z) {
    const { save, sound, hud, diary, earn, spray } = this.K; for (const d of DARUMA) { if (Math.abs(d.x - x) > 5 || Math.abs(d.z - z) > 5 || save.daruma.includes(d.n)) continue; const s = Math.sin(p.yaw), c = Math.cos(p.yaw), ex = d.x - x, ez = d.z - z, f = ex * s + ez * c, l = ex * c - ez * s; if (Math.abs(f) > p.S.hl + 0.9 || Math.abs(l) > p.S.hw + 0.9 || Math.abs(p.y - d.y) > 2.6) continue; save.daruma.push(d.n); const n = save.daruma.length; earn(150, `Daruma ${n}/${DARUMA.length}`); this.hit('daruma', 100); diary.fame(35, true); diary.note('daruma'); sound.burst(0.25, 'highpass', 1800, 1, 0.3, 5200); sound.ui('near'); for (let i = 0; i < 26; i++) spray.emit(d.x, d.y + 0.6, d.z, p.vel.x * 0.4 + (Math.random() - 0.5) * 9, 2 + Math.random() * 5, p.vel.z * 0.4 + (Math.random() - 0.5) * 9, 0.22, 0.9, 0.9);
      if (n % 10 === 0) { earn(1500, `${n} daruma`); diary.fame(200, true); } if (n === DARUMA.length && !save.skinOwn.includes('p7')) { save.skinOwn.push('p7'); hud.toast('Sbloccata la livrea Daruma', 'cash'); } this.scan = 0; this.K.store(); }
  }

  // ---- covi
  dens(dt, p, v) {
    const { police, hud, G, save } = this.K; let b = null, bd = 1e9; for (const d of DENS) { const e = Math.hypot(d.x - p.pos.x, d.z - p.pos.z); if (e < bd) { bd = e; b = d; } } this.close = bd < 320 ? b : null; if (b && bd < 260) this.col.show(b.x, b.z, police.active ? [1, 0.12, 0.1] : COL.covo, 4.4, b.y || 0); else this.col.hide(); if (bd > 14) this.parked = 0; if (bd > 7 || this.parked > 1 || G.over) return;
    if (police.active) { if (v < 6 && !this.warn) { this.warn = 4; hud.toast('Prima semina la polizia', 'bad'); } this.warn = Math.max(0, (this.warn || 0) - dt); return; } if (v > 5) return; this.parked = 3; const first = !save.covi.includes(b.id); if (first) save.covi.push(b.id); this.K.store(); this.K.den(b, first);
  }
  // mette al sicuro la fama. Ritorna il conto per la schermata
  bank() { const { diary, save, player } = this.K, pot = this.night.pot, m = this.mult, sum = Math.round(pot * m); this.night.pot = 0; this.night.esc = 0; this.fv = 0; save.pot = save.esc = 0; let real = 0; const l0 = diary.level.l; if (sum > 0) { diary.note('notte', sum); real = diary.fame(sum, true); } player.boost = 1; this.K.store(); return { pot, m, sum, real, l0, l1: diary.level.l }; }

  // ---- impalcature
  reset(r) { r.st = 0; r.t = 0; if (r.P) { r.P.deck.position.set(0, r.P.H, 0); r.P.deck.rotation.set(0, 0, 0); } }
  armed(p = this.K.player) { if (!this.active || !this.K.police.active) return null; const s = Math.sin(p.yaw), c = Math.cos(p.yaw); let b = null, bd = 48; for (const r of this.rigs) { if (r.st) continue; const dx = r.x - p.pos.x, dz = r.z - p.pos.z, f = dx * s + dz * c, l = Math.abs(dx * c - dz * s), d = Math.hypot(dx, dz); if (l < r.w + 2 && f > -20 && d < bd) { bd = d; b = r; } } return b; }
  drop(r) { r.st = 1; r.t = 0; r.hit = false; this.K.sound.burst(0.5, 'bandpass', 700, 2, 0.35, 160); this.K.hud.toast('Impalcatura!', 'good'); }
  rigged(dt, p) {
    const { police } = this.K; for (const r of this.rigs) {
      const d = Math.hypot(r.x - p.pos.x, r.z - p.pos.z), vis = d < 330; if (vis && !r.P) { r.P = rigParts(r.w); r.P.o.position.set(r.x, 0, r.z); r.P.o.rotation.y = r.axis ? 0 : Math.PI / 2; this.scene.add(r.P.o); this.reset(r); } if (r.P) r.P.o.visible = vis; if (!r.st) continue; r.t += dt; const D = r.P?.deck, k = r.t - 0.28;
      if (r.st === 1) { if (D && k > 0) { const y = Math.max(0.12, r.P.H - 12 * k * k); D.position.y = y; D.rotation.z = Math.min(0.10, k * 0.16); D.rotation.x = Math.sin(k * 5) * 0.06; if (y <= 0.121) { r.st = 2; D.rotation.set(0.02, 0.05, 0.035); this.land(r, p); } } }
      else { if (r.t < 9) for (const u of police.on) if (!u.ko && Math.hypot(u.v.pos.x - r.x, u.v.pos.z - r.z) < 9.5) this.wreck(u, r); if (r.t > 26 && d > 130) this.reset(r); }
    }
  }
  land(r, p) {
    const { sound, views, spray, police, fx, hud } = this.K, d = Math.hypot(r.x - p.pos.x, r.z - p.pos.z), g = clamp(1 - d / 160, 0, 1); sound.thud(16); sound.crash(14 * g); sound.burst(1.1, 'lowpass', 500, 0.7, 0.6 * g, 70); for (const w of views()) w.shake = Math.min(1, w.shake + 0.9 * g); for (let i = 0; i < 60; i++) { const u = (Math.random() - 0.5) * 2 * r.w; spray.emit(r.x + (r.axis ? u : 0), 0.3, r.z + (r.axis ? 0 : u), (Math.random() - 0.5) * 9, 1 + Math.random() * 5, (Math.random() - 0.5) * 9, 0.9, 1.2); } for (let i = 0; i < 4; i++) { const u = (i - 1.5) / 2 * r.w; fx()?.streaks.sparks(10, r.x + (r.axis ? u : 0), 0.4, r.z + (r.axis ? 0 : u), 0, 1, 0, 0, 0.05, 1); }
    let n = 0; for (const u of police.on) if (!u.ko && Math.hypot(u.v.pos.x - r.x, u.v.pos.z - r.z) < 24) { this.wreck(u, r, true); n++; } if (n > 1) hud.toast(`${n} volanti sotto le macerie`, 'cash'); if (Math.abs(r.axis ? p.pos.z - r.z : p.pos.x - r.x) < 2.4 && Math.abs(r.axis ? p.pos.x - r.x : p.pos.z - r.z) < r.w) { p.vel.multiplyScalar(0.3); p.onHit(11, 'mover', 0, 0); }
  }
  // una volante fuori combattimento
  wreck(u, r) { const { hud, diary, sound, spray } = this.K; u.ko = 7; u.v.vel.multiplyScalar(0.25); u.v.spin = 1; u.v.yawV += (Math.random() - 0.5) * 7; u.v.dmg = [1, 0.7, 0.6, 0.5]; sound.crash(12); for (let i = 0; i < 24; i++) spray.emit(u.v.pos.x, 0.6, u.v.pos.z, (Math.random() - 0.5) * 9, 2 + Math.random() * 4, (Math.random() - 0.5) * 9, 0.6, 1.4, -1); hud.toast('Volante fuori uso', 'good'); this.hit('fuori', 260); diary.note('ko'); if (r && !r.hit) { r.hit = true; diary.note('crolli'); } }
  // muro di macerie: due corpi pesanti e invisibili messi di traverso
  get bodies() { if (!this.active) return []; const L = []; for (const l of this.lots) if (Math.hypot(l.x - this.K.player.pos.x, l.z - this.K.player.pos.z) < 30) { l.v.pos.set(l.x, 0, l.z); l.v.vel.set(0, 0, 0); l.v.yaw = l.yaw; l.v.yawV = 0; L.push(l.v); } const r = this.rigs.find(q => q.st === 2 && Math.hypot(q.x - this.K.player.pos.x, q.z - this.K.player.pos.z) < 120); if (!r) return L; const y = r.axis ? Math.PI / 2 : 0; this.wall.forEach((v, k) => { const o = (k ? 1 : -1) * Math.max(0, r.w - 3.3); v.pos.set(r.x + (r.axis ? o : 0), 0, r.z + (r.axis ? 0 : o)); v.vel.set(0, 0, 0); v.yaw = y; v.yawV = 0; v.speed = 0; v.y = 0; }); return [...L, ...this.wall]; }
  // fama guadagnata lavorando o vincendo: in città resta addosso finché non arriva in un covo
  gain(v) { if (!(v > 0)) return; if (this.active && this.scores) { this.night.add(Math.round(v)); this.K.save.pot = this.night.pot; this.fever(); } else this.K.diary.fame(v, true); }

  // più sei noto, più è facile che una volante ti riconosca mentre corri
  watch(dt, p, v) { const f = this.night.fever, { police, roam, hud } = this.K; if (!this.scores || f < 2 || police.active || !p.city || v < 21 || roam.duel || roam.trial || this.live || (this.close && Math.hypot(this.close.x - p.pos.x, this.close.z - p.pos.z) < 120)) return; this.night.spot -= dt * (0.7 + 0.35 * f); if (this.night.spot <= 0) { this.night.spot = 70; police.raise(f > 3 ? 2 : 1); hud.toast('Ti hanno riconosciuto', 'bad'); } }

  // ---- auto usate
  lot(p = this.K.player) { if (!this.active) return null; for (const l of this.lots) if (Math.hypot(l.x - p.pos.x, l.z - p.pos.z) < 9 && Math.abs(p.speed) < 9) return l; return null; }
  price(l) { return Math.round(l.price * gift.mercato(this.K.save) / 10) * 10; }
  buy(l) { const { save, store, hud } = this.K, c = this.price(l); if (save.yen < c || save.own.includes(l.veh)) return false; save.yen -= c; save.own.push(l.veh); save.mods[l.veh] = l.sig; save.parts[l.veh] = [...l.sig].map((n, i) => (+n ? ' ' + KEYS[i] + n : '')).join(''); this.lots = this.lots.filter(q => q !== l); hud.money(save.yen); store(); this.K.diary.trophies(); return true; }
  cars() { const p = this.K.player.pos; return this.active ? this.lots.filter(l => Math.hypot(l.x - p.x, l.z - p.z) < 170).map(l => ({ v: l.v, paint: l.paint, sig: l.sig, neon: 0xffa020, glow: 0.8, lamps: false })) : []; }

  // cosa si vede adesso
  list(x, z) {
    const L = [], { save, police } = this.K, d = o => Math.hypot(o.x - x, o.z - z), put = (o, k, s, y) => L.push({ x: o.x, y: (o.y || 0) + y, z: o.z, s, g: GI[k], c: COL[k], d: d(o) }); for (const o of DENS) if (d(o) < 260) put(o, 'covo', 1.7, 5.4); if (this.scores) for (const f of FEATS) { const g = [f.p0, ...(f.p1 ? [f.p1] : [])]; for (const q of g) if (Math.hypot(q.x - x, q.z - z) < 250) { const s = Math.sin(q.yaw), c = Math.cos(q.yaw); for (const e of [-1, 1]) L.push({ x: q.x + c * e * (q.w + 0.9), y: (q.y || 0) + 3.3, z: q.z - s * e * (q.w + 0.9), s: 1.2, g: GI[f.k], c: starsOf(f, save.feats[f.id] || 0) > 2 ? [0.4, 0.42, 0.36] : COL[f.k], d: Math.hypot(q.x - x, q.z - z) }); } } for (const l of this.lots) if (d(l) < 220) put(l, 'usato', 1.15, 3.7); if (police.active) for (const r of this.rigs) if (!r.st && d(r) < 200) put(r, 'rig', 1.5, 9.2);
    L.sort((a, b) => a.d - b.d); this.holo.set(L.slice(0, 26)); this.dar.set(DARUMA.filter(q => d(q) < 130 && !save.daruma.includes(q.n)).sort((a, b) => d(a) - d(b)).slice(0, 10));
  }
  // punti sulla mappa piccola
  marks(p) { if (!this.active) return []; const { save, police } = this.K, M = [], o = gift.occhio(save); { const hot = police.active || this.night.fever > 1, L = [...DENS].sort((a, b) => Math.hypot(a.x - p.pos.x, a.z - p.pos.z) - Math.hypot(b.x - p.pos.x, b.z - p.pos.z)); L.slice(0, 3).forEach((d, i) => M.push({ x: d.x, z: d.z, c: '#2dffb0', r: hot && i < 2 ? 9999 : save.covi.includes(d.id) ? 420 : 260 })); } if (this.scores) for (const f of FEATS) if (starsOf(f, save.feats[f.id] || 0) < 3) M.push({ x: f.x, z: f.z, c: '#4fc3ff', r: 300 }); for (const l of this.lots) M.push({ x: l.x, z: l.z, c: '#ff9a2a', r: 320 }); if (police.active) for (const r of this.rigs) if (!r.st) M.push({ x: r.x, z: r.z, c: '#ffffff', r: 260 }); if (o) for (const d of DARUMA) if (!save.daruma.includes(d.n)) M.push({ x: d.x, z: d.z, c: '#ff3b4e', r: o }); if (this.gps) M.push({ x: this.gps.x, z: this.gps.z, c: '#ffffff', r: 9999 }); return M; }

  // ---- navigatore verso un punto scelto sulla mappa grande
  goTo(o) { this.gps = o ? { x: o.x, z: o.z, y: o.y || 0, name: o.name, t: 0, path: null } : null; if (!o) this.pin.hide(); }
  guide(dt) { const g = this.gps, p = this.K.player.pos; if (!g || !this.active) { this.pin.hide(); return null; } g.t -= dt; const d = Math.hypot(g.x - p.x, g.z - p.z); if (d < 13) { this.K.hud.toast('Sei arrivato', 'good'); this.K.sound.ui('near'); this.goTo(null); return null; } if (g.t <= 0) { g.t = 0.45; g.path = worldRoute(p.x, p.z, g.x, g.z, route); } this.pin.show(g.x, g.z, [0.85, 0.9, 1], 3.6, g.y); return g.path; }
}
export { TOTAL as STARS };
