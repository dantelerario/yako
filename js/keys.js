// I tasti: quelli di partenza, quelli scelti da chi gioca, e come si chiamano quando si scrivono sullo schermo.

// [azione, come si chiama, tasti, pulsanti del gamepad]. pad null: sul gamepad ci pensa la levetta, oppure non serve
export const GROUPS = [
  [
    'Guida',
    [
      ['up', 'Accelera', ['KeyW', 'ArrowUp'], [7]],
      ['down', 'Freno e retromarcia', ['KeyS', 'ArrowDown'], [6]],
      ['left', 'Sterza a sinistra', ['KeyA', 'ArrowLeft'], null],
      ['right', 'Sterza a destra', ['KeyD', 'ArrowRight'], null],
      ['hand', 'Freno a mano', ['Space'], [0]],
      ['boost', 'Turbo', ['Shift', 'KeyN', 'Enter'], [2, 5]],
      ['shift', 'Cambia marcia', ['KeyE'], [4]],
      ['act', 'Trappole e sfide', ['KeyQ', 'KeyF'], [1]],
      ['rewind', 'Riavvolgi', ['KeyZ'], [14]],
      ['slow', 'Riflessi', ['KeyG'], [15]],
      ['reset', 'Rimetti in pista', ['KeyK'], [8]]
    ]
  ],
  [
    'Vista',
    [
      ['camera', 'Cambia visuale', ['KeyC'], [3]],
      ['back', 'Guarda indietro', ['KeyB'], [11]],
      ['cine', 'Camera da film', ['KeyV'], []],
      ['lights', 'Fari', ['KeyL'], []],
      ['hud', 'Nascondi il quadro', ['KeyI'], []],
      ['zoom', 'Zoom della mappa piccola', ['KeyJ'], []],
      ['photo', 'Modalità foto', ['KeyO'], []]
    ]
  ],
  [
    'Altro',
    [
      ['pause', 'Pausa', ['KeyP'], [9]],
      ['horn', 'Clacson', ['KeyH'], [13]],
      ['radio', 'Cambia radio', ['KeyR'], [12]],
      ['map', 'Mappa della città', ['KeyM'], []],
      ['auto', 'Pilota automatico in città', ['KeyT'], []],
      ['drop', 'Rinuncia al carico', ['KeyX'], []],
      ...[1, 2, 3, 4, 5, 6].map(n => ['say' + (n - 1), `Online, frase ${n}`, ['Digit' + n], null])
    ]
  ]
];
const ALL = GROUPS.flatMap(g => g[1]),
  BASE = { k: Object.fromEntries(ALL.map(a => [a[0], a[2]])), p: Object.fromEntries(ALL.map(a => [a[0], a[3]])) },
  HELD = ['up', 'down', 'left', 'right', 'hand', 'boost', 'back', 'rewind']; // contano finché si tengono premuti
export const SLOTS = 3;
// Esc apre sempre la pausa, Tab sposta la selezione; gli altri servono al browser
const FORBID = /^(Escape|Tab|Backspace|Delete|CapsLock|Control|Alt|Meta|Context|F\d|Print|Scroll|NumLock|OS|Fn|Unidentified)/;
export const norm = c => String(c || '').replace(/^(Shift)(Left|Right)$|^Numpad(Enter)$/, (m, a, b, e) => a || e);
export const usable = c => /^[A-Za-z][A-Za-z0-9]{1,24}$/.test(c) && !FORBID.test(c);

// ---- che cosa fa ogni tasto adesso
export const now = { k: {}, p: {} }; // azione -> tasti, azione -> pulsanti
export const live = { hold: {}, press: {}, pad: {} }; // tasto -> azione
export const home = { hold: {}, press: {} }; // quelli di partenza, che valgono sempre in due sullo stesso PC
const fill = (K, to) => {
  to.hold = {};
  to.press = {};
  for (const [a, L] of Object.entries(K))
    for (const c of L) {
      if (HELD.includes(a)) to.hold[c] = a;
      if (!HELD.includes(a) || a === 'rewind') to.press[c] = a;
    }
};
fill(BASE.k, home);

// legge le scelte salvate senza fidarsi: azioni che esistono, tasti ammessi, ogni tasto una volta sola
export function tidy(o, dev) {
  const out = {},
    used = new Set();
  if (!o || typeof o !== 'object') return out;
  for (const [a, , , p] of ALL) {
    if (!Array.isArray(o[a]) || (dev === 'p' && !p)) continue;
    out[a] = [];
    for (const c of o[a].slice(0, SLOTS)) {
      const ok = dev === 'k' ? typeof c === 'string' && usable(c) : Number.isInteger(c) && c >= 0 && c < 17;
      if (!ok || used.has(c)) continue;
      used.add(c);
      out[a].push(c);
    }
  }
  return out;
}
let set = {};
export const used = { dev: 'k' }; // l'ultimo usato fra tastiera (k) e gamepad (p): decide quali nomi scrivere nei consigli
export function bind(s) {
  set = s;
  for (const [dev, name] of [
    ['k', 'keys'],
    ['p', 'padKeys']
  ]) {
    const mine = (set[name] = tidy(set[name], dev)),
      used = new Set(Object.values(mine).flat());
    for (const [a, , ...d] of ALL) now[dev][a] = mine[a] || (d[dev === 'k' ? 0 : 1] || []).filter(c => !used.has(c));
  }
  fill(now.k, live);
  live.pad = {};
  for (const [a, L] of Object.entries(now.p)) if (!HELD.includes(a) || a === 'rewind') for (const b of L) live.pad[b] = a;
  labels();
}
// Mette il tasto c nel posto i di un'azione. Se era di un'altra, quella prende in cambio il tasto lasciato libero.
// Ritorna l'azione che ha ceduto il tasto, se c'è
export function assign(dev, a, i, c) {
  const N = now[dev],
    old = N[a][i];
  if (old === c) return null;
  if (N[a].includes(c)) {
    N[a] = N[a].filter(q => q !== c);
    i = Math.min(i, N[a].length);
  }
  const b = Object.keys(N).find(q => q !== a && N[q].includes(c));
  if (b) N[b] = N[b].flatMap(q => (q !== c ? [q] : old !== undefined ? [old] : []));
  N[a] = [...N[a]];
  N[a][i] = c;
  save(dev);
  return b || null;
}
export function drop(dev, a, i) {
  now[dev][a] = now[dev][a].filter((_, q) => q !== i);
  save(dev);
}
// si salvano solo le differenze: se un giorno cambia un tasto di partenza, chi non l'ha toccato lo segue
function save(dev) {
  const o = {};
  for (const [a, L] of Object.entries(now[dev])) if (L.join() !== (BASE[dev][a] || []).join()) o[a] = L;
  set[dev === 'k' ? 'keys' : 'padKeys'] = o;
  bind(set);
}
export function restore() {
  set.keys = {};
  set.padKeys = {};
  bind(set);
}
export const changed = () => Object.keys(set.keys).length + Object.keys(set.padKeys).length > 0;

// ---- nomi
const NAMES = {
  Space: 'Spazio',
  Shift: 'Shift',
  Enter: 'Invio',
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
  Comma: ',',
  Period: '.',
  Insert: 'Ins',
  Home: 'Inizio',
  End: 'Fine',
  PageUp: 'Pag ↑',
  PageDown: 'Pag ↓'
};
const PADS = 'A,B,X,Y,LB,RB,LT,RT,Back,Start,L3,R3,Croce su,Croce giù,Croce sinistra,Croce destra,Home'.split(',');
export function keyName(c) {
  if (typeof c === 'number') return PADS[c] || `Tasto ${c}`;
  return NAMES[c] || set.names?.[c] || c.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'Num ');
}
// un tasto che si chiama diversamente su ogni tastiera (ò, -, <): si ricorda il segno che ha scritto
export function remember(c, key) {
  if (NAMES[c] || /^(Key|Digit|Numpad)/.test(c) || !key || key.length !== 1) return;
  (set.names ||= {})[c] = key.toUpperCase();
}
export const nameOf = (a, dev = 'k') => (now[dev][a]?.length ? keyName(now[dev][a][0]) : '–');
// {act} in una frase diventa il tasto scelto per quell'azione
export const say = (t, dev = used.dev) => t.replace(/\{(\w+)\}/g, (_, a) => nameOf(a, dev));
// i tasti scritti nella pagina: data-k="hand", oppure più azioni di fila
export function labels() {
  for (const e of globalThis.document?.querySelectorAll('kbd[data-k]') || []) {
    const [a, i] = e.dataset.k.split('.');
    e.textContent = i
      ? now.k[a][i]
        ? keyName(now.k[a][i])
        : '–'
      : a
          .split(' ')
          .map(q => nameOf(q))
          .join(' ');
  }
  for (const e of globalThis.document?.querySelectorAll('kbd[data-p]') || []) e.textContent = nameOf(e.dataset.p, 'p');
}
