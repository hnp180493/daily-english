// The site before this app installed an Angular service worker at this address, and it keeps showing the old site from its
// cache. A browser that still has it fetches this file as its update: it clears that worker's caches, unregisters itself and
// reloads the open pages. Keep this file: someone may come back after a year. This app installs no worker of its own.
self.addEventListener('install', (e) => e.waitUntil(self.skipWaiting()));
self.addEventListener('activate', (e) =>
  e.waitUntil(
    (async () => {
      // only the old site's: Nghe Nối Âm keeps its clips in caches of the same address
      for (const key of await caches.keys()) if (key.startsWith('ngsw:')) await caches.delete(key);
      await self.clients.claim();
      const pages = await self.clients.matchAll({ type: 'window' });
      await self.registration.unregister();
      for (const page of pages) {
        if (!new URL(page.url).pathname.startsWith('/english-listening')) page.navigate(page.url).catch(() => {});
      }
    })(),
  ),
);
