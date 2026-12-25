// Fine gara: manche, premi, carriera, sfide via link, gara successiva.

import { keep } from './backup.js';
import { RANK } from './driver.js';
import { link as dareLink } from './dare.js';
import { quit, toLobby } from './flow.js';
import { startRace } from './grid.js';
import { yen } from './hud.js';
import { cleanName } from './net.js';
import { POINTS, clock, rivals } from './race.js';
import { furyMedal } from './ram.js';
import { ghostKey, save, store } from './save.js';
import { G, my, net, player, replay, sound } from './state.js';
import { startCity } from './town.js';
import { TRACKS, getTrack } from './tracks.js';
import { vehicle } from './vehicles.js';

export const rowsOf = o =>
  o.map((r, i) => ({
    id: r.id,
    name: r.name,
    veh: r.veh,
    pos: i + 1,
    t: r.finish || r.est || 0,
    est: !r.finish,
    best: r.best || 0,
    out: r.out || 0,
    ai: r.isAI,
    pts: r.pts || 0,
    vmax: r.vmax || 0,
    margin: r.margin
  }));
export function onEnd(order) {
  if (G.race.pair) return endLeg();
  const rows = rowsOf(order);
  if (net.role === 'host') net.tell({ k: 'end', rows });
  finishRace(rows);
}
// duello: due manche a parti invertite, conta la somma dei distacchi
function endLeg() {
  if (G.over) return;
  G.over = true;
  const race = G.race,
    me = race.racers.find(r => r.id === 'me'),
    B = race.racers.find(r => r.id !== 'me'),
    c = G.cfg,
    m = Math.round(me.margin),
    ko = !!race.ko,
    name = B.name,
    T = race.track;
  let how = `${m >= 0 ? 'Hai guadagnato' : 'Hai perso'} ${Math.abs(m)} metri.`;
  if (!c.leg && !ko) {
    G.leg = { m };
    return my.menus.duel({
      title: 'Prima manche',
      text: `${how} Ora parti tu davanti: tieni il vantaggio, o rimonta staccando ${name}.`,
      next: 'Seconda manche',
      track: T
    });
  }
  const tot = m + (G.leg?.m || 0),
    win = ko ? m > 0 : tot > 0;
  if (ko) how = m > 0 ? `${name} non si vede più negli specchietti.` : `${name} è sparito dietro i tornanti.`;
  else how += ` In totale ${tot >= 0 ? '+' : '−'}${Math.abs(tot)} metri.`;
  const lv = RANK[c.diff || 'media'],
    first = win && (save.touge[c.track] || 0) < lv,
    prize = win ? Math.round((1300 * { 1: 0.7, 2: 1, 2.5: 1.25, 3: 1.5 }[lv] * (0.8 + T.d.stars * 0.25) * (first ? 2 : 1)) / 10) * 10 : 150;
  if (first) save.touge[c.track] = lv;
  save.yen += prize;
  my.hud.money(save.yen);
  my.diary.note('gare');
  if (win) my.diary.note('vinte');
  my.diary.fame(win ? 260 * lv : 60, true);
  if (c.career !== undefined) {
    G.won = my.diary.raced(c.career, win ? 1 : 2, null) || my.diary.did(c.career);
  }
  store();
  G.leg = null;
  sound.ui(win ? 'done' : 'late');
  my.menus.duel({
    title: win ? 'Il passo è tuo' : 'Duello perso',
    text: `${how} Premio ${yen(prize)}${first ? ', doppio per la prima vittoria a questo livello' : ''}.`,
    next: G.won && c.career !== undefined ? 'Torna alla carriera' : win ? 'Un altro duello' : 'Rivincita',
    track: T,
    replay: replay.ok && my.views.length < 2
  });
}
// last: la stanza ha perso l'host. Chi non era ancora arrivato vede la classifica di quel momento, senza premio
export function finishRace(rows, last) {
  if (G.over) return;
  G.over = true;
  const c = G.cfg,
    T = getTrack(c.track, c.rev),
    id = last ? last.me : net.on ? net.me : 'me',
    me = rows.find(r => r.id === id),
    cut = !!last && (!me || me.est),
    pos = me?.pos || rows.length,
    f = { facile: 0.7, media: 1, dura: 1.22, difficile: 1.45 }[c.diff || 'media'] * (0.7 + T.d.stars * 0.3) * (T.land ? 1.6 : 1);
  const solo = rows.length < 2 || cut,
    prize = solo
      ? 0
      : c.mode === 'furia'
        ? Math.round((({ oro: 1700, argento: 1000, bronzo: 550 }[furyMedal(me?.pts || 0, c.diff)] || 120) * f) / 10) * 10 + (me?.pts || 0) * 40
        : Math.round((([1500, 950, 650, 400, 250, 150, 100, 80][pos - 1] || 80) * f) / 10) * 10;
  save.yen += prize;
  my.hud.money(save.yen);
  const kos = G.race?.racers.find(r => r.v === player)?.kos || 0,
    medal = c.mode === 'furia' ? furyMedal(me?.pts || 0, c.diff) : null,
    extra = cut ? {} : tally(c, T, me, pos, rows, f, kos, medal);
  if (me && c.mode === 'derapata') {
    const k = c.track + (c.rev ? '~' : '');
    if (me.pts > (save.pts[k] || 0)) {
      save.pts[k] = me.pts;
      my.hud.toast('Record di derapata', 'good');
    }
  }
  if (me && c.mode === 'accelerazione' && me.t && !me.est && (!save.drag[c.track] || me.t < save.drag[c.track])) {
    save.drag[c.track] = me.t;
    my.hud.toast('Record', 'good');
  }
  if (G.champ) {
    for (const r of rows) G.champ.pts.set(r.id, (G.champ.pts.get(r.id) || 0) + (POINTS[r.pos - 1] || 0));
  }
  store();
  keep(); // c'è qualcosa da perdere: si chiede al browser di non buttarlo via
  my.menus.results(rows, {
    ...extra,
    prize: prize + (extra.more || 0),
    replay: !net.on && my.views.length < 2 && replay.ok,
    pos,
    track: T,
    champ: G.champ,
    online: net.role,
    me: id,
    lone: last?.why,
    cut,
    mode: c.mode
  });
}
// il giro migliore di una pista, pronto da mandare
export function lapLink(track, rev) {
  let g = null;
  try {
    g = JSON.parse(localStorage.getItem(ghostKey(getTrack(track, rev))));
  } catch {
    /* niente record */
  }
  return g && Array.isArray(g.d) && g.d.length > 80
    ? { t: g.t, url: dareLink({ track, rev, name: cleanName(save.name || 'Un amico'), t: g.t, veh: g.veh, d: g.d }) }
    : null;
}
export function openDare(g) {
  if (!TRACKS.some(t => t.id === g.track && !t.only)) return false;
  my.dare = { ...g, name: cleanName(g.name) };
  const T = getTrack(my.dare.track, my.dare.rev);
  my.menus.duel({
    title: `${my.dare.name} ti sfida`,
    text: `${T.d.name}${T.rev ? ' al contrario' : ''}: un giro in ${clock(my.dare.t)} con ${vehicle(my.dare.veh).name}. Corri contro il suo fantasma.`,
    next: 'Accetto',
    other: 'Non ora'
  });
  return true;
}
// conti di fine gara: fama, statistiche, carriera, sfida del giorno
function tally(c, T, me, pos, rows, f, kos, medal) {
  if (!me) return {};
  const solo = rows.length < 2;
  let more = 0,
    note = '';
  if (net.on) my.diary.note('online');
  if (solo) return {};
  my.diary.note('gare');
  const win = c.mode === 'furia' ? medal === 'oro' : pos === 1;
  if (win) my.diary.note('vinte');
  if (c.mode === 'furia' ? medal : pos <= 3) my.diary.note('podi');
  let v = c.mode === 'furia' ? { oro: 300, argento: 190, bronzo: 110 }[medal] || 30 : [280, 200, 150, 110, 80, 60, 50, 40][pos - 1] || 40;
  v = Math.round(v * f + kos * 25);
  if (c.career !== undefined) {
    G.won = my.diary.raced(c.career, pos, medal) || my.diary.did(c.career);
    const t = my.diary.night?.T[c.career];
    note = G.won ? 'Incarico fatto.' : t ? `Per la carriera: ${t.text[0].toLowerCase()}${t.text.slice(1)}.` : '';
  }
  if (c.today) {
    const { D } = my.diary.today();
    if (!D.race) {
      more = 1500;
      save.yen += more;
      my.hud.money(save.yen);
      note = 'Gara del giorno: 1.500 yen in più.';
    }
    if (!D.race || pos < D.race) D.race = pos;
  }
  return { fame: my.diary.fame(v, true), more, note, next: G.won ? 'Torna alla carriera' : undefined };
}
export const aside = () => {
  const c = G.cfg;
  return !!c && (c.career !== undefined || !!c.today || !!c.lesson);
};
export function nextRace() {
  if (G.state === 'race' && !net.on && !G.champ && G.won && aside()) {
    G.won = false;
    return quit('carriera');
  }
  if (my.dare && G.state === 'menu') {
    const g = my.dare;
    my.dare = null;
    return my.menus.start(() => startRace({ mode: 'cronometro', track: g.track, rev: g.rev, laps: 0, num: 1, diff: 'media', dare: g }));
  }
  const c = G.champ;
  if (G.state === 'city' && !net.on) return startCity(G.job);
  if (net.on) {
    if (net.role === 'host') {
      net.live = null;
      net.tell({ k: 'lobby2' });
      net.lobby();
    }
    toLobby();
    return;
  }
  if (!c) return startRace({ ...G.cfg, seed: G.cfg.today ? G.cfg.seed : 0, grid: null, leg: G.leg ? 1 : 0 });
  c.i++;
  if (c.i < c.cup.tracks.length) return startRace({ ...G.cfg, track: c.cup.tracks[c.i], laps: 0, seed: 0, grid: null });
  quit('race');
}
export function startCup(cup, c) {
  G.champ = { cup, i: 0, pts: new Map(), rivals: rivals(c.num - (c.split ? 2 : 1), [], Math.random, c.diff) };
  startRace({ ...c, mode: 'campionato', track: cup.tracks[0], laps: 0 });
}
