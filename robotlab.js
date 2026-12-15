// Robot Lab: type a Pybricks program and watch a 3D robot drive it on the BIOGLOW mat.
// It does not run real Python. It reads the drive and motor commands (straight, turn, arc,
// curve, drive + wait, run_angle, run_target, run_time ...), simple numbers, def and for-range,
// works out a timeline, then plays it. Loaded only when the Robot Lab tab is opened.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const P = window.rtPlanner;
const DEG = Math.PI / 180, MATCH = 150, WALL_T = 38, WALL_H = 70;
const KEY = 'rt-lab-code-v1', START_KEY = 'rt-lab-start-v1';

function sample() {
  const R = P.plan().robot;
  return `from pybricks.hubs import PrimeHub
from pybricks.pupdevices import Motor
from pybricks.parameters import Direction, Port
from pybricks.robotics import DriveBase
from pybricks.tools import wait

hub = PrimeHub()
right_motor = Motor(Port.${R.rightPort || 'B'})
left_motor = Motor(Port.${R.leftPort || 'F'}, Direction.COUNTERCLOCKWISE)
arm = Motor(Port.C)

robot = DriveBase(left_motor, right_motor, ${R.wheel || 60}, ${R.axle || 121})
robot.settings(
straight_speed=800,
straight_acceleration=600,
turn_rate=200,
turn_acceleration=160
)
robot.use_gyro(True)

def lift_arm():
    arm.run_angle(500, 90)

# sample run: try changing the numbers and press Run
robot.straight(350)
robot.arc(250, 90)
lift_arm()
wait(300)
arm.run_angle(500, -90, wait=False)
robot.straight(-200)
for i in range(2):
    robot.turn(-45)
robot.straight(150)
print("done!")
`;
}

/* ---------------- tiny helpers ---------------- */
function el(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  Object.entries(attrs || {}).forEach(([k, v]) => {
    if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v === true) e.setAttribute(k, ''); else if (v !== false && v != null) e.setAttribute(k, v);
  });
  kids.flat().forEach((k) => { if (k != null) e.append(k.nodeType ? k : String(k)); });
  return e;
}
const fmtT = (s) => Math.floor(s / 60) + ':' + (s % 60).toFixed(1).padStart(4, '0');

class LabErr extends Error { constructor(msg, ln) { super(msg); this.ln = ln; } }

function stripComment(s) {
  let q = null;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === q) q = null; } else if (c === '"' || c === "'") q = c; else if (c === '#') return s.slice(0, i);
  }
  return s;
}
function depthOf(s) { let d = 0, q = null; for (const c of s) { if (q) { if (c === q) q = null; } else if (c === '"' || c === "'") q = c; else if ('([{'.includes(c)) d++; else if (')]}'.includes(c)) d--; } return d; }
function splitArgs(s) {
  const out = []; let d = 0, q = null, cur = '';
  for (const c of s) {
    if (q) { if (c === q) q = null; cur += c; continue; }
    if (c === '"' || c === "'") q = c;
    if ('([{'.includes(c)) d++; if (')]}'.includes(c)) d--;
    if (c === ',' && d === 0) { out.push(cur.trim()); cur = ''; } else cur += c;
  }
  if (cur.trim()) out.push(cur.trim());
  const pos = [], kw = {};
  out.forEach((a) => { const m = a.match(/^(\w+)\s*=(?!=)\s*([\s\S]*)$/); if (m) kw[m[1]] = m[2]; else pos.push(a); });
  return { pos, kw };
}
const FN = { abs: 'Math.abs', round: 'Math.round', int: 'Math.trunc', float: '', min: 'Math.min', max: 'Math.max' };
function num(expr, scope, ln) {
  let e = String(expr).trim();
  if (/^\(.*,.*\)$/.test(e)) e = splitArgs(e.slice(1, -1)).pos[0];          // (a, b) tuple: use the first
  if (!/^[\w\s.+\-*/%(),]*$/.test(e)) throw new LabErr('can’t work out the number in "' + expr + '"', ln);
  e = e.replace(/\/\//g, '/');
  const js = e.replace(/[A-Za-z_]\w*(?:\.\w+)*/g, (w) => {
    if (w === 'True') return '1'; if (w === 'False' || w === 'None') return '0';
    if (w in FN) return FN[w];
    if (w in scope) return '(' + scope[w] + ')';
    if (w === 'Math' || w.startsWith('Math.')) throw new LabErr('can’t work out "' + w + '"', ln);
    throw new LabErr('I don’t know what "' + w + '" is', ln);
  });
  let v;
  try { v = Function('"use strict";return (' + js + ')')(); } catch (err) { throw new LabErr('can’t work out "' + expr + '"', ln); }
  if (typeof v !== 'number' || !isFinite(v)) throw new LabErr('"' + expr + '" is not a number', ln);
  return v;
}

// time to cover distance d with top speed v and acceleration a (speed up, cruise, slow down)
function profTime(d, v, a) { d = Math.abs(d); v = Math.abs(v) || 1; a = Math.abs(a) || 1e9; return d < v * v / a ? 2 * Math.sqrt(d / a) : d / v + v / a; }
function profDist(d, v, a, tt) {
  d = Math.abs(d); v = Math.abs(v) || 1; a = Math.abs(a) || 1e9;
  if (d < v * v / a) { const T = Math.sqrt(d / a); return tt < T ? 0.5 * a * tt * tt : d - 0.5 * a * Math.max(0, 2 * T - tt) ** 2; }
  const ta = v / a, T = d / v + ta;
  if (tt < ta) return 0.5 * a * tt * tt; if (tt > T - ta) return d - 0.5 * a * Math.max(0, T - tt) ** 2;
  return 0.5 * a * ta * ta + v * (tt - ta);
}

// pose after driving s mm while the heading changes by dh degrees (heading 0 = up the mat, clockwise +)
function along(p, s, dh, f) {
  const sf = s * f, hf = dh * f, h0 = p.h * DEG, h1 = (p.h + hf) * DEG, th = hf * DEG;
  if (Math.abs(th) < 1e-7) return { x: p.x + sf * Math.sin(h0), y: p.y - sf * Math.cos(h0), h: p.h + hf };
  return { x: p.x + sf * (Math.cos(h0) - Math.cos(h1)) / th, y: p.y - sf * (Math.sin(h1) - Math.sin(h0)) / th, h: p.h + hf };
}

/* ---------------- program -> timeline ---------------- */
function compile(src, start) {
  const out = { segs: [], msegs: [], logs: [], notes: [], cursor: [], motors: {}, error: null, wheel: 56, axle: 112, end: 0 };
  const raw = src.replace(/\t/g, '    ').split(/\r?\n/), lines = [];
  for (let i = 0; i < raw.length; i++) {
    let text = stripComment(raw[i]); const ln = i + 1;
    if (!text.trim()) continue;
    while (depthOf(text) > 0 && i + 1 < raw.length) { i++; text += ' ' + stripComment(raw[i]).trim(); }
    lines.push({ ln, indent: text.match(/^ */)[0].length, text: text.trim() });
  }
  function build(i, ind) {
    const nodes = [];
    while (i < lines.length && lines[i].indent >= ind) {
      const node = Object.assign({ body: [] }, lines[i]); i++;
      if (node.text.endsWith(':') && i < lines.length && lines[i].indent > node.indent) { const r = build(i, lines[i].indent); node.body = r[0]; i = r[1]; }
      nodes.push(node);
    }
    return [nodes, i];
  }
  const prog = build(0, 0)[0];

  let t = 0, driveEnd = 0, pose = { ...start }, driving = null, count = 0, depth = 0;
  const set = { ss: 300, sa: 700, tr: 150, ta: 600 };
  const motors = out.motors, bases = {}, funcs = {}, noted = new Set();
  const note = (ln, msg) => { if (!noted.has(ln)) { noted.add(ln); out.notes.push({ ln, text: msg }); } };

  function flushDrive() {
    if (!driving) return;
    const dur = Math.max(0, t - driving.t0);
    if (dur > 0) {
      const seg = { t0: driving.t0, dur, s: driving.v * dur, dh: driving.w * dur, lin: true, ln: driving.ln, from: { ...pose } };
      pose = along(pose, seg.s, seg.dh, 1); seg.to = { ...pose }; out.segs.push(seg);
    }
    driveEnd = Math.max(driveEnd, t); driving = null;
  }
  function addDrive(s, dh, prof, ln, wait) {
    flushDrive();
    const t0 = Math.max(t, driveEnd), dur = Math.max(0.02, profTime(prof[0], prof[1], prof[2]));
    const seg = { t0, dur, s, dh, prof, ln, from: { ...pose } };
    pose = along(pose, s, dh, 1); seg.to = { ...pose }; out.segs.push(seg);
    driveEnd = t0 + dur; if (wait) t = driveEnd;
  }
  function flushRun(m) {
    if (!m.run) return;
    const dur = Math.max(0, t - m.run.t0), a1 = m.angle + m.run.v * dur;
    if (dur > 0) out.msegs.push({ name: m.name, t0: m.run.t0, dur, a0: m.angle, a1, lin: true, ln: m.run.ln });
    m.angle = a1; m.busy = Math.max(m.busy, t); m.run = null;
  }
  function addMotor(m, a1, speed, ln, wait) {
    flushRun(m);
    const t0 = Math.max(t, m.busy), dur = Math.max(0.05, Math.abs(a1 - m.angle) / (Math.abs(speed) || 1) + 0.1);
    out.msegs.push({ name: m.name, t0, dur, a0: m.angle, a1, ln });
    m.angle = a1; m.busy = t0 + dur; if (wait) t = m.busy;
  }

  function printText(argstr, scope) {
    return splitArgs(argstr).pos.map((a) => {
      const s = a.match(/^f?(["'])([\s\S]*)\1$/); if (s) return s[2];
      try { return String(Math.round(num(a, scope) * 100) / 100); } catch (e) { return a; }
    }).join(' ');
  }

  function call(fn, argstr, ln, scope) {
    const A = splitArgs(argstr), dot = fn.lastIndexOf('.'), obj = dot < 0 ? '' : fn.slice(0, dot), meth = fn.slice(dot + 1);
    const arg = (i, kw, def) => { const v = A.kw[kw] !== undefined ? A.kw[kw] : A.pos[i]; if (v === undefined) { if (def === undefined) throw new LabErr(fn + '() needs a ' + kw, ln); return def; } return num(v, scope, ln); };
    const waits = A.kw.wait === undefined || !/^(False|0)$/.test(A.kw.wait.trim());
    if (!obj) {
      if (fn === 'wait') { t += Math.max(0, arg(0, 'time')) / 1000; return; }
      if (fn === 'print') { out.logs.push({ t, ln, text: printText(argstr, scope) }); return; }
      if (funcs[fn]) {
        if (++depth > 40) throw new LabErr('too many functions inside functions', ln);
        const f = funcs[fn], sc = Object.create(scope);
        f.params.forEach((p, i) => {
          const [pn, pd] = p.split('=').map((x) => x.trim());
          sc[pn] = A.pos[i] !== undefined ? num(A.pos[i], scope, ln) : A.kw[pn] !== undefined ? num(A.kw[pn], scope, ln) : pd !== undefined ? num(pd, scope, ln) : 0;
        });
        run(f.body, sc); depth--; return;
      }
      note(ln, 'skipped: ' + fn + '() is not something the lab knows'); return;
    }
    if (bases[obj]) {
      const ss = set.ss, sa = set.sa, tr = set.tr, ta = set.ta;
      if (meth === 'straight') { const d = arg(0, 'distance'); addDrive(d, 0, [d, ss, sa], ln, waits); return; }
      if (meth === 'turn') { const a = arg(0, 'angle'); addDrive(0, a, [a, tr, ta], ln, waits); return; }
      if (meth === 'arc' || meth === 'curve') {
        const r = arg(0, 'radius');
        let s, dh;
        if (meth === 'curve') { const a = arg(1, 'angle'); s = r * a * DEG; dh = a; }
        else if (A.kw.distance !== undefined) { s = num(A.kw.distance, scope, ln); dh = r ? Math.sign(r) * (s / Math.abs(r)) / DEG : 0; }
        else { const a = arg(1, 'angle'); s = Math.abs(r) * a * DEG; dh = r ? Math.sign(r) * a : a; }
        if (Math.abs(s) < 0.5) addDrive(0, dh, [dh, tr, ta], ln, waits); else addDrive(s, dh, [s, ss, sa], ln, waits);
        return;
      }
      if (meth === 'drive') { flushDrive(); driving = { v: arg(0, 'speed'), w: arg(1, 'turn_rate'), t0: Math.max(t, driveEnd), ln }; return; }
      if (meth === 'stop' || meth === 'brake') { flushDrive(); return; }
      if (meth === 'settings') {
        const names = ['straight_speed', 'straight_acceleration', 'turn_rate', 'turn_acceleration'], keys = ['ss', 'sa', 'tr', 'ta'];
        names.forEach((n, i) => { const v = A.kw[n] !== undefined ? A.kw[n] : A.pos[i]; if (v !== undefined) set[keys[i]] = Math.abs(num(v, scope, ln)) || set[keys[i]]; });
        return;
      }
      if (['use_gyro', 'reset', 'distance', 'angle', 'state', 'done', 'stalled', 'heading'].includes(meth)) return;
      note(ln, 'skipped: ' + meth + '() on the drive base'); return;
    }
    const m = motors[obj];
    if (m) {
      if (m.drive) { note(ln, 'skipped: this motor is a drive wheel, use the DriveBase to move'); return; }
      if (meth === 'run_angle') { const sp = arg(0, 'speed'), a = arg(1, 'rotation_angle'); addMotor(m, m.angle + Math.sign(sp || 1) * a, sp, ln, waits); return; }
      if (meth === 'run_target') { const sp = arg(0, 'speed'), a = arg(1, 'target_angle'); addMotor(m, a + m.off, sp, ln, waits); return; }
      if (meth === 'run_time') { const sp = arg(0, 'speed'), ms = arg(1, 'time'); addMotor(m, m.angle + sp * ms / 1000, Math.abs(sp * ms / 1000) / Math.max(0.05, ms / 1000 - 0.1), ln, waits); return; }
      if (meth === 'run' || meth === 'dc') { flushRun(m); const sp = arg(0, meth === 'dc' ? 'duty' : 'speed') * (meth === 'dc' ? 10 : 1); m.run = { v: sp, t0: Math.max(t, m.busy), ln }; return; }
      if (meth === 'stop' || meth === 'brake' || meth === 'hold') { flushRun(m); return; }
      if (meth === 'reset_angle') { m.off = m.angle - arg(0, 'angle', 0); return; }
      if (['angle', 'speed', 'load', 'stalled', 'done', 'control', 'settings'].includes(meth)) return;
      note(ln, 'skipped: ' + meth + '() on a motor'); return;
    }
    if (/^hub\b/.test(obj) || /^hub$/.test(obj)) {
      if (/beep|play_notes/.test(meth)) out.logs.push({ t, ln, text: '♪ beep' });
      else if (/display/.test(obj) && /text|number|char/.test(meth)) out.logs.push({ t, ln, text: 'hub display: ' + printText(argstr, scope) });
      return;
    }
    note(ln, 'skipped: ' + fn + '()');
  }

  function exec(node, scope) {
    if (++count > 20000) throw new LabErr('the program runs too many steps (is there an endless loop?)', node.ln);
    const txt = node.text, ln = node.ln;
    let m;
    if (/^(from|import)\b/.test(txt) || /^(pass|return|break|continue)\b/.test(txt)) return;
    if ((m = txt.match(/^def\s+(\w+)\s*\(([^)]*)\)\s*(->.*)?:$/))) { funcs[m[1]] = { params: m[2].split(',').map((s) => s.trim()).filter(Boolean), body: node.body }; return; }
    out.cursor.push({ t: Math.max(t, 0), ln });
    if ((m = txt.match(/^for\s+(\w+)\s+in\s+range\s*\((.*)\)\s*:$/))) {
      const a = splitArgs(m[2]).pos.map((e) => num(e, scope, ln));
      const [s0, e0, st] = a.length === 1 ? [0, a[0], 1] : [a[0], a[1], a[2] || 1];
      for (let i = s0; st > 0 ? i < e0 : i > e0; i += st) { scope[m[1]] = i; run(node.body, scope); }
      return;
    }
    if (/^(if|elif|else|while|try|except|finally|with|class|async)\b/.test(txt)) { note(ln, 'skipped: the lab does not run if / while blocks (or what is inside them)'); return; }
    if ((m = txt.match(/^(\w+)\s*=(?!=)\s*(.+)$/))) {
      const name = m[1], rhs = m[2].trim(); let c;
      if ((c = rhs.match(/^Motor\s*\((.*)\)$/))) { motors[name] = { name, port: (c[1].match(/Port\.([A-F])/) || [])[1] || '?', angle: 0, off: 0, busy: 0, run: null, drive: false }; return; }
      if ((c = rhs.match(/^(?:Gyro)?DriveBase\s*\((.*)\)$/))) {
        const a = splitArgs(c[1]).pos; bases[name] = true;
        [a[0], a[1]].forEach((n) => { if (n && motors[n.trim()]) motors[n.trim()].drive = true; });
        if (a[2]) out.wheel = num(a[2], scope, ln); if (a[3]) out.axle = num(a[3], scope, ln);
        return;
      }
      if (/^[A-Za-z_][\w.]*\s*\(/.test(rhs) && !/^(abs|round|int|float|min|max)\s*\(/.test(rhs)) {
        if (!/^(PrimeHub|InventorHub|TechnicHub|EssentialHub|StopWatch|ColorSensor|UltrasonicSensor|ForceSensor)\b/.test(rhs)) note(ln, 'skipped: ' + rhs.split('(')[0] + '()');
        return;
      }
      scope[name] = num(rhs, scope, ln); return;
    }
    if ((m = txt.match(/^(\w+)\s*([+\-*/])=\s*(.+)$/))) { scope[m[1]] = num(m[1] + m[2] + '(' + m[3] + ')', scope, ln); return; }
    if ((m = txt.match(/^([A-Za-z_][\w.]*)\s*\(([\s\S]*)\)$/))) { call(m[1], m[2], ln, scope); return; }
    note(ln, 'skipped: the lab does not understand this line');
  }
  function run(nodes, scope) { nodes.forEach((n) => exec(n, scope)); }

  try { run(prog, {}); } catch (err) {
    if (!(err instanceof LabErr)) throw err;
    out.error = { ln: err.ln, text: err.message };
  }
  flushDrive(); Object.values(motors).forEach(flushRun);
  out.end = Math.max(t, driveEnd, 0, ...Object.values(motors).map((m) => m.busy));
  out.attach = Object.values(motors).filter((m) => !m.drive).map((m) => m.name);

  // cumulative counters at each drive segment start (distance, wheel travel)
  let dist = 0, lw = 0, rw = 0;
  out.segs.forEach((s) => { s.c = { dist, lw, rw }; dist += Math.abs(s.s); lw += s.s + out.axle / 2 * s.dh * DEG; rw += s.s - out.axle / 2 * s.dh * DEG; });
  out.total = { dist, lw, rw };
  return out;
}

/* ---------------- the lab ---------------- */
class Lab {
  constructor(root) {
    this.root = root; this.T = 0; this.playing = false; this.speed = 1; this.stopAt = null; this.view = 'angle';
    this.prog = null; this.lastLogShown = -1;
    this.ui(); this.scene3d(); this.recompile();
    const loop = (now) => {
      const dt = Math.min(0.25, (now - (this.last || now)) / 1000); this.last = now;
      if (this.playing && this.prog) {
        this.T += dt * this.speed;
        if (this.stopAt != null && this.T >= this.stopAt) { this.T = this.stopAt; this.stopAt = null; this.pause(); }
        if (this.T >= this.prog.end) { this.T = this.prog.end; this.pause(); }
      }
      if (this.box.offsetParent !== null) { this.apply(); this.ctl.update(); this.r.render(this.scene, this.cam); }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  /* ----- page layout ----- */
  ui() {
    const saved = localStorage.getItem(KEY);
    this.code = el('textarea', { class: 'lab-code', spellcheck: 'false', wrap: 'off', 'aria-label': 'Pybricks program' });
    this.code.value = saved || sample();
    this.gutter = el('pre', { class: 'lab-gutter', 'aria-hidden': 'true' });
    this.hl = el('div', { class: 'lab-hl' });
    this.errHl = el('div', { class: 'lab-hl err' });
    const edWrap = el('div', { class: 'lab-editor' }, this.gutter, el('div', { class: 'lab-edbox' }, this.hl, this.errHl, this.code));
    let tmr = null;
    this.code.addEventListener('input', () => { localStorage.setItem(KEY, this.code.value); this.lines(); clearTimeout(tmr); tmr = setTimeout(() => this.recompile(), 450); });
    this.code.addEventListener('scroll', () => { this.gutter.scrollTop = this.code.scrollTop; this.place(); });
    this.code.addEventListener('keydown', (e) => {
      if (e.key !== 'Tab') return;
      e.preventDefault(); const s = this.code.selectionStart;
      this.code.setRangeText('    ', s, this.code.selectionEnd, 'end'); this.code.dispatchEvent(new Event('input'));
    });

    const st = JSON.parse(localStorage.getItem(START_KEY) || 'null') || { kind: 'left' };
    this.startSel = el('select', { 'aria-label': 'Start position' },
      el('option', { value: 'left' }, 'Left launch area'), el('option', { value: 'right' }, 'Right launch area'),
      el('option', { value: 'planner' }, 'Strategy planner start'), el('option', { value: 'custom' }, 'Custom'));
    this.startSel.value = st.kind;
    const numIn = (lab, v) => { const i = el('input', { type: 'number', step: '1', value: v }); i.addEventListener('input', () => { this.startSel.value = 'custom'; this.saveStart(); this.recompile(); }); return [el('label', { class: 'lab-mini' }, lab, i), i]; };
    const [lx, ix] = numIn('X', st.x ?? 200), [ly, iy] = numIn('Y', st.y ?? P.MAT_H - 150), [lh, ih] = numIn('Heading', st.h ?? 0);
    this.sx = ix; this.sy = iy; this.sh = ih;
    this.startSel.addEventListener('change', () => { this.fillStart(); this.saveStart(); this.recompile(); });

    const btn = (txt, fn, cls) => el('button', { type: 'button', class: 'btn ' + (cls || 'btn-ghost') + ' lab-btn', onclick: fn }, txt);
    const editorCard = el('div', { class: 'rt-card lab-left' },
      el('div', { class: 'lab-row' },
        el('b', {}, 'Pybricks program'),
        el('span', { class: 'lab-grow' }),
        btn('Sample', () => { if (confirm('Replace the code with the sample program?')) this.setCode(sample()); }),
        btn('From planner', () => {
          const c = document.getElementById('rt-code');
          if (!c || !c.textContent.trim()) { alert('Open the Strategy planner and draw a run first.'); return; }
          if (confirm('Replace the code with the code from the Strategy planner (active run)?')) { this.startSel.value = 'planner'; this.fillStart(); this.saveStart(); this.setCode(c.textContent); }
        })),
      edWrap,
      el('div', { class: 'lab-row lab-start' }, el('span', { class: 'rt-muted rt-small' }, 'Robot starts at'), this.startSel, lx, ly, lh),
      el('p', { class: 'rt-muted rt-small' },
        'Understands robot.straight, turn, arc, curve, drive + wait, stop, settings; motor run_angle, run_target, run_time, run; wait, print, def, for … in range. ',
        'if / while and sensors are skipped. X and Y are mm from the top-left corner of the mat; heading 0 points away from the launch area. ',
        'Body size comes from "Our robot size" in the Strategy planner; wheel and axle come from the DriveBase line.'));

    this.box = el('div', { class: 'rt-3dbox lab-3d' });
    this.nowLine = el('div', { class: 'lab-now' }, 'Press Run');
    this.box.append(this.nowLine);
    this.runBtn = btn('▶ Run', () => this.toggle(), 'btn-primary');
    this.speedSel = el('select', { 'aria-label': 'Speed' }, ...[['0.25', '¼×'], ['0.5', '½×'], ['1', 'Real speed'], ['2', '2×'], ['4', '4×']].map(([v, t]) => el('option', { value: v }, t)));
    this.speedSel.value = '1'; this.speedSel.addEventListener('change', () => { this.speed = +this.speedSel.value; });
    this.slider = el('input', { type: 'range', min: '0', max: '1', step: '0.01', value: '0', class: 'lab-slider', 'aria-label': 'Time' });
    this.slider.addEventListener('input', () => { this.pause(); this.T = +this.slider.value; });
    this.timeLab = el('span', { class: 'lab-time' }, '0:00.0');
    const views = el('div', { class: 'lab-row' }, el('span', { class: 'rt-muted rt-small' }, 'View'),
      ...[['angle', 'Angled'], ['top', 'Top'], ['home', 'From home'], ['follow', 'Follow robot']].map(([k, t]) => {
        const b = btn(t, () => { this.setView(k); views.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); });
        if (k === 'angle') b.classList.add('on'); return b;
      }));
    this.dash = el('div', { class: 'lab-dash' });
    this.cons = el('div', { class: 'lab-cons', role: 'log' });

    const right = el('div', { class: 'lab-right' },
      this.box,
      el('div', { class: 'lab-row' },
        this.runBtn, btn('⏭ Next step', () => this.step()), btn('↺ Reset', () => { this.pause(); this.T = 0; }),
        this.speedSel, this.slider, this.timeLab),
      views,
      this.dash,
      el('div', { class: 'rt-card lab-conscard' }, el('b', {}, 'Messages'), this.cons));

    this.root.replaceChildren(
      el('div', { class: 'rt-card' },
        el('h3', {}, 'Robot Lab'),
        el('p', { class: 'rt-muted' }, 'Type or paste your Pybricks code, press Run, and a 3D robot drives it on the BIOGLOW mat. Use it to check a run before trying it on the table. It is a simulator: the real robot can slip, and sensors are not simulated.')),
      el('div', { class: 'lab-grid' }, editorCard, right));
    this.fillStart(true); this.lines();
  }

  setCode(src) { this.code.value = src; localStorage.setItem(KEY, src); this.lines(); this.recompile(); this.T = 0; }
  saveStart() { localStorage.setItem(START_KEY, JSON.stringify({ kind: this.startSel.value, x: +this.sx.value, y: +this.sy.value, h: +this.sh.value })); }
  fillStart(keep) {
    const k = this.startSel.value;
    if (k === 'custom') return;
    let p = { x: 200, y: P.MAT_H - 150, h: 0 };
    if (k === 'right') p = { x: P.MAT_W - 200, y: P.MAT_H - 150, h: 0 };
    if (k === 'planner') {
      const run = P.plan().runs[P.activeRun()], r = run && run.items.find((it) => it.t === 'robot'), ln = run && run.items.find((it) => it.t === 'line');
      if (r) p = { x: r.x, y: r.y, h: r.h }; else if (ln) p = { x: ln.a[0], y: ln.a[1], h: P.lineH(ln) };
      else if (!keep) alert('The active Strategy planner run has no robot or line yet, so the left launch area is used.');
    }
    this.sx.value = Math.round(p.x); this.sy.value = Math.round(p.y); this.sh.value = Math.round(p.h);
  }
  lines() {
    const n = this.code.value.split('\n').length;
    this.gutter.textContent = Array.from({ length: n }, (_, i) => i + 1).join('\n');
  }
  lineTop(ln) { const lh = parseFloat(getComputedStyle(this.code).lineHeight) || 20; return 10 + (ln - 1) * lh - this.code.scrollTop; }
  place() {
    const lh = parseFloat(getComputedStyle(this.code).lineHeight) || 20;
    [[this.hl, this.curLn], [this.errHl, this.prog && this.prog.error && this.prog.error.ln]].forEach(([d, ln]) => {
      d.hidden = !ln; if (ln) { d.style.top = this.lineTop(ln) + 'px'; d.style.height = lh + 'px'; }
    });
  }

  recompile() {
    const start = { x: +this.sx.value || 0, y: +this.sy.value || 0, h: +this.sh.value || 0 };
    try { this.prog = compile(this.code.value, start); } catch (e) { this.prog = { segs: [], msegs: [], logs: [], notes: [], cursor: [], motors: {}, attach: [], error: { ln: 0, text: 'something went wrong reading the program' }, end: 0, wheel: 56, axle: 112, total: { dist: 0, lw: 0, rw: 0 } }; }
    this.prog.start = start;
    this.T = Math.min(this.T, this.prog.end);
    this.slider.max = String(Math.max(0.01, this.prog.end));
    this.events(); this.buildPath(); this.buildRobot(); this.lastLogShown = -1; this.place();
  }

  /* ----- precompute: path samples, wall bumps, missions passed ----- */
  events() {
    const p = this.prog, R = P.plan().robot, samples = [], bumps = [], near = new Map();
    const step = 0.03;
    for (let tt = 0; tt <= p.end + 1e-9; tt += step) {
      const q = this.poseAt(tt); samples.push([q.x, q.y, tt]);
      const f = [Math.sin(q.h * DEG), -Math.cos(q.h * DEG)], rt = [Math.cos(q.h * DEG), Math.sin(q.h * DEG)];
      const out = [[-1, -1], [-1, 1], [1, -1], [1, 1]].some(([a, b]) => {
        const x = q.x + rt[0] * a * R.w / 2 + f[0] * b * R.l / 2, y = q.y + rt[1] * a * R.w / 2 + f[1] * b * R.l / 2;
        return x < 0 || y < 0 || x > P.MAT_W || y > P.MAT_H;
      });
      if (out && (!bumps.length || tt - bumps[bumps.length - 1].last > 0.5)) bumps.push({ t: tt, last: tt, ln: this.lineAt(tt) });
      else if (out) bumps[bumps.length - 1].last = tt;
      Object.entries(P.SPOTS).forEach(([id, [fx, fy]]) => {
        const mid = id === '10b' ? 'M10' : id;
        if (!near.has(mid) && Math.hypot(q.x - fx * P.MAT_W, q.y - fy * P.MAT_H) < Math.max(R.w, R.l) / 2 + 80) near.set(mid, tt);
      });
    }
    this.samples = samples; this.bumps = bumps; this.near = near;
  }

  poseAt(T) {
    const segs = this.prog.segs; let pose = this.prog.start;
    for (const s of segs) {
      if (s.t0 > T) break;
      if (T >= s.t0 + s.dur) { pose = s.to; continue; }
      const tt = T - s.t0, f = s.lin ? tt / s.dur : (Math.abs(s.prof[0]) < 1e-9 ? 1 : profDist(...s.prof, tt) / Math.abs(s.prof[0]));
      return along(s.from, s.s, s.dh, Math.min(1, f));
    }
    return pose;
  }
  countsAt(T) {
    const p = this.prog, ax = p.axle; let c = { dist: 0, lw: 0, rw: 0 };
    for (const s of p.segs) {
      if (s.t0 > T) break;
      const tt = Math.min(T - s.t0, s.dur), f = s.lin ? tt / s.dur : (Math.abs(s.prof[0]) < 1e-9 ? 1 : profDist(...s.prof, tt) / Math.abs(s.prof[0]));
      c = { dist: s.c.dist + Math.abs(s.s) * f, lw: s.c.lw + (s.s + ax / 2 * s.dh * DEG) * f, rw: s.c.rw + (s.s - ax / 2 * s.dh * DEG) * f };
    }
    return c;
  }
  motorAt(name, T) {
    let a = 0;
    for (const s of this.prog.msegs) {
      if (s.name !== name || s.t0 > T) continue;
      const f = Math.min(1, (T - s.t0) / s.dur), e = s.lin ? f : (f < 0.5 ? 2 * f * f : 1 - Math.pow(-2 * f + 2, 2) / 2);
      a = s.a0 + (s.a1 - s.a0) * e;
    }
    return a;
  }
  lineAt(T) { let ln = null; for (const c of this.prog.cursor) { if (c.t > T + 1e-9) break; ln = c.ln; } return ln; }

  /* ----- controls ----- */
  toggle() {
    if (this.playing) { this.pause(); return; }
    if (this.prog.error) { alert('Fix line ' + this.prog.error.ln + ' first: ' + this.prog.error.text); return; }
    if (!this.prog.end) { alert('No moves found. Add robot.straight(...) or robot.turn(...) lines.'); return; }
    if (this.T >= this.prog.end - 1e-6) { this.T = 0; this.lastLogShown = -1; }
    this.playing = true; this.runBtn.textContent = '⏸ Pause';
  }
  pause() { this.playing = false; this.runBtn.textContent = this.T > 0 && this.T < this.prog.end ? '▶ Resume' : '▶ Run'; }
  step() {
    if (!this.prog.end) return;
    const next = this.prog.cursor.find((c) => c.t > this.T + 1e-3);
    if (this.T >= this.prog.end - 1e-6) this.T = 0;
    this.stopAt = next ? next.t : this.prog.end;
    this.playing = true; this.runBtn.textContent = '⏸ Pause';
  }

  /* ----- 3D scene ----- */
  scene3d() {
    const W = P.MAT_W, H = P.MAT_H, box = this.box;
    this.r = new THREE.WebGLRenderer({ antialias: true });
    this.r.setPixelRatio(Math.min(window.devicePixelRatio, 2)); this.r.shadowMap.enabled = true;
    box.prepend(this.r.domElement);
    this.scene = new THREE.Scene(); this.scene.background = new THREE.Color('#0b1a2b');
    this.cam = new THREE.PerspectiveCamera(40, 1, 10, 30000);
    this.ctl = new OrbitControls(this.cam, this.r.domElement);
    this.ctl.enableDamping = true; this.ctl.maxPolarAngle = Math.PI * 0.48;
    this.scene.add(new THREE.HemisphereLight('#ffffff', '#6b7380', 1.5));
    const sun = new THREE.DirectionalLight('#ffffff', 1.6);
    sun.position.set(-700, 2200, 900); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -1300, right: 1300, top: 900, bottom: -900, near: 100, far: 5000 });
    this.scene.add(sun);
    const body = new THREE.Mesh(new THREE.BoxGeometry(W + 2 * WALL_T, 40, H + 2 * WALL_T), new THREE.MeshStandardMaterial({ color: '#5b4330' }));
    body.position.y = -20.5; this.scene.add(body);
    const matMat = new THREE.MeshStandardMaterial({ color: '#2f7a3a', roughness: 0.9 });
    new THREE.TextureLoader().load('assets/field-mat.jpg?v=2', (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; matMat.map = t; matMat.color.set('#ffffff'); matMat.needsUpdate = true; });
    const mat = new THREE.Mesh(new THREE.PlaneGeometry(W, H), matMat); mat.rotation.x = -Math.PI / 2; mat.receiveShadow = true; this.scene.add(mat);
    const wood = new THREE.MeshStandardMaterial({ color: '#c99a66', roughness: 0.8 });
    [[W / 2, -WALL_T / 2, W + 2 * WALL_T, WALL_T], [W / 2, H + WALL_T / 2, W + 2 * WALL_T, WALL_T], [-WALL_T / 2, H / 2, WALL_T, H], [W + WALL_T / 2, H / 2, WALL_T, H]]
      .forEach(([x, y, w, d]) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, WALL_H, d), wood); m.position.copy(this.v(x, y, WALL_H / 2)); m.castShadow = m.receiveShadow = true; this.scene.add(m); });
    this.blocks = {};
    Object.entries(P.SPOTS).forEach(([id, [fx, fy]]) => {
      const mid = id === '10b' ? 'M10' : id, n = +mid.slice(1), hgt = 70 + (n * 37) % 90;
      const b = new THREE.Mesh(new THREE.BoxGeometry(110, hgt, 110), new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.6, transparent: true, opacity: 0.85 }));
      b.position.copy(this.v(fx * W, fy * H, hgt / 2)); b.castShadow = true; this.scene.add(b);
      (this.blocks[mid] = this.blocks[mid] || []).push(b);
      const lab = this.sprite(mid, 36); lab.position.copy(this.v(fx * W, fy * H, hgt + 45)); this.scene.add(lab);
    });
    this.pathGroup = new THREE.Group(); this.scene.add(this.pathGroup);
    this.robot = new THREE.Group(); this.scene.add(this.robot);
    this.ro = new ResizeObserver(() => { const w = box.clientWidth || 1, h = box.clientHeight || 1; this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); });
    this.ro.observe(box);
    this.setView('angle');
  }
  v(x, y, z = 0) { return new THREE.Vector3(x - P.MAT_W / 2, z, y - P.MAT_H / 2); }
  sprite(text, size) {
    const c = document.createElement('canvas'), g = c.getContext('2d'), fs = 44;
    g.font = `700 ${fs}px Outfit, system-ui, sans-serif`; const w = Math.ceil(g.measureText(text).width) + 28;
    c.width = w; c.height = fs + 22; g.font = `700 ${fs}px Outfit, system-ui, sans-serif`;
    g.fillStyle = 'rgba(6,18,31,.85)'; g.beginPath(); g.roundRect(0, 0, w, c.height, 14); g.fill();
    g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.fillText(text, 14, c.height / 2 + 2);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
    sp.scale.set(size * w / c.height, size, 1); sp.renderOrder = 10; return sp;
  }
  setView(k) {
    this.view = k; this.ctl.enabled = k !== 'follow';
    if (k === 'top') this.cam.position.set(0, 2300, 1);
    else if (k === 'home') this.cam.position.set(0, 650, 1500);
    else if (k === 'angle') this.cam.position.set(-200, 1150, 1250);
    if (k !== 'follow') this.ctl.target.set(0, 0, 0);
  }
  buildPath() {
    this.pathGroup.clear();
    const pts = this.samples.map(([x, y]) => this.v(x, y, 4));
    if (pts.length < 2) { this.trail = null; return; }
    const ghost = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineDashedMaterial({ color: '#ffffff', dashSize: 18, gapSize: 14, transparent: true, opacity: 0.55 }));
    ghost.computeLineDistances(); this.pathGroup.add(ghost);
    const geo = new THREE.BufferGeometry().setFromPoints(pts.map((p) => p.clone().setY(6)));
    this.trail = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: '#a6e22e' }));
    this.pathGroup.add(this.trail);
    const st = this.prog.start, mk = new THREE.Mesh(new THREE.RingGeometry(26, 36, 32), new THREE.MeshBasicMaterial({ color: '#a6e22e', side: THREE.DoubleSide }));
    mk.rotation.x = -Math.PI / 2; mk.position.copy(this.v(st.x, st.y, 3)); this.pathGroup.add(mk);
  }
  buildRobot() {
    const R = P.plan().robot, g = this.robot, p = this.prog; g.clear();
    this.bodyMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.5 });
    const dark = new THREE.MeshStandardMaterial({ color: '#1f2937' }), white = new THREE.MeshStandardMaterial({ color: '#f8fafc' });
    const box = (w, l, hh, x, z, y0, mat, parent) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, hh, l), mat); b.position.set(x, y0 + hh / 2, z); b.castShadow = true; (parent || g).add(b); return b; };
    box(R.w, R.l, 100, 0, 0, 12, this.bodyMat);
    box(R.w * 0.62, R.l * 0.5, 36, 0, R.l * 0.05, 112, white);
    box(R.w * 0.3, R.l * 0.2, 6, 0, R.l * 0.05, 148, dark);
    const wd = Math.max(20, p.wheel || 56), track = Math.max(R.w * 0.5, p.axle || 112);
    this.wheels = [-1, 1].map((s) => {
      const w = new THREE.Group(); w.position.set(s * (track / 2), wd / 2, 0);
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(wd / 2, wd / 2, 16, 28), dark); tire.rotation.z = Math.PI / 2; w.add(tire);
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(17, wd * 0.8, 8), white); w.add(spoke);
      g.add(w); return w;
    });
    this.arms = {};
    const names = p.attach || [];
    if (names[0] || R.arm > 0) {                    // front arm on a pivot at the front of the robot
      const piv = new THREE.Group(); piv.position.set(0, 90, -R.l / 2); g.add(piv);
      box(R.armW || 40, Math.max(60, R.arm || 100), 24, 0, -Math.max(60, R.arm || 100) / 2, -12, this.bodyMat, piv);
      if (names[0]) this.arms[names[0]] = { piv, axis: 'x' };
    }
    if (names[1] || R.side !== 'none') {             // side attachment on a pivot
      const s = R.side === 'left' ? -1 : 1, piv = new THREE.Group();
      piv.position.set(s * (R.w / 2 + 10), 70, -R.l / 4); g.add(piv);
      box(Math.max(30, R.sideW || 40), Math.max(50, R.sideL || 80), 20, s * Math.max(30, R.sideW || 40) / 2, 0, -10, this.bodyMat, piv);
      if (names[1]) this.arms[names[1]] = { piv, axis: 'z', s };
    }
    const arrow = new THREE.Mesh(new THREE.ConeGeometry(R.w / 7, R.w / 3.5, 3), new THREE.MeshStandardMaterial({ color: '#0f172a' }));
    arrow.rotation.x = -Math.PI / 2; arrow.position.set(0, 158, -R.l / 4); g.add(arrow);
  }

  /* ----- every frame ----- */
  apply() {
    const p = this.prog, T = this.T, q = this.poseAt(T), c = this.countsAt(T);
    this.robot.position.copy(this.v(q.x, q.y, 0)); this.robot.rotation.y = -q.h * DEG;
    const wd = Math.max(20, p.wheel || 56);
    if (this.wheels) { this.wheels[0].rotation.x = -c.lw / (wd / 2); this.wheels[1].rotation.x = -c.rw / (wd / 2); }
    Object.entries(this.arms).forEach(([n, a]) => { const ang = this.motorAt(n, T) * DEG; if (a.axis === 'x') a.piv.rotation.x = ang; else a.piv.rotation.z = -a.s * ang; });
    const bump = this.bumps.find((b) => T >= b.t && T <= b.last + 0.25);
    this.bodyMat.color.set(bump ? '#ef4444' : '#facc15');
    if (this.trail) { let n = 0; while (n < this.samples.length && this.samples[n][2] <= T + 1e-9) n++; this.trail.geometry.setDrawRange(0, n); }
    Object.entries(this.blocks).forEach(([mid, bs]) => { const hit = this.near.has(mid) && this.near.get(mid) <= T; bs.forEach((b) => b.material.color.set(hit ? '#a6e22e' : '#64748b')); });
    if (this.view === 'follow') {
      const f = new THREE.Vector3(Math.sin(q.h * DEG), 0, -Math.cos(q.h * DEG)), pos = this.v(q.x, q.y, 0);
      this.cam.position.lerp(pos.clone().addScaledVector(f, -650).setY(420), 0.12);
      this.ctl.target.lerp(pos.clone().addScaledVector(f, 250), 0.18); this.cam.lookAt(this.ctl.target);
    }
    // editor highlight + text readouts
    const ln = this.lineAt(T);
    if (ln !== this.curLn) {
      this.curLn = ln; this.place();
      if (ln && this.playing) {
        const top = this.lineTop(ln), hgt = this.code.clientHeight;
        if (top < 10 || top > hgt - 40) this.code.scrollTop += top - hgt / 3;
      }
    }
    const lineText = ln ? (this.code.value.split('\n')[ln - 1] || '').trim() : '';
    this.nowLine.textContent = T === 0 && !this.playing ? (p.error ? '⚠ line ' + p.error.ln + ': ' + p.error.text : 'Ready · press Run') : (ln ? 'Line ' + ln + ':  ' + lineText : '');
    this.slider.value = String(T);
    this.timeLab.textContent = fmtT(T) + ' / ' + fmtT(p.end);
    this.timeLab.classList.toggle('over', p.end > MATCH);
    const tile = (k, v) => el('div', { class: 'lab-tile' }, el('small', {}, k), el('b', {}, v));
    const wdeg = (mm) => Math.round(mm / (Math.PI * wd) * 360) + '°';
    const key = [Math.round(q.x), Math.round(q.y), Math.round(q.h), Math.round(c.dist), Math.round(T * 10)].join();
    if (key !== this.dashKey) {
      this.dashKey = key;
      this.dash.replaceChildren(
        tile('X', Math.round(q.x) + ' mm'), tile('Y', Math.round(q.y) + ' mm'),
        tile('Heading', Math.round(((q.h % 360) + 540) % 360 - 180) + '°'),
        tile('Driven', Math.round(c.dist) + ' mm'),
        tile('Left wheel', wdeg(c.lw)), tile('Right wheel', wdeg(c.rw)),
        ...(p.attach || []).map((n) => tile(n + ' (' + (p.motors[n].port) + ')', Math.round(this.motorAt(n, T)) + '°')),
        tile('Match time', p.end > MATCH ? fmtT(p.end) + ' (over 2:30!)' : fmtT(p.end)));
    }
    // messages: notes + error always, prints and bumps once their time has come
    const shown = p.logs.filter((l) => l.t <= T + 1e-9).length + this.bumps.filter((b) => b.t <= T + 1e-9).length * 1000 + [...this.near.values()].filter((t) => t <= T).length * 1e6;
    if (shown !== this.lastLogShown) {
      this.lastLogShown = shown;
      const rows = [];
      if (p.error) rows.push(el('div', { class: 'err' }, '⛔ Line ' + p.error.ln + ': ' + p.error.text + ' (the robot stops here)'));
      p.notes.forEach((n) => rows.push(el('div', { class: 'note' }, 'Line ' + n.ln + ': ' + n.text)));
      const timed = [
        ...p.logs.filter((l) => l.t <= T + 1e-9).map((l) => ({ t: l.t, node: el('div', { class: 'log' }, fmtT(l.t) + '  ' + l.text) })),
        ...this.bumps.filter((b) => b.t <= T + 1e-9).map((b) => ({ t: b.t, node: el('div', { class: 'err' }, fmtT(b.t) + '  Robot goes past the wall' + (b.ln ? ' (line ' + b.ln + ')' : '')) })),
        ...[...this.near.entries()].filter(([, t]) => t <= T).map(([m, t]) => ({ t, node: el('div', { class: 'ok' }, fmtT(t) + '  Reaches ' + m + ' ' + (P.missionName[m] || '')) }))];
      timed.sort((a, b) => a.t - b.t).forEach((x) => rows.push(x.node));
      if (!rows.length) rows.push(el('div', { class: 'rt-muted' }, 'Messages from print(), wall bumps and missions reached show up here.'));
      this.cons.replaceChildren(...rows); this.cons.scrollTop = this.cons.scrollHeight;
    }
  }
}

export function mount(root) { return new Lab(root); }
export { compile };
