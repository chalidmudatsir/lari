/** Misi harian dan prestasi. Kemajuannya dibaca dari catatan di Storage. */
const DAILY = [
  { id: 'd-races', text: 'Selesaikan 3 balapan', metric: 'races', goal: 3, coins: 80 },
  { id: 'd-podium', text: 'Finis tiga besar 2 kali', metric: 'podium', goal: 2, coins: 100 },
  { id: 'd-boxes', text: 'Ambil 12 kotak bintang', metric: 'boxes', goal: 12, coins: 70 },
  { id: 'd-win', text: 'Menangkan 1 balapan', metric: 'wins', goal: 1, coins: 110 },
  { id: 'd-clean', text: 'Finis sekali tanpa jatuh', metric: 'clean', goal: 1, coins: 90 },
  { id: 'd-more', text: 'Ambil 25 kotak bintang', metric: 'boxes', goal: 25, coins: 120 },
];
const FEATS = [
  { id: 'f-first', text: 'Selesaikan balapan pertama', value: (d) => d.stats.races, goal: 1, coins: 50, gems: 5 },
  { id: 'f-win', text: 'Raih kemenangan pertama', value: (d) => d.stats.wins, goal: 1, coins: 100, gems: 5 },
  { id: 'f-maps', text: 'Punya rekor di keempat arena', value: (d) => Object.keys(d.best).length, goal: 4, coins: 200, gems: 5 },
  { id: 'f-races', text: 'Selesaikan 25 balapan', value: (d) => d.stats.races, goal: 25, coins: 250, gems: 5 },
  { id: 'f-clean', text: 'Finis tanpa jatuh 10 kali', value: (d) => d.stats.clean, goal: 10, coins: 250, gems: 5 },
  { id: 'f-wins', text: 'Menangkan 10 balapan', value: (d) => d.stats.wins, goal: 10, coins: 300, gems: 5 },
  { id: 'f-closet', text: 'Miliki 6 barang', value: (d) => d.owned.length, goal: 6, coins: 200, gems: 5 },
  { id: 'f-level', text: 'Capai level 10', value: (d) => levelOf(d.xp).level, goal: 10, coins: 400, gems: 5 },
];

export const today = (now = new Date()) => `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

/** Angka tetap dari sebuah teks, untuk pilihan yang sama bagi semua pemain pada hari yang sama. */
export const hash = (text) => [...text].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 2147483647, 7);

/** Level berikutnya butuh 100 XP, lalu bertambah 40 tiap level. */
export function levelOf(xp) {
  let level = 1, need = 100, left = xp;
  while (left >= need) { left -= need; level++; need += 40; }
  return { level, xp: left, need };
}

/** Tiga misi pilihan hari ini; tanggal yang sama selalu memberi misi yang sama. */
function pick(day) {
  let seed = hash(day);
  const pool = [...DAILY], list = [];
  while (list.length < 3) {
    seed = (seed * 16807) % 2147483647;
    const quest = pool.splice(seed % pool.length, 1)[0];
    if (!list.some((q) => q.metric === quest.metric)) list.push(quest);
  }
  return list;
}

const state = (quest, have, claimed) => ({ ...quest, have: Math.min(have, quest.goal), done: have >= quest.goal, claimed: claimed.includes(quest.id) });

export function questsOf(data) {
  const { day, count, claimed } = data.daily;
  return {
    daily: pick(day).map((q) => state(q, count[q.metric] ?? 0, claimed)),
    feats: FEATS.map((q) => state(q, q.value(data), data.feats)),
  };
}
