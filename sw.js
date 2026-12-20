// Network first, cache as the fallback: updates arrive when there is Wi-Fi, and the booth
// keeps working when there is none or when it stalls.
const CACHE = 'reckon-v1';
const PATIENCE_MS = 1500;
const FILES = [
  './', 'index.html', 'board.html', 'style.css', 'manifest.webmanifest',
  'src/main.js', 'src/audio.js', 'src/autopilot.js', 'src/board.js', 'src/flight.js', 'src/game.js',
  'src/leaderboard.js', 'src/render.js', 'src/scoring.js', 'src/waves.js',
  'assets/fonts/BigShoulders.ttf', 'assets/icon.svg', 'assets/sound-on.svg', 'assets/sound-off.svg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('reckon-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  const cached = () => caches.match(request, { ignoreSearch: true });
  const network = fetch(request).then((response) => {
    if (response.ok) {
      const copy = response.clone();
      caches.open(CACHE).then((cache) => cache.put(request, copy));
    }
    return response;
  });
  const patience = new Promise((resolve) => { setTimeout(resolve, PATIENCE_MS); }).then(cached);
  event.respondWith(Promise.race([network, patience])
    .then((response) => response ?? network)
    .catch(async () => (await cached()) ?? Response.error()));
});
