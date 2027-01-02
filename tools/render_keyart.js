// Dijalankan di konsol peramban saat gim terbuka. Menggambar bahan layar pembuka dari model gim sendiri.
export async function heroes({ THREE, Avatar, assets, renderer, list, width, height, eye, target, fov }) {
  await assets.loadAll(list.map((h) => h.hero));
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(fov, width / height, 0.05, 50), sun = new THREE.DirectionalLight(0xfff0d8, 2.1), rim = new THREE.DirectionalLight(0xffb46a, 2.6);
  sun.position.set(3, 4, 6); rim.position.set(-4, 3, -5); camera.layers.enable(1); camera.position.set(...eye); camera.lookAt(...target);
  scene.add(new THREE.HemisphereLight(0xfff4ff, 0xb98cff, 1.35), sun, rim);
  for (const h of list) {
    const a = new Avatar(assets, scene, { hero: h.hero, worn: h.worn ?? {} });
    a.animator.play(h.clip ?? 'run', 0); a.animator.update(h.at, 9.5); a.root.position.set(...h.pos); a.root.rotation.set(h.pitch ?? 0, h.turn ?? 0, h.roll ?? 0, 'YXZ'); a.flap(1, false);
    a.model.getObjectByName('head').rotateX(h.lift ?? 0); // angkat wajah ke arah kamera
    for (const [bone, e] of Object.entries(h.pose ?? {})) a.model.getObjectByName(bone).quaternion.setFromEuler(new THREE.Euler(...e));
  }
  const rt = new THREE.WebGLRenderTarget(width, height, { samples: 4, colorSpace: THREE.SRGBColorSpace }), px = new Uint8Array(width * height * 4);
  renderer.setClearColor(0, 0); renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, camera); renderer.readRenderTargetPixels(rt, 0, 0, width, height, px); renderer.setRenderTarget(null);
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = width; c.height = height; const im = g.createImageData(width, height);
  const gamma = (v) => 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) { const f = ((height - 1 - y) * width + x) * 4, t = (y * width + x) * 4, al = px[f + 3] / 255; for (let k = 0; k < 3; k++) im.data[t + k] = al ? gamma(Math.min(1, px[f + k] / 255 / al)) : 0; im.data[t + 3] = px[f + 3]; }
  g.putImageData(im, 0, 0); return c.toDataURL();
}
