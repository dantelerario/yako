// Pittogrammi disegnati a tratto: gli stessi sulla mappa, nelle liste e sui cartelli in strada.

export const ICON = {
  covo: 'M4 12l8-7 8 7M6.500 10.500V19h11v-8.500M10 19v-5h4v5', velo: 'M5 17.500a8 8 0 1 1 14 0M12 13.500l4-4.500M12 13.200v.6', drift: 'M6 20c0-6 8-5 8-11 0-2-1-4-3-5M11.500 20c0-5 7.500-5 7.500-11 0-2-.5-3.500-2-5', volo: 'M3 19.500h6l4-6M8 8.500c3-4.500 9-4 11 1.500M19.300 5.800l-.2 4.400-4-.8',
  tempo: 'M12 7.500a6.500 6.500 0 1 0 .01 0M12 14v-3.500M10 4h4M12 4v3', usato: 'M7 4.500l5 7 5-7M12 11.500V20M8 13h8M8 16.300h8', rig: 'M12 4.500L21 19.500H3zM12 10v4.500M12 17v.2', guardia: 'M12 4l7 2.500v5c0 4-3 7-7 8.500-4-1.500-7-4.500-7-8.500v-5z', foto: 'M4 8h3l2-2.500h6L17 8h3v11H4zM12 10.500a2.800 2.800 0 1 0 .01 0',
  pacco: 'M4 8l8-4 8 4v9l-8 4-8-4zM4 8l8 4 8-4M12 12v9', persona: 'M12 5a3 3 0 1 0 .01 0M6 20c0-4 2.500-6.500 6-6.500s6 2.500 6 6.500', meta: 'M7 21V4M7 5h11l-3 3.500 3 3.500H7', altro: 'M12 11a1.500 1.500 0 1 0 .01 0M6 11a1.500 1.500 0 1 0 .01 0M18 11a1.500 1.500 0 1 0 .01 0'
};
const P = new Map(), path = k => { if (!P.has(k)) P.set(k, new Path2D(ICON[k])); return P.get(k); };
// disegna l'icona centrata in x, y con lato s
export function icon(g, k, x, y, s, w = 2.2) { g.save(); g.translate(x - s / 2, y - s / 2); g.scale(s / 24, s / 24); g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.stroke(path(k)); g.restore(); }
export const svg = (k, col) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[k]}" fill="none" stroke="${col}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
