import * as THREE from 'three';
import { Avatar } from '../character/Avatar.js';
import { showpiece } from '../character/Wardrobe.js';

const SIZE = 192;

/** Foto kecil pelari dan barang untuk menu, digambar langsung dari model 3D-nya. */
export class Snapshots {
  constructor(renderer, assets) {
    Object.assign(this, { renderer, assets, cache: new Map() });
    this.target = new THREE.WebGLRenderTarget(SIZE, SIZE, { samples: 4 });
    this.scene = new THREE.Scene();
    const key = new THREE.DirectionalLight(0xfff4e0, 2); key.position.set(2, 4, 5);
    const back = new THREE.DirectionalLight(0xffffff, 1.4); back.position.set(-2, 3, -5);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0xcdb8ff, 1.5), key, back);
    this.camera = new THREE.PerspectiveCamera(26, 1, 0.05, 30);
    this.camera.layers.enable(1);
  }

  hero(id) {
    return this.#once(`hero-${id}`, () => {
      const avatar = new Avatar(this.assets, this.scene, { hero: id });
      avatar.animator.update(0.4, 0);
      avatar.root.updateMatrixWorld(true);
      const head = avatar.model.getObjectByName('head').getWorldPosition(new THREE.Vector3());
      this.camera.position.set(0.4, head.y + 0.22, 1.95);
      this.camera.lookAt(0, head.y + 0.15, 0);
      const url = this.#shoot();
      avatar.dispose();
      return url;
    });
  }

  item(item) {
    return this.#once(item.id, () => {
      if (item.slot === 'trail') return dots(item.colors);
      const piece = showpiece(item.id), box = new THREE.Box3().setFromObject(piece), c = box.getCenter(new THREE.Vector3()), r = box.getSize(new THREE.Vector3()).length() / 2;
      this.scene.add(piece);
      const side = item.slot === 'back' ? -1 : 1;
      this.camera.position.set(c.x + r * 0.9, c.y + r * 1.1, c.z + side * r * 4.1);
      this.camera.lookAt(c);
      const url = this.#shoot();
      piece.removeFromParent();
      return url;
    });
  }

  #once(key, make) { if (!this.cache.has(key)) this.cache.set(key, make()); return this.cache.get(key); }

  #shoot() {
    const { renderer } = this, colour = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha(), pixels = new Uint8Array(SIZE * SIZE * 4);
    renderer.setClearColor(0, 0);
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(this.scene, this.camera);
    renderer.readRenderTargetPixels(this.target, 0, 0, SIZE, SIZE, pixels);
    renderer.setRenderTarget(null);
    renderer.setClearColor(colour, alpha);
    const canvas = document.createElement('canvas'), g = canvas.getContext('2d'), image = g.createImageData(SIZE, SIZE);
    canvas.width = canvas.height = SIZE;
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
      const from = ((SIZE - 1 - y) * SIZE + x) * 4, to = (y * SIZE + x) * 4, a = pixels[from + 3] / 255;
      for (let k = 0; k < 3; k++) image.data[to + k] = a ? GAMMA[Math.min(255, Math.round(pixels[from + k] / a))] : 0;
      image.data[to + 3] = pixels[from + 3];
    }
    g.putImageData(image, 0, 0);
    return canvas.toDataURL();
  }
}

/** Hasil render linear, sedangkan gambar halaman memakai sRGB. */
const GAMMA = Uint8Array.from({ length: 256 }, (_, i) => { const v = i / 255; return Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)); });

function dots(colors) {
  const canvas = document.createElement('canvas'), g = canvas.getContext('2d');
  canvas.width = canvas.height = SIZE;
  for (let i = 0; i < 8; i++) { const k = i / 7; g.fillStyle = `#${colors[i % colors.length].toString(16).padStart(6, '0')}`; g.beginPath(); g.arc(26 + k * 132, 140 - Math.sin(k * 2.6) * 72, 9 + k * 17, 0, 7); g.fill(); }
  return canvas.toDataURL();
}
