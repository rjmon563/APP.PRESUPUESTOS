// Web pública (raíz). Sustituye al service worker de la aplicación, que hasta la versión 38 vivía aquí.
// Guarda solo la web, para que un icono antiguo abra también sin cobertura. La aplicación tiene el suyo en app/.
const CACHE = "presupro-web-v39", ESPERA = 3500;
const BASE = new URL("./", self.location).pathname;
const PROPIAS = [BASE, BASE + "index.html", BASE + "icon-192.png"];

self.addEventListener("install", e => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c => Promise.all([BASE, BASE + "icon-192.png"].map(u => fetch(u, { cache: "no-cache" }).then(r => r.ok && c.put(u, r)).catch(() => {})))));
});
// Fuera las copias de la aplicación vieja («presupro-v…») y de webs anteriores. Las de app/ («presupro-app-…») no se tocan
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => /^presupro-(v|web-)/.test(k) && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
async function webPrimeroRed(e, ruta) {
  const cache = await caches.open(CACHE), clave = ruta === BASE + "index.html" ? BASE : ruta, copia = await cache.match(clave);
  const red = fetch(e.request, { cache: "no-cache" }).then(r => { if (r.ok) cache.put(clave, r.clone()); return r; });
  e.waitUntil(red.catch(() => {}));
  if (!copia) return red;
  return Promise.race([red.catch(() => copia), new Promise(ok => setTimeout(() => ok(copia), ESPERA))]);
}
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  const u = new URL(e.request.url);
  if (u.origin !== location.origin || !PROPIAS.includes(u.pathname)) return; // app/ y lo demás, sin intervenir
  e.respondWith(webPrimeroRed(e, u.pathname));
});
