// Foto, copertine delle riviste e replay.

import { composeCover } from './cover.js';
import { earn, pads } from './flow.js';
import { draw } from './render.js';
import { save, sigOf, store } from './save.js';
import { U } from './shaders.js';
import { $, G, flash, my, net, player, police, replay, roam, sound } from './state.js';
import { COVERS, grade } from './tuning.js';
import { vehicle } from './vehicles.js';
import { terrain } from './world.js';

// una rivista alla volta: la prossima copertina che l'auto si merita
const nextCover = () => {
  const g = grade(sigOf(save.car));
  return COVERS.find(c => !save.covers.includes(c.id) && g >= c.need) || null;
};
let covT = 0;
export function coverSpot() {
  return my.cov;
}
export function coverCheck(dt) {
  covT -= dt;
  if (covT <= 0) {
    covT = 1;
    const c = net.on ? null : nextCover();
    if (c && c !== my.cov && !my.shoot)
      my.hud.say(`Rivista ${c.name}`, `Vogliamo la tua ${vehicle(save.car).name} in copertina. Ti aspettiamo ${c.place}, alla colonna viola.`, 9000);
    my.cov = c;
  }
  if (my.cov && !my.shoot && !roam.duel && !police.active) {
    const d = Math.hypot(my.cov.at.x - player.pos.x, my.cov.at.z - player.pos.z);
    if (d < 6.5 && Math.abs(player.speed) < 6) photo(my.cov);
  }
}
// lo scatto: auto in posa, tre quarti anteriore, lo sfondo giusto alle spalle
export function photo(c) {
  my.auto = null;
  my.shoot = c;
  const w = my.views[0],
    a = c.at;
  player.place(a.x, a.z, a.yaw, a.y);
  const dx = a.x - c.back[0],
    dz = a.z - c.back[1],
    l = Math.hypot(dx, dz) || 1,
    ux = dx / l,
    uz = dz / l;
  player.yaw = Math.atan2(ux, uz) + 0.62;
  const sx = uz,
    sz = -ux,
    S = player.S,
    D = 5.2 + S.hl * 1.5,
    fw = 0.42 * S.hl,
    cam = [a.x + ux * D + sx * 1.1, a.y + 0.75 + S.hl * 0.12, a.z + uz * D + sz * 1.1];
  for (const q of my.traffic.cars)
    if (q.ok && Math.hypot(q.x - a.x, q.z - a.z) < 22) {
      q.ok = false;
      q.x = q.z = 9999;
    }
  const old = w.aim,
    mode = w.mode;
  w.cine = null;
  w.mode = 0;
  w.aim = function () {
    this.cam.position.set(...cam);
    if (!player.city) {
      const y = terrain(cam[0], cam[2]) + 0.6;
      if (this.cam.position.y < y) this.cam.position.y = y;
    }
    this.look.set(a.x + Math.sin(player.yaw) * fw, a.y + 0.98 + S.hl * 0.08, a.z + Math.cos(player.yaw) * fw);
    this.cam.up.set(0, 1, 0);
    this.cam.fov = 44;
    this.dist = 1;
  };
  sound.burst(0.12, 'highpass', 3000, 1, 0.2);
  flash.v = 1.2;
  my.lampsOn = true;
  U.uFlash.value = 0.35;
  w.snap = true;
  draw(3);
  for (let i = 0; i < 3; i++) draw(0.016);
  composeCover($('kCan'), my.renderer.domElement, c, vehicle(save.car).name, grade(sigOf(save.car)), save.covers.length + 1);
  w.aim = old;
  w.mode = mode;
  w.snap = true;
  G.paused = true;
  $('hud').classList.remove('on');
  pads(false);
  my.menus.cover(c, () => {
    save.covers.push(c.id);
    earn(c.pay, `Copertina di ${c.name}`);
    sound.ui('done');
    store();
    my.shoot = null;
    my.cov = null;
    covT = 2;
    G.paused = false;
    $('hud').classList.toggle('on', !my.hideHud);
    pads(true);
    my.last = performance.now();
    $('view').focus({ preventScroll: true });
  });
}
// ---- foto
export function openPhoto() {
  if (
    G.photo ||
    net.on ||
    G.bust ||
    G.replay ||
    G.den ||
    my.shoot ||
    (G.state !== 'city' && G.state !== 'race') ||
    (G.race && (G.race.time < 0 || G.over))
  )
    return;
  G.fromPause = G.paused;
  G.paused = true;
  $('pause').hidden = true;
  my.menus.cur = null;
  $('hud').classList.remove('on');
  pads(false);
  G.photo = true;
  my.photoMode.open(my.views[0].v);
  G.dirty = 3;
}
export function closePhoto() {
  if (!G.photo) return;
  G.photo = false;
  my.photoMode.close();
  my.views[0].snap = true;
  G.dirty = 3;
  if (G.fromPause) {
    my.menus.pause(true);
    return;
  }
  G.paused = false;
  $('hud').classList.toggle('on', !my.hideHud);
  pads(true);
  sound.resume();
  my.last = performance.now();
  $('view').focus({ preventScroll: true });
}
// ---- replay
const CAMS = [
  ['Camere da film', null],
  ['Inseguimento', 0],
  ['Dall’alto', 4],
  ['Cofano', 2]
];
let camN = 0;
export function filmCam(n) {
  camN = (camN + n) % CAMS.length;
  const w = my.views[0],
    c = CAMS[camN];
  if (c[1] === null) {
    w.cine = { t: 0 };
  } else {
    w.cine = null;
    w.mode = c[1];
  }
  w.snap = true;
  $('fmCam').textContent = c[0];
}
export function playReplay() {
  if (!replay.ok || net.on || !G.race) return;
  $('results').hidden = true;
  G.replay = true;
  replay.play();
  camN = 0;
  filmCam(0);
  my.views[0].v = my.views[0].r?.v || player;
  $('fmCar').textContent = my.views[0].r?.name || 'Tu';
  $('fmPlay').textContent = 'Ferma';
  $('fmSlow').setAttribute('aria-pressed', false);
  $('fmMsg').textContent = '';
  $('hud').classList.remove('on');
  pads(false);
  $('film').hidden = false;
  $('fmOut').focus({ preventScroll: true });
}
export function stopReplay() {
  if (!G.replay) return;
  my.clip.stop();
  replay.at = replay.end;
  replay.i = 0;
  replay.hold = false;
  replay.step(0);
  G.replay = false;
  replay.on = true;
  my.views[0].cine = null;
  my.views[0].mode = save.set.viewRace;
  my.views[0].snap = true;
  $('film').hidden = true;
  $('results').hidden = false;
  $('eNext').focus({ preventScroll: true });
}
export function film(dt) {
  if (replay.step(dt)) my.views[0].snap = true;
  const a = replay.L[0][0];
  if (document.activeElement !== $('fmBar') || !replay.hold) $('fmBar').value = Math.round(((replay.at - a) / Math.max(replay.end - a, 1)) * 1000);
}
