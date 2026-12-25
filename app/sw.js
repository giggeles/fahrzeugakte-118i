// Macht die Akte ohne Netz nutzbar: erst Netz, sonst die zuletzt geladene Fassung.
const LAGER = '118i-5';
const DATEIEN = ['./', 'css/akte.css', 'js/app.js', 'js/halle.js', 'js/glb.js', 'js/cockpit.js', 'js/motor.js', 'js/klang.js', 'js/daten.js', 'js/rechnen.js', 'js/csv.js', 'js/seiten.js', 'js/diagramm.js', 'js/mappe.js', 'vendor/three.module.js', 'vendor/three.core.js', 'vendor/archivo.woff2', 'modell/118i.glb', 'modell/boden.png', 'ton/motor.wav', 'ton/motor.json', 'manifest.webmanifest', 'bilder/symbol-192.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(LAGER).then(c => c.addAll(DATEIEN)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('118i-') && x !== LAGER).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const k = r.clone(); caches.open(LAGER).then(c => c.put(e.request, k)); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || Response.error())));
});
