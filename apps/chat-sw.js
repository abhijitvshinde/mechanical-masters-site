/* Team Chat service worker: shows push notifications for new chat messages and opens
   the right channel when one is tapped. Lives next to fll-chat.html so its scope covers it. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch (e) { data = { body: event.data ? event.data.text() : "" }; }
  const title = data.title || "Team Chat";
  event.waitUntil(self.registration.showNotification(title, {
    body: data.body || "New message",
    tag: data.tag || undefined,
    renotify: !!data.tag,
    icon: "chat-icon-192.png",
    badge: "chat-badge-72.png",
    data: { url: data.url || "fll-chat.html" }
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL((event.notification.data && event.notification.data.url) || "fll-chat.html", self.registration.scope).href;
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const w of wins) {
      if (w.url.includes("fll-chat.html")) {
        await w.focus();
        w.postMessage({ type: "open", url: target });
        return;
      }
    }
    await self.clients.openWindow(target);
  })());
});
