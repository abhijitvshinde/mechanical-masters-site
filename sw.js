/* Mechanical Masters app service worker (whole site, scope "/").
   - Makes the site installable and shows a friendly page when offline.
   - Shows Team Chat push notifications and opens the right channel when tapped.
   Never caches the team server (/api), so logins and data are always live. */
const CACHE = "mm-app-v3";
const SHELL = ["/app.html", "/offline.html", "/style.css?v=10", "/assets/app/icon-192.png", "/assets/app/badge-72.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api/")) return;
  if (req.mode === "navigate") {
    // Pages: always try the network first (fresh content), fall back to a saved copy, then the offline page.
    e.respondWith((async () => {
      try {
        const res = await fetch(req);
        if (res.ok && (url.pathname === "/app.html" || url.pathname === "/")) {
          const c = await caches.open(CACHE); c.put(req, res.clone());
        }
        return res;
      } catch (err) {
        return (await caches.match(req)) || (await caches.match("/offline.html"));
      }
    })());
  }
});

self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = { body: e.data ? e.data.text() : "" }; }
  e.waitUntil(self.registration.showNotification(d.title || "Mechanical Masters", {
    body: d.body || "New message",
    tag: d.tag || undefined,
    renotify: !!d.tag,
    icon: "/assets/app/icon-192.png",
    badge: "/assets/app/badge-72.png",
    data: { url: d.url || "fll-chat.html" }
  }));
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  // Chat notifications carry links relative to the chat page in /apps/.
  const target = new URL((e.notification.data && e.notification.data.url) || "fll-chat.html", self.location.origin + "/apps/").href;
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const w of wins) {
      if (w.url.includes("fll-chat.html")) { await w.focus(); w.postMessage({ type: "open", url: target }); return; }
    }
    await self.clients.openWindow(target);
  })());
});
