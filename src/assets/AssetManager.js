import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { CATALOG } from './catalog.js';

const LOCAL_BASE = new URL('./assets/', document.baseURI).href;

/** Memuat GLB/GLTF sekali, menyimpannya di cache, dan membuat salinan atau instance. */
export class AssetManager {
  constructor() {
    this.cache = new Map();
    // Host yang tidak bisa menyajikan .glb/.bin dapat memetakan URL aset ke blob lewat peta ini.
    const manager = new THREE.LoadingManager();
    manager.setURLModifier((url) => globalThis.RUNIVERSE_URLS?.[url] ?? url);
    this.loader = new GLTFLoader(manager);
    // Tekstur dimuat lewat <img>, bukan fetch(blob:), supaya lolos CSP yang ketat.
    this.loader.register((parser) => {
      parser.textureLoader = new THREE.TextureLoader(parser.options.manager);
      return { name: 'RUNIVERSE_image_textures' };
    });
  }

  /** Lazy load: unduhan hanya terjadi pada permintaan pertama. */
  load(name) {
    if (!this.cache.has(name)) {
      const entry = CATALOG[name];
      if (!entry) throw new Error(`Aset tidak dikenal: ${name}`);
      // Edisi kemasan menyiapkan berkas besar sesaat sebelum dipakai
      const job = Promise.resolve(globalThis.RUNIVERSE_FETCH?.(entry.local))
        .then(() => this.loader.loadAsync(LOCAL_BASE + entry.local))
        .catch((error) => {
          if (!entry.cdn) throw error;
          console.warn(`Aset lokal ${name} gagal, mencoba jsDelivr`, error);
          return this.loader.loadAsync(entry.cdn);
        })
        .then((gltf) => this.#prepare(gltf));
      job.catch(() => this.cache.delete(name));
      this.cache.set(name, job);
    }
    return this.cache.get(name);
  }

  async loadAll(names, onProgress = () => {}) {
    let done = 0;
    const loaded = {};
    await Promise.all(names.map(async (name) => {
      loaded[name] = await this.load(name);
      onProgress(++done / names.length);
    }));
    this.ready = { ...this.ready, ...loaded };
    return loaded;
  }

  /** Ambil aset yang sudah dimuat. */
  get(name) {
    const gltf = this.ready?.[name];
    if (!gltf) throw new Error(`Aset ${name} belum dimuat`);
    return gltf;
  }

  /** Salinan mandiri untuk benda yang bergerak sendiri. */
  clone(name, scale = 1) {
    const object = this.get(name).scene.clone(true);
    object.scale.setScalar(scale);
    return object;
  }

  /**
   * Banyak benda sejenis menjadi InstancedMesh, dipecah per sel
   * supaya frustum culling tetap bekerja.
   */
  instances(name, matrices, { cell = 80, cast = true, receive = true } = {}) {
    const group = new THREE.Group();
    group.name = `instances:${name}`;
    const source = this.get(name).scene;
    source.updateMatrixWorld(true);
    const cells = new Map();
    for (const matrix of matrices) {
      const key = `${Math.floor(matrix.elements[12] / cell)}|${Math.floor(matrix.elements[14] / cell)}`;
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(matrix);
    }
    const combined = new THREE.Matrix4();
    source.traverse((part) => {
      if (!part.isMesh) return;
      for (const list of cells.values()) {
        const mesh = new THREE.InstancedMesh(part.geometry, part.material, list.length);
        list.forEach((matrix, i) => mesh.setMatrixAt(i, combined.multiplyMatrices(matrix, part.matrixWorld)));
        mesh.castShadow = cast;
        mesh.receiveShadow = receive;
        mesh.computeBoundingSphere();
        group.add(mesh);
      }
    });
    return group;
  }

  #prepare(gltf) {
    gltf.scene.traverse((part) => {
      if (!part.isMesh) return;
      part.castShadow = true;
      part.receiveShadow = true;
      const material = part.material;
      material.metalness = 0;
      material.roughness = Math.max(material.roughness ?? 1, 0.75);
      if (material.map) material.map.anisotropy = 4;
    });
    return gltf;
  }
}
