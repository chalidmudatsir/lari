import * as THREE from 'three';

const QUAD = new THREE.PlaneGeometry(2, 2), FLAT = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const VERTEX = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const pass = (uniforms, fragmentShader, extra = {}) => new THREE.ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false, ...extra });

const DEFAULT_GRADE = { lift: [0, 0, 0], gamma: [1, 1, 1], gain: [1, 1, 1], saturation: 1.1, contrast: 1.05, vignette: 0.18, bloom: 0.55 };
const DEFAULT_MIST = { density: 0.006, falloff: 0.1, floor: 0, shaft: 1, color: 0xffffff };

/**
 * Rantai pasca-proses dalam satu tempat:
 * adegan HDR -> kabut volumetrik (1/4 ukuran) -> bloom bertingkat -> gradasi warna ke layar.
 */
export class PostFX {
  constructor(renderer) {
    this.renderer = renderer;
    this.enabled = true; this.volumetric = true;
    const half = { type: THREE.HalfFloatType, depthBuffer: false };
    this.scene = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) });
    this.fog = [0, 1].map(() => new THREE.WebGLRenderTarget(4, 4, half));
    this.mips = Array.from({ length: 5 }, () => new THREE.WebGLRenderTarget(4, 4, half));
    this.ups = Array.from({ length: 4 }, () => new THREE.WebGLRenderTarget(4, 4, half));
    this.stage = new THREE.Scene();
    this.quad = new THREE.Mesh(QUAD); this.quad.frustumCulled = false;
    this.stage.add(this.quad);

    this.fogPass = pass({
      depth: { value: this.scene.depthTexture }, shadow: { value: null }, shadowMatrix: { value: new THREE.Matrix4() }, hasShadow: { value: 0 },
      unproject: { value: new THREE.Matrix4() }, eye: { value: new THREE.Vector3() }, sunDir: { value: new THREE.Vector3() }, sunColor: { value: new THREE.Color() }, tint: { value: new THREE.Color() },
      density: { value: 0 }, falloff: { value: 0 }, base: { value: 0 }, shaft: { value: 1 }, time: { value: 0 },
    }, `
      #include <common>
      #include <packing>
      varying vec2 vUv; uniform sampler2D depth, shadow; uniform mat4 shadowMatrix, unproject; uniform vec3 eye, sunDir, sunColor, tint;
      uniform float hasShadow, density, falloff, base, shaft, time;
      float noise3(vec3 p){ return 0.5 + 0.25 * (sin(p.x * 0.31 + time * 0.3) * sin(p.z * 0.27 - time * 0.2) + sin(p.y * 0.5 + p.x * 0.17 + time * 0.25)); }
      void main(){
        vec4 h = unproject * vec4(vUv * 2.0 - 1.0, texture2D(depth, vUv).x * 2.0 - 1.0, 1.0);
        vec3 ray = h.xyz / h.w - eye; float far = length(ray); ray /= far;
        float reach = min(far, 75.0), stepLength = reach / float(STEPS);
        float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        float mu = dot(ray, sunDir), phase = 0.35 + 0.9 * pow(0.5 + 0.5 * mu, 6.0);
        float clear = 1.0; vec3 glow = vec3(0.0);
        for (int i = 0; i < STEPS; i++) {
          vec3 p = eye + ray * (float(i) + jitter) * stepLength;
          float d = density * exp(-max(0.0, p.y - base) * falloff) * (0.55 + 0.9 * noise3(p));
          float lit = 1.0;
          if (hasShadow > 0.5) {
            vec4 s = shadowMatrix * vec4(p, 1.0); vec3 c = s.xyz / s.w;
            if (c.x > 0.01 && c.x < 0.99 && c.y > 0.01 && c.y < 0.99 && c.z < 1.0) lit = step(c.z - 0.002, unpackRGBAToDepth(texture2D(shadow, c.xy)));
          }
          float a = 1.0 - exp(-d * stepLength);
          glow += clear * a * (tint * 0.55 + sunColor * phase * lit * shaft); clear *= 1.0 - a;
        }
        gl_FragColor = vec4(glow, clear);
      }`, { defines: { STEPS: 16 } });
    this.blurPass = pass({ map: { value: null }, texel: { value: new THREE.Vector2() } }, `varying vec2 vUv; uniform sampler2D map; uniform vec2 texel;
      void main(){ vec4 c = texture2D(map, vUv) * 0.25; for (int i = 0; i < 4; i++) { vec2 o = i == 0 ? vec2(1.3, 0.5) : i == 1 ? vec2(-0.5, 1.3) : i == 2 ? vec2(-1.3, -0.5) : vec2(0.5, -1.3); c += texture2D(map, vUv + o * texel) * 0.1875; } gl_FragColor = c; }`);
    this.downPass = pass({ map: { value: null }, texel: { value: new THREE.Vector2() }, first: { value: 0 } }, `varying vec2 vUv; uniform sampler2D map; uniform vec2 texel; uniform float first;
      vec3 pick(vec2 o){ vec3 c = min(texture2D(map, vUv + o * texel).rgb, vec3(12.0)); if (first > 0.5) { float l = max(c.r, max(c.g, c.b)); float s = clamp(l - 0.86, 0.0, 0.4); s = s * s / 1.6; c *= max(s, l - 1.06) / max(l, 1e-4); c /= 1.0 + dot(c, vec3(0.2)); } return c; }
      void main(){ gl_FragColor = vec4(pick(vec2(0.0)) * 0.5 + (pick(vec2(-1.0, -1.0)) + pick(vec2(1.0, -1.0)) + pick(vec2(-1.0, 1.0)) + pick(vec2(1.0, 1.0))) * 0.125, 1.0); }`);
    this.upPass = pass({ map: { value: null }, wide: { value: null }, texel: { value: new THREE.Vector2() } }, `varying vec2 vUv; uniform sampler2D map, wide; uniform vec2 texel;
      void main(){ vec3 c = vec3(0.0); for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) c += texture2D(wide, vUv + vec2(x, y) * texel).rgb * (x == 0 ? 2.0 : 1.0) * (y == 0 ? 2.0 : 1.0); gl_FragColor = vec4(texture2D(map, vUv).rgb + c / 16.0 * 0.9, 1.0); }`);
    const v3 = () => ({ value: new THREE.Vector3() });
    this.gradePass = pass({
      map: { value: this.scene.texture }, glow: { value: this.ups[0].texture }, mist: { value: this.fog[1].texture }, misty: { value: 0 }, bloom: { value: 0 },
      lift: v3(), gamma: v3(), gain: v3(), saturation: { value: 1 }, contrast: { value: 1 }, vignette: { value: 0 }, aspect: { value: 1 },
    }, `varying vec2 vUv; uniform sampler2D map, glow, mist; uniform float misty, bloom, saturation, contrast, vignette, aspect; uniform vec3 lift, gamma, gain;
      vec3 shoulder(vec3 c){ vec3 over = max(c - 0.82, 0.0); return min(c, 0.82) + 0.18 * (1.0 - exp(-over / 0.18 * 0.62)); } // warna cerah tetap cerah, sorotan melunak
      void main(){
        vec3 c = texture2D(map, vUv).rgb;
        if (misty > 0.5) { vec4 m = texture2D(mist, vUv); c = c * m.a + m.rgb; }
        c += texture2D(glow, vUv).rgb * bloom;
        c = c * gain + lift * (1.0 - clamp(c, 0.0, 1.0));
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c = max(mix(vec3(l), c, saturation), 0.0);
        c = pow(c, 1.0 / gamma);
        c = max((c - 0.28) * contrast + 0.28, 0.0);
        vec2 q = (vUv - 0.5) * vec2(min(aspect, 1.6), 1.0); c *= 1.0 - vignette * smoothstep(0.25, 1.05, length(q) * 1.25);
        gl_FragColor = linearToOutputTexel(vec4(shoulder(c), 1.0));
        gl_FragColor.rgb += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0; // cegah garis gradasi
      }`);
    this.look({});
  }

  /** Nuansa tiap arena: gradasi warna dan kabut. */
  look({ grade = {}, mist = {} }) {
    const g = { ...DEFAULT_GRADE, ...grade }, m = { ...DEFAULT_MIST, ...mist }, u = this.gradePass.uniforms, f = this.fogPass.uniforms;
    u.lift.value.set(...g.lift); u.gamma.value.set(...g.gamma); u.gain.value.set(...g.gain);
    u.saturation.value = g.saturation; u.contrast.value = g.contrast; u.vignette.value = g.vignette; u.bloom.value = g.bloom;
    f.density.value = m.density; f.falloff.value = m.falloff; f.shaft.value = m.shaft; f.tint.value.set(m.color); this.mistFloor = m.floor;
  }

  setQuality({ post, volumetric, steps, samples }) {
    this.enabled = post; this.volumetric = volumetric;
    if (steps && this.fogPass.defines.STEPS !== steps) { this.fogPass.defines.STEPS = steps; this.fogPass.needsUpdate = true; }
    if (this.scene.samples !== samples) { this.scene.samples = samples; this.scene.dispose(); }
    this.gradePass.uniforms.misty.value = volumetric ? 1 : 0;
  }

  resize(w, h) {
    const set = (t, k) => t.setSize(Math.max(2, Math.floor(w / k)), Math.max(2, Math.floor(h / k)));
    this.scene.setSize(w, h);
    this.fog.forEach((t) => set(t, 4));
    this.mips.forEach((t, i) => set(t, 2 ** (i + 1)));
    this.ups.forEach((t, i) => set(t, 2 ** (i + 1)));
    this.gradePass.uniforms.aspect.value = w / h;
  }

  render(scene, camera, { sun, time = 0, ground = 0 }) {
    const { renderer } = this;
    if (!this.enabled) { renderer.setRenderTarget(null); renderer.render(scene, camera); return; }
    renderer.setRenderTarget(this.scene);
    renderer.clear();
    renderer.render(scene, camera);
    if (this.volumetric && sun) {
      const u = this.fogPass.uniforms, map = sun.castShadow && sun.shadow.map;
      u.unproject.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
      u.eye.value.setFromMatrixPosition(camera.matrixWorld);
      u.sunDir.value.subVectors(sun.position, sun.target.position).normalize();
      u.sunColor.value.copy(sun.color).multiplyScalar(sun.intensity * 0.42);
      u.shadow.value = map ? map.texture : null; u.hasShadow.value = map ? 1 : 0; u.shadowMatrix.value.copy(sun.shadow.matrix);
      u.base.value = ground + this.mistFloor; u.time.value = time;
      this.#draw(this.fogPass, this.fog[0]);
      this.#filter(this.blurPass, this.fog[0], this.fog[1]);
    }
    let from = this.scene;
    this.mips.forEach((to, i) => { this.downPass.uniforms.first.value = i ? 0 : 1; this.#filter(this.downPass, from, to); from = to; });
    for (let i = this.ups.length - 1; i >= 0; i--) {
      const wide = i === this.ups.length - 1 ? this.mips[i + 1] : this.ups[i + 1], u = this.upPass.uniforms;
      u.map.value = this.mips[i].texture; u.wide.value = wide.texture; u.texel.value.set(1 / wide.width, 1 / wide.height);
      this.#draw(this.upPass, this.ups[i]);
    }
    this.#draw(this.gradePass, null);
  }

  #filter(material, from, to) { material.uniforms.map.value = from.texture; material.uniforms.texel.value.set(1 / from.width, 1 / from.height); this.#draw(material, to); }
  #draw(material, target) { this.quad.material = material; this.renderer.setRenderTarget(target); this.renderer.render(this.stage, FLAT); }
}
