// J5-3 日光灯电路与功率因数（第 207 轮新写）。
// 220 V、50 Hz。日光灯管看作电阻 291.6 Ω（40 W、管压 108 V），镇流器电感 1.60 H、线圈电阻 25 Ω；并联电容 C 提高功率因数。
// 机器人工作站单相负载等效为 R-L：1.50 kW、功率因数 0.72。表：电压读到 0.1 V，电流读到 0.001 A，功率读到 0.1 W。
const U_J53 = 220, W_J53 = 2 * Math.PI * 50;
const LOAD_J53 = {
  life: { R: 291.6 + 25, X: W_J53 * 1.60 },
  robot: (() => { const P = 1500, pf = 0.72, S = P / pf, Z = U_J53 * U_J53 / S; return { R: Z * pf, X: Z * Math.sqrt(1 - pf * pf) }; })(),
};
function meas_J53(sc, CuF) {
  const L = LOAD_J53[sc], Z2 = L.R * L.R + L.X * L.X, Gr = L.R / Z2, Bl = L.X / Z2, Bc = W_J53 * CuF * 1e-6;
  const I = U_J53 * Math.hypot(Gr, Bl - Bc), P = U_J53 * U_J53 * Gr, IL = U_J53 / Math.sqrt(Z2), IC = U_J53 * Bc;
  return { I, P, IL, IC, pf: P / (U_J53 * I), lead: Bc > Bl };
}
const cNeed_J53 = (sc, pf2) => { const L = LOAD_J53[sc], Z2 = L.R * L.R + L.X * L.X, Bl = L.X / Z2, Gr = L.R / Z2; return (Bl - Gr * Math.tan(Math.acos(pf2))) / W_J53 * 1e6; };
const rec_J53 = { life: [], robot: [] };

WQ.lab({
  title: ["J5-3 日光灯电路与功率因数", "J5-3 Fluorescent-lamp circuit and power factor"],
  goal: ["测日光灯电路的电压、电流、功率，算功率因数；并联电容提高功率因数，看总电流怎样变，算出补偿到 0.95 所需的电容。",
         "Measure the voltage, current and power of a fluorescent-lamp circuit and find its power factor; add a parallel capacitor, watch the total current, and compute the capacitance for a power factor of 0.95."],
  scenes: [
    { id: "life", name: ["教室的日光灯", "Classroom fluorescent lamp"], hide: ["Cr"],
      problem: { title: ["生活中的例子：日光灯为什么要配电容", "Everyday example: why fluorescent lamps get a capacitor"],
                 text: ["日光灯的镇流器是个大电感，电流落后电压，功率因数只有 0.5 左右。供电线路要多送一倍的电流，线损也大。", "A fluorescent lamp's ballast is a large inductor; current lags voltage and the power factor is only about 0.5, so the line carries twice the current and wastes more."] } },
    { id: "robot", robot: true, name: ["机器人工作站", "Robot cell"], hide: ["C", "pfin"], params: { Cr: { value: 0 } },
      problem: { title: ["机器人问题：工作站的功率因数补偿", "Robot problem: power-factor correction for a robot cell"],
                 text: ["一个机器人工作站的单相负载（伺服电源、风机、气泵）共 1.5 kW、功率因数 0.72，供电部门要求不低于 0.95。并联多大的电容？", "A robot cell's single-phase load (servo supplies, fans, compressor) is 1.5 kW at power factor 0.72; the utility requires at least 0.95. What parallel capacitor is needed?"] } },
  ],
  params: [
    { id: "C", name: ["并联电容 C", "Parallel C"], min: 0, max: 10, step: 0.01, value: 0, unit: "μF", digits: 2 },
    { id: "Cr", name: ["并联电容 C", "Parallel C"], min: 0, max: 100, step: 0.1, value: 0, unit: "μF", digits: 1 },
    { id: "pfin", name: ["你算出的功率因数（不接电容）", "Your power factor (no capacitor)"], min: 0, max: 1, step: 0.001, value: 0, unit: "", digits: 3 },
  ],
  buttons: [{ id: "rec", name: ["记录这组读数", "Record these readings"], primary: true }, { id: "sweep", name: ["C 取一组值各测一次", "Readings for a set of C"] }, { id: "submit", name: ["提交", "Submit"] }],
  tasks: [
    { id: "pf", text: ["日光灯：不接电容，读 U、I、P，算 cos φ = P/(UI) 并提交（相差 0.01 以内）。", "Lamp: with no capacitor read U, I, P, compute cos φ = P/(UI) and submit (within 0.01)."],
      demo: { scene: "life", set: { C: 0, pfin: 0.533 }, press: ["rec", "submit"], wait: 1 } },
    { id: "curve", text: ["日光灯：C 从 0 加到 8 μF 测一组，画总电流 I–C 曲线，找出 I 最小处；再把 C 调到功率因数 0.95（仍是感性）附近并记录。", "Lamp: take readings for C from 0 to 8 μF, plot total current against C and find its minimum; then set C near power factor 0.95 (still lagging) and record."],
      demo: { scene: "life", set: { C: 3.6 }, press: ["sweep", "rec"], wait: 1 } },
    { id: "robot", robot: true, text: ["工作站：由 C = P(tan φ1 − tan φ2)/(ωU²) 算出补偿到 0.95 的电容，调好后记录（功率因数在 0.94–0.97 之间、仍是感性）。", "Robot cell: compute C = P(tan φ1 − tan φ2)/(ωU²) for 0.95, set it and record (power factor 0.94–0.97, still lagging)."],
      demo: { scene: "robot", set: { Cr: 62.7 }, press: ["rec"], wait: 1 } },
  ],
  think: ["并联电容后有功功率变不变？为什么一般不补偿到 1，更不过补偿？电容接在灯管两端行不行？", "Does real power change after adding the capacitor? Why not correct to 1, let alone over-correct? Could the capacitor go across the tube instead?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const sc = api.scene, C = sc === "life" ? api.p.C : api.p.Cr, r = rec_J53[sc];
    if (id === "rec") {
      const m = meas_J53(sc, C); r.push([C, m.I, m.P, m.pf, m.lead]); s.msg = api.T("已记录。", "Recorded.");
      if (sc === "life" && C > 0 && m.pf >= 0.94 && m.pf <= 0.97 && !m.lead && r.length >= 5) api.done("curve");
      if (sc === "robot" && m.pf >= 0.94 && m.pf <= 0.97 && !m.lead) api.done("robot");
    }
    if (id === "sweep") for (let c = 0; c <= 8; c += 1) { const m = meas_J53(sc, c * (sc === "life" ? 1 : 10)); r.push([c * (sc === "life" ? 1 : 10), m.I, m.P, m.pf, m.lead]); }
    if (id === "submit") {
      if (sc !== "life") { s.msg = api.T("工作站这一题用“记录”。", "Use “record” for the robot cell."); return; }
      const pf0 = meas_J53("life", 0).pf;
      if (!r.some((q) => q[0] === 0)) { s.msg = api.T("先在不接电容时记录一次。", "Record once with no capacitor first."); return; }
      if (Math.abs(api.p.pfin - pf0) <= 0.01) { api.done("pf"); s.msg = api.T("对了。", "Correct."); } else s.msg = api.T("不对：cos φ = P/(UI)。", "Not quite: cos φ = P/(UI).");
    }
  },
  results(api) { const o = {}; rec_J53[api.scene].slice(-9).forEach(([C, I, P, pf], i) => { o[`C${i + 1}`] = C.toFixed(api.scene === "life" ? 2 : 1); o[`I${i + 1}`] = I.toFixed(3); o[`P${i + 1}`] = P.toFixed(1); o[`pf${i + 1}`] = pf.toFixed(3); }); return o; },
  readouts(api, s) {
    const sc = api.scene, C = sc === "life" ? api.p.C : api.p.Cr, m = meas_J53(sc, C), f = api.fmt;
    const rows = [[["电压 U", "Voltage U"], "220.0 V"], [["总电流 I", "Total current I"], `${f(m.I, 3)} A`], [["功率 P", "Power P"], `${f(m.P, 1)} W`],
                  [["负载支路电流 / 电容电流", "Load branch / capacitor current"], `${f(m.IL, 3)} / ${f(m.IC, 3)} A`]];
    if (sc === "robot" || rec_J53[sc].length) rows.push([["功率因数表", "Power-factor meter"], `${f(m.pf, 3)} ${m.lead ? api.T("（容性）", "(leading)") : api.T("（感性）", "(lagging)")}`]);
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api) {
    const { w, h } = api, css = api.css, sc = api.scene, C = sc === "life" ? api.p.C : api.p.Cr, m = meas_J53(sc, C);
    // 相量图：U 水平，I_L 落后，I_C 超前 90°，I = I_L + I_C
    const cx = w * 0.12, cy = h * 0.5, L = LOAD_J53[sc], ph = Math.atan2(L.X, L.R), sc0 = w * 0.3 / Math.max(m.IL, 0.001);
    api.arrow(cx, cy, cx + w * 0.34, cy, css("--ink"), 2); api.label("U", cx + w * 0.34 + 6, cy + 4, css("--ink"), 13);
    const ILx = m.IL * Math.cos(ph) * sc0, ILy = m.IL * Math.sin(ph) * sc0;
    api.arrow(cx, cy, cx + ILx, cy + ILy, css("--accent"), 3); api.label("I_L", cx + ILx + 6, cy + ILy + 4, css("--accent"), 12);
    if (m.IC > 0) { api.arrow(cx + ILx, cy + ILy, cx + ILx, cy + ILy - m.IC * sc0, "#2e7d32", 3); api.label("I_C", cx + ILx + 6, cy + ILy - m.IC * sc0 / 2, "#2e7d32", 12); }
    api.arrow(cx, cy, cx + ILx, cy + ILy - m.IC * sc0, css("--red"), 3); api.label("I", cx + ILx / 2 - 14, cy + (ILy - m.IC * sc0) / 2, css("--red"), 13);
    api.label(api.T("相量图", "phasor diagram"), cx, h * 0.12, css("--muted"), 12);
    const r = rec_J53[sc];
    if (r.length) {
      const xmax = sc === "life" ? 8 : 80, pts = r.map((q) => [q[0], q[1]]).sort((a, b) => a[0] - b[0]);
      const o = api.plot(w * 0.58, h * 0.1, w * 0.38, h * 0.7, [{ pts }], { xmin: 0, xmax, ymin: 0, ymax: Math.max(...pts.map((q) => q[1])) * 1.2, xlabel: "C / μF", ylabel: "I / A" });
      pts.forEach((q) => api.circle(o.X(q[0]), o.Y(q[1]), 3.5, css("--accent")));
    }
  },
});
