// R16-1 机器人装配与整机标定（综合性，第 207 轮新写）。
// 装好的平面 2R 臂（名义杆长 0.40 / 0.36 m）带装配误差（示例值）：关节零位偏 +0.15°、−0.25°，杆长实际 400.8、359.4 mm。
// 实验台：分别只有零位误差、只有杆长误差、两者都有，在 36 个检验位姿（关节 1 0°～90°、关节 2 30°～130°）上量末端误差，看哪种误差大。
// 机器人问题：用激光跟踪仪量 n 个位姿的末端位置（测量噪声 σ = 0.02 mm，示例值），高斯-牛顿辨识 4 个参数（两个零位、两个杆长），
//   改进控制器里的运动学参数后在检验位姿上复核；要最大误差 ≤ 0.05 mm，用最少的测量位姿。测量位姿在 (45°, 80°) 附近按“分散度”展开，伪随机数用固定种子，结果可重复。
// 生活：厨房秤两点标定：空秤读数 120，放 1000 g 砝码读数 4120；放一样东西读数 2520，它多重？
const NOM_R161 = { l1: 0.40, l2: 0.36 }, TRUE_R161 = { d1: 0.15, d2: -0.25, l1: 0.4008, l2: 0.3594 }, SIG_R161 = 0.00002, DR_R161 = Math.PI / 180;
const fk_R161 = (q, P) => { const a = q[0] + P.d1 * DR_R161, b = a + q[1] + P.d2 * DR_R161; return [P.l1 * Math.cos(a) + P.l2 * Math.cos(b), P.l1 * Math.sin(a) + P.l2 * Math.sin(b)]; };
function rng_R161(seed) { let s = seed >>> 0 || 3; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }
function poses_R161(n, spread, seed) { const u = rng_R161(seed), out = []; for (let i = 0; i < n; i++) out.push([(45 + (u() - 0.5) * 2 * spread) * DR_R161, (80 + (u() - 0.5) * 2 * spread * 0.8) * DR_R161]); return out; }
const TEST_R161 = (() => { const out = []; for (let a = 0; a <= 90; a += 18) for (let b = 30; b <= 130; b += 25) out.push([a * DR_R161, b * DR_R161]); return out; })();
function ident_R161(meas) {                   // 高斯-牛顿：未知量 (δ1, δ2 [°], l1, l2 [m])，从名义值出发
  let P = { d1: 0, d2: 0, l1: NOM_R161.l1, l2: NOM_R161.l2 };
  for (let it = 0; it < 8; it++) {
    const JtJ = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]], Jtr = [0, 0, 0, 0];
    for (const [q, m] of meas) { const f0 = fk_R161(q, P), r = [m[0] - f0[0], m[1] - f0[1]], keys = ["d1", "d2", "l1", "l2"], hs = [1e-3, 1e-3, 1e-6, 1e-6];
      const J = keys.map((k, j) => { const Q = { ...P }; Q[k] += hs[j]; const f = fk_R161(q, Q); return [(f[0] - f0[0]) / hs[j], (f[1] - f0[1]) / hs[j]]; });
      for (let i = 0; i < 4; i++) { for (let j = 0; j < 4; j++) JtJ[i][j] += J[i][0] * J[j][0] + J[i][1] * J[j][1]; Jtr[i] += J[i][0] * r[0] + J[i][1] * r[1]; } }
    const M = JtJ.map((row, i) => [...row, Jtr[i]]); for (let c = 0; c < 4; c++) { let p = c; for (let k = c + 1; k < 4; k++) if (Math.abs(M[k][c]) > Math.abs(M[p][c])) p = k; [M[c], M[p]] = [M[p], M[c]]; if (Math.abs(M[c][c]) < 1e-30) return null; for (let k = 0; k < 4; k++) if (k !== c) { const f = M[k][c] / M[c][c]; for (let j = c; j <= 4; j++) M[k][j] -= f * M[c][j]; } }
    const dx = M.map((row, i) => row[4] / row[i]); P = { d1: P.d1 + dx[0], d2: P.d2 + dx[1], l1: P.l1 + dx[2], l2: P.l2 + dx[3] };
  }
  return P;
}
function calibrate_R161(n, spread) {
  const u = rng_R161(97 + n * 7 + spread), g = () => Math.sqrt(-2 * Math.log(u() + 1e-12)) * Math.cos(2 * Math.PI * u());
  const meas = poses_R161(n, spread, 13 + n + spread).map((q) => { const t = fk_R161(q, TRUE_R161); return [q, [t[0] + SIG_R161 * g(), t[1] + SIG_R161 * g()]]; });
  const P = n >= 2 ? ident_R161(meas) : null, err = (M) => TEST_R161.map((q) => { const t = fk_R161(q, TRUE_R161), m = fk_R161(q, M); return Math.hypot(t[0] - m[0], t[1] - m[1]) * 1000; });
  const before = err({ d1: 0, d2: 0, ...NOM_R161 }), after = P ? err(P) : null;
  return { P, meas, before: Math.max(...before), after: after ? Math.max(...after) : Infinity };
}
const SPREADS_R161 = [5, 15, 40, 80], LIM_R161 = 0.05, SRC_R161 = [{ d1: TRUE_R161.d1, d2: TRUE_R161.d2, ...NOM_R161 }, { d1: 0, d2: 0, l1: TRUE_R161.l1, l2: TRUE_R161.l2 }, TRUE_R161];
const srcErr_R161 = (k) => Math.max(...TEST_R161.map((q) => { const t = fk_R161(q, SRC_R161[k]), m = fk_R161(q, { d1: 0, d2: 0, ...NOM_R161 }); return Math.hypot(t[0] - m[0], t[1] - m[1]) * 1000; }));
const SRCE_R161 = [0, 1, 2].map(srcErr_R161), CAL_R161 = {};
for (let n = 2; n <= 10; n++) for (let k = 0; k < 4; k++) CAL_R161[n + ":" + k] = calibrate_R161(n, SPREADS_R161[k]);
const MINN_R161 = Math.min(...Object.keys(CAL_R161).filter((key) => CAL_R161[key].after <= LIM_R161).map((key) => +key.split(":")[0]));
const SCALE_R161 = { z: 120, c: 4120, m: 1000, r: 2520 }, MASS_R161 = (SCALE_R161.r - SCALE_R161.z) / (SCALE_R161.c - SCALE_R161.z) * SCALE_R161.m, meas_R161 = {};

WQ.lab({
  title: ["R16-1 机器人装配与整机标定", "R16-1 Robot assembly and whole-arm calibration"],
  goal: ["看装配留下的零位误差和杆长误差各让末端偏多少；用激光跟踪仪量几个位姿，辨识运动学参数，把整机精度提到 0.05 mm 以内，并找出最少要量几个位姿；最后做厨房秤的两点标定。",
         "See how far assembly zero-offset and link-length errors push the tool; measure a few poses with a laser tracker, identify the kinematic parameters, bring whole-arm accuracy within 0.05 mm, and find the fewest poses that will do; finally do a two-point calibration of a kitchen scale."],
  scenes: [
    { id: "bench", name: ["装配误差", "Assembly errors"], hide: ["n", "sp", "pin"],
      problem: { title: ["实验台：每个零件都合格，装起来末端却差了将近 2 mm", "Test rig: every part is in tolerance, yet the assembled arm is almost 2 mm off"],
                 text: ["装配后两个关节的零位各偏了零点几度，两根杆长也和图纸差了不到 1 mm。分别只留零位误差、只留杆长误差、两种都留，在 36 个检验位姿上量末端误差，比较哪种影响大。", "After assembly each joint's zero is off by a few tenths of a degree, and each link differs from the drawing by under 1 mm. Keep only the zero offsets, only the length errors, then both, measure the tool error over 36 check poses, and compare which matters more."] } },
    { id: "robot", robot: true, name: ["整机标定", "Whole-arm calibration"], hide: ["src", "pin"],
      problem: { title: ["机器人问题：出厂前把整机精度标到 0.05 mm", "Robot problem: calibrate the arm to 0.05 mm before it leaves the factory"],
                 text: ["用激光跟踪仪量 n 个位姿的末端位置（噪声 0.02 mm），辨识两个零位和两个杆长，写回控制器，再到 36 个检验位姿复核。测量位姿可以集中，也可以分散。要最大误差 ≤ 0.05 mm，最少量几个位姿？", "Measure the tool position at n poses with a laser tracker (0.02 mm noise), identify both zero offsets and both link lengths, write them into the controller, and recheck at the 36 check poses. The measurement poses can be bunched or spread out. For a worst error ≤ 0.05 mm, how few poses will do?"] } },
    { id: "life", name: ["厨房秤", "Kitchen scale"], hide: ["src", "n", "sp"],
      problem: { title: ["生活中的例子：秤也要“零点”和“量程”两点标定", "Everyday example: a scale is calibrated at two points too — zero and span"],
                 text: ["空秤时传感器读数 120，放 1000 g 砝码读数 4120（示例值）。放一样东西读数 2520，它多重？", "The empty scale reads 120 counts and a 1000 g weight reads 4120 (sample values). An item reads 2520 — how heavy is it?"] } },
  ],
  params: [
    { id: "src", name: ["误差来源：0 只有零位 / 1 只有杆长 / 2 都有", "Error source: 0 zero offsets / 1 link lengths / 2 both"], min: 0, max: 2, step: 1, value: 0, unit: "", digits: 0 },
    { id: "n", name: ["测量位姿数 n", "Measured poses n"], min: 2, max: 10, step: 1, value: 2, unit: "", digits: 0 },
    { id: "sp", name: ["分散度：0 ±5° / 1 ±15° / 2 ±40° / 3 ±80°", "Spread: 0 ±5° / 1 ±15° / 2 ±40° / 3 ±80°"], min: 0, max: 3, step: 1, value: 0, unit: "", digits: 0 },
    { id: "pin", name: ["你算出的质量", "Your mass"], min: 0, max: 2000, step: 1, value: 0, unit: "g", digits: 0 },
  ],
  buttons: [{ id: "meas", name: ["测量", "Measure"], primary: true }, { id: "cal", name: ["测量并辨识", "Measure and identify"], primary: true }, { id: "use", name: ["用这组标定", "Use this calibration"] }, { id: "psub", name: ["提交质量", "Submit mass"] }],
  tasks: [
    { id: "src", text: ["实验台：三种误差来源各量一次（表 1）。", "Rig: measure each of the three error sources (Table 1)."],
      demo: { scene: "bench", steps: [{ set: { src: 0 }, press: ["meas"] }, { set: { src: 1 }, press: ["meas"] }, { set: { src: 2 }, press: ["meas"] }], press: [], wait: 1 } },
    { id: "cal", robot: true, text: ["整机标定：用最少的测量位姿把最大误差标到 ≤ 0.05 mm，按“用这组标定”（要先辨识过）。", "Calibration: get the worst error to ≤ 0.05 mm with the fewest measured poses and press Use this calibration (identify first)."],
      demo: { scene: "robot", set: { n: MINN_R161, sp: [0, 1, 2, 3].find((k) => CAL_R161[MINN_R161 + ":" + k].after <= LIM_R161) }, press: ["cal", "use"], wait: 1 } },
    { id: "life", text: ["厨房秤：算出物品质量，提交（差 1 g 以内）。", "Scale: work out the item's mass and submit (within 1 g)."], demo: { scene: "life", set: { pin: Math.round(MASS_R161) }, press: ["psub"], wait: 1 } },
  ],
  think: ["为什么零位误差 0.15° 比杆长误差 0.8 mm 影响大——末端误差和臂展是什么关系？测量位姿集中在一处时，辨识为什么会失败（看正规方程的条件）？真机标定通常辨识几十个参数，测量位姿要多少才够？",
          "Why does a 0.15° zero offset matter more than a 0.8 mm length error — how does tool error scale with reach? Why does identification fail when the poses are bunched together (look at the conditioning of the normal equations)? Real calibrations identify dozens of parameters: how many poses are then enough?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p, sc = api.scene, f = api.fmt;
    if (id === "meas" && sc === "bench") { meas_R161[p.src] = SRCE_R161[p.src]; s.src = p.src; if ([0, 1, 2].every((k) => meas_R161[k] != null)) api.done("src");
      s.msg = api.T(`${["只有零位误差", "只有杆长误差", "两种都有"][p.src]}：36 个检验位姿上末端最大误差 ${f(SRCE_R161[p.src], 3)} mm。`, `${["Zero offsets only", "Link lengths only", "Both"][p.src]}: worst tool error over 36 check poses ${f(SRCE_R161[p.src], 3)} mm.`); }
    if (id === "cal" && sc === "robot") { const r = CAL_R161[p.n + ":" + p.sp]; s.cal = r; s.key = p.n + ":" + p.sp;
      s.msg = r.P ? api.T(`量 ${p.n} 个位姿（±${SPREADS_R161[p.sp]}°）：辨识零位 ${f(r.P.d1, 3)}°、${f(r.P.d2, 3)}°，杆长 ${f(r.P.l1 * 1000, 2)}、${f(r.P.l2 * 1000, 2)} mm；复核最大误差 ${f(r.after, 4)} mm（标定前 ${f(r.before, 3)} mm）。`,
        `${p.n} poses (±${SPREADS_R161[p.sp]}°): zero offsets ${f(r.P.d1, 3)}°, ${f(r.P.d2, 3)}°, links ${f(r.P.l1 * 1000, 2)}, ${f(r.P.l2 * 1000, 2)} mm; worst check error ${f(r.after, 4)} mm (before ${f(r.before, 3)} mm).`) : api.T("辨识失败：方程奇异。", "Identification failed: singular equations."); }
    if (id === "use" && sc === "robot") { if (s.key !== p.n + ":" + p.sp) { s.msg = api.T("先按这组设置测量并辨识。", "Measure and identify with these settings first."); return; } const r = s.cal;
      if (r.after > LIM_R161) s.msg = api.T(`复核误差 ${f(r.after, 4)} mm，还超过 0.05 mm。`, `Check error ${f(r.after, 4)} mm is still over 0.05 mm.`);
      else if (p.n > MINN_R161) s.msg = api.T("满足，但还能少量几个位姿。", "It passes, but fewer poses would do.");
      else { api.done("cal"); s.msg = api.T(`对了：最少 ${MINN_R161} 个位姿，而且要分散开；复核误差 ${f(r.after, 4)} mm。`, `Correct: ${MINN_R161} poses at least, and spread out; check error ${f(r.after, 4)} mm.`); } }
    if (id === "psub" && sc === "life") { if (Math.abs(p.pin - MASS_R161) <= 1) { api.done("life"); s.msg = api.T(`对了：(2520 − 120) / (4120 − 120) × 1000 = ${f(MASS_R161, 0)} g。`, `Correct: (2520 − 120) / (4120 − 120) × 1000 = ${f(MASS_R161, 0)} g.`); } else s.msg = api.T("不对：先减零点，再按量程折算。", "Not right: subtract the zero, then scale by the span."); }
  },
  results(api) { const r = CAL_R161[api.p.n + ":" + api.p.sp], P = r.P; return { e0: meas_R161[0] != null ? meas_R161[0].toFixed(3) : "", e1: meas_R161[1] != null ? meas_R161[1].toFixed(3) : "", e2: meas_R161[2] != null ? meas_R161[2].toFixed(3) : "",
    n: String(api.p.n), sp: String(SPREADS_R161[api.p.sp]), d1: P ? P.d1.toFixed(3) : "", d2: P ? P.d2.toFixed(3) : "", l1: P ? (P.l1 * 1000).toFixed(2) : "", l2: P ? (P.l2 * 1000).toFixed(2) : "", after: isFinite(r.after) ? r.after.toFixed(4) : "", minn: String(MINN_R161), mass: MASS_R161.toFixed(0) }; },
  readouts(api, s) { const rows = [], f = api.fmt;
    if (api.scene === "bench") rows.push([["零位 / 杆长 / 都有", "Zero / length / both"], [0, 1, 2].map((k) => (meas_R161[k] != null ? f(meas_R161[k], 3) : "—")).join(" / ") + " mm"]);
    if (api.scene === "robot") rows.push([["真值（示例值）", "True values (sample)"], `0.15°, −0.25°, 400.80, 359.40 mm`]);
    if (s.msg) rows.push([["结果", "Result"], s.msg]); return rows; },
  draw(api, s) {
    const { w, h } = api, css = api.css, mu = css("--muted"), ink = css("--ink"), sc = api.scene;
    if (sc === "life") { const cx = w * 0.42, cy = h * 0.6; api.rect(cx - 120, cy, 240, 34, "#cfd8dc", ink, 8); api.rect(cx - 50, cy + 8, 100, 18, "#263238", null, 3); api.label("2520", cx, cy + 22, "#80deea", 13, "center");
      api.rect(cx - 45, cy - 60, 90, 60, "#ffcc80", ink, 6); api.label("?", cx, cy - 25, ink, 22, "center");
      const o = api.plot(w * 0.66, h * 0.12, w * 0.28, h * 0.55, [{ pts: [[0, 120], [1000, 4120]], color: "#1e88e5" }], { xmin: 0, xmax: 1100, ymin: 0, ymax: 4500, xlabel: "g", ylabel: api.T("读数", "counts") });
      api.line(o.X(0), o.Y(2520), o.X(MASS_R161), o.Y(2520), "#fb8c00", 1, [4, 3]); api.line(o.X(MASS_R161), o.Y(2520), o.X(MASS_R161), o.Y(0), "#fb8c00", 1, [4, 3]);
      api.circle(o.X(0), o.Y(120), 4, "#1e88e5", null); api.circle(o.X(1000), o.Y(4120), 4, "#1e88e5", null); api.label("(0, 120)", o.X(0) + 6, o.Y(120) - 6, ink, 11); api.label("(1000, 4120)", o.X(1000) - 6, o.Y(4120) + 16, ink, 11, "right"); api.label("2520", o.X(0) + 4, o.Y(2520) - 5, "#fb8c00", 11); return; }
    const S = Math.min(w * 0.4 / 1.08, h * 0.8 / 0.78), ox = w * 0.07 + 0.3 * S, oy = h * 0.92, P0 = { d1: 0, d2: 0, ...NOM_R161 };
    const pt = (xy) => [ox + xy[0] * S, oy - xy[1] * S];
    api.line(ox - 0.3 * S, oy, ox + 0.78 * S, oy, css("--line"), 1);
    if (sc === "bench") {
      const M = s.src != null ? SRC_R161[s.src] : null, mag = 50;
      TEST_R161.forEach((q) => { const a = pt(fk_R161(q, P0)); api.circle(a[0], a[1], 2.5, mu, null);
        if (M) { const t = fk_R161(q, M), n0 = fk_R161(q, P0); api.line(a[0], a[1], a[0] + (t[0] - n0[0]) * S * mag, a[1] - (t[1] - n0[1]) * S * mag, "#e53935", 2); } });
      const q = [30 * DR_R161, 70 * DR_R161], e1 = pt([NOM_R161.l1 * Math.cos(q[0]), NOM_R161.l1 * Math.sin(q[0])]), e2 = pt(fk_R161(q, P0));
      api.line(ox, oy, e1[0], e1[1], "#90a4ae", 6); api.line(e1[0], e1[1], e2[0], e2[1], "#b0bec5", 5); api.circle(ox, oy, 5, "#fff", ink);
      api.label(api.T(`红线：误差放大 ${mag} 倍`, `Red: error ×${mag}`), w * 0.5, h * 0.1, "#e53935", 12);
      const o = { x: w * 0.56, y: h * 0.22, bw: w * 0.08 }, top = 2.2;
      [0, 1, 2].forEach((k) => { const v = meas_R161[k], hh = v != null ? v / top * h * 0.5 : 0, x = o.x + k * o.bw * 1.6; api.rect(x, h * 0.78 - hh, o.bw, hh, ["#42a5f5", "#ab47bc", "#e53935"][k], null);
        api.label(v != null ? api.fmt(v, 2) : "—", x + o.bw / 2, h * 0.78 - hh - 6, ink, 12, "center"); api.label(api.T(["零位", "杆长", "都有"][k], ["zero", "length", "both"][k]), x + o.bw / 2, h * 0.84, mu, 12, "center"); });
      api.label(api.T("最大误差 / mm", "worst error / mm"), o.x, h * 0.16, mu, 12);
      return;
    }
    const r = s.cal; poses_R161(api.p.n, SPREADS_R161[api.p.sp], 13 + api.p.n + SPREADS_R161[api.p.sp]).forEach((q) => { const e1 = pt([NOM_R161.l1 * Math.cos(q[0]), NOM_R161.l1 * Math.sin(q[0])]), e2 = pt(fk_R161(q, P0));
      api.line(ox, oy, e1[0], e1[1], "rgba(120,144,156,0.45)", 3); api.line(e1[0], e1[1], e2[0], e2[1], "rgba(120,144,156,0.45)", 3); api.circle(e2[0], e2[1], 4, "#1e88e5", null); });
    api.circle(ox, oy, 5, "#fff", ink); api.label(api.T("蓝点：激光跟踪仪测量位姿", "Blue: laser-tracker poses"), w * 0.03, h * 0.08, "#1e88e5", 12);
    const E = r && r.P ? TEST_R161.map((q, i) => { const t = fk_R161(q, TRUE_R161), m = fk_R161(q, r.P); return [i + 1, Math.hypot(t[0] - m[0], t[1] - m[1]) * 1000]; }) : [], ymax = r && isFinite(r.after) ? Math.max(0.1, Math.ceil(r.after * 12) / 10) : 0.1;
    const o = api.plot(w * 0.52, h * 0.12, w * 0.42, h * 0.62, E.length ? [{ pts: E.map(([i, e]) => [i, Math.min(e, ymax)]), color: "#e53935" }] : [], { xmin: 0, xmax: 37, ymin: 0, ymax, xlabel: api.T("检验位姿", "check pose"), ylabel: api.T("标定后误差 / mm", "error after / mm") });
    api.line(o.X(0), o.Y(LIM_R161), o.X(37), o.Y(LIM_R161), "#fb8c00", 1, [5, 4]); api.label("0.05", o.X(37) - 4, o.Y(LIM_R161) - 4, "#fb8c00", 11, "right");
    if (!r) api.label(api.T("按“测量并辨识”", "press Measure and identify"), o.X(6), o.Y(ymax / 2), mu, 13);
    else api.label(api.T(`标定前最大 ${api.fmt(r.before, 3)} mm`, `worst before ${api.fmt(r.before, 3)} mm`), o.X(0), o.Y(0) + 32, mu, 12); api.label(api.T(`标定后最大 ${api.fmt(r.after, 4)} mm`, `worst after ${api.fmt(r.after, 4)} mm`), o.X(0), o.Y(0) + 50, r.after <= LIM_R161 ? "#2e7d32" : "#e53935", 12);
  },
});
