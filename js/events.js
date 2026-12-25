// Quello che succede in gara e va raccontato a chi guida: trappole, giri, speronate, consigli.

import { firstStep, firstTrap } from './first.js';
import { pads } from './flow.js';
import { yen } from './hud.js';
import { clock } from './race.js';
import { ghostKey, save, store } from './save.js';
import { goals as lessonGoals, show as lessonShow } from './school.js';
import { U } from './shaders.js';
import { $, G, TEST, flash, input, my, net, player, ram, reflex, replay, school, sound } from './state.js';
import { TRAPS } from './traps.js';

export const toast = (w, t, k) => {
  if (!w || w.k === 0 || my.views.length < 2) my.hud.toast(t, k);
  else my.hud.toast(t, k);
};
// ---- eventi di gara
const near1 = (x, z) => Math.min(...my.views.map(w => (w.v ? Math.hypot(w.v.pos.x - x, w.v.pos.z - z) : 1e9)));
export function onTrap(p, by, t) {
  replay.trap(p.n, t);
  if (by) ram.trap = { r: by, t, s: p.s };
  firstTrap(by);
  const D = TRAPS[p.kind],
    mine = by && isMine(by),
    d = near1(p.x, p.z);
  if (net.on && by && !by.v.remote) net.tell({ k: 'trap', n: p.n, t });
  if (d < 140) {
    sound.burst(0.9, 'lowpass', 420, 0.8, 0.5 * (1 - d / 160), 60);
    for (const w of my.views) if (w.v && Math.hypot(w.v.pos.x - p.x, w.v.pos.z - p.z) < 70) w.shake = Math.min(1, w.shake + 0.4);
  }
  if (mine) {
    my.hud.toast(`${D.name}!`, 'good');
    sound.ui('take');
  } else if (my.views.some(w => w.r && G.race.track.main.closedDelta(p.s, w.r.s) > 0 && G.race.track.main.closedDelta(p.s, w.r.s) < 120)) {
    my.hud.toast(`${D.name} davanti a te!`, 'bad');
    sound.horn(0.12, 0, 1);
  }
}
export function onLaunch(r, q) {
  if (!isMine(r)) return;
  if (q > 0) {
    my.hud.toast('Partenza perfetta', 'good');
    sound.ui('near');
  } else if (q < 0 && G.race.drag) {
    my.hud.toast('Troppi giri, pattini', 'bad');
    sound.burst(0.5, 'bandpass', 1500, 2, 0.2);
  }
}
export function onChain(r, e, pts) {
  if (!isMine(r)) return;
  if (e === 'presa') {
    my.hud.toast(`+${pts.toLocaleString('it-IT', { useGrouping: 'always' })}`, 'good');
    sound.ui('near');
  } else {
    my.hud.toast('Catena persa', 'bad');
    sound.tone(220, 0.18, 0.07, 'square', 140);
  }
}
export function bolted(s) {
  const d = near1(s.x, s.z);
  if (d < 260) {
    sound.thunder(0.05 + d / 340);
    flash.v = Math.max(flash.v, 1.1 * (1 - d / 300));
  }
}
// spiegazioni brevi, una volta sola ciascuna
const TIPS = {
  nastro: [
    'Riavvolgi',
    'Una curva sbagliata? Premi {rewind} e la gara torna indietro: tienilo premuto per tornare di più. ' +
      'Con {slow}, invece, il tempo rallenta per qualche secondo.',
    'Una curva sbagliata? 戻 riporta indietro la gara, tienilo premuto per tornare di più. 瞬 rallenta il tempo per qualche secondo.'
  ],
  strada: [
    'Fama',
    'Derapate, sorpassi al pelo, salti: quello che fai di fila diventa una catena e dà fama. Portala in un covo per tenerla. Con {map} apri la mappa.',
    'Derapate, sorpassi al pelo, salti: quello che fai di fila diventa una catena e dà fama. Portala in un covo per tenerla. Tocca la mappa per aprirla.'
  ],
  gara: [
    'Turbo',
    'Il turbo non torna più da solo: si carica in scia, derapando, guidando pulito e cambiando marcia nel rosso con {shift}.',
    'L’anello del turbo si riempie in scia, derapando e guidando pulito. Se compare Marcia, toccalo subito.'
  ]
};
export function tip(k) {
  k = ['campionato', 'inseguimento'].includes(k) ? 'gara' : k;
  if (!TIPS[k] || save.tips[k] || my.views.length > 1) return;
  save.tips[k] = 1;
  store();
  setTimeout(
    () => {
      if (G.state === 'race' || G.state === 'city') my.hud.say(TIPS[k][0], TIPS[k][G.touch ? 2 : 1], 9000);
    },
    TEST ? 0 : G.touch ? 14000 : 6500
  );
}
// le prime due volte i comandi si spiegano da soli, finché non parte la gara
export function coach() {
  const n = save.tips.pads || 0,
    el = $('touch');
  el.classList.remove('coach');
  clearTimeout(coach.t);
  if (!G.touch || n > 1 || my.views.length > 1 || G.race?.o.lesson?.k === 'prima') return;
  save.tips.pads = n + 1;
  $('tTip1').textContent = { leva: 'Appoggia il pollice e scorri per sterzare', frecce: 'Destra e sinistra', tilt: 'Sterza inclinando il telefono' }[
    my.touch.kind
  ];
  $('tTip2').textContent = autoGas() ? 'Tieni il Gas finché l’anello è verde: scatti meglio. Poi accelera da sola' : 'Gas e freno li dai tu';
  el.classList.add('coach');
  coach.t = setTimeout(() => el.classList.remove('coach'), 7500);
}
export const autoGas = () => G.touch && save.set.gas !== false && !!G.race && !G.race.drag;
export const isMine = r => my.views.some(w => w.r === r);
export function count(k) {
  U.uCount.value = k;
  if (k > 0) {
    sound.tone(440, 0.16, 0.16, 'square');
    for (const h of my.rhs) h.big(String(k));
  } else {
    U.uCount.value = -1;
    sound.tone(880, 0.5, 0.18, 'square');
    for (const h of my.rhs) h.big('走れ', 900);
  }
}
const tuned = r => !!r.prep?.up && Object.values(r.prep.up).some(Boolean);
export function onLap(r, t) {
  if (!isMine(r) || G.race.drift) return;
  const T = G.race.track,
    key = T.d.id + (T.rev ? '~' : ''),
    b = save.laps[key];
  if (r.bent === r.lap - 1) return my.hud.toast(`Giro in ${clock(t)}, riavvolto: non vale per i record`);
  // i record si fanno con l'auto di serie: in cronometro l'officina non vale
  if ((!b || t < b.t) && !tuned(r)) {
    save.laps[key] = { t, veh: r.veh };
    store();
    my.hud.toast(`Giro record ${clock(t)}`, 'good');
    sound.ui('near');
  } else my.hud.toast(`Giro in ${clock(t)}`);
  if (my.rec && r.v === player) {
    if (!my.rec.best || t < my.rec.best.t) {
      my.rec.best = { t, veh: r.veh, d: my.rec.cur };
      try {
        localStorage.setItem(ghostKey(T), JSON.stringify(my.rec.best));
      } catch {
        /* spazio non disponibile */
      }
      if (!my.rec.rival) my.ghost.show(r.veh);
    }
    if (my.rec.rival) {
      const e = t - my.rec.rival.t;
      if (e < 0 && !my.rec.won) {
        my.rec.won = true;
        my.hud.toast(`Hai battuto ${my.rec.rival.name}!`, 'cash');
        sound.ui('done');
        my.hud.say('Sfida vinta', `Sei stato più veloce di ${Math.abs(e).toFixed(2).replace('.', ',')} s. Dalla pausa puoi rimandargliela.`, 8000);
      } else
        my.hud.toast(
          e < 0
            ? `${Math.abs(e).toFixed(2).replace('.', ',')} s meglio di ${my.rec.rival.name}`
            : `${e.toFixed(2).replace('.', ',')} s da ${my.rec.rival.name}`,
          e < 0 ? 'good' : 'bad'
        );
    } else if (!save.tips.dare) {
      save.tips.dare = 1;
      my.hud.say('Consiglio', 'Dalla pausa puoi mandare questo giro a un amico: correrà contro il tuo fantasma.', 8000);
    }
    my.rec.cur = [];
    my.rec.t = 0;
  }
  if (r.lap === G.race.laps && G.race.mode !== 'cronometro' && G.race.mode !== 'inseguimento') {
    my.hud.toast('Ultimo giro!', 'cash');
    sound.ui('take');
  }
}
export function onFinish(r) {
  if (net.on && !r.v.remote) net.tell({ k: 'fin', i: r.id, t: r.finish, b: r.best, p: r.pts || 0, x: r.vmax || 0 });
  if (G.race.pair) return;
  if (isMine(r)) {
    const p = G.race.drift ? G.race.order.indexOf(r) + 1 : G.race.racers.filter(q => q.finish && q.finish <= r.finish).length;
    my.rhs[my.views.findIndex(w => w.r === r)]?.big(p + '°', 2600);
    sound.ui(p <= 3 ? 'done' : 'late');
  }
}
export function onOut(r) {
  if (net.role === 'host') net.tell({ k: 'out', i: r.id });
  my.hud.toast(isMine(r) ? 'Sei fuori!' : `${r.name} è fuori`, 'bad');
  sound.ui('late');
  for (let i = 0; i < 30; i++)
    my.spray.emit(r.v.pos.x, 0.6, r.v.pos.z, (Math.random() - 0.5) * 10, Math.random() * 6, (Math.random() - 0.5) * 10, 0.7, 0.9, 0.2);
  if (isMine(r)) {
    const w = my.views.find(q => q.r === r),
      n = G.race.order.find(q => !q.out);
    if (n) w.v = n.v;
  }
}
// un'auto è finita fuori combattimento. by: chi è stato, null se ha fatto tutto da sola
const HOW = { colpo: 'è fuori!', muro: 'contro il muro!', ostacolo: 'è fuori!', trappola: 'nella trappola!', vuoto: 'giù nel vuoto!' };
export function knocked(r, by, how) {
  debris(r);
  if (by) by.v.gain(0.55, 'fuori');
  if (by && isMine(by)) cheer(r, by, how);
  else rumour(r, by, how);
}
// festa, rallentatore e premi: solo per chi guida su questo schermo
function cheer(r, me, how) {
  my.hud.toast(`${r.name} ${HOW[how]}`, 'cash');
  reflex.feed(0.35);
  reflex.hit(my.views.length > 1 ? 0 : 0.6);
  sound.crash(14);
  sound.tone(110, 0.5, 0.3, 'square', 44);
  sound.ui('take');
  for (const w of my.views) if (w.r === me) w.shake = Math.min(1, w.shake + 0.5);
  input.rumble(0.9, 260);
  my.touch.buzz([20, 40, 30]);
  if (me.v === player) {
    my.diary.note('ko');
    save.yen += 60;
    my.hud.money(save.yen);
  }
  if (!save.tips.ko) {
    save.tips.ko = 1;
    my.hud.say('Speronata', 'Chi finisce fuori ti ricarica il turbo e resta fermo qualche secondo.', 6000);
  }
}
// se la sono vista fra loro: una riga di cronaca e un rumore che cala con la distanza, muto oltre i 60 metri
const FAR = 60;
function rumour(r, by, how) {
  const k = 1 - near1(r.v.pos.x, r.v.pos.z) / FAR;
  const text = !by
    ? `${r.name} finisce nella sua trappola`
    : how === 'trappola'
      ? `${r.name} nella trappola di ${by.name}`
      : `${by.name} butta fuori ${r.name}`;
  my.hud.toast(text);
  if (k <= 0) return;
  sound.burst(0.3, 'lowpass', 1200, 0.8, 0.4 * k * k, 160);
  sound.tone(92, 0.22, 0.4 * k * k, 'sine', 40);
}
// pezzi, fumo e scintille dove l'auto si è fermata
function debris(r) {
  for (let i = 0; i < 26; i++)
    my.spray.emit(
      r.v.pos.x + (Math.random() - 0.5) * 2,
      r.v.h + 0.6,
      r.v.pos.z + (Math.random() - 0.5) * 2,
      r.v.vel.x * 0.5 + (Math.random() - 0.5) * 10,
      2 + Math.random() * 5,
      r.v.vel.z * 0.5 + (Math.random() - 0.5) * 10,
      0.5,
      1.2,
      i % 3 ? 0.4 : -1
    );
  my.fx.streaks.sparks(24, r.v.pos.x, r.v.gy + 0.4, r.v.pos.z, 0, 1, r.v.vel.x * 0.5, r.v.vel.z * 0.5, r.v.gy + 0.02, 1);
}
// prova della scuola, e aiuti da mostrare in gara
export function raceKit(dt, race) {
  if (!race.o.lesson || G.over) return;
  if (race.o.lesson.k === 'prima') return firstStep(dt);
  const e = school.step(dt);
  my.hud.card(race.time < 0 ? { name: race.o.lesson.name, big: race.o.lesson.jp, goal: '' } : school.text());
  if (!e) return;
  const L = race.o.lesson,
    old = save.school[L.id] || 0,
    up = e.medal > old,
    g = lessonGoals(L),
    N = ['', 'Bronzo', 'Argento', 'Oro!'];
  G.over = true;
  pads(false);
  let pay = 0;
  if (up) {
    save.school[L.id] = e.medal;
    pay = (e.medal - old) * 500;
    save.yen += pay;
    my.hud.money(save.yen);
    my.diary.fame((e.medal - old) * 90, true);
    my.diary.trophies();
  }
  store();
  sound.ui(e.medal ? 'done' : 'late');
  $('hud').classList.remove('on');
  G.won = e.medal === 3;
  my.menus.duel({
    title: e.medal ? N[e.medal] : 'Riprova',
    text:
      `${L.name}: ${e.v === null ? 'prova non valida' : lessonShow(L, e.v)}. ` +
      (e.medal === 3
        ? 'Meglio di così non si può.'
        : `Per ${e.medal === 2 ? 'l’oro' : e.medal === 1 ? 'l’argento' : 'il bronzo'}: ${lessonShow(L, g[2 - e.medal])}.`) +
      `${pay ? ` Premio ${yen(pay)}.` : ''}`,
    next: e.medal === 3 ? 'Torna a scuola' : 'Riprova',
    other: 'Torna a scuola'
  });
}
