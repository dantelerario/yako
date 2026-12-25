// Covi, viaggi, mappa grande, auto usate.

import { keepOut } from './cameras.js';
import { flip, pads } from './flow.js';
import { yen } from './hud.js';
import { save, store } from './save.js';
import { $, G, my, net, patrol, player, roam, sound } from './state.js';
import { vehicle } from './vehicles.js';

// ---- covo
// l'auto ferma, la camera le gira attorno piano finché si legge il conto
export function denCam(w, dt) {
  const p = player,
    cam = w.cam,
    a = (atDen.a = (atDen.a || 0) + dt * 0.12),
    D = 5.6 + p.S.hl,
    y = p.yaw + 0.7 + Math.sin(a) * 0.9,
    k = p.city ? keepOut(p.pos.x, p.pos.z, p.pos.x + Math.sin(y) * D, p.pos.z + Math.cos(y) * D) : 1;
  w.tr = null;
  cam.position.set(p.pos.x + Math.sin(y) * D * k, p.h + 1.5 + (1 - k) * 1.4, p.pos.z + Math.cos(y) * D * k);
  w.look.set(p.pos.x, p.h + 0.7, p.pos.z);
  cam.up.set(0, 1, 0);
  cam.fov = cam.aspect < 1 ? 62 : 46;
  w.lift(p, 0.7);
  w.dist = 1;
  w.yaw = p.yaw;
}
export function atDen(d, first) {
  if (G.paused || G.over || G.den) return;
  my.auto = null;
  G.den = d;
  G.paused = true;
  player.vel.set(0, 0, 0);
  player.speed = 0;
  $('hud').classList.remove('on');
  pads(false);
  my.hud.heat(null);
  const r = my.street.bank();
  atDen.last = { d, r, first };
  sound.ui('done');
  atDen.show();
  G.dirty = 4;
}
atDen.show = () => {
  const q = atDen.last;
  my.screens.den(q.d, q.r, { first: q.first, fix: my.menus.fixCost(save.car) });
};
export function leaveDen() {
  if (!G.den) return;
  $('covo').hidden = true;
  G.den = null;
  G.paused = false;
  my.views[0].snap = true;
  my.menus.pause(false);
  if (player.kind !== save.car && !patrol.on) player.setKind(save.car);
  $('hud').classList.toggle('on', !my.hideHud);
  pads(true);
  sound.resume();
  my.last = performance.now();
  $('view').focus({ preventScroll: true });
  my.street.stock();
  store();
}
// da un covo all'altro senza guidare
export function travel(d, c) {
  save.yen -= c;
  my.hud.money(save.yen);
  store();
  flip(() => {
    my.menus.hide();
    $('covo').hidden = true;
    G.den = null;
    G.quick = false;
    G.paused = false;
    my.auto = null;
    const b = player.boost;
    player.place(d.x, d.z, d.yaw, d.y || 0);
    player.boost = b;
    my.street.parked = 3;
    my.street.last = null;
    my.street.goTo(null);
    roam.who = null;
    roam.wait = 8;
    my.miss.offers = [];
    my.views[0].snap = true;
    my.traffic.calm();
    my.traffic.populate(player.pos.x, player.pos.z);
    $('hud').classList.toggle('on', !my.hideHud);
    pads(true);
    sound.resume();
    my.last = performance.now();
    my.zoneKey = null;
    $('view').focus({ preventScroll: true });
    my.hud.toast(d.name, 'good');
  });
}
export function openMap() {
  if (G.state !== 'city' || net.on || G.bust || G.over || my.shoot || G.paused) return;
  G.paused = true;
  G.quick = true;
  $('hud').classList.remove('on');
  pads(false);
  my.menus.stack = [];
  my.menus.open('atlas');
  my.menus.stack = [];
}
// auto in vendita a bordo strada
export function offer(l) {
  const v = vehicle(l.veh),
    c = my.street.price(l);
  G.paused = true;
  pads(false);
  $('hud').classList.remove('on');
  const back = () => {
    G.paused = false;
    $('hud').classList.toggle('on', !my.hideHud);
    pads(true);
    my.last = performance.now();
    $('view').focus({ preventScroll: true });
  };
  if (save.yen < c) {
    my.menus.ask(
      {
        title: `${v.name}, usata`,
        text: `Il cartello dice ${yen(c)}, nuova costa ${yen(l.full)}. In tasca hai ${yen(save.yen)}. Resta qui fino a mezzanotte.`,
        next: 'Torno dopo',
        other: 'Lascia stare'
      },
      back
    );
    return;
  }
  my.menus.ask(
    {
      title: `${v.name}, usata`,
      text: `${v.desc} Già elaborata. Nuova costa ${yen(l.full)}, qui ${yen(c)}. Resta fino a mezzanotte.`,
      next: `Compra, ${yen(c)}`,
      other: 'Lascia stare'
    },
    y => {
      if (y && my.street.buy(l)) {
        sound.ui('done');
        my.hud.toast(`${v.name} è tua`, 'cash');
        save.car = l.veh;
        store();
        player.setKind(l.veh);
        player.dmg = null;
      }
      back();
    }
  );
}
