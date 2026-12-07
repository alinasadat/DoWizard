// Do Wizard service worker: shows the Calendar Cat's reminders, even when the app is closed.
importScripts('config.js');
const WORKER = ((self.DW_CONFIG || {}).workerUrl || '').replace(/\/$/, '');

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

// The server sends an empty "wake up" push; we then ask it what the reminder says.
self.addEventListener('push', (e) => {
  e.waitUntil((async () => {
    let msg = { title: 'The Calendar Cat', body: 'Meow! Have you completed your tasks yet?', url: 'cat.html' };
    try {
      if (e.data) {
        Object.assign(msg, e.data.json());
      } else if (WORKER) {
        const sub = await self.registration.pushManager.getSubscription();
        const r = await fetch(WORKER + '/push/next', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ endpoint: sub && sub.endpoint }),
        });
        if (r.ok) {
          const j = await r.json();
          if (j && j.body) Object.assign(msg, j);
        }
      }
    } catch (err) { /* fall back to the default message */ }
    await self.registration.showNotification(msg.title, {
      body: msg.body,
      icon: 'cat-icon.png',   // the Calendar Cat (Android and desktop; iPhone always shows the app icon)
      badge: 'cat-badge.png', // small white cat in the Android status bar
      tag: 'dw-cat',
      renotify: true,
      data: { url: msg.url || 'cat.html' },
    });
  })());
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL(e.notification.data && e.notification.data.url || 'cat.html', self.registration.scope).href;
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of wins) {
      if (w.url === url && 'focus' in w) return w.focus();
    }
    return self.clients.openWindow(url);
  })());
});
