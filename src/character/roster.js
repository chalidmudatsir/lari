import { ITEMS } from './Wardrobe.js';

const EVEN = { speed: 8, acceleration: 8, jump: 8, stamina: 8, control: 8 };
const stats = (speed, acceleration, jump, stamina, control) => ({ speed, acceleration, jump, stamina, control });

/** Pelari dasar: serba rata, jumlah statistiknya sama dengan pelari premium. Tiga yang pertama gratis untuk semua, sisanya dijual di toko. Bot memakai semuanya. */
const STARTERS = ['ruby', 'haru', 'fumi'], BASIC_PRICE = { coins: 1200, gems: 60 };
const BASIC = [
  { id: 'ruby', name: 'Ruby', about: 'Putri permen', color: '#ff8fc0' },
  { id: 'haru', name: 'Haru', about: 'Pelari jalanan', color: '#45c9bd' },
  { id: 'vita', name: 'Vita', about: 'Gadis bintang', color: '#4fb4ff' },
  { id: 'neko', name: 'Neko', about: 'Si telinga kucing', color: '#ffab4a' },
  { id: 'fumi', name: 'Fumi', about: 'Ketua klub lari', color: '#ff8d5c' },
  { id: 'vivi', name: 'Vivi', about: 'Penjaga kebun', color: '#9fd64a' },
  { id: 'shibu', name: 'Shibu', about: 'Penyihir mawar', color: '#b06cff' },
].map((h) => ({ ...h, stats: EVEN, ...(STARTERS.includes(h.id) ? {} : { price: BASIC_PRICE }) }));

/** Pelari premium, hanya dijual di toko: bayar dengan koin atau permata. */
const PRICE = { coins: 2400, gems: 120 };
export const PREMIUM = [
  { id: 'evan', name: 'Evan', about: 'Petualang bintang', icon: 'star', color: '#4f8dff', stats: stats(8, 8, 8, 8, 8), passive: 'balanced' },
  { id: 'luna', name: 'Luna', about: 'Idola panggung', icon: 'heart', color: '#ff84b8', stats: stats(7, 10, 8, 7, 8), passive: 'quick' },
  { id: 'raven', name: 'Raven', about: 'Api jalanan', icon: 'flame', color: '#ff5140', stats: stats(10, 9, 7, 8, 6), passive: 'sonic' },
  { id: 'mira', name: 'Mira', about: 'Putri malam', icon: 'moon', color: '#a06cf5', stats: stats(7, 7, 10, 8, 8), passive: 'leap' },
  { id: 'kai', name: 'Kai', about: 'Kilat kota', icon: 'bolt', color: '#ffc02e', stats: stats(7, 7, 7, 10, 9), passive: 'endurance' },
  { id: 'elly', name: 'Elly', about: 'Beruang salju', icon: 'snow', color: '#7fd0ff', stats: stats(7, 8, 8, 7, 10), passive: 'smooth' },
].map((h) => ({ ...h, premium: true, price: PRICE }));
const starter = (h) => !h.price;
export const HEROES = [...BASIC.filter(starter), ...BASIC.filter((h) => h.price), ...PREMIUM];
export const BASIC_HEROES = BASIC;
/** Semua karakter yang dijual di toko. */
export const shopHeroes = () => HEROES.filter((h) => h.price);
/** Daftar bot. Admin bisa menambah dan menghapusnya; `hero` kosong berarti karakternya acak. */
export const BOTS = ['Kirana', 'Bagas', 'Sekar', 'Jaka', 'Laras', 'Wira', 'Melati', 'Arjun', 'Dewi', 'Banyu'].map((name) => ({ name }));
const DOTS = ['#ffe14d', '#ff6f9c', '#67c8ff', '#a8e04f', '#ff9a4d', '#c08cff', '#4fe0c0'];

const sometimes = (slot, chance) => { const list = ITEMS.filter((i) => i.slot === slot && !i.off); return Math.random() < chance ? list[Math.floor(Math.random() * list.length)].id : undefined; };

export const heroById = (id) => HEROES.find((h) => h.id === id) ?? HEROES[0];

/** Satu bot baru: nama dan warna yang belum dipakai, pelari yang paling jarang muncul. */
export function pickBot(roster) {
  const shuffled = (list) => [...list].sort(() => Math.random() - 0.5), used = (key, value) => roster.filter((r) => r[key] === value).length;
  const pick = shuffled(BOTS).find((b) => !used('name', b.name)) ?? { name: 'Bot' }, { name } = pick, color = DOTS.find((c) => !used('color', c)) ?? DOTS[0];
  const hero = pick.hero ?? shuffled(BASIC).sort((a, b) => used('hero', a.id) - used('hero', b.id))[0].id;
  return { name, hero, bot: true, color, tint: used('hero', hero) ? '#b9c4ff' : null, worn: { head: sometimes('head', 0.45), back: sometimes('back', 0.45), trail: sometimes('trail', 0.3) } };
}
