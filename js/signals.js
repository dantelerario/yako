// Messaggi che arrivano dalla rete: stanza, posizioni degli altri, via, trappole, arrivi e classifica.

import { finishRace } from './finale.js';
import { toLobby } from './flow.js';
import { startRace } from './grid.js';
import { cleanSkin } from './livery.js';
import { MAX, cleanName, pack } from './net.js';
import { PHRASES, addMate, gone, heistEnd, heistMsg } from './online.js';
import { cameBack, comeBack, giveUp, handBack, nothing, orphan, silent, takeSeat, tellRace } from './rejoin.js';
import { $, G, mates, my, net, player, sound } from './state.js';
import { startCity } from './town.js';
import { TRACKS } from './tracks.js';
import { cleanSig } from './tuning.js';
import { vehicle } from './vehicles.js';

export function listen() {
  $('againNo').onclick = giveUp;
  net.cb = {
    lobby: () => {
      my.menus.lobby();
      if (G.state === 'city' && my.heist) {
        for (const id of [...mates.keys()]) if (!net.players.some(p => p.id === id)) mates.delete(id);
      } else if (G.state === 'city') {
        for (const p of net.players)
          if (p.id !== net.me) {
            const m = mates.get(p.id);
            if (!m) addMate(p);
            else if (m.veh !== p.veh || m.paint !== p.paint || m.neon !== p.neon || m.sig !== p.sig) {
              Object.assign(m, p);
              m.v.setKind(p.veh);
              my.fleet.kind(m.v.kind, p.sig);
            }
          }
        for (const id of [...mates.keys()]) if (!net.players.some(p => p.id === id)) mates.delete(id);
      }
    },
    joined: p => {
      my.hud.toast(`${p.name} è entrato`, 'good');
      if (net.live === 'citta') net.to(p.id, { k: 'start', cfg: { mode: 'citta' } });
    },
    returned: p => my.hud.toast(`${p.name} è rientrato nella stanza`, 'good'),
    left: (id, name, wait) => gone(id, name, wait),
    silent,
    warn: () => {},
    lost: last => comeBack(last, 'Collegamento caduto'),
    state: (id, d, t) => {
      if (!Array.isArray(d) || d.length < 12 || !d.every(Number.isFinite)) return;
      const r = G.race?.racers.find(q => q.id === id),
        o = r || mates.get(id);
      if (r?.away && net.role === 'host') return handBack(id); // si è risvegliato: riprende l'auto da dov'è adesso
      if (!o || !o.v.remote) return;
      const n = o.v.net;
      if (n && t < n.t) return;
      if (!n) {
        o.v.pos.set(d[0], 0, d[1]);
        o.v.yaw = d[3];
        o.v.y = d[2];
      }
      o.v.net = { d, t };
      if (r) {
        r.prog = d[10];
        r.lap = d[11];
        if (d.length > 12 && !r.finish) r.pts = d[12];
      }
    },
    msg: m => {
      const race = G.race,
        r = race?.racers.find(q => q.id === m.i);
      if (m.k === 'again') return tellRace(m.i);
      if (m.k === 'take') return handBack(m.i);
      if (m.k === 'seat') return takeSeat(m);
      if (m.k === 'back') return cameBack(m.i);
      if (m.k === 'niente') return nothing();
      if (m.k === 'close') {
        const last = net.last();
        net.leave();
        return orphan(last);
      }
      if (m.k === 'start' && m.cfg?.mode === 'guardie') {
        if (m.cfg.roles?.[net.me]) startCity('guardie', { roles: m.cfg.roles, seed: m.cfg.seed >>> 0, at: +m.at });
        return;
      }
      if (m.k === 'sacco' || m.k === 'preso') {
        if (my.heist) heistMsg(m);
        return;
      }
      if (m.k === 'fine' && my.heist && net.role === 'guest') {
        my.heist.k = m.b | 0;
        my.heist.jail = m.a | 0;
        return heistEnd(m.w === 'G' ? 'G' : 'L');
      }
      if (m.k === 'start' && m.cfg) {
        const c = m.cfg;
        if (!TRACKS.some(t => t.id === c.track) && c.mode !== 'citta') return;
        if (c.mode === 'citta') return startCity(true);
        startRace({
          mode: c.mode,
          traps: c.traps !== false,
          track: c.track,
          rev: !!c.rev,
          laps: c.laps | 0,
          diff: c.diff,
          seed: c.seed,
          at: +m.at,
          again: m.again && typeof m.again === 'object' ? m.again : null,
          grid: (c.grid || [])
            .slice(0, MAX)
            .map(e => ({
              id: String(e.id),
              name: cleanName(e.name),
              veh: vehicle(e.veh).id,
              paint: e.paint & 0xffffff,
              neon: e.neon & 0xffffff,
              sig: cleanSig(e.sig),
              skin: cleanSkin(e.skin),
              isAI: !!e.ai,
              kind: e.id === net.me ? 'human' : 'remote',
              prep: e.prep && typeof e.prep === 'object' ? { up: null, f: +e.prep.f || 1 } : null
            }))
        });
      } else if (m.k === 'fin' && r && r.v.remote) {
        r.finish = +m.t || race.time;
        r.best = +m.b || 0;
        if (m.p) r.pts = +m.p || 0;
        r.vmax = +m.x || 0;
        if (net.role === 'guest' || !r.isAI) race.rank();
      } else if (m.k === 'trap' && race && Number.isFinite(m.n) && Number.isFinite(m.t) && race.ready(m.n))
        race.fire(m.n | 0, m.t, r?.v.remote ? r : null);
      else if (m.k === 'out' && r && net.role === 'guest') {
        race.cutT = race.elimLen;
        race.eliminate(r);
      } else if (m.k === 'end' && Array.isArray(m.rows) && net.role === 'guest' && race) {
        race.over = true;
        finishRace(
          m.rows
            .slice(0, MAX)
            .map((q, i) => ({
              id: String(q.id),
              name: cleanName(q.name),
              veh: vehicle(q.veh).id,
              pos: i + 1,
              t: +q.t || 0,
              est: !!q.est,
              best: +q.best || 0,
              out: +q.out || 0,
              ai: !!q.ai,
              pts: +q.pts || 0,
              vmax: +q.vmax || 0
            }))
        );
      } else if (m.k === 'lobby2') toLobby();
      else if (m.k === 'bye') gone(m.i, null, !!m.w);
      else if (m.k === 'frase') {
        const o = r || mates.get(m.i) || net.players.find(p => p.id === m.i);
        if (o && PHRASES[m.n | 0]) {
          my.hud.say(o.name, PHRASES[m.n | 0], 3800);
          sound.ui('near');
        }
      } else if (m.k === 'horn') {
        const o = r || mates.get(m.i);
        if (o) {
          const d = Math.hypot(o.v.pos.x - player.pos.x, o.v.pos.z - player.pos.z);
          if (d < 80) sound.horn(0.13 * (1 - d / 80));
        }
      }
    }
  };
}
// dove sono io, venti volte al secondo; l'arbitro manda anche dove sono tutti gli altri
let sendT = 0;
export function broadcast(dt) {
  sendT -= dt;
  if (sendT <= 0 && G.seated) {
    sendT = 0.05;
    const t = G.race ? G.race.time : net.now() / 1000;
    if (net.role === 'host') {
      const a = [],
        add = (id, v, r) => {
          if (v.remote) {
            if (v.net) a.push([id, v.net.d, v.net.t]);
          } else a.push([id, pack(v, r), t]);
        };
      if (G.race)
        for (const r of G.race.racers) {
          if (!r.out) add(r.id, r.v, r);
        }
      else {
        add(net.me, player);
        for (const [id, q] of mates) add(id, q.v);
      }
      net.state(null, t, a);
    } else
      net.state(
        pack(
          player,
          G.race?.racers.find(r => r.v === player)
        ),
        t
      );
  }
}
