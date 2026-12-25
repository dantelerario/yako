// La musica segue la gara: quale brano, da quale sezione parte, che cosa cambia mentre si corre.

import { TRACKS as SONGS } from './songs.js';
import { G, my, net, patrol, player, police, sound } from './state.js';
import { save } from './save.js';

// città per tutto quello che non è qui
const AMB = { tengu: 'monte', yuki: 'monte', tanada: 'monte', shio: 'monte', jigoku: 'fuoco', ryu: 'fuoco' },
  begun = new Map(); // l'ultima sezione di partenza di ogni brano

// un brano adatto al posto, mai lo stesso di prima; quelli scritti apposta per quell'ambiente hanno la precedenza
export function pick(track, rnd = Math.random) {
  const amb = AMB[track] || 'citta',
    fit = SONGS.map((s, i) => [s, i]).filter(([s]) => s.race?.includes(amb) && s.name !== save.set.song),
    own = fit.filter(([s]) => s.race.length === 1),
    L = own.length ? own : fit,
    [s, i] = L[Math.floor(rnd() * L.length)],
    from = s.from.filter(q => q !== begun.get(s.name)),
    q = from[Math.floor(rnd() * from.length)];
  save.set.song = s.name;
  begun.set(s.name, q);
  return [i, q];
}
// all'inizio di una gara, se è scelta la musica da corsa e la radio non è spenta
export function raceSong(track) {
  if (!save.set.fast || sound.station >= SONGS.length) return;
  my.songBack = sound.station;
  sound.next = () => pick(track);
  sound.tune(...tuned(pick(track)));
}
const tuned = ([i, from]) => [i, true, from];
export function restoreSong() {
  sound.next = null;
  if (my.songBack === null) return;
  const s = my.songBack;
  my.songBack = null;
  if (SONGS[sound.station]?.race) sound.tune(s, true);
}
// chi cambia stazione a mano se la tiene
export function keepSong() {
  my.songBack = null;
  sound.next = null;
}

// ---- che cosa sta succedendo, per la musica
const LEAD = ['derapata', 'furia', 'accelerazione', 'duello', 'cronometro', 'scuola']; // qui l'ultimo posto non vuol dire niente
let behind = 0;
export function mood(dt) {
  const M = sound.music;
  if (!M) return;
  const run = (G.state === 'race' || G.state === 'city') && !G.over && !G.replay,
    race = G.state === 'race' ? G.race : null,
    r = my.views[0]?.r,
    m = { boost: 0, last: 0, tail: 0, chase: 0 };
  M.live = run;
  if (run && !G.paused) {
    m.boost = player.boosting ? 1 : 0;
    if (race && r && !r.out && !r.finish && race.time > 0) {
      const L = race.track.len,
        left = L * race.laps - r.prog;
      // l'ultimo giro; se la pista è lunga o il giro è uno solo, gli ultimi due chilometri
      if (race.laps < 50 && race.mode !== 'cronometro' && r.lap > 0) m.last = left < Math.min(L, 2000) ? 1 : 0;
      const live = race.racers.filter(q => !q.out);
      // al via si parte in fondo: conta solo chi ci resta
      behind = race.time > 15 && live.length > 2 && !LEAD.includes(race.mode) && live.every(q => q.pos <= r.pos) ? behind + dt : 0;
      m.tail = behind > 3 ? 1 : 0;
    } else if (!race) m.chase = police.active || (patrol.on && patrol.prey?.state === 'fuga' && patrol.prey.seen) || (my.heist && net.on) ? 1 : 0;
  } else behind = 0;
  M.feel(m);
}
