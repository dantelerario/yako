// Diagnostica: tiene i tempi dei fotogrammi dell'ultimo minuto di guida e li riassume in un testo da copiare in chat.
// Non parte niente da solo: i dati escono dal gioco soltanto con il tasto «Copia».

import { BUILD, QUALITY, VER } from './config.js';
import { net, sound } from './state.js';

const MIN = 60000,
  N = 16384; // un minuto fino a 270 fotogrammi al secondo

export class Diag {
  // o: { renderer, quality(): nome, auto(): scelta automatica, size(): [w, h], scale(), lite() }
  constructor(o) {
    this.o = o;
    this.ms = new Float32Array(N);
    this.tri = new Uint32Array(N);
    this.i = this.n = 0;
    this.cuts = 0; // quante volte il gioco ha abbassato da solo pixel o qualità
    this.gpu = '';
    try {
      const gl = o.renderer.getContext(),
        x = gl.getExtension('WEBGL_debug_renderer_info');
      this.gpu = gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
    } catch {
      /* il browser non lo dice */
    }
  }
  // un fotogramma di guida: durata vera e triangoli disegnati
  add(ms) {
    if (!(ms > 0) || ms > 2000) return;
    this.ms[this.i] = ms;
    this.tri[this.i] = this.o.renderer.info.render.triangles;
    this.i = (this.i + 1) % N;
    this.n = Math.min(N, this.n + 1);
  }
  // conti sull'ultimo minuto
  sum() {
    const L = [];
    let t = 0,
      tri = 0,
      top = 0;
    for (let k = 1; k <= this.n && t < MIN; k++) {
      const j = (this.i - k + N) % N;
      t += this.ms[j];
      L.push(this.ms[j]);
      tri += this.tri[j];
      top = Math.max(top, this.tri[j]);
    }
    if (!L.length) return null;
    L.sort((a, b) => b - a);
    const bad = L.slice(0, Math.max(1, Math.round(L.length / 100))),
      slow = bad.reduce((a, b) => a + b, 0) / bad.length;
    return { sec: t / 1000, fps: (L.length * 1000) / t, low: 1000 / slow, worst: L[0], long: L.filter(q => q > 50).length, tri: tri / L.length, top };
  }
  text() {
    const o = this.o,
      S = this.sum(),
      [w, h] = o.size(),
      num = n => Math.round(n).toLocaleString('it-IT', { useGrouping: 'always' }),
      dec = n => n.toFixed(1).replace('.', ',');
    const q = QUALITY[o.quality()].label.toLowerCase(),
      lite = ['nessuno', 'livello 1, riverbero corto', 'livello 2, senza riverbero né voci doppie'][sound.lite || 0],
      heap = performance.memory ? `${num(performance.memory.usedJSHeapSize / 1e6)} MB` : null;
    return [
      `Yakō ${VER}, pubblicazione ${BUILD}`,
      `Scheda grafica: ${this.gpu || 'il browser non la dice'}`,
      `Qualità: ${q}${o.auto() ? ' (automatica)' : ''}, abbassata da sola ${this.cuts} ${this.cuts === 1 ? 'volta' : 'volte'}`,
      `Risoluzione reale: ${w}×${h}, schermo ${innerWidth}×${innerHeight} a densità ${dec(devicePixelRatio || 1)}`,
      S
        ? `Fotogrammi al secondo: ${dec(S.fps)} di media, ${dec(S.low)} nell’1% peggiore`
        : 'Fotogrammi al secondo: ancora niente, gioca un minuto e torna qui',
      S ? `Fotogramma più lento: ${num(S.worst)} ms; oltre 50 ms: ${S.long}` : null,
      S ? `Misurati su ${num(S.sec)} secondi di guida${S.sec < 55 ? ', meglio arrivare a 60' : ''}` : null,
      S ? `Triangoli: ${num(S.tri)} di media, ${num(S.top)} al massimo` : null,
      `Alleggerimento della musica: ${lite}${sound.ctx ? `, audio a ${num(sound.ctx.sampleRate)} Hz` : ', audio non ancora partito'}`,
      heap ? `Memoria: ${heap}` : null,
      net.on ? 'Online: sì' : null,
      `Browser: ${navigator.userAgent}`
    ]
      .filter(Boolean)
      .join('\n');
  }
}
// copia negli appunti; dove non si può, il testo resta selezionato e pronto
export async function copyText(t, box) {
  try {
    await navigator.clipboard.writeText(t);
    return true;
  } catch {
    const s = getSelection(),
      r = document.createRange();
    r.selectNodeContents(box);
    s.removeAllRanges();
    s.addRange(r);
    try {
      return document.execCommand('copy');
    } catch {
      return false;
    }
  }
}
