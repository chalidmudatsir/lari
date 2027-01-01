/** Hutan Lentera: jalan batu lebar di antara pohon dan sungai. */
export const mysticForest = {
  id: 'mystic-forest', name: 'Hutan Lentera', stars: 2, theme: 'forest', scenery: 'forest',
  assets: ['dust', 'grass', 'deadTree', 'goldPine', 'amberPine', 'pine', 'roundTree', 'grove', 'groveRound', 'rock', 'mountain', 'hill', 'windmill', 'tower', 'castle', 'home', 'church'],
  story: ['Lentera di hutan mulai redup.', 'Hanya api dari gerbang istana yang bisa menyalakannya lagi.', 'Siapa yang tercepat membawanya pulang?'],
  sky: { top: 0x2f7fe0, middle: 0x7cc4ff, horizon: 0xe9fbff, glow: 0xfff3b0 },
  fog: { color: 0xc4ecff, near: 80, far: 360 },
  sun: { color: 0xfff1d0, intensity: 1.75, offset: [-24, 38, -16] },
  ambient: { sky: 0xf0faff, ground: 0xb7e08a, intensity: 1.45 },
  ground: { low: 0x3f9e46, high: 0x86d350, water: 0x35c3e8 },

  grade: { lift: [0, 0.008, 0.016], gain: [1.05, 1.02, 0.97], saturation: 1.15, contrast: 1.1, bloom: 0.5, vignette: 0.22 },
  mist: { density: 0.011, falloff: 0.11, floor: -5, shaft: 1.1, color: 0xd6f2e4 },

  course(c) {
    c.road(46).gate(-28).hint('Lari! Kotak bintang mengisi meteran Fury.', -14).powerRow(-9);
    c.road(34).hurdle(-20).hurdle(-8);
    c.hint('Jurang! Lompat di tepi jalan.').gap(5.4);
    c.road(28, { floor: 1 }).barrels(-10);
    c.hint('Lompati lengan yang berputar.').spinner(16, 40, { arms: 2, speed: 0.8 });
    c.road(36).checkpoint(-32).powerRow(-24).lowBar(-9).hint('Palang rendah: lari lalu meluncur!', -26);
    c.hint('Lompat dari meja ke meja.').movers(3);
    c.road(40).checkpoint(-37).hint('Lewat saat bola menjauh.', -30).pendulums(-14);
    c.road(24, { rise: 5 });
    c.island(15, -50);
    c.road(10).hint('Ubin retak runtuh. Jangan berhenti!').fallers(4);
    c.road(24).checkpoint(-21).powerRow(-10);
    c.spinner(16, -35, { arms: 3, speed: -0.7 });
    c.road(40).barrels(-26).hurdle(-11);
    c.hint('Jurang lebar: tekan lompat dua kali!', -4).gap(10, 'double');
    c.road(24, { floor: 1 }).checkpoint(-20).powerRow(-10);
    c.movers(3, { axis: 'up', amplitude: 1, speed: 1.1, spacing: 8, rise: 0.8 });
    c.road(30).lowBar(-12);
    c.island(15, 45);
    c.road(48).checkpoint(-45).pendulums(-30, { speed: 1.8 }).hurdle(-14);
    c.road(50).powerRow(-40).gate(-20, true);
  },

  /** Bangunan penanda: [aset, skala, jarak samping, di titik mana (0..1)] */
  landmarks: [['windmill', 15, 44, 0.1], ['home', 13, -38, 0.2], ['church', 15, -46, 0.34], ['tower', 13, 40, 0.47], ['home', 13, 38, 0.62], ['tower', 13, -42, 0.76], ['windmill', 14, -46, 0.9]],
};
