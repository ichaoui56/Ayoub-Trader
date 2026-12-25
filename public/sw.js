self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  let payload = {};
  if (event.data) {
    try { payload = event.data.json(); }
    catch { payload = {}; }
  }

  const title = typeof payload.title === "string" && payload.title.trim() ? payload.title.slice(0, 80) : "Ayoub Trader";
  const body = typeof payload.body === "string" && payload.body.trim() ? payload.body.slice(0, 240) : "You have a new Ayoub Trader update.";
  const href = typeof payload.data?.href === "string" && payload.data.href.startsWith("/") ? payload.data.href : "/app";
  const options = {
    body,
    icon: payload.icon || "/Ayoub-trader-icon.png",
    badge: payload.badge || "/Ayoub-trader-icon.png",
    timestamp: Number(payload.timestamp) || Date.now(),
    tag: payload.tag || `ayoub-notification-${Date.now()}`,
    renotify: false,
    requireInteraction: false,
    data: { href, notificationId: payload.data?.notificationId || null },
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const notificationData = event.notification.data || {};
  const href = typeof notificationData.href === "string" && notificationData.href.startsWith("/") ? notificationData.href : "/app";

  event.waitUntil(clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (windowClients) => {
    for (const client of windowClients) {
      const url = new URL(client.url);
      if (url.pathname === href || url.pathname.startsWith(`${href}/`)) {
        await client.focus();
        if ("navigate" in client) await client.navigate(href);
        return;
      }
    }

    const existing = windowClients.find((client) => "focus" in client);
    if (existing) {
      await existing.focus();
      if ("navigate" in existing) await existing.navigate(href);
      return;
    }

    await clients.openWindow(href);
  }));
});
