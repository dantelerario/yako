// Avvio, comandi, ciclo di simulazione e disegno.

import { Atlas } from './atlas.js';
import { rescue, toggleAuto } from './autopilot.js';
import { View, glide, keepOut } from './cameras.js';
import { CarFx } from './carfx.js';
import { carMaterial } from './cars.js';
import { bakeNeon, buildCity } from './city.js';
import { QUALITY, clamp } from './config.js';
import { callBlock, crowd, ranOver, release, shiftOver } from './cops.js';
import { fromHash } from './dare.js';
import { atDen, leaveDen, openMap, travel } from './den.js';
import { Diag } from './diag.js';
import { Diary, NIGHTS } from './diary.js';
import { knocked, raceKit } from './events.js';
import { closePhoto, coverSpot, film, filmCam, openPhoto, photo, playReplay, stopReplay } from './film.js';
import { aside, finishRace, lapLink, nextRace, openDare, startCup } from './finale.js';
import { Fleet, Ghost } from './fleet.js';
import { audio, earn, fail, goBack, hitFx, pause, quit, resize, restoreSong, setTouch, subtitle, toLobby } from './flow.js';
import { Flyers } from './flyers.js';
import { Beacon, Spray, buildSteam } from './fx.js';
import { startLesson, startRace } from './grid.js';
import { buildGround } from './ground.js';
import { Hud, yen } from './hud.js';
import { Land } from './land.js';
import { RADARS, REDS } from './law.js';
import { KOBAN, alleys, districtAt, nodes, roads, special } from './layout.js';
import { IdealLine } from './line.js';
import { cleanSkin } from './livery.js';
import { Menus } from './menus.js';
import { Motes } from './motes.js';
import { Nav } from './nav.js';
import { MAX, cleanName, follow, pack } from './net.js';
import { PHRASES, addMate, gone, heistEnd, heistMsg, hostStart, phrase } from './online.js';
import { People } from './people.js';
import { Photo } from './photo.js';
import { BODY } from './player.js';
import { Post } from './post.js';
import { draw, emitSpray } from './render.js';
import { Clip, give } from './replay.js';
import { Gates, spots } from './roam.js';
import { COST, CUPS, NEONS, PAINTS, merge, profile, save, sigOf, store } from './save.js';
import { Screens } from './screens.js';
import { U } from './shaders.js';
import { Shell } from './shell.js';
import { SHOTS } from './shots.js';
import * as Sky from './sky.js';
import { TRACKS as SONGS } from './sound.js';
import {
  $,
  G,
  TEST,
  beacons,
  block,
  calm,
  coarse,
  courier,
  flash,
  focus,
  input,
  law,
  line,
  mates,
  my,
  net,
  p2,
  patrol,
  player,
  police,
  ram,
  reflex,
  replay,
  roam,
  school,
  sound,
  tape,
  taxi,
  weather
} from './state.js';
import { DARUMA, DENS, FEATS, RIGS, Street } from './street.js';
import * as Tex from './textures.js';
import { Touch } from './touch.js';
import { crossingYield, roamAct, simCity, startCity } from './town.js';
import { TRACKS, getTrack } from './tracks.js';
import { TrackView } from './trackview.js';
import { Traffic, closeRoads } from './traffic.js';
import { COVERS, cleanSig } from './tuning.js';
import { VEHICLES, vehicle } from './vehicles.js';
import { SKY, floodMarks } from './weather.js';
import { inCity, loops, terrain } from './world.js';
import * as THREE from 'three';

let rain;
let splash;
let carMat;
let qName;
let fps = 60;
player.up = save.up;
player.setKind(save.car);
let atlas = null;
let sendT = 0;
let lastHorn = 0;
async function boot(hot) {
  if (hot && hot.save) merge(hot.save);
  document.documentElement.classList.toggle('touch', G.touch);
  try {
    my.renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: false, powerPreference: 'high-performance', stencil: false });
  } catch {
    return fail('Questo browser non riesce ad aprire la grafica 3D (WebGL 2). Prova ad attivare l’accelerazione hardware o un altro browser.');
  }
  my.renderer.setPixelRatio(1);
  my.diag = new Diag({ renderer: my.renderer, quality: () => qName, auto: () => save.set.q === 'auto', size: () => [my.sizeW, my.sizeH] });
  my.renderer.info.autoReset = false;
  if (TEST)
    my.renderer.debug.onShaderError = (gl, p, v, f) =>
      console.error('SHADER', gl.getProgramInfoLog(p), gl.getShaderInfoLog(v), gl.getShaderInfoLog(f));
  else my.renderer.debug.checkShaderErrors = false;
  G.weak = coarse || /swiftshader|llvmpipe|basic render/i.test(my.diag.gpu);
  qName = save.set.q === 'auto' ? autoQ() : save.set.q;
  if (!QUALITY[qName]) qName = 'medium';
  my.Q = QUALITY[qName];
  $('view').addEventListener('webglcontextlost', e => {
    e.preventDefault();
    if (G.dead) return;
    G.dead = true;
    store();
    if (G.state !== 'menu') pause(true);
    sound.suspend();
    $('gone').hidden = false;
    $('goneGo').onclick = () => location.reload();
  });
  const step = (t, p) => {
    $('step').textContent = t;
    $('bar').style.width = p + '%';
    return new Promise(r => (TEST ? setTimeout(r, 0) : requestAnimationFrame(() => setTimeout(r, 0))));
  };
  await step('Accendo le insegne…', 8);
  await Tex.loadFonts();
  await step('Bagno l’asfalto…', 24);
  U.uNoise.value = Tex.noiseTexture();
  const facade = Tex.facadeTexture();
  await step('Monto i cartelloni…', 40);
  const { tex, reg } = Tex.signAtlas(coarse ? 0.5 : 1);
  await step('Costruisco dieci quartieri…', 58);
  my.scene = new THREE.Scene();
  my.city = buildCity({ facade, atlas: tex, reg });
  my.scene.add(my.city.group);
  U.uNeon.value = bakeNeon(my.renderer, my.city.lights, coarse ? 1024 : 1536);
  await step('Alzo le montagne…', 74);
  my.land = new Land(my.renderer, bakeNeon);
  my.scene.add(my.land.group);
  await step('Faccio partire i treni…', 86);
  my.trains = Sky.buildTrains();
  my.spray = new Spray(560);
  my.scene.add(Sky.buildSky(), Sky.buildKoi(my.city.plaza), Sky.buildAir(), ...my.trains.objs, my.spray.mesh, buildSteam(), line.o);
  my.gates = new Gates();
  my.marks = floodMarks();
  my.scene.add(my.gates.o, law.o, block.o, my.marks);
  for (let i = 0; i < 4; i++) {
    const b = new Beacon();
    beacons.push(b);
    my.scene.add(b.o);
  }
  carMat = carMaterial();
  my.fleet = new Fleet(my.scene, carMat);
  my.fx = new CarFx(my.scene);
  my.ghost = new Ghost(my.scene);
  my.fleet.kind(save.car);
  my.views = [new View(0)];
  quality(qName);
  my.hud = new Hud();
  my.hud.outside(my.land.low);
  courier.start = save.done;
  roam.wins = save.duels;
  G.hud = my.hud;
  my.hud.money(save.yen);
  ready2();
  wire();
  my.menus = new Menus(api);
  my.nav = new Nav({
    input,
    back: goBack,
    start() {
      const go = G.state === 'menu' && { race: 'rGo', lobby: 'lGo' }[my.menus.cur];
      if (go) $(go).click();
      else press('pause');
    },
    stick: (x, y) => G.photo && my.photoMode.turn(x, y)
  });
  my.shell = new Shell({
    touch: () => G.touch,
    set: save.set,
    playing: () => (G.state === 'race' || G.state === 'city') && !G.paused && !G.over,
    back: goBack,
    lost: () => pause(true)
  });
  api.shell = my.shell;
  my.views[0].cam.position.set(...SHOTS[0](0)[0]);
  resize();
  addEventListener('resize', resize);
  focus.pos.copy(my.views[0].cam.position);
  my.traffic.populate(focus.pos.x, focus.pos.z);
  await step('Pronti', 100);
  if (!TEST) {
    try {
      my.renderer.setRenderTarget(my.post.main);
      const ready = my.renderer.compileAsync(my.scene, my.views[0].cam);
      my.renderer.setRenderTarget(null);
      await ready;
    } catch {
      /* la compilazione avverrà al primo fotogramma */
    }
  }
  $('load').hidden = true;
  $('modes').hidden = $('links').hidden = false;
  $('fade').style.opacity = 0;
  G.state = 'menu';
  my.menus.show('home');
  const code = location.hash.slice(1).toUpperCase(),
    gift = fromHash(location.hash);
  if (gift && openDare(gift)) history.replaceState(null, '', location.pathname + location.search);
  else if (/^[A-Z0-9]{4}$/.test(code)) my.menus.invite(code);
  else if (!G.touch) $('modes').querySelector('button').focus({ preventScroll: true });
  if (!TEST) requestAnimationFrame(frame);
  else
    self.YAKO = {
      scene: my.scene,
      G,
      player,
      p2,
      get miss() {
        return my.miss;
      },
      sound,
      save,
      renderer: my.renderer,
      city: my.city,
      post: () => my.post,
      traffic: () => my.traffic,
      people: () => my.people,
      step: sim,
      draw,
      press,
      input,
      roads,
      nodes,
      alleys,
      U,
      quality,
      auto: () => my.auto,
      hud: my.hud,
      THREE,
      districtAt,
      views: () => my.views,
      startRace,
      startCity,
      api,
      menus: my.menus,
      touch: my.touch,
      shell: my.shell,
      setTouch,
      tune,
      net,
      mates,
      fleet: my.fleet,
      special,
      quit,
      getTrack,
      tv: () => my.tv,
      land: () => my.land,
      terrain,
      loops,
      roam,
      spots,
      police,
      law,
      block,
      patrol,
      weather,
      taxi,
      courier,
      ghost: () => my.ghost,
      fx: () => my.fx,
      motes: () => my.motes,
      flyers: () => my.flyers,
      heist: () => my.heist,
      heistEnd,
      openDare,
      lapLink,
      REDS,
      RADARS,
      SKY,
      KOBAN,
      release,
      COVERS,
      photo,
      coverSpot,
      sigOf,
      street: my.street,
      diary: my.diary,
      reflex,
      tape,
      ram,
      school,
      replay,
      ideal: my.ideal,
      atlas,
      photoMode: my.photoMode,
      screens: my.screens,
      DENS,
      FEATS,
      DARUMA,
      RIGS,
      NIGHTS,
      startLesson,
      openPhoto,
      playReplay,
      stopReplay,
      travel,
      atDen,
      leaveDen,
      frame1: d => frame(my.last + d),
      shots: SHOTS,
      title: i => {
        my.shot = i;
        my.shotT = 0;
      }
    };
  self.READY = 1;
}
function quality(name) {
  qName = name;
  my.Q = QUALITY[name];
  U.uInterior.value = my.Q.interior;
  for (const o of [my.ground?.mesh, rain, splash, ...(my.traffic ? [...my.traffic.meshes, my.traffic.lights.pools, my.traffic.lights.glare] : [])])
    if (o) my.scene.remove(o);
  const T = my.people?.track || null;
  if (my.people) my.people.dispose(my.scene);
  if (my.post) {
    my.post.main?.dispose();
    my.post.m?.forEach(t => t.dispose());
    my.ground.mirror.rt?.dispose();
  }
  my.land?.lawn(my.Q.grass);
  if (my.motes) {
    my.scene.remove(my.motes.o);
    my.motes.g.dispose();
    my.motes = null;
  }
  if (my.Q.motes) {
    my.motes = new Motes(my.Q.motes, my.city.sakura);
    my.scene.add(my.motes.o);
  }
  my.flyers?.dispose();
  my.flyers = my.Q.fly ? new Flyers(my.scene, carMat, my.Q.fly) : null;
  if (my.fx) my.fx.rich = +(name !== 'mini');
  my.ground = buildGround(my.Q);
  rain = Sky.buildRain(my.Q);
  splash = Sky.buildSplash(my.Q);
  my.scene.add(my.ground.mesh, rain, splash);
  my.traffic = new Traffic(my.scene, carMat, my.Q);
  my.people = new People(my.scene, my.Q);
  my.people.track = T;
  my.post = new Post(my.renderer, my.Q);
  my.post.fin.uniforms.uNoise.value = U.uNoise.value;
  my.dyn = coarse && save.set.q === 'auto' ? 0.8 : 1;
  perf.cap = coarse && save.set.q === 'auto' ? 1.25 : 1;
  my.sizeW = 0;
  my.traffic.onHonk = c => {
    const d = Math.hypot(c.x - player.pos.x, c.z - player.pos.z);
    if (d < 60) sound.horn(0.09 * (1 - d / 60), 0, c.L > 6);
  };
  my.traffic.onCrash = (k, c) => {
    hitFx(player, k, true);
    if (k > 5) setTimeout(() => c.ok && sound.horn(0.07), 700);
  };
  my.people.onHit = ranOver;
  crowd();
  my.traffic.onNear = () => {
    if (G.state !== 'city' || my.auto || net.on) return;
    save.yen += 40;
    my.hud.money(save.yen);
    my.street.hit('near', 60);
    my.diary.note('near');
    reflex.feed(0.1);
    if (my.miss.taxi) my.miss.near();
    sound.ui('near');
    player.boost = Math.min(1, player.boost + 0.08);
  };
  my.people.onYelp = p => {
    if (G.state === 'city') sound.yelp(clamp((p.x - player.pos.x) * 0.1, -1, 1));
  };
}
const autoQ = () => (coarse ? 'phone' : G.weak ? 'low' : 'medium');
function radio() {
  sound.tune(sound.station + 1);
  save.set.station = sound.station;
  my.songBack = null;
  const s = sound.stationName();
  return s[0] === '--.-' ? 'Radio spenta' : `FM ${s[0]}  ${s[1]}`;
}
const VIEW = ['Visuale inseguimento', 'Visuale larga', 'Visuale cofano', 'Visuale paraurti', 'Vista dall’alto'];
const NEXT = [1, 2, 3, 4, 0];
function press(a, who = 0) {
  if (G.bust) {
    if (a === 'pause' && !$('bust').hidden && !$('bOut').disabled) $('bOut').click();
    return;
  }
  if (G.photo) {
    if (a === 'pause' || a === 'photo') closePhoto();
    return;
  }
  if (G.replay) {
    if (a === 'pause') stopReplay();
    else if (a === 'camera') filmCam(1);
    return;
  }
  if (a === 'pause') {
    if (!$('frasi').hidden) {
      $('frasi').hidden = true;
      return;
    }
    if (G.den && !my.menus.over()) return leaveDen();
    if (my.shoot || !$('results').hidden) return;
    if (my.menus.over()) return my.menus.back();
    return pause(!G.paused);
  }
  if ((G.state !== 'race' && G.state !== 'city') || G.paused) return;
  const w = my.views[who] || my.views[0],
    v = w.v,
    race = G.race;
  if (a === 'rewind') {
    if (who || !race) return;
    if (tape.go()) {
      reflex.on = false;
      const r = w.r;
      if (r) r.bent = r.lap;
      sound.whirr();
      my.hud.toast('Riavvolgi', 'good');
      if (r) r.ko = 0;
    } else if (tape.max && !tape.run) my.hud.toast(tape.left ? 'Ancora niente da riavvolgere' : 'Riavvolgimenti finiti', 'bad');
    return;
  }
  if (a === 'slow') {
    if (net.on || my.views.length > 1 || G.over || (race && race.time < 0)) return;
    const q = reflex.flip();
    if (q > 0) {
      sound.tone(520, 0.5, 0.09, 'sine', 90);
      if (!save.tips.slow) {
        save.tips.slow = 1;
        my.hud.toast('Riflessi: il tempo rallenta');
      }
    } else if (q < 0) my.hud.toast('Riflessi scarichi', 'bad');
    return;
  }
  if (a === 'map') return openMap();
  if (a === 'photo') return openPhoto();
  if (a === 'frase') {
    if (net.on) $('frasi').hidden = !$('frasi').hidden;
    return;
  }
  if (a.startsWith('say')) return phrase(+a.slice(3));
  if (a === 'camera') {
    w.cine = null;
    glide(w, 0.6);
    w.mode = NEXT[w.mode];
    w.yaw = v.yaw;
    save.set[G.state === 'race' ? (who ? 'viewRace2' : 'viewRace') : 'viewCity'] = w.mode;
    my.hud.toast(VIEW[w.mode]);
  } else if (a === 'cine') {
    if (w.cine) {
      glide(w, 0.9);
      w.yaw = v.yaw;
    }
    w.cine = w.cine ? null : { t: 0 };
    if (w.cine) w.snap = true;
    my.hud.toast(w.cine ? 'Camera da film' : VIEW[w.mode]);
  } else if (a === 'shift') {
    if (!race || race.time > 0) v.want = true;
  } else if (a === 'act') {
    if (race) {
      const q = w.r ? race.spring(w.r) : 0;
      if (q < 0) my.hud.toast('Serve mezza barra di turbo', 'bad');
    } else if (patrol.on) callBlock();
    else roamAct();
  } else if (a === 'horn') {
    sound.horn(0.16);
    if (net.on && performance.now() - lastHorn > 300) {
      lastHorn = performance.now();
      net.tell({ k: 'horn' });
    }
  } else if (a === 'radio') my.hud.toast(radio());
  else if (a === 'zoom') my.hud.zoom = 1 - my.hud.zoom;
  else if (a === 'hud') {
    my.hideHud = !my.hideHud;
    $('hud').classList.toggle('on', !my.hideHud);
  } else if (a === 'lights') my.lampsOn = !my.lampsOn;
  else if (a === 'reset') {
    if (race) {
      if (w.r && !w.r.out && race.time > 0) {
        race.reset(w.r);
        w.snap = true;
      }
    } else rescue(w);
  } else if (a === 'auto' && G.state === 'city') toggleAuto();
  else if (a === 'drop' && my.miss.job) {
    my.miss.drop();
    my.hud.toast(my.miss.taxi ? 'Il cliente scende, e non saluta' : 'Carico lasciato in centrale', 'bad');
  }
  void v;
}
function wire() {
  input.on = press;
  input.enabled = () => (G.state === 'race' || G.state === 'city') && !G.paused && !my.nav.root();
  $('bOut').onclick = release;
  input.bindOrbit($('view'));
  my.touch = new Touch($('touch'), input, save.set);
  my.touch.onZoom = (x, y) => {
    const r = $('map').getBoundingClientRect();
    if (G.state !== 'city' || x < r.left || x > r.right || y < r.top || y > r.bottom) return false;
    press(net.on || my.heist ? 'zoom' : 'map');
    return true;
  };
  input.onPad = () => $('touch').classList.add('pad');
  addEventListener(
    'pointerdown',
    e => {
      if (e.pointerType === 'touch') {
        $('touch').classList.remove('pad');
        setTouch(true);
      }
      if (!G.paused || net.on) sound.resume();
    },
    { capture: true }
  );
  addEventListener(
    'pointerup',
    () => {
      if (sound.ctx && (!G.paused || net.on)) sound.resume();
    },
    { capture: true }
  );
  addEventListener('keydown', e => {
    if (!coarse && /^(Key|Arrow)/.test(e.code) && !/INPUT|SELECT/.test(e.target.tagName)) setTouch(false);
  });
  addEventListener('pagehide', () => {
    store();
    if (net.on) net.leave();
  });
  document.addEventListener('visibilitychange', () => {
    behind(document.hidden && net.on);
    if (document.hidden) {
      if (!net.on) {
        pause(true);
        sound.suspend();
      }
    } else if (!G.paused || net.on) {
      sound.resume();
      my.last = performance.now();
    }
  });
  courier.cb = {
    wish: a => {
      my.hud.toast('Richiesta esaudita', 'good');
      sound.ui('near');
      void a;
    },
    taken: (j, D) => {
      my.hud.say(j.who, j.ask ? `${j.line} ${j.ask.say}` : j.line, j.ask ? 9500 : 7000);
      my.hud.toast(`Caricato: ${j.what}`, 'good');
      my.hud.toast(`Destinazione ${D.name}`);
      sound.ui('take');
    },
    damage: (j, d) => {
      if (d > 0.05) my.hud.toast(`Carico −${Math.round(d * 100)}%`, 'bad');
    },
    done: r => {
      save.yen += r.total;
      save.done++;
      my.diary.note('consegne');
      my.street.gain(r.total * 0.22);
      save.best = Math.max(save.best, r.total);
      my.hud.money(save.yen);
      my.hud.toast(`+${yen(r.total)}`, 'cash');
      if (r.late) my.hud.toast('In ritardo, paga ridotta', 'bad');
      else if (r.tip) my.hud.toast(`Mancia per la velocità ${yen(r.tip)}`, 'good');
      if (r.wish) my.hud.toast(`Richiesta esaudita ${yen(r.wish)}`, 'good');
      if (r.bonus) my.hud.toast(`Impeccabile, serie di ${r.streak}: ${yen(r.bonus)}`, 'good');
      my.hud.say(
        r.j.who,
        r.late
          ? 'Meglio tardi che mai. Più o meno.'
          : r.j.health < 0.45
            ? 'Era così anche quando te l’ho affidato?'
            : r.j.ask && !r.j.ask.ok
              ? 'Arrivato è arrivato. Però ti avevo chiesto una cosa.'
              : r.j.ok
      );
      sound.ui(r.late ? 'late' : 'done');
      subtitle();
      store();
    }
  };
  taxi.cb = {
    crowd,
    taken: (j, D) => {
      my.hud.say(j.what, j.say, 7000);
      my.hud.toast(`Per ${D.name}, turno +4 s`, 'good');
      sound.ui('take');
      if (!save.tips.cab) {
        save.tips.cab = 1;
        setTimeout(() => my.hud.toast(j.info), TEST ? 0 : 1500);
      }
    },
    damage: (j, d) => {
      if (d > 0.04) {
        my.hud.toast('Il cliente non ha gradito', 'bad');
      }
    },
    late: () => {
      my.hud.toast('Dieci secondi alla fine del turno', 'bad');
      sound.ui('late');
    },
    done: r => {
      save.yen += r.total;
      my.diary.note('corse');
      my.street.gain(r.total * 0.2);
      my.hud.money(save.yen);
      my.hud.toast(`+${yen(r.total)}`, 'cash');
      if (r.tip > 40) my.hud.toast(`Mancia ${yen(r.tip)}`, 'good');
      my.hud.toast(`Turno +${r.more} s`, 'good');
      my.hud.say(r.j.what, r.line, 4500);
      sound.ui('done');
      subtitle();
      store();
    },
    end: r => shiftOver('taxi', 'Fine turno', `${r.n} ${r.n === 1 ? 'cliente' : 'clienti'}, ${yen(r.cash)} di incasso.`, r.cash)
  };
  // ---- rete
  net.cb = {
    lobby: () => {
      my.menus.lobby();
      if (G.state === 'city' && my.heist) {
        for (const id of [...mates.keys()]) if (!net.players.some(p => p.id === id)) mates.delete(id);
      } else if (G.state === 'city') {
        for (const p of net.players)
          if (p.id !== net.me) {
            const m = mates.get(p.id);
            if (!m) addMate(p);
            else if (m.veh !== p.veh || m.paint !== p.paint || m.neon !== p.neon || m.sig !== p.sig) {
              Object.assign(m, p);
              m.v.setKind(p.veh);
              my.fleet.kind(m.v.kind, p.sig);
            }
          }
        for (const id of [...mates.keys()]) if (!net.players.some(p => p.id === id)) mates.delete(id);
      }
    },
    joined: p => {
      my.hud.toast(`${p.name} è entrato`, 'good');
      if (net.live === 'citta') net.to(p.id, { k: 'start', cfg: { mode: 'citta' } });
    },
    left: (id, name) => gone(id, name),
    warn: () => {},
    lost: () => {
      my.menus.netMsg('L’host ha chiuso la stanza o il collegamento è caduto.');
      if (G.state !== 'menu') quit('online');
      else my.menus.show('online');
    },
    state: (id, d, t) => {
      if (!Array.isArray(d) || d.length < 12 || !d.every(Number.isFinite)) return;
      const r = G.race?.racers.find(q => q.id === id),
        o = r || mates.get(id);
      if (!o || !o.v.remote) return;
      const n = o.v.net;
      if (n && t < n.t) return;
      if (!n) {
        o.v.pos.set(d[0], 0, d[1]);
        o.v.yaw = d[3];
        o.v.y = d[2];
      }
      o.v.net = { d, t };
      if (r) {
        r.prog = d[10];
        r.lap = d[11];
        if (d.length > 12 && !r.finish) r.pts = d[12];
      }
    },
    msg: m => {
      const race = G.race,
        r = race?.racers.find(q => q.id === m.i);
      if (m.k === 'start' && m.cfg?.mode === 'guardie') {
        if (m.cfg.roles?.[net.me]) startCity('guardie', { roles: m.cfg.roles, seed: m.cfg.seed >>> 0, at: +m.at });
        return;
      }
      if (m.k === 'sacco' || m.k === 'preso') {
        if (my.heist) heistMsg(m);
        return;
      }
      if (m.k === 'fine' && my.heist && net.role === 'guest') {
        my.heist.k = m.b | 0;
        my.heist.jail = m.a | 0;
        return heistEnd(m.w === 'G' ? 'G' : 'L');
      }
      if (m.k === 'start' && m.cfg) {
        const c = m.cfg;
        if (!TRACKS.some(t => t.id === c.track) && c.mode !== 'citta') return;
        if (c.mode === 'citta') return startCity(true);
        startRace({
          mode: c.mode,
          traps: c.traps !== false,
          track: c.track,
          rev: !!c.rev,
          laps: c.laps | 0,
          diff: c.diff,
          seed: c.seed,
          at: +m.at,
          grid: (c.grid || [])
            .slice(0, MAX)
            .map(e => ({
              id: String(e.id),
              name: cleanName(e.name),
              veh: vehicle(e.veh).id,
              paint: e.paint & 0xffffff,
              neon: e.neon & 0xffffff,
              sig: cleanSig(e.sig),
              skin: cleanSkin(e.skin),
              isAI: !!e.ai,
              kind: e.id === net.me ? 'human' : 'remote'
            }))
        });
      } else if (m.k === 'fin' && r && r.v.remote) {
        r.finish = +m.t || race.time;
        r.best = +m.b || 0;
        if (m.p) r.pts = +m.p || 0;
        r.vmax = +m.x || 0;
        if (net.role === 'guest' || !r.isAI) race.rank();
      } else if (m.k === 'trap' && race && Number.isFinite(m.n) && Number.isFinite(m.t) && race.ready(m.n))
        race.fire(m.n | 0, m.t, r?.v.remote ? r : null);
      else if (m.k === 'out' && r && net.role === 'guest') race.eliminate(r);
      else if (m.k === 'end' && Array.isArray(m.rows) && net.role === 'guest' && race) {
        race.over = true;
        finishRace(
          m.rows
            .slice(0, MAX)
            .map((q, i) => ({
              id: String(q.id),
              name: cleanName(q.name),
              veh: vehicle(q.veh).id,
              pos: i + 1,
              t: +q.t || 0,
              est: !!q.est,
              best: +q.best || 0,
              out: +q.out || 0,
              ai: !!q.ai,
              pts: +q.pts || 0,
              vmax: +q.vmax || 0
            }))
        );
      } else if (m.k === 'lobby2') toLobby();
      else if (m.k === 'bye') gone(m.i, null);
      else if (m.k === 'close') net.cb.lost(net.leave());
      else if (m.k === 'frase') {
        const o = r || mates.get(m.i) || net.players.find(p => p.id === m.i);
        if (o && PHRASES[m.n | 0]) {
          my.hud.say(o.name, PHRASES[m.n | 0], 3800);
          sound.ui('near');
        }
      } else if (m.k === 'horn') {
        const o = r || mates.get(m.i);
        if (o) {
          const d = Math.hypot(o.v.pos.x - player.pos.x, o.v.pos.z - player.pos.z);
          if (d < 80) sound.horn(0.13 * (1 - d / 80));
        }
      }
    }
  };
}
const api = {
  special: aside,
  get diary() {
    return my.diary;
  },
  get screens() {
    return my.screens;
  },
  get atlas() {
    return atlas;
  },
  den: () => {
    $('covo').hidden = false;
    atDen.show();
  },
  canMap: () => G.state === 'city' && !net.on,
  lapLink,
  dropDare: () => {
    const d = !!my.dare;
    my.dare = null;
    return d;
  },
  rec: () => my.rec,
  save,
  store,
  G,
  net,
  player,
  p2,
  sound,
  input,
  PAINTS,
  NEONS,
  COST,
  CUPS,
  coarse,
  startCity,
  startRace,
  startCup,
  hostStart,
  quit,
  nextRace,
  pause,
  press,
  audio,
  profile,
  touch: () => my.touch,
  go: fn => {
    audio();
    sound.resume();
    if (G.touch && my.touch.kind === 'tilt') {
      my.touch.allow();
      setTimeout(() => {
        if (my.touch.kind === 'tilt' && !my.touch.felt && G.state !== 'menu') {
          save.set.steer = 'leva';
          my.touch.apply();
          store();
          my.hud.toast('Sensori non disponibili: passo alla levetta', 'bad');
        }
      }, 5000);
    }
    my.shell.go(fn);
  },
  reset: () => {
    pause(false);
    press('reset');
  },
  radio: () => {
    sound.resume();
    const t = radio();
    if (G.paused && !net.on) setTimeout(() => G.paused && sound.suspend(), 1500);
    return t;
  },
  quality: q => {
    save.set.q = q;
    quality(q === 'auto' ? autoQ() : q);
    resize();
    my.traffic.populate(focusPos().x, focusPos().z);
    perf.n = perf.bad = 0;
    store();
  },
  info: () => `Ora ${QUALITY[qName].label.toLowerCase()}, circa ${Math.round(fps)} fotogrammi al secondo.`,
  diag: () => my.diag.text(),
  songs: SONGS,
  paint: () => {},
  yen,
  money: () => my.hud.money(save.yen),
  restoreSong,
  preview(id, rev) {
    const T = getTrack(id, rev);
    if (G.preview === T) return;
    clearTimeout(api.pt);
    api.pt = setTimeout(
      () => {
        if (G.state !== 'menu') return;
        if (my.tv) my.tv.dispose();
        my.tv = new TrackView(my.scene, T);
        G.preview = T;
        my.people.track = T.land ? null : T;
        for (const p of my.people.list) p.b = null;
        closeRoads(T);
        my.shotT = 0;
        my.views[0].snap = true;
      },
      TEST ? 0 : 160
    );
  },
  unpreview() {
    clearTimeout(api.pt);
    if (G.preview && G.state === 'menu') {
      my.tv?.dispose();
      my.tv = null;
      my.people.track = null;
      closeRoads(null);
    }
    G.preview = null;
    my.views[0].snap = true;
  },
  show(kind, sig, part) {
    if (!kind) G.showSkin = null;
    G.showPart = part || (kind === G.show ? G.showPart : null);
    if (kind !== G.show) my.views[0].snap = true;
    G.show = kind;
    G.showSig = sig || null;
    if (kind) my.fleet.kind(kind, sig || sigOf(kind));
  },
  sigOf,
  prune: () => my.fleet.prune()
};
const focusPos = () => (G.state === 'menu' ? focus.pos : my.views[0].v.pos);
// aiuti alla guida: in derapata restano spenti, lì si scivola apposta
function setAid() {
  BODY.on = save.set.body !== false;
  const race = G.state === 'race' && G.race;
  BODY.k = race ? 0.36 : 1;
  const k = +save.set.aid || 0;
  input.help = race ? k : 0;
  player.aid = p2.aid = race && (G.race.drift || G.race.drag) ? 0 : Math.min(1, k * 1.5);
}
function sim(dt) {
  const real = dt;
  dt = reflex.step(
    dt,
    !net.on && my.views.length < 2 && !G.paused && !G.replay && !tape.run && (G.state === 'city' || G.state === 'race') && !G.bust
  );
  sound.slow(reflex.k);
  if (G.replay) {
    film(real);
  }
  setAid();
  G.time += dt;
  const S = G.state,
    on = S === 'city' || S === 'race',
    idle = { steer: 0, throttle: 0, brake: 0 };
  if (S === 'city') {
    simCity(
      dt,
      G.paused || G.jailed || (my.heist && my.heist.time(net.now()) < 0)
        ? { ...idle, brake: player.speed > 0.5 ? 1 : 0 }
        : G.over
          ? { ...idle, brake: player.speed > 0.5 ? 1 : 0 }
          : input.read(0)
    );
    weather.update(dt, net.on ? net.now() / 1000 : undefined);
  } else if (S === 'race' && G.replay) {
    my.tv?.update(G.race.time, my.spray, G.race);
  } else if (S === 'race' && tape.run) {
    if (!tape.back(real, input.h.rew || input.h.rewP || my.touch.held === 'rewind')) {
      replay.trim(G.race.time);
      reflex.hit(0.35);
      my.acc = 0;
      for (const w of my.views) {
        w.shake = 0;
        if (w.r) w.r.bent = w.r.lap;
      }
      my.hud.toast('Riparti', 'good');
      sound.ui('near');
    }
    my.tv?.update(G.race.time, my.spray, G.race);
  } else if (S === 'race') {
    const race = G.race;
    if (net.on && G.cfg.at) {
      const e = (net.now() - G.cfg.at) / 1000 - race.time;
      race.time += Math.abs(e) > 0.35 ? e : clamp(e, -0.012, 0.012);
    }
    const m = new Map();
    if (!G.over)
      my.views.forEach((w, i) => {
        if (w.r) m.set(w.r.id, G.paused ? idle : input.read(i, my.views.length > 1));
      });
    for (const r of race.racers) if (r.v.remote) follow(r.v, dt, race.time);
    race.update(dt, m);
    if (!net.on) {
      ram.step(dt);
      tape.rec(dt);
      replay.rec(dt);
      raceKit(dt, race);
    }
    my.tv?.update(race.time, my.spray, race);
    if (my.rec && !G.over) {
      my.rec.t += dt;
      if (player.W && race.racers[0].lap > 0) {
        while ((my.rec.cur.length / 4) * 0.1 <= race.time - race.racers[0].lapAt)
          my.rec.cur.push(...[player.pos.x, player.h, player.pos.z, player.yaw].map(q => Math.round(q * 100) / 100));
        my.ghost.set((my.rec.rival || my.rec.best)?.d || [], race.time - race.racers[0].lapAt);
      }
    }
  } else if (my.tv) my.tv.update(G.time, my.spray, null);
  if (net.on && on) {
    sendT -= dt;
    if (sendT <= 0) {
      sendT = 0.05;
      const t = G.race ? G.race.time : net.now() / 1000;
      if (net.role === 'host') {
        const a = [],
          add = (id, v, r) => {
            if (v.remote) {
              if (v.net) a.push([id, v.net.d, v.net.t]);
            } else a.push([id, pack(v, r), t]);
          };
        if (G.race)
          for (const r of G.race.racers) {
            if (!r.out) add(r.id, r.v, r);
          }
        else {
          add(net.me, player);
          for (const [id, q] of mates) add(id, q.v);
        }
        net.state(null, t, a);
      } else
        net.state(
          pack(
            player,
            G.race?.racers.find(r => r.v === player)
          ),
          t
        );
    }
  }
  const F = S === 'city' ? player : focus;
  if (S === 'menu') {
    focus.pos.copy(my.views[0].cam.position);
    focus.pos.y = 0;
  } else if (S === 'race') {
    focus.pos.copy(my.views[0].v.pos);
    focus.yaw = my.views[0].v.yaw;
  }
  const far = Math.max(Math.abs(F.pos.x), Math.abs(F.pos.z)) > (sim.far ? 700 : 760);
  if (far !== !!sim.far) my.traffic.calm();
  if (far) my.traffic.rural(dt, F, S === 'city');
  else my.traffic.update(dt, G.time, F, S !== 'city');
  sim.far = far;
  my.people.update(dt, G.time, F, my.views[0].cam);
  my.land.tick(G.time);
  my.trains.update(dt);
  for (const m of my.city.movers) if (Math.hypot(m.x - F.pos.x, m.z - F.pos.z) < 420) m.update(G.time);
  if (S === 'city') crossingYield();
  emitSpray(dt);
  my.spray.update(dt);
  my.hud.tick(dt);
  flash.t -= dt * weather.now.flash;
  if (flash.t <= 0) {
    flash.t = 22 + Math.random() * 42;
    flash.q = calm ? [] : [0, 0.09, 0.16, 0.34].map(o => ({ t: o + Math.random() * 0.04, v: 0.35 + Math.random() * 0.65 }));
    sound.thunder(0.7 + Math.random() * 2.4);
  }
  flash.v *= Math.exp(-9 * dt);
  for (const q of flash.q) {
    q.t -= dt;
    if (q.t <= 0 && q.v) {
      flash.v = Math.max(flash.v, q.v);
      q.v = 0;
    }
  }
  U.uFlash.value = flash.v * 0.8;
}
function ready2() {
  const K = {
    save,
    store,
    G,
    hud: my.hud,
    sound,
    player,
    police,
    net,
    roam,
    earn,
    spray: my.spray,
    yen,
    fx: () => my.fx,
    views: () => my.views,
    auto: () => !!my.auto,
    miss: () => my.miss,
    count: () => ({ daruma: DARUMA.length, stelle: FEATS.length * 3, mezzi: VEHICLES.length })
  };
  my.diary = new Diary(K);
  K.diary = my.diary;
  K.den = atDen;
  my.street = new Street(K, my.scene);
  K.street = () => my.street;
  my.ideal = new IdealLine();
  my.scene.add(my.ideal.o);
  my.clip = new Clip(my.renderer.domElement, sound);
  reflex.start(save);
  my.screens = new Screens({
    ...K,
    diary: my.diary,
    stars: () => my.street.stars,
    race: c => {
      G.champ = null;
      G.won = false;
      startRace(c);
    },
    city: j => startCity(j),
    lesson: startLesson,
    start: fn =>
      my.menus.start(() => {
        G.paused = false;
        sound.resume();
        fn();
      }),
    open: id => my.menus.open(id)
  });
  atlas = new Atlas({
    ...K,
    cover: () => my.cov,
    busy: () => !!(roam.duel || roam.trial || G.bust),
    travel,
    close: () => {
      my.menus.stack = [];
      G.quick = false;
      G.den = null;
      pause(false);
    }
  });
  my.photoMode = new Photo({
    G,
    renderer: my.renderer,
    save,
    keepOut,
    floor: (x, z) => (inCity(x, z, 3) ? 0 : terrain(x, z)),
    draw: () => draw(0.0001),
    big: fn => {
      my.bigR = Math.min(coarse ? 1.6 : 2.5, Math.max(1, (coarse ? 1600 : 2560) / Math.max(innerWidth, innerHeight)));
      try {
        resize();
        fn();
      } finally {
        my.bigR = 0;
        my.sizeW = 0;
        resize();
      }
    },
    note: () => my.diary.note('foto'),
    flash: () => {
      const e = $('fade');
      e.style.transition = 'none';
      e.style.background = '#fff';
      e.style.opacity = 0.8;
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          e.style.transition = 'opacity .5s';
          e.style.opacity = 0;
          setTimeout(() => {
            e.style.background = '';
            e.style.transition = '';
          }, 600);
        })
      );
      sound.burst(0.08, 'highpass', 3200, 1, 0.3);
    },
    close: closePhoto
  });
  ram.cb = {
    out: knocked,
    wrecked: (r, by) => {
      my.hud.toast(by ? `${by.name} ti ha buttato fuori` : 'Carrozzeria distrutta', 'bad');
      sound.crash(13);
      sound.ui('late');
      for (const w of my.views) if (w.r === r) w.shake = 1;
      input.rumble(1, 420);
    }
  };
  $('vGo').onclick = leaveDen;
  $('vMap').onclick = () => {
    $('covo').hidden = true;
    my.menus.open('atlas');
  };
  $('vCar').onclick = () => {
    $('covo').hidden = true;
    my.menus.open('cars');
  };
  $('vTal').onclick = () => {
    $('covo').hidden = true;
    my.screens.sec = 'talenti';
    my.menus.open('profilo');
  };
  $('vFix').onclick = () => {
    const c = my.menus.fixCost(save.car);
    if (save.yen < c) return;
    save.yen -= c;
    delete save.dents[save.car];
    player.dmg = null;
    my.hud.money(save.yen);
    store();
    sound.ui('done');
    $('vFix').hidden = true;
    G.dirty = 3;
  };
  $('bPhoto').onclick = openPhoto;
  $('bMap').onclick = () => my.menus.open('atlas');
  $('bDiary').onclick = () => my.menus.open('profilo');
  $('eRep').onclick = playReplay;
  $('fmOut').onclick = stopReplay;
  $('fmCam').onclick = () => filmCam(1);
  $('fmCar').onclick = () => {
    const R = G.race.racers.filter(r => !r.out),
      i = R.findIndex(r => r.v === my.views[0].v);
    my.views[0].v = R[(i + 1) % R.length].v;
    my.views[0].snap = true;
    my.views[0].cine && (my.views[0].cine = { t: 0 });
    $('fmCar').textContent = R[(i + 1) % R.length].name;
  };
  $('fmPlay').onclick = () => {
    replay.hold = !replay.hold;
    $('fmPlay').textContent = replay.hold ? 'Riprendi' : 'Ferma';
  };
  $('fmSlow').onclick = () => {
    replay.k = replay.k === 1 ? 0.35 : 1;
    $('fmSlow').setAttribute('aria-pressed', replay.k < 1);
  };
  $('fmBar').oninput = e => {
    replay.seek(replay.L[0][0] + ((replay.end - replay.L[0][0]) * e.target.value) / 1000);
    my.views[0].snap = true;
  };
  $('fmRec').hidden = !Clip.mime();
  $('fmRec').onclick = () => {
    if (my.clip.on) return my.clip.stop();
    if (
      !my.clip.start(
        20,
        async (b, ext) => {
          $('fmRec').classList.remove('on');
          $('fmRec').textContent = 'Registra un video';
          if (!b.size) return my.hud.toast('Video non riuscito', 'bad');
          const o = await give(b, `yako-replay.${ext}`, 'Yakō 夜行');
          $('fmMsg').textContent = { mandato: 'Video mandato', scaricato: 'Video salvato fra i download' }[o] || '';
        },
        t => {
          $('fmRec').textContent = `Ferma, ${Math.floor(t)} s`;
        }
      )
    )
      return;
    $('fmRec').classList.add('on');
    replay.hold = false;
    $('fmPlay').textContent = 'Ferma';
  };
  $('frasi').innerHTML = PHRASES.map((p, i) => `<button data-i="${i}"><kbd class="k-only">${i + 1}</kbd>${p}</button>`).join('');
  $('frasi').onclick = e => {
    const b = e.target.closest('button');
    if (b) {
      $('frasi').hidden = true;
      phrase(+b.dataset.i);
    }
  };
}
// Online la partita continua anche se la scheda finisce in secondo piano: il battito arriva da un worker, che il browser non rallenta.
let tick = null;
function behind(on) {
  if (!on) {
    tick?.terminate();
    tick = null;
    return;
  }
  if (tick || TEST) return;
  try {
    const u = URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),33)'], { type: 'text/javascript' }));
    tick = new Worker(u);
    URL.revokeObjectURL(u);
    tick.onmessage = () => {
      if (!document.hidden || !net.on) return behind(false);
      const n = performance.now();
      let t = Math.min(0.5, (n - my.last) / 1000);
      my.last = n;
      while (t > 0) {
        const q = Math.min(t, 0.04);
        sim(q);
        t -= q;
      }
    };
  } catch {
    /* senza worker l'auto resta ferma finché non si torna sulla scheda */
  }
}
const perf = { n: 0, sum: 0, bad: 0, good: 0, lim: 21.5, cap: 1, up: false, from: 0, was: 0 };
function frame(now) {
  requestAnimationFrame(frame);
  const raw = now - my.last;
  my.last = now;
  if (document.hidden && !net.on) return;
  my.nav.poll(now);
  const dt = clamp(raw / 1000, 0.001, 0.05);
  if (G.paused && !net.on) {
    if (G.den && !my.menus.over()) draw(dt);
    else if (G.dirty-- > 0) draw(0.0001);
    return;
  }
  if (G.dirty > 0) G.dirty--;
  sim(dt);
  draw(dt);
  if (G.state !== 'menu' && !G.paused && !my.nav.open) my.diag.add(raw);
  if (raw < 250) {
    perf.n++;
    perf.sum += raw;
  }
  if (perf.n >= (coarse ? 30 : 45)) {
    const ms = perf.sum / perf.n;
    fps = 1000 / ms;
    perf.n = perf.sum = 0;
    tune(ms);
  }
}
// risoluzione dinamica: prima scala i pixel, poi, se in automatico, abbassa la qualità
function tune(ms) {
  if (ms > perf.lim) {
    perf.good = 0;
    if (perf.up) {
      perf.cap = my.dyn * 0.94;
      perf.up = false;
    }
    const lower = { high: 'medium', medium: 'low', phone: 'mini' }[qName],
      at30 = m => Math.abs(m - 33.4) < 1.8;
    // trenta fotogrammi fissi anche con meno pixel: è il risparmio energetico del telefono, inutile sgranare l'immagine
    if (coarse && perf.from && my.dyn < perf.from * 0.82 && at30(ms) && at30(perf.was)) {
      perf.lim = 38;
      my.dyn = perf.from;
      resize();
      return;
    }
    if (my.dyn > 0.56) {
      if (!perf.from) {
        perf.from = my.dyn;
        perf.was = ms;
      }
      my.dyn = Math.max(0.55, my.dyn * (ms > 34 ? 0.78 : 0.89));
      my.diag.cuts++;
      resize();
    } else if (save.set.q === 'auto' && lower && ++perf.bad > 2) {
      perf.bad = 0;
      perf.from = 0;
      my.diag.cuts++;
      quality(lower);
      resize();
      my.traffic.populate(focusPos().x, focusPos().z);
    }
  } else if (ms < 17.4) {
    if (my.dyn < perf.cap - 0.01 && ++perf.good > 5) {
      perf.good = 0;
      perf.up = true;
      my.dyn = Math.min(perf.cap, my.dyn * 1.08);
      resize();
    } else if (perf.up && perf.good > 3) perf.up = false;
  }
}
const hot = self.claude?.hot;
hot?.snapshot?.(() => ({ save }));
const start = d =>
  boot(d && Object.keys(d).length ? d : null).catch(e => {
    console.error(e);
    fail('Qualcosa non è partito. Ricarica la pagina per riprovare.');
  });
if (hot?.ready) hot.ready(start);
else start(hot?.data ?? null);
