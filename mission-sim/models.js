// BIOGLOW mission models. Sizes come from counting studs and holes in the official building
// instructions; positions come from the official wireframe sheet (mm from the mat's bottom-left
// corner). Simplified looks, real pivots and lever lengths. Not LEGO part files.
// Each model stands in its own frame: -z is the model's front, x is left/right, y is up.
import * as THREE from 'three';
import { LU, DEG, quatX, quatY } from './core.js?v=7';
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

/* ===== M02 Exploding Seeds =====
   A slanted green stalk holds three gold rings, one per seed. One seed just hangs there. The other
   two sit on the ends of bent springy hoses, so they jump away when their ring slides off the
   stalk. Each hose is a chain of short stiff pieces with a spring in every joint; BEND is the
   resting shape of the bent hose (radians per joint), worked out from its length and end points. */
const HOSE = [
  { ir: -0.55, up: 19.3, z: 6.5, yaw: -Math.PI / 2, roll: 1.47, bend: [-0.085, 0.21, -0.21, 0.523, -0.334, 0.751, -0.389, 0.739, -0.329, 0.486, -0.199] },
  { ir: 2.47, up: 18.5, z: 5.75, yaw: Math.PI / 2, roll: 2.087, bend: [-0.067, -0.254, -0.121, -0.565, -0.182, -0.793, -0.215, -0.786, -0.197, -0.543, -0.152] }
];
function seeds(W) {
  const tag = 'M02', f = frameAt(640, 540, 135 * DEG);       // front (the stalk) points to the red home corner
  const P = (r, up, z) => [-r * LU, up * LU, z * LU];           // r = to the right when you look at the front
  const slant = [0, 0.6, 0.8], steep = [0, 0.862, 0.507], e = 30.5 * DEG, sd = [0, Math.sin(e), -Math.cos(e)];
  const at = (p, d, n) => p.map((v, i) => v + d[i] * n * LU), mid = (a, b) => a.map((v, i) => (v + b[i]) / 2);
  const A = P(1, 12.9, 0.2), B = P(1, 14.7, 2.6), D = at(B, steep, 3), T = at(D, slant, 3.6);
  const rod = (a, b, r, c, o = {}) => { const L = Math.hypot(...a.map((v, i) => b[i] - v)), t = Math.atan2(b[2] - a[2], b[1] - a[1]); return { s: 'cyl', r, h: L, at: mid(a, b), rot: [t, 0, 0], c, ...o }; };
  W.body({ name: 'plant', tag, frame: f, fixed: true, friction: 0.25, parts: [
    ...[-3, 3].map((r) => ({ s: 'beam', n: 5, at: P(r, 0.5, -2), dir: [0, 0, 1], c: C.dgrey })), ...[-2, 2].map((r) => ({ s: 'beam', n: 7, at: P(r, 0.5, -3), dir: [0, 0, 1], c: C.grey })),
    ...[-3, 3].map((z) => ({ s: 'beam', n: 5, at: P(2, 0.5, z), dir: [1, 0, 0], axis: 'z', c: C.grey })),
    { s: 'beam', n: 3, at: P(1, 0.5, 0), dir: [0, 0, 1], c: C.grey }, { s: 'beam', n: 3, at: P(1, 0.5, 1), dir: [0, 1, 0], c: C.grey },
    { s: 'beam', n: 11, at: P(0, 0.5, 1), dir: [0, 1, 0], c: C.lime }, { s: 'beam', n: 7, at: P(-1, 7.5, 1), dir: [0, 1, 0], c: C.lime }, { s: 'beam', n: 3, at: P(-1, 13.5, 1), dir: slant, c: C.lime },
    { s: 'beam', n: 7, at: P(0, 14.7, 2.6), dir: slant.map((v) => -v), c: C.lime }, { s: 'beam', n: 7, at: P(2, 14.7, 2.6), dir: slant.map((v) => -v), c: C.lime },
    rod(A, at(A, slant, 1.4), 0.36, C.lime), rod(at(A, slant, 1.4), B, 0.36, C.yellow), rod(B, D, 0.36, C.yellow), rod(D, T, 0.36, C.yellow),
    { s: 'cyl', axis: 'x', r: 0.38, h: 1.5, at: P(0.2, 19.3, 6.5), c: C.yellow }, { s: 'cyl', axis: 'x', r: 0.38, h: 1.5, at: P(1.7, 18.5, 5.75), c: C.yellow },
    { s: 'cyl', axis: 'x', r: 0.14, h: 2.6, at: D, c: C.green, solid: false }, { s: 'cyl', axis: 'x', r: 0.4, h: 0.35, at: [D[0] + 1.1, D[1], D[2]], c: C.pink, solid: false }, { s: 'cyl', axis: 'x', r: 0.55, h: 0.12, at: [D[0] - 0.8, D[1], D[2]], c: C.bright, solid: false },
    { s: 'box', at: P(2.9, 13.6, 1.2), size: [0.12, 1.3, 1.5], rot: [0.6, 0, 0], c: '#5b3aa0', solid: false }, { s: 'cyl', axis: 'x', r: 0.5, h: 0.12, at: P(2.8, 14.4, 2.2), c: C.bright, solid: false }, { s: 'cyl', axis: 'x', r: 0.5, h: 0.12, at: P(-1.8, 14.4, 2.2), c: C.bright, solid: false }
  ] });
  const tip = at(A, sd, 6.6);
  const stalk = W.body({ name: 'stalk', tag, frame: f, fixed: true, friction: 0.3, parts: [rod(A, tip, 0.16, C.green), rod(A, at(A, sd, 0.9), 0.34, C.green)] });
  // gold ring: centre, radius 0.78 cm, n = angle of the hole's direction inside the seed's own x-y plane
  const ring = (c, u, v) => { const pts = []; for (let i = 0; i <= 12; i++) { const a = i / 12 * Math.PI * 2; pts.push(c.map((k, j) => k + 0.78 * (Math.cos(a) * u[j] + Math.sin(a) * v[j]))); } return { s: 'tube', pts, r: 0.16, c: '#d9a441', friction: 0.3 }; };
  const spikes = (x, y, z, ax) => [0, 1, 2, 3].map((i) => { const a = i * Math.PI / 2 + 0.6; return { s: 'ball', r: 0.32, at: ax === 'y' ? [x + 0.85 * Math.cos(a), y, z + 0.85 * Math.sin(a)] : [x + 0.85 * Math.cos(a), y + 0.85 * Math.sin(a), z], c: C.brown }; });
  const free = at(A, sd, 1.6), out = [];
  out.push({ ring: [0, 0, 0], n: [0, 0, 1], b: W.body({ name: 'seed', tag, frame: f, group: 'loose', mass: 9, damping: 1, pos: [free[0], free[1] - 0.6, free[2]], parts: [
    ring([0, 0, 0], [1, 0, 0], [0, 1, 0]), { s: 'cyl', r: 0.3, h: 1.0, at: [0, -1.35, 0], c: C.brown }, { s: 'cyl', r: 0.36, h: 1.5, at: [0, -2.0, 0], c: C.red },
    { s: 'cyl', r: 0.8, h: 1.6, at: [0, -3.5, 0], c: C.brown }, { s: 'cyl', r: 0.45, r2: 0.78, h: 0.6, at: [0, -4.55, 0], c: C.brown }, ...spikes(0, -3.6, 0, 'y')] }) });
  // one ribbed piece of hose, drawn as a single shape
  const SEG = 19 * LU / 10, prof = [new THREE.Vector2(0.01, -0.1)];
  for (let k = 0; k < 5; k++) { const y = k * SEG / 5, w = SEG / 5; prof.push(new THREE.Vector2(0.23, y), new THREE.Vector2(0.23, y + w * 0.25), new THREE.Vector2(0.31, y + w * 0.35), new THREE.Vector2(0.31, y + w * 0.8), new THREE.Vector2(0.23, y + w * 0.9)); }
  prof.push(new THREE.Vector2(0.01, SEG + 0.1));
  const hoseGeo = new THREE.LatheGeometry(prof, 10); hoseGeo.rotateX(-Math.PI / 2);
  HOSE.forEach((h) => {
    const N = 10, L = 19 * LU / N, X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);
    let q = new THREE.Quaternion().setFromAxisAngle(Y, h.yaw), p = new THREE.Vector3(...P(h.ir, h.up, h.z));
    let prev = W.body({ name: 'hose root', tag, frame: f, fixed: true, pos: p.toArray(), q: q.clone(), parts: [{ s: 'cyl', axis: 'z', r: 0.3, h: 0.3, at: [0, 0, 0], c: C.lime, solid: false }] });
    for (let i = 0; i <= N; i++) {
      const ax = i % 2 ? Y : X; q = q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(ax, h.bend[i]));
      let parts, mass = 0.9;
      if (i < N) parts = [{ s: 'cyl', axis: 'z', r: 0.24, h: L, at: [0, 0, -L / 2], hidden: true }, { s: 'geo', geo: hoseGeo, c: '#9dbd1f' }];
      else {
        const n = [Math.cos(h.roll), Math.sin(h.roll), 0]; mass = 6.5;
        parts = [ring([0, 0, -3.0], [-n[1], n[0], 0], [0, 0, 1]), { s: 'cyl', axis: 'z', r: 0.8, h: 1.5, at: [0, 0, -0.75], c: C.brown }, { s: 'cyl', axis: 'z', r: 0.5, h: 0.6, at: [0, 0, -1.75], c: C.brown }, { s: 'cyl', axis: 'z', r: 0.16, h: 0.4, at: [0, 0, -2.0], c: C.dbrown, solid: false }, ...spikes(0, 0, -0.8, 'z')];
      }
      const b = W.body({ name: i < N ? 'hose' : 'seed', tag, frame: f, group: i < N ? 'mech' : 'loose', mass, damping: i < N ? 3 : 1, pos: p.toArray(), q: q.clone(), parts });
      const j = W.hinge(prev, b, p.toArray(), null, { x: ax.x, y: ax.y, z: 0 });
      j.configureMotorModel(W.R.MotorModel.ForceBased); j.configureMotorPosition(0, HOSE_K, HOSE_K * 0.03);
      if (i === N) out.push({ b, ring: [0, 0, -3.0], n: [Math.cos(h.roll), Math.sin(h.roll), 0] });
      p = p.clone().add(new THREE.Vector3(0, 0, -L).applyQuaternion(q)); prev = b;
    }
  });
  // light chains need extra solver passes to act like a real spring; when nothing moves, let it all sleep
  const moving = W.bodies.filter((b) => b.tag === tag && !b.rb.isFixed());
  moving.forEach((b) => b.rb.setAdditionalSolverIterations(20));
  let seen = [];
  const rest = () => {
    if (moving.every((b) => b.rb.isSleeping())) return;
    const now = moving.map((b) => W.point(b, [0, 0, 0])), calm = seen.length && now.every((p, i) => p.distanceTo(seen[i]) < 0.002); seen = now;
    if (calm) moving.forEach((b) => b.rb.sleep());
  };
  const s0 = W.point(stalk, A), s1 = W.point(stalk, tip);
  const on = (o) => {                       // still on the stalk: ring around it, or any part touching it
    const c = W.point(o.b, o.ring), n = W.point(o.b, o.ring.map((v, i) => v + o.n[i])).sub(c), d = s1.clone().sub(s0), k = d.dot(n);
    if (Math.abs(k) > 1e-3) { const t = c.clone().sub(s0).dot(n) / k; if (t > 0 && t < 1 && s0.clone().addScaledVector(d, t).distanceTo(c) < 0.78) return true; }
    let hit = false;
    for (let i = 0; i < o.b.rb.numColliders() && !hit; i++) { const cl = o.b.rb.collider(i); W.w.contactPairsWith(cl, (x) => { const w = W.owner.get(x.handle); if (w && w.name === 'stalk') W.w.contactPair(cl, x, (m) => { if (m.numContacts() && m.contactDist(0) < 0.03) hit = true; }); }); }
    return hit;
  };
  return { id: 'M02', parts: { seeds: out.map((o) => o.b), stalk }, on, list: out, settle: rest, score: () => { rest(); return out.map((o, i) => ({ t: ['Hanging seed', 'Left hose seed', 'Right hose seed'][i] + ' off the stalk', p: 10, ok: !on(o) })); } };
}
const HOSE_K = 1.1e5;    // stiffness of one hose joint, dyn·cm per radian (estimate)

/* ===== M06 Leafcutter Frenzy =====
   The ant sits on a toothed rack. Rack -> 20-tooth gear, same axle 28-tooth gear -> 12-tooth gear
   on the camshaft, so the cams spin 2.33 times faster than the first gear. Four cams bounce the
   four leaves in their slots: push slowly or the leaves jump out. */
function leafcutter(W) {
  const tag = 'M06', f = frameAt(1534, 1076, 135 * DEG), TRAVEL = 5.5 * LU, SY = 2.6, RX = -1.5;
  const slots = [[-2, C.green, C.green], [-0.4, '#a5501f', '#f28a1c'], [2, '#f2a01c', C.yellow], [3.6, C.white, C.white]], ROOF = 6.1;
  const ribs = [-4.4, -2.8, -1.2, 0.4, 1.2, 2.8, 4.4], arch = geoArch();
  const base = W.body({ name: 'ant nest', tag, frame: f, fixed: true, friction: 0.15, parts: [
    { s: 'box', at: [0.4, 0.2, 0], size: [5.6, 0.4, 9.6], c: C.white, studs: [6, 12] },
    { s: 'box', at: [2.8, 1.55, 0], size: [0.8, 2.7, 9.6], c: C.tan }, { s: 'box', at: [3.3, 0.6, 0], size: [0.9, 0.9, 9.6], c: C.tan, rot: [0, 0, -0.75], solid: false },
    { s: 'box', at: [-2.8, 0.7, 0], size: [0.8, 1.1, 9.6], c: C.white }, { s: 'box', at: [-2.8, 1.45, -2.4], size: [0.82, 0.32, 4.8], c: C.bright }, { s: 'box', at: [-2.8, 1.45, 2.4], size: [0.8, 0.32, 4.8], c: C.tan },
    { s: 'box', at: [-2.8, 2.15, 0], size: [0.8, 1, 9.6], c: C.white }, { s: 'box', at: [0, 1.6, 4.4], size: [4.8, 2.4, 0.8], c: C.tan },
    { s: 'box', at: [2.8, 3.05, 0], size: [0.8, 0.32, 9.6], c: C.tan }, { s: 'box', at: [-2.8, 2.8, 0], size: [0.8, 0.32, 9.6], c: C.tan },
    { s: 'box', at: [1.2, 1.4, -4.2], size: [2.2, 1.7, 1.2], c: C.tan }, { s: 'box', at: [1.1, 2.5, -4.0], size: [1.5, 0.5, 1.4], c: C.white },
    // arches: drawn whole, solid as legs + roof
    ...ribs.flatMap((z) => [{ s: 'geo', geo: arch, at: [0, 3.05, z], c: C.tan }, ...[-1, 1].map((k) => ({ s: 'box', at: [2.8 * k, 4.1, z], size: [0.8, 1.9, 0.76], hidden: true })), { s: 'box', at: [0, 5.3, z], size: [0.9, 1.5, 0.78], hidden: true, friction: 0 }]),
    ...[-1, 1].flatMap((k) => [{ s: 'box', at: [1.27 * k, 5.35, 0], size: [1.64, 0.7, 9.4], c: C.tan, solid: false }, { s: 'box', at: [1.23 * k, 5.4, 0], size: [1.64, 1.46, 9.4], hidden: true, friction: 0 },
      ...ribs.map((z, i) => ({ s: 'box', at: [1.3 * k, 5.88, z], size: [1.7, 0.36, 0.74], c: (i + (k > 0)) % 2 ? C.white : C.tan, rot: [0, 0, -0.13 * k], solid: false })),
      ...slots.map(([z]) => ({ s: 'box', at: [0.72 * k, 5.95, z], size: [0.56, 0.4, 0.7], c: C.tan, solid: false }))]),
    ...ribs.map((z) => ({ s: 'box', at: [0, 5.95, z], size: [1.5, 0.3, 0.7], c: C.green, solid: false })),
    { s: 'box', at: [2.9, 3.6, -4.9], size: [0.8, 0.6, 0.3], c: C.green, solid: false }, { s: 'box', at: [-2.9, 3.6, -4.9], size: [0.8, 0.6, 0.3], c: C.green, solid: false },
    { s: 'cyl', r: 0.3, h: 0.6, at: [-2.2, 6.4, 1.2], c: C.white, solid: false }, { s: 'ball', r: 0.62, at: [-2.2, 6.9, 1.2], c: '#e8f3f7', solid: false, mat: { transparent: true, opacity: 0.55 } },
    // grey plates that hold the fungus stand (M07)
    { s: 'box', at: [-3.9, 0.8, 2.6], size: [2.2, 0.3, 0.8], c: C.grey, rot: [0, 0.35, 0], solid: false }, { s: 'box', at: [-3.9, 2.0, 2.6], size: [2.2, 0.3, 0.8], c: C.grey, rot: [0, 0.35, 0], solid: false }
  ] });
  // ant + rack: z = 0 is the front of the red platform when it is pulled out
  const z0 = -4.8 - TRAVEL - 2.4;
  const ant = W.body({ name: 'ant', tag, frame: f, group: 'mech', mass: 22, friction: 0.25, linDamping: 14, pos: [RX, 0.15, z0], parts: [
    { s: 'box', at: [0.3, 0.45, 0.85], size: [2.6, 0.5, 1.6], c: C.red }, { s: 'box', at: [0.3, 0.12, 0.85], size: [2.4, 0.2, 1.5], c: C.tan }, { s: 'box', at: [0.3, 0.8, 0.85], size: [1.5, 0.3, 1.5], c: C.red },
    { s: 'box', at: [0, 0.42, 5.6], size: [1.5, 0.3, 8], c: C.white }, { s: 'box', at: [0, 0.6, 2.0], size: [1.5, 0.3, 0.8], c: C.red },
    ...Array.from({ length: 24 }, (_, i) => ({ s: 'box', at: [0, 0.64, 2.6 + i * 0.29], size: [0.75, 0.16, 0.13], c: C.white, solid: false })),
    { s: 'box', at: [0.3, 1.2, 0.95], size: [1.4, 0.5, 1.5], c: C.black }, { s: 'cyl', r: 0.2, h: 0.5, at: [0.3, 1.6, 0.55], c: C.red, solid: false }, { s: 'ball', r: 0.72, at: [0.3, 2.45, 0.55], c: C.red }, { s: 'cyl', r: 0.74, h: 0.22, at: [0.3, 2.45, 0.55], c: C.black, solid: false },
    ...[-1, 1].map((k) => ({ s: 'cyl', r: 0.22, h: 0.3, at: [0.3 + 0.36 * k, 1.6, 1.4], c: C.dbrown, solid: false })),
    ...[-1, 1].flatMap((k) => [0.3, 0.85, 1.4].map((z) => ({ s: 'box', at: [0.3 + 1.25 * k, 0.95, z], size: [1.0, 0.22, 0.22], c: C.black, rot: [0, 0, -0.6 * k], solid: false }))),
    { s: 'geo', geo: blade(3.2, 0.75), at: [-0.9, 1.15, 1.7], rot: [1.2, 0, 1.75], c: C.green }
  ] });
  W.slide(base, ant, [RX, 0.5, -4.8], [0, 0, 1], [0, TRAVEL]);
  const gears = W.body({ name: 'gears', tag, frame: f, kinematic: true, group: 'trunk', pos: [0, 1.8, -3.4], parts: [gear(1.0, 20, -1.5, C.tan), gear(1.42, 28, -0.45, C.grey)].flat() });
  const cams = W.body({ name: 'cams', tag, frame: f, kinematic: true, group: 'mech', friction: 0.12, pos: [0, SY, 0], parts: [
    { s: 'cyl', axis: 'z', r: 0.2, h: 8, at: [0, 0, 0.4], c: C.dgrey, solid: false },
    ...slots.flatMap(([z], i) => { const a = [40, 220, 130, 310][i] * DEG, d = [Math.sin(a), -Math.cos(a)];   // which way each long side points
      return [{ s: 'geo', geo: camGeo(), at: [0, 0, z], rot: [0, 0, Math.atan2(d[1], d[0])], c: C.black },
        ...[[0, 0.46], [0.4, 0.66], [0.8, 0.74], [1.2, 0.64], [1.58, 0.42]].map(([r, q]) => ({ s: 'cyl', axis: 'z', r: q, h: 0.7, at: [d[0] * r, d[1] * r, z], hidden: true }))]; })
  ] });
  const travel = () => { const o = W.point(ant, [0, 0, 0]).sub(ant.home.p).applyQuaternion(quatY(-f.yaw)); return o.z; };
  let last = null;
  W.onStep.push(() => { const s = travel(); if (last !== null && Math.abs(s - last) < 1e-5) return; last = s;
    gears.rb.setNextKinematicRotation(quatY(f.yaw).multiply(quatX(s / 1.0)));
    cams.rb.setNextKinematicRotation(quatY(f.yaw).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), s / 1.0 * 28 / 12))); });
  // leaves: origin at the bottom hole of the 7-hole beam
  const frags = slots.map(([z, stem, leaf], i) => W.body({ name: 'leaf fragment ' + (i + 1), tag, frame: f, group: 'loose', mass: 4.2, friction: 0.12, damping: 1, pos: [0, SY + 0.46 + 0.4 + [0.05, 1.35, 0.35, 0.35][i], z], parts: [
    { s: 'beam', n: 7, at: [0, 0, 0], dir: [0, 1, 0], axis: 'z', c: stem }, { s: 'geo', geo: blade(3.9, 0.72), at: [0, 3.6, -0.5], c: leaf },
    { s: 'box', at: [0, 6.0, -0.55], size: [1.1, 2.8, 0.2], hidden: true, heavy: 0.6 }, { s: 'box', at: [0, 4.2, -0.5], size: [0.75, 1.2, 0.24], c: leaf }] }));
  const inside = (b) => { const o = W.point(b, [0, 0, 0]).sub(f.pos).applyQuaternion(quatY(-f.yaw)), up = new THREE.Vector3(0, 1, 0).applyQuaternion(new THREE.Quaternion().copy(b.rb.rotation()));
    return Math.abs(o.x) < 1.2 && Math.abs(o.z) < 4.8 && o.y < ROOF - 0.4 && o.y > 0.5 && up.y > 0.8; };
  return { id: 'M06', parts: { ant, cams, frags, travel, inside }, score: () => {
    const n = frags.filter(inside).length, home = travel() > TRAVEL - 0.2;
    return [{ t: 'Ant is touching the nest: ' + n + ' leaf fragments inside (10 each)', p: 10 * n || 40, ok: home && n > 0 }];
  } };
}
function geoArch() {     // 8 studs wide, 2 bricks tall
  const s = new THREE.Shape(); s.moveTo(-3.2, 0); s.lineTo(-2.4, 0); s.absarc(0, 0, 2.4, Math.PI, 0, true); s.lineTo(3.2, 0); s.lineTo(3.2, 1.5); s.quadraticCurveTo(2.6, 2.3, 1.2, 2.6); s.lineTo(-1.2, 2.6); s.quadraticCurveTo(-2.6, 2.3, -3.2, 1.5);
  const hole = new THREE.Shape(s.getPoints(8)); return new THREE.ExtrudeGeometry(hole, { depth: 0.74, bevelEnabled: false }).scale(1, 0.95, 1).translate(0, 0, -0.37);
}
function blade(len, w) {  // a leaf that stands up along +y and bends back a little
  const s = new THREE.Shape(); s.moveTo(-0.3, 0); s.bezierCurveTo(-w * 1.5, len * 0.35, -w * 1.1, len * 0.8, 0, len); s.bezierCurveTo(w * 1.1, len * 0.8, w * 1.5, len * 0.35, 0.3, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.16, bevelEnabled: false, curveSegments: 14 }), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) - 0.08 + 0.5 * Math.sin(p.getY(i) / len * 2.6)); g.computeVertexNormals(); return g;
}
function gear(r, n, x, c) {
  return [{ s: 'cyl', axis: 'x', r: r - 0.1, h: 0.7, at: [x, 0, 0], c }, { s: 'cyl', axis: 'x', r: 0.22, h: 0.95, at: [x, 0, 0], c: C.black, solid: false },
    ...Array.from({ length: n }, (_, i) => { const a = i / n * 2 * Math.PI; return { s: 'box', at: [x, Math.cos(a) * r, Math.sin(a) * r], size: [0.66, 0.24, 0.13], rot: [a, 0, 0], c, solid: false }; })];
}
function camGeo() {
  const s = new THREE.Shape(); s.moveTo(-0.46, 0); s.bezierCurveTo(-0.46, 0.7, 0.3, 0.8, 0.8, 0.76); s.bezierCurveTo(1.4, 0.74, 2, 0.4, 2, 0); s.bezierCurveTo(2, -0.4, 1.4, -0.74, 0.8, -0.76); s.bezierCurveTo(0.3, -0.8, -0.46, -0.7, -0.46, 0);
  return new THREE.ExtrudeGeometry(s, { depth: 0.66, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, -0.33);
}

/* ===== M07 Humongous Fungus =====
   Pull the red handle: the long beam slides out of the tower, a short grey link pulls the back end
   of the white arms down, and the arms flip up and lean over the wall. f = forward (away from the
   wall), u = up, in cm. */
function fungus(W) {
  const tag = 'M07', f = frameAt(1608, 1058, Math.PI), P = (x, fw, u) => [x, u, -fw];
  const A0 = -55 * DEG, A1 = 78 * DEG, TILT = -33 * DEG, R = 2 * LU, LINK = 3 * LU, PV = [0.4, 10.2], S = [0.4, 8.3];
  const out = [Math.cos(TILT), Math.sin(TILT)], B = [PV[0] - R * Math.cos(A0), PV[1] - R * Math.sin(A0)];
  let t = 0; while (Math.hypot(S[0] - t * out[0] - B[0], S[1] - t * out[1] - B[1]) > LINK) t += 0.005;   // where the beam's inner end starts
  const A = [S[0] - t * out[0], S[1] - t * out[1]];
  const base = W.body({ name: 'fungus stand', tag, frame: f, fixed: true, parts: [
    { s: 'box', at: P(0, 0, 0.32), size: [4.8, 0.64, 3.2], c: C.grey }, ...[-1.2, 1.2].map((d) => ({ s: 'box', at: P(0, d, 1.1), size: [4.8, 0.96, 0.8], c: C.white, studs: [6, 1] })),
    ...[-1, 1].flatMap((k) => [{ s: 'beam', n: 7, at: P(1.6 * k, 0, 1.05), dir: [0, 1, 0], c: C.grey },
      { s: 'beam', n: 5, at: P(0.8 * k, 1.2, 7.6), dir: [0, 1, 0], c: C.white }, { s: 'beam', n: 5, at: P(0.8 * k, -1.2, 7.6), dir: [0, 1, 0], c: C.white },
      { s: 'beam', n: 4, at: P(0.8 * k, -1.2, 7.6), dir: [0, 0, -1], c: C.white }, { s: 'beam', n: 3, at: P(1.2 * k, -2.0, 8.8), dir: [0, 1, 0], axis: 'z', c: C.white }]),
    { s: 'beam', n: 3, at: P(-0.8, 0, 1.05), dir: [1, 0, 0], axis: 'z', c: C.grey }, { s: 'beam', n: 5, at: P(-1.6, 0, 6.7), dir: [1, 0, 0], axis: 'y', c: C.grey },
    { s: 'beam', n: 3, at: P(0, 1.2, 9.2), dir: [0, 1, 0], c: C.red }
  ] });
  // arms: origin at the pivot, long part along -z; the short bend turns the ends up by 45 degrees
  const c4 = 4 * LU, b45 = [0, Math.SQRT1_2, -Math.SQRT1_2], tip = [0, 7 * LU * Math.SQRT1_2, -c4 - 7 * LU * Math.SQRT1_2];
  const rope = [[-2.9, 0.9, -4.1], [-3.2, 1.7, -5.8], [-2.7, 3.2, -7.0], [-1.4, 3.3, -8.0], [0, 3.2, -8.4], [1.4, 3.3, -8.0], [2.7, 3.2, -7.0], [3.2, 1.7, -5.8], [2.9, 0.9, -4.1]];
  const arms = W.body({ name: 'mycelium', tag, frame: f, group: 'mech', mass: 20, damping: 1.2, pos: P(0, ...PV), phi: A0, parts: [
    ...[-1, 1].flatMap((k) => [{ s: 'beam', n: 7, at: [1.6 * k, 0, R], dir: [0, 0, -1], c: C.white }, { s: 'beam', n: 3, at: [1.6 * k, 0, -c4], dir: b45, c: C.white },
      { s: 'beam', n: 7, at: [2.4 * k, LU * Math.SQRT1_2, -c4 - LU * Math.SQRT1_2], dir: b45, c: C.white }, { s: 'cyl', axis: 'x', r: 0.37, h: 0.8, at: [1.6 * k, tip[1], tip[2]], c: C.white }, { s: 'cyl', axis: 'x', r: 0.25, h: 0.16, at: [2.8 * k, tip[1] - 1.7, tip[2] + 1.7], c: C.red, solid: false }]),
    { s: 'cyl', axis: 'x', r: 0.33, h: 2.4, at: [0, 0, -3 * LU], c: C.grey }, { s: 'tube', r: 0.07, pts: rope, c: C.white, solid: false },
    ...rope.slice(1, -1).map((p) => ({ s: 'ball', r: 0.17, at: p, c: C.white, solid: false }))
  ] });
  W.hinge(base, arms, P(0, ...PV), [A0, A1]);
  const lk = Math.atan2(A[1] - B[1], A[0] - B[0]);
  const link = W.body({ name: 'grey link', tag, frame: f, group: 'trunk', mass: 3, pos: P(0, ...B), phi: lk, parts: [-0.8, 0.8].map((x) => ({ s: 'beam', n: 4, at: [x, 0, 0], dir: [0, 0, -1], c: C.grey, thin: true })) });
  const guide = W.body({ name: 'beam guide', tag, frame: f, group: 'trunk', mass: 2, damping: 4, pos: P(0, ...S), phi: TILT, parts: [{ s: 'ball', r: 0.3, at: [0, 0, 0], hidden: true }] });
  const bar = W.body({ name: 'red handle', tag, frame: f, group: 'mech', mass: 10, damping: 1.5, linDamping: 0.6, pos: P(0, ...A), phi: TILT, parts: [
    { s: 'beam', n: 15, at: [0, 0, 0], dir: [0, 0, -1], c: C.white }, { s: 'cyl', axis: 'x', r: 0.36, h: 5, at: [0, 0, -14 * LU], c: C.red }, ...[-1, 1].map((k) => ({ s: 'ball', r: 0.55, at: [2.6 * k, 0, -14 * LU], c: C.red })),
    { s: 'cyl', axis: 'x', r: 0.36, h: 0.8, at: [0.8, 0, -5 * LU], c: C.white, solid: false }] });
  W.hinge(arms, link, P(0, ...B)); W.hinge(link, bar, P(0, ...A)); W.hinge(base, guide, P(0, ...S), [TILT, 25 * DEG]);
  W.slide(guide, bar, P(0, ...S), [0, 0, -1], [-0.3, 4]);
  [arms, link, guide, bar].forEach((b) => b.rb.setAdditionalSolverIterations(12));
  return { id: 'M07', parts: { arms, bar, link }, score: () => [{ t: 'Mycelium is completely extended', p: 20, ok: W.phi(arms) > 70 }] };
}

export const WORKING = {
  M01: { name: 'Drone Survey', build: drone, at: [1000, 100], noEquip: true },
  M02: { name: 'Exploding Seeds', build: seeds, at: [640, 540] },
  M03: { name: 'Flip the Rock', build: rock, at: [80, 660] }, M04: { name: 'Lucky Leaves', build: leaves, at: [130, 1010], noEquip: true },
  M05: { name: 'Reaching Roots', build: roots, at: [402, 1080], noEquip: true }, M06: { name: 'Leafcutter Frenzy', build: leafcutter, at: [1534, 1076] },
  M07: { name: 'Humongous Fungus', build: fungus, at: [1608, 1058], noEquip: true }, M11: { name: 'Window to the Past', build: windowPast, at: [1416, 590] }
};
// Not simulated yet: a plain block the size of the model's footprint, so paths stay realistic.
export const PLANNED = [
  ['M08/09', 'Tangled + Research Platform', 579, 1076, 104, 90, 240, 0],
  ['M10', 'Snail habitat', 755, 1051, 40, 32, 90, 30], ['M10', 'Spider habitat', 1053, 723, 48, 26, 100, 45], ['M12', 'Forest Elder', 1956, 759, 64, 64, 190, 0], ['M12', 'Post', 1953, 542, 16, 56, 50, 0],
  ['Dock', 'Farm dock', 1008, 628, 88, 136, 60, 0], ['Dock', 'City dock', 1290, 92, 88, 136, 60, 0], ['Dock', 'Mine dock', 1904, 1035, 88, 136, 60, -45]
];
export function buildPlanned(W) {
  PLANNED.forEach(([id, name, x, y, w, d, h, a]) => W.body({ name, tag: id, frame: frameAt(x, y, a * DEG), fixed: true, parts: [{ s: 'box', at: [0, h / 20, 0], size: [w / 10, h / 10, d / 10], c: '#cfd8e3', mat: { transparent: true, opacity: 0.38 } }] }));
}
