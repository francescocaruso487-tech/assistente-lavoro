// Service worker: l'app si apre anche senza rete. Alza VERSIONE a ogni aggiornamento.
const VERSIONE = "v57";
const FILE = ["./", "index.html", "ia.js", "app.js", "notifiche.js", "romolo-sync.js", "indietro.js", "comando.js", "tema.css", "comando.css", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png"];
self.addEventListener("install", e => { e.waitUntil(caches.open(VERSIONE).then(c => c.addAll(FILE.map(f => new Request(f, { cache: "reload" }))))); self.skipWaiting(); });
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== VERSIONE && !x.startsWith("romolo-")).map(x => caches.delete(x)))).then(() => self.clients.claim()));
});
// Prima la rete (così vedi subito gli aggiornamenti), poi la copia salvata se sei offline.
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request, { cache: "no-cache" }).then(r => { const c = r.clone(); caches.open(VERSIONE).then(x => x.put(e.request, c)); return r; })
    .catch(() => caches.match(e.request).then(r => r || caches.match("index.html"))));
});
// Tocco su una notifica mostrata dall'app (PC): apre o porta davanti l'assistente
self.addEventListener("notificationclick", e => {
  e.notification.close(); const url = (e.notification.data && e.notification.data.url) || "./";
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(l => { const c = l[0]; if (c) { c.focus(); return c.navigate ? c.navigate(url).catch(() => {}) : null } return self.clients.openWindow(url) }));
});
