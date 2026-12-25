// J5-1 基尔霍夫定律（第 207 轮新写）。
// 双电源三支路电路：E1—R1—A，E2—R2—A，A—R3—地。节点 A 电位 V_A 满足 (E1 − V_A)/R1 + (E2 − V_A)/R2 = V_A/R3。
// 电流表读到 0.01 mA（大电流挡 0.01 A），带 ±0.5% 以内的误差；电压表读到 0.01 V，带 ±0.3% 以内的误差（同一量每次读数相同）。
const CIR_J51 = {
  robot: { E1: 12, E2: 4, R1: 510, R2: 1000, R3: 510, k: 1000, u: "mA" },          // 示教板（机器人配电板的缩比模型）
  life: { E1: 14.2, E2: 12.6, R1: 0.05, R2: 0.10, R3: 1.20, k: 1, u: "A" },       // 汽车：发电机、蓄电池、大灯
};
const QN_J51 = [["I1", "I1"], ["I2", "I2"], ["I3", "I3"], ["U_R1", "U_R1"], ["U_R2", "U_R2"], ["U_R3", "U_R3"]];
function solve_J51(sc) {
  const c = CIR_J51[sc], V = (c.E1 / c.R1 + c.E2 / c.R2) / (1 / c.R1 + 1 / c.R2 + 1 / c.R3);
  const I1 = (c.E1 - V) / c.R1, I2 = (c.E2 - V) / c.R2, I3 = V / c.R3;
  return [I1, I2, I3, I1 * c.R1, I2 * c.R2, I3 * c.R3];
}
function h_J51(a) { const x = Math.sin(a * 51.3 + 0.9) * 43758.5453; return x - Math.floor(x); }
const read_J51 = (sc, i) => {
  const v = solve_J51(sc)[i], c = CIR_J51[sc], cur = i < 3;
  const e = 1 + (h_J51(i + (sc === "life" ? 10 : 0)) - 0.5) * (cur ? 0.01 : 0.006);
  return cur ? Math.round(v * c.k * e * 100) / 100 : Math.round(v * e * 100) / 100;
};
const rec_J51 = { robot: {}, life: {} };

WQ.lab({
  title: ["J5-1 基尔霍夫定律", "J5-1 Kirchhoff's laws"],
  goal: ["测双电源电路的各支路电流和各元件电压，验证节点电流定律和回路电压定律，学会判断电流的参考方向。",
         "Measure branch currents and element voltages in a two-source circuit, verify the current and voltage laws, and learn to work with reference directions."],
  scenes: [
    { id: "robot", robot: true, name: ["机器人配电示教板", "Robot power-distribution board"], hide: ["iin"],
      problem: { title: ["机器人问题：两路电源同时给控制器供电", "Robot problem: two supplies feeding one controller"],
                 text: ["移动机器人里主电源和备用电源经各自的线路电阻一起给控制器（等效为 R3）供电。示教板按比例缩小了这个电路：E1 = 12 V、E2 = 4 V，R1 = 510 Ω、R2 = 1 kΩ、R3 = 510 Ω。哪一路在供电，哪一路反而在被充电？",
                        "In a mobile robot the main and backup supplies feed the controller (R3) through their own wiring. The board scales this down: E1 = 12 V, E2 = 4 V, R1 = 510 Ω, R2 = 1 kΩ, R3 = 510 Ω. Which supply delivers power and which is actually being charged?"] } },
    { id: "life", name: ["汽车发电机与蓄电池", "Car alternator and battery"],
      problem: { title: ["生活中的例子：发动机运转时蓄电池在充电吗", "Everyday example: is the battery charging while the engine runs"],
                 text: ["发电机 14.2 V（内阻 0.05 Ω）、蓄电池 12.6 V（内阻 0.10 Ω）一起给大灯（1.20 Ω）供电。量出蓄电池的电流，看它是在放电还是充电。",
                        "An alternator (14.2 V, 0.05 Ω) and a battery (12.6 V, 0.10 Ω) feed the headlights (1.20 Ω). Measure the battery current: is it discharging or charging?"] } },
  ],
  params: [
    { id: "sel", name: ["测量：0 I1，1 I2，2 I3，3 U_R1，4 U_R2，5 U_R3", "Measure: 0 I1, 1 I2, 2 I3, 3 U_R1, 4 U_R2, 5 U_R3"], min: 0, max: 5, step: 1, value: 0, unit: "", digits: 0 },
    { id: "iin", name: ["你测得的蓄电池电流 I2（流出为正）", "Your battery current I2 (out of the battery +)"], min: -20, max: 20, step: 0.01, value: 0, unit: "A", digits: 2 },
  ],
  buttons: [{ id: "rec", name: ["记录这个读数", "Record this reading"], primary: true }, { id: "all", name: ["六个量各测一次", "Measure all six"] }, { id: "submit", name: ["提交 I2", "Submit I2"] }],
  tasks: [
    { id: "kcl", robot: true, text: ["示教板：测 I1、I2、I3（参考方向都指向或离开节点 A，见图），验证 I1 + I2 − I3 = 0（相差不超过读数误差）。", "Board: measure I1, I2, I3 (reference directions in the figure) and verify I1 + I2 − I3 = 0 within the meter error."],
      demo: { scene: "robot", press: ["all"], wait: 1 } },
    { id: "kvl", robot: true, text: ["示教板：测 U_R1、U_R2、U_R3，验证两个回路 E1 = U_R1 + U_R3、E2 = U_R2 + U_R3。", "Board: measure U_R1, U_R2, U_R3 and verify both loops, E1 = U_R1 + U_R3 and E2 = U_R2 + U_R3."],
      demo: { scene: "robot", press: ["all"], wait: 1 } },
    { id: "car", text: ["汽车：测出蓄电池电流 I2 并提交（带正负号，相差 3% 以内）。负号说明什么？", "Car: measure the battery current I2 and submit it with its sign (within 3%). What does a negative value mean?"],
      demo: { scene: "life", set: { iin: -6.97 }, press: ["all", "submit"], wait: 1 } },
  ],
  think: ["测出的电流为负，说明什么？示教板上 E2 是在供电还是被充电？如果把 R3 断开，三个电流会怎样变？", "What does a negative measured current mean? On the board, is E2 delivering or absorbing power? What happens to the three currents if R3 is disconnected?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const sc = api.scene, r = rec_J51[sc];
    if (id === "rec") r[api.p.sel] = read_J51(sc, api.p.sel);
    if (id === "all") for (let i = 0; i < 6; i++) r[i] = read_J51(sc, i);
    if (sc === "robot" && [0, 1, 2].every((i) => r[i] != null)) api.done("kcl");
    if (sc === "robot" && [3, 4, 5].every((i) => r[i] != null)) api.done("kvl");
    if (id === "submit") {
      if (sc !== "life") { s.msg = api.T("这一题在汽车场景里做。", "Do this in the car scene."); return; }
      if (r[1] == null) { s.msg = api.T("先量 I2。", "Measure I2 first."); return; }
      const I2 = solve_J51("life")[1];
      if (Math.abs(api.p.iin / I2 - 1) <= 0.03) { api.done("car"); s.msg = api.T("对了：负号表示电流实际流进蓄电池，它在充电。", "Correct: negative means current flows into the battery; it is charging."); }
      else s.msg = api.T("不对：注意正负号，参考方向是“从蓄电池流出”。", "Not quite: mind the sign; the reference direction is out of the battery.");
    }
  },
  results(api) { const r = rec_J51[api.scene], o = {}; QN_J51.forEach(([n], i) => { if (r[i] != null) o[n] = r[i].toFixed(2); }); return o; },
  readouts(api, s) {
    const sc = api.scene, c = CIR_J51[sc], i = api.p.sel, v = read_J51(sc, i), r = rec_J51[sc];
    const rows = [[["表的读数", "Meter reading"], `${QN_J51[i][0]} = ${v.toFixed(2)} ${i < 3 ? c.u : "V"}`]];
    const got = QN_J51.map(([n], k) => (r[k] != null ? `${n} ${r[k].toFixed(2)}` : null)).filter(Boolean);
    if (got.length) rows.push([["已记录", "Recorded"], got.join("；")]);
    if ([0, 1, 2].every((k) => r[k] != null)) rows.push([["I1 + I2 − I3", "I1 + I2 − I3"], `${(r[0] + r[1] - r[2]).toFixed(2)} ${c.u}`]);
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api) {
    const { w, h } = api, css = api.css, sc = api.scene, c = CIR_J51[sc], sel = api.p.sel;
    const x1 = w * 0.12, x2 = w * 0.42, x3 = w * 0.72, yT = h * 0.2, yB = h * 0.8;
    const wire = (a, b, on) => api.line(a[0], a[1], b[0], b[1], on ? css("--red") : css("--ink"), on ? 3 : 2);
    const res = (x, y0, y1, name, k) => { const m = (y0 + y1) / 2; wire([x, y0], [x, m - 28], sel === k); wire([x, m + 28], [x, y1], sel === k); api.rect(x - 9, m - 28, 18, 56, css("--panel"), sel === k + 3 ? css("--red") : css("--ink"), 2); api.label(name, x + 14, m + 4, css("--ink"), 12); };
    const src = (x, y, name) => { api.circle(x, y, 18, css("--panel"), css("--ink")); api.label("+", x - 4, y - 4, css("--ink"), 13); api.label(name, x - 24, y + 4, css("--ink"), 12, "right"); };
    wire([x1, yT], [x2, yT], sel === 0); wire([x3, yT], [x2, yT], sel === 1); wire([x1, yB], [x3, yB], false);
    const R = (v) => (v >= 100 ? `${v} Ω` : `${v} Ω`);
    res(x2, yT, yB, `R3 ${R(c.R3)}`, 2);
    wire([x1, yT], [x1, h * 0.38], sel === 0); res(x1, h * 0.38, h * 0.62 - 20, `R1 ${R(c.R1)}`, 0); src(x1, h * 0.7, `E1 ${c.E1} V`); wire([x1, h * 0.7 + 18], [x1, yB], false);
    wire([x3, yT], [x3, h * 0.38], sel === 1); res(x3, h * 0.38, h * 0.62 - 20, `R2 ${R(c.R2)}`, 1); src(x3, h * 0.7, `E2 ${c.E2} V`); wire([x3, h * 0.7 + 18], [x3, yB], false);
    api.circle(x2, yT, 5, css("--ink")); api.label("A", x2 + 8, yT - 8, css("--ink"), 13);
    api.arrow(x1 + 30, yT - 14, x1 + 80, yT - 14, css("--accent"), 2); api.label("I1", x1 + 55, yT - 22, css("--accent"), 12, "center");
    api.arrow(x3 - 30, yT - 14, x3 - 80, yT - 14, css("--accent"), 2); api.label("I2", x3 - 55, yT - 22, css("--accent"), 12, "center");
    api.arrow(x2 + 24, yT + 30, x2 + 24, yT + 80, css("--accent"), 2); api.label("I3", x2 + 34, yT + 60, css("--accent"), 12);
    api.label(api.T("红色：表接在这里", "red: meter is here"), w * 0.78, h * 0.12, css("--red"), 12);
  },
});
