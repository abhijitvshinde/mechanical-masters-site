// 3D view for the Strategy planner: the competition mat, a simple marker model for every
// mission spot, the active run's path and the robot (also while "Play run" is running).
// Loaded only when someone opens the 3D view. Planner data comes from window.rtPlanner.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const P = window.rtPlanner;
const DEG = Math.PI / 180;
const WALL_T = 38, WALL_H = 70;     // table border board: about 1.5 in thick, 2.75 in tall

function textSprite(text, size, bg, fg) {
  const c = document.createElement('canvas'), ctx = c.getContext('2d'), fs = 44;
  ctx.font = `700 ${fs}px Outfit, system-ui, sans-serif`;
  const w = Math.ceil(ctx.measureText(text).width) + 28;
  c.width = w; c.height = fs + 22;
  ctx.font = `700 ${fs}px Outfit, system-ui, sans-serif`;
  ctx.fillStyle = bg; ctx.beginPath(); ctx.roundRect(0, 0, w, c.height, 14); ctx.fill();
  ctx.fillStyle = fg; ctx.textBaseline = 'middle'; ctx.fillText(text, 14, c.height / 2 + 2);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  sp.scale.set(size * w / c.height, size, 1); sp.renderOrder = 10;
  return sp;
}

export class Field3D {
  constructor(box) {
    this.box = box;
    const W = P.MAT_W, H = P.MAT_H;
    this.r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    this.r.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.r.shadowMap.enabled = true;
    box.appendChild(this.r.domElement);
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#0b1a2b');
    this.cam = new THREE.PerspectiveCamera(40, 1, 10, 30000);
    this.cam.position.set(0, 1500, 1500);
    this.ctl = new OrbitControls(this.cam, this.r.domElement);
    this.ctl.enableDamping = true; this.ctl.maxPolarAngle = Math.PI * 0.48;
    this.ctl.target.set(0, 0, 0);

    this.scene.add(new THREE.HemisphereLight('#ffffff', '#6b7380', 1.5));
    const sun = new THREE.DirectionalLight('#ffffff', 1.6);
    sun.position.set(-700, 2200, 900); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -1300, right: 1300, top: 900, bottom: -900, near: 100, far: 5000 });
    this.scene.add(sun);

    // table, mat, walls
    const body = new THREE.Mesh(new THREE.BoxGeometry(W + 2 * WALL_T, 40, H + 2 * WALL_T), new THREE.MeshStandardMaterial({ color: '#5b4330' }));
    body.position.y = -20.5; this.scene.add(body);
    const matMat = new THREE.MeshStandardMaterial({ color: '#2f7a3a', roughness: 0.9 });
    new THREE.TextureLoader().load('assets/field-mat.jpg?v=2', (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; matMat.map = t; matMat.color.set('#ffffff'); matMat.needsUpdate = true; });
    const mat = new THREE.Mesh(new THREE.PlaneGeometry(W, H), matMat);
    mat.rotation.x = -Math.PI / 2; mat.receiveShadow = true; this.scene.add(mat);
    const wood = new THREE.MeshStandardMaterial({ color: '#c99a66', roughness: 0.8 });
    [[W / 2, -WALL_T / 2, W + 2 * WALL_T, WALL_T], [W / 2, H + WALL_T / 2, W + 2 * WALL_T, WALL_T],
     [-WALL_T / 2, H / 2, WALL_T, H], [W + WALL_T / 2, H / 2, WALL_T, H]].forEach(([x, y, w, d]) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, WALL_H, d), wood);
      m.position.copy(this.v(x, y, WALL_H / 2)); m.castShadow = m.receiveShadow = true; this.scene.add(m);
    });

    // mission markers: a small block per spot (not the real LEGO model), number + name on top
    this.pickables = [];
    const done = new Set(P.plan().runs.flatMap((r) => r.missions));
    Object.entries(P.SPOTS).forEach(([id, [fx, fy]]) => {
      const mid = id === '10b' ? 'M10' : id, n = +mid.slice(1);
      const hgt = 70 + (n * 37) % 90;
      const col = done.has(mid) ? '#a6e22e' : '#ef4444';
      const block = new THREE.Mesh(new THREE.BoxGeometry(110, hgt, 110), new THREE.MeshStandardMaterial({ color: col, roughness: 0.6, transparent: true, opacity: 0.88 }));
      block.position.copy(this.v(fx * W, fy * H, hgt / 2)); block.castShadow = true;
      block.userData.mission = mid; this.scene.add(block); this.pickables.push(block);
      const top = new THREE.Mesh(new THREE.BoxGeometry(124, 10, 124), new THREE.MeshStandardMaterial({ color: '#ffffff' }));
      top.position.copy(this.v(fx * W, fy * H, hgt + 5)); top.userData.mission = mid; this.scene.add(top); this.pickables.push(top);
      const lab = textSprite(mid + ' ' + (P.missionName[mid] || ''), 40, 'rgba(6,18,31,.85)', '#fff');
      lab.position.copy(this.v(fx * W, fy * H, hgt + 70)); this.scene.add(lab);
    });

    this.pathGroup = new THREE.Group(); this.scene.add(this.pathGroup);
    this.robot = new THREE.Group(); this.scene.add(this.robot);
    this.pathKey = ''; this.robotKey = '';

    // click a mission block -> photo card
    this.ray = new THREE.Raycaster();
    let downAt = null;
    this.r.domElement.addEventListener('pointerdown', (e) => { downAt = [e.clientX, e.clientY]; });
    this.r.domElement.addEventListener('pointerup', (e) => {
      if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 5) return;
      const b = this.r.domElement.getBoundingClientRect();
      this.ray.setFromCamera(new THREE.Vector2((e.clientX - b.left) / b.width * 2 - 1, -(e.clientY - b.top) / b.height * 2 + 1), this.cam);
      const hit = this.ray.intersectObjects(this.pickables)[0];
      this.showCard(hit ? hit.object.userData.mission : null);
    });
    this.card = document.createElement('div'); this.card.className = 'rt-3dcard'; this.card.hidden = true;
    box.appendChild(this.card);

    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(box); this.resize();
    this.view('angle');
    const loop = () => { if (!this.alive) return; this.update(); this.ctl.update(); this.r.render(this.scene, this.cam); requestAnimationFrame(loop); };
    this.alive = true; requestAnimationFrame(loop);
  }

  // mat mm (x from left, y from top, z up) -> three vector (mat centred on the origin)
  v(x, y, z = 0) { return new THREE.Vector3(x - P.MAT_W / 2, z, y - P.MAT_H / 2); }

  resize() {
    const w = this.box.clientWidth || 1, h = this.box.clientHeight || 1;
    this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
  }

  view(kind) {
    if (kind === 'top') { this.cam.position.set(0, 2300, 1); }
    else if (kind === 'home') { this.cam.position.set(0, 650, 1500); }
    else { this.cam.position.set(-200, 1150, 1250); }
    this.ctl.target.set(0, 0, 0);
  }

  showCard(mid) {
    if (!mid) { this.card.hidden = true; return; }
    this.card.replaceChildren();
    const img = document.createElement('img'); img.src = 'assets/missions/' + mid + '.jpg'; img.alt = mid;
    const t = document.createElement('b'); t.textContent = mid + ' · ' + (P.missionName[mid] || '');
    const x = document.createElement('button'); x.type = 'button'; x.textContent = '✕'; x.onclick = () => { this.card.hidden = true; };
    this.card.append(x, t, img); this.card.hidden = false;
  }

  buildRobot(col) {
    const R = P.plan().robot, g = this.robot;
    g.clear();
    const m = new THREE.MeshStandardMaterial({ color: col, roughness: 0.5 });
    const dark = new THREE.MeshStandardMaterial({ color: '#1f2937' });
    const add = (w, l, hh, x, z, y0, mat) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, hh, l), mat || m); b.position.set(x, y0 + hh / 2, z); b.castShadow = true; g.add(b); };
    add(R.w, R.l, 110, 0, 0, 8);                                     // body (front = -z)
    add(R.w * 0.6, R.l * 0.5, 40, 0, R.l * 0.05, 118, dark);        // hub on top
    if (R.arm > 0) add(R.armW, R.arm, 30, 0, -R.l / 2 - R.arm / 2, 30);
    if (R.side === 'left' || R.side === 'both') add(R.sideW, R.sideL, 60, -R.w / 2 - R.sideW / 2, -R.l / 2 + R.sideL / 2, 20);
    if (R.side === 'right' || R.side === 'both') add(R.sideW, R.sideL, 60, R.w / 2 + R.sideW / 2, -R.l / 2 + R.sideL / 2, 20);
    [-1, 1].forEach((s) => {                                         // wheels
      const wd = Math.max(20, R.wheel || 60), wh = new THREE.Mesh(new THREE.CylinderGeometry(wd / 2, wd / 2, 16, 24), dark);
      wh.rotation.z = Math.PI / 2; wh.position.set(s * (R.w / 2 + 9), wd / 2, 0); g.add(wh);
    });
    const arrow = new THREE.Mesh(new THREE.ConeGeometry(R.w / 6, R.w / 3, 3), new THREE.MeshStandardMaterial({ color: '#ffffff' }));
    arrow.rotation.x = -Math.PI / 2; arrow.position.set(0, 160, -R.l / 4); g.add(arrow);
  }

  // where the robot stands when nothing is playing: the end of the run's last move
  restPose(items) {
    let p = null;
    items.forEach((it) => {
      if (it.t === 'robot') p = { x: it.x, y: it.y, h: it.h };
      else if (it.t === 'line') p = { x: it.b[0], y: it.b[1], h: P.lineH(it) };
    });
    return p;
  }

  update() {
    const plan = P.plan(), run = plan.runs[P.activeRun()], col = P.RUN_COLORS[P.activeRun() % P.RUN_COLORS.length];
    const pk = JSON.stringify([P.activeRun(), run.items]);
    if (pk !== this.pathKey) {                 // rebuild the path ribbons when the drawing changes
      this.pathKey = pk; this.pathGroup.clear();
      const mat = new THREE.MeshBasicMaterial({ color: col }), back = new THREE.MeshBasicMaterial({ color: '#ffffff' });
      run.items.filter((it) => it.t === 'line').forEach((it) => {
        const a = this.v(it.a[0], it.a[1], 3), b = this.v(it.b[0], it.b[1], 3), len = a.distanceTo(b);
        const rib = new THREE.Mesh(new THREE.BoxGeometry(14, 4, len), it.back ? back : mat);
        rib.position.copy(a).add(b).multiplyScalar(0.5); rib.lookAt(b.x, 3, b.z); this.pathGroup.add(rib);
      });
    }
    const rk = JSON.stringify([plan.robot, col]);
    if (rk !== this.robotKey) { this.robotKey = rk; this.buildRobot(col); }
    const a = P.anim(), pose = (a && a.pose) || this.restPose(run.items);
    this.robot.visible = !!pose;
    if (pose) { this.robot.position.copy(this.v(pose.x, pose.y, 0)); this.robot.rotation.y = -pose.h * DEG; }
  }

  dispose() { this.alive = false; this.ro.disconnect(); this.r.dispose(); this.r.domElement.remove(); this.card.remove(); }
}
