import { levelOf, questsOf, today } from '../progress/Quests.js';
import { CALENDAR, EVENT, EXCHANGE, MAILS, POINTS, START_POINTS, season, week } from '../progress/Live.js';
import { ITEMS, itemById } from '../character/Wardrobe.js';
import { HEROES } from '../character/roster.js';

const STARTER = ITEMS.filter((i) => i.starter).map((i) => i.id);

const KEY = 'runiverse:v1';
const number = (v, fallback = 0) => (Number.isFinite(v) && v >= 0 ? v : fallback);
const fresh = () => ({
  coins: 300, gems: 20, xp: 0, owned: [...STARTER], worn: { head: STARTER[0] }, best: {}, times: {}, feats: [], since: today(),
  ranked: { season: season(), points: START_POINTS, races: 0 }, event: { week: week(), count: 0, claimed: [] }, calendar: { day: 0, last: '' }, mail: [], friends: [],
  daily: { day: today(), count: {}, claimed: [] },
  stats: { races: 0, wins: 0, podium: 0, clean: 0, falls: 0, boxes: 0, solo: 0, seconds: 0, earned: 0 },
  settings: { quality: 'auto', muted: false, sensitivity: 1, name: 'Pelari', hero: 'fumi', map: 'royal-castle', skill: 'biasa', rivals: 7 },
});

const pack = (value) => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(value))));
const unpack = (code) => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(code.replace(/\s/g, '')), (c) => c.charCodeAt(0))));

/** Periksa kartu teman dari luar: hanya nama, pelari, level, poin, dan waktu yang wajar yang diterima. */
function card(c) {
  if (!c || typeof c.name !== 'string' || !c.name.trim() || !HEROES.some((h) => h.id === c.hero)) return null;
  const best = {};
  for (const [map, time] of Object.entries(c.best ?? {}).slice(0, 12)) if (number(time) > 20) best[map] = time;
  return { name: c.name.trim().slice(0, 12), hero: c.hero, level: Math.min(999, Math.floor(number(c.level, 1))), points: Math.floor(number(c.points, START_POINTS)), best };
}

/** Gabungkan simpanan lama atau kode pulihan dengan bentuk data terbaru; nilai yang tidak wajar dibuang. */
function read(saved) {
  const d = fresh();
  if (!saved || typeof saved !== 'object') return d;
  d.coins = number(saved.coins, d.coins); d.xp = number(saved.xp);
  d.gems = number(saved.gems, d.gems);
  d.owned = [...new Set([...STARTER, ...(saved.owned ?? [])])].filter(itemById);
  d.worn = {};
  for (const [slot, id] of Object.entries(saved.worn ?? {})) if (d.owned.includes(id) && itemById(id).slot === slot) d.worn[slot] = id;
  for (const [map, time] of Object.entries(saved.best ?? {})) if (number(time)) d.best[map] = time;
  for (const map of Object.keys(d.best)) d.times[map] = (saved.times?.[map] ?? [d.best[map]]).filter((t) => number(t)).slice(0, 5);
  d.feats = (saved.feats ?? []).filter((id) => typeof id === 'string');
  if (typeof saved.since === 'string') d.since = saved.since.slice(0, 10);
  if (saved.daily?.day === d.daily.day) d.daily = { day: d.daily.day, count: { ...saved.daily.count }, claimed: [...(saved.daily.claimed ?? [])] };
  if (saved.ranked?.season === d.ranked.season) d.ranked = { season: d.ranked.season, points: number(saved.ranked.points, START_POINTS), races: number(saved.ranked.races) };
  if (saved.event?.week === d.event.week) d.event = { week: d.event.week, count: number(saved.event.count), claimed: [...(saved.event.claimed ?? [])] };
  if (saved.calendar) d.calendar = { day: number(saved.calendar.day) % CALENDAR.length, last: String(saved.calendar.last ?? '') };
  d.mail = (saved.mail ?? []).filter((id) => MAILS.some((m) => m.id === id));
  d.friends = (saved.friends ?? []).map(card).filter(Boolean).slice(0, 30);
  for (const k of Object.keys(d.stats)) d.stats[k] = number(saved.stats?.[k]);
  for (const k of Object.keys(d.settings)) if (typeof saved.settings?.[k] === typeof d.settings[k]) d.settings[k] = saved.settings[k];
  d.settings.name = d.settings.name.slice(0, 12);
  d.settings.rivals = Math.min(7, Math.round(number(d.settings.rivals, 7)));
  return d;
}

/**
 * Penyimpanan pemain di peramban ini. Kelas ini satu-satunya pintu data, sehingga
 * mode online nanti bisa menggantinya dengan server tanpa mengubah modul lain.
 */
export class Storage {
  constructor() {
    this.data = fresh();
    try { this.data = read(JSON.parse(localStorage.getItem(KEY) || 'null')); } catch { /* penyimpanan diblokir: main tetap bisa, hanya tidak tersimpan */ }
  }

  get settings() { return this.data.settings; }
  get coins() { return this.data.coins; }
  get wardrobe() { const { coins, owned, worn } = this.data; return { coins, owned, worn }; }
  get level() { return levelOf(this.data.xp); }
  best(mapId) { return this.data.best[mapId] ?? null; }
  times(mapId) { return this.data.times[mapId] ?? []; }

  setSetting(name, value) { this.data.settings[name] = value; this.#save(); }

  get gems() { return this.data.gems; }
  buy({ id, price, gems, event }) {
    const d = this.data, purse = gems ? 'gems' : 'coins', cost = gems ?? price;
    if (event || d.owned.includes(id) || d[purse] < cost) return false;
    d[purse] -= cost; d.owned.push(id);
    this.#save();
    return true;
  }

  /** Terima hadiah berisi koin, permata, atau barang. */
  #give({ coins = 0, gems = 0, item }) { this.#earn(coins); this.data.gems += gems; if (item && !this.data.owned.includes(item)) this.data.owned.push(item); this.#save(); }

  get ranked() { this.#newDay(); return this.data.ranked; }
  /** Ubah poin musim; keluar di tengah balapan dihitung posisi terakhir. */
  rank(place) { const r = this.ranked, before = r.points; r.points = Math.max(0, r.points + POINTS[place - 1]); r.races++; this.#save(); return r.points - before; }

  get event() { this.#newDay(); const { count, claimed } = this.data.event; return { count, prizes: EVENT.prizes.map((p) => ({ ...p, have: Math.min(count, p.goal), done: count >= p.goal, claimed: claimed.includes(p.id) })) }; }
  claimEvent(id) { const p = this.event.prizes.find((x) => x.id === id); if (!p?.done || p.claimed) return null; this.data.event.claimed.push(id); this.#give(p); return p; }

  get calendar() { const { day, last } = this.data.calendar; return { day, ready: last !== today() }; }
  claimCalendar() { const { day, ready } = this.calendar; if (!ready) return null; this.data.calendar = { day: (day + 1) % CALENDAR.length, last: today() }; this.#give(CALENDAR[day]); return CALENDAR[day]; }

  get mails() { return MAILS.map((m) => ({ ...m, read: this.data.mail.includes(m.id) })); }
  openMail(id) { const m = this.mails.find((x) => x.id === id); if (!m || m.read) return null; this.data.mail.push(id); this.#give(m); return m; }

  exchange() { if (this.data.gems < EXCHANGE.gems) return false; this.data.gems -= EXCHANGE.gems; this.#give({ coins: EXCHANGE.coins }); return true; }

  get friends() { return this.data.friends; }
  get myCard() { const { best, settings } = this.data; return pack(card({ name: settings.name, hero: settings.hero, level: this.level.level, points: this.ranked.points, best })); }
  /** Tambah atau perbarui teman dari kode kartunya. */
  addFriend(code) {
    let friend = null;
    try { friend = card(unpack(code)); } catch { /* kode rusak */ }
    if (!friend) return null;
    const list = this.data.friends, i = list.findIndex((f) => f.name === friend.name);
    if (i >= 0) list[i] = friend; else list.push(friend);
    this.#save();
    return friend;
  }
  removeFriend(name) { this.data.friends = this.data.friends.filter((f) => f.name !== name); this.#save(); }

  /** Pakai, atau lepas bila sedang dipakai. Mengembalikan true bila sekarang dipakai. */
  wear({ id, slot }) {
    const d = this.data;
    if (!d.owned.includes(id)) return false;
    const on = d.worn[slot] !== id;
    if (on) d.worn[slot] = id; else delete d.worn[slot];
    this.#save();
    return on;
  }

  get quests() { this.#newDay(); return questsOf(this.data); }
  get claimable() { const { daily, feats } = this.quests; return [...daily, ...feats].filter((q) => q.done && !q.claimed).length; }

  claim(id) {
    const { daily, feats } = this.quests, quest = [...daily, ...feats].find((q) => q.id === id);
    if (!quest || !quest.done || quest.claimed) return 0;
    (daily.includes(quest) ? this.data.daily.claimed : this.data.feats).push(id);
    this.#give(quest);
    return quest.coins;
  }

  /** Catat satu balapan. Mengembalikan hadiah, XP, kenaikan level, dan apakah rekor baru. */
  finishRace({ map, place, runners, time, falls, boxes, double = false, ranked = false }) {
    this.#newDay();
    const d = this.data, done = time !== null, solo = runners === 1, before = this.level.level;
    const count = (metric, n = 1) => { d.stats[metric] += n; d.daily.count[metric] = (d.daily.count[metric] ?? 0) + n; };
    count('boxes', boxes);
    d.event.count += boxes;
    d.stats.falls += falls;
    if (done) {
      d.stats.seconds += time;
      if (falls === 0) count('clean');
      if (solo) d.stats.solo++;
      else { count('races'); if (place === 1) count('wins'); if (place <= 3 && runners > 3) count('podium'); }
    }
    const coins = (double ? 2 : 1) * ((!done ? 15 : solo ? 20 : Math.max(20, [120, 90, 70, 55, 45, 35, 25, 20][place - 1] - (8 - runners) * 8)) + boxes * 3);
    const xp = !done ? 10 : solo ? 20 : 30 + (runners - place) * 8;
    d.xp += xp;
    const level = this.level.level, bonus = (level - before) * 50;
    const gems = (level - before) * 5;
    this.#earn(coins + bonus); d.gems += gems;
    const points = ranked ? this.rank(done ? place : runners) : null;
    let record = false;
    if (done) {
      record = this.best(map) === null || time < this.best(map);
      if (record) d.best[map] = time;
      d.times[map] = [...this.times(map), time].sort((a, b) => a - b).slice(0, 5);
    }
    this.#save();
    return { coins, xp, level: level > before ? level : null, bonus, gems, points, record };
  }

  /** Kode simpanan: seluruh data pemain sebagai teks, untuk pindah perangkat. */
  exportCode() { return pack(this.data); }

  importCode(code) {
    try {
      const saved = unpack(code);
      if (!saved?.settings || !saved.stats) return false;
      this.#replace(read(saved));
      return true;
    } catch { return false; }
  }

  wipe() { this.#replace(fresh()); }

  /** Objek settings dipakai bersama modul lain, jadi isinya yang diganti, bukan objeknya. */
  #replace(data) { const { settings } = this.data; Object.assign(settings, data.settings); this.data = { ...data, settings }; this.#save(); }
  #earn(amount) { this.data.coins += amount; this.data.stats.earned += amount; }
  #newDay() { const day = today(); if (this.data.daily.day !== day) this.data.daily = { day, count: {}, claimed: [] };
    if (this.data.event.week !== week()) this.data.event = { week: week(), count: 0, claimed: [] };
    if (this.data.ranked.season !== season()) this.data.ranked = { season: season(), points: START_POINTS, races: 0 };
  }
  #save() { try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch { /* abaikan */ } }
}
