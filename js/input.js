// Tastiera, gamepad e comandi a sfioramento, ricondotti a un unico stato.

const HOLD = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', Space: 'hand', ShiftLeft: 'boost', ShiftRight: 'boost', KeyB: 'back' };
// due giocatori sulla stessa tastiera
const DUO = { KeyW: '0up', KeyS: '0down', KeyA: '0left', KeyD: '0right', Space: '0hand', ShiftLeft: '0boost', ArrowUp: '1up', ArrowDown: '1down', ArrowLeft: '1left', ArrowRight: '1right', ShiftRight: '1hand', Enter: '1boost', NumpadEnter: '1boost' };
const PRESS = { KeyC: 'camera', KeyH: 'horn', KeyR: 'radio', KeyT: 'auto', KeyP: 'pause', Escape: 'pause', KeyM: 'zoom', KeyI: 'hud', KeyK: 'reset', KeyX: 'drop', KeyL: 'lights', KeyV: 'cine', KeyE: 'shift', KeyQ: 'act', KeyF: 'act', Backspace: 'reset2', Comma: 'camera2', Slash: 'shift2', Period: 'act2' };

export class Input {
  constructor() {
    this.h = {}; this.t = { steer: 0, throttle: 0, brake: 0, hand: false, boost: false }; this.on = () => {}; this.enabled = () => false; this.pad = []; this.orbit = { x: 0, y: 0, idle: 9 };
    addEventListener('keydown', e => { if (e.ctrlKey || e.metaKey || e.altKey) return; const a = HOLD[e.code], p = PRESS[e.code], d = DUO[e.code]; if (!a && !p && !d) return; if (e.code === 'Enter' && !this.duo) return; const ui = e.target.closest?.('input,select,button'); if (ui && this.enabled() !== true) { if (e.code !== 'Escape') return; } if (this.enabled() || p === 'pause') e.preventDefault(); if (a) this.h[a] = true; if (d) this.h[d] = true; if (p && !e.repeat) { const two = p.endsWith('2'); this.on(two ? p.slice(0, -1) : p, two ? 1 : 0); } });
    addEventListener('keyup', e => { const a = HOLD[e.code], d = DUO[e.code]; if (a) this.h[a] = false; if (d) this.h[d] = false; }); addEventListener('blur', () => { this.h = {}; });
  }
  bindTouch(root) {
    const st = root.querySelector('[data-stick]'), knob = st.querySelector('i'); let id = null; const mv = e => { const r = st.getBoundingClientRect(), x = Math.max(-1, Math.min(1, (e.clientX - r.left - r.width / 2) / (r.width * 0.38))); this.t.steer = -Math.sign(x) * Math.pow(Math.abs(x), 1.4); knob.style.transform = `translate(${x * r.width * 0.32}px,0)`; }, end = e => { if (e.pointerId !== id) return; id = null; this.t.steer = 0; knob.style.transform = ''; };
    st.addEventListener('pointerdown', e => { id = e.pointerId; st.setPointerCapture(id); mv(e); }); st.addEventListener('pointermove', e => { if (e.pointerId === id) mv(e); }); st.addEventListener('pointerup', end); st.addEventListener('pointercancel', end);
    for (const b of root.querySelectorAll('[data-hold]')) { const k = b.dataset.hold, set = v => { this.t[k] = k === 'throttle' || k === 'brake' ? (v ? 1 : 0) : v; b.classList.toggle('on', v); }; b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); set(true); }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, () => set(false)); }
    for (const b of root.querySelectorAll('[data-press]')) b.addEventListener('click', () => this.on(b.dataset.press)); root.addEventListener('contextmenu', e => e.preventDefault());
  }
  bindOrbit(el) { let d = null; el.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') return; d = e.pointerId; el.setPointerCapture(d); }); el.addEventListener('pointermove', e => { if (e.pointerId !== d) return; this.orbit.x -= e.movementX * 0.006; this.orbit.y = Math.max(-0.25, Math.min(0.9, this.orbit.y + e.movementY * 0.004)); this.orbit.idle = 0; }); for (const n of ['pointerup', 'pointercancel']) el.addEventListener(n, () => { d = null; }); }
  read(who = 0, duo = false) {
    this.duo = duo; const h = this.h, t = this.t, K = k => !!h[who + k], o = duo ? { steer: (K('left') ? 1 : 0) - (K('right') ? 1 : 0), throttle: K('up') ? 1 : 0, brake: K('down') ? 1 : 0, hand: K('hand'), boost: K('boost'), back: false } : { steer: (h.left ? 1 : 0) - (h.right ? 1 : 0) || t.steer, throttle: h.up ? 1 : t.throttle, brake: h.down ? 1 : t.brake, hand: !!h.hand || t.hand, boost: !!h.boost || t.boost, back: !!h.back };
    let g = null; try { const l = [...(navigator.getGamepads?.() || [])].filter(p => p && p.connected && p.axes.length >= 2); g = !duo ? l[0] : l.length > 1 ? l[who] : who === 1 ? l[0] : null; } catch { /* gamepad non consentito in questa cornice */ }
    if (g) { const b = i => g.buttons[i]?.value || 0, x = g.axes[0], dz = Math.abs(x) < 0.12 ? 0 : (x - Math.sign(x) * 0.12) / 0.88; if (dz) o.steer = -Math.sign(dz) * Math.pow(Math.abs(dz), 1.5); o.throttle = Math.max(o.throttle, b(7)); o.brake = Math.max(o.brake, b(6)); o.hand ||= b(0) > 0.5; o.boost ||= b(2) > 0.5 || b(5) > 0.5; o.back ||= b(11) > 0.5; const P = this.pad[who] ||= []; if (!who && Math.abs(g.axes[2] || 0) > 0.2) { this.orbit.x -= g.axes[2] * 0.045; this.orbit.idle = 0; } const map = { 3: 'camera', 1: 'act', 4: 'shift', 9: 'pause', 8: 'reset', 12: 'radio', 13: 'horn' }; for (const k in map) { const on = b(k) > 0.5; if (on && !P[k]) this.on(map[k], who); P[k] = on; } }
    return o;
  }
}
