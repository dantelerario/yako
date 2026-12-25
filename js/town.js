// La città: mestieri, multe di percorso, rivali, zone, acqua, fisica delle auto attorno a chi guida.

import { cruise, driveAuto, rescue, toggleAuto } from './autopilot.js';
import { View } from './cameras.js';
import { DISTRICTS } from './config.js';
import { arrest, crowd, roadblock } from './cops.js';
import { offer } from './den.js';
import { tip } from './events.js';
import { gift } from './fame.js';
import { coverCheck } from './film.js';
import { audio, clearRun, earn, flip, hitFx, pads, setViews, subtitle } from './flow.js';
import { wireCar } from './grid.js';
import { Heist } from './heist.js';
import { districtAt, roads } from './layout.js';
import { follow } from './net.js';
import { addMate, heistStep } from './online.js';
import { bump, draftOf } from './player.js';
import { clock } from './race.js';
import { medals } from './roam.js';
import { save, store } from './save.js';
import { $, G, HZ, PARK, TEST, block, combo, law, mates, my, net, patrol, player, police, reflex, roam, sound, taxi, weather } from './state.js';
import { randomSig } from './tuning.js';
import { vehicle } from './vehicles.js';
import { SEA, inCity, landZone } from './world.js';

let zoneT = 0;
// mestieri di città: consegne, taxi, pattuglia o giro libero
export function startCity(mode, cfg) {
  const job = mode === 'guardie' ? 'guardie' : net.on || mode === true ? 'libera' : mode || 'consegne',
    free = job === 'libera';
  audio();
  sound.ui('ok');
  flip(() => {
    clearRun();
    G.state = 'city';
    G.job = job;
    G.cityFree = free;
    G.paused = false;
    my.menus.hide();
    my.heist = job === 'guardie' ? new Heist(cfg, net.me) : null;
    player.setKind(job === 'pattuglia' || my.heist?.cop ? 'volante' : save.car);
    player.manual = player.dry = false;
    player.id = 0;
    const r = roads[1][5],
      k = net.on ? net.players.findIndex(p => p.id === net.me) : 0;
    player.place(r.c + 1.95, roads[0][5].c + 24 + k * 8, 0);
    if (my.heist) {
      const same = Object.keys(my.heist.roles).filter(id => my.heist.roles[id] === my.heist.role),
        h = my.heist.home(Math.max(0, same.indexOf(net.me)));
      player.place(h.x, h.z, h.yaw);
    }
    wireCar(player);
    mates.clear();
    if (net.on) for (const p of net.players) if (p.id !== net.me) addMate(p);
    const v = new View(0, player);
    v.mode = save.set.viewCity;
    v.intro = true;
    setViews([v]);
    my.traffic.populate(player.pos.x, player.pos.z);
    $('hud').classList.toggle('on', !my.hideHud);
    pads(true);
    if (player.kind === save.car) player.dmg = save.dents[save.car]?.slice() || null;
    if (job === 'taxi') {
      my.miss = taxi;
      taxi.reset();
      taxi.perk = save.car === 'taxi' ? 1.2 : 1;
    }
    my.miss.on = job === 'consegne' || job === 'taxi';
    $('hud').classList.toggle('cab', job === 'taxi');
    if (job === 'pattuglia') patrol.start();
    roam.on = !net.on && (free || job === 'consegne');
    roam.wait = 5;
    my.street.start(job);
    police.shade = gift.ombra(save);
    if (!net.on) {
      player.pull = gift.scia(save);
      player.tough = gift.corazza(save);
    }
    my.fleet.kind('volante');
    weather.start(net.on ? null : save.set.sky === 'auto' ? null : save.set.sky);
    crowd();
    my.zoneKey = null;
    $('view').focus({ preventScroll: true });
    subtitle();
    if (my.heist)
      my.hud.say(
        my.heist.cop ? 'Centrale di polizia' : 'Il capo',
        my.heist.cop
          ? `Sei una guardia. Bloccate i ladri ${my.heist.goalA} volte prima che prendano ${my.heist.goalB} sacchi.`
          : `Sei un ladro. Prendete ${my.heist.goalB} sacchi: la colonna gialla è il prossimo. Se una volante ti blocca, ti arrestano.`,
        9000
      );
    else if (net.on) my.hud.say('Centrale', 'La città è vostra. Ognuno vede il proprio traffico, ma vi incontrate davvero.', 7000);
    else if (job === 'taxi') {
      my.hud.say(
        'Centrale taxi',
        'Turno cominciato. Le colonne sono i clienti: verde corsa breve, ambra media, rosa lunga. Ogni corsa allunga il turno.',
        10000
      );
    } else if (job === 'pattuglia')
      my.hud.say(
        'Centrale',
        G.touch
          ? 'Volante 1, sei in servizio. Stai addosso a chi scappa e tamponalo. Con Blocco chiudi la strada davanti a lui.'
          : 'Volante 1, sei in servizio. Stai addosso a chi scappa e tamponalo. Con {act} chiudi la strada davanti a lui.',
        9000
      );
    else if (!free && !save.done) my.hud.say('Centrale', 'Segui le frecce fino alla colonna di luce e rallenta per caricare.', 9000);
    else if (free) my.hud.say('Centrale', 'Nessuna consegna stanotte. Accendi la radio e vai.', 6000);
    if (my.street.scores && (free || save.done) && !net.on) tip('strada');
  });
}
export function roamAct() {
  {
    const r = my.street.armed();
    if (r) return my.street.drop(r);
    const l = my.street.lot();
    if (l) return offer(l);
  }
  if (net.on || roam.duel) return;
  my.lampT = 0.7;
  sound.tone(980, 0.05, 0.05, 'square');
  if (roam.challenge(player)) {
    if (my.auto) toggleAuto();
    return;
  }
  sound.horn(0.08);
  my.hud.toast(roam.who ? 'Avvicinati al rivale, poi lampeggia' : 'Nessun rivale qui vicino');
}
roam.cb = {
  kind: k => {
    const w = roam.who;
    w.sig = randomSig(Math.random, 0.7);
    my.fleet.kind(k, w.sig);
    wireRival();
  },
  seen: w => {
    my.hud.toast(`${w.name}, ${vehicle(w.veh).name}`);
    if (!save.tips.duel) {
      save.tips.duel = 1;
      my.hud.say(
        'Rivali',
        G.touch
          ? 'Avvicinati e tocca Sfida: parte il duello. Chi sta dietro perde spirito, chi arriva a zero ha perso.'
          : 'Avvicinati e premi {act} per lampeggiare: parte il duello. Chi sta dietro perde spirito, chi arriva a zero ha perso.',
        9000
      );
    }
  },
  start: (w, line) => {
    my.hud.say(w.name, line, 5000);
    my.hud.toast('Sfida accettata', 'good');
    sound.ui('take');
    player.boost = Math.max(player.boost, 0.5);
  },
  swap: me => {
    my.hud.toast(me ? 'Sei davanti!' : 'Ti ha passato', me ? 'good' : 'bad');
    sound.ui(me ? 'near' : 'late');
  },
  bump: k => {
    hitFx(player, k, true);
    roam.drain('b', k * 0.9);
  },
  end: (win, w, line, t) => {
    my.hud.duel(null);
    my.hud.say(w.name, line, 6000);
    if (win) {
      save.duels = roam.wins;
      my.diary.note('duelli');
      my.street.gain(220 * (w.lv || 1));
      const v = Math.round(((900 + roam.wins * 70) * (w.lv || 1) * (t < 40 ? 1.25 : 1)) / 10) * 10;
      earn(v, `Hai battuto ${w.name}`);
      sound.ui('done');
      store();
    } else {
      my.hud.toast('Duello perso', 'bad');
      sound.ui('late');
    }
  },
  trialGo: (s, M) => {
    my.hud.toast(s.name, 'good');
    sound.ui('take');
    void M;
  },
  trial: (s, t, m) => {
    my.hud.trial(null);
    if (m > 3) return my.hud.toast('Tempo scaduto', 'bad');
    const b = save.trials[s.id],
      M = medals(s),
      rank = q => {
        const i = M.findIndex(x => q <= x);
        return i < 0 ? 3 : i;
      },
      old = b ? rank(b) : 4,
      best = !b || t < b;
    if (best) save.trials[s.id] = t;
    my.hud.toast(`${s.name}: ${clock(t)}${best && b ? ', record' : ''}`, 'good');
    const pay = [1500, 800, 400];
    if (m < old && m < 3) {
      let v = 0;
      for (let i = m; i < Math.min(old, 3); i++) v += pay[i];
      earn(v, `Medaglia d’${['oro', 'argento', 'bronzo'][m]}`.replace('d’bronzo', 'di bronzo'));
      sound.ui('done');
    } else sound.ui(best ? 'near' : 'late');
    store();
  }
};
function wireRival() {
  const v = roam.v,
    f = v.onHit;
  if (v.wired) return;
  v.wired = true;
  v.onHit = (k, kind) => {
    f(k);
    const d = Math.hypot(v.pos.x - player.pos.x, v.pos.z - player.pos.z);
    if (d < 40) {
      sound.crash(k * (1 - d / 50));
      for (let i = 0; i < 8; i++) my.spray.emit(v.pos.x, v.y + 0.5, v.pos.z, (Math.random() - 0.5) * 9, 2, (Math.random() - 0.5) * 9, 0.14, 0.5);
    }
    void kind;
  };
}
export const splash1 = v => {
  for (let i = 0; i < 36; i++)
    my.spray.emit(
      v.pos.x + (Math.random() - 0.5) * 3,
      SEA + 0.3,
      v.pos.z + (Math.random() - 0.5) * 3,
      (Math.random() - 0.5) * 9,
      4 + Math.random() * 6,
      (Math.random() - 0.5) * 9,
      0.6,
      0.9
    );
};
// Tutte le auto avanzano insieme, 120 volte al secondo, e a ogni passo si controllano i contatti fra tutte: così non ci si passa mai attraverso
export const bots = [];
export function physics(dt, cmd) {
  bots.length = 0;
  roam.cars = my.traffic.cars;
  const r = net.on ? null : roam.plan(dt, player, !!my.auto || !!my.shoot || police.active);
  if (r) bots.push({ v: roam.v, inp: r, rival: true });
  if (!net.on) bots.push(...police.plan(dt, player, my.traffic.cars));
  if (patrol.on) {
    const q = patrol.plan(dt, player, my.traffic.cars);
    if (q) bots.push({ v: patrol.v, inp: q, prey: true });
  }
  for (const v of block.bodies) bots.push({ v, inp: PARK });
  for (const v of my.street.bodies) bots.push({ v, inp: PARK, still: true });
  if (weather.now.flood > 0.15) for (const b of bots) if (weather.depth(b.v.pos.x, b.v.pos.z) > 0.2) b.v.wet = 0.12;
  my.traffic.extra = bots.map(b => b.v);
  for (const m of mates.values()) if (m.v.net) my.traffic.extra.push(m.v);
  my.acc += dt;
  if (my.acc < HZ) return;
  const near = my.traffic.nearby(player.pos.x, player.pos.z, 20);
  for (const b of bots) b.near = my.traffic.nearby(b.v.pos.x, b.v.pos.z, 18);
  let hit = 0,
    km = 0;
  player.remote = !cmd;
  while (my.acc >= HZ) {
    my.acc -= HZ;
    if (cmd) player.step(HZ, cmd);
    for (const b of bots) b.v.step(HZ, b.inp);
    for (let i = 0; i < bots.length; i++) {
      const b = bots[i],
        ex = b.v.pos.x - player.pos.x,
        ez = b.v.pos.z - player.pos.z,
        me = player.vel.x * ex + player.vel.z * ez,
        it = -(b.v.vel.x * ex + b.v.vel.z * ez),
        k = bump(player, b.v);
      if (k > (b.k || 0)) {
        b.k = k;
        b.mine = me > it && me > Math.hypot(ex, ez) * 4;
      }
      for (let j = i + 1; j < bots.length; j++) bump(b.v, bots[j].v);
      const q = my.traffic.solve(b.v, b.near);
      if (q > 3) {
        if (b.rival) roam.drain('b', q * 0.5);
        else if (b.prey) patrol.hit(q * 0.5);
      }
    }
    for (const m of mates.values()) km = Math.max(km, bump(player, m.v));
    hit = Math.max(hit, my.traffic.solve(player, near, !cmd));
  }
  player.remote = false;
  if (hit > 1.4) my.traffic.onCrash(hit, my.traffic.last);
  if (km > 1.6) hitFx(player, km, true);
  for (const b of bots)
    if (b.k > 1.6) {
      if (b.rival) roam.cb.bump(b.k);
      else if (b.prey) {
        hitFx(player, b.k, true);
        patrol.hit(b.k);
      } else {
        hitFx(player, b.k, true);
        if (b.mine && !b.still) {
          police.rammed(b.k);
          if (b.u && !(b.u.ko > 0) && b.k * gift.pugno(save) > 11) {
            my.street.wreck(b.u);
            reflex.hit(0.5);
            reflex.feed(0.3);
            player.gain(0.4, 'fuori');
          }
        }
      }
    }
}
export function simCity(dt, inp) {
  if (G.bust) return arrest(dt);
  if (G.out) {
    G.out.t += dt;
    if (G.out.t > 3.4 || (G.out.t > 0.7 && (inp.throttle > 0.3 || inp.brake > 0.3))) {
      G.out = null;
      my.views[0].snap = true;
    }
  }
  if (my.auto) {
    if (Math.abs(inp.steer) > 0.3 || inp.brake > 0.3 || inp.throttle > 0.3 || inp.hand) {
      if (my.auto.from.t > 0.5) toggleAuto();
    }
  }
  const own = !(my.auto && !my.auto.land),
    cmd = own ? (my.auto ? cruise() || inp : inp) : null;
  if (!own) driveAuto(dt);
  const now = net.now() / 1000;
  for (const q of mates.values()) follow(q.v, dt, now);
  physics(dt, cmd);
  if (!player.city && player.sunk) {
    splash1(player);
    my.hud.toast('Ripescato', 'bad');
    sound.ui('late');
    if (my.miss.job) my.miss.damage(6);
    rescue();
  }
  if (net.on) {
    if (my.heist) heistStep(dt);
    return zones(dt, false);
  }
  my.street.update(dt);
  my.miss.update(dt, player);
  const goal = my.miss.job;
  if (goal && my.auto && !my.auto.land && Math.hypot(goal.x - player.pos.x, goal.z - player.pos.z) < 13 && player.speed < 6.5) my.miss.deliver();
  else if (!my.miss.job && my.auto && my.miss.on) {
    const o = my.miss.offers.find(q => Math.hypot(q.x - player.pos.x, q.z - player.pos.z) < 13);
    if (o && player.speed < 6.5 && !my.auto.land) my.miss.take(o);
  }
  {
    roam.after(dt, player);
    police.after(dt, player);
    my.hud.heat(police);
    patrol.after(dt, player);
    roadblock(dt);
    if (save.set.fines) law.update(dt, player, G.time, police.active || patrol.on || !!my.auto || !!my.shoot || G.over);
    flooded(dt);
    {
      const P = patrol.prey;
      if (patrol.on)
        my.hud.duel(
          P && P.state === 'fuga' && !G.over ? { a: 100 - (P.t / P.limit) * 100, b: (P.hp / P.max) * 100, gap: P.d, lead: '' } : null,
          P && { name: P.name, you: 'Tempo' }
        );
      else my.hud.duel(roam.duel, roam.who);
    }
    const lv = my.street.live;
    if (lv && lv.f.k === 'drift') {
      const f = lv.f,
        nx = f.s.find(q => lv.v < q);
      my.hud.card({
        name: f.name,
        big: Math.round(lv.v).toLocaleString('it-IT', { useGrouping: 'always' }),
        goal: nx ? `prossima stella a ${nx.toLocaleString('it-IT', { useGrouping: 'always' })}` : 'tre stelle'
      });
    } else my.hud.trial(roam.trial, roam.trial && medals(roam.trial.s));
    coverCheck(dt);
  }
  {
    let d = roam.who ? draftOf(player, roam.v.pos.x, roam.v.pos.z, roam.v.yaw, roam.v.speed) : 0;
    for (const c of my.traffic.cars) if (c.ok) d = Math.max(d, draftOf(player, c.x, c.z, c.yaw, c.v));
    for (const q of mates.values()) d = Math.max(d, draftOf(player, q.v.pos.x, q.v.pos.z, q.v.yaw, q.v.speed));
    player.draft += (d - player.draft) * Math.min(1, dt * 5);
  }
  if (!my.auto && player.slip > 0.2 && Math.abs(player.speed) > 9) {
    combo.drift += dt * Math.abs(player.speed) * (0.6 + player.slip);
    combo.cool = 0.5;
  } else if (combo.drift) {
    combo.cool -= dt;
    if (combo.cool <= 0) {
      if (combo.drift > 16) {
        const v = Math.round((combo.drift * 2.2) / 10) * 10;
        if (my.street.scores) {
          save.yen += v;
          my.hud.money(save.yen);
        } else earn(v, 'Derapata');
      }
      combo.drift = 0;
    }
  }
  if (player.hit > 0.3) combo.drift = 0;
  zones(dt, true);
}
// strada allagata: l'acqua frena, alza schizzi e toglie presa
function flooded(dt) {
  const d = player.city && player.y < 0.3 ? weather.depth(player.pos.x, player.pos.z) : 0;
  if (d < 0.15) {
    G.inWater = 0;
    return;
  }
  const v = Math.abs(player.speed);
  if (v > 4) player.wet = 0.12;
  if (!G.inWater && v > 12) {
    sound.burst(0.5, 'lowpass', 1400, 0.7, 0.35, 300);
    for (const w of my.views) w.shake = Math.min(1, w.shake + 0.25);
    if (!save.tips.pool) {
      save.tips.pool = 1;
      my.hud.toast('Strada allagata: l’acqua frena');
    }
  }
  G.inWater = (G.inWater || 0) + dt;
  if (v > 5) {
    const s = Math.sin(player.yaw),
      c = Math.cos(player.yaw);
    for (const e of [-1, 1])
      for (let i = 0; i < 2; i++)
        my.spray.emit(
          player.pos.x + s * player.S.hl * 0.7 + c * e * player.S.hw,
          0.2,
          player.pos.z + c * player.S.hl * 0.7 - s * e * player.S.hw,
          c * e * (3 + v * 0.16) + s * v * 0.25,
          1.6 + v * 0.07 * Math.random(),
          -s * e * (3 + v * 0.16) + c * v * 0.25,
          0.5 + v * 0.012,
          0.7
        );
  }
}
weather.cb = {
  news: W => {
    if (G.state !== 'city') return;
    my.hud.toast(W.name);
    if (W.say && !G.bust && !police.active)
      setTimeout(
        () => {
          if (G.state === 'city' && !G.bust && !police.active) my.hud.say('Meteo', W.say, 5500);
        },
        TEST ? 0 : 1500
      );
  }
};
function zones(dt, pay) {
  zoneT -= dt;
  if (zoneT > 0) return;
  zoneT = 0.5;
  const k = zoneAt(player.pos.x, player.pos.z);
  if (k !== my.zoneKey) {
    if (G.zoneC === k) {
      my.zoneKey = k;
      my.hud.zone(DISTRICTS[k]);
      sound.ui('zone');
      if (pay && !save.zones.includes(k)) {
        save.zones.push(k);
        if (save.zones.length > 1) earn(200, `Nuova zona ${save.zones.length}/${Object.keys(DISTRICTS).length}`);
      }
    }
    G.zoneC = k;
  }
}
export function crossingYield() {
  for (const c of my.traffic.cars)
    if (c.ok && c.mode === 'turn' && c.v > 0.5) {
      const s = Math.sin(c.yaw),
        k = Math.cos(c.yaw);
      for (const p of my.people.crossers) {
        const ex = p.x - c.x,
          ez = p.z - c.z,
          f = ex * s + ez * k;
        if (f > 0.5 && f < c.L / 2 + 3.6 && Math.abs(ex * k - ez * s) < 1.7) {
          c.v = Math.max(0, c.v - 0.45);
          c.brake = 1;
          break;
        }
      }
    }
}
export const zoneAt = (x, z) => (inCity(x, z, 110) ? districtAt(x, z) : landZone(x, z));
