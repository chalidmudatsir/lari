/** Perkembangan karakter: statistik, skill pasif, level 1–50, upgrade, kostum, dan mastery. */
export const ATTRIBUTES = [['speed', 'Speed'], ['acceleration', 'Acceleration'], ['jump', 'Jump'], ['stamina', 'Stamina'], ['control', 'Control']];
export const MAX_LEVEL = 50, PASSIVE_LEVEL = 5, UPGRADE_CAP = 2, UPGRADE_COST = 150, UPGRADE_EVERY = 5;

export const PASSIVES = {
  balanced: { name: 'Balanced Run', text: 'Tidak ada penalti khusus: Dash cepat pulih walau tenaga sempat habis.' },
  quick: { name: 'Quick Start', text: 'Akselerasi awal meningkat selama 3 detik setelah start atau bangkit.' },
  sonic: { name: 'Sonic Dash', text: 'Bonus kecepatan sesaat saat mulai Dash, sekali tiap 7 detik.' },
  leap: { name: 'High Leap', text: 'Lompatan dan lompatan ganda lebih tinggi.' },
  endurance: { name: 'Endurance', text: 'Dash memakai tenaga lebih sedikit.' },
  smooth: { name: 'Smooth Control', text: 'Arah lari di udara lebih stabil dan pendaratan kilat lebih mudah.' },
};

/** Kostum hanya mengganti warna kain. Tidak ada satu pun yang mengubah statistik. */
export const COSTUMES = [
  { name: 'Asli' },
  { name: 'Musim semi', hue: 0.36, rich: 1.05, level: 10 },
  { name: 'Malam', hue: -0.2, rich: 0.9, light: 0.78, price: 600 },
  { name: 'Emas', gold: true, mastery: 3 },
];

export const MASTERY = [
  { name: 'Pemula', at: 0 }, { name: 'Terampil', at: 15, coins: 100 }, { name: 'Ahli', at: 50, coins: 200, gems: 5 }, { name: 'Master', at: 120, coins: 400, gems: 15 }, { name: 'Legenda', at: 250, coins: 800, gems: 30 },
];
export const masteryOf = (points) => { const rank = MASTERY.findLastIndex((m) => points >= m.at); return { rank, points, ...MASTERY[rank], next: MASTERY[rank + 1] ?? null }; };
/** Juara 5, kedua 3, ketiga 2, lainnya 1, ditambah 1 bila tanpa jatuh. */
export const masteryGain = (place, runners, falls) => (runners < 2 ? 1 : [5, 3, 2][place - 1] ?? 1) + (falls ? 0 : 1);

/** Level berikutnya butuh 50 EXP, lalu bertambah 8 tiap level. */
export function rankOf(xp) {
  let level = 1, need = 50, left = xp;
  while (left >= need && level < MAX_LEVEL) { left -= need; level++; need += 8; }
  return level === MAX_LEVEL ? { level, xp: need, need } : { level, xp: left, need };
}
export const freshGrowth = () => ({ xp: 0, up: {}, costume: 0, costumes: [], mastery: 0 });
export const upgradePoints = ({ xp, up }) => Math.floor(rankOf(xp).level / UPGRADE_EVERY) - Object.values(up).reduce((a, b) => a + b, 0);

/**
 * Terjemahkan statistik menjadi gerak. Angka 8 berarti gerak dasar, dan semua pelari berjumlah 40,
 * jadi kelebihan di satu sisi selalu dibayar di sisi lain. Tiap upgrade bernilai setengah angka.
 */
export function physique(hero, growth, { upgrades = true } = {}) {
  const at = (key) => hero.stats[key] - 8 + (upgrades ? (growth.up[key] ?? 0) * 0.5 : 0);
  return {
    speed: 1 + at('speed') * 0.005, accel: 1 + at('acceleration') * 0.08, jump: 1 + at('jump') * 0.004, drain: 1 / (1 + at('stamina') * 0.03), air: 1 + at('control') * 0.012,
    passive: hero.passive && rankOf(growth.xp).level >= PASSIVE_LEVEL ? hero.passive : null,
  };
}
export const PLAIN = { speed: 1, accel: 1, jump: 1, drain: 1, air: 1, passive: null };
