// Service worker aplikasi operasional (didaftarkan dengan scope /operasional/ oleh PushToggle).
// Hanya menangani notifikasi push. Sengaja TANPA cache app-shell dan TANPA handler fetch: situs publik dan
// cache halaman di worker.ts tidak boleh terganggu.

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : "" };
  }
  const tag = data.tag || "istana-block";
  const isAlarm = tag.startsWith("alarm-");
  const isUrgent = tag.startsWith("calendar-") || isAlarm || tag.startsWith("delivery-");
  const isChat = tag.startsWith("pesan-");
  event.waitUntil(
    Promise.all([
      // Pesan tim yang sedang dibuka di layar tidak perlu dinotifikasi lagi.
      self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => isChat && list.some((c) => c.focused && new URL(c.url).pathname === "/internal/pesan") ? undefined : self.registration.showNotification(data.title || "Istana Block", {
        body: data.body || "Ada pembaruan di aplikasi operasional.",
        icon: "/icon-192.png",
        badge: "/icon-192.png",
        tag,
        renotify: Boolean(data.tag),
        requireInteraction: isUrgent,
        vibrate: isAlarm ? [800, 300, 800, 300, 800, 300, 1500, 500, 800, 300, 800] : [200, 100, 200],
        data: { url: data.url || "/operasional" },
      })),
      // Halaman yang sedang terbuka bisa memuat ulang datanya.
      self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => list.forEach((client) => client.postMessage({ type: "push", tag: data.tag || null }))),
    ]),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      let target = new URL("/operasional", self.location.origin);
      try {
        const wanted = new URL(event.notification.data?.url || "/operasional", self.location.origin);
        if (wanted.origin === self.location.origin) target = wanted;
      } catch {
        // alamat rusak: buka beranda operasional
      }
      // Pesan tim: pakai jendela Pesan yang sudah terbuka, jangan mengganti halaman lain yang mungkin sedang diisi.
      if (target.pathname === "/internal/pesan") {
        const chat = list.find((client) => new URL(client.url).pathname === "/internal/pesan");
        if (!chat) return self.clients.openWindow(target.href);
        chat.postMessage({ type: "buka-pesan", url: target.href });
        return chat.focus();
      }
      const existing = list.find((client) => "focus" in client && client.url.startsWith(self.location.origin + "/operasional"));
      if (existing) return existing.focus().then((client) => ("navigate" in client ? client.navigate(target.href) : client));
      return self.clients.openWindow(target.href);
    }),
  );
});
