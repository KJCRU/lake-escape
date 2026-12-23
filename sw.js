// Service worker: lets the game install to a phone home screen and run offline.
// Network-first, so a new deploy shows up on the next load when online;
// the cache is only the offline fallback. Bump CACHE when files are added/removed.
const CACHE = 'lake-escape-v1';

const SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/main.css',
  './css/lake-escape.css',
  './css/cutscene.css',
  './css/menu.css',
  './assets/fonts/PressStart2P-Regular.ttf',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './src/main.js',
  './src/core/audio.js',
  './src/core/draw.js',
  './src/core/loop.js',
  './src/core/scenes.js',
  './src/render/backdrop.js',
  './src/render/scenery.js',
  './src/state/reels.js',
  './src/state/save.js',
  './src/ui/buttons.js',
  './src/ui/menuNav.js',
  './src/ui/reelToast.js',
  './src/scenes/menu.js',
  './src/scenes/album.js',
  './src/scenes/cutscenes/crashCove.js',
  './src/scenes/minigames/lakeEscape.js',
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
