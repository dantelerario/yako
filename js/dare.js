// Sfida via link: un giro intero, con il fantasma, chiuso dentro l'indirizzo. Niente server.

import { wrapAngle } from './config.js';

const Q = 2, SITE = 'https://dantelerario.github.io/yako/'; // mezzo metro, un punto ogni 0,3 o 0,4 s
const b64 = a => { let s = ''; for (const v of a) s += String.fromCharCode(v); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }, un64 = t => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));

export function pack(g) { // g: { track, rev, name, t, veh, d: [x, quota, z, direzione]... ogni 0,1 s }
  const STEP = g.d.length < 3600 ? 3 : 4, o = [1, (g.rev ? 1 : 0) + STEP * 2], num = v => { while (v > 127) { o.push(v & 127 | 128); v = Math.floor(v / 128); } o.push(v); }, zig = v => num(v < 0 ? -v * 2 - 1 : v * 2), str = s => { const b = new TextEncoder().encode(s); num(b.length); o.push(...b); };
  str(g.track); str(g.veh); str(g.name); num(Math.round(g.t * 1000)); const n = Math.floor(g.d.length / 4), I = []; for (let i = 0; i < n; i += STEP) I.push(i); if (I[I.length - 1] !== n - 1) I.push(n - 1); num(n); const w = [[0, 0], [0, 0], [0, 0]]; for (const i of I) for (let k = 0; k < 3; k++) { const v = Math.round(g.d[i * 4 + k] * Q), dv = v - w[k][0], dd = dv - w[k][1]; zig(dd); w[k] = [v, k === 1 ? 0 : dv]; }
  let c = 7; for (const v of o) c = (c * 31 + v) & 255; o.push(c); return b64(o);
}
export function unpack(t) {
  try {
    const a = un64(t); let c = 7; for (let i = 0; i < a.length - 1; i++) c = (c * 31 + a[i]) & 255; if (a.length < 20 || c !== a[a.length - 1] || a[0] !== 1) return null; let p = 2; const num = () => { let v = 0, m = 1, b; do { b = a[p++]; v += (b & 127) * m; m *= 128; } while (b > 127 && p < a.length); return v; }, zig = () => { const v = num(); return v & 1 ? -(v + 1) / 2 : v / 2; }, str = () => { const n = num(), s = new TextDecoder().decode(a.subarray(p, p + n)); p += n; return s; };
    const STEP = Math.max(2, a[1] >> 1), g = { rev: !!(a[1] & 1), track: str(), veh: str(), name: str(), t: num() / 1000 }, n = num(); if (n < 20 || n > 6000 || g.t < 5) return null; const I = []; for (let i = 0; i < n; i += STEP) I.push(i); if (I[I.length - 1] !== n - 1) I.push(n - 1); const w = [[0, 0], [0, 0], [0, 0]], P = I.map(() => w.map((q, k) => { const dv = q[1] + zig(); q[0] += dv; q[1] = k === 1 ? 0 : dv; return q[0] / Q; }));
    // si ricostruisce una curva liscia e, da lì, la direzione
    const d = [], at = i => P[Math.max(0, Math.min(P.length - 1, i))]; let j = 0; for (let i = 0; i < n; i++) { while (j < I.length - 2 && i > I[j + 1]) j++; const f = (i - I[j]) / Math.max(1, I[j + 1] - I[j]), [A, B, C, D] = [at(j - 1), at(j), at(j + 1), at(j + 2)], h = k => 0.5 * (2 * B[k] + (C[k] - A[k]) * f + (2 * A[k] - 5 * B[k] + 4 * C[k] - D[k]) * f * f + (3 * B[k] - A[k] - 3 * C[k] + D[k]) * f * f * f); d.push(h(0), h(1), h(2), 0); }
    let y = 0; for (let i = 0; i < n; i++) { const u = Math.max(0, i - 2) * 4, v = Math.min(n - 1, i + 2) * 4, dx = d[v] - d[u], dz = d[v + 2] - d[u + 2]; if (Math.hypot(dx, dz) > 0.4) y = i ? y + wrapAngle(Math.atan2(dx, dz) - y) : Math.atan2(dx, dz); d[i * 4 + 3] = y; } g.d = d; return g;
  } catch { return null; }
}
export const link = g => `${/^https?:/.test(location.protocol) && /github\.io|localhost|127\.0\.0\.1/.test(location.host) ? location.origin + location.pathname : SITE}#sfida=${pack(g)}`;
export const fromHash = h => { const m = /^#sfida=([\w-]{20,9000})$/.exec(h || ''); return m ? unpack(m[1]) : null; };
