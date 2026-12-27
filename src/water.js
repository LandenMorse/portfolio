// The underwater look: material patches (caustics, sway, swimming), sea floor,
// backdrop, light shafts, bubbles and drifting specks.
import * as THREE from 'three';

export const uTime = { value: 0 };
export const FOG = new THREE.Color('#1f6fb4');
export const rand = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));

export function canvasTexture(w, h, draw, srgb = true) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// A tileable web of light: distance to the border between random cells.
function causticTexture(size = 256, cells = 26) {
  const pts = Array.from({ length: cells }, () => [Math.random(), Math.random()]);
  const data = new Uint8Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let a = 9, b = 9;
    for (const [px, py] of pts) {
      let dx = Math.abs(x / size - px), dy = Math.abs(y / size - py);
      dx = Math.min(dx, 1 - dx); dy = Math.min(dy, 1 - dy);
      const d = Math.hypot(dx, dy);
      if (d < a) { b = a; a = d; } else if (d < b) b = d;
    }
    data[y * size + x] = 255 * Math.max(0, 1 - (b - a) * 9) ** 2;
  }
  const t = new THREE.DataTexture(data, size, size, THREE.RedFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}
const uCaustic = { value: null };

/**
 * Patch a built-in material for life underwater.
 * motion: optional GLSL run on `transformed` (has uTime, and per-instance `seed`).
 */
export function wet(mat, { motion = '', uniforms = {}, caustic = 0.55 } = {}) {
  uCaustic.value ??= causticTexture();
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime, uCaustic }, uniforms);
    const decl = Object.keys(uniforms).map((k) => `uniform float ${k};`).join('');
    s.vertexShader = `uniform float uTime; varying vec3 vWet; ${decl}\n${s.vertexShader}`
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          float seed = float(gl_InstanceID) * 1.618;
        #else
          float seed = 0.0;
        #endif
        ${motion}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 wetP = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          wetP = instanceMatrix * wetP;
        #endif
        vWet = (modelMatrix * wetP).xyz;`);
    s.fragmentShader = `uniform float uTime; uniform sampler2D uCaustic; varying vec3 vWet;\n${s.fragmentShader}`
      .replace('#include <opaque_fragment>', `
        float up = clamp(dot(normalize(normal), normalize((viewMatrix * vec4(0.15, 1.0, 0.3, 0.0)).xyz)) + 0.15, 0.0, 1.0);
        vec2 cuv = vWet.xz * 0.11 + vWet.y * 0.03;
        float c1 = texture2D(uCaustic, cuv + vec2(uTime * 0.013, uTime * 0.009)).r;
        float c2 = texture2D(uCaustic, cuv * 1.23 - vec2(uTime * 0.011, -uTime * 0.014)).r;
        outgoingLight += diffuseColor.rgb * vec3(0.75, 1.0, 1.0) * min(c1, c2) * up * ${(caustic * 3).toFixed(2)};
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => motion + caustic;
  return mat;
}

/** glTF materials become shiny Phong: the plasticky highlight of a turn-of-the-century render. */
export function retro(src, opts = {}) {
  const { shininess = 38, specular = '#5b7686', ...rest } = opts;
  return wet(new THREE.MeshPhongMaterial({
    map: src.map ?? null, normalMap: src.normalMap ?? null,
    normalScale: src.normalScale?.clone() ?? new THREE.Vector2(1, 1),
    vertexColors: src.vertexColors, shininess, specular,
  }), rest);
}

export const groundY = (x, z) =>
  0.32 * Math.sin(x * 0.21 + 1.3) * Math.cos(z * 0.17) + 0.16 * Math.sin(x * 0.5 + z * 0.4)
  + Math.max(0, -z - 9) * 0.05 + Math.max(0, Math.abs(x) - 15) * 0.06;

export function seaFloor() {
  const g = new THREE.PlaneGeometry(130, 90, 150, 110).rotateX(-Math.PI / 2).translate(0, 0, -14);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, groundY(p.getX(i), p.getZ(i)));
  g.computeVertexNormals();
  const N = 256;
  const height = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = (x / N) * Math.PI * 2, v = (y / N) * Math.PI * 2;
    height[y * N + x] = Math.sin(v * 9 + Math.sin(u * 2) * 1.3 + Math.sin(u * 5 + v) * 0.35) * 0.5 + rand(-0.22, 0.22);
  }
  const map = canvasTexture(N, N, (c) => {
    const im = c.createImageData(N, N);
    height.forEach((h, i) => {
      const k = 1 + h * 0.05 + rand(-0.06, 0.06);
      im.data.set([176 * k, 180 * k, 170 * k, 255], i * 4);
    });
    c.putImageData(im, 0, 0);
  });
  const normalMap = canvasTexture(N, N, (c) => {
    const im = c.createImageData(N, N);
    const at = (x, y) => height[((y + N) % N) * N + ((x + N) % N)];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const dx = (at(x - 1, y) - at(x + 1, y)) * 0.8, dy = (at(x, y + 1) - at(x, y - 1)) * 1.4;
      const l = Math.hypot(dx, dy, 1);
      im.data.set([(dx / l * 0.5 + 0.5) * 255, (dy / l * 0.5 + 0.5) * 255, (0.5 / l + 0.5) * 255, 255], (y * N + x) * 4);
    }
    c.putImageData(im, 0, 0);
  }, false);
  for (const t of [map, normalMap]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(26, 18); t.anisotropy = 8; }
  const m = new THREE.Mesh(g, wet(new THREE.MeshPhongMaterial({ map, normalMap, normalScale: new THREE.Vector2(0.5, 0.5), shininess: 8, specular: '#223' }), { caustic: 0.34 }));
  m.receiveShadow = true;
  return m;
}

export function backdrop() {
  return new THREE.Mesh(new THREE.SphereGeometry(90, 32, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uTime, fogColor: { value: FOG } },
    vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 d; uniform vec3 fogColor; uniform float uTime;
      void main(){
        vec3 n = normalize(d);
        vec3 mid = vec3(0.004, 0.085, 0.29), top = vec3(0.012, 0.20, 0.52);
        vec3 c = mix(fogColor, mid, smoothstep(0.0, 0.30, n.y));
        c = mix(c, top, smoothstep(0.42, 0.95, n.y));
        float glow = smoothstep(0.80, 1.0, dot(n, normalize(vec3(0.15, 0.62, -0.75))));
        c += vec3(0.02, 0.13, 0.20) * glow;
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  }));
}

export function lightShafts() {
  const g = new THREE.Group();
  const tex = canvasTexture(64, 256, (c, w, h) => {
    const v = c.createLinearGradient(0, 0, 0, h);
    v.addColorStop(0, 'rgba(255,255,255,.9)'); v.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = v; c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = 'destination-in';
    const s = c.createLinearGradient(0, 0, w, 0);
    s.addColorStop(0, 'rgba(0,0,0,0)'); s.addColorStop(0.5, '#000'); s.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = s; c.fillRect(0, 0, w, h);
  });
  for (let i = 0; i < 8; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(rand(1.6, 4), 26), new THREE.MeshBasicMaterial({
      map: tex, transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, color: '#8fd6ff',
    }));
    m.position.set(-15 + i * 4.4 + rand(-1, 1), 10, rand(-14, -4));
    m.rotation.z = -0.24;
    m.userData.p = rand(9);
    g.add(m);
  }
  g.userData.tick = (t) => g.children.forEach((m) => {
    m.material.opacity = 0.07 + 0.055 * Math.sin(t * 0.35 + m.userData.p);
    m.rotation.z = -0.24 + 0.03 * Math.sin(t * 0.17 + m.userData.p);
  });
  return g;
}

const bubbleSprite = () => canvasTexture(64, 64, (c) => {
  const g = c.createRadialGradient(32, 32, 16, 32, 32, 30);
  g.addColorStop(0, 'rgba(160,220,255,.05)'); g.addColorStop(0.8, 'rgba(190,235,255,.45)');
  g.addColorStop(0.95, 'rgba(235,250,255,.95)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.fillRect(0, 0, 64, 64);
  c.fillStyle = 'rgba(255,255,255,.95)'; c.beginPath(); c.ellipse(22, 20, 7, 4.5, -0.7, 0, 7); c.fill();
});

/** Pooled bubbles. emit() anywhere; they wobble up and vanish near the surface. */
export class Bubbles extends THREE.Points {
  constructor(n = 260) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3).fill(-999), 3));
    g.setAttribute('size_', new THREE.BufferAttribute(new Float32Array(n), 1));
    const mat = new THREE.PointsMaterial({ map: bubbleSprite(), transparent: true, depthWrite: false, size: 1, fog: true });
    mat.onBeforeCompile = (s) => {
      s.vertexShader = `attribute float size_;\n${s.vertexShader}`.replace('gl_PointSize = size;', 'gl_PointSize = size * size_;');
    };
    super(g, mat);
    this.frustumCulled = false;
    this.pool = Array.from({ length: n }, () => ({ life: 0 }));
    this.next = 0;
  }
  emit(x, y, z, count = 1, spread = 0.1) {
    for (let i = 0; i < count; i++) {
      const b = this.pool[this.next];
      Object.assign(b, { life: 1, x: x + rand(-spread, spread), y: y + rand(-spread, spread), z: z + rand(-spread, spread), s: rand(0.07, 0.24), p: rand(9) });
      this.geometry.attributes.size_.setX(this.next, b.s);
      this.next = (this.next + 1) % this.pool.length;
    }
    this.geometry.attributes.size_.needsUpdate = true;
  }
  tick(t, dt) {
    const p = this.geometry.attributes.position;
    this.pool.forEach((b, i) => {
      if (!b.life) return;
      b.y += dt * (1.1 + b.s * 5);
      if (b.y > 17) { b.life = 0; p.setXYZ(i, 0, -999, 0); return; }
      p.setXYZ(i, b.x + Math.sin(t * 3 + b.p) * 0.09, b.y, b.z + Math.cos(t * 2.6 + b.p) * 0.09);
    });
    p.needsUpdate = true;
  }
}

export function specks(n = 420) {
  const g = new THREE.BufferGeometry();
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([rand(-20, 20), rand(0, 14), rand(-14, 16)], i * 3);
  g.setAttribute('position', new THREE.BufferAttribute(a, 3));
  const m = new THREE.PointsMaterial({ size: 0.045, color: '#cfeaff', transparent: true, opacity: 0.55, depthWrite: false });
  const p = new THREE.Points(g, m);
  p.userData.tick = (t) => { p.position.set(Math.sin(t * 0.07) * 1.2, Math.sin(t * 0.11) * 0.6, 0); };
  return p;
}
