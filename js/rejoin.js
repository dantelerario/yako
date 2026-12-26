// Online, quando qualcosa va storto: chi cade o ricarica la pagina rientra in gara e si riprende la sua auto;
// se se ne va chi ha creato la stanza, gli altri vedono la classifica e la riaprono con un tocco.

import { finishRace, rowsOf } from './finale.js';
import { quit } from './flow.js';
import { wireCar } from './grid.js';
import { WAIT, dropSeat, heir, lastSeat, pack } from './net.js';
import { gone } from './online.js';
import { profile } from './save.js';
import { $, G, my, net, player, sound } from './state.js';

const racer = id => G.race?.racers.find(r => r.id === id);
const FIELDS = ['lap', 'prog', 's', 'lapAt', 'best', 'finish', 'out', 'pts', 'vmax', 'kos', 'wrecks'];
const pick = r => Object.fromEntries(FIELDS.map(k => [k, r[k] ?? 0]));
const fits = o => !!o && typeof o === 'object' && FIELDS.every(k => Number.isFinite(o[k]) || o[k] === false || o[k] === true);
const give = (r, o) => {
  for (const k of FIELDS) r[k] = o[k];
  r.out = o.out || false;
};

// ---------------------------------------------------------------- dalla parte dell'arbitro
let sent = null; // la gara com'è stata annunciata: { cfg, at }
export const announced = o => (sent = o);
// chi torna chiede la gara in corso: la griglia di partenza e a che punto sono tutti
export function tellRace(id) {
  const R = G.race;
  if (net.live === 'citta') return net.to(id, { k: 'start', cfg: { mode: 'citta' } });
  if (net.live !== 'gara' || !R || !sent || R.over || G.over || !racer(id)) return net.to(id, { k: 'niente' });
  net.to(id, {
    k: 'start',
    ...sent,
    again: { cut: R.cutT, fired: [...R.fired], sprung: [...R.sprung], men: R.racers.map(r => ({ id: r.id, ai: r.isAI, ...pick(r) })) }
  });
}
// ha la pista davanti: gli si lascia l'auto dove l'ha portata il computer
export function handBack(id) {
  const r = racer(id);
  if (!r || G.over) return;
  const d = pack(r.v, r);
  net.to(id, { k: 'seat', d, boost: r.v.boost, r: pick(r) });
  Object.assign(r, { isAI: false, kind: 'remote', ai: null, away: false });
  r.v.remote = true;
  r.v.net = { d, t: G.race.time };
  net.all({ k: 'back', i: id }, id);
  welcomeBack(r);
}
// collegato ma muto, per esempio col telefono bloccato: guida il computer finché non si fa risentire
export function silent(id) {
  const r = racer(id);
  if (!r || r.isAI || r.out || r.finish || G.over || G.race.time < 0) return;
  r.away = true;
  net.all({ k: 'bye', i: id, w: 1 }, id);
  gone(id, r.name, true);
}

// ---------------------------------------------------------------- dalla parte di chi torna
const welcomeBack = r => my.hud.toast(`${r.name} è tornato al volante`, 'good');
export function cameBack(id) {
  const r = racer(id);
  if (!r) return;
  r.isAI = false;
  welcomeBack(r);
}
// la gara è pronta: si mettono tutti dove sono arrivati, poi si chiede l'auto
export function resume(race, a) {
  for (const m of Array.isArray(a.men) ? a.men : []) {
    const r = race.racers.find(q => q.id === m.id);
    if (!r || !fits(m)) continue;
    give(r, m);
    r.isAI = !!m.ai && r.v !== player;
  }
  for (const [k, L] of [
    ['fired', a.fired],
    ['sprung', a.sprung]
  ])
    if (Array.isArray(L)) for (const [n, v] of L) race[k].set(n, v);
  if (Number.isFinite(a.cut)) race.cutT = a.cut;
  race.state = 'race';
  G.seated = false; // finché l'arbitro non gli lascia l'auto non dice a nessuno dov'è
  net.tell({ k: 'take' });
}
export function takeSeat(m) {
  const race = G.race,
    r = race?.racers.find(q => q.v === player),
    d = m.d;
  if (!r || !fits(m.r) || !Array.isArray(d) || d.length < 12 || !d.every(Number.isFinite)) return;
  const v = r.v,
    M = race.track.main;
  v.place(d[0], d[1], d[3], d[2]);
  v.vel.set(d[4], 0, d[5]);
  v.speed = d[4] * Math.sin(d[3]) + d[5] * Math.cos(d[3]);
  v.boost = Number.isFinite(m.boost) ? Math.min(1, Math.max(0, m.boost)) : 0;
  give(r, m.r);
  G.seated = true;
  v.st.i = v.stF.i = v.stR.i = M.at(Math.round(r.s / M.ds));
  if (r.score) r.score.total = r.pts;
  // un attimo di grazia: chi gli sta addosso non lo tocca finché non si sono staccati
  r.soft = new Set(race.racers.filter(q => q !== r));
  r.ghostT = 1.6;
  wireCar(v, r);
  const ahead = race.order.find(q => !q.out);
  for (const w of my.views) {
    w.snap = true;
    if (r.out && w.r === r && ahead) w.v = ahead.v; // eliminato: guarda chi è ancora in gara
  }
  my.hud.toast(r.out ? 'Eri già fuori: guarda come finisce' : 'Sei di nuovo in gara', r.out ? 'bad' : 'good');
}

// ---- riprovare: finché il posto è suo, ogni pochi secondi
let trying = null;
const box = (t, s) => {
  $('againT').textContent = t;
  $('againS').textContent = s;
  $('again').hidden = false;
};
const shut = () => {
  trying = null;
  $('again').hidden = true;
  sound.resume();
};
// ci ripensa: lascia il posto e torna al menu
export function giveUp() {
  shut();
  net.leave();
  dropSeat();
  leaveRoom();
}
export async function comeBack(last, why) {
  const me = (trying = { until: performance.now() + WAIT });
  if (G.state !== 'menu') {
    G.paused = true;
    sound.suspend();
  }
  let missing = 0,
    busy = 0;
  while (trying === me) {
    const left = Math.ceil((me.until - performance.now()) / 1000);
    if (left <= 0) break;
    box(why, `Rientro nella stanza ${last.code}. Il tuo posto resta libero ancora ${left} s.`);
    try {
      const back = await net.join(last.code, profile(), last.key);
      if (trying !== me) return net.leave();
      await net.clock();
      shut();
      if (back) net.tell({ k: 'again' });
      else nothing();
      return;
    } catch (e) {
      if (trying !== me) return;
      // la stanza non c'è più: chi l'ha creata se n'è andato
      if (['noroom', 'version', 'full'].includes(e?.message)) missing += e.message === 'noroom' ? 1 : 9;
      if (missing > 3) break;
      // il posto è occupato da un'altra scheda aperta: dopo un po' si entra come giocatore nuovo
      if (e?.message === 'busy' && ++busy > 3) last = { ...last, key: undefined };
    }
    await new Promise(r => setTimeout(r, 1500));
  }
  if (trying !== me) return;
  shut();
  orphan(last, missing > 3 ? undefined : 'Il collegamento non è tornato.');
}
// il posto c'è ma la gara è finita: si aspetta la prossima in stanza
export function nothing() {
  my.menus.stack = ['home', 'online'];
  if (G.state === 'menu') my.menus.show('lobby');
  else quit('lobby');
}

// ---------------------------------------------------------------- la stanza senza host
let lone = null; // quello che serve per riaprirla
export function orphan(last, why = 'Chi ha creato la stanza è uscito.') {
  dropSeat();
  lone = last;
  const ask = () =>
    my.menus.ask(
      {
        title: 'La stanza si è chiusa',
        text: `${why} Riaprila con le stesse impostazioni: chi tocca Riapri ci ritrova anche gli altri.`,
        next: 'Riapri la stanza',
        other: 'Esci'
      },
      ok => (ok ? reopen() : leaveRoom())
    );
  if (G.state === 'race' && G.race) {
    G.paused = false;
    $('pause').hidden = true;
    if (!G.over) return finishRace(rowsOf(G.race.standings()), { ...last, why });
    if (!$('results').hidden) return my.menus.lone(why);
  }
  ask();
}
export const leaveRoom = () => {
  lone = null;
  if (G.state !== 'menu') quit('online');
  else my.menus.show('online');
};
// true se c'era una stanza da riaprire: lo chiede il pulsante della classifica
export function reopen() {
  if (!lone) return false;
  const o = lone;
  lone = null;
  const go = () => my.menus.reopen(o.set, heir(o.code));
  if (G.state === 'menu') go();
  else {
    quit('online');
    const wait = () => (G.state === 'menu' ? go() : setTimeout(wait, 80));
    wait();
  }
  return true;
}
export const isLone = () => !!lone;

// ---------------------------------------------------------------- la pagina si è appena aperta: c'è un posto lasciato da poco?
export function pickUp() {
  const s = lastSeat();
  if (!s || !s.code) return false;
  if (s.host) {
    // ricaricando ha chiuso la stanza a tutti: può riaprire quella dove lo aspettano
    orphan({ code: s.code, set: s.set }, 'Ricaricando la pagina hai chiuso la tua stanza.');
    return true;
  }
  const go = () => comeBack({ code: s.code, key: s.key, set: s.set }, 'Bentornato');
  if (s.same) go();
  else
    my.menus.ask(
      { title: 'Torni in gara?', text: `Eri nella stanza ${s.code}: il tuo posto è ancora libero.`, next: 'Rientra', other: 'No, grazie' },
      ok => (ok ? go() : dropSeat())
    );
  return true;
}
