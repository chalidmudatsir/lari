import { ADMIN_EMAILS, FIREBASE } from '../backend/firebase-config.js';
import { season } from '../progress/Live.js';

const SDK = 'https://www.gstatic.com/firebasejs/10.14.1/firebase-';
const ERRORS = {
  'auth/popup-blocked': 'Jendela login diblokir peramban. Izinkan pop-up lalu coba lagi.',
  'auth/popup-closed-by-user': 'Login belum selesai. Coba lagi.',
  'auth/cancelled-popup-request': '',
  'auth/unauthorized-domain': 'Alamat situs ini belum diizinkan di Firebase.',
  'auth/operation-not-allowed': 'Login Google belum diaktifkan di Firebase.',
  'auth/network-request-failed': 'Tidak ada koneksi internet. Coba lagi.',
};

/** Pintu ke Firebase: login Google, simpanan akun, dan papan peringkat pemain. Ruang balapan ada di Room.js. */
export class Online {
  constructor() {
    // Edisi kemasan (di dalam Claude) tidak boleh menghubungi server luar
    this.packed = Boolean(globalThis.RUNIVERSE_URLS);
    this.configured = Boolean(FIREBASE.apiKey && FIREBASE.databaseURL) && !this.packed;
    this.user = null; this.ready = false; this.failed = false; this.offset = 0; this.board = [];
  }

  /** Jam server dalam milidetik, supaya semua pemain memakai waktu yang sama. */
  get now() { return Date.now() + this.offset; }
  get admin() { return Boolean(this.user?.emailVerified) && ADMIN_EMAILS.includes(this.user.email?.toLowerCase()); }

  async start(onUser) {
    if (!this.configured) return;
    try {
      const [app, auth, db] = await Promise.all(['app', 'auth', 'database'].map((name) => import(/* @vite-ignore */ `${SDK}${name}.js`)));
      const main = app.initializeApp(FIREBASE);
      this.a = auth; this.auth = auth.getAuth(main); this.auth.languageCode = 'id';
      this.f = db; this.db = db.getDatabase(main);
      db.onValue(this.at('.info/serverTimeOffset'), (s) => { this.offset = s.val() ?? 0; });
      auth.onAuthStateChanged(this.auth, (user) => { this.user = user; this.ready = true; onUser(user); });
    } catch (error) { console.warn(error); this.failed = true; onUser(null); }
  }

  at(path) { return this.f.ref(this.db, path); }

  /** Dipanggil langsung dari ketukan tombol, karena peramban memblokir jendela yang dibuka belakangan. */
  async signIn() {
    try { await this.a.signInWithPopup(this.auth, new this.a.GoogleAuthProvider()); return ''; }
    catch (error) { return ERRORS[error.code] ?? 'Login gagal. Kalau gim dibuka dari dalam aplikasi lain, buka tautannya di Safari atau Chrome.'; }
  }
  async signOut() { await this.flush(); await this.a.signOut(this.auth); }

  // ---- simpanan akun ----
  async load() { const s = await this.f.get(this.at(`users/${this.user.uid}`)); return s.exists() ? JSON.parse(s.val().j) : null; }
  /** Simpan ke akun, digabung tiap beberapa detik supaya hemat kuota. */
  save(data) { if (!this.user) return; this.pending = data; this.timer ??= setTimeout(() => this.flush(), 3000); }
  async flush() {
    clearTimeout(this.timer); this.timer = null;
    const data = this.pending; this.pending = null;
    if (!data || !this.user) return;
    try { await this.f.set(this.at(`users/${this.user.uid}`), { j: JSON.stringify(data), at: this.f.serverTimestamp() }); } catch (error) { console.warn('Simpanan akun tertunda', error); this.pending ??= data; }
  }

  // ---- papan peringkat ----
  async readBoard() {
    if (!this.user || this.now - (this.boardAt ?? 0) < 30000) return false;
    this.boardAt = this.now;
    const s = await this.f.get(this.f.query(this.at(`rank/${season()}`), this.f.orderByChild('p'), this.f.limitToLast(50))), list = [];
    s.forEach((c) => { const v = c.val(); list.push({ id: c.key, name: v.n, hero: v.h, points: v.p }); });
    this.board = list.filter((r) => r.id !== this.user.uid);
    return true;
  }
  async postRank({ name, hero, points }) {
    if (!this.user) return;
    const at = this.at(`rank/${season()}/${this.user.uid}`), old = (await this.f.get(at)).val();
    try { await this.f.set(at, { n: name, h: hero, p: Math.min(points, old ? Math.max(1100, old.p + 30) : 1100), t: this.f.serverTimestamp() }); } catch { /* terlalu cepat setelah kiriman terakhir; kiriman berikutnya menyusul */ }
  }
  async forget() { if (this.user) await this.f.remove(this.at(`rank/${season()}/${this.user.uid}`)).catch(() => {}); }

  /** Room terbuka yang masih punya tempat. */
  async openRooms() {
    const s = await this.f.get(this.at('open')), list = [];
    s.forEach((c) => { const v = c.val(); if (v.c < 8 && this.now - v.t < 2 * 3600e3) list.push({ code: c.key, name: v.n, map: v.m, count: v.c, t: v.t }); });
    return list.sort((a, b) => b.t - a.t).slice(0, 12);
  }
}
