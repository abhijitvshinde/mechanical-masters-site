// Mission Simulator core: builds LEGO-like parts that are both drawn (three.js) and
// simulated (Rapier). Units: centimetres, grams, seconds. World axes: x = mat X (right),
// y = up, z = minus mat Y (so "up the mat" is -z).
import * as THREE from 'three';
export const LU = 0.8;              // one LEGO unit (hole to hole) = 8 mm
export const DEG = Math.PI / 180;
export const G = 981;

// Collision groups: who can touch whom
const BIT = { mat: 1, base: 2, robot: 4, mech: 8, loose: 16, trunk: 32 };
const HITS = {
  mat: 4 | 8 | 16, base: 4 | 16, robot: 1 | 2 | 8 | 16 | 32, trunk: 4,
  mech: 1 | 4 | 16, loose: 1 | 2 | 4 | 8 | 16
};
export const groupBits = (g) => (BIT[g] << 16) | HITS[g];

/* ---------- drawing helpers ---------- */
const matCache = new Map(), geoCache = new Map();
export function material(c, o = {}) {
  const k = c + JSON.stringify(o);
  if (!matCache.has(k)) matCache.set(k, new THREE.MeshStandardMaterial({ color: c, roughness: 0.42, metalness: 0, ...o }));
  return matCache.get(k);
}
function geo(key, make) { if (!geoCache.has(key)) geoCache.set(key, make()); return geoCache.get(key); }

function beamGeo(n) {      // Technic beam: rounded ends, round holes. Runs along +x from hole 0, holes along z.
  return geo('beam' + n, () => {
    const r = LU / 2 - 0.02, L = (n - 1) * LU, s = new THREE.Shape();
    s.moveTo(0, -r); s.lineTo(L, -r); s.absarc(L, 0, r, -Math.PI / 2, Math.PI / 2, false);
    s.lineTo(0, r); s.absarc(0, 0, r, Math.PI / 2, Math.PI * 1.5, false);
    for (let i = 0; i < n; i++) { const h = new THREE.Path(); h.absarc(i * LU, 0, 0.25, 0, Math.PI * 2, true); s.holes.push(h); }
    const g = new THREE.ExtrudeGeometry(s, { depth: LU - 0.04, bevelEnabled: false, curveSegments: 10 });
    g.translate(0, 0, -(LU - 0.04) / 2); return g;
  });
}
const AX = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) };
const v3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);
export const quatX = (a) => new THREE.Quaternion().setFromAxisAngle(AX.x, a);
export const quatY = (a) => new THREE.Quaternion().setFromAxisAngle(AX.y, a);

// Turn one part description into {geometry, position, quaternion, collider shape}
function resolve(p) {
  const pos = v3(p.at || [0, 0, 0]);
  let q = new THREE.Quaternion();
  if (p.rot) q.setFromEuler(new THREE.Euler(p.rot[0], p.rot[1], p.rot[2]));
  if (p.s === 'beam') {
    const d = v3(p.dir).normalize(), ax = AX[p.axis || 'x'].clone();
    const m = new THREE.Matrix4().makeBasis(d, ax.clone().cross(d), ax);
    q = new THREE.Quaternion().setFromRotationMatrix(m);
    const len = (p.n - 1) * LU;
    return { geo: beamGeo(p.n), pos, q, cpos: pos.clone().addScaledVector(d, len / 2), half: [len / 2 + 0.36, 0.37, p.thin ? 0.3 : 0.37], vol: (len + 0.8) * 0.5 };
  }
  if (p.s === 'box') return { geo: geo('box' + p.size, () => new THREE.BoxGeometry(...p.size)), pos, q, cpos: pos, half: p.size.map((x) => x / 2), vol: p.size[0] * p.size[1] * p.size[2] };
  if (p.s === 'ball') return { geo: geo('ball' + p.r, () => new THREE.SphereGeometry(p.r, 20, 14)), pos, q, cpos: pos, ball: p.r, vol: 4.19 * p.r ** 3 };
  if (p.s === 'cyl') {
    if (p.axis === 'x') q.multiply(new THREE.Quaternion().setFromAxisAngle(AX.z, Math.PI / 2));
    if (p.axis === 'z') q.multiply(new THREE.Quaternion().setFromAxisAngle(AX.x, Math.PI / 2));
    const r2 = p.r2 === undefined ? p.r : p.r2;
    return { geo: geo('cyl' + [p.r, r2, p.h], () => new THREE.CylinderGeometry(r2, p.r, p.h, 22)), pos, q, cpos: pos, cyl: [p.h / 2, Math.max(p.r, r2)], vol: 3.14 * p.r * p.r * p.h };
  }
  if (p.s === 'tube') {    // smooth hose through points; colliders are capsules between them
    const pts = p.pts.map(v3), curve = new THREE.CatmullRomCurve3(pts);
    return { geo: new THREE.TubeGeometry(curve, pts.length * 4, p.r, 8), pos: new THREE.Vector3(), q, tube: pts, r: p.r, vol: 0.12 * curve.getLength() };
  }
  if (p.s === 'geo') return { geo: p.geo, pos, q, vol: 0 };
  throw new Error('Unknown part ' + p.s);
}
function studs(g, p) {     // little studs on top of a plate (looks only)
  const [nx, nz] = p.studs, n = nx * nz;
  const im = new THREE.InstancedMesh(geo('stud', () => new THREE.CylinderGeometry(0.24, 0.24, 0.17, 12)), material(p.c), n), m = new THREE.Matrix4();
  let i = 0;
  for (let a = 0; a < nx; a++) for (let b = 0; b < nz; b++) im.setMatrixAt(i++, m.makeTranslation((a - (nx - 1) / 2) * LU, p.size[1] / 2 + 0.08, (b - (nz - 1) / 2) * LU));
  im.castShadow = false; im.receiveShadow = true; g.add(im);
}

/* ---------- the simulated world ---------- */
export class World {
  constructor(RAPIER, scene) {
    this.R = RAPIER; this.scene = scene; this.bodies = []; this.onStep = [];
    this.w = new RAPIER.World({ x: 0, y: -G, z: 0 });
    this.w.timestep = 1 / 240;
    this.w.integrationParameters.numSolverIterations = 8;
    this.group = new THREE.Group(); scene.add(this.group);
    this.owner = new Map();          // collider handle -> {tag, body}
  }
  // frame = {pos: Vector3, yaw}: where the whole model stands. pos/q = body pose inside that frame.
  body({ name, tag, frame, pos = [0, 0, 0], phi = 0, q, fixed = false, kinematic = false, group = 'base', mass = 10, parts, friction = 0.35, damping = 1.5, linDamping = 0.05 }) {
    const R = this.R, fq = quatY(frame ? frame.yaw : 0);
    const wp = v3(pos).applyQuaternion(fq).add(frame ? frame.pos : new THREE.Vector3());
    const wq = fq.clone().multiply(q || quatX(phi));
    const d = (fixed ? R.RigidBodyDesc.fixed() : kinematic ? R.RigidBodyDesc.kinematicPositionBased() : R.RigidBodyDesc.dynamic())
      .setTranslation(wp.x, wp.y, wp.z).setRotation(wq).setAngularDamping(damping).setLinearDamping(linDamping).setCcdEnabled(!fixed);
    const rb = this.w.createRigidBody(d), g = new THREE.Group();
    const res = parts.map((p) => ({ p, r: resolve(p) }));
    const solid = res.filter(({ p }) => p.solid !== false && p.s !== 'geo');
    const vol = solid.reduce((a, { p, r }) => a + r.vol * (p.heavy || 1), 0) || 1;
    res.forEach(({ p, r }) => {
      if (p.hidden) return;
      const m = new THREE.Mesh(r.geo, material(p.c || '#999', p.mat || {}));
      m.position.copy(r.pos); m.quaternion.copy(r.q); m.castShadow = m.receiveShadow = true; g.add(m);
      if (p.studs) studs(m, p);
    });
    solid.forEach(({ p, r }) => {
      const add = (desc, at, qq, share) => {
        desc.setTranslation(at.x, at.y, at.z).setRotation(qq).setMass(mass * share)
          .setFriction(p.friction === undefined ? friction : p.friction).setRestitution(0.05).setCollisionGroups(groupBits(p.group || group));
        if (p.friction === 0) desc.setFrictionCombineRule(R.CoefficientCombineRule.Min);
        const c = this.w.createCollider(desc, rb); this.owner.set(c.handle, { tag, name }); return c;
      };
      const share = r.vol * (p.heavy || 1) / vol;
      if (r.half) add(R.ColliderDesc.cuboid(...r.half), r.cpos, r.q, share);
      else if (r.ball) add(R.ColliderDesc.ball(r.ball), r.cpos, r.q, share);
      else if (r.cyl) add(R.ColliderDesc.cylinder(...r.cyl), r.cpos, r.q, share);
      else if (r.tube) for (let i = 1; i < r.tube.length; i++) {
        const a = r.tube[i - 1], b = r.tube[i], dir = b.clone().sub(a), L = dir.length();
        add(R.ColliderDesc.capsule(L / 2, r.r), a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(AX.y, dir.normalize()), share / (r.tube.length - 1));
      }
    });
    this.group.add(g);
    const b = { name, tag, rb, g, frame, phi0: phi, home: { p: wp.clone(), q: wq.clone() } };
    this.bodies.push(b); this.draw(b); return b;
  }
  // Hinge about the model's x axis at `at` (inside the model frame). Limits are the angle of b minus a.
  hinge(a, b, at, limits, axis = { x: 1, y: 0, z: 0 }) {
    const fq = quatY(a.frame ? a.frame.yaw : 0);
    const P = v3(at).applyQuaternion(fq).add(a.frame ? a.frame.pos : new THREE.Vector3());
    const loc = (o) => P.clone().sub(o.home.p).applyQuaternion(o.home.q.clone().invert());
    const j = this.w.createImpulseJoint(this.R.JointData.revolute(loc(a), loc(b), axis), a.rb, b.rb, true);
    j.setContactsEnabled(false);
    if (limits) j.setLimits(limits[0], limits[1]);
    return j;
  }
  // Straight slide: b moves along `dir` (in both bodies' own axes, which must start lined up)
  slide(a, b, at, dir, limits) {
    const P = v3(at).applyQuaternion(quatY(a.frame.yaw)).add(a.frame.pos), loc = (o) => P.clone().sub(o.home.p).applyQuaternion(o.home.q.clone().invert());
    const j = this.w.createImpulseJoint(this.R.JointData.prismatic(loc(a), loc(b), v3(dir)), a.rb, b.rb, true);
    j.setContactsEnabled(false); j.setLimits(limits[0], limits[1]); return j;
  }
  // Angle about the model's x axis (0 = as designed upright), -180..180 deg
  phi(b) {
    const q = new THREE.Quaternion().copy(b.rb.rotation()), f = quatY(b.frame ? b.frame.yaw : 0).invert().multiply(q);
    const u = new THREE.Vector3(0, 1, 0).applyQuaternion(f);
    return Math.atan2(u.z, u.y) / DEG;
  }
  point(b, at) { return v3(at).applyQuaternion(new THREE.Quaternion().copy(b.rb.rotation())).add(v3(Object.values(b.rb.translation()))); }
  still(b) { const l = b.rb.linvel(), a = b.rb.angvel(); return Math.hypot(l.x, l.y, l.z) < 1.5 && Math.hypot(a.x, a.y, a.z) < 0.5; }
  // Names of models that bodies with `tag` are touching right now
  touching(tag) {
    const out = new Set();
    this.bodies.filter((b) => b.tag === tag).forEach((b) => {
      for (let i = 0; i < b.rb.numColliders(); i++) {
        const c = b.rb.collider(i);
        this.w.contactPairsWith(c, (o) => {
          const w = this.owner.get(o.handle); if (!w || w.tag === tag || out.has(w.tag)) return;
          this.w.contactPair(c, o, (m) => { if (m.numContacts() && m.contactDist(0) < 0.03) out.add(w.tag); });
        });
      }
    });
    return out;
  }
  draw(b) { const t = b.rb.translation(), r = b.rb.rotation(); b.g.position.set(t.x, t.y, t.z); b.g.quaternion.set(r.x, r.y, r.z, r.w); }
  sync() { this.bodies.forEach((b) => { if (!b.rb.isFixed()) this.draw(b); }); }
  step() { this.onStep.forEach((f) => f()); this.w.step(); }
  dispose() { this.scene.remove(this.group); this.w.free(); }
}
