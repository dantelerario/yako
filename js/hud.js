// Quadro strumenti a fluorescenza, navigatore, messaggi.

import { roads, blocks, bounds, alleys } from './layout.js';
import { DISTRICTS, clamp } from './config.js';
import { clock } from './race.js';
import { ways } from './world.js';

const $ = id => document.getElementById(id), css = h => '#' + h.toString(16).padStart(6, '0');
export const yen = n => '¥' + Math.round(n).toLocaleString('it-IT', { useGrouping: 'always' });
const SEG = { a: [[0, 0], [1, 0]], b: [[1, 0], [1, 1]], c: [[1, 1], [1, 2]], d: [[0, 2], [1, 2]], e: [[0, 1], [0, 2]], f: [[0, 0], [0, 1]], g: [[0, 1], [1, 1]] };
const DIG = ['abcdef', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgedc', 'abc', 'abcdefg', 'abcdfg'];

export class Hud {
  constructor() {
    this.dash = $('dash'); this.dg = this.dash.getContext('2d'); this.map = $('map'); this.mg = this.map.getContext('2d'); this.zoom = 0; this.t = 0; this.toasts = $('toasts');
    const k = this.k = 1.6, W = this.W = (bounds.x1 - bounds.x0 + 60) * k, H = this.H = (bounds.z1 - bounds.z0 + 60) * k, c = this.base = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); this.ox = bounds.x0 - 30; this.oz = bounds.z0 - 30;
    g.fillStyle = '#05080a'; g.fillRect(0, 0, W, H); const R = (x0, z0, x1, z1) => g.fillRect((x0 - this.ox) * k, (z0 - this.oz) * k, (x1 - x0) * k, (z1 - z0) * k);
    g.fillStyle = '#3f6b66'; for (const r of roads[0]) R(bounds.x0, r.c - r.hw, bounds.x1, r.c + r.hw); for (const r of roads[1]) R(r.c - r.hw, bounds.z0, r.c + r.hw, bounds.z1); g.fillStyle = '#6fa79d'; for (const s of roads[0]) if (s.avenue) R(bounds.x0, s.c - s.hw, bounds.x1, s.c + s.hw); for (const s of roads[1]) if (s.avenue) R(s.c - s.hw, bounds.z0, s.c + s.hw, bounds.z1);
    for (const b of blocks) { g.fillStyle = css(b.D.pal[0]); g.globalAlpha = 0.20; R(b.outer.x0, b.outer.z0, b.outer.x1, b.outer.z1); g.globalAlpha = 1; if (b.kind !== 'city') { g.fillStyle = b.kind === 'plaza' ? '#19dfff' : '#ff4a2f'; g.font = `${26 * k}px "Dela Gothic One",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.globalAlpha = 0.8; g.fillText(b.kind === 'plaza' ? '鯉' : '宮', ((b.outer.x0 + b.outer.x1) / 2 - this.ox) * k, ((b.outer.z0 + b.outer.z1) / 2 - this.oz) * k); g.globalAlpha = 1; } }
    g.fillStyle = '#2c4a46'; for (const a of alleys) R(a.x0, a.z0, a.x1, a.z1); this.resize();
  }
  // mappa del mondo attorno alla città: rilievo, mare, strade
  outside(low) {
    const n = 512, c = document.createElement('canvas'), k = this.wk = 0.42, S = this.wS = 4400; c.width = c.height = Math.round(S * k); const t = document.createElement('canvas'); t.width = t.height = n; const q = t.getContext('2d'), im = q.createImageData(n, n); for (let i = 0; i < n * n; i++) { const h = low[i], d = clamp((h - low[Math.max(0, i - n - 1)]) * 5, -26, 26), v = h < -8.5 ? [8, 34, 52] : [16 + h * 0.20 + d, 34 + h * 0.17 + d, 30 + h * 0.18 + d]; im.data.set([...v, 255], i * 4); } q.putImageData(im, 0, 0); const g = c.getContext('2d'); g.drawImage(t, 0, 0, c.width, c.height); g.setTransform(k, 0, 0, k, c.width / 2, c.height / 2); g.lineJoin = g.lineCap = 'round';
    for (const [w, col] of [[26, '#04070a'], [15, null]]) for (const r of ways) { g.lineWidth = r.kind === 'sterrato' ? w * 0.55 : w; g.strokeStyle = col || (r.kind === 'anello' ? '#8fd0c4' : r.kind === 'pista' ? css(DISTRICTS[r.id].pal[0]) : r.kind === 'sterrato' ? '#a8803c' : '#6fa79d'); g.beginPath(); for (let i = 0; i < r.n; i += 5) i ? g.lineTo(r.x[i], r.z[i]) : g.moveTo(r.x[0], r.z[0]); if (r.closed) g.closePath(); else g.lineTo(r.x[r.n - 1], r.z[r.n - 1]); g.stroke(); } this.world = c;
  }
  resize() { const d = Math.min(2, devicePixelRatio || 1); for (const c of [this.dash, this.map]) { const r = c.getBoundingClientRect(); if (!r.width) continue; c.width = r.width * d; c.height = r.height * d; } this.d = d; }
  digit(g, n, x, y, w, h, lw, on, off) { const s = n < 0 ? '' : DIG[n]; for (const k in SEG) { const [[x0, y0], [x1, y1]] = SEG[k], v = x0 === x1, q = lw * 0.62; g.strokeStyle = s.includes(k) ? on : off; g.beginPath(); g.moveTo(x + x0 * w - (y0 * h * 0.045) + (v ? 0 : q), y + y0 * h / 2 + (v ? q : 0)); g.lineTo(x + x1 * w - (y1 * h * 0.045) - (v ? 0 : q), y + y1 * h / 2 - (v ? q : 0)); g.stroke(); } }
  drawDash(p, s) {
    const g = this.dg, W = this.dash.width, H = this.dash.height, u = W / 320; if (!W) return; g.clearRect(0, 0, W, H); const on = '#7ff7e0', dim = 'rgba(111,245,220,.10)', red = '#ff4256', am = '#ffb347';
    // giri: segmenti ad arco
    const n = 30, cx = 196 * u, cy = 140 * u; for (let i = 0; i < n; i++) { const a = Math.PI * (0.98 + i / (n - 1) * 0.74), lit = i / n < p.rpm, r0 = 102 * u, r1 = (i % 5 ? 118 : 125) * u; g.strokeStyle = lit ? (i > n * 0.82 ? red : on) : (i > n * 0.82 ? 'rgba(255,66,86,.16)' : dim); g.lineWidth = 5.4 * u; g.beginPath(); g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); g.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); g.stroke(); }
    const v = Math.round(Math.abs(p.speed) * 3.6 * 1.05), D = [v > 99 ? Math.floor(v / 100) % 10 : -1, v > 9 ? Math.floor(v / 10) % 10 : -1, v % 10]; g.lineCap = 'butt'; g.lineWidth = 6.4 * u; D.forEach((q, i) => this.digit(g, q, (124 + i * 47) * u, 66 * u, 31 * u, 66 * u, 6.4 * u, on, dim));
    g.fillStyle = on; g.textBaseline = 'alphabetic'; g.font = `${15 * u}px "DotGothic16",monospace`; g.textAlign = 'left'; g.fillText('km/h', 268 * u, 131 * u); g.font = `${24 * u}px "DotGothic16",monospace`; g.fillStyle = p.reverse ? red : am; g.fillText(p.reverse ? 'R' : 'D' + p.gear, 268 * u, 108 * u);
    // turbo
    g.fillStyle = 'rgba(255,179,71,.14)'; for (let i = 0; i < 16; i++) { g.fillStyle = i / 16 < p.boost ? (p.boosting ? '#fff2d0' : am) : 'rgba(255,179,71,.13)'; g.fillRect((146 + i * 9.2) * u, 146 * u, 7 * u, 7 * u); }
    g.fillStyle = am; g.font = `${14 * u}px "DotGothic16",monospace`; g.textAlign = 'right'; g.fillText('turbo', 138 * u, 154 * u); if (s.auto) { g.fillStyle = Math.sin(performance.now() / 260) > -0.4 ? '#8dff9a' : 'rgba(141,255,154,.3)'; g.textAlign = 'left', g.fillText('pilota automatico', 14 * u, 24 * u); }
    g.textAlign = 'left'; g.fillStyle = on; g.font = `${15 * u}px "DotGothic16",monospace`; g.fillText('FM ' + s.radio[0], 12 * u, 176 * u); g.save(); g.beginPath(); g.rect(84 * u, 158 * u, 226 * u, 26 * u); g.clip(); g.fillStyle = am; const tx = s.radio[1], tw = g.measureText(tx).width; g.fillText(tx, 86 * u, 176 * u); g.restore(); void tw;
    for (let i = 0; i < 12; i++) { const h = s.eq[i] || 0; g.fillStyle = 'rgba(127,247,224,.75)'; g.fillRect((236 + i * 6) * u, (178 - 13 * h) * u, 4 * u, 13 * h * u + 1); }
  }
  drawMap(p, m, cars, mates = []) {
    const g = this.mg, S = this.map.width; if (!S) return; const far = Math.max(Math.abs(p.pos.x), Math.abs(p.pos.z)); this.zf = (this.zf ?? 1) + ((far > 640 ? 0.5 : 1) - (this.zf ?? 1)) * 0.12; const z = [0.52, 0.27][this.zoom] * this.zf * S / 190, c = S / 2, cy = this.map.height * 0.62; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#04070a'; g.fillRect(0, 0, S, this.map.height); g.translate(c, cy); g.rotate(p.yaw + Math.PI); g.scale(z, z); g.translate(-p.pos.x, -p.pos.z);
    if (this.world && far > 380) g.drawImage(this.world, -this.wS / 2, -this.wS / 2, this.wS, this.wS); g.drawImage(this.base, this.ox, this.oz, this.W / this.k, this.H / this.k);
    if (m.path) { g.strokeStyle = m.job ? '#5ffff0' : 'rgba(255,179,71,.7)'; g.lineWidth = 5.5 / Math.min(1, z * 1.2); g.lineJoin = 'round'; g.beginPath(); m.path.forEach((q, i) => i ? g.lineTo(q.x, q.z) : g.moveTo(q.x, q.z)); g.stroke(); }
    g.fillStyle = 'rgba(255,255,255,.5)'; for (const q of cars) if (q.ok && Math.abs(q.x - p.pos.x) + Math.abs(q.z - p.pos.z) < 190) g.fillRect(q.x - 1.8, q.z - 1.8, 3.6, 3.6); g.setTransform(1, 0, 0, 1, 0, 0);
    const dot = (o, col) => { let dx = (o.x - p.pos.x), dz = (o.z - p.pos.z); const s = Math.sin(p.yaw), k = Math.cos(p.yaw); let X = -(dx * k - dz * s) * z, Y = -(dx * s + dz * k) * z; const e = c - 11 * this.d, tp = cy - 11 * this.d, bt = this.map.height - cy - 11 * this.d; const f = Math.min(1, e / Math.abs(X || 1), Y < 0 ? tp / -Y : bt / (Y || 1)); X *= f; Y *= f; g.fillStyle = '#04070a'; g.beginPath(); g.arc(c + X, cy + Y, 7.5 * this.d, 0, 7); g.fill(); g.fillStyle = col; g.beginPath(); g.arc(c + X, cy + Y, 5 * this.d, 0, 7); g.fill(); };
    for (const q of mates) if (q.v.net) dot(q.v.pos, '#f6ecd9'); if (m.job) dot(m.job, '#5ffff0'); else for (const o of m.offers) dot(o, '#ffb347'); g.fillStyle = '#ff4256'; g.beginPath(); const q = this.d; g.moveTo(c, cy - 10 * q); g.lineTo(c + 7 * q, cy + 8 * q); g.lineTo(c, cy + 4 * q); g.lineTo(c - 7 * q, cy + 8 * q); g.closePath(); g.fill();
  }
  // pista intera, nord in alto, con un punto per ogni auto
  drawTrack(race, me) {
    const g = this.mg, S = this.map.width; if (!S) return; const T = race.track; if (this.tk !== T || this.tS !== S) { this.tk = T; this.tS = S; const o = T.outline(220), xs = o.map(p => p[0]), zs = o.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), k = (S - 34 * this.d) / Math.max(x1 - x0, z1 - z0); this.tp = (x, z) => [S / 2 + (x - (x0 + x1) / 2) * k, S / 2 + (z - (z0 + z1) / 2) * k]; this.to = o; }
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#04070a'; g.fillRect(0, 0, S, S); g.lineJoin = 'round'; const go = (w, s) => { g.lineWidth = w * this.d; g.strokeStyle = s; g.beginPath(); this.to.forEach((p, i) => { const q = this.tp(...p); i ? g.lineTo(...q) : g.moveTo(...q); }); g.closePath(); g.stroke(); }; go(9, '#6fa79d'); go(5.5, '#0c1214'); g.strokeStyle = '#ffe04a'; g.lineWidth = 2.4 * this.d; for (const c of T.cuts) { g.beginPath(); for (let i = 0; i < c.r.n; i += 2) { const p = this.tp(c.r.x[i], c.r.z[i]); i ? g.lineTo(...p) : g.moveTo(...p); } g.stroke(); } const st = this.tp(T.main.x[0], T.main.z[0]); g.fillStyle = '#f6ecd9'; g.fillRect(st[0] - 3 * this.d, st[1] - 3 * this.d, 6 * this.d, 6 * this.d);
    for (const r of [...race.racers].sort((a, b) => (a.v === me) - (b.v === me))) { if (r.out) continue; const q = this.tp(r.v.pos.x, r.v.pos.z), own = r.v === me; g.fillStyle = '#04070a'; g.beginPath(); g.arc(q[0], q[1], (own ? 7.5 : 5.5) * this.d, 0, 7); g.fill(); g.fillStyle = own ? '#ff4256' : r.isAI ? '#b9b2a6' : '#7ff7e0'; g.beginPath(); g.arc(q[0], q[1], (own ? 5.6 : 3.8) * this.d, 0, 7); g.fill(); }
  }
  order(race, views) { const el = $('order'); if (race.racers.length < 2 || views.length > 1) { if (el.firstChild) el.textContent = ''; return; } const o = race.order; while (el.children.length < o.length) el.append(document.createElement('li')); while (el.children.length > o.length) el.lastChild.remove(); o.forEach((r, i) => { const li = el.children[i], t = `${i + 1}  ${r.name}`, c = (views.some(w => w.r === r) ? 'me' : '') + (r.out ? ' out' : ''); if (li.textContent !== t) li.textContent = t; if (li.className !== c) li.className = c; }); }
  mission(m) {
    const el = $('mission'), j = m.job; el.classList.toggle('show', m.on && (!!j || !!m.hint || !!m.goal)); if (!m.on) return; const set = (id, t) => { const n = $(id); if (n.textContent !== t) n.textContent = t; };
    if (j) { const left = Math.ceil(j.limit - j.t), L = Math.max(0, left); set('mWhat', j.what); set('mTime', left >= 0 ? `${Math.floor(L / 60)}:${String(L % 60).padStart(2, '0')}` : 'in ritardo'); $('mTime').classList.toggle('late', left < 10); set('mInfo', m.hint || `${DISTRICTS[j.key].name}, ${Math.round((m.path?.length_m ?? m.dist ?? 0) / 10) * 10} m`); $('mCare').hidden = false; $('mCareBar').style.width = j.health * 100 + '%'; $('mCareBar').style.background = j.health > 0.6 ? 'var(--vfd)' : j.health > 0.3 ? 'var(--amber)' : 'var(--red)'; }
    else { const o = m.goal; set('mWhat', o?.job ? o.job.what : 'Cerca un carico'); set('mTime', ''); set('mInfo', m.hint || (o ? `Ritiro più vicino: ${DISTRICTS[o.key].name}, ${Math.round((m.path?.length_m ?? 0) / 10) * 10} m` : '')); $('mCare').hidden = true; }
  }
  toast(t, k = '') { const e = document.createElement('p'); e.textContent = t; e.className = k; this.toasts.append(e); while (this.toasts.children.length > 4) this.toasts.firstChild.remove(); setTimeout(() => e.classList.add('out'), 2100); setTimeout(() => e.remove(), 2600); }
  say(who, line, ms = 6500) { $('sWho').textContent = who; $('sLine').textContent = line; const s = $('say'); s.classList.add('show'); clearTimeout(this.sT); this.sT = setTimeout(() => s.classList.remove('show'), ms); }
  zone(D) { $('zJp').textContent = D.jp; $('zName').textContent = D.name; $('zSub').textContent = D.sub; const z = $('zone'); z.classList.remove('show'); void z.offsetWidth; z.classList.add('show'); clearTimeout(this.zT); this.zT = setTimeout(() => z.classList.remove('show'), 3600); }
  money(v) { this.shown = this.shown ?? v; this.goal = v; }
  tick(dt) { if (this.goal !== undefined && this.shown !== this.goal) { const d = this.goal - this.shown; this.shown = Math.abs(d) < 3 ? this.goal : this.shown + d * clamp(dt * 5, 0, 1); $('yen').textContent = yen(this.shown); } }
}

// Posizione, giro, tempi e conto alla rovescia: uno per ogni giocatore sullo schermo
export class RaceHud {
  constructor(root, r) { this.r = r; const e = this.e = document.createElement('div'); e.className = 'rh'; e.innerHTML = '<div class="pos"><span></span><small></small></div><div class="lap"><span></span><i></i><small></small></div><div class="big"></div><div class="wrong" hidden>Contromano!</div><div class="tb"><span></span><i><b></b></i></div>'; root.append(e); const q = s => e.querySelector(s); this.pos = q('.pos span'); this.of = q('.pos small'); this.lap = q('.lap span'); this.time = q('.lap i'); this.sub = q('.lap small'); this.bg = q('.big'); this.wr = q('.wrong'); this.kmh = q('.tb span'); this.tb = q('.tb b'); }
  big(t, ms = 950) { this.bg.textContent = t; this.bg.classList.remove('pop'); void this.bg.offsetWidth; this.bg.classList.add('pop'); clearTimeout(this.t); this.t = setTimeout(() => { this.bg.textContent = ''; }, ms); }
  draw(race, w) {
    const r = this.r, set = (n, t) => { if (n.textContent !== t) n.textContent = t; }, solo = race.mode === 'cronometro', chase = race.mode === 'inseguimento'; set(this.pos, solo ? '' : String(r.pos)); set(this.of, solo ? '' : '/' + race.racers.length); const L = Math.max(1, Math.min(r.lap, race.laps)); set(this.lap, solo ? `Giro ${Math.max(1, r.lap)}` : chase ? `In gara: ${race.racers.filter(q => !q.out).length}` : `Giro ${L}/${race.laps}`);
    const cur = race.time < 0 ? 0 : race.time - (r.lap > 0 ? r.lapAt : 0); set(this.time, chase ? `Taglio fra ${Math.max(0, Math.ceil(race.cutT))}` : clock(r.finish ? r.finish : solo ? cur : Math.max(0, race.time)).replace('-:--.-', '0:00.00')); this.time.style.color = chase && race.cutT < 6 && race.time > 0 && r.pos === race.racers.filter(q => !q.out).length ? 'var(--red)' : ''; set(this.sub, r.best ? `Miglior giro ${clock(r.best)}` : ''); const bad = r.wrong > 0.9 && !r.finish && race.time > 1; if (this.wr.hidden === bad) this.wr.hidden = !bad; set(this.kmh, String(Math.round(Math.abs(w.v.speed) * 3.78))); this.tb.style.width = Math.round(w.v.boost * 100) + '%';
  }
}
