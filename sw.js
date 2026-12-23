/* Service worker – offline app + cached product pictures + optional daily reminder */
const VERSION = 'bbb-v1.4.0';
const SHELL = ['./', 'index.html', 'styles.css', 'core.js', 'fx.js', 'game.js', 'screens.js', 'main.js', 'words.js', 'products.js',
  'manifest.json', 'privacy.html', 'icons/coin.webp', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION && k !== 'bbb-img' && k !== 'bbb-meta').map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // product pictures: cache first, so they also show offline later
  if (url.hostname.endsWith('etsystatic.com')) {
    e.respondWith(caches.open('bbb-img').then(async c => {
      const hit = await c.match(req); if (hit) return hit;
      try { const res = await fetch(req); c.put(req, res.clone()); return res; } catch (err) { return new Response('', { status: 504 }); }
    }));
    return;
  }
  if (url.origin !== location.origin) return;
  // app files: cache first, update in the background
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(hit => {
    const net = fetch(req).then(res => { if (res && res.ok) caches.open(VERSION).then(c => c.put(req, res.clone())); return res; }).catch(() => null);
    return hit || net.then(r => r || caches.match('index.html'));
  }));
});

/* daily reminder (Android Chrome / installed app, when the phone allows it) */
self.addEventListener('periodicsync', e => {
  if (e.tag !== 'bbb-daily') return;
  e.waitUntil((async () => {
    const c = await caches.open('bbb-meta'); const r = await c.match('last-played');
    const last = r ? await r.text() : '';
    const now = new Date(); const today = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    if (last === today) return;
    await self.registration.showNotification('Buzzword Bingo', {
      body: '2 minutes, 9 words. Keep your streak going!', icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: 'bbb-daily'
    });
  })());
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(list => list.length ? list[0].focus() : self.clients.openWindow('./')));
});
