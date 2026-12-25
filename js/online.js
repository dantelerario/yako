// Partite in rete: messaggi, stanza, guardie e ladri, frasi pronte.

import { fit, rate } from './classes.js';
import { DISTRICTS, rng } from './config.js';
import { flip, pads } from './flow.js';
import { startRace, wireCar } from './grid.js';
import { roles } from './heist.js';
import { yen } from './hud.js';
import { KOBAN } from './layout.js';
import { MAX, cleanName } from './net.js';
import { Vehicle } from './player.js';
import { rivals } from './race.js';
import { announced } from './rejoin.js';
import { save, store } from './save.js';
import { $, G, TEST, mates, my, net, player, sound } from './state.js';
import { startCity, zoneAt } from './town.js';

export function addMate(p) {
  if (my.heist && !my.heist.roles[p.id]) return;
  if (my.heist?.isCop(p.id)) p = { ...p, veh: 'volante', sig: null, cop: true, paint: 0xf4f4f0 };
  const v = new Vehicle(p.veh);
  v.remote = true;
  v.place(0, -4000, 0);
  mates.set(p.id, { ...p, v });
  my.fleet.kind(v.kind, p.sig);
}
// wait: è caduto, non se n'è andato. L'auto la porta avanti il computer, e per un minuto può riprendersela
export function gone(id, name, wait) {
  const r = G.race?.racers.find(q => q.id === id);
  name = name || r?.name || mates.get(id)?.name;
  if (name && !(wait && r?.isAI)) my.hud.toast(wait && r ? `${name} è caduto: ha un minuto per rientrare` : `${name} è uscito`, 'bad');
  mates.delete(id);
  if (r && !r.out) {
    r.isAI = true;
    if (net.role === 'host' && !r.finish) {
      r.kind = 'ai';
      r.ai = null;
      r.v.remote = false;
      r.v.W = null;
      wireCar(r.v, r);
    }
  }
}
// ---- guardie e ladri
let turn = Math.floor(Math.random() * 2);
export function heistMsg(m) {
  const who = mates.get(m.i)?.name || net.players.find(p => p.id === m.i)?.name || 'Qualcuno',
    mine = !m.i || m.i === net.me;
  if (m.k === 'sacco') {
    if (!my.heist.took(m.n | 0)) return;
    my.hud.toast(`${mine ? 'Hai preso' : who + ' ha preso'} un sacco, ${my.heist.k} su ${my.heist.goalB}`, my.heist.cop ? 'bad' : 'cash');
    sound.ui(my.heist.cop ? 'late' : 'done');
  } else {
    my.heist.jail++;
    my.hud.toast(`${mine ? 'Ti hanno arrestato' : who + ' è stato arrestato'}, ${my.heist.jail} su ${my.heist.goalA}`, my.heist.cop ? 'cash' : 'bad');
    sound.ui(my.heist.cop ? 'done' : 'late');
  }
}
export function heistEnd(w) {
  if (!my.heist || my.heist.over) return;
  my.heist.over = w;
  if (net.role === 'host') net.tell({ k: 'fine', w, a: my.heist.jail, b: my.heist.k });
  if (G.over) return;
  G.over = true;
  pads(false);
  $('hud').classList.remove('on');
  my.hud.trial(null);
  sound.siren(0);
  $('nab').className = '';
  const win = w === my.heist.role,
    prize = win ? 1200 : 300;
  save.yen += prize;
  my.hud.money(save.yen);
  store();
  sound.ui(win ? 'done' : 'late');
  my.menus.duel({
    title: w === 'G' ? 'Vincono le guardie' : 'Vincono i ladri',
    text:
      `${my.heist.jail} ${my.heist.jail === 1 ? 'arresto' : 'arresti'} su ${my.heist.goalA}, ${my.heist.k} ` +
      `${my.heist.k === 1 ? 'sacco' : 'sacchi'} su ${my.heist.goalB}. Premio ${yen(prize)}` +
      `. Alla prossima partita i ruoli cambiano.`,
    next: net.role === 'host' ? 'Torna alla stanza' : 'Aspetta nella stanza',
    other: 'Esci'
  });
}
export function heistStep(dt) {
  const H = my.heist,
    now = net.now(),
    t = H.time(now);
  if (H.over) return;
  const cops = [...mates.values()].filter(m => m.cop && m.v.net).map(m => m.v.pos);
  if (t > 0 && !G.jailed) {
    const e = H.me(dt, player, cops);
    if (e === 'sacco') {
      const m = { k: 'sacco', n: H.k };
      heistMsg(m);
      net.tell(m);
    } else if (e === 'preso') {
      heistMsg({ k: 'preso' });
      net.tell({ k: 'preso' });
      jailed();
    }
  }
  if (net.role === 'host') {
    const w = H.verdict(t);
    if (w) return heistEnd(w);
    const L = net.players.filter(p => H.roles[p.id] === 'L').length,
      C = net.players.filter(p => H.roles[p.id] === 'G').length;
    if (!L || !C) return heistEnd(L ? 'L' : 'G');
  }
  if (H.cop && (H.radio = (H.radio ?? 6) - dt) < 0) {
    H.radio = 14;
    const L = [...mates.values()].filter(m => !m.cop && m.v.net);
    if (L.length) {
      const m = L[Math.floor(Math.random() * L.length)],
        D = DISTRICTS[zoneAt(m.v.pos.x, m.v.pos.z)];
      if (D && Math.hypot(m.v.pos.x - player.pos.x, m.v.pos.z - player.pos.z) > 200)
        my.hud.say('Radio polizia', `${m.name} avvistato in zona ${D.name}.`, 4500);
    }
  }
}
// arrestato online: qualche secondo fermo, poi si riparte lontano dalle guardie
function jailed() {
  G.jailed = 1;
  const e = $('nab');
  $('nabT').textContent = 'Arrestato';
  e.className = 'on quick';
  setTimeout(
    () => {
      if (!my.heist || my.heist.over) return;
      flip(() => {
        if (!my.heist || G.state !== 'city') return;
        e.className = '';
        const h = my.heist.away([{ x: KOBAN.x, z: KOBAN.z }, ...[...mates.values()].filter(m => m.cop && m.v.net).map(m => m.v.pos)]);
        player.place(h.x, h.z, h.yaw);
        player.boost = 0.5;
        my.heist.free = 6;
        my.views[0].snap = true;
        G.jailed = 0;
        my.hud.toast('Evaso! Riprendi da qui', 'good');
      }, 320);
    },
    TEST ? 60 : 2300
  );
}
export function hostStart(s) {
  // l'arbitro compone la griglia e dà il via
  if (s.mode === 'guardie') {
    if (net.players.length < 2) {
      my.menus.note?.('Per guardie e ladri serve almeno un altro giocatore.');
      return;
    }
    net.live = 'gara';
    const cfg = {
        mode: 'guardie',
        roles: roles(
          net.players.map(p => p.id),
          turn++
        ),
        seed: (Math.random() * 1e9) | 0
      },
      at = performance.now() + 5500;
    net.tell({ k: 'start', cfg, at });
    return startCity('guardie', { ...cfg, at });
  }
  net.live = s.mode === 'citta' ? 'citta' : 'gara';
  if (s.mode === 'citta') {
    net.tell({ k: 'start', cfg: { mode: 'citta' } });
    return startCity(true);
  }
  const seed = (Math.random() * 1e9) | 0,
    R = rng(seed),
    hum = net.players.map(p => ({ ...p })).sort(() => R() - 0.5),
    ai = rivals(Math.max(0, Math.min(s.ai, ['accelerazione', 'streetx'].includes(s.mode) ? 4 : MAX) - hum.length), [], R, s.diff).map(a => ({
      ...a,
      ai: true
    })),
    grid = [...ai, ...hum],
    boss = net.players.find(p => p.id === net.me) || net.players[0],
    cls = rate(boss.veh).cls,
    at = performance.now() + 5200;
  // le auto le decide chi ha creato la stanza: ognuno la sua, tutte nella sua classe, tutte uguali alla sua
  for (const e of grid) {
    if (s.cars === 'uguali') {
      if (e.veh !== boss.veh) e.sig = '0000000';
      e.veh = boss.veh;
    }
    e.prep = s.cars === 'classe' ? fit(e.veh, cls, e.ai ? R() : 0.5, !e.ai) : null;
  }
  const cfg = {
    mode: s.mode,
    traps: s.traps !== false,
    track: s.track,
    rev: !!s.rev,
    laps: s.laps,
    diff: s.diff,
    seed,
    grid: grid.map(e => ({
      id: e.id,
      name: e.name,
      veh: e.veh,
      paint: e.paint,
      neon: e.neon,
      sig: e.sig,
      skin: e.skin || null,
      ai: !!e.ai,
      prep: e.prep
    }))
  };
  net.tell({ k: 'start', cfg, at });
  announced({ cfg, at });
  startRace({ ...cfg, at, grid: grid.map(e => ({ ...e, isAI: !!e.ai, kind: e.ai ? 'ai' : e.id === net.me ? 'human' : 'remote' })) });
}
// ---- due parole online
export const PHRASES = ['Ciao!', 'Bella mossa!', 'Scusa, scivolava', 'Aspettatemi', 'Ancora una?', 'Ci vediamo al traguardo'];
let saidT = 0;
export function phrase(n) {
  if (!net.on || !PHRASES[n] || performance.now() - saidT < 1200) return;
  saidT = performance.now();
  net.tell({ k: 'frase', n });
  my.hud.say(cleanName(save.name || 'Tu'), PHRASES[n], 2600);
}
