// La prima corsa: poco più di un minuto, quattro cose da provare. Solo per chi comincia, e si può saltare in qualunque momento.

import { pads, quit } from './flow.js';
import { startRace } from './grid.js';
import { nameOf, used } from './keys.js';
import { save, store } from './save.js';
import { $, G, my, player, sound } from './state.js';

export const FIRST = { id: 'prima', k: 'prima', name: 'Prima corsa', jp: '初', track: 'denki', how: '' };
// Ogni passo: che cosa dire con tastiera o gamepad (fra graffe l'azione), che cosa dire sul telefono, quando basta così.
// lim: secondi, poi si va avanti lo stesso
const STEPS = [
  {
    name: 'Sterzo',
    say: 'Accelera con {up} e sterza con {left} e {right}. Passa le prime curve.',
    pad: 'Accelera con {up} e sterza con la levetta sinistra. Passa le prime curve.',
    tch: {
      leva: 'Il gas va da solo. Appoggia il pollice a sinistra e scorri per sterzare.',
      frecce: 'Il gas va da solo. Sterza con le due frecce a sinistra.',
      tilt: 'Il gas va da solo. Sterza inclinando il telefono.'
    },
    lim: 22,
    ok: s => s.far > 320 && s.turn > 1.6
  },
  {
    name: 'Freno a mano',
    say: 'Alla prossima curva: sterza e dai un colpo di {hand}. L’auto scivola: tieni gas e sterzo.',
    tch: 'Alla prossima curva: sterza e tocca Derapa. L’auto scivola: tieni lo sterzo.',
    lim: 19,
    ok: s => s.slide > 0.9
  },
  {
    name: 'Turbo',
    say: 'Sul dritto tieni premuto {boost}: è il turbo. Si ricarica derapando e in scia.',
    tch: 'Sul dritto tieni premuto Turbo. Si ricarica derapando e in scia.',
    lim: 14,
    on: () => (player.boost = 1),
    ok: s => s.boost > 1.4
  },
  {
    name: 'Trappola',
    say: 'Raggiungi Mika. Quando compare il segnale premi {act}: la trappola scatta su di lei.',
    tch: 'Raggiungi Mika. Quando compare il tasto della trappola toccalo: scatta su di lei.',
    lim: 28,
    on: () => bring(),
    ok: s => s.trap
  }
];
let run = null; // { i, t, far, turn, slide, boost, trap, race, me, him, end }

export function startFirst() {
  my.menus.start(() => {
    save.intro = 1;
    store();
    G.champ = null;
    startRace({
      mode: 'scuola',
      lesson: FIRST,
      track: FIRST.track,
      rev: false,
      laps: 99,
      diff: 'facile',
      num: 2,
      split: false,
      traps: true,
      seed: 3
    });
  });
}
// appena aperto il gioco, a chi non ha salvataggi
export function welcome() {
  if (save.intro) return;
  my.menus.ask(
    {
      title: 'Benvenuto a Yakō',
      text: 'Prima volta? Un minuto di prova: sterzo, freno a mano, turbo e una trappola. Puoi saltarla quando vuoi.',
      next: 'Comincia la prova',
      other: 'Salta'
    },
    ok => {
      if (ok) return startFirst();
      save.intro = 1;
      store();
    }
  );
}
export const firstGrid = () => [{ name: 'Mika', veh: 'mame', paint: 0xffa0c8, neon: 0xff3b2a, kind: 'ai', id: 'ai0' }];
export function beginFirst(race, me) {
  const him = race.racers.find(r => r !== me);
  run = { i: -1, t: 0, race, me, him, yaw: me.v.yaw, s: me.s };
  // Mika entra in scena solo all'ultimo passo: fino ad allora sta fuori dal mondo, ferma
  him.v.remote = true;
  him.v.place(0, -4000, 0);
  $('first').hidden = false;
  $('fDots').innerHTML = STEPS.map(s => `<li>${s.name}</li>`).join('');
  $('fSkip').onclick = () => {
    stopFirst();
    quit('home');
  };
  next();
}
export function stopFirst() {
  run = null;
  $('first').hidden = true;
}
function set(r, s, d) {
  const M = run.race.track.main,
    L = run.race.track.len,
    p = M.sample(s, d);
  r.v.place(p.x, p.z, p.yaw, p.y);
  r.s = ((s % L) + L) % L;
  r.v.st.i = r.v.stF.i = r.v.stR.i = M.at(Math.round(r.s / M.ds));
}
// Mika parte davanti a chi guida, prima di una trappola: abbastanza vicina da raggiungerla, abbastanza lontana da non vederla comparire
function bring() {
  player.boost = 1;
  const { race, me, him } = run,
    L = race.track.len,
    d = Math.min(...race.track.traps.map(p => (p.s - me.s + 2 * L) % L).filter(q => q > 170), 400);
  him.v.remote = false;
  set(him, me.s + Math.min(130, d - 60), 0);
  him.v.boost = 0;
}
function next() {
  run.i++;
  $('first').classList.remove('now');
  Object.assign(run, { t: 0, far: 0, turn: 0, slide: 0, boost: 0, trap: false, end: 0 });
  const S = STEPS[run.i];
  S?.on?.();
  run.said = '';
  [...$('fDots').children].forEach((e, i) => (e.className = i < run.i ? 'ok' : i === run.i ? 'on' : ''));
}
// la frase del passo, con i tasti di chi sta giocando adesso: cambia da sola se si prende in mano il gamepad
function tell() {
  const S = STEPS[run.i];
  if (!S) return;
  let t;
  if (G.touch) t = typeof S.tch === 'string' ? S.tch : S.tch[my.touch.kind];
  else {
    const dev = used.dev;
    t = ((dev === 'p' && S.pad) || S.say).replace(/\{(\w+)\}/g, (_, a) => `<kbd>${nameOf(a, dev)}</kbd>`);
  }
  if (t === run.said) return;
  run.said = t;
  $('fSay').innerHTML = t;
}
export const firstTrap = by => {
  if (run && by === run.me) run.trap = true;
};
export function firstStep(dt) {
  if (!run) return;
  const S = STEPS[run.i],
    v = run.me.v;
  tell();
  // chi guida tiene Mika a portata: se si allontana troppo rallenta
  if (S?.name === 'Trappola') {
    const gap = run.race.track.main.closedDelta(run.him.s, run.me.s),
      now = !!run.race.aim(run.me);
    // sotto l'insegna Mika rallenta: chi comincia ha il tempo di leggere e premere
    run.him.pace = now ? 9 : gap > 90 ? 13 : gap < 30 ? 27 : 19;
    $('first').classList.toggle('now', now);
    if (v.boost < 0.55) v.boost = 0.55;
  }
  if (run.race.time < 0 || !S) return;
  let q = v.yaw - run.yaw;
  q = Math.atan2(Math.sin(q), Math.cos(q));
  run.yaw = v.yaw;
  run.t += dt;
  run.turn += Math.abs(q);
  run.far += Math.max(0, v.speed) * dt;
  if (v.slip > 0.25 && Math.abs(v.speed) > 7) run.slide += dt;
  if (v.boosting) run.boost += dt;
  $('fBar').style.width = Math.round(100 * Math.max(0, 1 - run.t / S.lim)) + '%';
  if (!run.end) {
    if (S.ok(run)) {
      run.end = 0.9;
      $('fDots').children[run.i].className = 'ok';
      my.hud.toast(`${S.name}: fatto`, 'good');
      sound.ui('take');
    } else if (run.t > S.lim) run.end = 0.01;
    return;
  }
  if ((run.end -= dt) > 0) return;
  if (run.i < STEPS.length - 1) return next();
  finish();
}
function finish() {
  G.over = true;
  pads(false);
  $('hud').classList.remove('on');
  $('first').hidden = true;
  sound.ui('done');
  my.menus.ask(
    {
      title: 'Sai già guidare',
      text: 'La Carriera dura dodici notti, ognuna con un rivale e tre incarichi. La prima è facile: ti aspetta Jiro, tassista da ventidue anni.',
      next: 'Comincia la Carriera',
      other: 'Vai al menu'
    },
    ok => {
      if (ok) my.screens.tab = 'notti';
      quit(ok ? 'carriera' : 'home');
    }
  );
}
