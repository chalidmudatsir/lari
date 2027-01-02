# RUNIVERSE

Balap lari fantasi 3D di browser, untuk PC dan HP. Versi 0.9: login Google, balapan online sampai delapan orang, lobi pemain, toko, tas, misi, peringkat, teman lewat kode kartu, room pertandingan, tujuh karakter gratis dan enam karakter premium dengan level, skill pasif, upgrade, kostum, dan mastery, lawan bot, dan empat arena: Istana Bintang, Kerajaan Permen, Pohon Kacang Raksasa, dan Hutan Lentera.

## Menjalankan

```bash
npm install
npm run dev
```

`npm run build` menghasilkan folder `dist`.

## Kontrol

| | PC | HP |
|---|---|---|
| Lari | WASD atau panah | Joystick kiri |
| Lompat, lompat ganda | Spasi | Tombol Lompat |
| Dash | Tahan Q atau klik kiri | Tahan tombol Dash |
| Panjat tembok | Spasi berulang | Lompat berulang |
| Meluncur | Shift | Tombol Luncur |
| Fury (meteran penuh) | E | Tombol Fury |
| Kamera | Mouse | Geser sisi kanan |
| Jeda | Esc atau P | Tombol Jeda |

## Deploy

- **GitHub Pages:** push ke branch `main`, lalu di Settings > Pages pilih sumber "GitHub Actions". Alurnya ada di `.github/workflows/deploy.yml`.
- **Cloudflare Pages:** perintah build `npm run build`, folder keluaran `dist`.

## Login Google dan main online

Gim ini memakai proyek Firebase yang sama dengan Raja Futsal (`raja-futsal`), jadi login Google langsung aktif. Datanya tidak bercampur: Raja Futsal memakai Firestore, RUNIVERSE memakai Realtime Database, dan aturan keduanya terpisah.

Main online, simpanan akun di server, dan perintah admin ke pemain lain butuh Realtime Database. Membuatnya cukup sekali:

1. Buka https://console.firebase.google.com/project/raja-futsal/database dan buat database di Singapore dengan locked mode.
2. Di tab Rules, ganti seluruh isinya dengan `public/database.rules.json`, lalu tekan Publish.

Gim memeriksa database itu setiap dibuka dan menyalakan main online sendiri. Selama belum ada, login tetap jalan dan kemajuan tersimpan di perangkat. Kalau nama database bukan nama bawaan, tambahkan alamatnya ke `DATABASES` di `src/backend/firebase-config.js`.

Admin ditentukan oleh alamat Gmail. Alamatnya ada di dua tempat dan harus sama: `ADMIN_EMAILS` di `firebase-config.js` dan di `public/database.rules.json`.

### Panel admin

Tombol perisai di lobi hanya muncul untuk admin. Isinya: alat uji akun sendiri, daftar pemain (beri atau kurangi koin dan permata, beri karakter premium, blokir, hapus dari peringkat), pengumuman, koin dobel, tutup main online, dan bubarkan room. Semua perintah ke pemain lain diperiksa oleh `public/database.rules.json`, jadi kalau berkas itu berubah, tempel ulang isinya di Firebase. Selama database belum dibuat, hanya tab Akunku yang aktif.

Tiap HP menghitung pelarinya sendiri dan mengirim posisinya 10 kali per detik; tuan room menjalankan bot dan waktu mulai. Kalau tuan room keluar, pemain lain menggantikannya. Aturan database menjaga tanda admin, data milik orang lain, kendali room, dan lonjakan poin peringkat. Koin, level, dan waktu finis dihitung di perangkat pemain, jadi belum kebal terhadap pemain yang sengaja mengutak-atik gim.

## Struktur

| Folder | Isi |
|---|---|
| `src/net` | Login, room online, dan pelari dari HP lain |
| `src/engine` | Renderer, putaran 60 Hz, grafis adaptif, input, object pool |
| `src/character` | Gerak pelari dan angka penyetelan (`TUNING`) |
| `src/animation` | Mesin keadaan animasi GLB |
| `src/camera` | Kamera orang ketiga |
| `src/physics` | Pembungkus Rapier |
| `src/assets` | Katalog, lazy loading, cache, instancing |
| `src/maps` | Pembuat lintasan, tema, tekstur, lingkungan, resep arena |
| `tools/build_heroes.py` | Mengolah avatar VRoid CC0 menjadi pelari chibi |
| `src/obstacles` | Platform bergerak dan runtuh, bandul, lengan putar, tong |
| `src/race` | Hitung mundur, peringkat, checkpoint, finis |
| `src/ai` | Otak bot |
| `src/lobby` | Ruang balap 3D |
| `src/ui`, `src/audio`, `src/backend` | Antarmuka, suara, penyimpanan |

## Lobi dan ruang pertandingan

| Bagian | Berkas |
| --- | --- |
| Panggung 3D lobi utama dan gambar lukisnya | `src/lobby/Plaza.js`, `src/lobby/art.js` |
| Ikon dan lambang | `src/ui/icons.js` |
| Musim peringkat, event mingguan, kalender, pesan | `src/progress/Live.js` |
| Ruang pertandingan 3D | `src/lobby/Lobby.js` |
| Menu Toko, Tas, Pelari, Misi, Rekor, Akun, dan tempat pelari di room | `src/ui/Hub.js`, `src/ui/hub.css` |
| Misi harian, prestasi, dan level | `src/progress/Quests.js` |
| Data pemain dan kode simpanan | `src/backend/Storage.js` |

Data pemain tersimpan di `localStorage` peramban. Lawan di room adalah bot; permainan online belum ada.

## Karakter

| Bagian | Berkas |
| --- | --- |
| Daftar karakter, statistik, harga | `src/character/roster.js` |
| Skill pasif, level 1–50, upgrade, kostum, mastery | `src/character/growth.js` |
| Pembuat model premium | `tools/build_premium.py` |

Semua karakter berjumlah statistik 40. Kostum hanya mengganti warna. Upgrade dibatasi +1 angka per atribut dan tidak dihitung di Balap Peringkat. Dalam simulasi 160 balapan dengan pengendali yang sama, peringkat rata-rata tiap karakter berada di 4,1–4,8 dari 8.

Akses admin dibuka di Akun dengan kode. Repo hanya menyimpan sidik SHA-256 kode itu. Karena gim berjalan tanpa server, data di peramban tetap bisa diubah oleh orang yang paham teknis; untuk kepemilikan yang benar-benar aman dibutuhkan server.

## Grafis

| Fitur | Berkas |
| --- | --- |
| Geometri terperinci (pilar beralur, lengkung, kandelar, ukiran) | `src/maps/detail.js` |
| Tekstur PBR: normal, kekasaran, kelogaman, peta lingkungan per arena | `src/maps/surfaces.js`, `src/maps/Environment.js` |
| Pantulan planar di lantai | `src/engine/Reflection.js` |
| Bloom, kabut volumetrik, gradasi warna | `src/engine/PostFX.js` |

Nuansa tiap arena diatur lewat `grade` dan `mist` di berkas petanya. Tingkat kualitas ada di `LEVELS` pada `src/engine/Engine.js`: Ringan tanpa pasca-proses, Sedang dengan bloom dan gradasi warna, Tinggi dengan semuanya. Mode Otomatis mulai dengan semua efek lalu turun sendiri bila frame rate jatuh.

## Menguji lintasan

Mulai balapan, lalu tempel di konsol browser agar bot mengemudikan pelarimu:

```js
const { BotDriver } = await import('/src/ai/BotDriver.js'); // hanya di mode dev
const { player } = RUNIVERSE.race;
player.driver = new BotDriver(player.character, RUNIVERSE.world.course, 0.9);
```

Lisensi aset: lihat [ASSETS.md](ASSETS.md).
