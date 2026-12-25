// Modalità foto: il tempo si ferma, la camera gira attorno all'auto, si sceglie la pellicola e si scatta.

import { clamp } from './config.js';
import { give } from './replay.js';

const $ = id => document.getElementById(id);
export const LOOKS = ['Pulita', 'Pellicola', 'Bianco e nero', 'Cianotipo', 'Neon', 'Notte rossa', 'Televisore'];
export class Photo {
  // K: { G, view(), draw(), renderer, keepOut, floor(x,z), save, note(), flash(), close() }
  constructor(K) {
    this.K = K;
    this.on = false;
    this.P = new Map();
    const pad = $('fPad');
    $('fLooks').innerHTML = LOOKS.map((n, i) => `<button data-i="${i}">${n}</button>`).join('');
    pad.addEventListener('pointerdown', e => {
      pad.setPointerCapture(e.pointerId);
      this.P.set(e.pointerId, [e.clientX, e.clientY]);
    });
    pad.addEventListener('pointermove', e => {
      const a = this.P.get(e.pointerId);
      if (!a) return;
      const S = this.s,
        dx = e.clientX - a[0],
        dy = e.clientY - a[1];
      if (this.P.size > 1) {
        const o = [...this.P.entries()].find(([k]) => k !== e.pointerId)[1],
          d0 = Math.hypot(a[0] - o[0], a[1] - o[1]),
          d1 = Math.hypot(e.clientX - o[0], e.clientY - o[1]);
        S.d = clamp((S.d * d0) / Math.max(d1, 8), 1.6, 26);
        S.oy = clamp(S.oy + dy * 0.004, -0.6, 3);
      } else if (e.shiftKey || e.buttons === 2) {
        S.ox = clamp(S.ox - dx * 0.008, -4, 4);
        S.oy = clamp(S.oy + dy * 0.006, -0.6, 3);
      } else {
        S.a -= dx * 0.006;
        S.p = clamp(S.p + dy * 0.004, -0.12, 1.35);
      }
      this.P.set(e.pointerId, [e.clientX, e.clientY]);
      this.K.G.dirty = 2;
    });
    for (const n of ['pointerup', 'pointercancel']) pad.addEventListener(n, e => this.P.delete(e.pointerId));
    pad.addEventListener('contextmenu', e => e.preventDefault());
    pad.addEventListener(
      'wheel',
      e => {
        e.preventDefault();
        this.s.d = clamp(this.s.d * Math.exp(e.deltaY * 0.001), 1.6, 26);
        this.K.G.dirty = 2;
      },
      { passive: false }
    );
    for (const [id, k] of [
      ['fFov', 'fov'],
      ['fRoll', 'roll'],
      ['fExp', 'exp']
    ])
      $(id).oninput = e => {
        this.s[k] = +e.target.value;
        this.K.G.dirty = 2;
      };
    $('fLooks').onclick = e => {
      const b = e.target.closest('button');
      if (b) {
        this.s.look = +b.dataset.i;
        this.marks();
        this.K.G.dirty = 2;
      }
    };
    $('fShot').onclick = () => this.shot();
    $('fOut').onclick = () => this.K.close();
    $('fMore').onclick = () => {
      const v = $('foto').classList.toggle('bare');
      $('fMore').textContent = v ? 'Comandi' : 'Nascondi';
    };
  }
  open(v) {
    this.on = true;
    this.v = v;
    this.s = { a: v.yaw + 0.62, p: 0.16, d: 5.4 + v.S.hl * 0.9, ox: 0, oy: 0, fov: 40, roll: 0, exp: 1, look: 0 };
    for (const [id, k] of [
      ['fFov', 'fov'],
      ['fRoll', 'roll'],
      ['fExp', 'exp']
    ])
      $(id).value = this.s[k];
    $('fMsg').textContent = this.K.G.touch ? 'Un dito gira, due avvicinano' : 'Trascina per girare, rotella per avvicinare, Maiusc per spostare';
    this.marks();
    $('foto').classList.remove('bare');
    $('fMore').textContent = 'Nascondi';
    $('foto').hidden = false;
  }
  close() {
    this.on = false;
    $('foto').hidden = true;
  }
  // levetta destra del gamepad: gira attorno all'auto
  turn(x, y) {
    if (!this.on) return;
    this.s.a -= x * 0.035;
    this.s.p = clamp(this.s.p + y * 0.02, -0.12, 1.35);
    this.K.G.dirty = 2;
  }
  marks() {
    for (const b of $('fLooks').children) b.setAttribute('aria-pressed', +b.dataset.i === this.s.look);
  }
  aim(w) {
    const S = this.s,
      v = this.v,
      cam = w.cam,
      s = Math.sin(S.a),
      c = Math.cos(S.a),
      cp = Math.cos(S.p),
      tx = v.pos.x + c * S.ox,
      tz = v.pos.z - s * S.ox,
      ty = v.h + 0.72 + S.oy;
    let x = tx + s * cp * S.d,
      z = tz + c * cp * S.d,
      y = ty + Math.sin(S.p) * S.d;
    if (v.city) {
      const k = this.K.keepOut(tx, tz, x, z);
      if (y - v.h < 9) {
        x = tx + (x - tx) * k;
        z = tz + (z - tz) * k;
      }
    }
    y = Math.max(y, this.K.floor(x, z) + 0.22);
    cam.position.set(x, y, z);
    w.look.set(tx, ty, tz);
    const r = (S.roll * Math.PI) / 180;
    cam.up.set(c * Math.sin(r), Math.cos(r), -s * Math.sin(r));
    cam.fov = S.fov * (cam.aspect < 1 ? 1.35 : 1);
  }
  async shot() {
    const b = $('fShot');
    b.disabled = true;
    const src = this.K.renderer.domElement,
      c = document.createElement('canvas'),
      g = c.getContext('2d');
    this.K.big(() => {
      this.K.draw();
      this.K.draw();
      c.width = src.width;
      c.height = src.height;
      g.drawImage(src, 0, 0);
    });
    this.K.draw();
    const h = Math.round(c.height * 0.045);
    g.font = `${h}px "Dela Gothic One",sans-serif`;
    g.textAlign = 'right';
    g.textBaseline = 'bottom';
    g.shadowColor = 'rgba(0,0,0,.6)';
    g.shadowBlur = h * 0.3;
    g.fillStyle = 'rgba(255,241,240,.9)';
    g.fillText('夜行', c.width - h * 0.6, c.height - h * 0.5);
    this.K.flash();
    const bl = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.93));
    this.K.note();
    const o = bl ? await give(bl, `yako-foto-${Date.now().toString(36)}.jpg`, 'Yakō 夜行') : '';
    $('fMsg').textContent =
      { mandato: 'Foto mandata', scaricato: 'Foto salvata fra i download', annullato: 'Foto non mandata' }[o] ||
      'Non sono riuscito a salvare la foto';
    b.disabled = false;
  }
}
