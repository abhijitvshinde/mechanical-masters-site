// The team's robot (from the Dec 2026 photo): driven wheels near the front, plain wheels without
// tyres at the back, and two attachment motors side by side over the axle with gears facing up.
// Robot frame: -z is forward, x is right, origin on the mat under the middle of the wheel axle.
import * as THREE from 'three';
import { LU, DEG, G } from './core.js?v=6';
const clamp = (v, m) => Math.max(-m, Math.min(m, v));

export const DEFAULTS = {
  w: 190, l: 181, axleFront: 43, mass: 900, wheel: 60, axle: 121, grip: 0.8, speed: 250,
  shape: 'hookdown', motion: 'updown', len: 13, width: 9, height: 100, offset: 24, port: 'right', motor: 'medium', gear: 1, armSpeed: 180, armStart: 40
};
export const MOTORS = { medium: 18, large: 25 };       // stall torque in N·cm (LEGO's published figures)

function attachmentParts(o) {
  const n = Math.round(o.len), w = Math.max(1, Math.round(o.width)), end = -(n - 1) * LU, half = (w - 1) / 2 * LU, c = '#f0b400', c2 = '#e8590c';
  const beam = (x) => ({ s: 'beam', n, at: [x, 0, 0], dir: [0, 0, -1], c });
  const bar = (z, y = 0) => ({ s: 'beam', n: w, at: [-half, y, z], dir: [1, 0, 0], axis: 'y', c: c2 });
  const tooth = (x, up) => ({ s: 'beam', n: 4, at: [x, 0, end], dir: [0, up, 0], c: c2 });
  if (o.shape === 'beam') return [beam(0)];
  if (o.shape === 'fork') return [bar(-LU), ...(w > 1 ? [beam(-half), beam(half)] : [beam(0)])];
  if (o.shape === 'bar') return [beam(0), bar(end)];
  if (o.shape === 'plough') return [beam(0), { s: 'box', at: [0, 0, end - 0.6], size: [w * LU, 5 * LU, 0.4], c: c2 }];
  const up = o.shape === 'hookup' ? 1 : -1;
  return [beam(0), ...(w > 1 ? [bar(end), tooth(-half, up), tooth(half, up)] : [tooth(0, up)])];
}

export class Robot {
  constructor(W, opt, start) {                       // start: {x, y (mm on the mat), heading (deg, clockwise from up)}
    this.W = W; this.o = opt;
    const o = opt, w = o.w / 10, l = o.l / 10, r = o.wheel / 20, front = o.axleFront / 10, back = l - front, rear = back - 5.3, ax = o.axle / 20;
    const frame = { pos: new THREE.Vector3(start.x / 10, 0.02, -start.y / 10), yaw: -start.heading * DEG };
    const low = 1.3, top = 6.4, mid = (low + top) / 2, hy = o.height / 10, zc = (back - front) / 2, teal = '#2bb5cf', mag = '#b5177e', solidH = top - low;
    const wall = (sd, c) => ({ s: 'box', at: [sd * (w / 2 - 0.4), mid, zc], size: [0.8, solidH, l], c, heavy: 0.35 });
    const parts = [
      wall(-1, '#1f8f45'), wall(1, teal),
      { s: 'box', at: [0, top - 0.4, -front + 0.4], size: [w, 0.86, 0.82], c: mag, heavy: 0.5 }, { s: 'box', at: [0, mid - 0.42, -front + 0.4], size: [w, solidH - 0.84, 0.8], c: teal, heavy: 0.35 },
      { s: 'box', at: [0, mid, back - 0.4], size: [w, solidH, 0.82], c: '#1f8f45', heavy: 0.35 },
      { s: 'box', at: [0, low + 1.6, zc], size: [Math.max(3, o.axle / 10 - 3.4), 2.4, l - 1.8], c: '#5b6066', heavy: 0.9 },        // drive motors and frame
      { s: 'box', at: [0, top - 0.2, back - 5.2], size: [8.8, 3.0, 5.6], c: '#f7f9fb', heavy: 1.5 }, { s: 'box', at: [0, top - 1.9, back - 5.2], size: [8.8, 0.5, 5.6], c: '#ffd23f', solid: false },
      // two attachment motors, shafts pointing up
      ...[-1, 1].flatMap((sd) => { const on = (o.port === 'left') === (sd < 0), x = sd * 2.4; return [
        { s: 'box', at: [x, top - 0.9, 1.0], size: [3.7, 2.6, 6.2], c: '#f4f6f8', heavy: 1.6 }, { s: 'cyl', r: 1.6, h: 0.3, at: [x, top + 0.5, 0], c: teal, solid: false },
        { s: 'cyl', r: 0.72, h: 0.8, at: [x, top + 0.95, 0], c: '#17191b', solid: false }, { s: 'cyl', r: 0.24, h: 1.3, at: [x, top + 1.2, 0], c: on ? '#ff7a00' : '#ffd23f', solid: false }]; }),
      ...[-1, 1].flatMap((s) => [
        { s: 'cyl', axis: 'x', r, h: 2.6, at: [s * ax, r, 0], c: '#20252b', solid: false }, { s: 'cyl', axis: 'x', r: r * 0.6, h: 2.66, at: [s * ax, r, 0], c: '#aab1b8', solid: false },
        { s: 'ball', r, at: [s * ax, r, 0], hidden: true, friction: 0, heavy: 0.2 },
        { s: 'cyl', axis: 'x', r: 2.2, h: 1.4, at: [s * ax, 2.2, rear], c: '#9aa1a8', solid: false }, { s: 'ball', r: 2.2, at: [s * ax, 2.2, rear], hidden: true, friction: 0, heavy: 0.2 }]),
      // bracket on the outside of the front wall that holds the attachment
      { s: 'box', at: [o.offset / 10, (Math.min(hy, top) - 0.5 + hy + 0.4) / 2, -front - 0.4], size: [1.4, hy + 0.9 - Math.min(hy, top), 0.8], c: '#5b6066', heavy: 0.2 }
    ];
    const ap = attachmentParts(o), hp = [o.offset / 10, hy, -front - 0.6];
    this.fixed = o.motion === 'fixed';
    if (this.fixed) ap.forEach((p) => parts.push({ ...p, at: p.at.map((v, i) => v + hp[i]), heavy: 0.3 }));
    this.body = W.body({ name: 'robot', tag: 'robot', frame, group: 'robot', mass: o.mass, friction: 0.25, damping: 0.4, parts });
    this.front = front; this.rear = rear; this.ax = ax; this.t = [0, 0]; this.z = [[0, 0], [0, 0]]; this.was = []; this.cmd = [0, 0]; this.enc = [0, 0]; this.stall = false; this.tq = 0; this.integral = 0;
    // how much of the weight sits on the driven wheels decides how hard the robot can push
    this.share = Math.max(0.2, Math.min(1, (rear - this.body.rb.localCom().z) / rear));
    if (!this.fixed) {
      this.axis = o.motion === 'sweep' ? 'y' : 'x';
      this.armMass = 8 + ap.reduce((a, p) => a + (p.n || o.width * 2) * 1.1, 0);
      const a0 = o.armStart * DEG, q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(this.axis === 'x' ? 1 : 0, this.axis === 'y' ? 1 : 0, 0), a0);
      this.arm = W.body({ name: 'attachment', tag: 'robot', frame, group: 'robot', mass: this.armMass, friction: 0.45, damping: 0.5, pos: hp, q, parts: ap });
      const yaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), frame.yaw);
      this.joint = W.hinge(this.body, this.arm, hp, null, this.axis === 'x' ? { x: 1, y: 0, z: 0 } : { x: 0, y: 1, z: 0 });
      this.inertia = this.armMass * (o.len * LU) ** 2 / 3 + 300;
      this.target = a0; this.armGoal = a0; void yaw;
    }
  }
  q() { return new THREE.Quaternion().copy(this.body.rb.rotation()); }
  pose() {
    const p = this.body.rb.translation(), f = new THREE.Vector3(0, 0, -1).applyQuaternion(this.q());
    return { x: p.x * 10, y: -p.z * 10, heading: Math.atan2(f.x, -f.z) / DEG };
  }
  armAngle() {
    if (!this.arm) return 0;
    const r = this.q().invert().multiply(new THREE.Quaternion().copy(this.arm.rb.rotation()));
    let a = 2 * Math.atan2(r[this.axis], r.w); if (a > Math.PI) a -= 2 * Math.PI; if (a < -Math.PI) a += 2 * Math.PI; return a;
  }
  drive(left, right) { this.cmd = [left, right]; }     // cm/s
  step(dt) {
    const b = this.body.rb, q = this.q(), o = this.o, m = o.mass + (this.armMass || 0);
    const p = new THREE.Vector3().copy(b.translation()), w = new THREE.Vector3().copy(b.angvel());
    const f = new THREE.Vector3(0, 0, -1).applyQuaternion(q).setY(0).normalize(), s = new THREE.Vector3(-f.z, 0, f.x);
    const maxGrip = o.grip * m * G * this.share / 2 * dt, maxMotor = 5.5e5 * (30 / (o.wheel / 2)) * dt, acc = 90 * dt;
    [-1, 1].forEach((sd, i) => {
      this.t[i] += clamp(this.cmd[i] - this.t[i], acc); this.enc[i] += this.t[i] * dt;
      const c = new THREE.Vector3(sd * this.ax, 0, 0).applyQuaternion(q); if (p.y + c.y > 0.35) { this.z[i] = [0, 0]; this.was[i] = null; return; }   // wheel is off the mat
      const at = p.clone().add(c), vel = new THREE.Vector3().copy(b.velocityAtPoint(at)), was = this.was[i] || at, moved = at.clone().sub(was); this.was[i] = at;
      // the tyre bends a little (up to 0.4 mm) before it slips, so a parked robot stays put
      const z = this.z[i], ef = this.t[i] - vel.dot(f), es = -vel.dot(s), zm = 0.04;
      z[0] = clamp(z[0] + this.t[i] * dt - moved.dot(f), zm); z[1] = clamp(z[1] - moved.dot(s), zm);
      let jf = clamp((z[0] / zm) * maxGrip + ef * m * 0.12, maxMotor), js = (z[1] / zm) * maxGrip + es * m * 0.08;
      const k = Math.hypot(jf, js); if (k > maxGrip) { jf *= maxGrip / k; js *= maxGrip / k; }
      const J = f.clone().multiplyScalar(jf).addScaledVector(s, js);
      b.applyImpulseAtPoint(J, at, true);
    });
    if (!this.arm) return;
    const sp = o.armSpeed * DEG / o.gear;
    this.target += clamp(this.armGoal - this.target, sp * dt);
    const axis = new THREE.Vector3(this.axis === 'x' ? 1 : 0, this.axis === 'y' ? 1 : 0, 0).applyQuaternion(q);
    const rel = new THREE.Vector3().copy(this.arm.rb.angvel()).sub(w).dot(axis), a = this.armAngle();
    if (Math.abs(this.target - a) > 0.35) this.target = a + Math.sign(this.target - a) * 0.35;   // a jammed motor does not wind up forever
    const max = MOTORS[o.motor] * 1e5 * o.gear, want = clamp((this.target - a) * 25, sp * 1.6), err = want - rel;
    this.integral = clamp(this.integral + err * this.inertia * 12 * dt * 4, max);
    this.tq = clamp(err * this.inertia * 0.3 / dt + this.integral, max);
    const T = axis.multiplyScalar(this.tq * dt);
    this.arm.rb.applyTorqueImpulse(T, true); b.applyTorqueImpulse(T.multiplyScalar(-1), true);
    this.stall = Math.abs(this.tq) > max * 0.97 && Math.abs(rel) < 0.3;
  }
}

/* ---------- little program language ----------
   Accepts the simple words (drive 300 / turn 90 / arm 60 / wait 1) and the same moves written
   the Pybricks way: robot.straight(300), robot.turn(90), arm.run_target(200, 60), wait(1000). */
export function parseProgram(text) {
  const out = [], errors = [], setup = {};
  text.split('\n').forEach((raw, i) => {
    const s = raw.replace(/#.*$/, '').trim(); if (!s) return;
    const N = '(-?\\d+(?:\\.\\d+)?)', t = (re) => s.match(new RegExp('^' + re + '$', 'i')); let m;
    const push = (k, v) => out.push({ k, v: Number(v), line: i + 1 });
    // setup lines from the real program: read the wheel numbers, skip the rest
    if ((m = s.match(/DriveBase\(\s*\w+\s*,\s*\w+\s*,\s*(?:wheel_diameter\s*=\s*)?([\d.]+)\s*,\s*(?:axle_track\s*=\s*)?([\d.]+)/))) { setup.wheel = Number(m[1]); setup.axle = Number(m[2]); return; }
    if (/^(from|import)\s/.test(s) || /^\w+\s*=\s*(PrimeHub|Motor|ColorSensor|UltrasonicSensor|ForceSensor)\(/.test(s) || /^\w+\.use_gyro\(/.test(s)) return;
    if ((m = t(`drive\\s+${N}`)) || (m = t(`\\w+\\.straight\\(\\s*${N}.*\\)`))) push('drive', m[1]);
    else if ((m = t(`turn\\s+${N}`)) || (m = t(`\\w+\\.turn\\(\\s*${N}.*\\)`))) push('turn', m[1]);
    else if ((m = t(`arm\\s+${N}`)) || (m = t(`\\w+\\.run_target\\(\\s*${N}\\s*,\\s*${N}.*\\)`))) push('arm', m[2] === undefined ? m[1] : m[2]);
    else if ((m = t(`\\w+\\.run_angle\\(\\s*${N}\\s*,\\s*${N}.*\\)`))) push('armby', m[2]);
    else if ((m = t(`speed\\s+${N}`))) push('speed', m[1]);
    else if ((m = t(`wait\\s+${N}`))) push('wait', m[1]);
    else if ((m = t(`wait\\(\\s*${N}\\s*\\)`))) push('wait', m[1] / 1000);
    else errors.push(`Line ${i + 1}: I don't know "${s}"`);
  });
  return { steps: out, errors, setup };
}
export class Runner {
  constructor(robot, steps) { this.r = robot; this.steps = steps; this.i = -1; this.speed = robot.o.speed / 10; this.next(); }
  next() {
    this.i++; this.t = 0; this.r.drive(0, 0); const c = this.steps[this.i]; if (!c) { this.done = true; return; }
    this.e0 = this.r.enc.slice();
    if (c.k === 'speed') { this.speed = Math.max(3, Math.min(60, Math.abs(c.v) / 10)); this.next(); }
    if (c.k === 'arm') this.r.armGoal = c.v * DEG;
    if (c.k === 'armby') this.r.armGoal = (this.r.armGoal || 0) + c.v * DEG;
  }
  step(dt) {
    if (this.done) return; this.t += dt; const c = this.steps[this.i], r = this.r;
    if (c.k === 'wait') { if (this.t >= c.v) this.next(); return; }
    if (c.k === 'arm' || c.k === 'armby') {
      const near = !r.arm || Math.abs(r.armAngle() - r.armGoal) < 0.05; this.st = r.stall ? (this.st || 0) + dt : 0;
      if (near || this.st > 0.6 || this.t > 6) { if (!near) r.armGoal = r.armAngle(); this.st = 0; this.next(); } return;
    }
    const goal = c.k === 'drive' ? c.v / 10 : c.v * DEG * r.ax, sign = c.k === 'drive' ? 1 : -1, k = c.k === 'turn' ? 0.6 : 1;
    const gone = ((r.enc[0] - this.e0[0]) + sign * (r.enc[1] - this.e0[1])) / 2, left = goal - gone;
    if (Math.abs(left) < 0.03) { r.t[0] = r.t[1] = 0; this.next(); return; }
    const v = clamp(Math.sign(left) * Math.max(0.8, Math.sqrt(2 * 60 * Math.abs(left))), this.speed * k);
    r.drive(v, v * sign);
  }
}
