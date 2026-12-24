// Comandi sullo schermo: sterzo con levetta, frecce o inclinazione, tasti da raggiungere anche scorrendo il pollice, vibrazione.
// Tutto finisce in input.t; quali tasti si vedono dipende da quello che serve in quel momento.

import { clamp } from './config.js';

const KEEP = 26, NEAR = 13; // tolleranza attorno ai tasti, in pixel: mentre si scorre e al primo tocco
const vis = b => !b.hidden && b.offsetParent !== null;

export class Touch {
  constructor(root, input, set) {
    this.root = root; this.in = input; this.set = set; this.fingers = new Map(); this.sid = null; this.x0 = 0; this.dx = 0; this.tilt = 0; this.kind = 'leva'; this.now = {}; this.seen = 0; this.onZoom = () => false;
    this.lever = root.querySelector('.leva'); this.knob = this.lever.querySelector('i'); this.holds = [...root.querySelectorAll('[data-hold]')]; this.taps = [...root.querySelectorAll('[data-press]')];
    const q = s => root.querySelector(s); this.el = { nos: q('.nos'), shf: q('.shf'), act: q('.act'), rst: q('#tReset'), rew: q('[data-press=rewind]'), ref: q('[data-press=slow]'), say: q('[data-press=frase]'), auto: q('[data-press=auto]'), radio: q('[data-press=radio]') };
    root.addEventListener('pointerdown', e => this.down(e)); root.addEventListener('pointermove', e => this.move(e)); for (const n of ['pointerup', 'pointercancel']) root.addEventListener(n, e => this.up(e));
    // Safari: senza questo il gesto dal bordo torna alla pagina precedente e il doppio tocco ingrandisce
    for (const n of ['touchstart', 'touchmove']) root.addEventListener(n, e => { if (e.cancelable) e.preventDefault(); }, { passive: false }); root.addEventListener('contextmenu', e => e.preventDefault());
    for (const b of this.taps) b.addEventListener('click', e => { if (e.detail === 0) this.in.on(b.dataset.press); }); // tecnologie assistive e tastiera
    this.feel = e => this.lean(e); this.apply();
  }
  // tasto premuto e tenuto fra quelli a scatto: serve per riavvolgere finché si vuole
  get held() { for (const f of this.fingers.values()) if (f.tap) return f.tap.dataset.press; return null; }
  get on() { return this.root.classList.contains('on'); }
  show(v) { this.root.classList.toggle('on', v); if (!v) this.free(); }
  free() { this.fingers.clear(); this.sid = null; this.lever.classList.remove('on'); this.lever.style.transform = this.knob.style.transform = ''; this.sync(); }
  buzz(p) { if (this.set.vibra !== false && this.on) try { navigator.vibrate?.(p); } catch { /* non permesso */ } }

  // applica le preferenze: tipo di sterzo, grandezza, mano, gas
  apply() {
    const s = this.set, c = this.root.classList; this.kind = ['leva', 'frecce', 'tilt'].includes(s.steer) ? s.steer : 'leva'; for (const k of ['leva', 'frecce', 'tilt']) c.toggle('s-' + k, this.kind === k); c.toggle('lefty', !!s.lefty); document.documentElement.style.setProperty('--k', clamp(s.tSize || 1, 0.75, 1.3)); this.free(); this.gas(); this.sense(this.kind === 'tilt');
  }
  gas() { const a = !!this.now.auto; this.root.classList.toggle('g-auto', a); this.root.classList.toggle('g-man', !a); }

  // ---- dita
  hit(x, y, list, tol) { let b = null, m = tol; for (const e of list) { if (!vis(e)) continue; const r = e.getBoundingClientRect(), d = Math.hypot(x - r.left - r.width / 2, y - r.top - r.height / 2) - r.width / 2; if (d < m) { m = d; b = e; } } return b; }
  down(e) {
    if (e.button > 0) return; const x = e.clientX, y = e.clientY, t = this.hit(x, y, this.taps, NEAR), h = this.hit(x, y, this.holds, NEAR), id = e.pointerId; try { this.root.setPointerCapture(id); } catch { /* dito già alzato */ }
    if (t && (!h || this.gap(t, x, y) < this.gap(h, x, y))) { t.classList.add('on'); this.fingers.set(id, { tap: t }); if (t.dataset.press === 'pause') return; this.buzz(9); this.in.on(t.dataset.press); return; }
    if (h) { this.fingers.set(id, { hold: h }); this.sync(); return; }
    if (this.onZoom(x, y)) return; const w = innerWidth, side = this.set.lefty ? w - x : x; if (this.kind === 'leva' && this.sid === null && side < w * 0.5 && y > innerHeight * 0.3) { this.sid = id; this.fingers.set(id, { steer: true }); this.x0 = x; const r = this.lever.getBoundingClientRect(); this.lever.classList.add('on'); this.lever.style.transform = `translate(${x - r.left - r.width / 2}px,${clamp(y, r.height / 2 + 4, innerHeight - r.height / 2 - 4) - r.top - r.height / 2}px)`; this.base = [x - r.left - r.width / 2, clamp(y, r.height / 2 + 4, innerHeight - r.height / 2 - 4) - r.top - r.height / 2]; this.slide(x); }
  }
  gap(b, x, y) { const r = b.getBoundingClientRect(); return Math.hypot(x - r.left - r.width / 2, y - r.top - r.height / 2) - r.width / 2; }
  move(e) { const f = this.fingers.get(e.pointerId); if (!f) return; if (f.steer) this.slide(e.clientX); else if (f.hold) { const ar = 'left right'.includes(f.hold.dataset.hold), b = this.hit(e.clientX, e.clientY, this.holds.filter(q => 'left right'.includes(q.dataset.hold) === ar), KEEP); if (b && b !== f.hold && this.gap(b, e.clientX, e.clientY) < this.gap(f.hold, e.clientX, e.clientY)) { f.hold = b; this.sync(); } } }
  up(e) { const f = this.fingers.get(e.pointerId); if (!f) return; this.fingers.delete(e.pointerId); if (f.tap) { f.tap.classList.remove('on'); if (f.tap.dataset.press === 'pause' && e.type === 'pointerup') this.in.on('pause'); } else if (f.steer) { this.sid = null; this.dx = 0; this.lever.classList.remove('on'); this.lever.style.transform = this.knob.style.transform = ''; this.in.t.steer = 0; } else this.sync(); }
  // levetta: il centro è dove si appoggia il dito, e lo segue se si va oltre la corsa
  slide(x) { const u = this.lever.offsetHeight || 64, R = u * 0.86 / clamp(this.set.sens || 1, 0.5, 2); let d = x - this.x0; if (Math.abs(d) > R * 1.08) { this.x0 = x - Math.sign(d) * R * 1.08; d = x - this.x0; } const v = clamp(d / R, -1, 1), a = Math.max(0, Math.abs(v) - 0.05) / 0.95; this.in.t.steer = -Math.sign(v) * Math.pow(a, 1.35); this.knob.style.transform = `translate(${v * u * 0.86}px,0)`; if (Math.abs(v) > 0.3) this.seen |= 1; }
  sync() {
    const k = new Set(); for (const f of this.fingers.values()) if (f.hold) k.add(f.hold.dataset.hold); for (const b of this.holds) { const v = k.has(b.dataset.hold); if (v !== b.classList.contains('on')) { b.classList.toggle('on', v); if (v) this.buzz(8); } }
    const t = this.in.t; t.throttle = k.has('throttle') ? 1 : 0; t.brake = k.has('brake') ? 1 : 0; t.hand = k.has('hand'); t.boost = k.has('boost'); t.dig = this.kind === 'frecce'; if (this.kind === 'frecce') { t.steer = (k.has('left') ? 1 : 0) - (k.has('right') ? 1 : 0); if (t.steer) this.seen |= 1; }
  }

  // ---- inclinazione: la gravità proiettata sul lato lungo dello schermo, qualunque sia il verso del telefono
  static get canTilt() { return 'DeviceOrientationEvent' in window && isSecureContext; }
  async allow() { try { const D = window.DeviceOrientationEvent; if (D?.requestPermission) return await D.requestPermission() === 'granted'; return !!D; } catch { return false; } }
  sense(v) { if (v === !!this.sensing) return; this.sensing = v; this.felt = false; if (v) addEventListener('deviceorientation', this.feel); else { removeEventListener('deviceorientation', this.feel); this.tilt = 0; this.in.t.steer = 0; } }
  lean(e) {
    if (e.beta === null || e.gamma === null) return; this.felt = true; const D = Math.PI / 180, b = e.beta * D, g = e.gamma * D, up = [-Math.cos(b) * Math.sin(g), Math.sin(b)], a = (screen.orientation?.angle ?? window.orientation ?? 0) * D, side = up[0] * Math.cos(a) - up[1] * Math.sin(a), deg = Math.asin(clamp(-side, -1, 1)) / D;
    this.tilt += (deg - this.tilt) * 0.45; const v = clamp(this.tilt / (24 / clamp(this.set.sens || 1, 0.5, 2)), -1, 1), q = Math.max(0, Math.abs(v) - 0.06) / 0.94; if (this.on) { this.in.t.steer = -Math.sign(v) * Math.pow(q, 1.25); if (q > 0.3) this.seen |= 1; } this.lever.style.setProperty('--a', this.tilt.toFixed(1) + 'deg');
  }

  // ---- cosa mostrare adesso. s: { city, drag, auto, pre, boost, src, dry, red, act, armed, stuck, pilot }
  state(s) {
    const E = this.el, set = (n, k, v) => { if (n[k] !== v) n[k] = v; }, txt = (b, jp, t) => { const [a, c] = b.children; if (a.textContent !== jp) a.textContent = jp; if (c.textContent !== t) c.textContent = t; };
    this.root.classList.toggle('g-drag', !!s.drag); if (s.auto !== this.now.auto) { this.now = s; this.gas(); } this.now = s; const go = s.auto && s.pre; txt(E.nos, go ? '走' : '噴', go ? 'Gas' : s.src || 'Turbo'); E.nos.classList.toggle('fed', !go && !!s.src); E.nos.classList.toggle('full', !go && s.boost > 0.98); set(E.nos, 'hidden', !!s.dry && !go); const f = go ? s.rev : s.boost; if (Math.abs(f - (this.f ?? -1)) > 0.012) { this.f = f; E.nos.style.setProperty('--f', f.toFixed(3)); } E.nos.classList.toggle('sweet', !!go && s.rev > 0.6 && s.rev < 0.84); E.nos.classList.toggle('hot', !!go && s.rev >= 0.84);
    set(E.shf, 'hidden', !(s.drag || (s.red && s.gear > 1))); E.shf.classList.toggle('red', !!s.red); set(E.act, 'hidden', !s.act); if (s.act) { txt(E.act, s.act[0], s.act[1]); E.act.classList.toggle('no', !s.armed); } set(E.rst, 'hidden', !s.stuck); set(E.auto, 'hidden', !s.city || !!s.shift); set(E.radio, 'hidden', !s.city); set(E.rew, 'hidden', !(s.rew >= 0) || s.rew === null || s.rew === undefined); if (!E.rew.hidden) { const t = String(s.rew); if (E.rew.lastChild.textContent !== t) E.rew.lastChild.textContent = t; E.rew.classList.toggle('no', !s.rew); } set(E.ref, 'hidden', s.ref === null || s.ref === undefined); if (!E.ref.hidden) { E.ref.classList.toggle('no', s.ref < 0.25 && !s.refOn); E.ref.classList.toggle('on2', !!s.refOn); } set(E.say, 'hidden', !s.say); E.auto.classList.toggle('lit', !!s.pilot);
    if (s.red && !this.wasRed) this.buzz(14); this.wasRed = s.red; if (s.act && s.armed && !this.wasAct) this.buzz([12, 40, 12]); this.wasAct = !!s.act && s.armed;
  }
}
