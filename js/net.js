// Multiplayer: stanze con codice, collegamento diretto fra browser (WebRTC) tramite PeerJS.
// Chi crea la stanza fa da arbitro: riceve lo stato di tutti e lo ridistribuisce, muove gli avversari e decide l'ordine d'arrivo.
// Chi entra riceve una chiave: se cade o ricarica la pagina, con quella ritrova il suo posto per un minuto.

import { cleanSkin } from './livery.js';
import { cleanSig } from './tuning.js';
import { inCity } from './world.js';

const LIB = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js',
  PRE = 'yako-corse-v6-',
  ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const MAX = 8,
  VERSION = 6,
  WAIT = 60000; // per quanto si tiene il posto a chi è caduto
const MUTE = 9000, // senza sentire più niente dall'altra parte per tanto, il collegamento è caduto
  STILL = 5000, // in gara: chi tace per tanto lascia il volante al computer
  SEAT = 'yako.seat';
export const cleanName = s =>
  String(s || '')
    .replace(/[\u0000-\u001f<>]/g, '')
    .trim()
    .slice(0, 14) || 'Pilota';
const HUES = [0xb50f1c, 0x0d2f86, 0xe0a010, 0x0c6b5c, 0xe8e6df, 0x6a1f8a, 0xd2541a, 0x15171d],
  GLOW = [0x19dfff, 0xff2d7a, 0xffb020, 0x35ff9e, 0xb35cff, 0xff3b2a, 0xf4f0ff];
const num = (v, d = 0) => (Number.isFinite(v) ? v : d);
const secret = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join('');
// Il codice della stanza che prende il posto di una rimasta senza host. Lo ricavano tutti uguale: così, senza mettersi d'accordo,
// il primo che tocca «Riapri» la apre e gli altri ci entrano
export const heir = code => {
  let h = 2166136261;
  for (const c of 'erede' + code) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return Array.from({ length: 4 }, () => {
    const c = ABC[h % ABC.length];
    h = (Math.imul(h, 1103515245) + 12345) >>> 7;
    return c;
  }).join('');
};
// ---- il posto lasciato: resta scritto nel browser, così sopravvive a una pagina ricaricata o chiusa per sbaglio
const each = f => {
  for (const S of ['sessionStorage', 'localStorage'])
    try {
      f(globalThis[S]);
    } catch {
      /* memoria non disponibile in questa cornice */
    }
};
export function lastSeat() {
  let o = null;
  each(S => {
    if (o) return;
    const d = JSON.parse(S.getItem(SEAT));
    if (d && /^[A-Z0-9]{4}$/.test(d.code) && Date.now() - d.at < WAIT) o = { ...d, same: S === globalThis.sessionStorage };
  });
  return o;
}
export const dropSeat = () => each(S => S.removeItem(SEAT));

export class Net {
  constructor() {
    this.role = null;
    this.players = [];
    this.me = null;
    this.cb = {};
    this.off = 0;
    this.rtt = 0;
    this.best = 1e9;
    this.set = null;
    this.code = '';
    this.live = null;
    this.key = null;
    this.seats = new Map();
    this.keys = new Map();
    this.turn = 0; // cresce a ogni tentativo: quello che arriva da un tentativo lasciato perdere non conta più
  }
  get on() {
    return !!this.role;
  }
  now() {
    return performance.now() + this.off;
  } // orologio dell'arbitro
  load() {
    if (self.Peer) return Promise.resolve();
    if (!self.RTCPeerConnection) return Promise.reject(new Error('norct'));
    return (this.lib ||= new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = LIB;
      s.onload = () => (self.Peer ? res() : rej(new Error('lib')));
      s.onerror = () => {
        this.lib = null;
        rej(new Error('lib'));
      };
      document.head.append(s);
    }));
  }
  peer(id) {
    return new Promise((res, rej) => {
      let p;
      try {
        p = id ? new self.Peer(id, { debug: 0, ...(self.__YAKO_PEER || {}) }) : new self.Peer({ debug: 0, ...(self.__YAKO_PEER || {}) });
      } catch (e) {
        return rej(e);
      }
      const t = setTimeout(() => {
        p.destroy();
        rej(new Error('timeout'));
      }, 15000);
      p.on('open', () => {
        clearTimeout(t);
        res(p);
      });
      p.on('error', e => {
        clearTimeout(t);
        rej(e);
      });
    });
  }

  // want: il codice da prendere, quando si riapre una stanza. Se l'ha già preso un altro, l'errore è 'unavailable-id'
  async host(profile, set, want) {
    const turn = ++this.turn;
    await this.load();
    let p = want ? await this.peer(PRE + want) : null,
      code = want;
    for (let k = 0; k < 4 && !p; k++) {
      code = Array.from({ length: 4 }, () => ABC[Math.floor(Math.random() * ABC.length)]).join('');
      try {
        p = await this.peer(PRE + code);
      } catch (e) {
        if (e.type !== 'unavailable-id') throw e;
      }
    }
    if (!p) throw new Error('timeout');
    if (turn !== this.turn) {
      p.destroy();
      throw new Error('stop');
    }
    this.p = p;
    this.code = code;
    this.role = 'host';
    this.off = 0;
    this.me = 'p1';
    this.nid = 2;
    this.links = new Map();
    this.seats = new Map(); // chiave -> { id, prof, until }: chi è caduto e può tornare
    this.keys = new Map(); // giocatore -> la sua chiave
    this.players = [{ id: 'p1', ...profile }];
    this.set = set;
    this.p.on('connection', c => this.incoming(c));
    this.p.on('disconnected', () => {
      try {
        this.p?.reconnect();
      } catch {
        /* la stanza resta viva per chi è già dentro */
      }
    });
    this.p.on('error', e => {
      if (e.type !== 'peer-unavailable') this.cb.warn?.(e);
    });
    this.note();
    this.tm = setInterval(() => this.watch(), 1000);
    this.cb.lobby?.();
    return this.code;
  }
  // l'arbitro tiene d'occhio chi non si fa più sentire
  watch() {
    const n = performance.now();
    // se a fermarsi è stata questa pagina, gli altri non hanno colpa
    if (n - (this.seen || n) > 3000) for (const c of this.links.values()) c.heard = n;
    this.seen = n;
    for (const [k, s] of this.seats) if (n > s.until) this.seats.delete(k);
    if (this.live === 'gara') for (const [id, c] of this.links) if (n - c.heard > STILL) this.cb.silent?.(id);
    if (n - (this.noted || 0) > 5000) this.note();
  }
  // il posto di chi torna: quello lasciato da poco, oppure quello che risulta ancora occupato perché la caduta non si è ancora vista.
  // false: di là c'è ancora qualcuno che parla, forse la stessa pagina che si sta chiudendo
  seat(key) {
    if (typeof key !== 'string' || key.length < 16) return null;
    const s = this.seats.get(key),
      n = performance.now();
    if (s && n < s.until && this.players.length < MAX) {
      this.seats.delete(key);
      this.players.push(this.unique({ id: s.id, ...s.prof }));
      return s.id;
    }
    const old = [...this.keys].find(([id, k]) => k === key && this.links.has(id))?.[0];
    return old ? n - this.links.get(old).heard > (this.live === 'gara' ? 1000 : 4000) && old : null;
  }
  incoming(c) {
    let id = null;
    c.on('data', m => {
      if (!m || typeof m !== 'object') return;
      c.heard = performance.now();
      if (!id) {
        if (m.k !== 'hi') return;
        if (m.v !== VERSION) {
          c.send({ k: 'no', why: 'version' });
          return;
        }
        id = this.seat(m.key);
        if (id === false) {
          id = null;
          c.send({ k: 'no', why: 'busy' });
          return;
        }
        if (id) {
          const old = this.links.get(id);
          if (old) this.cb.silent?.(id); // la caduta non si era ancora vista: intanto guida il computer
          this.links.set(id, c);
          old?.close();
          c.send({ k: 'ok', id, code: this.code, key: m.key, back: true });
          this.lobby();
          this.cb.returned?.(this.players.find(p => p.id === id));
          return;
        }
        if (this.players.length + (this.live === 'gara' ? this.seats.size : 0) >= MAX) {
          c.send({ k: 'no', why: 'full' });
          return;
        }
        id = 'p' + this.nid++;
        this.links.set(id, c);
        this.keys.set(id, secret());
        this.players.push(this.unique({ id, ...this.prof(m.p) }));
        c.send({ k: 'ok', id, code: this.code, key: this.keys.get(id) });
        this.lobby();
        this.cb.joined?.(this.players[this.players.length - 1]);
        return;
      }
      if (m.k === 'ping') return c.open && c.send({ k: 'pong', t: m.t, h: performance.now() });
      if (m.k === 'ciao') return bye(true);
      if (m.k === 'again' || m.k === 'take') return this.cb.msg?.({ k: m.k, i: id });
      if (m.k === 'prof') {
        const q = this.players.find(p => p.id === id);
        if (q) this.unique(Object.assign(q, this.prof(m.p)));
        this.lobby();
        return;
      }
      if (m.k === 's') {
        this.cb.state?.(id, m.d, num(m.t));
        return;
      }
      if (['fin', 'horn', 'trap', 'sacco', 'preso', 'frase'].includes(m.k)) {
        const o = { ...m, i: id };
        this.all(o, id);
        this.cb.msg?.(o);
      }
    });
    // for good: ha salutato lui. Altrimenti è caduto, e il posto gli resta per un minuto
    const bye = good => {
      if (!id || this.links.get(id) !== c) return;
      this.links.delete(id);
      const q = this.players.find(p => p.id === id),
        key = this.keys.get(id),
        wait = !good && this.live === 'gara';
      this.players = this.players.filter(p => p.id !== id);
      if (!good && q) this.seats.set(key, { id, prof: this.prof(q), until: performance.now() + WAIT });
      this.all({ k: 'bye', i: id, w: wait ? 1 : 0 });
      this.lobby();
      this.cb.left?.(id, q?.name, wait);
    };
    c.on('close', () => bye());
    c.on('error', () => bye());
    c.on('iceStateChanged', s => {
      if (s === 'failed' || s === 'closed') bye();
    });
  }
  prof(p) {
    p = p && typeof p === 'object' ? p : {};
    return {
      name: cleanName(p.name),
      veh: String(p.veh || 'kuroi').slice(0, 10),
      paint: num(p.paint, 0xb50f1c) & 0xffffff,
      neon: num(p.neon, 0x19dfff) & 0xffffff,
      sig: cleanSig(p.sig),
      skin: cleanSkin(p.skin)
    };
  }
  to(id, m) {
    const c = this.links?.get(id);
    if (c?.open) c.send(m);
  }
  // in stanza ognuno ha una vernice e un neon diversi, per riconoscersi al volo
  unique(q) {
    for (const [k, list] of [
      ['paint', HUES],
      ['neon', GLOW]
    ]) {
      const used = this.players.filter(p => p !== q).map(p => p[k]);
      if (used.includes(q[k])) q[k] = list.find(c => !used.includes(c)) ?? q[k];
    }
    return q;
  }
  lobby() {
    this.all({ k: 'lobby', players: this.players, set: this.set, live: this.live });
    this.cb.lobby?.();
  }
  all(m, except) {
    for (const [id, c] of this.links || []) if (id !== except && c.open) c.send(m);
  }

  // key: la chiave di un posto già avuto. Ritorna true se l'arbitro l'ha riconosciuta
  async join(code, profile, key) {
    const turn = ++this.turn;
    await this.load();
    code = code.toUpperCase().replace(/[^A-Z0-9]/g, '');
    const p = await this.peer();
    if (turn !== this.turn) {
      p.destroy();
      throw new Error('stop');
    }
    this.p = p;
    this.code = code;
    return await new Promise((res, rej) => {
      const c = (this.c = this.p.connect(PRE + code, { reliable: false, serialization: 'json' })),
        t = setTimeout(() => rej(new Error('noroom')), 14000),
        fail = e => {
          clearTimeout(t);
          rej(e);
        };
      this.p.on('error', e => (e.type === 'peer-unavailable' ? fail(new Error('noroom')) : this.role ? this.cb.warn?.(e) : fail(e)));
      c.on('open', () => c.send({ k: 'hi', v: VERSION, p: profile, key }));
      c.on('data', m => {
        if (!m || typeof m !== 'object' || turn !== this.turn) return;
        this.heard = performance.now();
        if (m.k === 'no') return fail(new Error(m.why));
        if (m.k === 'ok') {
          clearTimeout(t);
          this.role = 'guest';
          this.me = m.id;
          this.key = String(m.key || '');
          this.note();
          this.sync();
          return res(!!m.back);
        }
        this.recv(m);
      });
      const lost = () => (this.role === 'guest' && this.c === c ? this.fell() : fail(new Error('noroom')));
      c.on('close', lost);
      c.on('error', lost);
      c.on('iceStateChanged', s => {
        if (s === 'failed') lost();
      });
    }).catch(e => {
      if (turn === this.turn) this.leave(true);
      throw e;
    });
  }
  // il collegamento è caduto da solo: chi ascolta decide se riprovare. last: quello che serve per farlo
  fell() {
    const last = this.last();
    this.leave(true);
    this.cb.lost?.(last);
  }
  last() {
    return { code: this.code, key: this.key, me: this.me, set: this.set, live: this.live, host: this.role === 'host' };
  }
  // si aggiorna mentre si gioca: da quando smette, il posto vale ancora un minuto
  note() {
    this.noted = performance.now();
    const d = { code: this.code, key: this.key, host: this.role === 'host', set: this.set, at: Date.now() };
    each(S => S.setItem(SEAT, JSON.stringify(d)));
  }
  // aspetta che l'orologio dell'arbitro sia noto: prima, una gara già in corso partirebbe al momento sbagliato
  async clock() {
    for (let k = 0; k < 60 && this.role && this.best > 1e8; k++) await new Promise(r => setTimeout(r, 50));
  }
  recv(m) {
    if (m.k === 'pong') {
      const r = performance.now() - m.t;
      if (r < this.best * 1.25) {
        this.best = Math.min(this.best, r);
        this.off = m.h + r / 2 - performance.now();
      }
      this.rtt = r;
      return;
    }
    if (m.k === 'lobby') {
      this.players = (m.players || []).slice(0, MAX).map(p => ({ id: String(p.id), ...this.prof(p) }));
      this.set = m.set;
      this.live = m.live || null;
      this.cb.lobby?.();
      return;
    }
    if (m.k === 'S') {
      for (const a of m.a || []) if (a[0] !== this.me) this.cb.state?.(a[0], a[1], num(a[2]));
      return;
    }
    this.cb.msg?.(m);
  }
  sync() {
    const f = () => this.c?.open && this.c.send({ k: 'ping', t: performance.now() });
    for (let k = 0; k < 6; k++) setTimeout(f, 60 + k * 180);
    let was = performance.now();
    this.tm = setInterval(() => {
      const n = performance.now();
      // la pagina è rimasta congelata (telefono bloccato, altra app): prima di darsi per persi si riprova a parlare
      if (n - was > 6000) this.heard = n;
      was = n;
      if (n - this.heard > MUTE) return this.fell();
      f();
      if (n - this.noted > 5000) this.note();
    }, 2500);
  }
  profile(p) {
    if (this.role === 'host') {
      Object.assign(this.players[0], this.prof(p));
      this.lobby();
    } else if (this.c?.open) this.c.send({ k: 'prof', p });
  }
  // stato della propria auto; l'arbitro manda il pacchetto con tutti
  state(d, t, bundle) {
    if (this.role === 'host') this.all({ k: 'S', a: bundle });
    else if (this.c?.open) this.c.send({ k: 's', d, t });
  }
  tell(m) {
    if (this.role === 'host') this.all({ ...m, i: m.i || this.me });
    else if (this.c?.open) this.c.send(m);
  }
  // soft: non è una scelta (caduta, pagina ricaricata), quindi non si saluta e il posto resta da riprendere
  leave(soft) {
    this.turn++;
    clearInterval(this.tm);
    const r = this.role;
    if (r) soft ? this.note() : dropSeat();
    this.role = null;
    try {
      if (r === 'host') this.all({ k: 'close' });
      if (r === 'guest' && !soft && this.c?.open) this.c.send({ k: 'ciao' });
      const { p, c } = this,
        shut = () => {
          c?.close();
          p?.destroy();
        };
      // chi saluta lascia al messaggio il tempo di partire
      if (soft && r !== 'host') shut();
      else setTimeout(shut, 120);
    } catch {
      /* già chiuso */
    }
    this.c = this.p = null;
    this.links = new Map();
    this.seats = new Map();
    this.players = [];
    this.code = '';
    this.key = null;
    this.best = 1e9;
    this.live = null;
  }
}

// Stato compatto di un'auto e inseguimento morbido di quella remota
const r2 = v => Math.round(v * 100) / 100,
  r3 = v => Math.round(v * 1000) / 1000;
export const pack = (v, r) => [
  r2(v.pos.x),
  r2(v.pos.z),
  r2(v.y),
  r3(v.yaw),
  r2(v.vel.x),
  r2(v.vel.z),
  r2(v.yawV),
  r2(v.steer),
  (v.brake ? 1 : 0) | (v.boosting ? 2 : 0) | (v.air > 0.05 ? 4 : 0) | (v.reverse ? 8 : 0) | (v.padT > 0 ? 16 : 0),
  r2(v.vy),
  r ? r2(r.prog) : 0,
  r ? r.lap : 0,
  r ? r.pts || 0 : 0
];
export function follow(v, dt, t) {
  // avvicina l'auto mostrata alla posizione prevista
  const n = v.net;
  if (!n) return;
  const d = n.d,
    age = Math.max(0, Math.min(0.45, t - n.t)),
    a = 0.5 * d[6] * age,
    c = Math.cos(a),
    s = Math.sin(a),
    vx = d[4] * c + d[5] * s,
    vz = d[5] * c - d[4] * s,
    x = d[0] + vx * age,
    z = d[1] + vz * age,
    fly = d[8] & 4,
    y = Math.max(-12, d[2] + (fly ? d[9] * age - 12 * age * age : 0));
  v.pos.x += d[4] * dt;
  v.pos.z += d[5] * dt;
  const e = Math.hypot(x - v.pos.x, z - v.pos.z),
    k = e > 14 ? 1 : 1 - Math.exp(-(6 + e * 2.2) * dt);
  v.pos.x += (x - v.pos.x) * k;
  v.pos.z += (z - v.pos.z) * k;
  const ty = d[3] + d[6] * Math.min(age, 0.25);
  let q = ty - v.yaw;
  q = Math.atan2(Math.sin(q), Math.cos(q));
  v.yaw += e > 14 ? q : q * (1 - Math.exp(-14 * dt));
  v.y += (y - v.y) * (e > 14 ? 1 : 1 - Math.exp(-16 * dt));
  v.gy = fly ? v.y - 0.7 : v.y;
  v.city = inCity(v.pos.x, v.pos.z, 3) && v.y < 0.6;
  v.slope =
    fly || (v.city && v.y < 0.05)
      ? 0
      : v.slope + (Math.max(-0.7, Math.min(0.7, d[9] / Math.max(5, Math.abs(v.speed)))) - v.slope) * Math.min(1, dt * 8);
  v.vel.set(d[4], 0, d[5]);
  v.speed = d[4] * Math.sin(v.yaw) + d[5] * Math.cos(v.yaw);
  v.side = d[4] * Math.cos(v.yaw) - d[5] * Math.sin(v.yaw);
  v.yawV = d[6];
  v.steer += (d[7] - v.steer) * Math.min(1, dt * 12);
  v.brake = d[8] & 1 ? 1 : 0;
  v.boosting = !!(d[8] & 2);
  v.reverse = !!(d[8] & 8);
  v.padT = d[8] & 16 ? 0.2 : 0;
  v.air = fly ? 0.2 : 0;
  v.slip = Math.max(0, Math.min(1, (Math.abs(v.side) - 2.6) / 5));
  v.roll += (Math.max(-0.13, Math.min(0.13, v.yawV * v.speed * 0.0062)) - v.roll) * Math.min(1, dt * 7);
  v.pitch += ((fly ? Math.max(-0.22, Math.min(0.26, -d[9] * 0.035)) : -Math.atan(v.slope)) - v.pitch) * Math.min(1, dt * 7);
  v.wheelA += (v.speed / 0.345) * dt;
  v.heaveV += (-v.heave * 170 - v.heaveV * 9) * dt;
  v.heave += v.heaveV * dt;
  v.hit = Math.max(0, v.hit - dt * 2);
}
