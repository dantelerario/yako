// Costanti condivise, generatore casuale con seme, distretti e palette.

export function rng(seed) {
  let a = seed >>> 0;
  const r = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  r.range = (lo, hi) => lo + (hi - lo) * r();
  r.int = (lo, hi) => Math.floor(lo + (hi - lo + 1) * r());
  r.pick = arr => arr[Math.floor(r() * arr.length)];
  r.chance = p => r() < p;
  return r;
}

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const smooth = t => t * t * (3 - 2 * t);
export const wrapAngle = a => Math.atan2(Math.sin(a), Math.cos(a));

export function hex(h) {
  // sRGB esadecimale -> terna lineare
  const c = [(h >> 16) & 255, (h >> 8) & 255, h & 255].map(v => v / 255);
  return c.map(v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
}

export const MAP = 1100;              // lato in metri coperto dalla mappa della luce neon
export const SIGNAL_CYCLE = 24;       // secondi di un ciclo semaforico

// Stato del semaforo per l'asse dato: 0 verde, 1 giallo, 2 rosso. Stessa formula nello shader degli arredi.
export function signalState(axis, phase, time) {
  let t = (time + phase * SIGNAL_CYCLE + (axis ? SIGNAL_CYCLE / 2 : 0)) % SIGNAL_CYCLE;
  return t < 9.5 ? 0 : t < 11.5 ? 1 : 2;
}

export const DISTRICTS = {
  denki: {
    jp: '電気街', name: 'Denki-gai', sub: 'il quartiere elettrico',
    pal: [0xff2d7a, 0x19e3ff, 0xfff04a, 0x3d6bff, 0xff5a2a], lamp: 0xbfe0ff,
    h: [18, 52], tower: 0.12, towerH: [70, 130], signs: 1.0, fac: [4, 3, 0, 4, 1], lit: 0.5, haze: 0x3a1b52
  },
  yokocho: {
    jp: '赤提灯', name: 'Akachōchin', sub: 'i vicoli delle lanterne',
    pal: [0xff3b1f, 0xff8a1f, 0xffc36b, 0xff2350, 0x2fe0c0], lamp: 0xffb060,
    h: [8, 19], tower: 0.02, towerH: [40, 60], signs: 0.9, fac: [3, 2, 1, 4], lit: 0.42, haze: 0x4a1d18
  },
  kasumi: {
    jp: '霞ヶ関', name: 'Kasumi', sub: 'le torri delle aziende',
    pal: [0x8fd4ff, 0xe8f4ff, 0x2f8dff, 0x63ffe0, 0xff4a5e], lamp: 0xdcecff,
    h: [45, 95], tower: 0.42, towerH: [110, 210], signs: 0.35, fac: [0, 5, 0, 5], lit: 0.36, haze: 0x14304a
  },
  yoiyami: {
    jp: '宵闇町', name: 'Yoiyami', sub: 'il quartiere che non dorme',
    pal: [0xff3fb4, 0xb04cff, 0xff7ad0, 0x46b4ff, 0xff304f], lamp: 0xffc0dc,
    h: [16, 40], tower: 0.08, towerH: [60, 95], signs: 0.95, fac: [3, 4, 1, 5], lit: 0.45, haze: 0x43154a
  },
  minato: {
    jp: '湊', name: 'Minato', sub: 'i magazzini del porto',
    pal: [0x35ffb0, 0xffa52a, 0x1fd6e0, 0xf2ff5a, 0xff5533], lamp: 0xffa54a,
    h: [10, 30], tower: 0.06, towerH: [50, 80], signs: 0.45, fac: [6, 6, 2, 1], lit: 0.25, haze: 0x12392f
  },
  miya: {
    jp: '宮前', name: 'Miyamae', sub: 'attorno al santuario',
    pal: [0xffb84a, 0xff4a2f, 0xffe0a0, 0x58ffc4, 0xff7a9c], lamp: 0xffca8a,
    h: [9, 22], tower: 0.04, towerH: [45, 70], signs: 0.6, fac: [1, 3, 2], lit: 0.4, haze: 0x41230f
  }
};

// Preimpostazioni grafiche
export const QUALITY = {
  low:    { label: 'Bassa',  scale: 0.75, msaa: 0, reflect: 0.3, rain: 3500,  splash: 350,  cars: 40, people: 70,  bloom: 5, taps: 3, interior: 0, atlas: 0.5 },
  medium: { label: 'Media',  scale: 1.0,  msaa: 2, reflect: 0.45, rain: 8000,  splash: 900,  cars: 58, people: 140, bloom: 6, taps: 5, interior: 1, atlas: 1 },
  high:   { label: 'Alta',   scale: 1.5,  msaa: 4, reflect: 0.6, rain: 13000, splash: 1500, cars: 72, people: 200, bloom: 6, taps: 7, interior: 1, atlas: 1 }
};
