/** Pemasangan sebagai aplikasi (PWA): tombol pasang, service worker, dan tombol Kembali Android. */
const packed = Boolean(globalThis.RUNIVERSE_URLS); // edisi di dalam Claude tidak bisa dipasang
const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const installed = () => ['fullscreen', 'standalone'].some((m) => matchMedia(`(display-mode: ${m})`).matches && !document.fullscreenElement) || navigator.standalone === true;

const HOW = ios
  ? 'Di Safari, ketuk tombol Bagikan, lalu pilih Tambahkan ke Layar Utama.'
  : /Android/.test(navigator.userAgent)
    ? 'Buka menu titik tiga di Chrome, lalu pilih Tambahkan ke layar utama atau Instal aplikasi. Kalau tidak ada, buka situs ini langsung di Chrome, bukan dari dalam aplikasi lain.'
    : 'Ketuk ikon pasang di ujung kanan kolom alamat Chrome atau Edge.';

/** `show(ada)` menampilkan atau menyembunyikan tombol; `tell(teks)` memberi petunjuk kalau peramban tidak punya kotak pasang. */
export function pwa({ show, tell }) {
  const refresh = () => show(!packed && !installed());
  let store = () => {};
  addEventListener('appinstalled', () => { globalThis.installPrompt = null; show(false); store(); });
  refresh();
  if (!packed && 'serviceWorker' in navigator && !import.meta.env?.DEV) {
    navigator.serviceWorker.register(new URL('sw.js', document.baseURI)).then(() => navigator.serviceWorker.ready).then((r) => {
      const save = () => r.active?.postMessage({ save: [...new Set(performance.getEntriesByType('resource').map((e) => e.name))] });
      // Aplikasi yang terpasang menyimpan semua arena dan karakter, supaya tetap bisa dimainkan tanpa internet
      store = () => fetch(new URL('assets.json', document.baseURI)).then((f) => (f.ok ? f.json() : [])).then((list) => r.active?.postMessage({ save: list.map((path) => new URL(path, document.baseURI).href) })).catch((e) => console.warn(e));
      setTimeout(() => { save(); if (installed()) store(); }, 4000);
    }).catch((e) => console.warn(e));
  }
  return async () => {
    const ask = globalThis.installPrompt;
    if (!ask) { tell(HOW); return; }
    globalThis.installPrompt = null; // satu permintaan hanya bisa dipakai sekali
    ask.prompt();
    const { outcome } = await ask.userChoice;
    if (outcome === 'accepted') show(false); else tell(HOW);
  };
}

/** Di aplikasi terpasang, tombol Kembali Android mundur satu layar di gim. `step` mengembalikan false kalau sudah di layar paling depan. */
export function backButton(step) {
  if (!installed() || ios) return;
  let armed = false;
  const arm = () => { if (!armed) { armed = true; history.pushState({ game: true }, ''); } };
  addEventListener('pointerdown', arm);
  addEventListener('popstate', () => { armed = false; if (step() === false) history.back(); });
}
