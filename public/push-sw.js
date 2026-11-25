/* LifeRelay's dedicated Web Push worker. It does not cache the app shell. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let payload = {};
  try { payload = event.data ? event.data.json() : {}; } catch { payload = {}; }
  const reminderId = typeof payload.reminderId === "string" ? payload.reminderId : "";
  const title = typeof payload.title === "string" ? payload.title : "LifeRelay reminder";
  const body = typeof payload.body === "string" ? payload.body : "Your reminder is due now";
  const url = `/reminders?reminder=${encodeURIComponent(reminderId)}`;
  event.waitUntil(self.registration.showNotification(title, {
    body,
    icon: "/icons/icon-192.png",
    badge: "/icons/icon-192.png",
    tag: `liferelay-${reminderId}`,
    renotify: true,
    requireInteraction: true,
    silent: false,
    vibrate: [250, 100, 250],
    data: { reminderId, url },
    actions: [
      { action: "complete", title: "Completed" },
      { action: "snooze5", title: "Snooze 5 min" },
      { action: "snooze10", title: "Snooze 10 min" },
      { action: "dismiss", title: "Dismiss" },
    ],
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const base = typeof data.url === "string" ? data.url : "/reminders";
  const separator = base.includes("?") ? "&" : "?";
  const target = event.action ? `${base}${separator}action=${encodeURIComponent(event.action)}` : base;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    if (windows.length > 0) {
      const client = windows[0];
      await client.navigate(target);
      await client.focus();
      return;
    }
    await self.clients.openWindow(target);
  })());
});
