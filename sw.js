// Il gioco si apre anche senza rete e si aggiorna da solo: prima si chiede al sito se c'è di nuovo, la copia salvata serve solo da riserva.
const CACHE = 'yako-18',
  THREE = 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/',
  CORE = [
    './',
    'css/phone.css',
    'css/motion.css',
    'css/plus.css',
    'manifest.webmanifest',
    'icons/icon-192.png',
    'js/icons.js',
    'js/fame.js',
    'js/diary.js',
    'js/street.js',
    'js/holo.js',
    'js/tape.js',
    'js/ram.js',
    'js/line.js',
    'js/school.js',
    'js/atlas.js',
    'js/replay.js',
    'js/photo.js',
    'js/livery.js',
    'js/screens.js',
    'js/bag.js',
    'js/cars.js',
    'js/trails.js',
    'js/shops.js',
    'js/motes.js',
    'js/grass.js',
    'js/flyers.js',
    'js/carfx.js',
    'js/city.js',
    'js/config.js',
    'js/cover.js',
    'js/dare.js',
    'js/fleet.js',
    'js/fx.js',
    'js/ground.js',
    'js/heist.js',
    'js/hud.js',
    'js/input.js',
    'js/land.js',
    'js/law.js',
    'js/layout.js',
    'js/main.js',
    'js/rejoin.js',
    'js/backup.js',
    'js/first.js',
    'js/keys.js',
    'js/keyview.js',
    'js/score.js',
    'js/songs.js',
    'js/classes.js',
    'js/signals.js',
    'js/driver.js',
    'js/diag.js',
    'js/nav.js',
    'js/autopilot.js',
    'js/cameras.js',
    'js/cops.js',
    'js/den.js',
    'js/events.js',
    'js/film.js',
    'js/finale.js',
    'js/flow.js',
    'js/grid.js',
    'js/online.js',
    'js/render.js',
    'js/save.js',
    'js/shots.js',
    'js/state.js',
    'js/town.js',
    'js/menus.js',
    'js/missions.js',
    'js/music.js',
    'js/net.js',
    'js/patrol.js',
    'js/people.js',
    'js/player.js',
    'js/police.js',
    'js/post.js',
    'js/race.js',
    'js/ribbon.js',
    'js/roam.js',
    'js/shaders.js',
    'js/shell.js',
    'js/sky.js',
    'js/sound.js',
    'js/taxi.js',
    'js/textures.js',
    'js/touch.js',
    'js/tracks.js',
    'js/trackview.js',
    'js/traffic.js',
    'js/traps.js',
    'js/trapview.js',
    'js/tuning.js',
    'js/vehicles.js',
    'js/weather.js',
    'js/world.js'
  ];
const LIB = [THREE + 'three.module.min.js', THREE + 'three.core.min.js'],
  fixed = u => u.hostname === 'cdn.jsdelivr.net' || u.hostname === 'fonts.gstatic.com';

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(
    caches.open(CACHE).then(c => Promise.all([...CORE.map(u => new Request(u, { cache: 'no-cache' })), ...LIB].map(u => c.add(u).catch(() => {}))))
  );
});
self.addEventListener('activate', e =>
  e.waitUntil(
    caches
      .keys()
      .then(k => Promise.all(k.filter(n => n.startsWith('yako-') && n !== CACHE).map(n => caches.delete(n))))
      .then(() => self.clients.claim())
  )
);

const keep = (req, res) => {
  if (res.ok || res.type === 'opaque') {
    const copy = res.clone();
    caches
      .open(CACHE)
      .then(c => c.put(req, copy))
      .catch(() => {});
  }
  return res;
};
self.addEventListener('fetch', e => {
  const r = e.request,
    u = new URL(r.url);
  if (r.method !== 'GET' || !/^https?:$/.test(u.protocol)) return;
  if (fixed(u)) return e.respondWith(caches.match(r).then(m => m || fetch(r).then(q => keep(r, q)))); // versioni fisse, non cambiano mai
  if (u.origin === location.origin)
    return e.respondWith(
      fetch(r.url, { cache: 'no-cache' })
        .then(q => keep(r.mode === 'navigate' ? './' : r, q))
        .catch(() => caches.match(r.mode === 'navigate' ? './' : r, { ignoreSearch: true }).then(m => m || Response.error()))
    );
  if (u.hostname === 'fonts.googleapis.com')
    return e.respondWith(
      fetch(r)
        .then(q => keep(r, q))
        .catch(() => caches.match(r).then(m => m || Response.error()))
    );
});
