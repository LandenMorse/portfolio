// Everything that is scenery rather than a resume exhibit: fish, whale,
// plants, coral, distant tikis and the googly clam.
import * as THREE from 'three';
import { groundY, rand, retro, wet } from './water.js';

const SPECIES = ['clown', 'royal', 'banner', 'blue'];
// Tail end swings most; the nose barely moves.
const SWIM = 'float k = clamp(0.75 - transformed.z, 0.0, 2.0); transformed.x += sin(uTime * 9.0 + seed * 3.0 + transformed.z * 3.2) * 0.075 * k * k;';

export class Fish {
  /** leader: {pos, dir} the last `pupils` of each species follow in formation */
  constructor(scene, model, { each = 11, pupils = 5, leader }) {
    this.leader = leader;
    this.lure = { pos: new THREE.Vector3(), until: -1 };
    this.all = [];
    this.meshes = SPECIES.map((name, si) => {
      const src = model.getObjectByName(`fish_${name}`);
      const mesh = new THREE.InstancedMesh(src.geometry, retro(src.material, { motion: SWIM, shininess: 70, caustic: 0.35 }), each + pupils);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      scene.add(mesh);
      for (let i = 0; i < each + pupils; i++) {
        const pupil = i >= each;
        const n = (i - each) * 4 + si;
        this.all.push({
          mesh, i, pupil,
          size: pupil ? rand(0.2, 0.27) : rand(0.3, 0.5),
          pos: new THREE.Vector3(rand(-12, 12), rand(2, 9), rand(-9, 6)), vel: new THREE.Vector3(rand(-1, 1), 0, 0.1),
          // loose lissajous loops for free fish; a slot in class for pupils
          c: [rand(-9, 9), rand(2.4, 9.5), rand(-8, 5)], r: [rand(3, 8), rand(0.3, 1.2), rand(1.5, 4)],
          w: rand(0.09, 0.2) * (Math.random() < 0.5 ? -1 : 1), p: rand(20),
          slot: new THREE.Vector3((n % 4 - 1.5) * 0.62, 0.15 + (n % 3) * 0.3, -1.9 - Math.floor(n / 4) * 0.62),
        });
      }
      return mesh;
    });
    this.d = new THREE.Object3D();
    this.v = new THREE.Vector3();
    this.q = new THREE.Quaternion();
  }
  /** keepClear: {line: Line3 from camera to exhibit, on, pupils} so nobody swims into the shot */
  tick(t, dt, keepClear) {
    const { v, d } = this;
    for (const f of this.all) {
      if (f.pupil) {
        v.copy(f.slot).applyQuaternion(this.leader.quat).add(this.leader.pos);
        v.y += Math.sin(t * 1.4 + f.p) * 0.08;
        if (!f.met) { f.met = true; f.pos.copy(v); } // start the class already lined up
      } else if (t < this.lure.until) {
        v.copy(this.lure.pos).add(d.position.set(Math.sin(t * 2 + f.p), Math.cos(t * 1.7 + f.p) * 0.6, Math.sin(t * 1.3 + f.p * 2)));
      } else {
        const a = t * f.w + f.p;
        v.set(f.c[0] + Math.sin(a) * f.r[0], f.c[1] + Math.sin(a * 1.7) * f.r[1], f.c[2] + Math.cos(a * 1.3) * f.r[2]);
      }
      // steer toward the target instead of snapping to it
      v.sub(f.pos);
      const dist = v.length();
      const speed = Math.min(dist * (f.pupil ? 2.2 : 0.8), f.pupil ? 4 : 2.6);
      v.multiplyScalar(speed / (dist || 1));
      f.vel.lerp(v, 1 - Math.exp(-dt * 2.4));
      if (keepClear.on && (!f.pupil || keepClear.pupils)) {
        keepClear.line.closestPointToPoint(f.pos, true, v);
        v.subVectors(f.pos, v);
        const gap = v.length();
        if (gap < 2.4) f.vel.addScaledVector(v, (dt * 14 * (2.4 - gap)) / (gap || 1));
      }
      f.pos.addScaledVector(f.vel, dt);
      f.pos.y = Math.max(f.pos.y, 0.9);
      d.position.copy(f.pos);
      d.scale.setScalar(f.size);
      v.copy(f.vel); v.y *= 0.45;
      if (v.lengthSq() > 1e-4) d.lookAt(v.add(f.pos));
      d.updateMatrix();
      f.mesh.setMatrixAt(f.i, d.matrix);
    }
    for (const m of this.meshes) m.instanceMatrix.needsUpdate = true;
  }
}

export function whale(scene, model) {
  const w = model;
  const parts = Object.fromEntries(['whale_finL', 'whale_finR', 'whale_fluke'].map((n) => [n, w.getObjectByName(n)]));
  w.traverse((o) => { if (o.isMesh) o.material = retro(o.material, { shininess: 22, caustic: 0.3 }); });
  w.scale.setScalar(1.35);
  scene.add(w);
  return (t) => {
    // a slow patrol across the back, turning around out of sight
    const a = t * 0.045 + 0.9;
    w.position.set(Math.sin(a) * 27, 10.2 + Math.sin(t * 0.21) * 0.6, -17 + Math.cos(a) * 7);
    w.rotation.set(0, Math.atan2(Math.cos(a) * 27, -Math.sin(a) * 7), 0); // face along the path
    const s = Math.sin(t * 1.1);
    parts.whale_finL.rotation.z = s * 0.22; parts.whale_finR.rotation.z = -s * 0.22;
    parts.whale_fluke.rotation.x = Math.sin(t * 1.1 + 1) * 0.35;
  };
}

function bladeGeometry(width, bend) {
  const g = new THREE.PlaneGeometry(width, 1, 2, 9).translate(0, 0.5, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), k = Math.max(0.04, Math.sin(Math.min(1, y * 0.85 + 0.15) * Math.PI) ** 0.7);
    const x = p.getX(i) * k;
    p.setXYZ(i, x, y, y * y * bend - Math.abs(x) * 0.5);
  }
  g.computeVertexNormals();
  return g;
}

/** Sea grass and broad ribbon plants, kept clear of the exhibits. */
export function plants(scene, avoid) {
  const sway = (amp) => `float b = transformed.y; transformed.x += sin(uTime * 0.9 + seed + b * 2.0) * ${amp} * b * b; transformed.z += cos(uTime * 0.7 + seed) * ${amp} * 0.6 * b * b;`;
  const kinds = [
    { n: 420, geo: bladeGeometry(0.06, 0.25), h: [0.9, 4.2], tint: [['#7d7a2c', '#4d6b22'], ['#a08a34', '#657a2c']], amp: '0.13', tight: 0.45, per: 14 },
    { n: 130, geo: bladeGeometry(0.34, 0.6), h: [0.9, 2.3], tint: [['#3f9a2c', '#1f6d2c'], ['#8fc23c', '#2f8a3c']], amp: '0.07', tight: 0.18, per: 9 },
  ];
  const o = new THREE.Object3D(), c = new THREE.Color();
  for (const k of kinds) {
    const m = new THREE.InstancedMesh(k.geo, wet(new THREE.MeshPhongMaterial({ side: THREE.DoubleSide, shininess: 30, specular: '#5a7a4a' }), { motion: sway(k.amp), caustic: 0.3 }), k.n);
    let x = 0, z = 0, tint;
    for (let i = 0; i < k.n; i++) {
      if (i % k.per === 0) {
        let tries = 0;
        do { x = rand(-17, 17); z = rand(-13, 9.5); } while (avoid.some(([ax, az, r]) => Math.hypot(x - ax, z - az) < r || (Math.abs(x - ax) < r * 0.8 && z > az && z < az + 8)) && ++tries < 60);
        tint = k.tint[Math.floor(rand(k.tint.length))];
      }
      const px = x + rand(-k.tight, k.tight), pz = z + rand(-k.tight, k.tight);
      o.position.set(px, groundY(px, pz) - 0.05, pz);
      o.rotation.set(0, rand(Math.PI * 2), 0);
      const h = rand(...k.h);
      o.scale.set(rand(0.8, 1.3), h, h * 0.6);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      m.setColorAt(i, c.set(tint[0]).lerp(new THREE.Color(tint[1]), rand()));
    }
    m.frustumCulled = false;
    scene.add(m);
  }
}

export function reef(scene, coral) {
  const place = (name, x, z, s, ry = rand(6), sink = 0) => {
    const src = coral.getObjectByName(name);
    src.userData.mat ??= retro(src.material, { shininess: name.startsWith('rock') ? 10 : 30 });
    const m = new THREE.Mesh(src.geometry, src.userData.mat);
    m.position.set(x, groundY(x, z) - sink, z);
    m.rotation.y = ry; m.scale.setScalar(s);
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
  };
  place('rock1', -13.6, -3.2, 1.9); place('rock0', -7.6, -5.5, 1.5); place('rock1', 7.4, -5.6, 1.4);
  place('rock0', 14.4, 4.4, 1.5); place('rock1', 4.2, 1.2, 0.5); place('rock0', -13.2, 6.6, 0.9);
  place('rock0', -3.9, 1.3, 0.42); place('rock1', 11.4, 6.6, 0.55);
  place('coral_branch', -6.9, -3.4, 1.25); place('coral_branch', 13.6, 2.7, 1.0); place('coral_branch', -9.4, -7.5, 1.1);
  place('coral_tube', -4.3, -1.1, 1.15); place('coral_tube', 10.6, 2.3, 0.9); place('coral_tube', -12.7, 5.6, 0.8);
  place('coral_brain', 6.9, 1.0, 0.95); place('coral_brain', -8.2, 5.6, 0.62); place('coral_brain', 0.2, 1.1, 0.7);
}

export function farTikis(scene, wood, stone) {
  for (const [src, x, z, s, ry, rz] of [
    [stone, 12.6, -1.6, 1.75, -0.42, 0.06], [stone, 4.6, -17, 1.9, -0.2, -0.05], [wood, -4.6, -16, 1.7, 0.3, 0.09],
    [wood, 15.5, -15, 1.5, -0.4, -0.12], [stone, -14, -19, 2.1, 0.4, 0.04], [stone, 10, -25, 2.2, 0, 0],
  ]) {
    const m = new THREE.Mesh(src.geometry, src.material);
    m.position.set(x, groundY(x, z) - 0.4, z);
    m.rotation.set(0, ry, rz); m.scale.setScalar(s);
    m.castShadow = z > -10; m.receiveShadow = z > -10;
    scene.add(m);
  }
}

/** Nobody asked for it. It blinks at you. */
export function clam(scene, model, bubbles) {
  const g = new THREE.Group();
  const top = model.getObjectByName('clam_top'), bottom = model.getObjectByName('clam_bottom');
  for (const m of [top, bottom]) { m.material = retro(m.material, { shininess: 80 }); m.material.side = THREE.DoubleSide; }
  const eyes = new THREE.Group();
  for (const s of [-1, 1]) { const e = eyeball(0.17, '#7a3fd0'); e.position.set(s * 0.24, 0.1, 0.62); eyes.add(e); }
  g.add(top, bottom, eyes);
  g.position.set(-2.6, groundY(-2.6, 7) + 0.32, 7);
  g.rotation.set(0.12, 0.25, 0); g.scale.setScalar(0.62);
  scene.add(g);
  let was = 0;
  return (t, dt, look) => {
    const c = t % 7;
    const open = c < 5.6 ? 0.62 + Math.sin(t * 1.5) * 0.06 : 0.62 * Math.abs(Math.cos((c - 5.6) * 6.73));
    top.rotation.x = -open;
    eyes.scale.set(1, Math.max(0.05, Math.min(1, open * 2.2)), 1);
    eyes.children.forEach((e) => e.lookAt(look));
    if (open < 0.12 && was >= 0.12) bubbles.emit(g.position.x, g.position.y + 0.3, g.position.z + 0.4, 4, 0.15);
    was = open;
  };
}

export function eyeball(r, iris) {
  const g = new THREE.Group();
  const cap = (a, k, color, sh = 120) => new THREE.Mesh(
    new THREE.SphereGeometry(r * k, 24, 10, 0, Math.PI * 2, 0, a).rotateX(Math.PI / 2),
    new THREE.MeshPhongMaterial({ color, shininess: sh, specular: '#ffffff' }));
  g.add(new THREE.Mesh(new THREE.SphereGeometry(r, 24, 18), new THREE.MeshPhongMaterial({ color: '#f3f1e8', shininess: 120, specular: '#ffffff' })),
    cap(0.72, 1.012, iris), cap(0.34, 1.026, '#07070c'));
  return g;
}
