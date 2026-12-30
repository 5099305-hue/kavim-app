// Service worker: caches the app shell only. API calls and videos always go to the network.
const CACHE = 'kavim-shell-v5';
const SHELL = [
  './', './index.html', './style.css', './app.js', './manifest.webmanifest',
  './icon.svg', './icon-192.png', './icon-512.png', './sample-runs.json', './sample-video.mp4'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  // API (Supabase), signed video URLs, fonts and any other origin: straight to network, never cached
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  // Range requests (video seeking) are not cached either
  if (req.headers.has('range')) return;
  e.respondWith(
    fetch(req.url, { cache: 'no-cache' }) // network first, so updates arrive
      .then((res) => {
        if (res.ok && res.status === 200) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || (req.mode === 'navigate' ? caches.match('./index.html') : Response.error())))
  );
});

// Push: payload JSON {title, body, data:{url}}
self.addEventListener('push', (e) => {
  let p = {};
  try { p = e.data ? e.data.json() : {}; } catch { p = { body: e.data ? e.data.text() : '' }; }
  const title = p.title || 'שינויים בקווי טבריה';
  const data = p.data || {};
  e.waitUntil(self.registration.showNotification(title, {
    body: p.body || 'נמצאו שינויים בקווים. לחץ לפרטים.',
    icon: 'icon-192.png',
    badge: 'icon-192.png',
    dir: 'rtl',
    lang: 'he',
    tag: data.url || 'kavim',
    renotify: true,
    data: { url: data.url || './' }
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const target = new URL((e.notification.data && e.notification.data.url) || './', self.registration.scope).href;
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const client = all.find((c) => c.url.startsWith(self.registration.scope));
    if (client) {
      await client.focus();
      client.postMessage({ type: 'open', url: target });
      return;
    }
    await self.clients.openWindow(target);
  })());
});
