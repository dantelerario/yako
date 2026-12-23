// Avvio, stati di gioco, visuali, ciclo di simulazione e disegno.

import * as THREE from 'three';
import { QUALITY, DISTRICTS, hex, clamp, damp, lerp, wrapAngle, rng } from './config.js';
import { U } from './shaders.js';
import * as Tex from './textures.js';
import { roads, nodes, alleys, districtAt, collidersNear, onRoad, route, bounds, posts, special } from './layout.js';
import { TRACKS, getTrack } from './tracks.js';
import { buildCity, bakeNeon } from './city.js';
import { buildGround } from './ground.js';
import { Land } from './land.js';
import { terrain, landZone, inCity, nearWays, SEA, loops } from './world.js';
import * as Sky from './sky.js';
import { Post } from './post.js';
import { carMaterial } from './cars.js';
import { Fleet, Ghost } from './fleet.js';
import { VEHICLES, vehicle } from './vehicles.js';
import { Vehicle, bump } from './player.js';
import { Traffic, Agent, closeRoads } from './traffic.js';
import { People } from './people.js';
import { TrackView } from './trackview.js';
import { Race, rivals, clock, POINTS } from './race.js';
import { Spray, buildSteam, Beacon, RouteLine } from './fx.js';
import { Missions } from './missions.js';
import { Sound, TRACKS as SONGS } from './sound.js';
import { Input } from './input.js';
import { Hud, yen, RaceHud } from './hud.js';
import { Net, pack, follow, cleanName, MAX } from './net.js';
import { Menus } from './menus.js';

const $ = id => document.getElementById(id), V3 = THREE.Vector3, TEST = !!self.__YAKO_TEST, HZ = 1 / 120;
export const PAINTS = [0xb50f1c, 0xe8e6df, 0x15171d, 0x0d2f86, 0xe0a010, 0x0c6b5c, 0x6a1f8a, 0x8d949c, 0xd2541a, 0xe07aa0], NEONS = [0x19dfff, 0xff2d7a, 0xffb020, 0x35ff9e, 0xb35cff, 0xff3b2a, 0xf4f0ff, 0x000000];
export const COST = [3000, 7000, 15000], CUPS = [{ id: 'pioggia', name: 'Coppa Pioggia', jp: '雨杯', tracks: ['denki', 'torii', 'edo', 'kasumi'] }, { id: 'tuono', name: 'Coppa Tuono', jp: '雷杯', tracks: ['luna', 'molo', 'lanterne', 'fabbrica', 'gp'] }, { id: 'terra', name: 'Coppa delle Sei Terre', jp: '六境杯', tracks: ['tanada', 'shio', 'tengu', 'ryu', 'yuki', 'jigoku'] }, { id: 'notte', name: 'Campionato completo', jp: '夜行杯', tracks: TRACKS.map(t => t.id) }];
const coarse = matchMedia('(pointer:coarse)').matches && !matchMedia('(any-pointer:fine)').matches, calm = matchMedia('(prefers-reduced-motion:reduce)').matches;

// ---------------------------------------------------------------- salvataggio
const KEY = 'yako.v1'; export const save = { yen: 0, done: 0, best: 0, paint: 0, neon: 0, up: { engine: 0, tyres: 0, cell: 0 }, zones: [], car: 'kuroi', car2: 'mame', own: ['kuroi', 'mame', 'taxi'], name: '', laps: {}, cups: {}, set: { music: 0.7, fx: 0.8, q: 'auto', lens: true, shake: !calm, station: 0, viewRace: 4, viewCity: 0, top: 'gira', fast: true, diff: 'media', track: 'denki', mode: 'gara', num: 6 } };
const merge = d => { if (!d || typeof d !== 'object') return; for (const k of ['yen', 'done', 'best', 'paint', 'neon']) if (Number.isFinite(d[k])) save[k] = d[k]; for (const k of ['car', 'car2', 'name']) if (typeof d[k] === 'string') save[k] = d[k]; for (const k of ['up', 'set', 'laps', 'cups']) if (d[k] && typeof d[k] === 'object') Object.assign(save[k], d[k]); if (Array.isArray(d.zones)) save.zones = d.zones; if (Array.isArray(d.own)) save.own = [...new Set([...save.own, ...d.own])]; };
try { merge(JSON.parse(localStorage.getItem(KEY))); } catch { /* nessun salvataggio disponibile */ }
export const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* spazio non disponibile */ } };
const ghostKey = t => `yako.ghost.${t.d.id}${t.rev ? '~' : ''}`;

// ---------------------------------------------------------------- stato
export const G = { state: 'boot', paused: false, time: 40, cityFree: false, race: null, cfg: null, dirty: 0, champ: null, preview: null, show: null };
let land, renderer, scene, city, ground, post, traffic, people, rain, splash, spray, trains, carMat, fleet, ghost, qName, Q, dyn = 1, sizeW = 0, sizeH = 0, fps = 60, tv = null;
export const player = new Vehicle(), p2 = new Vehicle('mame'), sound = new Sound(), miss = new Missions(), input = new Input(), net = new Net(); let hud, menus; player.up = save.up; player.setKind(save.car);
const beacons = [], line = new RouteLine(), flash = { t: 14, v: 0, q: [] }, combo = { drift: 0, cool: 0 }, mates = new Map(); let auto = null, hideHud = false, zoneKey = null, zoneT = 0, lampsOn = true, views = [], rhs = [], rec = null, sendT = 0, lastHorn = 0, songBack = null;
const focus = { pos: new V3(), vel: new V3(), yaw: 0, speed: 0 };

function fail(msg) { $('load').hidden = false; $('step').textContent = msg; $('bar').parentElement.hidden = true; $('fade').style.opacity = 0; }

// ---------------------------------------------------------------- costruzione
async function boot(hot) {
  if (hot && hot.save) merge(hot.save); if (coarse) document.documentElement.classList.add('touch');
  try { renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: false, powerPreference: 'high-performance', stencil: false }); } catch { return fail('Questo browser non riesce ad aprire la grafica 3D (WebGL 2). Prova ad attivare l’accelerazione hardware o un altro browser.'); }
  renderer.setPixelRatio(1); renderer.info.autoReset = false; if (TEST) renderer.debug.onShaderError = (gl, p, v, f) => console.error('SHADER', gl.getProgramInfoLog(p), gl.getShaderInfoLog(v), gl.getShaderInfoLog(f)); else renderer.debug.checkShaderErrors = false;
  const ext = renderer.getContext().getExtension('WEBGL_debug_renderer_info'), gpu = ext ? renderer.getContext().getParameter(ext.UNMASKED_RENDERER_WEBGL) : ''; G.weak = coarse || /swiftshader|llvmpipe|basic render/i.test(gpu); qName = save.set.q === 'auto' ? (G.weak ? 'low' : 'medium') : save.set.q; if (!QUALITY[qName]) qName = 'medium'; Q = QUALITY[qName];
  const step = (t, p) => { $('step').textContent = t; $('bar').style.width = p + '%'; return new Promise(r => TEST ? setTimeout(r, 0) : requestAnimationFrame(() => setTimeout(r, 0))); };
  await step('Accendo le insegne…', 8); await Tex.loadFonts(); await step('Bagno l’asfalto…', 24); U.uNoise.value = Tex.noiseTexture();
  const facade = Tex.facadeTexture(); await step('Monto i cartelloni…', 40); const { tex, reg } = Tex.signAtlas(coarse ? 0.5 : 1); await step('Costruisco dieci quartieri…', 58);
  scene = new THREE.Scene(); city = buildCity({ facade, atlas: tex, reg }); scene.add(city.group); U.uNeon.value = bakeNeon(renderer, city.lights, coarse ? 1024 : 1536); await step('Alzo le montagne…', 74); land = new Land(renderer, bakeNeon); scene.add(land.group); await step('Faccio partire i treni…', 86);
  trains = Sky.buildTrains(); spray = new Spray(560); scene.add(Sky.buildSky(), Sky.buildKoi(city.plaza), Sky.buildAir(), ...trains.objs, spray.mesh, buildSteam(), line.o); for (let i = 0; i < 3; i++) { const b = new Beacon(); beacons.push(b); scene.add(b.o); }
  carMat = carMaterial(); fleet = new Fleet(scene, carMat); ghost = new Ghost(scene); fleet.kind(save.car); views = [new View(0)]; quality(qName); hud = new Hud(); hud.outside(land.low); miss.start = save.done; G.hud = hud; hud.money(save.yen); wire(); menus = new Menus(api); views[0].cam.position.set(...SHOTS[0](0)[0]); resize(); addEventListener('resize', resize); focus.pos.copy(views[0].cam.position); traffic.populate(focus.pos.x, focus.pos.z);
  await step('Pronti', 100); if (!TEST) { try { renderer.setRenderTarget(post.main); const ready = renderer.compileAsync(scene, views[0].cam); renderer.setRenderTarget(null); await ready; } catch { /* la compilazione avverrà al primo fotogramma */ } }
  $('load').hidden = true; $('modes').hidden = $('links').hidden = false; $('fade').style.opacity = 0; G.state = 'menu'; menus.show('home'); const code = location.hash.slice(1).toUpperCase(); if (/^[A-Z0-9]{4}$/.test(code)) menus.invite(code); else if (!coarse) $('modes').querySelector('button').focus({ preventScroll: true });
  if (!TEST) requestAnimationFrame(frame); else self.YAKO = { G, player, p2, miss, sound, save, renderer, city, post: () => post, traffic: () => traffic, people: () => people, step: sim, draw, press, input, roads, nodes, alleys, U, quality, auto: () => auto, hud, THREE, districtAt, views: () => views, startRace, startCity, api, menus, net, mates, fleet, special, quit, getTrack, tv: () => tv, land: () => land, terrain, loops, title: i => { shot = i; shotT = 0; } }; self.READY = 1;
}
function quality(name) {
  qName = name; Q = QUALITY[name]; U.uInterior.value = Q.interior; for (const o of [ground?.mesh, rain, splash, ...(traffic ? [...traffic.meshes, traffic.lights.pools, traffic.lights.glare] : [])]) if (o) scene.remove(o); const T = people?.track || null; if (people) people.dispose(scene); if (post) { post.main?.dispose(); post.m?.forEach(t => t.dispose()); ground.mirror.rt?.dispose(); }
  ground = buildGround(Q); rain = Sky.buildRain(Q); splash = Sky.buildSplash(Q); scene.add(ground.mesh, rain, splash); traffic = new Traffic(scene, carMat, Q); people = new People(scene, Q); people.track = T; post = new Post(renderer, Q); post.fin.uniforms.uNoise.value = U.uNoise.value; dyn = 1; sizeW = 0;
  traffic.onHonk = c => { const d = Math.hypot(c.x - player.pos.x, c.z - player.pos.z); if (d < 60) sound.horn(0.09 * (1 - d / 60), 0, c.L > 6); }; traffic.onCrash = (k, c) => { hitFx(player, k, true); if (k > 5) setTimeout(() => c.ok && sound.horn(0.07), 700); };
  traffic.onNear = () => { if (G.state !== 'city' || auto || net.on) return; earn(40, 'Sfiorato'); sound.ui('near'); player.boost = Math.min(1, player.boost + 0.08); }; people.onYelp = p => { if (G.state === 'city') sound.yelp(clamp((p.x - player.pos.x) * 0.1, -1, 1)); };
}
function resize() {
  const w = innerWidth, h = innerHeight; if (!w || !h) return; G.dirty = 3; const r = Math.min(devicePixelRatio || 1, Q.scale) * dyn, W = Math.max(320, Math.round(w * r)), H = Math.max(180, Math.round(h * r)), n = views.length; if (W !== sizeW || H !== sizeH || !post.main) { sizeW = W; sizeH = H; renderer.setSize(W, H, false); post.resize(W, H); ground.mirror.resize(W / n * Q.reflect, H * Q.reflect); }
  views.forEach((v, i) => { v.cam.aspect = w / n / h; v.rect = [Math.round(W / n) * i, 0, Math.round(W / n), H]; }); hud?.resize();
}
function setViews(list) { views = list; sizeW = 0; $('hud').classList.toggle('duo', list.length > 1); resize(); }

// ---------------------------------------------------------------- stati
const flip = (fn, ms = 260) => { const f = $('fade'); f.style.transition = `opacity ${ms}ms`; f.style.opacity = 1; setTimeout(() => { fn(); f.style.transition = 'opacity .7s'; f.style.opacity = 0; }, TEST ? 0 : ms); };
const profile = () => ({ name: cleanName(save.name), veh: save.car, paint: PAINTS[save.paint] ?? PAINTS[0], neon: NEONS[save.neon] ?? NEONS[0] });
function audio() { sound.station = save.set.station || 0; sound.vol = { music: save.set.music, fx: save.set.fx }; try { sound.init(); } catch (e) { console.warn('audio non disponibile', e); } }
function clearRun() { if (tv) { tv.dispose(); tv = null; } closeRoads(null); people.track = null; for (const p of people.list) p.b = null; ghost.hide(); auto = null; miss.offers = []; miss.drop(); miss.on = false; U.uCount.value = -1; G.race = null; G.over = false; $('tags').textContent = ''; $('order').textContent = ''; rhs = []; $('rhs').textContent = ''; $('hud').classList.remove('racing'); hud.say('', '', 1); rec = null; }

function startCity(free) {
  audio(); sound.ui('ok'); flip(() => {
    clearRun(); G.state = 'city'; G.cityFree = !!free; G.paused = false; menus.hide(); player.setKind(save.car); player.id = 0; const r = roads[1][5], k = net.on ? net.players.findIndex(p => p.id === net.me) : 0; player.place(r.c + 1.95, roads[0][5].c + 24 + k * 8, 0); wireCar(player); mates.clear(); if (net.on) for (const p of net.players) if (p.id !== net.me) addMate(p);
    const v = new View(0, player); v.mode = save.set.viewCity; setViews([v]); traffic.populate(player.pos.x, player.pos.z); $('hud').classList.toggle('on', !hideHud); $('touch').classList.add('on'); miss.on = !free && !net.on; zoneKey = null; $('view').focus({ preventScroll: true }); subtitle();
    if (net.on) hud.say('Centrale', 'La città è vostra. Ognuno vede il proprio traffico, ma vi incontrate davvero.', 7000); else if (!free && !save.done) hud.say('Centrale', 'Segui le frecce fino alla colonna di luce e rallenta per caricare.', 9000); else if (free) hud.say('Centrale', 'Nessuna consegna stanotte. Accendi la radio e vai.', 6000);
  });
}
function addMate(p) { const v = new Vehicle(p.veh); v.remote = true; v.place(0, -4000, 0); mates.set(p.id, { ...p, v }); fleet.kind(v.kind); }

// c: { mode, track, rev, laps, diff, num, split, grid?, at?, seed }
function startRace(c) {
  audio(); sound.ui('ok'); G.cfg = c; const seed = c.seed || (Math.random() * 1e9) | 0, R = rng(seed); let entries = c.grid;
  if (!entries) { const me = [{ ...profile(), name: save.name ? cleanName(save.name) : c.split ? 'Giocatore 1' : 'Tu', id: 'me', kind: 'human' }]; if (c.split) me.push({ name: 'Giocatore 2', veh: save.car2, paint: PAINTS[(save.paint + 3) % PAINTS.length], neon: NEONS[(save.neon + 1) % 6], id: 'me2', kind: 'human' }); const ai = c.mode === 'cronometro' ? [] : G.champ ? G.champ.rivals : rivals(Math.max(0, c.num - me.length), [], R, c.diff); entries = [...ai, ...me]; }
  flip(() => {
    clearRun(); G.state = 'race'; G.paused = false; menus.hide(); const T = getTrack(c.track, c.rev); tv = new TrackView(scene, T); if (T.land) { const g = T.grid(0); land.update(g.x, g.z, 330, 99); } closeRoads(T); people.track = T.land ? null : T; for (const e of entries) { if (e.id === 'me' || (net.on && e.id === net.me)) e.vehicle = player; else if (e.id === 'me2') e.vehicle = p2; else delete e.vehicle; fleet.kind(vehicle(e.veh).id); }
    const race = G.race = new Race({ ...c, seed, entries, client: net.role === 'guest', startAt: c.at ? (net.now() - c.at) / 1000 : -4.4, cb: { count, lap: onLap, finish: onFinish, out: onOut, end: onEnd, fall: r => { if (r.v.sunk) splash1(r.v); if (isMine(r)) { hud.toast(r.v.sunk ? 'In acqua!' : 'Fuori pista!', 'bad'); sound.ui('late'); for (const w of views) if (w.r === r) w.snap = true; } }, bump: (a, b, k) => { const l = a.v.remote && b.v.remote ? null : a; if (l) { const d = Math.min(...views.map(w => Math.hypot(a.v.pos.x - w.v.pos.x, a.v.pos.z - w.v.pos.z))); if (d < 30) { sound.crash(k * (1 - d / 40)); for (const w of views) if (w.v === a.v || w.v === b.v) w.shake = Math.min(1, w.shake + k * 0.05); } } } } });
    const mine = race.racers.filter(r => r.v === player || (c.split && r.v === p2)).sort((a, b) => (a.v === player ? -1 : 1)); for (const r of race.racers) if (!r.v.remote) wireCar(r.v, r);
    setViews(mine.map((r, i) => { const v = new View(i, r.v); v.r = r; v.mode = i ? save.set.viewRace2 ?? save.set.viewRace : save.set.viewRace; return v; })); rhs = mine.map(r => new RaceHud($('rhs'), r)); $('hud').classList.add('racing', 'on'); $('touch').classList.toggle('on', !c.split); $('view').focus({ preventScroll: true }); if (!T.land) traffic.populate(player.pos.x, player.pos.z); hud.track = T;
    if (c.mode === 'cronometro') { rec = { cur: [], t: 0, best: null }; try { const g = JSON.parse(localStorage.getItem(ghostKey(T))); if (g && Array.isArray(g.d)) { rec.best = g; ghost.show(g.veh); } } catch { /* nessun fantasma salvato */ } }
    if (save.set.fast && sound.station < SONGS.length && !SONGS[sound.station]?.race) { songBack = sound.station; sound.tune(SONGS.findIndex(s => s.race), true); } hud.say(T.d.name, c.mode === 'inseguimento' ? 'Chi è ultimo quando scade il tempo è fuori.' : c.mode === 'cronometro' ? 'Un giro, da solo, contro il tuo fantasma.' : T.d.sub, 4200);
  });
}
function wireCar(v, r) {
  const near = () => { let d = 1e9; for (const w of views) if (w.v) d = Math.min(d, Math.hypot(w.v.pos.x - v.pos.x, w.v.pos.z - v.pos.z)); return d; }; v.onHit = (k, kind) => { const d = near(); if (d < 32) hitFx(v, k * (1 - d / 40), false, kind); };
  v.onLand = (k, air) => { const d = near(); if (d < 40) { sound.burst(0.22, 'lowpass', 700, 0.8, clamp(k / 26, 0.06, 0.4) * (1 - d / 45), 120); for (let i = 0; i < 14; i++) spray.emit(v.pos.x + (Math.random() - 0.5) * 2.2, v.gy + 0.15, v.pos.z + (Math.random() - 0.5) * 3, v.vel.x * 0.3 + (Math.random() - 0.5) * 7, 1.5 + Math.random() * 2.5, v.vel.z * 0.3 + (Math.random() - 0.5) * 7, 0.34, 0.55); } for (const w of views) if (w.v === v) { w.shake = Math.min(1, w.shake + k * 0.022); if (air > 0.75 && r) toast(w, `Volo di ${(air * Math.abs(v.speed)).toFixed(0)} metri`, 'good'); } };
  v.onPad = kind => { const d = near(); if (d < 30) sound.burst(kind ? 0.35 : 0.5, kind ? 'highpass' : 'bandpass', kind ? 1800 : 700, 1, 0.22 * (1 - d / 32), kind ? 5200 : 3200); };
}
const toast = (w, t, k) => { if (!w || w.k === 0 || views.length < 2) hud.toast(t, k); else hud.toast(t, k); };

// ---- eventi di gara
const isMine = r => views.some(w => w.r === r);
function count(k) { U.uCount.value = k; if (k > 0) { sound.tone(440, 0.16, 0.16, 'square'); for (const h of rhs) h.big(String(k)); } else { U.uCount.value = -1; sound.tone(880, 0.5, 0.18, 'square'); for (const h of rhs) h.big('走れ', 900); } }
function onLap(r, t) {
  if (!isMine(r)) return; const T = G.race.track, key = T.d.id + (T.rev ? '~' : ''), b = save.laps[key]; if (!b || t < b.t) { save.laps[key] = { t, veh: r.veh }; store(); hud.toast(`Giro record ${clock(t)}`, 'good'); sound.ui('near'); } else hud.toast(`Giro in ${clock(t)}`);
  if (rec && r.v === player) { if (!rec.best || t < rec.best.t) { rec.best = { t, veh: r.veh, d: rec.cur }; try { localStorage.setItem(ghostKey(T), JSON.stringify(rec.best)); } catch { /* spazio non disponibile */ } ghost.show(r.veh); } rec.cur = []; rec.t = 0; } if (r.lap === G.race.laps && G.race.mode !== 'cronometro' && G.race.mode !== 'inseguimento') { hud.toast('Ultimo giro!', 'cash'); sound.ui('take'); }
}
function onFinish(r) { if (net.on && !r.v.remote) net.tell({ k: 'fin', i: r.id, t: r.finish, b: r.best }); if (isMine(r)) { const p = G.race.racers.filter(q => q.finish && q.finish <= r.finish).length; rhs[views.findIndex(w => w.r === r)]?.big(p + '°', 2600); sound.ui(p <= 3 ? 'done' : 'late'); } }
function onOut(r) { if (net.role === 'host') net.tell({ k: 'out', i: r.id }); hud.toast(isMine(r) ? 'Sei fuori!' : `${r.name} è fuori`, 'bad'); sound.ui('late'); for (let i = 0; i < 30; i++) spray.emit(r.v.pos.x, 0.6, r.v.pos.z, (Math.random() - 0.5) * 10, Math.random() * 6, (Math.random() - 0.5) * 10, 0.7, 0.9, 0.2); if (isMine(r)) { const w = views.find(q => q.r === r), n = G.race.order.find(q => !q.out); if (n) w.v = n.v; } }
const rowsOf = o => o.map((r, i) => ({ id: r.id, name: r.name, veh: r.veh, pos: i + 1, t: r.finish || r.est || 0, est: !r.finish, best: r.best || 0, out: r.out || 0, ai: r.isAI }));
function onEnd(order) { const rows = rowsOf(order); if (net.role === 'host') net.tell({ k: 'end', rows }); finishRace(rows); }
function finishRace(rows) {
  if (G.over) return; G.over = true; const c = G.cfg, T = getTrack(c.track, c.rev), me = rows.find(r => r.id === (net.on ? net.me : 'me')), pos = me?.pos || rows.length, f = { facile: 0.7, media: 1, difficile: 1.45 }[c.diff || 'media'] * (0.7 + T.d.stars * 0.3) * (T.land ? 1.6 : 1); const solo = rows.length < 2, prize = solo ? 0 : Math.round(([1500, 950, 650, 400, 250, 150, 100, 80][pos - 1] || 80) * f / 10) * 10; save.yen += prize; hud.money(save.yen);
  if (G.champ) { for (const r of rows) G.champ.pts.set(r.id, (G.champ.pts.get(r.id) || 0) + (POINTS[r.pos - 1] || 0)); } store(); menus.results(rows, { prize, pos, track: T, champ: G.champ, online: net.role });
}
function nextRace() {
  const c = G.champ; if (net.on) { if (net.role === 'host') { net.live = null; net.tell({ k: 'lobby2' }); net.lobby(); } toLobby(); return; } if (!c) return startRace({ ...G.cfg, seed: 0, grid: null }); c.i++; if (c.i < c.cup.tracks.length) return startRace({ ...G.cfg, track: c.cup.tracks[c.i], laps: 0, seed: 0, grid: null }); quit('race');
}
function startCup(cup, c) { G.champ = { cup, i: 0, pts: new Map(), rivals: rivals(c.num - (c.split ? 2 : 1), [], Math.random, c.diff) }; startRace({ ...c, mode: 'campionato', track: cup.tracks[0], laps: 0 }); }
function quit(to = 'home') { if (net.on && to !== 'lobby') net.leave(); flip(() => { clearRun(); G.champ = null; G.state = 'menu'; G.paused = false; setViews([new View(0)]); $('hud').classList.remove('on'); $('touch').classList.remove('on'); $('pause').hidden = $('results').hidden = true; restoreSong(); sound.resume(); focus.pos.set(...SHOTS[0](0)[0]); traffic.populate(focus.pos.x, focus.pos.z); menus.show(to); }); store(); }
const toLobby = () => quit('lobby');
function restoreSong() { if (songBack !== null) { const s = songBack; songBack = null; if (SONGS[sound.station]?.race) sound.tune(s, true); } }
function pause(on) { if (on && (G.state === 'race' || G.state === 'city') && !G.paused && !G.over) { G.paused = true; $('hud').classList.remove('on'); $('touch').classList.remove('on'); menus.pause(true); if (!net.on) sound.suspend(); store(); } else if (!on && G.paused) { G.paused = false; menus.pause(false); $('hud').classList.toggle('on', !hideHud); $('touch').classList.toggle('on', views.length < 2); $('view').focus({ preventScroll: true }); sound.resume(); last = performance.now(); } }

// ---------------------------------------------------------------- comandi
const VIEW = ['Visuale inseguimento', 'Visuale larga', 'Visuale cofano', 'Visuale paraurti', 'Vista dall’alto'], NEXT = [1, 2, 3, 4, 0];
function press(a, who = 0) {
  if (a === 'pause') { if (menus.over()) return menus.back(); return pause(!G.paused); } if ((G.state !== 'race' && G.state !== 'city') || G.paused) return; const w = views[who] || views[0], v = w.v, race = G.race;
  if (a === 'camera') { w.cine = null; w.mode = NEXT[w.mode]; w.snap = w.mode !== 4 && w.mode !== 0; save.set[G.state === 'race' ? (who ? 'viewRace2' : 'viewRace') : 'viewCity'] = w.mode; hud.toast(VIEW[w.mode]); } else if (a === 'cine') { w.cine = w.cine ? null : { t: 0 }; w.snap = true; hud.toast(w.cine ? 'Camera da film' : VIEW[w.mode]); }
  else if (a === 'horn') { sound.horn(0.16); if (net.on && performance.now() - lastHorn > 300) { lastHorn = performance.now(); net.tell({ k: 'horn' }); } } else if (a === 'radio') { sound.tune(sound.station + 1); save.set.station = sound.station; songBack = null; const s = sound.stationName(); hud.toast(s[0] === '--.-' ? 'Radio spenta' : `FM ${s[0]}  ${s[1]}`); } else if (a === 'zoom') hud.zoom = 1 - hud.zoom; else if (a === 'hud') { hideHud = !hideHud; $('hud').classList.toggle('on', !hideHud); } else if (a === 'lights') lampsOn = !lampsOn;
  else if (a === 'reset') { if (race) { if (w.r && !w.r.out && race.time > 0) { race.reset(w.r); w.snap = true; } } else rescue(w); } else if (a === 'auto' && G.state === 'city') toggleAuto(); else if (a === 'drop' && miss.job) { miss.drop(); hud.toast('Carico lasciato in centrale', 'bad'); } void v;
}
function wire() {
  input.on = press; input.enabled = () => (G.state === 'race' || G.state === 'city') && !G.paused; input.bindTouch($('touch')); input.bindOrbit($('view'));
  addEventListener('pagehide', () => { store(); if (net.on) net.leave(); }); document.addEventListener('visibilitychange', () => { behind(document.hidden && net.on); if (document.hidden) { if (!net.on) { pause(true); sound.suspend(); } } else if (!G.paused || net.on) { sound.resume(); last = performance.now(); } });
  miss.cb = {
    taken: (j, D) => { hud.say(j.who, `${j.line}`, 7000); hud.toast(`Caricato: ${j.what}`, 'good'); hud.toast(`Destinazione ${D.name}`); sound.ui('take'); }, damage: (j, d) => { if (d > 0.05) hud.toast(`Carico −${Math.round(d * 100)}%`, 'bad'); },
    done: r => { save.yen += r.total; save.done++; save.best = Math.max(save.best, r.total); hud.money(save.yen); hud.toast(`+${yen(r.total)}`, 'cash'); if (r.late) hud.toast('In ritardo, paga ridotta', 'bad'); else if (r.tip) hud.toast(`Mancia per la velocità ${yen(r.tip)}`, 'good'); if (r.bonus) hud.toast(`Impeccabile, serie di ${r.streak}: ${yen(r.bonus)}`, 'good'); hud.say(r.j.who, r.late ? 'Meglio tardi che mai. Più o meno.' : r.j.health < 0.45 ? 'Era così anche quando te l’ho affidato?' : r.j.ok); sound.ui(r.late ? 'late' : 'done'); subtitle(); store(); } };
  // ---- rete
  net.cb = {
    lobby: () => { menus.lobby(); if (G.state === 'city') { for (const p of net.players) if (p.id !== net.me) { const m = mates.get(p.id); if (!m) addMate(p); else if (m.veh !== p.veh || m.paint !== p.paint || m.neon !== p.neon) { Object.assign(m, p); m.v.setKind(p.veh); fleet.kind(m.v.kind); } } for (const id of [...mates.keys()]) if (!net.players.some(p => p.id === id)) mates.delete(id); } },
    joined: p => { hud.toast(`${p.name} è entrato`, 'good'); if (net.live === 'citta') net.to(p.id, { k: 'start', cfg: { mode: 'citta' } }); }, left: (id, name) => gone(id, name), warn: () => {},
    lost: () => { menus.netMsg('L’host ha chiuso la stanza o il collegamento è caduto.'); if (G.state !== 'menu') quit('online'); else menus.show('online'); },
    state: (id, d, t) => { if (!Array.isArray(d) || d.length < 12 || !d.every(Number.isFinite)) return; const r = G.race?.racers.find(q => q.id === id), o = r || mates.get(id); if (!o || !o.v.remote) return; const n = o.v.net; if (n && t < n.t) return; if (!n) { o.v.pos.set(d[0], 0, d[1]); o.v.yaw = d[3]; o.v.y = d[2]; } o.v.net = { d, t }; if (r) { r.prog = d[10]; r.lap = d[11]; } },
    msg: m => {
      const race = G.race, r = race?.racers.find(q => q.id === m.i); if (m.k === 'start' && m.cfg) { const c = m.cfg; if (!TRACKS.some(t => t.id === c.track) && c.mode !== 'citta') return; if (c.mode === 'citta') return startCity(true); startRace({ mode: c.mode, track: c.track, rev: !!c.rev, laps: c.laps | 0, diff: c.diff, seed: c.seed, at: +m.at, grid: (c.grid || []).slice(0, MAX).map(e => ({ id: String(e.id), name: cleanName(e.name), veh: vehicle(e.veh).id, paint: e.paint & 0xffffff, neon: e.neon & 0xffffff, isAI: !!e.ai, kind: e.id === net.me ? 'human' : 'remote' })) }); }
      else if (m.k === 'fin' && r && r.v.remote) { r.finish = +m.t || race.time; r.best = +m.b || 0; if (net.role === 'guest' || !r.isAI) race.rank(); } else if (m.k === 'out' && r && net.role === 'guest') race.eliminate(r); else if (m.k === 'end' && Array.isArray(m.rows) && net.role === 'guest' && race) { race.over = true; finishRace(m.rows.slice(0, MAX).map((q, i) => ({ id: String(q.id), name: cleanName(q.name), veh: vehicle(q.veh).id, pos: i + 1, t: +q.t || 0, est: !!q.est, best: +q.best || 0, out: +q.out || 0, ai: !!q.ai }))); }
      else if (m.k === 'lobby2') toLobby(); else if (m.k === 'bye') gone(m.i, null); else if (m.k === 'close') net.cb.lost(net.leave()); else if (m.k === 'horn') { const o = r || mates.get(m.i); if (o) { const d = Math.hypot(o.v.pos.x - player.pos.x, o.v.pos.z - player.pos.z); if (d < 80) sound.horn(0.13 * (1 - d / 80)); } } } };
}
function gone(id, name) { const r = G.race?.racers.find(q => q.id === id); name = name || r?.name || mates.get(id)?.name; if (name) hud.toast(`${name} è uscito`, 'bad'); mates.delete(id); if (r && !r.out) { r.isAI = true; if (net.role === 'host' && !r.finish) { r.kind = 'ai'; r.v.remote = false; r.v.W = null; wireCar(r.v, r); } } }
function hostStart(s) { // l'arbitro compone la griglia e dà il via
  net.live = s.mode === 'citta' ? 'citta' : 'gara'; if (s.mode === 'citta') { net.tell({ k: 'start', cfg: { mode: 'citta' } }); return startCity(true); } const seed = (Math.random() * 1e9) | 0, R = rng(seed), hum = net.players.map(p => ({ ...p })).sort(() => R() - 0.5), ai = rivals(Math.max(0, Math.min(s.ai, MAX) - hum.length), [], R, s.diff).map(a => ({ ...a, ai: true })), grid = [...ai, ...hum], at = performance.now() + 5200; const cfg = { mode: s.mode, track: s.track, rev: !!s.rev, laps: s.laps, diff: s.diff, seed, grid: grid.map(e => ({ id: e.id, name: e.name, veh: e.veh, paint: e.paint, neon: e.neon, ai: !!e.ai })) }; net.tell({ k: 'start', cfg, at });
  startRace({ ...cfg, at, grid: grid.map(e => ({ ...e, isAI: !!e.ai, kind: e.ai ? 'ai' : e.id === net.me ? 'human' : 'remote' })) });
}
const api = { save, store, G, net, player, p2, sound, input, PAINTS, NEONS, COST, CUPS, coarse, startCity, startRace, startCup, hostStart, quit, nextRace, pause, press, audio, profile, quality: q => { save.set.q = q; quality(q === 'auto' ? (G.weak ? 'low' : 'medium') : q); resize(); traffic.populate(focusPos().x, focusPos().z); perf.n = perf.bad = 0; store(); }, info: () => `Ora ${QUALITY[qName].label.toLowerCase()}, circa ${Math.round(fps)} fotogrammi al secondo.`, songs: SONGS, paint: () => {}, yen, money: () => hud.money(save.yen), restoreSong,
  preview(id, rev) { const T = getTrack(id, rev); if (G.preview === T) return; clearTimeout(api.pt); api.pt = setTimeout(() => { if (G.state !== 'menu') return; if (tv) tv.dispose(); tv = new TrackView(scene, T); G.preview = T; people.track = T.land ? null : T; for (const p of people.list) p.b = null; closeRoads(T); shotT = 0; views[0].snap = true; }, TEST ? 0 : 160); }, unpreview() { clearTimeout(api.pt); if (G.preview && G.state === 'menu') { tv?.dispose(); tv = null; people.track = null; closeRoads(null); } G.preview = null; views[0].snap = true; }, show(kind) { G.show = kind; if (kind) fleet.kind(kind); views[0].snap = true; } };
const focusPos = () => (G.state === 'menu' ? focus.pos : views[0].v.pos);
function subtitle() { $('wSub').textContent = net.on ? 'Giro insieme' : save.done ? `${save.done} ${save.done === 1 ? 'consegna' : 'consegne'}, miglior turno ${yen(save.best)}` : 'Primo turno'; }
function earn(v, why) { save.yen += v; hud.money(save.yen); hud.toast(`${why} +${yen(v)}`, 'good'); }
function hitFx(v, k, car, kind) { sound.crash(k); for (const w of views) if (w.v === v) w.shake = Math.min(1, w.shake + k * 0.05); if (v === player && G.state === 'city') { miss.damage(k * (car ? 1 : 0.9)); if (auto && k > 6) toggleAuto(); } const n = Math.min(26, k * 2.4); for (let i = 0; i < n; i++) spray.emit(v.pos.x + (Math.random() - 0.5) * 2, v.y + 0.4 + Math.random() * 0.6, v.pos.z + (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 9, 1 + Math.random() * 3, (Math.random() - 0.5) * 9, 0.14, 0.5); void kind; }

// rimette l'auto sulla strada più vicina, in città o fuori
function rescue(w = views[0]) {
  auto = null; const p = player.pos; if (inCity(p.x, p.z, 3)) { const l = nearestLane(); player.place(l.x, l.z, l.yaw); } else { let b = null; nearWays(p.x, p.z, (r, i, f, d) => { if (!b || Math.abs(d) < b.d) b = { r, i, d: Math.abs(d) }; }); if (!b) for (const r of Object.values(loops)) { const q = r.locate(p.x, p.z), d = Math.hypot(r.x[q.i] - p.x, r.z[q.i] - p.z); if (!b || d < b.d) b = { r, i: q.i, d }; } const { r, i } = b, fw = r.tx[i] * Math.sin(player.yaw) + r.tz[i] * Math.cos(player.yaw) >= 0 ? 1 : -1, o = 2.2 * fw; player.place(r.x[i] + r.tz[i] * o, r.z[i] - r.tx[i] * o, Math.atan2(r.tx[i] * fw, r.tz[i] * fw), r.y[i]); } w.snap = true;
}
// fuori città il pilota automatico guida con i comandi veri, tenendo la corsia
function cruise() {
  const a = auto, p = player, g = p.land; if (inCity(p.pos.x, p.pos.z, 3) || !g) { auto = null; hud.toast('Guidi tu'); return null; } let b = null; nearWays(p.pos.x, p.pos.z, (r, i, f, d) => { const end = r.closed ? 999 : (a.r === r && a.dir < 0 ? i : r.n - 1 - i) * r.ds, e = Math.abs(d) - r.w[i] - (r === a.r && end > 16 ? 9 : 0) - (r.closed ? 2 : 0); if ((!b || e < b.e) && e < 26) b = { r, i, f, d, e }; }); if (!b) { auto = null; hud.toast('Guidi tu'); return null; }
  const r = b.r, s = Math.sin(p.yaw), c = Math.cos(p.yaw); if (a.r !== r) { a.r = r; a.dir = r.tx[b.i] * s + r.tz[b.i] * c >= 0 ? 1 : -1; } const S = (b.i + b.f) * r.ds, v = Math.max(0, p.speed), look = 8 + v * 0.55, q = r.sample(S + a.dir * look, 2.3 * a.dir), da = wrapAngle(Math.atan2(q.x - p.pos.x, q.z - p.pos.z) - p.yaw); let k = 0; for (let e = 0; e < 30; e += 5) k = Math.max(k, Math.abs(r.k[r.at(b.i + a.dir * e)])); const rem = r.closed ? 999 : (a.dir < 0 ? b.i : r.n - 1 - b.i) * r.ds, turn = Math.abs(da) > 0.5 ? 7 : 24, want = Math.min(24, Math.sqrt(5.5 / Math.max(k, 1e-3)), 6 + rem * 0.16, turn);
  return { steer: clamp(da * 2.6, -1, 1), throttle: v < want ? 0.55 : 0, brake: v > want + 1.5 ? clamp((v - want) / 9, 0.3, 1) : 0, hand: false, boost: false };
}

// ---------------------------------------------------------------- pilota automatico in città
function nearestLane() { const a = new Agent(); a.L = 4.5; const s = Math.sin(player.yaw), c = Math.cos(player.yaw); let axis = Math.abs(s) > 0.7071 ? 0 : 1; const near = ax => roads[ax].reduce((b, r) => { const d = Math.abs(r.c - (ax === 0 ? player.pos.z : player.pos.x)); return d < b.d ? { d, r } : b; }, { d: 1e9 }); let n = near(axis); if (n.d > n.r.hw + 7) { const m = near(1 - axis); if (m.d < n.d) { axis = 1 - axis; n = m; } } const dir = (axis === 0 ? s : c) >= 0 ? 1 : -1, off = Math.abs((axis === 0 ? player.pos.z : player.pos.x) - n.r.c), lo = axis === 0 ? bounds.x0 : bounds.z0, hi = axis === 0 ? bounds.x1 : bounds.z1; a.onLane(axis, n.r, dir, n.r.lanes > 1 && off > 4.6 ? 1 : 0, clamp(axis === 0 ? player.pos.x : player.pos.z, lo + 4, hi - 4)); return a; }
function toggleAuto() { if (auto) { auto = null; hud?.toast('Guidi tu'); return; } if (!inCity(player.pos.x, player.pos.z, 3)) { auto = { land: true, r: null, dir: 1, blink: 0, from: { t: 1 } }; hud?.toast('Pilota automatico: goditi il panorama'); return; } auto = nearestLane(); auto.v = clamp(player.speed, 0, 15); auto.from = { x: player.pos.x, z: player.pos.z, yaw: player.yaw, t: 0 }; hud?.toast('Pilota automatico: goditi la città'); }
function driveAuto(dt) {
  const a = auto, goal = miss.on && miss.goal, s = Math.sin(a.yaw), c = Math.cos(a.yaw); let gap = 200; for (const o of traffic.cars) { if (!o.ok) continue; const ex = o.x - a.x, ez = o.z - a.z, f = ex * s + ez * c, l = Math.abs(ex * c - ez * s), dy = Math.abs(wrapAngle(o.yaw - a.yaw)); if (f > 0.5 && f < 50 && l < 1.5 && !(dy > 2.4 && a.mode === 'lane')) gap = Math.min(gap, f - o.L / 2 - 2.2); }
  for (const p of people.crossers) { const ex = p.x - a.x, ez = p.z - a.z, f = ex * s + ez * c, l = Math.abs(ex * c - ez * s); if (f > 1 && f < 20 && l < 1.9) gap = Math.min(gap, f - 2.6); }
  a.cruise = a.road.avenue ? 14 : 10.5; if (goal) { const d = Math.hypot(goal.x - a.x, goal.z - a.z); if (d < 26) a.cruise = 3.5 + d * 0.12; }
  a.think(dt, G.time, gap, (op, n) => { if (goal) { const r = route(n.x, n.z, goal.x, goal.z); if (r.length > 1) { const dx = r[1].x - r[0].x, dz = r[1].z - r[0].z, ax = Math.abs(dx) > Math.abs(dz) ? 0 : 1, dr = Math.sign(ax === 0 ? dx : dz), o = op.find(q => q.ax === ax && q.dir === dr); if (o) return o; } } const w = op.map(o => o.turn === 0 ? 3 : 2); let q = Math.random() * w.reduce((x, y) => x + y, 0); for (let i = 0; i < op.length; i++) { q -= w[i]; if (q <= 0) return op[i]; } return op[0]; }, q => traffic.oncoming(q)); a.move(dt);
  const F = a.from, p = player; F.t = Math.min(1, F.t + dt / 1.8); const k = F.t * F.t * (3 - 2 * F.t); if (F.t < 1) { F.x += Math.sin(F.yaw) * a.v * dt; F.z += Math.cos(F.yaw) * a.v * dt; } const ox = p.pos.x, oz = p.pos.z, oy = p.yaw; p.pos.x = lerp(F.x, a.x, k); p.pos.z = lerp(F.z, a.z, k); p.yaw = F.yaw + wrapAngle(a.yaw - F.yaw) * k;
  if (dt > 0) { p.vel.set((p.pos.x - ox) / dt, 0, (p.pos.z - oz) / dt); p.yawV = wrapAngle(p.yaw - oy) / dt; } p.speed = a.v; p.side = p.slip = p.y = p.gy = p.vy = p.air = 0; p.steer = damp(p.steer, clamp(p.yawV * 2.75 / Math.max(a.v, 2), -0.5, 0.5), 8, dt); p.brake = a.brake; p.throttle = 0.3; p.wheelA += a.v / 0.345 * dt; p.curb = damp(p.curb, onRoad(p.pos.x, p.pos.z) ? 0 : 0.15, 20, dt); p.roll = damp(p.roll, clamp(p.yawV * a.v * 0.004, -0.06, 0.06), 6, dt); p.pitch = damp(p.pitch, 0, 6, dt); p.boost = Math.min(1, p.boost + dt * 0.05); p.rpm = damp(p.rpm, 0.2 + a.v * 0.02, 5, dt); p.gear = clamp(1 + Math.floor(a.v / 5), 1, 4); p.boosting = p.reverse = false;
}

// ---------------------------------------------------------------- visuali
function keepOut(px, pz, cx, cz) { // accorcia la distanza se la camera entra in un muro o ha davanti un pilone
  const lx = cx - px, lz = cz - pz, L = Math.hypot(lx, lz) || 1; let lim = 1;
  for (const p of posts) { const ex = p.x - px, ez = p.z - pz, f = (ex * lx + ez * lz) / L; if (f < 2.9 || f > L + 0.6 || Math.abs(ex * lz - ez * lx) / L > p.r + 0.25) continue; lim = Math.min(lim, (f - p.r - 0.35) / L); }
  cx = px + lx * lim; cz = pz + lz * lim; for (let k = 0; k < 8; k++) { let bad = false; for (const b of collidersNear(cx, cz)) if (cx > b.x0 - 0.45 && cx < b.x1 + 0.45 && cz > b.z0 - 0.45 && cz < b.z1 + 0.45) { bad = true; break; } if (!bad) return lim * (1 - k / 8); cx = lerp(cx, px, 1 / (8 - k)); cz = lerp(cz, pz, 1 / (8 - k)); } return 0.12;
}
const RC = rng(99), CUT = Math.log(12.5), HIGH = Math.log(320);
class View {
  constructor(k, v = null) { this.k = k; this.v = v; this.cam = new THREE.PerspectiveCamera(62, 1, 0.3, 3400); this.cam.layers.enable(1); this.mode = 0; this.snap = true; this.yaw = 0; this.dist = 1; this.orb = { x: 0, y: 0 }; this.look = new V3(); this.vel = new V3(); this.old = new V3(); this.cut = HIGH; this.top = 0; this.shake = 0; this.cine = null; this.rect = [0, 0, 1, 1]; this.haze = new THREE.Color(0.03, 0.02, 0.05); this.amb = new THREE.Color(0, 0, 0); this.fog = 0.0042; this.boost = 0; }
  fov(dt, v) { if (this.cam.aspect < 1) v += 12; this.cam.fov = this.snap ? v : damp(this.cam.fov, v, 5, dt); }
  aim(dt, back) {
    const p = this.v, cam = this.cam, cl = this.look, sp = Math.abs(p.speed), O = this.k ? { x: 0, y: 0, idle: 9 } : input.orbit; if (!this.k) { O.idle += dt; if (O.idle > 1.6 && sp > 4) { O.x = damp(O.x, 0, 2.2, dt); O.y = damp(O.y, 0, 2.2, dt); } } this.orb.x = damp(this.orb.x, O.x, 14, dt); this.orb.y = damp(this.orb.y, O.y, 14, dt); const bob = p.h + p.heave * 0.4, m = this.mode, s = Math.sin(p.yaw), c = Math.cos(p.yaw);
    if (m === 4) { // dall'alto, come nei giochi di corse di una volta
      const fix = save.set.top === 'fissa', want = fix ? Math.PI : p.yaw + (back ? Math.PI : 0); if (this.snap) this.yaw = want; this.yaw += wrapAngle(want - this.yaw) * (1 - Math.exp(-(fix ? 9 : 2.5) * dt)); const y = this.yaw + this.orb.x, wide = cam.aspect < 1.1 ? 1.32 : 1, h = (26 + sp * 0.16 + this.orb.y * 14) * wide, D = (fix ? 11 : 14.5) * wide, a = this.lead ||= new V3(); const lx = p.vel.x * (fix ? 0.24 : 0.15), lz = p.vel.z * (fix ? 0.24 : 0.15); if (this.snap) a.set(lx, p.y, lz); a.x = damp(a.x, lx, 2.6, dt); a.z = damp(a.z, lz, 2.6, dt); a.y = damp(a.y, p.gy, 4, dt); cl.set(p.pos.x + a.x + Math.sin(y) * 3.4, a.y + 0.6, p.pos.z + a.z + Math.cos(y) * 3.4); cam.position.set(cl.x - Math.sin(y) * D, a.y + h, cl.z - Math.cos(y) * D); cam.up.set(0, 1, 0); this.lift(p, 5); this.fov(dt, 46 + Math.min(6, sp * 0.1) + (p.boosting ? 3 : 0)); return; }
    if (m >= 2) { const o = m === 2 ? p.S.eye || [Math.min(1.15, p.S.hl * 0.5), 1.02] : [p.S.hl + 0.12, 0.52], y = p.yaw + (back ? Math.PI : 0) + this.orb.x, f = back ? -p.S.hl - 0.2 : o[0]; cam.position.set(p.pos.x + s * f, o[1] + bob, p.pos.z + c * f); cl.set(cam.position.x + Math.sin(y) * 10, cam.position.y - 0.35 + p.pitch * -14 + this.orb.y * -4, cam.position.z + Math.cos(y) * 10); cam.up.set(c * -p.roll * 0.5, 1, s * p.roll * 0.5); this.fov(dt, 74 + sp * 0.26); return; }
    const big = Math.max(0, p.S.hl - 2.3), vy = sp > 3 && p.speed > 0 ? Math.atan2(p.vel.x, p.vel.z) : p.yaw, want = p.yaw + wrapAngle(vy - p.yaw) * 0.45; if (this.snap) this.yaw = want; this.yaw += wrapAngle(want - this.yaw) * (1 - Math.exp(-(auto ? 2.6 : 4.6) * dt)); const y = this.yaw + this.orb.x + (back ? Math.PI : 0), far = (m === 1 ? 10.5 : 6.3) + big * 1.6, D = (far + (p.boosting ? 0.9 : 0) + sp * 0.018) * (1 - this.orb.y * 0.1), h = (m === 1 ? 3.7 : 2.05) + big * 0.7 + this.orb.y * 5; let cx = p.pos.x - Math.sin(y) * D, cz = p.pos.z - Math.cos(y) * D; const k = p.y > 1.2 ? 1 : keepOut(p.pos.x, p.pos.z, cx, cz); this.dist = k < this.dist ? k : damp(this.dist, k, 3, dt); if (this.snap) this.dist = k; cx = lerp(p.pos.x, cx, this.dist); cz = lerp(p.pos.z, cz, this.dist);
    this.vh = this.snap ? p.y : damp(this.vh ?? p.y, p.y, p.air ? 5 : 11, dt); const sl = this.sl = this.snap ? p.slope : damp(this.sl || 0, p.air > 0.1 ? 0 : p.slope, 5, dt), dr = back ? -1 : 1; cam.position.set(cx, h + this.vh + p.curb * 0.6 + (1 - this.dist) * 1.3 - sl * D * 0.75 * dr, cz); cl.set(p.pos.x + Math.sin(y) * 4.5, 1.05 + big * 0.3 + this.vh + sl * 3.4 * dr, p.pos.z + Math.cos(y) * 4.5); this.lift(p, 0.9); cam.up.set(0, 1, 0); this.fov(dt, 62 + Math.min(16, sp * 0.27) + (p.boosting ? 7 : 0));
  }
  lift(p, m) { if (p.city) return; const c = this.cam.position, y = terrain(c.x, c.z) + m; if (c.y < y) c.y = y; }
  film(dt) { // camere a bordo strada che aspettano il passaggio dell'auto
    const p = this.v, cam = this.cam, C = this.cine, d = C.p ? Math.hypot(C.p.x - p.pos.x, C.p.z - p.pos.z) : 1e9; C.t -= dt; const past = C.p && (p.pos.x - C.p.x) * Math.sin(p.yaw) + (p.pos.z - C.p.z) * Math.cos(p.yaw) > 16;
    if (C.t <= 0 || past || d > 60) { const kind = RC(), v = Math.max(6, Math.abs(p.speed)); C.t = 7; const s = Math.sin(p.yaw), c = Math.cos(p.yaw); C.k = kind < 0.55 ? 'road' : kind < 0.8 ? 'side' : 'high'; if (C.k === 'side') { C.sd = RC() < 0.5 ? -1 : 1; C.p = new V3(p.pos.x, 0, p.pos.z); } else { const a = clamp(v * 1.7, 12, 34), sd = RC() < 0.5 ? -1 : 1, off = C.k === 'high' ? 1 : 5.2, x = p.pos.x + s * a + c * sd * off, z = p.pos.z + c * a - s * sd * off, k = keepOut(p.pos.x, p.pos.z, x, z); C.p = new V3(lerp(p.pos.x, x, k), (C.k === 'high' ? 7.4 : RC.range(0.5, 1.5)) + p.y, lerp(p.pos.z, z, k)); } C.f = C.k === 'high' ? 46 : RC.range(30, 48); }
    if (C.k === 'side') { const y = p.yaw + C.sd * (1.15 + Math.sin(C.t * 0.5) * 0.35), D = 3.3 + p.S.hl, x = p.pos.x + Math.sin(y) * D, z = p.pos.z + Math.cos(y) * D, k = keepOut(p.pos.x, p.pos.z, x, z); cam.position.set(lerp(p.pos.x, x, k), 0.85 + p.y, lerp(p.pos.z, z, k)); C.p.set(p.pos.x, 0, p.pos.z); } else cam.position.copy(C.p); this.look.set(p.pos.x, 0.75 + p.y, p.pos.z); cam.up.set(0, 1, 0); cam.fov = C.f + (cam.aspect < 1 ? 14 : 0); this.lift(p, 0.6);
  }
}
// inquadrature dei menu
const sb = (k, a, e) => { const I = special(k).inner; return [I.x0 + (I.x1 - I.x0) * a, I.z0 + (I.z1 - I.z0) * e]; };
const SHOTS = [
  t => { const x = roads[1][5].c + 2.4, z = roads[0][2].c + 14 + t * 2.4; return [[x, 1.5, z], [x - 0.8, 3.4, z + 30], 60]; },
  t => { const p = sb('luna', 0.92, 0.38); return [[p[0] - t * 1.2, 2.4, p[1] + t * 1.6], [...sb('luna', 0.36, 0.78)].flatMap((q, i) => (i ? [15, q] : [q])), 66]; },
  t => { const al = alleys.find(a => a.block.key === 'yokocho' && a.axis === 0) || alleys[0]; return [[al.x0 + 9 + t * 1.5, 1.55, al.c - 0.4], [al.x0 + 40 + t * 1.5, 2.5, al.c + 0.3], 58]; },
  t => { const p = sb('shrine', 0.46, 0.19), q = sb('shrine', 0.46, 0.6); return [[p[0], 1.6, p[1] + t * 1.5], [q[0], 1.7, q[1] + 10], 58]; },
  t => { const x = roads[1][6].c + 6.6, z = roads[0][5].c + 24 + t * 2; return [[x, 1.7, z], [x - 3.6, 5.2, z + 30], 66]; },
  t => { const x = roads[1][2].c + 2.4, z = roads[0][6].c + 16 + t * 2; return [[x, 1.6, z], [x - 0.6, 3, z + 30], 60]; },
  t => { const c = city.plaza, a = 2.2 + t * 0.03; return [[c.x + Math.cos(a) * 19, 2.6, c.z + Math.sin(a) * 19], [c.x - Math.sin(a) * 6, 13.5, c.z + Math.cos(a) * 6], 70]; }
  , t => { const r = loops.tengu, i = Math.round(0.60 * r.n), a = t * 0.035; return [[r.x[i] - 30 + t * 1.4, r.y[i] + 22, r.z[i] - 40], [r.x[i] - 20 + Math.sin(a) * 60, r.y[i] - 6, r.z[i] + 160], 58]; },
  t => { const r = loops.ryu, i = Math.round(0.105 * r.n) + Math.round(t * 1.5); return [[r.x[i], r.y[i] + 2.4, r.z[i]], [r.x[i + 30], r.y[i + 30] + 4, r.z[i + 30]], 62]; },
  t => [[1560 + t * 1.2, 34, 330 - t * 2], [1690, 22, 205], 52],
  t => { const r = loops.jigoku, i = Math.round(0.30 * r.n) + Math.round(t * 1.5); return [[r.x[i], r.y[i] + 9, r.z[i]], [-1330, 190, 1430], 58]; }
]; let shot = 0, shotT = 0; const SHOT = 10, model = new Vehicle(); let modelAt = null;
function menuCam(w, dt) {
  shotT += dt; const cam = w.cam, cl = w.look; cam.up.set(0, 1, 0); w.mode = 0;
  if (G.show) { if (!modelAt) { const r = roads[1][5]; modelAt = [r.c + 1.2, roads[0][2].c + 34]; } if (model.kind !== G.show) model.setKind(G.show); if (model.pos.x !== modelAt[0]) model.place(modelAt[0], modelAt[1], 0.5); const a = 0.9 + Math.sin(shotT * 0.16) * 0.9 + 2.4, D = 6.2 + model.S.hl * 1.55; for (const c of traffic.cars) if (c.ok && Math.hypot(c.x - modelAt[0], c.z - modelAt[1]) < 16) c.ok = false; cam.position.set(modelAt[0] + Math.sin(a) * D, 1.5 + model.S.hl * 0.25, modelAt[1] + Math.cos(a) * D); cl.set(modelAt[0], 0.7 + (model.S.hl > 2.6 ? 0.5 : 0), modelAt[1]); cam.fov = cam.aspect < 1 ? 58 : 42; return; }
  if (G.preview) { const T = G.preview, s = 20 + shotT * 17, p = T.main.sample(s), q = T.main.sample(s + 16), y = Math.atan2(q.x - p.x, q.z - p.z); w.yaw = w.snap ? y : w.yaw + wrapAngle(y - w.yaw) * (1 - Math.exp(-1.4 * dt)); w.mode = 4; cl.set(p.x + Math.sin(w.yaw) * 6, p.y, p.z + Math.cos(w.yaw) * 6); cam.position.set(cl.x - Math.sin(w.yaw) * 19, p.y + 34, cl.z - Math.cos(w.yaw) * 19); cam.fov = 50; return; }
  if (shotT > SHOT) { shot = (shot + 1) % SHOTS.length; shotT = 0; w.snap = true; } const [a, b, f] = SHOTS[shot](shotT); cam.position.set(...a); cl.set(...b); cam.fov = f + (cam.aspect < 1 ? 14 : 0);
}

// ---------------------------------------------------------------- simulazione
let acc = 0;
function sim(dt) {
  G.time += dt; const S = G.state, on = (S === 'city' || S === 'race'), idle = { steer: 0, throttle: 0, brake: 0 };
  if (S === 'city') simCity(dt, G.paused ? idle : input.read(0));
  else if (S === 'race') {
    const race = G.race; if (net.on && G.cfg.at) { const e = (net.now() - G.cfg.at) / 1000 - race.time; race.time += Math.abs(e) > 0.35 ? e : clamp(e, -0.012, 0.012); } const m = new Map(); if (!G.over) views.forEach((w, i) => { if (w.r) m.set(w.r.id, G.paused ? idle : input.read(i, views.length > 1)); }); for (const r of race.racers) if (r.v.remote) follow(r.v, dt, race.time); race.update(dt, m); tv?.update(race.time, spray);
    if (rec && !G.over) { rec.t += dt; if (player.W && race.racers[0].lap > 0) { while (rec.cur.length / 4 * 0.1 <= race.time - race.racers[0].lapAt) rec.cur.push(...[player.pos.x, player.h, player.pos.z, player.yaw].map(q => Math.round(q * 100) / 100)); ghost.set(rec.best?.d || [], race.time - race.racers[0].lapAt); } }
  } else if (tv) tv.update(G.time, spray);
  if (net.on && on) { sendT -= dt; if (sendT <= 0) { sendT = 0.05; const t = G.race ? G.race.time : net.now() / 1000; if (net.role === 'host') { const a = [], add = (id, v, r) => { if (v.remote) { if (v.net) a.push([id, v.net.d, v.net.t]); } else a.push([id, pack(v, r), t]); }; if (G.race) for (const r of G.race.racers) { if (!r.out) add(r.id, r.v, r); } else { add(net.me, player); for (const [id, q] of mates) add(id, q.v); } net.state(null, t, a); } else net.state(pack(player, G.race?.racers.find(r => r.v === player)), t); } }
  const F = S === 'city' ? player : focus; if (S === 'menu') { focus.pos.copy(views[0].cam.position); focus.pos.y = 0; } else if (S === 'race') { focus.pos.copy(views[0].v.pos); focus.yaw = views[0].v.yaw; } const far = Math.max(Math.abs(F.pos.x), Math.abs(F.pos.z)) > (sim.far ? 700 : 760); if (far !== !!sim.far) traffic.calm(); if (far) traffic.rural(dt, F, S === 'city'); else traffic.update(dt, G.time, F, S !== 'city'); sim.far = far; people.update(dt, G.time, F, views[0].cam); land.tick(G.time); trains.update(dt); for (const m of city.movers) if (Math.hypot(m.x - F.pos.x, m.z - F.pos.z) < 420) m.update(G.time); if (S === 'city') crossingYield();
  emitSpray(dt); spray.update(dt); hud.tick(dt); flash.t -= dt; if (flash.t <= 0) { flash.t = 22 + Math.random() * 42; flash.q = calm ? [] : [0, 0.09, 0.16, 0.34].map(o => ({ t: o + Math.random() * 0.04, v: 0.35 + Math.random() * 0.65 })); sound.thunder(0.7 + Math.random() * 2.4); } flash.v *= Math.exp(-9 * dt); for (const q of flash.q) { q.t -= dt; if (q.t <= 0 && q.v) { flash.v = Math.max(flash.v, q.v); q.v = 0; } } U.uFlash.value = flash.v * 0.8;
}
const splash1 = v => { for (let i = 0; i < 36; i++) spray.emit(v.pos.x + (Math.random() - 0.5) * 3, SEA + 0.3, v.pos.z + (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 9, 4 + Math.random() * 6, (Math.random() - 0.5) * 9, 0.6, 0.9); };
function simCity(dt, inp) {
  if (auto) { if (Math.abs(inp.steer) > 0.3 || inp.brake > 0.3 || inp.throttle > 0.3 || inp.hand) { if (auto.from.t > 0.5) toggleAuto(); } } if (auto && !auto.land) driveAuto(dt); else { const c = auto ? cruise() || inp : inp; acc += dt; while (acc >= HZ) { player.step(HZ, c); acc -= HZ; } }
  if (!player.city && player.sunk) { splash1(player); hud.toast('Ripescato', 'bad'); sound.ui('late'); if (miss.job) miss.damage(6); rescue(); }
  const now = net.now() / 1000; for (const q of mates.values()) { follow(q.v, dt, now); const k = bump(player, q.v); if (k > 1.6) hitFx(player, k, true); }
  if (net.on) return zones(dt, false); miss.update(dt, player); const goal = miss.job; if (goal && auto && !auto.land && Math.hypot(goal.x - player.pos.x, goal.z - player.pos.z) < 13 && player.speed < 6.5) miss.deliver(); else if (!miss.job && auto && miss.on) { const o = miss.offers.find(q => Math.hypot(q.x - player.pos.x, q.z - player.pos.z) < 13); if (o && player.speed < 6.5 && !auto.land) miss.take(o); }
  if (!auto && player.slip > 0.2 && Math.abs(player.speed) > 9) { combo.drift += dt * Math.abs(player.speed) * (0.6 + player.slip); combo.cool = 0.5; } else if (combo.drift) { combo.cool -= dt; if (combo.cool <= 0) { if (combo.drift > 16) earn(Math.round(combo.drift * 2.2 / 10) * 10, 'Derapata'); combo.drift = 0; } } if (player.hit > 0.3) combo.drift = 0; zones(dt, true);
}
function zones(dt, pay) { zoneT -= dt; if (zoneT > 0) return; zoneT = 0.5; const k = zoneAt(player.pos.x, player.pos.z); if (k !== zoneKey) { if (G.zoneC === k) { zoneKey = k; hud.zone(DISTRICTS[k]); sound.ui('zone'); if (pay && !save.zones.includes(k)) { save.zones.push(k); if (save.zones.length > 1) earn(200, `Nuova zona ${save.zones.length}/${Object.keys(DISTRICTS).length}`); } } G.zoneC = k; } }
function crossingYield() { for (const c of traffic.cars) if (c.ok && c.mode === 'turn' && c.v > 0.5) { const s = Math.sin(c.yaw), k = Math.cos(c.yaw); for (const p of people.crossers) { const ex = p.x - c.x, ez = p.z - c.z, f = ex * s + ez * k; if (f > 0.5 && f < c.L / 2 + 3.6 && Math.abs(ex * k - ez * s) < 1.7) { c.v = Math.max(0, c.v - 0.45); c.brake = 1; break; } } } }
const drivers = () => (G.state === 'race' ? G.race.racers.filter(r => !r.out).map(r => ({ v: r.v, paint: r.paint, neon: r.neon, flicker: r.ghostT > 0, r })) : G.state === 'city' ? [{ v: player, paint: PAINTS[save.paint] ?? PAINTS[0], neon: NEONS[save.neon] ?? NEONS[0], lamps: lampsOn, blink: auto ? auto.blink : 0 }, ...[...mates.values()].filter(m => m.v.net)] : G.show && modelAt ? [{ v: model, paint: PAINTS[save.paint] ?? PAINTS[0], neon: NEONS[save.neon] ?? NEONS[0] }] : []);
let em = 0; function emitSpray(dt) {
  em += dt; if (em < 1 / 60) return; em = 0; const cx = views[0].cam.position.x, cz = views[0].cam.position.z, go = (x, y, z, yaw, vx, vz, L, W, n, sz, red) => { const s = Math.sin(yaw), c = Math.cos(yaw); for (let i = 0; i < n; i++) { const sd = Math.random() < 0.5 ? -1 : 1, o = sd * W * 0.45; spray.emit(x - s * L * 0.34 + c * o, y + 0.16, z - c * L * 0.34 - s * o, vx * 0.45 + c * sd * (0.4 + Math.random() * 1.5) + (Math.random() - 0.5), 0.8 + Math.random() * 1.9, vz * 0.45 - s * sd * (0.4 + Math.random() * 1.5) + (Math.random() - 0.5), sz * (0.7 + Math.random() * 0.7), 0.4 + Math.random() * 0.45, red); } };
  for (const d of drivers()) { const p = d.v, v = Math.abs(p.speed); if (v < 7 || p.air > 0.05 || p.kind === 'zero' && p.slip < 0.2) continue; const own = views.some(w => w.v === p); if (!own && Math.hypot(p.pos.x - cx, p.pos.z - cz) > 60) continue; const n = (own ? v * 0.055 : v * 0.022) + p.slip * 3 + (p.wet > 0 ? 3 : 0); go(p.pos.x, p.h, p.pos.z, p.yaw, p.vel.x, p.vel.z, p.S.hl * 2, p.S.hw * 2, Math.floor(n + Math.random()), 0.20 + v * 0.0055 + p.slip * 0.1, p.brake ? 0.16 : 0.05); }
  for (const c of traffic.cars) if (c.ok && c.v > 6 && Math.random() < 0.22 && Math.hypot(c.x - cx, c.z - cz) < 50) go(c.x, 0, c.z, c.yaw, Math.sin(c.yaw) * c.v, Math.cos(c.yaw) * c.v, c.L, c.W, 1, 0.26, 0.05);
}

// ---------------------------------------------------------------- disegno
let hudT = 0, eq = new Array(12).fill(0); const hz = new THREE.Color(), tv3 = new V3();
function draw(dt) {
  const on = G.state === 'city' || G.state === 'race', list = drivers(); traffic.draw(dt, views[0].cam, null); fleet.draw(list, G.time);
  const goals = G.state === 'city' && miss.on ? (miss.job ? [[miss.job, [0.12, 1, 0.92]]] : miss.offers.map(o => [o, [1, 0.52, 0.10]])) : []; beacons.forEach((b, i) => { const q = goals[i]; if (q) b.show(q[0].x, q[0].z, q[1], miss.job ? 5 : 4.2, q[0].y || 0); else b.hide(); }); line.set(G.state === 'city' && miss.on && !views[0].cine ? miss.path : null);
  U.uTime.value = G.time; renderer.info.reset(); const M = post.main, f = post.fin.uniforms;
  for (const w of views) {
    const cam = w.cam, back = on && !G.paused && input.read(w.k, views.length > 1).back; if (G.state === 'menu' || !w.v) menuCam(w, dt); else if (w.cine) w.film(dt); else w.aim(dt, back); if (cam.view) cam.clearViewOffset(); if (G.show && G.state === 'menu' && innerWidth > 860) cam.setViewOffset(innerWidth, innerHeight, -innerWidth * 0.235, 0, innerWidth, innerHeight); else if (G.show && G.state === 'menu') cam.setViewOffset(innerWidth, innerHeight, 0, innerHeight * 0.26, innerWidth, innerHeight);
    const p = w.v; w.shake = Math.max(0, w.shake - dt * 2.4); if (p && save.set.shake && !w.cine) { const r = Math.abs(p.speed) / 46, k = w.shake * w.shake * (w.mode === 4 ? 0.7 : 0.22) + (w.mode === 4 ? 0 : (p.boosting ? 0.012 : 0) + r * r * 0.006), t = G.time; cam.position.x += Math.sin(t * 47) * k; cam.position.y += Math.sin(t * 61 + 2) * k; }
    cam.lookAt(w.look); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); if (w.snap) w.old.copy(cam.position); w.vel.subVectors(cam.position, w.old).divideScalar(Math.max(dt, 0.004)); if (w.vel.length() > 90) w.vel.set(0, 0, 0); w.old.copy(cam.position);
    // vista dall'alto: i palazzi si abbassano, la luce al suolo sale
    const top = w.mode === 4 && !w.cine, y0 = Math.max(0, w.look.y - 0.6); w.cut = w.snap ? (top ? CUT : HIGH) : damp(w.cut, top ? CUT : HIGH, 4.5, dt); w.top = w.snap ? +top : damp(w.top, +top, 4.5, dt); U.uCutH.value = w.cut > HIGH - 0.15 ? 9999 : Math.exp(w.cut) + y0; U.uTop.value = w.top; const first = w.snap; w.snap = false;
    const away = w.look.distanceTo(cam.position) > 90, fx = away ? cam.position.x : w.look.x, fz = away ? cam.position.z : w.look.z; const D = DISTRICTS[zoneAt(fx, fz)], q = first ? 1 : 1 - Math.exp(-1.2 * dt), out = !!D.land; hz.setRGB(...hex(D.haze)); w.haze.lerp(hz, q); U.uHaze.value.copy(w.haze); hz.setRGB(...(out ? hex(D.amb).map(v => v * 5.2) : [0, 0, 0])); w.amb.lerp(hz, q); w.ampl = lerp(w.ampl || 0, out ? D.top : 0, q); U.uAmb.value.copy(w.amb).multiplyScalar(1 + w.top * w.ampl); w.fog = lerp(w.fog, out ? D.fog : 0.0042, q); U.uFogD.value = w.fog; Sky.updateRain(w.k ? 0 : dt, cam, w.vel, sizeH);
    if (p && lampsOn && on) { const s = Math.sin(p.yaw), c = Math.cos(p.yaw), l = p.S.hl - 0.05; U.uHead.value = 7 - w.top * 2.5; U.uHeadP.value.set(p.pos.x + s * l, 0.62 + p.h, p.pos.z + c * l); U.uHeadD.value.set(s, -0.055 - p.pitch, c).normalize(); } else U.uHead.value = 0;
    const race = G.state === 'race' || !!G.preview, LR = Q.land; land.update(fx, fz, LR, first ? 40 : views.length > 1 ? 1 : 2); const P = slab(w, p); if (P) U.uClip.value.set(P.n.x, P.n.y, P.n.z, 0.25 - (P.n.x * P.x + P.n.y * P.y + P.n.z * P.z)); land.cull(fx, fz, LR * 0.45); city.cull(fx, fz, true, Q, race); ground.mirror.render(renderer, scene, cam, ground.uniforms, P); U.uClip.value.set(0, 0, 0, 1); land.cull(fx, fz, LR); city.cull(fx, fz, false, Q, race); M.viewport.set(...w.rect); M.scissor.set(...w.rect); M.scissorTest = views.length > 1; renderer.setRenderTarget(M); renderer.render(scene, cam); w.boost = damp(w.boost, p && p.boosting && !w.cine ? 1 : 0, 6, dt);
  }
  const w0 = views[0]; M.viewport.set(0, 0, sizeW, sizeH); M.scissor.set(0, 0, sizeW, sizeH); f.uTime.value = G.time; const lens = save.set.lens && views.length < 2 ? (w0.mode === 2 || w0.mode === 3 ? 0.8 : 0.42) * (1 - w0.top) : 0; f.uLens.value = lens; f.uTilt.value = views.length < 2 ? w0.top * 0.85 : 0; f.uBoost.value = views.length < 2 ? w0.boost * (1 - w0.top * 0.6) : 0; post.finish(); if (views.length > 1) M.scissorTest = false;
  hudT -= dt; if (on) { if (G.race) rhs.forEach((h, i) => h.draw(G.race, views[i], dt)); tags(list); } if (on && hudT <= 0 && !hideHud && !G.paused) { hudT = 0.045; const m = sound.music; eq = eq.map((v, i) => Math.max(v * 0.8, m?.playing && sound.ctx?.state === 'running' ? Math.random() * (0.3 + 0.7 * Math.abs(Math.sin(G.time * 5.8 + i * 1.7))) : 0)); if (views.length < 2) hud.drawDash(w0.v, { auto: !!auto, radio: sound.stationName(), eq }); if (G.race) { if (views.length < 2) hud.drawTrack(G.race, w0.v); hud.order(G.race, views); } else { hud.drawMap(player, miss, traffic.cars, [...mates.values()]); hud.mission(miss); } }
  if (on && w0.v) { const o = list.filter(d => d.v !== w0.v).map(d => ({ ok: true, v: Math.abs(d.v.speed), x: d.v.pos.x, z: d.v.pos.z, yaw: d.v.yaw })); sound.update(w0.v, { inside: w0.mode === 2 && !w0.cine, cars: [...traffic.cars, ...o], train: trains.near(w0.v.pos), yaw: Math.atan2(w0.look.x - w0.cam.position.x, w0.look.z - w0.cam.position.z), active: !G.paused || net.on }); }
}
// piano su cui specchiare: in città il suolo, fuori la strada sotto l'auto con la sua pendenza
const plane = { x: 0, y: 0, z: 0, n: new V3(0, 1, 0) }; function slab(w, p) {
  const o = p || { pos: w.look, yaw: 0 }; if (inCity(w.look.x, w.look.z, 40)) return null; const s = Math.sin(o.yaw), c = Math.cos(o.yaw), sl = p ? p.slope : 0, bk = p ? p.bank : 0; plane.x = o.pos.x; plane.z = o.pos.z; plane.y = p ? p.gy : terrain(o.pos.x, o.pos.z); plane.n.set(-s * sl - c * bk, 1, -c * sl + s * bk).normalize(); return plane;
}
const zoneAt = (x, z) => (inCity(x, z, 110) ? districtAt(x, z) : landZone(x, z));
// nomi sopra le auto degli amici
const tagEls = new Map(); function tags(list) { const show = net.on || views.length > 1; const seen = new Set(); if (show) for (const w of views) for (const d of list) { const r = d.r || d, name = d.r ? d.r.name : d.name; if (!name || d.v === w.v || (d.r && d.r.isAI)) continue; tv3.set(d.v.pos.x, d.v.h + 1.9 + (d.v.S.hl > 2.6 ? 1.3 : 0), d.v.pos.z); const dist = tv3.distanceTo(w.cam.position); tv3.project(w.cam); if (tv3.z > 1 || Math.abs(tv3.x) > 0.98 || Math.abs(tv3.y) > 0.95 || dist > 120) continue; const k = w.k + ':' + (r.id ?? name); seen.add(k); let e = tagEls.get(k); if (!e) { e = document.createElement('b'); $('tags').append(e); tagEls.set(k, e); } if (!e.isConnected) $('tags').append(e); if (e.textContent !== name) e.textContent = name; e.style.color = '#' + (d.neon || 0xf6ecd9).toString(16).padStart(6, '0'); const W = innerWidth / views.length; e.style.transform = `translate(${W * w.k + (tv3.x * 0.5 + 0.5) * W}px,${(0.5 - tv3.y * 0.5) * innerHeight}px) translate(-50%,-100%)`; e.hidden = false; } for (const [k, e] of tagEls) if (!seen.has(k)) { e.remove(); tagEls.delete(k); } }

// Online la partita continua anche se la scheda finisce in secondo piano: il battito arriva da un worker, che il browser non rallenta.
let tick = null; function behind(on) {
  if (!on) { tick?.terminate(); tick = null; return; } if (tick || TEST) return;
  try { const u = URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),33)'], { type: 'text/javascript' })); tick = new Worker(u); URL.revokeObjectURL(u); tick.onmessage = () => { if (!document.hidden || !net.on) return behind(false); const n = performance.now(); let t = Math.min(0.5, (n - last) / 1000); last = n; while (t > 0) { const q = Math.min(t, 0.04); sim(q); t -= q; } }; } catch { /* senza worker l'auto resta ferma finché non si torna sulla scheda */ }
}
let last = performance.now(); const perf = { n: 0, sum: 0, bad: 0, good: 0 };
function frame(now) {
  requestAnimationFrame(frame); const raw = now - last; last = now; if (document.hidden && !net.on) return; const dt = clamp(raw / 1000, 0.001, 0.05); if (G.paused && !net.on) { if (G.dirty-- > 0) draw(0.0001); return; } sim(dt); draw(dt); if (raw < 250) { perf.n++; perf.sum += raw; } if (perf.n >= 45) { const ms = perf.sum / perf.n; fps = 1000 / ms; perf.n = perf.sum = 0; tune(ms); }
}
// risoluzione dinamica: prima scala i pixel, poi, se in automatico, abbassa la qualità
function tune(ms) {
  if (ms > 21.5) { perf.good = 0; if (dyn > 0.56) { dyn = Math.max(0.55, dyn * (ms > 34 ? 0.78 : 0.89)); resize(); } else if (save.set.q === 'auto' && qName !== 'low' && ++perf.bad > 2) { perf.bad = 0; quality('low'); resize(); traffic.populate(focusPos().x, focusPos().z); } }
  else if (ms < 17.4 && dyn < 1 && ++perf.good > 5) { perf.good = 0; dyn = Math.min(1, dyn * 1.08); resize(); }
}

const hot = self.claude?.hot; hot?.snapshot?.(() => ({ save })); const start = d => boot(d && Object.keys(d).length ? d : null).catch(e => { console.error(e); fail('Qualcosa non è partito. Ricarica la pagina per riprovare.'); });
if (hot?.ready) hot.ready(start); else start(hot?.data ?? null);
