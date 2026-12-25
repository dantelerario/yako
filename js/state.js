// Stato condiviso fra i moduli: dove siamo nel gioco, le due auto dei giocatori, i sistemi che girano sempre.

import { RouteLine } from './fx.js';
import { Input } from './input.js';
import { Block, Law } from './law.js';
import { Missions } from './missions.js';
import { Net } from './net.js';
import { Patrol } from './patrol.js';
import { Vehicle } from './player.js';
import { Police } from './police.js';
import { Ram } from './ram.js';
import { Replay } from './replay.js';
import { Roam } from './roam.js';
import { School } from './school.js';
import { Sound } from './sound.js';
import { Reflex, Tape } from './tape.js';
import { Taxi } from './taxi.js';
import { Weather } from './weather.js';
import * as THREE from 'three';

export const $ = id => document.getElementById(id);
export const V3 = THREE.Vector3;
export const TEST = !!self.__YAKO_TEST;
export const HZ = 1 / 120;
export const coarse = matchMedia('(pointer:coarse)').matches;
export const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
export const G = {
  seated: true, // online: false mentre si rientra in gara, finché l'arbitro non restituisce l'auto
  touch: coarse,
  state: 'boot',
  paused: false,
  time: 40,
  cityFree: false,
  race: null,
  cfg: null,
  dirty: 0,
  champ: null,
  preview: null,
  show: null
};
export const player = new Vehicle();
export const p2 = new Vehicle('mame');
export const sound = new Sound();
export const input = new Input();
export const net = new Net();
export const roam = new Roam();
export const police = new Police();
export const law = new Law();
export const block = new Block();
export const patrol = new Patrol();
export const weather = new Weather();
export const courier = new Missions();
export const taxi = new Taxi();
export const PARK = { steer: 0, throttle: 0, brake: 0, hand: true };
export const reflex = new Reflex();
export const tape = new Tape();
export const ram = new Ram();
export const school = new School();
export const replay = new Replay();
export const beacons = [];
export const line = new RouteLine();
export const flash = { t: 14, v: 0, q: [] };
export const combo = { drift: 0, cool: 0 };
export const mates = new Map();
export const focus = { pos: new V3(), vel: new V3(), yaw: 0, speed: 0 };
// quello che cambia durante il gioco e che più moduli leggono o scrivono
export const my = {
  land: null,
  renderer: null,
  scene: null,
  city: null,
  ground: null,
  post: null,
  traffic: null,
  people: null,
  spray: null,
  trains: null,
  fleet: null,
  ghost: null,
  Q: null,
  dyn: 1,
  sizeW: 0,
  sizeH: 0,
  tv: null,
  hud: null,
  menus: null,
  nav: null,
  diag: null,
  touch: null,
  shell: null,
  heist: null,
  miss: courier,
  gates: null,
  marks: null,
  lampT: 0,
  shoot: null,
  street: null,
  diary: null,
  ideal: null,
  photoMode: null,
  screens: null,
  clip: null,
  fx: null,
  motes: null,
  flyers: null,
  auto: null,
  hideHud: false,
  zoneKey: null,
  lampsOn: true,
  views: [],
  rhs: [],
  rec: null,
  songBack: null,
  padsOn: false,
  bigR: 0,
  dare: null,
  shot: 0,
  shotT: 0,
  modelAt: null,
  acc: 0,
  cov: null,
  last: performance.now()
};
