// E2-7 功率放大（验证性，第 207 轮新写；互补推挽输出级在 CircuitJS 里仿真，看交越失真；功率、效率按理想乙类公式算，判定用解析值）。
// 实验台：±12 V、R_L = 8 Ω 的互补推挽（OCL）。乙类（无偏置）在过零处有交越失真；甲乙类给两管各 0.6 V 偏置后消失。
//   输出幅度 U_om 时：P_o = U_om²/(2R_L)，电源功率 P_V = 2V_CC·U_om/(πR_L)，效率 η = πU_om/(4V_CC)（最大 78.5%），每管损耗 (P_V − P_o)/2。
// 机器人问题：AGV 的提示扬声器 8 Ω、要 5 W，管子饱和压降按 1.5 V 算（示例值）：U_om = √(2PR_L) = 8.94 V，V_CC ≥ 10.44 V，从 9、12、15、24 V 里选最小的 12 V。
// 生活：蓝牙音箱 3.7 V 锂电池、4 Ω 喇叭、桥式（BTL）输出，喇叭两端摆幅约 ±3.7 V：P = 3.7²/(2 × 4) = 1.71 W。
const ticks_E27 = (api, o, xr, yr) => { const mu = api.css("--muted"), g = api.css("--grid");
  for (let x = xr[0]; x <= xr[1] + 1e-9; x += xr[2]) { api.line(o.X(x), o.Y(yr[0]), o.X(x), o.Y(yr[0]) - 4, mu, 1); if (x < xr[1] - 1e-9) api.label(api.fmt(x, xr[3] || 0), o.X(x), o.Y(yr[0]) + 13, mu, 10, "center"); }
  for (let y = yr[0]; y <= yr[1] + 1e-9; y += yr[2]) { api.line(o.X(xr[0]), o.Y(y), o.X(xr[1]), o.Y(y), g, 1); api.label(api.fmt(y, yr[3] || 0), o.X(xr[0]) - 4, o.Y(y) + 3, mu, 10, "right"); } };
const PA_E27 = { vcc: 12, rl: 8 }, po_E27 = (u, rl) => u * u / (2 * rl), pv_E27 = (u, vcc, rl) => 2 * vcc * u / (Math.PI * rl), eta_E27 = (u, vcc) => Math.PI * u / (4 * vcc);
const AGV_E27 = { p: 5, rl: 8, sat: 1.5 }, VCCS_E27 = [9, 12, 15, 24], VNEED_E27 = Math.sqrt(2 * AGV_E27.p * AGV_E27.rl) + AGV_E27.sat, VBEST_E27 = VCCS_E27.find((v) => v >= VNEED_E27);
const BTL_E27 = 3.7 * 3.7 / (2 * 4), buf_E27 = [];
function load_E27(api) { buf_E27.length = 0; const p = api.p, amp = api.scene === "bench" ? p.u : 8;
  const bias = api.scene === "bench" && p.cls ? ["v 208 240 208 192 0 0 40 0.6 0 0 0.5", "v 208 288 208 240 0 0 40 0.6 0 0 0.5"] : ["w 208 240 208 192 0", "w 208 240 208 288 0"];
  api.load(["$ 1 0.00002 10.2 50 5 50", "v 32 400 32 80 0 0 40 12 0 0 0.5", "v 32 560 32 400 0 0 40 12 0 0 0.5", `v 128 400 128 240 0 1 50 ${amp} 0 0 0.5`, "w 128 240 208 240 0", ...bias,
    "t 208 192 256 192 0 1 -0.5 0.5 100 default", "t 208 288 256 288 0 -1 0.5 -0.5 100 default", "w 256 176 256 80 0", "w 32 80 256 80 0", "w 256 304 256 560 0", "w 32 560 256 560 0",
    "w 256 208 256 240 0", "w 256 272 256 240 0", "w 256 240 352 240 0", "r 352 240 352 400 0 8", "w 32 400 128 400 0", "w 128 400 352 400 0", "g 32 400 32 432 0", "207 352 240 416 240 0 Vo", "207 128 240 128 208 0 Vi"].join("\n") + "\n"); }

WQ.lab({
  title: ["E2-7 功率放大", "E2-7 Power amplifier"],
  goal: ["在仿真器里看互补推挽输出级的交越失真，以及加偏置后怎样消除；算输出功率、电源功率和效率；给 AGV 提示扬声器选电源电压；最后算蓝牙音箱的最大输出功率。",
         "Watch crossover distortion in a complementary push-pull output stage in the simulator and see how bias removes it; compute output power, supply power and efficiency; choose the supply voltage for an AGV's warning speaker; finally compute a Bluetooth speaker's maximum output."],
  view: "circuit",
  circuit: "",
  scenes: [
    { id: "bench", name: ["推挽输出级", "Push-pull stage"], hide: ["vi", "pin2"],
      problem: { title: ["实验台：两只管子轮流导通，交接处出了问题", "Test rig: two transistors take turns, and the hand-over goes wrong"],
                 text: ["±12 V、8 Ω 负载。先看乙类（无偏置）和甲乙类（各加 0.6 V 偏置）的输出波形；再按理想乙类公式算 U_om = 10 V 时的效率，提交（%）。", "±12 V, 8 Ω load. Compare the output of class B (no bias) and class AB (0.6 V bias on each side); then use the ideal class-B formulas to compute the efficiency at U_om = 10 V and submit it (%)."] } },
    { id: "robot", robot: true, name: ["AGV 提示扬声器", "AGV warning speaker"], hide: ["cls", "u", "pin2"],
      problem: { title: ["机器人问题：AGV 倒车提示音要 5 W", "Robot problem: the AGV's reversing tone needs 5 W"],
                 text: ["扬声器 8 Ω、5 W，管子饱和压降按 1.5 V 算（示例值）。电源电压从 9、12、15、24 V 里选最小的够用值。", "The speaker is 8 Ω, 5 W, with 1.5 V saturation drop in the transistors (sample values). Choose the lowest sufficient supply of 9, 12, 15, 24 V."] } },
    { id: "life", name: ["蓝牙音箱", "Bluetooth speaker"], hide: ["cls", "u", "vi", "pin"],
      problem: { title: ["生活中的例子：3.7 V 的电池能推多大的声音？", "Everyday example: how loud can a 3.7 V battery play?"],
                 text: ["锂电池 3.7 V、喇叭 4 Ω，桥式（BTL）输出让喇叭两端摆幅约 ±3.7 V（忽略压降）。最大不失真输出功率是多少瓦？", "A 3.7 V lithium cell and a 4 Ω speaker; bridge-tied-load (BTL) output swings about ±3.7 V across the speaker (ignore drops). What is the maximum undistorted output power in watts?"] } },
  ],
  params: [
    { id: "cls", name: ["类型：0 乙类（无偏置） / 1 甲乙类（偏置）", "Class: 0 B (no bias) / 1 AB (biased)"], min: 0, max: 1, step: 1, value: 0, unit: "", digits: 0 },
    { id: "u", name: ["输入幅度", "Input amplitude"], min: 1, max: 11, step: 0.5, value: 5, unit: "V", digits: 1 },
    { id: "vi", name: ["电源电压：0 9 V / 1 12 V / 2 15 V / 3 24 V", "Supply: 0 9 V / 1 12 V / 2 15 V / 3 24 V"], min: 0, max: 3, step: 1, value: 0, unit: "", digits: 0 },
    { id: "pin", name: ["你算出的效率", "Your efficiency"], min: 0, max: 100, step: 0.1, value: 0, unit: "%", digits: 1 },
    { id: "pin2", name: ["你算出的功率", "Your power"], min: 0, max: 10, step: 0.01, value: 0, unit: "W", digits: 2 },
  ],
  buttons: [{ id: "esub", name: ["提交效率", "Submit efficiency"], primary: true }, { id: "use", name: ["用这个电压", "Use this supply"] }, { id: "psub", name: ["提交功率", "Submit power"] }],
  tasks: [
    { id: "eta", text: ["推挽：看过乙类和甲乙类波形，算 U_om = 10 V 时的效率提交（差 0.5% 以内）。", "Push-pull: after seeing both classes, compute the efficiency at U_om = 10 V and submit (within 0.5%)."],
      demo: { scene: "bench", steps: [{ set: { cls: 0 }, press: [] }, { set: { cls: 1, pin: +(eta_E27(10, 12) * 100).toFixed(1) }, press: ["esub"] }], press: [], wait: 1 } },
    { id: "vcc", robot: true, text: ["AGV：选最小够用的电源电压，按“用这个电压”。", "AGV: choose the lowest sufficient supply and press Use this supply."], demo: { scene: "robot", set: { vi: VCCS_E27.indexOf(VBEST_E27) }, press: ["use"], wait: 1 } },
    { id: "life", text: ["蓝牙音箱：算出最大输出功率提交（差 1% 以内）。", "Bluetooth speaker: compute the maximum output power and submit (within 1%)."], demo: { scene: "life", set: { pin2: +BTL_E27.toFixed(2) }, press: ["psub"], wait: 1 } },
  ],
  think: ["为什么乙类效率比甲类（最高 25%～50%）高得多？管子损耗在什么输出幅度时最大（U_om = 2V_CC/π）？为什么音频功放多用甲乙类而不用纯乙类？桥式输出为什么能让功率变成 4 倍？",
          "Why is class B so much more efficient than class A (25–50% at best)? At what amplitude is transistor dissipation greatest (U_om = 2V_CC/π)? Why do audio amps use class AB rather than pure class B? Why does a bridged output give four times the power?"],

  setupCircuit(api) { load_E27(api); },
  reset(api, s) { s.msg = s.msg || ""; load_E27(api); },
  change(api, s) { s.msg = ""; load_E27(api); },
  action(id, api, s) {
    const p = api.p, sc = api.scene, f = api.fmt;
    if (id === "esub" && sc === "bench") { const e = eta_E27(10, 12) * 100; if (Math.abs(p.pin - e) <= 0.5) { api.done("eta"); s.msg = api.T(`对了：P_o = 10²/16 = ${f(po_E27(10, 8), 2)} W，P_V = 2 × 12 × 10/(8π) = ${f(pv_E27(10, 12, 8), 2)} W，η = π × 10/(4 × 12) = ${f(e, 1)}%；每管损耗 ${f((pv_E27(10, 12, 8) - po_E27(10, 8)) / 2, 2)} W。`, `Correct: P_o = 10²/16 = ${f(po_E27(10, 8), 2)} W, P_V = 2 × 12 × 10/(8π) = ${f(pv_E27(10, 12, 8), 2)} W, η = π × 10/(4 × 12) = ${f(e, 1)}%; ${f((pv_E27(10, 12, 8) - po_E27(10, 8)) / 2, 2)} W per transistor.`); }
      else s.msg = api.T("不对：η = π U_om/(4 V_CC)。", "Not right: η = π U_om/(4 V_CC)."); }
    if (id === "use" && sc === "robot") { const v = VCCS_E27[p.vi];
      if (v === VBEST_E27) { api.done("vcc"); s.msg = api.T(`对了：U_om = √(2 × 5 × 8) = ${f(VNEED_E27 - 1.5, 2)} V，加 1.5 V 饱和压降要 ${f(VNEED_E27, 2)} V，选 12 V；每管最大损耗 V_CC²/(π²R_L) = ${f(144 / (Math.PI ** 2 * 8), 2)} W。`, `Correct: U_om = √(2 × 5 × 8) = ${f(VNEED_E27 - 1.5, 2)} V, plus 1.5 V saturation needs ${f(VNEED_E27, 2)} V, so 12 V; worst dissipation per transistor V_CC²/(π²R_L) = ${f(144 / (Math.PI ** 2 * 8), 2)} W.`); }
      else s.msg = v < VNEED_E27 ? api.T(`${v} V 不够：需要 ${f(VNEED_E27, 2)} V。`, `${v} V is not enough: ${f(VNEED_E27, 2)} V is needed.`) : api.T("够用，但电压越高管子发热越大，选更低的。", "Enough, but higher supplies heat the transistors more; go lower."); }
    if (id === "psub" && sc === "life") { if (Math.abs(p.pin2 - BTL_E27) <= 0.01 * BTL_E27) { api.done("life"); s.msg = api.T(`对了：3.7²/(2 × 4) = ${f(BTL_E27, 2)} W；不用桥式只有四分之一。`, `Correct: 3.7²/(2 × 4) = ${f(BTL_E27, 2)} W; without the bridge it would be a quarter.`); } else s.msg = api.T("不对：P = U_om²/(2R_L)。", "Not right: P = U_om²/(2R_L)."); }
  },
  results(api) { return { po: po_E27(10, 8).toFixed(2), pv: pv_E27(10, 12, 8).toFixed(2), eta: (eta_E27(10, 12) * 100).toFixed(1), pt: ((pv_E27(10, 12, 8) - po_E27(10, 8)) / 2).toFixed(2), vneed: VNEED_E27.toFixed(2), vbest: String(VBEST_E27), btl: BTL_E27.toFixed(2) }; },
  readouts(api, s) { const rows = [], f = api.fmt, t = api.simTime(), v = api.v("Vo"), vi = api.v("Vi");
    if (Number.isFinite(v)) { const last = buf_E27[buf_E27.length - 1]; if (last && t < last[0]) buf_E27.length = 0; buf_E27.push([t, vi, v]); if (buf_E27.length > 500) buf_E27.shift(); }
    if (api.scene === "bench") { const u = api.p.u; rows.push([["理想乙类（U_om ≈ 输入幅度）", "Ideal class B (U_om ≈ input)"], `P_o ${f(po_E27(u, 8), 2)} W, P_V ${f(pv_E27(u, 12, 8), 2)} W, η ${f(eta_E27(u, 12) * 100, 1)}%`]); }
    if (s.msg) rows.push([["结果", "Result"], s.msg]); return rows; },
  draw(api, s) {
    const { w, h } = api, css = api.css, mu = css("--muted"), sc = api.scene;
    if (sc === "life") { api.label("P = U_om² / (2 R_L) = ? W", w * 0.05, h * 0.5, css("--ink"), 15); return; }
    const pts = buf_E27, t1 = pts.length ? pts[pts.length - 1][0] : 0, t0 = Math.max(0, t1 - 0.04), sel = pts.filter(([t]) => t >= t0);
    const o = api.plot(w * 0.08, h * 0.1, w * 0.86, h * 0.72, [{ pts: sel.map(([t, a]) => [(t - t0) * 1000, a]), color: "#bdbdbd" }, { pts: sel.map(([t, , b]) => [(t - t0) * 1000, b]), color: "#e53935" }], { xmin: 0, xmax: 40, ymin: -12, ymax: 12, xlabel: "t / ms", ylabel: "V" });
    ticks_E27(api, o, [0, 40, 10, 0], [-12, 12, 4, 0]); api.label(api.T("灰：输入　红：输出（仿真）——乙类过零处有一段“死区”", "grey: input  red: output (simulated) — class B has a dead band at zero"), o.X(0), o.Y(-12) + 28, mu, 11);
  },
});
