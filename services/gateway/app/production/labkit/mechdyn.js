// WenQuest mechanics and heat bench — apparatus (第 218 轮第二段，J1-2/3/4/5/9), registered into labkit/mechbench.js
// through root.WQMECHEXT. Each apparatus runs its own physics; the student reads the timers, scales and screens as on
// the real ones and the page checks what was typed against what the instrument showed at that moment.
// Masses, spring constants, wire sizes, the damping and the like carry this student's spread (示例值); g = 9.80 m/s²
// in the lab (the Kater pendulum measures it).
(function (root) {
"use strict";
const G = 9.80;
const K = {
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

root.WQMECHEXT = Object.assign(root.WQMECHEXT || {}, { airtrack: air });
root.WQMECHDYN = { K, G, air };
if (typeof module !== "undefined" && module.exports) module.exports = root.WQMECHDYN;
})(typeof window !== "undefined" ? window : globalThis);
