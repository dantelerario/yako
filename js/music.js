// Radio di bordo: quattro brani originali in stile synth cupo anni '80, suonati in tempo reale con Web Audio.

import { rng } from './config.js';

const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

// Accordi: basso e note dell'arpeggio, dal grave all'acuto
const C = {
  Dm9: [38, [50, 57, 60, 64, 65, 69]], Bb: [34, [46, 53, 57, 60, 62, 65]], Gm9: [31, [50, 55, 58, 62, 65, 69]], A7: [33, [49, 57, 61, 64, 67, 70]],
  Em: [28, [52, 55, 59, 64, 67, 71]], Cc: [36, [52, 55, 60, 64, 67, 72]], D: [38, [54, 57, 62, 66, 69, 74]], Am: [33, [52, 57, 60, 64, 69, 72]], B: [35, [51, 54, 59, 63, 66, 71]],
  Fsm: [30, [49, 54, 57, 61, 66, 69]], Dd: [38, [50, 54, 57, 62, 66, 69]], Aa: [33, [49, 52, 57, 61, 64, 69]], E: [28, [47, 52, 56, 59, 64, 68]], Bm: [35, [50, 54, 59, 62, 66, 69]], Cs: [37, [49, 53, 56, 61, 65, 68]],
  Fm: [29, [53, 56, 60, 65, 68, 72]], Db: [37, [53, 56, 61, 65, 68, 73]], Eb: [27, [51, 55, 58, 63, 67, 70]], Bbm: [34, [53, 58, 61, 65, 70, 73]], C7: [36, [52, 55, 58, 60, 64, 70]],
  In: [26, [50, 57, 62, 63, 67, 69]], In2: [31, [50, 55, 60, 62, 67, 69]], In3: [27, [51, 55, 58, 63, 67, 70]]
};

// Sezioni: [battute, parti attive, apertura del filtro all'inizio e alla fine]
export const TRACKS = [
  { name: 'Pioggia acida', freq: '87.9', bpm: 88, prog: ['Dm9', 'Dm9', 'Bb', 'Bb', 'Gm9', 'Gm9', 'A7', 'A7'], arp: [0, 2, 4, 1, 3, 5, 2, 4, 0, 3, 1, 5, 4, 2, 3, 1], oct: 0,
    bass: [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 1], kick: [1, 0, 0, 0.55, 0, 0, 0, 0, 1, 0, 0, 0.55, 0, 0, 0, 0], beat: [1, 0, 0, 0, 0, 0, 0, 0.5, 1, 0, 0.6, 0, 0, 0, 0, 0], snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0], hat: [0.4, 0, 0.8, 0, 0.4, 0, 0.8, 0.3, 0.4, 0, 0.8, 0, 0.4, 0.3, 0.8, 0],
    lead: [[0, 69, 24], [24, 67, 8], [32, 65, 20], [52, 62, 12], [64, 62, 14], [78, 65, 10], [88, 67, 8], [96, 64, 22], [118, 61, 10]], bell: [[0, 81, 8], [14, 77, 6], [32, 74, 8], [46, 76, 6], [64, 77, 8], [78, 74, 6], [96, 73, 10], [112, 76, 8]],
    form: [[8, 'arp drone', 260, 620], [8, 'arp drone heart bass', 480, 1100], [16, 'arp bass pad drums', 900, 2100], [8, 'arp bass pad drums lead', 1500, 2400], [8, 'pad bell drone', 1800, 420], [16, 'arp bass pad drums lead', 700, 2800], [8, 'arp drone heart', 1500, 280]] },
  { name: 'Corsia di sorpasso', freq: '92.3', bpm: 112, prog: ['Em', 'Em', 'Cc', 'D', 'Em', 'Em', 'Am', 'B'], arp: [5, -1, 3, -1, 4, -1, 2, 5, -1, 3, -1, 4, 2, -1, 5, 3], oct: 12, drive: 1,
    bass: [1, 1, 2, 1, 1, 2, 1, 1, 2, 1, 1, 2, 1, 1, 2, 2], kick: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], beat: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0.6], snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0], hat: [0, 0, 1, 0.3, 0, 0, 1, 0.3, 0, 0, 1, 0.3, 0, 0.3, 1, 0.5],
    lead: [[0, 71, 12], [12, 74, 4], [16, 76, 14], [30, 74, 2], [32, 72, 10], [42, 71, 6], [48, 69, 16], [64, 71, 12], [76, 67, 4], [80, 64, 14], [96, 69, 10], [106, 72, 6], [112, 75, 16]], bell: [[0, 83, 6], [32, 79, 6], [64, 83, 6], [96, 81, 6], [112, 87, 8]],
    form: [[8, 'bass heart', 220, 700], [8, 'bass arp drums', 600, 1500], [16, 'bass arp drums pad lead', 1300, 2600], [8, 'pad arp bell', 2000, 500], [8, 'bass heart arp', 400, 1600], [24, 'bass arp drums pad lead', 1500, 3200], [8, 'bass heart', 1200, 240]] },
  { name: 'Torii sommerso', freq: '99.0', bpm: 66, prog: ['In', 'In', 'In2', 'In2', 'In', 'In', 'In3', 'In3'], arp: null, oct: 0, koto: [62, 63, 67, 69, 72, 74, 75, 79, 81], bass: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], kick: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], beat: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.5, 0, 0, 0, 0, 0], snare: null, hat: null,
    lead: [[0, 69, 30], [32, 67, 26], [64, 63, 30], [96, 62, 30]], bell: [[8, 81, 10], [40, 79, 10], [72, 75, 10], [104, 74, 12]], form: [[8, 'pad drone koto', 380, 900], [8, 'pad drone koto heart bass', 700, 1200], [16, 'pad drone koto heart bass lead', 900, 1500], [8, 'pad drone bell', 1200, 500], [8, 'pad drone koto heart bass lead', 600, 1300]] },
  { name: 'Linea rossa', freq: '94.1', bpm: 132, race: true, gain: 0.53, prog: ['Fm', 'Fm', 'Db', 'Eb', 'Fm', 'Fm', 'Bbm', 'C7'], arp: [0, 3, 5, 2, 4, 3, 5, 1, 0, 3, 5, 2, 4, 5, 3, 4], oct: 12, drive: 1,
    bass: [1, 1, 2, 1, 1, 1, 2, 1, 1, 1, 2, 1, 1, 2, 1, 2], kick: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], beat: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0.5, 0], snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0.2], hat: [0.3, 0, 1, 0, 0.3, 0, 1, 0.3, 0.3, 0, 1, 0, 0.3, 0.3, 1, 0.4],
    lead: [[0, 72, 10], [10, 75, 6], [16, 77, 14], [32, 73, 10], [42, 72, 6], [48, 70, 16], [64, 72, 8], [72, 68, 8], [80, 65, 14], [96, 70, 10], [106, 73, 6], [112, 76, 16]], bell: [[0, 84, 6], [24, 80, 6], [48, 82, 6], [64, 84, 6], [96, 85, 6], [112, 88, 8]],
    form: [[4, 'bass heart', 360, 1200], [4, 'bass arp drums', 1100, 2400], [16, 'bass arp drums pad lead', 2100, 4000], [8, 'bass arp drums bell', 1900, 3400], [4, 'pad arp bell', 2800, 800], [4, 'bass heart arp', 700, 2600], [24, 'bass arp drums pad lead', 2400, 4600], [8, 'bass drums arp', 3200, 700]] },
  { name: 'Ultimo treno', freq: '104.6', bpm: 98, prog: ['Fsm', 'Dd', 'Aa', 'E', 'Fsm', 'Dd', 'Bm', 'Cs'], arp: [0, 3, 5, 3, 1, 4, 2, 5, 0, 3, 5, 2, 1, 4, 3, 5], oct: 0,
    bass: [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0], kick: [1, 0, 0, 0, 0, 0, 0, 0, 0.6, 0, 0, 0, 0, 0, 0, 0], beat: [1, 0, 0, 0, 0, 0, 0.7, 0, 0, 0, 1, 0, 0, 0, 0, 0], snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0.25], hat: [0.6, 0, 0.4, 0, 0.6, 0, 0.4, 0, 0.6, 0, 0.4, 0, 0.6, 0, 0.4, 0.4],
    lead: [[0, 73, 14], [16, 74, 10], [26, 73, 6], [32, 69, 16], [48, 68, 14], [64, 66, 12], [76, 69, 4], [80, 74, 14], [96, 73, 10], [106, 71, 6], [112, 68, 16]], bell: [[0, 85, 6], [6, 81, 4], [16, 78, 8], [32, 85, 6], [38, 88, 4], [48, 83, 8], [64, 85, 6], [80, 90, 8], [96, 86, 6], [112, 80, 10]],
    form: [[8, 'arp drone', 320, 900], [8, 'arp bass heart bell', 700, 1500], [16, 'arp bass pad drums bell', 1100, 2400], [8, 'arp bass pad drums lead', 1700, 2600], [8, 'pad drone bell', 1600, 500], [16, 'arp bass pad drums lead', 900, 3000], [8, 'arp drone bell', 1600, 300]] }
];

// riverbero e fruscio si calcolano una volta sola per contesto: cambiare brano non deve bloccare il gioco
const banks = new WeakMap(); function bank(ctx) {
  let b = banks.get(ctx); if (b) return b; const lite = !!globalThis.matchMedia?.('(pointer: coarse)').matches, L = Math.floor(ctx.sampleRate * (lite ? 2.2 : 3.4)), ir = ctx.createBuffer(lite ? 1 : 2, L, ctx.sampleRate), rr = rng(5); for (let c = 0; c < ir.numberOfChannels; c++) { const d = ir.getChannelData(c); let lp = 0; for (let i = 0; i < L; i++) { const t = i / L, k = 0.55 - 0.47 * Math.min(1, t * 1.6); lp += ((rr() * 2 - 1) - lp) * k; d[i] = lp * Math.pow(1 - t, lite ? 2 : 2.6) * Math.min(1, i / 700); } }
  const N = ctx.sampleRate, noise = ctx.createBuffer(1, N, N), nd = noise.getChannelData(0), nr = rng(8); for (let i = 0; i < N; i++) nd[i] = nr() * 2 - 1; banks.set(ctx, b = { ir, noise, lite }); return b;
}
// quando una nota finisce i suoi nodi si staccano subito: lasciati lì appesantiscono l'audio fino a farlo gracchiare e tacere
export const gone = (src, ...L) => { src.onended = () => { src.onended = null; src.disconnect(); for (const n of L) n.disconnect(); }; return src; };
export const calm = p => { try { p.automationRate = 'k-rate'; } catch { /* non ovunque si può scegliere */ } return p; };

export class Music {
  constructor(ctx, out) {
    this.ctx = ctx; this.R = rng(42); this.track = 0; this.playing = false; const g = v => { const n = ctx.createGain(); n.gain.value = v; return n; };
    this.out = g(1); const sat = ctx.createWaveShaper(), cv = new Float32Array(1025); for (let i = 0; i <= 1024; i++) { const x = i / 512 - 1; cv[i] = Math.tanh(x * 1.5) / Math.tanh(1.5); } sat.curve = cv; sat.oversample = '2x';
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 3; comp.attack.value = 0.012; comp.release.value = 0.22; this.mix = g(0.62); this.mix.connect(comp); comp.connect(sat); sat.connect(this.out); this.out.connect(out);
    // riverbero lungo e scuro
    const S = bank(ctx); this.rev = ctx.createConvolver(); this.rev.buffer = S.ir; const rg = g(1.5); this.rev.connect(rg);
    // sui telefoni il riverbero è uno solo, più corto; un ritardo diverso per lato gli ridà ampiezza
    if (S.lite) { this.rev.channelCount = 1; this.rev.channelCountMode = 'explicit'; for (const [d, x] of [[0.001, -0.75], [0.019, 0.75]]) { const e = ctx.createDelay(0.05), p = ctx.createStereoPanner(); e.delayTime.value = d; p.pan.value = x; rg.connect(e); e.connect(p); p.connect(this.mix); } } else rg.connect(this.mix);
    // eco ping-pong
    const dl = ctx.createDelay(2), dr = ctx.createDelay(2), fb = g(0.42), f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2300; const pl = ctx.createStereoPanner(), pr = ctx.createStereoPanner(); pl.pan.value = -0.7; pr.pan.value = 0.7; this.dly = g(1); this.dly.connect(dl); dl.connect(pl); dl.connect(dr); dr.connect(pr); dr.connect(f); f.connect(fb); fb.connect(dl); pl.connect(this.mix); pr.connect(this.mix); pl.connect(this.rev); this.dl = dl; this.dr = dr;
    // lento respiro dell'accordatura, come un nastro: un ritardo di pochi millesimi che ondeggia, uno solo per tutte le voci
    this.duck = g(1); const tape = ctx.createDelay(0.02); tape.delayTime.value = 0.004; this.duck.connect(tape); tape.connect(this.mix); this.lfo = ctx.createOscillator(); this.lfo.frequency.value = 0.23; const wow = g(0.00128); this.lfo.connect(wow); wow.connect(tape.delayTime); this.lfo.start();
    const chan = (vol, rv, dv, q, pan = 0) => { const a = ctx.createBiquadFilter(), b = ctx.createBiquadFilter(); a.type = b.type = 'lowpass'; a.Q.value = q; b.Q.value = 0.6; calm(a.frequency); calm(b.frequency); a.connect(b); const v = g(vol), p = ctx.createStereoPanner(); p.pan.value = pan; b.connect(v); v.connect(p); p.connect(this.duck); const s = g(rv), d = g(dv); p.connect(s); s.connect(this.rev); p.connect(d); d.connect(this.dly); return { in: a, a, b, v }; };
    this.ch = { arp: chan(0.30, 0.16, 0.30, 5), arp2: chan(0.17, 0.2, 0.2, 3, 0.35), bass: chan(0.52, 0.02, 0, 3), pad: chan(0.21, 0.5, 0, 0.8), lead: chan(0.20, 0.35, 0.34, 1.5), bell: chan(0.15, 0.6, 0.4, 0.5, -0.2), drone: chan(0.34, 0.2, 0, 2) };
    this.drum = g(0.72); this.drum.connect(this.mix); this.drv = g(0.5); this.drum.connect(this.drv); const ds = g(0.10); this.drum.connect(ds); ds.connect(this.rev);
    this.noise = S.noise;
  }
  osc(type, f, det, t, end, dst) { const o = this.ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = det + (this.R() - 0.5) * 5; o.connect(dst); gone(o); o.start(t); o.stop(end); return o; }
  env(t, a, peak, d, sus, rel, len) { const g = this.ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.setTargetAtTime(peak * sus, t + a, d); g.gain.setTargetAtTime(0, t + Math.max(len, a), rel); return g; }

  pluck(t, m, len, vel, cut) { const c = this.ch, f = mtof(m), e = this.env(t, 0.003, vel, 0.12, 0.35, 0.05, len * 0.86), end = t + len + 0.35; e.connect(c.arp.in); this.osc('sawtooth', f, -7, t, end, e); this.osc('sawtooth', f, 7, t, end, e); const s = this.ctx.createGain(); s.gain.value = 0.55; s.connect(e); gone(this.osc('square', f / 2, 0, t, end, s), s, e); void cut; }
  bassN(t, m, len, vel) { const f = mtof(m), e = this.env(t, 0.004, vel, 0.10, 0.45, 0.03, len * 0.8), end = t + len + 0.2; const fl = this.ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.Q.value = 4; calm(fl.frequency); fl.frequency.setValueAtTime(1300, t); fl.frequency.exponentialRampToValueAtTime(210, t + 0.16); fl.connect(e); e.connect(this.ch.bass.in); this.osc('sawtooth', f, -5, t, end, fl); this.osc('sawtooth', f, 6, t, end, fl); gone(this.osc('square', f / 2 < 27 ? f : f / 2, 0, t, end, fl), fl, e); }
  padN(t, m, len, vel) { const f = mtof(m), e = this.env(t, 0.9, vel, 1, 0.9, 0.55, len), end = t + len + 2.6; e.connect(this.ch.pad.in); for (const d of [-12, 0]) this.osc('sawtooth', f, d, t, end, e); gone(this.osc('sawtooth', f, 11, t, end, e), e); }
  leadN(t, m, len, vel, prev) { const f = mtof(m), e = this.env(t, 0.05, vel, 0.3, 0.75, 0.14, len), end = t + len + 0.9; e.connect(this.ch.lead.in); const v = this.ctx.createOscillator(), vg = this.ctx.createGain(); v.frequency.value = 5.1; vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(11, t + Math.min(len, 0.7)); v.connect(vg); v.start(t); v.stop(end); gone(v, vg, e); for (const [ty, d] of [['sawtooth', -8], ['sawtooth', 8], ['square', 0]]) { const o = this.osc(ty, prev ? mtof(prev) : f, d, t, end, e); o.frequency.exponentialRampToValueAtTime(f, t + 0.07); vg.connect(o.detune); } }
  bellN(t, m, vel) { const f = mtof(m), end = t + 3, e = this.env(t, 0.002, vel, 0.7, 0, 0.3, 2.2), md = this.ctx.createGain(); e.connect(this.ch.bell.in); const c = this.osc('sine', f, 0, t, end, e), q = this.ctx.createOscillator(); q.frequency.value = f * 3.51; md.gain.setValueAtTime(f * 1.9, t); md.gain.exponentialRampToValueAtTime(1, t + 0.9); q.connect(md); md.connect(c.frequency); q.start(t); q.stop(end); gone(q, md, e); }
  kotoN(t, m, vel) { const f = mtof(m), end = t + 2.2, e = this.env(t, 0.002, vel, 0.32, 0, 0.2, 1.6), fl = this.ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.Q.value = 2; calm(fl.frequency); fl.frequency.setValueAtTime(f * 9, t); fl.frequency.exponentialRampToValueAtTime(f * 1.4, t + 0.5); fl.connect(e); e.connect(this.ch.bell.in); const o = this.osc('sawtooth', f * 1.012, 0, t, end, fl); o.frequency.exponentialRampToValueAtTime(f, t + 0.09); gone(this.osc('triangle', f, 4, t, end, fl), fl, e); }
  nz(t, len, type, freq, q, peak, dec, dst) { const s = this.ctx.createBufferSource(); s.buffer = this.noise; const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; const g = this.ctx.createGain(); g.gain.setValueAtTime(peak, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dec); s.connect(f); f.connect(g); g.connect(dst); s.start(t, this.R() * 0.5); s.stop(t + len); gone(s, f, g); return g; }
  kickN(t, v, soft) { const o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.frequency.setValueAtTime(soft ? 88 : 150, t); o.frequency.exponentialRampToValueAtTime(soft ? 40 : 44, t + 0.09); g.gain.setValueAtTime(v * (soft ? 0.85 : 1), t); g.gain.exponentialRampToValueAtTime(0.001, t + (soft ? 0.34 : 0.28)); o.connect(g); g.connect(this.drum); o.start(t); o.stop(t + 0.4); gone(o, g); if (!soft) this.nz(t, 0.03, 'highpass', 1500, 0.5, 0.22 * v, 0.018, this.drum); this.duck.gain.cancelScheduledValues(t); this.duck.gain.setValueAtTime(1 - 0.42 * v * (soft ? 0.4 : 1), t); this.duck.gain.linearRampToValueAtTime(1, t + 0.22); }
  snareN(t, v) { const b = this.nz(t, 0.3, 'bandpass', 1900, 0.5, 0.62 * v, 0.26, this.drum); b.gain.cancelScheduledValues(t); b.gain.setValueAtTime(0.62 * v, t); b.gain.setTargetAtTime(0.24 * v, t, 0.03); b.gain.setTargetAtTime(0, t + 0.19, 0.008); const o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(245, t); o.frequency.exponentialRampToValueAtTime(165, t + 0.08); g.gain.setValueAtTime(0.45 * v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.15); o.connect(g); g.connect(this.drum); o.start(t); o.stop(t + 0.2); gone(o, g); this.nz(t, 0.25, 'bandpass', 1500, 0.4, 0.16 * v, 0.2, this.rev); }
  tomN(t, f, v) { const o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.5, t + 0.3); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.42); o.connect(g); g.connect(this.drum); o.start(t); o.stop(t + 0.45); gone(o, g); }

  start(track, at) { this.mix.gain.value = TRACKS[track]?.gain || 0.62; this.track = track; const T = this.T = TRACKS[track]; this.step = 0; this.bar = 0; this.sec = 0; this.secBar = 0; this.t = at; this.sl = 60 / T.bpm / 4; this.playing = true; this.lastLead = 0; this.dl.delayTime.setValueAtTime(this.sl * 3, at); this.dr.delayTime.setValueAtTime(this.sl * 3, at); const total = T.form.reduce((a, f) => a + f[0], 0); this.length = total * 16 * this.sl; this.setFilters(); }
  setFilters() { const [bars, , a, b] = this.T.form[this.sec], t = this.t, end = t + bars * 16 * this.sl, sw = (n, k0, k1) => { for (const f of [this.ch[n].a, this.ch[n].b]) { f.frequency.cancelScheduledValues(t); f.frequency.setValueAtTime(Math.max(60, a * k0), t); f.frequency.exponentialRampToValueAtTime(Math.max(60, b * k1), end); } }; sw('arp', 1, 1); sw('pad', 0.85, 0.85); for (const [n, f] of [['bass', 1400], ['lead', 2600], ['bell', 6500], ['drone', 420], ['arp2', 1800]]) for (const q of [this.ch[n].a, this.ch[n].b]) q.frequency.setValueAtTime(f, t); }
  // programma tutto ciò che cade prima di "until"
  run(until) {
    while (this.playing && this.t < until) {
      const T = this.T, F = T.form[this.sec], on = p => F[1].includes(p), st = this.step, t = this.t, sl = this.sl, ch = C[T.prog[this.bar % T.prog.length]], R = this.R, fill = this.secBar === F[0] - 1 && st >= 8;
      if (on('arp') && T.arp) { const k = T.arp[st]; if (k >= 0) this.pluck(t, ch[1][k] + T.oct, sl * 1.1, (st % 4 === 0 ? 0.42 : 0.31) * (0.9 + R() * 0.2)); }
      if (on('koto') && T.koto && (st % 4 === 0 ? R() < 0.42 : R() < 0.11)) { const m = T.koto[Math.floor(R() * T.koto.length)]; this.kotoN(t + R() * 0.012, m, 0.5 + R() * 0.3); if (R() < 0.18) this.kotoN(t + sl * 0.5, m + (R() < 0.5 ? 0 : 12), 0.3); }
      if (on('bass') && T.bass[st]) this.bassN(t, ch[0] + (T.bass[st] === 2 ? 12 : 0) + (ch[0] < 30 ? 12 : 0), sl * (T.koto ? 9 : T.drive ? 0.9 : 1.6), T.koto ? 0.5 : 0.46);
      if (st === 0 && on('pad') && (this.bar % T.prog.length === 0 || T.prog[this.bar % T.prog.length] !== T.prog[(this.bar - 1) % T.prog.length])) { let n = 1; while (n < 4 && T.prog[(this.bar + n) % T.prog.length] === T.prog[this.bar % T.prog.length] && (this.bar + n) % T.prog.length) n++; for (const m of ch[1].slice(1, 5)) this.padN(t, m, sl * 16 * n * 0.98, 0.10); }
      if (st === 0 && this.secBar % 4 === 0 && on('drone')) { const f = mtof(ch[0] < 30 ? ch[0] + 12 : ch[0]), len = sl * 64, e = this.env(t, 1.6, 0.30, 1, 0.9, 0.8, len * 0.97); e.connect(this.ch.drone.in); for (const d of [-9, 8]) this.osc('sawtooth', f, d, t, t + len + 3, e); gone(this.osc('triangle', f / 2 < 25 ? f : f / 2, 0, t, t + len + 3, e), e); }
      const pos = (this.bar % 8) * 16 + st;
      if (on('lead')) for (const [s, m, l] of T.lead) if (s === pos) { this.leadN(t, m, l * sl * 0.96, 0.22, this.lastLead); this.lastLead = m; }
      if (on('bell')) for (const [s, m] of T.bell) if (s === pos) this.bellN(t, m, 0.5);
      if (on('heart') && T.kick[st]) this.kickN(t, T.kick[st], true);
      if (on('drums')) { if (T.beat[st] && !(fill && T.snare)) this.kickN(t, T.beat[st], false); if (T.snare && T.snare[st]) this.snareN(t, T.snare[st]); if (T.hat && T.hat[st]) this.nz(t, 0.09, 'highpass', 7800, 0.7, 0.13 * T.hat[st], st % 4 === 2 ? 0.07 : 0.03, this.drum); if (fill && st % 2 === 0) this.tomN(t, [210, 170, 140, 110][(st - 8) >> 1], 0.62); }
      this.t += sl; if (++this.step === 16) { this.step = 0; this.bar++; if (++this.secBar === F[0]) { this.secBar = 0; if (++this.sec === T.form.length) { this.playing = false; this.ended = true; this.sec = 0; } else this.setFilters(); } }
    }
  }
}
