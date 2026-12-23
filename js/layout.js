// Pianta della città: strade, isolati, lotti, collisioni e grafo per traffico e navigatore.
// Assi: axis 0 = strada che corre lungo X (z costante); axis 1 = strada che corre lungo Z (x costante).

import { rng, DISTRICTS, clamp } from './config.js';

const R = rng(80861);
export const N = 13;                     // strade per asse
const AVENUES = [2, 4, 6, 8, 10], WIDE = [3, 9]; // gli isolati 3 e 9 sono larghi: lì stanno i parchi, il porto e la fabbrica

function makeRoads() {
  const roads = [];
  let p = 0;
  for (let i = 0; i < N; i++) {
    const avenue = AVENUES.includes(i);
    const median = i === 6;
    const hw = median ? 10.2 : avenue ? 8.6 : 5.6;
    p += hw;
    roads.push({ i, c: p, hw, avenue, median, lanes: avenue ? 2 : 1, sw: avenue ? 4.6 : 3.3 });
    p += hw + (i < N - 1 ? (WIDE.includes(i) ? 122 : R.range(66, 90)) : 0);
  }
  for (const r of roads) r.c -= p / 2;
  return roads;
}

export const roads = [makeRoads(), makeRoads()];
roads.forEach((set, axis) => set.forEach(r => { r.axis = axis; }));

// Distanza dal centro strada della corsia (0 = interna) e lato sinistro come in Giappone.
export function laneOffset(road, lane) {
  if (road.median) return 1.6 + 1.9 + lane * 3.6;
  if (road.avenue) return 1.9 + lane * 3.5;
  return 1.95;
}

export const extent = [0, 1].map(a => ({
  lo: roads[a][0].c - roads[a][0].hw,
  hi: roads[a][N - 1].c + roads[a][N - 1].hw
}));
// limiti di X dati dalle strade axis 1, limiti di Z dalle strade axis 0
export const bounds = { x0: extent[1].lo, x1: extent[1].hi, z0: extent[0].lo, z1: extent[0].hi };

const districtSeeds = [
  ['yoiyami', 1.2, 1.2], ['yoiyami', 2.6, 0.8], ['denki', 5.2, 1.6], ['denki', 6.6, 3.2], ['denki', 5.0, 3.6], ['minato', 9.0, 1.0], ['minato', 10.2, 3.6],
  ['miya', 3.2, 3.4], ['miya', 1.4, 3.8], ['edo', 0.9, 6.2], ['edo', 2.8, 6.8], ['kasumi', 7.2, 6.0], ['kasumi', 9.2, 6.4], ['kasumi', 5.2, 5.8],
  ['danchi', 11.4, 6.0], ['danchi', 11.2, 7.6], ['yuen', 1.6, 9.6], ['yuen', 3.6, 9.6], ['yokocho', 6.4, 9.2], ['yokocho', 6.2, 11.0], ['kojo', 9.4, 9.6], ['kojo', 11.0, 10.4]
];
export function districtKey(bi, bj) {
  let best = 1e9, k = 'denki';
  for (const [key, x, y] of districtSeeds) {
    const d = (bi + 0.5 - x) ** 2 + (bj + 0.5 - y) ** 2;
    if (d < best) { best = d; k = key; }
  }
  return k;
}

export const blocks = [];
export const buildings = [];
export const colliders = [];     // rettangoli {x0,x1,z0,z1}
export const posts = [];         // cerchi {x,z,r}
export const alleys = [];

export const SPECIAL = { '5,5': 'plaza', '3,3': 'shrine', '9,3': 'docks', '3,9': 'luna', '9,9': 'factory' };
// vicoli obbligati: servono da scorciatoia ai circuiti (0 = lungo X, 1 = lungo Z)
const ALLEYS = { '7,2': 1, '10,6': 1, '3,6': 1, '7,9': 0, '4,8': 1 };

function addBuilding(b) {
  b.id = buildings.length;
  b.seed = R();
  buildings.push(b);
  return b;
}

// Riempie un rettangolo di lotti affacciati sui lati indicati.
function fillRect(rect, sides, D, block) {
  const W = rect.x1 - rect.x0, H = rect.z1 - rect.z0;
  colliders.push({ ...rect });
  const height = () => {
    if (R.chance(D.tower)) return R.range(...D.towerH);
    return R.range(...D.h);
  };
  const lot = (x0, x1, z0, z1, faces) => {
    if (x1 - x0 < 2 || z1 - z0 < 2) return;
    const h = height();
    const tall = h > 60;
    addBuilding({
      x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0 - R.range(0, 0.35), d: z1 - z0 - R.range(0, 0.35), h,
      faces: faces.filter(f => f), fac: tall ? R.pick([0, 5, 5, 0]) : R.pick(D.fac),
      lit: clamp(D.lit * R.range(0.5, 1.5), 0.08, 0.85), D, block, tall
    });
  };
  const split = (len, lo, hi) => {
    const out = []; let p = 0;
    while (p < len) {
      let w = R.range(lo, hi);
      if (len - p - w < lo) w = len - p;
      out.push([p, p + w]); p += w;
    }
    return out;
  };
  const [lo, hi] = D === DISTRICTS.kasumi ? [20, 34] : D === DISTRICTS.minato || D === DISTRICTS.kojo ? [15, 30] : D === DISTRICTS.danchi ? [30, 48] : [8, 17];
  const depthMax = D === DISTRICTS.kasumi ? 30 : D === DISTRICTS.edo ? 13 : 18;
  if (H <= depthMax * 1.7 || W <= depthMax * 1.7) {
    // fila unica passante
    if (W >= H) for (const [a, b] of split(W, lo, hi)) {
      const f = [];
      if (sides.n) f.push('n'); if (sides.s) f.push('s');
      if (a === 0 && sides.w) f.push('w'); if (b >= W - 0.01 && sides.e) f.push('e');
      if (H > 20) {
        lot(rect.x0 + a, rect.x0 + b, rect.z0, rect.z0 + H / 2, f.filter(k => k !== 's'));
        lot(rect.x0 + a, rect.x0 + b, rect.z0 + H / 2, rect.z1, f.filter(k => k !== 'n'));
      } else lot(rect.x0 + a, rect.x0 + b, rect.z0, rect.z1, f);
    }
    else for (const [a, b] of split(H, lo, hi)) {
      const f = [];
      if (sides.w) f.push('w'); if (sides.e) f.push('e');
      if (a === 0 && sides.n) f.push('n'); if (b >= H - 0.01 && sides.s) f.push('s');
      if (W > 20) {
        lot(rect.x0, rect.x0 + W / 2, rect.z0 + a, rect.z0 + b, f.filter(k => k !== 'e'));
        lot(rect.x0 + W / 2, rect.x1, rect.z0 + a, rect.z0 + b, f.filter(k => k !== 'w'));
      } else lot(rect.x0, rect.x1, rect.z0 + a, rect.z0 + b, f);
    }
    return;
  }
  const dep = Math.min(depthMax, H / 2 - 2, W / 2 - 2);
  for (const [a, b] of split(W, lo, hi)) {
    const w = a === 0 && sides.w && 'w', e = b >= W - 0.01 && sides.e && 'e';
    lot(rect.x0 + a, rect.x0 + b, rect.z0, rect.z0 + dep, [sides.n && 'n', w, e]);
  }
  for (const [a, b] of split(W, lo, hi)) {
    const w = a === 0 && sides.w && 'w', e = b >= W - 0.01 && sides.e && 'e';
    lot(rect.x0 + a, rect.x0 + b, rect.z1 - dep, rect.z1, [sides.s && 's', w, e]);
  }
  const mid = H - 2 * dep;
  for (const [a, b] of split(mid, lo, hi)) {
    lot(rect.x0, rect.x0 + dep, rect.z0 + dep + a, rect.z0 + dep + b, [sides.w && 'w']);
    lot(rect.x1 - dep, rect.x1, rect.z0 + dep + a, rect.z0 + dep + b, [sides.e && 'e']);
  }
}

for (let i = 0; i < N - 1; i++) for (let j = 0; j < N - 1; j++) {
  const rx0 = roads[1][i], rx1 = roads[1][i + 1], rz0 = roads[0][j], rz1 = roads[0][j + 1];
  const outer = { x0: rx0.c + rx0.hw, x1: rx1.c - rx1.hw, z0: rz0.c + rz0.hw, z1: rz1.c - rz1.hw };
  const inner = { x0: outer.x0 + rx0.sw, x1: outer.x1 - rx1.sw, z0: outer.z0 + rz0.sw, z1: outer.z1 - rz1.sw };
  const key = districtKey(i, j), D = DISTRICTS[key];
  const kind = SPECIAL[i + ',' + j] || 'city', forced = ALLEYS[i + ',' + j];
  const block = { i, j, outer, inner, key, D, kind, sw: { w: rx0.sw, e: rx1.sw, n: rz0.sw, s: rz1.sw } };
  blocks.push(block);
  if (kind !== 'city') continue;
  const all = { n: 1, s: 1, e: 1, w: 1 };
  const alleyP = { yokocho: 1, denki: 0.55, yoiyami: 0.6, miya: 0.5, minato: 0.35, kasumi: 0, edo: 0.6, yuen: 0.4, kojo: 0.3, danchi: 0.2 }[key];
  if (forced !== undefined || R.chance(alleyP)) {
    const alongX = forced !== undefined ? forced === 0 : R.chance(0.5), aw = forced !== undefined ? 6.8 : R.range(5.4, 6.6);
    const a = { ...inner }, b = { ...inner };
    if (alongX) {
      const m = (inner.z0 + inner.z1) / 2 + R.range(-6, 6);
      a.z1 = m - aw / 2; b.z0 = m + aw / 2;
      block.alley = { axis: 0, x0: outer.x0, x1: outer.x1, z0: a.z1, z1: b.z0, c: m, w: aw, block };
    } else {
      const m = (inner.x0 + inner.x1) / 2 + R.range(-6, 6);
      a.x1 = m - aw / 2; b.x0 = m + aw / 2;
      block.alley = { axis: 1, x0: a.x1, x1: b.x0, z0: outer.z0, z1: outer.z1, c: m, w: aw, block };
    }
    alleys.push(block.alley);
    fillRect(a, all, D, block); fillRect(b, all, D, block);
  } else fillRect(inner, all, D, block);
}

// Corona esterna: cortina continua che chiude la mappa.
export const RIM_SW = 3.3, EXITS = [4, 8];
{
  const dep = 46, b = bounds, s = RIM_SW;
  const near = (x, z) => {
    const bi = clamp(Math.round((x - b.x0) / (b.x1 - b.x0) * (N - 1) - 0.5), 0, N - 2);
    const bj = clamp(Math.round((z - b.z0) / (b.z1 - b.z0) * (N - 1) - 0.5), 0, N - 2);
    return districtKey(bi, bj);
  };
  const strips = [
    ['x', b.z0 - s - dep, b.z0 - s, 's'], ['x', b.z1 + s, b.z1 + s + dep, 'n'],
    ['z', b.x0 - s - dep, b.x0 - s, 'e'], ['z', b.x1 + s, b.x1 + s + dep, 'w']
  ];
  for (const [ax, lo, hi, side] of strips) {
    const from = ax === 'x' ? b.x0 - s - dep : b.z0 - s, to = ax === 'x' ? b.x1 + s + dep : b.z1 + s;
    const pieces = 12, L = (to - from) / pieces;
    for (let k = 0; k < pieces; k++) {
      const a = from + k * L, e = a + L;
      const cx = ax === 'x' ? (a + e) / 2 : (lo + hi) / 2, cz = ax === 'x' ? (lo + hi) / 2 : (a + e) / 2;
      const key = near(cx, cz), D = DISTRICTS[key];
      const rect = ax === 'x' ? { x0: a, x1: e, z0: lo, z1: hi } : { x0: lo, x1: hi, z0: a, z1: e };
      const depthFront = 20;
      const front = { ...rect };
      if (side === 's') front.z0 = rect.z1 - depthFront;
      if (side === 'n') front.z1 = rect.z0 + depthFront;
      if (side === 'e') front.x0 = rect.x1 - depthFront;
      if (side === 'w') front.x1 = rect.x0 + depthFront;
      // varchi: i viali 4 e 8 escono dalla città su tutti i lati
      const p0 = ax === 'x' ? 'x0' : 'z0', p1 = ax === 'x' ? 'x1' : 'z1'; let parts = [front];
      for (const i of EXITS) { const r = roads[ax === 'x' ? 1 : 0][i], g0 = r.c - r.hw - 3.4, g1 = r.c + r.hw + 3.4; parts = parts.flatMap(q => q[p1] <= g0 || q[p0] >= g1 ? [q] : [{ ...q, [p1]: g0 }, { ...q, [p0]: g1 }].filter(t => t[p1] - t[p0] > 4)); }
      for (const q of parts) fillRect(q, { [side]: 1, ...(q === front ? {} : ax === 'x' ? { e: 1, w: 1 } : { n: 1, s: 1 }) }, D, { i: -1, j: -1, D, key, kind: 'rim' });
    }
  }
}

// Sagome lontane oltre la corona
export const skyline = [];
{
  const S = rng(555);
  for (let k = 0; k < 300; k++) {
    const a = S() * Math.PI * 2, r = S.range(1.10, 1.6);
    const half = (bounds.x1 - bounds.x0) / 2, m = Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)));
    const x = Math.cos(a) / m * half * r, z = Math.sin(a) / m * half * r;
    if (Math.abs(x) < half + 62 && Math.abs(z) < half + 62) continue;
    if (Math.max(Math.abs(x), Math.abs(z)) > 800 || EXITS.some(i => Math.abs(x - roads[1][i].c) < 46 && Math.abs(z) > half || Math.abs(z - roads[0][i].c) < 46 && Math.abs(x) > half)) continue;
    skyline.push({ x, z, w: S.range(22, 46), d: S.range(22, 46), h: S.range(50, 230) * (0.7 + S() * 0.6), seed: S(), lit: S.range(0.15, 0.4), fac: S.pick([0, 5, 1, 0]) });
  }
}

// Incroci
export const nodes = [];
for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
  const v = roads[1][i], h = roads[0][j];
  nodes.push({ id: i * N + j, i, j, x: v.c, z: h.c, hx: v.hw, hz: h.hw, phase: R(), signal: true });
}
export const node = (i, j) => (i < 0 || j < 0 || i >= N || j >= N ? null : nodes[i * N + j]);

// Piloni della monorotaia nello spartitraffico della strada axis 1 indice 6
export const RAIL = { road: roads[1][6], y: 9.4 };
{
  const r = RAIL.road;
  for (let z = bounds.z0 + 9; z < bounds.z1; z += 21) {
    if (nodes.some(n => n.i === 6 && Math.abs(n.z - z) < n.hz + 3.5)) continue;
    posts.push({ x: r.c, z, r: 0.95, pillar: true });
  }
}

// Ricerche spaziali -------------------------------------------------------
export function indexAt(set, p) {
  // indice della strada più vicina
  let b = 0, d = 1e9;
  for (const r of set) { const q = Math.abs(r.c - p); if (q < d) { d = q; b = r.i; } }
  return b;
}
export function blockAt(x, z) {
  let bi = -1, bj = -1;
  for (let i = 0; i < N - 1; i++) if (x > roads[1][i].c && x <= roads[1][i + 1].c) bi = i;
  for (let j = 0; j < N - 1; j++) if (z > roads[0][j].c && z <= roads[0][j + 1].c) bj = j;
  return bi < 0 || bj < 0 ? null : blocks[bi * (N - 1) + bj];
}
export function districtAt(x, z) {
  const b = blockAt(x, z);
  if (b) return b.key;
  return districtKey(clamp(Math.floor((x - bounds.x0) / (bounds.x1 - bounds.x0) * (N - 1)), 0, N - 2),
    clamp(Math.floor((z - bounds.z0) / (bounds.z1 - bounds.z0) * (N - 1)), 0, N - 2));
}
export function onRoad(x, z) {
  for (const r of roads[1]) if (Math.abs(x - r.c) < r.hw) return true;
  for (const r of roads[0]) if (Math.abs(z - r.c) < r.hw) return true;
  return false;
}

const cell = 40, grid = new Map();
for (const c of colliders) {
  for (let gx = Math.floor((c.x0 - 3) / cell); gx <= Math.floor((c.x1 + 3) / cell); gx++)
    for (let gz = Math.floor((c.z0 - 3) / cell); gz <= Math.floor((c.z1 + 3) / cell); gz++) {
      const k = gx * 4096 + gz;
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push(c);
    }
}
export function collidersNear(x, z) { return grid.get(Math.floor(x / cell) * 4096 + Math.floor(z / cell)) || []; }
export function addCollider(c) {
  colliders.push(c);
  for (let gx = Math.floor((c.x0 - 3) / cell); gx <= Math.floor((c.x1 + 3) / cell); gx++)
    for (let gz = Math.floor((c.z0 - 3) / cell); gz <= Math.floor((c.z1 + 3) / cell); gz++) {
      const k = gx * 4096 + gz;
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push(c);
    }
}

// Percorso più breve sulla griglia -----------------------------------------
// da un punto a un punto, entrambi su strada; restituisce una lista di {x,z}
export function snapToRoad(x, z) {
  let best = null, bd = 1e9;
  for (const r of roads[0]) { const d = Math.abs(z - r.c); if (d < bd) { bd = d; best = { road: r, axis: 0, x: clamp(x, bounds.x0, bounds.x1), z: r.c }; } }
  for (const r of roads[1]) { const d = Math.abs(x - r.c); if (d < bd) { bd = d; best = { road: r, axis: 1, x: r.c, z: clamp(z, bounds.z0, bounds.z1) }; } }
  return best;
}
function adjacent(s) {
  const set = roads[s.axis === 0 ? 1 : 0], p = s.axis === 0 ? s.x : s.z, out = [];
  let lo = null, hi = null;
  for (const r of set) { if (r.c <= p) lo = r; else if (!hi) hi = r; }
  for (const r of [lo, hi]) if (r) out.push(s.axis === 0 ? node(r.i, s.road.i) : node(s.road.i, r.i));
  return out;
}
export function route(ax, az, bx, bz) {
  const A = snapToRoad(ax, az), B = snapToRoad(bx, bz);
  if (A.axis === B.axis && A.road === B.road) {
    const na = adjacent(A), nb = adjacent(B);
    if (na.length === nb.length && na.every((n, i) => n === nb[i])) return pack([A, B]);
  }
  const dist = new Float64Array(nodes.length).fill(1e9), prev = new Int16Array(nodes.length).fill(-1), done = new Uint8Array(nodes.length);
  for (const n of adjacent(A)) dist[n.id] = Math.abs(n.x - A.x) + Math.abs(n.z - A.z);
  const goal = new Map(adjacent(B).map(n => [n.id, Math.abs(n.x - B.x) + Math.abs(n.z - B.z)]));
  let best = 1e9, end = -1;
  for (;;) {
    let u = -1, d = 1e9;
    for (let k = 0; k < nodes.length; k++) if (!done[k] && dist[k] < d) { d = dist[k]; u = k; }
    if (u < 0 || d >= best) break;
    done[u] = 1;
    if (goal.has(u) && d + goal.get(u) < best) { best = d + goal.get(u); end = u; }
    const n = nodes[u];
    for (const m of [node(n.i - 1, n.j), node(n.i + 1, n.j), node(n.i, n.j - 1), node(n.i, n.j + 1)]) {
      if (!m) continue;
      const w = d + Math.abs(m.x - n.x) + Math.abs(m.z - n.z);
      if (w < dist[m.id]) { dist[m.id] = w; prev[m.id] = u; }
    }
  }
  const mid = [];
  for (let u = end; u >= 0; u = prev[u]) mid.push(nodes[u]);
  mid.reverse();
  return pack([A, ...mid, B]);
}
function pack(pts) {
  const p = [];
  for (const q of pts) {
    const l = p[p.length - 1], l2 = p[p.length - 2];
    if (l && Math.abs(l.x - q.x) + Math.abs(l.z - q.z) < 0.5) continue;
    if (l2 && ((Math.abs(l2.x - l.x) < 0.1 && Math.abs(l.x - q.x) < 0.1) || (Math.abs(l2.z - l.z) < 0.1 && Math.abs(l.z - q.z) < 0.1)))
      p.pop();
    p.push({ x: q.x, z: q.z });
  }
  let len = 0;
  for (let i = 1; i < p.length; i++) len += Math.abs(p[i].x - p[i - 1].x) + Math.abs(p[i].z - p[i - 1].z);
  p.length_m = len;
  return p;
}

// Punto casuale a bordo strada, sul lato di marcia, lontano dagli incroci
export function curbSpot(rand, minD, maxD, fx, fz) {
  for (let t = 0; t < 200; t++) {
    const axis = rand() < 0.5 ? 0 : 1, road = roads[axis][Math.floor(rand() * N)], cross = roads[1 - axis];
    const k = Math.floor(rand() * (N - 1)), a = cross[k], b = cross[k + 1];
    const s = a.c + a.hw + 12 + rand() * (b.c - b.hw - a.c - a.hw - 24);
    const side = rand() < 0.5 ? -1 : 1, off = road.c + side * (road.hw - 1.7);
    const x = axis === 0 ? s : off, z = axis === 0 ? off : s;
    const d = Math.hypot(x - fx, z - fz);
    if (d >= minD && d <= maxD) return { x, z, axis, key: districtAt(axis === 0 ? s : off + side * 6, axis === 0 ? off + side * 6 : s) };
  }
  return { x: roads[1][5].c + 4, z: roads[0][5].c - 40, axis: 1, key: 'denki' };
}

export const alleyAt = (i, j) => blocks[i * (N - 1) + j].alley;
export const special = kind => blocks.find(b => b.kind === kind);
// posto di polizia sul bordo della piazza: facciata a ovest, verso il viale dove si riparte dopo un arresto
export const KOBAN = (() => { const I = special('plaza').inner, z = (I.z0 + I.z1) / 2, x0 = I.x0 + 0.1, hz = 4.3, d = 4.4; addCollider({ x0, x1: x0 + d, z0: z - hz, z1: z + hz }); const park = [-1, 1].map(s => ({ x: x0 + 1.7, z: z + s * (hz + 4), yaw: s > 0 ? 0 : Math.PI })); for (const p of park) addCollider({ x0: p.x - 0.92, x1: p.x + 0.92, z0: p.z - 2.35, z1: p.z + 2.35 }); return { x: x0, z, hz, d, h: 3.5, park, road: roads[1][5].c, out: { x: roads[1][5].c + Math.abs(laneOffset(roads[1][5], 0)), z: z - 3, yaw: 0 } }; })();
for (const s of skyline) addCollider({ x0: s.x - s.w / 2, x1: s.x + s.w / 2, z0: s.z - s.d / 2, z1: s.z + s.d / 2 });
