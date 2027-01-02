/**
 * Cheat khusus admin. Begitu satu cheat dipakai, pelarinya ditandai dan balapannya tidak dihitung:
 * tidak ada poin, rekor, koin, XP, atau misi. Semuanya kembali mati di balapan berikutnya.
 */
export const SPEEDS = [1, 1.5, 2, 3];
const NAMES = { fly: 'Terbang', jump: 'Lompat tinggi', god: 'Kebal rintangan', power: 'Energi dan Fury penuh', freeze: 'Bot dibekukan' };

export class Cheats {
  constructor(race) { this.race = race; }

  get used() { return Boolean(this.race.player?.cheat); }
  get state() { const c = this.race.player?.character.cheat ?? {}; return { speed: c.speed ?? 1, fly: c.fly, jump: c.jump, god: c.god, power: c.power, freeze: this.race.frozen }; }

  /** Nyalakan atau matikan satu cheat. Mengembalikan keterangannya. */
  toggle(key) {
    const { race } = this, { character: c } = race.player, [name, value] = key.split(':');
    race.flag(race.player);
    if (name === 'speed') { c.cheat = { ...c.cheat, speed: Number(value) }; return `Kecepatan ${value.replace('.', ',')}x`; }
    if (name === 'freeze') { race.frozen = !race.frozen; return race.frozen ? 'Semua bot berhenti' : 'Bot berlari lagi'; }
    c.cheat = { ...c.cheat, [name]: !c.cheat?.[name] };
    return `${NAMES[name]} ${c.cheat[name] ? 'menyala' : 'mati'}`;
  }

  /** Pindah ke checkpoint berikutnya, ke dekat finis, atau langsung ke garis finis. */
  jump(where) {
    const { race } = this, r = race.player, { checkpoints, finish } = race.world.course, next = checkpoints[r.checkpoint + 1];
    race.flag(r);
    if (where === 'next' && next) return race.teleport(r, next, 1);
    while (r.checkpoint < checkpoints.length - 1) { r.checkpoint++; r.splits.push(race.time); }
    return race.teleport(r, finish, where === 'win' ? 1 : -12);
  }
}
