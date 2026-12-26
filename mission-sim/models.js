// BIOGLOW mission models. Sizes come from counting studs and holes in the official building
// instructions; positions come from the official wireframe sheet (mm from the mat's bottom-left
// corner). Simplified looks, real pivots and lever lengths. Not LEGO part files.
// Each model stands in its own frame: -z is the model's front, x is left/right, y is up.
import * as THREE from 'three';
import { LU, DEG } from './core.js?v=5';
const C = { lime: '#a4c51a', dgrey: '#5b6066', grey: '#a3a8ad', red: '#c91a12', black: '#1d1f21', brown: '#6b3a22', dbrown: '#4a2a1a', green: '#1f8f45', dgreen: '#17663a', bright: '#4fae3a', tan: '#d9c08a', nougat: '#b07a4a', white: '#f1f2ee', yellow: '#f0c31b', pink: '#ef6f8e', trans: '#7be6a0' };
export const MAT_W = 2019, MAT_H = 1143;
const frameAt = (x, y, yaw) => ({ pos: new THREE.Vector3(x / 10, 0, -y / 10), yaw });
const L = (...a) => a.map((n) => n * LU);

/* ===== M03 Flip the Rock =====
   Side view, in LEGO units: d = distance from the front, up = height. The rock platform hangs
   on two lime links (4 units long) and on the short legs of the two red levers (3 units). */
function rock(W) {
  const f = frameAt(80, 633, 0), tag = 'M03';
  const Z = (d) => (d - 6.5) * LU, P = (x, up, d) => [x * LU, up * LU, Z(d)];
  const B0 = [2.5, 1.5], L0 = [5, 5.5], P1 = [6.15, 3.14], P2 = [3.15, 3.14];  // [d, up]
  const base = W.body({ name: 'rock base', tag, frame: f, fixed: true, parts: [
    { s: 'box', at: P(0, 0.5, 4), size: L(11, 1, 5), c: C.dgrey },
    { s: 'beam', n: 11, at: P(-5, 1.5, 1), dir: [1, 0, 0], axis: 'z', c: C.lime }, { s: 'beam', n: 11, at: P(-5, 1.5, 7), dir: [1, 0, 0], axis: 'z', c: C.lime },
    { s: 'beam', n: 7, at: P(-5, 1.5, 1), dir: [0, 0, 1], c: C.lime }, { s: 'beam', n: 7, at: P(5, 1.5, 1), dir: [0, 0, 1], c: C.lime },
    { s: 'beam', n: 3, at: P(-1, 0.5, 1), dir: [1, 0, 0], axis: 'z', c: C.grey },
    ...[-1, 1].flatMap((s) => [
      { s: 'box', at: P(7 * s, 1.5, 3), size: L(0.96, 2.9, 2.9), c: C.dgrey },
      { s: 'beam', n: 7, at: P(7 * s, 0.5, 5), dir: [0, 1, 0], c: C.grey },
      { s: 'cyl', axis: 'z', r: 0.28, h: 1.6, at: P(7 * s, 0.7, 6.2), c: C.grey }, { s: 'cyl', axis: 'z', r: 0.28, h: 1.6, at: P(7 * s, 2.5, 6.2), c: C.grey },
      { s: 'beam', n: 3, at: P(7.9 * s, 0.6, 3), dir: [0, 0, 1], axis: 'x', c: C.black, thin: true }
    ]),
    // rests under the platform (the underground scene fills this gap on the real model)
    { s: 'box', at: P(0, 2.25, 6), size: L(9, 0.6, 0.8), c: C.dgrey, friction: 0.2 }, { s: 'box', at: P(0, 2.25, 1.4), size: L(9, 0.6, 0.6), c: C.dbrown, friction: 0.2 }
  ] });
  const linkAng = Math.atan2(P1[0] - B0[0], P1[1] - B0[1]);
  const link = W.body({ name: 'lime links', tag, frame: f, group: 'mech', mass: 5, pos: P(0, B0[1], B0[0]), phi: linkAng, parts: [-6, 6].map((x) => ({ s: 'beam', n: 5, at: [x * LU, 0, 0], dir: [0, 1, 0], c: C.lime, thin: true })) });
  // platform frame: origin at the back pin P1
  const dz = (d) => (d - P1[0]) * LU;
  const plat = W.body({ name: 'rock platform', tag, frame: f, group: 'loose', mass: 46, friction: 0.3, pos: P(0, P1[1], P1[0]), parts: [
    { s: 'box', at: [0, 0, dz(3.65)], size: L(11, 0.7, 5), c: C.dgrey },
    { s: 'beam', n: 11, at: [-5 * LU, 0, dz(7.15)], dir: [1, 0, 0], axis: 'z', c: C.grey },
    { s: 'beam', n: 11, at: [-5 * LU, 0, dz(1.15)], dir: [1, 0, 0], axis: 'z', c: C.grey }, { s: 'beam', n: 11, at: [-5 * LU, 0, dz(0.15)], dir: [1, 0, 0], axis: 'z', c: C.grey },
    // top scene: the mossy rock
    { s: 'box', at: [0, 0.52, dz(3.65)], size: L(8, 0.4, 8), c: C.grey, studs: [8, 8] },
    { s: 'box', at: [-0.4, 1.0, dz(3.9)], size: L(6, 0.9, 4), c: '#8c9196', rot: [0.12, 0, 0] }, { s: 'box', at: [0.3, 1.35, dz(4.6)], size: L(3.4, 0.9, 2.2), c: '#6d7277', rot: [0, 0.3, 0.1] },
    { s: 'box', at: [-2.4, 0.95, dz(1)], size: L(2, 1, 1.6), c: C.lime }, { s: 'box', at: [2.1, 0.95, dz(1)], size: L(2, 0.9, 1.6), c: C.lime },
    { s: 'box', at: [1.0, 1.2, dz(2.4)], size: L(2, 0.35, 1), c: C.trans, solid: false, mat: { transparent: true, opacity: 0.8 } },
    { s: 'cyl', r: 0.12, h: 0.9, at: [1.2, 2.1, dz(4.2)], c: '#8fe3f5', solid: false }, { s: 'cyl', r: 0.55, h: 0.12, at: [1.2, 2.5, dz(4.2)], c: '#8fe3f5', solid: false, mat: { transparent: true, opacity: 0.7 } },
    { s: 'ball', r: 0.3, at: [-1.3, 1.7, dz(5.4)], c: C.pink, solid: false },
    { s: 'box', at: [-2.0, -0.15, dz(-0.5)], size: L(2, 3, 0.35), c: C.green, solid: false }, { s: 'box', at: [2.0, -0.15, dz(-0.5)], size: L(2, 3, 0.35), c: C.green, solid: false },
    // hidden scene underneath: soil and roots
    { s: 'box', at: [0, -0.42, dz(3.9)], size: L(8, 0.3, 4), c: C.dbrown, solid: false }, { s: 'box', at: [0.8, -0.56, dz(3.7)], size: L(2, 0.25, 2), c: C.nougat, solid: false }
  ] });
  // red levers: origin at the corner pivot L0. Short leg to P2, long leg straight up.
  const sd = [0, (P2[1] - L0[1]), (P2[0] - L0[0])];
  const lever = W.body({ name: 'red levers', tag, frame: f, group: 'mech', mass: 12, damping: 2.5, pos: P(0, L0[1], L0[0]), parts: [-6, 6].flatMap((x) => [
    { s: 'beam', n: 4, at: [x * LU, 0, 0], dir: sd, c: C.red }, { s: 'beam', n: 6, at: [x * LU, 0, 0], dir: [0, 1, 0.03], c: C.red },
    { s: 'cyl', axis: 'x', r: 0.2, h: 0.9, at: [x * LU, 0, 0], c: C.yellow, solid: false }]) });
  W.hinge(base, link, P(0, B0[1], B0[0])); W.hinge(link, plat, P(0, P1[1], P1[0]));
  W.hinge(lever, plat, P(0, P2[1], P2[0])); W.hinge(base, lever, P(0, L0[1], L0[0]), [-0.03, 2.75]);
  // research flag: loose lime L that leans back against the lever until the rock is lifted
  const flag = W.body({ name: 'research flag', tag, frame: f, group: 'loose', mass: 3, damping: 1, pos: P(-6, 0.55, 1.4), phi: 96 * DEG, parts: [
    { s: 'beam', n: 4, at: [0, 0, 0], dir: [0, 0, -1], c: C.lime, thin: true }, { s: 'beam', n: 2, at: [0, 0, -3 * LU], dir: [0, 1, 0], c: C.lime, thin: true },
    { s: 'cyl', axis: 'x', r: 0.38, h: 0.7, at: [0.7, LU, -3 * LU], c: C.red, solid: false }] });
  W.hinge(base, flag, P(-6, 0.55, 1.4), [-0.12, 100 * DEG]);
  const home = plat.home.p.clone();
  return { id: 'M03', parts: { plat, lever, flag }, score: () => {
    const down = W.phi(flag) < 15;
    const back = Math.abs(W.phi(plat)) < 8 && home.distanceTo(new THREE.Vector3().copy(plat.rb.translation())) < 0.6;
    return [{ t: 'Research flag is down', p: 20, ok: down }, { t: 'Rock back in its starting place', p: 10, ok: down && back }];
  } };
}

/* ===== M04 Lucky Leaves ===== three open boxes, a loose leaf with a hose loop on each */
function leaves(W, opt) {
  const tag = 'M04', out = [], pods = [[104, 967, 90], [131, 1002, 45], [160, 1025, 0]];  // inner edge centre (mm), direction the leaf points
  const kat = opt.katydid;
  pods.forEach(([x, y, a], i) => {
    // model front (-z) points outward, away from the marked area
    const f = frameAt(x, y, a * DEG), z = (n) => -n * LU;
    W.body({ name: 'nest', tag, frame: f, fixed: true, parts: [
      { s: 'box', at: [0, 0.16, z(2.5)], size: L(6, 0.4, 5), c: C.dgreen },
      { s: 'box', at: [0, 0.16, z(5.8)], size: L(4, 0.4, 1.6), c: C.dgreen, studs: [4, 1] },
      { s: 'box', at: [-2 * LU - 0.2, 1.2, z(2.5)], size: [1.2, 1.7, 5 * LU], c: C.grey }, { s: 'box', at: [2 * LU + 0.2, 1.2, z(2.5)], size: [1.2, 1.7, 5 * LU], c: C.grey },
      { s: 'box', at: [0, 1.1, z(0.5)], size: [6 * LU, 1.5, LU], c: C.dgrey }, { s: 'box', at: [0, 1.35, z(4.5)], size: [6 * LU, 2.0, LU], c: C.dgrey },
      { s: 'box', at: [-2 * LU - 0.2, 2.13, z(2.5)], size: [1.22, 0.16, 5 * LU], c: C.bright, solid: false }, { s: 'box', at: [2 * LU + 0.2, 2.13, z(2.5)], size: [1.22, 0.16, 5 * LU], c: C.bright, solid: false },
      { s: 'box', at: [0, 2.43, z(4.5)], size: [6 * LU, 0.16, LU + 0.02], c: C.bright, solid: false }
    ] });
    const isK = i === kat, loop = [];
    for (let t = 0; t <= 14; t++) { const u = t / 14 * Math.PI * 2; loop.push([Math.sin(u) * 1.75 * (0.55 + 0.45 * Math.sin(u / 2)), 1.0 + 3.6 * (1 - Math.cos(u)), 0.05]); }
    const wing = new THREE.Shape(); wing.moveTo(-0.5, 0); wing.lineTo(0.5, 0); wing.lineTo(1.25, 3.6); wing.lineTo(0.22, 10.2); wing.lineTo(-0.22, 10.2); wing.lineTo(-1.25, 3.6); wing.closePath();
    const wg = new THREE.ExtrudeGeometry(wing, { depth: 0.45, bevelEnabled: true, bevelSize: 0.1, bevelThickness: 0.12, bevelSegments: 1 }); wg.rotateX(-Math.PI / 2);
    const leaf = W.body({ name: isK ? 'katydid' : 'leaf', tag, frame: f, group: 'loose', mass: 11, friction: 0.45, damping: 2, pos: [0, 2.25, 0.1], phi: 6 * DEG, parts: [
      { s: 'geo', geo: wg, c: C.green },
      { s: 'box', at: [0, 0.24, -2.4], size: [2.0, 0.5, 4.6], hidden: true, heavy: 0.5 }, { s: 'box', at: [0, 0.24, -7.2], size: [1.1, 0.5, 5], hidden: true, heavy: 0.5 },
      { s: 'box', at: [0, 0.65, -4.0], size: [0.9, 0.2, 5.6], c: C.dgreen, solid: false, studs: [1, 6] },
      { s: 'box', at: [0, -0.42, -2.0], size: [1.5, 0.7, 1.5], c: C.brown },
      { s: 'box', at: [0, 0.5, 0.1], size: [1.4, 0.8, 0.8], c: C.black, heavy: 3 }, { s: 'box', at: [0, 1.0, 0.05], size: [0.8, 0.3, 0.6], c: C.green, solid: false },
      { s: 'tube', pts: loop, r: 0.19, c: C.nougat, friction: 0.5 },
      ...(isK ? [-1, 1].flatMap((s) => [{ s: 'cyl', axis: 'x', r: 0.13, h: 0.8, at: [0.95 * s, -0.25, -4.9], c: C.black, solid: false, rot: [0, 0, 0.5 * s] }, { s: 'cyl', axis: 'x', r: 0.13, h: 0.8, at: [0.95 * s, -0.25, -5.6], c: C.black, solid: false, rot: [0, 0, 0.5 * s] }]) : [])
    ] });
    out.push(leaf);
  });
  let settled = null, kOut = false;
  const pos = (b) => new THREE.Vector3().copy(b.rb.translation());
  // leaf habitat = nest + the marked area next to it (mm)
  const inHabitat = (p) => { const X = p.x * 10, Y = -p.z * 10; return X > 45 && X < 200 && Y > 930 && Y < 1090; };
  return { id: 'M04', parts: { leaves: out }, score: () => {
    if (!settled) settled = out.map(pos);
    const moved = out.map((b, i) => pos(b).distanceTo(settled[i])), k = out[kat];
    const free = out.filter((b, i) => i !== kat && moved[i] > 4 && !touchesNest(W, b)).length;
    if (!inHabitat(pos(k))) kOut = true;
    const zero = !inHabitat(pos(k));
    return [{ t: 'One leaf completely off the nest', p: 10, ok: free >= 1 && !zero }, { t: 'Second leaf off, katydid still in its place', p: 20, ok: free === 2 && moved[kat] < 1.2 && !kOut }];
  }, settle: () => { settled = out.map(pos); } };
}
function touchesNest(W, b) {
  let hit = false;
  for (let i = 0; i < b.rb.numColliders() && !hit; i++) {
    const c = b.rb.collider(i);
    W.w.contactPairsWith(c, (o) => { const w = W.owner.get(o.handle); if (w && w.name === 'nest') W.w.contactPair(c, o, (m) => { if (m.numContacts() && m.contactDist(0) < 0.03) hit = true; }); });
  }
  return hit;
}

/* ===== M05 Reaching Roots ===== a folding tree: trunk hinge (H1), then a second hinge (H2).
   Angles are measured from straight up; plus = towards the front (away from the wall). */
function roots(W) {
  const tag = 'M05', f = frameAt(402, 1080, Math.PI), P = (x, up, d) => [x * LU, up * LU, d * LU];
  const dir = (t) => [0, Math.cos(t * DEG), -Math.sin(t * DEG)], add = (p, t, n) => { const v = dir(t); return [p[0], p[1] + v[1] * n * LU, p[2] + v[2] * n * LU]; };
  const H1 = P(0, 9.5, 0.5), T0 = 122, BEND = 53, A0 = 260;
  const side = (x, d) => ({ s: 'beam', n: 7, at: P(x, 0.5, d), dir: [0, 1, 0], c: C.grey });
  const base = W.body({ name: 'trunk', tag, frame: f, fixed: true, parts: [
    ...[-2, 2].flatMap((x) => [side(x, 0.5), side(x, 4.5), { s: 'beam', n: 5, at: P(x, 0.5, 0.5), dir: [0, 0, 1], axis: 'y', c: C.grey }, { s: 'beam', n: 5, at: P(x, 6.5, 0.5), dir: [0, 0, 1], axis: 'y', c: C.grey }]),
    { s: 'box', at: P(0, 1.5, 0.5), size: L(3, 3, 1), c: C.dgrey }, { s: 'beam', n: 5, at: P(-2, 1.6, 2.5), dir: [1, 0, 0], axis: 'y', c: C.brown },
    ...[-1, 1].flatMap((x) => [{ s: 'beam', n: 6, at: P(x, 4.8, 0.5), dir: [0, 0.96, 0], c: C.brown, group: 'trunk' }, { s: 'beam', n: 3, at: P(x, 9.5, 0.5), dir: dir(-BEND), c: C.brown, group: 'trunk' }]),
    ...[-1.9, 1.9].map((x) => ({ s: 'cyl', axis: 'x', r: 0.42, h: 0.75, at: P(x, 10.7, 2.1), c: C.green, group: 'trunk' })), { s: 'cyl', axis: 'x', r: 0.36, h: 1.6, at: P(0, 9.9, 2.4), c: C.nougat, group: 'trunk' },
    { s: 'box', at: P(0, 1.2, -1.5), size: L(4.6, 2.4, 3), c: C.brown }, { s: 'box', at: P(1.2, 2.2, -1.1), size: L(1.6, 0.9, 1.4), c: C.green, rot: [0.5, 0, 0], solid: false }, { s: 'box', at: P(0.2, 1.7, -2.5), size: L(1.6, 0.9, 1.4), c: C.green, rot: [0.5, 0, 0], solid: false },
    { s: 'box', at: P(-2, 0.7, -4.4), size: L(1, 1.4, 3), c: C.brown, rot: [-0.3, 0, 0] }
  ] });
  const corner = [0, 0, 0].map((_, i) => dir(0)[i] * 6 * LU);
  // extension in its own frame: straight up = angle 0
  const tip = add([0, corner[1], 0], BEND, 2);
  const ext = W.body({ name: 'trunk extension', tag, frame: f, group: 'mech', mass: 11, damping: 2, pos: H1, phi: -T0 * DEG, parts: [
    { s: 'beam', n: 7, at: [0, 0, 0], dir: [0, 1, 0], c: C.brown }, { s: 'beam', n: 3, at: [0, 6 * LU, 0], dir: dir(BEND), c: C.brown },
    { s: 'beam', n: 5, at: [0, 3 * LU, -LU * 0.02], dir: dir(-8), c: '#7d4529', solid: false },
    { s: 'cyl', axis: 'x', r: 0.33, h: 2.6, at: [LU * 3.3, tip[1], tip[2]], c: C.red }, { s: 'ball', r: 0.62, at: [LU * 5.4, tip[1], tip[2]], c: C.red },
    { s: 'cyl', axis: 'x', r: 0.36, h: 0.7, at: [-LU * 2, tip[1], tip[2]], c: C.green, solid: false }] });
  const tw = (() => { let p = H1.slice(); p = add(p, T0, 6); return add(p, T0 + BEND, 2); })();
  const up5 = dir(86), at5 = [0, 4 * LU, 0], end5 = at5.map((v, i) => v + up5[i] * 4 * LU);
  const arm = W.body({ name: 'root arm', tag, frame: f, group: 'loose', mass: 17, damping: 2, pos: tw, phi: -A0 * DEG, parts: [
    { s: 'beam', n: 7, at: [-LU, 0, 0], dir: [0, 1, 0], c: C.green, thin: true }, { s: 'beam', n: 7, at: [LU, 0, 0], dir: [0, 1, 0], c: C.green, thin: true },
    { s: 'cyl', axis: 'x', r: 0.33, h: 1.6, at: [0, 3 * LU, 0], c: C.brown, solid: false }, { s: 'cyl', axis: 'x', r: 0.33, h: 1.6, at: [0, 6 * LU, 0], c: C.brown, solid: false },
    { s: 'beam', n: 5, at: at5, dir: up5, c: C.brown }, { s: 'cyl', axis: 'x', r: 0.33, h: 3.0, at: [LU * 2.4, end5[1], end5[2]], c: C.red }, { s: 'ball', r: 0.62, at: [LU * 4.9, end5[1], end5[2]], c: C.red },
    { s: 'cyl', axis: 'x', r: 0.4, h: 0.8, at: [-LU, end5[1], end5[2]], c: C.green }, { s: 'cyl', r: 0.36, r2: 0.05, h: 2.6, at: [-LU * 1.2, end5[1] + 1.2, end5[2] - 0.7], rot: [-0.5, 0, 0], c: C.brown }] });
  W.hinge(base, ext, H1, [-123 * DEG, 35 * DEG]);
  W.hinge(ext, arm, tw, [-158 * DEG, 100 * DEG]);
  return { id: 'M05', parts: { ext, arm }, score: () => {
    const e = -W.phi(ext), a = -W.phi(arm), over = e < 0, full = e < -20 && a < -55 && a > -178;
    return [{ t: 'Plant root partly extended', p: 10, ok: over && !full }, { t: 'Plant root completely extended', p: 20, ok: full }];
  } };
}

/* ===== M11 Window to the Past ===== the root cover is a door hinged at the bottom, leaning shut */
function windowPast(W) {
  const tag = 'M11', f = frameAt(1416, 590, -135 * DEG), H = [0, 0.75, -3.9];
  const flower = (x, z, h, c) => [{ s: 'cyl', r: 0.12, h, at: [x, 7 + h / 2, z], c: C.bright, solid: false }, { s: 'cyl', r: 0.2, r2: 0.55, h: 0.6, at: [x, 7 + h, z], c, solid: false }];
  const base = W.body({ name: 'root window', tag, frame: f, fixed: true, parts: [
    { s: 'box', at: [0, 0.32, 0], size: [8, 0.64, 6.4], c: C.dbrown }, { s: 'box', at: [0, 0.3, -3.5], size: [6.4, 0.5, 0.9], c: C.grey },
    ...[-1, 1].flatMap((s) => [{ s: 'box', at: [3.2 * s, 2.1, 0.2], size: [1.6, 3, 5.9], c: C.brown }, { s: 'box', at: [3.2 * s, 4.7, 0.4], size: [1.5, 2.4, 4.6], c: C.brown }, { s: 'box', at: [3.3 * s, 6.1, 0.4], size: [0.8, 0.5, 4.2], c: '#dfe9ec', solid: false }]),
    { s: 'box', at: [0, 6.5, 0.4], size: [8, 0.34, 4.8], c: C.bright, studs: [10, 6] },
    { s: 'cyl', r: 0.75, r2: 0.3, h: 1.9, at: [-1.6, 7.6, -0.6], c: C.bright }, { s: 'box', at: [2.4, 7.1, 1.6], size: [2.4, 0.9, 1.4], c: C.green },
    { s: 'cyl', r: 0.2, r2: 0.5, h: 2.6, at: [0.6, 5.0, 0.6], c: C.tan, solid: false }, { s: 'ball', r: 0.6, at: [0.5, 3.4, 0.4], c: C.tan, solid: false },
    ...flower(-0.4, 0.6, 3.4, '#f29a1f'), ...flower(-1.3, 1.0, 2.4, C.yellow), ...flower(0.6, 1.2, 2.1, '#c58be0'), { s: 'ball', r: 0.35, at: [-2.9, 7.0, -0.9], c: C.red, solid: false },
    { s: 'cyl', r: 0.12, h: 1.6, at: [2.6, 7.8, -0.6], c: C.white, solid: false }, { s: 'cyl', r: 0.8, h: 0.2, at: [2.6, 8.6, -0.6], c: '#4aa3cf', solid: false }
  ] });
  // door frame: origin at the hinge; angle 0 = lying open on the mat, + = lifted
  const door = W.body({ name: 'root cover', tag, frame: f, group: 'mech', mass: 24, damping: 0.8, pos: H, phi: 107 * DEG, parts: [
    { s: 'box', at: [0, -0.2, -3.1], size: [8, 0.32, 4.8], c: C.brown, studs: [10, 6] },
    { s: 'box', at: [0, 0.08, -2.0], size: [1.6, 0.3, 3.4], c: C.grey, solid: false }, { s: 'box', at: [-2.4, 0.08, -2.0], size: [1.4, 0.3, 3.4], c: C.grey, solid: false },
    { s: 'box', at: [-1.6, -0.25, -5.75], size: [11.2, 0.62, 0.8], c: C.red }, { s: 'box', at: [-3.0, -0.6, -5.3], size: [3.2, 0.12, 1.6], c: C.black, solid: false }
  ] });
  W.hinge(base, door, H, [-0.12, 107.5 * DEG]);
  return { id: 'M11', parts: { door }, score: () => [{ t: 'Root cover is down, touching the mat', p: 20, ok: W.phi(door) < 9 }] };
}

/* ===== M01 Drone Survey =====
   A folding A-frame. The pilot's seat turns on a fixed plate; two long "cables" (33 units, hole to
   hole) go to the drone and two more to the red scan marker, which slides on the mat. Push the
   marker towards the pilot and the drone goes up. The LiDAR map is a flap that lies face down over
   the survey area; the marker's sloped nose can slide under it and flip it. */
function drone(W) {
  const tag = 'M01', f = frameAt(1152, 55, Math.PI / 2), LEN = 33 * LU, yP = 1.9, yD = 3.3, yM = 1.3;
  const aA = Math.asin((yD - yP) / LEN), aB = Math.asin((yD - yM) / LEN), zD = -LEN * Math.cos(aA), zM = zD - LEN * Math.cos(aB);
  const base = W.body({ name: 'pilot plate', tag, frame: f, fixed: true, parts: [{ s: 'cyl', r: 3.2, h: 0.32, at: [0, 0.16, 0], c: C.grey }, { s: 'box', at: [0, 0.45, 0], size: [3.1, 0.26, 3.1], c: C.black, solid: false }] });
  const pilot = W.body({ name: 'pilot', tag, frame: f, group: 'mech', mass: 28, damping: 4, pos: [0, 0.6, 0], parts: [
    { s: 'cyl', r: 2.4, h: 0.32, at: [0, 0.16, 0], c: C.grey }, { s: 'box', at: [0, 0.45, 0], size: [3.2, 0.3, 1.6], c: '#b5d334', solid: false },
    ...[-1, 1].map((s) => ({ s: 'box', at: [1.9 * s, 0.95, 0], size: [1.3, 1.1, 1.6], c: C.dgrey })), ...[-1, 1].map((s) => ({ s: 'cyl', axis: 'x', r: 0.24, h: 1.2, at: [2.9 * s, yP - 0.6, 0], c: C.yellow, solid: false })),
    { s: 'box', at: [0, 1.5, 0.75], size: [1.4, 1.9, 0.25], c: '#b5d334', solid: false },
    { s: 'box', at: [0, 1.0, -0.3], size: [1.2, 0.5, 1.2], c: '#1b8a8f', solid: false }, { s: 'box', at: [0, 1.85, 0.15], size: [1.2, 1.2, 0.7], c: C.brown }, { s: 'ball', r: 0.52, at: [0, 2.95, 0.15], c: C.white, solid: false }, { s: 'box', at: [0, 1.7, -0.6], size: [0.8, 0.25, 0.4], c: C.black, solid: false },
    { s: 'cyl', r: 0.16, h: 3.4, at: [1.2, 2.0, -1.7], c: C.black, solid: false }, { s: 'cyl', axis: 'z', r: 0.95, h: 0.12, at: [1.2, 3.6, -2.0], c: '#dff3fb', solid: false, mat: { transparent: true, opacity: 0.6 } }, { s: 'cyl', axis: 'z', r: 0.2, h: 1.1, at: [1.2, 3.6, -2.6], c: '#c9962c', solid: false }
  ] });
  const rods = (x) => [-1, 1].flatMap((s) => [{ s: 'cyl', axis: 'z', r: 0.22, h: LEN - 0.8, at: [x * s, 0, -LEN / 2], c: C.black }, { s: 'cyl', axis: 'x', r: 0.36, h: 0.75, at: [x * s, 0, 0], c: C.black, solid: false }, { s: 'cyl', axis: 'x', r: 0.36, h: 0.75, at: [x * s, 0, -LEN], c: C.black, solid: false }]);
  const linkA = W.body({ name: 'cables', tag, frame: f, group: 'mech', mass: 11, damping: 1, pos: [0, yP, 0], phi: aA, parts: rods(2.95) });
  const dr = W.body({ name: 'drone', tag, frame: f, group: 'loose', mass: 26, damping: 3, pos: [0, yD, zD], parts: [
    { s: 'box', at: [0, 0.96 - yD, 0], size: [1.6, 1.92, 1.6], c: '#8fdcf0', heavy: 2, friction: 0.3, mat: { transparent: true, opacity: 0.8 } }, { s: 'box', at: [0, 2.08 - yD, 0], size: [1.6, 0.32, 3.2], c: '#4db8dd' },
    { s: 'box', at: [0, 2.7 - yD, 0], size: [1.6, 0.95, 1.6], c: C.red }, ...[-1, 1].map((s) => ({ s: 'box', at: [0, 2.7 - yD, 1.2 * s], size: [1.5, 0.95, 0.8], c: C.dgrey })),
    { s: 'box', at: [0, 0.05, 0], size: [1.6, 0.32, 4.8], c: C.white }, { s: 'box', at: [0, 0.05, 0], size: [3.9, 0.34, 1.6], c: C.white }, { s: 'cyl', axis: 'x', r: 0.23, h: 6.6, at: [0, 0, 0], c: C.tan, solid: false },
    ...[[0, 1.65], [0, -1.65], [1.5, 0], [-1.5, 0]].flatMap(([x, z]) => [{ s: 'cyl', r: 0.8, h: 0.3, at: [x, 0.38, z], c: C.black }, { s: 'cyl', r: 0.28, h: 0.06, at: [x, 0.55, z], c: C.white, solid: false }])
  ] });
  const linkB = W.body({ name: 'cables', tag, frame: f, group: 'mech', mass: 11, damping: 1, pos: [0, yD, zD], phi: -aB, parts: rods(2.1) });
  const slope = new THREE.Shape(); slope.moveTo(0, 0); slope.lineTo(1.6, 0); slope.lineTo(1.6, 0.16); slope.lineTo(0.8, 0.96); slope.lineTo(0, 0.96); slope.closePath();
  const sg = new THREE.ExtrudeGeometry(slope, { depth: 3.2, bevelEnabled: false }); sg.rotateY(Math.PI / 2); sg.translate(-1.6, 0, 0);
  const marker = W.body({ name: 'scan marker', tag, frame: f, group: 'loose', mass: 34, damping: 2, friction: 0.25, pos: [0, yM, zM], parts: [
    { s: 'box', at: [0, 0.2 - yM, 0], size: [2.8, 0.36, 3.4], c: '#8e120c', friction: 0.25 }, { s: 'box', at: [0, 0.52 - yM, 0], size: [3.2, 0.32, 4.8], c: C.red, friction: 0.15 },
    { s: 'geo', geo: sg, at: [0, 0.68 - yM, -0.8], c: C.red }, { s: 'box', at: [0, 1.13 - yM, -1.9], size: [3.2, 0.3, 1.1], rot: [-0.785, 0, 0], hidden: true, friction: 0.15 }, { s: 'box', at: [0, 1.16 - yM, -1.2], size: [3.2, 0.96, 0.8], hidden: true, friction: 0.15 },
    { s: 'box', at: [0, 1.16 - yM, 0.8], size: [3.2, 0.96, 3.2], c: C.red, friction: 0.15 }, { s: 'box', at: [0, 2.24 - yM, 1.2], size: [3.2, 1.28, 2.4], c: C.red, friction: 0.15 },
    { s: 'cyl', axis: 'x', r: 0.24, h: 5.0, at: [0, 0, 0], c: C.yellow, solid: false }
  ] });
  W.hinge(base, pilot, [0, 0.6, 0], null, { x: 0, y: 1, z: 0 });
  W.hinge(pilot, linkA, [0, yP, 0]); W.hinge(linkA, dr, [0, yD, zD]); W.hinge(dr, linkB, [0, yD, zD]); W.hinge(linkB, marker, [0, yM, zM]);

  /* LiDAR map. Its frame sits on the middle of the survey area and faces the pilot. */
  const m = frameAt(1058.5, 216, -150 * DEG), H = [0, 0.9, 2.5], S = Math.SQRT1_2 * 3 * LU;
  const stand = W.body({ name: 'map stand', tag, frame: m, fixed: true, parts: [
    { s: 'box', at: [0, 0.65, 3.25], size: [8.0, 1.3, 0.8], c: C.dgrey }, { s: 'box', at: [0, 1.38, 3.25], size: [3.2, 0.16, 0.8], c: '#3f444a', solid: false },
    ...[-1, 1].flatMap((s) => [{ s: 'box', at: [3.65 * s, 0.65, 1.7], size: [0.8, 1.3, 3.9], c: C.dgrey }, { s: 'box', at: [4.6 * s, 0.75, 2.45], size: [1.3, 1.5, 1.6], c: '#4d5258' }, { s: 'box', at: [2.6 * s, 0.75, 4.25], size: [1.6, 1.5, 1.3], c: '#4d5258' }]),
    { s: 'cyl', axis: 'x', r: 0.8, h: 0.14, at: [5.5, 0.85, 2.45], c: C.white }, { s: 'cyl', axis: 'x', r: 0.22, h: 1.7, at: [6.4, 0.85, 2.45], c: '#c9962c' }
  ] });
  const blob = (x, z, r, c) => ({ s: 'cyl', r, h: 0.34, at: [x, S + 0.78, z], c, solid: false }), z0 = S + 2 * LU;
  const map = W.body({ name: 'LiDAR map', tag, frame: m, group: 'mech', mass: 24, damping: 1.2, friction: 0.15, pos: H, phi: -146 * DEG, parts: [
    ...[-1, 1].flatMap((s) => [{ s: 'beam', n: 4, at: [2.8 * s, 0, 0], dir: [0, 1, 1], c: C.grey }, { s: 'beam', n: 4, at: [2.8 * s, S, S], dir: [0, 0, 1], c: C.grey }, { s: 'cyl', axis: 'x', r: 0.36, h: 1.6, at: [1.7 * s, S / 3, S / 3], c: C.grey, friction: 0.1 }]),
    ...[-1, 1].flatMap((s) => [{ s: 'box', at: [0, S, z0 + 1.2 * s], size: [4.8, 0.96, 0.8], c: C.grey }, { s: 'box', at: [2.0 * s, S, z0], size: [0.8, 0.96, 1.6], c: C.grey }]),
    { s: 'box', at: [0, S + 0.6, z0], size: [4.6, 0.3, 3.0], c: C.dgreen }, { s: 'box', at: [0, S + 0.72, z0 - 1.0], size: [1.6, 0.3, 1.5], c: '#a5592f', solid: false },
    blob(-1.7, z0 + 0.6, 0.75, C.bright), blob(1.6, z0 + 0.6, 0.75, C.bright), blob(-1.6, z0 - 0.8, 0.6, C.green), blob(1.6, z0 - 0.8, 0.6, C.green), blob(0, z0 + 0.8, 0.7, C.green), blob(-0.5, z0 + 0.2, 0.28, C.red)
  ] });
  W.hinge(stand, map, H, [-165 * DEG, -8 * DEG]);
  const inv = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -m.yaw);
  const inArea = () => { for (const x of [-1.6, -0.8, 0, 0.8, 1.6]) for (const z of [-2.4, -1.2, 0, 1.2, 2.4]) { const p = W.point(marker, [x, -yM, z]).sub(m.pos).applyQuaternion(inv); if (Math.abs(p.x) < 3.1 && Math.abs(p.z) < 2.7) return true; } return false; };
  return { id: 'M01', parts: { pilot, drone: dr, marker, map }, score: () => {
    const pts = [[-0.8, -yD, -0.8], [0.8, -yD, -0.8], [-0.8, -yD, 0.8], [0.8, -yD, 0.8], [-0.8, 0.5, -2.4], [0.8, 0.5, -2.4], [-0.8, 0.5, 2.4], [0.8, 0.5, 2.4], [-2.3, 0.5, 0], [2.3, 0.5, 0]];   // any part, even upside down
    const up = Math.min(...pts.map((a) => W.point(dr, a).y)) > 0.3;
    return [{ t: 'Drone is off the mat', p: 20, ok: up }, { t: 'LiDAR map flipped, scan marker in the survey area', p: 10, ok: up && W.phi(map) > -25 && inArea() }];
  } };
}

export const WORKING = {
  M01: { name: 'Drone Survey', build: drone, at: [1000, 100], noEquip: true },
  M03: { name: 'Flip the Rock', build: rock, at: [80, 660] }, M04: { name: 'Lucky Leaves', build: leaves, at: [130, 1010], noEquip: true },
  M05: { name: 'Reaching Roots', build: roots, at: [402, 1080], noEquip: true }, M11: { name: 'Window to the Past', build: windowPast, at: [1416, 590] }
};
// Not simulated yet: a plain block the size of the model's footprint, so paths stay realistic.
export const PLANNED = [
  ['M02', 'Exploding Seeds', 640, 540, 56, 48, 180, 45],
  ['M06/07', 'Leafcutter Frenzy + Humongous Fungus', 1535, 1076, 120, 90, 110, 45], ['M08/09', 'Tangled + Research Platform', 579, 1076, 104, 90, 240, 0],
  ['M10', 'Snail habitat', 755, 1051, 40, 32, 90, 30], ['M10', 'Spider habitat', 1053, 723, 48, 26, 100, 45], ['M12', 'Forest Elder', 1956, 759, 64, 64, 190, 0], ['M12', 'Post', 1953, 542, 16, 56, 50, 0],
  ['Dock', 'Farm dock', 1008, 628, 88, 136, 60, 0], ['Dock', 'City dock', 1290, 92, 88, 136, 60, 0], ['Dock', 'Mine dock', 1904, 1035, 88, 136, 60, -45]
];
export function buildPlanned(W) {
  PLANNED.forEach(([id, name, x, y, w, d, h, a]) => W.body({ name, tag: id, frame: frameAt(x, y, a * DEG), fixed: true, parts: [{ s: 'box', at: [0, h / 20, 0], size: [w / 10, h / 10, d / 10], c: '#cfd8e3', mat: { transparent: true, opacity: 0.38 } }] }));
}
