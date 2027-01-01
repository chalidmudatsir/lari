import * as THREE from 'three';

/** Object pool: partikel debu dipakai ulang dalam satu InstancedMesh. */
export class ParticlePool {
  constructor(assets, scene, size = 48) {
    let source;
    assets.get('dust').scene.traverse((o) => { if (o.isMesh) source ??= o; });
    const material = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.25, roughness: 1 });
    this.mesh = new THREE.InstancedMesh(source.geometry, material, size);
    this.mesh.frustumCulled = false;
    this.items = Array.from({ length: size }, () => ({ life: 0, span: 1, size: 1, p: new THREE.Vector3(), v: new THREE.Vector3() }));
    this.cursor = 0;
    this.tone = new THREE.Color();
    for (let i = 0; i < size; i++) this.mesh.setColorAt(i, this.tone.setHex(0xffffff));
    this.dummy = new THREE.Object3D();
    scene.add(this.mesh);
    this.update(0);
  }

  burst(position, count = 8, { speed = 3, size = 1, lift = 2, color = 0xffffff } = {}) {
    for (let i = 0; i < count; i++) {
      const item = this.items[this.cursor++ % this.items.length];
      this.mesh.setColorAt((this.cursor - 1) % this.items.length, this.tone.setHex(color));
      const angle = Math.random() * Math.PI * 2;
      item.life = item.span = 0.35 + Math.random() * 0.3;
      item.size = size * (0.6 + Math.random() * 0.7);
      item.p.copy(position).add({ x: 0, y: 0.12, z: 0 });
      item.v.set(Math.cos(angle) * speed * Math.random(), Math.random() * lift, Math.sin(angle) * speed * Math.random());
    }
  }

  update(dt) {
    this.items.forEach((item, i) => {
      item.life = Math.max(0, item.life - dt);
      item.p.addScaledVector(item.v, dt);
      item.v.multiplyScalar(1 - Math.min(1, dt * 3));
      this.dummy.position.copy(item.p);
      this.dummy.rotation.y = i;
      this.dummy.scale.setScalar(item.life > 0 ? item.size * (item.life / item.span) : 0);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}
