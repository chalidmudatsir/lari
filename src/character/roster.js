import { ITEMS } from './Wardrobe.js';

/** Pelari yang bisa dipilih. */
export const HEROES = [
  { id: 'ruby', name: 'Ruby', about: 'Putri permen', color: '#ff8fc0' },
  { id: 'haru', name: 'Haru', about: 'Pelari jalanan', color: '#45c9bd' },
  { id: 'vita', name: 'Vita', about: 'Gadis bintang', color: '#4fb4ff' },
  { id: 'neko', name: 'Neko', about: 'Si telinga kucing', color: '#ffab4a' },
  { id: 'fumi', name: 'Fumi', about: 'Ketua klub lari', color: '#ff8d5c' },
  { id: 'vivi', name: 'Vivi', about: 'Penjaga kebun', color: '#9fd64a' },
  { id: 'shibu', name: 'Shibu', about: 'Penyihir mawar', color: '#b06cff' },
];
export const BOT_NAMES = ['Kirana', 'Bagas', 'Sekar', 'Jaka', 'Laras', 'Wira', 'Melati', 'Arjun', 'Dewi', 'Banyu'];
const DOTS = ['#ffe14d', '#ff6f9c', '#67c8ff', '#a8e04f', '#ff9a4d', '#c08cff', '#4fe0c0'];

const sometimes = (slot, chance) => { const list = ITEMS.filter((i) => i.slot === slot); return Math.random() < chance ? list[Math.floor(Math.random() * list.length)].id : undefined; };

export const heroById = (id) => HEROES.find((h) => h.id === id) ?? HEROES[0];

/** Satu bot baru: nama dan warna yang belum dipakai, pelari yang paling jarang muncul. */
export function pickBot(roster) {
  const shuffled = (list) => [...list].sort(() => Math.random() - 0.5), used = (key, value) => roster.filter((r) => r[key] === value).length;
  const name = shuffled(BOT_NAMES).find((n) => !used('name', n)) ?? 'Bot', color = DOTS.find((c) => !used('color', c)) ?? DOTS[0];
  const hero = shuffled(HEROES).sort((a, b) => used('hero', a.id) - used('hero', b.id))[0].id;
  return { name, hero, bot: true, color, tint: used('hero', hero) ? '#b9c4ff' : null, worn: { head: sometimes('head', 0.45), back: sometimes('back', 0.45), trail: sometimes('trail', 0.3) } };
}
