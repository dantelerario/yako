// Tastiera e gamepad, più quello che arriva da touch.js, ricondotti a un unico stato.

const HOLD = {
  KeyW: 'up',
  ArrowUp: 'up',
  KeyS: 'down',
  ArrowDown: 'down',
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
  Space: 'hand',
  ShiftLeft: 'boost',
  ShiftRight: 'boost',
  KeyB: 'back',
  KeyN: 'boost',
  Enter: 'boost',
  NumpadEnter: 'boost',
  KeyZ: 'rew'
};
// due giocatori sulla stessa tastiera
const DUO = {
  KeyW: '0up',
  KeyS: '0down',
  KeyA: '0left',
  KeyD: '0right',
  Space: '0hand',
  ShiftLeft: '0boost',
  ArrowUp: '1up',
  ArrowDown: '1down',
  ArrowLeft: '1left',
  ArrowRight: '1right',
  ShiftRight: '1hand',
  Enter: '1boost',
  NumpadEnter: '1boost'
};
const PRESS = {
  KeyC: 'camera',
  KeyH: 'horn',
  KeyR: 'radio',
  KeyT: 'auto',
  KeyP: 'pause',
  Escape: 'pause',
  KeyM: 'map',
  KeyJ: 'zoom',
  KeyZ: 'rewind',
  KeyG: 'slow',
  KeyO: 'photo',
  Digit1: 'say0',
  Digit2: 'say1',
  Digit3: 'say2',
  Digit4: 'say3',
  Digit5: 'say4',
  Digit6: 'say5',
  KeyI: 'hud',
  KeyK: 'reset',
  KeyX: 'drop',
  KeyL: 'lights',
  KeyV: 'cine',
  KeyE: 'shift',
  KeyQ: 'act',
  KeyF: 'act',
  Backspace: 'reset2',
  Comma: 'camera2',
  Slash: 'shift2',
  Period: 'act2'
};

export class Input {
  constructor() {
    this.h = {};
    this.t = { steer: 0, throttle: 0, brake: 0, hand: false, boost: false };
    this.on = () => {};
    this.enabled = () => false;
    this.auto = null;
    this.help = 0;
    this.onPad = () => {};
    this.pad = [];
    this.orbit = { x: 0, y: 0, idle: 9 };
    addEventListener('keydown', e => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const a = HOLD[e.code],
        p = PRESS[e.code],
        d = DUO[e.code];
      if (!a && !p && !d) return;
      if (e.code.endsWith('Enter') && (this.enabled() !== true || e.target.closest?.('button'))) return;
      const ui = e.target.closest?.('input,select,button');
      if (ui && this.enabled() !== true) {
        if (e.code !== 'Escape') return;
      }
      if (this.enabled() || p === 'pause') e.preventDefault();
      if (a) this.h[a] = true;
      if (d) this.h[d] = true;
      if (p && !e.repeat) {
        const two = p.endsWith('2');
        this.on(two ? p.slice(0, -1) : p, two ? 1 : 0);
      }
    });
    addEventListener('keyup', e => {
      const a = HOLD[e.code],
        d = DUO[e.code];
      if (a) this.h[a] = false;
      if (d) this.h[d] = false;
    });
    addEventListener('blur', () => {
      this.h = {};
    });
  }
  bindOrbit(el) {
    let d = null;
    el.addEventListener('pointerdown', e => {
      if (e.pointerType === 'touch') return;
      d = e.pointerId;
      el.setPointerCapture(d);
    });
    el.addEventListener('pointermove', e => {
      if (e.pointerId !== d) return;
      this.orbit.x -= e.movementX * 0.006;
      this.orbit.y = Math.max(-0.25, Math.min(0.9, this.orbit.y + e.movementY * 0.004));
      this.orbit.idle = 0;
    });
    for (const n of ['pointerup', 'pointercancel'])
      el.addEventListener(n, () => {
        d = null;
      });
  }
  // vibrazione del gamepad, se c'è
  rumble(k, ms = 140) {
    if (this.quiet) return;
    try {
      for (const p of navigator.getGamepads?.() || [])
        if (p?.connected)
          p.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: Math.min(1, k), weakMagnitude: Math.min(1, k * 0.7) });
    } catch {
      /* non supportata */
    }
  }
  pads() {
    try {
      return [...(navigator.getGamepads?.() || [])].filter(p => p && p.connected && p.axes.length >= 2);
    } catch {
      return []; // gamepad non consentito in questa cornice
    }
  }
  // tasti già premuti di ogni gamepad: li condividono la guida e i menu, così lo stesso colpo non vale due volte
  edge(g) {
    return (this.pad[g.index || 0] ||= []);
  }
  read(who = 0, duo = false) {
    this.duo = duo;
    const h = this.h,
      t = this.t,
      K = k => !!h[who + k],
      o = duo
        ? {
            steer: (K('left') ? 1 : 0) - (K('right') ? 1 : 0),
            throttle: K('up') ? 1 : 0,
            brake: K('down') ? 1 : 0,
            hand: K('hand'),
            boost: K('boost'),
            back: false
          }
        : {
            steer: (h.left ? 1 : 0) - (h.right ? 1 : 0) || t.steer,
            throttle: h.up ? 1 : t.throttle,
            brake: h.down ? 1 : t.brake,
            hand: !!h.hand || t.hand,
            boost: !!h.boost || t.boost,
            back: !!h.back
          };
    const l = this.pads(),
      g = !duo ? l[0] : l.length > 1 ? l[who] : who === 1 ? l[0] : null;
    let dz0 = 0;
    if (g) {
      const b = i => g.buttons[i]?.value || 0,
        x = g.axes[0],
        dz = Math.abs(x) < 0.12 ? 0 : (x - Math.sign(x) * 0.12) / 0.88;
      dz0 = dz;
      if (dz) o.steer = -Math.sign(dz) * Math.pow(Math.abs(dz), 1.5);
      o.throttle = Math.max(o.throttle, b(7));
      o.brake = Math.max(o.brake, b(6));
      o.hand ||= b(0) > 0.5;
      o.boost ||= b(2) > 0.5 || b(5) > 0.5;
      o.back ||= b(11) > 0.5;
      const P = this.edge(g);
      if (!who && Math.abs(g.axes[2] || 0) > 0.2) {
        this.orbit.x -= g.axes[2] * 0.045;
        this.orbit.idle = 0;
      }
      if (Math.abs(x) > 0.3 || g.buttons.some(q => q.pressed)) this.onPad();
      const map = { 3: 'camera', 1: 'act', 4: 'shift', 9: 'pause', 8: 'reset', 12: 'radio', 13: 'horn', 14: 'rewind', 15: 'slow' };
      for (const k in map) {
        const on = b(k) > 0.5;
        if (on && !P[k]) this.on(map[k], who);
        P[k] = on;
      }
      this.h.rewP = !who && b(14) > 0.5;
    }
    // sul telefono il gas può andare da solo: resta a chi guida il freno, e prima del via i giri del motore
    if (this.auto && !duo) {
      if (this.auto.pre) {
        if (t.boost) o.throttle = 1;
        o.boost = false;
      } else if (!o.brake) o.throttle = 1;
    }
    if (this.help) o.help = this.help;
    o.dig = !dz0 && (duo ? K('left') || K('right') : !!(h.left || h.right) || (!!t.dig && !!t.steer));
    return o;
  }
}
