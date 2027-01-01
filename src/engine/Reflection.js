import * as THREE from 'three';

/** Uniform bersama untuk semua lantai mengilap. */
export const MIRROR = { reflection: { value: null }, mirrorMatrix: { value: new THREE.Matrix4() }, mirrorHeight: { value: 0 }, mirrorPower: { value: 0 } };
const floors = new Set();

/** Jadikan bahan standar memantul. Kekuatan mengikuti kekasaran, jadi karpet tetap kusam dan marmer berkilau. */
export function reflective(material) {
  material.userData.mirror = true;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, MIRROR);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMirror;').replace('#include <project_vertex>', '#include <project_vertex>\nvMirror = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMirror; uniform sampler2D reflection; uniform mat4 mirrorMatrix; uniform float mirrorHeight, mirrorPower;')
      .replace('#include <opaque_fragment>', `
        if (mirrorPower > 0.0) {
          vec4 mp = mirrorMatrix * vec4(vMirror.x, mirrorHeight, vMirror.z, 1.0);
          vec2 wobble = (normal - normalize(vNormal)).xy * 0.05;
          vec2 muv = clamp(mp.xy / mp.w + wobble, 0.002, 0.998);
          float blur = roughnessFactor * 0.02;
          vec3 mirror = (texture2D(reflection, muv).rgb * 2.0 + texture2D(reflection, muv + vec2(blur, blur)).rgb + texture2D(reflection, muv - vec2(blur, -blur)).rgb) * 0.25;
          float gloss = pow(clamp(1.0 - roughnessFactor, 0.0, 1.0), 1.6);
          float grazing = 0.24 + 0.76 * pow(1.0 - clamp(dot(normalize(vViewPosition), normalize(vNormal)), 0.0, 1.0), 2.5);
          float level = 1.0 - smoothstep(0.06, 0.5, abs(vMirror.y - mirrorHeight));
          outgoingLight = mix(outgoingLight, mirror * (0.5 + 0.5 * diffuseColor.rgb), gloss * grazing * level * mirrorPower);
        }
        #include <opaque_fragment>`);
  };
  return material;
}
export const addFloor = (mesh) => { floors.add(mesh); return mesh; };
export const clearFloors = () => floors.clear();

/** Pantulan planar: adegan digambar sekali lagi dari kamera yang dicerminkan di bidang lantai. */
export class PlanarReflection {
  constructor(renderer) {
    this.renderer = renderer;
    this.target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: false });
    this.camera = new THREE.PerspectiveCamera();
    this.plane = new THREE.Plane(); this.clip = new THREE.Vector4(); this.q = new THREE.Vector4();
    this.look = new THREE.Vector3();
    MIRROR.reflection.value = this.target.texture;
  }

  resize(w, h, scale) { this.target.setSize(Math.max(4, Math.round(w * scale)), Math.max(4, Math.round(h * scale))); }

  update(scene, camera, height) {
    const c = this.camera, { renderer } = this;
    if (camera.position.y <= height + 0.05) { MIRROR.mirrorPower.value = 0; return; }
    camera.updateMatrixWorld();
    camera.getWorldDirection(this.look);
    c.position.set(camera.position.x, 2 * height - camera.position.y, camera.position.z);
    c.up.set(0, 1, 0);
    c.lookAt(c.position.x + this.look.x, c.position.y - this.look.y, c.position.z + this.look.z);
    c.projectionMatrix.copy(camera.projectionMatrix);
    c.far = camera.far;
    c.updateMatrixWorld();
    MIRROR.mirrorMatrix.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    MIRROR.mirrorHeight.value = height;
    // Bidang potong miring: yang berada di bawah lantai tidak ikut terpantul
    this.plane.setComponents(0, 1, 0, -height - 0.02).applyMatrix4(c.matrixWorldInverse);
    const p = c.projectionMatrix.elements, { clip, q, plane } = this;
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    q.set((Math.sign(clip.x) + p[8]) / p[0], (Math.sign(clip.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]);
    clip.multiplyScalar(2 / clip.dot(q));
    p[2] = clip.x; p[6] = clip.y; p[10] = clip.z + 1; p[14] = clip.w;
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();

    const shown = [...floors].filter((f) => f.visible), auto = renderer.shadowMap.autoUpdate, before = renderer.getRenderTarget();
    for (const f of shown) f.visible = false;
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(scene, c);
    renderer.setRenderTarget(before);
    renderer.shadowMap.autoUpdate = auto;
    for (const f of shown) f.visible = true;
  }
}
