// E2-6 波形发生（验证性，第 207 轮新写；文氏桥振荡器在 CircuitJS 里仿真，起振、稳幅过程看仿真波形，判定用解析值）。
// 实验台：文氏桥 R = 10 kΩ、C = 0.1 µF，f0 = 1/(2πRC) = 159 Hz；正反馈网络在 f0 处传输系数 1/3，所以放大倍数 1 + R_f/R_g 要 ≥ 3（R_g = 10 kΩ → R_f ≥ 20 kΩ）。
//   R_f < 20 kΩ 振荡衰减；略大于 20 kΩ 起振，靠运放饱和限幅（波形顶部变平）。电容给 0.1 V 初值，代替真实电路里的噪声启动。
// 机器人问题：超声波测距发射 40 kHz，同样的文氏桥 C = 1 nF，R = 1/(2π × 40 kHz × 1 nF) = 3979 Ω。
// 生活：门铃里的 555 多谐振荡器：R1 = 1 kΩ、R2 = 10 kΩ、C = 10 nF，f = 1.44/((R1 + 2R2)C) = 6.86 kHz。
const ticks_E26 = (api, o, xr, yr) => { const mu = api.css("--muted"), g = api.css("--grid");
  for (let x = xr[0]; x <= xr[1] + 1e-9; x += xr[2]) { api.line(o.X(x), o.Y(yr[0]), o.X(x), o.Y(yr[0]) - 4, mu, 1); if (x < xr[1] - 1e-9) api.label(api.fmt(x, xr[3] || 0), o.X(x), o.Y(yr[0]) + 13, mu, 10, "center"); }
  for (let y = yr[0]; y <= yr[1] + 1e-9; y += yr[2]) { api.line(o.X(xr[0]), o.Y(y), o.X(xr[1]), o.Y(y), g, 1); api.label(api.fmt(y, yr[3] || 0), o.X(xr[0]) - 4, o.Y(y) + 3, mu, 10, "right"); } };
const WB_E26 = { R: 10000, C: 1e-7, rg: 10000 }, F0_E26 = 1 / (2 * Math.PI * WB_E26.R * WB_E26.C), RFMIN_E26 = 21;   // kΩ，档距 1 kΩ，略大于 20 kΩ
const state_E26 = (rf) => (rf < 20 ? 0 : rf === 20 ? 1 : 2), US_E26 = 1 / (2 * Math.PI * 40000 * 1e-9), BELL_E26 = 1.44 / ((1000 + 2 * 10000) * 10e-9) / 1000, buf_E26 = [];
function load_E26(api) { buf_E26.length = 0; const rf = api.scene === "bench" ? api.p.rf : RFMIN_E26 + 1, R = api.scene === "robot" ? 3979 : 10000, C = api.scene === "robot" ? 1e-9 : 1e-7;
  api.load([`$ 1 ${api.scene === "robot" ? 1e-7 : 0.000005} 10.2 50 5 50`, "a 384 240 528 240 0 15 -15 1000000", "w 528 240 528 336 0", `r 528 336 432 336 0 ${R}`, `c 432 336 336 336 0 ${C} 0.1`, "w 336 336 336 256 0", "w 336 256 384 256 0",
    `r 336 336 336 432 0 ${R}`, "w 336 336 288 336 0", `c 288 336 288 432 0 ${C} 0`, "w 288 432 304 432 0", "w 304 432 336 432 0", "w 384 224 384 160 0", `r 384 160 528 160 0 ${rf * 1000}`, "w 528 160 528 240 0",
    "w 384 160 304 160 0", "r 304 160 304 432 0 10000", "g 336 432 336 464 0", "207 528 240 592 240 0 Vo"].join("\n") + "\n"); }

WQ.lab({
  title: ["E2-6 波形发生", "E2-6 Waveform generation"],
  goal: ["调文氏桥振荡器的负反馈电阻，看振荡从衰减到起振、再到限幅的过程，找出起振条件；给超声波测距的 40 kHz 发射信号定电阻；最后算门铃里 555 振荡器的频率。",
         "Adjust the negative-feedback resistor of a Wien-bridge oscillator and watch the oscillation go from dying out to starting and then clipping; find the start-up condition; set the resistor for an ultrasonic ranger's 40 kHz drive; finally compute the frequency of a doorbell's 555 oscillator."],
  view: "circuit",
  circuit: "",
  scenes: [
    { id: "bench", name: ["文氏桥起振", "Wien-bridge start-up"], hide: ["pin"],
      problem: { title: ["实验台：放大倍数差一点就不振，多一点就削顶", "Test rig: a hair too little gain and it dies, a little too much and it clips"],
                 text: ["R = 10 kΩ、C = 0.1 µF、R_g = 10 kΩ。改 R_f，看仿真波形：衰减、等幅还是增长到限幅？找出能起振的最小 R_f（档距 1 kΩ），读振荡频率。", "R = 10 kΩ, C = 0.1 µF, R_g = 10 kΩ. Change R_f and watch the simulated waveform: dying, steady, or growing until it clips? Find the smallest R_f that starts oscillation (1 kΩ steps) and read the frequency."] } },
    { id: "robot", robot: true, name: ["超声波 40 kHz", "Ultrasonic 40 kHz"], hide: ["rf"],
      problem: { title: ["机器人问题：超声波测距要 40 kHz 的发射信号", "Robot problem: the ultrasonic ranger needs a 40 kHz drive"],
                 text: ["同样的文氏桥，电容换成 1 nF。R 取多少欧，振荡频率正好 40 kHz？", "The same Wien bridge with 1 nF capacitors. What R in ohms gives exactly 40 kHz?"] } },
    { id: "life", name: ["门铃", "Doorbell"], hide: ["rf"],
      problem: { title: ["生活中的例子：门铃的“叮”声从哪来", "Everyday example: where a doorbell's tone comes from"],
                 text: ["门铃里的 555 多谐振荡器：R1 = 1 kΩ、R2 = 10 kΩ、C = 10 nF（示例值），f = 1.44/((R1 + 2R2)C)。频率是多少 kHz？", "The doorbell's 555 astable: R1 = 1 kΩ, R2 = 10 kΩ, C = 10 nF (sample values), f = 1.44/((R1 + 2R2)C). What is the frequency in kHz?"] } },
  ],
  params: [
    { id: "rf", name: ["负反馈电阻 R_f", "Feedback resistor R_f"], min: 15, max: 40, step: 1, value: 15, unit: "kΩ", digits: 0 },
    { id: "pin", name: ["你算出的数", "Your answer"], min: 0, max: 10000, step: 0.01, value: 0, unit: "", digits: 2 },
  ],
  buttons: [{ id: "use", name: ["就用这个 R_f", "Use this R_f"], primary: true }, { id: "rsub", name: ["提交 R（Ω）", "Submit R (Ω)"] }, { id: "fsub", name: ["提交频率（kHz）", "Submit frequency (kHz)"] }],
  tasks: [
    { id: "start", text: ["文氏桥：找出能起振的最小 R_f，按“就用这个 R_f”。", "Wien bridge: find the smallest R_f that starts oscillation and press Use this R_f."], demo: { scene: "bench", set: { rf: RFMIN_E26 }, press: ["use"], wait: 1 } },
    { id: "us", robot: true, text: ["超声波：算出 R（Ω）提交（差 1% 以内）。", "Ultrasonic: compute R (Ω) and submit (within 1%)."], demo: { scene: "robot", set: { pin: Math.round(US_E26) }, press: ["rsub"], wait: 1 } },
    { id: "life", text: ["门铃：算出频率（kHz）提交（差 1% 以内）。", "Doorbell: compute the frequency (kHz) and submit (within 1%)."], demo: { scene: "life", set: { pin: +BELL_E26.toFixed(2) }, press: ["fsub"], wait: 1 } },
  ],
  think: ["振荡的两个条件是什么（幅度条件、相位条件）？靠运放饱和限幅，波形会失真；实际文氏桥怎样稳幅（二极管、热敏电阻、场效应管做可变电阻）？",
          "What are the two conditions for oscillation (gain and phase)? Clipping on the op-amp's rails distorts the waveform: how do real Wien bridges stabilise amplitude (diodes, a thermistor, a FET as a variable resistor)?"],

  setupCircuit(api) { load_E26(api); },
  reset(api, s) { s.msg = s.msg || ""; load_E26(api); },
  change(api, s) { s.msg = ""; load_E26(api); },
  action(id, api, s) {
    const p = api.p, sc = api.scene, f = api.fmt;
    if (id === "use" && sc === "bench") { const st = state_E26(p.rf);
      if (p.rf === RFMIN_E26) { api.done("start"); s.msg = api.T(`对了：R_f = ${p.rf} kΩ，放大倍数 ${f(1 + p.rf / 10, 1)} > 3，起振；f0 = 1/(2πRC) = ${f(F0_E26, 0)} Hz。`, `Correct: R_f = ${p.rf} kΩ, gain ${f(1 + p.rf / 10, 1)} > 3, it starts; f0 = 1/(2πRC) = ${f(F0_E26, 0)} Hz.`); }
      else s.msg = st === 0 ? api.T(`放大倍数 ${f(1 + p.rf / 10, 1)} < 3，振荡会衰减掉。`, `Gain ${f(1 + p.rf / 10, 1)} < 3: the oscillation dies out.`) : st === 1 ? api.T("正好等于 3：理论上等幅，但一点扰动就停或者增长，实际起不了振。", "Exactly 3: steady in theory, but any disturbance stops or grows it; in practice it won't start.") : api.T("能起振，但还能取小一点（失真更小）。", "It oscillates, but a smaller R_f (less distortion) would too."); }
    if (id === "rsub" && sc === "robot") { if (Math.abs(p.pin - US_E26) <= 0.01 * US_E26) { api.done("us"); s.msg = api.T(`对了：R = 1/(2π × 40 kHz × 1 nF) = ${f(US_E26, 0)} Ω，用 3.9 kΩ 加微调。`, `Correct: R = 1/(2π × 40 kHz × 1 nF) = ${f(US_E26, 0)} Ω; use 3.9 kΩ plus a trimmer.`); } else s.msg = api.T("不对：R = 1/(2π f C)。", "Not right: R = 1/(2π f C)."); }
    if (id === "fsub" && sc === "life") { if (Math.abs(p.pin - BELL_E26) <= 0.01 * BELL_E26) { api.done("life"); s.msg = api.T(`对了：1.44/(21 kΩ × 10 nF) = ${f(BELL_E26, 2)} kHz。`, `Correct: 1.44/(21 kΩ × 10 nF) = ${f(BELL_E26, 2)} kHz.`); } else s.msg = api.T("不对：f = 1.44/((R1 + 2R2)C)。", "Not right: f = 1.44/((R1 + 2R2)C)."); }
  },
  results(api) { return { rf: String(RFMIN_E26), gain: (1 + RFMIN_E26 / 10).toFixed(1), f0: F0_E26.toFixed(0), us: US_E26.toFixed(0), bell: BELL_E26.toFixed(2) }; },
  readouts(api, s) { const rows = [], f = api.fmt, t = api.simTime(), v = api.v("Vo");
    if (Number.isFinite(v)) { const last = buf_E26[buf_E26.length - 1]; if (last && t < last[0]) buf_E26.length = 0; buf_E26.push([t, v]); if (buf_E26.length > 600) buf_E26.shift(); }
    if (api.scene === "bench") rows.push([["放大倍数 1 + R_f/R_g", "Gain 1 + R_f/R_g"], f(1 + api.p.rf / 10, 1)]);
    rows.push([["仿真时间 / 输出", "Sim time / output"], `${f(t * 1000, 1)} ms / ${Number.isFinite(v) ? f(v, 2) : "—"} V`]);
    if (s.msg) rows.push([["结果", "Result"], s.msg]); return rows; },
  draw(api, s) {
    const { w, h } = api, css = api.css, mu = css("--muted"), sc = api.scene;
    if (sc === "life") { api.label("f = 1.44 / ((R1 + 2R2) C) = ? kHz", w * 0.05, h * 0.5, css("--ink"), 15); return; }
    const pts = buf_E26.slice(), t1 = pts.length ? pts[pts.length - 1][0] : 0, span = sc === "robot" ? 0.0002 : 0.04, t0 = Math.max(0, t1 - span);
    const o = api.plot(w * 0.08, h * 0.1, w * 0.86, h * 0.72, [{ pts: pts.filter(([t]) => t >= t0).map(([t, v]) => [(t - t0) * 1000, v]), color: "#e53935" }], { xmin: 0, xmax: span * 1000, ymin: -16, ymax: 16, xlabel: "t / ms", ylabel: api.T("仿真输出 / V", "simulated output / V") });
    ticks_E26(api, o, sc === "robot" ? [0, 0.2, 0.05, 2] : [0, 40, 10, 0], [-15, 15, 5, 0]); api.label(api.T("最近一段仿真波形（±15 V 处为运放限幅）", "latest simulated waveform (±15 V is the op-amp's limit)"), o.X(0), o.Y(-16) + 28, mu, 11);
  },
});
