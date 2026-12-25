// Avvio di una gara: griglia, avversari, auto e suoi rumori.

import { View } from './cameras.js';
import { CLASSES, fit, rate } from './classes.js';
import { clamp, rng } from './config.js';
import { bolted, coach, count, isMine, onChain, onFinish, onLap, onLaunch, onOut, onTrap, tip, toast } from './events.js';
import { gift } from './fame.js';
import { onEnd } from './finale.js';
import { beginFirst, firstGrid } from './first.js';
import { audio, clearRun, flip, hitFx, kit, pads, setViews } from './flow.js';
import { RaceHud } from './hud.js';
import { randomSkin } from './livery.js';
import { cleanName } from './net.js';
import { BOSSES, Race, clock, rivals } from './race.js';
import { resume } from './rejoin.js';
import { NEONS, PAINTS, ghostKey, profile, save, sigOf } from './save.js';
import { lesson } from './school.js';
import { raceSong } from './score.js';
import { $, G, my, net, p2, player, ram, replay, school, sound, tape, weather } from './state.js';
import { splash1 } from './town.js';
import { getTrack } from './tracks.js';
import { TrackView } from './trackview.js';
import { closeRoads } from './traffic.js';
import { vehicle } from './vehicles.js';

// Officina e classi. I potenziamenti valgono da soli contro il computer: non in cronometro, nelle sfide via link,
// nella gara del giorno, a scuola e in due sullo stesso schermo. Fuori dalla carriera i rivali corrono nella classe di chi gioca.
function prepare(c, me, ai, seed) {
  const plain = c.mode === 'cronometro' || c.dare || c.today || c.lesson,
    L = me.map(m => rate(m.veh, plain || c.split ? null : save.up));
  if (!plain && !c.split) me[0].prep = L[0].prep;
  if (plain || c.career !== undefined) return;
  const cls = CLASSES[Math.min(...L.map(q => CLASSES.indexOf(q.cls)))],
    u = rng(G.champ ? 5 + G.champ.cup.tracks.length : seed + 77);
  for (const a of ai) a.prep = fit(a.veh, cls, u());
}

// c: { mode, track, rev, laps, diff, num, split, grid?, at?, seed }
export function startRace(c) {
  audio();
  sound.ui('ok');
  const TR = getTrack(c.track, c.rev);
  if (c.mode === 'duello') c = { ...c, laps: 1, num: 2, split: false, traps: false };
  else if (c.mode === 'derapata') c = { ...c, laps: c.laps || (TR.land ? 1 : TR.d.laps) };
  else if (c.mode === 'accelerazione') c = { ...c, rev: false, laps: 1, num: Math.min(4, c.num) };
  else if (c.mode === 'streetx') c = { ...c, num: Math.min(4, c.num) };
  else if (c.mode === 'furia') c = { ...c, laps: 99, num: Math.max(4, c.num || 6) };
  c = { traps: save.set.traps, ...c };
  if (c.mode !== 'duello' || !c.leg) G.leg = null;
  G.cfg = c;
  const seed = c.seed || (Math.random() * 1e9) | 0;
  {
    const W = TR.land
      ? ['pioggia', 'temporale', 'nebbia', 'pioggerella', 'pioggia']
      : ['pioggia', 'temporale', 'nebbia', 'allagata', 'pioggerella', 'pioggia'];
    weather.start(c.mode === 'cronometro' ? 'pioggia' : W[seed % W.length]);
  }
  const R = rng(seed);
  let entries = c.grid;
  if (!entries) {
    const me = [{ ...profile(), name: save.name ? cleanName(save.name) : c.split ? 'Giocatore 1' : 'Tu', id: 'me', kind: 'human' }];
    if (c.split)
      me.push({
        name: 'Giocatore 2',
        veh: save.car2,
        sig: sigOf(save.car2),
        paint: PAINTS[(save.paint + 3) % PAINTS.length],
        neon: NEONS[(save.neon + 1) % 6],
        id: 'me2',
        kind: 'human'
      });
    const boss = c.mode === 'duello' && BOSSES[c.track];
    const first = c.lesson?.k === 'prima';
    if (c.lesson && !first) Object.assign(me[0], { veh: c.lesson.veh, sig: '0000000', skin: null, paint: 0xe8e6df });
    const rivalN = c.career !== undefined && c.mode !== 'duello' ? my.diary.night : null;
    const ai = first
      ? firstGrid()
      : c.lesson
        ? school.grid(c.lesson)
        : c.mode === 'cronometro'
          ? []
          : boss
            ? [
                {
                  name: boss[0],
                  veh: boss[1],
                  paint: boss[2],
                  level: boss[3] * (c.diff === 'facile' ? 1.09 : 1),
                  neon: 0xff3b2a,
                  sig: '2213023',
                  kind: 'ai',
                  id: 'ai0'
                }
              ]
            : G.champ
              ? G.champ.rivals
              : rivals(Math.max(0, c.num - me.length), [], R, c.diff);
    if (rivalN && ai.length) {
      const q = ai.findIndex(a => a.name === rivalN.who);
      if (q > 0) ai[q].name = 'Il cugino di ' + ai[q].name;
      Object.assign(ai[0], {
        name: rivalN.who,
        veh: rivalN.veh,
        paint: rivalN.paint,
        level: rivalN.who === 'Yakō' ? 1.045 : 1.025,
        neon: rivalN.who === 'Yakō' ? 0x7ff7e0 : 0xff3b2a
      });
    }
    for (const a of ai) if (!a.skin && a.name !== 'Yakō') a.skin = randomSkin(R, 0.55);
    prepare(c, me, ai, seed);
    entries = boss && c.leg ? [...me, ...ai] : [...ai, ...me];
  }
  flip(() => {
    clearRun();
    G.state = 'race';
    G.paused = false;
    my.menus.hide();
    const T = getTrack(c.track, c.rev);
    my.tv = new TrackView(my.scene, T, ['duello', 'derapata'].includes(c.mode));
    my.tv.onBolt = bolted;
    if (T.land) {
      const g = T.grid(0);
      my.land.update(g.x, g.z, 330, 99);
    }
    closeRoads(T);
    my.people.track = T.land ? null : T;
    for (const e of entries) {
      if (e.id === 'me' || (net.on && e.id === net.me)) e.vehicle = player;
      else if (e.id === 'me2') e.vehicle = p2;
      else delete e.vehicle;
      my.fleet.kind(vehicle(e.veh).id, e.sig);
    }
    const race = (G.race = new Race({
      ...c,
      seed,
      entries,
      perk: net.on ? null : { scatto: gift.scatto(save) },
      client: net.role === 'guest',
      startAt: c.at ? (net.now() - c.at) / 1000 : -4.4,
      cb: {
        count,
        trap: onTrap,
        launch: onLaunch,
        chain: onChain,
        ko: r => {
          my.hud.toast(isMine(r) ? 'L’hai seminato!' : 'Ti ha seminato', isMine(r) ? 'cash' : 'bad');
          sound.ui(isMine(r) ? 'done' : 'late');
        },
        lap: onLap,
        finish: onFinish,
        out: onOut,
        end: onEnd,
        fall: r => {
          ram.fell(r);
          if (r.v.sunk) splash1(r.v);
          if (isMine(r)) {
            my.hud.toast(r.v.sunk ? 'In acqua!' : 'Fuori pista!', 'bad');
            sound.ui('late');
            for (const w of my.views) if (w.r === r) w.snap = true;
          }
        },
        bump: (a, b, k) => {
          ram.touch(a, b, k);
          const l = a.v.remote && b.v.remote ? null : a;
          if (l) {
            const d = Math.min(...my.views.map(w => Math.hypot(a.v.pos.x - w.v.pos.x, a.v.pos.z - w.v.pos.z)));
            if (d < 30) {
              sound.crash(k * (1 - d / 40));
              for (const w of my.views) if (w.v === a.v || w.v === b.v) w.shake = Math.min(1, w.shake + k * 0.05);
            }
          }
        }
      }
    }));
    const mine = race.racers.filter(r => r.v === player || (c.split && r.v === p2)).sort((a, b) => (a.v === player ? -1 : 1));
    for (const r of race.racers) if (!r.v.remote) wireCar(r.v, r);
    setViews(
      mine.map((r, i) => {
        const v = new View(i, r.v);
        v.r = r;
        v.intro = false;
        v.mode = i ? (save.set.viewRace2 ?? save.set.viewRace) : save.set.viewRace;
        return v;
      })
    );
    my.rhs = mine.map(r => new RaceHud($('rhs'), r));
    if (!net.on) {
      ram.start(race, save, r => isMine(r));
      replay.start(race);
      tape.start(race, save, my.views.length < 2 && !['cronometro', 'accelerazione', 'scuola'].includes(c.mode));
      if (!c.lesson)
        for (const r of mine) {
          r.v.pull = gift.scia(save);
          r.v.tough = gift.corazza(save);
        }
      if (c.lesson?.k === 'prima') {
        beginFirst(race, mine[0]);
        $('hud').classList.add('test');
      } else if (c.lesson) {
        school.start(race, c.lesson, mine[0]);
        $('hud').classList.add('test');
      }
    }
    kit(true);
    $('hud').classList.add('racing', 'on');
    pads(!c.split);
    coach();
    $('view').focus({ preventScroll: true });
    if (!T.land) my.traffic.populate(player.pos.x, player.pos.z);
    my.hud.track = T;
    if (c.mode === 'cronometro') {
      my.rec = { cur: [], t: 0, best: null, rival: c.dare || null };
      try {
        const g = JSON.parse(localStorage.getItem(ghostKey(T)));
        if (g && Array.isArray(g.d)) {
          my.rec.best = g;
          my.ghost.show(g.veh);
        }
        if (my.rec.rival) my.ghost.show(vehicle(my.rec.rival.veh).id);
      } catch {
        /* nessun fantasma salvato */
      }
    }
    raceSong(c.track);
    if (c.lesson?.k !== 'prima')
      my.hud.say(
        c.lesson ? c.lesson.name : T.d.name,
        {
          scuola: c.lesson && ((G.touch && c.lesson.tch) || c.lesson.how),
          furia: 'Due minuti. Spingili contro i muri, nel traffico o nel vuoto: ogni rivale fuori ti ricarica il turbo.',
          inseguimento: 'Chi è ultimo quando scade il tempo è fuori.',
          cronometro: c.dare ? `${c.dare.name} ha girato in ${clock(c.dare.t)}. Il fantasma è il suo.` : 'Un giro, da solo, contro il tuo fantasma.',
          derapata: 'Tieni la derapata: più dura, più vale. Contro il muro la perdi.',
          accelerazione: G.touch
            ? 'Destra e sinistra cambiano corsia. Tocca Marcia appena compare rossa.'
            : 'Sinistra e destra cambiano corsia. Cambia marcia con {shift} quando entri nel rosso.',
          streetx: 'Niente turbo: contano solo staccate e traiettorie.',
          duello: c.leg
            ? 'Seconda manche: ora stai davanti tu. Seminala.'
            : `Contro ${entries.find(e => e.id === 'ai0')?.name}. Prima manche: parti dietro, non farti staccare.`
        }[c.mode] || T.d.sub,
        5200
      );
    if (c.again) return resume(race, c.again);
    const had = save.tips.gara;
    tip(c.mode);
    if (had && tape.max && !c.lesson) tip('nastro');
  });
}
export function wireCar(v, r) {
  const near = () => {
    let d = 1e9;
    for (const w of my.views) if (w.v) d = Math.min(d, Math.hypot(w.v.pos.x - v.pos.x, w.v.pos.z - v.pos.z));
    return d;
  };
  v.onHit = (k, kind, nx, nz) => {
    const d = near();
    if (d < 32) hitFx(v, k * (1 - d / 40), false, kind, nx, nz);
    if (r && G.race && !net.on) ram.crash(r, k, kind);
  };
  v.onLand = (k, air) => {
    const d = near();
    if (d < 40) {
      sound.burst(0.22, 'lowpass', 700, 0.8, clamp(k / 26, 0.06, 0.4) * (1 - d / 45), 120);
      if (k > 5)
        my.fx.streaks.sparks(
          Math.min(26, (k * 2) | 0),
          v.pos.x - Math.sin(v.yaw) * v.S.hl * 0.8,
          v.gy + 0.12,
          v.pos.z - Math.cos(v.yaw) * v.S.hl * 0.8,
          -Math.sin(v.yaw),
          -Math.cos(v.yaw),
          v.vel.x,
          v.vel.z,
          v.gy + 0.02,
          0.7
        );
      for (let i = 0; i < 14; i++)
        my.spray.emit(
          v.pos.x + (Math.random() - 0.5) * 2.2,
          v.gy + 0.15,
          v.pos.z + (Math.random() - 0.5) * 3,
          v.vel.x * 0.3 + (Math.random() - 0.5) * 7,
          1.5 + Math.random() * 2.5,
          v.vel.z * 0.3 + (Math.random() - 0.5) * 7,
          0.34,
          0.55
        );
    }
    for (const w of my.views)
      if (w.v === v) {
        w.shake = Math.min(1, w.shake + k * 0.022);
        if (air > 0.75 && r) toast(w, `Volo di ${(air * Math.abs(v.speed)).toFixed(0)} metri`, 'good');
      }
  };
  v.onShift = q => {
    if (near() > 2) return;
    if (v === player) {
      if (q > 0) my.street.hit('cambio', 25);
      school.shifted(q);
    }
    if (q > 0) {
      sound.tone(1320, 0.07, 0.07, 'square', 1760);
      for (const w of my.views)
        if (w.v === v) {
          w.shift = 0.7;
          w.shiftQ = 1;
        }
    } else if (q < 0) {
      sound.burst(0.09, 'bandpass', 900, 3, 0.1);
      for (const w of my.views)
        if (w.v === v) {
          w.shift = 0.5;
          w.shiftQ = -1;
        }
    }
  };
  v.onPad = kind => {
    const d = near();
    if (d < 30) sound.burst(kind ? 0.35 : 0.5, kind ? 'highpass' : 'bandpass', kind ? 1800 : 700, 1, 0.22 * (1 - d / 32), kind ? 5200 : 3200);
  };
}
export function startLesson(id) {
  const L = lesson(id);
  if (!L) return;
  G.champ = null;
  G.won = false;
  my.screens.tab = 'scuola';
  startRace({
    mode: 'scuola',
    lesson: L,
    track: L.track,
    rev: false,
    laps: 99,
    diff: L.k === 'ko' ? 'facile' : 'media',
    num: 1,
    split: false,
    traps: false,
    seed: 0
  });
}
