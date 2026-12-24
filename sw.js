// Keeps a full copy of the app on the phone, so it opens without internet.
// Change the number whenever any file changes: that is what tells phones there is an update.
const CACHE = 'quest-points-15';
const FILES = [
  './', 'index.html', 'app.css', 'manifest.webmanifest',
  'js/app.js', 'js/model.js', 'js/seed.js', 'js/dom.js', 'js/drag.js', 'js/figure.js', 'js/templates.js',
  'fonts/chakra-petch-latin-700-normal.woff2', 'fonts/chakra-petch-thai-700-normal.woff2',
  'fonts/sarabun-latin-400-normal.woff2', 'fonts/sarabun-thai-400-normal.woff2', 'fonts/sarabun-latin-600-normal.woff2', 'fonts/sarabun-thai-600-normal.woff2',
  'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'
];

self.addEventListener('install', (e) => {
  // past the browser's own cache, so an update never mixes old and new files
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((names) => Promise.all(names.filter((n) => n.startsWith('quest-points-') && n !== CACHE).map((n) => caches.delete(n)))).then(() => self.clients.claim()));
});
self.addEventListener('message', (e) => { if (e.data === 'update') self.skipWaiting(); });
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== self.location.origin) return;
  const want = e.request.mode === 'navigate' ? 'index.html' : e.request;
  e.respondWith(caches.open(CACHE).then((c) => c.match(want, { ignoreSearch: true })).then((hit) => hit || fetch(e.request)));
});
