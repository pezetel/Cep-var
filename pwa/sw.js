// Cep Uyarı servis çalışanı: sayfa ve cep listesi telefonda saklanır,
// çekim olmayan dağ yollarında da açılır. İnternet varsa her açılışta yenisi alınır.
const ONBELLEK = "cep-uyari-v1";
const DOSYALAR = ["./", "./index.html", "./manifest.webmanifest", "./ikon-192.png", "./ikon-512.png", "./apple-touch-icon.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(ONBELLEK).then(c => c.addAll(DOSYALAR)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys()
    .then(adlar => Promise.all(adlar.filter(a => a !== ONBELLEK).map(a => caches.delete(a))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const istek = e.request;
  if (istek.method !== "GET" || new URL(istek.url).origin !== location.origin) return;
  // önce ağ (güncel liste), olmazsa telefondaki kopya
  e.respondWith(
    fetch(istek).then(yanit => {
      if (yanit.ok) { const kopya = yanit.clone(); caches.open(ONBELLEK).then(c => c.put(istek, kopya)); }
      return yanit;
    }).catch(() => caches.match(istek, { ignoreSearch: true })
      .then(k => k || (istek.mode === "navigate" ? caches.match("./index.html") : undefined)))
  );
});
