// Il salvataggio in un file: si scarica, si riporta indietro, su questo o su un altro dispositivo.
// Quello che si legge da un file può essere rotto o scritto a mano: ogni campo si controlla, e quello che non torna resta com'è di partenza.

import { DISTRICTS, VER, clamp } from './config.js';
import { NIGHTS } from './diary.js';
import { LEVELS, RANK } from './driver.js';
import { STATS, TALENTS, TROPHIES, dayKey, levelOf, points, spent } from './fame.js';
import { yen } from './hud.js';
import { tidy } from './keys.js';
import { FINISH, PATTERN, cleanSkin } from './livery.js';
import { cleanName } from './net.js';
import { spots } from './roam.js';
import { CUPS, GHOST, KEY, NEONS, PAINTS, blank, save, still, store } from './save.js';
import { LESSONS } from './school.js';
import { TRACKS as SONGS } from './songs.js';
import { $, coarse, my } from './state.js';
import { DARUMA, DENS, FEATS } from './street.js';
import { TRACKS } from './tracks.js';
import { COVERS, KEYS, cleanSig } from './tuning.js';
import { VEHICLES } from './vehicles.js';

// ---- regole: ognuna ritorna il valore buono, oppure undefined
const obj = v => !!v && typeof v === 'object' && !Array.isArray(v),
  num = (lo, hi) => v => (Number.isFinite(v) ? clamp(v, lo, hi) : undefined),
  int = (lo, hi) => v => (Number.isFinite(v) ? Math.round(clamp(v, lo, hi)) : undefined),
  flag = v => (typeof v === 'boolean' ? v : undefined),
  one = L => v => (L.includes(v) ? v : undefined),
  text = (re, max) => v => (typeof v === 'string' && v.length <= max && re.test(v) ? v : undefined),
  // elenco di cose che esistono, ognuna una volta
  some = L => v => (Array.isArray(v) ? [...new Set(v.filter(q => L.includes(q)))] : undefined),
  // coppie: chiave che esiste, valore secondo la sua regola
  dict = (ok, f) => v => {
    if (!obj(v)) return undefined;
    const o = {};
    for (const [k, q] of Object.entries(v).slice(0, 400)) {
      const x = ok(k) ? f(q) : undefined;
      if (x !== undefined) o[k] = x;
    }
    return o;
  },
  // campi fissi: quelli che mancano o non tornano prendono il valore di partenza
  shape = (S, base) => v => {
    const o = { ...base };
    if (obj(v))
      for (const k in S) {
        const x = Object.hasOwn(v, k) ? S[k](v[k]) : undefined;
        if (x !== undefined) o[k] = x;
      }
    return o;
  },
  whole = (S, need) => v => {
    const o = shape(S, {})(v);
    return need.every(k => o[k] !== undefined) ? o : undefined;
  },
  row = (n, f) => v => (Array.isArray(v) && v.length === n && v.every(q => f(q) !== undefined) ? v.map(f) : undefined);
const ids = L => L.map(q => q.id),
  within = L => k => L.includes(k),
  CARS = ids(VEHICLES),
  ROADS = ids(TRACKS),
  track = k => ROADS.includes(k.replace(/~$/, '')),
  MODES = ['gara', 'campionato', 'inseguimento', 'derapata', 'accelerazione', 'streetx', 'duello', 'furia', 'cronometro'],
  BIG = 1e9,
  date = text(/^\d{4}-\d\d-\d\d$/, 10),
  zero = blank();
const RULES = {
  intro: int(0, 1),
  yen: int(0, BIG),
  done: int(0, 1e7),
  best: num(0, 1e7),
  paint: int(0, PAINTS.length - 1),
  neon: int(0, NEONS.length - 1),
  up: shape({ engine: int(0, 3), tyres: int(0, 3), cell: int(0, 3) }, zero.up),
  zones: some(Object.keys(DISTRICTS)),
  own: some(CARS),
  car: one(CARS),
  car2: one(CARS),
  name: v => (typeof v === 'string' && v.trim() ? cleanName(v) : undefined),
  laps: dict(track, whole({ t: num(3, 3600), veh: one(CARS) }, ['t', 'veh'])),
  cups: dict(within(ids(CUPS)), int(1, 8)),
  pts: dict(track, num(0, 1e7)),
  drag: dict(track, num(3, 600)),
  touge: dict(track, one(Object.values(RANK))),
  tips: dict(k => /^[a-z]\w{0,11}$/i.test(k), int(0, 99)),
  mods: dict(within(CARS), v => (cleanSig(v) === v ? v : undefined)),
  parts: dict(within(CARS), v => {
    if (typeof v !== 'string') return undefined;
    const L = v.split(' ').filter(q => KEYS.includes(q.slice(0, -1)) && /[1-3]$/.test(q));
    return L.map(q => ' ' + q).join('');
  }),
  trials: dict(within(ids(spots)), num(1, 3600)),
  covers: some(ids(COVERS)),
  duels: int(0, 1e6),
  busts: int(0, 1e6),
  fled: int(0, 1e6),
  caught: int(0, 1e6),
  shift: dict(within(['taxi', 'pattuglia']), num(0, 1e7)),
  dents: dict(within(CARS), row(4, num(0, 1))),
  fame: num(0, BIG),
  pot: num(0, BIG),
  esc: num(0, 99),
  talents: dict(within(Object.keys(TALENTS)), int(0, 3)),
  stats: dict(within(Object.keys(STATS)), num(0, BIG)),
  trophies: some(ids(TROPHIES)),
  covi: some(ids(DENS)),
  feats: dict(within(ids(FEATS)), num(0, 1e6)),
  daruma: some(DARUMA.map(d => d.n)),
  daily: whole({ key: date, v: row(3, num(0, 1e7)), got: row(3, flag), all: flag, race: int(0, 8), streak: int(0, 4000) }, [
    'key',
    'v',
    'got',
    'all'
  ]),
  weekly: whole({ key: date, v: num(0, 1e7), done: flag }, ['key', 'v', 'done']),
  career: whole({ n: int(0, NIGHTS.length), v: row(3, v => (v === null || v === true ? v : num(0, 1e7)(v))) }, ['n', 'v']),
  school: dict(within(ids(LESSONS)), int(1, 3)),
  skins: dict(within(CARS), v => cleanSkin(v) || undefined),
  skinOwn: some([...PATTERN.map((_, i) => 'p' + i), ...FINISH.map((_, i) => 'f' + i)]),
  set: shape(
    {
      line: one(['auto', 'si', 'frena', 'no']),
      music: num(0, 1),
      fx: num(0, 1),
      q: one(['auto', 'phone', 'low', 'medium', 'high']),
      lens: flag,
      shake: flag,
      station: int(0, SONGS.length),
      song: one(SONGS.map(s => s.name)),
      viewRace: int(0, 4),
      viewRace2: int(0, 4),
      viewCity: int(0, 4),
      top: one(['gira', 'fissa']),
      fast: flag,
      traps: flag,
      diff: one(LEVELS),
      track: one(ROADS),
      mode: one(MODES),
      num: int(2, 8),
      steer: one(['', 'leva', 'frecce', 'tilt']),
      gas: flag,
      aid: one([0, 0.3, 0.5, 0.8]),
      fines: flag,
      body: flag,
      sky: one(['auto', 'pioggia', 'pioggerella', 'temporale', 'nebbia', 'allagata']),
      sens: num(0.5, 2),
      tSize: num(0.75, 1.3),
      lefty: flag,
      vibra: flag,
      full: flag,
      tall: flag,
      keys: v => tidy(v, 'k'),
      padKeys: v => tidy(v, 'p'),
      names: dict(k => /^[A-Z]\w{1,23}$/.test(k), text(/^.$/u, 2))
    },
    zero.set
  )
};
// un salvataggio pulito, qualunque cosa arrivi
export function clean(d) {
  const o = shape(RULES, blank())(d);
  // la radio spenta è la stazione dopo l'ultima, e i brani possono essere aumentati da quando il file è stato scritto
  const n = Number.isInteger(d?.set?.songs) ? d.set.songs : 5;
  if (Number.isFinite(d?.set?.station) && d.set.station >= n) o.set.station = SONGS.length;
  // le cose che devono andare d'accordo fra loro
  o.own = [...new Set([...zero.own, ...o.own])];
  for (const k of ['car', 'car2']) if (!o.own.includes(o[k])) o[k] = zero[k];
  o.covi = [...new Set([...zero.covi, ...o.covi])];
  for (const k in o.talents) o.talents[k] = Math.min(o.talents[k], TALENTS[k][3].length);
  if (spent(o.talents) > points({ ...o, talents: {} })) o.talents = {};
  if (o.career.n >= NIGHTS.length) o.career.v = [null, null, null];
  return o;
}
const cleanGhost = whole(
  {
    t: num(3, 3600),
    veh: one(CARS),
    d: v => (Array.isArray(v) && v.length >= 80 && v.length <= 36000 && v.length % 4 === 0 && v.every(Number.isFinite) ? v : undefined)
  },
  ['t', 'veh', 'd']
);

// ---- scrivere
const ghosts = () => {
  const o = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k?.startsWith(GHOST))
      try {
        o[k.slice(GHOST.length)] = JSON.parse(localStorage.getItem(k));
      } catch {
        /* un fantasma illeggibile non vale la pena di portarselo dietro */
      }
  }
  return o;
};
export const pack = () =>
  JSON.stringify({ app: 'yako', v: 1, ver: VER, at: new Date().toISOString(), dev: coarse ? 'phone' : 'pc', save, ghosts: ghosts() });
export async function exportSave() {
  store();
  keep();
  const name = `yako-salvataggio-${dayKey()}.json`,
    file = new File([pack()], name, { type: 'application/json' });
  // sul telefono si apre il foglio di condivisione: File, Drive, un messaggio a se stessi
  if (coarse && navigator.canShare?.({ files: [file] }))
    try {
      await navigator.share({ files: [file], title: 'Salvataggio di Yakō' });
      return 'Fatto: conserva il file dove lo ritrovi.';
    } catch (e) {
      if (e?.name === 'AbortError') return '';
    }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 20000);
  return `Scaricato: ${name}`;
}

// ---- leggere. Ritorna { save, ghosts, at, dev } oppure un errore da mostrare
export function unpack(t) {
  let d;
  try {
    d = JSON.parse(t);
  } catch {
    return { err: 'Questo file non si legge: forse è rovinato.' };
  }
  if (!obj(d) || d.app !== 'yako' || !obj(d.save)) return { err: 'Questo non è un salvataggio di Yakō.' };
  if (!(d.v <= 1)) return { err: 'Il file viene da una versione più nuova: aggiorna il gioco e riprova.' };
  return { save: clean(d.save), ghosts: dict(track, cleanGhost)(d.ghosts) || {}, at: Date.parse(d.at) || 0, dev: d.dev === 'phone' ? 'phone' : 'pc' };
}
const sum = s =>
  `livello ${levelOf(s.fame).l}, ${yen(s.yen)}, ${s.own.length} mezzi, ` +
  (s.career.n ? `${s.career.n} ${s.career.n === 1 ? 'notte' : 'notti'} di carriera` : 'carriera da cominciare');
// Comandi e grafica dipendono dal dispositivo: da un telefono a un PC, o viceversa, restano quelli di qui
const LOCAL = ['q', 'steer', 'gas', 'sens', 'tSize', 'lefty', 'vibra', 'full', 'viewRace', 'viewCity', 'viewRace2'];
function put(d) {
  if (d.dev !== (coarse ? 'phone' : 'pc')) for (const k of LOCAL) if (save.set[k] !== undefined) d.save.set[k] = save.set[k];
  still.on = true;
  try {
    for (const k of Object.keys(ghosts())) localStorage.removeItem(GHOST + k);
    localStorage.setItem(KEY, JSON.stringify(d.save));
    for (const [k, g] of Object.entries(d.ghosts)) localStorage.setItem(GHOST + k, JSON.stringify(g));
  } catch {
    /* spazio finito: il salvataggio c'è, qualche fantasma no */
  }
  location.reload();
}
export async function importSave(file, tell) {
  if (!file) return;
  if (file.size > 12e6) return tell('Il file è troppo grande per essere un salvataggio.');
  const d = unpack(await file.text());
  if (d.err) return tell(d.err);
  tell('');
  const when = d.at ? ` del ${new Date(d.at).toLocaleDateString('it-IT')}` : '';
  my.menus.ask(
    {
      title: 'Metto questo salvataggio?',
      text: `Nel file${when}: ${sum(d.save)}. Prende il posto di quello che hai qui: ${sum(save)}.`,
      next: 'Sì, sostituisci',
      other: 'No, lascia com’è'
    },
    ok => {
      if (ok) put(d);
      else tell('Non è cambiato niente.');
    }
  );
}

// ---- chiedere al browser di non buttare via i salvataggi quando lo spazio finisce
let asked = false;
export async function keep() {
  const S = navigator.storage;
  if (asked || !S?.persist) return;
  asked = true;
  try {
    if (!(await S.persisted())) await S.persist();
  } catch {
    /* non permesso in questa cornice */
  }
}
export async function safety() {
  let ok = false;
  try {
    ok = !!(await navigator.storage?.persisted?.());
  } catch {
    /* non si può sapere */
  }
  return ok
    ? 'Il browser si è impegnato a non cancellarli.'
    : 'Il browser può cancellarli se lo spazio finisce o se svuoti i dati dei siti: ogni tanto esporta una copia.';
}
export function wireBackup() {
  const tell = t => ($('bkMsg').textContent = t);
  $('bkOut').onclick = async () => {
    tell(await exportSave());
    $('bkSafe').textContent = await safety();
  };
  $('bkIn').onclick = () => $('bkFile').click();
  $('bkFile').onchange = e => {
    const f = e.target.files[0];
    e.target.value = '';
    importSave(f, tell).catch(() => tell('Questo file non si legge: forse è rovinato.'));
  };
}
export async function showBackup() {
  $('bkMsg').textContent = '';
  $('bkSafe').textContent = await safety();
}
