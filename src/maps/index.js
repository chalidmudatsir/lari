import { royalCastle } from './royalCastle.js';
import { mysticForest } from './mysticForest.js';
import { candyKingdom } from './candyKingdom.js';
import { giantBeanstalk } from './giantBeanstalk.js';

/** Tambah arena baru: buat satu berkas resep, lalu daftarkan di sini. */
export const MAPS = [royalCastle, candyKingdom, giantBeanstalk, mysticForest];
export const mapById = (id) => MAPS.find((m) => m.id === id) ?? MAPS[0];
