// M10-2 应变片测力（第 207 轮新写）。对标应变片实验台：铝合金悬臂梁上下表面各贴两片应变片，可接成 1/4 桥、半桥、全桥，用应变仪读电桥输出。
// 悬臂梁贴片处应变 ε = 6FL/(Ebh²)；电桥输出 U = (K/4)·Ub·(ε1 − ε2 + ε3 − ε4)：1/4 桥 n = 1、半桥（上拉下压，相邻臂）n = 2、全桥 n = 4。
// 温度：应变片的视应变约 10 με/°C（示例值），1/4 桥直接读进去，半桥、全桥相邻臂同时变化而抵消。
// 梁：L = 200 mm（加载点到贴片中心）、b = 20 mm、h = 5 mm、E = 70 GPa；K = 2.00、Ub = 5 V（示例值）。读数噪声 ±0.002 mV（固定种子）。
const BM_M102 = { L: 200, b: 20, h: 5, E: 70000, K: 2, Ub: 5 }, NB_M102 = [1, 2, 4];
const eps_M102 = (F) => 6 * F * BM_M102.L / (BM_M102.E * BM_M102.b * BM_M102.h ** 2);
function nz_M102(a, b) { const x = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return 2 * (x - Math.floor(x)) - 1; }
const U_M102 = (F, br, dT) => BM_M102.K / 4 * BM_M102.Ub * (NB_M102[br] * eps_M102(F) + (br === 0 ? 10e-6 * dT : 0)) * 1000 + 0.002 * nz_M102(F + br * 7, dT);
const FX_M102 = 37.5;
const TQ_M102 = { k: 0.8, T: 100, Ub: 5, U: 2.4 }, TQV_M102 = TQ_M102.U / (TQ_M102.k * TQ_M102.Ub) * TQ_M102.T;
const PW_M102 = { T: 30, n: 90 }, PWV_M102 = PW_M102.T * PW_M102.n * 2 * Math.PI / 60;
const rec_M102 = [];

WQ.lab({
  title: ["M10-2 应变片测力", "M10-2 Measuring force with strain gauges"],
  goal: ["用悬臂梁上的应变片测力：由电桥输出求应变和力；比较 1/4 桥、半桥、全桥的灵敏度和温度补偿；算机器人关节力矩传感器和自行车功率计的读数。",
         "Measure force with strain gauges on a cantilever: get strain and force from the bridge output; compare quarter, half and full bridges for sensitivity and temperature compensation; read a robot joint torque sensor and a bicycle power meter."],
  scenes: [
    { id: "bench", name: ["悬臂梁应变片", "Strain-gauged cantilever"], hide: ["Tin", "Pin"],
      problem: { title: ["实验台：铝梁上下各贴两片应变片", "Test rig: two gauges on top and two underneath an aluminium beam"],
                 text: ["梁长 200 mm（加载点到贴片）、宽 20、厚 5，E = 70 GPa，K = 2.00，桥压 5 V。砝码盒里有一个没标质量的砝码，挂上去读电桥输出，算出它的重力。", "Beam 200 mm (load to gauges), 20 wide, 5 thick, E = 70 GPa, K = 2.00, 5 V excitation. One weight in the box is unmarked: hang it, read the bridge and work out its weight."] } },
    { id: "robot", robot: true, name: ["关节力矩传感器", "Joint torque sensor"], hide: ["br", "F", "dT", "Fin", "Pin"],
      problem: { title: ["机器人问题：协作机器人关节里的力矩传感器", "Robot problem: the torque sensor in a cobot joint"],
                 text: ["关节力矩传感器是辐条式弹性体加全桥应变片，标定系数 0.8 mV/V 对应 100 N·m，桥压 5 V。碰撞检测时读到 2.4 mV，关节力矩多大？", "The joint torque sensor is a spoked flexure with a full bridge, calibrated at 0.8 mV/V for 100 N·m, 5 V excitation. During collision detection it reads 2.4 mV. What is the joint torque?"] } },
    { id: "life", name: ["自行车功率计", "Bicycle power meter"], hide: ["br", "F", "dT", "Fin", "Tin"],
      problem: { title: ["生活中的例子：曲柄上的应变片算出骑行功率", "Everyday example: strain gauges on a crank give riding power"],
                 text: ["功率计在曲柄上贴应变片测踩踏力矩，平均 30 N·m，踏频 90 r/min。骑行功率多少瓦？", "The power meter measures pedalling torque with gauges on the crank: 30 N·m average at 90 r/min cadence. How many watts?"] } },
  ],
  params: [
    { id: "br", name: ["接法：0 1/4 桥 / 1 半桥 / 2 全桥", "Bridge: 0 quarter / 1 half / 2 full"], min: 0, max: 2, step: 1, value: 0, unit: "", digits: 0 },
    { id: "F", name: ["标准砝码重力", "Standard load"], min: 0, max: 100, step: 5, value: 0, unit: "N", digits: 0 },
    { id: "dT", name: ["环境温度变化", "Temperature change"], min: 0, max: 30, step: 1, value: 0, unit: "°C", digits: 0 },
    { id: "Fin", name: ["你算出的未知力", "Your unknown force"], min: 0, max: 100, step: 0.1, value: 0, unit: "N", digits: 1 },
    { id: "Tin", name: ["你算出的关节力矩", "Your joint torque"], min: 0, max: 100, step: 0.1, value: 0, unit: "N·m", digits: 1 },
    { id: "Pin", name: ["你算出的功率", "Your power"], min: 0, max: 600, step: 1, value: 0, unit: "W", digits: 0 },
  ],
  buttons: [{ id: "rec", name: ["记录读数", "Record reading"], primary: true }, { id: "unk", name: ["挂未知砝码并读数", "Hang the unknown weight"] }, { id: "sub", name: ["提交", "Submit"] }],
  tasks: [
    { id: "unknown", text: ["1/4 桥：挂未知砝码读输出，按 ε = 4U/(K·Ub) 和 F = Ebh²ε/(6L) 算力，提交（差 1% 以内）。也可以先用标准砝码做一条标定线来比。", "Quarter bridge: hang the unknown weight, use ε = 4U/(K·Ub) and F = Ebh²ε/(6L) and submit the force (within 1%). You may first draw a calibration line with standard weights."],
      demo: { scene: "bench", set: { br: 0, dT: 0, Fin: FX_M102 }, press: ["unk", "sub"], wait: 1 } },
    { id: "temp", text: ["温度补偿：不挂砝码，在温度变化 0 和 20 °C 各记一次读数，找一种接法让零点漂移小于 0.01 mV（1/4 桥漂多少？）。", "Temperature compensation: with no load, record at 0 and 20 °C; find a bridge whose zero drifts less than 0.01 mV (how far does the quarter bridge drift?)."],
      demo: { scene: "bench", set: {}, press: [], steps: [{ set: { br: 1, F: 0, dT: 0 }, press: ["rec"] }, { set: { dT: 20 }, press: ["rec"] }], wait: 1 } },
    { id: "torque", robot: true, text: ["关节力矩传感器：算力矩，提交（差 0.5 N·m 以内）。", "Joint torque sensor: compute the torque and submit (within 0.5 N·m)."],
      demo: { scene: "robot", set: { Tin: +TQV_M102.toFixed(1) }, press: ["sub"], wait: 1 } },
    { id: "power", text: ["功率计：P = Tω，提交（差 2 W 以内）。", "Power meter: P = Tω; submit (within 2 W)."],
      demo: { scene: "life", set: { Pin: Math.round(PWV_M102) }, press: ["sub"], wait: 1 } },
  ],
  think: ["半桥为什么既能提高灵敏度又能补偿温度？全桥还能消除什么干扰（如拉伸、弯曲耦合）？力矩传感器为什么不用 1/4 桥？", "Why does a half bridge both raise sensitivity and cancel temperature? What else does a full bridge reject (axial load, bending coupling)? Why would a torque sensor never use a quarter bridge?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p, sc = api.scene;
    if (id === "rec" && sc === "bench") { const U = U_M102(p.F, p.br, p.dT); rec_M102.push({ br: p.br, F: p.F, dT: p.dT, U }); s.msg = api.T(`记下 ${U.toFixed(3)} mV`, `recorded ${U.toFixed(3)} mV`);
      [1, 2].forEach((b) => { const a = rec_M102.find((r) => r.br === b && r.F === 0 && r.dT === 0), c = rec_M102.find((r) => r.br === b && r.F === 0 && r.dT === 20); if (a && c && Math.abs(c.U - a.U) < 0.01) api.done("temp"); }); }
    if (id === "unk" && sc === "bench") { s.unk = U_M102(FX_M102, p.br, p.dT); s.unkBr = p.br; s.msg = api.T(`未知砝码：${s.unk.toFixed(3)} mV`, `unknown weight: ${s.unk.toFixed(3)} mV`); }
    if (id === "sub") {
      if (sc === "bench") { if (s.unk == null) { s.msg = api.T("先挂未知砝码读数。", "Hang the unknown weight first."); return; } if (Math.abs(p.Fin / FX_M102 - 1) <= 0.01) { api.done("unknown"); s.msg = api.T(`对了：约 ${FX_M102} N。`, `Correct: about ${FX_M102} N.`); } else s.msg = api.T("不对：注意接法的桥臂数 n。", "Not quite: mind the number of active arms n."); }
      if (sc === "robot") { if (Math.abs(p.Tin - TQV_M102) <= 0.5) { api.done("torque"); s.msg = api.T(`对了：${TQV_M102.toFixed(1)} N·m。`, `Correct: ${TQV_M102.toFixed(1)} N·m.`); } else s.msg = api.T("不对：T = U/(k·Ub) × 100 N·m。", "Not quite: T = U/(k·Ub) × 100 N·m."); }
      if (sc === "life") { if (Math.abs(p.Pin - PWV_M102) <= 2) { api.done("power"); s.msg = api.T(`对了：约 ${PWV_M102.toFixed(0)} W。`, `Correct: about ${PWV_M102.toFixed(0)} W.`); } else s.msg = api.T("不对：ω = 2πn/60。", "Not quite: ω = 2πn/60."); }
    }
  },
  results() { const o = {}; rec_M102.slice(-10).forEach((r, i) => { o[`b${i + 1}`] = ["1/4", "半桥", "全桥"][r.br]; o[`F${i + 1}`] = String(r.F); o[`t${i + 1}`] = String(r.dT); o[`U${i + 1}`] = r.U.toFixed(3); }); return o; },
  readouts(api, s) {
    const p = api.p, sc = api.scene, f = api.fmt, rows = [];
    if (sc === "bench") rows.push([["电桥输出", "Bridge output"], `${f(U_M102(p.F, p.br, p.dT), 3)} mV`]);
    if (sc === "bench" && s.unk != null) rows.push([["未知砝码读数", "Unknown-weight reading"], `${f(s.unk, 3)} mV（${["1/4 桥", "半桥", "全桥"][s.unkBr]}）`]);
    if (sc === "robot") rows.push([["读数 / 标定系数 / 桥压", "Reading / calibration / excitation"], "2.4 mV / 0.8 mV/V @ 100 N·m / 5 V"]);
    if (sc === "life") rows.push([["平均力矩 / 踏频", "Mean torque / cadence"], "30 N·m / 90 r/min"]);
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api) {
    const { w, h } = api, css = api.css, p = api.p, sc = api.scene;
    if (sc !== "bench") { const cx = w * 0.35, cy = h * 0.5, R = Math.min(w, h) * 0.28;
      if (sc === "robot") { api.circle(cx, cy, R, "#cfd8dc", css("--ink")); api.circle(cx, cy, R * 0.3, "#eceff1", css("--ink")); for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; api.line(cx + R * 0.3 * Math.cos(a), cy + R * 0.3 * Math.sin(a), cx + R * Math.cos(a), cy + R * Math.sin(a), css("--ink"), 10); api.rect(cx + R * 0.6 * Math.cos(a) - 6, cy + R * 0.6 * Math.sin(a) - 6, 12, 12, "#ef6c00", null, 2); } api.label(api.T("辐条上的应变片", "gauges on the spokes"), cx - R, cy + R + 20, css("--muted"), 11); }
      else { api.circle(cx, cy, R * 0.25, "#cfd8dc", css("--ink")); api.line(cx, cy, cx + R, cy - R * 0.4, css("--ink"), 12); api.rect(cx + R * 0.4 - 8, cy - R * 0.16 - 14, 16, 10, "#ef6c00", null, 2); api.label(api.T("曲柄上的应变片", "gauge on the crank"), cx, cy + R * 0.5, css("--muted"), 11); }
      return; }
    const x0 = w * 0.08, y0 = h * 0.35, L = w * 0.45, d = Math.min(30, eps_M102(p.F) * 6000);
    api.rect(x0 - 20, y0 - 50, 20, 100, "#90a4ae", css("--ink"), 0);
    const c = api.ctx; c.beginPath(); c.moveTo(x0, y0 - 6); c.quadraticCurveTo(x0 + L * 0.6, y0 - 6, x0 + L, y0 - 6 + d); c.lineTo(x0 + L, y0 + 6 + d); c.quadraticCurveTo(x0 + L * 0.6, y0 + 6, x0, y0 + 6); c.closePath(); c.fillStyle = "#cfd8dc"; c.fill(); c.strokeStyle = css("--ink"); c.stroke();
    api.rect(x0 + L * 0.15, y0 - 10, 18, 4, "#ef6c00", null, 1); api.rect(x0 + L * 0.15, y0 + 6, 18, 4, p.br ? "#ef6c00" : "#bdbdbd", null, 1);
    if (p.F > 0) { api.line(x0 + L, y0 + d, x0 + L, y0 + d + 30, css("--ink"), 1); api.rect(x0 + L - 12, y0 + d + 30, 24, 20 + p.F / 5, "#616161", null, 2); }
    api.label(api.T(["1/4 桥：只接上面一片", "半桥：上下各一片（相邻臂）", "全桥：上下各两片"][p.br], ["quarter: one top gauge", "half: one top, one bottom (adjacent arms)", "full: two top, two bottom"][p.br]), x0, h * 0.75, css("--muted"), 12);
    if (p.dT > 0) api.label(api.T(`环境升温 ${p.dT} °C`, `ambient +${p.dT} °C`), x0, h * 0.82, css("--red"), 12);
    const pts = rec_M102.filter((r) => r.br === p.br && r.dT === p.dT).map((r) => [r.F, r.U]);
    const o = api.plot(w * 0.62, h * 0.1, w * 0.34, h * 0.7, [{ pts: [] }], { xmin: 0, xmax: 100, ymin: 0, ymax: 40, xlabel: "F / N", ylabel: "U / mV" }); pts.forEach((q) => api.circle(o.X(q[0]), o.Y(Math.min(40, q[1])), 3.5, css("--red")));
  },
});
