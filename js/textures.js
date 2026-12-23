// Tutte le texture nascono qui, disegnate su canvas: rumore, facciate, insegne, vetrine, maxischermi.

import * as THREE from 'three';
import { rng } from './config.js';

const FALL = '"Noto Sans JP","Hiragino Kaku Gothic ProN","Yu Gothic","Meiryo","Noto Sans CJK JP",sans-serif';
const FONT = {
  dela: `"Dela Gothic One",${FALL}`, dot: `"DotGothic16",${FALL}`,
  zen: `"Zen Kaku Gothic New",${FALL}`, reg: `"Reggae One",${FALL}`
};

const VERT = ['居酒屋', 'ラーメン', 'カラオケ', '薬局', '質屋', '焼鳥', '寿司', '銭湯', '喫茶', '雀荘', '占い', '歯科', '電脳部品', '義体整備', '記憶買取', '酸素バー',
  '夢屋', '雨宿り', '二十四時', '空室有', '中華そば', '焼肉', 'うどん', 'おでん', '古本', '時計', '眼科', '合鍵', '花屋', '写真館', 'ゲーム', 'ビリヤード',
  '酒場', '深夜食堂', '夜光虫', '電気', '無線', '修理屋', '地下一階', '香水', '鍼灸', '傘', '天ぷら', '餃子', '立呑み', '旅館', '星空', '蛍',
  '黒猫', '月光', '龍宮', '金魚', '桜', '提灯', '人工知能', '夜行', '雷神', '朧', '機械', '純喫茶', '貸金庫', '酒', '麺', '湯'];
const HORI = ['ネオン横丁', '深夜食堂', '電気街口', '雨具専門店', '営業中', 'ホテル月光', 'ゲームセンター', '喫茶ポラリス', '中古部品', '記憶銀行', '極楽湯', 'カプセル宿',
  '夜鳴きそば', '回転寿司 渦', '無人交番', '義眼・義手', 'HOTARU', 'KAIRO', 'NOX', 'MIZU', 'OBORO', 'TANUKI', 'KUMO', 'SORAMIMI',
  '酒 ビール 酒', '大人気', '二十四時間', '焼肉 炎', '電脳カフェ', '薬 くすり', 'パチンコ', '質 高価買取', 'カラオケ館', 'AMEFURI', '本日雨', '古時計'];
const SHOP = ['コンビニ よる', 'らーめん 夜鳴き', 'パチンコ 銀河', '居酒屋 だるま', '休業', 'カラオケ 声', 'ゲーム 天国', '薬 くすり', '寿司 渦', '喫茶 ポラリス', 'コインランドリー', '電脳部品', '花 はな', '総合受付', '酒 さけ', '宿 カプセル'];
const EXTRA = '雨は止まない夜を走れ新発売傘電池記憶あなたのを買います水冷たい月面旅行今すぐ眠らない街全自動恋人喉が渇いた営業中満員注意高速出口停止一方通行駐車場案内東西南北番線急行';

export function fontText() {
  return [...new Set((VERT.join('') + HORI.join('') + SHOP.join('') + EXTRA + '夜行ー0123456789:%!?+-/KMHhkm').split(''))].join('').replace(/\s/g, '');
}

export async function loadFonts() {
  const text = fontText();
  const fam = ['Dela+Gothic+One', 'DotGothic16', 'Zen+Kaku+Gothic+New:wght@900', 'Reggae+One'].map(f => 'family=' + f).join('&');
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = `https://fonts.googleapis.com/css2?${fam}&text=${encodeURIComponent(text)}&display=block`;
  const ready = new Promise(res => { link.onload = res; link.onerror = res; });
  document.head.append(link);
  const limit = ms => new Promise(r => setTimeout(r, ms));
  await Promise.race([ready, limit(3500)]);
  if (!document.fonts) return;
  await Promise.race([
    Promise.all([FONT.dela, FONT.dot, '900 ' + FONT.zen, FONT.reg].map(f => {
      const [w, fam2] = f.startsWith('900') ? ['900 ', f.slice(4)] : ['', f];
      return document.fonts.load(`${w}40px ${fam2}`, text).catch(() => {});
    })), limit(4000)]);
}

// ---------------------------------------------------------------- rumore
export function noiseTexture(size = 256) {
  const R = rng(9);
  const lattice = n => { const a = new Float32Array(n * n); for (let i = 0; i < a.length; i++) a[i] = R(); return a; };
  const layer = (base, oct) => {
    const out = new Float32Array(size * size); let amp = 1, tot = 0;
    for (let o = 0; o < oct; o++) {
      const n = base << o, L = lattice(n);
      for (let y = 0; y < size; y++) {
        const fy = y / size * n, y0 = fy | 0, ty = fy - y0, sy = ty * ty * (3 - 2 * ty), y1 = (y0 + 1) % n;
        for (let x = 0; x < size; x++) {
          const fx = x / size * n, x0 = fx | 0, tx = fx - x0, sx = tx * tx * (3 - 2 * tx), x1 = (x0 + 1) % n;
          const a = L[y0 * n + x0], b = L[y0 * n + x1], c = L[y1 * n + x0], d = L[y1 * n + x1];
          out[y * size + x] += amp * (a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy);
        }
      }
      tot += amp; amp *= 0.55;
    }
    for (let i = 0; i < out.length; i++) out[i] /= tot;
    return out;
  };
  const g = layer(4, 6), b = layer(16, 4), a = layer(3, 3);
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    data[i * 4] = R() * 255; data[i * 4 + 1] = g[i] * 255; data[i * 4 + 2] = b[i] * 255; data[i * 4 + 3] = a[i] * 255;
  }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: true })]; }

// ---------------------------------------------------------------- facciate
// RGB = colore della parete, oppure filtro del vetro; A = 1 dove c'è vetro.
export const FACADE = [
  { cw: 3.0, fh: 3.8 }, { cw: 3.6, fh: 3.1 }, { cw: 3.4, fh: 3.2 }, { cw: 3.2, fh: 3.2 },
  { cw: 3.8, fh: 3.4 }, { cw: 3.2, fh: 3.9 }, { cw: 4.4, fh: 3.8 }, { cw: 3.6, fh: 3.0 }
];

export function facadeTexture() {
  const S = 512, C = 128, layers = FACADE.length, data = new Uint8Array(S * S * 4 * layers), R = rng(77);
  for (let L = 0; L < layers; L++) {
    const [c1, g] = canvas(S, S), [c2, m] = canvas(S, S);
    m.fillStyle = '#000'; m.fillRect(0, 0, S, S);
    const glass = (x, y, w, h, col = '#fff') => { g.fillStyle = col; g.fillRect(x, y, w, h); m.fillStyle = '#fff'; m.fillRect(x, y, w, h); };
    const solid = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); m.fillStyle = '#000'; m.fillRect(x, y, w, h); };
    const wall = ['#4a525c', '#8a857c', '#77756f', '#8d7d6c', '#6a6f75', '#3c444f', '#6d6a62', '#4a3222'][L];
    solid(0, 0, S, S, wall);
    if (L === 3) { // piastrelle
      for (let y = 0; y < S; y += 8) for (let x = 0; x < S; x += 16) {
        const v = R.range(-14, 14); g.fillStyle = `rgb(${141 + v},${125 + v},${108 + v})`; g.fillRect(x + ((y / 8) % 2 ? 8 : 0), y, 15, 7);
      }
    }
    if (L === 6) for (let x = 0; x < S; x += 8) { g.fillStyle = x % 16 ? '#5b5851' : '#7d7a70'; g.fillRect(x, 0, 5, S); }
    for (let cy = 0; cy < 4; cy++) for (let cx = 0; cx < 4; cx++) {
      const x = cx * C, y = cy * C;
      const curtain = (gx, gy, gw, gh) => {
        const k = R();
        if (k < 0.28) { // tenda a pannelli
          const side = R.range(0.2, 0.6) * gw; g.fillStyle = R.pick(['#c9b08a', '#a8b6bd', '#b78a7a', '#8f9d86']);
          for (let q = 0; q < side; q += 5) { g.globalAlpha = q % 10 ? 0.92 : 0.75; g.fillRect(gx + q, gy, 5, gh); } g.globalAlpha = 1;
        } else if (k < 0.5) { // veneziane
          const hh = R.range(0.25, 1) * gh; g.fillStyle = 'rgba(70,74,80,.72)'; for (let q = 0; q < hh; q += 5) g.fillRect(gx, gy + q, gw, 3);
        } else if (k < 0.58) { // sagoma di una persona
          const px = gx + R.range(0.3, 0.7) * gw; g.fillStyle = 'rgba(18,16,22,.93)';
          g.beginPath(); g.arc(px, gy + gh * 0.42, gh * 0.09, 0, 7); g.fill(); g.beginPath(); g.ellipse(px, gy + gh * 0.82, gh * 0.17, gh * 0.32, 0, 0, 7); g.fill();
        } else if (k < 0.68) { g.fillStyle = 'rgba(28,40,24,.9)'; for (let q = 0; q < 9; q++) { g.beginPath(); g.ellipse(gx + R() * gw * 0.5, gy + gh * R.range(0.6, 0.95), 7, 13, R() * 3, 0, 7); g.fill(); } }
      };
      if (L === 0) {
        glass(x + 3, y + 5, C - 6, 88); g.fillStyle = 'rgba(30,36,44,.95)'; g.fillRect(x + 62, y + 5, 4, 88);
        if (R.chance(0.6)) { g.fillStyle = 'rgba(24,26,34,.75)'; for (let q = 0; q < 4; q++) g.fillRect(x + 6 + R() * 100, y + 70 + R() * 10, 16, 23); }
        if (R.chance(0.3)) curtain(x + 3, y + 5, C - 6, 88);
        solid(x + 3, y + 97, C - 6, 28, '#39424d'); solid(x, y, 3, C, '#77828c'); solid(x, y + 93, C, 4, '#8b959e');
      } else if (L === 1) {
        solid(x, y, C, C, '#57534d'); solid(x, y, 7, C, '#9a948a'); solid(x, y, C, 8, '#aaa49a');
        glass(x + 16, y + 16, 96, 82); curtain(x + 16, y + 16, 96, 82); g.fillStyle = '#23262b'; g.fillRect(x + 62, y + 16, 4, 82);
        const bars = R.chance(0.5);
        if (bars) for (let q = 7; q < C; q += 7) solid(x + q, y + 66, 2, 56, '#b5b8b9'); else solid(x + 7, y + 74, C - 7, 48, R.pick(['#8c8880', '#6f8490', '#9a8f82']));
        solid(x + 7, y + 64, C - 7, 4, '#c3c4c2'); solid(x, y + 122, C, 6, '#6c675f');
        if (R.chance(0.45)) { solid(x + 82, y + 88, 34, 30, '#c0bfb8'); g.strokeStyle = '#6b6b66'; g.lineWidth = 2; g.beginPath(); g.arc(x + 95, y + 103, 10, 0, 7); g.stroke(); }
        if (R.chance(0.3)) { for (let q = 0; q < 4; q++) solid(x + 22 + q * 15, y + 44, 11, 26 + R() * 14, R.pick(['#d8d3c8', '#7a3a3a', '#3f5a78', '#c9b45a'])); }
      } else if (L === 2) {
        glass(x + 34, y + 30, 60, 54); curtain(x + 34, y + 30, 60, 54); solid(x + 30, y + 84, 68, 5, '#a09c94'); solid(x + 30, y + 26, 68, 4, '#4e4c48'); g.fillStyle = '#2a2b2e'; g.fillRect(x + 62, y + 30, 3, 54);
        g.fillStyle = 'rgba(20,20,22,.28)'; g.fillRect(x + 36 + R() * 40, y + 89, 6, 39); g.fillRect(x + 90, y + 89, 4, 30);
        if (cx % 2 === 0) { solid(x + 8, y, 7, C, '#8f8b83'); solid(x + 6, y + 40, 11, 4, '#55524c'); }
        if (R.chance(0.35)) { solid(x + 98, y + 60, 26, 26, '#bab8b0'); solid(x + 101, y + 64, 20, 18, '#55575a'); }
      } else if (L === 3) {
        glass(x + 20, y + 26, 88, 66); curtain(x + 20, y + 26, 88, 66); g.fillStyle = '#26282c'; g.fillRect(x + 62, y + 26, 4, 66); g.fillRect(x + 20, y + 44, 88, 2);
        solid(x + 16, y + 92, 96, 5, '#b7ab9b'); solid(x + 16, y + 21, 96, 5, '#5b5147');
        if (R.chance(0.4)) { solid(x + 74, y + 99, 32, 25, '#c4c1b8'); solid(x + 78, y + 103, 18, 17, '#4c4e50'); }
      } else if (L === 4) {
        glass(x, y + 14, C, 74); g.fillStyle = '#1f2226'; g.fillRect(x, y + 14, 4, 74); g.fillRect(x + 63, y + 14, 3, 74); curtain(x + 4, y + 14, 56, 74); if (R.chance(0.5)) curtain(x + 66, y + 14, 60, 74);
        if (R.chance(0.45)) { g.fillStyle = R.pick(['rgba(200,40,50,.95)', 'rgba(30,110,200,.95)', 'rgba(230,190,40,.95)', 'rgba(30,150,90,.95)']); g.fillRect(x + 6, y + 54, 118, 30); g.fillStyle = '#fff'; g.font = `900 24px ${FONT.zen}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(R.pick(['空室有', '三階', '歯科', '二階', '営業中', '占い', '眼科']), x + 65, y + 70); }
        solid(x, y + 88, C, 40, '#6e7378'); solid(x, y + 88, C, 4, '#969ba0'); solid(x, y + 124, C, 4, '#484c50');
      } else if (L === 5) {
        for (let q = 0; q < 3; q++) glass(x + 12 + q * 39, y + 4, 28, 104); solid(x, y + 108, C, 20, '#2f3640');
        for (let q = 0; q < 4; q++) solid(x + 2 + q * 39 - (q === 3 ? 2 : 0), y, 8, C, '#66707c');
        if (R.chance(0.5)) { g.fillStyle = 'rgba(20,24,30,.6)'; for (let q = 0; q < 3; q++) if (R.chance(0.5)) g.fillRect(x + 12 + q * 39, y + 60, 28, 48); }
      } else if (L === 6) {
        if (R.chance(0.5)) { glass(x + 26, y + 20, 76, 34); for (let q = 0; q < 4; q++) { g.fillStyle = '#2b2c2e'; g.fillRect(x + 26 + q * 25, y + 20, 3, 34); } }
        else { solid(x + 34, y + 24, 60, 40, '#3e3f40'); for (let q = 0; q < 6; q++) solid(x + 36, y + 27 + q * 6, 56, 3, '#81807a'); }
        solid(x, y + 100, C, 8, '#8c8878'); solid(x, y + 112, C, 4, '#4c4a45'); g.fillStyle = 'rgba(110,58,28,.35)'; g.fillRect(x + R() * 100, y + 60, 14, 60);
      }
    }
    if (L === 7) for (let cy = 0; cy < 4; cy++) for (let cx = 0; cx < 4; cx++) { // legno, graticci e carta di riso
      const x = cx * C, y = cy * C; for (let q = 0; q < C; q += 11) { g.fillStyle = q % 22 ? '#4d3524' : '#3d2a1c'; g.fillRect(x, y + q, C, 10); } glass(x + 12, y + 18, 104, 82, R.pick(['#fff3d6', '#ffe9c2', '#fff8e6']));
      if (R.chance(0.3)) { g.fillStyle = 'rgba(40,24,16,.8)'; const px = x + R.range(36, 92); g.beginPath(); g.arc(px, y + 58, 9, 0, 7); g.fill(); g.beginPath(); g.ellipse(px, y + 92, 17, 26, 0, 0, 7); g.fill(); solid(x + 12, y + 100, 104, 6, '#2c1d13'); }
      g.fillStyle = '#2c1d13'; const lat = R.chance(0.5); for (let q = 0; q <= 104; q += lat ? 8 : 26) g.fillRect(x + 11 + q, y + 18, lat ? 3 : 4, 82); for (let q = 0; q <= 82; q += lat ? 41 : 20) g.fillRect(x + 12, y + 17 + q, 104, 3); solid(x, y, 7, C, '#2c1d13'); solid(x, y + 104, C, 8, '#33221a'); solid(x, y, C, 7, '#2c1d13');
    }
    // colature e sporco
    g.globalCompositeOperation = 'multiply';
    for (let k = 0; k < 46; k++) { const x = R() * S, w = R.range(3, 18), y = R() * S, h = R.range(40, 220); const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, 'rgba(60,58,54,.5)'); gr.addColorStop(1, 'rgba(60,58,54,0)'); g.fillStyle = gr; g.fillRect(x, y, w, h); }
    const a = g.getImageData(0, 0, S, S).data, b = m.getImageData(0, 0, S, S).data;
    const off = L * S * S * 4;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { // capovolge: v cresce verso l'alto
      const s = (y * S + x) * 4, d = off + ((S - 1 - y) * S + x) * 4;
      data[d] = a[s]; data[d + 1] = a[s + 1]; data[d + 2] = a[s + 2]; data[d + 3] = b[s];
    }
  }
  return arrayTex(data, 512, 512, layers, true);
}

function arrayTex(data, w, h, n, repeat) {
  const t = new THREE.DataArrayTexture(data, w, h, n);
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = THREE.NoColorSpace;
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}

// ---------------------------------------------------------------- insegne
const css = h => '#' + h.toString(16).padStart(6, '0');
const INK = [0xff2d6f, 0x19dfff, 0xffe04a, 0x35ff9e, 0xff6a1f, 0xb35cff, 0xffffff, 0xff3030, 0x4f8bff, 0xff7ad0];
const BOX = [['#d3122e', '#fff'], ['#0a3fb8', '#fff'], ['#ffd21a', '#c2121f'], ['#f4f1e6', '#c2121f'], ['#0d7d4d', '#fff'], ['#f4f1e6', '#12327a'], ['#e24a0c', '#fff6d8'], ['#1a1a22', '#ffd66b'], ['#7a1b8f', '#ffe1ff'], ['#f7d9e4', '#c01060'], ['#0c97a8', '#fff']];

function glyphs(g, txt, x, y, w, h, vertical, font, paint) {
  const ch = [...txt];
  g.textAlign = 'center'; g.textBaseline = 'middle';
  if (vertical) {
    const s = Math.min(w, h / ch.length * 1.02); g.font = `${font.startsWith('"Zen') ? '900 ' : ''}${s * 0.96}px ${font}`;
    const step = Math.min(h / ch.length, s * 1.25), top = y + (h - step * ch.length) / 2;
    ch.forEach((c, i) => {
      g.save(); g.translate(x + w / 2, top + step * (i + 0.5));
      if (c === 'ー') { g.rotate(Math.PI / 2); g.scale(1, -1); }
      paint(c); g.restore();
    });
  } else {
    let s = h; g.font = `${font.startsWith('"Zen') ? '900 ' : ''}${s}px ${font}`;
    const mw = g.measureText(txt).width; if (mw > w) s *= w / mw;
    g.font = `${font.startsWith('"Zen') ? '900 ' : ''}${s}px ${font}`;
    g.save(); g.translate(x + w / 2, y + h / 2); paint(txt); g.restore();
  }
}

function tube(g, col, lw, path) { // tubo al neon: alone, colore, anima chiara
  g.lineJoin = g.lineCap = 'round';
  g.save(); g.shadowColor = col; g.shadowBlur = 16; g.strokeStyle = col; g.lineWidth = lw; path(); g.restore();
  g.strokeStyle = 'rgba(255,255,255,.82)'; g.lineWidth = lw * 0.36; path();
}

function sign(g, R, x, y, w, h, txt, vertical) {
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  const style = R();
  if (style < 0.42) { // cassone luminoso
    const [bg, fg] = R.pick(BOX);
    const gr = vertical ? g.createLinearGradient(x, 0, x + w, 0) : g.createLinearGradient(0, y, 0, y + h);
    g.fillStyle = bg; g.fillRect(x, y, w, h); gr.addColorStop(0, 'rgba(0,0,0,.28)'); gr.addColorStop(0.5, 'rgba(255,255,255,.12)'); gr.addColorStop(1, 'rgba(0,0,0,.28)'); g.fillStyle = gr; g.fillRect(x, y, w, h);
    g.strokeStyle = fg; g.lineWidth = 4; if (R.chance(0.5)) g.strokeRect(x + 8, y + 8, w - 16, h - 16);
    const extra = vertical && R.chance(0.5);
    if (extra) { g.fillStyle = fg; g.fillRect(x + 8, y + h - 74, w - 16, 62); g.fillStyle = bg; g.font = `900 40px ${FONT.zen}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(R.pick(['3F', 'B1', '24h', '5F', '2F', '電話', '7F']), x + w / 2, y + h - 42); }
    glyphs(g, txt, x + 16, y + 18, w - 32, h - 36 - (extra ? 64 : 0), vertical, R.pick([FONT.dela, FONT.zen, FONT.reg]), t => { g.fillStyle = fg; g.fillText(t, 0, 0); });
  } else if (style < 0.8) { // neon su pannello scuro
    g.fillStyle = R.pick(['#0b0a12', '#12090d', '#07100f']); g.fillRect(x, y, w, h);
    const c = css(R.pick(INK)), c2 = css(R.pick(INK));
    if (R.chance(0.75)) tube(g, c2, 6, () => { g.beginPath(); g.roundRect(x + 11, y + 11, w - 22, h - 22, 14); g.stroke(); });
    glyphs(g, txt, x + 24, y + 26, w - 48, h - 52, vertical, R.pick([FONT.dela, FONT.reg, FONT.zen]), t => {
      g.save(); g.shadowColor = c; g.shadowBlur = 18; g.lineWidth = 9; g.lineJoin = 'round'; g.strokeStyle = c; g.strokeText(t, 0, 0); g.restore();
      g.fillStyle = '#0b0a12'; g.fillText(t, 0, 0); g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,.85)'; g.strokeText(t, 0, 0);
      if (R.chance(0.5)) { g.fillStyle = c; g.globalAlpha = 0.75; g.fillText(t, 0, 0); g.globalAlpha = 1; }
    });
  } else { // matrice led
    g.fillStyle = '#050507'; g.fillRect(x, y, w, h);
    const c = R.pick(['#ff3a24', '#ffb01f', '#36ff7a', '#39d7ff', '#ff4fc0']);
    glyphs(g, txt, x + 12, y + 14, w - 24, h - 28, vertical, FONT.dot, t => { g.fillStyle = c; g.fillText(t, 0, 0); });
    g.fillStyle = 'rgba(0,0,0,.55)'; for (let q = 0; q < Math.max(w, h); q += 5) { if (q < w) g.fillRect(x + q, y, 1.6, h); if (q < h) g.fillRect(x, y + q, w, 1.6); }
  }
  g.restore();
}

const ICONS = [
  (g, t) => { t('#ffb01f', () => { g.beginPath(); g.roundRect(72, 84, 84, 108, 8); g.moveTo(156, 104); g.quadraticCurveTo(204, 104, 204, 138); g.quadraticCurveTo(204, 170, 156, 168); g.stroke(); }); t('#ffffff', () => { g.beginPath(); g.moveTo(66, 84); g.bezierCurveTo(60, 48, 96, 48, 102, 62); g.bezierCurveTo(112, 40, 146, 44, 144, 64); g.bezierCurveTo(168, 56, 172, 84, 156, 86); g.stroke(); }); },
  (g, t) => { t('#ff4f3a', () => { g.beginPath(); g.moveTo(44, 128); g.lineTo(212, 128); g.quadraticCurveTo(206, 200, 128, 204); g.quadraticCurveTo(50, 200, 44, 128); g.stroke(); }); t('#ffe04a', () => { for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(96 + k * 28, 112); g.bezierCurveTo(82 + k * 28, 92, 112 + k * 28, 80, 98 + k * 28, 56); g.stroke(); } }); },
  (g, t) => t('#ff2d8f', () => { g.beginPath(); g.moveTo(128, 200); g.bezierCurveTo(30, 134, 56, 58, 104, 62); g.quadraticCurveTo(124, 66, 128, 92); g.quadraticCurveTo(132, 66, 152, 62); g.bezierCurveTo(200, 58, 226, 134, 128, 200); g.stroke(); }),
  (g, t) => { t('#19dfff', () => { g.beginPath(); g.moveTo(40, 132); g.quadraticCurveTo(116, 70, 176, 130); g.lineTo(214, 96); g.lineTo(206, 134); g.lineTo(214, 170); g.lineTo(176, 134); g.quadraticCurveTo(116, 190, 40, 132); g.stroke(); }); t('#ffffff', () => { g.beginPath(); g.arc(78, 124, 7, 0, 7); g.stroke(); }); },
  (g, t) => { t('#b35cff', () => { g.beginPath(); g.arc(128, 128, 82, 0.6, 5.2); g.stroke(); }); t('#ffe04a', () => { g.beginPath(); g.arc(158, 112, 58, 1.2, 4.7); g.stroke(); }); },
  (g, t) => { t('#35ff9e', () => { g.beginPath(); g.moveTo(34, 128); g.quadraticCurveTo(128, 40, 222, 128); g.quadraticCurveTo(128, 216, 34, 128); g.stroke(); }); t('#ff2d6f', () => { g.beginPath(); g.arc(128, 128, 32, 0, 7); g.moveTo(140, 128); g.arc(128, 128, 12, 0, 7); g.stroke(); }); },
  (g, t) => { t('#19dfff', () => { g.beginPath(); g.moveTo(36, 134); g.quadraticCurveTo(46, 52, 128, 48); g.quadraticCurveTo(210, 52, 220, 134); g.quadraticCurveTo(196, 114, 174, 134); g.quadraticCurveTo(150, 114, 128, 134); g.quadraticCurveTo(106, 114, 82, 134); g.quadraticCurveTo(60, 114, 36, 134); g.stroke(); }); t('#ff7ad0', () => { g.beginPath(); g.moveTo(128, 134); g.lineTo(128, 190); g.quadraticCurveTo(128, 212, 108, 206); g.stroke(); }); },
  (g, t) => { t('#ff9a2e', () => { g.beginPath(); g.moveTo(60, 196); g.lineTo(60, 70); g.lineTo(96, 100); g.lineTo(160, 100); g.lineTo(196, 70); g.lineTo(196, 196); g.quadraticCurveTo(128, 222, 60, 196); g.stroke(); }); t('#ffffff', () => { g.beginPath(); g.arc(100, 142, 9, 0, 7); g.moveTo(166, 142); g.arc(157, 142, 9, 0, 7); g.moveTo(116, 172); g.quadraticCurveTo(128, 184, 140, 172); g.stroke(); }); },
  (g, t) => { t('#ffffff', () => { g.beginPath(); g.roundRect(70, 44, 116, 164, 12); g.stroke(); }); t('#ff3030', () => { g.beginPath(); g.arc(128, 94, 20, 0, 7); g.stroke(); }); t('#35ff9e', () => { g.beginPath(); g.arc(128, 158, 20, 0, 7); g.stroke(); }); },
  (g, t) => { t('#35ff9e', () => { g.beginPath(); g.moveTo(104, 44); g.lineTo(152, 44); g.lineTo(152, 104); g.lineTo(212, 104); g.lineTo(212, 152); g.lineTo(152, 152); g.lineTo(152, 212); g.lineTo(104, 212); g.lineTo(104, 152); g.lineTo(44, 152); g.lineTo(44, 104); g.lineTo(104, 104); g.closePath(); g.stroke(); }); },
  (g, t) => { t('#ffe04a', () => { g.beginPath(); g.moveTo(148, 34); g.lineTo(74, 142); g.lineTo(122, 142); g.lineTo(104, 222); g.lineTo(186, 108); g.lineTo(136, 108); g.closePath(); g.stroke(); }); },
  (g, t) => { t('#ff5fa8', () => { for (let k = 0; k < 5; k++) { const a = -Math.PI / 2 + k * Math.PI * 0.4; g.beginPath(); g.ellipse(128 + Math.cos(a) * 46, 128 + Math.sin(a) * 46, 40, 25, a, 0, 7); g.stroke(); } }); t('#ffe04a', () => { g.beginPath(); g.arc(128, 128, 9, 0, 7); g.stroke(); }); }
];

function shop(g, R, x, y, k) { // vetrina 512x256, 2 moduli da 256
  const W = 512, H = 256, name = SHOP[k];
  g.save(); g.beginPath(); g.rect(x, y, W, H); g.clip(); g.translate(x, y);
  const [bg, fg] = BOX[(k * 3) % BOX.length];
  const inside = (a, b) => { const gr = g.createLinearGradient(0, 60, 0, H); gr.addColorStop(0, a); gr.addColorStop(1, b); g.fillStyle = gr; g.fillRect(0, 56, W, H - 56); };
  const shelves = (y0, cols, y1 = 226) => { for (let s = y0; s < y1; s += 26) { g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(10, s + 20, W - 20, 4); for (let q = 14; q < W - 20; q += R.range(8, 15)) { g.fillStyle = R.pick(cols); g.fillRect(q, s + R.range(2, 9), R.range(5, 10), 14); } } };
  const frame = n => { g.fillStyle = '#16181c'; for (let q = 0; q <= n; q++) g.fillRect(q * W / n - 3, 56, 6, H); g.fillRect(0, H - 14, W, 14); g.fillRect(0, 52, W, 6); };
  const noren = (col, tx, n) => { for (let q = 0; q < n; q++) { g.fillStyle = col; g.fillRect(150 + q * 54, 62, 50, 74); g.fillStyle = '#fff'; g.font = `38px ${FONT.dela}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(tx[q % tx.length], 175 + q * 54, 100); } };
  const folk = n => { g.fillStyle = 'rgba(14,10,16,.92)'; for (let q = 0; q < n; q++) { const px = R.range(40, W - 40), s = R.range(0.9, 1.1); g.beginPath(); g.arc(px, 142, 11 * s, 0, 7); g.fill(); g.beginPath(); g.roundRect(px - 17 * s, 156, 34 * s, 90, 13); g.fill(); } };
  switch (k) {
    case 0: inside('#f4fbff', '#cfe4ea'); shelves(86, ['#e03a3a', '#f2b632', '#3a77d8', '#37a35c', '#fff', '#8b4fc0']); folk(2); frame(4); break;
    case 1: inside('#ffd79a', '#a9541b'); folk(4); g.fillStyle = '#5a2b12'; g.fillRect(0, 196, W, 60); noren('#b5121f', 'らーめん', 4); break;
    case 2: inside('#ff3f9e', '#3a0c6a'); for (let q = 0; q < 14; q++) { g.fillStyle = R.pick(['#ffe04a', '#19dfff', '#ff2d6f', '#35ff9e', '#fff']); g.fillRect(12 + q * 36, 92, 28, 92); g.fillStyle = '#16111f'; g.beginPath(); g.arc(26 + q * 36, 128, 11, 0, 7); g.fill(); } folk(5); frame(4); break;
    case 3: inside('#ffb866', '#6a2b10'); g.fillStyle = '#3b1c0d'; for (let q = 0; q < W; q += 22) g.fillRect(q, 56, 5, 200); folk(3); noren('#1b2f63', '酒処だるま', 5); break;
    case 13: { // atrio di una torre
      inside('#e9f3ff', '#8fa8c0'); g.fillStyle = '#d9c4a4'; g.fillRect(0, 56, W, 96); for (let q = 0; q < W; q += 32) { g.fillStyle = q % 64 ? 'rgba(90,60,30,.22)' : 'rgba(255,255,255,.18)'; g.fillRect(q, 56, 30, 96); }
      const fl = g.createLinearGradient(0, 152, 0, H); fl.addColorStop(0, '#f2f0ea'); fl.addColorStop(1, '#5d6670'); g.fillStyle = fl; g.fillRect(0, 152, W, 104);
      for (let q = 0; q < 3; q++) { g.fillStyle = '#8f9aa6'; g.fillRect(40 + q * 62, 84, 44, 70); g.fillStyle = '#5c6772'; g.fillRect(61 + q * 62, 84, 2, 70); g.fillStyle = '#ff6a3a'; g.fillRect(56 + q * 62, 74, 12, 5); }
      g.fillStyle = '#3b2c22'; g.fillRect(300, 128, 150, 42); g.fillStyle = '#fff3d8'; g.fillRect(300, 126, 150, 5); for (let q = 0; q < 6; q++) { g.fillStyle = '#fffbe8'; g.fillRect(24 + q * 84, 58, 52, 7); } g.fillStyle = '#1d3a26'; for (const px of [264, 478]) for (let q = 0; q < 14; q++) { g.beginPath(); g.ellipse(px + R.range(-16, 16), R.range(96, 166), 6, 17, R() * 3, 0, 7); g.fill(); } folk(3); frame(5); break; }
    case 4: g.fillStyle = k === 4 ? '#7d828a' : '#5e7a6a'; g.fillRect(0, 56, W, 200); for (let q = 56; q < H; q += 9) { g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, q, W, 3); } g.lineWidth = 9; g.lineJoin = 'round'; g.strokeStyle = R.pick(['#ff2d8f', '#19dfff']); g.font = `96px ${FONT.reg}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.strokeText('雨', 150, 160); g.fillStyle = '#ffe04a'; g.fillText('夜行', 330, 168); g.strokeStyle = '#111'; g.lineWidth = 3; g.strokeText('夜行', 330, 168); break;
    case 5: inside('#6a2cff', '#150a3a'); for (let q = 0; q < 26; q++) { g.fillStyle = `hsla(${R.range(260, 340)},100%,70%,.85)`; g.beginPath(); g.arc(R() * W, R.range(70, 200), R.range(3, 12), 0, 7); g.fill(); } folk(3); frame(3); break;
    case 6: inside('#19244f', '#0a0d24'); for (let q = 0; q < 7; q++) { g.fillStyle = '#0a0a12'; g.fillRect(16 + q * 71, 92, 56, 140); g.fillStyle = R.pick(['#19dfff', '#ff2d6f', '#35ff9e', '#ffe04a']); g.fillRect(22 + q * 71, 104, 44, 42); g.fillStyle = '#fff'; g.fillRect(26 + q * 71, 98, 36, 4); } folk(3); frame(4); break;
    case 7: inside('#eafff2', '#a9e4c4'); shelves(80, ['#fff', '#37a35c', '#f25b7a', '#5fc3e8', '#ffd84a']); frame(4); break;
    case 8: inside('#fff0d2', '#b98a55'); g.fillStyle = '#6a4322'; g.fillRect(0, 180, W, 76); for (let q = 0; q < 12; q++) { g.fillStyle = '#fff'; g.fillRect(16 + q * 42, 168, 26, 10); g.fillStyle = R.pick(['#ff6a4a', '#ff9a6a', '#c92a3a', '#ffcf5a']); g.fillRect(16 + q * 42, 160, 26, 9); } folk(3); noren('#12327a', '寿司渦', 3); break;
    case 9: inside('#ffcf8a', '#7a4320'); for (let q = 0; q < 5; q++) { g.fillStyle = '#fff2c8'; g.beginPath(); g.arc(50 + q * 104, 92, 15, 0, 7); g.fill(); } folk(4); frame(5); break;
    case 10: inside('#e7f7ff', '#9ccbe0'); for (let r = 0; r < 2; r++) for (let q = 0; q < 8; q++) { g.fillStyle = '#f7fafc'; g.fillRect(12 + q * 62, 84 + r * 74, 54, 66); g.fillStyle = '#27506a'; g.beginPath(); g.arc(39 + q * 62, 120 + r * 74, 19, 0, 7); g.fill(); g.strokeStyle = '#8aa7b5'; g.lineWidth = 4; g.stroke(); } folk(1); frame(4); break;
    case 11: inside('#bfe9ff', '#2a5470'); shelves(74, ['#1c2a36', '#2f7dd0', '#38ffb0', '#ff5a2a', '#dfe7ea', '#1b1f26']); folk(2); frame(4); break;
    case 12: inside('#ffe9f2', '#7aa77a'); for (let q = 0; q < 120; q++) { g.fillStyle = R.pick(['#ff5fa8', '#ff3a4a', '#ffd84a', '#fff', '#b35cff', '#3f8a4a', '#2f6d3a']); g.beginPath(); g.arc(R() * W, R.range(130, 240), R.range(5, 12), 0, 7); g.fill(); } folk(1); frame(3); break;
    case 14: inside('#ffdf9e', '#8a4a1a'); shelves(80, ['#1f5a36', '#6a3a16', '#e9e4d4', '#c2121f', '#20306a']); frame(4); break;
    default: inside('#ffe6c8', '#5a4a5a'); for (let r = 0; r < 3; r++) for (let q = 0; q < 8; q++) { g.fillStyle = '#171a22'; g.beginPath(); g.roundRect(10 + q * 63, 72 + r * 56, 54, 46, 12); g.fill(); g.fillStyle = R.chance(0.5) ? '#ffc878' : '#3b6f9a'; g.beginPath(); g.roundRect(15 + q * 63, 77 + r * 56, 44, 36, 9); g.fill(); }
  }
  // fascia con il nome
  g.fillStyle = k === 4 || k === 13 ? '#3a3d42' : bg; g.fillRect(0, 0, W, 54); g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(0, 0, W, 5);
  if (k === 0) { g.fillStyle = '#18a558'; g.fillRect(0, 38, W, 8); g.fillStyle = '#ff7a1f'; g.fillRect(0, 46, W, 8); }
  g.fillStyle = k === 4 ? '#8d9299' : fg; g.font = `40px ${FONT.dela}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(name, W / 2, 28, W - 30);
  g.restore();
}

function screen(g, R, x, y, w, h, k) { // manifesti luminosi per maxischermi
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y);
  const bg = (a, b) => { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, a); q.addColorStop(1, b); g.fillStyle = q; g.fillRect(0, 0, w, h); };
  const say = (t, px, py, s, c, f = FONT.dela, a = 'center') => { g.font = `${s}px ${f}`; g.textAlign = a; g.textBaseline = 'middle'; g.fillStyle = c; g.fillText(t, px, py); };
  switch (k) {
    case 0: bg('#ff2d6f', '#5a0a7a'); g.fillStyle = '#ffe04a'; g.beginPath(); g.arc(w * 0.72, h * 0.5, h * 0.36, 0, 7); g.fill(); g.fillStyle = '#5a0a7a'; for (let q = 0; q < 6; q++) g.fillRect(w * 0.5, h * (0.55 + q * 0.06), w * 0.5, 3 + q * 1.4); say('雨は', w * 0.24, h * 0.3, 76, '#fff'); say('止まない', w * 0.3, h * 0.66, 62, '#fff'); break;
    case 1: bg('#062a4a', '#0fb5c9'); g.fillStyle = '#eafcff'; for (let q = 0; q < 26; q++) { g.globalAlpha = R.range(0.2, 0.9); g.beginPath(); g.arc(R() * w, R() * h, R.range(3, 17), 0, 7); g.fill(); } g.globalAlpha = 1; g.fillStyle = '#c8f6ff'; g.beginPath(); g.roundRect(w * 0.7, h * 0.14, w * 0.17, h * 0.76, 14); g.fill(); g.fillStyle = '#0a5fa8'; g.fillRect(w * 0.7, h * 0.36, w * 0.17, h * 0.3); say('MIZU', w * 0.785, h * 0.5, 28, '#fff'); say('喉が渇いた?', w * 0.35, h * 0.5, 50, '#fff'); break;
    case 2: bg('#0a0614', '#2a0d3e'); for (let q = 0; q < 40; q++) { const v = Math.abs(Math.sin(q * 0.7) * Math.cos(q * 0.23)) * h * 0.7 + 12; g.fillStyle = `hsl(${180 + q * 4},100%,60%)`; g.fillRect(q * w / 40 + 2, h - v, w / 40 - 4, v); } say('夜を走れ', w / 2, h * 0.3, 74, '#fff'); break;
    case 3: bg('#10131c', '#10131c'); g.fillStyle = '#ff5a1f'; g.fillRect(0, 0, w * 0.4, h); say('義体', w * 0.2, h * 0.36, 76, '#10131c'); say('整備', w * 0.2, h * 0.68, 76, '#10131c'); say('新発売', w * 0.7, h * 0.32, 54, '#fff'); say('全自動', w * 0.7, h * 0.66, 66, '#ffe04a'); break;
    case 4: { // volto stilizzato
      bg('#1a0b2e', '#c21a6a'); g.fillStyle = '#f7d8cf'; g.beginPath(); g.ellipse(w * 0.5, h * 0.42, w * 0.31, h * 0.235, 0, 0, 7); g.fill(); g.fillRect(w * 0.41, h * 0.6, w * 0.18, h * 0.16);
      g.fillStyle = '#120818'; g.beginPath(); g.moveTo(w * 0.16, h * 0.62); g.quadraticCurveTo(w * 0.06, h * 0.12, w * 0.5, h * 0.13); g.quadraticCurveTo(w * 0.94, h * 0.12, w * 0.84, h * 0.62); g.lineTo(w * 0.76, h * 0.62); g.quadraticCurveTo(w * 0.82, h * 0.34, w * 0.68, h * 0.31); g.lineTo(w * 0.24, h * 0.33); g.quadraticCurveTo(w * 0.2, h * 0.4, w * 0.24, h * 0.62); g.fill();
      g.strokeStyle = '#19dfff'; g.lineWidth = 9; g.lineCap = 'round'; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(w * (0.5 + s * 0.08), h * 0.425); g.quadraticCurveTo(w * (0.5 + s * 0.15), h * 0.455, w * (0.5 + s * 0.235), h * 0.41); g.stroke(); } g.fillStyle = '#ff2d4f'; g.beginPath(); g.ellipse(w * 0.5, h * 0.545, w * 0.06, h * 0.016, 0, 0, 7); g.fill();
      g.fillStyle = '#2b0d3a'; g.beginPath(); g.moveTo(0, h); g.quadraticCurveTo(w * 0.16, h * 0.7, w * 0.5, h * 0.76); g.quadraticCurveTo(w * 0.84, h * 0.7, w, h); g.fill(); say('眠らない街', w / 2, h * 0.9, 46, '#fff'); break;
    }
    case 5: bg('#ffcf3a', '#ff7a1f'); g.fillStyle = '#c2121f'; g.beginPath(); g.moveTo(w * 0.1, h * 0.5); g.lineTo(w * 0.9, h * 0.5); g.quadraticCurveTo(w * 0.86, h * 0.72, w * 0.5, h * 0.73); g.quadraticCurveTo(w * 0.14, h * 0.72, w * 0.1, h * 0.5); g.fill(); g.strokeStyle = '#fff3cf'; g.lineWidth = 8; for (let q = 0; q < 7; q++) { g.beginPath(); g.moveTo(w * (0.2 + q * 0.1), h * 0.5); g.bezierCurveTo(w * (0.15 + q * 0.1), h * 0.46, w * (0.3 + q * 0.09), h * 0.45, w * (0.24 + q * 0.09), h * 0.41); g.stroke(); } say('深夜', w / 2, h * 0.2, 104, '#c2121f'); say('らーめん', w / 2, h * 0.87, 62, '#fff'); break;
    case 6: { bg('#04141a', '#0a4a4a'); g.fillStyle = '#ff5a3a'; const koi = (kx, ky, s, a, c) => { g.save(); g.translate(kx, ky); g.rotate(a); g.scale(s, s); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, -80); g.bezierCurveTo(38, -60, 30, 30, 6, 74); g.lineTo(26, 112); g.lineTo(0, 98); g.lineTo(-26, 112); g.lineTo(-6, 74); g.bezierCurveTo(-30, 30, -38, -60, 0, -80); g.fill(); g.fillStyle = c; g.beginPath(); g.ellipse(4, -40, 18, 24, 0.3, 0, 7); g.ellipse(-6, 24, 14, 20, -0.3, 0, 7); g.fill(); g.restore(); }; koi(w * 0.35, h * 0.34, 1.25, 0.5, '#ff4a2a'); koi(w * 0.68, h * 0.62, 1.05, -2.4, '#ff9a2a'); g.strokeStyle = 'rgba(140,255,240,.4)'; g.lineWidth = 3; for (let q = 1; q < 6; q++) { g.beginPath(); g.arc(w * 0.5, h * 0.5, q * 50, 0, 7); g.stroke(); } say('金魚', w * 0.8, h * 0.12, 56, '#fff'); break; }
    case 7: bg('#070b2a', '#2a3aa8'); g.fillStyle = '#e8ecff'; g.beginPath(); g.arc(w * 0.5, h * 0.36, w * 0.33, 0, 7); g.fill(); g.fillStyle = 'rgba(120,130,190,.5)'; for (const [a, b, r] of [[0.42, 0.3, 26], [0.6, 0.4, 36], [0.5, 0.47, 17], [0.63, 0.28, 13]]) { g.beginPath(); g.arc(w * a, h * b, r, 0, 7); g.fill(); } say('月面旅行', w / 2, h * 0.7, 62, '#fff'); say('今すぐ', w / 2, h * 0.84, 46, '#ffe04a'); break;
    case 8: bg('#0a0a0f', '#0a0a0f'); g.strokeStyle = '#ff2d2d'; g.lineWidth = 12; g.beginPath(); g.moveTo(w * 0.08, h * 0.4); g.quadraticCurveTo(w * 0.5, h * 0.2, w * 0.92, h * 0.4); g.quadraticCurveTo(w * 0.5, h * 0.58, w * 0.08, h * 0.4); g.stroke(); g.fillStyle = '#ff2d2d'; g.beginPath(); g.arc(w / 2, h * 0.395, w * 0.13, 0, 7); g.fill(); g.fillStyle = '#0a0a0f'; g.beginPath(); g.arc(w / 2, h * 0.395, w * 0.055, 0, 7); g.fill(); say('記憶を', w / 2, h * 0.7, 68, '#fff'); say('買います', w / 2, h * 0.84, 60, '#ff2d2d'); break;
    default: bg('#f7f2e6', '#ffd0dd'); g.fillStyle = '#ff5f9a'; for (let q = 0; q < 34; q++) { const px = R() * w, py = R() * h; for (let p = 0; p < 5; p++) { g.beginPath(); g.ellipse(px + Math.cos(p * 1.257) * 9, py + Math.sin(p * 1.257) * 9, 9, 6, p * 1.257, 0, 7); g.fill(); } } say('傘', w / 2, h * 0.42, 190, '#20306a'); say('雨具専門店', w / 2, h * 0.8, 42, '#20306a');
  }
  g.restore();
}

// Atlante: 3 strati da 2048. Restituisce texture e regioni con colore medio emesso.
export function signAtlas(k = 1) {
  const S = 2048 * k, R = rng(4242), data = new Uint8Array(S * S * 4 * 3);
  const reg = { vert: [], hori: [], icon: [], shop: [], wide: [], tall: [] };
  const flush = (g, L, list) => {
    const px = g.getImageData(0, 0, S, S).data, off = L * S * S * 4;
    for (let y = 0; y < S; y++) data.set(px.subarray(y * S * 4, (y + 1) * S * 4), off + (S - 1 - y) * S * 4);
    for (const r of list) {
      let a = 0, b = 0, c = 0, n = 0; const st = 6;
      for (let y = r.y + 3; y < r.y + r.h; y += st) for (let x = r.x + 3; x < r.x + r.w; x += st) { const q = ((y * k | 0) * S + (x * k | 0)) * 4; a += (px[q] / 255) ** 2.2; b += (px[q + 1] / 255) ** 2.2; c += (px[q + 2] / 255) ** 2.2; n++; }
      r.avg = [a / n, b / n, c / n]; r.layer = L;
      const e = 1.5; r.uv = [(r.x + e) / 2048, 1 - (r.y + r.h - e) / 2048, (r.w - 2 * e) / 2048, (r.h - 2 * e) / 2048];
    }
  };
  const mk = () => { const [c, g] = canvas(S, S); g.scale(k, k); return g; };
  { const g = mk(), list = []; VERT.slice(0, 64).forEach((t, i) => { const r = { x: (i % 16) * 128, y: (i >> 4) * 512, w: 128, h: 512 }; sign(g, R, r.x, r.y, r.w, r.h, t, true); reg.vert.push(r); list.push(r); }); flush(g, 0, list); }
  { const g = mk(), list = [];
    HORI.forEach((t, i) => { const r = { x: (i % 4) * 512, y: (i >> 2) * 128, w: 512, h: 128 }; sign(g, R, r.x, r.y, r.w, r.h, t, false); reg.hori.push(r); list.push(r); });
    for (let i = 0; i < 24; i++) { const r = { x: (i % 8) * 256, y: 1152 + (i >> 3) * 256, w: 256, h: 256 }; g.save(); g.beginPath(); g.rect(r.x, r.y, 256, 256); g.clip(); g.translate(r.x, r.y); g.clearRect(0, 0, 256, 256); g.fillStyle = i < 12 ? '#0b0a12' : ['#2a0713', '#071f2a', '#1d1404', '#160a2a'][i % 4]; g.beginPath(); if (i < 12) g.arc(128, 128, 124, 0, 7); else g.roundRect(6, 6, 244, 244, 22); g.fill();
      if (i >= 12) tube(g, css(INK[i % 6]), 6, () => { g.beginPath(); g.roundRect(16, 16, 224, 224, 16); g.stroke(); });
      ICONS[i % 12](g, (c, p) => tube(g, c, 11, p)); g.restore(); reg.icon.push(r); list.push(r); }
    flush(g, 1, list); }
  { const g = mk(), list = [];
    for (let i = 0; i < 16; i++) { const r = { x: (i % 4) * 512, y: (i >> 2) * 256, w: 512, h: 256 }; shop(g, R, r.x, r.y, i); reg.shop.push(r); list.push(r); }
    for (let i = 0; i < 4; i++) { const r = { x: i * 512, y: 1024, w: 512, h: 288 }; screen(g, R, r.x, r.y, r.w, r.h, i); reg.wide.push(r); list.push(r); }
    for (let i = 0; i < 6; i++) { const r = { x: i * 320, y: 1312, w: 320, h: 512 }; screen(g, R, r.x, r.y, r.w, r.h, i + 4); reg.tall.push(r); list.push(r); }
    flush(g, 2, list); }
  return { tex: arrayTex(data, S, S, 3, false), reg };
}

// Etichetta per la targa e per i cartelli disegnati al volo
export function plateTexture(text) {
  const [c, g] = canvas(256, 80); g.fillStyle = '#e9ecdf'; g.fillRect(0, 0, 256, 80); g.strokeStyle = '#1c5a3a'; g.lineWidth = 5; g.strokeRect(5, 5, 246, 70);
  g.fillStyle = '#1c5a3a'; g.font = `48px ${FONT.dela}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 128, 44, 230);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
}
