import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import RAPIER from '@dimforge/rapier3d-compat';
import { World, DEG } from './core.js?v=7';
import { WORKING, buildPlanned, MAT_W, MAT_H } from './models.js?v=7';
import { Robot, DEFAULTS, Runner, parseProgram } from './robot.js?v=7';

const $ = (id) => document.getElementById(id), KEY = 'mm-sim-v2', DT = 1 / 240;
let saved = {}; try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { /* storage off */ }
const opt = Object.assign({}, DEFAULTS, saved.robot);
let start = Object.assign({ x: 250, y: 150, heading: 0 }, saved.start), program = saved.program;
if (program === undefined) program = '# Try it: press Run\ndrive 200\narm 60\nwait 0.5\narm 20\nturn 90\ndrive 150';
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ robot: opt, start, program })); } catch (e) { /* storage off */ } };

/* ---------- scene ---------- */
const canvas = $('simCanvas'), stage = $('simStage');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(); scene.background = new THREE.Color('#dfe8ef');
const cam = new THREE.PerspectiveCamera(42, 1, 1, 1200), orbit = new OrbitControls(cam, canvas);
orbit.enableDamping = true; orbit.maxPolarAngle = 1.52; orbit.minDistance = 12; orbit.maxDistance = 420;
scene.add(new THREE.HemisphereLight('#ffffff', '#8b98a5', 1.0));
const sun = new THREE.DirectionalLight('#fff6e6', 1.7); sun.position.set(60, 190, 40); sun.target.position.set(101, 0, -57);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05;
Object.assign(sun.shadow.camera, { left: -140, right: 140, top: 95, bottom: -95, near: 20, far: 380 }); scene.add(sun, sun.target);
{
  const W2 = 236.2, H2 = 114.3, cx = MAT_W / 20, cz = -MAT_H / 20;
  const add = (g, c, x, y, z) => { const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 })); m.position.set(x, y, z); m.receiveShadow = m.castShadow = true; scene.add(m); return m; };
  add(new THREE.BoxGeometry(W2 + 7.6, 2, H2 + 7.6), '#e9e4d8', cx, -1.06, cz);
  [[W2 + 7.6, 3.8, cx, cz - H2 / 2 - 1.9], [W2 + 7.6, 3.8, cx, cz + H2 / 2 + 1.9], [3.8, H2, cx - W2 / 2 - 1.9, cz], [3.8, H2, cx + W2 / 2 + 1.9, cz]].forEach(([w, d, x, z]) => add(new THREE.BoxGeometry(w, 7, d), '#2b2f34', x, 3.5, z));
  const tex = new THREE.TextureLoader().load('assets/field-mat.jpg?v=2'); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const mat = new THREE.Mesh(new THREE.PlaneGeometry(MAT_W / 10, MAT_H / 10), new THREE.MeshStandardMaterial({ map: tex, color: '#d6d6d6', roughness: 0.95 }));
  mat.rotation.x = -Math.PI / 2; mat.position.set(cx, 0, cz); mat.receiveShadow = true; scene.add(mat);
}
function tableBody(W) {
  const cx = MAT_W / 20, cz = -MAT_H / 20, wall = (w, d, x, z) => ({ s: 'box', at: [x, 3.5, z], size: [w, 7, d], hidden: true, group: 'mat' });
  W.body({ name: 'table', tag: 'table', fixed: true, group: 'mat', friction: 0.6, parts: [{ s: 'box', at: [cx, -5, cz], size: [260, 10, 140], hidden: true },
    wall(244, 3.8, cx, cz - 59.05), wall(244, 3.8, cx, cz + 59.05), wall(3.8, 114.3, cx - 120, cz), wall(3.8, 114.3, cx + 120, cz)] });
}

/* ---------- world ---------- */
let W, robot, models = {}, runner = null, clock = 0, running = true, speed = 1, katydid = 1, scores = {}, touching = new Set();
function build() {
  if (W) W.dispose();
  runner = null; clock = 0; grab = null; W = new World(RAPIER, scene); tableBody(W); buildPlanned(W);
  models = {}; Object.keys(WORKING).forEach((id) => { models[id] = WORKING[id].build(W, { katydid }); });
  for (let i = 0; i < 360; i++) W.step();              // let loose parts settle before the robot arrives
  Object.values(models).forEach((m) => m.settle && m.settle());
  robot = new Robot(W, opt, start); W.sync(); score(); $('runBtn').textContent = '▶ Run';
}
function tick() {
  if (runner) { runner.step(DT); if (runner.done) { runner = null; robot.drive(0, 0); $('runBtn').textContent = '▶ Run'; say('Program finished.'); } }
  else manual();
  robot.step(DT); pull(); W.step(); clock += DT;
}

/* ---------- driving by hand ---------- */
const held = new Set(), KEYS = { ArrowUp: 'f', w: 'f', ArrowDown: 'b', s: 'b', ArrowLeft: 'l', a: 'l', ArrowRight: 'r', d: 'r', e: 'u', q: 'n' };
let usedKeys = false;
function manual() {
  const v = opt.speed / 10, f = (held.has('f') - held.has('b')) * v, t = (held.has('r') - held.has('l')) * v * 0.55;
  if (held.size) usedKeys = true;
  robot.drive(f + t, f - t);
  const arm = held.has('u') - held.has('n');
  if (arm && robot.arm) robot.armGoal = Math.max(-2.6, Math.min(2.9, robot.armAngle() + arm * 0.3)); else if (robot.arm && manual.was) robot.armGoal = robot.armAngle();
  manual.was = arm;
}
const typing = (e) => /INPUT|TEXTAREA|SELECT/.test(e.target.tagName);
addEventListener('keydown', (e) => {
  const k = KEYS[e.key.length === 1 ? e.key.toLowerCase() : e.key]; if (!k || typing(e) || e.ctrlKey || e.metaKey) return;
  e.preventDefault(); if (runner) stopRun(); held.add(k);
});
addEventListener('keyup', (e) => held.delete(KEYS[e.key.length === 1 ? e.key.toLowerCase() : e.key]));
addEventListener('blur', () => held.clear());
document.querySelectorAll('[data-hold]').forEach((b) => {
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); if (runner) stopRun(); held.add(b.dataset.hold); });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((n) => b.addEventListener(n, () => held.delete(b.dataset.hold)));
  b.addEventListener('contextmenu', (e) => e.preventDefault());
});

/* ---------- pull a model part with the mouse or a finger ---------- */
let grab = null; const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
function aim(e) { const r = canvas.getBoundingClientRect(); ptr.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2); ray.setFromCamera(ptr, cam); }
canvas.addEventListener('pointerdown', (e) => {
  if (!W || e.button) return; aim(e);
  const hit = ray.intersectObjects(W.bodies.map((b) => b.g), true)[0]; if (!hit) return;
  const b = W.bodies.find((x) => { let o = hit.object; while (o && o !== x.g) o = o.parent; return !!o; });
  if (!b || b.rb.isFixed() || b.tag === 'robot') return;
  const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(cam.getWorldDirection(new THREE.Vector3()), hit.point);
  grab = { b, plane, local: b.g.worldToLocal(hit.point.clone()), to: hit.point.clone() }; orbit.enabled = false; canvas.setPointerCapture(e.pointerId);
}, true);
canvas.addEventListener('pointermove', (e) => { if (!grab) return; aim(e); const p = new THREE.Vector3(); if (ray.ray.intersectPlane(grab.plane, p)) grab.to = p; });
['pointerup', 'pointercancel'].forEach((n) => canvas.addEventListener(n, () => { grab = null; orbit.enabled = true; }));
function pull() {
  if (!grab) return; const p = W.point(grab.b, grab.local.toArray()), v = grab.b.rb.velocityAtPoint(p), F = grab.to.clone().sub(p).multiplyScalar(9000).sub(new THREE.Vector3(v.x, v.y, v.z).multiplyScalar(700)).clampLength(0, 1.5e5);
  grab.b.rb.applyImpulseAtPoint(F.multiplyScalar(DT), p, true);
}

/* ---------- score ---------- */
function score() {
  touching = W.touching('robot'); let total = 0, html = '';
  for (const id of Object.keys(models)) {
    const rows = models[id].score(), block = WORKING[id].noEquip && touching.has(id); let pts = 0;
    html += `<div class="ms"><b>${id} ${WORKING[id].name}</b>`;
    rows.forEach((r) => { const ok = r.ok && !block; if (ok) pts += r.p; html += `<span class="${ok ? 'yes' : ''}"><i>${ok ? '✓' : '○'}</i>${r.t}<em>${r.p}</em></span>`; });
    if (block) html += '<span class="warn">Robot is touching it. Back away to score.</span>';
    scores[id] = pts; total += pts; html += '</div>';
  }
  if (html !== score.last) { $('scoreList').innerHTML = html; $('total').textContent = total; score.last = html; }
}

/* ---------- camera ---------- */
let follow = false;
function look(px, py, pz, tx, ty, tz) { cam.position.set(px, py, pz); orbit.target.set(tx, ty, tz); orbit.update(); }
const VIEWS = {
  field: () => { const k = cam.aspect < 1 ? 1.75 : 1; look(101, 120 * k, 105 * k, 101, 0, -52); }, top: () => look(101, cam.aspect < 1 ? 380 : 185, -57, 101, 0, -57.1),
  robot: () => { const p = robot.pose(), h = p.heading * DEG; look(p.x / 10 - Math.sin(h) * 45 + 14, 38, -p.y / 10 + Math.cos(h) * 45, p.x / 10, 5, -p.y / 10); follow = true; },
  M01: () => { const k = cam.aspect < 1 ? 1.5 : 1; look(94, 50 * k, 26 * k, 94, 5, -13); }, M02: () => { const k = cam.aspect < 1 ? 1.35 : 1; look(63 - 20 * k, 10 + 11 * k, -53 + 24 * k, 63, 10, -53); }, M03: () => look(46, 24, -36, 9, 4, -63), M04: () => look(48, 30, -72, 15, 3, -102), M05: () => look(66, 30, -72, 40, 7, -108), M06: () => look(122, 26, -80, 150, 4, -106), M07: () => look(186, 24, -72, 160, 8, -103), M11: () => look(152, 30, -26, 141, 4, -58)
};
document.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => { follow = false; VIEWS[b.dataset.view](); }));
const lastP = new THREE.Vector3();
function followCam() {
  const t = robot.body.rb.translation(), p = new THREE.Vector3(t.x, 5, t.z);
  if (follow) { const d = p.clone().sub(orbit.target); cam.position.add(d); orbit.target.copy(p); } lastP.copy(p);
}

/* ---------- controls ---------- */
const say = (t) => { $('simSay').textContent = t; };
function stopRun() { runner = null; robot.drive(0, 0); $('runBtn').textContent = '▶ Run'; }
$('runBtn').onclick = () => {
  if (runner) { stopRun(); say('Stopped.'); return; }
  program = $('program').value; save(); const { steps, errors, setup } = parseProgram(program);
  if (errors.length) { say(errors[0]); return; }
  if (setup.wheel && (setup.wheel !== opt.wheel || setup.axle !== opt.axle)) { opt.wheel = setup.wheel; opt.axle = setup.axle; showOpt(); save(); build(); }
  if (!steps.length) { say(setup.wheel ? `Wheels set: ${opt.wheel} mm, ${opt.axle} mm apart. Now add a move, like: robot.straight(300)` : 'Write a move first, like: drive 300'); return; }
  runner = new Runner(robot, steps); $('runBtn').textContent = '■ Stop'; say('Running…');
};
$('resetBtn').onclick = () => { katydid = (katydid + 1) % 3; build(); say('Field reset. The katydid moved to another nest spot.'); };
$('startHere').onclick = () => { const p = robot.pose(); start = { x: Math.round(p.x), y: Math.round(p.y), heading: Math.round(p.heading) }; showStart(); save(); say('Saved. Reset puts the robot here.'); };
$('program').value = program; $('program').addEventListener('change', () => { program = $('program').value; save(); });
$('slow').onchange = () => { speed = $('slow').checked ? 0.25 : 1; };
function showStart() { ['x', 'y', 'heading'].forEach((k) => { $('st-' + k).value = start[k]; }); }
['x', 'y', 'heading'].forEach((k) => $('st-' + k).addEventListener('change', () => { const v = Number($('st-' + k).value); if (Number.isFinite(v)) start[k] = v; save(); build(); })); showStart();
document.querySelectorAll('[data-opt]').forEach((el) => {
  const k = el.dataset.opt, num = el.tagName === 'INPUT', out = el.parentElement.querySelector('output');
  const show = () => { if (out) out.textContent = el.value + (el.dataset.unit || ''); }; el.value = opt[k]; show();
  el.addEventListener('input', show);
  el.addEventListener('change', () => { let v = num ? Number(el.value) : el.value; if (el.hasAttribute('data-num')) v = Number(v); if (num) { v = Math.max(Number(el.min), Math.min(Number(el.max), v || Number(el.min))); el.value = v; } opt[k] = v; if (k === 'port') { opt.offset = v === 'left' ? -24 : 24; showOpt(); } save(); build(); say('Robot rebuilt. Field reset.'); });
});
$('defaultsBtn').onclick = () => { Object.assign(opt, DEFAULTS); save(); showOpt(); build(); };

/* ---------- examples that work: a starting point to improve on ---------- */
const EXAMPLES = {
  M01: { offset: 0, shape: 'fork', width: 17, len: 22, height: 70, armStart: -15, armSpeed: 60, start: [995, 306, 180], prog: '# Fork under the cables, lift the drone, back away (20 points)\n# Bonus: can you slide the red marker under the LiDAR map to flip it?\ndrive 65\narm 80\ndrive 40\nwait 0.5\ndrive -200\nwait 0.5' },
  M02: { offset: 0, shape: 'hookup', width: 3, len: 16, height: 60, armStart: -15, armSpeed: 90, start: [452, 341, 45], prog: '# Reach under the seeds, pull the hanging one clear, then lift (30 points)\ndrive 100\narm 5\ndrive -35\narm 40\ndrive -30\narm 90\ndrive -150' },
  M03: { offset: 0, shape: 'hookdown', width: 1, len: 13, height: 130, armStart: 10, start: [128, 379, 0], prog: '# Hook a red lever, pull it back, let go\ndrive 140\narm -25\ndrive -110\narm 30\nwait 1' },
  M04: { offset: 0, shape: 'beam', width: 1, len: 13, height: 65, armStart: 0, start: [361, 772, -45], prog: '# Reach through the loop, lift, back away\ndrive 200\narm 60\nwait 0.5\ndrive -250\nwait 1' },
  M05: { offset: 0, shape: 'hookdown', width: 4, len: 20, height: 65, armStart: -35, start: [362, 777, 0], prog: '# Lift the first red ball and push it over (10 points)\n# Can you reach the 20 point position?\ndrive 90\narm 13\ndrive 90\narm -25\ndrive -200' },
  M06: { offset: 0, shape: 'plough', width: 5, len: 9, height: 35, armStart: 0, start: [1322, 847, 45], prog: '# Push the ant home slowly so the leaves stay in (40 points)\n# Try speed 200 and watch what happens!\nspeed 80\ndrive 140\nspeed 200\ndrive -120\nwait 1' },
  M07: { offset: 0, shape: 'hookdown', width: 5, len: 16, height: 70, armStart: -1, armSpeed: 90, start: [1608, 735, 0], prog: '# Reach over the red handle, hook it, pull, let go (20 points)\ndrive 97\narm -13\ndrive -65\narm 25\ndrive -120\nwait 1' },
  M11: { offset: 0, shape: 'hookdown', width: 1, len: 13, height: 100, armStart: 20, start: [1669, 421, -45], prog: '# Hook the end of the red bar and pull the cover down\ndrive 150\narm -20\ndrive -200' }
};
const showOpt = () => document.querySelectorAll('[data-opt]').forEach((el) => { el.value = opt[el.dataset.opt]; el.dispatchEvent(new Event('input')); });
$('example').onchange = () => {
  const id = $('example').value, e = EXAMPLES[id]; if (!e) return;
  const { start: st, prog, ...att } = e; Object.assign(opt, DEFAULTS, att); start = { x: st[0], y: st[1], heading: st[2] }; program = prog; katydid = 0;
  $('program').value = prog; showOpt(); showStart(); save(); build(); follow = false; VIEWS[id](); say(`${id} example loaded. Press Run.`);
};

/* ---------- loop ---------- */
function size() { const w = stage.clientWidth, h = stage.clientHeight; renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
new ResizeObserver(size).observe(stage);
let last = 0, acc = 0, frames = 0;
function frame(t) {
  requestAnimationFrame(frame); const dt = Math.min(0.05, (t - last) / 1000 || 0); last = t;
  if (running) { acc += dt * speed; const t0 = performance.now(); while (acc >= DT) { tick(); acc -= DT; if (performance.now() - t0 > 28) { acc = 0; break; } } }
  W.sync(); followCam(); orbit.update();
  if (++frames % 12 === 0) { score(); const p = robot.pose(); $('readout').textContent = `x ${p.x.toFixed(0)}  y ${p.y.toFixed(0)} mm   heading ${p.heading.toFixed(0)}°   arm ${(robot.armAngle() / DEG).toFixed(0)}°${robot.stall ? '   MOTOR STALLED' : ''}`; }
  renderer.render(scene, cam);
}
RAPIER.init().then(() => {
  size(); build(); VIEWS.field(); $('simLoading').hidden = true; requestAnimationFrame(frame);
  window.sim = { get W() { return W; }, get robot() { return robot; }, get models() { return models; }, get scores() { return scores; }, get runner() { return runner; }, THREE, VIEWS, build, opt,
    set start(v) { start = v; }, set katydid(v) { katydid = v; }, pause(v) { running = !v; }, fast(s) { for (let i = 0; i < s * 240; i++) tick(); W.sync(); score(); }, run(txt) { runner = new Runner(robot, parseProgram(txt).steps); }, hold: held };
}).catch((e) => { $('simLoading').textContent = 'The simulator could not start. Check the internet connection and reload.'; console.error(e); });
