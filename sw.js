/* Whatcom Chief Ferry — minimal service worker
 * Caches the shell so the app loads instantly and works briefly offline.
 * Network-first for live data (webcams, weather, schedule, tides).
 */
const VERSION = 'wcf-v1';
const SHELL = [
  '/',
  '/index.html',
  '/app.js',
  '/manifest.json',
  '/lummi-island-logo.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).catch(()=>{}));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  // Network-first for APIs and live feeds
  if (url.hostname.includes('weather.gov') ||
      url.hostname.includes('tidesandcurrents') ||
      url.hostname.includes('ipcamlive') ||
      url.pathname.endsWith('.json')) {
    e.respondWith(fetch(e.request).catch(() => caches.match(e.request)));
    return;
  }
  // Cache-first for shell
  e.respondWith(
    caches.match(e.request).then(r => r || fetch(e.request))
  );
});
