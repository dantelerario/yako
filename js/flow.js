// Passaggi fra menu, gara e città: tende, pausa, uscita, pulizia della scena.

import { toggleAuto } from './autopilot.js';
import { View } from './cameras.js';
import { leaveDen } from './den.js';
import { closePhoto, stopReplay } from './film.js';
import { yen } from './hud.js';
import { save, store } from './save.js';
import { U } from './shaders.js';
import { SHOTS } from './shots.js';
import { TRACKS as SONGS } from './sound.js';
import {
  $,
  G,
  TEST,
  block,
  courier,
  focus,
  input,
  law,
  my,
  net,
  p2,
  patrol,
  player,
  police,
  ram,
  reflex,
  replay,
  roam,
  school,
  sound,
  tape,
  taxi
} from './state.js';
import { closeRoads } from './traffic.js';

export function fail(msg) {
  $('load').hidden = false;
  $('step').textContent = msg;
  $('bar').parentElement.hidden = true;
  $('fade').style.opacity = 0;
}
// passa dai comandi sullo schermo a quelli da tastiera e viceversa, per chi ha tutti e due
export function setTouch(v) {
  if (G.touch === v) return;
  G.touch = v;
  document.documentElement.classList.toggle('touch', v);
  my.touch.apply();
  pads(my.padsOn);
  my.shell?.offer();
  my.menus?.refresh();
  resize();
}
export function pads(v) {
  my.padsOn = v;
  my.touch.show(v && G.touch && my.views.length < 2);
  my.shell?.awake(v);
}
// tasto indietro del telefono: vero se resta nel gioco
export function goBack() {
  if (!$('cover').hidden) {
    $('kOk').click();
    return true;
  }
  if (G.photo) {
    closePhoto();
    return true;
  }
  if (G.replay) {
    stopReplay();
    return true;
  }
  if (!$('frasi').hidden) {
    $('frasi').hidden = true;
    return true;
  }
  if (G.den && !my.menus.over()) {
    leaveDen();
    return true;
  }
  if (G.bust) {
    if (!$('bOut').disabled && !$('bust').hidden) $('bOut').click();
    return true;
  }
  if (!$('turn').hidden) {
    $('turn').hidden = true;
    my.shell.wait = null;
    return true;
  }
  if (!$('install').hidden) {
    $('install').hidden = true;
    return true;
  }
  if (my.menus.over()) {
    my.menus.back();
    return true;
  }
  if (!$('results').hidden) {
    $('eMenu').click();
    return true;
  }
  if (G.state === 'race' || G.state === 'city') {
    if (!my.shoot) pause(!G.paused);
    return true;
  }
  return false;
}
export function resize() {
  const w = innerWidth,
    h = innerHeight;
  if (!w || !h) return;
  G.dirty = 3;
  const r = my.bigR || Math.min(devicePixelRatio || 1, my.Q.scale) * my.dyn,
    W = Math.max(320, Math.round(w * r)),
    H = Math.max(180, Math.round(h * r)),
    n = my.views.length;
  if (W !== my.sizeW || H !== my.sizeH || !my.post.main) {
    my.sizeW = W;
    my.sizeH = H;
    my.renderer.setSize(W, H, false);
    my.post.resize(W, H);
    my.ground.mirror.resize((W / n) * my.Q.reflect, H * my.Q.reflect);
  }
  my.views.forEach((v, i) => {
    v.cam.aspect = w / n / h;
    v.rect = [Math.round(W / n) * i, 0, Math.round(W / n), H];
  });
  my.hud?.resize();
}
export function setViews(list) {
  my.views = list;
  my.sizeW = 0;
  $('hud').classList.toggle('duo', list.length > 1);
  resize();
}
// cambio scena: sei tende si chiudono, si monta la scena nuova, le tende si alzano
export const flip = (fn, ms = 290) => {
  if (TEST) return void setTimeout(fn, 0);
  const f = $('slats');
  f.classList.add('shut');
  setTimeout(() => {
    fn();
    requestAnimationFrame(() => requestAnimationFrame(() => f.classList.remove('shut')));
  }, ms);
};
export function audio() {
  sound.station = save.set.station || 0;
  sound.vol = { music: save.set.music, fx: save.set.fx };
  try {
    sound.init();
  } catch (e) {
    console.warn('audio non disponibile', e);
  }
}
export function clearRun() {
  my.street?.stop();
  ram.stop();
  tape.stop();
  reflex.start(save);
  school.stop();
  my.ideal?.hide();
  replay.drop();
  my.clip?.stop();
  G.replay = G.den = G.quick = false;
  if (G.photo) {
    G.photo = false;
    my.photoMode.close();
  }
  for (const id of ['covo', 'film', 'frasi']) $(id).hidden = true;
  $('hud').classList.remove('test');
  kit(false);
  player.pull = player.tough = p2.pull = p2.tough = 1;
  my.fleet.prune(true);
  my.fx.clear();
  roam.stop();
  police.stop();
  my.hud?.heat(null);
  G.bust = G.out = null;
  $('bust').hidden = true;
  $('nab').className = '';
  my.people.actors.length = 0;
  my.people.hush = 1.5;
  my.traffic.extra = [];
  sound.siren(0);
  my.hud?.duel(null);
  my.hud?.trial(null);
  my.shoot = null;
  if (my.tv) {
    my.tv.dispose();
    my.tv = null;
  }
  closeRoads(null);
  my.people.track = null;
  for (const p of my.people.list) p.b = null;
  my.ghost.hide();
  my.auto = null;
  for (const m of [courier, taxi]) {
    m.offers = [];
    m.drop();
    m.on = false;
  }
  my.miss = courier;
  patrol.stop();
  block.stop();
  law.reset();
  player.flat = 0;
  $('hud').classList.remove('cab');
  player.dmg = p2.dmg = null;
  U.uCount.value = -1;
  G.race = null;
  G.over = false;
  G.jailed = 0;
  my.heist = null;
  $('tags').textContent = '';
  $('order').textContent = '';
  my.rhs = [];
  $('rhs').textContent = '';
  $('hud').classList.remove('racing');
  my.hud.say('', '', 1);
  my.rec = null;
}
export function quit(to = 'home') {
  if (net.on && to !== 'lobby') net.leave();
  flip(() => {
    clearRun();
    G.champ = null;
    G.won = false;
    G.state = 'menu';
    G.paused = false;
    setViews([new View(0)]);
    $('hud').classList.remove('on');
    pads(false);
    $('pause').hidden = $('results').hidden = true;
    restoreSong();
    sound.resume();
    focus.pos.set(...SHOTS[0](0)[0]);
    my.traffic.populate(focus.pos.x, focus.pos.z);
    my.menus.show(to);
  });
  store();
}
export const toLobby = () => quit('lobby');
export function restoreSong() {
  if (my.songBack !== null) {
    const s = my.songBack;
    my.songBack = null;
    if (SONGS[sound.station]?.race) sound.tune(s, true);
  }
}
export function pause(on) {
  if (G.replay || G.photo || G.den) {
    if (!on && G.den) leaveDen();
    return;
  }
  if (on && (G.state === 'race' || G.state === 'city') && !G.paused && !G.over && !G.bust) {
    G.paused = true;
    $('hud').classList.remove('on');
    pads(false);
    my.menus.pause(true);
    if (!net.on) sound.suspend();
    store();
  } else if (!on && G.paused) {
    G.paused = false;
    G.quick = false;
    my.menus.pause(false);
    $('hud').classList.toggle('on', !my.hideHud);
    pads(true);
    $('view').focus({ preventScroll: true });
    sound.resume();
    my.last = performance.now();
  }
}
export function subtitle() {
  $('wSub').textContent = net.on
    ? 'Giro insieme'
    : G.job === 'pattuglia'
      ? `${save.caught} arresti in carriera`
      : G.job === 'taxi'
        ? save.shift.taxi
          ? `miglior turno ${yen(save.shift.taxi)}`
          : 'Primo turno in taxi'
        : save.done
          ? `${save.done} ${save.done === 1 ? 'consegna' : 'consegne'}, miglior turno ${yen(save.best)}`
          : 'Primo turno';
}
export function earn(v, why) {
  save.yen += v;
  my.hud.money(save.yen);
  my.hud.toast(`${why} +${yen(v)}`, 'good');
}
export function hitFx(v, k, car, kind, nx, nz) {
  sound.crash(k);
  my.fx.bump(v, k, nx, nz);
  if (v === player) {
    if (k > 3) {
      input.rumble(k / 14, 90 + k * 14);
      if (G.touch && k > 7) my.touch.buzz(18);
    }
    my.street.crash(k);
  }
  for (const w of my.views) if (w.v === v) w.shake = Math.min(1, w.shake + k * 0.05);
  if (v === player && G.state === 'city') {
    roam.hurt(k);
    my.miss.damage(k * (car ? 1 : 0.9));
    if (my.auto && k > 6) toggleAuto();
  }
  const n = Math.min(26, k * 2.4);
  for (let i = 0; i < n; i++)
    my.spray.emit(
      v.pos.x + (Math.random() - 0.5) * 2,
      v.y + 0.4 + Math.random() * 0.6,
      v.pos.z + (Math.random() - 0.5) * 2,
      (Math.random() - 0.5) * 9,
      1 + Math.random() * 3,
      (Math.random() - 0.5) * 9,
      0.14,
      0.5
    );
  void kind;
}
export const kit = v => {
  const e = $('kit');
  if (e) e.hidden = !v || net.on;
};
