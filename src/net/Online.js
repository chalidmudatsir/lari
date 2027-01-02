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

/**
 * Periksa kesiapan database. `config` boleh dibaca siapa saja, jadi jawabannya menunjukkan keadaannya:
 * 200 siap, 401 aturannya belum dipasang, selain itu belum dibuat atau tidak terjangkau.
 */
const probe = async () => {
  try { const { status } = await fetch(`${FIREBASE.databaseURL}/config.json`, { signal: AbortSignal.timeout(8000), cache: 'no-store' }); return status === 200 ? 'live' : status === 401 ? 'locked' : 'missing'; } catch { return 'missing'; }
};

/** Pintu ke Firebase: login Google, simpanan akun, dan papan peringkat pemain. Ruang balapan ada di Room.js. */
export class Online {
  constructor() {
    // Edisi kemasan (di dalam Claude) tidak boleh menghubungi server luar
    this.packed = Boolean(globalThis.RUNIVERSE_URLS);
    this.configured = Boolean(FIREBASE.apiKey) && !this.packed;
    this.state = 'wait'; // wait, missing, locked, live: keadaan database. Login tetap jalan di semua keadaan
    this.role = 'player'; this.staff = {}; this.stale = false; // stale: aturan di Firebase masih versi lama
    this.config = {}; this.gift = {}; this.user = null; this.ready = false; this.failed = false; this.offset = 0; this.board = [];
  }

  /** Jam server dalam milidetik, supaya semua pemain memakai waktu yang sama. */
  get now() { return Date.now() + this.offset; }
  get live() { return this.state === 'live'; }
  /** Pemilik gim menurut Gmail-nya. Ia bisa masuk sebagai admin atau sebagai pemain biasa. */
  get owner() { return Boolean(this.user?.emailVerified) && ADMIN_EMAILS.includes(this.user.email?.toLowerCase()); }
  get admin() { return this.owner && this.role === 'admin'; }
  /** Tanda jabatan: gm untuk admin, mod untuk pemain yang ditunjuk. */
  badge(id) { return id && id === this.user?.uid && this.owner ? (this.admin ? 'gm' : '') : ['gm', 'mod'].includes(this.staff[id]) ? this.staff[id] : ''; }
  /** Ganti mode pemilik. Tanda GM di papan peringkat dan room ikut menyala atau hilang. */
  async setRole(role) {
    this.role = role;
    if (this.owner && this.live && !this.stale) await (role === 'admin' ? this.f.set(this.at(`staff/${this.user.uid}`), 'gm') : this.f.remove(this.at(`staff/${this.user.uid}`))).catch((e) => console.warn(e));
  }
  /** Ban penuh: selama masuk dengan akun ini, gim tidak bisa dimainkan. */
  get banned() { const { b, u, r } = this.gift; return b && (!u || u > this.now) ? { until: u ?? 0, reason: r ?? '' } : null; }

  async start(onUser, { config, gift, content }) {
    if (!this.configured) return;
    try {
      const load = (name) => import(/* @vite-ignore */ `${SDK}${name}.js`), [app, auth, state] = await Promise.all([load('app'), load('auth'), probe()]);
      const main = app.initializeApp(FIREBASE);
      this.a = auth; this.auth = auth.getAuth(main); this.auth.languageCode = 'id';
      const db = state === 'live' ? await load('database') : null;
      if (db) {
        this.f = db; this.db = db.getDatabase(main);
        db.onValue(this.at('.info/serverTimeOffset'), (s) => { this.offset = s.val() ?? 0; });
        db.onValue(this.at('config'), (s) => { this.config = s.val() ?? {}; config(); }, (e) => console.warn(e));
        db.onValue(this.at('content/j'), (s) => { let v = null; try { v = JSON.parse(s.val() ?? 'null'); } catch { /* isi rusak: pakai bawaan */ } content(v); }, () => { this.stale = true; config(); });
      }
      this.state = state; config();
      auth.onAuthStateChanged(this.auth, (user) => {
        this.user = user; this.ready = true; this.unwatch?.(); this.unwatch = null; this.unstaff?.(); this.unstaff = null; this.gift = {}; this.staff = {}; this.role = 'player';
        if (user && db) this.unstaff = db.onValue(this.at('staff'), (s) => { this.staff = s.val() ?? {}; config(); }, () => { this.stale = true; });
        // Hadiah dari admin dipasang setelah simpanan akun selesai dimuat (lihat onUser)
        this.watchGift = () => { if (!db) return; this.watchGift = null; this.unwatch = db.onValue(this.at(`gift/${user.uid}`), (s) => { this.gift = s.val() ?? {}; if (s.exists()) gift(this.gift); }, (e) => console.warn(e)); };
        onUser(user);
      });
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
  async load() {
    if (!this.live) return null;
    const [s, gift] = await Promise.all([this.f.get(this.at(`users/${this.user.uid}`)), this.f.get(this.at(`gift/${this.user.uid}`))]);
    this.gift = gift.val() ?? {};
    return s.exists() ? JSON.parse(s.val().j) : null;
  }
  /** Simpan ke akun, digabung tiap beberapa detik supaya hemat kuota. */
  save(data) { if (!this.user || !this.live) return; this.pending = data; this.timer ??= setTimeout(() => this.flush(), 3000); }
  async flush() {
    clearTimeout(this.timer); this.timer = null;
    const data = this.pending; this.pending = null;
    if (!data || !this.user) return;
    try { await this.f.set(this.at(`users/${this.user.uid}`), { j: JSON.stringify(data), at: this.f.serverTimestamp() }); } catch (error) { console.warn('Simpanan akun tertunda', error); this.pending ??= data; }
  }

  // ---- panel admin; semua izinnya diperiksa lagi oleh database.rules.json ----
  /** Main online tertutup untuk pemain ini: diblokir, atau sedang ditutup admin untuk semua orang. */
  get barred() { return !this.live ? 'Main online belum siap. Coba lagi nanti.' : this.banned ? 'Akunmu diblokir admin.' : this.config.closed && !this.admin ? 'Main online sedang ditutup sementara oleh admin.' : ''; }
  /** Ringkasan pemain untuk daftar di panel admin. Tanpa alamat email. */
  async postMe({ name, hero, level, points, coins, gems }) {
    if (!this.user || !this.live || this.now - (this.meAt ?? 0) < 20000) return;
    this.meAt = this.now; const whole = (v) => Math.min(1e9, Math.floor(v));
    await this.f.set(this.at(`people/${this.user.uid}`), { n: name, h: hero, v: Math.min(99999, level), p: whole(points), c: whole(coins), g: whole(gems), t: this.f.serverTimestamp() }).catch((e) => console.warn(e));
  }
  async readPeople() {
    const [people, gifts] = await Promise.all([this.f.get(this.f.query(this.at('people'), this.f.orderByChild('t'), this.f.limitToLast(200))), this.f.get(this.at('gift'))]), list = [], all = gifts.val() ?? {};
    people.forEach((c) => { const v = c.val(); list.unshift({ id: c.key, name: String(v.n), hero: v.h, level: v.v, points: v.p, coins: v.c, gems: v.g, at: v.t, gift: all[c.key] ?? {} }); });
    return list;
  }
  /** Hadiah ditulis sebagai jumlah total; gim pemain memasang selisihnya sekali saja. */
  async give(id, { coins = 0, gems = 0, hero, ban, edit }) {
    const old = (await this.f.get(this.at(`gift/${id}`))).val() ?? {};
    const next = { c: (old.c ?? 0) + coins, g: (old.g ?? 0) + gems, h: [...new Set([...(old.h ?? '').split(','), hero].filter(Boolean))].join(','), b: old.b ?? false, ...(old.b ? { r: old.r ?? null, u: old.u ?? null } : {}), ...(old.e ? { e: old.e } : {}), t: this.f.serverTimestamp() };
    if (ban !== undefined) Object.assign(next, { b: Boolean(ban), r: ban ? ban.reason || null : null, u: ban && ban.days ? Math.round(this.now + ban.days * 864e5) : null });
    if (edit) next.e = { ...next.e, ...Object.fromEntries(Object.entries(edit).map(([k, v]) => [k, { v, i: this.f.serverTimestamp() }])) };
    await this.f.set(this.at(`gift/${id}`), next);
    return (await this.f.get(this.at(`gift/${id}`))).val() ?? {};
  }
  /** Ubah nama, level, atau poin pemain: lewat hadiah untuk gimnya, dan langsung di daftar serta papan peringkat. */
  async edit(person, change) {
    const gift = await this.give(person.id, { edit: change }), { name = person.name, points } = { name: change.n, points: change.p };
    if (change.n || change.v || change.p !== undefined) await this.f.update(this.at(`people/${person.id}`), { ...(change.n ? { n: change.n } : {}), ...(change.v ? { v: change.v } : {}), ...(change.p !== undefined ? { p: change.p } : {}) });
    const at = this.at(`rank/${season()}/${person.id}`), old = (await this.f.get(at)).val();
    if (points !== undefined || (old && change.n)) await this.f.set(at, { n: name, h: person.hero, p: points ?? old.p, t: this.f.serverTimestamp() });
    this.boardAt = 0;
    return gift;
  }
  async setMod(id, on) { await (on ? this.f.set(this.at(`staff/${id}`), 'mod') : this.f.remove(this.at(`staff/${id}`))); }
  async saveContent(data) { await this.f.set(this.at('content'), { j: JSON.stringify(data), t: this.f.serverTimestamp() }); }
  async setConfig(change) { await this.f.set(this.at('config'), { info: '', double: false, closed: false, ...this.config, ...change, t: this.f.serverTimestamp() }); }
  async dissolve(code) { await this.f.remove(this.at(`rooms/${code}`)); await this.f.remove(this.at(`open/${code}`)); }
  async unrank(id) { await this.f.remove(this.at(`rank/${season()}/${id}`)); this.boardAt = 0; }

  // ---- papan peringkat ----
  async readBoard() {
    if (!this.user || !this.live || this.now - (this.boardAt ?? 0) < 30000) return false;
    this.boardAt = this.now;
    const s = await this.f.get(this.f.query(this.at(`rank/${season()}`), this.f.orderByChild('p'), this.f.limitToLast(100))), list = [];
    s.forEach((c) => { const v = c.val(); list.push({ id: c.key, name: v.n, hero: v.h, points: v.p }); });
    this.board = list.filter((r) => r.id !== this.user.uid); this.boardReady = true;
    return true;
  }
  async postRank({ name, hero, points }) {
    if (!this.user || !this.live) return;
    const at = this.at(`rank/${season()}/${this.user.uid}`), old = (await this.f.get(at)).val();
    try { await this.f.set(at, { n: name, h: hero, p: Math.min(points, old ? Math.max(1100, old.p + 30) : 1100), t: this.f.serverTimestamp() }); } catch { /* terlalu cepat setelah kiriman terakhir; kiriman berikutnya menyusul */ }
  }
  async forget() { if (this.user && this.live) await this.f.remove(this.at(`rank/${season()}/${this.user.uid}`)).catch(() => {}); }

  /** Room terbuka yang masih punya tempat. */
  async openRooms() {
    const s = await this.f.get(this.at('open')), list = [];
    s.forEach((c) => { const v = c.val(); if (v.c < 8 && this.now - v.t < 2 * 3600e3) list.push({ code: c.key, name: v.n, map: v.m, count: v.c, t: v.t }); });
    return list.sort((a, b) => b.t - a.t).slice(0, 12);
  }
}
