// Impaginazione delle copertine: la foto appena scattata diventa una rivista inventata.

const css = c => '#' + (c >>> 0).toString(16).padStart(6, '0');
const INK = { amemichi: [0xff2d7a, 0xfff04a], nureji: [0xff5a2a, 0xffe0a0], gaito: [0x3affe0, 0xff4fa0], kosoku: [0xffe24a, 0x2fe6ff], togeya: [0xff4256, 0xf6ecd9], choten: [0xffb020, 0xffffff] };

export function composeCover(cv, src, c, car, vote, n) {
  const W = cv.width, H = cv.height, g = cv.getContext('2d'), [a, b] = INK[c.id].map(css), k = Math.min(src.width / W, src.height / H), sw = W * k, sh = H * k; g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.drawImage(src, (src.width - sw) / 2, (src.height - sh) / 2, sw, sh, 0, 0, W, H);
  let t = g.createLinearGradient(0, 0, 0, H * 0.34); t.addColorStop(0, 'rgba(4,5,12,.72)'); t.addColorStop(1, 'rgba(4,5,12,0)'); g.fillStyle = t; g.fillRect(0, 0, W, H * 0.34); t = g.createLinearGradient(0, H * 0.70, 0, H); t.addColorStop(0, 'rgba(4,5,12,0)'); t.addColorStop(1, 'rgba(4,5,12,.86)'); g.fillStyle = t; g.fillRect(0, H * 0.70, W, H * 0.30);
  const jp = '"Dela Gothic One","Hiragino Kaku Gothic ProN","Noto Sans JP",sans-serif', ui = '"Zen Kaku Gothic New",system-ui,sans-serif', fit = (s, f, max, size) => { do { g.font = `${size}px ${f}`; size -= 2; } while (g.measureText(s).width > max && size > 12); }; g.textBaseline = 'alphabetic'; g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = 12;
  // testata
  g.textAlign = 'left'; g.fillStyle = a; fit(c.jp, jp, W * 0.62, 230); g.fillText(c.jp, 30, 206); g.fillStyle = '#fff'; g.font = `900 34px ${ui}`; g.fillText(c.name, 38, 252); g.textAlign = 'right'; g.font = `900 22px ${ui}`; g.fillText(`n. ${String(n).padStart(3, '0')}`, W - 34, 60); g.fillStyle = b; g.fillText('auto e pioggia', W - 34, 90); g.fillStyle = '#fff'; g.font = `400 58px ${jp}`; g.fillText('雨', W - 34, 160);
  // titoli
  g.textAlign = 'left'; g.fillStyle = b; fit(car, jp, W * 0.86, 96); g.fillText(car, 34, H - 150); g.fillStyle = '#fff'; g.font = `900 26px ${ui}`; g.fillText(`Voto dei lettori: ${vote.toFixed(1).replace('.', ',')} su 10`, 38, H - 108); g.font = `900 21px ${ui}`; g.fillStyle = '#f6ecd9'; c.lines.slice(0, 2).forEach((s, i) => g.fillText(s, 38, H - 68 + i * 30)); g.save(); g.translate(W - 38, H * 0.42); g.textAlign = 'right'; g.font = `900 25px ${ui}`; g.fillStyle = '#fff'; g.fillText(c.lines[2], 0, 0); g.restore(); g.shadowBlur = 0;
  // codice a barre
  g.fillStyle = '#fff'; g.fillRect(W - 158, H - 84, 124, 56); g.fillStyle = '#0a0a0c'; let x = W - 150, q = c.id.length * 7 + n; while (x < W - 44) { q = (q * 73 + 41) % 101; const w = 1 + q % 4; g.fillRect(x, H - 78, w, 44); x += w + 1 + q % 3; }
}
