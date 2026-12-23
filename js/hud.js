// Quadro strumenti a fluorescenza, navigatore, messaggi.

import { roads, blocks, bounds, alleys } from './layout.js';
import { DISTRICTS, clamp } from './config.js';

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
  drawMap(p, m, cars) {
    const g = this.mg, S = this.map.width; if (!S) return; const z = [0.52, 0.27][this.zoom] * S / 190, c = S / 2, cy = this.map.height * 0.62; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#04070a'; g.fillRect(0, 0, S, this.map.height); g.translate(c, cy); g.rotate(p.yaw + Math.PI); g.scale(z, z); g.translate(-p.pos.x, -p.pos.z);
    g.drawImage(this.base, this.ox, this.oz, this.W / this.k, this.H / this.k);
    if (m.path) { g.strokeStyle = m.job ? '#5ffff0' : 'rgba(255,179,71,.7)'; g.lineWidth = 5.5 / Math.min(1, z * 1.2); g.lineJoin = 'round'; g.beginPath(); m.path.forEach((q, i) => i ? g.lineTo(q.x, q.z) : g.moveTo(q.x, q.z)); g.stroke(); }
    g.fillStyle = 'rgba(255,255,255,.5)'; for (const q of cars) if (q.ok && Math.abs(q.x - p.pos.x) + Math.abs(q.z - p.pos.z) < 190) g.fillRect(q.x - 1.8, q.z - 1.8, 3.6, 3.6); g.setTransform(1, 0, 0, 1, 0, 0);
    const dot = (o, col) => { let dx = (o.x - p.pos.x), dz = (o.z - p.pos.z); const s = Math.sin(p.yaw), k = Math.cos(p.yaw); let X = -(dx * k - dz * s) * z, Y = -(dx * s + dz * k) * z; const e = c - 11 * this.d, tp = cy - 11 * this.d, bt = this.map.height - cy - 11 * this.d; const f = Math.min(1, e / Math.abs(X || 1), Y < 0 ? tp / -Y : bt / (Y || 1)); X *= f; Y *= f; g.fillStyle = '#04070a'; g.beginPath(); g.arc(c + X, cy + Y, 7.5 * this.d, 0, 7); g.fill(); g.fillStyle = col; g.beginPath(); g.arc(c + X, cy + Y, 5 * this.d, 0, 7); g.fill(); };
    if (m.job) dot(m.job, '#5ffff0'); else for (const o of m.offers) dot(o, '#ffb347'); g.fillStyle = '#ff4256'; g.beginPath(); const q = this.d; g.moveTo(c, cy - 10 * q); g.lineTo(c + 7 * q, cy + 8 * q); g.lineTo(c, cy + 4 * q); g.lineTo(c - 7 * q, cy + 8 * q); g.closePath(); g.fill();
  }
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
