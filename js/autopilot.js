// Pilota automatico, in città e fuori, e rimessa in strada.

import { clamp, damp, lerp, wrapAngle } from './config.js';
import { bounds, onRoad, roads, route } from './layout.js';
import { G, my, patrol, player, police } from './state.js';
import { Agent } from './traffic.js';
import { inCity, loops, nearWays } from './world.js';

// rimette l'auto sulla strada più vicina, in città o fuori
export function rescue(w = my.views[0]) {
  my.auto = null;
  const p = player.pos;
  if (inCity(p.x, p.z, 3)) {
    const l = nearestLane();
    player.place(l.x, l.z, l.yaw);
  } else {
    let b = null;
    nearWays(p.x, p.z, (r, i, f, d) => {
      if (!b || Math.abs(d) < b.d) b = { r, i, d: Math.abs(d) };
    });
    if (!b)
      for (const r of Object.values(loops)) {
        const q = r.locate(p.x, p.z),
          d = Math.hypot(r.x[q.i] - p.x, r.z[q.i] - p.z);
        if (!b || d < b.d) b = { r, i: q.i, d };
      }
    const { r, i } = b,
      fw = r.tx[i] * Math.sin(player.yaw) + r.tz[i] * Math.cos(player.yaw) >= 0 ? 1 : -1,
      o = 2.2 * fw;
    player.place(r.x[i] + r.tz[i] * o, r.z[i] - r.tx[i] * o, Math.atan2(r.tx[i] * fw, r.tz[i] * fw), r.y[i]);
  }
  w.snap = true;
}
// fuori città il pilota automatico guida con i comandi veri, tenendo la corsia
export function cruise() {
  const a = my.auto,
    p = player,
    g = p.land;
  if (inCity(p.pos.x, p.pos.z, 3) || !g) {
    my.auto = null;
    my.hud.toast('Guidi tu');
    return null;
  }
  let b = null;
  nearWays(p.pos.x, p.pos.z, (r, i, f, d) => {
    const end = r.closed ? 999 : (a.r === r && a.dir < 0 ? i : r.n - 1 - i) * r.ds,
      e = Math.abs(d) - r.w[i] - (r === a.r && end > 16 ? 9 : 0) - (r.closed ? 2 : 0);
    if ((!b || e < b.e) && e < 26) b = { r, i, f, d, e };
  });
  if (!b) {
    my.auto = null;
    my.hud.toast('Guidi tu');
    return null;
  }
  const r = b.r,
    s = Math.sin(p.yaw),
    c = Math.cos(p.yaw);
  if (a.r !== r) {
    a.r = r;
    a.dir = r.tx[b.i] * s + r.tz[b.i] * c >= 0 ? 1 : -1;
  }
  const S = (b.i + b.f) * r.ds,
    v = Math.max(0, p.speed),
    look = 8 + v * 0.55,
    q = r.sample(S + a.dir * look, 2.3 * a.dir),
    da = wrapAngle(Math.atan2(q.x - p.pos.x, q.z - p.pos.z) - p.yaw);
  let k = 0;
  for (let e = 0; e < 30; e += 5) k = Math.max(k, Math.abs(r.k[r.at(b.i + a.dir * e)]));
  const rem = r.closed ? 999 : (a.dir < 0 ? b.i : r.n - 1 - b.i) * r.ds,
    turn = Math.abs(da) > 0.5 ? 7 : 24,
    want = Math.min(24, Math.sqrt(5.5 / Math.max(k, 1e-3)), 6 + rem * 0.16, turn);
  return {
    steer: clamp(da * 2.6, -1, 1),
    throttle: v < want ? 0.55 : 0,
    brake: v > want + 1.5 ? clamp((v - want) / 9, 0.3, 1) : 0,
    hand: false,
    boost: false
  };
}
function nearestLane() {
  const a = new Agent();
  a.L = 4.5;
  const s = Math.sin(player.yaw),
    c = Math.cos(player.yaw);
  let axis = Math.abs(s) > 0.7071 ? 0 : 1;
  const near = ax =>
    roads[ax].reduce(
      (b, r) => {
        const d = Math.abs(r.c - (ax === 0 ? player.pos.z : player.pos.x));
        return d < b.d ? { d, r } : b;
      },
      { d: 1e9 }
    );
  let n = near(axis);
  if (n.d > n.r.hw + 7) {
    const m = near(1 - axis);
    if (m.d < n.d) {
      axis = 1 - axis;
      n = m;
    }
  }
  const dir = (axis === 0 ? s : c) >= 0 ? 1 : -1,
    off = Math.abs((axis === 0 ? player.pos.z : player.pos.x) - n.r.c),
    lo = axis === 0 ? bounds.x0 : bounds.z0,
    hi = axis === 0 ? bounds.x1 : bounds.z1;
  a.onLane(axis, n.r, dir, n.r.lanes > 1 && off > 4.6 ? 1 : 0, clamp(axis === 0 ? player.pos.x : player.pos.z, lo + 4, hi - 4));
  return a;
}
export function toggleAuto() {
  if (my.auto) {
    my.auto = null;
    my.hud?.toast('Guidi tu');
    return;
  }
  if (police.active) return my.hud?.toast('Non con la polizia alle costole', 'bad');
  if (patrol.on || my.miss.taxi) return my.hud?.toast('In turno si guida a mano', 'bad');
  if (my.heist) return my.hud?.toast('Qui si guida a mano', 'bad');
  if (!inCity(player.pos.x, player.pos.z, 3)) {
    my.auto = { land: true, r: null, dir: 1, blink: 0, from: { t: 1 } };
    my.hud?.toast('Pilota automatico: goditi il panorama');
    return;
  }
  my.auto = nearestLane();
  my.auto.v = clamp(player.speed, 0, 15);
  my.auto.from = { x: player.pos.x, z: player.pos.z, yaw: player.yaw, t: 0 };
  my.hud?.toast('Pilota automatico: goditi la città');
}
export function driveAuto(dt) {
  const a = my.auto,
    goal = my.miss.on && my.miss.goal,
    s = Math.sin(a.yaw),
    c = Math.cos(a.yaw);
  let gap = 200;
  for (const o of my.traffic.cars) {
    if (!o.ok) continue;
    const ex = o.x - a.x,
      ez = o.z - a.z,
      f = ex * s + ez * c,
      l = Math.abs(ex * c - ez * s),
      dy = Math.abs(wrapAngle(o.yaw - a.yaw));
    if (f > 0.5 && f < 50 && l < 1.5 && !(dy > 2.4 && a.mode === 'lane')) gap = Math.min(gap, f - o.L / 2 - 2.2);
  }
  for (const p of my.people.crossers) {
    const ex = p.x - a.x,
      ez = p.z - a.z,
      f = ex * s + ez * c,
      l = Math.abs(ex * c - ez * s);
    if (f > 1 && f < 20 && l < 1.9) gap = Math.min(gap, f - 2.6);
  }
  a.cruise = a.road.avenue ? 14 : 10.5;
  if (goal) {
    const d = Math.hypot(goal.x - a.x, goal.z - a.z);
    if (d < 26) a.cruise = 3.5 + d * 0.12;
  }
  a.think(
    dt,
    G.time,
    gap,
    (op, n) => {
      if (goal) {
        const r = route(n.x, n.z, goal.x, goal.z);
        if (r.length > 1) {
          const dx = r[1].x - r[0].x,
            dz = r[1].z - r[0].z,
            ax = Math.abs(dx) > Math.abs(dz) ? 0 : 1,
            dr = Math.sign(ax === 0 ? dx : dz),
            o = op.find(q => q.ax === ax && q.dir === dr);
          if (o) return o;
        }
      }
      const w = op.map(o => (o.turn === 0 ? 3 : 2));
      let q = Math.random() * w.reduce((x, y) => x + y, 0);
      for (let i = 0; i < op.length; i++) {
        q -= w[i];
        if (q <= 0) return op[i];
      }
      return op[0];
    },
    q => my.traffic.oncoming(q)
  );
  a.move(dt);
  const F = a.from,
    p = player;
  F.t = Math.min(1, F.t + dt / 1.8);
  const k = F.t * F.t * (3 - 2 * F.t);
  if (F.t < 1) {
    F.x += Math.sin(F.yaw) * a.v * dt;
    F.z += Math.cos(F.yaw) * a.v * dt;
  }
  const ox = p.pos.x,
    oz = p.pos.z,
    oy = p.yaw;
  p.pos.x = lerp(F.x, a.x, k);
  p.pos.z = lerp(F.z, a.z, k);
  p.yaw = F.yaw + wrapAngle(a.yaw - F.yaw) * k;
  if (dt > 0) {
    p.vel.set((p.pos.x - ox) / dt, 0, (p.pos.z - oz) / dt);
    p.yawV = wrapAngle(p.yaw - oy) / dt;
  }
  p.speed = a.v;
  p.side = p.slip = p.y = p.gy = p.vy = p.air = 0;
  p.steer = damp(p.steer, clamp((p.yawV * 2.75) / Math.max(a.v, 2), -0.5, 0.5), 8, dt);
  p.brake = a.brake;
  p.throttle = 0.3;
  p.wheelA += (a.v / 0.345) * dt;
  p.curb = damp(p.curb, onRoad(p.pos.x, p.pos.z) ? 0 : 0.15, 20, dt);
  p.roll = damp(p.roll, clamp(p.yawV * a.v * 0.004, -0.06, 0.06), 6, dt);
  p.pitch = damp(p.pitch, 0, 6, dt);
  p.boost = Math.min(1, p.boost + dt * 0.03);
  p.rpm = damp(p.rpm, 0.2 + a.v * 0.02, 5, dt);
  p.gear = clamp(1 + Math.floor(a.v / 5), 1, 4);
  p.boosting = p.reverse = false;
}
