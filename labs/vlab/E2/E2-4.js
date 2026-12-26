// E2-4 运放运算电路（验证性，第 207 轮新写；电路在 CircuitJS 里仿真，判定用解析值）。
// 实验台：反相加法器，R1 = 10 kΩ、R2 = 5 kΩ、R_f = 10 kΩ：U_o = −(R_f/R1·U1 + R_f/R2·U2)。
// 机器人问题：关节温度传感器输出 0.5～4.5 V，要变成 ADC 的 0～3.3 V（示例值）：差分放大器 U_o = (R2/R1)(U_in − U_ref)，取 R2/R1 = 3.3/4 = 0.825、U_ref = 0.5 V。
// 生活：调音台把两路话筒相加：0.3 V × 2 倍 + 0.2 V × 3 倍 = 1.2 V。
const ticks_E24 = (api, o, xr, yr) => { const mu = api.css("--muted"), g = api.css("--grid");
  for (let x = xr[0]; x <= xr[1] + 1e-9; x += xr[2]) { api.line(o.X(x), o.Y(yr[0]), o.X(x), o.Y(yr[0]) - 4, mu, 1); if (x < xr[1] - 1e-9) api.label(api.fmt(x, xr[3] || 0), o.X(x), o.Y(yr[0]) + 13, mu, 10, "center"); }
  for (let y = yr[0]; y <= yr[1] + 1e-9; y += yr[2]) { api.line(o.X(xr[0]), o.Y(y), o.X(xr[1]), o.Y(y), g, 1); api.label(api.fmt(y, yr[3] || 0), o.X(xr[0]) - 4, o.Y(y) + 3, mu, 10, "right"); } };
const SUM_E24 = { r1: 10000, r2: 5000, rf: 10000 }, vo_E24 = (v1, v2) => -(SUM_E24.rf / SUM_E24.r1 * v1 + SUM_E24.rf / SUM_E24.r2 * v2);
const SENS_E24 = { lo: 0.5, hi: 4.5, adc: 3.3 }, A_E24 = SENS_E24.adc / (SENS_E24.hi - SENS_E24.lo), REF_E24 = SENS_E24.lo, cond_E24 = (a, ref, vin) => a * (vin - ref);
const MIX_E24 = 0.3 * 2 + 0.2 * 3;
function load_E24(api) { const p = api.p, sc = api.scene;
  if (sc !== "robot") api.load(["$ 1 0.000005 10.2 50 5 50", "a 304 240 448 240 0 15 -15 1000000", `v 64 400 64 160 0 0 40 ${p.v1} 0 0 0.5`, "r 64 160 224 160 0 10000", "w 224 160 224 224 0", "w 224 224 304 224 0",
    `v 144 400 144 288 0 0 40 ${p.v2} 0 0 0.5`, "r 144 288 224 288 0 5000", "w 224 288 224 224 0", "w 224 160 224 112 0", "r 224 112 448 112 0 10000", "w 448 112 448 240 0", "w 304 256 304 400 0",
    "w 64 400 144 400 0", "w 144 400 304 400 0", "g 64 400 64 432 0", "207 448 240 512 240 0 Vo"].join("\n") + "\n");
  else api.load(["$ 1 0.000005 10.2 50 5 50", "a 304 240 448 240 0 15 -15 1000000", `v 64 400 64 224 0 0 40 ${p.ref} 0 0 0.5`, "r 64 224 224 224 0 10000", "w 224 224 304 224 0", "w 224 224 224 144 0",
    `r 224 144 448 144 0 ${p.a * 10000}`, "w 448 144 448 240 0", `v 128 400 128 256 0 0 40 ${p.vin} 0 0 0.5`, "r 128 256 256 256 0 10000", "w 256 256 304 256 0", `r 256 256 256 400 0 ${p.a * 10000}`,
    "w 64 400 128 400 0", "w 128 400 256 400 0", "g 64 400 64 432 0", "207 448 240 512 240 0 Vo"].join("\n") + "\n"); }

WQ.lab({
  title: ["E2-4 运放运算电路", "E2-4 Op-amp arithmetic circuits"],
  goal: ["在仿真器里验证反相加法器；用差分放大器把关节温度传感器的 0.5～4.5 V 变换成 ADC 的 0～3.3 V，定增益和基准电压；最后算调音台的混音输出。",
         "Verify an inverting summing amplifier in the simulator; use a difference amplifier to map a joint temperature sensor's 0.5–4.5 V onto an ADC's 0–3.3 V by setting its gain and reference; finally compute a mixing desk's output."],
  view: "circuit",
  circuit: "",
  scenes: [
    { id: "bench", name: ["反相加法器", "Inverting summer"], hide: ["a", "ref", "vin"],
      problem: { title: ["实验台：输出等于各输入的加权和，再取负", "Test rig: the output is the weighted sum of the inputs, negated"],
                 text: ["R1 = 10 kΩ、R2 = 5 kΩ、R_f = 10 kΩ。设好 U1、U2，算出 U_o 提交，再和仿真读数对照。", "R1 = 10 kΩ, R2 = 5 kΩ, R_f = 10 kΩ. Set U1 and U2, compute U_o and submit, then compare with the simulated reading."] } },
    { id: "robot", robot: true, name: ["传感器信号调理", "Sensor conditioning"], hide: ["v1", "v2", "pin"],
      problem: { title: ["机器人问题：传感器 0.5～4.5 V，ADC 只认 0～3.3 V", "Robot problem: the sensor gives 0.5–4.5 V, the ADC takes only 0–3.3 V"],
                 text: ["关节温度传感器输出 0.5～4.5 V（示例值）。差分放大器 U_o = (R2/R1)(U_in − U_ref)。调增益 R2/R1 和基准 U_ref，让 0.5 V → 0 V、4.5 V → 3.3 V（各差 0.02 V 以内）。可以拖 U_in 在仿真里核对。", "The joint temperature sensor gives 0.5–4.5 V (sample values). The difference amplifier gives U_o = (R2/R1)(U_in − U_ref). Set the gain R2/R1 and reference U_ref so 0.5 V → 0 V and 4.5 V → 3.3 V (each within 0.02 V). Drag U_in to check in the simulator."] } },
    { id: "life", name: ["调音台", "Mixing desk"], hide: ["v1", "v2", "a", "ref", "vin"],
      problem: { title: ["生活中的例子：调音台就是一个加法器", "Everyday example: a mixing desk is a summing amplifier"],
                 text: ["两路话筒：0.3 V 放大 2 倍、0.2 V 放大 3 倍后相加（同相位，示例值）。混音输出多少伏？", "Two microphones: 0.3 V amplified ×2 and 0.2 V amplified ×3, then summed (in phase, sample values). What is the mix output?"] } },
  ],
  params: [
    { id: "v1", name: ["U1", "U1"], min: -1, max: 1, step: 0.05, value: 0.5, unit: "V", digits: 2 },
    { id: "v2", name: ["U2", "U2"], min: -1, max: 1, step: 0.05, value: -0.2, unit: "V", digits: 2 },
    { id: "a", name: ["增益 R2/R1", "Gain R2/R1"], min: 0.5, max: 2, step: 0.005, value: 1, unit: "", digits: 3 },
    { id: "ref", name: ["基准 U_ref", "Reference U_ref"], min: 0, max: 2, step: 0.005, value: 0, unit: "V", digits: 3 },
    { id: "vin", name: ["传感器电压 U_in", "Sensor voltage U_in"], min: 0.5, max: 4.5, step: 0.1, value: 2.5, unit: "V", digits: 1 },
    { id: "pin", name: ["你算出的电压", "Your voltage"], min: -15, max: 15, step: 0.01, value: 0, unit: "V", digits: 2 },
  ],
  buttons: [{ id: "vsub", name: ["提交电压", "Submit voltage"], primary: true }, { id: "chk", name: ["检查两个端点", "Check both ends"] }],
  tasks: [
    { id: "sum", text: ["加法器：算出当前 U_o 提交（差 0.01 V 以内）。", "Summer: compute the present U_o and submit (within 0.01 V)."], demo: { scene: "bench", set: { v1: 0.5, v2: -0.2, pin: vo_E24(0.5, -0.2) }, press: ["vsub"], wait: 1 } },
    { id: "cond", robot: true, text: ["信号调理：调好增益和基准，按“检查两个端点”。", "Conditioning: set gain and reference, then press Check both ends."], demo: { scene: "robot", set: { a: A_E24, ref: REF_E24 }, press: ["chk"], wait: 1 } },
    { id: "life", text: ["调音台：算出混音输出提交（差 0.01 V 以内）。", "Mixing desk: compute the mix output and submit (within 0.01 V)."], demo: { scene: "life", set: { pin: MIX_E24 }, press: ["vsub"], wait: 1 } },
  ],
  think: ["反相加法器各路输入为什么互不影响（虚地）？差分放大器的四个电阻不匹配会带来什么（共模误差）？要把 0.5～4.5 V 变成 0～3.3 V，还可以用什么电路？",
          "Why don't the summer's inputs interact (virtual ground)? What does mismatch among the difference amplifier's four resistors cause (common-mode error)? What other circuits could map 0.5–4.5 V onto 0–3.3 V?"],

  setupCircuit(api) { load_E24(api); },
  reset(api, s) { s.msg = s.msg || ""; load_E24(api); },
  change(api, s) { s.msg = ""; load_E24(api); },
  action(id, api, s) {
    const p = api.p, sc = api.scene, f = api.fmt;
    if (id === "vsub" && sc === "bench") { const v = vo_E24(p.v1, p.v2); if (Math.abs(p.pin - v) <= 0.01) { api.done("sum"); s.msg = api.T(`对了：U_o = −(1 × ${f(p.v1, 2)} + 2 × ${f(p.v2, 2)}) = ${f(v, 2)} V。`, `Correct: U_o = −(1 × ${f(p.v1, 2)} + 2 × ${f(p.v2, 2)}) = ${f(v, 2)} V.`); } else s.msg = api.T("不对：U_o = −(R_f/R1·U1 + R_f/R2·U2)。", "Not right: U_o = −(R_f/R1·U1 + R_f/R2·U2)."); }
    if (id === "chk" && sc === "robot") { const lo = cond_E24(p.a, p.ref, SENS_E24.lo), hi = cond_E24(p.a, p.ref, SENS_E24.hi);
      if (Math.abs(lo) <= 0.02 && Math.abs(hi - SENS_E24.adc) <= 0.02) { api.done("cond"); s.msg = api.T(`对了：0.5 V → ${f(lo, 3)} V，4.5 V → ${f(hi, 3)} V；R2/R1 = 3.3/4 = 0.825，U_ref = 0.5 V。`, `Correct: 0.5 V → ${f(lo, 3)} V, 4.5 V → ${f(hi, 3)} V; R2/R1 = 3.3/4 = 0.825, U_ref = 0.5 V.`); }
      else s.msg = api.T(`0.5 V → ${f(lo, 3)} V，4.5 V → ${f(hi, 3)} V，还没对上 0 和 3.3 V。`, `0.5 V → ${f(lo, 3)} V, 4.5 V → ${f(hi, 3)} V: not yet 0 and 3.3 V.`); }
    if (id === "vsub" && sc === "life") { if (Math.abs(p.pin - MIX_E24) <= 0.01) { api.done("life"); s.msg = api.T("对了：0.6 + 0.6 = 1.2 V。", "Correct: 0.6 + 0.6 = 1.2 V."); } else s.msg = api.T("不对：各路乘以增益再相加。", "Not right: multiply each by its gain, then add."); }
  },
  results(api) { const p = api.p; return { v1: p.v1.toFixed(2), v2: p.v2.toFixed(2), vo: vo_E24(p.v1, p.v2).toFixed(2), a: p.a.toFixed(3), ref: p.ref.toFixed(3), lo: cond_E24(p.a, p.ref, 0.5).toFixed(3), hi: cond_E24(p.a, p.ref, 4.5).toFixed(3), mix: MIX_E24.toFixed(2) }; },
  readouts(api, s) { const rows = [], f = api.fmt, v = api.v("Vo"); if (api.scene !== "life") rows.push([["仿真 U_o", "Simulated U_o"], Number.isFinite(v) ? f(v, 3) + " V" : "—"]); if (s.msg) rows.push([["结果", "Result"], s.msg]); return rows; },
  draw(api, s) {
    const { w, h } = api, css = api.css, mu = css("--muted"), ink = css("--ink"), sc = api.scene, p = api.p;
    if (sc === "robot") { const o = api.plot(w * 0.1, h * 0.1, w * 0.84, h * 0.72, [{ pts: [[0.5, cond_E24(p.a, p.ref, 0.5)], [4.5, cond_E24(p.a, p.ref, 4.5)]], color: "#1e88e5" }, { pts: [[0.5, 0], [4.5, 3.3]], color: "rgba(251,140,0,0.5)" }], { xmin: 0, xmax: 5, ymin: -1, ymax: 5, xlabel: "U_in / V", ylabel: "U_o / V" });
      ticks_E24(api, o, [0, 5, 1, 0], [-1, 5, 1, 0]); api.line(o.X(0), o.Y(0), o.X(5), o.Y(0), mu, 1, [3, 3]); api.line(o.X(0), o.Y(3.3), o.X(5), o.Y(3.3), mu, 1, [3, 3]); api.circle(o.X(p.vin), o.Y(cond_E24(p.a, p.ref, p.vin)), 5, "#e53935", null);
      api.label(api.T("蓝：当前变换　橙：目标　虚线：ADC 量程", "blue: present map  orange: target  dashed: ADC range"), o.X(0), o.Y(-1) + 28, mu, 11); return; }
    if (sc === "life") { [[api.T("话筒 1", "mic 1"), "0.3 V × 2"], [api.T("话筒 2", "mic 2"), "0.2 V × 3"]].forEach(([a, b], i) => { const y = h * 0.3 + i * h * 0.3; api.rect(w * 0.08, y - 16, w * 0.22, 32, "#e3f2fd", ink, 6); api.label(a + "  " + b, w * 0.19, y + 5, ink, 12, "center"); api.arrow(w * 0.31, y, w * 0.48, h * 0.45, mu, 2); });
      api.circle(w * 0.52, h * 0.45, 22, "#fff3e0", ink); api.label("Σ", w * 0.52, h * 0.47, ink, 18, "center"); api.arrow(w * 0.55, h * 0.45, w * 0.72, h * 0.45, mu, 2); api.label("? V", w * 0.75, h * 0.47, ink, 16); return; }
    const vs = [[api.T("U1 × (−1)", "U1 × (−1)"), -p.v1], [api.T("U2 × (−2)", "U2 × (−2)"), -2 * p.v2]], x0 = w * 0.5, sc2 = w * 0.18;
    vs.forEach(([t, v], i) => { const y = h * 0.25 + i * h * 0.28; api.label(t, w * 0.05, y + 12, ink, 13); api.rect(Math.min(x0, x0 + v * sc2), y, Math.abs(v) * sc2, h * 0.16, "#64b5f6", null, 3); });
    api.line(x0, h * 0.15, x0, h * 0.85, mu, 1); api.label(api.T("两项相加就是 U_o", "the two add up to U_o"), w * 0.05, h * 0.88, mu, 11);
  },
});
