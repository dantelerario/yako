// Il diario di chi guida: fama, livelli, statistiche, trofei, sfide del giorno e della settimana, carriera in dodici notti.

import { levelOf, rankOf, gift, TROPHIES, STATS, isMax, dayKey, dayState, dayNote, hash } from './fame.js';
import { rng } from './config.js';

const it = n => Math.round(n).toLocaleString('it-IT', { useGrouping: 'always' });

// ---------------------------------------------------------------- carriera. Ogni notte ha un rivale, tre incarichi e un premio
const G = (cfg, need, text) => ({ t: 'gara', cfg, need, text }),
  C = (k, n, text) => ({ t: 'conta', k, n, text });
export const NIGHTS = [
  {
    name: 'Motore freddo',
    jp: '始',
    who: 'Jiro',
    veh: 'taxi',
    paint: 0xe2b81c,
    line: 'Ventidue anni di taxi e non ho mai visto l’asfalto asciutto. Fammi vedere come frenano i nuovi.',
    bye: 'Freni tardi. Mi piace.',
    T: [
      G({ mode: 'gara', track: 'denki', diff: 'facile', num: 5 }, 3, 'Arriva fra i primi tre all’Anello elettrico'),
      C('near', 5, 'Sfiora 5 auto in città'),
      C('notte', 400, 'Metti al sicuro 400 di fama in un covo')
    ]
  },
  {
    name: 'Profumo di fritto',
    jp: '油',
    who: 'Hana',
    veh: 'yatai',
    paint: 0xd01a2a,
    line: 'Il mio banchetto fa i cento prima della tua macchina. E nel frattempo cuoce.',
    bye: 'Va bene, il prossimo tamagoyaki lo offro io.',
    T: [
      G({ mode: 'gara', track: 'edo', diff: 'facile', num: 5 }, 2, 'Arriva fra i primi due a Notte a Edo'),
      C('consegne', 2, 'Porta a termine 2 consegne'),
      G({ mode: 'duello', track: 'tanada', diff: 'facile' }, 1, 'Batti Hana sulle Mille risaie')
    ]
  },
  {
    name: 'Quattro corsie',
    jp: '直',
    who: 'Goro',
    veh: 'raijin',
    paint: 0x1f3a9a,
    line: 'Le curve sono per chi ha paura del rettilineo.',
    bye: 'Il rettilineo era storto. Non dirlo in giro.',
    T: [
      G({ mode: 'accelerazione', track: 'dviale', diff: 'facile', num: 4 }, 2, 'Fra i primi due sul Viale Zero'),
      C('vmax', 190, 'Tocca i 190 km/h'),
      C('daruma', 3, 'Trova 3 daruma')
    ]
  },
  {
    name: 'Nebbia sul passo',
    jp: '霧',
    who: 'Akane',
    veh: 'kaze',
    paint: 0xe8e6df,
    line: 'Di notte il passo è mio. Di giorno anche, ma non è mai giorno.',
    bye: 'Hai lasciato i segni sulla mia curva preferita. Tienila.',
    T: [
      G({ mode: 'derapata', track: 'xgiostra', diff: 'facile', num: 4 }, 1, 'Vinci la derapata dietro le giostre'),
      C('stelle', 4, 'Prendi 4 stelle nelle imprese'),
      G({ mode: 'duello', track: 'tengu', diff: 'facile' }, 1, 'Batti Akane sul Passo Tengu')
    ]
  },
  {
    name: 'Alta marea',
    jp: '潮',
    who: 'Sora',
    veh: 'kappa',
    paint: 0x35c06a,
    line: 'I ponti sono bagnati da sotto e da sopra. Io ci sono nata, tu?',
    bye: 'La marea si ritira. Io pure, per stanotte.',
    T: [
      G({ mode: 'gara', track: 'molo', diff: 'media', num: 6 }, 2, 'Fra i primi due al Molo 9'),
      C('corse', 4, 'Porta 4 clienti in taxi'),
      G({ mode: 'duello', track: 'shio', diff: 'media' }, 1, 'Batti Sora a Capo Marea')
    ]
  },
  {
    name: 'Luna park chiuso',
    jp: '遊',
    who: 'Mika',
    veh: 'mame',
    paint: 0xffa0c8,
    line: 'Piccola? La mia macchina è concentrata.',
    bye: 'Un altro giro! Un altro! No? Va bene.',
    gift: 'p6',
    T: [
      G({ mode: 'gara', track: 'luna', diff: 'media', num: 6 }, 1, 'Vinci al Luna park'),
      G({ mode: 'inseguimento', track: 'lanterne', diff: 'media', num: 6 }, 2, 'Resta fra gli ultimi due in gara alle Mille lanterne'),
      C('catena', 2500, 'Fai una catena da 2.500')
    ]
  },
  {
    name: 'Rottami',
    jp: '壊',
    who: 'Signora Kato',
    veh: 'bus',
    paint: 0x1f6a4a,
    line: 'Il mio autobus è in orario da trent’anni. Chi sta davanti si sposta, o viene spostato.',
    bye: 'Prossima fermata: officina.',
    T: [
      G({ mode: 'furia', track: 'fabbrica', diff: 'facile', num: 6 }, 'argento', 'Medaglia d’argento nella Furia a Ferro e fuoco'),
      C('ko', 8, 'Butta fuori 8 rivali'),
      C('fughe', 1, 'Semina la polizia')
    ]
  },
  {
    name: 'Filo del drago',
    jp: '竜',
    who: 'Nadia',
    veh: 'kuroi',
    paint: 0x0d2f86,
    line: 'La gola è larga sei metri. La mia macchina due. Fai tu il conto.',
    bye: 'Conto sbagliato. Mio, stavolta.',
    T: [
      G({ mode: 'gara', track: 'ryu', diff: 'media', num: 6 }, 2, 'Fra i primi due alla Gola del drago'),
      C('volo', 30, 'Salta 30 metri'),
      G({ mode: 'duello', track: 'ryu', diff: 'media' }, 1, 'Batti Nadia sull’orlo della gola')
    ]
  },
  {
    name: 'Turno di guardia',
    jp: '番',
    who: 'Tetsuo K.',
    veh: 'tofu',
    paint: 0xf0f0ea,
    line: 'Consegno tofu dalle quattro del mattino. Tu dormi, io mi alleno.',
    bye: 'Devo andare. Il tofu non aspetta.',
    T: [
      C('prese', 3, 'Fai 3 arresti in pattuglia'),
      G({ mode: 'gara', track: 'gp', diff: 'media', num: 8 }, 1, 'Vinci il Gran premio Yakō'),
      C('notte', 6000, 'Metti al sicuro 6.000 di fama in un colpo')
    ]
  },
  {
    name: 'Neve nera',
    jp: '雪',
    who: 'Ispettore Oba',
    veh: 'kage',
    paint: 0x15171d,
    line: 'Fuori servizio corro anch’io. Ma la targa me la segno lo stesso.',
    bye: 'Non ti ho visto. E tu non hai visto me.',
    T: [
      G({ mode: 'gara', track: 'yuki', diff: 'media', num: 6 }, 1, 'Vinci nella Bufera'),
      C('fughe', 2, 'Semina la polizia 2 volte'),
      G({ mode: 'duello', track: 'yuki', diff: 'media' }, 1, 'Batti l’ispettore Oba sulla neve')
    ]
  },
  {
    name: 'Bocca del vulcano',
    jp: '獄',
    who: 'Ryo',
    veh: 'oni',
    paint: 0xd2541a,
    line: 'Qui l’asfalto si scioglie. Meglio: aderisce.',
    bye: 'Bruciato. Io, dico.',
    T: [
      G({ mode: 'derapata', track: 'jigoku', diff: 'media', num: 5 }, 1, 'Vinci la derapata in Valle Inferno'),
      G({ mode: 'furia', track: 'lanterne', diff: 'media', num: 6 }, 'argento', 'Medaglia d’argento nella Furia alle Mille lanterne'),
      G({ mode: 'duello', track: 'jigoku', diff: 'media' }, 1, 'Batti Ryo sul bordo del cratere')
    ]
  },
  {
    name: 'Yakō',
    jp: '夜',
    who: 'Yakō',
    veh: 'zero',
    paint: 0x07080c,
    line: 'Nessuno sa chi la guidi. I fari non lasciano riflessi sull’acqua. Ti ha aspettato per undici notti.',
    bye: 'La radio torna per un attimo al 1987. Poi solo pioggia. La strada adesso è tua.',
    gift: 'f5',
    T: [
      G({ mode: 'streetx', track: 'lanterne', diff: 'difficile', num: 4 }, 1, 'Vinci lo Street X alle Mille lanterne'),
      C('notte', 15000, 'Metti al sicuro 15.000 di fama in un colpo'),
      G({ mode: 'gara', track: 'anello', diff: 'difficile', num: 8 }, 1, 'Batti Yakō sul Grande anello')
    ]
  }
];
export const nightPay = n => ({ yen: 1500 + 900 * n, fame: 350 + 260 * n });

// ---------------------------------------------------------------- settimana
export const weekKey = (d = new Date()) => {
  const q = new Date(d);
  q.setHours(12);
  q.setDate(q.getDate() - ((q.getDay() + 6) % 7));
  return dayKey(q);
};
const WEEK = [
  ['km', 90, n => `Percorri ${n} km`],
  ['vinte', 8, n => `Vinci ${n} gare`],
  ['ko', 25, n => `Butta fuori ${n} rivali`],
  ['drift', 4000, n => `Derapa per ${it(n)} metri`],
  ['near', 150, n => `Sfiora ${n} auto`],
  ['corse', 18, n => `Porta ${n} clienti in taxi`],
  ['prese', 9, n => `Fai ${n} arresti in pattuglia`],
  ['consegne', 10, n => `Fai ${n} consegne`],
  ['fughe', 6, n => `Semina la polizia ${n} volte`],
  ['duelli', 7, n => `Vinci ${n} duelli in strada`]
];
export function weekPlan(key) {
  const R = rng(hash('settimana' + key)),
    p = WEEK[Math.floor(R() * WEEK.length)];
  return { k: p[0], n: p[1], text: p[2](p[1]) };
}

// ---------------------------------------------------------------- il registro
export class Diary {
  // K: { save, store, hud, sound, earn, count() -> { daruma, stelle, mezzi } }
  constructor(K) {
    this.K = K;
    this.cb = {};
    this.lv = levelOf(K.save.fame).l;
  }
  get level() {
    return levelOf(this.K.save.fame);
  }
  rank() {
    return rankOf(this.level.l);
  }
  // punti fama veri, già al sicuro
  fame(v, quiet) {
    const { save, hud, sound } = this.K;
    v = Math.round(v * gift.fiuto(save));
    if (!(v > 0)) return 0;
    save.fame += v;
    const l = this.level.l;
    if (l > this.lv) {
      const n = l - this.lv,
        pay = 0;
      for (let q = this.lv + 1; q <= l; q++) save.yen += 250 + q * 60;
      this.lv = l;
      hud.money(save.yen);
      hud.toast(`Livello ${l}: ${rankOf(l)[1]}`, 'cash');
      hud.toast(n > 1 ? `${n} punti talento` : 'Un punto talento', 'good');
      sound.ui('done');
      this.cb.level?.(l);
      void pay;
      this.trophies();
    } else if (!quiet) hud.toast(`+${it(v)} fama`, 'good');
    this.K.store();
    return v;
  }
  // unico modo di contare le cose fatte: statistiche, sfide, carriera e trofei leggono da qui
  note(k, v = 1) {
    const { save, hud, sound } = this.K,
      S = save.stats;
    if (!STATS[k] || !(v > 0)) return;
    S[k] = isMax(k) ? Math.max(S[k] || 0, v) : (S[k] || 0) + v;
    const d = dayNote(save, k, v, this.day());
    for (const t of d) {
      save.yen += 800;
      hud.money(save.yen);
      hud.toast(`Sfida del giorno: ${t.text}`, 'cash');
      sound.ui('done');
      this.fame(120, true);
    }
    if (d.all) {
      const b = 1500 + 300 * Math.min(10, save.daily.streak);
      save.yen += b;
      hud.money(save.yen);
      hud.toast(`Tutte e tre! Premio ¥${it(b)}`, 'cash');
      this.fame(250, true);
      this.note('giorni');
    }
    {
      const w = this.week(),
        P = w.plan;
      if (!w.W.done && P.k === k) {
        w.W.v = isMax(k) ? Math.max(w.W.v, v) : w.W.v + v;
        if (w.W.v >= P.n) {
          w.W.done = true;
          save.yen += 8000;
          hud.money(save.yen);
          hud.toast('Sfida della settimana vinta, ¥8.000', 'cash');
          sound.ui('done');
          this.fame(1500, true);
        }
      }
    }
    {
      const N = NIGHTS[save.career.n];
      if (N)
        N.T.forEach((t, i) => {
          if (t.t !== 'conta' || t.k !== k || this.did(i)) return;
          const c = save.career.v;
          c[i] = isMax(k) ? Math.max(c[i] || 0, v) : (c[i] || 0) + v;
          if (c[i] >= t.n) this.tick(i);
        });
    }
    this.trophies();
  }
  day() {
    return this.dayNow || dayKey();
  }
  today() {
    return dayState(this.K.save, this.day());
  }
  week() {
    const { save } = this.K,
      key = this.weekNow || weekKey();
    if (save.weekly?.key !== key) save.weekly = { key, v: 0, done: false };
    return { W: save.weekly, plan: weekPlan(key) };
  }

  // ---- carriera
  get night() {
    return NIGHTS[this.K.save.career.n] || null;
  }
  did(i) {
    const t = this.night?.T[i],
      v = this.K.save.career.v[i];
    return !!t && (t.t === 'gara' ? v === true : (v || 0) >= t.n);
  }
  get ready() {
    return !!this.night && this.night.T.every((t, i) => this.did(i));
  }
  tick(i) {
    const { hud, sound, store } = this.K;
    hud.toast(`Incarico fatto: ${this.night.T[i].text}`, 'cash');
    sound.ui('done');
    if (this.ready) {
      hud.say(this.night.who, this.night.bye, 7000);
      hud.toast('Notte finita: ritira il premio in Carriera', 'good');
    }
    store();
  }
  // esito di una gara di carriera: posto o medaglia
  raced(i, pos, medal) {
    const t = this.night?.T[i];
    if (!t || t.t !== 'gara' || this.did(i)) return false;
    const ok =
      typeof t.need === 'string'
        ? ['oro', 'argento', 'bronzo'].indexOf(medal) >= 0 &&
          ['oro', 'argento', 'bronzo'].indexOf(medal) <= ['oro', 'argento', 'bronzo'].indexOf(t.need)
        : pos <= t.need;
    if (ok) {
      this.K.save.career.v[i] = true;
      this.tick(i);
    }
    return ok;
  }
  close() {
    const { save, hud, sound, store } = this.K;
    if (!this.ready) return null;
    const n = save.career.n,
      N = NIGHTS[n],
      P = nightPay(n);
    save.yen += P.yen;
    hud.money(save.yen);
    if (N.gift && !save.skinOwn.includes(N.gift)) save.skinOwn.push(N.gift);
    save.career.n++;
    save.career.v = [null, null, null];
    sound.ui('done');
    this.fame(P.fame, true);
    store();
    this.trophies();
    return { N, P, n };
  }

  // ---- trofei
  trophies() {
    const { save, hud, sound } = this.K,
      X = {
        ...this.K.count(),
        notti: save.career.n,
        scuola: Object.keys(save.school).length,
        ori: Object.values(save.school).filter(v => v === 3).length,
        auto: save.own.length,
        lv: this.lv
      };
    for (const t of TROPHIES)
      if (!save.trophies.includes(t.id) && t.ok({ ...ZERO, ...save.stats }, X)) {
        save.trophies.push(t.id);
        save.yen += 500;
        hud.money(save.yen);
        hud.toast(`Trofeo: ${t.name}`, 'cash');
        sound.ui('done');
      }
  }
}
const ZERO = Object.fromEntries(Object.keys(STATS).map(k => [k, 0]));
