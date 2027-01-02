// WenQuest mechanics and heat bench — apparatus (第 218 轮第二段，J1-2/3/4/5/9), registered into labkit/mechbench.js
// through root.WQMECHEXT. Each apparatus runs its own physics; the student reads the timers, scales and screens as on
// the real ones and the page checks what was typed against what the instrument showed at that moment.
// Masses, spring constants, wire sizes, the damping and the like carry this student's spread (示例值); g = 9.80 m/s²
// in the lab (the Kater pendulum measures it).
(function (root) {
"use strict";
const G = 9.80;
const K = {
  TRI: { M0: 0.500, RD: 0.080, R: 0.070, r: 0.030, H: 0.500, M1: 0.400, A1: 0.050, B1: 0.075, MC: 0.100, RC: 0.010, XS: [0.020, 0.030, 0.040, 0.050], SW: 0.15 },
  TOR: { K: 0.0250, I0: 5.0e-5, MCY: 0.700, DCY: 0.1000, MSP: 1.000, DSP: 0.1100, ISUP: 2.0e-5, MROD: 0.130, LROD: 0.610, MSL: 0.240, ISL: 2.0e-5, XS: [0.05, 0.10, 0.15, 0.20, 0.25] },
  YNG: { E: 2.00e11, L: 0.800, B: 0.0700, D: 1.500, PRE: 2, SLACK: 0.08e-3, HYST: 0.08, NMAX: 7, SGZ: 40 },
  SON: { MU: 5.55e-4, F: 200.0, Q: 120, LMAX: 1.200, FMAX: 50, M0: 0.5 },
  KAT: { MR: 1.60, LR: 1.20, MB: 1.40, ZB: 1.18, MM: 0.60, Z1: 0.150, L: 0.9000, ZM0: 0.600, ZMIN: 0.200, ZMAX: 1.000, G: 9.7940, JIT: 1.5e-3 },
  VIS: { D: 0.0400, L: 0.200, H: 0.400, RHOS: 7800, ENT: 0.8, LEN: 0.015, WALL: 0.80, AS: [0.020, 0.060, 0.100], LASER: [0.010, 0.020, 0.030, 0.045, 0.060, 0.080, 0.110, 0.150],
    LIQ: { gear: { name: "减速器齿轮油（VG 220）", eta: 0.70, b: 0.075, rho: 890 }, gly: { name: "甘油", eta: 1.41, b: 0.084, rho: 1261 } } },
  CAL: { TR: 24.0, CW: 4.18, CC: 0.900, MC: 60.0, MW: 150, TB: 99.6, TAUH: 40, TAUX: 20, KL: 8e-4, KAIR: 0.012, FAST: 0.5, SLOW: 6,
    SAMP: { cu: { name: "铜块", c: 0.385, m: 120 }, al: { name: "铝块", c: 0.900, m: 60 } } },
  CON: { TR: 24.0, SET: 75.0, LAM: 0.18, RB: 0.0650, HB: 0.0080, RP: 0.0650, HP: 0.0070, RHOP: 8900, CP: 385, CB: 200, HC: 6.0, GAP: 0.58, GD: 5.0, TAU1: 120 },
  AIR: { X0: 0.20, XA: 0.40, XB: 0.90, END: 1.10, D: 0.0100, TILT: 5e-4, PIECE: 0.005, HOOK: 0.005, NP: 6, PLATE: 0.050, PUSH: [0.30, 0.50], X2: 0.65, TAU: 0.030 },
};
function rng(M, tag) { return root.WQMECH.mulberry32(((M.B.seed || 1) * 2654435761) ^ tag); }
const r2 = (x, q) => Math.round(x / q) * q;

// ================================================================= J1-2 气垫导轨 + 光电门 + 毫秒计 + 力传感器
// Positions are of the glider's flag front edge (m). Force mode: hook holder + n of the six 5 g pieces on the hook, the
// rest on the glider (the system mass stays the same). Mass mode: 10 g on the hook, 50 g plates on the glider.
// Collisions: glider 1 pushed through gate A into glider 2 resting between the gates; or, with the force sensor, into
// the sensor's spring bumper at the end of the track.
const air = {
  label: "气垫导轨（光电门 · 毫秒计 · 力传感器）", w: 980, h: 330,
  init(M, m) {
    const r = rng(M, 0x2181);
    return { air: false, tilt: (r() < 0.5 ? -1 : 1) * (1 + Math.floor(r() * 3)), mode: "force", n: 2, plates: 0, p1: 0, p2: 0, push: 0,
      M1: r2(0.200 + (r() - 0.5) * 0.004, 0.0001), M2: r2(0.200 + (r() - 0.5) * 0.004, 0.0001), e: r2(0.93 + r() * 0.04, 0.001), es: r2(0.88 + r() * 0.06, 0.001),
      run: null, last: null, scratches: 0, unlevelRun: false, drifted: false };
  },
  masses(s) {                                  // kg: the system for a pulled run; gliders 1 and 2 for collisions
    const Pc = K.AIR.PIECE, tot = s.M1 + K.AIR.HOOK + K.AIR.NP * Pc;
    if (s.mode === "force") return { F: (K.AIR.HOOK + s.n * Pc) * G, Mt: tot, hang: K.AIR.HOOK + s.n * Pc };
    if (s.mode === "mass") return { F: (K.AIR.HOOK + Pc) * G, Mt: s.M1 + K.AIR.HOOK + Pc + s.plates * K.AIR.PLATE, hang: K.AIR.HOOK + Pc };
    return { m1: s.M1 + s.p1 * K.AIR.PLATE, m2: s.M2 + s.p2 * K.AIR.PLATE };
  },
  // start a run: the gate events (in time order) and how to draw the gliders meanwhile
  launch(M, m) {
    const s = m.st, A = K.AIR, d = A.D;
    if (!s.air) { s.scratches++; M.ev("scratch", "没开气源就推滑块：滑块在导轨上拖过去，导轨表面划伤（记一次）"); return; }
    const tiltA = G * s.tilt * A.TILT, gate = (x0, a, xg) => { const t = (x) => Math.sqrt(2 * (x - x0) / a); return { t: t(xg), dt: t(xg + d) - t(xg) }; };
    if (s.mode === "force" || s.mode === "mass") {
      const { F, Mt } = air.masses(s), a = F / Mt + tiltA;
      if (s.tilt !== 0) s.unlevelRun = true;
      const gA = gate(A.X0, a, A.XA), gB = gate(A.X0, a, A.XB);
      s.run = { kind: "pull", t: 0, a, tend: Math.sqrt(2 * (A.END - A.X0) / a), ev: [{ g: "A", ...gA, who: 1 }, { g: "B", ...gB, who: 1 }], tilt: s.tilt, mode: s.mode, n: s.n, plates: s.plates };
      return;
    }
    const v0 = A.PUSH[s.push], { m1, m2 } = air.masses(s), dtA = d / v0, tA = (A.XA - 0.10) / v0;
    if (s.mode === "sensor") {                  // into the force sensor's spring bumper at the end, back through A
      const v1 = -s.es * v0, tc = (A.END - 0.10) / v0, J = m1 * (v0 - v1);
      s.run = { kind: "sensor", t: 0, v0, v1, tc, m1, J, tend: tc + A.TAU + (A.END - A.XA + 0.15) / Math.abs(v1),
        ev: [{ g: "A", t: tA, dt: dtA, who: 1 }, { g: "A", t: tc + A.TAU + (A.END - A.XA - d) / Math.abs(v1), dt: d / Math.abs(v1), who: 1 }] };
      return;
    }
    const e = s.mode === "spring" ? s.e : 0, v1 = (m1 - e * m2) * v0 / (m1 + m2), v2 = (1 + e) * m1 * v0 / (m1 + m2), tc = (A.X2 - 0.10 - 0.12) / v0;
    const ev = [{ g: "A", t: tA, dt: dtA, who: 1 }, { g: "B", t: tc + (A.XB - A.X2) / v2, dt: d / v2, who: 2 }];
    if (e === 0) ev.push({ g: "B", t: tc + (A.XB - A.X2 + 0.12) / v2, dt: d / v2, who: 1 });
    else if (v1 > 0.02) ev.push({ g: "B", t: tc + (A.XB - (A.X2 - 0.12)) / v1, dt: d / v1, who: 1 });
    else if (v1 < -0.02) ev.push({ g: "A", t: tc + ((A.X2 - 0.12) - A.XA - d) / -v1, dt: d / -v1, who: 1 });
    ev.sort((p, q) => p.t - q.t);
    s.run = { kind: "hit", t: 0, v0, v1, v2, tc, m1, m2, e, tend: Math.max(...ev.map((x) => x.t + x.dt)) + 0.3, ev, mode: s.mode };
  },
  drift(M, m) {                                // the levelling test: air on, glider set down in the middle with no string
    const s = m.st; if (!s.air) { s.scratches++; M.ev("scratch", "没开气源就推滑块：导轨表面划伤（记一次）"); return; }
    s.run = { kind: "drift", t: 0, a: G * s.tilt * K.AIR.TILT, tend: 4, ev: [] }; s.drifted = true;
  },
  xAt(m) {                                     // glider positions now (m)
    const s = m.st, R = s.run, A = K.AIR; if (!R) return [A.X0, A.X2];
    const t = R.t;
    if (R.kind === "pull") return [Math.min(A.END, A.X0 + R.a * t * t / 2), null];
    if (R.kind === "drift") return [0.60 + R.a * t * t / 2, null];
    if (R.kind === "sensor") return [t < R.tc ? 0.10 + R.v0 * t : t < R.tc + A.TAU ? A.END : A.END + R.v1 * (t - R.tc - A.TAU), null];
    if (t < R.tc) return [0.10 + R.v0 * t, A.X2];
    return [A.X2 - 0.12 + R.v1 * (t - R.tc), A.X2 + R.v2 * (t - R.tc)];
  },
  step(M, m, dt) {
    const R = m.st.run; if (!R || R.done) return;
    R.t += dt; if (R.t >= R.tend) { R.t = R.tend; R.done = true; m.st.last = R; }
  },
  finish(M, m) { const R = m.st.run; if (R) { R.t = R.tend; R.done = true; m.st.last = R; } },
  shown(m) { const R = m.st.run; return R ? R.ev.filter((x) => R.t >= x.t + x.dt) : []; },
  force(R, t) { const A = K.AIR; if (!R || R.kind !== "sensor") return 0; const u = (t - R.tc) / A.TAU; return u < 0 || u > 1 ? 0 : R.J * Math.PI / (2 * A.TAU) * Math.sin(Math.PI * u); },
  draw(D, g, m, x, y, w) {
    const { sv, txt, line, ctl, act, M } = D, s = m.st, A = K.AIR, P = 700, tx = x + 40, ty = y + 110, X = (xx) => tx + xx / 1.2 * P;
    // the track with its scale (cm), the levelling screw under the start end, the gates, the pulley
    g.appendChild(sv("rect", { x: tx, y: ty, width: P, height: 16, fill: s.air ? "#cfd8dc" : "#b0bec5", stroke: "#455a64" }));
    for (let c = 0; c <= 120; c += 1) line(g, X(c / 100), ty + 16, X(c / 100), ty + 16 + (c % 10 ? (c % 5 ? 3 : 5) : 8), "#263238", 0.6);
    for (let c = 0; c <= 120; c += 10) txt(g, X(c / 100), ty + 34, String(c), 7.5, "#263238", "middle");
    if (s.air) for (let k = 0; k < 40; k++) g.appendChild(sv("circle", { cx: tx + 8 + k * 17.3, cy: ty + 4, r: 0.9, fill: "#eceff1" }));
    txt(g, tx - 30, ty + 56, `底脚螺钉 ${s.tilt > 0 ? "偏高" : s.tilt < 0 ? "偏低" : ""}`, 8, "#333");
    g.appendChild(sv("path", { d: `M${tx + 4} ${ty + 16} v${14 + s.tilt * 2} h10 v${-(14 + s.tilt * 2)}`, fill: "#888" }));
    for (const [gx, nm] of [[A.XA, "光电门 A"], [A.XB, "光电门 B"]]) { g.appendChild(sv("path", { d: `M${X(gx) - 6} ${ty - 44} h12 v40 h-4 v-30 h-4 v30 h-4 z`, fill: "#37474f" })); txt(g, X(gx), ty - 50, nm, 8, "#222", "middle"); }
    const [x1, x2] = air.xAt(m), pulled = s.mode === "force" || s.mode === "mass";
    if (pulled) { g.appendChild(sv("circle", { cx: tx + P + 10, cy: ty - 4, r: 9, fill: "#90a4ae", stroke: "#37474f" })); line(g, X(x1) + 4, ty - 8, tx + P + 10, ty - 13, "#5d4037", 0.8); }
    const glider = (xx, lab, plates) => {
      if (xx == null) return; const L = 0.12 / 1.2 * P, gx = X(xx) - L;
      g.appendChild(sv("path", { d: `M${gx} ${ty} l6 -16 h${L - 12} l6 16 z`, fill: "#1565c0", stroke: "#0d47a1" }));
      g.appendChild(sv("rect", { x: X(xx) - 10, y: ty - 30, width: 4, height: 14, fill: "#111" }));   // flag (its front edge is the position)
      for (let k = 0; k < plates; k++) g.appendChild(sv("rect", { x: gx + 10 + k * 14, y: ty - 22 - 3, width: 12, height: 5, fill: "#9e9e9e" }));
      txt(g, gx + L / 2, ty - 4, lab, 7.5, "#fff", "middle");
    };
    if (s.mode === "force" || s.mode === "mass") glider(x1, "滑块", s.mode === "mass" ? s.plates : 0);
    else { glider(x1, "1", s.p1); if (s.mode !== "sensor") glider(x2, "2", s.p2); }
    if (s.mode === "sensor") g.appendChild(sv("rect", { x: X(A.END) + 2, y: ty - 26, width: 16, height: 24, fill: "#6a1b9a" }));
    if (pulled) {                              // the hanging mass below the pulley
      const hang = s.mode === "force" ? s.n : 1, hy = ty + 14 + (s.run ? Math.min(60, (x1 - A.X0) * 60) : 0);
      line(g, tx + P + 19, ty - 4, tx + P + 19, hy, "#5d4037", 0.8);
      for (let k = 0; k <= hang; k++) g.appendChild(sv("rect", { x: tx + P + 13, y: hy + k * 5, width: 12, height: 4, fill: k ? "#c9a227" : "#555" }));
    }
    // the millisecond timer: the last readings, in the order the gates were blocked
    const mx = x + 10, my = y + 180, ev = air.shown(m);
    g.appendChild(sv("rect", { x: mx, y: my, width: 300, height: 86, rx: 5, fill: "#263238" }));
    txt(g, mx + 8, my + 14, "数字毫秒计（挡光时间，0.01 ms）", 8.5, "#b0bec5");
    ev.slice(0, 3).forEach((e, i) => txt(g, mx + 10, my + 36 + i * 18, `${i + 1}  ${e.g} 门  ${(e.dt * 1000).toFixed(2)} ms`, 13, "#7CFC6E", "start", 600));
    if (!ev.length) txt(g, mx + 10, my + 40, s.run && !s.run.done ? "计时中……" : "——", 12, "#7CFC6E");
    // the force sensor's screen (sensor mode)
    if (s.mode === "sensor") {
      const fx = x + 320, fy = y + 180, R = s.run && s.run.kind === "sensor" ? s.run : null;
      g.appendChild(sv("rect", { x: fx, y: fy, width: 250, height: 86, rx: 5, fill: "#fff", stroke: "#888" }));
      txt(g, fx + 6, fy + 12, "力传感器 · 数据采集（F–t）", 8.5, "#333");
      if (R && R.t > R.tc) {
        let d = ""; for (let k = 0; k <= 60; k++) { const tt = R.tc - 0.01 + k * (A.TAU + 0.02) / 60, F = air.force(R, tt); d += (k ? "L" : "M") + (fx + 10 + k * 3.6).toFixed(1) + " " + (fy + 78 - F / (R.J * Math.PI / (2 * A.TAU)) * 56).toFixed(1); }
        g.appendChild(sv("path", { d, fill: "none", stroke: "#6a1b9a", "stroke-width": 1.5 }));
        if (R.t > R.tc + A.TAU) txt(g, fx + 244, fy + 80, `冲量 ∫F dt = ${R.J.toFixed(4)} N·s`, 10, "#6a1b9a", "end", 600);
      }
    }
    const { m1, m2 } = air.masses(s);
    txt(g, x + 590, y + 196, s.mode === "force" || s.mode === "mass" ? `滑块 ${(s.M1 * 1000).toFixed(1)} g（示例值，已称）；挡光片 ${(A.D * 1000).toFixed(2)} mm；小砝码每个 5 g，挂钩 5 g` : `滑块 1：${(m1 * 1000).toFixed(1)} g　滑块 2：${(m2 * 1000).toFixed(1)} g（示例值，已称）`, 8.5, "#333");
    txt(g, x + 590, y + 212, pulled ? `拉力：挂钩上 ${s.mode === "force" ? s.n : 1} 个小砝码（其余放在滑块上）；滑块加重片 ${s.plates} 块（每块 50 g）` : `挡光片 ${(A.D * 1000).toFixed(2)} mm；加重片每块 50 g`, 8.5, "#333");
    txt(g, x + 590, y + 228, `光电门 A 在 ${A.XA * 100} cm、B 在 ${A.XB * 100} cm；` + (pulled ? `滑块从 ${A.X0 * 100} cm 处由静止释放` : s.mode === "sensor" ? "力传感器在导轨末端" : "滑块 2 静止在两门之间"), 8.5, "#333");
    // controls
    const by = y + 280;
    ctl(g, x + 10, by, s.air ? "关气源" : "开气源", s.air, () => { s.air = !s.air; act("air", s.air); });
    ctl(g, x + 72, by, "底脚 ◀", false, () => { s.tilt--; act("tilt", s.tilt); }); ctl(g, x + 130, by, "底脚 ▶", false, () => { s.tilt++; act("tilt", s.tilt); });
    ctl(g, x + 188, by, "放中间看漂不漂", false, () => { air.drift(M, m); act("drift"); });
    [["force", "变力"], ["mass", "变质量"], ["spring", "弹簧片碰撞"], ["velcro", "尼龙搭扣碰撞"], ["sensor", "撞力传感器"]].forEach(([k, t], i) =>
      ctl(g, x + 320 + i * 86, by, t, s.mode === k, () => { s.mode = k; s.run = null; act("airmode", k); }));
    const b2 = by + 20;
    if (pulled) {
      if (s.mode === "force") { ctl(g, x + 10, b2, "小砝码 滑块→挂钩", false, () => { s.n = Math.min(K.AIR.NP, s.n + 1); s.run = null; act("n", s.n); }); ctl(g, x + 150, b2, "挂钩→滑块", false, () => { s.n = Math.max(1, s.n - 1); s.run = null; act("n", s.n); }); }
      else { ctl(g, x + 10, b2, "加一块加重片", false, () => { s.plates = Math.min(4, s.plates + 1); s.run = null; act("plates", s.plates); }); ctl(g, x + 116, b2, "取一块", false, () => { s.plates = Math.max(0, s.plates - 1); s.run = null; act("plates", s.plates); }); }
      ctl(g, x + 320, b2, "释放滑块", false, () => { air.launch(M, m); act("release"); });
    } else {
      ctl(g, x + 10, b2, "滑块1 加重片 +", false, () => { s.p1 = (s.p1 + 1) % 3; s.run = null; act("p1", s.p1); });
      if (s.mode !== "sensor") ctl(g, x + 120, b2, "滑块2 加重片 +", false, () => { s.p2 = (s.p2 + 1) % 3; s.run = null; act("p2", s.p2); });
      ctl(g, x + 230, b2, s.push ? "重推" : "轻推", false, () => { s.push = 1 - s.push; act("push", s.push); });
      ctl(g, x + 320, b2, "推滑块 1", false, () => { air.launch(M, m); act("push!"); });
    }
  },
  snap(M, m, inst, auto) {
    const s = m.st, ev = air.shown(m), R = s.run;
    ["t1", "t2", "t3"].forEach((k, i) => { if (ev[i]) inst["mc." + k] = { v: ev[i].dt, tol: 0.006e-3, how: "毫秒计读到 0.01 ms" }; });
    if (R && R.kind === "sensor" && R.t > R.tc + K.AIR.TAU) inst["mc.J"] = { v: R.J, tol: 6e-5, how: "软件算出的冲量" };
    const ms = air.masses(s);
    auto["mc.aw"] = s.mode === "force" ? `挂钩 ${s.n} 个` : s.mode === "mass" ? `加重 ${s.plates} 块` : s.mode === "sensor" ? `m₁ ${(ms.m1 * 1000).toFixed(1)} g` : `m₁ ${(ms.m1 * 1000).toFixed(1)} g，m₂ ${(ms.m2 * 1000).toFixed(1)} g`;
  },
};

// ================================================================= J1-3 三线摆、扭摆（光电计时器、秒表）
// The period comes from the apparatus; the photogate timer counts N periods, the stopwatch adds the student's reaction
// at each press. A large swing lengthens the period: T = T₀(1 + θ₀²/16).
const amp = (s) => (s.big ? 12 : 3) * Math.PI / 180;
function counter(D, g, s, T, x, y, M) {
  const { sv, txt, ctl, act } = D, c = s.cnt, now = M.t;
  g.appendChild(sv("rect", { x, y, width: 210, height: 64, rx: 5, fill: "#263238" }));
  txt(g, x + 8, y + 13, "光电计时器（周期数 / 时间）", 8.5, "#b0bec5");
  const n = c.state === "count" ? Math.min(c.N, Math.floor((now - c.t0) / T)) : c.state === "done" ? c.N : 0;
  const t = c.state === "count" ? Math.min(now - c.t0, c.N * T) : c.state === "done" ? c.total : 0;
  txt(g, x + 10, y + 40, `n = ${String(n).padStart(2, " ")}　t = ${t.toFixed(3)} s`, 14, "#7CFC6E", "start", 600);
  txt(g, x + 10, y + 57, `预置 ${c.N} 个周期`, 8.5, "#b0bec5");
  ctl(g, x + 220, y + 4, "预置 ±", false, () => { c.N = c.N === 10 ? 20 : c.N === 20 ? 50 : 10; c.state = "idle"; act("N", c.N); });
  ctl(g, x + 220, y + 24, "开始计时", c.state === "count", () => { c.state = "count"; c.t0 = now; c.T = T; c.key = s.key(); act("count"); });
}
function tickCounter(s, now) { const c = s.cnt; if (c.state === "count" && now - c.t0 >= c.N * c.T) { c.state = "done"; c.total = c.N * c.T; } }
function finishCounter(M, m) { const c = m.st.cnt; if (c.state === "count") { M.t = c.t0 + c.N * c.T + 0.01; tickCounter(m.st, M.t); } }
const tri = {
  label: "三线摆（转动惯量测试仪 · 秒表）", w: 560, h: 330,
  init(M) {
    const r = rng(M, 0x2183), T = K.TRI, j = (v, f) => r2(v * (1 + (r() - 0.5) * f), 0.0001);
    const st = { obj: "disc", xi: 0, big: false, swinging: false, phase0: 0, cnt: { N: 10, state: "idle", t0: 0, T: 1, total: 0 }, sw: { run: false, t0: 0, shown: 0 }, sawBig: false,
      m0: j(T.M0, 0.02), R: j(T.R, 0.01), r: j(T.r, 0.01), H: j(T.H, 0.01), m1: j(T.M1, 0.02), mc: j(T.MC, 0.02), rnd: r };
    st.key = () => `${st.obj}/${st.xi}/${st.big}`;
    return st;
  },
  inertia(s) { const T = K.TRI, I0 = 0.5 * s.m0 * T.RD ** 2;
    if (s.obj === "disc") return { I: I0, m: s.m0 };
    if (s.obj === "ring") return { I: I0 + 0.5 * s.m1 * (T.A1 ** 2 + T.B1 ** 2), m: s.m0 + s.m1 };
    const x = T.XS[s.xi]; return { I: I0 + 2 * (0.5 * s.mc * T.RC ** 2 + s.mc * x * x), m: s.m0 + 2 * s.mc }; },
  period(s) { const { I, m } = tri.inertia(s), th = amp(s); return 2 * Math.PI * Math.sqrt(I * s.H / (m * G * s.R * s.r)) * (1 + th * th / 16); },
  step(M, m) { tickCounter(m.st, M.t); },
  press(M, m) { const s = m.st, e = (s.rnd() - 0.5) * 2 * K.TRI.SW; if (!s.sw.run) { s.sw.run = true; s.sw.t0 = M.t + e; } else { s.sw.run = false; s.sw.shown = r2(Math.max(0, M.t + e - s.sw.t0), 0.01); } },
  draw(D, g, m, x, y) {
    const { sv, txt, line, ctl, act, M } = D, s = m.st, T = K.TRI, P = 1100, cx = x + 140, cy = y + 140, Tp = tri.period(s);
    const th = s.swinging ? amp(s) * Math.sin(2 * Math.PI * (M.t - s.phase0) / Tp) : 0;
    // top view: the upper disc's three suspension points (fixed), the lower disc turning by θ
    g.appendChild(sv("circle", { cx, cy, r: T.RD * P, fill: "#cfd8dc", stroke: "#455a64", "stroke-width": 1.5 }));
    for (let k = 0; k < 3; k++) { const a = k * 2 * Math.PI / 3 - Math.PI / 2; g.appendChild(sv("circle", { cx: cx + s.r * P * Math.cos(a), cy: cy + s.r * P * Math.sin(a), r: 2.5, fill: "#333" })); }
    for (let k = 0; k < 3; k++) { const a = k * 2 * Math.PI / 3 - Math.PI / 2 + th, a0 = k * 2 * Math.PI / 3 - Math.PI / 2; line(g, cx + s.r * P * Math.cos(a0), cy + s.r * P * Math.sin(a0), cx + s.R * P * Math.cos(a), cy + s.R * P * Math.sin(a), "#795548", 0.8); }
    line(g, cx, cy, cx + T.RD * P * Math.sin(th), cy - T.RD * P * Math.cos(th), "#c62828", 2);
    if (s.obj === "ring") { g.appendChild(sv("circle", { cx, cy, r: (T.A1 + T.B1) / 2 * P, fill: "none", stroke: "#b7950b", "stroke-width": (T.B1 - T.A1) * P, opacity: 0.85 })); }
    if (s.obj === "cyl") for (const sg of [-1, 1]) { const X = T.XS[s.xi] * sg; g.appendChild(sv("circle", { cx: cx + X * P * Math.cos(th), cy: cy + X * P * Math.sin(th), r: T.RC * P, fill: "#8d6e63", stroke: "#4e342e" })); }
    line(g, cx, cy - T.RD * P - 12, cx, cy - T.RD * P - 2, "#1565c0", 2); txt(g, cx + 4, cy - T.RD * P - 8, "光电门挡杆", 7.5, "#1565c0");
    txt(g, x + 10, y + 252, `下盘 ${(s.m0 * 1000).toFixed(1)} g，半径 80.0 mm；悬点半径 R = ${(s.R * 1000).toFixed(1)} mm、r = ${(s.r * 1000).toFixed(1)} mm；两盘间距 H = ${(s.H * 1000).toFixed(1)} mm`, 8, "#333");
    txt(g, x + 10, y + 266, `圆环 ${(s.m1 * 1000).toFixed(1)} g（内外半径 50.0 / 75.0 mm）；小圆柱两个各 ${(s.mc * 1000).toFixed(1)} g，半径 10.0 mm（示例值）`, 8, "#333");
    txt(g, x + 10, y + 280, `摆角 ${s.big ? "约 12°" : "约 3°"}${s.obj === "cyl" ? `；小圆柱离轴 d = ${T.XS[s.xi] * 100} cm` : ""}`, 8.5, s.big ? "#c62828" : "#333");
    counter(D, g, s, Tp, x + 270, y + 30, M);
    // stopwatch
    g.appendChild(sv("rect", { x: x + 270, y: y + 110, width: 130, height: 46, rx: 18, fill: "#eceff1", stroke: "#555" }));
    const swv = s.sw.run ? M.t - s.sw.t0 : s.sw.shown; txt(g, x + 335, y + 141, `${Math.max(0, swv).toFixed(2)} s`, 15, "#111", "middle", 600); txt(g, x + 278, y + 122, "秒表", 8, "#555");
    ctl(g, x + 410, y + 122, s.sw.run ? "停" : "按", s.sw.run, () => { tri.press(M, m); act("sw"); });
    const by = y + 296;
    [["disc", "只放下盘"], ["ring", "放圆环"], ["cyl", "放两个小圆柱"]].forEach(([k, t], i) => ctl(g, x + 10 + i * 76, by, t, s.obj === k, () => { s.obj = k; s.swinging = false; s.cnt.state = "idle"; act("obj", k); }));
    ctl(g, x + 250, by, "小圆柱外移", false, () => { s.xi = (s.xi + 1) % T.XS.length; s.swinging = false; s.cnt.state = "idle"; act("xi", s.xi); });
    ctl(g, x + 10, by + 18, "轻转上盘起摆（约 3°）", s.swinging && !s.big, () => { s.big = false; s.swinging = true; s.phase0 = M.t; s.cnt.state = "idle"; act("swing", 3); });
    ctl(g, x + 180, by + 18, "用力转（约 12°）", s.swinging && s.big, () => { s.big = true; s.sawBig = true; s.swinging = true; s.phase0 = M.t; s.cnt.state = "idle"; act("swing", 12); });
  },
  snap(M, m, inst, auto) {
    const s = m.st, c = s.cnt;
    if (c.state === "done") inst["mc.tn"] = { v: c.total, tol: 6e-4, how: "计时器读到 0.001 s" };
    if (!s.sw.run && s.sw.shown) inst["mc.sw"] = { v: s.sw.shown, tol: 0.006, how: "秒表读到 0.01 s" };
    auto["mc.tw"] = `${{ disc: "下盘", ring: "下盘 + 圆环", cyl: `小圆柱 d = ${K.TRI.XS[s.xi] * 100} cm` }[s.obj]} · ${c.N} 个周期`;
  },
};
const tor = {
  label: "扭摆（光电计时器）", w: 420, h: 330,
  init(M) {
    const r = rng(M, 0x2184), T = K.TOR, j = (v, f) => r2(v * (1 + (r() - 0.5) * f), v < 1e-3 ? 1e-7 : 1e-4);
    const st = { obj: "tray", xi: 0, big: false, swinging: false, phase0: 0, cnt: { N: 10, state: "idle", t0: 0, T: 1, total: 0 }, sawBig: false,
      k: j(T.K, 0.04), i0: j(T.I0, 0.1), msp: j(T.MSP, 0.02), mcy: j(T.MCY, 0.02), msl: j(T.MSL, 0.02) };
    st.key = () => `${st.obj}/${st.xi}/${st.big}`;
    return st;
  },
  inertia(s) { const T = K.TOR;
    if (s.obj === "tray") return s.i0;
    if (s.obj === "cyl") return s.i0 + s.mcy * T.DCY ** 2 / 8;
    if (s.obj === "sphere") return T.ISUP + 0.4 * s.msp * (T.DSP / 2) ** 2;
    const x = T.XS[s.xi]; return T.MROD * T.LROD ** 2 / 12 + 2 * (T.ISL + s.msl * x * x) + T.ISUP; },
  period(s) { const th = amp(s); return 2 * Math.PI * Math.sqrt(tor.inertia(s) / s.k) * (1 + th * th / 16); },
  step(M, m) { tickCounter(m.st, M.t); },
  draw(D, g, m, x, y) {
    const { sv, txt, line, ctl, act, M } = D, s = m.st, T = K.TOR, cx = x + 310, cy = y + 175, Tp = tor.period(s);
    const th = s.swinging ? (s.big ? 1.2 : 0.6) * Math.sin(2 * Math.PI * (M.t - s.phase0) / Tp) : 0;
    let d = ""; for (let k = 0; k <= 80; k++) { const a = k / 80 * 5 * 2 * Math.PI + th * k / 80, rr = 4 + k / 80 * 22; d += (k ? "L" : "M") + (cx + rr * Math.cos(a)).toFixed(1) + " " + (cy + rr * Math.sin(a)).toFixed(1); }
    g.appendChild(sv("path", { d, fill: "none", stroke: "#607d8b", "stroke-width": 1.2 }));
    txt(g, cx, cy + 40, "涡卷弹簧", 7.5, "#555", "middle");
    const rot = (px, py) => [cx + px * Math.cos(th) - py * Math.sin(th), cy - 70 + px * Math.sin(th) + py * Math.cos(th)];
    if (s.obj === "tray" || s.obj === "cyl") { g.appendChild(sv("ellipse", { cx, cy: cy - 70, rx: 40, ry: 12, fill: "#cfd8dc", stroke: "#455a64" })); }
    if (s.obj === "cyl") g.appendChild(sv("rect", { x: cx - 50, y: cy - 110, width: 100, height: 36, fill: "#e0e0e0", stroke: "#555", rx: 4 }));
    if (s.obj === "sphere") g.appendChild(sv("circle", { cx, cy: cy - 85, r: 30, fill: "#bdbdbd", stroke: "#555" }));
    if (s.obj === "rod") { const [a1, b1] = rot(-70, 0), [a2, b2] = rot(70, 0); line(g, a1, b1, a2, b2, "#555", 4);
      for (const sg of [-1, 1]) { const [px, py] = rot(sg * T.XS[s.xi] * 270, 0); g.appendChild(sv("rect", { x: px - 6, y: py - 7, width: 12, height: 14, fill: "#8d6e63" })); } }
    const [mx, my] = rot(0, -30); line(g, cx, cy - 70, mx, my, "#c62828", 1.5);
    txt(g, x + 10, y + 252, `载物盘（示例值）；标准圆柱 ${(s.mcy * 1000).toFixed(1)} g、直径 100.0 mm；实心球 ${(s.msp * 1000).toFixed(1)} g、直径 110.0 mm`, 8, "#333");
    txt(g, x + 10, y + 266, `细杆 ${T.MROD * 1000} g、长 ${T.LROD * 1000} mm；两个滑块各 ${(s.msl * 1000).toFixed(1)} g${s.obj === "rod" ? `，离轴 x = ${T.XS[s.xi] * 100} cm` : ""}；摆角 ${s.big ? "约 70°" : "约 35°"}`, 8, "#333");
    counter(D, g, s, Tp, x + 10, y + 30, M);
    const by = y + 290;
    [["tray", "空载物盘"], ["cyl", "放标准圆柱"], ["sphere", "换实心球"], ["rod", "换细杆 + 滑块"]].forEach(([k, t], i) => ctl(g, x + 10 + i * 90, by, t, s.obj === k, () => { s.obj = k; s.swinging = false; s.cnt.state = "idle"; act("tobj", k); }));
    ctl(g, x + 10, by + 18, "滑块外移", false, () => { s.xi = (s.xi + 1) % T.XS.length; s.swinging = false; s.cnt.state = "idle"; act("txi", s.xi); });
    ctl(g, x + 100, by + 18, "转开约 35° 放手", s.swinging, () => { s.swinging = true; s.phase0 = M.t; s.cnt.state = "idle"; act("tswing"); });
  },
  snap(M, m, inst, auto) {
    const s = m.st, c = s.cnt;
    if (c.state === "done") inst["mc.kn"] = { v: c.total, tol: 6e-4, how: "计时器读到 0.001 s" };
    auto["mc.kw"] = { tray: "空载物盘", cyl: "标准圆柱", sphere: "实心球", rod: `细杆，滑块 x = ${K.TOR.XS[s.xi] * 100} cm` }[s.obj];
  },
};

// ================================================================= J1-4 杨氏模量（光杠杆 + 望远镜尺读；电阻应变片 + 电桥）
// n (mm on the scale seen in the telescope) = n₀ + (2D/b)·ΔL. Without the 2 kg preload the wire is not straight and the
// first kilograms pull out its slack as well. A knock on the optical lever moves its back foot: the reading jumps and
// that series is void. Unloading reads a little higher (friction in the clamp). The strain gauge sees only the elastic strain.
const yng = {
  label: "杨氏模量仪（光杠杆 · 望远镜尺读 · 应变片电桥）", w: 560, h: 330,
  init(M) {
    const r = rng(M, 0x2185), Y = K.YNG, j = (v, f, q) => r2(v * (1 + (r() - 0.5) * f), q);
    return { pre: false, i: 0, dir: "up", era: 0, off: 0, bumps: 0, peak: 0, E: j(Y.E, 0.06, 1e8), L: j(Y.L, 0.02, 1e-4), b: j(Y.B, 0.04, 1e-5), D: j(Y.D, 0.02, 1e-4),
      n0: r2(20 + 6 * r(), 0.01), sgz: Math.round((r() < 0.5 ? -1 : 1) * (Y.SGZ * (0.6 + 0.8 * r()))), zeroed: false, nopreRows: 0, view: 0, rnd: r };
  },
  dL(M, s, i) {                                 // elongation (m) at i kg above the preload (or above nothing)
    const d = mean3(M.sample.yw) / 1000, A = Math.PI * d * d / 4, el = i * G * s.L / (s.E * A);
    return el + (s.pre ? 0 : K.YNG.SLACK * (1 - Math.exp(-i / 1.3)));
  },
  n(M, m) { const s = m.st; return r2(s.n0 + s.off + 2 * s.D / s.b * yng.dL(M, s, s.i) * 1000 + (s.dir === "down" && s.i > 0 ? K.YNG.HYST : 0), 0.001); },
  eps(M, m) { const s = m.st, d = mean3(M.sample.yw) / 1000, A = Math.PI * d * d / 4; return Math.round(s.i * G / (s.E * A) * 1e6 + (s.zeroed ? 0 : s.sgz)); },
  add(M, m, knock) {
    const s = m.st; if (s.i >= K.YNG.NMAX) return;
    if (s.i === 0) s.peak = 0;
    s.i++; s.dir = "up"; s.peak = Math.max(s.peak, s.i);
    if (knock) { s.bumps++; s.era++; s.off = r2(s.off + (s.rnd() < 0.5 ? -1 : 1) * (1 + 2 * s.rnd()), 0.01); M.ev("warn", "加砝码时手碰到光杠杆：后脚移了，望远镜里的读数跳了一下，这一组读数作废，卸到零载荷重读"); }
  },
  remove(M, m) { const s = m.st; if (s.i > 0) { s.i--; s.dir = "down"; } },
  draw(D, g, m, x, y) {
    const { sv, txt, line, ctl, act, M } = D, s = m.st, n = yng.n(M, m);
    // the wire, the weight hanger, the optical lever and the mirror (left); the telescope view of the scale (right)
    const wx = x + 60; line(g, wx, y + 30, wx, y + 200, "#555", 1.5); g.appendChild(sv("rect", { x: wx - 20, y: y + 24, width: 40, height: 8, fill: "#607d8b" }));
    g.appendChild(sv("rect", { x: wx - 14, y: y + 140, width: 28, height: 10, fill: "#90a4ae" })); txt(g, wx + 20, y + 148, "平台", 7.5, "#555");
    g.appendChild(sv("path", { d: `M${wx} ${y + 140} l40 -6 l0 -26 l4 0 l0 26`, fill: "none", stroke: "#37474f", "stroke-width": 1.5 })); txt(g, wx + 46, y + 112, "光杠杆 + 镜", 7.5, "#555");
    const W = (s.pre ? K.YNG.PRE : 0) + s.i; for (let k = 0; k < W; k++) g.appendChild(sv("rect", { x: wx - 12, y: y + 210 + k * 7, width: 24, height: 6, fill: k < (s.pre ? K.YNG.PRE : 0) ? "#757575" : "#c9a227", stroke: "#555" }));
    txt(g, wx - 40, y + 208, `砝码 ${s.i} kg${s.pre ? "（另有预载 2 kg）" : ""}`, 8, "#333");
    const tx = x + 180, ty = y + 40, R = 70, cx = tx + R, cy = ty + R, P = 9;        // telescope: 9 px/mm around n
    const cp = sv("clipPath", { id: "tel" + m.id }); cp.appendChild(sv("circle", { cx, cy, r: R })); g.appendChild(cp);
    const gg = sv("g", { "clip-path": `url(#tel${m.id})` }); g.appendChild(gg);
    gg.appendChild(sv("circle", { cx, cy, r: R, fill: "#f7f5ea" }));
    for (let k = Math.floor(n) - 9; k <= Math.floor(n) + 9; k++) { const Y = cy + (k - n) * P; line(gg, cx - 30, Y, cx - 30 + (k % 10 ? (k % 5 ? 10 : 16) : 24), Y, "#111", 1); if (k % 10 === 0) txt(gg, cx + 2, Y + 4, String(k / 10), 10, "#111"); }
    line(gg, cx - R, cy, cx + R, cy, "#c62828", 1); line(gg, cx + 40, cy - R, cx + 40, cy + R, "#c62828", 0.5);
    g.appendChild(sv("circle", { cx, cy, r: R, fill: "none", stroke: "#333", "stroke-width": 3 }));
    txt(g, cx, cy + R + 14, "望远镜里的标尺（数字是 cm，刻线 1 mm）", 8, "#333", "middle");
    // strain gauge bridge
    const bx = x + 350, by = y + 40;
    g.appendChild(sv("rect", { x: bx, y: by, width: 190, height: 60, rx: 5, fill: "#263238" }));
    txt(g, bx + 8, by + 13, "静态应变仪（应变片在钢丝上）", 8.5, "#b0bec5");
    txt(g, bx + 180, by + 44, `${yng.eps(M, m)} µε`, 16, "#7CFC6E", "end", 600);
    ctl(g, bx, by + 66, "电桥调零", s.zeroed, () => { if (s.i === 0) s.zeroed = true; else M.ev("warn", "电桥要在零载荷（只有预载）时调零"); act("sgzero"); });
    txt(g, bx, by + 104, `钢丝长 L、镜尺距 D、光杠杆臂长 b 在右下的尺上量`, 8, "#555");
    const b2 = y + 280;
    ctl(g, x + 10, b2, s.pre ? "卸预载" : "加预载 2 kg（拉直钢丝）", s.pre, () => { if (s.i === 0) { s.pre = !s.pre; s.era++; act("pre", s.pre); } else M.ev("warn", "先把砝码卸到零再加、卸预载"); });
    ctl(g, x + 180, b2, "轻轻加 1 kg", false, () => { yng.add(M, m, false); act("y+", s.i); });
    ctl(g, x + 270, b2, "减 1 kg", false, () => { yng.remove(M, m); act("y-", s.i); });
    ctl(g, x + 180, b2 + 20, "加 1 kg（手碰到光杠杆）", false, () => { yng.add(M, m, true); act("y+!", s.i); });
  },
  snap(M, m, inst, auto) {
    const s = m.st; inst["mc.n"] = { v: yng.n(M, m), tol: 0.06, how: "标尺估读到 0.1 mm" }; inst["mc.eps"] = { v: yng.eps(M, m), tol: 0.6, how: "应变仪显示" };
    auto["mc.yw"] = `${s.i} kg${s.pre ? "" : "（无预载）"}`;
  },
};
// the rule and tape: the wire length L, the mirror-to-scale distance D, the optical lever's arm b (its footprints on paper)
const ruler = {
  label: "钢卷尺 · 钢直尺", w: 420, h: 160,
  init() { return { what: "L" }; },
  val(m, M) { const y = M.mod ? M.ofType("youngs")[0] : null, s = y ? y.st : null; if (!s) return null; return { L: s.L * 1000, D: s.D * 1000, b: s.b * 1000 }[m.st.what]; },
  draw(D, g, m, x, y, w) {
    const { sv, txt, line, ctl, act, M } = D, s = m.st, v = ruler.val(m, M), fine = s.what === "b", P = fine ? 20 : 8;
    const left = v - (w - 40) / 2 / P, sx = (mm) => x + 20 + (mm - left) * P;
    g.appendChild(sv("rect", { x: x + 20, y: y + 40, width: w - 40, height: 30, fill: fine ? "#e0e0e0" : "#fdd835", stroke: "#555" }));
    for (let k = Math.ceil(left); k <= left + (w - 40) / P; k++) { const X = sx(k); line(g, X, y + 40, X, y + 40 + (k % 10 ? (k % 5 ? 7 : 11) : 16), "#111", 0.8); if (k % 10 === 0) txt(g, X, y + 66, String(fine ? k : k / 10), 8.5, "#111", "middle"); }
    line(g, sx(v), y + 28, sx(v), y + 78, "#c62828", 1.5);
    txt(g, sx(v), y + 24, { L: "钢丝下夹头", D: "标尺面", b: "光杠杆前足连线" }[s.what], 8, "#c62828", "middle");
    txt(g, x + 20, y + 94, { L: "钢卷尺：从上夹头量到下夹头（数字是 cm，估读到 0.5 mm）", D: "钢卷尺：从镜面量到标尺（数字是 cm，估读到 0.5 mm）", b: "钢直尺量足印（数字是 mm，估读到 0.1 mm）：后足到两前足连线的距离" }[s.what], 8, "#333");
    [["L", "量钢丝长 L"], ["D", "量镜尺距 D"], ["b", "量臂长 b"]].forEach(([k, t], i) => ctl(g, x + 10 + i * 86, y + 120, t, s.what === k, () => { s.what = k; act("ruler", k); }));
  },
  snap(M, m, inst, auto) { const v = ruler.val(m, M); if (v != null) inst["mc.len"] = { v, tol: m.st.what === "b" ? 0.06 : 0.6, how: m.st.what === "b" ? "钢直尺估读到 0.1 mm" : "卷尺估读到 0.5 mm" }; auto["mc.lw"] = { L: "钢丝长 L", D: "镜尺距 D", b: "臂长 b" }[m.st.what]; },
};
// ================================================================= J1-5 弦音计（驻波）；信号源扫频 + 拾振线圈 + 示波器
// v = √(T/μ); resonance when L = nλ/2 (λ = v/f). The amplitude near a resonance is a Lorentzian of quality factor Q in
// the bridge position (or the frequency). Tension above the wire's rating breaks it.
const son = {
  label: "弦音计（驱动线圈 · 拾振线圈 · 信号源 · 示波器）", w: 980, h: 300,
  init(M) { const r = rng(M, 0x2186); return { mu: r2(K.SON.MU * (1 + (r() - 0.5) * 0.06), 1e-6), M: 0.5, L: 0.300, gen: false, f: K.SON.F, broken: false, breaks: 0, sawGen: false }; },
  v(s) { return Math.sqrt(s.M * G / s.mu); },
  amp(s) {                                     // relative amplitude (0–1) and the nearest number of loops
    if (s.broken) return { a: 0, n: 0 };
    const half = son.v(s) / (2 * s.f), n = Math.max(1, Math.round(s.L / half)), d = (s.L - n * half) / (n * half);
    return { a: 1 / Math.sqrt(1 + (2 * K.SON.Q * d) ** 2), n };
  },
  setM(M, m, v) { const s = m.st; s.M = r2(Math.max(0.5, v), 0.5); if (s.M * G > K.SON.FMAX) { s.broken = true; s.breaks++; M.ev("broken", `张力 ${(s.M * G).toFixed(0)} N 超过钢丝承受的 ${K.SON.FMAX} N：弦断了（记一次），要换弦`); } },
  draw(D, g, m, x, y) {
    const { sv, txt, line, ctl, act, M } = D, s = m.st, { a, n } = son.amp(s), P = 700, x0 = x + 40, yy = y + 90, X = (l) => x0 + l / K.SON.LMAX * P;
    g.appendChild(sv("rect", { x: x0 - 10, y: yy + 20, width: P + 60, height: 14, fill: "#8d6e63" }));
    for (let c = 0; c <= 120; c++) line(g, X(c / 100), yy + 34, X(c / 100), yy + 34 + (c % 10 ? (c % 5 ? 4 : 6) : 9), "#222", 0.6);
    for (let c = 0; c <= 120; c += 10) txt(g, X(c / 100), yy + 53, String(c), 7.5, "#222", "middle");
    g.appendChild(sv("path", { d: `M${x0 - 4} ${yy + 20} l4 -12 l4 12 z`, fill: "#555" }));
    g.appendChild(sv("path", { d: `M${X(s.L) - 5} ${yy + 20} l5 -12 l5 12 z`, fill: "#1565c0" })); txt(g, X(s.L), yy - 14, "劈尖（可移动）", 7.5, "#1565c0", "middle");
    if (!s.broken) {
      let d = ""; const A = 16 * a * Math.sin(2 * Math.PI * 7 * M.t);
      for (let k = 0; k <= 160; k++) { const l = k / 160 * s.L, yv = n ? A * Math.sin(n * Math.PI * l / s.L) : 0; d += (k ? "L" : "M") + X(l).toFixed(1) + " " + (yy + 8 + yv).toFixed(1); }
      g.appendChild(sv("path", { d, fill: "none", stroke: "#37474f", "stroke-width": 1.2 }));
      line(g, X(s.L), yy + 8, x0 + P + 30, yy + 8, "#37474f", 1.2);
    } else { line(g, x0, yy + 8, x0 + 60, yy + 40, "#37474f", 1.2); line(g, x0 + P + 30, yy + 8, x0 + P, yy + 50, "#37474f", 1.2); txt(g, x0 + P / 2, yy - 4, "弦断了", 12, "#c62828", "middle", 600); }
    g.appendChild(sv("circle", { cx: x0 + P + 40, cy: yy + 8, r: 8, fill: "#90a4ae" }));
    line(g, x0 + P + 48, yy + 8, x0 + P + 48, yy + 40, "#555", 1); for (let k = 0; k < s.M / 0.5; k++) g.appendChild(sv("rect", { x: x0 + P + 40, y: yy + 40 + k * 5, width: 16, height: 4, fill: "#c9a227" }));
    g.appendChild(sv("rect", { x: X(0.05) - 6, y: yy + 22, width: 12, height: 8, fill: "#6a1b9a" })); txt(g, X(0.05), yy + 66, "驱动线圈", 7, "#6a1b9a", "middle");
    txt(g, x + 10, y + 30, `钢丝弦，最大允许张力 ${K.SON.FMAX} N；砝码 ${s.M.toFixed(1)} kg（张力 T = Mg）；驱动频率 ${s.gen ? "由信号源设定" : `${K.SON.F.toFixed(1)} Hz（固定）`}`, 9, "#333");
    // the generator and the scope (pick-up coil)
    const gx = x + 10, gy = y + 160;
    g.appendChild(sv("rect", { x: gx, y: gy, width: 200, height: 56, rx: 5, fill: "#263238" }));
    txt(g, gx + 8, gy + 14, s.gen ? "信号源（扫频）" : "信号源（未用，驱动固定 200 Hz）", 8.5, "#b0bec5");
    txt(g, gx + 190, gy + 42, `${s.f.toFixed(1)} Hz`, 16, s.gen ? "#7CFC6E" : "#555", "end", 600);
    const ox = x + 230, oy = y + 160;
    g.appendChild(sv("rect", { x: ox, y: oy, width: 220, height: 80, rx: 4, fill: "#102018" }));
    txt(g, ox + 6, oy + 12, "示波器 · 拾振线圈", 8, "#7fb89a");
    let d2 = ""; for (let k = 0; k <= 100; k++) { const tt = k / 100 * 0.02; d2 += (k ? "L" : "M") + (ox + 10 + k * 2).toFixed(1) + " " + (oy + 46 - 28 * a * Math.sin(2 * Math.PI * s.f * tt)).toFixed(1); }
    g.appendChild(sv("path", { d: d2, fill: "none", stroke: "#9cff6b", "stroke-width": 1 }));
    const by = y + 250;
    ctl(g, x + 10, by, "砝码 −0.5 kg", false, () => { son.setM(M, m, s.M - 0.5); act("sonM", s.M); }); ctl(g, x + 100, by, "砝码 +0.5 kg", false, () => { son.setM(M, m, s.M + 0.5); act("sonM", s.M); });
    if (s.broken) ctl(g, x + 190, by, "换一根弦", false, () => { s.broken = false; s.M = 0.5; act("restring"); });
    [["◀◀", -0.01], ["◀", -0.001], ["‹", -0.0002], ["›", 0.0002], ["▶", 0.001], ["▶▶", 0.01]].forEach(([t, d], i) => ctl(g, x + 470 + i * 34, by, t, false, () => { s.L = r2(Math.min(K.SON.LMAX, Math.max(0.1, s.L + d)), 0.0001); act("bridge", s.L); }, "son-" + i));
    txt(g, x + 470, by - 8, "移动劈尖", 8, "#333");
    ctl(g, x + 700, by, s.gen ? "改回固定驱动" : "改用信号源驱动", s.gen, () => { s.gen = !s.gen; s.sawGen = s.sawGen || s.gen; if (!s.gen) s.f = K.SON.F; act("gen", s.gen); });
    if (s.gen) [["−10", -10], ["−1", -1], ["−0.1", -0.1], ["+0.1", 0.1], ["+1", 1], ["+10", 10]].forEach(([t, d], i) => ctl(g, x + 470 + i * 40, by + 20, t + " Hz", false, () => { s.f = r2(Math.max(20, s.f + d), 0.1); act("f", s.f); }));
  },
  snap(M, m, inst, auto) {
    const s = m.st, { a, n } = son.amp(s);
    inst["mc.L"] = { v: s.L * 1000, tol: 0.6, how: "米尺估读到 0.5 mm" };
    if (s.gen) inst["mc.f"] = { v: s.f, tol: 0.06, how: "信号源显示" };
    auto["mc.sw"] = `${s.M.toFixed(1)} kg · ${a > 0.9 ? `${n} 个波腹` : "未共振"}`;
  },
};

// ================================================================= J1-9 凯特可逆摆（光电计时器 · 数显测高仪）
// A steel rod (scale from its top end, mm) with a heavy bob near the bottom and a movable mass between the two knife
// edges (edge 1 at 150.0 mm, edge 2 at 150.0 mm + L). T = 2π√(I_edge/(Mgh)). The lab's local g (示例值 9.794 m/s²) is
// what the student measures. A knife set askew makes each count come out different; a wide swing lengthens T.
const kat = {
  label: "凯特可逆摆（光电计时器 · 数显测高仪）", w: 560, h: 360,
  init(M) { const r = rng(M, 0x2189), KK = K.KAT;
    const st = { zm: KK.ZM0, edge: 1, big: false, askew: true, swinging: false, phase0: 0, bal: false, cnt: { N: 10, state: "idle", t0: 0, T: 1, total: 0 }, askewRuns: 0, sawBig: false,
      L: r2(KK.L + (r() - 0.5) * 0.0006, 1e-5), g: r2(KK.G + (r() - 0.5) * 0.004, 1e-4), rnd: r };
    st.key = () => `${st.edge}/${st.zm}/${st.big}/${st.askew}`;
    return st; },
  geo(s) {                                     // total mass, centre of mass (m from the top end) and I about the top end
    const KK = K.KAT, parts = [[KK.MR, KK.LR / 2, KK.LR * KK.LR / 12], [KK.MB, KK.ZB, 4e-4], [KK.MM, s.zm, 3e-4]];
    const Mt = parts.reduce((a, p) => a + p[0], 0), zc = parts.reduce((a, p) => a + p[0] * p[1], 0) / Mt;
    return { Mt, zc, Ic: parts.reduce((a, p) => a + p[0] * ((p[1] - zc) ** 2 + p[2]), 0) };
  },
  period(s, edge) {
    const { Mt, zc, Ic } = kat.geo(s), zp = (edge || s.edge) === 1 ? K.KAT.Z1 : K.KAT.Z1 + s.L, h = Math.abs(zc - zp), th = (s.big ? 10 : 2) * Math.PI / 180;
    return 2 * Math.PI * Math.sqrt((Ic + Mt * h * h) / (Mt * s.g * h)) * (1 + th * th / 16);
  },
  step(M, m) { const s = m.st, c = s.cnt, was = c.state; tickCounter(s, M.t); if (was === "count" && c.state === "done" && s.askew) { c.total = r2(c.total * (1 + (s.rnd() - 0.5) * 2 * K.KAT.JIT), 1e-3); s.askewRuns++; } },
  finish(M, m) { const s = m.st, c = s.cnt; if (c.state !== "count") return; M.t = c.t0 + c.N * c.T + 0.01; kat.step(M, m); },
  draw(D, g, m, x, y) {
    const { sv, txt, line, ctl, act, M } = D, s = m.st, KK = K.KAT, P = 205, Tp = kat.period(s);
    const th = s.swinging && !s.bal ? (s.big ? 10 : 2) * Math.PI / 180 * Math.sin(2 * Math.PI * (M.t - s.phase0) / Tp) : 0;
    const zp = s.edge === 1 ? KK.Z1 : KK.Z1 + s.L, px = x + 110, py = y + 62;
    const at = (z) => { const d = (s.edge === 1 ? z - zp : zp - z) * P; return [px + d * Math.sin(th), py + d * Math.cos(th)]; };
    if (s.bal) {                               // lying on a single knife edge to find the centre of mass
      const { zc } = kat.geo(s), bx = x + 40, by = y + 120;
      line(g, bx, by, bx + KK.LR * P * 1.5 / 2, by, "#555", 5);
      for (let c = 0; c <= 120; c += 5) line(g, bx + c / 100 * P * 0.75, by - 4, bx + c / 100 * P * 0.75, by - (c % 10 ? 7 : 10), "#111", 0.6);
      g.appendChild(sv("path", { d: `M${bx + zc * P * 0.75 - 6} ${by + 14} l6 -11 l6 11 z`, fill: "#1565c0" }));
      txt(g, bx + zc * P * 0.75, by + 28, "平衡刀口", 8, "#1565c0", "middle");
      // magnified scale at the balance edge
      const mx = x + 20, my = y + 180, mw = 300, Pz = 12, left = zc * 1000 - mw / 2 / Pz;
      g.appendChild(sv("rect", { x: mx, y: my, width: mw, height: 34, fill: "#e0e0e0", stroke: "#555" }));
      for (let k = Math.ceil(left); k <= left + mw / Pz; k++) { const X = mx + (k - left) * Pz; line(g, X, my, X, my + (k % 10 ? (k % 5 ? 7 : 11) : 16), "#111", 0.8); if (k % 10 === 0) txt(g, X, my + 30, String(k), 8.5, "#111", "middle"); }
      line(g, mx + mw / 2, my - 8, mx + mw / 2, my + 40, "#c62828", 1.5); txt(g, mx + 4, my - 4, "摆杆刻度（mm，从上端量起）· 红线是刀口位置", 8, "#333");
    } else {
      line(g, px - 30, py, px + 30, py, "#37474f", 3);
      const [ax, ay] = at(0), [bx2, by2] = at(KK.LR); line(g, ax, ay, bx2, by2, "#78909c", 5);
      for (const [z, w2, col] of [[KK.ZB, 16, "#5d4037"], [s.zm, 12, "#c9a227"]]) { const [cx, cy] = at(z); g.appendChild(sv("rect", { x: cx - w2, y: cy - 7, width: 2 * w2, height: 14, fill: col, stroke: "#333" })); }
      for (const z of [KK.Z1, KK.Z1 + s.L]) { const [cx, cy] = at(z); g.appendChild(sv("path", { d: `M${cx - 6} ${cy} l6 ${s.edge === 1 ? -8 : 8} l6 ${s.edge === 1 ? 8 : -8} z`, fill: "#333" })); }
      if (s.askew) txt(g, px + 36, py + 4, "刀口放歪了", 8, "#c62828");
      txt(g, px + 40, py + 20, s.edge === 1 ? "正挂（刀口 1）" : "倒挂（刀口 2）", 8.5, "#333");
    }
    counter(D, g, s, Tp, x + 270, y + 30, M);
    g.appendChild(sv("rect", { x: x + 270, y: y + 110, width: 210, height: 40, rx: 5, fill: "#263238" }));
    txt(g, x + 278, y + 123, "数显测高仪：两刀口间距", 8, "#b0bec5"); txt(g, x + 472, y + 144, `${(s.L * 1000).toFixed(2)} mm`, 14, "#7CFC6E", "end", 600);
    txt(g, x + 270, y + 170, `活动摆锤在刻度 ${(s.zm * 1000).toFixed(1)} mm 处；刀口 1 在 150.0 mm`, 8.5, "#333");
    txt(g, x + 270, y + 184, `摆角 ${s.big ? "约 10°" : "约 2°"}`, 8.5, s.big ? "#c62828" : "#333");
    const by = y + 300;
    [["◀◀", -0.02], ["◀", -0.001], ["‹", -0.0002], ["›", 0.0002], ["▶", 0.001], ["▶▶", 0.02]].forEach(([t, d], i) => ctl(g, x + 10 + i * 34, by, t, false, () => { s.zm = r2(Math.min(KK.ZMAX, Math.max(KK.ZMIN, s.zm + d)), 0.0001); s.swinging = false; s.cnt.state = "idle"; act("zm", s.zm); }, "kat-" + i));
    txt(g, x + 10, by - 6, "移动活动摆锤（微调 0.2 mm）", 8, "#333");
    ctl(g, x + 220, by, s.edge === 1 ? "换成倒挂" : "换成正挂", false, () => { s.edge = 3 - s.edge; s.swinging = false; s.cnt.state = "idle"; s.askew = s.askew || s.rnd() < 0.3; act("edge", s.edge); });
    ctl(g, x + 310, by, "放正刀口", !s.askew, () => { s.askew = false; s.cnt.state = "idle"; act("square"); });
    ctl(g, x + 400, by, s.bal ? "挂回去" : "放刀口上找重心", s.bal, () => { s.bal = !s.bal; s.swinging = false; s.cnt.state = "idle"; act("bal", s.bal); });
    ctl(g, x + 10, by + 20, "拉开约 2° 放手", s.swinging && !s.big, () => { if (s.bal) return; s.big = false; s.swinging = true; s.phase0 = M.t; s.cnt.state = "idle"; act("kswing", 2); });
    ctl(g, x + 130, by + 20, "拉开约 10° 放手", s.swinging && s.big, () => { if (s.bal) return; s.big = true; s.sawBig = true; s.swinging = true; s.phase0 = M.t; s.cnt.state = "idle"; act("kswing", 10); });
  },
  snap(M, m, inst, auto) {
    const s = m.st, c = s.cnt;
    if (c.state === "done") inst["mc.kt"] = { v: c.total, tol: 6e-4, how: "计时器读到 0.001 s" };
    inst["mc.kl"] = { v: s.L * 1000, tol: 0.006, how: "测高仪显示" };
    if (s.bal) inst["mc.kz"] = { v: kat.geo(s).zc * 1000, tol: 0.6, how: "刻度估读到 0.5 mm" };
    auto["mc.ka"] = `${s.edge === 1 ? "正挂" : "倒挂"} · 摆锤 ${(s.zm * 1000).toFixed(1)} mm · ${c.N} 个周期`;
  },
};

// ================================================================= J1-6 落球法黏滞系数（两道光电门；激光光电门组）
// Terminal speed v_t = (ρs − ρ)g d²/(18η(1 + 2.4d/D)), η(T) = η₂₀·e^{−b(T−20)}. Just below the surface the ball still
// carries the disturbance of its entry (and a clinging bubble): v = v_t(1 + 0.8·e^{−x/15 mm}) — a modelled effect,
// 示例. Dropped near the wall it falls slower still. Time between depths a and b: ∫dx/v = [x + λ ln(1 + 0.8e^{−x/λ})]/v_t.
const vis = {
  label: "落球法黏滞系数仪（光电门 · 激光光电门组）", w: 560, h: 380,
  init(M) { const r = rng(M, 0x2187), V = K.VIS;
    return { liq: "gear", T: 20, ball: 0, ai: 2, wall: false, laser: false, run: null, sawNear: false, sawWall: false, sawLaser: false,
      eta: { gear: r2(V.LIQ.gear.eta * (1 + (r() - 0.5) * 0.1), 1e-4), gly: r2(V.LIQ.gly.eta * (1 + (r() - 0.5) * 0.06), 1e-4) } }; },
  rho(s) { return r2(K.VIS.LIQ[s.liq].rho * (1 - 7e-4 * (s.T - 20)), 0.1); },
  eta(s) { return s.eta[s.liq] * Math.exp(-K.VIS.LIQ[s.liq].b * (s.T - 20)); },
  vt(M, s) { const V = K.VIS, d = mean3(M.sample.sb[s.ball]) / 1000; return (V.RHOS - vis.rho(s)) * G * d * d / (18 * vis.eta(s) * (1 + 2.4 * d / V.D)) * (s.wall ? V.WALL : 1); },
  tTo(M, s, x) { const V = K.VIS; return (x + V.LEN * Math.log(1 + V.ENT * Math.exp(-x / V.LEN)) - V.LEN * Math.log(1 + V.ENT)) / vis.vt(M, s); },
  drop(M, m) { const s = m.st, V = K.VIS, A = V.AS[s.ai];
    if (s.ai === 0) s.sawNear = true; if (s.wall) s.sawWall = true; if (s.laser) s.sawLaser = true;
    s.run = { t: 0, tend: vis.tTo(M, s, V.H - 0.01), tA: vis.tTo(M, s, A), tB: vis.tTo(M, s, A + V.L), laser: V.LASER.map((x) => vis.tTo(M, s, x)), key: `${s.liq}/${s.T}/${s.ball}/${s.ai}/${s.wall}`, liq: s.liq, T: s.T, ball: s.ball, ai: s.ai, wall: s.wall }; },
  step(M, m, dt) { const R = m.st.run; if (R && !R.done) { R.t += dt; if (R.t >= R.tend) { R.t = R.tend; R.done = true; } } },
  finish(M, m) { const R = m.st.run; if (R) { R.t = R.tend; R.done = true; } },
  depth(M, s) { const R = s.run; if (!R) return 0; let lo = 0, hi = K.VIS.H; for (let k = 0; k < 40; k++) { const mid = (lo + hi) / 2; if (vis.tTo(M, s, mid) < R.t) lo = mid; else hi = mid; } return lo; },
  draw(D, g, m, x, y) {
    const { sv, txt, line, ctl, act, M } = D, s = m.st, V = K.VIS, P = 680, tx = x + 40, ty = y + 30, tw = V.D * 1500, A = V.AS[s.ai];
    g.appendChild(sv("rect", { x: tx, y: ty, width: tw, height: (V.H + 0.02) * P, fill: "none", stroke: "#607d8b", "stroke-width": 2 }));
    g.appendChild(sv("rect", { x: tx + 1, y: ty + 0.02 * P, width: tw - 2, height: V.H * P, fill: s.liq === "gear" ? "#d9b65a" : "#e3f2fd", opacity: 0.8 }));
    const gate = (d, col) => { const Y = ty + (0.02 + d) * P; line(g, tx - 14, Y, tx + tw + 14, Y, col, 1); g.appendChild(sv("rect", { x: tx - 20, y: Y - 3, width: 6, height: 6, fill: col })); };
    if (s.laser) V.LASER.forEach((d) => gate(d, "#e53935")); else { gate(A, "#1565c0"); gate(A + V.L, "#1565c0"); txt(g, tx + tw + 18, ty + (0.02 + A) * P + 3, "A", 9, "#1565c0"); txt(g, tx + tw + 18, ty + (0.02 + A + V.L) * P + 3, "B", 9, "#1565c0"); }
    if (s.run) { const d = vis.depth(M, s), bx = s.run.wall ? tx + 5 : tx + tw / 2; g.appendChild(sv("circle", { cx: bx, cy: ty + (0.02 + d) * P, r: 2 + s.run.ball, fill: "#333" })); }
    // controls and read-outs
    const cx = x + 140;
    txt(g, cx, y + 40, `${V.LIQ[s.liq].name}；水浴 ${s.T} °C；ρ液 = ${vis.rho(s).toFixed(1)} kg/m³；钢球 ρ = 7800 kg/m³`, 8.5, "#333");
    txt(g, cx, y + 54, `量筒内径 D = ${(V.D * 1000).toFixed(1)} mm（示例值）；光电门 A 在液面下 ${(A * 1000).toFixed(0)} mm，A、B 相距 l = ${(V.L * 1000).toFixed(1)} mm`, 8.5, "#333");
    txt(g, cx, y + 68, `钢球：${[2, 3, 4][s.ball]} mm 规格（直径用千分尺量）；放球位置：${s.wall ? "贴着管壁" : "量筒中心"}`, 8.5, s.wall ? "#c62828" : "#333");
    const R = s.run, ex = cx, ey = y + 84;
    g.appendChild(sv("rect", { x: ex, y: ey, width: 200, height: 50, rx: 5, fill: "#263238" }));
    txt(g, ex + 8, ey + 13, "光电计时器：A→B 时间", 8.5, "#b0bec5");
    txt(g, ex + 190, ey + 40, s.laser ? "（看右边的图）" : R && R.t >= R.tB ? `${(R.tB - R.tA).toFixed(3)} s` : R ? "计时中……" : "——", 15, "#7CFC6E", "end", 600);
    if (s.laser && R) {                          // speed against depth from the laser gates
      const px = cx + 210, py = ey, pw = 190, ph = 110, pts = [];
      for (let i = 1; i < V.LASER.length; i++) if (R.t >= R.laser[i]) pts.push([(V.LASER[i] + V.LASER[i - 1]) / 2, (V.LASER[i] - V.LASER[i - 1]) / (R.laser[i] - R.laser[i - 1])]);
      g.appendChild(sv("rect", { x: px, y: py, width: pw, height: ph, fill: "#fff", stroke: "#888" }));
      txt(g, px + 4, py + 11, "激光光电门组：速度–深度", 8, "#333");
      const vt = vis.vt(M, s);
      line(g, px + 10, py + ph - 20 - (1 / 1.9) * (ph - 36), px + pw - 6, py + ph - 20 - (1 / 1.9) * (ph - 36), "#bbb", 0.6);
      for (const [d, v] of pts) g.appendChild(sv("circle", { cx: px + 10 + d / 0.16 * (pw - 20), cy: py + ph - 20 - (v / vt / 1.9) * (ph - 36), r: 2.5, fill: "#e53935" }));
      txt(g, px + 10, py + ph - 6, "深度 0 → 160 mm；灰线 = 收尾速度", 7.5, "#555");
      if (pts.length) txt(g, px + pw - 4, py + 24, `最后一段 ${(pts[pts.length - 1][1] * 1000).toFixed(2)} mm/s`, 8, "#e53935", "end");
    }
    const by = y + 250;
    [["gear", "齿轮油"], ["gly", "甘油"]].forEach(([k, t], i) => ctl(g, cx + i * 60, by, t, s.liq === k, () => { s.liq = k; s.run = null; act("liq", k); }));
    [20, 25, 30, 35].forEach((T, i) => ctl(g, cx + 130 + i * 52, by, `${T} °C`, s.T === T, () => { s.T = T; s.run = null; act("T", T); }));
    ["2 mm", "3 mm", "4 mm"].forEach((t, i) => ctl(g, cx + i * 56, by + 22, t, s.ball === i, () => { s.ball = i; s.run = null; act("ball", i); }));
    ["A 在 20 mm", "A 在 60 mm", "A 在 100 mm"].forEach((t, i) => ctl(g, cx + 180 + i * 80, by + 22, t, s.ai === i, () => { s.ai = i; s.run = null; act("gateA", i); }));
    ctl(g, cx, by + 44, s.wall ? "改为中心放球" : "改为贴壁放球", s.wall, () => { s.wall = !s.wall; act("wall", s.wall); });
    ctl(g, cx + 120, by + 44, s.laser ? "改回两道光电门" : "换激光光电门组", s.laser, () => { s.laser = !s.laser; s.run = null; act("laser", s.laser); });
    ctl(g, cx + 260, by + 44, "用镊子放球", false, () => { vis.drop(M, m); act("drop"); });
  },
  snap(M, m, inst, auto) {
    const s = m.st, R = s.run;
    if (R && R.t >= R.tB && !s.laser) inst["mc.ft"] = { v: R.tB - R.tA, tol: 6e-4, how: "计时器读到 0.001 s" };
    auto["mc.vw"] = `${K.VIS.LIQ[s.liq].name.slice(0, 3)} ${s.T} °C · ${[2, 3, 4][s.ball]} mm 球`;
  },
};

// ================================================================= J1-7 混合法测比热容（量热器 · 沸水浴 · 电子天平 · 温度计 / 热电偶采集）
// Water + inner cup (C_w) and the sample (C_s) exchange heat with the time constant of stirring; the calorimeter also
// leaks to the room (k). Before the drop the water drifts toward the room temperature. The sample loses heat in the air
// while it is carried over (fast 0.5 s, slow 6 s). Heat capacities in J/K (masses in g, c in J/(g·K)).
const cal = {
  label: "量热器（沸水浴 · 电子天平 · 温度计 · 热电偶采集）", w: 980, h: 330,
  init(M) { const r = rng(M, 0x2188), C = K.CAL;
    return { tr: r2(C.TR + (r() - 0.5) * 2, 0.1), samp: "cu", c: { cu: r2(C.SAMP.cu.c * (1 + (r() - 0.5) * 0.03), 1e-4), al: r2(C.SAMP.al.c * (1 + (r() - 0.5) * 0.03), 1e-4) },
      ms: { cu: r2(C.SAMP.cu.m + (r() - 0.5) * 10, 0.01), al: r2(C.SAMP.al.m + (r() - 0.5) * 6, 0.01) }, mc: r2(C.MC + (r() - 0.5) * 4, 0.01), tb: r2(C.TB - r() * 0.4, 0.1),
      mw: 0, tw: null, ts: null, heat: false, heatT: 0, clock: null, t0: null, dropDur: 0, dropped: false, daq: false, sawDaq: false, fast: 1, log: [], weigh: null, rnd: r }; },
  Cw(s) { return s.mw * K.CAL.CW + s.mc * K.CAL.CC; },
  Cs(s) { return s.ms[s.samp] * s.c[s.samp]; },
  addWater(M, m) { const s = m.st; s.mw = r2(K.CAL.MW + (s.rnd() - 0.5) * 20, 0.01); s.tw = r2(s.tr - 4 - s.rnd() * 2, 0.001); },
  step(M, m, dt0) {
    const s = m.st, C = K.CAL, dt = dt0 * s.fast;
    let left = dt; while (left > 1e-9) { const h = Math.min(0.1, left); left -= h;
      if (s.ts == null) s.ts = s.tr;
      if (s.heat && !s.dropped) s.ts += (s.tb - s.ts) * h / C.TAUH;
      if (s.tw != null) {
        if (s.dropped) { const G = cal.Cs(s) / C.TAUX, q = G * (s.ts - s.tw) * h; s.ts -= q / cal.Cs(s); s.tw += q / cal.Cw(s) - C.KL * (s.tw - s.tr) * h; }
        else s.tw -= C.KL * (s.tw - s.tr) * h;
      }
      if (s.clock != null) { s.clock += h; if (s.daq && Math.abs(s.clock - Math.round(s.clock)) < 0.05 && (!s.log.length || s.clock - s.log[s.log.length - 1][0] > 0.9)) s.log.push([s.clock, s.tw]); }
      if (s.heat && !s.dropped) s.heatT += h;
    }
  },
  drop(M, m, slow) {
    const s = m.st, C = K.CAL; if (s.dropped || s.tw == null || s.clock == null) return;
    const dur = slow ? C.SLOW : C.FAST; s.ts = s.tr + (s.ts - s.tr) * Math.exp(-C.KAIR * dur); s.dropDur = dur; s.dropped = true; s.t0 = s.clock;
    if (slow) M.ev("warn", `投样品用了 ${dur} s：样品在空气里散热，进水时已经低了 ${((s.tb - s.ts)).toFixed(1)} °C`);
  },
  reset(M, m) { const s = m.st; Object.assign(s, { mw: 0, tw: null, heat: false, heatT: 0, clock: null, t0: null, dropped: false, dropDur: 0, log: [], ts: s.tr }); },
  draw(D, g, m, x, y) {
    const { sv, txt, line, ctl, act, M } = D, s = m.st, C = K.CAL, S = C.SAMP[s.samp];
    // the bath with the sample, the calorimeter, the thermometer
    const bx = x + 20, by = y + 40;
    g.appendChild(sv("rect", { x: bx, y: by + 20, width: 90, height: 80, fill: "#b3e5fc", stroke: "#455a64" })); txt(g, bx + 45, by + 116, s.heat ? "沸水浴（加热中）" : "沸水浴", 8, "#333", "middle");
    if (s.heat) for (let k = 0; k < 6; k++) g.appendChild(sv("circle", { cx: bx + 10 + k * 14, cy: by + 40 + ((M.t * 30 + k * 13) % 50), r: 2, fill: "#fff" }));
    if (!s.dropped) g.appendChild(sv("rect", { x: bx + 30, y: by + 50, width: 30, height: 22, fill: s.samp === "cu" ? "#c77b30" : "#b0bec5", stroke: "#333" }));
    txt(g, bx, by + 12, `沸水浴温度计：${s.tb.toFixed(1)} °C`, 8.5, "#333");
    const cx = x + 180, cy = by;
    g.appendChild(sv("rect", { x: cx, y: cy + 10, width: 110, height: 100, fill: "#eceff1", stroke: "#455a64", "stroke-width": 2 }));
    g.appendChild(sv("rect", { x: cx + 12, y: cy + 22, width: 86, height: 80, fill: s.mw ? "#bbdefb" : "#fafafa", stroke: "#78909c" }));
    if (s.dropped) g.appendChild(sv("rect", { x: cx + 40, y: cy + 76, width: 30, height: 22, fill: s.samp === "cu" ? "#c77b30" : "#b0bec5", stroke: "#333" }));
    txt(g, cx + 55, cy + 126, "量热器（铝内筒 + 搅拌器）", 8, "#333", "middle");
    // the thermometer (0–50 °C, 0.1 °C divisions), magnified around the column top
    const tx = x + 320, ty = y + 30, T = s.tw == null ? s.tr : s.tw, Pz = 60;
    g.appendChild(sv("rect", { x: tx, y: ty, width: 60, height: 160, fill: "#fffef5", stroke: "#888" }));
    for (let k = Math.floor((T - 1.3) * 10); k <= Math.ceil((T + 1.3) * 10); k++) { const Y = ty + 80 - (k / 10 - T) * Pz; if (Y < ty || Y > ty + 160) continue; line(g, tx + 30, Y, tx + 30 + (k % 10 ? (k % 5 ? 8 : 13) : 18), Y, "#111", 0.8); if (k % 10 === 0) txt(g, tx + 56, Y + 3, String(k / 10), 8, "#111", "end"); }
    g.appendChild(sv("rect", { x: tx + 24, y: ty + 80, width: 4, height: 80, fill: "#b71c1c" }));
    txt(g, tx + 30, ty + 174, "温度计（放大，0.1 °C 一格）", 7.5, "#333", "middle");
    // the balance
    const wx = x + 410, wy = y + 30;
    g.appendChild(sv("rect", { x: wx, y: wy, width: 170, height: 46, rx: 5, fill: "#263238" }));
    txt(g, wx + 8, wy + 13, `电子天平：${{ cup: "内筒 + 搅拌器", cupw: "内筒 + 搅拌器 + 水", samp: S.name }[s.weigh] || "秤盘空"}`, 8, "#b0bec5");
    const wv = { cup: s.mc, cupw: s.mc + s.mw, samp: s.ms[s.samp] }[s.weigh]; txt(g, wx + 162, wy + 38, `${(wv || 0).toFixed(2)} g`, 15, "#7CFC6E", "end", 600);
    // the clock and the thermocouple logger
    txt(g, x + 20, y + 222, `秒表：${s.clock == null ? "未开始" : `${s.clock.toFixed(0)} s`}${s.t0 != null ? `（第 ${s.t0.toFixed(0)} s 投入样品）` : ""}；样品已加热 ${(s.heatT / 60).toFixed(1)} min`, 8.5, "#333");
    txt(g, x + 20, y + 238, `室温 ${s.tr.toFixed(1)} °C；铝的比热容 0.900 J/(g·K)，水 4.18 J/(g·K)；时间快进 ×${s.fast}`, 8.5, "#333");
    if (s.daq) {
      const px = x + 600, py = y + 30, pw = 360, ph = 150; g.appendChild(sv("rect", { x: px, y: py, width: pw, height: ph, fill: "#fff", stroke: "#888" }));
      txt(g, px + 6, py + 12, "热电偶 · 数据采集（1 s 一点）", 8.5, "#333");
      const L = s.log; if (L.length > 1) { const t1 = Math.max(60, L[L.length - 1][0]), lo = Math.min(...L.map((p) => p[1])) - 0.3, hi = Math.max(...L.map((p) => p[1])) + 0.3;
        let d = ""; L.forEach((p, i) => { d += (i ? "L" : "M") + (px + 30 + p[0] / t1 * (pw - 40)).toFixed(1) + " " + (py + ph - 16 - (p[1] - lo) / (hi - lo) * (ph - 34)).toFixed(1); });
        g.appendChild(sv("path", { d, fill: "none", stroke: "#c62828", "stroke-width": 1.2 }));
        txt(g, px + 6, py + 26, `${hi.toFixed(1)} °C`, 7.5, "#555"); txt(g, px + 6, py + ph - 16, `${lo.toFixed(1)} °C`, 7.5, "#555"); txt(g, px + pw - 6, py + ph - 4, `${t1.toFixed(0)} s`, 7.5, "#555", "end"); }
      txt(g, px + pw - 6, py + 12, s.tw == null ? "" : `${s.tw.toFixed(2)} °C`, 10, "#c62828", "end", 600);
    }
    const b1 = y + 250;
    [["cu", "铜块"], ["al", "铝块"]].forEach(([k, t], i) => ctl(g, x + 10 + i * 50, b1, t, s.samp === k, () => { if (!s.heat && !s.dropped) { s.samp = k; act("samp", k); } }));
    ctl(g, x + 120, b1, "称内筒", s.weigh === "cup", () => { if (!s.mw) { s.weigh = "cup"; act("weigh", "cup"); } else M.ev("warn", "内筒里已经有水了"); });
    ctl(g, x + 180, b1, "加水", !!s.mw, () => { if (!s.mw) { cal.addWater(M, m); act("water"); } });
    ctl(g, x + 222, b1, "称内筒 + 水", s.weigh === "cupw", () => { if (s.mw && !s.dropped) { s.weigh = "cupw"; act("weigh", "cupw"); } });
    ctl(g, x + 318, b1, "称样品", s.weigh === "samp", () => { if (!s.heat && !s.dropped) { s.weigh = "samp"; act("weigh", "samp"); } });
    ctl(g, x + 386, b1, "样品放进沸水浴", s.heat, () => { s.heat = true; s.weigh = null; act("heat"); });
    ctl(g, x + 10, b1 + 22, "内筒放进量热器，开秒表", s.clock != null, () => { if (s.mw && s.clock == null) { s.clock = 0; s.log = []; act("clock"); } });
    ctl(g, x + 200, b1 + 22, "迅速投入样品并盖好", s.dropped, () => { cal.drop(M, m, false); act("drop"); });
    ctl(g, x + 340, b1 + 22, "慢慢投入样品", false, () => { cal.drop(M, m, true); act("dropslow"); });
    ctl(g, x + 460, b1 + 22, s.daq ? "关热电偶采集" : "开热电偶采集", s.daq, () => { s.daq = !s.daq; s.sawDaq = s.sawDaq || s.daq; act("daq", s.daq); });
    ctl(g, x + 580, b1 + 22, `快进 ×${s.fast === 1 ? 5 : 1}`, s.fast > 1, () => { s.fast = s.fast === 1 ? 5 : 1; act("fast", s.fast); });
    ctl(g, x + 680, b1 + 22, "倒掉重做", false, () => { cal.reset(M, m); act("reset"); });
  },
  snap(M, m, inst, auto) {
    const s = m.st, wv = { cup: s.mc, cupw: s.mc + s.mw, samp: s.ms[s.samp] }[s.weigh];
    if (wv) inst["mc.cw"] = { v: wv, tol: 0.006, how: "天平读到 0.01 g" };
    inst["mc.tb"] = { v: s.tb, tol: 0.06, how: "沸水浴温度计" };
    if (s.tw != null) inst["mc.tt"] = { v: s.tw, tol: 0.06, how: "温度计估读到 0.02 °C" };
    auto["mc.cal"] = s.clock == null ? ({ cup: "称内筒", cupw: "称内筒 + 水", samp: "称样品" }[s.weigh] || "—") : `t = ${s.clock.toFixed(0)} s${s.t0 == null ? "（投入前）" : `（投入后 ${(s.clock - s.t0).toFixed(0)} s）`}`;
  },
};

// ================================================================= J1-8 稳态法测不良导体导热系数（热电偶 + 数字电压表；温度采集）
// Heater plate at T1 (controlled), sample (λ, h_B, R_B), brass/copper lower plate (m_P, c, R_P, h_P) losing heat to the
// room as q = h(T − T_r)^1.25 per area (bottom + rim in the steady state; both faces + rim when it cools alone).
// A loose sample leaves an air layer (extra resistance). Copper–constantan thermocouples, cold junctions in ice:
// E (mV) = 0.0387T + 4.2×10⁻⁵T².
const emf = (T) => 0.0387 * T + 4.2e-5 * T * T;
const con = {
  label: "稳态法导热仪（热电偶 · 数字电压表 · 温度采集）", w: 980, h: 330,
  init(M) { const r = rng(M, 0x218a), C = K.CON;
    return { lam: r2(C.LAM * (1 + (r() - 0.5) * 0.2), 1e-4), mp: r2(C.RHOP * Math.PI * C.RP ** 2 * C.HP * (1 + (r() - 0.5) * 0.02), 1e-4), tr: r2(C.TR + (r() - 0.5) * 2, 0.1),
      t1: null, t2: null, heat: false, pressed: false, phase: "steady", hist: [], clock: 0, fast: 1, daq: false, sawDaq: false, sawEarly: false, cooled: false, probe: "e1" }; },
  G(s) { const C = K.CON, g = s.lam * Math.PI * C.RB ** 2 / C.HB; return s.pressed ? g : 1 / (1 / g + C.GAP); },
  loss(s, T, all) { const C = K.CON, A = (all ? 2 : 1) * Math.PI * C.RP ** 2 + 2 * Math.PI * C.RP * C.HP; return C.HC * A * Math.max(0, T - s.tr) ** 1.25; },
  step(M, m, dt0) {
    const s = m.st, C = K.CON; if (s.t1 == null) { s.t1 = s.tr; s.t2 = s.tr; }
    let left = dt0 * s.fast; while (left > 1e-9) { const h = Math.min(1, left); left -= h; s.clock += h;
      if (s.heat) s.t1 += (C.SET - s.t1) * h / C.TAU1; else s.t1 -= (s.t1 - s.tr) * h / 900;
      const Cp = s.mp * C.CP;
      if (s.phase === "steady") s.t2 += (con.G(s) * (s.t1 - s.t2) - con.loss(s, s.t2, false)) * h / (Cp + C.CB / 2);
      else if (s.phase === "reheat") s.t2 += (C.GD * (s.t1 - s.t2) - con.loss(s, s.t2, true)) * h / Cp;
      else s.t2 -= con.loss(s, s.t2, true) * h / Cp;
      if (Math.floor(s.clock) % 10 === 0 && (!s.hist.length || s.clock - s.hist[s.hist.length - 1][0] >= 10)) { s.hist.push([s.clock, s.t1, s.t2]); if (s.hist.length > 2000) s.hist.shift(); }
    }
  },
  drift10(s) { const H = s.hist; if (!H.length || s.clock < 600) return null; const old = H.find((p) => p[0] >= s.clock - 600); return old ? Math.abs(s.t2 - old[2]) : null; },
  steady(s) { const d = con.drift10(s); return s.phase === "steady" && d != null && d < 0.1 && Math.abs(s.t1 - K.CON.SET) < 0.2; },
  E(s, k) { return r2(emf(k === "e1" ? s.t1 : s.t2), 0.001); },
  draw(D, g, m, x, y) {
    const { sv, txt, line, ctl, act, M } = D, s = m.st, C = K.CON, ox = x + 40, oy = y + 40;
    // the stack: heater plate, sample, lower plate on three supports; thermocouple leads
    const lay = (yy, hh, col, lab) => { g.appendChild(sv("rect", { x: ox, y: yy, width: 200, height: hh, fill: col, stroke: "#333" })); txt(g, ox + 210, yy + hh / 2 + 3, lab, 8, "#333"); };
    lay(oy, 22, s.heat ? "#ef9a9a" : "#e0e0e0", `加热盘 A（控温 ${C.SET} °C）`);
    if (s.phase === "steady") { lay(oy + 22 + (s.pressed ? 0 : 3), 14, "#8d6e63", `样品 B（橡胶，h_B = ${(C.HB * 1000).toFixed(2)} mm，直径 ${(2 * C.RB * 1000).toFixed(1)} mm）${s.pressed ? "" : "——没压紧，有空气层"}`); lay(oy + 38 + (s.pressed ? 0 : 3), 12, "#d4a94a", "散热盘 P（铜）"); }
    else if (s.phase === "reheat") lay(oy + 22, 12, "#d4a94a", "散热盘 P 直接贴着加热盘加热");
    else { lay(oy + 80, 12, "#d4a94a", "散热盘 P 单独在空气中冷却（加热盘已移开）"); }
    const pb = oy + (s.phase === "steady" ? 50 + (s.pressed ? 0 : 3) : s.phase === "reheat" ? 34 : 92); for (const k of [0, 1, 2]) line(g, ox + 30 + k * 70, pb, ox + 30 + k * 70, oy + 130, "#555", 2);
    txt(g, ox, oy + 150, `散热盘 m_P = ${(s.mp * 1000).toFixed(1)} g，c = 385 J/(kg·K)，R_P = ${(C.RP * 1000).toFixed(1)} mm，h_P = ${(C.HP * 1000).toFixed(1)} mm（示例值）；室温 ${s.tr.toFixed(1)} °C`, 8.5, "#333");
    txt(g, ox, oy + 166, `热电偶：铜–康铜，冷端在冰水里；时间 ${(s.clock / 60).toFixed(1)} min（快进 ×${s.fast}）`, 8.5, "#333");
    // the DVM with its switch
    const vx = x + 470, vy = y + 40;
    g.appendChild(sv("rect", { x: vx, y: vy, width: 190, height: 56, rx: 5, fill: "#263238" }));
    txt(g, vx + 8, vy + 13, `数字电压表：热电偶 ${s.probe === "e1" ? "1（加热盘）" : "2（散热盘）"}`, 8.5, "#b0bec5");
    txt(g, vx + 182, vy + 44, `${con.E(s, s.probe).toFixed(3)} mV`, 16, "#7CFC6E", "end", 600);
    ctl(g, vx, vy + 62, "切换 1 / 2", false, () => { s.probe = s.probe === "e1" ? "e2" : "e1"; act("probe", s.probe); });
    if (s.daq) {
      const px = x + 680, py = y + 20, pw = 280, ph = 170, H = s.hist; g.appendChild(sv("rect", { x: px, y: py, width: pw, height: ph, fill: "#fff", stroke: "#888" }));
      txt(g, px + 6, py + 12, "温度采集（两路热电偶换算成温度）", 8.5, "#333");
      if (H.length > 1) { const t0 = H[0][0], t1 = Math.max(t0 + 600, H[H.length - 1][0]), lo = s.tr - 2, hi = C.SET + 5;
        for (const [j, col] of [[1, "#c62828"], [2, "#1565c0"]]) { let d = ""; H.forEach((p, i) => { d += (i ? "L" : "M") + (px + 10 + (p[0] - t0) / (t1 - t0) * (pw - 20)).toFixed(1) + " " + (py + ph - 20 - (p[j] - lo) / (hi - lo) * (ph - 40)).toFixed(1); }); g.appendChild(sv("path", { d, fill: "none", stroke: col, "stroke-width": 1.2 })); } }
      const d10 = con.drift10(s); txt(g, px + 6, py + ph - 6, `散热盘 10 min 内变化：${d10 == null ? "—" : d10.toFixed(2) + " °C"}${con.steady(s) ? "（已稳态）" : ""}`, 8.5, con.steady(s) ? "#2e7d32" : "#333");
    }
    const by = y + 250;
    ctl(g, x + 10, by, s.pressed ? "已压紧（松开）" : "拧紧螺旋压紧样品", s.pressed, () => { if (s.phase === "steady") { s.pressed = !s.pressed; act("press", s.pressed); } });
    ctl(g, x + 150, by, s.heat ? "关加热" : "开加热（控温 75 °C）", s.heat, () => { s.heat = !s.heat; act("heat", s.heat); });
    ctl(g, x + 300, by, s.daq ? "关温度采集" : "开温度采集", s.daq, () => { s.daq = !s.daq; s.sawDaq = s.sawDaq || s.daq; act("cdaq", s.daq); });
    [1, 10, 60].forEach((f, i) => ctl(g, x + 420 + i * 60, by, `×${f}`, s.fast === f, () => { s.fast = f; act("cfast", f); }));
    ctl(g, x + 10, by + 22, "取下样品，散热盘贴加热盘加热", s.phase === "reheat", () => { if (s.phase === "steady") { s.phase = "reheat"; act("reheat"); } });
    ctl(g, x + 230, by + 22, "移开加热盘，散热盘单独冷却", s.phase === "cool", () => { if (s.phase === "reheat") { s.phase = "cool"; s.cooled = true; s.coolStart = s.clock; act("cool"); } });
  },
  snap(M, m, inst, auto) {
    const s = m.st; inst["mc.e1"] = { v: con.E(s, "e1") / 1000, tol: 0.0006e-3, how: "电压表读到 0.001 mV" }; inst["mc.e2"] = { v: con.E(s, "e2") / 1000, tol: 0.0006e-3, how: "电压表读到 0.001 mV" };   // volts: the column unit is mV
    auto["mc.cw2"] = s.phase === "cool" ? `冷却 ${(s.clock - s.coolStart).toFixed(0)} s` : `${(s.clock / 60).toFixed(1)} min`;
  },
};

const mean3 = (a) => (a[0] + a[1] + a[2]) / 3;

root.WQMECHEXT = Object.assign(root.WQMECHEXT || {}, { airtrack: air, trifilar: tri, torsion: tor, youngs: yng, ruler, sonometer: son, kater: kat, viscometer: vis, calorimeter: cal, conductivity: con });
root.WQMECHDYN = { K, G, air, tri, tor, yng, ruler, son, kat, vis, cal, con, emf, finishCounter };
if (typeof module !== "undefined" && module.exports) module.exports = root.WQMECHDYN;
})(typeof window !== "undefined" ? window : globalThis);
