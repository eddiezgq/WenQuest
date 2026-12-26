// M10-6 测试系统设计（设计性，第 207 轮新写）。设计机器人关节力矩的测量链：传感器 → 放大器 → 抗混叠滤波器 → 模数转换（ADC）。
// 传感器：全桥力矩传感器 2 mV/V（100 N·m 满量程），桥压 5 V → 满量程输出 10 mV；要求 120% 过载不削波。ADC：±10 V、16 位。
// 滤波器：4 阶巴特沃斯，|H| = 1/√(1 + (f/fc)⁸)。要求：0–200 Hz 内衰减不超过 1 dB；会折叠进 0–200 Hz 的频率（≥ fs − 200 Hz）至少衰减 40 dB。
// 手环光电心率（PPG）：心率最高 200 次/分（3.3 Hz），要保留到 3 次谐波约 10 Hz，按 fs ≥ 2.56·f最高 选采样频率（常用经验）。
const GS_M106 = [100, 200, 500, 1000, 2000], FC_M106 = [200, 250, 400, 800], FSS_M106 = [500, 1000, 2000, 5000], FSL_M106 = [10, 25, 50, 100];
const att_M106 = (f, fc) => 10 * Math.log10(1 + (f / fc) ** 8);
const GOK_M106 = GS_M106.filter((g) => 0.01 * 1.2 * g <= 10).pop();
const lsb_M106 = (g) => 20 / 65536 / g / 0.01 * 100;
const FIT_M106 = (() => { for (const fs of FSS_M106) for (const fc of FC_M106) if (att_M106(200, fc) <= 1 && att_M106(fs - 200, fc) >= 40) return { fs, fc }; return null; })();
const FSLOK_M106 = FSL_M106.find((f) => f >= 2.56 * 10);

WQ.lab({
  title: ["M10-6 测试系统设计（设计）", "M10-6 Designing a measurement system (design)"],
  goal: ["为机器人关节力矩设计测量链：按过载不削波选放大倍数，算分辨率；按通带和抗混叠要求选滤波器截止频率和采样频率；给手环心率选采样频率。",
         "Design the measurement chain for a robot joint torque: choose the gain so overload does not clip and compute the resolution; choose the filter cut-off and sample rate from passband and anti-aliasing requirements; choose a wristband heart-rate sample rate."],
  scenes: [
    { id: "robot", robot: true, name: ["关节力矩测量链", "Joint-torque measurement chain"], hide: ["fsl"],
      problem: { title: ["机器人问题：力矩信号怎样进控制器", "Robot problem: getting the torque signal into the controller"],
                 text: ["力矩传感器满量程 100 N·m 输出 10 mV，碰撞时可能过载到 120%。ADC ±10 V、16 位。要关心的力矩变化最高 200 Hz：通带衰减 ≤ 1 dB，混叠进来的成分要衰减 ≥ 40 dB。选放大倍数、滤波器和采样频率。", "The torque sensor gives 10 mV at 100 N·m and may overload to 120% in a collision. The ADC is ±10 V, 16 bit. Torque changes of interest reach 200 Hz: ≤ 1 dB loss in the passband and ≥ 40 dB rejection of anything that would alias. Choose gain, filter and sample rate."] } },
    { id: "life", name: ["手环测心率", "Heart rate on a wristband"], hide: ["G", "lsb", "fc", "fs"],
      problem: { title: ["生活中的例子：手环多快采一次光信号", "Everyday example: how often a wristband samples its light sensor"],
                 text: ["手环用绿光测脉搏（PPG）。心率最高按 200 次/分算，波形要保留到 3 次谐波（约 10 Hz）。采样越快越费电。按 fs ≥ 2.56 倍最高频率选最省电的采样频率。", "A wristband measures pulse with green light (PPG). Take 200 beats/min as the highest rate and keep the waveform to the third harmonic (about 10 Hz). Faster sampling drains the battery. Choose the most economical rate with fs ≥ 2.56 × the highest frequency."] } },
  ],
  params: [
    { id: "G", name: ["放大倍数：0 ×100 / 1 ×200 / 2 ×500 / 3 ×1000 / 4 ×2000", "Gain: 0 ×100 / 1 ×200 / 2 ×500 / 3 ×1000 / 4 ×2000"], min: 0, max: 4, step: 1, value: 4, unit: "", digits: 0 },
    { id: "lsb", name: ["你算出的分辨率（1 个 LSB）", "Your resolution (1 LSB)"], min: 0, max: 0.05, step: 0.0001, value: 0, unit: "N·m", digits: 4 },
    { id: "fc", name: ["滤波器截止频率：0 200 / 1 250 / 2 400 / 3 800 Hz", "Filter cut-off: 0 200 / 1 250 / 2 400 / 3 800 Hz"], min: 0, max: 3, step: 1, value: 3, unit: "", digits: 0 },
    { id: "fs", name: ["采样频率：0 500 / 1 1000 / 2 2000 / 3 5000 Hz", "Sample rate: 0 500 / 1 1000 / 2 2000 / 3 5000 Hz"], min: 0, max: 3, step: 1, value: 0, unit: "", digits: 0 },
    { id: "fsl", name: ["手环采样：0 10 / 1 25 / 2 50 / 3 100 Hz", "Wristband rate: 0 10 / 1 25 / 2 50 / 3 100 Hz"], min: 0, max: 3, step: 1, value: 3, unit: "", digits: 0 },
  ],
  buttons: [{ id: "gsub", name: ["提交放大倍数与分辨率", "Submit gain and resolution"], primary: true }, { id: "fsub", name: ["提交滤波与采样", "Submit filter and sampling"] }, { id: "lsub", name: ["提交手环采样", "Submit wristband rate"] }],
  tasks: [
    { id: "gain", robot: true, text: ["选 120% 过载不削波的最大放大倍数，提交（和分辨率一起交）。", "Choose the largest gain that does not clip at 120% overload and submit (together with the resolution)."],
      demo: { scene: "robot", set: { G: GS_M106.indexOf(GOK_M106), lsb: +lsb_M106(GOK_M106).toFixed(4) }, press: ["gsub"], wait: 1 } },
    { id: "res", robot: true, text: ["按选定的放大倍数算 1 个 LSB 对应多少 N·m，提交（差 2% 以内）。", "With that gain compute how many N·m one LSB is and submit (within 2%)."],
      demo: { scene: "robot", set: { G: GS_M106.indexOf(GOK_M106), lsb: +lsb_M106(GOK_M106).toFixed(4) }, press: ["gsub"], wait: 1 } },
    { id: "filt", robot: true, text: ["选截止频率和采样频率：满足两条要求，采样频率尽量低（同一采样频率下截止频率任取满足的）。", "Choose cut-off and sample rate meeting both requirements with the lowest sample rate (any valid cut-off at that rate)."],
      demo: { scene: "robot", set: { fc: FC_M106.indexOf(FIT_M106.fc), fs: FSS_M106.indexOf(FIT_M106.fs) }, press: ["fsub"], wait: 1 } },
    { id: "ppg", text: ["手环：选最省电又够用的采样频率，提交。", "Wristband: choose the lowest adequate sample rate and submit."],
      demo: { scene: "life", set: { fsl: FSL_M106.indexOf(FSLOK_M106) }, press: ["lsub"], wait: 1 } },
  ],
  think: ["放大倍数太大和太小各有什么问题？为什么抗混叠滤波器必须放在 ADC 前面、不能靠采样后数字滤波？采样频率为什么常取 2.56 倍而不是刚好 2 倍？", "What goes wrong with too much and too little gain? Why must the anti-aliasing filter come before the ADC rather than a digital filter afterwards? Why is 2.56× commonly used rather than exactly 2×?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p;
    if (id === "gsub") { const g = GS_M106[p.G], a = g === GOK_M106, b = Math.abs(p.lsb / lsb_M106(g) - 1) <= 0.02; if (a) api.done("gain"); if (a && b) api.done("res");
      s.msg = api.T(`放大倍数${a ? "对" : 0.012 * g > 10 ? "太大，过载会削波" : "还能更大"}；分辨率${b ? "对" : "不对"}`, `gain ${a ? "right" : 0.012 * g > 10 ? "too high: overload clips" : "could be higher"}; resolution ${b ? "right" : "wrong"}`); }
    if (id === "fsub") { const fc = FC_M106[p.fc], fs = FSS_M106[p.fs], a1 = att_M106(200, fc) <= 1, a2 = att_M106(fs - 200, fc) >= 40;
      if (a1 && a2 && fs === FIT_M106.fs) { api.done("filt"); s.msg = api.T(`对了：fc ${fc} Hz、fs ${fs} Hz。`, `Correct: fc ${fc} Hz, fs ${fs} Hz.`); } else s.msg = !a1 ? api.T("通带衰减超过 1 dB。", "Passband loss exceeds 1 dB.") : !a2 ? api.T("混叠成分衰减不够 40 dB。", "Aliasing rejection below 40 dB.") : api.T("满足了，但采样频率还能更低。", "It works, but a lower sample rate would too."); }
    if (id === "lsub") { if (FSL_M106[p.fsl] === FSLOK_M106) { api.done("ppg"); s.msg = api.T(`对了：${FSLOK_M106} Hz。`, `Correct: ${FSLOK_M106} Hz.`); } else s.msg = FSL_M106[p.fsl] < 25.6 ? api.T("太低，谐波会混叠。", "Too low: harmonics alias.") : api.T("够了，但更费电。", "Enough, but it costs battery."); }
  },
  results(api) { const p = api.p, g = GS_M106[p.G], fc = FC_M106[p.fc], fs = FSS_M106[p.fs]; return { G: String(g), Vmax: (0.012 * g).toFixed(2), lsb: lsb_M106(g).toFixed(4), fc: String(fc), fs: String(fs), a1: att_M106(200, fc).toFixed(2), a2: att_M106(fs - 200, fc).toFixed(1) }; },
  readouts(api, s) {
    const p = api.p, f = api.fmt, rows = [];
    if (api.scene === "robot") { const g = GS_M106[p.G], fc = FC_M106[p.fc], fs = FSS_M106[p.fs]; rows.push([["满量程 / 120% 过载时 ADC 输入", "ADC input at FS / 120%"], `${f(0.01 * g, 2)} / ${f(0.012 * g, 2)} V`], [["200 Hz 处衰减", "Loss at 200 Hz"], `${f(att_M106(200, fc), 2)} dB`], [["fs − 200 Hz 处衰减", "Rejection at fs − 200 Hz"], `${f(att_M106(fs - 200, fc), 1)} dB`]); }
    else rows.push([["最高要保留的频率", "Highest frequency to keep"], "≈ 10 Hz"], [["你选的采样频率", "Your sample rate"], `${FSL_M106[p.fsl]} Hz`]);
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api) {
    const { w, h } = api, css = api.css, p = api.p;
    if (api.scene === "life") { const fs = FSL_M106[p.fsl], pts = []; for (let i = 0; i <= 400; i++) { const t = 3 * i / 400; pts.push([t, Math.sin(2 * Math.PI * 1.5 * t) + 0.4 * Math.sin(2 * Math.PI * 3 * t + 1) + 0.15 * Math.sin(2 * Math.PI * 4.5 * t)]); }
      const o = api.plot(w * 0.08, h * 0.1, w * 0.86, h * 0.7, [{ pts }], { xmin: 0, xmax: 3, ymin: -2, ymax: 2, xlabel: "t / s", ylabel: "PPG" });
      for (let t = 0; t <= 3; t += 1 / fs) { const y = Math.sin(2 * Math.PI * 1.5 * t) + 0.4 * Math.sin(2 * Math.PI * 3 * t + 1) + 0.15 * Math.sin(2 * Math.PI * 4.5 * t); api.circle(o.X(t), o.Y(y), 2.5, css("--red")); } return; }
    const g = GS_M106[p.G], fc = FC_M106[p.fc], fs = FSS_M106[p.fs], bw = w * 0.17, y0 = h * 0.18;
    [["传感器", "sensor", "10 mV FS"], [`放大 ×${g}`, `gain ×${g}`, `${(0.012 * g).toFixed(1)} V @120%`], [`滤波 ${fc} Hz`, `filter ${fc} Hz`, "4 阶 / 4th order"], [`ADC ${fs} Hz`, `ADC ${fs} Hz`, "±10 V 16 bit"]].forEach(([zh, en, sub], i) => {
      const x = w * 0.04 + i * (bw + w * 0.07); const bad = i === 1 && 0.012 * g > 10; api.rect(x, y0, bw, 66, bad ? "#ffcdd2" : "#e3f2fd", css("--ink"), 6); api.label(zh, x + 8, y0 + 20, css("--ink"), 12); api.label(en, x + 8, y0 + 36, css("--muted"), 10); api.label(sub, x + 8, y0 + 55, css("--muted"), 10); if (i < 3) api.arrow(x + bw + 4, y0 + 33, x + bw + w * 0.07 - 4, y0 + 33, css("--ink"), 2); });
    const pts = []; for (let f = 1; f <= 2500; f += 10) pts.push([f, Math.max(-80, -att_M106(f, fc))]);
    const o = api.plot(w * 0.08, h * 0.42, w * 0.86, h * 0.46, [{ pts }], { xmin: 0, xmax: 2500, ymin: -80, ymax: 5, xlabel: "f / Hz", ylabel: "dB" });
    api.rect(o.X(0), o.Y(5), o.X(200) - o.X(0), o.Y(-80) - o.Y(5), "rgba(46,125,50,0.12)", null, 0);
    if (fs - 200 <= 2500) api.rect(o.X(fs - 200), o.Y(5), o.X(Math.min(2500, fs + 200)) - o.X(fs - 200), o.Y(-80) - o.Y(5), "rgba(198,40,40,0.12)", null, 0);
    api.line(o.X(0), o.Y(-40), o.X(2500), o.Y(-40), css("--red"), 1); api.line(o.X(0), o.Y(-1), o.X(2500), o.Y(-1), "#2e7d32", 1);
    api.label(api.T("绿区：要保留的 0–200 Hz　红区：会折叠进来的频率", "green: 0–200 Hz to keep  red: frequencies that would fold in"), w * 0.08, h * 0.97, css("--muted"), 11);
  },
});
