// La schermata per scegliere i tasti di tastiera e gamepad.

import { GROUPS, SLOTS, assign, changed, drop, keyName, norm, now, remember, restore, usable } from './keys.js';
import { store } from './save.js';
import { $, input } from './state.js';

const NAME = Object.fromEntries(GROUPS.flatMap(g => g[1]).map(a => [a[0], a[1]])),
  HOW = 'Scegli un tasto e premi quello nuovo. Se è già di un’altra azione, le due si scambiano.';
let wait = null; // { dev, a, i }: il posto che aspetta un tasto

const chip = (dev, a, i, c) => {
  const on = wait && wait.dev === dev && wait.a === a && wait.i === i,
    who = `${NAME[a]}, ${dev === 'k' ? 'tastiera' : 'gamepad'}`;
  return (
    `<button class="key${on ? ' on' : ''}${c === undefined ? ' add' : ''}" data-dev="${dev}" data-a="${a}" data-i="${i}" ` +
    `aria-label="${who}: ${c === undefined ? 'aggiungi un tasto' : keyName(c)}">${on ? 'Premi…' : c === undefined ? '+' : keyName(c)}</button>`
  );
};
const row = (dev, a) => {
  const L = now[dev][a];
  return L.map((c, i) => chip(dev, a, i, c)).join('') + (L.length < SLOTS ? chip(dev, a, L.length) : '');
};
function draw() {
  $('yList').innerHTML = GROUPS.map(
    ([n, L]) =>
      `<section><div class="kr hd"><h3>${n}</h3><div>Tastiera</div><div>Gamepad</div></div>` +
      L.map(
        ([a, t, , p]) =>
          `<div class="kr${now.k[a].length ? '' : ' none'}"><span>${t}</span><div>${row('k', a)}</div><div>${p ? row('p', a) : '<i>levetta</i>'}</div></div>`
      ).join('') +
      '</section>'
  ).join('');
  $('yBase').disabled = !changed();
}
const tell = t => ($('yMsg').textContent = t);
// si cambia schermata: nessuno aspetta più un tasto
export function stopKeys() {
  wait = null;
  input.grab = null;
}
export function showKeys() {
  stopKeys();
  draw();
  tell(HOW);
}
function ask(dev, a, i) {
  wait = { dev, a, i };
  draw();
  tell(
    dev === 'k'
      ? `${NAME[a]}: premi il tasto nuovo. Canc lo toglie, Esc lascia tutto com’è.`
      : input.pads().length
        ? `${NAME[a]}: premi il pulsante nuovo sul gamepad. Canc lo toglie, Esc lascia tutto com’è.`
        : `${NAME[a]}: collega un gamepad e premi un suo pulsante per farlo riconoscere, poi quello nuovo. Esc lascia tutto com’è.`
  );
  input.grab = b => wait?.dev === 'p' && take(b);
}
function take(c) {
  const { dev, a, i } = wait,
    b = assign(dev, a, i, c);
  done(a, dev, i, `${NAME[a]}: ${keyName(c)}.` + (b ? ` ${NAME[b]}: ${now[dev][b].map(keyName).join(', ') || 'nessun tasto, scegline uno'}.` : ''));
}
function done(a, dev, i, t) {
  stopKeys();
  if (t) store();
  draw();
  tell(t || HOW);
  // la selezione torna dov'era quando il tasto appena premuto è già stato lasciato
  setTimeout(() => {
    const L = [...$('yList').querySelectorAll(`[data-dev="${dev}"][data-a="${a}"]`)];
    if (!wait && !$('keys').hidden) (L[i] || L[L.length - 1])?.focus({ preventScroll: true });
  }, 260);
}
export function wireKeys() {
  $('yList').onclick = e => {
    const b = e.target.closest('.key');
    if (b) ask(b.dataset.dev, b.dataset.a, +b.dataset.i);
  };
  $('yBase').onclick = () => {
    restore();
    store();
    showKeys();
    tell('I tasti sono di nuovo quelli di partenza.');
  };
  addEventListener(
    'keydown',
    e => {
      if (!wait) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      const { dev, a, i } = wait,
        c = norm(e.code);
      if (e.repeat) return;
      if (e.code === 'Escape') return done(a, dev, i);
      if (e.code === 'Delete' || e.code === 'Backspace') {
        if (now[dev][a][i] === undefined) return done(a, dev, i);
        drop(dev, a, i);
        return done(a, dev, i, `${NAME[a]}: ${now[dev][a].map(keyName).join(', ') || 'nessun tasto'}.`);
      }
      if (dev !== 'k') return;
      if (!usable(c)) return tell('Questo tasto serve al browser: scegline un altro.');
      remember(c, e.key);
      take(c);
    },
    { capture: true }
  );
  // un clic altrove rinuncia
  addEventListener('click', e => wait && !e.target.closest?.('.key') && done(wait.a, wait.dev, wait.i), { capture: true });
}
