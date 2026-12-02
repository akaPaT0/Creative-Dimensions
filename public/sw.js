/* global self, clients */

self.addEventListener("push", (event) => {
  let payload;
  try {
    payload = event.data?.json();
  } catch {
    return;
  }
  if (!payload || typeof payload.title !== "string") return;
  event.waitUntil(self.registration.showNotification(payload.title, {
    body: payload.body,
    icon: "/icon.png",
    badge: "/icon.png",
    image: payload.image || undefined,
    tag: payload.tag,
    data: { id: payload.id, url: payload.url },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const { id, url } = event.notification.data || {};
    const target = new URL("/shop", self.location.origin);
    if (typeof url === "string" && url.startsWith("/") && !url.startsWith("//")) {
      const link = new URL(url, self.location.origin);
      if (link.origin === self.location.origin) {
        target.pathname = link.pathname;
        target.search = link.search;
        target.hash = link.hash;
      }
    }
    if (typeof id === "string") target.searchParams.set("n", id);
    const windows = await clients.matchAll({ type: "window", includeUncontrolled: true });
    const exact = windows.find((client) => client.url === target.href);
    if (exact) return exact.focus();
    const existing = windows.find((client) => new URL(client.url).origin === target.origin
      && new URL(client.url).pathname === target.pathname);
    if (existing) {
      const navigated = await existing.navigate(target.href).catch(() => null);
      if (navigated) return navigated.focus();
    }
    return clients.openWindow(target.href);
  })());
});
