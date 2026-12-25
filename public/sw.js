self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { title: "Ayoub Trader", body: "You have a new update." };
  }

  const title = payload.title || "Ayoub Trader";
  const options = {
    body: payload.body || "You have a new notification.",
    icon: payload.icon || "/Ayoub-trader-icon.png",
    badge: payload.badge || "/Ayoub-trader-icon.png",
    data: payload.data || { href: "/app" },
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const href = event.notification.data?.href || "/app";
  event.waitUntil(clients.matchAll({ type: "window", includeUncontrolled: true }).then((windowClients) => {
    for (const client of windowClients) {
      if (client.url.includes(href) && "focus" in client) return client.focus();
    }
    if (clients.openWindow) return clients.openWindow(href);
  }));
});
