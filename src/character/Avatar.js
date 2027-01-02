import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { dress } from './Wardrobe.js';
import { CLOTH } from './cloth.js';
import { COSTUMES } from './growth.js';
import { Animator } from '../animation/Animator.js';

const clipCache = new Map(), materialCache = new Map();
const ramp = new THREE.DataTexture(new Uint8Array([196, 196, 206, 255, 244, 244, 246, 255, 255, 255, 255, 255]), 3, 1);
ramp.needsUpdate = true;

/** Wujud pelari: model anime, garis tepi, animasi, dan papan nama. Dipakai di lobi maupun di lintasan. */
export class Avatar {
  constructor(assets, scene, { hero, name, bot, badge, tint, color, worn, costume = 0 }) {
    this.root = new THREE.Group();
    this.tilt = new THREE.Group();
    this.tilt.position.y = 0.9;
    this.model = clone(assets.get(hero).scene);
    this.model.position.y = -0.9;
    let skin;
    this.model.traverse((o) => { if (o.isSkinnedMesh) skin = o; });
    const { body, line } = materials(hero, tint, skin.material, costume);
    this.skin = skin;
    skin.material = body;
    skin.frustumCulled = false;
    skin.castShadow = true;
    skin.receiveShadow = false;
    this.outline = new THREE.SkinnedMesh(skin.geometry, line);
    this.outline.frustumCulled = false;
    this.outline.layers.set(1); // lapisan 1 hanya untuk kamera utama, tidak ikut pantulan
    this.outline.bind(skin.skeleton, skin.bindMatrix);
    skin.parent.add(this.outline);
    this.wings = dress(this.model, skin, worn);
    this.tilt.add(this.model);
    this.root.add(this.tilt);
    this.animator = new Animator(this.model, clips(assets, hero, this.model));
    if (name) this.root.add((this.tag = nameTag(name, bot ? 'bot' : badge, color)));
    scene.add(this.root);
  }

  /** Pelari yang jauh digambar tanpa garis tepi dan bayangan. */
  detail(line, shadow) { this.outline.visible = line; this.skin.castShadow = shadow; }

  /** Kepakkan sayap bila ada. */
  flap(time, fast) { for (const w of this.wings) w.rotation.y = w.userData.flap * (0.4 + Math.sin(time * (fast ? 20 : 4)) * (fast ? 0.35 : 0.15)); }

  dispose() {
    this.root.removeFromParent();
    this.animator.mixer.stopAllAction();
    this.outline.skeleton.dispose();
    if (this.tag) { this.tag.material.map.dispose(); this.tag.material.dispose(); }
  }
}

/** Kostum: hanya bagian kain pada gambar pelari yang diganti warnanya; kulit, rambut, dan wajah tetap. */
function recolor(map, cloth, { hue = 0, rich = 1, light = 1, gold = false }) {
  const canvas = document.createElement('canvas'), { image } = map; canvas.width = image.width; canvas.height = image.height;
  const g = canvas.getContext('2d', { willReadFrequently: true }), c = new THREE.Color(), hsl = {}; g.drawImage(image, 0, 0);
  const k = image.width / cloth.size[0], seen = new Map();
  for (const [x, y, w, h] of cloth.cloth) {
    const data = g.getImageData(x * k, y * k, w * k, h * k), px = data.data;
    for (let i = 0; i < px.length; i += 4) {
      const id = ((px[i] >> 2) << 12) | ((px[i + 1] >> 2) << 6) | (px[i + 2] >> 2);
      let out = seen.get(id);
      if (!out) {
        c.setRGB(px[i] / 255, px[i + 1] / 255, px[i + 2] / 255, THREE.LinearSRGBColorSpace).getHSL(hsl, THREE.LinearSRGBColorSpace);
        if (gold) c.setHSL(0.115 - (1 - hsl.l) * 0.03, 0.35 + hsl.s * 0.5, hsl.l * (hsl.s > 0.25 ? 1.02 : 0.96), THREE.LinearSRGBColorSpace);
        else c.setHSL((hsl.h + hue + 1) % 1, Math.min(1, hsl.s * rich), Math.min(1, hsl.l * light), THREE.LinearSRGBColorSpace);
        seen.set(id, (out = [c.r * 255, c.g * 255, c.b * 255]));
      }
      px[i] = out[0]; px[i + 1] = out[1]; px[i + 2] = out[2];
    }
    g.putImageData(data, x * k, y * k);
  }
  const copy = new THREE.CanvasTexture(canvas); copy.flipY = map.flipY; copy.colorSpace = map.colorSpace; copy.wrapS = map.wrapS; copy.wrapT = map.wrapT; copy.anisotropy = 4;
  return copy;
}

function materials(hero, tint, source, costume) {
  const key = `${hero}|${tint}|${costume}`;
  if (!materialCache.has(key)) {
    const map = costume ? recolor(source.map, CLOTH[hero], COSTUMES[costume]) : source.map;
    map.anisotropy = 4;
    const shared = { map, alphaTest: 0.45 };
    const body = new THREE.MeshToonMaterial({ ...shared, gradientMap: ramp, side: THREE.DoubleSide, color: tint ?? 0xffffff });
    // Garis tepi: salinan model yang digembungkan sepanjang normal dan hanya sisi belakangnya digambar
    const line = new THREE.MeshBasicMaterial({ ...shared, side: THREE.BackSide, color: 0x4a2c3c });
    line.onBeforeCompile = (shader) => { shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + normalize(normal) * 0.0095;'); };
    materialCache.set(key, { body, line });
  }
  return materialCache.get(key);
}

/** Semua pelari memakai gerakan yang sama; hanya tinggi pinggulnya disesuaikan. */
function clips(assets, hero, model) {
  if (!clipCache.has(hero)) {
    const moves = assets.get('moves'), hip = model.getObjectByName('hips').position.y, ratio = hip / moves.scene.getObjectByName('hips').position.y;
    const list = moves.animations.map((source) => {
      const copy = source.clone();
      for (const track of copy.tracks) if (track.name === 'hips.position') track.values = track.values.map((v) => v * ratio);
      return copy;
    });
    list.push(slideClip(hip), climbClip(), poseClip(hip, hero));
    clipCache.set(hero, list);
  }
  return clipCache.get(hero);
}

/** Pose meluncur buatan sendiri: badan rebah ke belakang, satu kaki lurus ke depan. */
function slideClip(hip) {
  const pose = {
    hips: [-0.95, 0, 0], spine: [0.22, 0, 0], chest: [0.2, 0, 0], head: [0.45, 0, 0],
    leftUpperLeg: [-0.5, 0, 0.06], leftLowerLeg: [0.12, 0, 0], rightUpperLeg: [-1.35, 0, -0.1], rightLowerLeg: [1.75, 0, 0],
    leftUpperArm: [0.3, 0.5, -0.7], rightUpperArm: [-0.2, 0.9, 1.1], rightLowerArm: [0, 0.6, 0],
  };
  const tracks = Object.entries(pose).map(([bone, e]) => {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...e));
    return new THREE.QuaternionKeyframeTrack(`${bone}.quaternion`, [0, 1], [...q.toArray(), ...q.toArray()]);
  });
  tracks.push(new THREE.VectorKeyframeTrack('hips.position', [0, 1], [0, hip * 0.36, 0, 0, hip * 0.36, 0]));
  return new THREE.AnimationClip('Slide', 1, tracks);
}

/** Gerakan memanjat: tangan dan kaki bergantian menggapai. */
function climbClip() {
  const swing = (bone, a, b) => { const q = (e) => new THREE.Quaternion().setFromEuler(new THREE.Euler(...e)).toArray(); return new THREE.QuaternionKeyframeTrack(`${bone}.quaternion`, [0, 0.25, 0.5], [...q(a), ...q(b), ...q(a)]); };
  return new THREE.AnimationClip('Climb', 0.5, [
    swing('leftUpperArm', [0, -0.5, 1.35], [0, -0.9, 0.35]), swing('rightUpperArm', [0, 0.9, -0.35], [0, 0.5, -1.35]), swing('leftLowerArm', [0, -0.3, 0], [0, -1.2, 0.6]), swing('rightLowerArm', [0, 1.2, -0.6], [0, 0.3, 0]),
    swing('leftUpperLeg', [-0.3, 0, 0.1], [-1.5, 0, 0.3]), swing('rightUpperLeg', [-1.5, 0, -0.3], [-0.3, 0, -0.1]), swing('leftLowerLeg', [0.4, 0, 0], [1.6, 0, 0]), swing('rightLowerLeg', [1.6, 0, 0], [0.4, 0, 0]), swing('head', [-0.45, 0, 0], [-0.45, 0, 0]),
  ]);
}

const POSES = {
  luna: (k) => ({ hips: [0, -0.1, 0.05], spine: [0, 0.06, -0.06], head: [0, 0.1, -0.16 - k * 0.03], rightUpperArm: [0, -0.25, 0.72], rightLowerArm: [0, 0.35, 1.25], leftUpperArm: [0, -0.55, -0.72 - k * 0.04], leftLowerArm: [0, -0.75, 2.1], leftHand: [0, 0, 0.2], leftUpperLeg: [0.12, 0, 0.04], rightUpperLeg: [0.02, 0, -0.08], leftLowerLeg: [1.35 + k * 0.06, 0, 0], rightLowerLeg: [0.03, 0, 0], rightFoot: [0, -0.2, 0.05] }),
  raven: (k) => ({ hips: [0, 0.06, 0], spine: [-0.03, 0, 0], chest: [-0.05 - k * 0.03, 0, 0], head: [0.1, -0.06, 0.03], rightUpperArm: [0.1, 0.5, 0.98], rightLowerArm: [0, 1.9, 0.62], leftUpperArm: [0.1, -0.62, -0.92], leftLowerArm: [0, -1.9, -0.5], leftUpperLeg: [0, 0.15, 0.17], rightUpperLeg: [0, -0.15, -0.17], leftFoot: [0, 0.2, -0.15], rightFoot: [0, -0.2, 0.15] }),
  mira: (k) => ({ hips: [0, 0.16, -0.05], spine: [0, -0.06, 0.05], head: [0.02, 0.06, 0.1 + k * 0.02], rightUpperArm: [0, 0.45, 0.62], rightLowerArm: [0, 0.7, -2.25 - k * 0.04], leftUpperArm: [0, 0, -0.98 - k * 0.03], leftLowerArm: [0, -0.15, 0], leftHand: [0, 0, 0.2], leftUpperLeg: [-0.12, 0.05, -0.03], rightUpperLeg: [0.05, -0.1, -0.02], leftLowerLeg: [0.2, 0, 0], leftFoot: [0, 0.15, 0] }),
  kai: (k) => ({ hips: [0, -0.12, 0.04], spine: [0, 0.06, -0.04], chest: [-0.03 - k * 0.02, 0, 0], head: [0, 0.1, -0.08], leftUpperArm: [0, -0.35, 0.28 + k * 0.03], leftLowerArm: [0, -0.5, 2.0], leftHand: [0, 0, 0.5], rightUpperArm: [0.05, -0.2, 0.98], rightLowerArm: [0, 0.5, 0.62], leftUpperLeg: [-0.06, 0.2, 0.2], rightUpperLeg: [0, -0.1, -0.1], leftLowerLeg: [0.1, 0, 0], leftFoot: [0, 0.25, -0.15], rightFoot: [0, -0.15, 0.1] }),
  elly: (k) => ({ hips: [0, -0.1, 0.07], spine: [0, 0.08, -0.05], head: [0, -0.08, -0.17 - k * 0.03], leftUpperArm: [0, -0.8, 0.26 + k * 0.06], leftLowerArm: [0, -0.2, 0.1], leftHand: [-0.5, 0, 0.15 + k * 0.12], rightUpperArm: [0, 0.1, 0.85 + k * 0.04], rightLowerArm: [0, 0.35, -0.12], rightHand: [0, 0, -0.12], rightUpperLeg: [0, 0, -0.12], leftUpperLeg: [-0.05, 0.1, 0.18], leftLowerLeg: [0.5, 0, 0], rightFoot: [0, -0.15, 0.1] }),
};

/** Pose penyambut di lobi, khas untuk tiap pelari premium. */
function poseClip(hip, hero) {
  const pose = POSES[hero] ?? ((k) => ({
    hips: [0, 0.12, -0.05], spine: [0.02 + k * 0.015, -0.1, 0.06], chest: [-0.03 - k * 0.03, -0.12, 0.05], head: [-0.03 + k * 0.03, 0.14, 0.13 + k * 0.02],
    rightUpperArm: [0, 0.95 + k * 0.03, -0.2 - k * 0.05], rightLowerArm: [0, 0.22, -0.04], rightHand: [-0.5, 0.1, -0.2],
    leftUpperArm: [0.15, -0.25, -1.12 - k * 0.04], leftLowerArm: [0, -0.7, 2.25 + k * 0.05], leftHand: [0, 0, 0.25], leftUpperLeg: [-0.1, 0.1, 0.26], rightUpperLeg: [-0.22, -0.15, -0.34], leftLowerLeg: [0.12, 0, 0], rightLowerLeg: [0.18, 0, 0], leftFoot: [0, 0.3, -0.2], rightFoot: [0.03, -0.35, 0.28],
  })), low = POSES[hero] ? 0.985 : 0.945;
  const a = pose(0), b = pose(1), q = (e) => new THREE.Quaternion().setFromEuler(new THREE.Euler(...e)).toArray();
  const tracks = Object.keys(a).map((bone) => new THREE.QuaternionKeyframeTrack(`${bone}.quaternion`, [0, 1.1, 2.2], [...q(a[bone]), ...q(b[bone]), ...q(a[bone])]));
  tracks.push(new THREE.VectorKeyframeTrack('hips.position', [0, 1.1, 2.2], [0, hip * low, 0, 0, hip * (low - 0.01), 0, 0, hip * low, 0]));
  return new THREE.AnimationClip('Pose', 2.2, tracks);
}

function nameTag(name, kind, color) {
  const bot = kind === 'bot', mark = { bot: 'BOT', gm: 'GM', mod: 'MOD' }[kind];
  const canvas = document.createElement('canvas');
  canvas.width = 320; canvas.height = 72;
  const g = canvas.getContext('2d');
  g.font = '900 36px Nunito, sans-serif';
  const width = Math.min(310, g.measureText(name).width + (mark ? 92 : 44)), left = 160 - width / 2;
  g.lineJoin = 'round'; g.textBaseline = 'middle';
  if (!bot) { g.fillStyle = '#ffd23e'; g.beginPath(); g.roundRect(left, 8, width, 56, 20); g.fill(); }
  g.lineWidth = 9; g.strokeStyle = '#2b1740';
  if (bot) g.strokeText(name, left + 22, 38);
  g.fillStyle = bot ? '#ffffff' : '#4a2400';
  g.fillText(name, left + 22, 38);
  if (bot) { g.font = '900 21px Nunito, sans-serif'; g.lineWidth = 7; g.strokeText('BOT', left + width - 54, 40); g.fillStyle = color; g.fillText('BOT', left + width - 54, 40); }
  if (mark && !bot) { g.fillStyle = kind === 'gm' ? '#e2313f' : '#1f9d63'; g.beginPath(); g.roundRect(left + width - 64, 18, 54, 36, 11); g.fill(); g.font = '900 21px Nunito, sans-serif'; g.fillStyle = '#fff'; g.textAlign = 'center'; g.fillText(mark, left + width - 37, 38); }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthWrite: false, fog: false }));
  sprite.scale.set(2.2, 0.5, 1);
  sprite.position.y = 2.2;
  sprite.layers.set(1);
  return sprite;
}
