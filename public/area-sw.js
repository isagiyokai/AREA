const AREA_SHELL_CACHE = "area-shell-v1";

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(AREA_SHELL_CACHE);
    await cache.addAll(["/offline.html", "/area-icon.svg"]);
    await self.skipWaiting();
  })());
});
self.addEventListener("activate", event => event.waitUntil((async () => {
  const keys = await caches.keys();
  await Promise.all(keys.filter(key => key.startsWith("area-shell-") && key !== AREA_SHELL_CACHE).map(key => caches.delete(key)));
  await self.clients.claim();
})()));

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET" || request.mode !== "navigate") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith(fetch(request).catch(async () => {
    const offline = await caches.match("/offline.html");
    return offline || new Response("AREA is offline. Reconnect and try again.", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }));
});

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
