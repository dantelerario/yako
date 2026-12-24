// Il mondo fuori città: quote del terreno, strade, ponti, zone, vegetazione. Solo numeri, niente grafica.
// La città occupa il centro, piatta a quota zero; attorno, sei paesaggi con dislivelli fino a oltre 200 metri.

import { rng, clamp, lerp } from './config.js';
import { roads, bounds } from './layout.js';
import { Ribbon, spline } from './ribbon.js';

export const HALF = 2110, EDGE = 2060, SEA = -9, TILE = 128, STEP = 4, NT = TILE / STEP; // metri
const sm = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------- rumore
const PR = new Float32Array(65536); { const r = rng(7741); for (let i = 0; i < PR.length; i++) PR[i] = r() * 2 - 1; }
function vn(x, z) { const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), h = (p, q) => PR[((p & 255) << 8) | (q & 255)]; return lerp(lerp(h(i, j), h(i + 1, j), a), lerp(h(i, j + 1), h(i + 1, j + 1), a), b); }
export function fbm(x, z, o = 4) { let s = 0, k = 0.5; for (let i = 0; i < o; i++) { s += vn(x, z) * k; const t = x * 1.62 - z * 1.18 + 13.7; z = x * 1.18 + z * 1.62 + 5.1; x = t; k *= 0.5; } return s; }
const hill = (x, z, a, b, r) => Math.exp(-((x - a) ** 2 + (z - b) ** 2) / (r * r));

// ---------------------------------------------------------------- forma del terreno
export const shoreX = z => 1690 + 60 * Math.sin(z / 190 + 1) + 34 * Math.sin(z / 77);
export const riverX = z => -1490 + 95 * Math.sin(z / 210) - (z > 520 ? ((z - 520) / 260) ** 2 * 420 : 0);
export const FALLS = -905, VOLC = { x: -1330, z: 1430 };
export function macro(x, z) {
  const c = Math.max(Math.abs(x), Math.abs(z)), k = sm((c - 700) / 240); if (k <= 0) return 0;
  let h = 13 + 27 * fbm(x / 360, z / 360, 3) + 95 * sm((c - 1880) / 260) * sm((1500 - x) / 200);
  // nord: il passo di montagna; nord-est: il massiccio innevato
  h += 178 * hill(x, z, -260, -1720, 430) + 112 * hill(x, z, -860, -1610, 330) + 60 * hill(x, z, 230, -1420, 260);
  h += 214 * hill(x, z, 1330, -1600, 440) + 96 * hill(x, z, 900, -1790, 320) + 40 * hill(x, z, 1640, -1180, 260);
  // sud: la collina delle risaie
  h += 82 * hill(x, z, 270, 1800, 520) + 34 * hill(x, z, 720, 1500, 300) + 26 * hill(x, z, -210, 1560, 260);
  // ovest: l'altopiano tagliato dalla gola
  h += 74 * sm((-x - 1010) / 170) * sm((z + 1240) / 220) * sm((960 - z) / 300);
  // sud-ovest: il vulcano con il cratere
  const vr = Math.hypot(x - VOLC.x, z - VOLC.z); h += 236 * Math.exp(-Math.pow(vr / 330, 1.25)) - 74 * sm((96 - vr) / 66);
  // rugosità, più forte in quota
  h += fbm(x / 95, z / 95, 4) * (5 + Math.min(20, Math.max(0, h - 20) * 0.17)) * (1 - 0.7 * paddy(x, z));
  // est: altopiano e scogliera sul mare
  h += 27 * sm((x - 1080) / 260) * sm((z + 1080) / 260) * sm((1560 - z) / 300); h = lerp(SEA - 12, h, sm((shoreX(z) - x + 10) / 34 + (z < -1050 ? sm((-1050 - z) / 150) * 40 : 0)));
  const p = paddy(x, z); if (p > 0) { const t = h / 3.4, f = t - Math.floor(t); h = lerp(h, (Math.floor(t) + sm((f - 0.74) / 0.26)) * 3.4, p); }
  if (z > FALLS - 20) h = lerp(SEA - 5, h, Math.max(sm((Math.abs(x - riverX(z)) - 17) / 44), sm((FALLS + 14 - z) / 26)));
  return h * k;
}
// risaie a gradoni: 1 dove il terreno è terrazzato
export function paddy(x, z) { return sm((z - 1090) / 90) * sm((x + 560) / 120) * sm((1010 - x) / 140) * sm((2010 - z) / 90); }

// ---------------------------------------------------------------- zone
export const ZONES = [['tengu', -260, -1560], ['tengu', -820, -1420], ['yuki', 1250, -1500], ['yuki', 760, -1650], ['shio', 1500, -250], ['shio', 1480, 700], ['tanada', 250, 1600], ['tanada', 820, 1520], ['jigoku', -1300, 1420], ['ryu', -1460, -350], ['ryu', -1430, 420]];
export function landZone(x, z) { let b = 1e12, k = 'tengu'; for (const [n, a, c] of ZONES) { const d = (x - a) ** 2 + (z - c) ** 2; if (d < b) { b = d; k = n; } } return k; }
export const inCity = (x, z, m = 0) => x > bounds.x0 - m && x < bounds.x1 + m && z > bounds.z0 - m && z < bounds.z1 + m;

// ---------------------------------------------------------------- strade
// punti: [x, z, { w: mezza larghezza, b: 1 = ponte fino al punto dopo, y: quota imposta, up: rialzo }]
const B = { b: 1 };
const LOOPS = {
  // il grande anello attorno alla città
  anello: { w: 6.6, soft: 26, P: [[0, -905], [240, -930], [470, -905], [700, -930], [890, -890], [960, -720], [930, -480], [985, -240], [950, 0], [990, 250], [945, 500], [975, 730], [880, 890], [660, 930], [420, 900], [200, 945], [-40, 905], [-280, 940], [-520, 900], [-740, 940], [-900, 870], [-950, 660], [-915, 430], [-960, 190], [-920, -60], [-955, -310], [-915, -560], [-950, -760], [-850, -900], [-620, -920], [-380, -895], [-180, -925]] },
  // tornanti fra i cedri
  tengu: { w: 5.9, soft: 15, P: [[-560, -1090], [-330, -1075], [-120, -1110], [70, -1090], [235, -1150], [300, -1290], [215, -1400], [60, -1370], [-60, -1300], [-170, -1330], [-160, -1440], [0, -1480], [150, -1530], [140, -1650], [-20, -1665], [-190, -1580], [-330, -1640], [-470, -1720], [-590, -1660], [-540, -1540], [-400, -1500], [-370, -1400], [-480, -1350], [-650, -1410], [-790, -1500], [-920, -1450], [-900, -1320], [-760, -1270], [-790, -1160], [-690, -1090]] },
  // la montagna di neve: si sale piano, si scende saltando
  yuki: { w: 6.4, soft: 17, P: [[900, -1130], [1080, -1100], [1270, -1130], [1420, -1080], [1590, -1130], [1700, -1270], [1660, -1420], [1740, -1560], [1690, -1720], [1540, -1790], [1390, -1730], [1330, -1600], [1190, -1560], [1130, -1670], [1010, -1750], [860, -1700], [830, -1560], [930, -1460], [1060, -1400], [1010, -1290], [860, -1290], [760, -1210]] },
  // scogliere, calette e ponti sul mare
  shio: { w: 6.2, soft: 20, P: [[1130, -560], [1240, -640], [1390, -690], [1530, -640], [1610, -500], [1590, -340], [1655, -200, B], [1735, -70, B], [1690, 90], [1590, 190], [1640, 330], [1650, 480, B], [1700, 640, B], [1625, 790], [1500, 850], [1370, 780], [1390, 620], [1290, 500], [1170, 430], [1200, 290], [1330, 220], [1350, 80], [1220, 20], [1130, -110], [1210, -240], [1160, -400]] },
  // su e giù per i gradoni delle risaie
  tanada: { w: 6.0, soft: 13, P: [[-330, 1120], [-120, 1100], [90, 1130], [300, 1095], [520, 1130], [720, 1100], [890, 1190], [900, 1350], [790, 1450], [640, 1420], [560, 1530], [660, 1660], [600, 1800], [440, 1860], [300, 1790], [330, 1650], [270, 1530], [120, 1500], [40, 1610], [90, 1750], [-20, 1870], [-190, 1830], [-240, 1680], [-140, 1550], [-190, 1420], [-340, 1390], [-430, 1270]] },
  // attorno al cratere, fra colate e vapori
  jigoku: { w: 6.2, soft: 17, P: [[-930, 1160], [-1010, 1040], [-1160, 1050], [-1300, 1110], [-1450, 1060], [-1610, 1130], [-1720, 1260], [-1700, 1420], [-1590, 1500], [-1570, 1640], [-1660, 1760], [-1590, 1890], [-1430, 1900], [-1320, 1800], [-1330, 1680], [-1220, 1610], [-1100, 1680], [-1000, 1780], [-870, 1720], [-880, 1580], [-1000, 1490], [-1090, 1390], [-1020, 1280], [-900, 1290]] },
  // sull'orlo della gola: due ponti sospesi e la diga
  ryu: { w: 6.0, soft: 18, P: [[-1090, -640], [-1190, -740], [-1330, -790], [-1430, -720, B], [-1600, -700], [-1740, -760], [-1860, -660], [-1830, -500], [-1700, -430], [-1670, -290], [-1770, -170], [-1760, 0], [-1650, 80], [-1690, 220], [-1610, 330, B], [-1370, 350], [-1240, 420], [-1130, 340], [-1160, 200], [-1290, 140], [-1330, 10], [-1230, -80], [-1260, -220], [-1360, -320], [-1290, -430], [-1140, -470]] }
};
const cx = i => roads[1][i].c, cz = i => roads[0][i].c, G0 = { w: 6.2 };
export const GATES = []; for (const i of [4, 8]) GATES.push({ x: cx(i), z: bounds.z0, dx: 0, dz: -1, r: roads[1][i] }, { x: cx(i), z: bounds.z1, dx: 0, dz: 1, r: roads[1][i] }, { x: bounds.x0, z: cz(i), dx: -1, dz: 0, r: roads[0][i] }, { x: bounds.x1, z: cz(i), dx: 1, dz: 0, r: roads[0][i] });

export const GRIP = { yuki: 0.86 };
export const ways = []; // { id, r, kind }
function addWay(id, P, closed, w, kind, soft, ends) {
  const { pts, marks } = spline(P, closed, w), r = new Ribbon(pts, closed), n = r.n; r.id = id; const S = new Float32Array(n), span = q => q / n * 1; void span;
  // tratti di ponte, dagli indici della spezzata a quelli del nastro
  const cum = [0]; const src = closed ? [...pts, pts[0]] : pts; for (let i = 1; i < src.length; i++) cum.push(cum[i - 1] + Math.hypot(src[i][0] - src[i - 1][0], src[i][1] - src[i - 1][1])); const at = k => Math.round(cum[k >= marks.length ? cum.length - 1 : marks[k]] / r.ds);
  const br = []; P.forEach((p, k) => { if (p[2]?.b) br.push([at(k), at(k + 1)]); });
  for (let q = 0; q < n; q++) S[q] = Math.max(SEA + 6, macro(r.x[q], r.z[q]));
  for (const [a, b] of br) { const ya = S[r.at(a - 3)], yb = S[r.at(b + 3)]; for (let q = a - 2; q <= b + 2; q++) S[r.at(q)] = lerp(ya, yb, (q - a + 2) / (b - a + 4)); for (let q = a; q <= b; q++) r.br[r.at(q)] = 1; }
  // quota: terreno addolcito, pendenza limitata
  for (let pass = 0; pass < 3; pass++) { const o = S.slice(), R = Math.round(soft / r.ds); let sum = 0; for (let e = -R; e <= R; e++) sum += o[r.at(e)]; for (let q = 0; q < n; q++) { S[q] = sum / (2 * R + 1); sum += o[r.at(q + R + 1)] - o[r.at(q - R)]; } }
  const lim = 0.15 * r.ds, lo = S.slice(), hi = S.slice(), go = q => { const a = r.at(q), b = r.at(q - 1); lo[a] = Math.min(lo[a], lo[b] + lim); hi[a] = Math.max(hi[a], hi[b] - lim); }, back = q => { const a = r.at(q), b = r.at(q + 1); lo[a] = Math.min(lo[a], lo[b] + lim); hi[a] = Math.max(hi[a], hi[b] - lim); };
  for (let k = 0; k < (closed ? 2 : 1); k++) { for (let q = 0; q < n; q++) go(q); for (let q = n - 1; q >= 0; q--) back(q); } for (let q = 0; q < n; q++) S[q] = (lo[q] + hi[q]) / 2;
  { const o = S.slice(); for (let q = 0; q < n; q++) { let a = 0; for (let e = -4; e <= 4; e++) a += o[r.at(q + e)]; S[q] = a / 9; } }
  if (ends) for (const [e, y] of ends) { const d = y - S[e ? n - 1 : 0], L = Math.min(n - 1, 45); for (let q = 0; q <= L; q++) S[e ? n - 1 - q : q] += d * (1 - sm(q / L)); }
  if (ends) for (let q = 0; q < n; q++) { const m = q * r.ds; S[q] += 0.17 * sm(m / 5) * sm((190 - m) / 80) * (kind === 'raccordo' && id.startsWith('porta') ? 1 : 0); }
  r.y.set(S); r.kind = kind; r.mu = GRIP[id] || 1; ways.push(r); return r;
}
export const loops = {}; for (const [id, L] of Object.entries(LOOPS)) loops[id] = addWay(id, L.P, true, L.w, id === 'anello' ? 'anello' : 'pista', L.soft);
// dossi e trampolini naturali: [pista, posizione sul giro 0..1, altezza, lunghezza]
for (const [id, f, h, L] of [['anello', 0.06, 2.2, 60], ['anello', 0.36, 2.4, 60], ['anello', 0.62, 2.2, 60], ['tengu', 0.10, 1.8, 46], ['tengu', 0.72, 2.0, 46], ['yuki', 0.07, 2.0, 46], ['yuki', 0.74, 3.4, 54], ['shio', 0.10, 2.0, 46], ['shio', 0.60, 2.0, 46], ['tanada', 0.06, 1.8, 42], ['tanada', 0.13, 1.8, 42], ['tanada', 0.20, 1.8, 42], ['jigoku', 0.17, 2.2, 48], ['jigoku', 0.66, 2.0, 46], ['ryu', 0.42, 2.0, 46], ['ryu', 0.86, 2.0, 46]]) { const r = loops[id], c = Math.round(f * r.n), R = Math.round(L / 2 / r.ds); for (let e = -R; e <= R; e++) r.y[r.at(c + e)] += h * Math.cos(e / R * Math.PI / 2) ** 2; }
// scorciatoie sterrate: [pista, frazione del giro da cui si stacca, punti intermedi, frazione a cui rientra]
export const DIRT = {}; for (const [id, f0, mid, f1] of [['tengu', [-790, -1500], [[-845, -1425], [-800, -1345]], [-760, -1270]], ['yuki', [930, -1460], [[935, -1400], [890, -1345]], [860, -1290]], ['shio', [1290, 500], [[1318, 420], [1300, 310]], [1330, 220]], ['tanada', [640, 1420], [[690, 1530], [735, 1650], [690, 1760]], [600, 1800]], ['jigoku', [-1570, 1640], [[-1545, 1740], [-1500, 1830]], [-1430, 1900]], ['ryu', [-1670, -290], [[-1650, -200], [-1672, -60]], [-1650, 80]]]) {
  const r = loops[id], a = r.locate(...f0), e = r.locate(...f1), p = q => [r.x[q], r.z[q], { w: 3.6 }]; DIRT[id] = addWay('sterrato-' + id, [p(a.i), ...mid.map(m => [...m, { w: 3.3 }]), p(e.i)], false, 3.3, 'sterrato', 9, [[0, r.y[a.i]], [1, r.y[e.i]]]); DIRT[id].mu = 0.8;
}
const ring = loops.anello, joint = (r, x, z) => { const p = r.locate(x, z); return { x: r.x[p.i], z: r.z[p.i], y: r.y[p.i], i: p.i }; };
for (const [k, g] of GATES.entries()) { const e = joint(ring, g.x + g.dx * 320, g.z + g.dz * 320); g.j = e; const ox = g.x - g.dx * 2, oz = g.z - g.dz * 2; g.way = addWay('porta' + k, [[ox, oz, { w: Math.min(g.r.hw - 0.3, 8) }], [g.x + g.dx * 70, g.z + g.dz * 70, { w: 7 }], [lerp(g.x + g.dx * 70, e.x, 0.6), lerp(g.z + g.dz * 70, e.z, 0.6), G0], [e.x, e.z, G0]], false, 6.2, 'raccordo', 14, [[0, 0], [1, e.y]]); }
export const LINKS = {}; for (const id of Object.keys(LOOPS)) if (id !== 'anello') { const r = loops[id]; let b = 1e12, q0 = 0; for (let q = 0; q < r.n; q += 2) { if (r.br[q]) continue; const p = ring.locate(r.x[q], r.z[q]), d = (ring.x[p.i] - r.x[q]) ** 2 + (ring.z[p.i] - r.z[q]) ** 2; if (d < b) { b = d; q0 = q; } } const e = joint(ring, r.x[q0], r.z[q0]), a = { x: r.x[q0], z: r.z[q0], y: r.y[q0] }; LINKS[id] = { a, e, way: addWay('bivio-' + id, [[e.x, e.z], [lerp(e.x, a.x, 0.5), lerp(e.z, a.z, 0.5)], [a.x, a.z]], false, 5.4, 'raccordo', 10, [[0, e.y], [1, a.y]]) }; }

// ---------------------------------------------------------------- ricerca della strada più vicina
const CELL = 48, hash = new Map(); ways.forEach((r, k) => { for (let q = 0; q < r.n; q += 3) { const key = Math.floor(r.x[q] / CELL) * 4096 + Math.floor(r.z[q] / CELL); let a = hash.get(key); if (!a) hash.set(key, a = []); a.push(k, q); } });
const bestD = new Float64Array(ways.length), bestQ = new Int32Array(ways.length);
// per ogni strada entro circa 48 m chiama fn(nastro, indice, frazione, scarto laterale)
export function nearWays(x, z, fn) {
  const gx = Math.floor(x / CELL), gz = Math.floor(z / CELL); let any = false; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const l = hash.get((gx + a) * 4096 + gz + b); if (!l) continue; if (!any) { bestD.fill(1e12); any = true; } for (let i = 0; i < l.length; i += 2) { const r = ways[l[i]], q = l[i + 1], d = (r.x[q] - x) ** 2 + (r.z[q] - z) ** 2; if (d < bestD[l[i]]) { bestD[l[i]] = d; bestQ[l[i]] = q; } } }
  if (!any) return; for (let k = 0; k < ways.length; k++) { if (bestD[k] > 4000) continue; const r = ways[k]; let q = bestQ[k], bd = 1e12, b = q; for (let e = -2; e <= 2; e++) { const i = r.at(q + e), d = (r.x[i] - x) ** 2 + (r.z[i] - z) ** 2; if (d < bd) { bd = d; b = i; } } const dx = x - r.x[b], dz = z - r.z[b], f = clamp((dx * r.tx[b] + dz * r.tz[b]) / r.ds, r.closed || b > 0 ? -0.5 : 0, r.closed || b < r.n - 1 ? 0.5 : 0), px = dx - r.tx[b] * f * r.ds, pz = dz - r.tz[b] * f * r.ds, d = Math.hypot(px, pz); fn(r, b, f, dx * r.tz[b] - dz * r.tx[b] >= 0 ? d : -d); }
}
// agli innesti raccordi e sterrati prendono la quota della pista in cui entrano: niente scalini fra una strada e l'altra
const JOIN = 8; let _ce = 1e9, _cy = 0; const close = (r, i, f, d) => { if (!r.closed || r.br[i]) return; const e = Math.abs(d) - r.w[i]; if (e < _ce) { _ce = e; _cy = r.yAt(i + f); } }, tie = y => (_ce >= JOIN ? y : lerp(_cy, y, sm(_ce / JOIN)));
export function surf(r, q, x, z) { const y = r.yAt(q); if (r.closed) return y; _ce = 1e9; nearWays(x, z, close); return tie(y); }
// il terreno non sale mai sopra l'asfalto di nessuna strada vicina: con la maglia da 4 metri il margine piano deve coprire una diagonale
const FLAT = 6.5, BLEND = 17, CLEAR = 5.9, WALL = 2.4, HIT = Array.from({ length: 24 }, () => ({ r: null, i: 0, f: 0, d: 0 })); let _n = 0, _a = 0, _w = 0, _y = 0, _cap = 1e9;
const keep = (r, i, f, d) => { close(r, i, f, d); const h = HIT[_n++]; h.r = r; h.i = i; h.f = f; h.d = d; };
const acc = ({ r, i, f, d }) => { const e = Math.abs(d) - r.w[i]; let t = 1 - sm((e - FLAT) / BLEND); if (r.br[i]) { _cap = Math.min(_cap, r.y[i] - 1.7 + Math.max(0, e - 2.5) * 0.9); return; } let b = 0; for (const o of [-6, -3, 3, 6]) if (r.br[r.at(i + o)]) b++; t *= 1 - b * 0.25; const y = r.closed ? r.yAt(i + f) : tie(r.yAt(i + f)); _cap = Math.min(_cap, y - (r.closed ? 0.32 : 0.45) + Math.max(0, e - CLEAR) * WALL); if (t <= 0) return; const w = t * t * t; _a = Math.max(_a, t); _w += w; _y += w * y; };
export function height(x, z) { const m = macro(x, z); _n = _a = _w = _y = 0; _cap = _ce = 1e9; nearWays(x, z, keep); for (let k = 0; k < _n; k++) acc(HIT[k]); return Math.min(_cap, _a > 0 ? lerp(m, _y / _w - 0.32, _a) : m); }

// ---------------------------------------------------------------- piastrelle di quote, calcolate quando servono
const tiles = new Map();
export function tileH(tx, tz) { const k = tx * 1000 + tz; let t = tiles.get(k); if (!t) { t = new Float32Array((NT + 1) ** 2); const x0 = tx * TILE, z0 = tz * TILE; for (let j = 0; j <= NT; j++) for (let i = 0; i <= NT; i++) t[j * (NT + 1) + i] = height(x0 + i * STEP, z0 + j * STEP); tiles.set(k, t); } return t; }
export function terrain(x, z) { const tx = Math.floor(x / TILE), tz = Math.floor(z / TILE), t = tileH(tx, tz), u = (x - tx * TILE) / STEP, v = (z - tz * TILE) / STEP, i = Math.min(NT - 1, Math.floor(u)), j = Math.min(NT - 1, Math.floor(v)), a = u - i, b = v - j, w = NT + 1, p = j * w + i; const h00 = t[p], h10 = t[p + 1], h01 = t[p + w], h11 = t[p + w + 1]; return a + b < 1 ? h00 + (h10 - h00) * a + (h01 - h00) * b : h11 + (h01 - h11) * (1 - a) + (h10 - h11) * (1 - b); }

// suolo in un punto fuori città: quota, strada sotto le ruote, materiale
let _g = null; const pick = (r, i, f, d) => { close(r, i, f, d); const e = Math.abs(d) - r.w[i]; if (e < _g.e) { _g.e = e; _g.r = r; _g.i = i; _g.f = f; _g.d = d; } };
export function ground(x, z, o = {}, y = null) {
  _g = o; o.r = null; o.e = 1e9; o.i = o.f = o.d = 0; _ce = 1e9; nearWays(x, z, pick); const T = terrain(x, z); o.t = T; o.y = T; if (!o.r) return o;
  const ry = o.r.closed ? o.r.yAt(o.i + o.f) : tie(o.r.yAt(o.i + o.f)); o.ry = ry; if (o.r.br[o.i] && (o.e > 0.4 || (y !== null && y < ry - 3))) return o; // sotto o oltre un ponte
  if (o.e < 0.3) o.y = ry; else if (o.e < 3) o.y = Math.max(T, lerp(ry, T, sm((o.e - 0.3) / 2.7))); return o;
}

// ---------------------------------------------------------------- vegetazione e massi: stessi per grafica e urti
const plants = new Map();
export function tileProps(tx, tz) {
  const k = tx * 1000 + tz; let L = plants.get(k); if (L) return L; L = []; plants.set(k, L); const R = rng(((tx + 64) * 7919 + (tz + 64) * 104729) >>> 0), x0 = tx * TILE, z0 = tz * TILE;
  for (let n = 0; n < 92; n++) {
    const x = x0 + R() * TILE, z = z0 + R() * TILE, s = R(), q = R(), c = Math.max(Math.abs(x), Math.abs(z)); if (c < 842 || Math.abs(x) > EDGE + 40 || Math.abs(z) > EDGE + 40) continue; let near = 1e9; nearWays(x, z, (r, i, f, d) => { near = Math.min(near, Math.abs(d) - r.w[i]); }); if (near < 4.2) continue; const y = terrain(x, z); if (y < SEA + 1.4) continue; const sl = Math.abs(terrain(x + 3, z) - terrain(x - 3, z)) / 6 + Math.abs(terrain(x, z + 3) - terrain(x, z - 3)) / 6; const zone = landZone(x, z), pd = paddy(x, z), wood = fbm(x / 140 + 40, z / 140, 3); let t = null;
    if (sl > 1.05) t = q < 0.25 ? 'masso' : null; else if (zone === 'tengu') t = q < 0.80 ? (wood > -0.28 ? 'cedro' : 'acero') : q < 0.92 ? 'acero' : 'masso'; else if (zone === 'yuki') t = q < 0.72 && wood > -0.22 ? 'abete' : q > 0.93 ? 'masso' : null; else if (zone === 'shio') t = q < 0.40 && wood > -0.05 ? 'pino' : q > 0.92 ? 'masso' : q > 0.78 ? 'cespuglio' : null; else if (zone === 'tanada') t = pd > 0.3 ? (q < 0.045 ? 'ciliegio' : q > 0.985 ? 'casa' : null) : q < 0.45 ? 'bambu' : q < 0.6 ? 'ciliegio' : null; else if (zone === 'jigoku') { const vr = Math.hypot(x - VOLC.x, z - VOLC.z); t = vr < 420 ? (q < 0.30 ? 'masso' : q > 0.90 ? 'secco' : null) : q < 0.3 ? 'secco' : q < 0.45 ? 'masso' : q < 0.6 ? 'pino' : null; } else t = q < 0.52 && wood > -0.2 ? 'acero' : q < 0.72 ? 'cedro' : q > 0.92 ? 'masso' : null;
    if (!t || (t === 'casa' && (near < 9 || sl > 0.2))) continue; const S = 0.75 + s * 0.6; L.push({ t, x, y, z, s: S, a: R() * 6.283, q, r: t === 'masso' ? 1.1 * S : t === 'casa' ? 4.6 : t === 'cespuglio' || t === 'bambu' ? 0 : 0.42 * S, near });
  } return L;
}
export function landHits(x, z, fn) { const tx = Math.floor(x / TILE), tz = Math.floor(z / TILE), a = Math.floor((x - 6) / TILE), b = Math.floor((x + 6) / TILE), c = Math.floor((z - 6) / TILE), d = Math.floor((z + 6) / TILE); void tx; void tz; for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) for (const p of tileProps(i, j)) if (p.r && Math.abs(p.x - x) < 7 && Math.abs(p.z - z) < 7) fn(p); }

// ---------------------------------------------------------------- navigatore: un nodo ogni 24 metri di strada
const GR = []; { const first = new Map(); for (const r of ways) { const a = []; for (let q = 0; q < r.n; q += 12) a.push(q); if (!r.closed && a[a.length - 1] !== r.n - 1) a.push(r.n - 1); first.set(r, GR.length); a.forEach((q, k) => GR.push({ x: r.x[q], z: r.z[q], y: r.y[q], r, e: k ? [GR.length - 1] : [] })); const s = first.get(r); for (let k = s; k < GR.length - 1; k++) GR[k].e.push(k + 1); if (r.closed) { GR[s].e.push(GR.length - 1); GR[GR.length - 1].e.push(s); } }
  const tie = (k, open) => { let b = -1, bd = 1e12; GR.forEach((n, i) => { if (n.r === GR[k].r || !n.r.closed) return; const d = (n.x - GR[k].x) ** 2 + (n.z - GR[k].z) ** 2; if (d < bd) { bd = d; b = i; } }); if (b >= 0 && bd < 1600) { GR[k].e.push(b); GR[b].e.push(k); } void open; }; for (const r of ways) if (!r.closed) { const s = first.get(r); let e = s; while (e + 1 < GR.length && GR[e + 1].r === r) e++; if (!r.id.startsWith('porta')) tie(s); tie(e); } GATES.forEach(g => { g.node = first.get(g.way); }); }
const nearNode = (x, z) => { let b = 0, bd = 1e12; GR.forEach((n, i) => { const d = (n.x - x) ** 2 + (n.z - z) ** 2; if (d < bd) { bd = d; b = i; } }); return b; };
// percorso fra due punti qualunque del mondo; "city" calcola i tratti sulla griglia urbana
export function worldRoute(ax, az, bx, bz, city) {
  const ca = inCity(ax, az, 30), cb = inCity(bx, bz, 30); if (ca && cb) return city(ax, az, bx, bz); const D = new Float64Array(GR.length).fill(1e12), P = new Int32Array(GR.length).fill(-1), end = new Map(), H = []; const push = (d, k) => { let i = H.push([d, k]) - 1; while (i) { const p = (i - 1) >> 1; if (H[p][0] <= H[i][0]) break; [H[p], H[i]] = [H[i], H[p]]; i = p; } }, pop = () => { const t = H[0], l = H.pop(); if (H.length) { H[0] = l; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= H.length) break; if (c + 1 < H.length && H[c + 1][0] < H[c][0]) c++; if (H[i][0] <= H[c][0]) break; [H[c], H[i]] = [H[i], H[c]]; i = c; } } return t; };
  const go = (k, d, p) => { if (d < D[k]) { D[k] = d; P[k] = p; push(d, k); } }; if (ca) for (const g of GATES) go(g.node, Math.abs(ax - g.x) + Math.abs(az - g.z), -1); else go(nearNode(ax, az), 0, -1); if (cb) for (const g of GATES) end.set(g.node, Math.abs(bx - g.x) + Math.abs(bz - g.z)); else end.set(nearNode(bx, bz), 0);
  let best = 1e12, t = -1; while (H.length) { const [d, k] = pop(); if (d > D[k]) continue; if (d >= best) break; if (end.has(k) && d + end.get(k) < best) { best = d + end.get(k); t = k; } const n = GR[k]; for (const j of n.e) go(j, d + Math.hypot(GR[j].x - n.x, GR[j].z - n.z), k); }
  const L = []; for (let k = t; k >= 0; k = P[k]) L.push({ x: GR[k].x, z: GR[k].z, y: GR[k].y }); L.reverse(); let out = L; if (ca && L.length) out = [...city(ax, az, L[0].x, L[0].z), ...L]; else out = [{ x: ax, z: az, y: L[0]?.y }, ...L.slice(1)]; if (cb && L.length) { const e = L[L.length - 1]; out = [...out, ...city(e.x, e.z, bx, bz)]; } else out.push({ x: bx, z: bz, y: L[L.length - 1]?.y }); let len = 0; for (let i = 1; i < out.length; i++) len += Math.hypot(out[i].x - out[i - 1].x, out[i].z - out[i - 1].z); out.length_m = len; return out;
}
// punto di consegna fuori città, a bordo strada
export function landSpot(R) { const ids = ['tengu', 'yuki', 'shio', 'tanada', 'jigoku', 'ryu', 'anello'], r = loops[ids[Math.floor(R() * ids.length)]]; for (let k = 0; k < 60; k++) { const q = Math.floor(R() * r.n); if (r.br[q] || Math.abs(r.k[q]) > 0.012) continue; const s = R() < 0.5 ? -1 : 1, d = s * (r.w[q] - 1.8), x = r.x[q] + r.tz[q] * d, z = r.z[q] - r.tx[q] * d; return { x, z, y: r.y[q], key: landZone(x, z), land: true }; } return { x: r.x[0], z: r.z[0], y: r.y[0], key: landZone(r.x[0], r.z[0]), land: true }; }
