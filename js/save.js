// Salvataggio: valori di partenza, lettura di quelli vecchi, scrittura.

import { cleanSkin } from './livery.js';
import { cleanName } from './net.js';
import { TRACKS as SONGS } from './songs.js';
import { G, calm, coarse, player } from './state.js';
import { TRACKS } from './tracks.js';
import { cleanSig } from './tuning.js';

export const PAINTS = [0xb50f1c, 0xe8e6df, 0x15171d, 0x0d2f86, 0xe0a010, 0x0c6b5c, 0x6a1f8a, 0x8d949c, 0xd2541a, 0xe07aa0];
export const NEONS = [0x19dfff, 0xff2d7a, 0xffb020, 0x35ff9e, 0xb35cff, 0xff3b2a, 0xf4f0ff, 0x000000];
export const COST = [3000, 7000, 15000];
export const CUPS = [
  { id: 'pioggia', name: 'Coppa Pioggia', jp: '雨杯', tracks: ['denki', 'torii', 'edo', 'kasumi'] },
  { id: 'tuono', name: 'Coppa Tuono', jp: '雷杯', tracks: ['luna', 'molo', 'lanterne', 'fabbrica', 'gp'] },
  { id: 'terra', name: 'Coppa delle Sei Terre', jp: '六境杯', tracks: ['tanada', 'shio', 'tengu', 'ryu', 'yuki', 'jigoku'] },
  { id: 'notte', name: 'Campionato completo', jp: '夜行杯', tracks: TRACKS.filter(t => !t.only).map(t => t.id) }
];
export const KEY = 'yako.v1';
// quello che ha in tasca chi gioca per la prima volta
export const blank = () => ({
  intro: 1, // 0 finché chi è nuovo non ha fatto o saltato la prima corsa
  yen: 0,
  done: 0,
  best: 0,
  paint: 0,
  neon: 0,
  up: { engine: 0, tyres: 0, cell: 0 },
  zones: [],
  car: 'kuroi',
  car2: 'mame',
  own: ['kuroi', 'mame', 'taxi'],
  name: '',
  laps: {},
  cups: {},
  pts: {},
  drag: {},
  touge: {},
  tips: {},
  mods: {},
  parts: {},
  trials: {},
  covers: [],
  duels: 0,
  busts: 0,
  fled: 0,
  caught: 0,
  shift: {},
  dents: {},
  fame: 0,
  pot: 0,
  esc: 0,
  talents: {},
  stats: {},
  trophies: [],
  covi: ['piazza'],
  feats: {},
  daruma: [],
  daily: null,
  weekly: null,
  career: { n: 0, v: [null, null, null] },
  school: {},
  skins: {},
  skinOwn: [],
  set: {
    line: 'auto',
    music: 0.7,
    fx: 0.8,
    q: 'auto',
    lens: true,
    shake: !calm,
    station: 0,
    songs: SONGS.length,
    song: '',
    viewRace: 4,
    viewCity: 0,
    top: 'gira',
    fast: true,
    traps: true,
    diff: 'media',
    track: 'denki',
    mode: 'gara',
    num: 6,
    steer: '',
    gas: true,
    aid: 0.8,
    fines: true,
    body: true,
    sky: 'auto',
    sens: 1,
    tSize: 1,
    lefty: false,
    vibra: true,
    full: true,
    tall: false
  }
});
export const save = blank();
if (coarse) save.set.diff = 'facile';
export const merge = d => {
  if (!d || typeof d !== 'object') return;
  for (const k of ['yen', 'done', 'best', 'paint', 'neon', 'duels', 'busts', 'fled', 'caught', 'fame', 'pot', 'esc', 'intro'])
    if (Number.isFinite(d[k])) save[k] = d[k];
  for (const k of ['car', 'car2', 'name']) if (typeof d[k] === 'string') save[k] = d[k];
  for (const k of [
    'up',
    'set',
    'laps',
    'cups',
    'pts',
    'drag',
    'touge',
    'tips',
    'mods',
    'parts',
    'trials',
    'shift',
    'dents',
    'talents',
    'stats',
    'feats',
    'school',
    'skins',
    'career'
  ])
    if (d[k] && typeof d[k] === 'object') Object.assign(save[k], d[k]);
  if (d.set && d.set.aid === undefined && [0, 0.3].includes(d.set.help)) save.set.aid = d.set.help;
  delete save.set.help;
  // la radio spenta è la stazione dopo l'ultima: se i brani sono aumentati, chi la teneva spenta la ritrova spenta
  if (d.set && save.set.station >= (d.set.songs || 5)) save.set.station = SONGS.length;
  save.set.songs = SONGS.length;
  if (Array.isArray(d.zones)) save.zones = d.zones;
  for (const k of ['trophies', 'daruma', 'skinOwn', 'covi']) if (Array.isArray(d[k])) save[k] = [...new Set(d[k])];
  for (const k of ['daily', 'weekly']) if (d[k]?.key) save[k] = d[k];
  for (const k in save.skins) if (!(save.skins[k] = cleanSkin(save.skins[k]))) delete save.skins[k];
  if (!d.stats)
    for (const [a, b] of [
      ['done', 'consegne'],
      ['fled', 'fughe'],
      ['caught', 'prese'],
      ['duels', 'duelli'],
      ['busts', 'arresti']
    ])
      if (save[a]) save.stats[b] = save[a];
  /* chi giocava prima non riparte da zero */ if (Array.isArray(d.covers)) save.covers = d.covers;
  if (Array.isArray(d.own)) save.own = [...new Set([...save.own, ...d.own])];
};
try {
  const d = JSON.parse(localStorage.getItem(KEY));
  if (d) merge(d);
  else save.intro = 0;
} catch {
  /* nessun salvataggio disponibile */
}
// fermo: si sta mettendo al suo posto un salvataggio preso da un file, e la pagina sta per ricaricarsi
export const still = { on: false };
export const store = () => {
  if (still.on) return;
  if (G.state === 'city' && player.kind === save.car && player.dmg) save.dents[save.car] = player.dmg.map(v => Math.round(v * 100) / 100);
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch {
    /* spazio non disponibile */
  }
};
export const GHOST = 'yako.ghost.';
export const ghostKey = t => `${GHOST}${t.d.id}${t.rev ? '~' : ''}`;
export const sigOf = id => cleanSig(save.mods[id]);
export const skinOf = id => save.skins[id] || null;
export const profile = () => ({
  name: cleanName(save.name),
  veh: save.car,
  paint: PAINTS[save.paint] ?? PAINTS[0],
  neon: NEONS[save.neon] ?? NEONS[0],
  sig: sigOf(save.car),
  skin: skinOf(save.car)
});
