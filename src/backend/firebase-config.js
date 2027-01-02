/**
 * Firebase khusus RUNIVERSE: login Google dan Realtime Database.
 * Nilai-nilai ini memang boleh terlihat publik. Yang menjaga data adalah public/database.rules.json.
 * Kalau apiKey dikosongkan, gim tetap jalan tanpa login dan datanya disimpan di perangkat.
 */
export const FIREBASE = {
  apiKey: 'AIzaSyBxif9ja0CDo1vyqBFsDWuF0fdejyW0GoM',
  authDomain: 'runiverse-game.firebaseapp.com',
  databaseURL: 'https://runiverse-game-default-rtdb.asia-southeast1.firebasedatabase.app',
  projectId: 'runiverse-game',
  storageBucket: 'runiverse-game.firebasestorage.app',
  messagingSenderId: '357433948542',
  appId: '1:357433948542:web:2e0b5a4a12130340759b2f',
};

/** Akun Gmail admin. Harus sama dengan email di database.rules.json, karena di sanalah izinnya diperiksa. */
export const ADMIN_EMAILS = ['mchalidmudatsir@gmail.com'];
