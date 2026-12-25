// Un fotogramma: auto da mostrare, schizzi, camere, riflessi, quadro.

import { dazed } from './driver.js';
import { CUT, HIGH, blend, entrance } from './cameras.js';
import { DISTRICTS, clamp, damp, hex, lerp } from './config.js';
import { bustCam, parked, wail } from './cops.js';
import { denCam } from './den.js';
import { autoGas } from './events.js';
import { RADARS, REDS } from './law.js';
import { KOBAN } from './layout.js';
import { wreck } from './player.js';
import { spots } from './roam.js';
import { NEONS, PAINTS, save, sigOf, skinOf } from './save.js';
import { U } from './shaders.js';
import { menuCam, model } from './shots.js';
import * as Sky from './sky.js';
import { $, G, V3, beacons, block, input, line, mates, my, net, patrol, player, police, reflex, roam, sound, tape, weather } from './state.js';
import { bots, zoneAt } from './town.js';
import { TRAPS } from './traps.js';
import { glow } from './tuning.js';
import { inCity, terrain } from './world.js';
import * as THREE from 'three';

const tint = (sig, neon) => {
  const [n, g] = glow(sig, neon, G.time);
  return { sig, neon: n, glow: g };
};
const cop = v => ({ v, paint: 0xf4f4f0, sig: null, neon: Math.floor(G.time * 5) % 2 ? 0xff1a2a : 0x2a5aff, glow: 1.5 });
const squad = () => {
  if (net.on) return [];
  const L = block.bodies.map(cop);
  if (patrol.prey) L.push({ v: patrol.v, paint: patrol.prey.paint, sig: null, neon: patrol.prey.neon, glow: 1, name: patrol.prey.name, tag: true });
  L.push(
    ...police.on.map(u => ({
      v: u.v,
      paint: 0xf4f4f0,
      sig: null,
      neon: Math.floor(G.time * 5 + u.k * 0.5) % 2 ? 0xff1a2a : 0x2a5aff,
      glow: police.level ? 1.7 : 0
    }))
  );
  void police.on.map(u => ({
    v: u.v,
    paint: 0xf4f4f0,
    sig: null,
    neon: Math.floor(G.time * 5 + u.k * 0.5) % 2 ? 0xff1a2a : 0x2a5aff,
    glow: police.level ? 1.7 : 0
  }));
  if (Math.hypot(player.pos.x - KOBAN.x, player.pos.z - KOBAN.z) < 170)
    for (const v of parked) L.push({ v, paint: 0xf4f4f0, sig: null, neon: 0x2a5aff, glow: 0.3, lamps: false });
  return L;
};
const drivers = () =>
  G.state === 'race'
    ? G.race.racers.filter(r => !r.out).map(r => ({ v: r.v, paint: r.paint, ...tint(r.sig, r.neon), skin: r.skin, flicker: r.ghostT > 0 || dazed(r), r }))
    : G.state === 'city'
      ? [
          {
            ...(patrol.on || my.heist?.cop
              ? cop(player)
              : {
                  v: player,
                  paint: PAINTS[save.paint] ?? PAINTS[0],
                  skin: skinOf(player.kind),
                  ...tint(sigOf(save.car), NEONS[save.neon] ?? NEONS[0])
                }),
            lamps: my.lampT > 0 ? Math.sin(my.lampT * 36) > 0 : my.lampsOn,
            blink: my.auto ? my.auto.blink : 0
          },
          ...(roam.who
            ? [
                {
                  v: roam.v,
                  paint: roam.who.paint,
                  ...tint(roam.who.sig, roam.who.neon),
                  name: roam.who.name,
                  tag: true,
                  lamps: !(roam.duel && roam.duel.pre > 0 && Math.sin(G.time * 30) > 0)
                }
              ]
            : []),
          ...squad(),
          ...my.street.cars(),
          ...[...mates.values()].filter(m => m.v.net).map(m => (m.cop ? { ...m, ...cop(m.v), name: m.name } : { ...m, ...tint(m.sig, m.neon) }))
        ]
      : G.show && my.modelAt
        ? [
            {
              v: model,
              paint: PAINTS[save.paint] ?? PAINTS[0],
              skin: G.showSkin || skinOf(model.kind),
              ...tint(G.showSig || sigOf(model.kind), NEONS[save.neon] ?? NEONS[0])
            }
          ]
        : [];
let em = 0;
export function emitSpray(dt) {
  em += dt;
  if (em < 1 / 60) return;
  em = 0;
  const cx = my.views[0].cam.position.x,
    cz = my.views[0].cam.position.z,
    go = (x, y, z, yaw, vx, vz, L, W, n, sz, red) => {
      const s = Math.sin(yaw),
        c = Math.cos(yaw);
      for (let i = 0; i < n; i++) {
        const sd = Math.random() < 0.5 ? -1 : 1,
          o = sd * W * 0.45;
        my.spray.emit(
          x - s * L * 0.34 + c * o,
          y + 0.16,
          z - c * L * 0.34 - s * o,
          vx * 0.45 + c * sd * (0.4 + Math.random() * 1.5) + (Math.random() - 0.5),
          0.8 + Math.random() * 1.9,
          vz * 0.45 - s * sd * (0.4 + Math.random() * 1.5) + (Math.random() - 0.5),
          sz * (0.7 + Math.random() * 0.7),
          0.4 + Math.random() * 0.45,
          red
        );
      }
    };
  for (const d of drivers()) {
    const p = d.v,
      v = Math.abs(p.speed);
    if (v < 7 || p.air > 0.05 || (p.kind === 'zero' && p.slip < 0.2)) continue;
    const own = my.views.some(w => w.v === p);
    if (!own && Math.hypot(p.pos.x - cx, p.pos.z - cz) > 60) continue;
    const n = (own ? v * 0.055 : v * 0.022) + p.slip * 3 + (p.wet > 0 ? 3 : 0);
    {
      const W = wreck(p);
      if (W > 1.1 && Math.random() < (W - 0.9) * 0.5) {
        const s = Math.sin(p.yaw),
          c = Math.cos(p.yaw),
          o = p.S.hl * 0.62;
        my.spray.emit(
          p.pos.x + s * o + (Math.random() - 0.5) * 0.5,
          p.h + 0.85,
          p.pos.z + c * o + (Math.random() - 0.5) * 0.5,
          p.vel.x * 0.55,
          1.3 + Math.random(),
          p.vel.z * 0.55,
          0.3 + W * 0.08,
          0.9 + Math.random() * 0.6,
          -1
        );
      }
    }
    go(
      p.pos.x,
      p.h,
      p.pos.z,
      p.yaw,
      p.vel.x,
      p.vel.z,
      p.S.hl * 2,
      p.S.hw * 2,
      Math.floor(n + Math.random()),
      0.2 + v * 0.0055 + p.slip * 0.1,
      p.brake ? 0.16 : 0.05
    );
    if (my.fx.rich) my.fx.drops(p, Math.floor((own ? v * 0.05 : v * 0.02) + p.slip * 1.6 + Math.random()));
    if (p.flat > 0)
      my.fx.streaks.sparks(
        3,
        p.pos.x - Math.sin(p.yaw) * p.S.hl * 0.6,
        p.gy + 0.08,
        p.pos.z - Math.cos(p.yaw) * p.S.hl * 0.6,
        -Math.sin(p.yaw),
        -Math.cos(p.yaw),
        p.vel.x * 0.6,
        p.vel.z * 0.6,
        p.gy + 0.02,
        0.5
      );
  }
  for (const c of my.traffic.cars)
    if (c.ok && c.v > 6 && Math.random() < 0.22 && Math.hypot(c.x - cx, c.z - cz) < 50)
      go(c.x, 0, c.z, c.yaw, Math.sin(c.yaw) * c.v, Math.cos(c.yaw) * c.v, c.L, c.W, 1, 0.26, 0.05);
}
// La fisica avanza a passi di 1/120 di secondo e lo schermo ha un altro ritmo: qui ogni auto si sposta del tempo rimasto, si disegna, e poi torna al suo posto
const held = [];
function ahead(t) {
  held.length = 0;
  if (!(t > 0) || G.paused) return;
  const go = v => {
    if (v.remote) return;
    held.push(v, v.pos.x, v.pos.z, v.yaw, v.y, v.wheelA);
    v.pos.x += v.vel.x * t;
    v.pos.z += v.vel.z * t;
    v.yaw += v.yawV * t;
    if (v.air > 0.05) v.y += v.vy * t;
    v.wheelA += (v.speed / 0.345) * t;
  };
  if (G.state === 'race')
    for (const r of G.race.racers) {
      if (!r.out) go(r.v);
    }
  else if (G.state === 'city' && !(my.auto && !my.auto.land)) {
    go(player);
    for (const b of bots) go(b.v);
  }
}
function rewind() {
  for (let i = 0; i < held.length; i += 6) {
    const v = held[i];
    v.pos.x = held[i + 1];
    v.pos.z = held[i + 2];
    v.yaw = held[i + 3];
    v.y = held[i + 4];
    v.wheelA = held[i + 5];
  }
  held.length = 0;
}
export function draw(dt) {
  ahead(G.state === 'race' ? G.race.acc : my.acc);
  try {
    paint(dt);
  } finally {
    rewind();
  }
}
let hudT = 0;
let eq = new Array(12).fill(0);
const hz = new THREE.Color();
const tv3 = new V3();
function paint(dt) {
  const on = G.state === 'city' || G.state === 'race',
    list = drivers();
  my.traffic.draw(dt, my.views[0].cam, null);
  my.fleet.draw(list, G.time);
  if (!G.paused || net.on) my.fx.draw(list, dt, my.views[0].cam.position.x, my.views[0].cam.position.z);
  if (my.flyers) {
    const c = my.views[0].cam.position;
    my.flyers.update(G.paused && !net.on ? 0 : dt, G.time, c, !my.views.some(w => w.top > 0.05) && Math.max(Math.abs(c.x), Math.abs(c.z)) < 900);
  }
  const goals =
    G.state === 'city' && my.miss.on && !my.shoot
      ? my.miss.job
        ? [[my.miss.job, [0.12, 1, 0.92]]]
        : my.miss.offers.map(o => [
            o,
            my.miss.taxi
              ? [
                  [0.15, 1, 0.35],
                  [1, 0.52, 0.1],
                  [1, 0.12, 0.45]
                ][o.q]
              : [1, 0.52, 0.1]
          ])
      : [];
  {
    const b = beacons[3];
    if (my.heist && !my.heist.over && G.state === 'city') b.show(my.heist.bag.x, my.heist.bag.z, [1, 0.82, 0.12], 5, 0);
    else if (my.cov && G.state === 'city' && !my.shoot) b.show(my.cov.at.x, my.cov.at.z, [0.75, 0.25, 1], 4.6, my.cov.at.y);
    else b.hide();
  }
  my.gates.update(player.pos.x, player.pos.z, roam.trial, G.state === 'city' && roam.on);
  beacons.forEach((b, i) => {
    if (i > 2) return;
    const q = goals[i];
    if (q) b.show(q[0].x, q[0].z, q[1], my.miss.job ? 5 : 4.2, q[0].y || 0);
    else b.hide();
  });
  const gps = G.state === 'city' && !my.shoot ? my.street.guide(dt) : null;
  line.set(
    G.state === 'city' && !my.shoot && !G.photo && !my.views[0].cine
      ? my.miss.on && my.miss.job
        ? my.miss.path
        : gps || (my.miss.on ? my.miss.path : patrol.on ? patrol.path : null)
      : null
  );
  guideLine();
  if (G.photo || G.replay) {
    my.street.holo.o.visible = false;
    for (const b of beacons) b.hide();
    my.street.col.hide();
    my.street.pin.hide();
  }
  U.uTime.value = G.time;
  my.renderer.info.reset();
  const M = my.post.main,
    f = my.post.fin.uniforms;
  for (const w of my.views) {
    const cam = w.cam,
      back = on && !G.paused && !my.nav?.open && input.read(w.k, my.views.length > 1).back;
    if (G.state === 'menu' || !w.v) menuCam(w, dt);
    else if (G.photo) my.photoMode.aim(w);
    else if (G.den) denCam(w, dt);
    else if (G.bust || G.out) bustCam(w);
    else if (w.cine) w.film(dt);
    else {
      w.aim(dt, back);
      if (w.intro !== undefined) {
        entrance(w, w.intro);
        delete w.intro;
      } else if (w.snap) w.tr = null;
      if (w.tr) blend(w, dt);
    }
    if (cam.view) cam.clearViewOffset();
    const wide = G.touch ? innerWidth > innerHeight * 1.1 : innerWidth > 860;
    if (G.show && G.state === 'menu' && wide) cam.setViewOffset(innerWidth, innerHeight, -innerWidth * 0.235, 0, innerWidth, innerHeight);
    else if (G.show && G.state === 'menu') cam.setViewOffset(innerWidth, innerHeight, 0, innerHeight * 0.26, innerWidth, innerHeight);
    else if (G.den && !G.photo)
      cam.setViewOffset(innerWidth, innerHeight, wide ? innerWidth * 0.18 : 0, wide ? 0 : innerHeight * 0.2, innerWidth, innerHeight);
    else if (G.preview && G.touch && G.state === 'menu')
      cam.setViewOffset(innerWidth, innerHeight, 0, innerHeight * (wide ? 0.14 : 0.1), innerWidth, innerHeight);
    const p = w.v;
    w.shake = Math.max(0, w.shake - dt * 2.4);
    w.shift = Math.max(0, (w.shift || 0) - dt);
    if (!w.k) my.lampT = Math.max(0, my.lampT - dt);
    if (p && save.set.shake && !w.cine) {
      const r = Math.abs(p.speed) / 46,
        k = w.shake * w.shake * (w.mode === 4 ? 0.7 : 0.22) + (w.mode === 4 ? 0 : r * r * 0.004),
        t = G.time;
      cam.position.x += Math.sin(t * 47) * k;
      cam.position.y += Math.sin(t * 61 + 2) * k;
    }
    cam.lookAt(w.look);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    if (w.snap) w.old.copy(cam.position);
    w.vel.subVectors(cam.position, w.old).divideScalar(Math.max(dt, 0.004));
    if (w.vel.length() > 90) w.vel.set(0, 0, 0);
    w.old.copy(cam.position);
    // vista dall'alto: i palazzi si abbassano, la luce al suolo sale
    const top = w.mode === 4 && !w.cine,
      y0 = Math.max(0, w.look.y - 0.6);
    w.cut = w.snap ? (top ? CUT : HIGH) : damp(w.cut, top ? CUT : HIGH, 4.5, dt);
    w.top = w.snap ? +top : damp(w.top, +top, 4.5, dt);
    U.uCutH.value = w.cut > HIGH - 0.15 ? 9999 : Math.exp(w.cut) + y0;
    U.uTop.value = w.top;
    const first = w.snap;
    w.snap = false;
    const away = w.look.distanceTo(cam.position) > 90,
      fx0 = away ? cam.position.x : w.look.x,
      fz = away ? cam.position.z : w.look.z;
    const D = DISTRICTS[zoneAt(fx0, fz)],
      q = first ? 1 : 1 - Math.exp(-1.2 * dt),
      out = !!D.land;
    hz.setRGB(...hex(D.haze));
    w.haze.lerp(hz, q);
    U.uHaze.value.copy(w.haze);
    hz.setRGB(...(out ? hex(D.amb).map(v => v * 5.2) : [0, 0, 0]));
    w.amb.lerp(hz, q);
    w.ampl = lerp(w.ampl || 0, out ? D.top : 0, q);
    U.uAmb.value.copy(w.amb).multiplyScalar(1 + w.top * w.ampl);
    w.fog = lerp(w.fog, out ? D.fog : 0.0042, q);
    const mist = 1 + (weather.now.fog - 1) * (1 - 0.72 * w.top);
    U.uFogD.value = w.fog * (out ? Math.min(1.6, mist) : mist);
    U.uMist.value = clamp((mist - 1) / 1.7, 0, 1);
    U.uFlood.value = weather.now.flood;
    my.marks.visible = G.state === 'city' && weather.now.flood > 0.3;
    weather.close(fx0, fz, U.uPools.value);
    if (G.state !== 'city') for (const q of U.uPools.value) q.z = 0;
    Sky.RAIN.uAmt.value = weather.now.rain;
    Sky.wind(weather.now.wind);
    Sky.updateRain(w.k ? 0 : dt, cam, w.vel, my.sizeH);
    if (p && my.lampsOn && on) {
      const s = Math.sin(p.yaw),
        c = Math.cos(p.yaw),
        l = p.S.hl - 0.05;
      U.uHead.value = 7 - w.top * 2.5;
      U.uHeadP.value.set(p.pos.x + s * l, 0.62 + p.h, p.pos.z + c * l);
      U.uHeadD.value.set(s, -0.055 - p.pitch, c).normalize();
    } else U.uHead.value = 0;
    const race = G.state === 'race' || !!G.preview,
      LR = my.Q.land;
    my.land.update(fx0, fz, LR, first ? 40 : my.views.length > 1 ? 1 : 2);
    if (!w.k && my.land.grass) {
      const gx = w.look.x - cam.position.x,
        gz = w.look.z - cam.position.z,
        gl = Math.hypot(gx, gz) || 1,
        gk = away ? 24 : w.top > 0.5 ? 2 : 17;
      my.land.grass.update(fx0 + (gx / gl) * gk, fz + (gz / gl) * gk, 7, weather.now.wind);
    }
    if (!w.k && my.motes) my.motes.update(G.paused && !net.on ? 0 : dt, cam.position, w.look, zoneAt(fx0, fz), out, weather.now.wind);
    const P = slab(w, p);
    if (P) U.uClip.value.set(P.n.x, P.n.y, P.n.z, 0.25 - (P.n.x * P.x + P.n.y * P.y + P.n.z * P.z));
    my.land.cull(fx0, fz, LR * 0.45);
    my.city.cull(fx0, fz, true, my.Q, race);
    my.ground.mirror.render(my.renderer, my.scene, cam, my.ground.uniforms, P);
    U.uClip.value.set(0, 0, 0, 1);
    my.land.cull(fx0, fz, LR, true);
    my.city.cull(fx0, fz, false, my.Q, race);
    M.viewport.set(...w.rect);
    M.scissor.set(...w.rect);
    M.scissorTest = my.views.length > 1;
    my.renderer.setRenderTarget(M);
    my.renderer.render(my.scene, cam);
    w.boost = damp(w.boost, p && !w.cine ? (p.remote ? +p.boosting : p.nb) : 0, 5, dt);
  }
  const w0 = my.views[0];
  M.viewport.set(0, 0, my.sizeW, my.sizeH);
  M.scissor.set(0, 0, my.sizeW, my.sizeH);
  f.uTime.value = G.time;
  {
    const F = f.uFx.value;
    F.x = damp(F.x, tape.run ? 1 : 0, tape.run ? 18 : 7, Math.max(dt, 0.001));
    F.y = damp(F.y, reflex.on ? 1 : 0, 7, Math.max(dt, 0.001));
    if (G.paused && !G.photo) F.x = 0;
    F.z = G.photo ? my.photoMode.s.exp : 1;
    f.uLook.value = G.photo ? my.photoMode.s.look : 0;
  }
  const lens = save.set.lens && my.views.length < 2 ? (w0.mode === 2 || w0.mode === 3 ? 0.8 : 0.42) * (1 - w0.top) : 0;
  f.uLens.value = lens;
  f.uTilt.value = my.views.length < 2 ? w0.top * 0.85 : 0;
  f.uCA.value = 0.01 + (my.views.length < 2 && save.set.shake ? Math.min(0.05, w0.shake * 0.045) + w0.boost * 0.012 : 0);
  f.uBoost.value = my.views.length < 2 ? w0.boost * (1 - w0.top * 0.6) : 0;
  my.post.finish();
  if (my.views.length > 1) M.scissorTest = false;
  hudT -= dt;
  if (on) {
    if (G.race) my.rhs.forEach((h, i) => h.draw(G.race, my.views[i], dt));
    tags(list);
  }
  if (on && hudT <= 0 && G.touch && my.padsOn && my.views.length < 2) touchState();
  if (on && hudT <= 0 && !my.hideHud && !G.paused) {
    hudT = 0.045;
    my.screens.hud(my.street, G.state === 'city' && my.street.active);
    kitDraw();
    const m = sound.music;
    eq = eq.map((v, i) =>
      Math.max(v * 0.8, m?.playing && sound.ctx?.state === 'running' ? Math.random() * (0.3 + 0.7 * Math.abs(Math.sin(G.time * 5.8 + i * 1.7))) : 0)
    );
    if (my.views.length < 2)
      my.hud[G.touch ? 'drawMini' : 'drawDash'](w0.v, { w: w0, race: G.race, auto: !!my.auto, radio: sound.stationName(), eq });
    if (G.race) {
      if (my.views.length < 2) my.hud.drawTrack(G.race, w0.v);
      my.hud.order(G.race, my.views);
    } else {
      const mk = my.street.marks(player);
      if (roam.on) {
        for (const s of spots) mk.push({ x: s.p0.x, z: s.p0.z, c: '#19dfff', r: 700 });
        if (roam.trial) mk.push({ x: roam.trial.s.p1.x, z: roam.trial.s.p1.z, c: '#ff2d7a', r: 9999 });
        if (my.cov) mk.push({ x: my.cov.at.x, z: my.cov.at.z, c: '#c06bff', r: 9999 });
        if (roam.who) mk.push({ x: roam.v.pos.x, z: roam.v.pos.z, c: '#ff4256', r: 600 });
      }
      if (!net.on) {
        mk.push({ x: KOBAN.x, z: KOBAN.z, c: '#3f7bff', r: 260 });
        for (const u of police.on) mk.push({ x: u.v.pos.x, z: u.v.pos.z, c: Math.floor(G.time * 5 + u.k) % 2 ? '#ff2a3a' : '#5a8bff', r: 9999 });
        if (save.set.fines && !patrol.on && !net.on)
          for (const L of [REDS, RADARS]) for (const q of L) mk.push({ x: q.x, z: q.z, c: '#ffe04a', r: 135 });
        if (block.on) mk.push({ x: block.x, z: block.z, c: '#ff7a1a', r: 9999 });
        if (patrol.prey) mk.push({ x: patrol.v.pos.x, z: patrol.v.pos.z, c: Math.floor(G.time * 4) % 2 ? '#ff2a3a' : '#ffd0d4', r: 9999 });
      }
      if (my.heist) {
        mk.push({ x: my.heist.bag.x, z: my.heist.bag.z, c: '#ffd21f', r: 9999 }, { x: KOBAN.x, z: KOBAN.z, c: '#3f7bff', r: 260 });
        for (const m of mates.values())
          if (m.v.net)
            mk.push({
              x: m.v.pos.x,
              z: m.v.pos.z,
              c: m.cop ? (Math.floor(G.time * 4) % 2 ? '#ff2a3a' : '#5a8bff') : '#ffffff',
              r: m.cop === !!my.heist.cop || (!m.cop && !my.heist.cop) ? 9999 : 230
            });
        const t = my.heist.time(net.now());
        my.hud.heist(my.heist, t);
      }
      my.hud.drawMap(
        player,
        my.street.gps?.path && !my.miss.job
          ? { path: my.street.gps.path, offers: my.miss.on ? my.miss.offers : [], job: null }
          : patrol.on
            ? patrol
            : my.miss,
        my.traffic.cars,
        my.heist ? [] : [...mates.values()],
        mk
      );
      my.hud.mission(my.miss);
    }
  }
  if (G.state === 'city') wail();
  if (on && w0.v) {
    const o = list.filter(d => d.v !== w0.v).map(d => ({ ok: true, v: Math.abs(d.v.speed), x: d.v.pos.x, z: d.v.pos.z, yaw: d.v.yaw }));
    sound.update(w0.v, {
      inside: w0.mode === 2 && !w0.cine,
      cars: [...my.traffic.cars, ...o],
      train: my.trains.near(w0.v.pos),
      yaw: Math.atan2(w0.look.x - w0.cam.position.x, w0.look.z - w0.cam.position.z),
      active: !G.paused || net.on,
      rain: 0.55 + 0.6 * weather.now.rain
    });
  }
}
function guideLine() {
  const S = save.set.line,
    race = G.race,
    w = my.views[0];
  if (
    !race ||
    G.replay ||
    G.photo ||
    my.views.length > 1 ||
    race.drag ||
    race.drift ||
    !w.r ||
    w.r.finish ||
    w.r.out ||
    w.cine ||
    S === 'no' ||
    (S === 'auto' && race.o.diff !== 'facile' && !race.o.lesson?.line)
  )
    return my.ideal.hide();
  my.ideal.set(race.track, w.v, S === 'frena');
}
function kitDraw() {
  const e = $('kit');
  if (net.on || G.touch) {
    e.hidden = true;
    return;
  }
  e.hidden = false;
  const a = $('kRew'),
    b = $('kRef'),
    race = G.race;
  a.hidden = !race || !tape.max;
  if (!a.hidden) {
    const t = `${tape.left}`;
    if ($('kRewN').textContent !== t) $('kRewN').textContent = t;
    a.classList.toggle('no', !tape.left);
  }
  b.hidden = !!race?.o.lesson;
  $('kRefB').style.width = Math.round(reflex.v * 100) + '%';
  b.classList.toggle('on', reflex.on);
  b.classList.toggle('no', reflex.v < 0.25 && !reflex.on);
}
// quali tasti servono adesso, e gli aiuti di chi guida col pollice
let stuckT = 0;
let stuckN = 0;
function touchState() {
  if (G.bust) return;
  const race = G.race,
    r = my.views[0].r,
    v = my.views[0].v,
    h = my.rhs[0],
    now = performance.now(),
    dt = Math.min(0.2, (now - stuckN) / 1000);
  stuckN = now;
  const au = autoGas(),
    pre = !!race && race.time < 0,
    live = race ? race.time > 2 && r && !r.finish && !r.out : !my.auto;
  stuckT = live && ((Math.abs(v.speed) < 1.4 && (race || input.t.throttle > 0)) || (r && r.wrong > 1.2)) ? stuckT + dt : 0;
  input.auto = au ? { pre } : null;
  const t = h?.trap && race ? TRAPS[h.trap.p.kind] : null;
  my.touch.state({
    shift: patrol.on || !!my.miss.taxi || !!my.heist,
    city: !race,
    drag: !!race?.drag,
    auto: au,
    rew: race && tape.max ? tape.left : null,
    ref: !net.on && !race?.o.lesson ? reflex.v : null,
    refOn: reflex.on,
    say: net.on,
    pre,
    rev: r?.rev || 0,
    boost: v.boost,
    src: v.src,
    dry: !!v.dry,
    red: !!v.red && !(race && r?.finish),
    gear: v.gear,
    act: t
      ? [t.jp, t.name.split(' ')[0]]
      : !race && patrol.prey?.state === 'fuga'
        ? ['塞', 'Blocco']
        : !race && my.street.armed()
          ? ['崩', 'Crolla']
          : !race && my.street.lot()
            ? ['売', 'Compra']
            : !race && roam.near(player)
              ? ['挑', 'Sfida']
              : null,
    armed: race ? !!h?.armed : patrol.on ? v.boost >= 0.5 && !block.on : true,
    stuck: stuckT > 2.2,
    pilot: !!my.auto
  });
}
// piano su cui specchiare: in città il suolo, fuori la strada sotto l'auto con la sua pendenza
const plane = { x: 0, y: 0, z: 0, n: new V3(0, 1, 0) };
function slab(w, p) {
  const o = p || { pos: w.look, yaw: 0 };
  if (inCity(w.look.x, w.look.z, 40)) return null;
  const s = Math.sin(o.yaw),
    c = Math.cos(o.yaw),
    sl = p ? p.slope : 0,
    bk = p ? p.bank : 0;
  plane.x = o.pos.x;
  plane.z = o.pos.z;
  plane.y = p ? p.gy : terrain(o.pos.x, o.pos.z);
  plane.n.set(-s * sl - c * bk, 1, -c * sl + s * bk).normalize();
  return plane;
}
// nomi sopra le auto degli amici
const tagEls = new Map();
function tags(list) {
  const show = net.on || my.views.length > 1 || (G.state === 'city' && !!roam.who);
  const seen = new Set();
  if (show)
    for (const w of my.views)
      for (const d of list) {
        const r = d.r || d,
          name = d.r ? d.r.name : d.name;
        if (!name || d.v === w.v || (d.r && d.r.isAI) || (d.tag && w.cine)) continue;
        tv3.set(d.v.pos.x, d.v.h + 1.9 + (d.v.S.hl > 2.6 ? 1.3 : 0), d.v.pos.z);
        const dist = tv3.distanceTo(w.cam.position);
        tv3.project(w.cam);
        if (tv3.z > 1 || Math.abs(tv3.x) > 0.98 || Math.abs(tv3.y) > 0.95 || dist > 120) continue;
        const k = w.k + ':' + (r.id ?? name);
        seen.add(k);
        let e = tagEls.get(k);
        if (!e) {
          e = document.createElement('b');
          $('tags').append(e);
          tagEls.set(k, e);
        }
        if (!e.isConnected) $('tags').append(e);
        if (e.textContent !== name) e.textContent = name;
        e.style.color = '#' + (d.neon || 0xf6ecd9).toString(16).padStart(6, '0');
        const W = innerWidth / my.views.length;
        e.style.transform = `translate(${W * w.k + (tv3.x * 0.5 + 0.5) * W}px,${(0.5 - tv3.y * 0.5) * innerHeight}px) translate(-50%,-100%)`;
        e.hidden = false;
      }
  for (const [k, e] of tagEls)
    if (!seen.has(k)) {
      e.remove();
      tagEls.delete(k);
    }
}
