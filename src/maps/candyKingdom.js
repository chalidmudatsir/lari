/** Kerajaan Permen: jalan krim stroberi, wafer, dan perosotan karamel. */
export const candyKingdom = {
  id: 'candy-kingdom', name: 'Kerajaan Permen', stars: 2, theme: 'candy', scenery: 'candy', assets: [],
  story: ['Sungai karamel meluap sampai ke jalan kerajaan!', 'Ratu Permen mencari pembawa pesan tercepat.', 'Hadiahnya? Satu menara kue untuk sang juara.'],
  sky: { top: 0x5fb4ff, middle: 0xa9dcff, horizon: 0xffe6f2, glow: 0xfff6c8 },
  fog: { color: 0xffdcec, near: 95, far: 400 },
  sun: { color: 0xfff4e0, intensity: 1.6, offset: [-20, 42, -16] },
  ambient: { sky: 0xffffff, ground: 0xffc4dd, intensity: 1.55 },

  grade: { lift: [0.015, 0.004, 0.012], gain: [1.03, 1, 1.02], saturation: 1.14, contrast: 1.1, bloom: 0.5, vignette: 0.14 },
  mist: { density: 0.0036, falloff: 0.12, shaft: 0.9, color: 0xffdcec },

  course(c) {
    c.road(46).gate(-28).hint('Tahan Dash untuk ngebut!', -14).powerRow(-8);
    c.road(40).hurdle(-26).hurdle(-12);
    c.road(24, { rise: 5, floor: 1 }).road(16, { floor: 1 }).powerRow(-7);
    c.hint('Perosotan karamel! Arahkan kiri dan kanan.', -5).chute(64, 15);
    c.road(24).checkpoint(-20).barrels(-8);
    c.spinner(16, -45, { arms: 2, speed: 0.9 });
    c.road(34, { floor: 1 }).lowBar(-18).hurdle(-6);
    c.movers(3, { amplitude: 1.5 });
    c.road(26).checkpoint(-23).powerRow(-14);
    c.hint('Panjat! Tekan Lompat cepat-cepat.', -10).climb(7).road(14, { floor: 1 });
    c.fallers(3);
    c.road(20, { floor: 1 }).checkpoint(-17);
    c.island(15, 55);
    c.road(44).pendulums(-30).barrels(-14, { speed: 1.9 });
    c.gap(5.6).road(22, { floor: 1 }).powerRow(-10);
    c.chute(70, 18);
    c.road(30).checkpoint(-26).lowBar(-10);
    c.spinner(17, 40, { arms: 3, speed: -0.8 });
    c.road(30, { floor: 1 }).hurdle(-18).hurdle(-7);
    c.gap(10.5, 'double').road(60).powerRow(-46).gate(-22, true);
  },
};
