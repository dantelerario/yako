// Suoni di gioco: pioggia, motore, acqua sotto le gomme, traffico, clacson, tuoni, urti, interfaccia. E la radio.

import { clamp, rng } from './config.js';
import { Music, calm, gone } from './music.js';
import { TRACKS } from './songs.js';

export class Sound {
  constructor() {
    this.on = false;
    this.vol = { music: 0.7, fx: 0.8 };
    this.station = 0;
    this.lite = 0;
    this.onStation = () => {};
    this.next = null; // in gara: chi viene dopo quando un brano finisce, [brano, sezione]
  }
  init() {
    if (this.ctx) return this.resume();
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const c = (this.ctx = new AC({ latencyHint: 'balanced' })),
      g = v => {
        const n = c.createGain();
        n.gain.value = v;
        return n;
      };
    this.master = g(0.9);
    const lim = c.createDynamicsCompressor();
    lim.threshold.value = -5;
    lim.ratio.value = 12;
    lim.attack.value = 0.003;
    lim.release.value = 0.16;
    this.mud = c.createBiquadFilter();
    this.mud.type = 'lowpass';
    this.mud.frequency.value = 21000;
    this.mud.Q.value = 0.4;
    this.master.connect(this.mud);
    this.mud.connect(lim);
    lim.connect(c.destination);
    this.lim = lim;
    this.mBus = g(this.vol.music);
    this.fBus = g(this.vol.fx);
    this.mBus.connect(this.master);
    this.fBus.connect(this.master);
    this.radio = g(1);
    this.radio.connect(this.mBus);
    this.music = new Music(c, this.radio);
    const R = rng(12),
      len = c.sampleRate * 5,
      buf = (this.rainBuf = c.createBuffer(2, len, c.sampleRate));
    for (let k = 0; k < 2; k++) {
      const d = buf.getChannelData(k);
      let b0 = 0,
        b1 = 0,
        b2 = 0;
      for (let i = 0; i < len; i++) {
        const w = R() * 2 - 1;
        b0 = 0.997 * b0 + w * 0.03;
        b1 = 0.95 * b1 + w * 0.09;
        b2 = 0.6 * b2 + w * 0.28;
        d[i] = (b0 + b1 + b2) * 0.42;
      }
      for (let n = 0; n < 2400; n++) {
        const s = Math.floor(R() * (len - 900)),
          a = 0.1 + R() * R() * 0.5,
          f = 900 + R() * 5200,
          L = 90 + R() * 500;
        for (let i = 0; i < L; i++) d[s + i] += Math.sin((i / c.sampleRate) * f * 6.283) * a * Math.exp((-i / L) * 6);
      }
      for (let i = 0; i < 4000; i++) {
        const t = i / 4000;
        d[i] = d[i] * t + d[len - 4000 + i] * (1 - t);
      }
    }
    const loop = (b, dst, end) => {
        const s = c.createBufferSource();
        s.buffer = b;
        s.loop = true;
        if (end) s.loopEnd = end;
        s.connect(dst);
        s.start();
        return s;
      },
      bq = (t, f, q = 0.7) => {
        const n = c.createBiquadFilter();
        n.type = t;
        n.frequency.value = f;
        n.Q.value = q;
        calm(n.frequency);
        return n;
      };
    this.bq = bq;
    const E = len / c.sampleRate - 4000 / c.sampleRate;
    this.rainF = bq('lowpass', 9000);
    this.rainG = g(0.3);
    this.rainF.connect(this.rainG);
    this.rainG.connect(this.fBus);
    loop(buf, this.rainF, E);
    this.roofF = bq('bandpass', 620, 0.8);
    this.roofG = g(0);
    this.roofF.connect(this.roofG);
    this.roofG.connect(this.fBus);
    loop(buf, this.roofF, E).playbackRate.value = 0.55;
    // motore: seghe intonate ai giri, sibilo elettrico, fondo di scarico
    this.eng = { g: g(0), f: bq('lowpass', 400, 2.5) };
    this.eng.o = [
      ['sawtooth', 1, 0.34],
      ['sawtooth', 1.503, 0.2],
      ['square', 0.5, 0.3],
      ['triangle', 2.01, 0.16]
    ].map(([t, k, v]) => {
      const o = c.createOscillator(),
        a = g(v);
      o.type = t;
      calm(o.frequency);
      o.connect(a);
      a.connect(this.eng.f);
      o.start();
      return { o, k };
    });
    this.eng.f.connect(this.eng.g);
    this.eng.g.connect(this.fBus);
    this.eng.w = c.createOscillator();
    this.eng.w.type = 'sine';
    calm(this.eng.w.frequency);
    this.eng.wg = g(0);
    this.eng.w.connect(this.eng.wg);
    this.eng.wg.connect(this.fBus);
    this.eng.w.start();
    this.wet = { f: bq('bandpass', 2400, 0.5), g: g(0) };
    this.wet.f.connect(this.wet.g);
    this.wet.g.connect(this.fBus);
    loop(buf, this.wet.f, E).playbackRate.value = 1.3;
    this.skid = { f: bq('bandpass', 980, 3.5), g: g(0) };
    this.skid.f.connect(this.skid.g);
    this.skid.g.connect(this.fBus);
    loop(buf, this.skid.f, E).playbackRate.value = 1.9;
    this.bst = { f: bq('highpass', 1200, 1), g: g(0) };
    this.bst.f.connect(this.bst.g);
    this.bst.g.connect(this.fBus);
    loop(buf, this.bst.f, E).playbackRate.value = 1.6;
    this.train = { f: bq('lowpass', 240, 1.2), g: g(0) };
    this.train.f.connect(this.train.g);
    this.train.g.connect(this.fBus);
    loop(buf, this.train.f, E).playbackRate.value = 0.7;
    this.pass = Array.from({ length: 4 }, () => {
      const f = bq('bandpass', 900, 0.6),
        v = g(0),
        p = c.createStereoPanner(),
        o = c.createOscillator(),
        og = g(0.05);
      o.type = 'sawtooth';
      o.frequency.value = 62;
      calm(o.frequency);
      o.connect(og);
      og.connect(f);
      loop(buf, f, E).playbackRate.value = 0.8 + Math.random() * 0.4;
      o.start();
      f.connect(v);
      v.connect(p);
      p.connect(this.fBus);
      return { f, v, p, o };
    });
    this.on = true;
    this.timer = setInterval(() => this.pump(), 60);
    this.tune(this.station, true);
  }
  resume() {
    const s = this.ctx?.state;
    if (s && s !== 'running' && s !== 'closed') this.ctx.resume()?.catch?.(() => {});
  } // 'interrupted' su iPhone, dopo una chiamata
  // tempo rallentato: tutto si fa ovattato
  slow(k) {
    if (!this.ctx || Math.abs(k - (this.sk ?? 1)) < 0.02) return;
    this.sk = k;
    this.mud.frequency.setTargetAtTime(k > 0.98 ? 21000 : 420 + 5000 * k * k, this.ctx.currentTime, 0.04);
  }
  whirr() {
    this.burst(0.9, 'bandpass', 3600, 3, 0.26, 700);
    this.tone(1400, 0.8, 0.035, 'sawtooth', 260);
  }
  tap() {
    if (!this.ctx) return null;
    if (!this.rec) {
      this.rec = this.ctx.createMediaStreamDestination();
      this.lim.connect(this.rec);
    }
    return this.rec.stream;
  } // per i videoclip
  suspend() {
    this.ctx?.state === 'running' && this.ctx.suspend();
  }
  setVol(k, v) {
    this.vol[k] = v;
    if (!this.ctx) return;
    (k === 'music' ? this.mBus : this.fBus).gain.setTargetAtTime(v, this.ctx.currentTime, 0.05);
  }
  tune(i, quiet, from = 0) {
    // 0..n-1 stazioni, n = radio spenta
    this.station = (i + TRACKS.length + 1) % (TRACKS.length + 1);
    if (!this.ctx) {
      this.onStation(this.station);
      return;
    }
    const t = this.ctx.currentTime;
    if (!quiet) this.burst(0.28, 'bandpass', 2600, 0.8, 0.16);
    const off = this.station === TRACKS.length;
    this.music.out.gain.cancelScheduledValues(t);
    this.music.out.gain.setTargetAtTime(0, t, 0.03);
    const old = this.music;
    setTimeout(() => old.free(), 700);
    this.music = new Music(this.ctx, this.radio, this.lite);
    this.music.live = old.live;
    if (!off) {
      this.music.out.gain.setValueAtTime(0, t);
      this.music.out.gain.linearRampToValueAtTime(1, t + (quiet ? 1.6 : 0.5));
      this.music.start(this.station, t + (quiet ? 0.3 : 0.32), from);
    }
    this.onStation(this.station);
  }
  // l'orologio dell'audio che resta indietro su quello vero vuol dire buchi nel suono: si alleggerisce la musica prima che sparisca
  keep(t) {
    const n = performance.now(),
      g = this.clk,
      d = g ? n - g.n : 0;
    if (g && d < 1500) return;
    this.clk = { n, t };
    if (!g || d > 4000 || document.hidden) return;
    this.behind = ((t - g.t) * 1000) / d < 0.94 ? (this.behind || 0) + 1 : Math.max(0, (this.behind || 0) - 0.5);
    if (this.behind >= 2 && this.lite < 2) {
      this.behind = 0;
      this.music.ease(++this.lite);
    }
  }
  pump() {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime,
      m = this.music;
    this.keep(t);
    if (m.playing) {
      if (m.t < t + 0.01) m.t = t + 0.04;
      m.run(t + (document.hidden ? 1.5 : 0.5));
    } else if (m.ended) {
      if (t < m.t + (this.next ? 0.1 : 2.2)) return;
      m.ended = false;
      const n = this.next?.();
      if (n) this.tune(n[0], true, n[1]);
      else this.tune((this.station + 1) % TRACKS.length, true);
    }
  }
  stationName() {
    return this.station === TRACKS.length ? ['--.-', 'Solo pioggia'] : [TRACKS[this.station].freq, TRACKS[this.station].name];
  }

  burst(len, type, f, q, v, f2, dst, pan = 0) {
    if (!this.ctx) return;
    const c = this.ctx,
      t = c.currentTime,
      s = c.createBufferSource();
    s.buffer = this.rainBuf;
    const b = this.bq(type, f, q),
      g = c.createGain(),
      p = c.createStereoPanner();
    p.pan.value = pan;
    if (f2) b.frequency.exponentialRampToValueAtTime(f2, t + len);
    g.gain.setValueAtTime(v * 2.4, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + len);
    s.connect(b);
    b.connect(g);
    g.connect(p);
    p.connect(dst || this.fBus);
    s.start(t, Math.random() * 3);
    s.stop(t + len + 0.02);
    gone(s, b, g, p);
  }
  tone(f, len, v, type = 'sine', f2, at = 0, pan = 0) {
    if (!this.ctx) return;
    const c = this.ctx,
      t = c.currentTime + at,
      o = c.createOscillator(),
      g = c.createGain(),
      p = c.createStereoPanner();
    p.pan.value = pan;
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + len);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(v, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0008, t + len);
    o.connect(g);
    g.connect(p);
    p.connect(this.fBus);
    o.start(t);
    o.stop(t + len + 0.03);
    gone(o, g, p);
  }
  crash(k) {
    const v = clamp(k / 14, 0.12, 1);
    this.burst(0.3, 'lowpass', 1500, 0.8, 0.55 * v, 180);
    this.tone(92, 0.24, 0.6 * v, 'sine', 38);
    this.tone(410 + Math.random() * 260, 0.16, 0.1 * v, 'square', 190);
    if (v > 0.45)
      for (let i = 0; i < 4; i++) this.tone(1500 + Math.random() * 2600, 0.12, 0.035 * v, 'triangle', 0, 0.04 + i * 0.045, Math.random() - 0.5);
  }
  horn(v = 0.1, pan = 0, lo = 0) {
    for (const f of lo ? [262, 330] : [415, 523]) this.tone(f, 0.38, v, 'sawtooth', f * 0.995, 0, pan);
  }
  thunder(d) {
    if (!this.ctx) return;
    const c = this.ctx,
      t = c.currentTime + d,
      s = c.createBufferSource();
    s.buffer = this.rainBuf;
    s.playbackRate.value = 0.32;
    const f = this.bq('lowpass', 420, 0.6),
      g = c.createGain();
    f.frequency.setValueAtTime(520, t);
    f.frequency.exponentialRampToValueAtTime(70, t + 5);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(1.0, t + 0.12);
    g.gain.setTargetAtTime(0.35, t + 0.2, 0.25);
    g.gain.linearRampToValueAtTime(0.8, t + 1.1);
    g.gain.setTargetAtTime(0, t + 1.3, 1.1);
    s.connect(f);
    f.connect(g);
    g.connect(this.fBus);
    s.start(t);
    s.stop(t + 7);
    gone(s, f, g);
  }
  ui(k) {
    if (k === 'ok') {
      this.tone(659, 0.09, 0.09, 'square');
      this.tone(988, 0.16, 0.09, 'square', 0, 0.08);
    } else if (k === 'take') {
      [523, 659, 784].forEach((f, i) => this.tone(f, 0.12, 0.09, 'square', 0, i * 0.07));
    } else if (k === 'done') {
      [587, 740, 880, 1175].forEach((f, i) => this.tone(f, 0.22, 0.1, 'square', 0, i * 0.09));
    } else if (k === 'late') {
      this.tone(330, 0.2, 0.09, 'square');
      this.tone(247, 0.34, 0.09, 'square', 0, 0.16);
    } else if (k === 'near') this.tone(1175, 0.1, 0.06, 'triangle', 1568);
    else if (k === 'zone') {
      this.tone(440, 0.5, 0.05, 'triangle');
      this.tone(660, 0.7, 0.05, 'triangle', 0, 0.12);
    } else this.tone(880, 0.05, 0.06, 'square');
  }
  // sirena: ululato continuo che sale e scende, più forte quando la volante si avvicina
  siren(v, pan = 0, quick = 0) {
    if (!this.ctx || (!this.sir && v <= 0)) return;
    const c = this.ctx,
      t = c.currentTime;
    if (!this.sir) {
      const o = c.createOscillator(),
        o2 = c.createOscillator(),
        l = c.createOscillator(),
        lg = c.createGain(),
        f = this.bq('lowpass', 1500, 0.8),
        g = c.createGain(),
        p = c.createStereoPanner();
      o.type = 'sawtooth';
      o2.type = 'square';
      o.frequency.value = 660;
      o2.frequency.value = 664;
      l.type = 'triangle';
      l.frequency.value = 0.3;
      lg.gain.value = 230;
      l.connect(lg);
      lg.connect(o.frequency);
      lg.connect(o2.frequency);
      g.gain.value = 0;
      o.connect(f);
      o2.connect(f);
      f.connect(g);
      g.connect(p);
      p.connect(this.fBus);
      o.start();
      o2.start();
      l.start();
      this.sir = { o, o2, l, g, p, f };
    }
    const S = this.sir;
    S.g.gain.setTargetAtTime(v * 0.085, t, 0.12);
    S.p.pan.setTargetAtTime(clamp(pan, -0.9, 0.9), t, 0.1);
    S.l.frequency.setTargetAtTime(quick ? 1.6 : 0.3, t, 0.2);
    S.f.frequency.setTargetAtTime(700 + v * 1500, t, 0.15);
    if (v <= 0) {
      this.sir = null;
      setTimeout(() => {
        for (const k of ['o', 'o2', 'l']) S[k].stop();
        S.p.disconnect();
      }, 900);
    }
  }
  thud(k) {
    const v = clamp(k / 16, 0.25, 1);
    this.tone(120, 0.2, 0.5 * v, 'sine', 46);
    this.burst(0.14, 'lowpass', 520, 0.8, 0.4 * v, 140);
  }
  yelp(pan) {
    const f = 420 + Math.random() * 260;
    this.tone(f, 0.13, 0.045, 'triangle', f * 1.5, 0, pan);
  }

  update(p, o) {
    // o: interno, traffico, distanza del treno, attivo
    if (!this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime,
      set = (a, v, k = 0.06) => a.setTargetAtTime(v, t, k),
      v = Math.abs(p.speed),
      sp = clamp(v / 46, 0, 1.4),
      A = o.active ? 1 : 0;
    const f = 34 + p.rpm * 112 + p.gear * 2.5;
    for (const q of this.eng.o) set(q.o.frequency, f * q.k, 0.04);
    set(this.eng.f.frequency, 170 + p.rpm * 900 + p.throttle * 900, 0.08);
    set(this.eng.g.gain, A * (0.085 + p.throttle * 0.115 + p.rpm * 0.05), 0.07);
    set(this.eng.w.frequency, 320 + v * 34, 0.08);
    set(this.eng.wg.gain, A * (0.005 + 0.014 * p.throttle) * Math.min(1, v / 12));
    set(this.rainF.frequency, o.inside ? 2400 : 9500);
    set(this.rainG.gain, (o.inside ? 0.2 : 0.34) * (o.rain ?? 1));
    set(this.roofG.gain, o.inside ? 0.55 : 0.1);
    set(this.wet.g.gain, A * Math.pow(sp, 1.3) * 0.42);
    set(this.wet.f.frequency, 1500 + sp * 2600);
    set(this.skid.g.gain, A * p.slip * Math.min(1, v / 14) * 0.95, 0.04);
    set(this.bst.g.gain, A * (p.boosting ? 0.34 : 0), 0.12);
    set(this.bst.f.frequency, p.boosting ? 2600 : 900, 0.5);
    set(this.train.g.gain, clamp(1 - o.train / 70, 0, 1) ** 2 * 1.5, 0.15);
    const near = o.cars
        .filter(c => c.ok && c.v > 1)
        .map(c => [Math.hypot(c.x - p.pos.x, c.z - p.pos.z), c])
        .filter(q => q[0] < 45)
        .sort((a, b) => a[0] - b[0])
        .slice(0, 4),
      s = Math.sin(o.yaw),
      c = Math.cos(o.yaw);
    this.pass.forEach((h, i) => {
      const q = near[i];
      if (!q) {
        set(h.v.gain, 0, 0.12);
        return;
      }
      const [d, a] = q,
        rel = Math.hypot(a.v * Math.sin(a.yaw) - p.vel.x, a.v * Math.cos(a.yaw) - p.vel.z),
        l = (a.x - p.pos.x) * c - (a.z - p.pos.z) * s;
      set(h.v.gain, clamp(1 - d / 45, 0, 1) ** 2 * (0.1 + Math.min(0.55, rel * 0.02)), 0.09);
      set(h.f.frequency, 380 + rel * 42, 0.1);
      set(h.p.pan, clamp(-l / 12, -0.9, 0.9), 0.09);
      set(h.o.frequency, 48 + a.v * 3.4, 0.1);
    });
  }
}
