// Mappa grande: tutto quello che c'è nel mondo, da trascinare e ingrandire. Si sceglie una meta e il navigatore porta lì, o si viaggia da un covo all'altro.

import { clamp, DISTRICTS } from './config.js';
import { KOBAN, districtAt } from './layout.js';
import { inCity, landZone } from './world.js';
import { DENS, FEATS, starsOf, unit } from './street.js';
import { spots, medals } from './roam.js';
import { clock } from './race.js';
import { vehicle } from './vehicles.js';
import { gift } from './fame.js';
import { icon, svg } from './icons.js';

const $ = id => document.getElementById(id), KIND = { covo: ['#2dffb0', 'Covi'], velo: ['#4fc3ff', 'Velocità'], drift: ['#ff5aa0', 'Derapate'], volo: ['#ffc23a', 'Salti'], tempo: ['#19dfff', 'Tratti a tempo'], usato: ['#ff9a2a', 'Auto usate'], altro: ['#c06bff', 'Altro'] };
export const WHERE = (x, z) => DISTRICTS[inCity(x, z, 110) ? districtAt(x, z) : landZone(x, z)]?.name || '';

export class Atlas {
  // K: { save, G, hud, player, street(), police, miss(), yen, cover(), travel(d), close() }
  constructor(K) {
    this.K = K; this.c = $('aMap'); this.g = this.c.getContext('2d'); this.x = this.z = 0; this.k = 0.5; this.sel = null; this.off = new Set(); this.P = new Map();
    const c = this.c; c.addEventListener('pointerdown', e => { c.setPointerCapture(e.pointerId); this.P.set(e.pointerId, [e.clientX, e.clientY]); this.moved = 0; }); c.addEventListener('pointermove', e => { const a = this.P.get(e.pointerId); if (!a) return; if (this.P.size > 1) { const o = [...this.P.entries()].find(([k]) => k !== e.pointerId)[1], d0 = Math.hypot(a[0] - o[0], a[1] - o[1]), d1 = Math.hypot(e.clientX - o[0], e.clientY - o[1]); this.zoom(d1 / Math.max(d0, 8), (e.clientX + o[0]) / 2, (e.clientY + o[1]) / 2); this.moved = 99; } else { const dx = e.clientX - a[0], dy = e.clientY - a[1]; this.moved += Math.abs(dx) + Math.abs(dy); this.x -= dx / this.k; this.z -= dy / this.k; } this.P.set(e.pointerId, [e.clientX, e.clientY]); this.draw(); });
    const up = e => { if (this.P.delete(e.pointerId) && this.moved < 9 && e.type === 'pointerup') this.tap(e.clientX, e.clientY); }; c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up); c.addEventListener('wheel', e => { e.preventDefault(); this.zoom(Math.exp(-e.deltaY * 0.0014), e.clientX, e.clientY); this.draw(); }, { passive: false });
    $('aIn').onclick = () => { this.zoom(1.5); this.draw(); }; $('aOut').onclick = () => { this.zoom(1 / 1.5); this.draw(); }; $('aKeys').onclick = e => { const b = e.target.closest('button'); if (!b) return; const k = b.dataset.k; this.off.has(k) ? this.off.delete(k) : this.off.add(k); this.keys(); this.draw(); }; $('aList').onclick = e => { const b = e.target.closest('button'); if (b) this.pick(this.L[+b.dataset.i], true); }; $('aCard').onclick = e => { const b = e.target.closest('button'); if (b) this.act(b.dataset.a); };
  }
  rect() { return this.c.getBoundingClientRect(); }
  zoom(f, cx, cy) { const r = this.rect(), k = clamp(this.k * f, 0.10, 3), px = (cx ?? r.left + r.width / 2) - r.left - r.width / 2, py = (cy ?? r.top + r.height / 2) - r.top - r.height / 2; this.x += px / this.k - px / k; this.z += py / this.k - py / k; this.k = k; }
  open() { const p = this.K.player.pos, r = this.rect(), d = Math.min(2, devicePixelRatio || 1); this.c.width = Math.round(r.width * d); this.c.height = Math.round(r.height * d); this.d = d; this.x = p.x; this.z = p.z; this.k = inCity(p.x, p.z, 60) ? 0.55 : 0.32; this.sel = null; this.make(); this.keys(); this.card(); this.draw(); }
  // tutto quello che si può scegliere
  make() {
    const { save, player, K } = { ...this.K, K: this.K }, S = this.K.street(), L = [], add = (kind, id, name, o, info, more = {}) => L.push({ kind, id, name, x: o.x, z: o.z, y: o.y || 0, info, d: Math.hypot(o.x - player.pos.x, o.z - player.pos.z), ...more }); for (const d of DENS) add('covo', d.id, d.name, d, save.covi.includes(d.id) ? `${WHERE(d.x, d.z)}. Qui la fama diventa tua.` : `${WHERE(d.x, d.z)}. Non ci sei ancora stato: arrivaci una volta e potrai tornarci in un attimo.`, { seen: save.covi.includes(d.id), den: d });
    for (const f of FEATS) { const v = save.feats[f.id] || 0, n = starsOf(f, v), nx = f.s[n]; add(f.k, f.id, f.name, f, `${WHERE(f.x, f.z)}. ${v ? `Tuo record ${unit(f, v)}. ` : ''}${nx ? `Prossima stella: ${unit(f, nx)}.` : 'Tre stelle, non c’è altro da chiedere.'}`, { stars: n }); }
    for (const s of spots) { const b = save.trials[s.id], M = medals(s), i = b ? M.findIndex(q => b <= q) : -1; add('tempo', s.id, s.name, s.p0, `${b ? `Tuo record ${clock(b)}. ` : ''}Oro entro ${clock(M[0])}.`, { stars: i < 0 ? 0 : 3 - i }); } for (const l of S.lots) add('usato', 'u' + l.n, vehicle(l.veh).name, l, `${WHERE(l.x, l.z)}. In vendita solo oggi a ${this.K.yen(S.price(l))}, nuova costa ${this.K.yen(l.full)}.`);
    add('altro', 'koban', 'Posto di polizia', KOBAN, 'Meglio passarci davanti piano.', { ic: 'guardia', col: '#7aa2ff' }); const c = this.K.cover(); if (c) add('altro', 'cover', `Rivista ${c.name}`, c.at, 'Ti aspettano per la copertina.', { ic: 'foto' }); const m = this.K.miss(); if (m.job) add('altro', 'job', 'Consegna in corso', m.job, m.job.what, { ic: 'pacco', col: '#5ffff0' }); else if (m.on) m.offers.forEach((o, i) => add('altro', 'o' + i, m.taxi ? 'Cliente in attesa' : 'Carico da ritirare', o, o.job?.what || '', { ic: m.taxi ? 'persona' : 'pacco', col: '#ffb347' })); void K;
    this.L = L; const by = [...L].map((l, i) => ({ l, i })).filter(q => !this.off.has(q.l.kind)).sort((a, b) => a.l.d - b.l.d).slice(0, 40); $('aList').innerHTML = by.map(({ l, i }) => `<button data-i="${i}">${svg(l.ic || l.kind, l.col || KIND[l.kind][0])}<span>${l.name}${l.stars !== undefined ? `<small>${'★'.repeat(l.stars)}${'☆'.repeat(3 - l.stars)}</small>` : l.kind === 'covo' && !l.seen ? '<small>da scoprire</small>' : ''}</span><i>${l.d > 950 ? (l.d / 1000).toFixed(1).replace('.', ',') + ' km' : Math.round(l.d / 10) * 10 + ' m'}</i></button>`).join('');
  }
  keys() { $('aKeys').innerHTML = Object.entries(KIND).map(([k, [c, n]]) => `<button data-k="${k}" aria-pressed="${!this.off.has(k)}" title="${n}" aria-label="${n}">${svg(k, c)}</button>`).join(''); this.make(); }
  fare(d) { const p = this.K.player.pos; return Math.round((120 + Math.hypot(d.x - p.x, d.z - p.z) * 0.22) * gift.viaggi(this.K.save) / 10) * 10; }
  // perché adesso non si può viaggiare
  stuck() { const { police, miss, street } = this.K, m = miss(); return police.active ? 'Con la polizia alle costole no.' : m.job ? 'Prima finisci la consegna.' : street().live || this.K.busy() ? 'Non durante una sfida.' : ''; }
  card() {
    const s = this.sel, e = $('aCard'); if (!s) { e.innerHTML = `<p class="note">${this.K.G.touch ? 'Tocca' : 'Clicca'} un simbolo o scegli dalla lista. Il navigatore ti porta lì.</p>${this.K.street().gps ? '<div class="acts"><button class="alt" data-a="stop">Togli la meta</button></div>' : ''}`; return; }
    const c = s.den && s.seen ? this.fare(s.den) : null, why = c === null ? '' : this.stuck() || (this.K.save.yen < c ? `Servono ${this.K.yen(c)}.` : ''); e.innerHTML = `<h3>${s.name}${s.stars !== undefined ? ` <small>${'★'.repeat(s.stars)}${'☆'.repeat(3 - s.stars)}</small>` : ''}</h3><p>${s.info}</p>${why ? `<p class="note warn">${why}</p>` : ''}<div class="acts"><button class="go" data-a="go">Portami qui</button>${c !== null && s.d > 20 ? `<button class="alt" data-a="fly"${why ? ' disabled' : ''}>Viaggia, ${c ? this.K.yen(c) : 'gratis'}</button>` : ''}</div>`;
  }
  pick(s, move) { this.sel = s; if (move) { this.x = s.x; this.z = s.z; } this.card(); this.draw(); }
  tap(cx, cy) { const r = this.rect(); let b = null, bd = 26; for (const l of this.L) { if (this.off.has(l.kind)) continue; const [x, y] = this.at(l), d = Math.hypot(x - (cx - r.left), y - (cy - r.top)); if (d < bd) { bd = d; b = l; } } if (b) return this.pick(b); const x = this.x + (cx - r.left - r.width / 2) / this.k, z = this.z + (cy - r.top - r.height / 2) / this.k; this.pick({ kind: 'altro', name: 'Punto sulla mappa', info: WHERE(x, z), x, z, y: 0, free: true, ic: 'meta', col: '#ffffff', d: Math.hypot(x - this.K.player.pos.x, z - this.K.player.pos.z) }); }
  act(a) { const s = this.sel, S = this.K.street(); if (a === 'stop') { S.goTo(null); this.sel = null; this.card(); return this.draw(); } if (!s) return; if (a === 'go') { S.goTo(s); this.K.close(); } else if (a === 'fly') { const c = this.fare(s.den); if (this.stuck() || this.K.save.yen < c) return; this.K.travel(s.den, c); } }
  at(o) { const r = this.rect(); return [r.width / 2 + (o.x - this.x) * this.k, r.height / 2 + (o.z - this.z) * this.k]; }
  draw() {
    const { g, c, d } = this, { hud, player } = this.K, W = c.width, H = c.height, k = this.k * d; if (!W) return; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#04070a'; g.fillRect(0, 0, W, H); this.x = clamp(this.x, -2100, 2100); this.z = clamp(this.z, -2100, 2100); g.setTransform(k, 0, 0, k, W / 2 - this.x * k, H / 2 - this.z * k); if (hud.world) g.drawImage(hud.world, -hud.wS / 2, -hud.wS / 2, hud.wS, hud.wS); g.drawImage(hud.base, hud.ox, hud.oz, hud.W / hud.k, hud.H / hud.k);
    const S = this.K.street(), P = S.gps?.path; if (P) { g.strokeStyle = '#fff'; g.lineWidth = 5 / this.k; g.lineJoin = 'round'; g.beginPath(); P.forEach((q, i) => (i ? g.lineTo(q.x, q.z) : g.moveTo(q.x, q.z))); g.stroke(); } g.setTransform(d, 0, 0, d, 0, 0); const r = this.rect(), R = clamp(9 + this.k * 5, 10, 14); g.textAlign = 'center'; g.textBaseline = 'middle';
    const dot = (l, big) => { const [x, y] = this.at(l); if (x < -20 || y < -20 || x > r.width + 20 || y > r.height + 20) return; const col = l.col || KIND[l.kind][0], q = R + (big ? 4 : 0); g.globalAlpha = l.kind === 'covo' && !l.seen ? 0.6 : 1; g.fillStyle = '#06080c'; g.strokeStyle = col; g.lineWidth = big ? 3 : 1.6; g.beginPath(); g.arc(x, y, q, 0, 7); g.fill(); g.stroke(); g.strokeStyle = l.stars === 3 ? '#6a6f66' : col; icon(g, l.ic || l.kind, x, y, q * 1.45, 2.6); g.globalAlpha = 1; };
    for (const l of this.L) if (!this.off.has(l.kind) && l !== this.sel) dot(l); if (this.sel) dot(this.sel, true); if (S.gps && !this.sel) dot({ ...S.gps, ic: 'meta', col: '#fff', kind: 'altro' }, true);
    { const [x, y] = this.at(player.pos); g.save(); g.translate(x, y); g.rotate(-player.yaw + Math.PI); g.fillStyle = '#ff4256'; g.strokeStyle = '#06080c'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -13); g.lineTo(9, 10); g.lineTo(0, 5); g.lineTo(-9, 10); g.closePath(); g.fill(); g.stroke(); g.restore(); }
  }
}
