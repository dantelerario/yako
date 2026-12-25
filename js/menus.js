// Menu, garage, stanza online, risultati.

import { TRACKS, getTrack, tracksFor } from './tracks.js';
import { VEHICLES, vehicle } from './vehicles.js';
import { MODES, POINTS, clock, BOSSES } from './race.js';
import { DISTRICTS } from './config.js';
import { MAX } from './net.js';
import { PATTERN, FINISH, TINTS, PLAIN, cost as skinCost, owns } from './livery.js';
import { gift } from './fame.js';
import { furyMedal } from './ram.js';
import { PARTS, KEYS, cleanSig, level, withPart, grade, COVERS } from './tuning.js';
import { copyText } from './diag.js';
import { LEVEL, LEVELS, RANK } from './driver.js';
import { startFirst } from './first.js';
import { isLone, leaveRoom, reopen } from './rejoin.js';
import { showKeys, stopKeys, wireKeys } from './keyview.js';
import { showBackup, wireBackup } from './backup.js';
import { SPAN, missing, prepared, rate } from './classes.js';

const $ = id => document.getElementById(id),
  css = c => '#' + (c >>> 0).toString(16).padStart(6, '0'),
  esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const SCR = ['carriera', 'profilo', 'atlas', 'home', 'pick', 'race', 'town', 'online', 'lobby', 'cars', 'opts', 'help', 'keys'],
  NOTE = {
    gara: 'Da solo contro gli avversari del computer. Il premio dipende da posizione, pista e bravura dei rivali.',
    campionato: 'Più gare di fila, vince chi fa più punti.',
    inseguimento: 'Ogni 24 secondi l’ultimo viene eliminato. Non importa quanto vai forte, basta non essere in coda.',
    furia: 'Due minuti per buttare fuori più rivali che puoi: turbo, fiancata, muro. Loro fanno lo stesso con te, e hai tre auto.',
    cronometro: 'Tu, la pioggia e il fantasma del tuo giro migliore.',
    derapata:
      'Vince chi fa più punti di traverso. Più la derapata dura, più si moltiplica; se finisci contro il muro la perdi. Servono auto a trazione posteriore.',
    accelerazione: 'Un rettilineo, quattro corsie, il cambio in mano a te: E quando la lancetta entra nel rosso.',
    streetx: 'Quattro auto, piste strette, niente turbo.',
    duello:
      'Uno contro uno col padrone del passo, in due manche a parti invertite. Vince chi guadagna più strada; a 130 metri di distacco finisce subito.'
  };
const DRIVE = { p: 'trazione posteriore', d: 'trazione anteriore', a: 'trazione integrale' },
  LV = Object.fromEntries(LEVELS.map(k => [RANK[k], LEVEL[k].toLowerCase()])),
  pt = n => Math.round(n).toLocaleString('it-IT', { useGrouping: 'always' });
const UPS = {
  engine: ['Motore', 'Più spinta e velocità massima'],
  tyres: ['Gomme da pioggia', 'Più tenuta e frenata'],
  cell: ['Cella turbo', 'Il turbo dura di più']
};

export class Menus {
  constructor(api) {
    this.a = api;
    this.cur = null;
    this.stack = [];
    this.split = false;
    this.cup = 'pioggia';
    const S = api.save,
      s = S.set;
    if (!TRACKS.some(t => t.id === s.track)) s.track = 'denki';
    if (!MODES[s.mode]) s.mode = 'gara';
    if (!S.own.includes(S.car)) S.car = 'kuroi';
    if (!S.own.includes(S.car2)) S.car2 = 'mame';
    this.rev = false;
    this.laps = 0;
    this.lset = { traps: true, mode: 'gara', track: s.track, rev: false, laps: 3, ai: 6, diff: 'media', cars: 'classe' };
    $('modes').onclick = $('links').onclick = e => {
      const b = e.target.closest('[data-to]');
      if (!b) return;
      if (e.currentTarget.id === 'modes') api.shell?.enter();
      this.open(b.dataset.to);
    };
    for (const b of document.querySelectorAll('[data-back]')) b.onclick = () => this.back();
    $('help').querySelector('[data-to]').onclick = e => this.open(e.currentTarget.dataset.to);
    $('hFirst').onclick = () => startFirst();
    wireKeys();
    wireBackup();
    // scelta della gara
    $('rMode').innerHTML = Object.entries(MODES)
      .map(([k, n]) => `<button data-m="${k}">${n}</button>`)
      .join('');
    $('rMode').onclick = e => {
      const b = e.target.closest('button');
      if (b) {
        s.mode = b.dataset.m;
        this.race();
        this.center('rTracks');
      }
    };
    $('oLaps').innerHTML =
      '<option value="0">Quelli della pista</option>' + [1, 2, 3, 4, 5, 7, 9].map(n => `<option value="${n}">${n}</option>`).join('');
    $('oNum').innerHTML = [2, 3, 4, 5, 6, 7, 8].map(n => `<option value="${n}">${n} in pista</option>`).join('');
    $('rTracks').onclick = e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.c) this.cup = b.dataset.c;
      else s.track = b.dataset.t;
      this.race(true);
    };
    $('oRev').onchange = e => {
      this.rev = e.target.value === '1';
      this.race();
    };
    $('oLaps').onchange = e => {
      this.laps = +e.target.value;
    };
    $('oDiff').onchange = e => {
      s.diff = e.target.value;
    };
    $('oNum').onchange = e => {
      s.num = +e.target.value;
    };
    $('oTraps').onchange = e => {
      s.traps = e.target.checked;
      api.store();
    };
    $('rGo').onclick = () => {
      api.store();
      const c = { mode: s.mode, track: s.track, rev: this.rev, laps: this.laps, diff: s.diff, num: s.num, split: this.split, traps: s.traps };
      this.start(() => {
        api.G.champ = null;
        if (s.mode === 'campionato')
          api.startCup(
            api.CUPS.find(q => q.id === this.cup),
            { ...c, rev: this.rev }
          );
        else api.startRace(c);
      });
    };
    $('rMore').onclick = () => this.more(!$('race').classList.contains('more'));
    for (const id of ['car1', 'car2', 'car3'])
      $(id).onclick = e => {
        if (e.target.closest('button')) {
          this.slot = id === 'car2' ? 'car2' : 'car';
          this.open('cars');
        }
      };
    // rete
    $('nName').value = S.name;
    $('nName').oninput = e => {
      S.name = e.target.value.slice(0, 14);
      api.store();
    };
    $('nHost').onclick = () => {
      api.shell.enter();
      this.host();
    };
    $('nJoin').onclick = () => {
      api.shell.enter();
      this.join($('nCode').value);
    };
    $('nCode').onkeydown = e => {
      if (e.key === 'Enter') this.join($('nCode').value);
    };
    $('lLap').innerHTML = [1, 2, 3, 4, 5, 7, 9].map(n => `<option value="${n}">${n}</option>`).join('');
    const L = (id, k, f = v => v) => {
      $(id).onchange = e => {
        this.lset[k] = f(e.target.value);
        if (k === 'mode' && !['citta', 'guardie'].includes(e.target.value)) {
          const T = tracksFor(e.target.value);
          if (!T.some(t => t.id === this.lset.track)) this.lset.track = T[0].id;
        }
        this.push();
      };
    };
    L('lMode', 'mode');
    L('lRev', 'rev', v => v === '1');
    L('lLap', 'laps', Number);
    L('lAi', 'ai', Number);
    L('lDif', 'diff');
    L('lCars', 'cars');
    L('lTrap', 'traps', v => v === '1');
    $('lTracks').onclick = e => {
      const b = e.target.closest('button');
      if (b && api.net.role === 'host') {
        this.lset.track = b.dataset.t;
        this.push();
      }
    };
    $('lGo').onclick = () => {
      if (api.net.role !== 'host') return;
      api.shell.enter();
      api.hostStart(this.lset);
    };
    $('lCopy').onclick = () => this.copy();
    // garage
    $('cList').onclick = e => {
      const b = e.target.closest('button');
      if (b) {
        this.pick = b.dataset.v;
        this.try = this.part = this.tryS = null;
        this.cars();
      }
    };
    $('gSkin').onclick = e => {
      const b = e.target.closest('button');
      if (b) this.skin(b.dataset);
    };
    $('cBuy').onclick = () => this.buy();
    const sw = (id, list, k) => {
      $(id).innerHTML = list
        .map(
          (c, i) =>
            `<button style="background:${css(c)}" data-i="${i}" aria-label="${k === 'paint' ? 'Vernice' : c ? 'Neon' : 'Neon spento'} ${i + 1}"></button>`
        )
        .join('');
      $(id).onclick = e => {
        const b = e.target.closest('button');
        if (b) {
          S[k] = +b.dataset.i;
          api.store();
          this.cars();
          this.sendProfile();
        }
      };
    };
    sw('gPaint', api.PAINTS, 'paint');
    sw('gNeon', api.NEONS, 'neon');
    $('gUp').onclick = e => {
      const b = e.target.closest('button');
      if (!b) return;
      const k = b.dataset.k,
        c = api.COST[S.up[k]];
      if (S.yen < c) return;
      S.yen -= c;
      S.up[k]++;
      api.money();
      api.store();
      this.cars();
    };
    $('gStyle').onclick = e => {
      const b = e.target.closest('button');
      if (!b) return;
      const id = this.pick,
        k = b.dataset.p,
        n = +b.dataset.n;
      this.part = k;
      const own = n === 0 || (S.parts[id] || '').includes(k + n);
      if (own) {
        S.mods[id] = withPart(S.mods[id], k, n);
        this.try = null;
        api.store();
        this.sendProfile();
      } else this.try = this.try?.k === k && this.try.n === n ? null : { k, n };
      this.cars();
    };
    $('gBuy').onclick = () => {
      const t = this.try,
        id = this.pick;
      if (!t) return;
      const c = PARTS[t.k][t.n + 1][1];
      if (S.yen < c) return;
      S.yen -= c;
      S.parts[id] = (S.parts[id] || '') + ' ' + t.k + t.n;
      S.mods[id] = withPart(S.mods[id], t.k, t.n);
      this.try = null;
      api.money();
      api.store();
      api.sound.ui('done');
      this.cars();
      this.sendProfile();
    };
    $('gNo').onclick = () => {
      this.try = null;
      this.cars();
    };
    // impostazioni
    $('sStation').innerHTML =
      api.songs.map((t, i) => `<option value="${i}">FM ${t.freq}, ${t.name}</option>`).join('') +
      `<option value="${api.songs.length}">Solo pioggia</option>`;
    $('sStation').onchange = e => {
      s.station = +e.target.value;
      api.audio();
      api.sound.resume();
      api.sound.tune(s.station);
      api.store();
    };
    const vol = k => e => {
      s[k] = +e.target.value;
      api.sound.setVol(k, s[k]);
      api.store();
    };
    $('sMusic').oninput = $('pMusic').oninput = vol('music');
    $('sFx').oninput = $('pFx').oninput = vol('fx');
    const chk = (id, k) => {
      $(id).onchange = e => {
        s[k] = e.target.checked;
        api.store();
      };
    };
    chk('sFast', 'fast');
    chk('sLens', 'lens');
    chk('sShake', 'shake');
    chk('sBody', 'body');
    $('sLine').onchange = e => {
      s.line = e.target.value;
      api.store();
    };
    $('cFix').onclick = () => {
      const id = this.pick || S[this.slot || 'car'],
        c = this.fixCost(id);
      if (S.yen < c) return;
      S.yen -= c;
      delete S.dents[id];
      if (api.G.state === 'city' && api.player.kind === id) api.player.dmg = null;
      api.money();
      api.store();
      api.sound.ui('done');
      this.cars();
    };
    $('sQual').onchange = e => {
      api.quality(e.target.value);
      $('sFps').textContent = api.info();
    };
    $('sTop').onchange = e => {
      s.top = e.target.value;
      api.store();
    };
    // comandi sullo schermo
    {
      const T = api.touch(),
        put = () => {
          T.apply();
          api.store();
        };
      $('kWays').onclick = e => {
        const b = e.target.closest('button');
        if (b)
          this.way(b.dataset.w, 'kMsg', () => {
            const f = this.after;
            this.after = null;
            if (f) {
              this.stack = [];
              api.go(f);
            } else this.back();
          });
      };
      $('kGas').onchange = $('tGas').onchange = e => {
        s.gas = e.target.checked;
        put();
      };
      $('tKind').onclick = e => {
        const b = e.target.closest('button');
        if (b) this.way(b.dataset.w, 'tMsg', () => this.opts());
      };
      $('sAid').onchange = e => {
        s.aid = +e.target.value;
        put();
      };
      $('tSens').oninput = e => {
        s.sens = +e.target.value;
        put();
      };
      $('tSize').oninput = e => {
        s.tSize = +e.target.value;
        put();
      };
      $('tLeft').onchange = e => {
        s.lefty = e.target.checked;
        put();
      };
      $('tVib').onchange = e => {
        s.vibra = e.target.checked;
        put();
        if (s.vibra) navigator.vibrate?.(20);
      };
      $('tFull').onchange = e => {
        s.full = e.target.checked;
        put();
        if (!s.full && document.fullscreenElement) document.exitFullscreen();
      };
      $('lVib').hidden = !navigator.vibrate;
      $('sMute').hidden = !/iP(hone|ad|od)/.test(navigator.userAgent);
    }
    $('dCopy').onclick = async () => {
      const ok = await copyText($('dText').textContent, $('dText'));
      $('dMsg').textContent = ok ? 'Copiato: ora puoi incollarlo in chat.' : 'Copia non permessa: seleziona il testo e copialo a mano.';
    };
    $('bReset').onclick = () => api.reset();
    $('bRadio').onclick = () => {
      $('bRadio').textContent = api.radio();
    };
    $('bBack').onclick = () => {
      api.shell.enter();
      api.pause(false);
    };
    $('bAgain').onclick = () => {
      $('pause').hidden = true;
      api.G.paused = false;
      api.sound.resume();
      api.startRace({ ...api.G.cfg, grid: null, seed: api.G.cfg.today ? api.G.cfg.seed : 0 });
    };
    $('bMode').onclick = () => this.open('city');
    $('wJobs').onclick = e => {
      const b = e.target.closest('button');
      if (!b) return;
      api.store();
      this.start(() => {
        api.G.paused = false;
        api.sound.resume();
        api.startCity(b.dataset.j);
      });
    };
    $('wSky').onchange = e => {
      s.sky = e.target.value;
      api.store();
    };
    $('wFines').onchange = e => {
      s.fines = e.target.checked;
      api.store();
    };
    $('bQuit').onclick = () => api.quit(api.net.on ? 'online' : 'home');
    $('bCars').onclick = () => this.open('cars');
    $('bOpts').onclick = () => this.open('opts');
    $('bHelp').onclick = () => this.open('help');
    $('eNext').onclick = () => {
      $('results').hidden = true;
      if (this.asked(true) || reopen()) return;
      api.nextRace();
    };
    $('bDare').onclick = e => {
      const c = api.G.cfg;
      this.send(e.currentTarget, api.lapLink(c.track, !!c.rev));
    };
    $('rDare').onclick = e => this.send(e.currentTarget, api.lapLink(s.track, this.rev));
    $('eMenu').onclick = () => {
      $('results').hidden = true;
      if (this.asked(false)) return;
      if (isLone()) return leaveRoom();
      if (api.dropDare()) return this.show('home');
      api.quit(api.net.on ? 'online' : api.G.state === 'city' ? 'town' : api.special() ? 'carriera' : 'race');
    };
  }
  // domanda secca nel mezzo della città: sì o no
  ask(o, fn) {
    this.onAsk = fn;
    this.duel(o);
  }
  asked(v) {
    const f = this.onAsk;
    if (!f) return false;
    this.onAsk = null;
    f(v);
    return true;
  }
  over() {
    return this.cur && this.cur !== 'home';
  }
  // la prima volta sul telefono si sceglie come sterzare, poi si parte
  start(fn) {
    if (this.a.G.touch && !this.a.save.set.steer) {
      this.after = fn;
      this.open('pick');
    } else this.a.go(fn);
  }
  async way(w, msg, done) {
    const a = this.a,
      T = a.touch(),
      M = $(msg);
    if (w === 'tilt') {
      const ok = T.constructor.canTilt && T.allow();
      a.shell.enter();
      if (!(await ok)) {
        M.textContent = 'Il telefono non dà accesso ai sensori di movimento. Scegli la levetta o le frecce.';
        return;
      }
    }
    a.save.set.steer = w;
    T.apply();
    a.store();
    M.textContent = '';
    done();
  }
  more(v) {
    $('race').classList.toggle('more', v);
    $('rMore').setAttribute('aria-expanded', v);
    $('rMore').textContent = v ? 'Chiudi' : 'Opzioni';
  }
  center(id) {
    const e = $(id),
      b = e.querySelector('[aria-pressed=true]');
    if (b && this.a.G.touch) e.scrollLeft = b.offsetLeft - e.offsetLeft - (e.clientWidth - b.offsetWidth) / 2;
  }
  refresh() {
    if (this.cur === 'race') this.race();
    else if (this.cur === 'opts') this.opts();
    else if (this.cur === 'lobby') this.lobby();
  }
  open(id) {
    const G = this.a.G;
    if (id === 'split') {
      this.split = true;
      id = 'race';
    } else if (id === 'race') this.split = false;
    if (id === 'city') return this.askCity();
    if (id === 'cars') {
      this.slot ||= 'car';
      this.pick = this.a.save[this.slot];
    }
    this.stack.push(this.cur);
    this.show(id);
    void G;
  }
  askCity() {
    this.stack.push(this.cur);
    this.show('town');
  }
  town() {
    const S = this.a.save,
      s = S.set,
      y = this.a.yen;
    $('wSky').value = s.sky;
    $('wFines').checked = s.fines !== false;
    $('jConsegne').textContent = S.done ? `${S.done} fatte, la migliore ${y(S.best)}` : '';
    $('jTaxi').textContent = S.shift.taxi ? `Miglior turno ${y(S.shift.taxi)}` : S.car === 'taxi' ? '' : 'Con il Taxi Tanuki +20%';
    $('jPattuglia').textContent = S.shift.pattuglia ? `Record ${S.shift.pattuglia} arresti in un turno` : '';
  }
  show(id) {
    const G = this.a.G,
      menu = G.state === 'menu';
    for (const k of SCR) $(k).hidden = k !== id;
    $('pause').hidden = true;
    stopKeys();
    this.cur = id;
    if (id === 'home') this.stack = [];
    if (id === 'race') {
      this.more(false);
      this.race();
      this.center('rMode');
      this.center('rTracks');
    } else if (id === 'pick') this.pickWay();
    else if (id === 'cars') {
      this.cars();
      this.center('cList');
    } else if (id === 'carriera') this.a.screens.career();
    else if (id === 'profilo') this.a.screens.profile();
    else if (id === 'atlas') this.a.atlas.open();
    else if (id === 'town') this.town();
    else if (id === 'opts') this.opts();
    else if (id === 'keys') showKeys();
    else if (id === 'help') $('hFirst').hidden = this.a.net.on;
    else if (id === 'lobby') this.lobby();
    if (menu) {
      if (id !== 'cars') this.a.show(null);
      if (id === 'race') this.preview();
      else if (id === 'lobby') this.preview();
      else this.a.unpreview();
    }
    $(id).scrollTop = 0;
  }
  hide() {
    stopKeys();
    for (const k of SCR) $(k).hidden = true;
    this.cur = null;
    this.stack = [];
    $('pause').hidden = $('results').hidden = true;
    this.a.G.show = null;
    this.a.G.preview = null;
  }
  back() {
    const id = this.cur,
      prev = this.stack.pop();
    if (id === 'lobby') {
      this.a.net.leave();
      return this.show('online');
    }
    if (id === 'cars') {
      this.slot = null;
      this.try = null;
      this.tryS = null;
      this.sendProfile();
      setTimeout(() => this.a.prune(), 400);
    }
    if (prev) return this.show(prev);
    if (this.a.G.paused) {
      for (const k of SCR) $(k).hidden = true;
      this.cur = null;
      if (id === 'atlas' && this.a.G.quick) return this.a.pause(false);
      if (this.a.G.den) {
        this.a.den();
        return;
      }
      return this.pause(true);
    }
    this.show('home');
  }
  pickWay() {
    const s = this.a.save.set;
    $('kGas').checked = s.gas !== false;
    for (const b of $('kWays').children) b.setAttribute('aria-pressed', b.dataset.w === s.steer);
    $('kMsg').textContent = 'Puoi cambiare quando vuoi, dalle impostazioni o dalla pausa.';
  }
  preview() {
    const s =
      this.cur === 'lobby'
        ? this.lset
        : {
            track: this.a.save.set.mode === 'campionato' ? this.a.CUPS.find(c => c.id === this.cup).tracks[0] : this.a.save.set.track,
            rev: this.rev
          };
    this.a.preview(s.track, !!s.rev);
  }

  cards(el, sel, mode = 'gara') {
    const S = this.a.save;
    const card = t => {
        const key = t.id + (this.rev && el.id === 'rTracks' ? '~' : ''),
          b = S.laps[key],
          rec =
            mode === 'derapata'
              ? S.pts[key]
                ? `Record ${pt(S.pts[key])} punti`
                : ''
              : mode === 'accelerazione'
                ? S.drag[t.id]
                  ? `Record ${S.drag[t.id].toFixed(2).replace('.', ',')} s`
                  : ''
                : mode === 'duello'
                  ? `Contro ${BOSSES[t.id][0]}${S.touge[t.id] ? `<br>Vinto, avversari ${LV[S.touge[t.id]]}` : ''}`
                  : b
                    ? `Record ${clock(b.t)}`
                    : '';
        return (
          `<button data-t="${t.id}" aria-pressed="${t.id === sel}"><canvas width="172" height="172"></canvas><span>${t.jp}` +
          `</span><b>${t.name}</b><small>` +
          (t.land
            ? `${(getTrack(t.id).len / 1000).toFixed(1).replace('.', ',')} km, ↕ ${rise(t.id)} m`
            : t.dist
              ? `${t.dist} metri`
              : DISTRICTS[t.key].name) +
          `, ${['facile', 'media', 'tosta'][t.stars - 1]}${rec ? `<br>${rec}` : ''}</small></button>`
        );
      },
      all = tracksFor(mode),
      G = [
        ['Circuiti stretti', t => t.only === 'x'],
        ['Viali', t => t.only === 'drag'],
        ['Fuori città', t => t.land],
        ['In città', t => !t.land && !t.only]
      ]
        .map(([n, f]) => [n, all.filter(f)])
        .filter(g => g[1].length),
      L = G.flatMap(g => g[1]);
    const sx = el.scrollLeft;
    el.innerHTML = G.map(([n, l]) => `<h3>${n}</h3>${l.map(card).join('')}`).join('');
    el.querySelectorAll('canvas').forEach((c, i) => drawTrack(c, L[i]));
    el.scrollLeft = sx;
  }
  race(scroll) {
    const a = this.a,
      S = a.save,
      s = S.set,
      cup = s.mode === 'campionato';
    $('rTitle').textContent = this.split ? 'In due sullo stesso PC' : 'Scegli la gara';
    for (const b of $('rMode').children) {
      b.setAttribute('aria-pressed', b.dataset.m === s.mode);
      b.hidden = this.split && ['cronometro', 'duello'].includes(b.dataset.m);
    }
    if (this.split && ['cronometro', 'duello'].includes(s.mode)) {
      s.mode = 'gara';
      return this.race();
    }
    if (!cup) {
      const T = tracksFor(s.mode);
      if (!T.some(q => q.id === s.track)) s.track = T[0].id;
    }
    if (cup)
      $('rTracks').innerHTML = a.CUPS.map(
        c =>
          `<button data-c="${c.id}" aria-pressed="${c.id === this.cup}" style="grid-template-columns:1fr"><span>${c.jp}</span><b>` +
          `${c.name}</b><small>${c.tracks.length} gare: ${c.tracks.map(t => TRACKS.find(q => q.id === t).name).join(', ')}` +
          `${S.cups[c.id] ? `<br>Miglior risultato: ${S.cups[c.id]}° posto` : ''}</small></button>`
      ).join('');
    else this.cards($('rTracks'), s.track, s.mode);
    const t = TRACKS.find(q => q.id === s.track);
    $('rNote').textContent = cup
      ? NOTE.campionato
      : `` +
        (a.G.touch && s.mode === 'accelerazione'
          ? 'Un rettilineo, quattro corsie, gas e cambio in mano a te: tocca Marcia appena compare rossa.'
          : NOTE[s.mode]) +
        ` ${t.name}: ${t.sub}`;
    {
      const L = s.mode === 'cronometro' && !this.split ? a.lapLink(s.track, this.rev) : null;
      $('rDare').hidden = !L;
      if (L) $('rDare').textContent = `Sfida un amico col tuo ${clock(L.t)}`;
    }
    const few = ['accelerazione', 'streetx'].includes(s.mode);
    $('lLaps').hidden = !['gara', 'streetx'].includes(s.mode);
    $('lDiff').hidden = s.mode === 'cronometro';
    $('lNum').hidden = ['cronometro', 'duello'].includes(s.mode);
    $('oRev').parentElement.hidden = s.mode === 'accelerazione';
    $('lTraps').hidden = !['gara', 'campionato', 'inseguimento', 'furia'].includes(s.mode);
    $('oTraps').checked = s.traps !== false;
    for (const o of $('oNum').options) o.hidden = o.disabled = few && +o.value > 4;
    $('oRev').value = this.rev ? '1' : '0';
    $('oLaps').value = this.laps;
    $('oDiff').value = s.diff;
    $('oNum').value = few ? Math.min(4, s.num) : s.num;
    // la classe tiene conto dell'officina solo dove l'officina vale
    const cls = rate(S.car, this.split || s.mode === 'cronometro' ? null : S.up).cls;
    this.mine('car1', S.car, this.split ? 'Giocatore 1' : s.mode === 'cronometro' ? 'La tua auto, di serie' : `La tua auto, classe ${cls}`);
    $('car2').hidden = !this.split;
    if (this.split) this.mine('car2', S.car2, 'Giocatore 2');
    if (a.G.state === 'menu') this.preview();
    void scroll;
  }
  mine(id, k, who, swap = true) {
    const v = vehicle(k);
    $(id).innerHTML = `<div><small>${who}</small><b>${v.name}</b></div>${swap ? '<button class="alt">Cambia</button>' : ''}`;
  }

  // ---- garage
  cars() {
    const a = this.a,
      S = a.save,
      slot = this.slot || 'car',
      v = vehicle(this.pick || S[slot]),
      own = S.own.includes(v.id),
      race = a.G.state !== 'menu';
    $('cYen').textContent = `In tasca hai ${a.yen(S.yen)}. Si guadagna con le gare e con le consegne in città.`;
    const cx = $('cList').scrollLeft;
    $('cList').innerHTML = VEHICLES.map(q => {
      const o = S.own.includes(q.id);
      return (
        `<button data-v="${q.id}" class="${o ? 'own' : ''}" aria-pressed="${q.id === v.id}"><b>${q.name}</b><small>` +
        `${q.id === S[slot] ? 'In uso' : o ? 'Tua' : a.yen(q.price)}, classe ${rate(q.id, S.up).cls}</small></button>`
      );
    }).join('');
    {
      const c = own ? this.fixCost(v.id) : 0;
      $('cFix').hidden = c < 30;
      $('cFix').textContent = `Ripara la carrozzeria, ${a.yen(c)}`;
      $('cFix').disabled = S.yen < c;
    }
    $('cList').scrollLeft = cx;
    const K = rate(v.id, S.up),
      now = prepared(v.id, K.prep);
    $('cName').innerHTML = `<i class="cls cls${K.cls}" aria-label="Classe ${K.cls}">${K.cls}</i>${v.name} ${v.jp}`;
    $('cDesc').textContent = `${v.desc} ${DRIVE[v.d][0].toUpperCase()}${DRIVE[v.d].slice(1)}.`;
    const B = $('cBuy');
    B.textContent = v.id === S[slot] ? 'In uso' : own ? 'Usa questa' : `Compra, ${a.yen(v.price)}`;
    B.disabled = v.id === S[slot] || (!own && S.yen < v.price) || (race && a.G.state === 'race');
    const st = [
      ['Velocità', (now.v - 41) / 10.5],
      ['Scatto', (now.a - 9.5) / 7.5],
      ['Tenuta', (now.g - 13) / 8],
      ['Peso', v.m / 3],
      ['Turbo', now.t / 2.2]
    ];
    $('cStats').innerHTML = st
      .map(([n, x]) => `<div class="stat"><span>${n}</span><i><b style="width:${Math.round(Math.max(0.06, Math.min(1, x)) * 100)}%"></b></i></div>`)
      .join('');
    // stile: si prova sul modello, si paga solo quando si monta
    {
      const sig = cleanSig(S.mods[v.id]),
        t = this.try,
        now = t ? withPart(sig, t.k, t.n) : sig,
        g = grade(now),
        has = S.parts[v.id] || '',
        hov = v.id === 'zero';
      if (a.G.state === 'menu') a.show(v.id, now, this.part);
      this.skins(v.id, own);
      $('gStyle').hidden = !own;
      $('gVote').textContent = `Voto ${g.toFixed(1).replace('.', ',')}`;
      $('gBar').style.width = g * 10 + '%';
      const nx = COVERS.find(c => !S.covers.includes(c.id));
      $('gMag').textContent = !own
        ? 'Compra l’auto per elaborarla.'
        : !nx
          ? 'Sei stato su tutte le copertine.'
          : g >= nx.need
            ? `La rivista ${nx.name} vuole la tua auto: cerca la colonna viola nel mondo libero, ${nx.place}.`
            : `Con un voto di ${String(nx.need).replace('.', ',')} finisci sulla copertina di ${nx.name}, che paga ${a.yen(nx.pay)}.`;
      $('gStyle').innerHTML = KEYS.filter(k => !(hov && k === 'rims'))
        .map(
          k =>
            `<div class="st"><span>${PARTS[k][0]}</span><div>${PARTS[k]
              .slice(1)
              .map(([n, c], i) => {
                const o = i === 0 || has.includes(k + i);
                return (
                  `<button data-p="${k}" data-n="${i}" class="${o ? 'own' : ''}${t && t.k === k && t.n === i ? ' try' : ''}` +
                  `" aria-pressed="${level(sig, k) === i}">${n}<small>${level(sig, k) === i ? 'Montato' : o ? 'Tuo' : a.yen(c)}` +
                  `</small></button>`
                );
              })
              .join('')}</div></div>`
        )
        .join('');
      $('gTry').hidden = !t;
      if (t) {
        const c = PARTS[t.k][t.n + 1][1];
        $('gBuy').textContent = `Monta, ${a.yen(c)}`;
        $('gBuy').disabled = S.yen < c;
      }
    }
    for (const [id, k] of [
      ['gPaint', 'paint'],
      ['gNeon', 'neon']
    ])
      [...$(id).children].forEach((b, i) => b.setAttribute('aria-pressed', i === S[k]));
    $('gClass').innerHTML = this.standing(v, K);
    $('gUp').innerHTML = Object.entries(UPS)
      .map(([k, [n, d0]]) => {
        const l = S.up[k],
          c = a.COST[l],
          q = c === undefined ? null : rate(v.id, { ...S.up, [k]: l + 1 }),
          d = !q
            ? d0
            : q.cls !== K.cls
              ? `${d0}. Col prossimo livello passi in classe ${q.cls}`
              : q.p === K.p
                ? `${d0}. In gara sei già al limite della classe`
                : d0;
        return (
          `<div class="up"><span>${n} ${'●'.repeat(l)}${'○'.repeat(3 - l)}</span><small>${d}</small><button data-k="${k}" ` +
          `${c === undefined || S.yen < c ? 'disabled' : ''}>${c === undefined ? 'Al massimo' : a.yen(c)}</button></div>`
        );
      })
      .join('');
  }
  // dove sta l'auto nella sua classe, a parole e con una tacca
  standing(v, K) {
    const [a, b] = SPAN[K.cls],
      x = Math.round(100 * Math.max(0, Math.min(1, (b - K.p) / (b - a)))),
      m = missing(K),
      pct = n => (Math.ceil(n * 10) / 10).toFixed(1).replace('.', ','),
      next = m ? `Le manca l’${pct(m.by)}% sul giro per la classe ${m.cls}.` : 'È la classe più alta.',
      full = K.cut ? ' Il regolamento non la lascia andare più forte di così in questa classe.' : '';
    return (
      `<div class="stat"><span>Classe ${K.cls}</span><i><b style="width:${Math.max(4, x)}%"></b></i></div>` +
      `<p class="note">${v.name}: ${x < 34 ? 'fra le più lente' : x < 67 ? 'a metà' : 'fra le più veloci'} della classe ${K.cls}. ${next}${full}</p>`
    );
  }
  // livrea: la finitura e il disegno si comprano una volta, poi vanno su qualunque auto
  skins(id, own) {
    const a = this.a,
      S = a.save,
      cur = S.skins[id] || PLAIN,
      t = this.tryS,
      now = [...cur];
    if (t) now[t.k === 'p' ? 0 : 1] = t.n;
    a.G.showSkin = own ? now : null;
    $('gSkinB').hidden = !own;
    if (!own) return;
    const row = (k, L, i) =>
      L.map(([n, c, how], q) => {
        const o = owns(S, k, q),
          T = t && t.k === k && t.n === q;
        return (
          `<button data-k="${k}" data-n="${q}" class="${o ? 'own' : ''}${T ? ' try' : ''}" aria-pressed="${cur[i] === q}"` +
          `${c < 0 && !o ? ' disabled' : ''}>${n}<small>` +
          `${cur[i] === q ? 'In uso' : o ? 'Tua' : c < 0 ? how : a.yen(skinCost(L, q, S))}</small></button>`
        );
      }).join('');
    $('gSkin').innerHTML =
      `<div class="swf">${row('f', FINISH, 1)}</div><div class="swf">${row('p', PATTERN, 0)}</div>` +
      (now[0]
        ? `<div class="sw" aria-label="Secondo colore">` +
          TINTS.map(
            c => `<button data-c="${c}" style="background:${css(c)}" aria-label="Secondo colore" aria-pressed="${now[2] === c}">` + `</button>`
          ).join('') +
          `</div>`
        : '') +
      (t
        ? `<div class="acts" style="margin-bottom:14px"><button class="go" data-buy="1"` +
          `${S.yen < skinCost(t.k === 'p' ? PATTERN : FINISH, t.n, S) ? ' disabled' : ''}>Vernicia, ` +
          `${a.yen(skinCost(t.k === 'p' ? PATTERN : FINISH, t.n, S))}` +
          `</button><button class="alt" data-no="1">Lascia stare</button></div>`
        : '');
  }
  skin(d) {
    const a = this.a,
      S = a.save,
      id = this.pick,
      cur = [...(S.skins[id] || PLAIN)],
      put = () => {
        S.skins[id] = cur;
        a.store();
        this.sendProfile();
      };
    if (d.no) this.tryS = null;
    else if (d.c) {
      cur[2] = +d.c;
      put();
    } else if (d.buy) {
      const t = this.tryS,
        L = t.k === 'p' ? PATTERN : FINISH,
        c = skinCost(L, t.n, S);
      if (S.yen < c) return;
      S.yen -= c;
      S.skinOwn.push(t.k + t.n);
      cur[t.k === 'p' ? 0 : 1] = t.n;
      this.tryS = null;
      a.money();
      a.sound.ui('done');
      put();
    } else {
      const n = +d.n;
      if (owns(S, d.k, n)) {
        cur[d.k === 'p' ? 0 : 1] = n;
        this.tryS = null;
        put();
      } else this.tryS = this.tryS?.k === d.k && this.tryS.n === n ? null : { k: d.k, n };
    }
    this.cars();
  }
  fixCost(id) {
    return Math.ceil((this.a.save.dents[id] || []).reduce((a, b) => a + b, 0) * 24 * gift.mercato(this.a.save)) * 10;
  }
  buy() {
    const a = this.a,
      S = a.save,
      slot = this.slot || 'car',
      v = vehicle(this.pick);
    if (!S.own.includes(v.id)) {
      if (S.yen < v.price) return;
      S.yen -= v.price;
      S.own.push(v.id);
      a.money();
      a.sound.ui('done');
    }
    S[slot] = v.id;
    if (slot === 'car' && a.G.state !== 'race' && a.G.job !== 'pattuglia') {
      a.player.setKind(v.id);
      a.player.dmg = S.dents[v.id]?.slice() || null;
    }
    a.store();
    this.cars();
    this.sendProfile();
  }
  sendProfile() {
    if (this.a.net.on) this.a.net.profile(this.a.profile());
  }
  opts() {
    const a = this.a,
      s = a.save.set;
    $('sStation').value = s.station;
    $('sMusic').value = s.music;
    $('sFx').value = s.fx;
    $('sFast').checked = s.fast;
    $('sLens').checked = s.lens;
    $('sShake').checked = s.shake;
    $('sBody').checked = s.body !== false;
    $('sLine').value = s.line;
    $('sQual').value = s.q;
    $('sTop').value = s.top;
    $('sFps').textContent = a.info();
    showBackup();
    $('dText').textContent = a.diag();
    $('dMsg').textContent = '';
    for (const b of $('tKind').children) b.setAttribute('aria-pressed', b.dataset.w === (s.steer || 'leva'));
    $('tGas').checked = s.gas !== false;
    $('sAid').value = String(s.aid);
    $('tSens').value = s.sens;
    $('tSize').value = s.tSize;
    $('tLeft').checked = !!s.lefty;
    $('tVib').checked = s.vibra !== false;
    $('tFull').checked = s.full !== false;
    $('lFull').hidden = !a.shell.can;
  }

  // ---- online
  invite(code) {
    this.stack = ['home'];
    this.show('online');
    $('nCode').value = code;
    this.netMsg(`Ti hanno invitato nella stanza ${code}. Scrivi il tuo nome e premi Entra.`);
    $('nName').focus({ preventScroll: true });
  }
  netMsg(t) {
    $('nMsg').textContent = t;
  }
  err(e) {
    const k = e?.message || e?.type || '';
    return (
      {
        noroom: 'Non trovo questa stanza. Controlla il codice, e che chi l’ha creata sia ancora collegato.',
        'peer-unavailable': 'Non trovo questa stanza. Controlla il codice.',
        full: `La stanza è piena: al massimo ${MAX} giocatori.`,
        version: 'Avete versioni diverse del gioco. Ricaricate la pagina tutti e due.',
        norct: 'Qui i collegamenti diretti sono bloccati. Per giocare online apri il gioco su dantelerario.github.io/yako.',
        lib: 'Non riesco a caricare il servizio online. Controlla la connessione, oppure apri il gioco su dantelerario.github.io/yako.'
      }[k] || 'Il collegamento non riesce. Riprova fra poco o da un’altra rete.'
    );
  }
  busy(b, t) {
    for (const id of ['nHost', 'nJoin']) $(id).disabled = b;
    if (t) this.netMsg(t);
  }
  async host() {
    this.busy(true, 'Apro la stanza…');
    this.lset.track = this.a.save.set.track;
    try {
      await this.a.net.host(this.a.profile(), this.lset);
      this.netMsg('');
      this.stack = ['home', 'online'];
      this.show('lobby');
    } catch (e) {
      this.netMsg(this.err(e));
    }
    this.busy(false);
  }
  // la classifica è già aperta quando l'host se ne va: cambia solo quello che si può fare dopo
  lone(why) {
    $('eSub').textContent += ` ${why}`;
    $('eNext').textContent = 'Riapri la stanza';
    $('eMenu').textContent = 'Esci dalla stanza';
  }
  // riapre una stanza rimasta senza host: chi arriva primo la crea, gli altri trovano il codice già preso ed entrano
  async reopen(set, code) {
    const { net } = this.a,
      p = this.a.profile();
    if (set) this.lset = { ...this.lset, ...set };
    this.stack = ['home'];
    this.show('online');
    this.busy(true, 'Riapro la stanza…');
    let err = null;
    for (let k = 0; k < 4 && !net.on; k++) {
      try {
        await net.host(p, this.lset, code);
      } catch (e) {
        err = e;
        if (e?.type === 'unavailable-id') await net.join(code, p).catch(q => (err = q));
        else break;
        if (!net.on) await new Promise(r => setTimeout(r, 900));
      }
    }
    this.busy(false);
    if (!net.on) return this.netMsg(this.err(err));
    this.netMsg('');
    this.stack = ['home', 'online'];
    this.show('lobby');
  }
  async join(code) {
    code = String(code).trim().toUpperCase();
    if (!/^[A-Z0-9]{4}$/.test(code)) return this.netMsg('Il codice ha quattro caratteri, per esempio K7QX.');
    this.busy(true, `Entro nella stanza ${code}…`);
    try {
      await this.a.net.join(code, this.a.profile());
      this.netMsg('');
      this.stack = ['home', 'online'];
      this.show('lobby');
    } catch (e) {
      this.netMsg(this.err(e));
    }
    this.busy(false);
  }
  push() {
    this.a.net.set = { ...this.lset };
    this.a.net.lobby();
    this.lobby();
    this.preview();
  }
  link() {
    const l = location;
    return (
      (/github\.io|localhost|127\.0\.0\.1/.test(l.hostname) ? l.origin + l.pathname : 'https://dantelerario.github.io/yako/') + '#' + this.a.net.code
    );
  }
  copy() {
    const b = $('lCopy');
    if (this.a.G.touch && navigator.share) {
      navigator.share({ title: 'Yakō', text: `Corri con me su Yakō, stanza ${this.a.net.code}`, url: this.link() }).catch(() => {});
      return;
    }
    const done = t => {
      b.textContent = t;
      setTimeout(() => {
        b.textContent = 'Copia il link';
      }, 2200);
    };
    navigator.clipboard
      ?.writeText(this.link())
      .then(() => done('Copiato'))
      .catch(() => done(this.link()));
  }
  lobby() {
    const n = this.a.net;
    if (!n.on || this.cur !== 'lobby') return;
    const host = n.role === 'host',
      s = n.set || this.lset;
    if (!host && TRACKS.some(t => t.id === s.track)) {
      const ch = this.lset.track !== s.track || this.lset.rev !== s.rev;
      this.lset = { ...this.lset, ...s };
      if (ch) this.preview();
    }
    $('lCode').textContent = n.code;
    if (this.a.G.touch && navigator.share) $('lCopy').textContent = 'Invita amici';
    $('lCrew').innerHTML = n.players
      .map(
        (p, i) =>
          `<li><i style="background:${css(p.paint)};box-shadow:0 0 10px ${css(p.neon)}"></i><b>${esc(p.name)}` +
          `${p.id === n.me ? ' (tu)' : ''}</b><span>${esc(vehicle(p.veh).name)}${i === 0 ? ', host' : ''}</span></li>`
      )
      .join('');
    $('lNote').textContent = host
      ? n.players.length < 2
        ? 'Manda il codice o il link agli amici. Tieni il gioco aperto: se lo chiudi, la gara finisce per tutti.'
        : `Siete in ${n.players.length}. Quando siete pronti, premi Via.`
      : n.live === 'gara'
        ? 'C’è una gara in corso. Aspetta qui: entri alla prossima.'
        : 'Decide l’host. Intanto puoi cambiare auto.';
    const town = ['citta', 'guardie'].includes(this.lset.mode),
      md = town ? 'gara' : this.lset.mode;
    if (this.lset.mode === 'guardie')
      $('lNote').textContent =
        n.players.length < 2
          ? 'Per guardie e ladri serve almeno un altro giocatore: manda il link.'
          : 'In città, quattro minuti. I ladri raccolgono i sacchi, le guardie li bloccano con le volanti. A ogni partita i ruoli girano.';
    this.cards($('lTracks'), this.lset.track, md);
    $('lTr').hidden = !['gara', 'inseguimento'].includes(md);
    $('lTrap').value = this.lset.traps === false ? '0' : '1';
    $('lTrap').disabled = !host;
    $('lRev').parentElement.hidden = md === 'accelerazione';
    $('lLap').parentElement.hidden = town || ['accelerazione', 'inseguimento'].includes(md);
    $('lAi').parentElement.hidden = $('lDif').parentElement.hidden = $('lCars').parentElement.hidden = town;
    if (town) $('lTr').hidden = $('lRev').parentElement.hidden = true;
    for (const [id, k] of [
      ['lMode', 'mode'],
      ['lRev', 'rev'],
      ['lLap', 'laps'],
      ['lAi', 'ai'],
      ['lDif', 'diff'],
      ['lCars', 'cars']
    ]) {
      $(id).value = k === 'rev' ? (this.lset.rev ? '1' : '0') : String(this.lset[k]);
      $(id).disabled = !host;
    }
    $('lGo').hidden = !host;
    $('lTracks').hidden = town;
    {
      const boss = n.players[0]?.veh || this.a.save.car,
        how = town ? 'libere' : this.lset.cars;
      if (how === 'uguali') this.mine('car3', boss, 'Si corre tutti con questa', false);
      else this.mine('car3', this.a.save.car, how === 'classe' ? `La tua auto, preparata per la classe ${rate(boss).cls}` : 'La tua auto');
    }
  }

  pause(on) {
    $('pause').hidden = !on;
    if (on) {
      const a = this.a,
        G = a.G;
      $('pMusic').value = a.save.set.music;
      $('pFx').value = a.save.set.fx;
      $('bAgain').hidden = G.state !== 'race' || a.net.on || !!G.champ;
      $('bPhoto').hidden = a.net.on;
      $('bMap').hidden = !a.canMap();
      $('bMode').hidden = G.state !== 'city' || a.net.on;
      $('bCars').hidden = G.state === 'race' || G.job === 'guardie';
      $('bDare').hidden = !(G.state === 'race' && G.cfg.mode === 'cronometro' && a.lapLink(G.cfg.track, !!G.cfg.rev));
      $('bRadio').textContent = 'Cambia radio';
      $('bBack').focus({ preventScroll: true });
    } else {
      for (const k of SCR) $(k).hidden = true;
      this.cur = null;
    }
  }
  cover(c, ok) {
    $('kSub').textContent = `${c.name}, in edicola da domani. Compenso ${this.a.yen(c.pay)}.`;
    const b = $('kOk'),
      s = $('kSave');
    b.textContent = 'Incassa e riparti';
    try {
      s.href = $('kCan').toDataURL('image/jpeg', 0.9);
      s.download = `yako-${c.id}.jpg`;
      s.hidden = false;
    } catch {
      s.hidden = true;
    }
    b.onclick = () => {
      $('cover').hidden = true;
      ok();
    };
    $('cover').hidden = false;
    b.focus({ preventScroll: true });
  }
  // esito di una manche di duello
  // manda un link: foglio di condivisione sul telefono, appunti sul PC
  send(btn, o) {
    if (!o) return;
    const was = btn.textContent;
    if (this.a.G.touch && navigator.share) {
      navigator.share({ title: 'Yakō', text: `Ho girato in ${clock(o.t)}. Riesci a battermi?`, url: o.url }).catch(() => {});
      return;
    }
    const done = t => {
      btn.textContent = t;
      setTimeout(() => {
        btn.textContent = was;
      }, 2600);
    };
    (navigator.clipboard ? navigator.clipboard.writeText(o.url) : Promise.reject())
      .then(() => done('Link copiato'))
      .catch(() => {
        prompt('Copia il link della sfida', o.url);
      });
  }
  duel(o) {
    $('eTitle').textContent = o.title;
    $('eSub').textContent = o.track ? `${o.track.d.name}${o.track.rev ? ' al contrario' : ''}. ${o.text}` : o.text;
    $('rTable').innerHTML = '';
    $('eRep').hidden = !o.replay;
    $('eNext').textContent = o.next;
    $('eMenu').textContent = o.other || 'Cambia gara';
    $('results').hidden = false;
    $('eNext').focus({ preventScroll: true });
  }
  results(rows, o) {
    const a = this.a,
      me = o.me || 'me',
      c = o.champ,
      out = rows.some(r => r.out),
      lead = rows[0]?.t || 0;
    $('eTitle').textContent = o.pos === 1 ? 'Hai vinto!' : `${o.pos}° posto`;
    $('eSub').textContent =
      `${o.track.d.name}${o.track.rev ? ' al contrario' : ''}. Premio ${a.yen(o.prize)}` +
      `${o.fame ? ` e ${pt(o.fame)} di fama` : ''}.${o.note ? ' ' + o.note : ''}`;
    if (o.lone)
      $('eSub').textContent = o.cut
        ? `${o.track.d.name}. ${o.lone} Questa è la classifica in quel momento, senza premi.`
        : `${$('eSub').textContent} ${o.lone}`;
    if (o.mode === 'furia') {
      const m = furyMedal(rows.find(r => r.id === me)?.pts || 0, a.G.cfg.diff);
      $('eTitle').textContent = m ? `${{ oro: 'Oro!', argento: 'Argento', bronzo: 'Bronzo' }[m]}` : 'Niente medaglia';
    }
    $('eRep').hidden = !o.replay;
    const M = o.mode;
    $('rTable').innerHTML =
      M === 'furia'
        ? rows
            .map(
              r =>
                `<tr class="${r.id === me || r.id === 'me2' ? 'me' : ''}"><td>${r.pos}</td><td>${esc(r.name)}<small>` +
                `${esc(vehicle(r.veh).name)}</small></td><td>${r.pts} ` +
                `${r.ai ? (r.pts === 1 ? 'colpo riuscito' : 'colpi riusciti') : 'fuori'}</td></tr>`
            )
            .join('')
        : M === 'derapata' || M === 'accelerazione'
          ? rows
              .map(
                r =>
                  `<tr class="${r.id === me || r.id === 'me2' ? 'me' : ''}"><td>${r.pos}</td><td>${esc(r.name)}<small>` +
                  `${esc(vehicle(r.veh).name)}</small></td><td>` +
                  (M === 'derapata' ? pt(r.pts) : r.t ? `${r.est ? 'circa ' : ''}${r.t.toFixed(2).replace('.', ',')} s` : '') +
                  `</td><td>${M === 'derapata' ? '' : r.vmax ? Math.round(r.vmax * 3.78) + ' km/h' : ''}</td></tr>`
              )
              .join('')
          : rows
              .map(
                r =>
                  `<tr class="${r.id === me || r.id === 'me2' ? 'me' : ''}"><td>${r.pos}</td><td>${esc(r.name)}<small>` +
                  `${esc(vehicle(r.veh).name)}</small></td><td>` +
                  (out || r.out
                    ? r.out
                      ? 'fuori a ' + clock(r.out)
                      : rows.filter(q => !q.out).length < 2
                        ? 'ultimo rimasto'
                        : 'ancora in gara'
                    : r.pos === 1
                      ? (r.est ? 'circa ' : '') + clock(r.t)
                      : (r.est ? 'circa ' : '') + '+' + Math.max(0, r.t - lead).toFixed(2)) +
                  `</td><td>${c ? '+' + (POINTS[r.pos - 1] || 0) : r.best ? clock(r.best) : ''}</td></tr>`
              )
              .join('');
    let next = a.net.on ? (a.net.role === 'host' ? 'Torna alla stanza' : 'Aspetta nella stanza') : o.next || 'Ancora una';
    if (c) {
      const t = [...c.pts].sort((x, y) => y[1] - x[1]),
        name = id => (rows.find(r => r.id === id) || {}).name || id,
        p = t.findIndex(x => x[0] === 'me') + 1,
        last = c.i === c.cup.tracks.length - 1;
      $('eSub').textContent += ` ${c.cup.name}, gara ${c.i + 1} di ${c.cup.tracks.length}. Classifica: ${t
        .slice(0, 4)
        .map(([id, q], i) => `${i + 1}. ${name(id)} ${q}`)
        .join(', ')}.`;
      next = last ? 'Fine' : 'Prossima gara';
      if (last) {
        const S = a.save,
          b = S.cups[c.cup.id];
        if (!b || p < b) S.cups[c.cup.id] = p;
        const pr = [6000, 3000, 1500][p - 1] || 500;
        S.yen += pr;
        a.money();
        a.store();
        $('eTitle').textContent = p === 1 ? `${c.cup.name}: è tua!` : `${c.cup.name}: ${p}° in classifica`;
        $('eSub').textContent += ` Premio finale ${a.yen(pr)}.`;
        a.sound.ui('done');
      }
    }
    if (o.lone) next = 'Riapri la stanza';
    $('eNext').textContent = next;
    $('eMenu').textContent = a.net.on || o.lone ? 'Esci dalla stanza' : c ? 'Abbandona' : a.special() ? 'Torna alla carriera' : 'Cambia gara';
    $('results').hidden = false;
    $('eNext').focus({ preventScroll: true });
  }
}
const rise = id => {
  const y = getTrack(id).main.y;
  return Math.round(Math.max(...y) - Math.min(...y));
};
export function drawTrack(c, d) {
  const g = c.getContext('2d'),
    T = getTrack(d.id),
    o = T.outline(150),
    xs = o.map(p => p[0]),
    zs = o.map(p => p[1]),
    x0 = Math.min(...xs),
    x1 = Math.max(...xs),
    z0 = Math.min(...zs),
    z1 = Math.max(...zs),
    W = c.width,
    k = (W - 34) / Math.max(x1 - x0, z1 - z0),
    P = (x, z) => [W / 2 + (x - (x0 + x1) / 2) * k, W / 2 + (z - (z0 + z1) / 2) * k];
  g.clearRect(0, 0, W, W);
  g.lineJoin = 'round';
  const go = (w, s) => {
    g.lineWidth = w;
    g.strokeStyle = s;
    g.beginPath();
    o.forEach((p, i) => {
      const q = P(...p);
      i ? g.lineTo(...q) : g.moveTo(...q);
    });
    g.closePath();
    g.stroke();
  };
  const D = DISTRICTS[d.key];
  go(17, css(D.pal[0]));
  go(9, '#0b0c12');
  for (const q of T.cuts) {
    g.lineWidth = 5;
    g.strokeStyle = '#ffe04a';
    g.beginPath();
    for (let i = 0; i < q.r.n; i++) {
      const p = P(q.r.x[i], q.r.z[i]);
      i ? g.lineTo(...p) : g.moveTo(...p);
    }
    g.stroke();
  }
  const a = P(...o[0]);
  g.fillStyle = '#f6ecd9';
  g.beginPath();
  g.arc(a[0], a[1], 8, 0, 7);
  g.fill();
  if (d.land) {
    const M = T.main,
      n = 60,
      y = [];
    for (let i = 0; i <= n; i++) y.push(M.y[M.at(Math.round((i / n) * M.n))]);
    const lo = Math.min(...y),
      hi = Math.max(...y),
      W = c.width,
      H = c.height;
    g.fillStyle = 'rgba(127,247,224,.22)';
    g.beginPath();
    g.moveTo(8, H - 4);
    y.forEach((v, i) => g.lineTo(8 + (i / n) * (W - 16), H - 8 - ((v - lo) / Math.max(hi - lo, 20)) * 34));
    g.lineTo(W - 8, H - 4);
    g.fill();
  }
}
