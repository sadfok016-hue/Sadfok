const CACHE_NAME = "majlis-games-v57";
const ASSETS = ["./", "./index.html", "./manifest.json", "./lib/peerjs.min.js", "./lib/qrcode.min.js", "./icon-192.png", "./icon-512.png",
  "./avatar1.webp", "./avatar2.webp", "./avatar3.webp", "./avatar4.webp", "./girl_avatar1.webp", "./girl_avatar2.webp", "./majlis-bg.webp", "./jumaa-sheet.webp",
  "./cards/painter.webp", "./cards/ffa.webp", "./cards/mafia.webp", "./cards/barra.webp", "./cards/fruits.webp", "./cards/xo.webp", "./cards/feud.webp", "./cards/chars.webp", "./cards/contexto.webp", "./cards/auction.webp",
  "./redesign.css?v=56", "./redesign.js?v=56",
  "./assets/mafia/table.webp", "./assets/mafia/table-m.webp", "./assets/mafia/room.webp", "./assets/mafia/room-m.webp",
  "./assets/barra/majlis.webp", "./assets/barra/majlis-m.webp",
  "./assets/fruits/market.webp", "./assets/fruits/market-m.webp",
  "./assets/fruits/banana.webp", "./assets/fruits/apple.webp", "./assets/fruits/grape.webp", "./assets/fruits/orange.webp", "./assets/fruits/strawberry.webp", "./assets/fruits/mango.webp",
  "./assets/painter/studio.webp", "./assets/painter/studio-m.webp",
  "./assets/ffa/arena.webp", "./assets/ffa/arena-m.webp"];

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).catch(() => {}));
});
self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const req = event.request;
  if (req.mode === "navigate" || req.url.endsWith(".html") || req.url.includes("sw.js")) {
    event.respondWith(fetch(new Request(req.url, { cache: "no-store" })).then((res) => { const clone = res.clone(); caches.open(CACHE_NAME).then((cache) => cache.put(req, clone)).catch(() => {}); return res; }).catch(() => caches.match("./index.html") || caches.match(req)));
    return;
  }
  event.respondWith(caches.match(req).then((cached) => {
    if (cached) return cached;
    return fetch(req).then((res) => { const clone = res.clone(); caches.open(CACHE_NAME).then((cache) => cache.put(req, clone)).catch(() => {}); return res; }).catch(() => cached);
  }));
});
