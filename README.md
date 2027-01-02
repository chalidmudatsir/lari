# RUNIVERSE

Balap lari fantasi 3D di browser, untuk PC dan HP. Versi 1.2: login Google, balapan online sampai delapan orang, lobi pemain, toko, tas, misi, peringkat, teman lewat kode kartu, room pertandingan, tiga karakter gratis, empat karakter toko, dan enam karakter premium dengan level, skill pasif, upgrade, kostum, dan mastery, lawan bot, dan empat arena: Istana Bintang, Kerajaan Permen, Pohon Kacang Raksasa, dan Hutan Lentera.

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

## Dipasang sebagai aplikasi

Situsnya adalah PWA: di Android, tombol **Pasang aplikasi** memasangnya lewat Chrome dan gim terbuka layar penuh mendatar. Berkasnya: `public/manifest.webmanifest`, `public/sw.js`, `public/icons/` (dibuat `tools/build_icons.py`), dan `src/pwa.js`. Halaman selalu diambil dari internet dulu, jadi versi baru langsung terpakai. Setelah terpasang, semua arena disimpan di HP supaya lawan bot tetap bisa dimainkan tanpa internet.

## Login Google dan main online

Keduanya memakai proyek Firebase khusus, `runiverse-game`: Authentication (Google) dan Realtime Database di Singapura. Konfigurasinya ada di `src/backend/firebase-config.js`.

Kalau pindah ke proyek lain: aktifkan login Google, tambahkan alamat situs di Authorized domains, buat Realtime Database, pasang `public/database.rules.json` di tab Rules, lalu ganti isi `firebase-config.js`.

Gim memeriksa database setiap dibuka. Kalau tidak terjangkau, login tetap jalan dan kemajuan tersimpan di perangkat.

Admin ditentukan oleh alamat Gmail. Alamatnya ada di dua tempat dan harus sama: `ADMIN_EMAILS` di `firebase-config.js` dan di `public/database.rules.json`.

### Mode admin

Akun di `ADMIN_EMAILS` memilih di layar judul: **Masuk sebagai admin** atau **Masuk sebagai pemain**. Pilihannya juga bisa diganti di menu Akun. Sebagai pemain, panel, karakter gratis, dan badge GM semuanya hilang.

Tombol perisai di lobi membuka panel dengan tab Pemain (edit nama, level, poin, koin, permata, karakter, badge MOD, ban, hapus dari peringkat), Toko, Karakter, Arena, Bot, Umum, Room, dan Akunku.

Saat balapan, mode admin juga punya tombol **Cheat** (`src/race/Cheats.js`), termasuk di Balap Peringkat: kecepatan, terbang, lompat tinggi, kebal, Fury penuh, bekukan bot, dan pindah tempat. Hasil balapannya tetap dihitung dan pemain lain tidak diberi tahu. Di room online hanya tuan room yang bisa memakainya.

Nama, harga, label, barang tambahan, dan daftar bot tersimpan di `content` sebagai satu teks dan dibaca semua pemain (`src/backend/Content.js`). Nilai bawaan tetap ada di kode, jadi karakter, barang, atau arena yang ditambahkan ke kode otomatis muncul di panel. Barang tambahan memakai bentuk yang sudah ada dengan warna lain.

Semua perintah ke pemain lain diperiksa oleh `public/database.rules.json`. Kalau berkas itu berubah, tempel ulang isinya di Firebase; panel akan memberi tahu kalau aturannya masih versi lama.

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
