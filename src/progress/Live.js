import { hash, today } from './Quests.js';

/** Hal yang berganti menurut tanggal: musim, event mingguan, arena hari ini, kalender, dan kotak pesan. */
const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
export const season = () => today().slice(0, 7);
export const seasonName = (key = season()) => `${MONTHS[Number(key.slice(5)) - 1]} ${key.slice(0, 4)}`;
export const week = (now = new Date()) => { const d = new Date(now); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return today(d); };
export const featured = (maps) => maps[hash(`arena${today()}`) % maps.length];

/** Poin peringkat menurut posisi finis di antara delapan pelari. */
export const START_POINTS = 1000;
export const POINTS = [30, 22, 14, 6, -4, -10, -16, -22];
const TIERS = [[0, 'Perunggu'], [1100, 'Perak'], [1300, 'Emas'], [1550, 'Platina'], [1850, 'Bintang']];
export const tier = (points) => { const i = TIERS.findLastIndex(([min]) => points >= min); return { name: TIERS[i][1], from: TIERS[i][0], next: TIERS[i + 1]?.[0] ?? null, nextName: TIERS[i + 1]?.[1] }; };

/** Papan musim ini: bot dengan poin yang naik pelan tiap hari, ditambah pemain. */
export function board({ names, heroes, me, others = [] }) {
  const key = season(), day = Number(today().slice(8));
  const bots = names.map((name) => { const h = hash(name + key); return { name, hero: heroes[h % heroes.length].id, points: 960 + (h % 760) + Math.round(day * (1 + (h % 9))), bot: true }; });
  return [...bots, ...others, { ...me, me: true }].sort((a, b) => b.points - a.points).map((r, i) => ({ ...r, place: i + 1 }));
}

export const EVENT = {
  name: 'Festival Bintang', text: 'Kumpulkan kotak bintang di balapan mana pun. Hitungannya mulai lagi setiap Senin.',
  prizes: [{ id: 'e1', goal: 15, coins: 80 }, { id: 'e2', goal: 40, gems: 10 }, { id: 'e3', goal: 80, item: 'starband' }],
};

export const CALENDAR = [{ coins: 40 }, { coins: 50 }, { gems: 5 }, { coins: 80 }, { coins: 100 }, { gems: 10 }, { coins: 150, gems: 15 }];

export const MAILS = [
  { id: 'm-premium', title: 'Enam karakter premium datang!', text: 'Evan, Luna, Raven, Mira, Kai, dan Elly menunggumu di Toko. Semua karakter, gratis maupun premium, kini bisa naik level.', coins: 200, gems: 10 },
  { id: 'm-welcome', title: 'Selamat datang di RUNIVERSE!', text: 'Ini bekal untuk barang pertamamu. Coba kacamata balap yang sudah ada di Tas.', coins: 100, gems: 10 },
  { id: 'm-ranked', title: 'Balap Peringkat dibuka', text: 'Lawan tujuh bot jago, naikkan poin, dan kejar puncak papan musim ini.', coins: 50 },
  { id: 'm-friends', title: 'Tantang temanmu', text: 'Bagikan kode kartu pelarimu di menu Teman, lalu adu waktu terbaik di tiap arena.' },
];
export const EXCHANGE = { gems: 10, coins: 120 };
export const reward = ({ coins, gems, item }, itemName) => [coins && `${coins} koin`, gems && `${gems} permata`, item && itemName(item)].filter(Boolean).join(' + ');
