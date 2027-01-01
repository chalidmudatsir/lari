/** Istana Bintang: lorong berkarpet merah, lantai catur, dan teras di atas awan. */
export const royalCastle = {
  id: 'royal-castle', name: 'Istana Bintang', stars: 3, theme: 'castle', scenery: 'castle', assets: [],
  story: ['Bintang penjaga istana hilang dari menaranya!', 'Delapan pelari dipanggil untuk mengejarnya.', 'Siapa yang lebih dulu sampai di gerbang terakhir?'],
  sky: { top: 0x3b2fa8, middle: 0xb667e0, horizon: 0xffc6d9, glow: 0xfff0b8 },
  fog: { color: 0xe7a3dc, near: 90, far: 420 },
  sun: { color: 0xfff0d8, intensity: 1.55, offset: [-18, 42, -16] },
  ambient: { sky: 0xffffff, ground: 0xcfb0ff, intensity: 1.55 },

  grade: { lift: [0.012, 0, 0.03], gain: [1, 1.01, 1.01], saturation: 1.16, contrast: 1.14, bloom: 0.5, vignette: 0.24 },
  mist: { density: 0.0042, falloff: 0.1, shaft: 1, color: 0xf0d8ff },

  course(c) {
    c.road(46).gate(-28).hint('Lari! Kotak bintang mengisi meteran Fury.', -14).powerRow(-10);
    c.hallBegin().road(30).hurdle(-8);
    c.road(18, { rise: 4 });
    c.road(44, { floor: 1 }).powerRow(-34).hurdle(-22).hurdle(-9);
    c.hint('Jurang! Lompat di tepi lantai.', -6).gap(5.6);
    c.road(20, { floor: 1 });
    c.hint('Lompat dari meja ke meja.').movers(3);
    c.road(40, { floor: 1 }).checkpoint(-37).powerRow(-28).lowBar(-10).hint('Palang rendah: lari lalu meluncur!', -28);
    c.hallEnd();
    c.road(12).hint('Lompati lengan yang berputar.').spinner(16, 45, { arms: 2, speed: 0.85 });
    c.road(44).checkpoint(-41).barrels(-27).barrels(-14, { phase: 1.3, speed: 1.8 });
    c.hint('Ubin retak runtuh. Jangan berhenti!', -5).fallers(4);
    c.road(20).checkpoint(-17).powerRow(-8);
    c.hint('Panjat! Tekan Lompat cepat-cepat.', -10).climb(6).road(8);
    c.island(15, 40);
    c.road(8).hallBegin().road(46).hint('Lewat saat bola menjauh.', -44).pendulums(-30).pendulums(-15, { phase: 2.2 });
    c.hint('Jurang lebar: tekan lompat dua kali!', -4).gap(10.5, 'double');
    c.road(38, { floor: 1 }).checkpoint(-34).powerRow(-26).hurdle(-16).hurdle(-6);
    c.road(20, { rise: -4 });
    c.road(24).lowBar(-10).hallEnd();
    c.spinner(17, -60, { arms: 3, speed: -0.75 });
    c.road(18).checkpoint(-15);
    c.movers(4, { axis: 'up', amplitude: 1, speed: 1.1, spacing: 8, rise: 0.8 });
    c.road(10).hallBegin().road(60).powerRow(-52).barrels(-38).pendulums(-24, { speed: 1.9 }).hurdle(-10);
    c.road(20, { rise: 4 }).hallEnd();
    c.road(54).powerRow(-40).gate(-22, true);
  },
};
