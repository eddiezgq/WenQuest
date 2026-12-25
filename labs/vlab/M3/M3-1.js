// M3-1 带传动的弹性滑动与效率（第 207 轮新写）。对标带传动实验台：电机—主动轮—带—从动轮—磁粉制动器，测两轮转速和转矩。
// 欧拉公式：F1/F2 = e^{fα}（α 为小轮包角）。最大有效拉力 Fe_max = 2F0(q − 1)/(q + 1)，q = e^{fα}。V 带用当量摩擦系数 fv = f/sin(φ/2)，φ = 40°。
// 弹性滑动：ε = Fe/(EA)（紧边、松边伸长之差），平带 EA = 30 000 N，V 带 40 000 N（示例值）。Fe > Fe_max 后打滑：ε 急增、从动轮转速抖动。
// 损失：折算到带上的损失力 Fl = 3 N + 0.01·F0（弯曲、轴承），效率 η = Fe(1 − ε)/(Fe + Fl)（两轮直径相等时）。摩擦系数 f = 0.30（示例值）。
const BELT_M31 = {
  bench: { d1: 100, d2: 100, a: 500, f0: 300 },
  robot: { d1: 125, d2: 250, a: 450, f0: 300, belt: 1, T: 40 },
  life: { d1: 60, d2: 300, a: 400, f0: 150, belt: 0 },
};
const fEq_M31 = (belt) => (belt ? 0.30 / Math.sin(20 * Math.PI / 180) : 0.30);
function geo_M31(sc) { const g = BELT_M31[sc]; return { ...g, alpha: Math.PI - (g.d2 - g.d1) / g.a }; }
function femax_M31(sc, belt, F0) { const g = geo_M31(sc), q = Math.exp(fEq_M31(belt) * g.alpha); return 2 * F0 * (q - 1) / (q + 1); }
function run_M31(sc, belt, F0, T2) {           // T2：从动轮上的负载转矩 N·m
  const g = geo_M31(sc), Fe = 2 * T2 / (g.d2 / 1000), Fm = femax_M31(sc, belt, F0), EA = belt ? 40000 : 30000;
  const el = Math.min(Fe, Fm) / EA, slip = Fe > Fm;
  const eps = Math.min(0.9, el + (slip ? 0.15 * (Fe / Fm - 1) + 0.02 : 0));
  const Fl = 3 + 0.01 * F0, i = g.d2 / g.d1, n1 = 1450, n2 = n1 / i * (1 - eps);
  const T1 = (Fe + Fl) * g.d1 / 2000, eta = Fe > 0 ? T2 * n2 / (T1 * n1) : 0;
  const q = Math.exp(fEq_M31(belt) * g.alpha), F1 = F0 + Math.min(Fe, Fm) / 2, F2 = Math.max(0, F0 - Math.min(Fe, Fm) / 2);
  return { Fe, Fm, eps, slip, n1, n2, T1, eta, F1, F2, q, alpha: g.alpha };
}
const T2max_M31 = (sc, belt, F0) => femax_M31(sc, belt, F0) * geo_M31(sc).d2 / 2000;
const F0min_M31 = (() => { const g = geo_M31("robot"), q = Math.exp(fEq_M31(1) * g.alpha), Fe = 2 * BELT_M31.robot.T / (g.d1 / 1000); return 1.25 * Fe * (q + 1) / (2 * (q - 1)); })();
const rec_M31 = [];

WQ.lab({
  title: ["M3-1 带传动的弹性滑动与效率", "M3-1 Elastic slip and efficiency of a belt drive"],
  goal: ["加大负载，测弹性滑动率和效率怎样变化，找出打滑的起点，与欧拉公式比较；比较平带和 V 带；按不打滑的要求定初拉力。",
         "Increase the load, measure how elastic slip and efficiency change, find the onset of gross slip and compare with Euler's formula; compare flat and V belts; set the initial tension so the belt does not slip."],
  scenes: [
    { id: "bench", name: ["带传动实验台", "Belt drive test rig"], hide: [],
      problem: { title: ["实验台：两轮直径都是 100 mm", "Test rig: both pulleys 100 mm"],
                 text: ["电机带动主动轮，磁粉制动器给从动轮加负载。初拉力 F0 由砝码张紧，测两轮转速和转矩。", "A motor drives one pulley; a magnetic-powder brake loads the other. Initial tension F0 is set by a weight; speeds and torques of both pulleys are measured."] } },
    { id: "robot", robot: true, name: ["码垛机器人腰部 V 带", "V belt in a palletizing robot's waist"], hide: ["belt", "T2"], params: { T2: { value: 80, min: 0, max: 160 }, F0: { min: 100, max: 1000, value: 300 } },
      problem: { title: ["机器人问题：急停时带不能打滑", "Robot problem: the belt must not slip in an emergency stop"],
                 text: ["码垛机器人腰部电机经 V 带（小轮 125 mm、大轮 250 mm、中心距 450 mm）带动减速器。最大工况时小轮要传 40 N·m。取打滑安全系数 1.25，初拉力最少要多大？", "A palletizer's waist motor drives the gearbox through a V belt (125 mm and 250 mm pulleys, 450 mm centres). The small pulley must transmit 40 N·m at most. With a slip safety factor of 1.25, what is the least initial tension?"] } },
    { id: "life", name: ["洗衣机甩干打滑", "Washing machine belt slips"], hide: ["belt"], params: { F0: { value: 150 } },
      problem: { title: ["生活中的例子：衣服塞太多，电机响、滚筒不转", "Everyday example: overloaded drum, motor hums, drum stalls"],
                 text: ["洗衣机电机小轮 60 mm，滚筒大轮 300 mm，中心距 400 mm（按平带简化）。小轮包角只有约 146°。滚筒上负载转矩加到多大会打滑？", "A washer's 60 mm motor pulley drives a 300 mm drum pulley at 400 mm centres (simplified as a flat belt); the small pulley's wrap is only about 146°. At what drum torque does the belt slip?"] } },
  ],
  params: [
    { id: "belt", name: ["带型：0 平带 / 1 V 带", "Belt: 0 flat / 1 V"], min: 0, max: 1, step: 1, value: 0, unit: "", digits: 0 },
    { id: "F0", name: ["初拉力 F0", "Initial tension F0"], min: 50, max: 600, step: 1, value: 300, unit: "N", digits: 0 },
    { id: "T2", name: ["从动轮负载转矩 T2", "Load torque T2"], min: 0, max: 35, step: 0.1, value: 2, unit: "N·m", digits: 1 },
  ],
  buttons: [{ id: "rec", name: ["记录这一点", "Record this point"], primary: true }, { id: "onset", name: ["这里开始打滑（提交 T2）", "Slip starts here (submit T2)"] }, { id: "f0", name: ["提交初拉力", "Submit F0"] }],
  tasks: [
    { id: "flat", text: ["实验台平带，F0 = 300 N：T2 从小往大加，每次记录滑动率和效率，找出刚开始打滑的 T2，提交（相差 5% 以内）。与欧拉公式算的值比较。", "Rig, flat belt, F0 = 300 N: raise T2, recording slip and efficiency, find where gross slip starts and submit (within 5%). Compare with Euler's formula."],
      demo: { scene: "bench", set: { belt: 0, F0: 300, T2: +T2max_M31("bench", 0, 300).toFixed(1) }, press: ["rec", "onset"], wait: 1 } },
    { id: "vbelt", text: ["实验台换 V 带，F0 不变，重复，提交打滑起点。为什么 V 带能传的大得多？", "Switch to the V belt with the same F0, repeat and submit the slip onset. Why can a V belt carry so much more?"],
      demo: { scene: "bench", set: { belt: 1, F0: 300, T2: +T2max_M31("bench", 1, 300).toFixed(1) }, press: ["rec", "onset"], wait: 1 } },
    { id: "robot", robot: true, text: ["码垛机器人：按 40 N·m、安全系数 1.25，求最小初拉力，调好后提交（不小于所需值，且多出不超过 3%）。", "Palletizer: for 40 N·m with safety factor 1.25 find the least F0, set it and submit (not below the need, at most 3% above)."],
      demo: { scene: "robot", set: { F0: Math.ceil(F0min_M31) }, press: ["f0"], wait: 1 } },
    { id: "washer", text: ["洗衣机：F0 = 150 N，加大滚筒负载，找出打滑起点，提交（相差 5% 以内）。小轮包角对它有什么影响？", "Washer: F0 = 150 N; raise the drum load, find the slip onset and submit (within 5%). How does the small-pulley wrap matter?"],
      demo: { scene: "life", set: { F0: 150, T2: +T2max_M31("life", 0, 150).toFixed(1) }, press: ["rec", "onset"], wait: 1 } },
  ],
  think: ["弹性滑动和打滑有什么区别？哪个能避免，哪个不能？效率为什么在接近打滑时最高，但设计时不能工作在那里？初拉力太大有什么坏处？", "How does elastic slip differ from gross slip, and which can be avoided? Why is efficiency highest near slip, yet a design must not run there? What is wrong with too much initial tension?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p, sc = api.scene, belt = sc === "bench" ? p.belt : BELT_M31[sc].belt, r = run_M31(sc, belt, p.F0, p.T2);
    if (id === "rec") { rec_M31.push({ sc, belt, F0: p.F0, T2: p.T2, eps: r.eps, eta: r.eta, slip: r.slip }); s.msg = api.T("已记录。", "Recorded."); }
    if (id === "onset") {
      if (sc === "robot") { s.msg = api.T("这个场景求初拉力。", "Here you find F0."); return; }
      const want = T2max_M31(sc, belt, p.F0), ok = Math.abs(p.T2 / want - 1) <= 0.05;
      if (sc === "bench" && p.F0 !== 300) { s.msg = api.T("请用 F0 = 300 N。", "Use F0 = 300 N."); return; }
      if (sc === "life" && p.F0 !== 150) { s.msg = api.T("请用 F0 = 150 N。", "Use F0 = 150 N."); return; }
      if (ok) { api.done(sc === "life" ? "washer" : belt ? "vbelt" : "flat"); s.msg = api.T(`对了：打滑起点约 ${want.toFixed(1)} N·m。`, `Correct: slip starts near ${want.toFixed(1)} N·m.`); }
      else s.msg = api.T("不对：看滑动率在哪里突然变大。", "Not quite: look where the slip suddenly jumps.");
    }
    if (id === "f0" && sc === "robot") {
      if (p.F0 >= F0min_M31 && p.F0 <= F0min_M31 * 1.03) { api.done("robot"); s.msg = api.T(`对了：最小初拉力约 ${F0min_M31.toFixed(0)} N。`, `Correct: least F0 is about ${F0min_M31.toFixed(0)} N.`); }
      else s.msg = p.F0 < F0min_M31 ? api.T("太小：急停时会打滑。", "Too small: it slips in an emergency stop.") : api.T("够了，但太大：轴和轴承受力大、带寿命短。", "Enough, but too large: shaft and bearing loads rise and belt life falls.");
    }
  },
  results(api) { const o = {}; rec_M31.filter((q) => q.sc === api.scene).slice(-8).forEach((q, i) => { o[`b${i + 1}`] = q.belt ? "V" : "平"; o[`T${i + 1}`] = q.T2.toFixed(1); o[`e${i + 1}`] = (q.eps * 100).toFixed(2); o[`h${i + 1}`] = (q.eta * 100).toFixed(1); o[`s${i + 1}`] = q.slip ? "打滑" : "正常"; }); return o; },
  readouts(api, s) {
    const p = api.p, sc = api.scene, belt = sc === "bench" ? p.belt : BELT_M31[sc].belt, r = run_M31(sc, belt, p.F0, p.T2), f = api.fmt, jit = r.slip ? (Math.random() - 0.5) * 60 : 0;
    const rows = [[["小轮包角", "Small-pulley wrap"], `${f(r.alpha * 180 / Math.PI, 1)}°`], [["转速 n1 / n2", "Speeds n1 / n2"], `${f(r.n1, 0)} / ${f(r.n2 + jit, 0)} r/min`], [["转矩 T1 / T2", "Torques T1 / T2"], `${f(r.T1, 2)} / ${f(p.T2, 2)} N·m`],
      [["滑动率 ε", "Slip ε"], `${f(r.eps * 100, 2)} %`], [["效率 η", "Efficiency η"], `${f(r.eta * 100, 1)} %`], [["状态", "State"], r.slip ? api.T("打滑！", "slipping!") : api.T("正常", "normal")]];
    if (sc === "robot") rows.push([["小轮要传的转矩", "Small-pulley torque"], "40 N·m"], [["打滑安全系数 Fe_max/Fe", "Slip margin Fe_max/Fe"], f(r.Fm / r.Fe, 2)]);
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api) {
    const { w, h } = api, css = api.css, p = api.p, sc = api.scene, belt = sc === "bench" ? p.belt : BELT_M31[sc].belt, r = run_M31(sc, belt, p.F0, p.T2), g = BELT_M31[sc];
    const k = Math.min(w * 0.45 / (g.a + g.d2), h * 0.6 / g.d2) * 1.1, cx1 = w * 0.06 + g.d1 / 2 * k + 10, cy = h * 0.42, cx2 = cx1 + g.a * k, R1 = g.d1 / 2 * k, R2 = g.d2 / 2 * k;
    const lw = (F) => 1 + 6 * F / Math.max(1, p.F0 * 1.8);
    api.line(cx1, cy - R1, cx2, cy - R2, css("--red"), lw(r.F1)); api.line(cx1, cy + R1, cx2, cy + R2, css("--accent"), lw(r.F2));
    api.circle(cx1, cy, R1, "#cfd8dc", css("--ink")); api.circle(cx2, cy, R2, "#cfd8dc", css("--ink"));
    api.label(api.T("紧边 F1", "tight F1"), (cx1 + cx2) / 2, cy - Math.max(R1, R2) - 10, css("--red"), 11, "center"); api.label(api.T("松边 F2", "slack F2"), (cx1 + cx2) / 2, cy + Math.max(R1, R2) + 18, css("--accent"), 11, "center");
    if (r.slip) api.label(api.T("打滑", "SLIP"), cx1, cy + 4, css("--red"), 13, "center");
    const pts = rec_M31.filter((q) => q.sc === sc && q.belt === belt).map((q) => [q.T2, q.eps * 100]), pe = rec_M31.filter((q) => q.sc === sc && q.belt === belt).map((q) => [q.T2, q.eta * 100]);
    const xmax = sc === "robot" ? 160 : 35;
    const o = api.plot(w * 0.6, h * 0.08, w * 0.36, h * 0.36, [{ pts: [] }], { xmin: 0, xmax, ymin: 0, ymax: 5, xlabel: "T2 / N·m", ylabel: "ε / %" });
    pts.forEach((q) => api.circle(o.X(q[0]), o.Y(Math.min(5, q[1])), 3.5, css("--red")));
    const o2 = api.plot(w * 0.6, h * 0.56, w * 0.36, h * 0.34, [{ pts: [] }], { xmin: 0, xmax, ymin: 0, ymax: 100, xlabel: "T2 / N·m", ylabel: "η / %" });
    pe.forEach((q) => api.circle(o2.X(q[0]), o2.Y(Math.max(0, q[1])), 3.5, css("--accent")));
  },
});
