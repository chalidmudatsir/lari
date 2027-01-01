/** Pohon Kacang Raksasa: naik lewat daun dan sulur sampai istana di atas awan. */
export const giantBeanstalk = {
  id: 'giant-beanstalk', name: 'Pohon Kacang Raksasa', stars: 4, theme: 'sky', scenery: 'sky', assets: [],
  story: ['Semalam, sebutir kacang tumbuh menembus awan.', 'Di puncaknya, seorang raksasa sedang tidur siang.', 'Naik, lari, dan jangan sampai ia terbangun!'],
  sky: { top: 0x1f78e6, middle: 0x6fc3ff, horizon: 0xf0fbff, glow: 0xfff3b0 },
  fog: { color: 0xd8f1ff, near: 100, far: 420 },
  sun: { color: 0xfff3d6, intensity: 1.7, offset: [-22, 42, -16] },
  ambient: { sky: 0xffffff, ground: 0xbfe79a, intensity: 1.45 },

  grade: { lift: [0, 0.006, 0.02], gain: [1.03, 1.02, 1], saturation: 1.18, contrast: 1.08, bloom: 0.5, vignette: 0.16 },
  mist: { density: 0.0045, falloff: 0.07, floor: -4, shaft: 1, color: 0xdff3ff },

  course(c) {
    c.road(46).gate(-28).hint('Tahan Dash untuk ngebut!', -14).powerRow(-8);
    c.hint('Panjat! Tekan Lompat cepat-cepat.', -10).climb(7);
    c.road(34).hurdle(-20).hurdle(-8);
    c.movers(3, { axis: 'up', amplitude: 1.1, speed: 1.1, spacing: 8, rise: 1 });
    c.road(26, { floor: 1 }).checkpoint(-23).powerRow(-12);
    c.climb(8).road(14).gap(5.6).road(18).barrels(-8);
    c.spinner(16, 50, { arms: 2, speed: 1 });
    c.road(28, { floor: 1 }).checkpoint(-25).pendulums(-11);
    c.fallers(5);
    c.road(20).powerRow(-9).climb(9);
    c.road(18, { floor: 1 }).checkpoint(-15);
    c.island(15, -60);
    c.hint('Meluncur di embun! Arahkan kiri dan kanan.', 6).road(10).chute(80, 20);
    c.road(28).checkpoint(-25).lowBar(-10);
    c.gap(10.5, 'double').road(30).barrels(-18, { speed: 2 }).hurdle(-7);
    c.movers(3, { amplitude: 1.9, speed: 1.1 });
    c.road(22, { floor: 1 }).powerRow(-9).climb(7);
    c.spinner(17, 35, { arms: 3, speed: -0.9 });
    c.road(54, { floor: 1 }).checkpoint(-51).pendulums(-38, { speed: 2 }).hurdle(-26).gate(-16, true);
    c.road(14, { floor: 1 });
  },
};
