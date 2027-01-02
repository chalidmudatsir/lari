/**
 * Firebase yang sama dengan Raja Futsal, jadi login Google-nya sudah aktif. Datanya tidak bercampur:
 * Raja Futsal memakai Firestore, RUNIVERSE memakai Realtime Database, dan aturan keduanya terpisah.
 * Nilai-nilai ini memang boleh terlihat publik. Yang menjaga data adalah public/database.rules.json.
 * Kalau apiKey dikosongkan, gim tetap jalan tanpa login dan datanya disimpan di perangkat.
 */
export const FIREBASE = {
  apiKey: 'AIzaSyBtGYgQmbpflGXoLy6H3G0hTtOdah8j6J4',
  authDomain: 'raja-futsal.firebaseapp.com',
  projectId: 'raja-futsal',
  appId: '1:899644971233:web:eb83d526135031577cffa0',
};

/** Alamat bawaan Realtime Database menurut lokasinya. Gim memakai yang pertama menjawab. */
export const DATABASES = [
  'https://raja-futsal-default-rtdb.asia-southeast1.firebasedatabase.app', // Singapura
  'https://raja-futsal-default-rtdb.firebaseio.com', // Amerika Serikat
  'https://raja-futsal-default-rtdb.europe-west1.firebasedatabase.app', // Belgia
];

/** Akun Gmail admin. Harus sama dengan email di database.rules.json, karena di sanalah izinnya diperiksa. */
export const ADMIN_EMAILS = ['mchalidmudatsir@gmail.com'];
