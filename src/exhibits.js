// One builder per resume entry (keys match ids in resume.js). Each returns:
//   target   Vector3 the camera frames (may move)      radius  how much to fit in view
//   yaw/pitch camera direction                         side    where the text panel sits
//   tag      Vector3 for the floating label            tick(t, dt, active, look)
//   point / edge (optional) fine-tune where the panel's pointer line lands
import * as THREE from 'three';
import { canvasTexture, groundY, rand, retro, uTime, wet } from './water.js';
import { eyeball } from './life.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const phong = (color, o = {}) => wet(new THREE.MeshPhongMaterial({ color, shininess: 60, specular: '#7a8a94', ...o }));
const mesh = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); return m; };
const glass = (color = '#bfeaff', opacity = 0.16) => {
  const m = new THREE.MeshPhongMaterial({ color, transparent: true, opacity, shininess: 220, specular: '#ffffff', depthWrite: false, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => { // brighter toward the rim, like a render of a glass ball
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `#include <opaque_fragment>
      float rim = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 2.5);
      gl_FragColor.rgb += vec3(0.55, 0.85, 1.0) * rim * 0.7; gl_FragColor.a = clamp(gl_FragColor.a + rim * 0.75, 0.0, 1.0);`);
  };
  return m;
};
const dress = (root, opts) => root.traverse((o) => {
  if (o.isMesh) { o.material = retro(o.material, opts); o.castShadow = o.receiveShadow = true; }
});
const glowSprite = (color, size) => {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({
    map: canvasTexture(64, 64, (c) => {
      const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g; c.fillRect(0, 0, 64, 64);
    }), color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false,
  }));
  s.scale.setScalar(size);
  return s;
};

const builders = {
  education(scene, m) {
    const g = new THREE.Group();
    const tiki = m.wood;
    tiki.material = m.woodMat;
    tiki.castShadow = tiki.receiveShadow = true;
    const cap = new THREE.Group(), black = phong('#1b1c30', { shininess: 30 });
    cap.add(mesh(new THREE.CylinderGeometry(0.82, 0.95, 0.42, 32), black), mesh(new THREE.BoxGeometry(2.5, 0.09, 2.5), black, 0, 0.25, 0));
    cap.children[1].rotation.y = Math.PI / 4;
    const gold = phong('#f2b632', { shininess: 90 });
    cap.add(mesh(new THREE.SphereGeometry(0.09, 12, 8), gold, 0, 0.32, 0));
    const cord = mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.3, 6).rotateZ(Math.PI / 2), gold, 0.62, 0.32, 0.18);
    cord.rotation.y = -0.28;
    const tassel = new THREE.Group();
    tassel.position.set(1.24, 0.32, 0.36);
    tassel.add(mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.45, 6), gold, 0, -0.22, 0), mesh(new THREE.CylinderGeometry(0.05, 0.13, 0.5, 12), gold, 0, -0.66, 0));
    cap.add(tassel);
    cap.traverse((o) => { o.castShadow = o.isMesh; });
    cap.position.set(0.04, 4.86, 0); cap.rotation.set(0.1, 0.2, -0.1);
    g.add(tiki, cap);
    g.position.set(-10.3, groundY(-10.3, 1.6) - 0.35, 1.6);
    g.scale.setScalar(1.6);
    g.rotation.set(0.02, 0.42, 0.13);
    scene.add(g);
    return {
      target: V(-10.8, 4.4, 1.7), radius: 4.9, yaw: 0.42, pitch: 0.02, side: 'right', tag: V(-11, 9.6, 1.6), hit: 3,
      tick(t) { tassel.rotation.set(Math.sin(t * 1.3) * 0.25, 0, Math.sin(t * 0.9) * 0.3); },
    };
  },

  johncad(scene, m, { bubbles }) {
    const p = m.printer.getObjectByName('printer');
    dress(p, { shininess: 70 });
    const [bed, gantry, head] = ['printer_bed', 'printer_gantry', 'printer_head'].map((n) => p.getObjectByName(n));
    p.position.set(-1.9, groundY(-1.9, 3) - 0.06, 3); p.rotation.y = 0.28;
    // a little orange copy of the big tiki, revealed layer by layer
    const clip = new THREE.Plane(V(0, -1, 0), 0);
    const src = m.wood;
    const part = mesh(src.geometry, phong('#ff7a1e', { normalMap: src.material.normalMap, normalScale: src.material.normalScale, clippingPlanes: [clip], side: THREE.DoubleSide }), 0, 0.035, 0);
    part.scale.setScalar(0.215);
    bed.add(part);
    scene.add(p);
    const nozzleTop = 1.63, H = 4.85 * 0.215, w = V();
    return {
      target: V(-1.9, 1.45, 3), radius: 1.75, yaw: 0.05, pitch: 0.2, side: 'right', tag: V(-1.9, 3.5, 3), hit: 1.5,
      tick(t) {
        const cycle = (t % 46) / 46, k = Math.min(1, cycle / 0.88);
        const layer = k * H;
        bed.position.y = nozzleTop - 0.035 - layer - (cycle > 0.88 ? 0.12 : 0);
        w.set(0, nozzleTop, 0).applyMatrix4(p.matrixWorld);
        clip.constant = w.y;
        const busy = cycle < 0.88;
        gantry.position.z = 0.05 + (busy ? Math.sin(t * 5.1) * 0.2 : -0.45);
        head.position.x = busy ? Math.sin(t * 3.3) * 0.21 : 0.7;
        if (busy && Math.random() < 0.012) bubbles.emit(p.position.x + 0.3, 2.5, p.position.z, 1);
      },
    };
  },

  'wobble-town'(scene) {
    const g = new THREE.Group(), town = new THREE.Group();
    const R = 1.7;
    const land = mesh(new THREE.CylinderGeometry(1.5, 1.15, 0.5, 40), phong('#63b83a', { shininess: 12 }), 0, -0.72, 0);
    const plaza = mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.04, 32), phong('#ead9a8', { shininess: 10 }), 0, -0.455, 0.42);
    town.add(land, plaza);
    const paint = ['#f45b69', '#ffd166', '#4cc9f0', '#b388eb', '#ff9f43', '#7ae582'];
    for (let i = 0; i < 6; i++) {
      const a = Math.PI * (0.93 + i * 0.228), r = i % 2 ? 1.14 : 1.0, h = 0.42 + (i * 37 % 5) * 0.1;
      const house = new THREE.Group();
      house.add(mesh(new THREE.BoxGeometry(0.4, h, 0.4), phong(paint[i], { shininess: 20 }), 0, h / 2, 0),
        mesh(new THREE.ConeGeometry(0.36, 0.3, 4).rotateY(Math.PI / 4), phong(paint[(i + 2) % 6], { shininess: 20 }), 0, h + 0.15, 0),
        mesh(new THREE.BoxGeometry(0.1, 0.18, 0.02), phong('#5a3520'), 0, 0.09, 0.2),
        mesh(new THREE.BoxGeometry(0.1, 0.1, 0.02), phong('#fff6c9', { emissive: '#8a7a30' }), 0.11, h * 0.68, 0.2));
      house.position.set(Math.cos(a) * r, -0.47, Math.sin(a) * r * 0.9);
      house.lookAt(0, -0.47, 0.8);
      town.add(house);
    }
    const folk = ['#ff4d6d', '#3a86ff', '#ffbe0b', '#8ac926'].map((c, i) => {
      const w = new THREE.Group();
      w.add(mesh(new THREE.CapsuleGeometry(0.1, 0.13, 6, 14), phong(c), 0, 0.17, 0));
      for (const s of [-1, 1]) w.add(mesh(new THREE.SphereGeometry(0.036, 10, 8), phong('#fff'), s * 0.045, 0.24, 0.085), mesh(new THREE.SphereGeometry(0.017, 8, 6), phong('#111'), s * 0.045, 0.24, 0.118));
      w.userData.p = i * 1.7; w.scale.setScalar(1.45);
      town.add(w);
      return w;
    });
    g.add(town, mesh(new THREE.SphereGeometry(R, 48, 32), glass()), mesh(new THREE.TorusGeometry(1.12, 0.17, 16, 48).rotateX(Math.PI / 2), phong('#c9a227', { shininess: 100 }), 0, -1.38, 0));
    const x = 5.6, z = 3.4, y0 = groundY(x, z) + 1.5;
    g.position.set(x, y0, z);
    town.traverse((o) => { o.castShadow = o.isMesh; });
    scene.add(g);
    return {
      target: V(x, y0 - 0.05, z), radius: 1.95, yaw: -0.1, pitch: 0.3, side: 'left', tag: V(x, y0 + 2.15, z), hit: 1.75,
      tick(t) {
        folk.forEach((w, i) => {
          const a = t * 0.45 * (i % 2 ? 1 : -1) + w.userData.p, r = 0.34 + (i % 3) * 0.13;
          w.position.set(Math.cos(a) * r, -0.44 + Math.abs(Math.sin(t * 6 + i)) * 0.05, 0.42 + Math.sin(a) * r);
          w.rotation.set(0, Math.sin(a) * 0.9, Math.sin(t * 6 + i) * 0.28);
        });
        town.rotation.y = Math.sin(t * 0.2) * 0.35;
      },
    };
  },

  'h2o-hackathon'(scene, m, { bubbles }) {
    const c = m.chest.getObjectByName('chest'), lid = m.chest.getObjectByName('chest_lid');
    dress(c, { shininess: 55 });
    lid.material.side = THREE.DoubleSide; // thin planks, seen from inside
    lid.material.specular.set('#141414'); // flat planks flash white otherwise
    c.getObjectByName('chest_gold').material = retro(c.getObjectByName('chest_gold').material, { shininess: 130, specular: '#ffe9a0' });
    const prof = [[0, 0], [0.3, 0], [0.3, 0.1], [0.12, 0.17], [0.07, 0.35], [0.1, 0.45], [0.3, 0.62], [0.38, 0.95], [0.4, 1.0], [0.36, 0.98], [0.26, 0.66], [0, 0.55]];
    const goldMat = phong('#ffc53a', { shininess: 150, specular: '#fff2c0', side: THREE.DoubleSide });
    const cup = new THREE.Group();
    cup.add(mesh(new THREE.LatheGeometry(prof.map(([x, y]) => new THREE.Vector2(x, y)), 32), goldMat));
    for (const s of [-1, 1]) { const h = mesh(new THREE.TorusGeometry(0.17, 0.035, 10, 20), goldMat, s * 0.42, 0.78, 0); cup.add(h); }
    cup.position.set(0.1, 0.95, 0.12); cup.rotation.set(0.1, 0.3, -0.12);
    c.add(cup);
    const x = 1.9, z = 6.2;
    c.position.set(x, groundY(x, z) - 0.1, z); c.rotation.y = -0.22; c.scale.setScalar(0.86);
    scene.add(c);
    const w = V();
    return {
      target: V(x, 0.95, z), radius: 1.6, yaw: -0.05, pitch: 0.26, side: 'left', tag: V(x, 2.55, z), hit: 1.2,
      tick(t, dt, active) {
        const puff = t % 6;
        const goal = active ? 1.75 : puff > 5.1 ? 1.75 : 1.38;
        lid.rotation.x += (-goal - lid.rotation.x) * Math.min(1, dt * 5);
        if ((puff > 5.1 || (active && Math.random() < 0.3)) && Math.random() < 0.5) {
          w.set(rand(-0.6, 0.6), 1, 0).applyMatrix4(c.matrixWorld);
          bubbles.emit(w.x, w.y, w.z);
        }
      },
    };
  },

  'billy-bass'(scene, m) {
    const g = new THREE.Group();
    const plaque = m.bass.getObjectByName('plaque'), fish = m.bass.getObjectByName('bass');
    plaque.material = retro(plaque.material, { shininess: 90 });
    const uBend = { value: 0 }, uTail = { value: 0 };
    fish.material = retro(fish.material, {
      shininess: 110, specular: '#b8c8b0', uniforms: { uBend, uTail },
      motion: 'float hz = max(0.0, transformed.z - 0.1), tz = max(0.0, -transformed.z - 0.45); transformed.x += uBend * hz * hz * 0.62 + uTail * tz * tz * 0.75; transformed.z -= uBend * uBend * hz * 0.28;',
    });
    fish.rotation.y = -Math.PI / 2; fish.position.set(0.18, 0.06, 0.36); fish.scale.setScalar(1.12);
    // clock face, showing the visitor's real local time
    const face = canvasTexture(256, 256, (c) => {
      c.fillStyle = '#fbf6e2'; c.fillRect(0, 0, 256, 256);
      c.translate(128, 128); c.fillStyle = c.strokeStyle = '#2b1a10';
      for (let i = 0; i < 60; i++) { c.save(); c.rotate(i * Math.PI / 30); c.fillRect(-1, -118, i % 5 ? 2 : 5, i % 5 ? 7 : 14); c.restore(); }
      c.font = 'bold 30px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      for (let i = 1; i <= 12; i++) c.fillText(i, Math.sin(i * Math.PI / 6) * 88, -Math.cos(i * Math.PI / 6) * 88);
    });
    const clock = new THREE.Group();
    clock.add(mesh(new THREE.CylinderGeometry(0.72, 0.78, 0.16, 48).rotateX(Math.PI / 2), phong('#d9a22e', { shininess: 120 })),
      mesh(new THREE.CircleGeometry(0.64, 48), new THREE.MeshPhongMaterial({ map: face, shininess: 40 }), 0, 0, 0.085));
    const hand = (w, l, color, z) => { const h = mesh(new THREE.BoxGeometry(w, l, 0.015).translate(0, l * 0.42, 0), phong(color), 0, 0, z); clock.add(h); return h; };
    const hh = hand(0.05, 0.34, '#20140c', 0.1), mh = hand(0.035, 0.52, '#20140c', 0.115), sh = hand(0.014, 0.58, '#c8202a', 0.13);
    clock.position.set(0, -1.5, 0.06);
    const post = phong('#6d5a44', { shininess: 8 });
    for (const s of [-1, 1]) { const p = mesh(new THREE.CylinderGeometry(0.11, 0.15, 4.6, 10), post, s * 1.55, -1.35, -0.24); p.rotation.z = s * 0.04; g.add(p); }
    const cross = mesh(new THREE.CylinderGeometry(0.09, 0.09, 3.5, 10).rotateZ(Math.PI / 2), post, 0, -1.5, -0.2);
    g.add(plaque, fish, clock, cross);
    const x = 9.9, z = 4.2, y = groundY(x, z) + 3.15;
    g.position.set(x, y, z); g.rotation.y = -0.4;
    g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    scene.add(g);
    return {
      target: V(x, y - 0.55, z), radius: 2.25, yaw: -0.32, pitch: 0.02, side: 'left', tag: V(x, y + 1.35, z), hit: 2,
      tick(t, dt, active) {
        const now = new Date(), s = now.getSeconds(), mi = now.getMinutes() + s / 60, h = now.getHours() + mi / 60;
        sh.rotation.z = -s * Math.PI / 30; mh.rotation.z = -mi * Math.PI / 30; hh.rotation.z = -h * Math.PI / 6;
        const singing = active || t % 14 > 11;
        const beat = Math.max(0, Math.sin(t * 5.5));
        const k = Math.min(1, dt * 9);
        uBend.value += ((singing ? 0.75 + 0.35 * beat : 0) - uBend.value) * k;
        uTail.value += ((singing ? Math.max(0, Math.sin(t * 11)) : 0) - uTail.value) * k;
      },
    };
  },

  freelance(scene, m) {
    const c = m.crt.getObjectByName('crt');
    dress(c, { shininess: 45 });
    const W = 384, H = 312;
    let frame = -1;
    const draw = (ctx, n) => {
      ctx.fillStyle = '#0a7f83'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#c3c3c3'; ctx.fillRect(18, 16, 348, 252);
      const bar = ctx.createLinearGradient(18, 0, 366, 0); bar.addColorStop(0, '#0a1a8a'); bar.addColorStop(1, '#3f9ae0');
      ctx.fillStyle = bar; ctx.fillRect(22, 20, 340, 22);
      ctx.fillStyle = '#fff'; ctx.font = 'bold 14px Tahoma, sans-serif'; ctx.fillText('My Clients - Web Browser', 28, 36);
      ctx.fillStyle = '#fff'; ctx.fillRect(26, 50, 332, 212);
      ctx.fillStyle = '#1b2f9c'; ctx.font = 'bold 27px "Trebuchet MS", sans-serif'; ctx.fillText('WELCOME TO THE WEB', 36, 84);
      ['#e23c3c', '#f2b01e', '#2aa84a'].forEach((col, i) => {
        ctx.fillStyle = col; ctx.fillRect(38 + i * 106, 98, 96, 62);
        ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(38 + i * 106, 98, 96, 20);
        ctx.fillStyle = '#fff'; ctx.font = 'bold 15px Tahoma, sans-serif'; ctx.fillText(`Client ${i + 1}`, 58 + i * 106, 138);
      });
      ctx.fillStyle = '#000'; ctx.fillRect(38, 172, 308, 28);
      ctx.fillStyle = '#5dff6a'; ctx.font = 'bold 17px "Courier New", monospace';
      ctx.fillText(`VISITORS THIS YEAR: ${Math.min(7400, (n * 61) % 9800).toString().padStart(6, '0')}`, 48, 192);
      ctx.save(); ctx.beginPath(); ctx.rect(38, 206, 308, 48); ctx.clip();
      ctx.fillStyle = '#c0156e'; ctx.font = 'bold 21px "Trebuchet MS", sans-serif';
      ctx.fillText('*** Django *** Next.js *** Python *** No GoDaddy! ***', 346 - ((n * 7) % 900), 236); ctx.restore();
      ctx.fillStyle = '#c3c3c3'; ctx.fillRect(0, 284, W, 28);
      ctx.fillStyle = '#1f8a36'; ctx.fillRect(4, 287, 62, 22);
      ctx.fillStyle = '#fff'; ctx.font = 'bold 14px Tahoma, sans-serif'; ctx.fillText('begin', 14, 303);
    };
    const tex = canvasTexture(W, H, (ctx) => draw(ctx, 0));
    const g = new THREE.PlaneGeometry(1.84, 1.46, 16, 12), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, 0.1 * (1 - (p.getX(i) / 1.1) ** 2) * (1 - (p.getY(i) / 0.95) ** 2));
    c.add(mesh(g, new THREE.MeshBasicMaterial({ map: tex, fog: false }), 0, 1.485, 0.42));
    const x = -6.0, z = 4.9;
    c.position.set(x, groundY(x, z) + 0.07, z); c.rotation.set(0.05, 0.42, 0.03);
    scene.add(c);
    return {
      target: V(x, 1.3, z + 0.25), edge: 0.68, radius: 1.75, yaw: 0.36, pitch: 0.13, side: 'right', tag: V(x, 3.15, z), hit: 1.45,
      tick(t) { const f = Math.floor(t * 8); if (f !== frame) { frame = f; draw(tex.image.getContext('2d'), f); tex.needsUpdate = true; } },
    };
  },

  'stem-rap'(scene, m, { leader }) {
    const turtle = m.turtle.getObjectByName('turtle');
    dress(turtle, { shininess: 55 });
    const fin = (n) => turtle.getObjectByName(`turtle_${n}`);
    const [fl, fr, bl, br] = ['frontL', 'frontR', 'backL', 'backR'].map(fin);
    turtle.scale.setScalar(0.78);
    scene.add(turtle);
    const target = V(), tag = V(), next = V();
    const at = (t, v) => v.set(2.3 + Math.sin(t * 0.13) * 2.4, 5.9 + Math.sin(t * 0.21) * 0.5, -1 + Math.cos(t * 0.13) * 1.5);
    let clock = 0;
    return {
      target, tag, point: turtle.position, radius: 2.6, yaw: 0.55, pitch: 0.22, side: 'right', hit: 1.3,
      tick(t, dt, active) {
        clock += dt * (active ? 0.45 : 1);
        at(clock, turtle.position); turtle.lookAt(at(clock + 0.6, next));
        turtle.rotateZ(Math.sin(clock * 0.8) * 0.12);
        const s = Math.sin(clock * 1.9);
        fl.rotation.set(0, s * 0.3, s * 0.55); fr.rotation.set(0, -s * 0.3, -s * 0.55);
        bl.rotation.set(0, -s * 0.25, 0.1); br.rotation.set(0, -s * 0.25, -0.1);
        leader.pos.copy(turtle.position); leader.quat.copy(turtle.quaternion);
        target.set(0, 0.1, -1.5).applyQuaternion(turtle.quaternion).add(turtle.position);
        tag.copy(turtle.position); tag.y += 0.95;
      },
    };
  },

  teaching(scene, m) {
    const a = m.angler.getObjectByName('angler');
    dress(a, { shininess: 60, specular: '#8a7ab0', motion: 'float k = max(0.0, -transformed.z - 0.2); transformed.x += sin(uTime * 3.0 + transformed.z * 2.0) * 0.16 * k * k;' });
    // the lure: a 5mm LED with its resistor soldered on
    const led = new THREE.Group();
    const body = new THREE.MeshPhongMaterial({ color: '#ff3b30', emissive: '#ff2a1c', emissiveIntensity: 1, transparent: true, opacity: 0.88, shininess: 160 });
    led.add(mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.2, 24), body), mesh(new THREE.SphereGeometry(0.115, 24, 12, 0, 7, 0, Math.PI / 2), body, 0, 0.1, 0), mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.045, 24), body, 0, -0.11, 0));
    const wire = phong('#c9ced4', { shininess: 140 });
    led.add(mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.5, 6), wire, -0.045, -0.36, 0), mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.36, 6), wire, 0.045, -0.3, 0));
    led.add(mesh(new THREE.CapsuleGeometry(0.045, 0.13, 6, 14), phong('#d8b98a'), -0.045, -0.4, 0));
    ['#8a4a1c', '#111111', '#c8202a'].forEach((c, i) => led.add(mesh(new THREE.CylinderGeometry(0.047, 0.047, 0.018, 14), phong(c), -0.045, -0.35 - i * 0.045, 0)));
    led.position.set(0, 1.62, 1.42); led.rotation.x = 0.35; led.scale.setScalar(1.25);
    const halo = glowSprite('#ff5a3c', 1.7); halo.position.copy(led.position);
    const light = new THREE.PointLight('#ff6a48', 6, 5, 1.6); light.position.set(0, 1.6, 1.75);
    a.add(led, halo, light);
    a.scale.setScalar(0.92);
    scene.add(a);
    const home = V(9.0, 7.6, -2.6), target = V(), tag = V();
    return {
      target, tag, edge: 0.45, radius: 2.05, yaw: -0.25, pitch: 0.05, side: 'left', hit: 1.35,
      tick(t) {
        a.position.set(home.x + Math.sin(t * 0.3) * 0.35, home.y + Math.sin(t * 0.7) * 0.18, home.z);
        a.rotation.set(0.06, -0.62 + Math.sin(t * 0.4) * 0.1, Math.sin(t * 0.6) * 0.04);
        const f = 0.75 + 0.25 * Math.sin(t * 2.4) ** 3;
        body.emissiveIntensity = f; halo.material.opacity = f * 0.8; light.intensity = 7 * f;
        target.copy(a.position); target.y += 0.35; tag.copy(a.position); tag.y += 2.1;
      },
    };
  },

  skills(scene) {
    const names = ['Languages', 'Frameworks', 'Methods', 'Hardware'], colors = ['#48c9ff', '#ff7ac8', '#ffc64a', '#7dffb0'];
    const bell = new THREE.LatheGeometry(Array.from({ length: 25 }, (_, i) => {
      const a = (i / 24) * 2.0; return new THREE.Vector2(Math.sin(a) * (1 + 0.08 * Math.max(0, a - 1.5)), Math.cos(a) * 0.85);
    }), 40);
    const tent = new THREE.PlaneGeometry(0.075, 2.3, 1, 18).translate(0, -1.15, 0);
    const frill = new THREE.PlaneGeometry(0.34, 1.5, 3, 16).translate(0, -0.75, 0);
    const center = V(-3.7, 8.0, -1.6), jellies = [];
    [[-1.75, 0.55, 0], [-0.35, -0.75, 0.9], [0.75, 0.75, -0.6], [2.1, -0.35, 0.3]].forEach((o, i) => {
      const g = new THREE.Group(), color = colors[i];
      const mk = (motion, opacity) => {
        const mt = new THREE.MeshPhongMaterial({ color, emissive: color, emissiveIntensity: 0.22, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false, shininess: 120, specular: '#ffffff' });
        mt.onBeforeCompile = (s) => {
          s.uniforms.uTime = uTime;
          s.vertexShader = `uniform float uTime;\n${s.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>\nfloat ph = ${(i * 1.7).toFixed(1)}; ${motion}`);
          s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `#include <opaque_fragment>
            float rim = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 2.0);
            gl_FragColor.rgb += diffuseColor.rgb * rim * 0.8; gl_FragColor.a = clamp(gl_FragColor.a + rim * 0.5, 0.0, 1.0);`);
        };
        mt.customProgramCacheKey = () => motion + i;
        return mt;
      };
      const pulse = 'float pu = sin(uTime * 2.2 + ph); float e = smoothstep(0.6, -0.4, transformed.y); transformed.xz *= 1.0 + pu * 0.13 * e; transformed.y *= 1.0 - pu * 0.08;';
      const wave = 'transformed.x += sin(uTime * 1.8 + ph + transformed.y * 3.2) * 0.13 * -transformed.y; transformed.z += cos(uTime * 1.5 + ph + transformed.y * 2.6) * 0.1 * -transformed.y;';
      const b = mesh(bell, mk(pulse, 0.42)), core = mesh(new THREE.SphereGeometry(0.42, 20, 14).scale(1, 0.6, 1), mk(pulse, 0.6), 0, 0.3, 0);
      g.add(b, core);
      const tm = mk(wave, 0.55), fm = mk(wave, 0.3);
      for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2, s = mesh(tent, tm, Math.cos(a) * 0.86, -0.3, Math.sin(a) * 0.86); s.rotation.y = -a; g.add(s); }
      for (let k = 0; k < 4; k++) { const s = mesh(frill, fm, 0, 0.1, 0); s.rotation.y = k * Math.PI / 4; g.add(s); }
      const label = new THREE.Sprite(new THREE.SpriteMaterial({
        map: canvasTexture(256, 56, (c) => { c.font = 'bold 30px "Trebuchet MS", sans-serif'; c.textAlign = 'center'; c.lineWidth = 7; c.strokeStyle = 'rgba(2,20,50,.8)'; c.fillStyle = '#fff'; c.strokeText(names[i], 128, 38); c.fillText(names[i], 128, 38); }),
        transparent: true, depthTest: false, fog: false, opacity: 0,
      }));
      label.scale.set(1.75, 0.38, 1); label.position.y = 1.15;
      g.add(label); g.scale.setScalar(0.72);
      g.userData = { o, label }; jellies.push(g); scene.add(g);
    });
    return {
      target: center.clone().add(V(0.15, -0.55, 0)), radius: 2.75, yaw: 0, pitch: -0.02, side: 'right', tag: center.clone().add(V(0.2, 2.0, 0)), hit: 2.4,
      tick(t, dt, active) {
        jellies.forEach((g, i) => {
          const { o, label } = g.userData;
          g.position.set(center.x + o[0] + Math.sin(t * 0.3 + i * 2) * 0.12, center.y + o[1] + Math.sin(t * 0.55 + i * 1.7) * 0.22, center.z + o[2]);
          g.rotation.z = Math.sin(t * 0.4 + i) * 0.1;
          label.material.opacity += ((active ? 1 : 0) - label.material.opacity) * Math.min(1, dt * 4);
        });
      },
    };
  },

  leadership(scene, m) {
    const g = m.serpent;
    dress(g, { shininess: 75, specular: '#9ac07a' });
    const neck = g.getObjectByName('serpent_neck'), head = g.getObjectByName('serpent_head');
    const humps = [0, 1, 2].map((i) => g.getObjectByName(`serpent_hump${i}`)), tail = g.getObjectByName('serpent_tail');
    const eyes = [-1, 1].map((s) => {
      const st = mesh(new THREE.CylinderGeometry(0.13, 0.19, 0.6, 14), phong('#4d8a3c'), s * 0.36, 0.62, 0.3);
      st.rotation.z = -s * 0.22;
      const e = eyeball(0.44, '#1f7fe0'); e.position.set(s * 0.46, 1.08, 0.36);
      head.add(st, e); return e;
    });
    const x = 1.6, z = -7.2, s = 1.12;
    g.position.set(x, groundY(x, z) - 0.25, z); g.scale.setScalar(s); g.rotation.y = 0.12;
    scene.add(g);
    const base = head.position.clone();
    return {
      target: V(x + 1.5, 2.5, z), radius: 4.9, point: V(x - 2.5, 4.3, z + 1.4), yaw: 0.0, pitch: 0.06, side: 'left', tag: V(x - 2.7, 7.0, z), hit: 0,
      hits: [[V(x - 2.8, 4.2, z + 0.8), 1.4], [V(x - 2.8, 2, z), 1], [V(x + 1.3, 1, z), 2], [V(x + 5.1, 0.8, z), 1.5], [V(x + 8.1, 0.6, z), 1.1]],
      tick(t, dt, active, look) {
        humps.forEach((h, i) => { h.position.y = Math.sin(t * 0.8 - i * 0.9) * 0.2 - 0.05; });
        tail.rotation.z = Math.sin(t * 1.1) * 0.12;
        neck.rotation.z = Math.sin(t * 0.5) * 0.035; head.position.copy(base);
        head.rotation.set(Math.sin(t * 0.7) * 0.06, 0.1 + Math.sin(t * 0.33) * 0.2, 0);
        eyes.forEach((e) => e.lookAt(look));
      },
    };
  },

  contact(scene, m, { bubbles }) {
    const g = new THREE.Group();
    const prof = [[0, 0], [0.4, 0], [0.45, 0.06], [0.45, 1.05], [0.4, 1.25], [0.19, 1.5], [0.16, 1.95], [0.2, 1.97], [0.2, 2.06], [0.15, 2.07]].map(([x, y]) => new THREE.Vector2(x, y));
    const paper = canvasTexture(256, 256, (c) => {
      c.fillStyle = '#f3e3b8'; c.fillRect(0, 0, 256, 256); c.fillStyle = '#5a3b1c'; c.font = 'italic bold 40px Georgia, serif';
      for (let i = 0; i < 3; i++) c.fillText('Hello!', 14 + (i % 2) * 110, 60 + i * 76);
    });
    const scroll = mesh(new THREE.CylinderGeometry(0.2, 0.2, 1.05, 24), new THREE.MeshPhongMaterial({ map: paper, shininess: 6 }), 0.05, 0.68, 0);
    const ribbon = mesh(new THREE.TorusGeometry(0.205, 0.03, 8, 24).rotateX(Math.PI / 2), phong('#d0223a'), 0.05, 0.68, 0);
    g.add(scroll, ribbon, mesh(new THREE.LatheGeometry(prof, 36), glass('#8fe6b8', 0.24)), mesh(new THREE.CylinderGeometry(0.16, 0.13, 0.34, 16), phong('#b98652', { shininess: 6 }), 0, 2.08, 0));
    const x = 7.0, z = 7.6;
    g.position.set(x, groundY(x, z) + 0.28, z);
    g.rotation.set(0.25, 0.3, 1.02); g.scale.setScalar(0.85);
    scene.add(g);
    return {
      target: V(x - 0.35, 0.75, z), radius: 1.35, yaw: -0.15, pitch: 0.24, side: 'left', tag: V(x - 0.7, 2.0, z), hit: 1.05,
      tick(t) { g.rotation.z = 1.02 + Math.sin(t * 0.8) * 0.035; if (Math.random() < 0.006) bubbles.emit(x - 1.6, 1.4, z, 2); },
    };
  },
};

export const exhibitIds = Object.keys(builders);
export const buildExhibits = (scene, models, ctx) => new Map(exhibitIds.map((id) => [id, builders[id](scene, models, ctx)]));
