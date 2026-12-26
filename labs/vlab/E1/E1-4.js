// E1-4 RLC 串联谐振（验证性，第 207 轮新写；电路在 CircuitJS 里实时仿真，读数取仿真波形的峰值，判定用解析值）。
// 实验台：1 V 正弦源接 L = 10 mH、C = 0.1 µF、R = 50 Ω 串联，测电阻电压 U_R（∝ 电流）。f0 = 1/(2π√(LC)) = 5033 Hz，Q = √(L/C)/R = 6.32，通频带 f0/Q = 796 Hz。
// 机器人问题：AGV 无线充电（示例值）：发射线圈 24 µH、回路电阻 0.5 Ω，工作频率 85 kHz（SAE J2954 的频段），串联电容取多大才谐振？C = 1/((2πf)²L) = 146.1 nF。
// 生活：收音机调到 1000 kHz，线圈 200 µH，可变电容要调到 1/((2πf)²L) = 126.7 pF。
const RLC_E14 = { L: 0.01, C: 1e-7, R: 50 }, F0_E14 = 1 / (2 * Math.PI * Math.sqrt(RLC_E14.L * RLC_E14.C)), Q_E14 = Math.sqrt(RLC_E14.L / RLC_E14.C) / RLC_E14.R, BW_E14 = F0_E14 / Q_E14;
const amp_E14 = (f, L, C, R) => { const w = 2 * Math.PI * f; return R / Math.hypot(R, w * L - 1 / (w * C)); };   // U_R / U_s
const FS_E14 = []; for (let f = 1000; f <= 10000; f += 100) FS_E14.push(f);
const FPEAK_E14 = FS_E14.reduce((a, f) => (amp_E14(f, RLC_E14.L, RLC_E14.C, RLC_E14.R) > amp_E14(a, RLC_E14.L, RLC_E14.C, RLC_E14.R) ? f : a), FS_E14[0]);
const WPT_E14 = { f: 85000, L: 24e-6, R: 0.5, V: 10 }, CW_E14 = 1 / ((2 * Math.PI * WPT_E14.f) ** 2 * WPT_E14.L);
const RADIO_E14 = { f: 1e6, L: 200e-6 }, CR_E14 = 1 / ((2 * Math.PI * RADIO_E14.f) ** 2 * RADIO_E14.L), rec_E14 = {}, buf_E14 = [];
const ticks_E14 = (api, o, xr, yr) => { const mu = api.css("--muted"), g = api.css("--grid");
  for (let x = xr[0]; x <= xr[1] + 1e-9; x += xr[2]) { api.line(o.X(x), o.Y(yr[0]), o.X(x), o.Y(yr[0]) - 4, mu, 1); if (x < xr[1] - 1e-9) api.label(api.fmt(x, xr[3] || 0), o.X(x), o.Y(yr[0]) + 13, mu, 10, "center"); }
  for (let y = yr[0]; y <= yr[1] + 1e-9; y += yr[2]) { api.line(o.X(xr[0]), o.Y(y), o.X(xr[1]), o.Y(y), g, 1); api.label(api.fmt(y, yr[3] || 0), o.X(xr[0]) - 4, o.Y(y) + 3, mu, 10, "right"); } };
const SETTLE_E14 = { bench: 0.003, robot: 0.0006, life: 0.0002 };
function load_E14(api) { buf_E14.length = 0; const p = api.p, sc = api.scene;
  const L = sc === "bench" ? ["$ 1 0.000002 10.2 50 5 50", `v 64 320 64 96 0 1 ${p.f} 1 0 0 0.5`, "l 64 96 224 96 0 0.01 0", "c 224 96 384 96 0 1e-7 0", "r 384 96 384 320 0 50"]
    : sc === "robot" ? ["$ 1 1e-7 10.2 50 5 50", "v 64 320 64 96 0 1 85000 10 0 0 0.5", "l 64 96 224 96 0 0.000024 0", `c 224 96 384 96 0 ${p.cap * 1e-9} 0`, "r 384 96 384 320 0 0.5"]
    : ["$ 1 2e-8 10.2 50 5 50", "v 64 320 64 96 0 1 1000000 1 0 0 0.5", "l 64 96 224 96 0 0.0002 0", "c 224 96 384 96 0 1.267e-10 0", "r 384 96 384 320 0 20"];
  api.load([...L, "w 64 320 384 320 0", "g 64 320 64 352 0", "207 384 96 432 96 0 Ur"].join("\n") + "\n"); }

WQ.lab({
  title: ["E1-4 RLC 串联谐振", "E1-4 Series RLC resonance"],
  goal: ["扫频测 RLC 串联电路的电流，找谐振频率，算品质因数和通频带；给 AGV 无线充电线圈选谐振电容；最后算收音机调台时的可变电容。",
         "Sweep the frequency of a series RLC circuit, find resonance, and work out the quality factor and bandwidth; choose the resonant capacitor for an AGV's wireless-charging coil; finally compute a radio's tuning capacitance."],
  view: "circuit",
  circuit: "",
  scenes: [
    { id: "bench", name: ["扫频", "Frequency sweep"], hide: ["cap", "pin"],
      problem: { title: ["实验台：哪个频率下电流最大？", "Test rig: at which frequency is the current largest?"],
                 text: ["1 V 正弦源接 10 mH、0.1 µF、50 Ω 串联，测电阻电压 U_R（和电流成正比）。改频率逐点记录，至少 6 个点，要包括峰值和两侧。", "A 1 V sine source drives 10 mH, 0.1 µF and 50 Ω in series; measure the resistor voltage U_R (proportional to current). Step the frequency and record at least six points, including the peak and both sides of it."] } },
    { id: "robot", robot: true, name: ["无线充电线圈", "Wireless-charging coil"], hide: ["f", "pin"],
      problem: { title: ["机器人问题：AGV 停到充电位，线圈要谐振才送得进电", "Robot problem: a docked AGV charges well only if the coil is resonant"],
                 text: ["发射线圈 24 µH、回路电阻 0.5 Ω，用 85 kHz、10 V 驱动（示例值）。串联电容取多大，回路正好谐振、电流最大？", "The transmit coil is 24 µH with 0.5 Ω loop resistance, driven at 85 kHz, 10 V (sample values). What series capacitance makes the loop resonate with the largest current?"] } },
    { id: "life", name: ["收音机调台", "Radio tuning"], hide: ["f", "cap"],
      problem: { title: ["生活中的例子：转动调台旋钮，就是在调电容", "Everyday example: turning the tuning knob changes a capacitor"],
                 text: ["收音机的调谐线圈 200 µH（示例值）。要收 1000 kHz 的电台，可变电容要调到多少 pF？", "The radio's tuning coil is 200 µH (sample value). To receive a 1000 kHz station, how many pF must the variable capacitor be set to?"] } },
  ],
  params: [
    { id: "f", name: ["信号频率", "Frequency"], min: 1000, max: 10000, step: 100, value: 2000, unit: "Hz", digits: 0 },
    { id: "cap", name: ["串联电容", "Series capacitance"], min: 50, max: 300, step: 0.5, value: 100, unit: "nF", digits: 1 },
    { id: "pin", name: ["你算出的电容", "Your capacitance"], min: 0, max: 500, step: 0.1, value: 0, unit: "pF", digits: 1 },
  ],
  buttons: [{ id: "rec", name: ["记录这一点", "Record this point"], primary: true }, { id: "use", name: ["用这个电容", "Use this capacitor"] }, { id: "csub", name: ["提交电容", "Submit capacitance"] }],
  tasks: [
    { id: "sweep", text: ["扫频：记录至少 6 个频率，包括峰值点和两侧（表 1）。", "Sweep: record at least six frequencies, including the peak and both sides (Table 1)."],
      demo: { scene: "bench", steps: [3000, 4000, 4600, FPEAK_E14, 5500, 7000].map((f) => ({ set: { f }, press: ["rec"] })), press: [], wait: 1 } },
    { id: "wpt", robot: true, text: ["无线充电：调电容到谐振（差 1% 以内），按“用这个电容”。", "Wireless charging: tune the capacitor to resonance (within 1%) and press Use this capacitor."],
      demo: { scene: "robot", set: { cap: Math.round(CW_E14 * 1e9 * 2) / 2 }, press: ["use"], wait: 1 } },
    { id: "life", text: ["收音机：算出电容（pF）提交（差 1% 以内）。", "Radio: compute the capacitance (pF) and submit (within 1%)."], demo: { scene: "life", set: { pin: +(CR_E14 * 1e12).toFixed(1) }, press: ["csub"], wait: 1 } },
  ],
  think: ["谐振时电感和电容上的电压各是电源电压的几倍（Q 倍）？为什么无线充电线圈要用高 Q，而收音机的选择性也靠 Q？电阻增大到 100 Ω，通频带变成多少？",
          "At resonance, how many times the source voltage appear across L and C (Q times)? Why does wireless charging want high Q, and why does a radio's selectivity also depend on Q? If R rose to 100 Ω, what would the bandwidth become?"],

  setupCircuit(api) { load_E14(api); },
  reset(api, s) { s.msg = s.msg || ""; load_E14(api); },
  change(api, s) { s.msg = ""; load_E14(api); },
  action(id, api, s) {
    const p = api.p, sc = api.scene, f = api.fmt;
    if (id === "rec" && sc === "bench") { rec_E14[p.f] = amp_E14(p.f, RLC_E14.L, RLC_E14.C, RLC_E14.R); const ks = Object.keys(rec_E14).map(Number);
      const ok = ks.length >= 6 && rec_E14[FPEAK_E14] != null && ks.some((x) => x < FPEAK_E14) && ks.some((x) => x > FPEAK_E14); if (ok) api.done("sweep");
      s.msg = api.T(`${p.f} Hz：U_R = ${f(rec_E14[p.f], 3)} V。${ok ? `峰值在 ${FPEAK_E14} Hz 档；计算 f0 = ${f(F0_E14, 0)} Hz，Q = ${f(Q_E14, 2)}，通频带 ${f(BW_E14, 0)} Hz。` : `已记 ${ks.length} 点。`}`,
        `${p.f} Hz: U_R = ${f(rec_E14[p.f], 3)} V. ${ok ? `Peak at the ${FPEAK_E14} Hz step; computed f0 = ${f(F0_E14, 0)} Hz, Q = ${f(Q_E14, 2)}, bandwidth ${f(BW_E14, 0)} Hz.` : `${ks.length} points so far.`}`); }
    if (id === "use" && sc === "robot") { const c = p.cap * 1e-9, I = WPT_E14.V * amp_E14(WPT_E14.f, WPT_E14.L, c, WPT_E14.R) / WPT_E14.R;
      if (Math.abs(c - CW_E14) <= 0.01 * CW_E14) { api.done("wpt"); s.msg = api.T(`对了：C = 1/((2π·85 kHz)² × 24 µH) = ${f(CW_E14 * 1e9, 1)} nF，电流 ${f(I, 1)} A（峰值），Q = ${f(Math.sqrt(WPT_E14.L / CW_E14) / WPT_E14.R, 1)}。`, `Correct: C = 1/((2π·85 kHz)² × 24 µH) = ${f(CW_E14 * 1e9, 1)} nF, current ${f(I, 1)} A peak, Q = ${f(Math.sqrt(WPT_E14.L / CW_E14) / WPT_E14.R, 1)}.`); }
      else s.msg = api.T(`没谐振：电流只有 ${f(I, 2)} A（谐振时 20 A）。`, `Not resonant: only ${f(I, 2)} A (20 A at resonance).`); }
    if (id === "csub" && sc === "life") { const c = CR_E14 * 1e12; if (Math.abs(p.pin - c) <= 0.01 * c) { api.done("life"); s.msg = api.T(`对了：C = 1/((2π × 10⁶)² × 200 µH) = ${f(c, 1)} pF。`, `Correct: C = 1/((2π × 10⁶)² × 200 µH) = ${f(c, 1)} pF.`); } else s.msg = api.T("不对：C = 1/((2πf)²L)。", "Not right: C = 1/((2πf)²L)."); }
  },
  results(api) { const o = { f0: F0_E14.toFixed(0), q: Q_E14.toFixed(2), bw: BW_E14.toFixed(0), fpk: String(FPEAK_E14), cw: (CW_E14 * 1e9).toFixed(1), cr: (CR_E14 * 1e12).toFixed(1) };
    o.pts = Object.keys(rec_E14).map(Number).sort((a, b) => a - b).map((k) => `${k} Hz: ${rec_E14[k].toFixed(3)} V`).join("; "); return o; },
  readouts(api, s) { const rows = [], f = api.fmt, t = api.simTime(), v = api.v("Ur");
    if (Number.isFinite(v)) { const last = buf_E14[buf_E14.length - 1]; if (last && t < last[0]) buf_E14.length = 0; if (t > SETTLE_E14[api.scene]) buf_E14.push([t, v]); if (buf_E14.length > 300) buf_E14.shift(); }
    const pk = buf_E14.length > 30 ? Math.max(...buf_E14.slice(-200).map((x) => Math.abs(x[1]))) : NaN;
    rows.push([["仿真 U_R 峰值（稳态，采样）", "Simulated U_R peak (steady, sampled)"], Number.isFinite(pk) ? f(pk, 3) + " V" : "—"]);
    if (api.scene === "bench") rows.push([["计算 U_R", "Computed U_R"], f(amp_E14(api.p.f, RLC_E14.L, RLC_E14.C, RLC_E14.R), 3) + " V"]);
    if (s.msg) rows.push([["结果", "Result"], s.msg]); return rows; },
  draw(api, s) {
    const { w, h } = api, css = api.css, sc = api.scene, mu = css("--muted");
    if (sc === "bench") { const curve = FS_E14.map((fr) => [fr, amp_E14(fr, RLC_E14.L, RLC_E14.C, RLC_E14.R)]), ks = Object.keys(rec_E14).map(Number);
      const o = api.plot(w * 0.08, h * 0.1, w * 0.86, h * 0.72, ks.length >= 6 ? [{ pts: curve, color: "rgba(30,136,229,0.35)" }] : [], { xmin: 1000, xmax: 10000, ymin: 0, ymax: 1.1, xlabel: "f / Hz", ylabel: "U_R / V" });
      ticks_E14(api, o, [1000, 10000, 1000, 0], [0, 1, 0.2, 1]); ks.forEach((k) => api.circle(o.X(k), o.Y(rec_E14[k]), 4, "#e53935", null)); api.line(o.X(api.p.f), o.Y(0), o.X(api.p.f), o.Y(1.1), "#fb8c00", 1, [4, 3]);
      api.label(api.T("红点：你记录的点（记满 6 个后显示理论曲线）", "red: your points (theory curve appears after six)"), o.X(1000), o.Y(0) + 28, mu, 11); return; }
    if (sc === "robot") { const pts = []; for (let c = 50; c <= 300; c += 1) pts.push([c, WPT_E14.V * amp_E14(WPT_E14.f, WPT_E14.L, c * 1e-9, WPT_E14.R) / WPT_E14.R]);
      const o = api.plot(w * 0.08, h * 0.1, w * 0.86, h * 0.72, [{ pts, color: "#1e88e5" }], { xmin: 50, xmax: 300, ymin: 0, ymax: 22, xlabel: "C / nF", ylabel: api.T("回路电流峰值 / A", "loop current peak / A") });
      ticks_E14(api, o, [50, 300, 50, 0], [0, 20, 5, 0]); const I = WPT_E14.V * amp_E14(WPT_E14.f, WPT_E14.L, api.p.cap * 1e-9, WPT_E14.R) / WPT_E14.R; api.circle(o.X(api.p.cap), o.Y(I), 5, "#e53935", null); return; }
    const x0 = w * 0.08, x1 = w * 0.92, y = h * 0.45, F = (k) => x0 + (k - 440) / 1220 * (x1 - x0); api.rect(x0, y - 18, x1 - x0, 36, "#3e2723", null, 6);
    for (let k = 500; k <= 1600; k += 100) { api.line(F(k), y - 18, F(k), y - 8, "#ffe0b2", 1); api.label(String(k), F(k), y + 12, "#ffe0b2", 10, "center"); }
    api.line(F(1000), y - 26, F(1000), y + 26, "#e53935", 3); api.label("kHz", x1 - 4, y - 24, mu, 11, "right"); api.label(api.T("L = 200 µH，C = ? pF", "L = 200 µH, C = ? pF"), x0, h * 0.85, mu, 12);
  },
});
