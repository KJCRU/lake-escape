// Service worker: lets the game install to a phone home screen and run offline.
// Network-first, so a new deploy shows up on the next load when online;
// the cache is only the offline fallback. Bump CACHE when files are added/removed.
const CACHE = 'lake-escape-v4';

const SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/cutscene.css',
  './css/lake-escape.css',
  './css/main.css',
  './css/menu.css',
  './css/mobile.css',
  './css/overworld.css',
  './assets/fonts/PressStart2P-Regular.ttf',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './src/core/audio.js',
  './src/core/draw.js',
  './src/core/loop.js',
  './src/core/scenes.js',
  './src/endings/registry.js',
  './src/main.js',
  './src/render/backdrop.js',
  './src/render/scenery.js',
  './src/scenes/album.js',
  './src/scenes/cutscenes/crashCove.js',
  './src/scenes/cutscenes/vignettes.js',
  './src/scenes/menu.js',
  './src/scenes/minigames/lakeEscape.js',
  './src/scenes/overworld/actions.js',
  './src/scenes/overworld/game.js',
  './src/scenes/overworld/hud.js',
  './src/scenes/overworld/index.js',
  './src/scenes/overworld/render.js',
  './src/scenes/overworld/wildlife.js',
  './src/scenes/reel.js',
  './src/scenes/summary.js',
  './src/sim/clock.js',
  './src/sim/survival.js',
  './src/state/items.js',
  './src/state/reels.js',
  './src/state/run.js',
  './src/state/save.js',
  './src/state/stats.js',
  './src/ui/buttons.js',
  './src/ui/menuNav.js',
  './src/ui/reelToast.js',
  './src/ui/suggest.js',
  './src/world/crashCove.js',
  './src/world/generator.js',
  './src/world/noise.js',
  './src/world/rng.js',
  './src/world/tiles.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || caches.match('./index.html')))
  );
});
