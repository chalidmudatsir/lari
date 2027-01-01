// Setiap aset: berkas lokal (public/assets), dan bila ada, cadangan jsDelivr yang dikunci ke commit.
// Semua model berlisensi CC0 1.0. Rincian lisensi ada di ASSETS.md.
// Pelari dan gerakan dibuat oleh tools/build_heroes.py dari sumber CC0, jadi hanya ada versi lokal.
const runner = (id) => ({ local: `character/${id}.glb` });

export const CATALOG = {
  moves: runner('moves'),
  vivi: runner('vivi'),
  vita: runner('vita'),
  ruby: runner('ruby'),
  shibu: runner('shibu'),
  neko: runner('neko'),
  haru: runner('haru'),
  fumi: runner('fumi'),
  // Pelari premium, dirakit oleh tools/build_premium.py dan baru diunduh saat dilihat di toko atau dipakai
  evan: runner('evan'),
  luna: runner('luna'),
  raven: runner('raven'),
  mira: runner('mira'),
  kai: runner('kai'),
  elly: runner('elly'),
  dust: {
    local: 'platform/dust.glb',
    cdn: 'https://cdn.jsdelivr.net/gh/KenneyNL/Starter-Kit-3D-Platformer@3fa8a04b1c01ab23db43123d4ce814a34c3fc7f0/models/dust.glb',
  },
  grass: {
    local: 'platform/grass.glb',
    cdn: 'https://cdn.jsdelivr.net/gh/KenneyNL/Starter-Kit-3D-Platformer@3fa8a04b1c01ab23db43123d4ce814a34c3fc7f0/models/grass.glb',
  },
  deadTree: {
    local: 'forest/tree_dead_large.gltf',
    cdn: 'https://cdn.jsdelivr.net/gh/KayKit-Game-Assets/KayKit-Halloween-Bits-1.0@6dc69bf6b2fa766a985754f35ec6a0324090e6c6/addons/kaykit_halloween_bits/Assets/gltf/tree_dead_large.gltf',
  },
  goldPine: {
    local: 'forest/tree_pine_yellow_large.gltf',
    cdn: 'https://cdn.jsdelivr.net/gh/KayKit-Game-Assets/KayKit-Halloween-Bits-1.0@6dc69bf6b2fa766a985754f35ec6a0324090e6c6/addons/kaykit_halloween_bits/Assets/gltf/tree_pine_yellow_large.gltf',
  },
  amberPine: {
    local: 'forest/tree_pine_orange_medium.gltf',
    cdn: 'https://cdn.jsdelivr.net/gh/KayKit-Game-Assets/KayKit-Halloween-Bits-1.0@6dc69bf6b2fa766a985754f35ec6a0324090e6c6/addons/kaykit_halloween_bits/Assets/gltf/tree_pine_orange_medium.gltf',
  },
  pine: {
    local: 'village/tree_single_A.gltf',
    cdn: 'https://cdn.jsdelivr.net/gh/KayKit-Game-Assets/KayKit-Medieval-Hexagon-Pack-1.0@84fa4e91af6a88989be7c99e0891cede11f2ca38/addons/kaykit_medieval_hexagon_pack/Assets/gltf/decoration/nature/tree_single_A.gltf',
  },
  roundTree: {
    local: 'village/tree_single_B.gltf',
    cdn: 'https://cdn.jsdelivr.net/gh/KayKit-Game-Assets/KayKit-Medieval-Hexagon-Pack-1.0@84fa4e91af6a88989be7c99e0891cede11f2ca38/addons/kaykit_medieval_hexagon_pack/Assets/gltf/decoration/nature/tree_single_B.gltf',
  },
  grove: {
    local: 'village/trees_A_large.gltf',
    cdn: 'https://cdn.jsdelivr.net/gh/KayKit-Game-Assets/KayKit-Medieval-Hexagon-Pack-1.0@84fa4e91af6a88989be7c99e0891cede11f2ca38/addons/kaykit_medieval_hexagon_pack/Assets/gltf/decoration/nature/trees_A_large.gltf',
  },
  groveRound: {
    local: 'village/trees_B_large.gltf',
    cdn: 'https://cdn.jsdelivr.net/gh/KayKit-Game-Assets/KayKit-Medieval-Hexagon-Pack-1.0@84fa4e91af6a88989be7c99e0891cede11f2ca38/addons/kaykit_medieval_hexagon_pack/Assets/gltf/decoration/nature/trees_B_large.gltf',
  },
  rock: {
    local: 'village/rock_single_C.gltf',
    cdn: 'https://cdn.jsdelivr.net/gh/KayKit-Game-Assets/KayKit-Medieval-Hexagon-Pack-1.0@84fa4e91af6a88989be7c99e0891cede11f2ca38/addons/kaykit_medieval_hexagon_pack/Assets/gltf/decoration/nature/rock_single_C.gltf',
  },
  mountain: {
    local: 'village/mountain_A_grass_trees.gltf',
    cdn: 'https://cdn.jsdelivr.net/gh/KayKit-Game-Assets/KayKit-Medieval-Hexagon-Pack-1.0@84fa4e91af6a88989be7c99e0891cede11f2ca38/addons/kaykit_medieval_hexagon_pack/Assets/gltf/decoration/nature/mountain_A_grass_trees.gltf',
  },
  hill: {
    local: 'village/hills_A_trees.gltf',
    cdn: 'https://cdn.jsdelivr.net/gh/KayKit-Game-Assets/KayKit-Medieval-Hexagon-Pack-1.0@84fa4e91af6a88989be7c99e0891cede11f2ca38/addons/kaykit_medieval_hexagon_pack/Assets/gltf/decoration/nature/hills_A_trees.gltf',
  },
  windmill: {
    local: 'village/building_windmill_blue.gltf',
    cdn: 'https://cdn.jsdelivr.net/gh/KayKit-Game-Assets/KayKit-Medieval-Hexagon-Pack-1.0@84fa4e91af6a88989be7c99e0891cede11f2ca38/addons/kaykit_medieval_hexagon_pack/Assets/gltf/buildings/blue/building_windmill_blue.gltf',
  },
  tower: {
    local: 'village/building_tower_A_blue.gltf',
    cdn: 'https://cdn.jsdelivr.net/gh/KayKit-Game-Assets/KayKit-Medieval-Hexagon-Pack-1.0@84fa4e91af6a88989be7c99e0891cede11f2ca38/addons/kaykit_medieval_hexagon_pack/Assets/gltf/buildings/blue/building_tower_A_blue.gltf',
  },
  castle: {
    local: 'village/building_castle_blue.gltf',
    cdn: 'https://cdn.jsdelivr.net/gh/KayKit-Game-Assets/KayKit-Medieval-Hexagon-Pack-1.0@84fa4e91af6a88989be7c99e0891cede11f2ca38/addons/kaykit_medieval_hexagon_pack/Assets/gltf/buildings/blue/building_castle_blue.gltf',
  },
  home: {
    local: 'village/building_home_A_blue.gltf',
    cdn: 'https://cdn.jsdelivr.net/gh/KayKit-Game-Assets/KayKit-Medieval-Hexagon-Pack-1.0@84fa4e91af6a88989be7c99e0891cede11f2ca38/addons/kaykit_medieval_hexagon_pack/Assets/gltf/buildings/blue/building_home_A_blue.gltf',
  },
  church: {
    local: 'village/building_church_blue.gltf',
    cdn: 'https://cdn.jsdelivr.net/gh/KayKit-Game-Assets/KayKit-Medieval-Hexagon-Pack-1.0@84fa4e91af6a88989be7c99e0891cede11f2ca38/addons/kaykit_medieval_hexagon_pack/Assets/gltf/buildings/blue/building_church_blue.gltf',
  },
};
