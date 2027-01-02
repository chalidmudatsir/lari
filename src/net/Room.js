const LANES = [3, 4, 2, 5, 1, 6, 0, 7], LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const newCode = () => Array.from({ length: 4 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join('');

/**
 * Satu ruang balapan online. Tiap HP menghitung pelarinya sendiri lalu mengirim posisinya
 * 10 kali per detik; tuan room mengatur arena, bot, dan waktu mulai. Kalau tuan room pergi,
 * pemain di jalur paling awal menggantikannya.
 */
export class Room {
  constructor(online, events) { Object.assign(this, { online, events, code: null, meta: null, players: new Map(), lane: null, stops: [], leaving: false }); }

  get me() { return this.online.user.uid; }
  get host() { return this.meta?.host === this.me; }
  get bots() { try { return JSON.parse(this.meta?.bots || '[]'); } catch { return []; } }
  #at(path) { return this.online.at(`rooms/${this.code}/${path}`); }

  async create({ map, skill, open, look }) {
    const { f } = this.online;
    for (let i = 0; i < 8; i++) {
      this.code = newCode();
      if ((await f.get(this.#at('players'))).exists()) continue;
      await f.set(this.#at('meta'), { host: this.me, map, skill, open, state: 'lobby', round: 0, bots: '[]' });
      await Promise.all(['run', 'done'].map((n) => this.#clear(n)));
      await this.#sit(look);
      return this.code;
    }
    throw new Error('penuh');
  }

  async join(code, look) {
    const { f } = this.online;
    this.code = code;
    const [meta, players] = await Promise.all([f.get(this.#at('meta')), f.get(this.#at('players'))]);
    if (!meta.exists() || !players.exists()) throw new Error('tidak ada');
    await this.#sit(look);
  }

  async #sit(look) {
    const { f } = this.online;
    this.lane = null;
    const bots = (JSON.parse((await f.get(this.#at('meta/bots'))).val() || '[]')).map((b) => b.lane);
    // Jalur kosong dulu, baru jalur yang ditempati bot
    for (const lane of [...LANES.filter((l) => !bots.includes(l)), ...LANES.filter((l) => bots.includes(l))]) {
      const taken = (await f.get(this.#at(`seats/${lane}`))).val();
      if (taken && taken !== this.me && (await f.get(this.#at(`players/${taken}`))).exists()) continue;
      try { await f.set(this.#at(`seats/${lane}`), this.me); this.lane = lane; break; } catch { /* keduluan pemain lain */ }
    }
    if (this.lane === null) throw new Error('penuh');
    for (const path of [`seats/${this.lane}`, `players/${this.me}`, `run/${this.me}`]) await f.onDisconnect(this.#at(path)).remove();
    this.last = { ...look, l: this.lane, r: false, e: '' };
    await f.set(this.#at(`players/${this.me}`), this.last);
    this.#listen();
  }

  #listen() {
    const { f } = this.online, on = (path, run) => this.stops.push(f.onValue(this.#at(path), run));
    on('players', (s) => {
      const list = [];
      s.forEach((c) => { list.push([c.key, c.val()]); });
      this.players = new Map(list.sort((a, b) => a[1].l - b[1].l));
      if (this.ready && !this.players.has(this.me) && !this.leaving) {
        if (this.meta?.kick === this.me) { this.#close(); this.events.kicked(); } else this.#restore(); // sambungan sempat putus
        return;
      }
      this.ready ||= this.players.has(this.me);
      this.#inherit();
      this.#list();
      this.events.changed();
    });
    on('meta', (s) => {
      const before = this.meta; this.meta = s.val();
      if (!this.meta) return;
      if (this.meta.state === 'race' && before?.round !== this.meta.round && this.meta.grid?.split(',').includes(this.me) && this.online.now - this.meta.at < 20000) this.events.race(this.meta);
      this.#inherit();
      this.#list();
      this.events.changed();
    });
    for (const [path, name] of [['run', 'moved'], ['done', 'finished']]) {
      const send = (c) => this.events[name](c.key, c.val());
      this.stops.push(f.onChildAdded(this.#at(path), send), f.onChildChanged(this.#at(path), send));
    }
  }

  /** Duduk lagi setelah sambungan putus sebentar. */
  async #restore() {
    const { f } = this.online;
    try {
      if (!(await f.get(this.#at('meta'))).exists()) throw new Error('room dibubarkan');
      for (const path of [`seats/${this.lane}`, `players/${this.me}`, `run/${this.me}`]) await f.onDisconnect(this.#at(path)).remove();
      await f.set(this.#at(`seats/${this.lane}`), this.me);
      await f.set(this.#at(`players/${this.me}`), this.last);
    } catch (error) { console.warn(error); this.#close(); this.events.kicked(); }
  }

  /** Tuan room hilang: pemain di jalur paling awal mengambil alih. */
  #inherit() {
    if (!this.ready || !this.meta || this.players.has(this.meta.host) || [...this.players.keys()][0] !== this.me) return;
    this.#meta({ host: this.me });
  }
  #meta(change) { return this.online.f.set(this.#at('meta'), { ...this.meta, ...change }).catch((e) => console.warn(e)); }

  /** Umumkan di daftar room terbuka. */
  #list() {
    if (!this.host || !this.ready) return;
    const { f } = this.online, at = this.online.at(`open/${this.code}`), show = this.meta.open && this.meta.state === 'lobby', key = show ? `${this.players.size}|${this.meta.map}` : '';
    if (key === this.listed) return;
    this.listed = key;
    if (show) { f.onDisconnect(at).remove(); f.set(at, { n: this.players.get(this.me).n, m: this.meta.map, c: this.players.size, t: f.serverTimestamp() }).catch(() => {}); } else f.remove(at).catch(() => {});
  }
  #clear(name) { return this.online.f.get(this.#at(name)).then((s) => { const all = {}; s.forEach((c) => { all[c.key] = null; }); return Object.keys(all).length ? this.online.f.update(this.#at(name), all) : null; }).catch(() => {}); }

  // ---- perintah tuan room ----
  setMap(map) { return this.#meta({ map }); }
  setBots(bots) { return this.#meta({ bots: JSON.stringify(bots) }); }
  async kick(id) { const p = this.players.get(id), { f } = this.online; if (!p) return; await this.#meta({ kick: id }); f.remove(this.#at(`players/${id}`)); f.remove(this.#at(`seats/${p.l}`)); }
  async start() {
    await Promise.all(['run', 'done'].map((n) => this.#clear(n)));
    await this.#meta({ state: 'race', at: this.online.now + 8000, round: (this.meta.round ?? 0) + 1, grid: [...this.players.keys()].join(',') });
  }
  reopen() { if (this.host && this.meta.state === 'race') this.#meta({ state: 'lobby' }); }

  // ---- perintah tiap pemain ----
  #mine(change) { Object.assign(this.last, change); return this.online.f.update(this.#at(`players/${this.me}`), change).catch((e) => console.warn(e)); }
  dress(look) { return this.#mine(look); }
  setReady(r) { return this.#mine({ r }); }
  emote(state) { return this.#mine({ e: `${state}:${Date.now() % 1e6}` }); }
  publish(moves) { this.online.f.update(this.#at('run'), moves).catch(() => {}); }
  finish(id, seconds) { this.online.f.set(this.#at(`done/${id}`), Math.round(seconds * 1000)).catch((e) => console.warn(e)); }

  #close() { for (const stop of this.stops) stop(); this.stops = []; this.ready = false; this.listed = undefined; }
  async leave() {
    if (!this.code || this.leaving) return;
    this.leaving = true;
    const { f } = this.online, alone = this.players.size <= 1, host = this.host;
    this.#close();
    try {
      if (host) await f.remove(this.online.at(`open/${this.code}`));
      if (alone && host) { await Promise.all(['run', 'done'].map((n) => this.#clear(n))); await f.remove(this.#at('meta')); }
      for (const path of [`run/${this.me}`, `seats/${this.lane}`, `players/${this.me}`]) { await f.onDisconnect(this.#at(path)).cancel(); await f.remove(this.#at(path)); }
    } catch (error) { console.warn(error); }
  }
}
