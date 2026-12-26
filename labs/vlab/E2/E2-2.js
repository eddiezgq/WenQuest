// E2-2 差分放大（验证性，第 207 轮新写；电路在 CircuitJS 里仿真，直流输入测差模、共模增益，判定用解析值）。
// 实验台：长尾对管，±12 V，R_C = 10 kΩ，尾电阻 R_T = 10 kΩ，β = 100。I_T ≈ (12 − 0.6)/R_T = 1.14 mA，每管 I_C = α I_T/2。
//   单端输出差模增益 A_d = R_C I_C/(2V_T)（V_T = 25.9 mV，与仿真器一致）≈ 109；共模增益 A_c ≈ α R_C/(2R_T) ≈ 0.495；CMRR ≈ 220（46.9 dB）。
//   尾部换成恒流源（1.14 mA，内阻 1 MΩ）：A_c ≈ 0.005，CMRR ≈ 22000（86.9 dB）。
// 机器人问题：电机驱动的电流采样电阻上信号 10 mV（差模），PWM 开关带来 2 V 共模干扰（示例值）；要求共模误差 ≤ 差模输出的 1%，尾部用电阻还是恒流源？
// 生活：话筒平衡线（卡侬线）把 1 V 的交流哼声当共模，前级 CMRR 60 dB，剩下多少？1 V / 1000 = 1 mV。
const DP_E22 = { rc: 10000, rt: 10000, rcs: 1e6, it: 0.00114, beta: 100, vt: 0.025865 }, AL_E22 = DP_E22.beta / (DP_E22.beta + 1);
const AD_E22 = DP_E22.rc * AL_E22 * DP_E22.it / 2 / (2 * DP_E22.vt), AC_E22 = (tail) => AL_E22 * DP_E22.rc / (2 * (tail ? DP_E22.rcs : DP_E22.rt)), CMRR_E22 = (tail) => AD_E22 / AC_E22(tail);
const NOISE_E22 = { sig: 0.010, cm: 2 }, err_E22 = (tail) => AC_E22(tail) * NOISE_E22.cm / (AD_E22 * NOISE_E22.sig), XLR_E22 = 1 / 1000 * 1000, rec_E22 = {};
function load_E22(api) { const sc = api.scene, p = api.p, tail = sc === "robot" ? p.tail : 0;
  const v1 = sc === "robot" ? NOISE_E22.cm + NOISE_E22.sig / 2 : p.mode ? 1 : 0.001, v2 = sc === "robot" ? NOISE_E22.cm - NOISE_E22.sig / 2 : p.mode ? 1 : -0.001;
  api.load(["$ 1 0.000005 10.2 50 5 50", "v 32 400 32 80 0 0 40 12 0 0 0.5", "v 32 560 32 400 0 0 40 12 0 0 0.5", "w 32 80 240 80 0", "w 240 80 384 80 0", "r 240 80 240 224 0 10000", "r 384 80 384 224 0 10000",
    "t 192 240 240 240 0 1 -0.5 0.5 100 default", "t 432 240 384 240 0 1 -0.5 0.5 100 default", "w 240 256 240 304 0", "w 240 304 312 304 0", "w 384 256 384 304 0", "w 384 304 344 304 0", "w 344 304 312 304 0",
    tail ? "i 312 304 312 560 0 0.00114" : "r 312 304 312 560 0 10000", tail ? "r 344 304 344 560 0 1000000" : "w 344 560 344 560 0", "w 32 560 312 560 0", "w 344 560 312 560 0",
    `v 192 400 192 240 0 0 40 ${v1} 0 0 0.5`, `v 432 400 432 240 0 0 40 ${v2} 0 0 0.5`, "w 32 400 192 400 0", "w 192 400 432 400 0", "g 32 400 32 432 0", "207 240 224 288 224 0 C1", "207 384 224 336 224 0 C2"].join("\n") + "\n"); }

WQ.lab({
  title: ["E2-2 差分放大", "E2-2 Differential amplifier"],
  goal: ["在仿真器里给长尾对管分别加差模、共模输入，测两种增益，算共模抑制比；看尾部换成恒流源后共模抑制好多少；给电机电流采样选差分放大器的尾部；最后算平衡话筒线剩下的哼声。",
         "Apply differential and common-mode inputs to a long-tailed pair in the simulator, measure both gains and compute the common-mode rejection ratio; see how much a current-source tail improves it; choose the tail for a motor current-sense amplifier; finally work out the hum left on a balanced microphone line."],
  view: "circuit",
  circuit: "",
  scenes: [
    { id: "bench", name: ["差模与共模", "Differential and common mode"], hide: ["tail", "pin"],
      problem: { title: ["实验台：两个输入一起动，输出几乎不动", "Test rig: move both inputs together and the output barely moves"],
                 text: ["±12 V 供电，R_C = 10 kΩ，尾电阻 10 kΩ。先加差模输入（+1 mV、−1 mV），再加共模输入（两边都 1 V），各记一次 V_C2 的变化，算 A_d、A_c 和 CMRR。", "±12 V supplies, R_C = 10 kΩ, 10 kΩ tail. Apply a differential input (+1 mV, −1 mV), then a common-mode input (1 V on both), record the change of V_C2 each time, and work out A_d, A_c and CMRR."] } },
    { id: "robot", robot: true, name: ["电流采样", "Current sensing"], hide: ["mode", "pin"],
      problem: { title: ["机器人问题：采样电阻上 10 mV，旁边 PWM 带来 2 V 共模干扰", "Robot problem: 10 mV across the shunt, 2 V of common-mode PWM noise beside it"],
                 text: ["电机电流采样信号 10 mV（差模），PWM 开关带来 2 V 共模干扰（示例值）。要求共模干扰造成的输出误差 ≤ 差模输出的 1%。尾部用 10 kΩ 电阻还是恒流源（1 MΩ 内阻）？", "The current-sense signal is 10 mV differential, with 2 V of common-mode noise from PWM switching (sample values). The output error from the common mode must be ≤ 1% of the differential output. Tail: 10 kΩ resistor or current source (1 MΩ output resistance)?"] } },
    { id: "life", name: ["平衡话筒线", "Balanced mic line"], hide: ["mode", "tail"],
      problem: { title: ["生活中的例子：舞台上的卡侬线为什么不怕干扰", "Everyday example: why stage XLR cables shrug off interference"],
                 text: ["长话筒线上感应出 1 V 交流哼声，两根芯线上一样大，是共模。前级 CMRR 60 dB（单位增益），输出里还剩多少毫伏？", "A long mic cable picks up 1 V of mains hum, equal on both cores: common mode. The preamp's CMRR is 60 dB (unity gain). How many millivolts remain at the output?"] } },
  ],
  params: [
    { id: "mode", name: ["输入：0 差模 ±1 mV / 1 共模 1 V", "Input: 0 differential ±1 mV / 1 common mode 1 V"], min: 0, max: 1, step: 1, value: 0, unit: "", digits: 0 },
    { id: "tail", name: ["尾部：0 电阻 10 kΩ / 1 恒流源", "Tail: 0 10 kΩ resistor / 1 current source"], min: 0, max: 1, step: 1, value: 0, unit: "", digits: 0 },
    { id: "pin", name: ["你算出的剩余哼声", "Your residual hum"], min: 0, max: 100, step: 0.1, value: 0, unit: "mV", digits: 1 },
  ],
  buttons: [{ id: "rec", name: ["记录", "Record"], primary: true }, { id: "use", name: ["用这种尾部", "Use this tail"] }, { id: "hsub", name: ["提交", "Submit"] }],
  tasks: [
    { id: "cm", text: ["差模、共模各记一次（表 1），得出 CMRR。", "Record the differential and the common-mode case (Table 1) and get the CMRR."],
      demo: { scene: "bench", steps: [{ set: { mode: 0 }, press: ["rec"] }, { set: { mode: 1 }, press: ["rec"] }], press: [], wait: 1 } },
    { id: "tail", robot: true, text: ["电流采样：选共模误差 ≤ 1% 的尾部，按“用这种尾部”。", "Current sensing: choose the tail keeping common-mode error ≤ 1% and press Use this tail."], demo: { scene: "robot", set: { tail: 1 }, press: ["use"], wait: 1 } },
    { id: "life", text: ["话筒线：算出剩余哼声（mV）提交。", "Mic line: compute the residual hum (mV) and submit."], demo: { scene: "life", set: { pin: XLR_E22 }, press: ["hsub"], wait: 1 } },
  ],
  think: ["为什么差分对的共模增益取决于尾部电阻，而差模增益几乎不受影响？恒流源的内阻再大，CMRR 还会受什么限制（两管、两个 R_C 不对称）？",
          "Why does the pair's common-mode gain depend on the tail resistance while the differential gain hardly does? However large the current source's resistance, what still limits CMRR (mismatch between the two transistors and the two R_C)?"],

  setupCircuit(api) { load_E22(api); },
  reset(api, s) { s.msg = s.msg || ""; load_E22(api); },
  change(api, s) { s.msg = ""; load_E22(api); },
  action(id, api, s) {
    const p = api.p, sc = api.scene, f = api.fmt;
    if (id === "rec" && sc === "bench") { const d = p.mode ? AC_E22(0) * 1 : AD_E22 * 0.002; rec_E22[p.mode] = d; const both = rec_E22[0] != null && rec_E22[1] != null; if (both) api.done("cm");
      s.msg = api.T(`${p.mode ? "共模 1 V" : "差模 2 mV"}：V_C2 变化 ${f(d, 4)} V，${p.mode ? `A_c = ${f(AC_E22(0), 3)}` : `A_d = ${f(AD_E22, 1)}`}。${both ? `CMRR = ${f(CMRR_E22(0), 0)}（${f(20 * Math.log10(CMRR_E22(0)), 1)} dB）。` : ""}`,
        `${p.mode ? "Common mode 1 V" : "Differential 2 mV"}: V_C2 changes ${f(d, 4)} V, ${p.mode ? `A_c = ${f(AC_E22(0), 3)}` : `A_d = ${f(AD_E22, 1)}`}.${both ? ` CMRR = ${f(CMRR_E22(0), 0)} (${f(20 * Math.log10(CMRR_E22(0)), 1)} dB).` : ""}`); }
    if (id === "use" && sc === "robot") { const e = err_E22(p.tail);
      if (e <= 0.01) { api.done("tail"); s.msg = api.T(`对了：恒流源尾部 A_c = ${f(AC_E22(1), 4)}，共模误差 ${f(AC_E22(1) * 2 * 1000, 1)} mV，是信号输出 ${f(AD_E22 * 0.01, 3)} V 的 ${f(e * 100, 2)}%；CMRR ${f(20 * Math.log10(CMRR_E22(1)), 1)} dB。`, `Correct: with the current-source tail A_c = ${f(AC_E22(1), 4)}, the common-mode error is ${f(AC_E22(1) * 2 * 1000, 1)} mV, ${f(e * 100, 2)}% of the ${f(AD_E22 * 0.01, 3)} V signal output; CMRR ${f(20 * Math.log10(CMRR_E22(1)), 1)} dB.`); }
      else s.msg = api.T(`不行：电阻尾部共模误差 ${f(AC_E22(0) * 2, 3)} V，是信号输出的 ${f(e * 100, 0)}%。`, `No: with the resistor tail the common-mode error is ${f(AC_E22(0) * 2, 3)} V, ${f(e * 100, 0)}% of the signal output.`); }
    if (id === "hsub" && sc === "life") { if (Math.abs(p.pin - XLR_E22) <= 0.05) { api.done("life"); s.msg = api.T("对了：60 dB 是 1000 倍，1 V / 1000 = 1 mV。", "Correct: 60 dB is a factor of 1000; 1 V / 1000 = 1 mV."); } else s.msg = api.T("不对：60 dB 对应多少倍？", "Not right: what factor is 60 dB?"); }
  },
  results(api) { const g = (k) => (rec_E22[k] != null ? rec_E22[k].toFixed(4) : ""); return { dd: g(0), dc: g(1), ad: AD_E22.toFixed(1), ac0: AC_E22(0).toFixed(3), cmrr0: (20 * Math.log10(CMRR_E22(0))).toFixed(1), ac1: AC_E22(1).toFixed(4), cmrr1: (20 * Math.log10(CMRR_E22(1))).toFixed(1), err0: (err_E22(0) * 100).toFixed(0), err1: (err_E22(1) * 100).toFixed(2), hum: XLR_E22.toFixed(1) }; },
  readouts(api, s) { const rows = [], f = api.fmt, v = (n) => { const x = api.v(n); return Number.isFinite(x) ? f(x, 4) : "—"; };
    if (api.scene !== "life") rows.push([["仿真 V_C1 / V_C2", "Simulated V_C1 / V_C2"], `${v("C1")} / ${v("C2")} V`]); if (s.msg) rows.push([["结果", "Result"], s.msg]); return rows; },
  draw(api, s) {
    const { w, h } = api, css = api.css, mu = css("--muted"), ink = css("--ink"), sc = api.scene, f = api.fmt;
    if (sc === "bench") { const xs = [w * 0.04, w * 0.34, w * 0.6]; [api.T("输入", "Input"), api.T("V_C2 变化 / V", "ΔV_C2 / V"), api.T("增益", "Gain")].forEach((t, i) => api.label(t, xs[i], h * 0.22, mu, 13));
      [0, 1].forEach((k) => { const y = h * (0.48 + 0.26 * k), r = rec_E22[k]; api.label(k ? api.T("共模 1 V", "common 1 V") : api.T("差模 ±1 mV", "diff ±1 mV"), xs[0], y, ink, 13); api.label(r != null ? f(r, 4) : "—", xs[1], y, ink, 13); api.label(r != null ? (k ? f(AC_E22(0), 3) : f(AD_E22, 1)) : "—", xs[2], y, ink, 13); }); return; }
    const bars = sc === "robot" ? [[api.T("信号输出", "signal out"), AD_E22 * 0.01, "#1e88e5"], [api.T("共模误差：电阻尾", "CM error: resistor"), AC_E22(0) * 2, "#e53935"], [api.T("共模误差：恒流源", "CM error: current src"), AC_E22(1) * 2, "#43a047"]]
      : [[api.T("哼声（输入）", "hum in"), 1, "#e53935"], [api.T("差分后", "after diff amp"), 0.001, "#43a047"]];
    const x0 = w * 0.42, bw = w * 0.46; bars.forEach(([t, v, c], i) => { const y = h * 0.2 + i * h * 0.24; api.label(t, x0 - 8, y + 14, ink, 12, "right"); api.rect(x0, y, Math.max(2, bw * v / 1.2), h * 0.16, c, null, 3); api.label(f(v, v < 0.1 ? 4 : 3) + " V", x0 + Math.max(2, bw * v / 1.2) + 6, y + 14, ink, 12); });
  },
});
