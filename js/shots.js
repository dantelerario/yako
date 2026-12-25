// Inquadrature dei menu.

import { keepOut } from './cameras.js';
import { lerp, wrapAngle } from './config.js';
import { alleys, roads, special } from './layout.js';
import { Vehicle } from './player.js';
import { save } from './save.js';
import { G, my } from './state.js';
import { inCity, loops, terrain } from './world.js';

// inquadrature dei menu
const sb = (k, a, e) => {
  const I = special(k).inner;
  return [I.x0 + (I.x1 - I.x0) * a, I.z0 + (I.z1 - I.z0) * e];
};
export const SHOTS = [
  t => {
    const x = roads[1][5].c + 2.4,
      z = roads[0][2].c + 14 + t * 2.4;
    return [[x, 1.5, z], [x - 0.8, 3.4, z + 30], 60];
  },
  t => {
    const p = sb('luna', 0.92, 0.38);
    return [[p[0] - t * 1.2, 2.4, p[1] + t * 1.6], [...sb('luna', 0.36, 0.78)].flatMap((q, i) => (i ? [15, q] : [q])), 66];
  },
  t => {
    const al = alleys.find(a => a.block.key === 'yokocho' && a.axis === 0) || alleys[0];
    return [[al.x0 + 9 + t * 1.5, 1.55, al.c - 0.4], [al.x0 + 40 + t * 1.5, 2.5, al.c + 0.3], 58];
  },
  t => {
    const p = sb('shrine', 0.46, 0.19),
      q = sb('shrine', 0.46, 0.6);
    return [[p[0], 1.6, p[1] + t * 1.5], [q[0], 1.7, q[1] + 10], 58];
  },
  t => {
    const x = roads[1][6].c + 6.6,
      z = roads[0][5].c + 24 + t * 2;
    return [[x, 1.7, z], [x - 3.6, 5.2, z + 30], 66];
  },
  t => {
    const x = roads[1][2].c + 2.4,
      z = roads[0][6].c + 16 + t * 2;
    return [[x, 1.6, z], [x - 0.6, 3, z + 30], 60];
  },
  t => {
    const c = my.city.plaza,
      a = 2.2 + t * 0.03;
    return [[c.x + Math.cos(a) * 19, 2.6, c.z + Math.sin(a) * 19], [c.x - Math.sin(a) * 6, 13.5, c.z + Math.cos(a) * 6], 70];
  },
  t => {
    const r = loops.tengu,
      i = Math.round(0.6 * r.n),
      a = t * 0.035;
    return [[r.x[i] - 30 + t * 1.4, r.y[i] + 22, r.z[i] - 40], [r.x[i] - 20 + Math.sin(a) * 60, r.y[i] - 6, r.z[i] + 160], 58];
  },
  t => {
    const r = loops.ryu,
      i = Math.round(0.105 * r.n) + Math.round(t * 1.5);
    return [[r.x[i], r.y[i] + 2.4, r.z[i]], [r.x[i + 30], r.y[i + 30] + 4, r.z[i + 30]], 62];
  },
  t => [[1606 + t * 0.9, 47, 286 - t * 0.7], [1642, 56, 205], 56],
  t => {
    const r = loops.jigoku,
      i = Math.round(0.3 * r.n) + Math.round(t * 1.5);
    return [[r.x[i], r.y[i] + 9, r.z[i]], [-1330, 190, 1430], 58];
  }
];
const SHOT = 10;
export const model = new Vehicle();
const FLOOR = 1.4; // metri: la camera dei menu non scende mai più vicino di così al terreno
export function menuCam(w, dt) {
  compose(w, dt);
  const c = w.cam.position,
    y = (inCity(c.x, c.z, 3) ? 0 : terrain(c.x, c.z)) + FLOOR;
  if (c.y < y) c.y = y;
}
function compose(w, dt) {
  my.shotT += dt;
  const cam = w.cam,
    cl = w.look;
  cam.up.set(0, 1, 0);
  w.mode = 0;
  if (G.show) {
    if (!my.modelAt) {
      const r = roads[1][5];
      my.modelAt = [r.c - 3.4, roads[0][2].c + 34];
    }
    if (model.kind !== G.show) model.setKind(G.show);
    model.dmg = save.dents[G.show] || null;
    if (model.pos.x !== my.modelAt[0]) model.place(my.modelAt[0], my.modelAt[1], 0.5);
    const want = { wing: 3.4, tail: 3.5, rims: 1.9, glow: 2.1 }[G.showPart] ?? (model.S.hl > 2.8 ? 0.72 : 1.05);
    G.showA = lerp(G.showA ?? want, want, 1 - Math.exp(-3 * dt));
    const a = G.showA + Math.sin(my.shotT * 0.22) * (model.S.hl > 2.8 ? 0.2 : 0.42),
      D = 6.2 + model.S.hl * 1.55;
    for (const c of my.traffic.cars) if (c.ok && Math.hypot(c.x - my.modelAt[0], c.z - my.modelAt[1]) < 16) c.ok = false;
    const [mx, mz] = my.modelAt,
      px = mx + Math.sin(a) * D,
      pz = mz + Math.cos(a) * D,
      kp = keepOut(mx, mz, px, pz);
    G.showK = w.snap ? kp : lerp(G.showK ?? kp, kp, 1 - Math.exp(-4 * dt));
    const kk = Math.min(G.showK, kp);
    cam.position.set(lerp(mx, px, kk), 1.5 + model.S.hl * 0.25, lerp(mz, pz, kk));
    cl.set(my.modelAt[0], 0.7 + (model.S.hl > 2.6 ? 0.5 : 0), my.modelAt[1]);
    cam.fov = cam.aspect < 1 ? 58 : 42;
    return;
  }
  if (G.preview) {
    const T = G.preview,
      s = 20 + my.shotT * 17,
      p = T.main.sample(s),
      q = T.main.sample(s + 16),
      y = Math.atan2(q.x - p.x, q.z - p.z);
    w.yaw = w.snap ? y : w.yaw + wrapAngle(y - w.yaw) * (1 - Math.exp(-1.4 * dt));
    w.mode = 4;
    cl.set(p.x + Math.sin(w.yaw) * 6, p.y, p.z + Math.cos(w.yaw) * 6);
    cam.position.set(cl.x - Math.sin(w.yaw) * 19, p.y + 34, cl.z - Math.cos(w.yaw) * 19);
    cam.fov = 50;
    return;
  }
  if (my.shotT > SHOT) {
    my.shot = (my.shot + 1) % SHOTS.length;
    my.shotT = 0;
    w.snap = true;
  }
  const [a, b, f] = SHOTS[my.shot](my.shotT);
  cam.position.set(...a);
  cl.set(...b);
  cam.fov = f + (cam.aspect < 1 ? 14 : 0);
}
