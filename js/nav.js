// Menu senza mouse: frecce della tastiera, croce e levetta del gamepad spostano la selezione.
// Vale per qualunque schermata aperta sopra il gioco: si guarda cosa c'è davvero sullo schermo, non serve dichiarare niente.

const $ = id => document.getElementById(id);
const STEP = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const KEYS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
const WAIT = 380,
  AGAIN = 110; // tenendo premuto: prima attesa e ritmo della ripetizione, in millisecondi
const seen = e => !e.disabled && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
const text = e => e?.tagName === 'INPUT' && !['checkbox', 'range', 'radio'].includes(e.type);

export class Nav {
  // o: { input, back(): B, start(): Start, stick(x, y): levetta destra }
  constructor(o) {
    this.o = o;
    this.open = false; // una schermata è aperta: chi guida non riceve comandi
    this.mem = null;
    this.hit = null; // dov'era la selezione quando è stato premuto Invio o Spazio
    this.born = {}; // il tasto premuto per ultimo, e in quale schermata
    this.since = 0; // da quando si vede la schermata di adesso
    addEventListener(
      'keydown',
      e => {
        const d = KEYS[e.code];
        if (e.ctrlKey || e.metaKey || e.altKey || this.o.input.grab) return;
        const root = this.root();
        const at = document.activeElement,
          press = /^(Space|Enter|NumpadEnter)$/.test(e.code);
        if (press && !e.repeat) this.hit = at;
        if (!e.repeat) this.born = { [e.code]: root };
        if (!root) return;
        // un tasto tenuto da quando si guidava (turbo, freno a mano) non sceglie niente nella schermata che si apre
        if (press && at?.tagName === 'BUTTON' && (e.repeat || this.fresh(root))) {
          this.hit = null;
          return e.preventDefault();
        }
        if (!d) {
          // la spunta si cambia anche con Invio, come con A
          if (e.code.endsWith('Enter') && at?.type === 'checkbox') at.click();
          return;
        }
        if (text(at) && root.contains(at) && STEP[d][0]) return;
        e.preventDefault();
        e.stopPropagation();
        if (e.repeat && this.born[e.code] !== root) return; // le frecce tenute dalla corsa
        this.go(d, root);
      },
      { capture: true }
    );
    addEventListener(
      'keyup',
      e => e.code === 'Space' && document.activeElement?.tagName === 'BUTTON' && this.hit !== document.activeElement && e.preventDefault(),
      { capture: true }
    );
    addEventListener('pointerdown', () => document.documentElement.classList.remove('nav'), { capture: true });
  }
  // la classifica e le sfide compaiono mentre si guida: per un attimo non ascoltano
  fresh(root) {
    return root.id === 'results' && performance.now() - this.since < 450;
  }
  // la schermata più in alto: prima le finestre, poi foto e replay, poi i menu
  root() {
    const over = [...document.querySelectorAll('.over')].filter(e => !e.hidden).pop();
    if (over) return over;
    for (const id of ['foto', 'film']) if (!$(id).hidden) return $(id);
    return [...document.querySelectorAll('.scr')].find(e => !e.hidden) || null;
  }
  list(root) {
    return [...root.querySelectorAll('button,input,select,a[href]')].filter(seen);
  }
  // da dove si parte: quello già scelto, il pulsante principale, il primo che c'è
  first(root) {
    const L = this.list(root),
      on = s => L.find(e => e.matches(s));
    const pick = {
      home: () => on(`#modes [data-to="${this.from}"]`) || on('#modes button'),
      cars: () => on('#cList [aria-pressed=true]'),
      race: () => on('#rTracks [aria-pressed=true]'),
      results: () => on('#eNext')
    }[root.id];
    return pick?.() || on('.go') || L.find(e => !e.classList.contains('back')) || L[0] || null;
  }
  // riconosce lo stesso pulsante anche dopo che la lista è stata riscritta
  sign(e) {
    return e.id || `${e.parentElement?.closest('[id]')?.id || ''}|${JSON.stringify(e.dataset)}|${e.getAttribute('aria-label') || ''}`;
  }
  focus(e, root) {
    if (!e) return;
    document.documentElement.classList.add('nav');
    e.focus({ preventScroll: true });
    e.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    this.keep(e, root);
  }
  keep(e, root) {
    const r = e.getBoundingClientRect();
    this.mem = { root, sign: this.sign(e), x: r.left + r.width / 2, y: r.top + r.height / 2 };
    if (e.dataset.to) this.from = e.dataset.to;
  }
  // l'elemento scelto adesso; se è sparito, quello che ne ha preso il posto
  now(root) {
    const a = document.activeElement;
    if (a && a !== document.body && root.contains(a) && seen(a)) {
      this.keep(a, root);
      return a;
    }
    const m = this.mem;
    if (!m || m.root !== root) return null;
    const L = this.list(root),
      d = e => {
        const r = e.getBoundingClientRect();
        return Math.hypot(r.left + r.width / 2 - m.x, r.top + r.height / 2 - m.y);
      };
    return L.find(e => this.sign(e) === m.sign) || L.sort((a, b) => d(a) - d(b))[0] || null;
  }
  go(dir, root = this.root()) {
    if (!root) return;
    const [dx, dy] = STEP[dir],
      at = this.now(root);
    if (!at) return this.focus(this.first(root), root);
    if (at !== document.activeElement) this.focus(at, root);
    if (dx && this.tweak(at, dx)) return;
    const a = at.getBoundingClientRect(),
      ax = a.left + a.width / 2,
      ay = a.top + a.height / 2;
    // in verticale una riga spostata di lato non va saltata: conta meno lo scarto orizzontale
    let best = null,
      low = 1e9;
    for (const e of this.list(root)) {
      if (e === at) continue;
      const b = e.getBoundingClientRect(),
        bx = b.left + b.width / 2,
        by = b.top + b.height / 2;
      const ahead = dx ? (bx - ax) * dx : (by - ay) * dy,
        edge = dx ? (dx > 0 ? b.left - a.right : a.left - b.right) : dy > 0 ? b.top - a.bottom : a.top - b.bottom;
      if (ahead < 4 || edge < -Math.min(dx ? a.width : a.height, dx ? b.width : b.height) * 0.5) continue;
      const side = dx ? Math.max(0, b.top - a.bottom, a.top - b.bottom) : Math.max(0, b.left - a.right, a.left - b.right),
        off = dx ? Math.abs(by - ay) : Math.abs(bx - ax),
        cost = Math.max(0, edge) + side * (dx ? 3 : 1.2) + off * (dx ? 0.25 : 0.1);
      if (cost < low) {
        low = cost;
        best = e;
      }
    }
    if (best) return this.focus(best, root);
    // niente da scegliere da quella parte: si scorre la pagina, serve dove c'è solo testo
    const box = root.scrollHeight > root.clientHeight + 2 ? root : at.closest('.over>div') || root;
    box.scrollBy({ left: dx * 90, top: dy * 140 });
  }
  // sinistra e destra cambiano il valore di cursori ed elenchi
  tweak(e, d) {
    if (e.type === 'range') {
      const lo = +e.min,
        hi = +e.max,
        st = Math.max(+e.step || 1, (hi - lo) / 20);
      e.value = Math.min(hi, Math.max(lo, +e.value + d * st));
      e.dispatchEvent(new Event('input', { bubbles: true }));
      e.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    }
    if (e.tagName !== 'SELECT') return false;
    const O = [...e.options].filter(o => !o.disabled && !o.hidden),
      i = O.indexOf(e.selectedOptions[0]);
    const n = O[(i + d + O.length) % O.length];
    if (n && O.length > 1) {
      e.value = n.value;
      e.dispatchEvent(new Event('input', { bubbles: true }));
      e.dispatchEvent(new Event('change', { bubbles: true }));
    }
    return true;
  }
  ok(root) {
    if (this.fresh(root)) return;
    const at = this.now(root);
    if (!at) return this.focus(this.first(root), root);
    if (at !== document.activeElement) this.focus(at, root);
    if (at.tagName === 'SELECT') this.tweak(at, 1);
    else if (at.type !== 'range' && !text(at)) at.click();
  }
  // si sta scegliendo un tasto: il primo pulsante premuto va a chi lo aspetta, non ai menu
  hunt() {
    for (const g of this.o.input.pads()) {
      const P = this.o.input.edge(g);
      for (let i = 0; i < g.buttons.length; i++) {
        const on = g.buttons[i].value > 0.5,
          hit = on && !P[i];
        P[i] = on;
        if (hit) return this.o.input.grab?.(i);
      }
    }
  }
  // a ogni fotogramma, anche in pausa. t: millisecondi
  poll(t) {
    const root = this.root(),
      was = this.open;
    if (root !== this.seen) this.since = performance.now();
    this.seen = root;
    this.open = !!root;
    if (!root) return;
    if (this.o.input.grab) return this.hunt();
    const nav = document.documentElement.classList.contains('nav');
    if (nav && (!root.contains(document.activeElement) || !seen(document.activeElement))) {
      const e = this.now(root) || this.first(root);
      if (e) this.focus(e, root);
    }
    for (const g of this.o.input.pads()) {
      const P = this.o.input.edge(g),
        b = i => (g.buttons[i]?.value || 0) > 0.5,
        x = g.axes[0],
        y = g.axes[1],
        big = Math.max(Math.abs(x), Math.abs(y)) > 0.55;
      const stick = big ? (Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : y > 0 ? 'down' : 'up') : null,
        dir = b(12) ? 'up' : b(13) ? 'down' : b(14) ? 'left' : b(15) ? 'right' : stick;
      const down = {};
      for (const i of [0, 1, 9, 12, 13, 14, 15]) {
        down[i] = b(i) && !P[i] && was; // quello che era già premuto quando la schermata si è aperta non conta
        P[i] = b(i);
      }
      if (dir || down[0] || down[1] || down[9]) this.o.input.onPad();
      if (!was) P.dir = dir;
      else if (dir !== P.dir) {
        P.dir = dir;
        P.next = t + WAIT;
        if (dir) this.go(dir);
      } else if (dir && t > (P.next || 0)) {
        P.next = t + AGAIN;
        this.go(dir);
      }
      if (Math.abs(g.axes[2] || 0) > 0.2 || Math.abs(g.axes[3] || 0) > 0.2) this.o.stick?.(g.axes[2] || 0, g.axes[3] || 0);
      if (down[0]) this.ok(root);
      else if (down[1]) this.o.back();
      else if (down[9]) this.o.start();
    }
  }
}
