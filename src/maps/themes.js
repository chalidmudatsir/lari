import * as THREE from 'three';
import { TEX } from './textures.js';
import { light, matter, surface } from './surfaces.js';
import { reflective } from '../engine/Reflection.js';

const memo = (make) => { let value; return () => (value ??= make()); };

const shared = memo(() => ({
  gold: matter(0xffcb52, { rough: 0.22, metal: 0.55, glow: 0.2, shine: 2 }), goldDark: matter(0xe09a30, { rough: 0.34, metal: 0.5, glow: 0.14, shine: 1.6 }),
  cream: matter(0xffeed2, { rough: 0.3, glow: 0.05 }), marble: reflective(matter(0xfff1da, { rough: 0.16, glow: 0.05 })), ivory: matter(0xfff0d8, { rough: 0.38, glow: 0.05 }), wood: surface(TEX.planks(), 'rough', 0.03),
  gem: light(0x8ffbee, 2.1), lamp: light(0xffdf9a, 2.3), starlight: matter(0xffcf3a, { rough: 0.3, metal: 0.2, glow: 0.75 }),
  stripes: surface(TEX.stripes(), 'cloth', 0.15), chess: surface(TEX.chess(), 'glaze', 0.1), cracked: surface(TEX.cracked(), 'rough', 0.1), metal: matter(0x6b57c9, { rough: 0.3, metal: 0.6, glow: 0.05 }),
  cloths: [['#8b4fe0', '#d9b6ff'], ['#e2474b', '#ffc0ae'], ['#3fb56a', '#c9f7c4'], ['#f0a52c', '#fff0b4']].map(([a, b]) => surface(TEX.cloth(a, b), 'cloth', 0.06)),
  gifts: [['#ff7ab0', '#7fdcff', '#a9ec6b', '#ffe066'], ['#8f7bff', '#ffe066', '#ff9a5a', '#7ff0d0'], ['#7fdcff', '#ff7ab0', '#ffe066', '#b18cff']].map((c) => surface(TEX.gift(c), 'cloth', 0.28)),
}));
const floor = (map, kind, glow) => reflective(surface(map, kind, glow));

/** Bahan per tema. Dibuat sekali, dipakai semua peta. */
export const THEMES = {
  castle: memo(() => ({
    ...shared(), id: 'castle', width: 18,
    floors: [floor(TEX.carpet(), 'carpet', 0.04), floor(TEX.checker(), 'polished', 0.04)], side: matter(0x6a4cc0, { rough: 0.55, glow: 0.05 }), trim: shared().gold,
    wall: surface(TEX.wall(), 'wall', 0.12), ceiling: surface(TEX.ceiling(), 'wall', 0.2), banner: surface(TEX.banner(), 'cloth', 0.16), block: matter(0x7a5be0, { rough: 0.5, glow: 0.06 }), hurdle: matter(0xe2474b, { rough: 0.75, glow: 0.05 }),
  })),
  candy: memo(() => ({
    ...shared(), id: 'candy', width: 18,
    floors: [floor(TEX.frosting(), 'glaze', 0.05), surface(TEX.wafer(), 'rough', 0.04), floor(TEX.syrup(), 'wet', 0.08)], side: matter(0x8a4a2c, { rough: 0.3, glow: 0.05 }), trim: surface(TEX.cane(), 'glaze', 0.08), climb: surface(TEX.wafer(), 'rough', 0.05),
    banner: surface(TEX.banner(), 'cloth', 0.16), block: matter(0xff8fc4, { rough: 0.25, glow: 0.08 }), hurdle: matter(0x6fd6ff, { rough: 0.2, glow: 0.08 }), cream: matter(0xfff6e6, { rough: 0.24, glow: 0.06 }),
  })),
  sky: memo(() => ({
    ...shared(), id: 'sky', width: 17,
    floors: [surface(TEX.leaf(), 'rough', 0.04), surface(TEX.cloudway(), 'rough', 0.08), floor(TEX.leaf(true), 'wet', 0.06)], side: matter(0x3d8a3a, { rough: 0.8, glow: 0.04 }), trim: matter(0x9be35c, { rough: 0.55, glow: 0.06 }), climb: matter(0x4fa843, { rough: 0.75, glow: 0.05 }),
    banner: surface(TEX.banner(), 'cloth', 0.15), block: matter(0x5aa9f0, { rough: 0.45, glow: 0.06 }), hurdle: surface(TEX.planks(), 'rough', 0.05),
  })),
  forest: memo(() => ({
    ...shared(), id: 'forest', width: 17,
    floors: [surface(TEX.path(), 'rough', 0.03), surface(TEX.planks(), 'rough', 0.03)], side: matter(0x9a6a3c, { rough: 0.9, glow: 0.03 }), trim: matter(0x6fbf45, { rough: 0.85, glow: 0.04 }),
    banner: surface(TEX.banner(), 'cloth', 0.14), block: surface(TEX.planks(), 'rough', 0.03), hurdle: matter(0xb9743c, { rough: 0.7, glow: 0.04 }),
  })),
};
