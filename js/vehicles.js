// Il parco auto: nomi, carattere e numeri di guida. v = velocità massima (m/s), a = spinta, g = tenuta, m = massa, t = turbo, s = agilità, k = quanto trattiene la coda, d = trazione (p posteriore, d anteriore, a integrale), wf = peso sull'asse davanti, cg = quanto si inclina, eye = posizione della camera sul cofano.

export const VEHICLES = [
  { id: 'kuroi', name: 'Kuroi RS', jp: '黒い', desc: 'Il cuneo di sempre. Sa fare tutto.', price: 0, v: 46.5, a: 13.0, g: 17.0, m: 1.0, t: 1.0, s: 1.0, k: 7.2, hl: 2.25, hw: 0.97, d: 'p', wf: 0.52, cg: 0.17 },
  { id: 'mame', name: 'Mame', jp: '豆', desc: 'Furgoncino tutto pepe: scatta, curva, rimbalza.', price: 0, v: 43.0, a: 14.6, g: 18.8, m: 0.78, t: 0.95, s: 1.14, k: 8.0, hl: 1.7, hw: 0.76, d: 'd', wf: 0.55, cg: 0.25, eye: [1.2, 1.68] },
  { id: 'taxi', name: 'Taxi Tanuki', jp: '狸', desc: 'Conosce ogni vicolo. Il tassametro corre.', price: 0, v: 45.2, a: 12.6, g: 16.8, m: 1.12, t: 1.05, s: 1.0, k: 7.0, hl: 2.28, hw: 0.87, d: 'p', wf: 0.52, cg: 0.21 },
  { id: 'tofu', name: 'Tōfu Kei', jp: '豆腐', desc: 'Consegna all’alba, in derapata.', price: 2500, v: 44.4, a: 13.4, g: 17.4, m: 0.86, t: 1.0, s: 1.1, k: 5.6, hl: 1.72, hw: 0.76, d: 'p', wf: 0.53, cg: 0.25, eye: [1.3, 1.93] },
  { id: 'kaze', name: 'Kaze 86', jp: '風', desc: 'Coda leggera: la curva si fa di lato.', price: 4000, v: 46.8, a: 13.4, g: 16.2, m: 0.92, t: 1.0, s: 1.16, k: 4.3, hl: 2.12, hw: 0.87, d: 'p', wf: 0.5, cg: 0.18 },
  { id: 'kappa', name: 'Kappa', jp: '河童', desc: 'Buggy da fango. Sui salti ride.', price: 5500, v: 45.0, a: 15.0, g: 17.8, m: 0.74, t: 1.0, s: 1.12, k: 6.0, hl: 1.75, hw: 0.95, d: 'a', wf: 0.47, cg: 0.24, eye: [0.8, 1.08] },
  { id: 'yatai', name: 'Yatai Turbo', jp: '屋台', desc: 'Chiosco di ramen con il turbo più lungo della città.', price: 6500, v: 44.4, a: 13.0, g: 17.2, m: 0.98, t: 1.65, s: 1.04, k: 7.0, hl: 1.75, hw: 0.78, d: 'p', wf: 0.53, cg: 0.26, eye: [1.2, 1.62] },
  { id: 'oni', name: 'Oni V8', jp: '鬼', desc: 'Tanto motore, poche buone maniere.', price: 9000, v: 49.4, a: 14.6, g: 15.4, m: 1.28, t: 1.1, s: 0.94, k: 5.4, hl: 2.38, hw: 0.98, d: 'p', wf: 0.54, cg: 0.2, eye: [0.72, 1.34] },
  { id: 'raijin', name: 'Raijin', jp: '雷神', desc: 'Camion decorato. Gli altri si spostano.', price: 9000, v: 45.8, a: 11.2, g: 15.6, m: 2.5, t: 1.2, s: 0.86, k: 6.6, hl: 2.75, hw: 1.08, d: 'p', wf: 0.55, cg: 0.29, eye: [1.8, 2.98] },
  { id: 'bus', name: 'Linea 88', jp: '八十八', desc: 'Prossima fermata: il podio.', price: 12000, v: 45.4, a: 10.8, g: 15.2, m: 3.0, t: 1.4, s: 0.82, k: 6.6, hl: 3.5, hw: 1.16, d: 'p', wf: 0.5, cg: 0.3, eye: [2.8, 3.04] },
  { id: 'kage', name: 'Kage 09', jp: '影', desc: 'Pattuglia rubata. Le luci funzionano ancora.', price: 16000, v: 48.6, a: 14.4, g: 18.0, m: 1.15, t: 1.1, s: 1.04, k: 7.4, hl: 2.35, hw: 0.9, d: 'a', wf: 0.53, cg: 0.18 },
  { id: 'zero', name: 'Zero-G', jp: '零', desc: 'Senza ruote. Senza scuse.', price: 24000, v: 49.6, a: 14.8, g: 18.4, m: 0.7, t: 1.2, s: 1.1, k: 6.2, hl: 2.1, hw: 0.9, d: 'a', wf: 0.5, cg: 0.08 }
];
// la volante: non si compra, la guida solo la polizia
const VOLANTE = { id: 'volante', name: 'Volante', jp: '警察', desc: '', price: 0, v: 47.5, a: 15.0, g: 18.6, m: 1.25, t: 1.0, s: 1.06, k: 7.6, hl: 2.37, hw: 0.92, d: 'a', wf: 0.53, cg: 0.19 };
export const vehicle = id => VEHICLES.find(v => v.id === id) || (id === 'volante' ? VOLANTE : VEHICLES[0]);
