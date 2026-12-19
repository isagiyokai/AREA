self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", event => event.waitUntil(self.clients.claim()));

self.addEventListener("push", event => {
  event.waitUntil((async () => {
    let payload = {};
    try { payload = event.data ? event.data.json() : {}; } catch { payload = { title: "AREA", body: "You have new activity." }; }
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const focused = windows.find(client => client.focused);
    if (focused) {
      focused.postMessage({ type: "AREA_PUSH", payload });
      return;
    }
    await self.registration.showNotification(payload.title || "AREA", {
      body: payload.body || "Something happened in your society.",
      icon: "/area-icon.svg",
      badge: "/area-icon.svg",
      tag: payload.tag || "area-activity",
      renotify: false,
      data: { url: typeof payload.url === "string" && payload.url.startsWith("/") && !payload.url.startsWith("//") ? payload.url : "/" },
    });
  })());
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || "/", self.location.origin).href;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of windows) {
      if (new URL(client.url).origin === self.location.origin) {
        await client.navigate(target);
        return client.focus();
      }
    }
    return self.clients.openWindow(target);
  })());
});
