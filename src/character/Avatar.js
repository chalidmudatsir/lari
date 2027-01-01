import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { dress } from './Wardrobe.js';
import { Animator } from '../animation/Animator.js';

const clipCache = new Map(), materialCache = new Map();
const ramp = new THREE.DataTexture(new Uint8Array([196, 196, 206, 255, 244, 244, 246, 255, 255, 255, 255, 255]), 3, 1);
ramp.needsUpdate = true;

/** Wujud pelari: model anime, garis tepi, animasi, dan papan nama. Dipakai di lobi maupun di lintasan. */
export class Avatar {
  constructor(assets, scene, { hero, name, bot, tint, color, worn }) {
    this.root = new THREE.Group();
    this.tilt = new THREE.Group();
    this.tilt.position.y = 0.9;
    this.model = clone(assets.get(hero).scene);
    this.model.position.y = -0.9;
    let skin;
    this.model.traverse((o) => { if (o.isSkinnedMesh) skin = o; });
    const { body, line } = materials(hero, tint, skin.material);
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
    if (name) this.root.add((this.tag = nameTag(name, bot, color)));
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

function materials(hero, tint, source) {
  const key = `${hero}|${tint}`;
  if (!materialCache.has(key)) {
    const { map } = source;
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
    list.push(slideClip(hip), climbClip(), poseClip(hip));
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

/** Pose penyambut di lobi: tangan terulur ke depan, kepalan semangat, kuda-kuda lebar, napas pelan. */
function poseClip(hip) {
  const pose = (k) => ({
    hips: [0, 0.12, -0.05], spine: [0.02 + k * 0.015, -0.1, 0.06], chest: [-0.03 - k * 0.03, -0.12, 0.05], head: [-0.03 + k * 0.03, 0.14, 0.13 + k * 0.02],
    rightUpperArm: [0, 0.95 + k * 0.03, -0.2 - k * 0.05], rightLowerArm: [0, 0.22, -0.04], rightHand: [-0.5, 0.1, -0.2],
    leftUpperArm: [0.15, -0.25, -1.12 - k * 0.04], leftLowerArm: [0, -0.7, 2.25 + k * 0.05], leftHand: [0, 0, 0.25], leftUpperLeg: [-0.1, 0.1, 0.26], rightUpperLeg: [-0.22, -0.15, -0.34], leftLowerLeg: [0.12, 0, 0], rightLowerLeg: [0.18, 0, 0], leftFoot: [0, 0.3, -0.2], rightFoot: [0.03, -0.35, 0.28],
  });
  const a = pose(0), b = pose(1), q = (e) => new THREE.Quaternion().setFromEuler(new THREE.Euler(...e)).toArray();
  const tracks = Object.keys(a).map((bone) => new THREE.QuaternionKeyframeTrack(`${bone}.quaternion`, [0, 1.1, 2.2], [...q(a[bone]), ...q(b[bone]), ...q(a[bone])]));
  tracks.push(new THREE.VectorKeyframeTrack('hips.position', [0, 1.1, 2.2], [0, hip * 0.945, 0, 0, hip * 0.935, 0, 0, hip * 0.945, 0]));
  return new THREE.AnimationClip('Pose', 2.2, tracks);
}

function nameTag(name, bot, color) {
  const canvas = document.createElement('canvas');
  canvas.width = 320; canvas.height = 72;
  const g = canvas.getContext('2d');
  g.font = '900 36px Nunito, sans-serif';
  const width = Math.min(310, g.measureText(name).width + (bot ? 88 : 44)), left = 160 - width / 2;
  g.lineJoin = 'round'; g.textBaseline = 'middle';
  if (!bot) { g.fillStyle = '#ffd23e'; g.beginPath(); g.roundRect(left, 8, width, 56, 20); g.fill(); }
  g.lineWidth = 9; g.strokeStyle = '#2b1740';
  if (bot) g.strokeText(name, left + 22, 38);
  g.fillStyle = bot ? '#ffffff' : '#4a2400';
  g.fillText(name, left + 22, 38);
  if (bot) { g.font = '900 21px Nunito, sans-serif'; g.lineWidth = 7; g.strokeText('BOT', left + width - 54, 40); g.fillStyle = color; g.fillText('BOT', left + width - 54, 40); }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthWrite: false, fog: false }));
  sprite.scale.set(2.2, 0.5, 1);
  sprite.position.y = 2.2;
  sprite.layers.set(1);
  return sprite;
}
