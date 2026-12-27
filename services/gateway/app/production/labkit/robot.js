// WenQuest robot controller (第 212 轮，虚拟实验室样板二“机器人系统集成”): the controller behind the WQ-TP teach pendant
// for the WQ-CR5 cobot — kinematics, jogging, points, a small robot language, I/O, safety and alarms.
//
// Kinematics use the nominal standard DH of the factory's calibration model (factory/digital/sim/calib.py, example
// values): T_i = Rz(θi + Δθi)·Tz(di + Δdi)·Tx(ai + Δai)·Rx(αi + Δαi). A robot may carry "true" deviations (the unit on
// the stand) while the controller computes with its own model (nominal, or compensated after calibration) — that gap is
// what the laser tracker sees.
//
// Robot language (WQ-RL), one instruction a line:
//   MOVJ P1 V50            joint move to point 1 at 50 % of joint speed
//   MOVL P2 V200 [+X0 Y0 Z50]  linear move at 200 mm/s, optional offset in base mm
//   WAIT DI3=ON T5         wait for an input (timeout 5 s → alarm)      SET DO2=ON     DELAY 0.5
//   LABEL L1 / GOTO L1 / IF DI1=ON GOTO L2 / CALL name / RET / END      ; comment
//
// Our own system ("问渠 WQ-TP"); it copies no vendor's pendant, language or trademarks.
(function (root) {
"use strict";

const D2R = Math.PI / 180, R2D = 180 / Math.PI;
const NOMINAL = [   // a (mm), alpha (rad), d (mm)
  [0, Math.PI / 2, 150], [-400, 0, 0], [-360, 0, 0], [0, Math.PI / 2, 120], [0, -Math.PI / 2, 100], [0, 0, 90],
];
const LIMITS = [[-175, 175], [-175, 175], [-175, 175], [-175, 175], [-175, 175], [-360, 360]];   // deg (soft limits)
const JSPEED = [180, 180, 180, 225, 225, 225];        // deg/s at 100 %
const HOME = [0, -90, 90, -90, -90, 0];

const ALARMS = {
  E001: "急停按下",
  E002: "安全门打开：保护停止",
  E003: "光幕被遮挡：保护停止",
  E010: "使能开关松开（手动方式要按住到中间档）",
  E011: "伺服没上电",
  E020: "关节超限",
  E021: "到不了这个位置（超出工作范围或在奇异点附近）",
  E022: "直线运动经过奇异点，改用关节运动或换个姿态",
  E030: "等待输入超时",
  E031: "程序错误",
  E032: "找不到点位",
  E040: "碰撞：机器人撞到东西，已停",
  E041: "夹爪没夹到工件",
  E042: "力矩监视：实测力矩和模型差得太多，已停（查负载设置，或真撞了）",
  E050: "编码器零位丢失，要重新校零",
};

// ------------------------------------------------------------------ kinematics (mm, rad)
function mat(theta, d, a, al) {
  const ct = Math.cos(theta), st = Math.sin(theta), ca = Math.cos(al), sa = Math.sin(al);
  return [ct, -st * ca, st * sa, a * ct, st, ct * ca, -ct * sa, a * st, 0, sa, ca, d, 0, 0, 0, 1];
}
function mul(A, B) {
  const C = new Array(16);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    let s = 0; for (let k = 0; k < 4; k++) s += A[i * 4 + k] * B[k * 4 + j];
    C[i * 4 + j] = s;
  }
  return C;
}
const I4 = () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
function frames(qr, dev) {      // qr rad; dev: 24 deviations (rad, mm) or null → [T0..T6] and the pre-offset frame of each link
  let T = I4();
  const out = [T], pre = [];
  for (let i = 0; i < 6; i++) {
    const [a, al, d] = NOMINAL[i];
    const p = dev ? dev.slice(4 * i, 4 * i + 4) : [0, 0, 0, 0];
    pre.push(mul(T, mat(qr[i] + p[0], 0, 0, 0)));
    T = mul(T, mat(qr[i] + p[0], d + p[1], a + p[2], al + p[3]));
    out.push(T);
  }
  return { T: out, pre };
}
function apply(T, p) { return [T[0] * p[0] + T[1] * p[1] + T[2] * p[2] + T[3], T[4] * p[0] + T[5] * p[1] + T[6] * p[2] + T[7], T[8] * p[0] + T[9] * p[1] + T[10] * p[2] + T[11]]; }
function rpy(T) {   // Z-Y-X: Rz(rz)·Ry(ry)·Rx(rx), degrees
  const ry = Math.atan2(-T[8], Math.hypot(T[0], T[4]));
  return [Math.atan2(T[9], T[10]) * R2D, ry * R2D, Math.atan2(T[4], T[0]) * R2D];
}
function rotRPY(rx, ry, rz) {
  const [a, b, c] = [rx * D2R, ry * D2R, rz * D2R];
  const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cc = Math.cos(c), sc = Math.sin(c);
  return [cc * cb, cc * sb * sa - sc * ca, cc * sb * ca + sc * sa, sc * cb, sc * sb * sa + cc * ca, sc * sb * ca - cc * sa, -sb, cb * sa, cb * ca];
}
function tcpOf(qd, tool, dev) {      // qd deg → {x,y,z,rx,ry,rz, T}
  const F = frames(qd.map(v => v * D2R), dev);
  const T6 = F.T[6];
  const Tt = mul(T6, [1, 0, 0, tool[0], 0, 1, 0, tool[1], 0, 0, 1, tool[2], 0, 0, 0, 1]);
  const [rx, ry, rz] = rpy(Tt);
  return { x: Tt[3], y: Tt[7], z: Tt[11], rx, ry, rz, T: Tt };
}
// 6×6 damped least squares on position + rotation error, from a seed (deg)
function ik(target, seed, tool, dev, opts = {}) {
  let q = seed.slice();
  const R = rotRPY(target.rx, target.ry, target.rz);
  for (let it = 0; it < (opts.iters || 60); it++) {
    const c = tcpOf(q, tool, dev), T = c.T;
    const ep = [target.x - c.x, target.y - c.y, target.z - c.z];
    // rotation error: 0.5 Σ (r_i × r_i^d)
    const er = [0, 0, 0];
    for (let k = 0; k < 3; k++) {
      const a = [T[k], T[4 + k], T[8 + k]], b = [R[k], R[3 + k], R[6 + k]];
      er[0] += 0.5 * (a[1] * b[2] - a[2] * b[1]); er[1] += 0.5 * (a[2] * b[0] - a[0] * b[2]); er[2] += 0.5 * (a[0] * b[1] - a[1] * b[0]);
    }
    const e = [...ep, ...er.map(v => v * 300)];        // weight: 1 rad ≈ 300 mm
    if (Math.hypot(...ep) < 1e-4 && Math.hypot(...er) < 1e-7) return { q, ok: true, it };
    // numeric Jacobian
    const J = [];
    const h = 1e-6;
    for (let j = 0; j < 6; j++) {
      const qq = q.slice(); qq[j] += h * R2D;
      const c2 = tcpOf(qq, tool, dev), T2 = c2.T;
      const er2 = [0, 0, 0];
      for (let k = 0; k < 3; k++) {
        const a = [T2[k], T2[4 + k], T2[8 + k]], b = [R[k], R[3 + k], R[6 + k]];
        er2[0] += 0.5 * (a[1] * b[2] - a[2] * b[1]); er2[1] += 0.5 * (a[2] * b[0] - a[0] * b[2]); er2[2] += 0.5 * (a[0] * b[1] - a[1] * b[0]);
      }
      const e2 = [target.x - c2.x, target.y - c2.y, target.z - c2.z, ...er2.map(v => v * 300)];
      J.push(e.map((v, i) => (v - e2[i]) / h));         // column j (d e / d q = −(d f / d q))
    }
    // dq = Jᵀ (J Jᵀ + λ² I)⁻¹ e    (J here is −∂e/∂q, so dq goes along +)
    const lam = opts.lambda ?? 2.0;
    const A = Array.from({ length: 6 }, (_, i) => Array.from({ length: 6 }, (_, k) => { let s = 0; for (let j = 0; j < 6; j++) s += J[j][i] * J[j][k]; return s + (i === k ? lam * lam : 0); }));
    const y = solve(A, e);
    const dq = J.map(col => col.reduce((s, v, i) => s + v * y[i], 0));
    const mx = Math.max(...dq.map(Math.abs));
    const sc = mx > 0.2 ? 0.2 / mx : 1;
    q = q.map((v, j) => v + dq[j] * sc * R2D);
  }
  const c = tcpOf(q, tool, dev);
  const ok = Math.hypot(target.x - c.x, target.y - c.y, target.z - c.z) < 0.01;
  return { q, ok, it: opts.iters || 60 };
}
function solve(A, b) {    // Gauss elimination with partial pivoting
  const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let i = 0; i < n; i++) {
    let p = i; for (let k = i + 1; k < n; k++) if (Math.abs(M[k][i]) > Math.abs(M[p][i])) p = k;
    [M[i], M[p]] = [M[p], M[i]];
    for (let k = i + 1; k < n; k++) { const f = M[k][i] / M[i][i]; for (let j = i; j <= n; j++) M[k][j] -= f * M[i][j]; }
  }
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) { let s = M[i][n]; for (let j = i + 1; j < n; j++) s -= M[i][j] * x[j]; x[i] = s / M[i][i]; }
  return x;
}

// ------------------------------------------------------------------ controller
class Robot {
  constructor(cfg = {}) {
    this.cfg = Object.assign({ tool: [0, 0, 0], serial: "WQ-CR5-示例" }, cfg);
    this.q = (cfg.q || HOME).slice();          // deg: where the joints really are (encoder)
    this.model = null;                         // the controller's deviations (null = nominal; after calibration: compensation)
    this.truth = cfg.truth || null;            // the unit's real deviations (hidden from the student)
    this.tool = this.cfg.tool.slice();
    this.payload = { kg: 0, com: [0, 0, 0] };   // load on the flange as set on the pendant (the torque monitor's model uses it)
    this.mode = "T1";                          // T1 / T2 / AUTO
    this.enable = false;                       // 3-position switch in the middle
    this.estop = false; this.servo = false;
    this.speed = 30;                           // override %
    this.frame = "JOINT";                      // JOINT / BASE / TOOL
    this.step = 0;                             // 0 = continuous jog; else mm or deg per press
    this.points = {};                          // name → {q, note}
    this.programs = { MAIN: "" };
    this.prog = "MAIN";
    this.pc = 0;                               // line index
    this.run = null;                           // execution state
    this.di = new Array(17).fill(false); this.do = new Array(17).fill(false);
    this.inputNames = {}; this.outputNames = {};
    this.alarms = []; this.history = [];
    this.safety = { door: true, curtain: true };       // true = safe (door closed, curtain clear)
    this.listeners = [];
    this.jog = null; this.motion = null;
    this.hooks = { collide: null, io: null };          // host: collision check (q → reason or null), DO changes
    this.time = 0;
  }
  on(f) { this.listeners.push(f); }
  emit(ev) { for (const f of this.listeners) try { f(ev || "change", this); } catch (e) { /* ui errors never stop the robot */ } }

  // ---------------- alarms and safety
  raise(code, extra) {
    if (!this.alarms.some(a => a.code === code)) {
      const a = { code, text: ALARMS[code] + (extra ? `：${extra}` : ""), t: this.time };
      this.alarms.push(a); this.history.unshift(a); this.history.length = Math.min(this.history.length, 60);
    }
    this.stop(code === "E001" || code === "E040");
    this.emit("alarm");
  }
  get alarm() { return this.alarms.length > 0; }
  interrupt() {     // the current line starts again on resume: a cut-off move is driven to its target, a wait waits again
    if (this.run) { this.run.done = false; this.run.wait = 0; this.run.waitIO = null; }
  }
  stop(cutServo) {
    if (this.motion) this.interrupt();
    this.jog = null; this.motion = null;
    if (this.run) { this.run.held = true; this.run.status = "停止"; }
    if (cutServo) this.servo = false;
  }
  reset() {
    if (this.estop) return this.emit();
    this.alarms = this.alarms.filter(a => (a.code === "E002" && !this.safety.door) || (a.code === "E003" && !this.safety.curtain));
    this.emit("reset");
  }
  setEstop(v) { this.estop = v; if (v) this.raise("E001"); this.emit(); }
  setSafety(k, ok) {
    this.safety[k] = ok;
    if (!ok && (this.mode === "AUTO" || this.motion || (this.run && !this.run.held))) {
      if (this.mode === "AUTO" || k === "curtain") this.raise(k === "door" ? "E002" : "E003");
    }
    this.emit();
  }
  servoOn() {
    if (this.estop || this.alarm) return this.emit();
    this.servo = true; this.emit();
  }
  setEnable(v) {
    const was = this.enable;
    this.enable = v;
    if (was && !v && this.mode !== "AUTO" && (this.motion || this.jog || (this.run && !this.run.held))) { this.stop(false); this.emit("hold"); }
    this.emit();
  }
  setMode(m) { if (this.run && !this.run.held) return; this.mode = m; this.stop(false); this.emit(); }
  canMove() {
    if (this.estop) return "E001";
    if (!this.servo) return "E011";
    if (this.alarm) return this.alarms[0].code;
    if (this.mode === "AUTO") { if (!this.safety.door) return "E002"; if (!this.safety.curtain) return "E003"; }
    else if (!this.enable) return "E010";
    return null;
  }
  vmax() { return this.mode === "T1" ? 250 : 1000; }     // mm/s, manual reduced speed ≤ 250 (ISO 10218)

  // ---------------- positions
  tcp(q = this.q) { return tcpOf(q, this.tool, this.model); }               // what the controller believes
  tcpTrue(q = this.q) { return tcpOf(q, this.tool, this.truth); }           // where the tool really is
  framesTrue(q = this.q) { return frames(q.map(v => v * D2R), this.truth); }
  limitHit(q) { for (let i = 0; i < 6; i++) if (q[i] < LIMITS[i][0] || q[i] > LIMITS[i][1]) return i; return -1; }

  // ---------------- jog
  jogKey(axis, dir, down) {      // axis 0..5
    if (!down) { if (this.jog && this.jog.axis === axis) this.jog = null; return this.emit(); }
    const why = this.canMove();
    if (why) return why === "E010" || why === "E011" ? (this.msg = ALARMS[why], this.emit()) : this.raise(why);
    if (this.mode === "AUTO") return;
    if (this.step) { this.jogStep(axis, dir); return; }
    this.jog = { axis, dir };
    this.emit();
  }
  jogStep(axis, dir) {
    if (this.frame === "JOINT") return this.moveTo(this.q.map((v, i) => i === axis ? v + dir * this.step : v), "J", 30);
    const t = this.cart(axis, dir * this.step);
    if (t) this.moveTo(t, "J", 30);
  }
  cart(axis, d) {   // a small Cartesian step from the current pose → joint target (deg) or null
    const c = this.tcp();
    const tgt = { x: c.x, y: c.y, z: c.z, rx: c.rx, ry: c.ry, rz: c.rz };
    if (this.frame === "BASE") {
      if (axis < 3) tgt["xyz"[axis]] += d;
      else { const R = rotate(c.T, axis - 3, d, true); Object.assign(tgt, R); }
    } else {      // TOOL: along / about the tool axes
      if (axis < 3) { tgt.x += c.T[axis] * d; tgt.y += c.T[4 + axis] * d; tgt.z += c.T[8 + axis] * d; } else { const R = rotate(c.T, axis - 3, d, false); Object.assign(tgt, R); }
    }
    const s = ik(tgt, this.q, this.tool, this.model, { iters: 30 });
    if (!s.ok) { this.raise("E021"); return null; }
    if (Math.max(...s.q.map((v, i) => Math.abs(v - this.q[i]))) > 15) { this.raise("E022"); return null; }
    return s.q;
  }

  // ---------------- points
  teach(name, note) {
    this.points[name] = { q: this.q.slice(), note: note || (this.points[name] && this.points[name].note) || "" };
    this.emit("teach");
  }
  point(name) { return this.points[name]; }

  // ---------------- motion
  moveTo(qt, kind, v, offset) {   // kind J (v %) / L (v mm/s)
    const lim = this.limitHit(qt);
    if (lim >= 0) { this.raise("E020", `J${lim + 1}`); return false; }
    const q0 = this.q.slice();
    const k = this.speed / 100 * (this.mode === "T1" ? 0.25 : 1);
    if (kind === "L") {
      const a = this.tcp(q0), b = this.tcp(qt);
      const L = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
      const vel = Math.min(v || 100, this.vmax()) * (this.speed / 100);
      const T = Math.max(L / Math.max(vel, 1), ...qt.map((x, i) => Math.abs(x - q0[i]) / (JSPEED[i] * k || 1)), 0.05);
      this.motion = { kind, q0, qt, a, b, T, t: 0, offset };
    } else {
      const T = Math.max(...qt.map((x, i) => Math.abs(x - q0[i]) / (JSPEED[i] * (v || 100) / 100 * k)), 0.05);
      this.motion = { kind, q0, qt, T, t: 0 };
    }
    this.emit("move");
    return true;
  }

  tick(dt) {
    this.time += dt;
    let moved = false;
    if (this.jog) {
      const why = this.canMove();
      if (why) { this.jog = null; if (why !== "E010") this.raise(why); }
      else {
        const k = this.speed / 100 * (this.mode === "T1" ? 0.25 : 1);
        if (this.frame === "JOINT") {
          const q = this.q.slice(); q[this.jog.axis] += this.jog.dir * JSPEED[this.jog.axis] * 0.2 * k * dt;
          moved = this.setQ(q);
        } else {
          const lin = Math.min(this.vmax(), 250) * (this.speed / 100) * dt;
          const t = this.cart(this.jog.axis, this.jog.dir * (this.jog.axis < 3 ? lin : lin * 0.2));
          if (t) moved = this.setQ(t);
        }
      }
    }
    if (this.motion) {
      const why = this.canMove();
      if (why) { this.interrupt(); this.motion = null; if (this.run) { this.run.held = true; this.run.status = "暂停"; } if (why !== "E010") this.raise(why); }
      else {
        const m = this.motion;
        m.t += dt;
        let s = Math.min(1, m.t / m.T);
        s = s * s * (3 - 2 * s);                         // smooth start and stop
        let q;
        if (m.kind === "L") {
          const tgt = { x: m.a.x + (m.b.x - m.a.x) * s, y: m.a.y + (m.b.y - m.a.y) * s, z: m.a.z + (m.b.z - m.a.z) * s, rx: m.b.rx, ry: m.b.ry, rz: m.b.rz };
          const r = ik(tgt, this.q, this.tool, this.model, { iters: 20 });
          q = r.ok ? r.q : m.q0.map((v, i) => v + (m.qt[i] - v) * s);
        } else q = m.q0.map((v, i) => v + (m.qt[i] - v) * s);
        moved = this.setQ(q);
        if (m.t >= m.T && this.motion === m) { this.setQ(m.qt); this.motion = null; this.emit("arrived"); }
      }
    }
    if (this.run && !this.run.held && !this.motion) this.stepProgram(dt);
    if (moved) this.emit("tick");
    return moved;
  }

  setQ(q) {
    const lim = this.limitHit(q);
    if (lim >= 0) { this.raise("E020", `J${lim + 1}`); return false; }
    if (this.hooks.collide) { const hit = this.hooks.collide(q, this); if (hit) { this.raise("E040", hit); return false; } }
    this.q = q;
    return true;
  }

  // ---------------- I/O
  setDI(i, v) { if (this.di[i] !== v) { this.di[i] = v; this.emit("io"); } }
  setDO(i, v) { if (this.do[i] !== v) { this.do[i] = v; if (this.hooks.io) this.hooks.io(i, v, this); this.emit("io"); } }

  // ---------------- program
  parse(text) {
    const lines = String(text).replace(/\r/g, "").split("\n");
    const ins = [], labels = {};
    lines.forEach((raw, n) => {
      const t = raw.replace(/;.*$/, "").trim().toUpperCase();
      if (!t) { ins.push({ op: "NOP", n }); return; }
      const w = t.split(/\s+/);
      const op = w[0];
      const get = (pre) => { const x = w.find(s => s.startsWith(pre)); return x ? x.slice(pre.length) : null; };
      const io = (s) => { const m = s && s.match(/^(DI|DO)(\d+)=(ON|OFF)$/); return m ? { kind: m[1], i: +m[2], v: m[3] === "ON" } : null; };
      let o = { op, n, raw: raw.trim() };
      if (op === "MOVJ" || op === "MOVL") {
        const p = w[1]; if (!p || !/^P\w+$/.test(p)) throw { code: "E031", line: n + 1, text: `${op} 后面要写点位名，例如 P1` };
        o.p = p.slice(1); o.v = +(get("V") ?? (op === "MOVJ" ? 50 : 100));
        const off = t.match(/\+\s*X(-?[\d.]+)\s+Y(-?[\d.]+)\s+Z(-?[\d.]+)/);
        if (off) o.off = [+off[1], +off[2], +off[3]];
      } else if (op === "WAIT") {
        o.io = io(w[1]); if (!o.io || o.io.kind !== "DI") throw { code: "E031", line: n + 1, text: "WAIT DI1=ON T5" };
        o.T = +(get("T") ?? 0);
      } else if (op === "SET") { o.io = io(w[1]); if (!o.io || o.io.kind !== "DO") throw { code: "E031", line: n + 1, text: "SET DO1=ON" }; }
      else if (op === "DELAY") { o.s = +w[1]; if (!(o.s >= 0)) throw { code: "E031", line: n + 1, text: "DELAY 秒数" }; }
      else if (op === "LABEL") { labels[w[1]] = ins.length; }
      else if (op === "GOTO") { o.l = w[1]; }
      else if (op === "IF") { o.io = io(w[1]); o.l = w[3]; if (!o.io || w[2] !== "GOTO") throw { code: "E031", line: n + 1, text: "IF DI1=ON GOTO L1" }; }
      else if (op === "CALL") { o.name = w[1]; }
      else if (op === "RET" || op === "END") { /* no args */ }
      else throw { code: "E031", line: n + 1, text: `不认识的指令 ${op}` };
      ins.push(o);
    });
    for (const o of ins) if ((o.op === "GOTO" || o.op === "IF") && labels[o.l] == null) throw { code: "E031", line: o.n + 1, text: `没有标号 ${o.l}` };
    return { ins, labels };
  }

  start(stepOnly = false) {
    const why = this.canMove();
    if (why) { if (why === "E010" || why === "E011") { this.msg = ALARMS[why]; return this.emit(); } return this.raise(why); }
    if (this.run && this.run.held) { this.run.held = false; this.run.stepOnly = stepOnly; this.run.status = "运行"; return this.emit(); }
    let P;
    try { P = this.parse(this.programs[this.prog]); } catch (e) { this.raise(e.code, `第 ${e.line} 行：${e.text}`); return; }
    this.run = { P, stack: [], name: this.prog, pc: this.pc, held: false, stepOnly, status: "运行", wait: 0, cycle0: this.time, cycles: [] };
    this.emit("start");
  }
  hold() { if (this.run) { if (this.motion) this.interrupt(); this.run.held = true; this.run.status = "暂停"; this.motion = null; this.emit(); } }
  abort() { this.run = null; this.motion = null; this.pc = 0; this.emit(); }

  stepProgram(dt) {
    const r = this.run;
    for (let guard = 0; guard < 200 && this.run === r && !r.held && !this.motion; guard++) {
      if (r.wait > 0) { r.wait -= dt; if (r.wait > 0) return; r.wait = 0; }
      if (r.waitIO) {
        const w = r.waitIO;
        if (this.di[w.i] === w.v) { r.waitIO = null; }
        else { w.t += dt; if (w.T && w.t > w.T) { r.waitIO = null; this.raise("E030", `DI${w.i}（第 ${this.pc + 1} 行）`); } return; }
      }
      if (r.done) { r.done = false; this.pc++; if (r.stepOnly) { r.held = true; r.status = "单步停"; this.emit("step"); return; } }
      const o = r.P.ins[this.pc];
      if (!o) { this.finish(); return; }
      r.done = true;
      switch (o.op) {
        case "NOP": case "LABEL": r.done = false; this.pc++; continue;
        case "MOVJ": case "MOVL": {
          const pt = this.points[o.p];
          if (!pt) { r.done = false; this.raise("E032", `P${o.p}`); return; }
          let qt = pt.q;
          if (o.op === "MOVL" && o.off) {
            const c = this.tcp(pt.q);
            const s = ik({ x: c.x + o.off[0], y: c.y + o.off[1], z: c.z + o.off[2], rx: c.rx, ry: c.ry, rz: c.rz }, pt.q, this.tool, this.model, { iters: 40 });
            if (!s.ok) { r.done = false; this.raise("E021", `P${o.p}+偏移`); return; }
            qt = s.q;
          }
          if (!this.moveTo(qt, o.op === "MOVJ" ? "J" : "L", o.v)) { r.done = false; return; }
          this.emit("line");
          return;
        }
        case "WAIT": r.waitIO = { i: o.io.i, v: o.io.v, T: o.T, t: 0 }; this.emit("line"); return;
        case "SET": this.setDO(o.io.i, o.io.v); continue;
        case "DELAY": r.wait = o.s; this.emit("line"); return;
        case "GOTO": r.done = false; this.pc = r.P.labels[o.l]; this.markCycle(o.l); continue;
        case "IF": if (this.di[o.io.i] === o.io.v) { r.done = false; this.pc = r.P.labels[o.l]; } continue;
        case "CALL": {
          if (!(o.name in this.programs)) { r.done = false; this.raise("E031", `没有子程序 ${o.name}`); return; }
          let P2; try { P2 = this.parse(this.programs[o.name]); } catch (e) { r.done = false; this.raise(e.code, `${o.name} 第 ${e.line} 行：${e.text}`); return; }
          r.stack.push({ P: r.P, pc: this.pc + 1, name: r.name }); r.P = P2; r.name = o.name; r.done = false; this.pc = 0; continue;
        }
        case "RET": { const f = r.stack.pop(); if (!f) { this.finish(); return; } r.P = f.P; r.name = f.name; r.done = false; this.pc = f.pc; continue; }
        case "END": this.finish(); return;
      }
    }
  }
  markCycle() { const r = this.run; if (!r) return; r.cycles.push(this.time - r.cycle0); r.cycle0 = this.time; if (r.cycles.length > 20) r.cycles.shift(); this.emit("cycle"); }
  finish() { if (this.run) { this.run.cycles.push(this.time - this.run.cycle0); } this.lastRun = this.run; this.run = null; this.pc = 0; this.emit("end"); }
}

function rotate(T, k, d, base) {    // rotate the tool orientation about base / tool axis k by d degrees → {rx, ry, rz}
  const a = d * D2R, c = Math.cos(a), s = Math.sin(a);
  const Rk = [[1, 0, 0, 0, c, -s, 0, s, c], [c, 0, s, 0, 1, 0, -s, 0, c], [c, -s, 0, s, c, 0, 0, 0, 1]][k];
  const R = [T[0], T[1], T[2], T[4], T[5], T[6], T[8], T[9], T[10]];
  const m3 = (A, B) => { const C = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { let v = 0; for (let q = 0; q < 3; q++) v += A[i * 3 + q] * B[q * 3 + j]; C.push(v); } return C; };
  const N = base ? m3(Rk, R) : m3(R, Rk);
  const T2 = [N[0], N[1], N[2], 0, N[3], N[4], N[5], 0, N[6], N[7], N[8], 0, 0, 0, 0, 1];
  const [rx, ry, rz] = rpy(T2);
  return { rx, ry, rz };
}

const api = { Robot, NOMINAL, LIMITS, HOME, ALARMS, frames, tcpOf, ik, rpy, mul, apply };
if (typeof module !== "undefined" && module.exports) module.exports = api;
else root.WQROBOT = api;
})(typeof window !== "undefined" ? window : globalThis);
