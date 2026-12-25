// Polizia vista da chi guida: multe, posti di blocco, pattuglia, arresto e verbale.

import { keepOut } from './cameras.js';
import { DISTRICTS, clamp, damp, lerp, wrapAngle } from './config.js';
import { earn, flip, pads, subtitle } from './flow.js';
import { yen } from './hud.js';
import { LIMIT } from './law.js';
import { KOBAN, posts, roads } from './layout.js';
import { Vehicle } from './player.js';
import { save, store } from './save.js';
import { $, G, TEST, block, flash, law, mates, my, net, patrol, player, police, reflex, roam, sound } from './state.js';
import { physics, zoneAt } from './town.js';
import { vehicle } from './vehicles.js';

// ---- mondo libero: sfide, tratti a tempo, servizi fotografici
export const parked = KOBAN.park.map(p => {
  const v = new Vehicle('volante');
  v.place(p.x, p.z, p.yaw);
  v.curb = 0.15;
  return v;
});
const NAVY = [0.01, 0.022, 0.075];
// chi sta in strada per un motivo: l'agente di guardia, quelli ai posti di blocco, i clienti del taxi
export function crowd() {
  const A = my.people.actors;
  A.length = 0;
  if (net.on || G.state !== 'city') return;
  A.push({ x: KOBAN.x - 0.9, z: KOBAN.z + 1.7, yaw: -Math.PI / 2, umb: 1, coat: NAVY, ph: 0, seed: 0.31 });
  if (block.on) A.push(...block.men);
  if (my.miss.taxi && my.miss.on && !my.miss.job)
    for (const o of my.miss.offers) {
      const ax = o.axis,
        q = ax === 1 ? o.x : o.z,
        r = roads[ax].reduce((a, b) => (Math.abs(b.c - q) < Math.abs(a.c - q) ? b : a)),
        sd = q > r.c ? 1 : -1,
        x = ax === 1 ? r.c + sd * (r.hw + 1.1) : o.x,
        z = ax === 1 ? o.z : r.c + sd * (r.hw + 1.1);
      A.push({ x, z, yaw: ax === 1 ? (sd > 0 ? -Math.PI / 2 : Math.PI / 2) : sd > 0 ? Math.PI : 0, umb: 1, coat: o.coat, ph: 0, seed: o.seed });
    }
}
// ---- multe
law.cb = {
  fine: (kind, sum, v) => {
    const pay = Math.min(save.yen, sum);
    save.yen -= pay;
    my.hud.money(save.yen);
    flash.v = Math.max(flash.v, 0.75);
    sound.burst(0.06, 'highpass', 3000, 1, 0.25, 6000);
    sound.tone(1900, 0.05, 0.05, 'square');
    my.hud.toast(kind === 'velox' ? `Autovelox: ${Math.round(v)} km/h, multa ${yen(pay)}` : `Rosso bruciato, multa ${yen(pay)}`, 'bad');
    if (!save.tips.velox) {
      save.tips.velox = 1;
      my.hud.say(
        'Consiglio',
        `Gli autovelox scattano sopra i ${LIMIT}` +
          ` e agli incroci col palo giallo c’è la telecamera. Sulla mappa sono i punti gialli. Troppe multe di fila e arriva la ` +
          `polizia.`,
        10000
      );
    }
    store();
  },
  enough: n => {
    if (police.active) return;
    police.stats.viol = n;
    police.raise(1);
  }
};
// ---- posti di blocco
export function roadblock(dt) {
  const T = patrol.on ? (patrol.prey ? patrol.v : null) : player;
  if (!block.on) {
    block.wait -= dt;
    if (
      !patrol.on &&
      police.level > 1 &&
      !police.held &&
      police.met &&
      police.t > 12 &&
      block.wait <= 0 &&
      Math.abs(player.speed) > 13 &&
      player.city
    ) {
      if (block.place(player, police.level > 2)) {
        my.hud.say(
          'Radio polizia',
          police.level > 2 ? 'Posto di blocco con i chiodi. Da qui non passa.' : 'Posto di blocco davanti a lui. Tenetevi forte.',
          4500
        );
        sound.ui('late');
        crowd();
      } else block.wait = 1.5;
    }
    return;
  }
  const e = block.update(dt, T || player);
  if (e === 'chiodi') {
    const v = T || player;
    v.flat = patrol.on ? 13 : 9;
    sound.burst(0.35, 'bandpass', 420, 2, 0.5, 90);
    if (v === player) {
      my.hud.toast('Gomme a terra!', 'bad');
      for (const w of my.views) w.shake = 0.8;
    } else my.hud.toast(`${patrol.prey.name} ha preso i chiodi`, 'good');
  } else if (e === 'transenna' && T === player) sound.crash(3);
  if (!block.on) {
    block.wait = police.level > 2 ? 15 : 24;
    crowd();
  }
}
export function callBlock() {
  const P = patrol.prey;
  if (!P || P.state !== 'fuga') return my.hud.toast('Nessuno da bloccare', 'bad');
  if (block.on) return my.hud.toast('Un posto di blocco è già pronto', 'bad');
  if (player.boost < 0.5) return my.hud.toast('Serve mezza barra di turbo', 'bad');
  if (!block.place(patrol.v, true)) return my.hud.toast('Qui non si può chiudere la strada, riprova', 'bad');
  player.boost -= 0.5;
  crowd();
  sound.ui('take');
  my.hud.toast('Posto di blocco davanti a lui', 'good');
}
// ---- pattuglia
patrol.cb = {
  call: (P, why, n) => {
    my.fleet.kind(P.veh);
    sound.ui('take');
    const D = DISTRICTS[zoneAt(n.x, n.z)];
    my.hud.say('Centrale', `${P.name}, ${vehicle(P.veh).name}, zona ${D?.name || 'centro'}. ${why}`, 7500);
  },
  seen: P => {
    my.hud.toast(`${P.name} ti ha visto e scappa`, 'bad');
    sound.horn(0.08);
  },
  yield: P => {
    my.hud.toast(`${P.name} si arrende: accostagli vicino`, 'good');
    sound.ui('near');
  },
  caught: (P, pay, fast, line) => {
    save.caught++;
    my.diary.note('prese');
    my.diary.fame(pay * 0.2, true);
    earn(pay, fast > 0.55 ? 'Arresto lampo' : 'Arresto');
    const e = $('nab');
    e.className = '';
    void e.offsetWidth;
    e.className = 'on quick';
    $('nabT').textContent = P.name;
    setTimeout(
      () => {
        if (!G.bust) {
          e.className = '';
          $('nabT').textContent = 'Arrestato';
        }
      },
      TEST ? 0 : 2300
    );
    my.hud.say(P.name, line, 5500);
    sound.ui('done');
    subtitle();
    store();
  },
  lost: (P, n) => {
    my.hud.toast(`${P.name} è scappato, ${n} su 3`, 'bad');
    sound.ui('late');
  },
  end: r =>
    shiftOver('pattuglia', 'Turno finito', `Tre ti sono scappati. ${r.n} ${r.n === 1 ? 'arresto' : 'arresti'}, ${yen(r.cash)} di premio.`, r.n)
};
export function shiftOver(k, title, text, score) {
  if (G.over) return;
  G.over = true;
  pads(false);
  $('hud').classList.remove('on');
  my.hud.duel(null);
  const b = save.shift[k] || 0,
    rec = score > b;
  if (rec) save.shift[k] = score;
  store();
  sound.ui(rec ? 'done' : 'late');
  my.menus.duel({ title, text: text + (rec && b ? ' È il tuo nuovo record.' : ''), next: 'Un altro turno', other: 'Cambia attività' });
}
export function ranOver(p, k) {
  if (G.state !== 'city' || G.bust) return;
  sound.thud(k);
  my.street.crash(9);
  sound.yelp(clamp((p.x - player.pos.x) * 0.1, -1, 1));
  for (const w of my.views) w.shake = Math.min(1, w.shake + 0.35);
  for (let i = 0; i < 12; i++)
    my.spray.emit(
      p.x + p.dx,
      0.5 + Math.random() * 0.8,
      p.z + p.dz,
      p.fall.vx * 0.5 + (Math.random() - 0.5) * 6,
      1 + Math.random() * 3,
      p.fall.vz * 0.5 + (Math.random() - 0.5) * 6,
      0.2,
      0.5
    );
  player.vel.multiplyScalar(0.94);
  my.hud.toast('Hai investito un passante', 'bad');
  if (net.on || my.auto) return;
  if (patrol.on) {
    const f = Math.min(save.yen, 300);
    save.yen -= f;
    my.hud.money(save.yen);
    my.hud.say('Centrale', `Collega, i passanti no. ${yen(f)} dallo stipendio.`, 5000);
    return;
  }
  if (my.miss.taxi) my.miss.damage(14);
  police.crime();
}
police.cb = {
  wanted: (n, was) => {
    sound.ui('late');
    my.fleet.kind('volante');
    if (!was) {
      my.hud.say(
        'Centrale di polizia',
        `A tutte le volanti: ${vehicle(save.car).name} in fuga ${zoneName()}. ` +
          `${police.stats.peds ? 'Ha investito un passante.' : 'Troppe infrazioni, fermatelo.'}`,
        6500
      );
      if (!save.tips.cops) {
        save.tips.cops = 1;
        setTimeout(
          () => {
            if (police.active && !G.bust)
              my.hud.say('Consiglio', 'Seminali: resta fuori dalla loro vista finché la barra si svuota. Se ti bloccano, ti arrestano.', 8000);
          },
          TEST ? 0 : 7500
        );
      }
    } else {
      my.hud.toast(n > 2 ? 'Tutte le volanti ti cercano' : 'Arrivano i rinforzi', 'bad');
    }
  },
  chat: t => my.hud.say('Radio polizia', t, 5000),
  lost: st => {
    my.diary.note('fughe');
    my.street.escaped(st?.level || 1);
    save.fled++;
    store();
    my.hud.toast('Li hai seminati', 'good');
    sound.ui('done');
    sound.siren(0);
    my.hud.heat(null);
    my.hud.say('Radio polizia', 'Perso. Rientriamo. E qualcuno porti un caffè.', 5000);
  },
  busted: st => {
    my.auto = null;
    my.diary.note('arresti');
    G.lostFame = my.street.busted();
    reflex.on = false;
    if (roam.duel || roam.trial) {
      roam.duel = roam.trial = null;
      roam.who = null;
      roam.wait = 12;
      my.hud.duel(null);
      my.hud.trial(null);
    }
    const u = police.on.slice().sort((a, b) => a.d - b.d)[0];
    my.views[0].cine = null;
    $('hud').classList.remove('on');
    pads(false);
    my.hud.heat(null);
    player.boosting = false;
    // due agenti scendono e vanno alla portiera
    const s = Math.sin(player.yaw),
      c = Math.cos(player.yaw),
      sd = u && (u.v.pos.x - player.pos.x) * c - (u.v.pos.z - player.pos.z) * s < 0 ? -1 : 1,
      P = u ? u.v.pos : player.pos,
      W = player.S.hw;
    const go = [
      [0.2, 0.95],
      [-1.3, 1.25]
    ].map(([f, l], i) => ({
      x: P.x + (Math.random() - 0.5),
      z: P.z + (Math.random() - 0.5),
      tx: player.pos.x + s * f + c * sd * (W + l),
      tz: player.pos.z + c * f - s * sd * (W + l),
      t0: 0.7 + i * 0.35,
      umb: i,
      coat: NAVY,
      ph: 0,
      seed: 0.2 + i * 0.5,
      yaw: 0,
      y: 0.02
    }));
    my.people.actors.push(...go);
    G.bust = { t: 0, st, go, a0: bestAngle(P), sd };
    $('nab').className = 'on';
    sound.tone(196, 0.5, 0.2, 'square', 98);
    sound.burst(0.4, 'lowpass', 900, 0.8, 0.4, 120);
    flash.v = 0.9;
    my.views[0].snap = true;
    report(st);
  }
};
const zoneName = () => {
  const D = DISTRICTS[zoneAt(player.pos.x, player.pos.z)];
  return D ? `zona ${D.name}` : 'in città';
};
// il verbale: voci, totale, e quello che c'è davvero in tasca
function report(st) {
  const n = st.peds,
    L = [];
  if (n) L.push([`${n} ${n === 1 ? 'passante investito' : 'passanti investiti'}`, n * 650]);
  if (st.viol) L.push([`${st.viol} infrazioni al codice della strada`, st.viol * 180]);
  if (st.rams) L.push([`${st.rams} ${st.rams === 1 ? 'urto' : 'urti'} contro le volanti`, st.rams * 180]);
  if (st.t > 12) L.push([`Fuga di ${Math.round(st.t)} secondi`, Math.round((st.t * 6) / 10) * 10]);
  const tax = Math.round((save.yen * 0.05) / 10) * 10,
    gone = G.lostFame || 0;
  if (tax > 100) L.push(['Tassa sul portafoglio gonfio', tax]);
  const tot = L.reduce((a, q) => a + q[1], 0),
    pay = Math.min(save.yen, tot);
  G.fine = pay;
  $('bNo').textContent = `Verbale n. ${String(save.busts + 1).padStart(4, '0')}, posto della piazza`;
  $('bList').innerHTML =
    L.map(([t, v]) => `<li><span>${t}</span><b>${yen(v)}</b></li>`).join('') +
    (my.miss.job ? `<li><span>${my.miss.taxi ? 'Cliente sceso di corsa' : 'Carico sequestrato'}: ${my.miss.job.what}</span><b>perso</b></li>` : '') +
    (gone > 0 ? `<li><span>Fama di stanotte, mai arrivata a un covo</span><b>−${Math.round(gone).toLocaleString('it-IT')}</b></li>` : '') +
    `<li class="tot"><span>Multa</span><b>${yen(tot)}</b></li>`;
  $('bSay').textContent =
    pay < tot
      ? pay
        ? `In tasca hai solo ${yen(pay)}. Li prendiamo tutti, il resto lo sconti lavando le volanti.`
        : 'Tasche vuote. Vada per due ore a lavare le volanti.'
      : [
          'La prossima volta usa il freno: è il pedale in mezzo.',
          'I passanti non valgono punti. Lo dico a tutti.',
          'Bella macchina. Peccato per chi la guida.'
        ][save.busts % 3];
  $('bOut').disabled = true;
  $('bust').className = 'over';
}
// scena dell'arresto: l'auto è bloccata, gli agenti arrivano, poi il verbale
export function arrest(dt) {
  const B = G.bust,
    idle = { steer: 0, throttle: 0, brake: Math.abs(player.speed) > 0.4 ? 1 : 0, hand: true };
  B.t += dt;
  police.held = true;
  physics(dt, idle);
  for (const a of B.go) {
    const dx = a.tx - a.x,
      dz = a.tz - a.z,
      d = Math.hypot(dx, dz),
      mv = B.t > a.t0 && d > 0.08 ? Math.min(d / dt, 2.6) : 0;
    if (mv) {
      a.x += (dx / d) * mv * dt;
      a.z += (dz / d) * mv * dt;
      a.yaw = Math.atan2(dx, dz);
      a.ph += dt * 10;
    } else if (B.t > a.t0) a.yaw = Math.atan2(player.pos.x - a.x, player.pos.z - a.z);
    a.walk = mv ? 1 : 0;
  }
  if (B.t > 3.6 && $('bust').hidden) {
    $('bust').hidden = false;
    B.n = 0;
  }
  if (!$('bust').hidden && B.n !== undefined) {
    const li = $('bList').children,
      k = Math.floor((B.t - 3.9) / 0.42);
    while (B.n <= k && B.n < li.length) {
      li[B.n].classList.add('in');
      sound.tone(B.n === li.length - 1 ? 330 : 660, 0.07, 0.07, 'square');
      B.n++;
    }
    if (B.n >= li.length && $('bOut').disabled && B.t > 4.4 + li.length * 0.42) {
      $('bust').classList.add('done');
      sound.thud(9);
      $('bOut').disabled = false;
      $('bOut').focus({ preventScroll: true });
    }
  }
}
export function release() {
  if (!G.bust || G.bust.go2) return;
  G.bust.go2 = true;
  save.yen -= G.fine;
  save.busts++;
  my.hud.money(save.yen);
  store();
  sound.siren(0);
  flip(() => {
    if (G.state !== 'city') return;
    $('bust').hidden = true;
    $('nab').className = '';
    my.miss.drop();
    my.miss.offers = [];
    police.stop();
    G.bust = null;
    const o = KOBAN.out;
    player.place(o.x, o.z, o.yaw);
    player.boost = 0.3;
    for (const c of my.traffic.cars) if (c.ok && Math.hypot(c.x - o.x, c.z - o.z) < 16) c.ok = false;
    crowd();
    G.out = { t: 0 };
    my.views[0].snap = true;
    $('hud').classList.toggle('on', !my.hideHud);
    pads(true);
    sound.resume();
    my.zoneKey = null;
    $('view').focus({ preventScroll: true });
    my.hud.toast(`Multa −${yen(G.fine)}`, 'bad');
    my.hud.say(
      'Agente Tanaka',
      save.busts > 3 ? 'Ormai ti teniamo il posto auto. Vai, e vai piano.' : 'Ecco le chiavi. Qui davanti si va a passo d’uomo.',
      6500
    );
  }, 420);
}
// l'inquadratura che lascia vedere l'auto e la volante senza niente in mezzo
function bestAngle(P) {
  const D = 6.6 + player.S.hl * 0.8,
    px = player.pos.x,
    pz = player.pos.z,
    to = Math.hypot(P.x - px, P.z - pz) > 1 ? Math.atan2(P.x - px, P.z - pz) : player.yaw;
  let b = 0,
    bs = -1e9;
  for (let i = 0; i < 16; i++) {
    const a = to + ((i - 8) * Math.PI) / 8 + 0.2;
    let q = Math.cos(a - to) * 0.7 - Math.abs(Math.abs(wrapAngle(a - to)) - 0.6) * 0.5;
    for (const e of [0, 0.35, 0.7]) {
      const sx = -Math.sin(a + e),
        sz = -Math.cos(a + e);
      q += (keepOut(px, pz, px + sx * D, pz + sz * D) + keepOut(px, pz, px + sx * (D + 5), pz + sz * (D + 5))) * 0.8;
      for (const o of posts) {
        const dx = o.x - px,
          dz = o.z - pz,
          f = dx * sx + dz * sz;
        if (f > 1 && f < D + 1 && Math.abs(dx * sz - dz * sx) < 0.7) q -= 0.5;
      }
      for (const c of [...my.traffic.cars.filter(c => c.ok), ...police.on.map(u => u.v.pos), ...parked.map(v => v.pos)]) {
        const dx = c.x - px,
          dz = c.z - pz,
          f = dx * sx + dz * sz;
        if (f > 1 && f < D + 3 && Math.abs(dx * sz - dz * sx) < 2.6) q -= 0.8;
      }
    }
    if (q > bs) {
      bs = q;
      b = a;
    }
  }
  return b;
}
export function bustCam(w) {
  my.people.hush = G.bust ? 7 : 1.5;
  const cam = w.cam,
    cl = w.look;
  cam.up.set(0, 1, 0);
  if (G.bust) {
    const t = G.bust.t,
      a = G.bust.a0 + t * 0.16,
      D = 6.6 + player.S.hl * 0.8 - Math.min(1.6, t * 0.3),
      x = player.pos.x - Math.sin(a) * D,
      z = player.pos.z - Math.cos(a) * D,
      k = keepOut(player.pos.x, player.pos.z, x, z);
    w.dist = k < (w.dist ?? 1) ? k : damp(w.dist ?? 1, k, 3, 0.016);
    cam.position.set(lerp(player.pos.x, x, w.dist), 1.7 + player.y + t * 0.12, lerp(player.pos.z, z, w.dist));
    cl.set(player.pos.x, 0.85 + player.y, player.pos.z);
    cam.fov = cam.aspect < 1 ? 66 : 50;
    w.yaw = a;
  } else {
    const t = G.out.t,
      K = KOBAN;
    cam.position.set(K.road - 4.2 + t * 0.25, 1.5 + t * 0.12, K.z - 9.5 + t * 0.9);
    cl.set(K.x - 1.5, 2.25, K.z + 0.4);
    cam.fov = cam.aspect < 1 ? 72 : 52;
  }
}
export function wail() {
  if (my.heist) {
    let d = my.heist.cop ? 60 : 1e9,
      q = null;
    if (!my.heist.cop)
      for (const m of mates.values())
        if (m.cop && m.v.net) {
          const e = Math.hypot(m.v.pos.x - player.pos.x, m.v.pos.z - player.pos.z);
          if (e < d) {
            d = e;
            q = m.v.pos;
          }
        }
    const s = Math.sin(player.yaw),
      c = Math.cos(player.yaw);
    return sound.siren(
      G.over || my.heist.time(net.now()) < 0 ? 0 : my.heist.cop ? 0.24 : clamp(1.05 - d / 170, 0, 1),
      q ? -((q.x - player.pos.x) * c - (q.z - player.pos.z) * s) / 24 : 0,
      d < 16 ? 1 : 0
    );
  }
  if (patrol.on && !(G.paused || G.over)) return sound.siren(patrol.prey?.state === 'fuga' ? 0.3 : 0, 0, patrol.prey?.d < 30 ? 1 : 0);
  const u = police.on;
  if (!u.length || G.state !== 'city' || (G.paused && !net.on)) return sound.siren(0);
  let b = null;
  for (const q of u) if (!b || q.d < b.d) b = q;
  const s = Math.sin(player.yaw),
    c = Math.cos(player.yaw),
    dx = b.v.pos.x - player.pos.x,
    dz = b.v.pos.z - player.pos.z,
    d = Math.hypot(dx, dz);
  sound.siren(G.bust ? Math.max(0, 0.7 - G.bust.t * 0.18) : clamp(1.15 - d / 170, 0.05, 1), -(dx * c - dz * s) / 24, d < 16 ? 1 : 0);
}
