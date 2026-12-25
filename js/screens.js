// Schermate nuove: carriera, sfide del giorno, scuola guida, talenti, trofei, diario, covo. E il pezzo di quadro con fama e catene.

import { TALENTS, TROPHIES, STATS, SKILLS, points, spent, levelOf, rankOf, TOP } from './fame.js';
import { NIGHTS, nightPay } from './diary.js';
import { say } from './keys.js';
import { LESSONS, goals, show } from './school.js';
import { DARUMA, STARS } from './street.js';
import { TRACKS } from './tracks.js';
import { VEHICLES, vehicle } from './vehicles.js';
import { MODES } from './race.js';
import { rng } from './config.js';

export const times = m => `×${m.toFixed(2).replace(/0$/, '').replace('.', ',')}`;
const $ = id => document.getElementById(id),
  it = n => Math.round(n).toLocaleString('it-IT', { useGrouping: 'always' }),
  css = c => '#' + (c >>> 0).toString(16).padStart(6, '0'),
  MED = ['', 'bronzo', 'argento', 'oro'],
  tk = id => TRACKS.find(t => t.id === id);
const JOB = { consegne: 'consegne', corse: 'taxi', prese: 'pattuglia' },
  bar = (v, n) => `<i class="pb"><b style="width:${Math.round(Math.min(1, v / n) * 100)}%"></b></i>`;

export class Screens {
  // K: { save, store, G, diary, yen, race(cfg), city(job), lesson(id), hud, sound, start(fn), back() }
  constructor(K) {
    this.K = K;
    this.tab = 'notti';
    this.sec = 'talenti';
    const seg = (id, L, on) => {
      $(id).innerHTML = L.map(([k, n]) => `<button data-k="${k}">${n}</button>`).join('');
      $(id).onclick = e => {
        const b = e.target.closest('button');
        if (b) on(b.dataset.k);
      };
    };
    seg(
      'qTabs',
      [
        ['notti', 'Dodici notti'],
        ['oggi', 'Sfide di oggi'],
        ['scuola', 'Scuola guida']
      ],
      k => {
        this.tab = k;
        this.career();
      }
    );
    seg(
      'yTabs',
      [
        ['talenti', 'Talenti'],
        ['trofei', 'Trofei'],
        ['diario', 'Diario']
      ],
      k => {
        this.sec = k;
        this.profile();
      }
    );
    $('qBody').onclick = e => {
      const b = e.target.closest('button[data-a]');
      if (b) this.act(b.dataset.a, b.dataset.v);
    };
    $('yBody').onclick = e => {
      const b = e.target.closest('button[data-t]');
      if (b) this.learn(b.dataset.t);
    };
  }
  mark(id, k) {
    for (const b of $(id).children) b.setAttribute('aria-pressed', b.dataset.k === k);
  }
  career() {
    this.mark('qTabs', this.tab);
    $('qBody').innerHTML = this[this.tab]();
  }
  // ---- carriera
  notti() {
    const { save, diary, yen } = this.K,
      n = save.career.n,
      N = diary.night,
      past = NIGHTS.slice(0, n)
        .map((q, i) => `<li title="${q.name}"><b>${q.jp}</b><span>${i + 1}</span></li>`)
        .join(''),
      next = NIGHTS.slice(n + 1)
        .map((q, i) => `<li class="no"><b>?</b><span>${n + 2 + i}</span></li>`)
        .join('');
    if (!N)
      return (
        `<div class="night"><span class="big" aria-hidden="true">暁</span><div><h3>Hai finito le dodici notti</h3>` +
        `<p>Piove ancora, ma adesso è la tua pioggia. Restano le sfide di ogni giorno, i daruma, le stelle e gli ori della ` +
        `scuola.</p></div></div><ul class="moons">${past}</ul>`
      );
    const P = nightPay(n),
      T = N.T.map((t, i) => {
        const ok = diary.did(i),
          v = save.career.v[i] || 0;
        return (
          `<li class="${ok ? 'ok' : ''}"><u aria-hidden="true">${ok ? '済' : i + 1}</u><div><b>${t.text}</b>` +
          (t.t === 'conta' && !ok
            ? `${bar(v, t.n)}<small>${it(v)} di ${it(t.n)}</small>`
            : t.t === 'gara'
              ? `<small>${MODES[t.cfg.mode]}, ${tk(t.cfg.track).name}</small>`
              : '') +
          `</div>` +
          (ok
            ? ''
            : `<button class="alt" data-a="${t.t === 'gara' ? 'corri' : 'vai'}" data-v="${i}">${t.t === 'gara' ? 'Corri' : 'In città'}` +
              `</button>`) +
          `</li>`
        );
      }).join('');
    return (
      `<div class="night"><span class="big" aria-hidden="true">${N.jp}</span><div><p class="kick">Notte ${n + 1} di 12` +
      `</p><h3>${N.name}</h3><p class="quote" style="border-color:${css(N.paint === 0x07080c ? 0x7ff7e0 : N.paint)}">«${N.line}»` +
      `<small>${N.who}, ${vehicle(N.veh).name}</small></p></div></div><ol class="todo">${T}</ol><div class="acts">` +
      (diary.ready ? '<button class="go" data-a="chiudi">Chiudi la notte e ritira il premio</button>' : '') +
      `<p class="note">Premio: ${yen(P.yen)} e ${it(P.fame)} di fama${N.gift ? ', più una verniciatura che non si compra' : ''}.` +
      `</p></div><ul class="moons">${past}<li class="now"><b>${N.jp}</b><span>${n + 1}</span></li>${next}</ul>`
    );
  }
  // gara del giorno: stessa pista e stessi rivali per tutti
  daily() {
    const { plan } = this.K.diary.today(),
      R = rng(plan.seed),
      L = TRACKS.filter(t => !t.only && t.id !== 'gp' && t.id !== 'anello'),
      t = L[Math.floor(R() * L.length)];
    return {
      mode: ['gara', 'gara', 'furia', 'inseguimento'][Math.floor(R() * 4)],
      track: t.id,
      rev: R() < 0.4,
      laps: 0,
      diff: 'media',
      num: 6,
      seed: (plan.seed % 1e9) | 1,
      today: true
    };
  }
  oggi() {
    const { diary, yen } = this.K,
      { D, plan } = diary.today(),
      W = diary.week(),
      c = this.daily(),
      left = () => {
        const n = new Date(),
          e = new Date(n);
        e.setHours(24, 0, 0, 0);
        const h = Math.floor((e - n) / 36e5),
          m = Math.floor((e - n) / 6e4) % 60;
        return h ? `${h} ${h === 1 ? 'ora' : 'ore'}` : `${m} minuti`;
      };
    const row = (t, i) =>
      `<li class="${D.got[i] ? 'ok' : ''}"><u aria-hidden="true">${D.got[i] ? '済' : i + 1}</u><div><b>${t.text}</b>` +
      `${D.got[i] ? '' : `${bar(D.v[i], t.n)}<small>${it(D.v[i])} di ${it(t.n)}</small>`}</div>` +
      `${D.got[i] ? '' : `<button class="alt" data-a="fai" data-v="${t.k}">Vai</button>`}</li>`;
    const best = D.race ? `Miglior posto di oggi: ${D.race}°` : `Stessa pista e stessi rivali per tutti. La prima volta vale ${yen(1500)}`;
    const week = W.W.done
      ? '<small>Fatta. Lunedì ne arriva un’altra.</small>'
      : `${bar(W.W.v, W.plan.n)}<small>${it(W.W.v)} di ${it(W.plan.n)}, vale ${yen(8000)} e 1.500 di fama</small>`;
    return (
      `<p class="note">Cambiano a mezzanotte, fra ${left()}.${D.streak > 1 ? ` Sei a ${D.streak} giorni di fila.` : ''}</p>` +
      `<ol class="todo">${plan.tasks.map(row).join('')}</ol>` +
      `<p class="note">Ognuna vale ${yen(800)} e 120 di fama. Tutte e tre, un premio che cresce ogni giorno di fila.</p>
      <h3 class="gap">Gara del giorno</h3><ol class="todo"><li class="${D.race ? 'ok' : ''}">` +
      `<u aria-hidden="true">${D.race || '走'}</u><div><b>${MODES[c.mode]}, ${tk(c.track).name}${c.rev ? ' al contrario' : ''}</b>` +
      `<small>${best}</small></div><button class="alt" data-a="giorno">Corri</button></li></ol>
      <h3 class="gap">Sfida della settimana</h3><ol class="todo"><li class="${W.W.done ? 'ok' : ''}">` +
      `<u aria-hidden="true">${W.W.done ? '済' : '週'}</u><div><b>${W.plan.text}</b>${week}</div></li></ol>`
    );
  }
  scuola() {
    const { save, G } = this.K;
    return `<p class="note">Otto prove brevi, ognuna insegna una cosa sola. L’auto la mette la scuola.</p><div class="less">${LESSONS.map(L => {
      const m = save.school[L.id] || 0,
        g = goals(L);
      return (
        `<button data-a="prova" data-v="${L.id}"><span aria-hidden="true">${L.jp}</span><b>${L.name}</b><small>` +
        `${G.touch && L.tch ? L.tch : say(L.how)}</small><em class="m${m}">` +
        (m ? `Medaglia ${m === 1 ? 'di' : 'd’'}${m === 1 ? ' ' : ''}${MED[m]}` : `Bronzo: ${show(L, g[2])}`) +
        `</em></button>`
      );
    }).join('')}</div>`;
  }
  act(a, v) {
    const K = this.K;
    if (a === 'corri') {
      const t = K.diary.night.T[+v];
      return K.start(() => K.race({ laps: 0, rev: false, num: 5, split: false, ...t.cfg, career: +v }));
    }
    if (a === 'vai') return K.start(() => K.city(JOB[K.diary.night.T[+v].k] || 'libera'));
    if (a === 'fai') {
      if (['vinte', 'gare', 'ko'].includes(v)) return K.open('race');
      return K.start(() => K.city(JOB[v] || 'libera'));
    }
    if (a === 'giorno') return K.start(() => K.race(this.daily()));
    if (a === 'prova') return K.start(() => K.lesson(v));
    if (a === 'chiudi') {
      const r = K.diary.close();
      if (r) {
        this.career();
        $('carriera').scrollTop = 0;
      }
    }
  }

  // ---- profilo
  profile() {
    const { save } = this.K,
      l = levelOf(save.fame),
      r = rankOf(l.l),
      p = points(save);
    this.mark('yTabs', this.sec);
    $('yHead').innerHTML =
      `<span class="lv" style="--p:${l.at.toFixed(3)}"><b>${l.l}</b></span><div><h3>${r[1]} <span aria-hidden="true">${r[2]}` +
      `</span></h3><p class="note">` +
      (l.l >= TOP ? 'Più in alto non si va.' : `Ancora ${it(l.left)} di fama per il livello ${l.l + 1}.`) +
      ` ${p ? `${p === 1 ? 'Un punto talento' : `${p} punti talento`} da spendere.` : ''}</p></div>`;
    $('yBody').innerHTML = this[this.sec]();
  }
  talenti() {
    const { save } = this.K,
      p = points(save);
    const undo = spent(save.talents) ? '<div class="acts gap"><button class="txt" data-t="!">Riprendi tutti i punti</button></div>' : '';
    return (
      `<div class="tals">${Object.entries(TALENTS)
        .map(([k, [n, jp, d, L]]) => {
          const v = save.talents[k] || 0,
            max = v >= L.length;
          return (
            `<div class="tal ${v ? 'on' : ''}"><span aria-hidden="true">${jp}</span><b>${n}</b><small>${d}: ` +
            `${L.map((q, i) => (i < v ? `<u>${q}</u>` : q)).join(', ')}</small><button data-t="${k}" ${max || !p ? 'disabled' : ''}` +
            `>${max ? 'Al massimo' : 'Impara'}</button></div>`
          );
        })
        .join('')}</div>${undo}<p class="note">I talenti valgono da solo e nella città libera. ` + `Online si corre ad armi pari.</p>`
    );
  }
  learn(k) {
    const { save, store, sound } = this.K;
    if (k === '!') {
      save.talents = {};
    } else {
      if (points(save) < 1 || (save.talents[k] || 0) >= TALENTS[k][3].length) return;
      save.talents[k] = (save.talents[k] || 0) + 1;
      sound.ui('done');
    }
    store();
    this.profile();
  }
  trofei() {
    const { save } = this.K;
    return (
      `<p class="note">${save.trophies.length} su ${TROPHIES.length}</p><div class="cups">` +
      TROPHIES.map(
        t =>
          `<div class="${save.trophies.includes(t.id) ? 'on' : ''}"><span aria-hidden="true">${t.jp}</span><b>${t.name}` +
          `</b><small>${t.how}</small></div>`
      ).join('') +
      `</div>`
    );
  }
  diario() {
    const { save, stars } = this.K,
      S = save.stats,
      x = [
        ['Fama totale', it(save.fame)],
        ['Mezzi in garage', `${save.own.length} su ${VEHICLES.length}`],
        ['Stelle nelle imprese', `${stars()} su ${STARS}`],
        ['Daruma', `${save.daruma.length} su ${DARUMA.length}`]
      ];
    return `<dl class="stats">${[
      ...x,
      ...Object.entries(STATS)
        .filter(([k]) => !['stelle', 'daruma'].includes(k))
        .map(([k, [n, f]]) => [n, f(S[k] || 0)])
    ]
      .map(([n, v]) => `<div><dt>${n}</dt><dd>${v}</dd></div>`)
      .join('')}</dl>`;
  }

  // ---- covo: quello che avevi addosso diventa tuo
  den(d, r, o) {
    const { save, yen, G } = this.K,
      l = levelOf(save.fame),
      p = points(save);
    $('vJp').textContent = d.jp;
    $('vName').textContent = d.name;
    $('vSum').innerHTML = r.sum
      ? `<li><span>Fama di stanotte</span><b>${it(r.pot)}</b></li><li><span>Rischio corso</span><b>${times(r.m)}` +
        `</b></li><li class="tot"><span>Al sicuro</span><b>${it(r.real)}</b></li>`
      : '';
    $('vMsg').textContent = r.sum
      ? r.l1 > r.l0
        ? `Sei salito al livello ${r.l1}: ${rankOf(r.l1)[1]}.`
        : 'Nessuno te la toglie più.'
      : o.first
        ? 'Adesso conosci la strada: ci puoi tornare dalla mappa in un attimo.'
        : 'Turbo pieno, motore caldo. Niente da mettere al sicuro, per ora.';
    $('vLv').innerHTML =
      `<span class="lv" style="--p:${l.at.toFixed(3)}"><b>${l.l}</b></span><span>${rankOf(l.l)[1]}` +
      `${l.left ? `<small>ancora ${it(l.left)}</small>` : ''}</span>`;
    $('vFix').hidden = !(o.fix > 0);
    $('vFix').textContent = `Ripara, ${yen(o.fix)}`;
    $('vFix').disabled = save.yen < o.fix;
    $('vTal').textContent = p ? `Talenti (${p})` : 'Talenti';
    void G;
    $('covo').hidden = false;
    $('vGo').focus({ preventScroll: true });
  }

  // ---- quadro
  hud(street, on) {
    const e = $('fame'),
      c = $('chain'),
      { diary } = this.K;
    if (e.hidden === on) e.hidden = !on;
    const S = on && street.scores,
      C = street.chain,
      live = S && (C.pts > 0 || street.show);
    if (c.hidden === !!live) c.hidden = !live;
    if (!on) return;
    const set = (id, t) => {
      const n = $(id);
      if (n.textContent !== t) n.textContent = t;
    };
    const l = diary.level;
    set('fLv', String(l.l));
    $('fLv').parentNode.style.setProperty('--p', l.at.toFixed(3));
    const pot = Math.round(street.night.pot);
    if ((e.dataset.p !== '') !== pot > 0) e.dataset.p = pot > 0 ? '1' : '';
    set('fPot', pot ? it(pot) : '');
    set('fMul', pot && street.mult > 1 ? times(street.mult) : '');
    if (!live) return;
    if (C.pts > 0) {
      set('cPts', it(C.pts));
      set('cMul', C.mult > 1 ? times(C.mult) : '');
      set(
        'cWhat',
        [...C.kinds]
          .slice(-3)
          .map(k => SKILLS[k])
          .join(' + ')
      );
      c.className = street.flash > 0 ? 'hit' : '';
      $('cBar').style.width = Math.round(Math.max(0, C.t / C.hold) * 100) + '%';
    } else {
      const q = street.show;
      set('cPts', q.v > 0 ? `+${it(q.v)}` : 'persa');
      set('cMul', '');
      set('cWhat', q.v > 0 ? 'Catena presa' : `Catena da ${it(-q.v)}`);
      c.className = q.v > 0 ? 'got' : 'lost';
      $('cBar').style.width = '0%';
    }
  }
}
