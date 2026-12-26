// M10-1 传感器静态标定（第 207 轮新写）。对标传感器静态标定台：用标准砝码逐级加载、卸载，测力传感器（桥式，mV/V）的输出，做 3 个循环。
// 指标（按常用定义）：灵敏度 = 最小二乘直线斜率；线性度 = 平均标定曲线与拟合直线的最大偏差 / 满量程输出；迟滞 = 同一载荷加载、卸载平均输出之差的最大值 / 满量程输出；
//   重复性 = 同一载荷、同一方向 3 次循环输出的最大极差 / 满量程输出；综合精度取三者的方和根（示例算法）。
// 仿真传感器（示例值）：量程 5 kg，灵敏度约 0.400 mV/V/kg；非线性 −0.30%FS（中间下凹），迟滞 0.20%FS，循环间漂移与读数噪声约 0.03%FS（固定种子）。
const FS_M101 = 5, S_M101 = 0.4;
function nz_M101(a, b, c) { const x = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453; return 2 * (x - Math.floor(x)) - 1; }
function out_M101(m, dir, cyc) { const u = m / FS_M101, Y = S_M101 * FS_M101; return S_M101 * m - 0.003 * Y * 4 * u * (1 - u) + (dir < 0 ? 0.002 * Y * 4 * u * (1 - u) : 0) + 0.00015 * Y * nz_M101(cyc, 1, 0) + 0.0001 * Y * nz_M101(cyc, m, dir); }
const LOADS_M101 = Array.from({ length: 11 }, (_, i) => i * 0.5);
const rec_M101 = [];                                     // {cyc, m, dir, y}
function stats_M101(recs) {
  if (!recs.length) return null; const xs = recs.map((r) => r.m), ys = recs.map((r) => r.y), n = xs.length, mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n;
  const k = xs.reduce((a, x, i) => a + (x - mx) * (ys[i] - my), 0) / xs.reduce((a, x) => a + (x - mx) ** 2, 0), b0 = my - k * mx, YFS = k * FS_M101;
  const avg = (m, d) => { const v = recs.filter((r) => r.m === m && (d == null || r.dir === d)).map((r) => r.y); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  let lin = 0, hys = 0, rep = 0; LOADS_M101.forEach((m) => { const a = avg(m); if (a != null) lin = Math.max(lin, Math.abs(a - (k * m + b0))); const u = avg(m, 1), d = avg(m, -1); if (u != null && d != null) hys = Math.max(hys, Math.abs(u - d));
    [1, -1].forEach((dd) => { const v = recs.filter((r) => r.m === m && r.dir === dd).map((r) => r.y); if (v.length > 1) rep = Math.max(rep, Math.max(...v) - Math.min(...v)); }); });
  return { k, b0, lin: lin / YFS * 100, hys: hys / YFS * 100, rep: rep / YFS * 100, acc: Math.hypot(lin, hys, rep) / YFS * 100 };
}
const KS_M101 = { z: 0.120, s: 2.120, r: 0.870 }, W_M101 = (KS_M101.r - KS_M101.z) / (KS_M101.s - KS_M101.z) * 1000;
const ROB_M101 = { lin: 0.12, hys: 0.08, rep: 0.05 }, RACC_M101 = Math.hypot(ROB_M101.lin, ROB_M101.hys, ROB_M101.rep);

WQ.lab({
  title: ["M10-1 传感器静态标定", "M10-1 Static calibration of a sensor"],
  goal: ["用标准砝码对力传感器做 3 个循环的加载、卸载标定，求灵敏度、线性度、迟滞、重复性；按综合精度判断夹爪力传感器够不够用；两点标定厨房秤。",
         "Calibrate a load cell with standard weights over three load–unload cycles; find sensitivity, linearity, hysteresis and repeatability; judge a gripper force sensor by its combined accuracy; two-point calibrate a kitchen scale."],
  scenes: [
    { id: "bench", name: ["力传感器标定台", "Load-cell calibration rig"], hide: ["acc", "g"],
      problem: { title: ["实验台：0–5 kg 逐级加砝码", "Test rig: weights from 0 to 5 kg in steps"],
                 text: ["力传感器装在标定台上，每档 0.5 kg 从 0 加到 5 kg，再逐档卸到 0，算一个循环。读数是电桥输出（mV/V）。做 3 个循环。", "The load cell sits on the rig; add 0.5 kg steps from 0 to 5 kg, then remove them back to 0 — one cycle. The reading is the bridge output (mV/V). Do three cycles."] } },
    { id: "robot", robot: true, name: ["夹爪力传感器验收", "Accepting a gripper force sensor"], hide: ["sens", "lin", "hys", "g"],
      problem: { title: ["机器人问题：夹鸡蛋的夹爪，传感器够不够准", "Robot problem: is the sensor good enough for gripping eggs?"],
                 text: ["夹取易碎件的夹爪要求力测量综合精度优于 0.20% FS。厂家标定报告：线性度 0.12%FS、迟滞 0.08%FS、重复性 0.05%FS。按方和根算综合精度，能不能用？", "A gripper for fragile parts needs force accuracy better than 0.20% FS. The calibration report gives linearity 0.12%FS, hysteresis 0.08%FS and repeatability 0.05%FS. Combine them by root-sum-square: is it acceptable?"] } },
    { id: "life", name: ["厨房秤两点标定", "Two-point kitchen-scale calibration"], hide: ["sens", "lin", "hys", "acc"],
      problem: { title: ["生活中的例子：厨房秤是怎么“校准”的", "Everyday example: how a kitchen scale is calibrated"],
                 text: ["空秤读 0.120 mV，放 1000 g 标准砝码读 2.120 mV（两点标定，按直线算）。放上一块面团读 0.870 mV，面团多重？", "Empty, the scale reads 0.120 mV; with a 1000 g standard weight 2.120 mV (two-point, assumed linear). A lump of dough reads 0.870 mV. What does it weigh?"] } },
  ],
  params: [
    { id: "sens", name: ["你算出的灵敏度", "Your sensitivity"], min: 0, max: 1, step: 0.0005, value: 0, unit: "mV/V/kg", digits: 4 },
    { id: "lin", name: ["你算出的线性度", "Your linearity"], min: 0, max: 1, step: 0.005, value: 0, unit: "%FS", digits: 3 },
    { id: "hys", name: ["你算出的迟滞", "Your hysteresis"], min: 0, max: 1, step: 0.005, value: 0, unit: "%FS", digits: 3 },
    { id: "acc", name: ["你算出的综合精度", "Your combined accuracy"], min: 0, max: 1, step: 0.001, value: 0, unit: "%FS", digits: 3 },
    { id: "g", name: ["你算出的面团质量", "Your dough mass"], min: 0, max: 1000, step: 0.5, value: 0, unit: "g", digits: 1 },
  ],
  buttons: [{ id: "cyc", name: ["做一个加载–卸载循环", "Run one load–unload cycle"], primary: true }, { id: "sub", name: ["提交", "Submit"] }, { id: "ok", name: ["能用", "Acceptable"] }, { id: "no", name: ["不能用", "Not acceptable"] }],
  tasks: [
    { id: "sens", text: ["标定台：做 3 个循环，用全部数据拟合直线，提交灵敏度（相差 1% 以内）。", "Rig: run three cycles, fit a line to all the data and submit the sensitivity (within 1%)."],
      demo: { scene: "bench", set: {}, press: [], steps: [{ press: ["cyc"] }, { press: ["cyc"] }, { press: ["cyc"] }, { set: { sens: 0.3999 }, press: ["sub"] }], wait: 1 } },
    { id: "lh", text: ["标定台：算线性度和迟滞（%FS），提交（各自相差 15% 以内）。", "Rig: compute linearity and hysteresis (%FS) and submit (each within 15%)."],
      demo: { scene: "bench", set: { sens: 0.3999, lin: 0.148, hys: 0.205 }, press: ["sub"], wait: 1 } },
    { id: "rob", robot: true, text: ["夹爪：算综合精度提交（差 0.002 以内），再判断能不能用。", "Gripper: compute the combined accuracy and submit (within 0.002), then decide whether it is acceptable."],
      demo: { scene: "robot", set: { acc: +RACC_M101.toFixed(3) }, press: ["sub", "ok"], wait: 1 } },
    { id: "life", text: ["厨房秤：按两点直线算面团质量，提交（差 1 g 以内）。", "Kitchen scale: compute the dough mass from the two-point line and submit (within 1 g)."],
      demo: { scene: "life", set: { g: +W_M101.toFixed(1) }, press: ["sub"], wait: 1 } },
  ],
  think: ["为什么要加载、卸载都测，还要做几个循环？传感器手册上的“精度”通常怎么来的？两点标定在什么情况下不够？", "Why measure both loading and unloading, and repeat cycles? Where does a datasheet's 'accuracy' usually come from? When is two-point calibration not enough?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p, sc = api.scene;
    if (id === "cyc" && sc === "bench") { const c = new Set(rec_M101.map((r) => r.cyc)).size + 1; LOADS_M101.forEach((m) => rec_M101.push({ cyc: c, m, dir: 1, y: out_M101(m, 1, c) })); LOADS_M101.slice(0, -1).reverse().forEach((m) => rec_M101.push({ cyc: c, m, dir: -1, y: out_M101(m, -1, c) })); s.msg = api.T(`第 ${c} 个循环已记录。`, `Cycle ${c} recorded.`); }
    if (id === "sub" && sc === "bench") { const n = new Set(rec_M101.map((r) => r.cyc)).size; if (n < 3) { s.msg = api.T(`先做满 3 个循环（现在 ${n} 个）。`, `Run three cycles first (now ${n}).`); return; }
      const st = stats_M101(rec_M101), a = Math.abs(p.sens / st.k - 1) <= 0.01, b = p.lin > 0 && Math.abs(p.lin / st.lin - 1) <= 0.15, c = p.hys > 0 && Math.abs(p.hys / st.hys - 1) <= 0.15;
      if (a) api.done("sens"); if (b && c) api.done("lh");
      s.msg = api.T(`灵敏度 ${a ? "对" : "不对"}${p.lin > 0 ? `；线性度 ${b ? "对" : "不对"}` : ""}${p.hys > 0 ? `；迟滞 ${c ? "对" : "不对"}` : ""}`, `sensitivity ${a ? "right" : "wrong"}${p.lin > 0 ? `; linearity ${b ? "right" : "wrong"}` : ""}${p.hys > 0 ? `; hysteresis ${c ? "right" : "wrong"}` : ""}`); }
    if (sc === "robot") { if (id === "sub") { s.accOk = Math.abs(p.acc - RACC_M101) <= 0.002; s.msg = s.accOk ? api.T("综合精度对了，现在判断。", "Combined accuracy right; now decide.") : api.T("不对：√(L² + H² + R²)。", "Not quite: √(L² + H² + R²)."); }
      if (id === "ok" || id === "no") { if (!s.accOk) { s.msg = api.T("先把综合精度算对。", "Get the combined accuracy right first."); return; } const good = RACC_M101 < 0.2; if ((id === "ok") === good) { api.done("rob"); s.msg = api.T(`对了：${RACC_M101.toFixed(3)}% < 0.20%，能用。`, `Correct: ${RACC_M101.toFixed(3)}% < 0.20%, acceptable.`); } else s.msg = api.T("再比一比。", "Compare again."); } }
    if (id === "sub" && sc === "life") { if (Math.abs(p.g - W_M101) <= 1) { api.done("life"); s.msg = api.T(`对了：${W_M101.toFixed(1)} g。`, `Correct: ${W_M101.toFixed(1)} g.`); } else s.msg = api.T("不对：m = (U − U₀)/(U₁ − U₀) × 1000 g。", "Not quite: m = (U − U₀)/(U₁ − U₀) × 1000 g."); }
  },
  results(api) { const o = {}; if (api.scene === "bench") LOADS_M101.forEach((m, i) => { [1, 2, 3].forEach((c) => { const u = rec_M101.find((r) => r.cyc === c && r.m === m && r.dir === 1), d = rec_M101.find((r) => r.cyc === c && r.m === m && (r.dir === -1 || m === FS_M101)); o[`u${c}_${i}`] = u ? u.y.toFixed(4) : ""; o[`d${c}_${i}`] = d ? d.y.toFixed(4) : ""; }); }); return o; },
  readouts(api, s) {
    const rows = [], sc = api.scene, f = api.fmt;
    if (sc === "bench") { const n = new Set(rec_M101.map((r) => r.cyc)).size; rows.push([["已做循环", "Cycles done"], String(n)]); const last = rec_M101.filter((r) => r.cyc === n); if (last.length) rows.push([["最近一个循环（加载）", "Last cycle (loading)"], last.filter((r) => r.dir === 1).map((r) => f(r.y, 4)).join(" ")], [["最近一个循环（卸载）", "Last cycle (unloading)"], last.filter((r) => r.dir === -1).map((r) => f(r.y, 4)).join(" ")]); }
    if (sc === "robot") rows.push([["标定报告", "Calibration report"], "L 0.12 / H 0.08 / R 0.05 %FS"], [["要求", "Requirement"], "< 0.20 %FS"]);
    if (sc === "life") rows.push([["空秤 / 1000 g / 面团", "Empty / 1000 g / dough"], "0.120 / 2.120 / 0.870 mV"]);
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api) {
    const { w, h } = api, css = api.css, sc = api.scene;
    if (sc === "bench") { const o = api.plot(w * 0.08, h * 0.08, w * 0.5, h * 0.76, [{ pts: [] }], { xmin: 0, xmax: 5, ymin: 0, ymax: 2.1, xlabel: "m / kg", ylabel: "U / (mV/V)" });
      rec_M101.forEach((r) => api.circle(o.X(r.m), o.Y(r.y), 3, r.dir > 0 ? css("--red") : null, r.dir > 0 ? css("--red") : css("--accent")));
      const st = rec_M101.length ? stats_M101(rec_M101) : null;
      if (st && new Set(rec_M101.map((r) => r.cyc)).size >= 1) { const dev = LOADS_M101.map((m) => { const v = rec_M101.filter((r) => r.m === m); return [m, v.length ? (v.reduce((a, r) => a + r.y, 0) / v.length - (st.k * m + st.b0)) / (st.k * FS_M101) * 100 : 0]; });
        const o2 = api.plot(w * 0.66, h * 0.08, w * 0.3, h * 0.76, [{ pts: dev }], { xmin: 0, xmax: 5, ymin: -0.3, ymax: 0.3, xlabel: "m / kg", ylabel: api.T("偏离直线 / %FS", "off the line / %FS") }); void o2; }
      api.label(api.T("实心：加载　空心：卸载", "filled: loading  hollow: unloading"), w * 0.08, h * 0.95, css("--muted"), 11); return; }
    if (sc === "robot") { const v = [["L", 0.12], ["H", 0.08], ["R", 0.05], [api.T("综合", "combined"), RACC_M101]]; v.forEach(([n, x], i) => { api.rect(w * 0.15 + i * w * 0.18, h * 0.8 - x * h * 3, w * 0.1, x * h * 3, i === 3 ? css("--accent") : "#90a4ae", null, 3); api.label(n, w * 0.2 + i * w * 0.18, h * 0.86, css("--ink"), 12, "center"); });
      api.line(w * 0.1, h * 0.8 - 0.2 * h * 3, w * 0.9, h * 0.8 - 0.2 * h * 3, css("--red"), 2); api.label(api.T("要求 0.20 %FS", "requirement 0.20 %FS"), w * 0.75, h * 0.8 - 0.2 * h * 3 - 6, css("--red"), 11); return; }
    const o = api.plot(w * 0.1, h * 0.1, w * 0.8, h * 0.72, [{ pts: [[0, KS_M101.z], [1000, KS_M101.s]] }], { xmin: 0, xmax: 1000, ymin: 0, ymax: 2.4, xlabel: "m / g", ylabel: "U / mV" });
    api.circle(o.X(0), o.Y(KS_M101.z), 4, css("--red")); api.circle(o.X(1000), o.Y(KS_M101.s), 4, css("--red")); api.line(o.X(0), o.Y(KS_M101.r), o.X(1000), o.Y(KS_M101.r), css("--accent"), 1);
  },
});
