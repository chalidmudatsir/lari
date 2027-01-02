/**
 * Membuat RUNIVERSE bisa dipasang dan tetap terbuka tanpa internet (lawan bot).
 * Halaman selalu diambil dari internet dulu, jadi versi baru langsung terpakai. Firebase tidak pernah disimpan di sini.
 */
const CACHE = 'runiverse-v1';
const CORE = ['./', './manifest.webmanifest', './icons/icon-192.png'];
const LIBRARY = /^https:\/\/(www\.gstatic\.com\/firebasejs\/|fonts\.googleapis\.com\/|fonts\.gstatic\.com\/)/; // berkas berversi, tidak berubah
const HASHED = /\/assets\/(.+)-[\w-]{8}(\.\w+)$/; // hasil build Vite
const mine = (url) => url.startsWith(self.registration.scope);

self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE))); });
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const key of await caches.keys()) if (key.startsWith('runiverse-') && key !== CACHE) await caches.delete(key);
  await self.clients.claim();
})()));

async function keep(request, response) {
  if (response.status !== 200 && response.type !== 'opaque') return;
  const cache = await caches.open(CACHE), made = new URL(request.url).pathname.match(HASHED);
  // versi lama dari berkas yang sama tidak diperlukan lagi
  if (made) for (const old of await cache.keys()) { const m = new URL(old.url).pathname.match(HASHED); if (m && m[1] === made[1] && m[2] === made[2] && old.url !== request.url) await cache.delete(old); }
  await cache.put(request, response);
}
const fetchAndKeep = async (request, options) => { const r = await fetch(request, options); await keep(request, r.clone()).catch(() => {}); return r; };
const stored = (request, options) => caches.open(CACHE).then((c) => c.match(request, options));

self.addEventListener('fetch', (e) => {
  const { request } = e, { url } = request;
  if (request.method !== 'GET' || request.headers.has('range') || !(mine(url) || LIBRARY.test(url))) return;
  if (request.mode === 'navigate') { e.respondWith(fetch(request).then(async (r) => { if (r.ok) await keep(new Request(self.registration.scope), r.clone()).catch(() => {}); return r; }).catch(async () => (await stored('./')) ?? Response.error())); return; }
  const path = new URL(url).pathname;
  if (LIBRARY.test(url) || HASHED.test(path)) { e.respondWith(stored(request).then((hit) => hit ?? fetchAndKeep(request))); return; }
  if (path.includes('/assets/') || path.includes('/icons/')) { // model dan gambar: tampil dari simpanan, diperbarui di belakang layar
    const fresh = fetchAndKeep(request);
    e.waitUntil(fresh.catch(() => {}));
    e.respondWith(stored(request).then((hit) => hit ?? fresh)); return;
  }
  e.respondWith(fetchAndKeep(request).catch(async () => (await stored(request)) ?? Response.error()));
});

// Kunjungan pertama memuat berkas sebelum service worker aktif; halaman mengirim daftarnya supaya ikut tersimpan.
self.addEventListener('message', (e) => {
  if (!Array.isArray(e.data?.save)) return;
  e.waitUntil((async () => { const cache = await caches.open(CACHE); for (const url of e.data.save) if ((mine(url) || LIBRARY.test(url)) && !(await cache.match(url))) await fetchAndKeep(new Request(url)).catch(() => {}); })());
});
