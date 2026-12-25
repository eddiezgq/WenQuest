// M3-4 螺栓组联接受力（第 207 轮新写）。对标螺栓组联接实验台：托架用 10 个螺栓（5 排 × 2 列）固定在立柱上，各螺栓贴应变片测拉力。
// 受倾覆力矩 M = F·L 的预紧螺栓组：接合面未分离时，第 i 个螺栓的工作载荷 Fi = M·y_i/Σy_j²（y 从螺栓组形心量起），
//   螺栓总拉力 = F0 + C·Fi，C = Cb/(Cb + Cm) 为相对刚度；该处接合面残余压紧力 F0 − (1 − C)Fi，降到 0 即分离，分离后螺栓承担全部 Fi。
// 实验台：F0 = 8 kN、C = 0.25（学生不知道，由测量求）、L = 300 mm、y = ±160、±80、0 mm（示例值）；应变测量有 ±0.5% 噪声（固定种子）。
// 机器人底座：重载码垛机器人，负载 180 kg 在伸展 2.8 m、手臂 1000 kg 质心在 1.0 m、急停动载系数 2.5，整机连底座 1500 kg；
//   8 个 8.8 级地脚螺栓分两排（±0.3 m，每排 4 个）。要求接合面不分离（残余压紧力 ≥ 0.5 倍工作载荷，即 F0 ≥ 1.5(1 − C)Fw），
//   σ = 1.3F/As ≤ σs/S，σs = 640 MPa，不控制预紧力取 S = 3（示例取值）。螺纹应力截面积 As 按 GB/T 16823.1 / ISO 898-1。
const BENCH_M34 = { F0: 8000, C: 0.25, L: 300, y: [160, 160, 80, 80, 0, 0, -80, -80, -160, -160] };
const SY2_M34 = BENCH_M34.y.reduce((s, v) => s + v * v, 0);
function nz_M34(k) { const x = Math.sin((k + 1) * 47.13 + 0.7) * 43758.5453; return (x - Math.floor(x) - 0.5) * 0.01; }
function bolts_M34(FkN) {
  const M = FkN * 1000 * BENCH_M34.L, { F0, C } = BENCH_M34;
  return BENCH_M34.y.map((y, i) => { const Fi = M * y / SY2_M34, sep = F0 - (1 - C) * Fi <= 0; return { y, Fi, sep, F: (sep ? Fi : F0 + C * Fi) * (1 + nz_M34(i)) }; });
}
const FSEP_M34 = BENCH_M34.F0 / (1 - BENCH_M34.C) * SY2_M34 / 160 / BENCH_M34.L / 1000;   // kN
const SIZES_M34 = [["M12", 84.3], ["M16", 157], ["M20", 245], ["M24", 353], ["M30", 561]];
const ROB_M34 = (() => { const g = 9.81, M = 2.5 * g * (180 * 2.8 + 1000 * 1.0), Fw = M * 0.3 / (8 * 0.3 * 0.3) - 1500 * g / 8, C = 0.25;
  const F0 = 1.5 * (1 - C) * Fw, Ft = F0 + C * Fw, As = 1.3 * Ft / (640 / 3); return { M, Fw, F0, Ft, As, pick: SIZES_M34.findIndex((s) => s[1] >= As) }; })();
const AC_M34 = { m: 50, x: 0.4, y: [0.05, 0.25] };
const ACF_M34 = AC_M34.m * 9.81 * AC_M34.x * AC_M34.y[1] / (AC_M34.y[0] ** 2 + AC_M34.y[1] ** 2);
const rec_M34 = [];

WQ.lab({
  title: ["M3-4 螺栓组联接受力", "M3-4 Loads in a bolt group"],
  goal: ["测倾覆力矩下螺栓组各螺栓的拉力分布，求螺栓的相对刚度，找出接合面分离的载荷；给机器人底座选地脚螺栓。",
         "Measure the bolt forces in a group under an overturning moment, find the bolts' relative stiffness and the load at which the joint separates; choose anchor bolts for a robot base."],
  scenes: [
    { id: "bench", name: ["螺栓组联接实验台", "Bolt group test rig"], hide: ["Cin", "size", "Fin"],
      problem: { title: ["实验台：10 个螺栓贴了应变片", "Test rig: ten bolts with strain gauges"],
                 text: ["托架用 10 个螺栓固定在立柱上，每个预紧到 8 kN。在离接合面 300 mm 处加载 F，读各螺栓拉力。", "A bracket is held to a column by ten bolts, each preloaded to 8 kN. Load F is applied 300 mm from the joint; read each bolt's tension."] } },
    { id: "robot", robot: true, name: ["码垛机器人地脚螺栓", "Palletizer anchor bolts"], hide: ["F", "Cin", "Fin"],
      problem: { title: ["机器人问题：急停时底座不能翘起来", "Robot problem: the base must not lift in an emergency stop"],
                 text: ["重载码垛机器人负载 180 kg 伸到 2.8 m，手臂 1000 kg 质心在 1.0 m，急停动载系数 2.5，整机 1500 kg。8 个 8.8 级地脚螺栓分两排（相距 0.6 m）。相对刚度 0.25，接合面残余压紧力不小于工作载荷的一半，不控制预紧力时安全系数取 3。选最小的螺栓规格。", "A heavy palletizer carries 180 kg at 2.8 m reach; its 1000 kg arm has its centre at 1.0 m; emergency-stop factor 2.5; total mass 1500 kg. Eight grade 8.8 anchor bolts sit in two rows 0.6 m apart. Relative stiffness 0.25, residual clamp at least half the working load, safety factor 3 with uncontrolled preload. Choose the smallest bolt size."] } },
    { id: "life", name: ["空调外机支架", "Air-conditioner wall bracket"], hide: ["F", "Cin", "size"],
      problem: { title: ["生活中的例子：外机支架上面那颗膨胀螺栓最吃力", "Everyday example: the upper anchor of an AC bracket works hardest"],
                 text: ["外机 50 kg，重心离墙 0.4 m。三角支架用两颗膨胀螺栓，离支架下端 0.05 m 和 0.25 m，支架绕下端翻转。上面那颗螺栓拉力多大？", "A 50 kg outdoor unit has its centre 0.4 m from the wall. The bracket has two anchors 0.05 m and 0.25 m above its lower edge, about which it tips. What is the upper anchor's tension?"] } },
  ],
  params: [
    { id: "F", name: ["载荷 F", "Load F"], min: 0, max: 40, step: 0.5, value: 10, unit: "kN", digits: 1 },
    { id: "Cin", name: ["你算出的相对刚度 C", "Your relative stiffness C"], min: 0, max: 1, step: 0.005, value: 0, unit: "", digits: 3 },
    { id: "Fin", name: ["你算出的上面螺栓拉力", "Your upper anchor tension"], min: 0, max: 2000, step: 1, value: 0, unit: "N", digits: 0 },
    { id: "size", name: ["螺栓规格：0 M12 / 1 M16 / 2 M20 / 3 M24 / 4 M30", "Size: 0 M12 / 1 M16 / 2 M20 / 3 M24 / 4 M30"], min: 0, max: 4, step: 1, value: 0, unit: "", digits: 0 },
  ],
  buttons: [{ id: "rec", name: ["记录各螺栓拉力", "Record bolt forces"], primary: true }, { id: "csub", name: ["提交相对刚度", "Submit C"] }, { id: "sep", name: ["这里开始分离（提交 F）", "Separation starts here (submit F)"] }, { id: "submit", name: ["提交", "Submit"] }],
  tasks: [
    { id: "stiff", text: ["实验台：F = 10 kN 时记录各螺栓拉力，画增量与 y 的关系；由最上排螺栓的拉力增量和理论工作载荷 M·y/Σy² 求相对刚度 C，提交（相差 10% 以内）。", "Rig: at F = 10 kN record the bolt forces and plot the increase against y; from the top row's increase and the working load M·y/Σy² find C and submit (within 10%)."],
      demo: { scene: "bench", set: { F: 10, Cin: 0.25 }, press: ["rec", "csub"], wait: 1 } },
    { id: "sep", text: ["实验台：继续加大 F，看最上排螺栓拉力与 F 的关系在哪里拐弯（接合面分离），提交该载荷（相差 5% 以内），与 F0/(1 − C) 推出的值比较。", "Rig: keep raising F and see where the top-row force bends (the joint separates); submit that load (within 5%) and compare with the value from F0/(1 − C)."],
      demo: { scene: "bench", set: { F: Math.round(FSEP_M34 * 2) / 2 }, press: ["rec", "sep"], wait: 1 } },
    { id: "robot", robot: true, text: ["码垛机器人：算倾覆力矩、最大工作载荷、所需预紧力和总拉力，选最小的螺栓规格，提交。", "Palletizer: compute the overturning moment, the largest working load, the preload and total tension; choose the smallest size and submit."],
      demo: { scene: "robot", set: { size: ROB_M34.pick }, press: ["submit"], wait: 1 } },
    { id: "ac", text: ["空调支架：按绕下端翻转算上面螺栓拉力，提交（相差 3% 以内）。", "AC bracket: compute the upper anchor's tension for tipping about the lower edge and submit (within 3%)."],
      demo: { scene: "life", set: { Fin: Math.round(ACF_M34) }, press: ["submit"], wait: 1 } },
  ],
  think: ["为什么预紧螺栓受工作载荷时只增加 C 倍？C 小好还是大好，怎样减小？接合面一旦分离，螺栓受力会怎样？地脚螺栓为什么要定期复紧？", "Why does a preloaded bolt feel only C times the working load? Is a small C better, and how is it reduced? What happens to the bolt once the joint separates? Why must anchor bolts be re-tightened?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p, sc = api.scene;
    if (id === "rec" && sc === "bench") { rec_M34.push({ F: p.F, b: bolts_M34(p.F) }); s.msg = api.T(`已记录 F = ${p.F} kN。`, `Recorded F = ${p.F} kN.`); }
    if (id === "csub" && sc === "bench") { if (!rec_M34.some((q) => q.F === 10)) { s.msg = api.T("先在 F = 10 kN 时记录。", "Record at F = 10 kN first."); return; }
      if (Math.abs(p.Cin / BENCH_M34.C - 1) <= 0.1) { api.done("stiff"); s.msg = api.T("对了：C ≈ 0.25。", "Correct: C ≈ 0.25."); } else s.msg = api.T("不对：C = 拉力增量 / (M·y/Σy²)。", "Not quite: C = increase / (M·y/Σy²)."); }
    if (id === "sep" && sc === "bench") { if (Math.abs(p.F / FSEP_M34 - 1) <= 0.05) { api.done("sep"); s.msg = api.T(`对了：约 ${FSEP_M34.toFixed(1)} kN 开始分离。`, `Correct: separation starts near ${FSEP_M34.toFixed(1)} kN.`); } else s.msg = api.T("不对：看最上排拉力的斜率在哪里变大。", "Not quite: where does the top-row slope increase?"); }
    if (id === "submit" && sc === "robot") { if (p.size === ROB_M34.pick) { api.done("robot"); s.msg = api.T(`对了：需要 As ≥ ${ROB_M34.As.toFixed(0)} mm²，选 ${SIZES_M34[ROB_M34.pick][0]}。`, `Correct: As ≥ ${ROB_M34.As.toFixed(0)} mm², so ${SIZES_M34[ROB_M34.pick][0]}.`); } else s.msg = SIZES_M34[p.size][1] < ROB_M34.As ? api.T("太小。", "Too small.") : api.T("够了，但有更小的也够。", "Enough, but a smaller one works."); }
    if (id === "submit" && sc === "life") { if (Math.abs(p.Fin / ACF_M34 - 1) <= 0.03) { api.done("ac"); s.msg = api.T(`对了：约 ${ACF_M34.toFixed(0)} N。`, `Correct: about ${ACF_M34.toFixed(0)} N.`); } else s.msg = api.T("不对：F上 = M·y上/(y下² + y上²)。", "Not quite: F_up = M·y_up/(y_low² + y_up²)."); }
  },
  results(api) { const o = {}; rec_M34.slice(-6).forEach((q, j) => { o[`F${j + 1}`] = q.F.toFixed(1); q.b.forEach((b, i) => { if (i % 2 === 0) o[`b${j + 1}_${i / 2 + 1}`] = (b.F / 1000).toFixed(3); }); }); return o; },
  readouts(api, s) {
    const p = api.p, f = api.fmt, rows = [];
    if (api.scene === "bench") { const b = bolts_M34(p.F); rows.push([["倾覆力矩 M", "Moment M"], `${f(p.F * BENCH_M34.L / 1000, 2)} kN·m`], [["各排拉力（上→下）/ kN", "Row tensions (top → bottom) / kN"], b.filter((_, i) => i % 2 === 0).map((q) => (q.F / 1000).toFixed(3)).join(" ")], [["接合面", "Joint"], b[0].sep ? api.T("上部已分离", "separated at the top") : api.T("压紧", "closed")]); }
    else if (api.scene === "robot") rows.push([["规格 / As", "Size / As"], `${SIZES_M34[p.size][0]} / ${SIZES_M34[p.size][1]} mm²`], [["许用应力 σs/S", "Allowable σs/S"], `${f(640 / 3, 1)} MPa`]);
    else rows.push([["外机重力", "Unit weight"], `${f(AC_M34.m * 9.81, 1)} N`], [["力臂", "Arm"], `${AC_M34.x} m`]);
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api) {
    const { w, h } = api, css = api.css, p = api.p, sc = api.scene;
    if (sc === "bench") {
      const b = bolts_M34(p.F), x0 = w * 0.08, y0 = h * 0.5, k = h * 0.0022, arm = Math.min(300 * k * 1.3, w * 0.36);
      api.rect(x0 - 20, h * 0.08, 20, h * 0.84, "#b0bec5", css("--ink"), 0); api.rect(x0, y0 - 180 * k, 30, 360 * k, "#cfd8dc", css("--ink"), 0);
      api.line(x0 + 30, y0 - 20 * k, x0 + 30 + arm, y0 - 20 * k, css("--ink"), 6); api.arrow(x0 + 30 + arm, y0 - 20 * k, x0 + 30 + arm, y0 + 60 * k, css("--red"), 3);
      api.label(`F = ${p.F} kN`, x0 + 36 + arm, y0 + 70 * k, css("--red"), 12, "right");
      b.forEach((q, i) => { if (i % 2) return; const y = y0 - q.y * k; api.line(x0 - 26, y, x0 + 36, y, q.sep ? css("--red") : css("--ink"), 3); });
      const o = api.plot(w * 0.56, h * 0.1, w * 0.4, h * 0.7, [{ pts: [] }], { xmin: 0, xmax: 40, ymin: 0, ymax: 30, xlabel: "F / kN", ylabel: api.T("最上排拉力 / kN", "top-row tension / kN") });
      rec_M34.forEach((q) => api.circle(o.X(q.F), o.Y(Math.min(30, q.b[0].F / 1000)), 3.5, css("--accent")));
      return;
    }
    if (sc === "robot") { const bx = w * 0.3, by = h * 0.75; api.rect(bx - 90, by, 180, 16, "#90a4ae", css("--ink"), 0); api.rect(bx - 40, by - 60, 80, 60, "#cfd8dc", css("--ink"), 4);
      api.line(bx, by - 60, bx + 30, by - 200, css("--ink"), 10); api.line(bx + 30, by - 200, bx + 260, by - 180, css("--ink"), 8); api.rect(bx + 250, by - 180, 40, 40, "#ffcc80", css("--ink"), 2);
      [-60, -20, 20, 60].forEach((d) => { api.line(bx + d * 1.3, by - 4, bx + d * 1.3, by + 30, css("--red"), 3); }); api.label(api.T("地脚螺栓", "anchor bolts"), bx - 90, by + 46, css("--muted"), 11); return; }
    const wx = w * 0.25, wy = h * 0.2; api.rect(wx - 30, wy, 30, h * 0.7, "#d7ccc8", css("--ink"), 0);
    api.line(wx, wy + 60, wx + 200, wy + 60, css("--ink"), 4); api.line(wx, wy + 260, wx + 200, wy + 60, css("--ink"), 4); api.rect(wx + 40, wy - 40, 180, 100, "#eceff1", css("--ink"), 4);
    [[wy + 60 + 0, "y = 0.25 m"], [wy + 210, "y = 0.05 m"]].forEach(([y, t]) => { api.line(wx - 40, y, wx + 10, y, css("--red"), 3); api.label(t, wx - 44, y - 4, css("--muted"), 10, "right"); });
  },
});
