// M7-6 五轴加工（综合性，第 207 轮新写）。对标五轴加工中心（AC 双转台）：主轴竖直不动，工作台绕 X 轴摆 A、绕自身 Z 轴转 C。
// 约定：工件上的向量 v 先绕 Z 转 C、再绕 X 转 A，R = Rx(A)·Rz(C)。要让工件上的孔轴 v = (i, j, k) 对准主轴 (0, 0, 1)：
//   C = atan2(i, j)、A = atan2(√(i² + j²), k)；另一组解 C + 180°、−A。A 行程 ±110°（示例值）。
// RTCP（刀尖点跟随）：转台转了以后，工件上的点 p（相对回转中心）到了 R·p，控制系统要让直线轴跟着走到 R·p，刀尖才仍在 p 上。
// 奇异点：孔轴接近竖直（i、j 接近 0）时 C 不定，刀轴稍越过竖直，C 就要转 180°。
const rad_M76 = Math.PI / 180, deg_M76 = 180 / Math.PI;
const rot_M76 = (v, A, C) => { const c = Math.cos(C * rad_M76), s = Math.sin(C * rad_M76), x = v[0] * c - v[1] * s, y = v[0] * s + v[1] * c, z = v[2], ca = Math.cos(A * rad_M76), sa = Math.sin(A * rad_M76); return [x, y * ca - z * sa, y * sa + z * ca]; };
const nrm_M76 = (v) => { const L = Math.hypot(...v); return v.map((q) => q / L); };
const AXIS_M76 = { bench: nrm_M76([0.5, 0.5, Math.SQRT1_2]), robot: nrm_M76([0, -0.5, Math.sqrt(3) / 2]) };
const err_M76 = (v, A, C) => Math.acos(Math.max(-1, Math.min(1, rot_M76(v, A, C)[2]))) * deg_M76;
const P_M76 = [30, 0, 20], RTCP_M76 = rot_M76(P_M76, 30, 0);
const DENT_M76 = [nrm_M76([0.02, 0.001, 1]), nrm_M76([-0.02, 0.001, 1])];
const cOf_M76 = (v) => Math.atan2(v[0], v[1]) * deg_M76;
const JUMP_M76 = (() => { let d = Math.abs(cOf_M76(DENT_M76[1]) - cOf_M76(DENT_M76[0])); if (d > 180) d = 360 - d; return d; })();

WQ.lab({
  title: ["M7-6 五轴加工（综合）", "M7-6 Five-axis machining (integrated)"],
  goal: ["在 AC 双转台五轴机床上：由孔轴方向求 A、C 转角（两组解怎么选）；算 RTCP 要补的直线轴位置；认识刀轴接近竖直时的奇异点。",
         "On an AC trunnion five-axis machine: find the A and C angles from a hole axis (and choose between the two solutions); compute where RTCP must move the linear axes; meet the singularity near a vertical tool axis."],
  scenes: [
    { id: "bench", name: ["斜孔对刀（3+2）", "Tilting for an inclined hole (3+2)"], hide: ["yin", "zin", "dc"],
      problem: { title: ["实验台：把斜孔转到主轴下面", "Test rig: bring an inclined hole under the spindle"],
                 text: ["工件上有一个斜孔，孔轴方向 (0.5, 0.5, 0.707)（朝 XY 对角线倾斜 45°）。调 A、C，让孔轴对准竖直的主轴（夹角 ≤ 0.15°），再算一算和公式对不对得上。", "An inclined hole has axis (0.5, 0.5, 0.707), tilted 45° toward the XY diagonal. Adjust A and C until the hole axis lines up with the vertical spindle (within 0.15°), and check against the formula."] } },
    { id: "rtcp", name: ["RTCP 刀尖跟随", "RTCP tool-tip following"], hide: ["A", "C", "dc"],
      problem: { title: ["实验台：转台一摆，刀尖就离开了工件", "Test rig: tilt the table and the tip leaves the work"],
                 text: ["工件上的点 P 相对回转中心是 (30, 0, 20) mm。A 摆到 30°（C = 0）后，P 到了哪里？RTCP 要把直线轴 Y、Z 移到哪里，刀尖才还在 P 上？", "Point P is at (30, 0, 20) mm from the rotation centre. After A tilts to 30° (C = 0), where is P? To which Y and Z must RTCP move the linear axes to keep the tip on P?"] } },
    { id: "robot", robot: true, name: ["关节壳体斜孔（两组解）", "Joint-housing hole (two solutions)"], hide: ["yin", "zin", "dc"],
      problem: { title: ["机器人问题：两组解选哪组", "Robot problem: which of the two solutions"],
                 text: ["关节壳体上的出线孔孔轴 (0, −0.5, 0.866)。现在 C = 0。两组 A、C 都能对准主轴，选 C 轴不用转（离当前位置最近）的那组。", "The cable hole in a joint housing has axis (0, −0.5, 0.866). C is now 0. Two A–C pairs line it up; choose the one that leaves C where it is (nearest the current position)."] } },
    { id: "life", name: ["牙科五轴雕铣机", "Dental five-axis mill"], hide: ["A", "C", "yin", "zin"],
      problem: { title: ["生活中的例子：做牙冠时转台突然猛转", "Everyday example: the table suddenly spins while milling a crown"],
                 text: ["铣牙冠咬合面时，相邻两个刀位点的刀轴分别是 (0.02, 0.001, 1) 和 (−0.02, 0.001, 1)（已单位化前），几乎都竖直。这两点之间 C 轴要转多少度？", "Milling the biting surface of a crown, two neighbouring tool axes are (0.02, 0.001, 1) and (−0.02, 0.001, 1) before normalising — both nearly vertical. How far must C turn between them?"] } },
  ],
  params: [
    { id: "A", name: ["A 轴（摆）", "A axis (tilt)"], min: -110, max: 110, step: 0.1, value: 0, unit: "°", digits: 1 },
    { id: "C", name: ["C 轴（转）", "C axis (rotate)"], min: -180, max: 180, step: 0.1, value: 0, unit: "°", digits: 1 },
    { id: "yin", name: ["你算出的 Y", "Your Y"], min: -40, max: 40, step: 0.01, value: 0, unit: "mm", digits: 2 },
    { id: "zin", name: ["你算出的 Z", "Your Z"], min: -40, max: 40, step: 0.01, value: 0, unit: "mm", digits: 2 },
    { id: "dc", name: ["C 轴要转的角度", "C rotation needed"], min: 0, max: 360, step: 0.5, value: 0, unit: "°", digits: 1 },
  ],
  buttons: [{ id: "sub", name: ["提交", "Submit"], primary: true }],
  tasks: [
    { id: "align", text: ["斜孔：调 A、C 让孔轴对准主轴（≤ 0.15°），提交；写出 A、C 的计算式。", "Inclined hole: adjust A and C to align the hole axis with the spindle (≤ 0.15°) and submit; write the formulas for A and C."],
      demo: { scene: "bench", set: { A: 45, C: 45 }, press: ["sub"], wait: 1 } },
    { id: "rtcp", text: ["RTCP：算 A = 30° 后 P 点的 Y、Z，提交（各差 0.05 mm 以内）。不开 RTCP 刀尖会偏多少？", "RTCP: compute P's Y and Z after A = 30° and submit (each within 0.05 mm). How far off would the tip be without RTCP?"],
      demo: { scene: "rtcp", set: { yin: +RTCP_M76[1].toFixed(2), zin: +RTCP_M76[2].toFixed(2) }, press: ["sub"], wait: 1 } },
    { id: "pick", robot: true, text: ["关节壳体：找出 C 轴不用转的那组解，调好提交（对准 ≤ 0.15°，C 离 0 不超过 0.1°）。", "Joint housing: find the solution that leaves C at 0, set it and submit (aligned within 0.15°, C within 0.1° of 0)."],
      demo: { scene: "robot", set: { A: -30, C: 0 }, press: ["sub"], wait: 1 } },
    { id: "sing", text: ["牙冠：算两点之间 C 轴要转的角度，提交（差 1° 以内）。为什么刀轴变化很小，C 却转这么多？", "Crown: compute how far C turns between the two points and submit (within 1°). Why does such a small tool-axis change need so much C?"],
      demo: { scene: "life", set: { dc: Math.round(JUMP_M76 * 2) / 2 }, press: ["sub"], wait: 1 } },
  ],
  think: ["3+2 定位加工和五轴联动有什么不同？两组解各有什么限制（行程、干涉）？CAM 怎样避开奇异点（倾斜刀轴、换坐标）？", "How does 3+2 positioning differ from simultaneous five-axis? What limits each of the two solutions (travel, interference)? How does CAM avoid the singularity (lead the tool axis, change frames)?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p, sc = api.scene;
    if (id !== "sub") return;
    if (sc === "bench") { const e = err_M76(AXIS_M76.bench, p.A, p.C); if (e <= 0.15) { api.done("align"); s.msg = api.T(`对准了（差 ${e.toFixed(2)}°）。`, `Aligned (${e.toFixed(2)}° off).`); } else s.msg = api.T(`还差 ${e.toFixed(1)}°`, `${e.toFixed(1)}° off`); }
    if (sc === "robot") { const e = err_M76(AXIS_M76.robot, p.A, p.C); if (e <= 0.15 && Math.abs(p.C) <= 0.1) { api.done("pick"); s.msg = api.T("对了：A = −30°、C 不动。", "Correct: A = −30°, C unchanged."); } else s.msg = e > 0.15 ? api.T(`还差 ${e.toFixed(1)}°`, `${e.toFixed(1)}° off`) : api.T("对准了，但 C 转了，换另一组解。", "Aligned, but C moved; use the other solution."); }
    if (sc === "rtcp") { if (Math.abs(p.yin - RTCP_M76[1]) <= 0.05 && Math.abs(p.zin - RTCP_M76[2]) <= 0.05) { api.done("rtcp"); s.msg = api.T(`对了：Y = ${RTCP_M76[1].toFixed(2)}、Z = ${RTCP_M76[2].toFixed(2)}；不开 RTCP 偏 ${Math.hypot(RTCP_M76[1] - P_M76[1], RTCP_M76[2] - P_M76[2]).toFixed(2)} mm。`, `Correct: Y = ${RTCP_M76[1].toFixed(2)}, Z = ${RTCP_M76[2].toFixed(2)}; without RTCP the tip is ${Math.hypot(RTCP_M76[1] - P_M76[1], RTCP_M76[2] - P_M76[2]).toFixed(2)} mm off.`); } else s.msg = api.T("不对：Y′ = y cosA − z sinA，Z′ = y sinA + z cosA。", "Not quite: Y′ = y cosA − z sinA, Z′ = y sinA + z cosA."); }
    if (sc === "life") { if (Math.abs(p.dc - JUMP_M76) <= 1) { api.done("sing"); s.msg = api.T(`对了：约 ${JUMP_M76.toFixed(1)}°。`, `Correct: about ${JUMP_M76.toFixed(1)}°.`); } else s.msg = api.T("不对：分别算两点的 C = atan2(i, j)。", "Not quite: compute C = atan2(i, j) for each point."); }
  },
  results(api) { const p = api.p, o = { A: p.A.toFixed(1), C: p.C.toFixed(1) }; if (api.scene === "bench" || api.scene === "robot") o.err = err_M76(AXIS_M76[api.scene], p.A, p.C).toFixed(2); return o; },
  readouts(api, s) {
    const p = api.p, sc = api.scene, f = api.fmt, rows = [];
    if (sc === "bench" || sc === "robot") { const v = AXIS_M76[sc], r = rot_M76(v, p.A, p.C); rows.push([["孔轴（工件上）", "Hole axis (on the work)"], v.map((q) => f(q, 3)).join(", ")], [["转台转后孔轴", "Hole axis after rotation"], r.map((q) => f(q, 3)).join(", ")], [["与主轴夹角", "Angle to the spindle"], `${f(err_M76(v, p.A, p.C), 2)}°`]); }
    if (sc === "rtcp") rows.push([["P（转前）", "P (before)"], "(30, 0, 20) mm"], [["转台", "Table"], "A = 30°, C = 0°"]);
    if (sc === "life") rows.push([["两点刀轴（单位化后）", "Tool axes (normalised)"], DENT_M76.map((v) => `(${v.map((q) => f(q, 4)).join(", ")})`).join(" → ")]);
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api) {
    const { w, h } = api, css = api.css, p = api.p, sc = api.scene;
    const A = sc === "rtcp" ? 30 : sc === "life" ? 0 : p.A, C = sc === "rtcp" || sc === "life" ? 0 : p.C;
    const views = [{ zh: "正视（看 YZ）", en: "front (YZ)", ax: [1, 2], x0: w * 0.27 }, { zh: "俯视（看 XY）", en: "top (XY)", ax: [0, 1], x0: w * 0.73 }];
    const sz = Math.min(w * 0.2, h * 0.3), cy = h * 0.5;
    const box = [[-25, -25, -15], [25, -25, -15], [25, 25, -15], [-25, 25, -15], [-25, -25, 15], [25, -25, 15], [25, 25, 15], [-25, 25, 15]];
    const E = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
    views.forEach((V) => { const k = sz / 45, P = (q) => [V.x0 + q[V.ax[0]] * k, cy - q[V.ax[1]] * k];
      api.label(api.T(V.zh, V.en), V.x0 - sz, cy - sz - 10, css("--muted"), 11);
      const rb = box.map((q) => rot_M76(q, A, C)); E.forEach(([a, b]) => { const pa = P(rb[a]), pb = P(rb[b]); api.line(pa[0], pa[1], pb[0], pb[1], css("--ink"), 1.5); });
      if (V.ax[1] === 2) api.arrow(V.x0, cy - sz * 1.1, V.x0, cy - sz * 0.6, css("--accent"), 3);
      const axis = sc === "bench" || sc === "robot" ? AXIS_M76[sc] : sc === "life" ? DENT_M76[0] : null;
      if (axis) { const top = rot_M76([0, 0, 15], A, C), tip = rot_M76(axis.map((q, i) => q * 40 + [0, 0, 15][i]), A, C), a = P(top), b = P(tip); api.arrow(a[0], a[1], b[0], b[1], css("--red"), 2.5); }
      if (sc === "rtcp") { const p0 = P(P_M76), p1 = P(RTCP_M76); api.circle(p0[0], p0[1], 5, null, css("--muted")); api.circle(p1[0], p1[1], 5, css("--red")); api.label("P", p1[0] + 6, p1[1] - 6, css("--red"), 12); }
    });
    api.label(api.T("蓝：主轴（竖直）　红：孔轴", "blue: spindle (vertical)  red: hole axis"), w * 0.03, h * 0.95, css("--muted"), 11);
  },
});
