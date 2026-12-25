// Il sintetizzatore: suona in tempo reale, con Web Audio, i brani scritti in songs.js.

import { rng } from './config.js';
import { C, TRACKS } from './songs.js';

const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

// riverbero e fruscio si calcolano una volta sola per contesto: cambiare brano non deve bloccare il gioco
const banks = new WeakMap();
function bank(ctx) {
  let b = banks.get(ctx);
  if (b) return b;
  const lite = !!globalThis.matchMedia?.('(pointer: coarse)').matches,
    L = Math.floor(ctx.sampleRate * (lite ? 2.2 : 3.4)),
    ir = ctx.createBuffer(lite ? 1 : 2, L, ctx.sampleRate),
    rr = rng(5);
  for (let c = 0; c < ir.numberOfChannels; c++) {
    const d = ir.getChannelData(c);
    let lp = 0;
    for (let i = 0; i < L; i++) {
      const t = i / L,
        k = 0.55 - 0.47 * Math.min(1, t * 1.6);
      lp += (rr() * 2 - 1 - lp) * k;
      d[i] = lp * Math.pow(1 - t, lite ? 2 : 2.6) * Math.min(1, i / 700);
    }
  }
  const N = ctx.sampleRate,
    noise = ctx.createBuffer(1, N, N),
    nd = noise.getChannelData(0),
    nr = rng(8);
  for (let i = 0; i < N; i++) nd[i] = nr() * 2 - 1;
  banks.set(
    ctx,
    (b = {
      ir,
      noise,
      lite,
      get brief() {
        const n = Math.floor(ctx.sampleRate * 0.9),
          s = ctx.createBuffer(1, n, ctx.sampleRate),
          a = ir.getChannelData(0),
          d = s.getChannelData(0);
        for (let i = 0; i < n; i++) d[i] = a[i] * Math.pow(1 - i / n, 1.4) * 1.3;
        Object.defineProperty(this, 'brief', { value: s });
        return s;
      }
    })
  );
  return b;
}
// quando una nota finisce i suoi nodi si staccano subito: lasciati lì appesantiscono l'audio fino a farlo gracchiare e tacere
export const gone = (src, ...L) => {
  src.onended = () => {
    src.onended = null;
    src.disconnect();
    for (const n of L) n.disconnect();
  };
  return src;
};
export const calm = p => {
  try {
    p.automationRate = 'k-rate';
  } catch {
    /* non ovunque si può scegliere */
  }
  return p;
};

const TOP = [5, -1, -1, 4, -1, -1, 5, -1, -1, 3, -1, -1, 4, -1, 5, -1],
  OPEN = 19000,
  CALM = { boost: 0, last: 0, tail: 0, chase: 0 };

export class Music {
  constructor(ctx, out, low = 0) {
    this.ctx = ctx;
    this.fixed = [];
    const mk = n => (this.fixed.push(n), n);
    this.R = rng(42);
    this.track = 0;
    this.playing = false;
    // want: quello che succede in gara; now: quello che la batteria e le voci stanno già suonando
    this.want = this.now = CALM;
    const g = v => {
      const n = mk(ctx.createGain());
      n.gain.value = v;
      return n;
    };
    this.out = g(1);
    const sat = mk(ctx.createWaveShaper()),
      cv = new Float32Array(1025);
    for (let i = 0; i <= 1024; i++) {
      const x = i / 512 - 1;
      cv[i] = Math.tanh(x * 1.5) / Math.tanh(1.5);
    }
    sat.curve = cv;
    sat.oversample = '2x';
    const comp = mk(ctx.createDynamicsCompressor());
    comp.threshold.value = -16;
    comp.ratio.value = 3;
    comp.attack.value = 0.012;
    comp.release.value = 0.22;
    this.mix = g(0.62);
    // due filtri su tutto il brano, che seguono la gara: uno lo ovatta, l'altro lo fa brillare
    this.tone = mk(ctx.createBiquadFilter());
    this.tone.type = 'lowpass';
    this.tone.frequency.value = OPEN;
    this.tone.Q.value = 0.5;
    this.shine = mk(ctx.createBiquadFilter());
    this.shine.type = 'highshelf';
    this.shine.frequency.value = 2200;
    this.shine.gain.value = 0;
    for (const q of [this.tone.frequency, this.shine.gain]) calm(q);
    this.mix.connect(this.tone);
    this.tone.connect(this.shine);
    this.shine.connect(comp);
    comp.connect(sat);
    sat.connect(this.out);
    this.out.connect(out);
    // riverbero lungo e scuro
    const S = bank(ctx);
    this.rev = mk(ctx.createConvolver());
    this.rev.buffer = S.ir;
    const rg = g(1.5);
    this.rev.connect(rg);
    // sui telefoni il riverbero è uno solo, più corto; un ritardo diverso per lato gli ridà ampiezza
    if (S.lite) {
      this.rev.channelCount = 1;
      this.rev.channelCountMode = 'explicit';
      for (const [d, x] of [
        [0.001, -0.75],
        [0.019, 0.75]
      ]) {
        const e = mk(ctx.createDelay(0.05)),
          p = mk(ctx.createStereoPanner());
        e.delayTime.value = d;
        p.pan.value = x;
        rg.connect(e);
        e.connect(p);
        p.connect(this.mix);
      }
    } else rg.connect(this.mix);
    // eco ping-pong
    const dl = mk(ctx.createDelay(2)),
      dr = mk(ctx.createDelay(2)),
      fb = g(0.42),
      f = mk(ctx.createBiquadFilter());
    f.type = 'lowpass';
    f.frequency.value = 2300;
    const pl = mk(ctx.createStereoPanner()),
      pr = mk(ctx.createStereoPanner());
    pl.pan.value = -0.7;
    pr.pan.value = 0.7;
    this.dly = g(1);
    this.dly.connect(dl);
    dl.connect(pl);
    dl.connect(dr);
    dr.connect(pr);
    dr.connect(f);
    f.connect(fb);
    fb.connect(dl);
    pl.connect(this.mix);
    pr.connect(this.mix);
    pl.connect(this.rev);
    this.dl = dl;
    this.dr = dr;
    // lento respiro dell'accordatura, come un nastro: un ritardo di pochi millesimi che ondeggia, uno solo per tutte le voci
    this.duck = g(1);
    const tape = mk(ctx.createDelay(0.02));
    tape.delayTime.value = 0.004;
    this.duck.connect(tape);
    tape.connect(this.mix);
    this.lfo = mk(ctx.createOscillator());
    this.lfo.frequency.value = 0.23;
    const wow = g(0.00128);
    this.lfo.connect(wow);
    wow.connect(tape.delayTime);
    this.lfo.start();
    const chan = (vol, rv, dv, q, pan = 0) => {
      const a = mk(ctx.createBiquadFilter()),
        b = mk(ctx.createBiquadFilter());
      a.type = b.type = 'lowpass';
      a.Q.value = q;
      b.Q.value = 0.6;
      calm(a.frequency);
      calm(b.frequency);
      a.connect(b);
      const v = g(vol),
        p = mk(ctx.createStereoPanner());
      p.pan.value = pan;
      b.connect(v);
      v.connect(p);
      p.connect(this.duck);
      const s = g(rv),
        d = g(dv);
      p.connect(s);
      s.connect(this.rev);
      p.connect(d);
      d.connect(this.dly);
      return { in: a, a, b, v };
    };
    this.ch = {
      arp: chan(0.3, 0.16, 0.3, 5),
      top: chan(0, 0.2, 0.25, 1.2, 0.3), // la voce che si accende con turbo, ultimo giro e polizia
      stab: chan(0.2, 0.32, 0.14, 1.5, -0.15),
      bass: chan(0.52, 0.02, 0, 3),
      pad: chan(0.21, 0.5, 0, 0.8),
      lead: chan(0.2, 0.35, 0.34, 1.5),
      bell: chan(0.15, 0.6, 0.4, 0.5, -0.2),
      drone: chan(0.34, 0.2, 0, 2)
    };
    this.drum = g(0.72);
    this.drum.connect(this.mix);
    this.drv = g(0.5);
    this.drum.connect(this.drv);
    const ds = g(0.1);
    this.drum.connect(ds);
    ds.connect(this.rev);
    this.noise = S.noise;
    this.low = 0;
    if (low) this.ease(low);
  }
  // se il processore non sta dietro si rinuncia a qualcosa: prima la coda del riverbero, poi il riverbero e le voci doppie
  ease(l) {
    this.low = l;
    if (l > 1) this.rev.disconnect();
    else {
      this.rev.channelCount = 1;
      this.rev.channelCountMode = 'explicit';
      this.rev.buffer = bank(this.ctx).brief;
    }
  }
  // La gara cambia la musica senza fermarla: filtri e volumi si muovono subito, batteria e voci dalla mezza battuta dopo.
  // boost: turbo acceso; last: ultimo giro; tail: ultimo posto; chase: polizia alle costole
  feel(m) {
    const w = this.want;
    if (w.boost === m.boost && w.last === m.last && w.tail === m.tail && w.chase === m.chase) return;
    this.want = { ...m };
    const t = this.ctx.currentTime,
      to = (p, v, k) => {
        p.cancelScheduledValues(t);
        p.setTargetAtTime(v, t, k);
      },
      dim = m.tail && !m.boost;
    to(this.tone.frequency, dim ? (m.last || m.chase ? 3600 : 1500) : OPEN, dim ? 0.5 : 0.12);
    to(this.shine.gain, (m.boost ? 5 : 0) + (m.last ? 2.5 : 0) + (m.chase ? 1.5 : 0), m.boost ? 0.07 : 0.35);
    to(this.ch.top.v.gain, m.boost ? 0.2 : m.chase ? 0.13 : m.last ? 0.14 : 0, m.boost ? 0.05 : 0.3);
    to(this.ch.arp.v.gain, m.boost ? 0.38 : 0.3, 0.1);
    to(this.ch.lead.v.gain, m.last ? 0.23 : 0.2, 0.3);
    to(this.drum.gain, 0.72 * (m.chase || m.last ? 1.1 : 1), 0.2);
  }
  // le parti che suonano adesso: quelle scritte nella sezione, corrette da come va la gara
  parts(F) {
    const M = this.now,
      T = this.T,
      key = `${this.sec} ${M.last}${M.tail}${M.chase}`;
    if (this.key === key) return this.on;
    this.key = key;
    const P = new Set(F[1].split(' '));
    if (M.tail && !M.last && !M.chase) {
      for (const k of ['lead', 'lead2', 'bell', 'stab']) P.delete(k);
      if (P.delete('drums')) P.add('heart');
    }
    if (M.last || M.chase) {
      P.add('bass').add('drums').delete('heart');
      if (T.arp) P.add('arp');
    }
    if (M.last && !P.has('lead') && !P.has('lead2')) P.add(T.lead2 ? 'lead2' : 'lead');
    return (this.on = P);
  }
  // tutto quello che non è una nota: si stacca quando il brano lascia il posto a un altro
  free() {
    this.playing = false;
    this.lfo.stop();
    for (const n of this.fixed) n.disconnect();
  }
  osc(type, f, det, t, end, dst) {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    o.detune.value = det + (this.R() - 0.5) * 5;
    o.connect(dst);
    gone(o);
    o.start(t);
    o.stop(end);
    return o;
  }
  env(t, a, peak, d, sus, rel, len) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.setTargetAtTime(peak * sus, t + a, d);
    g.gain.setTargetAtTime(0, t + Math.max(len, a), rel);
    return g;
  }

  pluck(t, m, len, vel, cut) {
    const c = this.ch,
      f = mtof(m),
      e = this.env(t, 0.003, vel, 0.12, 0.35, 0.05, len * 0.86),
      end = t + len + 0.35;
    e.connect(c.arp.in);
    this.osc('sawtooth', f, -7, t, end, e);
    if (this.low < 2) this.osc('sawtooth', f, 7, t, end, e);
    const s = this.ctx.createGain();
    s.gain.value = 0.55;
    s.connect(e);
    gone(this.osc('square', f / 2, 0, t, end, s), s, e);
    void cut;
  }
  // un oscillatore solo: la voce in alto suona sempre, quasi sempre a volume zero, così il turbo la trova già partita
  topN(t, m, len, vel, type = 'square') {
    const e = this.env(t, 0.004, vel, 0.08, 0.3, 0.05, len * 0.8);
    e.connect(this.ch.top.in);
    gone(this.osc(type, mtof(m), 0, t, t + len + 0.25, e), e);
  }
  stabN(t, notes, len, vel) {
    const e = this.env(t, 0.006, vel, 0.16, 0.25, 0.06, len);
    e.connect(this.ch.stab.in);
    notes.forEach((m, i) => {
      const o = this.osc('sawtooth', mtof(m), i % 2 ? 9 : -9, t, t + len + 0.5, e);
      if (i === notes.length - 1) gone(o, e);
    });
  }
  bassN(t, m, len, vel) {
    const f = mtof(m),
      e = this.env(t, 0.004, vel, 0.1, 0.45, 0.03, len * 0.8),
      end = t + len + 0.2;
    const fl = this.ctx.createBiquadFilter();
    fl.type = 'lowpass';
    fl.Q.value = 4;
    calm(fl.frequency);
    fl.frequency.setValueAtTime(1300, t);
    fl.frequency.exponentialRampToValueAtTime(210, t + 0.16);
    fl.connect(e);
    e.connect(this.ch.bass.in);
    this.osc('sawtooth', f, -5, t, end, fl);
    this.osc('sawtooth', f, 6, t, end, fl);
    gone(this.osc('square', f / 2 < 27 ? f : f / 2, 0, t, end, fl), fl, e);
  }
  padN(t, m, len, vel) {
    const f = mtof(m),
      e = this.env(t, 0.9, vel, 1, 0.9, 0.55, len),
      end = t + len + 2.6;
    e.connect(this.ch.pad.in);
    for (const d of this.low < 2 ? [-12, 0] : [-12]) this.osc('sawtooth', f, d, t, end, e);
    gone(this.osc('sawtooth', f, 11, t, end, e), e);
  }
  leadN(t, m, len, vel, prev) {
    const f = mtof(m),
      e = this.env(t, 0.05, vel, 0.3, 0.75, 0.14, len),
      end = t + len + 0.9;
    e.connect(this.ch.lead.in);
    const v = this.ctx.createOscillator(),
      vg = this.ctx.createGain();
    v.frequency.value = 5.1;
    vg.gain.setValueAtTime(0, t);
    vg.gain.linearRampToValueAtTime(11, t + Math.min(len, 0.7));
    v.connect(vg);
    v.start(t);
    v.stop(end);
    gone(v, vg, e);
    for (const [ty, d] of [
      ['sawtooth', -8],
      ['sawtooth', 8],
      ['square', 0]
    ]) {
      const o = this.osc(ty, prev ? mtof(prev) : f, d, t, end, e);
      o.frequency.exponentialRampToValueAtTime(f, t + 0.07);
      vg.connect(o.detune);
    }
  }
  bellN(t, m, vel) {
    const f = mtof(m),
      end = t + 3,
      e = this.env(t, 0.002, vel, 0.7, 0, 0.3, 2.2),
      md = this.ctx.createGain();
    e.connect(this.ch.bell.in);
    const c = this.osc('sine', f, 0, t, end, e),
      q = this.ctx.createOscillator();
    q.frequency.value = f * 3.51;
    md.gain.setValueAtTime(f * 1.9, t);
    md.gain.exponentialRampToValueAtTime(1, t + 0.9);
    q.connect(md);
    md.connect(c.frequency);
    q.start(t);
    q.stop(end);
    gone(q, md, e);
  }
  kotoN(t, m, vel) {
    const f = mtof(m),
      end = t + 2.2,
      e = this.env(t, 0.002, vel, 0.32, 0, 0.2, 1.6),
      fl = this.ctx.createBiquadFilter();
    fl.type = 'lowpass';
    fl.Q.value = 2;
    calm(fl.frequency);
    fl.frequency.setValueAtTime(f * 9, t);
    fl.frequency.exponentialRampToValueAtTime(f * 1.4, t + 0.5);
    fl.connect(e);
    e.connect(this.ch.bell.in);
    const o = this.osc('sawtooth', f * 1.012, 0, t, end, fl);
    o.frequency.exponentialRampToValueAtTime(f, t + 0.09);
    gone(this.osc('triangle', f, 4, t, end, fl), fl, e);
  }
  nz(t, len, type, freq, q, peak, dec, dst) {
    const s = this.ctx.createBufferSource();
    s.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(peak, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dec);
    s.connect(f);
    f.connect(g);
    g.connect(dst);
    s.start(t, this.R() * 0.5);
    s.stop(t + len);
    gone(s, f, g);
    return g;
  }
  kickN(t, v, soft) {
    const o = this.ctx.createOscillator(),
      g = this.ctx.createGain();
    o.frequency.setValueAtTime(soft ? 88 : 150, t);
    o.frequency.exponentialRampToValueAtTime(soft ? 40 : 44, t + 0.09);
    g.gain.setValueAtTime(v * (soft ? 0.85 : 1), t);
    g.gain.exponentialRampToValueAtTime(0.001, t + (soft ? 0.34 : 0.28));
    o.connect(g);
    g.connect(this.drum);
    o.start(t);
    o.stop(t + 0.4);
    gone(o, g);
    if (!soft) this.nz(t, 0.03, 'highpass', 1500, 0.5, 0.22 * v, 0.018, this.drum);
    this.duck.gain.cancelScheduledValues(t);
    this.duck.gain.setValueAtTime(1 - 0.42 * v * (soft ? 0.4 : 1), t);
    this.duck.gain.linearRampToValueAtTime(1, t + 0.22);
  }
  snareN(t, v) {
    const b = this.nz(t, 0.3, 'bandpass', 1900, 0.5, 0.62 * v, 0.26, this.drum);
    b.gain.cancelScheduledValues(t);
    b.gain.setValueAtTime(0.62 * v, t);
    b.gain.setTargetAtTime(0.24 * v, t, 0.03);
    b.gain.setTargetAtTime(0, t + 0.19, 0.008);
    const o = this.ctx.createOscillator(),
      g = this.ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(245, t);
    o.frequency.exponentialRampToValueAtTime(165, t + 0.08);
    g.gain.setValueAtTime(0.45 * v, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
    o.connect(g);
    g.connect(this.drum);
    o.start(t);
    o.stop(t + 0.2);
    gone(o, g);
    this.nz(t, 0.25, 'bandpass', 1500, 0.4, 0.16 * v, 0.2, this.rev);
  }
  tomN(t, f, v) {
    const o = this.ctx.createOscillator(),
      g = this.ctx.createGain();
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(f * 0.5, t + 0.3);
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
    o.connect(g);
    g.connect(this.drum);
    o.start(t);
    o.stop(t + 0.45);
    gone(o, g);
  }

  // from: la sezione da cui partire. Il giro si completa comunque: dal punto di partenza in fondo, poi l'inizio, e la chiusura per ultima
  start(track, at, from = 0) {
    this.mix.gain.value = TRACKS[track]?.gain || 0.62;
    this.track = track;
    const T = (this.T = TRACKS[track]);
    this.step = 0;
    this.bar = 0;
    const N = T.form.length - 1,
      all = T.form.map((_, i) => i);
    this.order = from > 0 && from < N ? [...all.slice(from, N), ...all.slice(1, from), N] : all;
    this.at = 0;
    this.sec = this.order[0];
    this.secBar = 0;
    this.t = at;
    this.sl = 60 / T.bpm / 4;
    this.playing = true;
    this.lastLead = 0;
    this.dl.delayTime.setValueAtTime(this.sl * 3, at);
    this.dr.delayTime.setValueAtTime(this.sl * 3, at);
    this.setFilters();
  }
  setFilters() {
    const [bars, , a, b] = this.T.form[this.sec],
      t = this.t,
      end = t + bars * 16 * this.sl,
      sw = (n, k0, k1) => {
        for (const f of [this.ch[n].a, this.ch[n].b]) {
          f.frequency.cancelScheduledValues(t);
          f.frequency.setValueAtTime(Math.max(60, a * k0), t);
          f.frequency.exponentialRampToValueAtTime(Math.max(60, b * k1), end);
        }
      };
    sw('arp', 1, 1);
    sw('pad', 0.85, 0.85);
    for (const [n, f] of [
      ['bass', 1400],
      ['lead', 2600],
      ['bell', 6500],
      ['drone', 420],
      ['top', 5200],
      ['stab', 2400]
    ])
      for (const q of [this.ch[n].a, this.ch[n].b]) q.frequency.setValueAtTime(f, t);
  }
  // programma tutto ciò che cade prima di "until"
  run(until) {
    while (this.playing && this.t < until) {
      if (this.step % 8 === 0) this.now = this.want;
      const T = this.T,
        F = T.form[this.sec],
        M = this.now,
        P = this.parts(F),
        on = p => P.has(p),
        st = this.step,
        t = this.t,
        sl = this.sl,
        ch = C[T.prog[this.bar % T.prog.length]],
        R = this.R,
        fill = this.secBar === F[0] - 1 && st >= 8;
      if (on('arp') && T.arp) {
        const k = T.arp[st];
        if (k >= 0) this.pluck(t, ch[1][k] + T.oct, sl * 1.1, (st % 4 === 0 ? 0.42 : 0.31) * (0.9 + R() * 0.2));
      }
      if (on('koto') && T.koto && (st % 4 === 0 ? R() < 0.42 : R() < 0.11)) {
        const m = T.koto[Math.floor(R() * T.koto.length)];
        this.kotoN(t + R() * 0.012, m, 0.5 + R() * 0.3);
        if (R() < 0.18) this.kotoN(t + sl * 0.5, m + (R() < 0.5 ? 0 : 12), 0.3);
      }
      if (on('bass') && T.bass[st])
        this.bassN(t, ch[0] + (T.bass[st] === 2 ? 12 : 0) + (ch[0] < 30 ? 12 : 0), sl * (T.koto ? 9 : T.drive ? 0.9 : 1.6), T.koto ? 0.5 : 0.46);
      if (st === 0 && on('pad') && (this.bar % T.prog.length === 0 || T.prog[this.bar % T.prog.length] !== T.prog[(this.bar - 1) % T.prog.length])) {
        let n = 1;
        while (n < 4 && T.prog[(this.bar + n) % T.prog.length] === T.prog[this.bar % T.prog.length] && (this.bar + n) % T.prog.length) n++;
        for (const m of ch[1].slice(1, 5)) this.padN(t, m, sl * 16 * n * 0.98, 0.1);
      }
      if (st === 0 && this.secBar % 4 === 0 && on('drone')) {
        const f = mtof(ch[0] < 30 ? ch[0] + 12 : ch[0]),
          len = sl * 64,
          e = this.env(t, 1.6, 0.3, 1, 0.9, 0.8, len * 0.97);
        e.connect(this.ch.drone.in);
        for (const d of [-9, 8]) this.osc('sawtooth', f, d, t, t + len + 3, e);
        gone(this.osc('triangle', f / 2 < 25 ? f : f / 2, 0, t, t + len + 3, e), e);
      }
      const pos = (this.bar % 8) * 16 + st;
      if (on('stab') && T.stab?.[st]) this.stabN(t, ch[1].slice(2, 5), sl * 1.6, 0.24);
      if (this.low < 2) {
        // con la polizia dietro: due note a un semitono, come un allarme
        if (M.chase) st % 2 === 0 && this.topN(t, ch[0] + (ch[0] < 30 ? 48 : 36) + (st % 8 < 4 ? 0 : 1), sl * 1.5, st % 4 ? 0.3 : 0.45);
        else if (this.live || M.last) {
          const k = (T.top || TOP)[st];
          if (k >= 0) this.topN(t, ch[1][k] + (T.oct ? 12 : 24), sl * 1.2, 0.42, 'sawtooth');
        }
      }
      const tune = on('lead2') ? T.lead2 : on('lead') ? T.lead : null;
      if (tune)
        for (const [s, m, l] of tune)
          if (s === pos) {
            this.leadN(t, m, l * sl * 0.96, 0.22, this.lastLead);
            this.lastLead = m;
          }
      if (on('bell')) for (const [s, m] of T.bell) if (s === pos) this.bellN(t, m, 0.5);
      if (on('heart') && T.kick[st]) this.kickN(t, T.kick[st], true);
      if (on('taiko') && T.taiko?.[st]) this.tomN(t, st % 6 ? 104 : 78, 0.6 * T.taiko[st]);
      if (on('drums')) {
        if (T.beat[st] && !(fill && T.snare)) this.kickN(t, T.beat[st], false);
        if (T.snare && T.snare[st]) this.snareN(t, T.snare[st]);
        const hot = M.last || M.chase,
          hat = Math.max(T.hat ? T.hat[st] : 0, hot ? [0.7, 0.3, 0.9, 0.4][st % 4] : 0);
        if (hat) this.nz(t, 0.09, 'highpass', 7800, 0.7, 0.13 * hat, st % 4 === 2 ? 0.07 : 0.03, this.drum);
        // i brani lenti senza cassa sui quarti prendono passo quando la situazione si scalda
        if (hot && st % 4 === 0 && !T.beat[st]) this.kickN(t, 0.8, false);
        if (hot && !T.snare && st % 8 === 4) this.snareN(t, 0.8);
        if (M.chase && [3, 6, 11, 14].includes(st)) this.tomN(t, st % 2 ? 96 : 128, 0.42);
        if (fill && st % 2 === 0) this.tomN(t, [210, 170, 140, 110][(st - 8) >> 1], 0.62);
      }
      this.t += sl;
      if (++this.step === 16) {
        this.step = 0;
        this.bar++;
        if (++this.secBar === F[0]) {
          this.secBar = 0;
          if (++this.at === this.order.length) {
            this.playing = false;
            this.ended = true;
          } else {
            this.sec = this.order[this.at];
            this.setFilters();
          }
        }
      }
    }
  }
}
