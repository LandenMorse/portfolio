import '@fontsource/michroma/latin-400.css';
import './style.css';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { stops } from './resume.js';
import { stopBody, wireMail } from './render-content.js';
import { Bubbles, FOG, backdrop, groundY, lightShafts, rand, retro, seaFloor, specks, uTime } from './water.js';
import { Fish, clam, farTikis, plants, reef, whale } from './life.js';
import { buildExhibits } from './exhibits.js';
import { bubble, dive, hover, setSound } from './audio.js';

const $ = (id) => document.getElementById(id);
const root = document.documentElement;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const MODELS = ['tiki_wood', 'tiki_stone', 'fish', 'whale', 'turtle', 'angler', 'bass', 'serpent', 'chest', 'crt', 'printer', 'clam', 'coral'];

wireMail(document);
$('as-tank').hidden = false;
$('as-text').onclick = () => { root.classList.remove('tank'); scrollTo(0, 0); $('as-tank').focus(); };
$('as-tank').onclick = () => { root.classList.add('tank'); $('as-text').focus(); };

start().catch((e) => { // no WebGL, or a model failed: the text version is already in the page
  console.error(e);
  root.classList.remove('tank');
  $('as-tank').hidden = true;
});

async function start() {
  const canvas = $('tank');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(FOG, 0.0235);
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 200);
  const small = Math.min(innerWidth, innerHeight) < 600;

  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false; // scenery barely moves, so one shadow pass is enough
  renderer.localClippingEnabled = true;

  scene.add(new THREE.HemisphereLight('#a9dcff', '#4a6470', 1.6));
  const sun = new THREE.DirectionalLight('#eef9ff', 2.5);
  sun.position.set(-9, 24, 14); sun.target.position.set(0, 0, -1);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(small ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 18, bottom: -16, near: 2, far: 60 });
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.04; sun.shadow.intensity = 0.75;
  scene.add(sun, sun.target);

  // ---- load
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  let done = 0;
  const models = Object.fromEntries(await Promise.all(MODELS.map(async (n) => {
    const { scene: s } = await loader.loadAsync(`${import.meta.env.BASE_URL}models/${n}.glb`);
    $('fill').style.width = `${(++done / MODELS.length) * 100}%`;
    return [n, s];
  })));

  // ---- assemble
  const sky = backdrop(), shafts = lightShafts(), dust = specks(small ? 220 : 420), bubbles = new Bubbles();
  scene.add(sky, seaFloor(), shafts, dust, bubbles);
  const wood = models.tiki_wood.getObjectByName('tiki_wood'), stone = models.tiki_stone.getObjectByName('tiki_stone');
  models.wood = wood;
  models.woodMat = retro(wood.material, { shininess: 26 });
  farTikis(scene, { geometry: wood.geometry, material: models.woodMat }, { geometry: stone.geometry, material: retro(stone.material, { shininess: 18 }) });
  reef(scene, models.coral);
  const leader = { pos: new THREE.Vector3(3, 6, 0), quat: new THREE.Quaternion() };
  const exhibits = buildExhibits(scene, models, { bubbles, leader });
  plants(scene, [...exhibits.values()].filter((e) => e.tag.y < 11 && e.target.y < 5).map((e) => [e.target.x, e.target.z, e.radius * 0.95 + 0.5]).concat([[-2.6, 7, 1.3], [12.6, -1.6, 2.4]]));
  const fish = new Fish(scene, models.fish, { each: small ? 7 : 11, leader });
  const moveWhale = whale(scene, models.whale);
  const moveClam = clam(scene, models.clam, bubbles);

  // ---- layout and camera
  let W, H, lofi = false, quality = Math.min(devicePixelRatio, small ? 1.6 : 2);
  const setRatio = () => renderer.setPixelRatio(lofi ? 640 / Math.max(W, H * 4 / 3) : quality);
  const narrow = () => W <= 760 || W <= H;
  const halfTan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const resize = () => {
    W = innerWidth; H = innerHeight;
    setRatio(); renderer.setSize(W, H, false);
    camera.aspect = W / H; camera.updateProjectionMatrix();
  };
  addEventListener('resize', resize); resize();

  let active = null, pan = 0, panGoal = 0, reach = 0, looked = false; // reach: how far the reef runs past the screen edge
  const orbit = { yaw: 0, pitch: 0, gy: 0, gp: 0 };
  const pointer = new THREE.Vector2(), ndc = new THREE.Vector2(), ray = new THREE.Raycaster(), look = new THREE.Vector3(0, 4, 12);
  const pose = () => ({ pos: new THREE.Vector3(), at: new THREE.Vector3(), sx: 0, sy: 0 });
  const from = pose(), goal = pose(), cur = pose();
  let flight = 1, flightTime = 1.7;

  function wanted(p) {
    if (!active) {
      const d = Math.min(25, Math.max(20, 15.6 / (halfTan * camera.aspect)));
      reach = Math.max(0, 13 - d * halfTan * camera.aspect);
      panGoal = THREE.MathUtils.clamp(panGoal, -reach, reach);
      p.pos.set(pan + pointer.x * 0.9, 5.1 + pointer.y * 0.45, d);
      p.at.set(pan, 4.9, 0); p.sx = 0; p.sy = 22;
      return p;
    }
    const e = active.ex, panel = $('panel');
    let fw = W, fh = H, cx = W / 2, cy = H / 2;
    if (narrow()) { fh = H - panel.offsetHeight - 74; cy = fh / 2; } else {
      fw = W - panel.offsetWidth - 54; fh = H - 70; cy = fh / 2;
      cx = e.side === 'right' ? fw / 2 : W - fw / 2;
    }
    const d = (e.radius * H) / 2 / (halfTan * 0.46 * Math.min(fw, fh));
    const yaw = e.yaw + orbit.yaw + pointer.x * 0.05, pitch = e.pitch + orbit.pitch - pointer.y * 0.03;
    p.at.copy(e.target);
    p.pos.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(d).add(e.target);
    p.pos.y = Math.max(p.pos.y, groundY(p.pos.x, p.pos.z) + 0.35);
    p.sx = W / 2 - cx; p.sy = H / 2 - cy;
    return p;
  }

  function depart(seconds) {
    from.pos.copy(cur.pos); from.at.copy(cur.at); from.sx = cur.sx; from.sy = cur.sy;
    flight = calm ? 1 : 0; flightTime = seconds;
    Object.assign(orbit, { yaw: 0, pitch: 0, gy: 0, gp: 0 });
    root.classList.remove('arrived');
  }

  // ---- interface
  const items = stops.map((s, i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = s.label;
    b.onclick = () => go(s.id);
    b.onpointerenter = hover;
    $('tags').append(b);
    return { ...s, i, ex: exhibits.get(s.id), button: b };
  });

  function go(id, push = true) {
    const it = items.find((x) => x.id === id) ?? null;
    if (it === active) return;
    const last = active;
    depart(it ? (last ? 2 : 1.7) : 1.5);
    active = it;
    dive(it?.id ?? null);
    root.classList.toggle('focused', !!it);
    const panel = $('panel');
    panel.hidden = true;
    if (it) {
      $('panel-object').textContent = it.object;
      $('panel-title').textContent = it.title;
      $('panel-meta').textContent = it.meta;
      $('panel-body').innerHTML = stopBody(it);
      wireMail(panel);
      panel.className = it.ex.side;
      panel.hidden = false;
      panel.querySelector('.screen').scrollTop = 0;
      panel.focus({ preventScroll: true });
      const t = it.ex.target;
      bubbles.emit(t.x, Math.max(0.6, t.y - it.ex.radius * 0.5), t.z, 12, it.ex.radius * 0.4);
    } else last?.button.focus({ preventScroll: true });
    $('readout').textContent = it ? `${it.i + 1} of ${items.length}: ${it.label}` : idle();
    if (push) history.pushState(null, '', it ? `#${it.id}` : location.pathname + location.search);
  }
  const idle = () => (narrow() ? 'Tap a tag' : 'Click anything with a tag');
  $('readout').textContent = idle();
  const step = (n) => go(items[((active ? active.i : n > 0 ? -1 : 0) + n + items.length) % items.length].id);
  $('prev').onclick = () => step(-1);
  $('next').onclick = () => step(1);
  $('close').onclick = () => go(null);
  for (const [id, way] of [['look-left', -1], ['look-right', 1]]) $(id).onclick = () => { panGoal += way * 5; looked = true; };
  $('sound').onclick = (e) => { const on = e.currentTarget.getAttribute('aria-pressed') !== 'true'; e.currentTarget.setAttribute('aria-pressed', on); setSound(on); };
  $('retro').onclick = (e) => { lofi = !lofi; e.currentTarget.setAttribute('aria-pressed', lofi); canvas.classList.toggle('lofi', lofi); resize(); };
  const fromHash = () => go(location.hash.slice(1) || null, false);
  addEventListener('popstate', fromHash);
  addEventListener('keydown', (e) => {
    if (!root.classList.contains('tank') || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'Escape') go(null);
    else if (e.key === 'ArrowRight') step(1);
    else if (e.key === 'ArrowLeft') step(-1);
  });

  // ---- pointer: click exhibits, drag to pan or orbit, click water for bubbles
  let drag = null;
  const aim = (e) => { ndc.set((e.clientX / W) * 2 - 1, 1 - (e.clientY / H) * 2); if (e.pointerType === 'mouse') pointer.copy(ndc); };
  function under() {
    ray.setFromCamera(ndc, camera);
    let best = null, near = Infinity;
    const hitAt = new THREE.Vector3(), ball = new THREE.Sphere();
    for (const it of items) for (const [c, r] of it.ex.hits ?? [[it.ex.target, it.ex.hit]]) {
      if (!ray.ray.intersectSphere(ball.set(c, r), hitAt)) continue;
      const d = hitAt.distanceTo(camera.position);
      if (d < near) { near = d; best = it; }
    }
    return best;
  }
  canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, far: 0 }; canvas.setPointerCapture(e.pointerId); });
  addEventListener('pointermove', (e) => {
    aim(e);
    if (drag) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag.far += Math.abs(dx) + Math.abs(dy); drag.x = e.clientX; drag.y = e.clientY;
      if (drag.far < 6) return;
      if (active) {
        orbit.gy = THREE.MathUtils.clamp(orbit.gy - dx * 0.006, -1, 1);
        orbit.gp = THREE.MathUtils.clamp(orbit.gp + dy * 0.004, -0.35, 0.6);
      } else { panGoal -= dx * 0.03; looked ||= reach > 0; }
    } else if (e.target === canvas && e.pointerType === 'mouse') {
      const it = under();
      canvas.classList.toggle('over', !!it && it !== active);
      for (const x of items) x.button.classList.toggle('hot', x === it);
    }
  });
  canvas.addEventListener('pointercancel', () => { drag = null; });
  canvas.addEventListener('pointerup', (e) => {
    const click = drag && drag.far < 6;
    drag = null;
    if (!click) return;
    aim(e);
    const it = under();
    if (it && it !== active) return go(it.id);
    const p = ray.ray.at(active ? 5 : 14, new THREE.Vector3());
    p.y = Math.max(p.y, 0.6);
    bubbles.emit(p.x, p.y, p.z, 9, 0.25); bubble(4);
    fish.lure.pos.copy(p); fish.lure.until = time + 4;
  });

  // ---- loop
  const v = new THREE.Vector3(), clear = { line: new THREE.Line3(), on: false, pupils: true };
  let time = 40, prev = performance.now(), slow = 0, vent = 0;
  function frame(now) {
    const raw = (now - prev) / 1000; prev = now;
    const dt = Math.min(raw, 0.05) * (calm ? 0.3 : 1);
    if (!root.classList.contains('tank')) return;
    update(dt, Math.min(raw, 0.05));
    renderer.render(scene, camera);
    // drop resolution a notch if this machine can't keep up
    slow = raw < 0.25 && raw > 0.026 ? slow + 1 : Math.max(0, slow - 0.5);
    if (slow > 70 && !lofi && quality > 0.8) { quality = Math.max(0.75, quality * 0.8); slow = 0; setRatio(); }
  }

  function update(dt, real) {
    time += dt; uTime.value = time;
    for (const it of items) it.ex.tick(time, dt, it === active, look);
    clear.on = !!active; clear.pupils = active?.id !== 'stem-rap';
    if (active) { clear.line.start.copy(camera.position); clear.line.end.copy(active.ex.target); }
    fish.tick(time, dt, clear); moveWhale(time); moveClam(time, dt, look);
    shafts.userData.tick(time); dust.userData.tick(time); bubbles.tick(time, dt);
    if ((vent += dt) > 0.22) { vent = 0; bubbles.emit(12 + rand(-0.1, 0.1), 0.6, 0.9, 1); if (Math.random() < 0.2) bubbles.emit(-7, 0.3, -3, 2); }

    const ease = 1 - Math.exp(-real * 7);
    pan += (panGoal - pan) * ease; orbit.yaw += (orbit.gy - orbit.yaw) * ease; orbit.pitch += (orbit.gp - orbit.pitch) * ease;
    wanted(goal);
    flight = Math.min(1, flight + real / flightTime);
    const k = flight < 0.5 ? 4 * flight ** 3 : 1 - (-2 * flight + 2) ** 3 / 2;
    if (flight < 1) {
      cur.pos.lerpVectors(from.pos, goal.pos, k); cur.at.lerpVectors(from.at, goal.at, Math.min(1, k * 1.15));
      // swing wide so exhibit-to-exhibit moves don't cut through the scenery
      const hop = Math.sin(k * Math.PI) * Math.min(4, from.pos.distanceTo(goal.pos) * 0.22);
      cur.pos.z += hop; cur.pos.y += hop * 0.25;
      cur.sx = from.sx + (goal.sx - from.sx) * k; cur.sy = from.sy + (goal.sy - from.sy) * k;
    } else {
      const s = active || calm ? 1 : ease;
      cur.pos.lerp(goal.pos, s); cur.at.lerp(goal.at, s); cur.sx = goal.sx; cur.sy = goal.sy;
      if (active) root.classList.add('arrived');
    }
    camera.position.copy(cur.pos); camera.lookAt(cur.at);
    camera.setViewOffset(W, H, cur.sx, cur.sy, W, H);
    camera.updateMatrixWorld();
    sky.position.copy(camera.position);
    ray.setFromCamera(pointer, camera); ray.ray.at(6, look);
    overlay(calm ? 1 : ease);
  }

  function overlay(ease) {
    const more = !active && reach > 0.5;
    $('look-left').hidden = !more || panGoal < 0.3 - reach;
    $('look-right').hidden = !more || panGoal > reach - 0.3;
    $('look-hint').hidden = !more || looked;
    if (active) {
      if (flight < 1) return;
      v.copy(active.ex.point ?? active.ex.target).project(camera);
      const x = (v.x + 1) / 2 * W, y = (1 - v.y) / 2 * H, r = $('panel').getBoundingClientRect();
      const [px, py] = narrow() ? [r.left + r.width / 2, r.top] : [active.ex.side === 'right' ? r.left : r.right, r.top + 60];
      // touch the edge of the exhibit nearest the panel, not its middle
      const reach = active.ex.point ? 0 : active.ex.radius * (active.ex.edge ?? 0.85) * (H / 2) / halfTan / camera.position.distanceTo(active.ex.target);
      const ex = narrow() ? x : x + Math.sign(px - x) * reach, ey = narrow() ? y + reach : y;
      const line = $('leader');
      line.firstElementChild.setAttribute('d', narrow() ? `M${px} ${py}L${ex} ${ey}` : `M${px} ${py}H${px + (ex - px) * 0.4}L${ex} ${ey}`);
      line.lastElementChild.setAttribute('cx', ex); line.lastElementChild.setAttribute('cy', ey);
      return;
    }
    const name = $('nameplate').getBoundingClientRect();
    const floor = $('console').getBoundingClientRect().top - 6;
    // boxes that tags must stay clear of; each placed tag joins the list
    const taken = ['look-left', 'look-right', 'look-hint'].filter((id) => !$(id).hidden).map((id) => $(id).getBoundingClientRect());
    const placed = items.map((it) => {
      const { ex, button: b } = it;
      v.copy(ex.tag).project(camera);
      const w = b.offsetWidth / 2, h = b.offsetHeight, px = (v.x + 1) / 2 * W, x = Math.min(W - w - 6, Math.max(w + 6, px));
      const top = x - w < name.right ? name.bottom + 44 : 44; // stay clear of the nameplate
      const hide = v.z > 1 || px < 10 || px > W - 10;
      const y = Math.min(floor + h * 0.15, Math.max(top, (1 - v.y) / 2 * H)); // the box spans y - 1.15h to y - 0.15h
      if (hide) it.nudge = undefined; else {
        // nearest free height, leaning towards where the tag already is so it doesn't flip back and forth
        const walls = taken.filter((t) => t.left < x + w + 3 && t.right > x - w - 3);
        const free = (n) => walls.every((t) => y + n - h * 1.15 >= t.bottom + 2.9 || y + n - h * 0.15 <= t.top - 2.9);
        const cost = (n) => Math.abs(n) + Math.abs(n - (it.nudge ?? 0)) / 2;
        const goal = [0, ...walls.flatMap((t) => [t.top - 3 + h * 0.15 - y, t.bottom + 3 + h * 1.15 - y])]
          .filter((n) => free(n) && y + n >= Math.min(top, y) && y + n <= floor + h * 0.15)
          .sort((a, c) => cost(a) - cost(c))[0] ?? 0;
        taken.push({ left: x - w, right: x + w, top: y + goal - h * 1.15, bottom: y + goal - h * 0.15 });
        it.nudge = it.nudge === undefined ? goal : it.nudge + (goal - it.nudge) * ease;
      }
      return [b, hide, x, y, it.nudge ?? 0];
    });
    for (const [b, hide, x, y, nudge] of placed) {
      b.style.visibility = hide ? 'hidden' : '';
      b.style.transform = `translate(${x}px, ${y + nudge}px) translate(-50%, -115%)`;
      b.style.setProperty('--stem', `${13 + Math.max(0, Math.round(-nudge))}px`); // raised tags still reach their exhibit
    }
  }

  // ---- first frame: drop in from above, or straight to a linked exhibit
  if (location.hash.length > 1) fromHash();
  cur.pos.set(0, 15, 25); cur.at.set(0, 8, 0);
  const first = active; depart(2.6); active = first;
  update(0.016, 0.016);
  scene.updateMatrixWorld(true);
  renderer.shadowMap.needsUpdate = true;
  await renderer.compileAsync(scene, camera);
  $('ui').hidden = false;
  $('loader').classList.add('done');
  prev = performance.now();
  renderer.setAnimationLoop(frame);
  if (import.meta.env.DEV) window.tank = { go, update, renderer, scene, camera, items, get flight() { return flight; } };
}
