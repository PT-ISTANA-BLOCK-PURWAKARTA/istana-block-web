// Service worker aplikasi yang bisa dipasang (Internal & Sopir). Sengaja minimal: tanpa cache, tanpa mencegat permintaan —
// hanya agar peramban menganggap situs ini aplikasi yang bisa dipasang. Notifikasi push tetap di /sw.js (scope /operasional/).
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => {});
