/**
 * Tempel konfigurasi dari Firebase Console > Project settings > Your apps > Web app.
 * Nilai-nilai ini memang boleh terlihat publik. Yang menjaga data adalah database.rules.json.
 * Selama apiKey kosong, gim tetap jalan tanpa login dan datanya disimpan di perangkat.
 */
export const FIREBASE = {
  apiKey: '',
  authDomain: '',
  databaseURL: '', // contoh: https://NAMA-default-rtdb.asia-southeast1.firebasedatabase.app
  projectId: '',
  appId: '',
};

/** Akun Gmail admin. Harus sama dengan email di database.rules.json, karena di sanalah izinnya diperiksa. */
export const ADMIN_EMAILS = ['mchalidmudatsir@gmail.com'];
