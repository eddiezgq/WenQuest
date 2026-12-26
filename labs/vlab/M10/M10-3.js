// M10-3 振动测量（第 207 轮新写）。对标振动台 + 加速度计 + 动态信号分析仪。
// 简谐振动：位移幅值 x = a/(2πf)²，速度幅值 v = a/(2πf)。加速度计安装后的系统是一个二阶系统，安装谐振频率 fn：
//   幅值比 |H| = 1/√[(1 − r²)² + (2ζr)²]，r = f/fn，ζ = 0.05（示例值）；钢螺栓安装 fn ≈ 10 kHz，磁座 ≈ 2 kHz，手持探针 ≈ 500 Hz（示例量级）。
// 自由衰减：对数衰减率 δ = ln(x1/x2)，ζ = δ/√(4π² + δ²)，fn = fd/√(1 − ζ²)。机械臂示例：fn = 8 Hz、ζ = 0.03。
const MNT_M103 = [{ zh: "磁座", en: "magnetic base", fn: 2000 }, { zh: "钢螺栓", en: "steel stud", fn: 10000 }, { zh: "手持探针", en: "hand probe", fn: 500 }];
const H_M103 = (f, fn) => { const r = f / fn; return 1 / Math.sqrt((1 - r * r) ** 2 + (2 * 0.05 * r) ** 2); };
const DRV_M103 = (f) => (f <= 100 ? 0.1e-3 * (2 * Math.PI * f) ** 2 : 9.87 * (f / 100));       // 振动台：100 Hz 以下等位移 0.1 mm，以上加速度随频率线性增加（示例控制方式）
const X50_M103 = DRV_M103(50) * H_M103(50, 10000) / (2 * Math.PI * 50) ** 2 * 1e6;           // 50 Hz 时由读数算出的位移幅值 μm
const ARM_M103 = { fn: 8, z: 0.03, A: 2.0 }, ARMD_M103 = (() => { const wd = 2 * Math.PI * ARM_M103.fn * Math.sqrt(1 - ARM_M103.z ** 2), Td = 2 * Math.PI / wd, pk = []; for (let k = 0; k < 6; k++) { const t = (Math.PI / 2 - Math.atan(ARM_M103.z / Math.sqrt(1 - ARM_M103.z ** 2))) / wd + k * Td; pk.push(ARM_M103.A * Math.exp(-ARM_M103.z * 2 * Math.PI * ARM_M103.fn * t) * Math.sin(wd * t)); } return { Td, pk }; })();
const WM_M103 = { a: 3.0, f: 20 }, VR_M103 = WM_M103.a / (2 * Math.PI * WM_M103.f) * 1000;
const rec_M103 = [];

WQ.lab({
  title: ["M10-3 振动测量", "M10-3 Vibration measurement"],
  goal: ["用加速度计测振动：由加速度换算位移、速度；看安装方式（安装谐振）对测量的影响；由自由衰减求机械臂的固有频率和阻尼比；按速度有效值看洗衣机振动。",
         "Measure vibration with an accelerometer: convert acceleration to displacement and velocity; see how mounting (its resonance) affects the reading; find a robot arm's natural frequency and damping from free decay; rate a washing machine by RMS velocity."],
  scenes: [
    { id: "bench", name: ["振动台与加速度计", "Shaker and accelerometer"], hide: ["fn", "zeta", "vin"],
      problem: { title: ["实验台：振动台上装加速度计", "Test rig: an accelerometer on a shaker"],
                 text: ["振动台按设定频率振动，加速度计读峰值加速度。50 Hz 时台面位移幅值是多少？再换几种安装方式在 1 kHz 测，看哪种读得准。", "The shaker vibrates at the set frequency and the accelerometer reads peak acceleration. What is the table's displacement amplitude at 50 Hz? Then measure at 1 kHz with different mountings to see which reads true."] } },
    { id: "robot", robot: true, name: ["机械臂急停后的余振", "Robot arm ringing after a stop"], hide: ["f", "mount", "xin", "vin"],
      problem: { title: ["机器人问题：机械臂停下来还在晃", "Robot problem: the arm keeps shaking after it stops"],
                 text: ["机械臂伸直急停后，末端加速度计测到衰减的余振（右图）。读出振动周期和相邻峰值，求固有频率和阻尼比——控制器要据此调输入整形。", "After an emergency stop with the arm outstretched, the tip accelerometer records decaying ringing (right). Read the period and successive peaks and find the natural frequency and damping ratio, which the controller needs for input shaping."] } },
    { id: "life", name: ["洗衣机脱水振动", "Washing machine spin vibration"], hide: ["f", "mount", "xin", "fn", "zeta"],
      problem: { title: ["生活中的例子：洗衣机脱水时机身振得多厉害", "Everyday example: how hard does the cabinet shake when spinning?"],
                 text: ["脱水转速 1200 r/min（20 Hz），机身上的加速度计读加速度有效值 3.0 m/s²。振动烈度常用速度有效值（mm/s）衡量，算出来。", "At 1200 r/min spin (20 Hz) a cabinet accelerometer reads 3.0 m/s² RMS. Vibration severity is usually rated by RMS velocity (mm/s); compute it."] } },
  ],
  params: [
    { id: "f", name: ["振动频率", "Frequency"], min: 10, max: 2000, step: 10, value: 50, unit: "Hz", digits: 0 },
    { id: "mount", name: ["安装：0 磁座 / 1 钢螺栓 / 2 手持探针", "Mount: 0 magnet / 1 stud / 2 hand probe"], min: 0, max: 2, step: 1, value: 0, unit: "", digits: 0 },
    { id: "xin", name: ["你算出的位移幅值", "Your displacement amplitude"], min: 0, max: 300, step: 0.5, value: 0, unit: "μm", digits: 1 },
    { id: "fn", name: ["你算出的固有频率", "Your natural frequency"], min: 0, max: 20, step: 0.01, value: 0, unit: "Hz", digits: 2 },
    { id: "zeta", name: ["你算出的阻尼比", "Your damping ratio"], min: 0, max: 0.2, step: 0.0005, value: 0, unit: "", digits: 4 },
    { id: "vin", name: ["你算出的速度有效值", "Your RMS velocity"], min: 0, max: 60, step: 0.1, value: 0, unit: "mm/s", digits: 1 },
  ],
  buttons: [{ id: "rec", name: ["记录读数", "Record reading"], primary: true }, { id: "sub", name: ["提交", "Submit"] }],
  tasks: [
    { id: "disp", text: ["振动台：钢螺栓安装、50 Hz，读峰值加速度，算位移幅值（μm），提交（差 2% 以内）。", "Shaker: stud mount at 50 Hz; read the peak acceleration, compute the displacement amplitude (μm) and submit (within 2%)."],
      demo: { scene: "bench", set: { f: 50, mount: 1, xin: +X50_M103.toFixed(1) }, press: ["rec", "sub"], wait: 1 } },
    { id: "mount", text: ["振动台：在 1 kHz 用三种安装方式各记录一次，和台面的真实加速度比，找出误差不超过 5% 的那种。", "Shaker: at 1 kHz record with all three mountings, compare with the table's true acceleration and find the one within 5%."],
      demo: { scene: "bench", set: {}, press: [], steps: [0, 1, 2].map((m) => ({ set: { f: 1000, mount: m }, press: ["rec"] })), wait: 1 } },
    { id: "decay", robot: true, text: ["机械臂：由周期和相邻峰值求固有频率、阻尼比，提交（频率差 2%、阻尼比差 5% 以内）。", "Robot arm: from the period and successive peaks find fn and ζ and submit (fn within 2%, ζ within 5%)."],
      demo: { scene: "robot", set: { fn: ARM_M103.fn, zeta: ARM_M103.z }, press: ["sub"], wait: 1 } },
    { id: "wash", text: ["洗衣机：算速度有效值，提交（差 2% 以内）。", "Washing machine: compute the RMS velocity and submit (within 2%)."],
      demo: { scene: "life", set: { vin: +VR_M103.toFixed(1) }, press: ["sub"], wait: 1 } },
  ],
  think: ["为什么低频振动看位移、中频看速度、高频看加速度？加速度计的安装谐振频率为什么要比被测频率高很多？阻尼比小的机械臂为什么停得慢？", "Why look at displacement at low frequency, velocity in the middle and acceleration at high frequency? Why must the mounting resonance be well above the measured frequency? Why does a lightly damped arm settle slowly?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p, sc = api.scene;
    if (id === "rec" && sc === "bench") { const a = DRV_M103(p.f), m = a * H_M103(p.f, MNT_M103[p.mount].fn); rec_M103.push({ f: p.f, mount: p.mount, a, m }); s.msg = api.T(`读数 ${m.toFixed(2)} m/s²`, `reading ${m.toFixed(2)} m/s²`);
      const ok = rec_M103.filter((r) => r.f === 1000); if (new Set(ok.map((r) => r.mount)).size === 3) api.done("mount"); }
    if (id === "sub") {
      if (sc === "bench") { if (Math.abs(p.xin / X50_M103 - 1) <= 0.02) { api.done("disp"); s.msg = api.T(`对了：约 ${X50_M103.toFixed(1)} μm。`, `Correct: about ${X50_M103.toFixed(1)} μm.`); } else s.msg = api.T("不对：x = a/(2πf)²。", "Not quite: x = a/(2πf)²."); }
      if (sc === "robot") { const a = Math.abs(p.fn / ARM_M103.fn - 1) <= 0.02, b = Math.abs(p.zeta / ARM_M103.z - 1) <= 0.05; if (a && b) { api.done("decay"); s.msg = api.T("对了。", "Correct."); } else s.msg = api.T(`频率${a ? "对" : "不对"}，阻尼比${b ? "对" : "不对"}`, `fn ${a ? "right" : "wrong"}, ζ ${b ? "right" : "wrong"}`); }
      if (sc === "life") { if (Math.abs(p.vin / VR_M103 - 1) <= 0.02) { api.done("wash"); s.msg = api.T(`对了：约 ${VR_M103.toFixed(1)} mm/s。`, `Correct: about ${VR_M103.toFixed(1)} mm/s.`); } else s.msg = api.T("不对：v = a/(2πf)。", "Not quite: v = a/(2πf)."); }
    }
  },
  results() { const o = {}; rec_M103.slice(-8).forEach((r, i) => { o[`f${i + 1}`] = String(r.f); o[`m${i + 1}`] = MNT_M103[r.mount].zh; o[`a${i + 1}`] = r.a.toFixed(2); o[`r${i + 1}`] = r.m.toFixed(2); }); return o; },
  readouts(api, s) {
    const p = api.p, sc = api.scene, f = api.fmt, rows = [];
    if (sc === "bench") { const a = DRV_M103(p.f); rows.push([["加速度计读数（峰值）", "Accelerometer (peak)"], `${f(a * H_M103(p.f, MNT_M103[p.mount].fn), 2)} m/s²`]); if (p.f === 1000) rows.push([["台面真实加速度（参考传感器）", "True table acceleration (reference)"], `${f(a, 2)} m/s²`]); }
    if (sc === "robot") rows.push([["振动周期 Td", "Period Td"], `${f(ARMD_M103.Td * 1000, 2)} ms`], [["相邻正峰值", "Successive positive peaks"], ARMD_M103.pk.map((q) => f(q, 3)).join(" ") + " m/s²"]);
    if (sc === "life") rows.push([["加速度有效值 / 频率", "RMS acceleration / frequency"], "3.0 m/s² / 20 Hz"]);
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api) {
    const { w, h } = api, css = api.css, p = api.p, sc = api.scene, pts = [];
    if (sc === "bench") { const a = DRV_M103(p.f) * H_M103(p.f, MNT_M103[p.mount].fn), T = 3 / p.f; for (let i = 0; i <= 300; i++) { const t = T * i / 300; pts.push([t * 1000, a * Math.sin(2 * Math.PI * p.f * t)]); }
      const A = Math.max(5, a * 1.2); api.plot(w * 0.08, h * 0.1, w * 0.86, h * 0.7, [{ pts }], { xmin: 0, xmax: T * 1000, ymin: -A, ymax: A, xlabel: "t / ms", ylabel: "a / (m/s²)" });
      api.label(api.T(`安装：${MNT_M103[p.mount].zh}（安装谐振约 ${MNT_M103[p.mount].fn} Hz）`, `mount: ${MNT_M103[p.mount].en} (resonance ≈ ${MNT_M103[p.mount].fn} Hz)`), w * 0.08, h * 0.92, css("--muted"), 12); return; }
    if (sc === "robot") { const wd = 2 * Math.PI * ARM_M103.fn * Math.sqrt(1 - ARM_M103.z ** 2); for (let i = 0; i <= 600; i++) { const t = 0.8 * i / 600; pts.push([t, ARM_M103.A * Math.exp(-ARM_M103.z * 2 * Math.PI * ARM_M103.fn * t) * Math.sin(wd * t)]); }
      api.plot(w * 0.08, h * 0.1, w * 0.86, h * 0.72, [{ pts }], { xmin: 0, xmax: 0.8, ymin: -2.2, ymax: 2.2, xlabel: "t / s", ylabel: "a / (m/s²)" }); return; }
    for (let i = 0; i <= 400; i++) { const t = 0.2 * i / 400; pts.push([t, 3 * Math.SQRT2 * Math.sin(2 * Math.PI * 20 * t) + 0.4 * Math.sin(2 * Math.PI * 137 * t)]); }
    api.plot(w * 0.08, h * 0.1, w * 0.86, h * 0.72, [{ pts }], { xmin: 0, xmax: 0.2, ymin: -6, ymax: 6, xlabel: "t / s", ylabel: "a / (m/s²)" });
  },
});
