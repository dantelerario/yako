// Avvio, ciclo di gioco, camere, salvataggi.

import * as THREE from 'three';
import { QUALITY, DISTRICTS, hex, clamp, damp, lerp, wrapAngle, rng } from './config.js';
import { U } from './shaders.js';
import * as Tex from './textures.js';
import { roads, nodes, alleys, districtAt, collidersNear, onRoad, route, bounds, posts } from './layout.js';
import { buildCity, bakeNeon } from './city.js';
import { buildGround } from './ground.js';
import * as Sky from './sky.js';
import { Post } from './post.js';
import { playerModel, carMaterial, carInstances } from './cars.js';
import { Player } from './player.js';
import { Traffic, Agent } from './traffic.js';
import { People } from './people.js';
import { Spray, buildSteam, Beacon, RouteLine } from './fx.js';
import { Missions } from './missions.js';
import { Sound, TRACKS } from './sound.js';
import { Input } from './input.js';
import { Hud, yen } from './hud.js';

const $ = id => document.getElementById(id), V3 = THREE.Vector3, TEST = !!self.__YAKO_TEST;
const PAINTS = [0xb50f1c, 0xe8e6df, 0x15171d, 0x0d2f86, 0xe0a010, 0x0c6b5c, 0x6a1f8a, 0x8d949c, 0xd2541a, 0xe07aa0], NEONS = [0x19dfff, 0xff2d7a, 0xffb020, 0x35ff9e, 0xb35cff, 0xff3b2a, 0xf4f0ff, 0x000000];
const UPS = { engine: ['Motore', 'Più spinta e velocità massima'], tyres: ['Gomme da pioggia', 'Più tenuta e frenata'], cell: ['Cella turbo', 'Il turbo dura di più'] }, COST = [3000, 7000, 15000];
const coarse = matchMedia('(pointer:coarse)').matches && !matchMedia('(any-pointer:fine)').matches, calm = matchMedia('(prefers-reduced-motion:reduce)').matches;

// ---------------------------------------------------------------- salvataggio
const KEY = 'yako.v1', save = { yen: 0, done: 0, best: 0, paint: 0, neon: 0, up: { engine: 0, tyres: 0, cell: 0 }, zones: [], set: { music: 0.7, fx: 0.8, q: 'auto', lens: true, shake: !calm, station: 0 } };
const merge = d => { if (!d || typeof d !== 'object') return; for (const k of ['yen', 'done', 'best', 'paint', 'neon']) if (Number.isFinite(d[k])) save[k] = d[k]; Object.assign(save.up, d.up); Object.assign(save.set, d.set); if (Array.isArray(d.zones)) save.zones = d.zones; };
try { merge(JSON.parse(localStorage.getItem(KEY))); } catch { /* nessun salvataggio disponibile */ }
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* spazio non disponibile */ } };

// ---------------------------------------------------------------- stato
const G = { state: 'title', time: 40, focus: { pos: new V3(), vel: new V3(), yaw: 0, y: 0 } };
let renderer, scene, cam, city, ground, post, traffic, people, rain, splash, spray, trains, bodyM, wheelM, carMat, model, qName, Q, dyn = 1, sizeW = 0, sizeH = 0, fps = 60;
const player = new Player(), sound = new Sound(), miss = new Missions(), input = new Input(); let hud; player.up = save.up;
const beacons = [], line = new RouteLine(); let auto = null, camMode = 0, cine = null, hideHud = false, shake = 0, flash = { t: 14, v: 0, q: [] }, zoneKey = null, zoneT = 0, lampsOn = true, neonCol = [0, 0, 0];

function fail(msg) { $('load').hidden = false; $('step').textContent = msg; $('bar').parentElement.hidden = true; $('fade').style.opacity = 0; }

// ---------------------------------------------------------------- costruzione
async function boot(hot) {
  if (hot && hot.save) merge(hot.save);
  if (coarse) document.documentElement.classList.add('touch'), $('keys').innerHTML = 'Sterzo a sinistra, gas e freno a destra. Meglio con il telefono in orizzontale.';
  try { renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: false, powerPreference: 'high-performance', stencil: false }); } catch { return fail('Questo browser non riesce ad aprire la grafica 3D (WebGL 2). Prova ad attivare l’accelerazione hardware o un altro browser.'); }
  renderer.setPixelRatio(1); renderer.info.autoReset = false; if (TEST) renderer.debug.onShaderError = (gl, p, v, f) => console.error('SHADER', gl.getProgramInfoLog(p), gl.getShaderInfoLog(v), gl.getShaderInfoLog(f)); else renderer.debug.checkShaderErrors = false;
  const ext = renderer.getContext().getExtension('WEBGL_debug_renderer_info'), gpu = ext ? renderer.getContext().getParameter(ext.UNMASKED_RENDERER_WEBGL) : ''; const weak = /swiftshader|llvmpipe|basic render/i.test(gpu); qName = save.set.q === 'auto' ? (coarse || weak ? 'low' : 'medium') : save.set.q; Q = QUALITY[qName];
  const step = (t, p) => { $('step').textContent = t; $('bar').style.width = p + '%'; return new Promise(r => TEST ? setTimeout(r, 0) : requestAnimationFrame(() => setTimeout(r, 0))); };
  await step('Accendo le insegne…', 8); await Tex.loadFonts(); await step('Bagno l’asfalto…', 26); U.uNoise.value = Tex.noiseTexture();
  const facade = Tex.facadeTexture(); await step('Monto i cartelloni…', 44); const { tex, reg } = Tex.signAtlas(coarse ? 0.5 : 1); await step('Costruisco la città…', 62);
  scene = new THREE.Scene(); city = buildCity({ facade, atlas: tex, reg }); scene.add(city.group); U.uNeon.value = bakeNeon(renderer, city.lights); await step('Faccio partire i treni…', 82);
  cam = new THREE.PerspectiveCamera(62, 1, 0.3, 1300); cam.layers.enable(1); trains = Sky.buildTrains(); spray = new Spray(); scene.add(Sky.buildSky(), Sky.buildKoi(city.plaza), Sky.buildAir(), ...trains.objs, spray.mesh, buildSteam(), line.o); for (let i = 0; i < 3; i++) { const b = new Beacon(); beacons.push(b); scene.add(b.o); }
  carMat = carMaterial(); model = playerModel(); bodyM = carInstances(model.body, carMat, 1); wheelM = carInstances(model.wheel, carMat, 4); bodyM.count = 1; wheelM.count = 4; scene.add(bodyM, wheelM);
  quality(qName); paint(); hud = new Hud(); G.hud = hud; hud.money(save.yen); wire(); menuInit(); resize(); addEventListener('resize', resize); spawnPlayer(hot); traffic.populate(player.pos.x, player.pos.z);
  await step('Pronti', 100); if (!TEST) { try { renderer.setRenderTarget(post.main); const ready = renderer.compileAsync(scene, cam); renderer.setRenderTarget(null); await ready; } catch { /* la compilazione avverrà al primo fotogramma */ } }
  $('load').hidden = true; $('acts').hidden = false; $('fade').style.opacity = 0; if (!coarse) $('bGo').focus({ preventScroll: true }); subtitle(); if (hot && hot.playing) play(hot.free); else titleShot(0);
  if (!TEST) requestAnimationFrame(frame); else self.YAKO = { G, player, miss, sound, save, cam, renderer, city, post: () => post, traffic: () => traffic, people: () => people, step: sim, draw, play, press, input, roads, nodes, alleys, U, setCam: m => { camMode = m; }, setCine: () => press('cine'), quality, menu, auto: () => auto, hud, THREE, snap: () => { camSnap = true; }, titleShot, districtAt }; self.READY = 1;
}
function quality(name) {
  qName = name; Q = QUALITY[name]; U.uInterior.value = Q.interior; for (const o of [ground?.mesh, rain, splash, ...(traffic ? [...traffic.meshes, traffic.lights.pools, traffic.lights.glare] : [])]) if (o) scene.remove(o); if (people) people.dispose(scene); if (post) { post.main?.dispose(); post.m?.forEach(t => t.dispose()); ground.mirror.rt?.dispose(); }
  ground = buildGround(Q); rain = Sky.buildRain(Q); splash = Sky.buildSplash(Q); scene.add(ground.mesh, rain, splash); traffic = new Traffic(scene, carMat, Q); people = new People(scene, Q); post = new Post(renderer, Q); post.fin.uniforms.uNoise.value = U.uNoise.value; dyn = 1;
  traffic.onHonk = c => { const d = Math.hypot(c.x - player.pos.x, c.z - player.pos.z); if (d < 60) sound.horn(0.09 * (1 - d / 60), 0, c.L > 6); }; traffic.onCrash = (k, c) => { hitFx(k, true); if (k > 5) setTimeout(() => c.ok && sound.horn(0.07), 700); };
  traffic.onNear = () => { if (G.state !== 'play' || auto) return; earn(40, 'Sfiorato'); sound.ui('near'); player.boost = Math.min(1, player.boost + 0.08); }; people.onYelp = p => sound.yelp(clamp((p.x - player.pos.x) * 0.1, -1, 1));
}
function resize() { const w = innerWidth, h = innerHeight; if (!w || !h) return; const r = Math.min(devicePixelRatio || 1, Q.scale) * dyn, W = Math.max(320, Math.round(w * r)), H = Math.max(180, Math.round(h * r)); if (W !== sizeW || H !== sizeH || !post.main) { sizeW = W; sizeH = H; renderer.setSize(W, H, false); post.resize(W, H); ground.mirror.resize(W * Q.reflect, H * Q.reflect); } cam.aspect = w / h; cam.updateProjectionMatrix(); hud?.resize(); }
function paint() { const p = hex(PAINTS[save.paint] ?? PAINTS[0]); neonCol = hex(NEONS[save.neon] ?? NEONS[0]); for (const [m, n] of [[bodyM, 1], [wheelM, 4]]) { const a = m.geometry.attributes; for (let i = 0; i < n; i++) { a.iPaint.setXYZW(i, ...p, 0.4); a.iNeon.setXYZ(i, ...neonCol); a.iState.setXYZW(i, 0, 0, 1, 1); } a.iPaint.needsUpdate = a.iNeon.needsUpdate = a.iState.needsUpdate = true; } }
function spawnPlayer(hot) { if (hot && hot.pos) return player.place(hot.pos[0], hot.pos[1], hot.pos[2]); const r = roads[1][3]; player.place(r.c + 1.95, roads[0][3].c + 26, 0); }
function subtitle() { $('wSub').textContent = save.done ? `${save.done} ${save.done === 1 ? 'consegna' : 'consegne'}, miglior turno ${yen(save.best)}` : 'Primo turno'; }

// ---------------------------------------------------------------- comandi e menu
function play(free) { G.state = 'play'; $('title').classList.add('off'); $('menu').hidden = true; $('hud').classList.add('on'); $('touch').classList.add('on'); miss.on = !free; $('view').focus({ preventScroll: true }); $('bMode').textContent = miss.on ? 'Passa a giro libero' : 'Passa alle consegne'; hud.resize(); camSnap = true; zoneKey = null; if (miss.on && !save.done) hud.say('Centrale', 'Segui le frecce fino alla colonna di luce e rallenta per caricare.', 9000); else if (!miss.on) hud.say('Centrale', 'Nessuna consegna stanotte. Accendi la radio e vai.', 6000); }
function menu(open) { if (open && G.state === 'play') { G.state = 'pause'; $('menu').hidden = false; $('hud').classList.remove('on'); menuDraw(); $('bBack').focus({ preventScroll: true }); $('touch').classList.remove('on'); sound.suspend(); store(); } else if (!open && G.state === 'pause') { G.state = 'play'; $('menu').hidden = true; $('hud').classList.toggle('on', !hideHud); $('touch').classList.add('on'); $('view').focus({ preventScroll: true }); sound.resume(); last = performance.now(); } }
function press(a) {
  if (a === 'pause') return menu(G.state === 'play'); if (G.state !== 'play') return;
  if (a === 'camera') { cine = null; camMode = (camMode + 1) % 4; hud.toast(['Visuale inseguimento', 'Visuale larga', 'Visuale cofano', 'Visuale paraurti'][camMode]); camSnap = true; } else if (a === 'cine') { cine = cine ? null : { t: 0 }; camSnap = true; hud.toast(cine ? 'Camera da film' : 'Camera di guida'); }
  else if (a === 'horn') sound.horn(0.16); else if (a === 'radio') { sound.tune(sound.station + 1); save.set.station = sound.station; const s = sound.stationName(); hud.toast(s[0] === '--.-' ? 'Radio spenta' : `FM ${s[0]}  ${s[1]}`); } else if (a === 'auto') toggleAuto(); else if (a === 'zoom') hud.zoom = 1 - hud.zoom; else if (a === 'hud') { hideHud = !hideHud; $('hud').classList.toggle('on', !hideHud); } else if (a === 'lights') lampsOn = !lampsOn;
  else if (a === 'reset') { const p = nearestLane(); auto = null; player.place(p.x, p.z, p.yaw); camSnap = true; } else if (a === 'drop' && miss.job) { miss.drop(); hud.toast('Carico lasciato in centrale', 'bad'); }
}
function wire() {
  const go = free => () => { sound.station = save.set.station || 0; sound.vol = { music: save.set.music, fx: save.set.fx }; try { sound.init(); } catch (e) { console.warn('audio non disponibile', e); } sound.ui('ok'); $('fade').style.transition = 'opacity .25s'; $('fade').style.opacity = 1; setTimeout(() => { play(free); $('fade').style.transition = ''; $('fade').style.opacity = 0; }, TEST ? 0 : 280); }; $('bGo').onclick = go(false); $('bFree').onclick = go(true); $('bBack').onclick = () => menu(false);
  $('bMode').onclick = () => { const f = miss.on; if (f) miss.drop(); miss.offers = []; menu(false); play(f); }; input.on = press; input.enabled = () => G.state === 'play'; input.bindTouch($('touch')); input.bindOrbit($('view'));
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (G.state === 'play') menu(true); sound.suspend(); } else if (G.state !== 'pause') { sound.resume(); last = performance.now(); } });
  player.onHit = k => hitFx(k, false); miss.cb = {
    taken: (j, D) => { hud.say(j.who, `${j.line}`, 7000); hud.toast(`Caricato: ${j.what}`, 'good'); hud.toast(`Destinazione ${D.name}`); sound.ui('take'); }, damage: (j, d) => { if (d > 0.05) hud.toast(`Carico −${Math.round(d * 100)}%`, 'bad'); },
    done: r => { save.yen += r.total; save.done++; save.best = Math.max(save.best, r.total); hud.money(save.yen); hud.toast(`+${yen(r.total)}`, 'cash'); if (r.late) hud.toast('In ritardo, paga ridotta', 'bad'); else if (r.tip) hud.toast(`Mancia per la velocità ${yen(r.tip)}`, 'good'); if (r.bonus) hud.toast(`Impeccabile, serie di ${r.streak}: ${yen(r.bonus)}`, 'good'); hud.say(r.j.who, r.late ? 'Meglio tardi che mai. Più o meno.' : r.j.health < 0.45 ? 'Era così anche quando te l’ho affidato?' : r.j.ok); sound.ui(r.late ? 'late' : 'done'); subtitle(); store(); } };
}
let combo = { drift: 0, cool: 0 }; function earn(v, why) { save.yen += v; hud.money(save.yen); hud.toast(`${why} +${yen(v)}`, 'good'); }
function hitFx(k, car) { sound.crash(k); shake = Math.min(1, shake + k * 0.05); if (G.state === 'play') miss.damage(k * (car ? 1 : 0.9)); if (auto && k > 6) toggleAuto(); const n = Math.min(26, k * 2.4); for (let i = 0; i < n; i++) spray.emit(player.pos.x + (Math.random() - 0.5) * 2, 0.4 + Math.random() * 0.6, player.pos.z + (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 9, 1 + Math.random() * 3, (Math.random() - 0.5) * 9, 0.14, 0.5); }
function menuInit() {
  const sw = (el, list, key) => { $(el).innerHTML = list.map((c, i) => `<button style="background:${c ? '#' + c.toString(16).padStart(6, '0') : '#000'}" data-i="${i}" aria-label="${key === 'paint' ? 'Vernice' : c ? 'Neon' : 'Neon spento'} ${i + 1}"></button>`).join(''); $(el).onclick = e => { const b = e.target.closest('button'); if (!b) return; save[key] = +b.dataset.i; paint(); store(); menuDraw(); G.dirty = 2; }; }; sw('gPaint', PAINTS, 'paint'); sw('gNeon', NEONS, 'neon');
  $('sStation').innerHTML = TRACKS.map((t, i) => `<option value="${i}">FM ${t.freq}, ${t.name}</option>`).join('') + `<option value="${TRACKS.length}">Solo pioggia</option>`; $('sStation').onchange = e => { save.set.station = +e.target.value; sound.resume(); sound.tune(save.set.station); store(); }; sound.onStation = i => { save.set.station = i; };
  $('sMusic').oninput = e => { save.set.music = +e.target.value; sound.setVol('music', save.set.music); }; $('sFx').oninput = e => { save.set.fx = +e.target.value; sound.setVol('fx', save.set.fx); }; $('sLens').onchange = e => { save.set.lens = e.target.checked; }; $('sShake').onchange = e => { save.set.shake = e.target.checked; };
  $('sQual').onchange = e => { save.set.q = e.target.value; quality(save.set.q === 'auto' ? (coarse ? 'low' : 'medium') : save.set.q); sizeW = 0; resize(); traffic.populate(player.pos.x, player.pos.z); perf.n = perf.bad = 0; G.dirty = 2; store(); };
  $('gUp').onclick = e => { const b = e.target.closest('button'); if (!b) return; const k = b.dataset.k, c = COST[save.up[k]]; if (save.yen < c) return; save.yen -= c; save.up[k]++; hud.money(save.yen); store(); menuDraw(); };
}
function menuDraw() { for (const [el, k] of [['gPaint', 'paint'], ['gNeon', 'neon']]) [...$(el).children].forEach((b, i) => b.setAttribute('aria-pressed', i === save[k])); $('gUp').innerHTML = Object.entries(UPS).map(([k, [n, d]]) => { const l = save.up[k], c = COST[l]; return `<div class="up"><span>${n} ${'●'.repeat(l)}${'○'.repeat(3 - l)}</span><small>${d}</small><button data-k="${k}" ${c === undefined || save.yen < c ? 'disabled' : ''}>${c === undefined ? 'Al massimo' : yen(c)}</button></div>`; }).join('') + `<p>In tasca hai ${yen(save.yen)}.</p>`; $('sStation').value = sound.station; $('sMusic').value = save.set.music; $('sFx').value = save.set.fx; $('sLens').checked = save.set.lens; $('sShake').checked = save.set.shake; $('sQual').value = save.set.q; $('sFps').textContent = `Ora ${QUALITY[qName].label.toLowerCase()}, circa ${Math.round(fps)} fotogrammi al secondo.`; }

// ---------------------------------------------------------------- pilota automatico
function nearestLane() { const a = new Agent(); a.L = 4.5; const s = Math.sin(player.yaw), c = Math.cos(player.yaw); let axis = Math.abs(s) > 0.7071 ? 0 : 1; const near = ax => roads[ax].reduce((b, r) => { const d = Math.abs(r.c - (ax === 0 ? player.pos.z : player.pos.x)); return d < b.d ? { d, r } : b; }, { d: 1e9 }); let n = near(axis); if (n.d > n.r.hw + 7) { const m = near(1 - axis); if (m.d < n.d) { axis = 1 - axis; n = m; } } const dir = (axis === 0 ? s : c) >= 0 ? 1 : -1, off = Math.abs((axis === 0 ? player.pos.z : player.pos.x) - n.r.c), lo = axis === 0 ? bounds.x0 : bounds.z0, hi = axis === 0 ? bounds.x1 : bounds.z1; a.onLane(axis, n.r, dir, n.r.lanes > 1 && off > 4.6 ? 1 : 0, clamp(axis === 0 ? player.pos.x : player.pos.z, lo + 4, hi - 4)); return a; }
function toggleAuto() { if (auto) { auto = null; hud?.toast('Guidi tu'); return; } auto = nearestLane(); auto.v = clamp(player.speed, 0, 15); auto.from = { x: player.pos.x, z: player.pos.z, yaw: player.yaw, t: 0 }; hud?.toast('Pilota automatico: goditi la città'); }
function driveAuto(dt) {
  const a = auto, goal = miss.on && miss.goal, s = Math.sin(a.yaw), c = Math.cos(a.yaw); let gap = 200; for (const o of traffic.cars) { if (!o.ok) continue; const ex = o.x - a.x, ez = o.z - a.z, f = ex * s + ez * c, l = Math.abs(ex * c - ez * s), dy = Math.abs(wrapAngle(o.yaw - a.yaw)); if (f > 0.5 && f < 50 && l < 1.5 && !(dy > 2.4 && a.mode === 'lane')) gap = Math.min(gap, f - o.L / 2 - 2.2); }
  for (const p of people.crossers) { const ex = p.x - a.x, ez = p.z - a.z, f = ex * s + ez * c, l = Math.abs(ex * c - ez * s); if (f > 1 && f < 20 && l < 1.9) gap = Math.min(gap, f - 2.6); }
  a.cruise = a.road.avenue ? 14 : 10.5; if (goal) { const d = Math.hypot(goal.x - a.x, goal.z - a.z); if (d < 26) a.cruise = 3.5 + d * 0.12; }
  a.think(dt, G.time, gap, (op, n) => { if (goal) { const r = route(n.x, n.z, goal.x, goal.z); if (r.length > 1) { const dx = r[1].x - r[0].x, dz = r[1].z - r[0].z, ax = Math.abs(dx) > Math.abs(dz) ? 0 : 1, dr = Math.sign(ax === 0 ? dx : dz), o = op.find(q => q.ax === ax && q.dir === dr); if (o) return o; } } const w = op.map(o => o.turn === 0 ? 3 : 2); let q = Math.random() * w.reduce((x, y) => x + y, 0); for (let i = 0; i < op.length; i++) { q -= w[i]; if (q <= 0) return op[i]; } return op[0]; }, q => traffic.oncoming(q)); a.move(dt);
  const F = a.from; F.t = Math.min(1, F.t + dt / 1.8); const k = F.t * F.t * (3 - 2 * F.t); if (F.t < 1) { F.x += Math.sin(F.yaw) * a.v * dt; F.z += Math.cos(F.yaw) * a.v * dt; } const ox = player.pos.x, oz = player.pos.z, oy = player.yaw; player.pos.x = lerp(F.x, a.x, k); player.pos.z = lerp(F.z, a.z, k); player.yaw = F.yaw + wrapAngle(a.yaw - F.yaw) * k;
  if (dt > 0) { player.vel.set((player.pos.x - ox) / dt, 0, (player.pos.z - oz) / dt); player.yawV = wrapAngle(player.yaw - oy) / dt; } player.speed = a.v; player.side = 0; player.slip = 0; player.steer = damp(player.steer, clamp(player.yawV * 2.75 / Math.max(a.v, 2), -0.5, 0.5), 8, dt); player.brake = a.brake; player.throttle = 0.3; player.wheelA += a.v / 0.345 * dt; player.y = damp(player.y, onRoad(player.pos.x, player.pos.z) ? 0 : 0.15, 20, dt); player.roll = damp(player.roll, clamp(player.yawV * a.v * 0.004, -0.06, 0.06), 6, dt); player.pitch = damp(player.pitch, 0, 6, dt); player.boost = Math.min(1, player.boost + dt * 0.05); player.rpm = damp(player.rpm, 0.2 + a.v * 0.02, 5, dt); player.gear = clamp(1 + Math.floor(a.v / 5), 1, 4); player.boosting = false; player.reverse = false;
}

// ---------------------------------------------------------------- camere
let camSnap = true, camYaw = 0, camDist = 6, orb = { x: 0, y: 0 }; const cp = new V3(), cl = new V3(), tmp = new V3(), camVel = new V3(), camOld = new V3();
function keepOut(px, pz, cx, cz) { // accorcia la distanza se la camera entra in un muro
  // un tronco o un pilone fra auto e camera: ci si ferma prima
  const lx = cx - px, lz = cz - pz, L = Math.hypot(lx, lz) || 1; let lim = 1;
  for (const p of posts) { const ex = p.x - px, ez = p.z - pz, f = (ex * lx + ez * lz) / L; if (f < 2.9 || f > L + 0.6 || Math.abs(ex * lz - ez * lx) / L > p.r + 0.25) continue; lim = Math.min(lim, (f - p.r - 0.35) / L); }
  cx = px + lx * lim; cz = pz + lz * lim;
  for (let k = 0; k < 8; k++) { let bad = false; for (const b of collidersNear(cx, cz)) if (cx > b.x0 - 0.45 && cx < b.x1 + 0.45 && cz > b.z0 - 0.45 && cz < b.z1 + 0.45) { bad = true; break; } if (!bad) return lim * (1 - k / 8); cx = lerp(cx, px, 1 / (8 - k)); cz = lerp(cz, pz, 1 / (8 - k)); } return 0.12;
}
function chase(dt, back) {
  const p = player, sp = Math.abs(p.speed), O = input.orbit; O.idle += dt; if (O.idle > 1.6 && sp > 4) { O.x = damp(O.x, 0, 2.2, dt); O.y = damp(O.y, 0, 2.2, dt); } orb.x = damp(orb.x, O.x, 14, dt); orb.y = damp(orb.y, O.y, 14, dt);
  const bob = p.y + p.heave * 0.4;
  if (camMode >= 2) { const s = Math.sin(p.yaw), c = Math.cos(p.yaw), o = camMode === 2 ? [1.15, 1.02] : [2.36, 0.52], y = p.yaw + (back ? Math.PI : 0) + orb.x; const f = back ? -2.4 : o[0]; cam.position.set(p.pos.x + s * f, o[1] + bob, p.pos.z + c * f); cl.set(cam.position.x + Math.sin(y) * 10, cam.position.y - 0.35 + p.pitch * -14 + orb.y * -4, cam.position.z + Math.cos(y) * 10); cam.up.set(Math.cos(p.yaw) * -p.roll * 0.5, 1, Math.sin(p.yaw) * p.roll * 0.5); fov(dt, 74 + sp * 0.26); }
  else {
    const vy = sp > 3 && p.speed > 0 ? Math.atan2(p.vel.x, p.vel.z) : p.yaw, want = p.yaw + wrapAngle(vy - p.yaw) * 0.45; if (camSnap) camYaw = want; camYaw += wrapAngle(want - camYaw) * (1 - Math.exp(-(auto ? 2.6 : 4.6) * dt)); const y = camYaw + orb.x + (back ? Math.PI : 0), far = camMode === 1 ? 10.5 : 6.3, D = (far + (p.boosting ? 0.9 : 0) + sp * 0.018) * (1 - orb.y * 0.1), h = (camMode === 1 ? 3.7 : 2.05) + orb.y * 5; let cx = p.pos.x - Math.sin(y) * D, cz = p.pos.z - Math.cos(y) * D; const k = keepOut(p.pos.x, p.pos.z, cx, cz); camDist = k < camDist ? k : damp(camDist, k, 3, dt); if (camSnap) camDist = k; cx = lerp(p.pos.x, cx, camDist); cz = lerp(p.pos.z, cz, camDist);
    cam.position.set(cx, h + p.y * 0.6 + (1 - camDist) * 1.3, cz); cl.set(p.pos.x + Math.sin(y) * 4.5, 1.05 + p.y, p.pos.z + Math.cos(y) * 4.5); cam.up.set(0, 1, 0); fov(dt, 62 + Math.min(16, sp * 0.27) + (p.boosting ? 7 : 0));
  }
}
function fov(dt, v) { if (cam.aspect < 1) v += 12; cam.fov = camSnap ? v : damp(cam.fov, v, 5, dt); }
const RC = rng(99);
function film(dt) { // camere a bordo strada che aspettano il passaggio dell'auto
  const p = player, d = cine.p ? Math.hypot(cine.p.x - p.pos.x, cine.p.z - p.pos.z) : 1e9; cine.t -= dt; const past = cine.p && (p.pos.x - cine.p.x) * Math.sin(p.yaw) + (p.pos.z - cine.p.z) * Math.cos(p.yaw) > 16;
  if (cine.t <= 0 || past || d > 60) { const kind = RC(), v = Math.max(6, Math.abs(p.speed)); cine.t = 7; const s = Math.sin(p.yaw), c = Math.cos(p.yaw); cine.k = kind < 0.55 ? 'road' : kind < 0.8 ? 'side' : 'high'; if (cine.k === 'side') { cine.sd = RC() < 0.5 ? -1 : 1; cine.p = new V3(p.pos.x, 0, p.pos.z); } else { const a = clamp(v * 1.7, 12, 34), sd = RC() < 0.5 ? -1 : 1, off = cine.k === 'high' ? 1 : 5.2; const x = p.pos.x + s * a + c * sd * off, z = p.pos.z + c * a - s * sd * off, k = keepOut(p.pos.x, p.pos.z, x, z); cine.p = new V3(lerp(p.pos.x, x, k), cine.k === 'high' ? 7.4 : RC.range(0.5, 1.5), lerp(p.pos.z, z, k)); } cine.f = cine.k === 'high' ? 46 : RC.range(30, 48); }
  if (cine.k === 'side') { const y = p.yaw + cine.sd * (1.15 + Math.sin(cine.t * 0.5) * 0.35), D = 4.6; const x = p.pos.x + Math.sin(y) * D, z = p.pos.z + Math.cos(y) * D, k = keepOut(p.pos.x, p.pos.z, x, z); cam.position.set(lerp(p.pos.x, x, k), 0.85, lerp(p.pos.z, z, k)); cine.p.set(p.pos.x, 0, p.pos.z); } else cam.position.copy(cine.p); cl.set(p.pos.x, 0.75, p.pos.z); cam.up.set(0, 1, 0); cam.fov = cine.f + (cam.aspect < 1 ? 14 : 0);
}
// inquadrature della schermata iniziale
const SHOTS = [
  t => { const x = roads[1][3].c + 2.4, z = roads[0][1].c + 14 + t * 2.4; return [[x, 1.5, z], [x - 0.8, 3.4, z + 30], 60]; },
  t => { const c = city.plaza, a = 2.2 + t * 0.03; return [[c.x + Math.cos(a) * 19, 2.6, c.z + Math.sin(a) * 19], [c.x - Math.sin(a) * 6, 13.5, c.z + Math.cos(a) * 6], 70]; },
  t => { const al = alleys.find(a => a.block.key === 'yokocho' && a.axis === 0) || alleys[0]; return [[al.x0 + 9 + t * 1.5, 1.55, al.c - 0.4], [al.x0 + 40 + t * 1.5, 2.5, al.c + 0.3], 58]; },
  t => { const c = city.shrine; return [[c.x + 0.6, 1.7, c.z + 43 - t * 1.6], [c.x, 3.4, c.z - 10], 56]; },
  t => { const x = roads[1][4].c + 6.6, z = roads[0][5].c + 24 + t * 2; return [[x, 1.7, z], [x - 3.6, 5.2, z + 30], 66]; },
  t => [[roads[1][2].c + t * 1.6, 46, roads[0][0].c + 20 + t * 3], [roads[1][2].c + 30, 12, roads[0][3].c], 60]
]; let shot = 0, shotT = 0; const SHOT = 11;
function titleShot(i) { shot = i % SHOTS.length; shotT = 0; }

// ---------------------------------------------------------------- simulazione
let acc = 0; const HZ = 1 / 120;
function sim(dt) {
  G.time += dt; const P = G.state === 'play', inp = P ? input.read() : { steer: 0, throttle: 0, brake: 0 };
  if (P) {
    if (auto) { if (Math.abs(inp.steer) > 0.3 || inp.brake > 0.3 || inp.throttle > 0.3 || inp.hand) { if (auto.from.t > 0.5) toggleAuto(); } } if (auto) driveAuto(dt); else { acc += dt; while (acc >= HZ) { player.step(HZ, inp); acc -= HZ; } }
    miss.update(dt, player); const goal = miss.job; if (goal && auto && Math.hypot(goal.x - player.pos.x, goal.z - player.pos.z) < 13 && player.speed < 6.5) miss.deliver(); else if (!miss.job && auto && miss.on) { const o = miss.offers.find(q => Math.hypot(q.x - player.pos.x, q.z - player.pos.z) < 13); if (o && player.speed < 6.5) miss.take(o); }
    if (!auto && player.slip > 0.2 && Math.abs(player.speed) > 9) { combo.drift += dt * Math.abs(player.speed) * (0.6 + player.slip); combo.cool = 0.5; } else if (combo.drift) { combo.cool -= dt; if (combo.cool <= 0) { if (combo.drift > 16) earn(Math.round(combo.drift * 2.2 / 10) * 10, 'Derapata'); combo.drift = 0; } } if (player.hit > 0.3) combo.drift = 0;
    zoneT -= dt; if (zoneT <= 0) { zoneT = 0.5; const k = districtAt(player.pos.x, player.pos.z); if (k !== zoneKey) { if (G.zoneC === k) { zoneKey = k; hud.zone(DISTRICTS[k]); sound.ui('zone'); if (!save.zones.includes(k)) { save.zones.push(k); if (save.zones.length > 1) earn(200, `Nuovo quartiere ${save.zones.length}/6`); } } G.zoneC = k; } }
  }
  const F = P ? player : G.focus; if (!P) { F.pos.copy(cam.position); F.pos.y = 0; } traffic.update(dt, G.time, F, !P); people.update(dt, G.time, F, cam); trains.update(dt); if (P) crossingYield();
  emitSpray(dt); spray.update(dt); hud.tick(dt);
  // lampi
  flash.t -= dt; if (flash.t <= 0) { flash.t = 22 + Math.random() * 42; flash.q = calm ? [] : [0, 0.09, 0.16, 0.34].map(o => ({ t: o + Math.random() * 0.04, v: 0.35 + Math.random() * 0.65 })); sound.thunder(0.7 + Math.random() * 2.4); } flash.v *= Math.exp(-9 * dt); for (const q of flash.q) { q.t -= dt; if (q.t <= 0 && q.v) { flash.v = Math.max(flash.v, q.v); q.v = 0; } } U.uFlash.value = flash.v * 0.8;
}
function crossingYield() { for (const c of traffic.cars) if (c.ok && c.mode === 'turn' && c.v > 0.5) { const s = Math.sin(c.yaw), k = Math.cos(c.yaw); for (const p of people.crossers) { const ex = p.x - c.x, ez = p.z - c.z, f = ex * s + ez * k; if (f > 0.5 && f < c.L / 2 + 3.6 && Math.abs(ex * k - ez * s) < 1.7) { c.v = Math.max(0, c.v - 0.45); c.brake = 1; break; } } } }
let em = 0; function emitSpray(dt) {
  em += dt; if (em < 1 / 60) return; em = 0; const go = (x, z, yaw, vx, vz, L, W, n, sz, red) => { const s = Math.sin(yaw), c = Math.cos(yaw); for (let i = 0; i < n; i++) { const sd = Math.random() < 0.5 ? -1 : 1, o = sd * W * 0.45; spray.emit(x - s * L * 0.34 + c * o, 0.16, z - c * L * 0.34 - s * o, vx * 0.45 + c * sd * (0.4 + Math.random() * 1.5) + (Math.random() - 0.5), 0.8 + Math.random() * 1.9, vz * 0.45 - s * sd * (0.4 + Math.random() * 1.5) + (Math.random() - 0.5), sz * (0.7 + Math.random() * 0.7), 0.4 + Math.random() * 0.45, red); } };
  if (G.state === 'play') { const v = Math.abs(player.speed); if (v > 7) { const n = v * 0.055 + player.slip * 3; go(player.pos.x, player.pos.z, player.yaw, player.vel.x, player.vel.z, 4.4, 1.9, Math.floor(n + Math.random()), 0.20 + v * 0.0055 + player.slip * 0.1, player.brake ? 0.16 : 0.05); } }
  for (const c of traffic.cars) if (c.ok && c.v > 6 && Math.random() < 0.22 && Math.hypot(c.x - cam.position.x, c.z - cam.position.z) < 50) go(c.x, c.z, c.yaw, Math.sin(c.yaw) * c.v, Math.cos(c.yaw) * c.v, c.L, c.W, 1, 0.26, 0.05);
}

// ---------------------------------------------------------------- disegno
const mB = new THREE.Matrix4(), mW = new THREE.Matrix4(), qB = new THREE.Quaternion(), eB = new THREE.Euler(0, 0, 0, 'YXZ'), one = new V3(1, 1, 1), hz = new THREE.Color(); let hudT = 0, eq = new Array(12).fill(0);
function draw(dt) {
  const P = G.state !== 'title', inp = P ? input.read() : {};
  if (!P) { shotT += dt; if (shotT > SHOT) titleShot(shot + 1); const [a, b, f] = SHOTS[shot](shotT); cam.position.set(...a); cl.set(...b); cam.up.set(0, 1, 0); cam.fov = f + (cam.aspect < 1 ? 14 : 0); } else if (cine) film(dt); else chase(dt, inp.back);
  shake = Math.max(0, shake - dt * 2.4); if (P && save.set.shake) { const r = Math.abs(player.speed) / 46, k = shake * shake * 0.22 + (player.boosting ? 0.012 : 0) + r * r * 0.006, t = G.time; if (!cine) { cam.position.x += Math.sin(t * 47) * k; cam.position.y += Math.sin(t * 61 + 2) * k; } }
  cam.lookAt(cl); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); if (camSnap) camOld.copy(cam.position); camVel.subVectors(cam.position, camOld).divideScalar(Math.max(dt, 0.004)); if (camVel.length() > 90) camVel.set(0, 0, 0); camOld.copy(cam.position); camSnap = false;
  U.uTime.value = G.time; const D = DISTRICTS[districtAt(cam.position.x, cam.position.z)]; hz.setRGB(...hex(D.haze)); U.uHaze.value.lerp(hz, 1 - Math.exp(-1.2 * dt)); Sky.updateRain(dt, cam, camVel, sizeH);
  // auto del giocatore
  const p = player; bodyM.visible = wheelM.visible = P; if (P) { eB.set(p.pitch, p.yaw, p.roll); mB.compose(tmp.set(p.pos.x, p.y + p.heave * 0.35, p.pos.z), qB.setFromEuler(eB), one); bodyM.setMatrixAt(0, mB); const L = p.lights = lampsOn; bodyM.geometry.attributes.iState.setXYZW(0, p.brake ? 1 : 0, clamp(p.steer * 9, -1, 1) * (auto && Math.abs(auto.blink) ? 1 : 0), L ? (p.reverse ? 2 : 1) : 0, 1); bodyM.geometry.attributes.iState.needsUpdate = true; bodyM.instanceMatrix.needsUpdate = true;
    eB.set(0, p.yaw, 0); mB.compose(tmp.set(p.pos.x, p.y, p.pos.z), qB.setFromEuler(eB), one); model.wheels.forEach((w, i) => { eB.set(p.wheelA, i < 2 ? p.steer * 1.15 : 0, 0); mW.compose(tmp.set(...w), qB.setFromEuler(eB), one).premultiply(mB); wheelM.setMatrixAt(i, mW); }); wheelM.instanceMatrix.needsUpdate = true;
    U.uHead.value = L ? 7 : 0; const s = Math.sin(p.yaw), c = Math.cos(p.yaw); U.uHeadP.value.set(p.pos.x + s * 2.2, 0.62 + p.y, p.pos.z + c * 2.2); U.uHeadD.value.set(s, -0.055 - p.pitch, c).normalize(); } else U.uHead.value = 0;
  traffic.draw(dt, cam, P ? player : null, neonCol, P ? 0.55 + (p.boosting ? 0.5 : 0) : 0, lampsOn);
  // segnali della missione
  const list = P && miss.on ? (miss.job ? [[miss.job, [0.12, 1, 0.92]]] : miss.offers.map(o => [o, [1, 0.52, 0.10]])) : []; beacons.forEach((b, i) => { const q = list[i]; if (q) b.show(q[0].x, q[0].z, q[1], miss.job ? 5 : 4.2); else b.hide(); }); line.set(P && miss.on && !cine ? miss.path : null, p.pos.x, p.pos.z);
  // passaggi di resa
  renderer.info.reset(); city.cull(cam.position.x, cam.position.z, true); ground.mirror.render(renderer, scene, cam, ground.uniforms); city.cull(cam.position.x, cam.position.z, false); renderer.setRenderTarget(post.main); renderer.render(scene, cam); const f = post.fin.uniforms; f.uTime.value = G.time; f.uLens.value = save.set.lens ? (camMode >= 2 && P && !cine ? 0.8 : 0.42) : 0; f.uBoost.value = damp(f.uBoost.value, P && p.boosting && !cine ? 1 : 0, 6, dt); post.finish();
  hudT -= dt; if (P && hudT <= 0 && !hideHud) { hudT = 0.045; const m = sound.music; eq = eq.map((v, i) => Math.max(v * 0.8, m?.playing && sound.ctx?.state === 'running' ? Math.random() * (0.3 + 0.7 * Math.abs(Math.sin(G.time * 5.8 + i * 1.7))) : 0)); hud.drawDash(p, { auto: !!auto, radio: sound.stationName(), eq }); hud.drawMap(p, miss, traffic.cars); hud.mission(miss); }
  if (P) sound.update(p, { inside: camMode === 2 && !cine, cars: traffic.cars, train: trains.near(cam.position), yaw: Math.atan2(cl.x - cam.position.x, cl.z - cam.position.z), active: G.state === 'play' });
}

let last = performance.now(); const perf = { n: 0, sum: 0, bad: 0, good: 0 };
function frame(now) {
  requestAnimationFrame(frame); const raw = now - last; last = now; if (document.hidden) return; const dt = clamp(raw / 1000, 0.001, 0.05); if (G.state === 'pause') { if (G.dirty-- > 0) draw(0.0001); return; } sim(dt); draw(dt);
  if (raw < 250) { perf.n++; perf.sum += raw; } if (perf.n >= 45) { const ms = perf.sum / perf.n; fps = 1000 / ms; perf.n = perf.sum = 0; tune(ms); }
}
// risoluzione dinamica: prima scala i pixel, poi, se in automatico, abbassa la qualità
function tune(ms) {
  if (ms > 21.5) { perf.good = 0; if (dyn > 0.56) { dyn = Math.max(0.55, dyn * (ms > 34 ? 0.78 : 0.89)); resize(); } else if (save.set.q === 'auto' && qName !== 'low' && ++perf.bad > 2) { perf.bad = 0; quality('low'); sizeW = 0; resize(); traffic.populate(player.pos.x, player.pos.z); } }
  else if (ms < 17.4 && dyn < 1 && ++perf.good > 5) { perf.good = 0; dyn = Math.min(1, dyn * 1.08); resize(); }
}

const hot = self.claude?.hot; hot?.snapshot?.(() => ({ save, playing: G.state !== 'title', free: !miss.on, pos: [player.pos.x, player.pos.z, player.yaw] }));
const start = d => boot(d && Object.keys(d).length ? d : null).catch(e => { console.error(e); fail('Qualcosa non è partito. Ricarica la pagina per riprovare.'); });
if (hot?.ready) hot.ready(start); else start(hot?.data ?? null);
