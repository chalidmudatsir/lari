import { ITEMS, NAME_CARD } from '../character/Wardrobe.js';
import { BOTS, HEROES } from '../character/roster.js';
import { MAPS } from '../maps/index.js';

/**
 * Isi gim yang bisa diubah admin dari panel: nama karakter dan arena, harga, label, barang tambahan, dan daftar bot.
 * Di server tersimpan sebagai satu teks JSON di `content`. Yang tidak diubah admin tetap memakai nilai bawaan dari kode,
 * jadi karakter, barang, atau arena yang ditambahkan ke kode nanti otomatis bisa diubah juga.
 */
const CACHE = 'runiverse:content';
export const LABELS = ['Baru', 'Eksklusif', 'Legendaris', 'Laris', 'Terbatas', 'Diskon'];
export const MIN_BOTS = 7, MAX_BOTS = 40, LOCKED_FREE = 'fumi'; // Fumi selalu gratis sebagai karakter cadangan
const copy = (v) => JSON.parse(JSON.stringify(v));
const DEFAULTS = {
  heroes: new Map(HEROES.map((h) => [h.id, { name: h.name, price: h.price }])),
  maps: new Map(MAPS.map((m) => [m.id, { name: m.name }])),
  items: new Map(ITEMS.map((i) => [i.id, { name: i.name, price: i.price, gems: i.gems, event: i.event }])),
  card: { ...NAME_CARD }, bots: copy(BOTS), count: ITEMS.length,
};

const text = (v, max) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const money = (v) => (Number.isFinite(v) ? Math.min(999999, Math.max(0, Math.floor(v))) : 0);
const group = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const change = (v) => { const o = group(v); return { n: text(o.n, 24), label: text(o.label, 12), ...('c' in o || 'g' in o ? { c: money(o.c), g: money(o.g) } : {}), ...(typeof o.off === 'boolean' ? { off: o.off } : {}) }; };
const pale = (hex) => { const n = parseInt(hex.slice(1), 16); return [16, 8, 0].reduce((out, s) => out | (Math.round(((n >> s) & 255) + (255 - ((n >> s) & 255)) * 0.6) << s), 0); };

/** Periksa isi dari server; yang tidak wajar dibuang. */
function read(raw) {
  const d = group(raw), pick = (src, known) => Object.fromEntries(Object.entries(group(src)).filter(([id]) => known(id)).map(([id, v]) => [id, change(v)]));
  const added = (Array.isArray(d.added) ? d.added : []).filter((x) => x && /^x-[a-z0-9]{1,12}$/.test(x.id) && /^#[0-9a-f]{6}$/i.test(x.color) && DEFAULTS.items.has(x.base)).slice(0, 80).map((x) => ({ id: x.id, base: x.base, color: x.color.toLowerCase(), ...change(x) }));
  const bots = Array.isArray(d.bots) ? d.bots.map((b) => ({ name: text(b?.name, 12), ...(HEROES.some((h) => h.id === b?.hero && !h.premium) ? { hero: b.hero } : {}) })).filter((b, i, all) => b.name && all.findIndex((o) => o.name === b.name) === i).slice(0, MAX_BOTS) : [];
  return { heroes: pick(d.heroes, (id) => DEFAULTS.heroes.has(id)), maps: pick(d.maps, (id) => DEFAULTS.maps.has(id)), items: pick(d.items, (id) => DEFAULTS.items.has(id) || id === NAME_CARD.id), added, bots: bots.length >= MIN_BOTS ? bots : copy(DEFAULTS.bots) };
}

export class Content {
  constructor() { this.data = read(null); try { this.use(JSON.parse(localStorage.getItem(CACHE) || 'null')); } catch { /* simpanan rusak: pakai bawaan */ } }

  /** Pasang isi dari server ke daftar karakter, barang, arena, dan bot yang dipakai seluruh gim. */
  use(raw) {
    const d = (this.data = read(raw));
    for (const h of HEROES) { const o = DEFAULTS.heroes.get(h.id), e = d.heroes[h.id] ?? {}; h.name = e.n ? e.n.slice(0, 12) : o.name; h.label = e.label || ''; h.price = 'c' in e && h.id !== LOCKED_FREE ? (e.c || e.g ? { ...(e.c ? { coins: e.c } : {}), ...(e.g ? { gems: e.g } : {}) } : undefined) : o.price; }
    for (const m of MAPS) m.name = d.maps[m.id]?.n || DEFAULTS.maps.get(m.id).name;
    ITEMS.length = DEFAULTS.count;
    for (const i of ITEMS) { const o = DEFAULTS.items.get(i.id), e = d.items[i.id] ?? {}, priced = e.c || e.g; i.name = e.n || o.name; i.label = e.label || ''; i.off = Boolean(e.off); i.price = priced ? e.c || undefined : o.price; i.gems = priced ? e.g || undefined : o.gems; i.event = priced ? undefined : o.event; }
    for (const x of d.added) { const base = ITEMS.find((i) => i.id === x.base); ITEMS.push({ id: x.id, slot: base.slot, base: x.base, tone: x.color, name: x.n || 'Barang baru', label: x.label, off: Boolean(x.off), price: x.c || undefined, gems: x.g || undefined, ...(base.slot === 'trail' ? { colors: [parseInt(x.color.slice(1), 16), pale(x.color)] } : {}) }); }
    const card = d.items[NAME_CARD.id] ?? {}, paid = card.c || card.g;
    Object.assign(NAME_CARD, { name: card.n || DEFAULTS.card.name, label: card.label || '', coins: paid ? card.c : DEFAULTS.card.coins, gems: paid ? card.g : DEFAULTS.card.gems });
    BOTS.splice(0, BOTS.length, ...copy(d.bots));
  }
  save(raw) { this.use(raw); try { localStorage.setItem(CACHE, JSON.stringify(this.data)); } catch { /* abaikan */ } }

  /** Salinan isi dengan satu perubahan; `edit` mengubah salinannya. */
  with(edit) { const next = copy(this.data); edit(next); return next; }
  original(kind, id) { return kind === 'item' && id === NAME_CARD.id ? DEFAULTS.card : DEFAULTS[{ hero: 'heroes', map: 'maps', item: 'items' }[kind]].get(id); }
}
