import * as THREE from 'three';
import { Avatar } from '../character/Avatar.js';
import { THEMES } from '../maps/themes.js';
import { cloudSea, tower } from '../maps/CastleScenery.js';

const LANE = 1.75, LENGTH = 15, HEIGHT = 400;

/** Ruang balap: delapan jalur di atas awan, pelari berjajar, dan papan peta. */
export class Lobby {
  constructor(scene, assets) {
    this.assets = assets;
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.position.y = HEIGHT;
    this.group.visible = false;
    scene.add(this.group);
    this.avatars = [];
    this.lanes = [];
    this.focus = new THREE.Vector3(0, HEIGHT, 0);
    this.#build();
  }

  #build() {
    const g = this.group;
    for (let i = 0; i < 8; i++) {
      const textures = { wait: laneTexture(String(i + 1), i % 2 ? '#1f9c93' : '#27aea3', '#ffffff66'), ready: laneTexture('SIAP', '#e2393f', '#ffffff') };
      const lane = new THREE.Mesh(new THREE.PlaneGeometry(LANE - 0.06, LENGTH), new THREE.MeshLambertMaterial({ map: textures.wait }));
      lane.rotation.x = -Math.PI / 2;
      lane.position.set((i - 3.5) * LANE, 0.02, LENGTH / 2 - 3.2);
      lane.receiveShadow = true;
      g.add(lane);
      this.lanes.push({ lane, textures });
    }
    const base = new THREE.Mesh(new THREE.BoxGeometry(LANE * 8 + 0.5, 1.2, LENGTH + 0.5), THEMES.castle().cream);
    base.position.set(0, -0.6, LENGTH / 2 - 3.2);
    base.receiveShadow = true;
    g.add(base);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 9; i++) for (let k = 0; k < 2; k++) { const o = this.assets.clone('grass', 3.6); o.position.set(side * (LANE * 4 + 0.6 + k * 0.7), -0.25, i * 1.75 - 2.4 + k * 0.8); o.rotation.y = i * 1.3 + k; g.add(o); }
      [[12, -9, 0.42, 9], [18, -17, 0.62, 14], [28, -22, 0.9, 20]].forEach(([x, z, s, h], n) => { const t = tower(h, 3, n + (side > 0 ? 1 : 0)); t.scale.setScalar(s); t.position.set(side * x, -6, z); g.add(t); });
    }
    // Papan peta
    const frame = new THREE.Mesh(new THREE.BoxGeometry(9.1, 5.5, 0.35), THEMES.castle().gold);
    frame.position.set(0, 5.35, -5.2);
    this.screen = new THREE.Mesh(new THREE.PlaneGeometry(8.5, 4.9), new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }));
    this.screen.position.set(0, 5.35, -5.01);
    g.add(frame, this.screen);
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 6, 10), THEMES.castle().goldDark);
      post.position.set(side * 3.9, 1.2, -5.3); post.castShadow = true;
      g.add(post);
    }
    g.add(cloudSea(Array.from({ length: 90 }, (_, i) => { const a = i * 2.399, r = 15 + (i % 30) * 2.6; return [Math.cos(a) * r, -8 - (i % 4), Math.sin(a) * r - 12, 3.5 + (i % 7) * 0.9]; })));
  }

  /** Gambar papan diambil langsung dari peta aslinya. */
  setPreview(renderer, scene, world) {
    this.target ??= new THREE.WebGLRenderTarget(960, 554, { type: THREE.HalfFloatType, samples: 4 });
    const camera = new THREE.PerspectiveCamera(58, 960 / 554, 0.1, 700), shown = this.group.visible;
    camera.position.set(12, 11, -7);
    camera.lookAt(-2, 3.5, 40);
    this.group.visible = false; world.visible = true;
    world.render(1, 0, new THREE.Vector3(0, 0, 20));
    renderer.setRenderTarget(this.target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    this.group.visible = shown; world.visible = false;
    this.screen.material.map = this.target.texture;
    this.screen.material.needsUpdate = true;
  }

  /** Tiap pelari di daftar membawa nomor jalurnya sendiri di `lane`. */
  show(roster) {
    this.group.visible = true;
    this.clear();
    roster.forEach((look, i) => this.#seat(look, i));
  }

  join(look) { const i = this.avatars.length; this.#seat(look, i); this.avatars[i].hop = 1; }
  leave(i) { this.avatars.splice(i, 1)[0].dispose(); }

  #seat(look, i) {
    const { lane } = look;
    const avatar = new Avatar(this.assets, this.group, look);
    avatar.root.position.set((lane - 3.5) * LANE, 0.04, lane % 2 ? 0.5 : -0.7);
    avatar.tag.position.y = lane % 2 ? 2.15 : 2.6;
    avatar.tag.scale.multiplyScalar(wideScreen() ? 1.35 : 1);
    avatar.lane = lane;
    avatar.base = avatar.root.position.y;
    avatar.hop = 0;
    avatar.animator.mixer.setTime(i * 0.7);
    this.avatars[i] = avatar;
  }

  /** Ganti penampilan pemain tanpa menyusun ulang yang lain. */
  replacePlayer(look) {
    this.avatars[0].dispose();
    this.#seat(look, 0);
    this.avatars[0].hop = 1;
  }

  ready(i, on) {
    const a = this.avatars[i], { lane, textures } = this.lanes[a.lane];
    lane.material.map = on ? textures.ready : textures.wait;
    if (on) { a.hop = 1; a.animator.play('cheer', 0.2); a.until = 1.6; } else { a.animator.play('idle', 0.2); a.until = 0; }
  }

  emote(i, state) { const a = this.avatars[i]; a.animator.play(state, 0.2); a.until = state === 'sit' ? 5 : 2; if (state !== 'sit') a.hop = 1; }

  hide() { this.group.visible = false; this.clear(); }

  clear() {
    for (const a of this.avatars) a.dispose();
    this.avatars = [];
    for (const { lane, textures } of this.lanes) lane.material.map = textures.wait;
  }

  update(dt) {
    for (const a of this.avatars) {
      a.hop = Math.max(0, a.hop - dt * 2.4);
      a.root.position.y = a.base + Math.sin(a.hop * Math.PI) * 0.55;
      if (a.until > 0 && (a.until -= dt) <= 0) a.animator.play('idle', 0.25);
      a.animator.update(dt, 0);
      a.flap((a.time = (a.time ?? 0) + dt), false);
    }
  }

  /** Kamera lobi: semua jalur di layar lebar, lebih dekat ke pemain di layar tegak. */
  frame(camera, time, dt, reduced) {
    const portrait = camera.aspect < 0.8, sway = reduced ? 0 : Math.sin(time * 0.3);
    const goal = portrait ? new THREE.Vector3(-0.9 + sway * 1.1, HEIGHT + 3.9, 15.5) : new THREE.Vector3(sway * 0.8, HEIGHT + 2.9, 11.6);
    camera.position.lerp(goal, 1 - Math.exp(-dt * 5));
    camera.lookAt(portrait ? -0.9 + sway * 0.7 : 0, HEIGHT + (portrait ? -0.3 : innerHeight < 480 ? 0.2 : 0.9), -2);
    camera.fov = THREE.MathUtils.damp(camera.fov, portrait ? 60 : 50, 6, dt);
    camera.updateProjectionMatrix();
  }
}

const wideScreen = () => innerWidth > innerHeight;

function laneTexture(text, background, ink) {
  const canvas = document.createElement('canvas');
  canvas.width = 128; canvas.height = 1024;
  const g = canvas.getContext('2d');
  g.fillStyle = background; g.fillRect(0, 0, 128, 1024);
  g.fillStyle = '#fff8e4'; g.fillRect(0, 0, 5, 1024); g.fillRect(123, 0, 5, 1024);
  g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle';
  if (text.length > 1) { g.font = 'italic 800 118px Kanit, sans-serif'; [...text].forEach((ch, i) => g.fillText(ch, 64, 430 + i * 128)); }
  else { g.font = 'italic 800 150px Kanit, sans-serif'; g.fillText(text, 64, 560); }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  return map;
}
