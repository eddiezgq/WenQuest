// E2-3 负反馈放大（验证性，第 207 轮新写；同相放大器在 CircuitJS 里仿真，判定用解析值）。
// 实验台：运放同相放大，R_g = 1 kΩ，R_f = (A_f − 1) kΩ，开环增益 A = 10⁵、增益带宽积 1 MHz（典型通用运放量级）。
//   闭环 A_f = A/(1 + Aβ)，β = R_g/(R_g + R_f)；带宽 ≈ GBW/A_f；开环增益降一半时闭环只变 (ΔA/A)/(1 + Aβ)。
// 机器人问题：力传感器前置放大，要求带宽 ≥ 20 kHz，运放开环增益随温度降到一半时闭环增益变化 ≤ 0.03%。A_f 从 5、10、20、50、100 里取最大的可行值 → 20。
// 生活：汽车定速巡航，不加反馈时上坡车速掉 20%，环路增益 50 时只掉 20%/(1 + 50) = 0.39%。
const ticks_E23 = (api, o, xr, yr) => { const mu = api.css("--muted"), g = api.css("--grid");
  for (let x = xr[0]; x <= xr[1] + 1e-9; x += xr[2]) { api.line(o.X(x), o.Y(yr[0]), o.X(x), o.Y(yr[0]) - 4, mu, 1); if (x < xr[1] - 1e-9) api.label(api.fmt(x, xr[3] || 0), o.X(x), o.Y(yr[0]) + 13, mu, 10, "center"); }
  for (let y = yr[0]; y <= yr[1] + 1e-9; y += yr[2]) { api.line(o.X(xr[0]), o.Y(y), o.X(xr[1]), o.Y(y), g, 1); api.label(api.fmt(y, yr[3] || 0), o.X(xr[0]) - 4, o.Y(y) + 3, mu, 10, "right"); } };
const OA_E23 = { A: 1e5, gbw: 1e6 }, AFS_E23 = [5, 10, 20, 50, 100];
const af_E23 = (n, A) => { const b = 1 / n; return A / (1 + A * b); }, bw_E23 = (n) => OA_E23.gbw / n, sens_E23 = (n) => Math.abs(af_E23(n, OA_E23.A) - af_E23(n, OA_E23.A / 2)) / af_E23(n, OA_E23.A);
const NEED_E23 = { bw: 20000, sens: 0.0003 }, OK_E23 = AFS_E23.filter((n) => bw_E23(n) >= NEED_E23.bw && sens_E23(n) <= NEED_E23.sens), BEST_E23 = Math.max(...OK_E23);
const CRUISE_E23 = 20 / (1 + 50), rec_E23 = {};
function load_E23(api) { const n = AFS_E23[api.p.ai];
  api.load(["$ 1 0.000005 10.2 50 5 50", "v 64 400 64 256 0 0 40 0.1 0 0 0.5", "w 64 256 224 256 0", "a 224 240 384 240 0 15 -15 1000000", "w 224 224 224 160 0", `r 224 160 384 160 0 ${(n - 1) * 1000}`, "w 384 160 384 240 0",
    "r 224 160 224 80 0 1000", "w 224 80 144 80 0", "w 144 80 144 400 0", "w 64 400 144 400 0", "g 64 400 64 432 0", "207 384 240 448 240 0 Vo"].join("\n") + "\n"); }

WQ.lab({
  title: ["E2-3 负反馈放大", "E2-3 Negative-feedback amplifier"],
  goal: ["改同相放大器的反馈电阻，看闭环增益、带宽和增益稳定性怎样跟着变；给力传感器前置放大选闭环增益，同时满足带宽和温度稳定性；最后用定速巡航理解反馈压住扰动。",
         "Change the feedback resistor of a non-inverting amplifier and see how closed-loop gain, bandwidth and gain stability follow; choose the closed-loop gain of a force-sensor preamplifier meeting both bandwidth and temperature stability; finally see feedback suppress a disturbance in cruise control."],
  view: "circuit",
  circuit: "",
  scenes: [
    { id: "bench", name: ["增益、带宽与稳定性", "Gain, bandwidth and stability"], hide: ["pin"],
      problem: { title: ["实验台：用增益换来带宽和稳定", "Test rig: trade gain for bandwidth and stability"],
                 text: ["运放开环增益 10⁵、增益带宽积 1 MHz，R_g = 1 kΩ。把闭环增益设成 10 和 100 各记一次：闭环增益、带宽、开环增益掉一半时闭环增益变多少。", "The op-amp has open-loop gain 10⁵ and a 1 MHz gain-bandwidth product; R_g = 1 kΩ. Record with closed-loop gain 10 and 100: the gain, the bandwidth, and how much the gain changes if the open-loop gain halves."] } },
    { id: "robot", robot: true, name: ["力传感器前置放大", "Force-sensor preamp"], hide: ["pin"],
      problem: { title: ["机器人问题：腕部力传感器的放大器，冷热都要准", "Robot problem: the wrist force-sensor amplifier must be accurate hot or cold"],
                 text: ["要求带宽 ≥ 20 kHz（力控 4 kHz 采样留余量），运放开环增益随温度降一半时闭环增益变化 ≤ 0.03%（示例指标）。闭环增益从 5、10、20、50、100 里选最大的可行值。", "Bandwidth must be ≥ 20 kHz (margin for 4 kHz force-control sampling), and the closed-loop gain must change ≤ 0.03% when the open-loop gain halves with temperature (sample specs). Pick the largest feasible closed-loop gain of 5, 10, 20, 50, 100."] } },
    { id: "life", name: ["定速巡航", "Cruise control"], hide: ["ai"],
      problem: { title: ["生活中的例子：定速巡航上坡为什么几乎不掉速", "Everyday example: why cruise control barely slows on a hill"],
                 text: ["不加反馈时，上坡会让车速掉 20%；定速巡航的环路增益是 50（示例值）。加了反馈以后车速掉百分之几？", "Without feedback a hill would cut speed by 20%; the cruise control's loop gain is 50 (sample value). With feedback, by what percent does the speed drop?"] } },
  ],
  params: [
    { id: "ai", name: ["闭环增益：0 5 / 1 10 / 2 20 / 3 50 / 4 100", "Closed-loop gain: 0 5 / 1 10 / 2 20 / 3 50 / 4 100"], min: 0, max: 4, step: 1, value: 0, unit: "", digits: 0 },
    { id: "pin", name: ["你算出的掉速", "Your speed drop"], min: 0, max: 20, step: 0.01, value: 0, unit: "%", digits: 2 },
  ],
  buttons: [{ id: "rec", name: ["记录", "Record"], primary: true }, { id: "use", name: ["用这个增益", "Use this gain"] }, { id: "csub", name: ["提交", "Submit"] }],
  tasks: [
    { id: "fb", text: ["闭环增益 10 和 100 各记一次（表 1）。", "Record closed-loop gains 10 and 100 (Table 1)."], demo: { scene: "bench", steps: [{ set: { ai: 1 }, press: ["rec"] }, { set: { ai: 4 }, press: ["rec"] }], press: [], wait: 1 } },
    { id: "pick", robot: true, text: ["力传感器：选满足两条要求的最大闭环增益，按“用这个增益”（要先记录过）。", "Force sensor: choose the largest closed-loop gain meeting both specs and press Use this gain (record it first)."], demo: { scene: "robot", set: { ai: AFS_E23.indexOf(BEST_E23) }, press: ["rec", "use"], wait: 1 } },
    { id: "life", text: ["定速巡航：算出掉速（%）提交（差 0.01 以内）。", "Cruise control: compute the speed drop (%) and submit (within 0.01)."], demo: { scene: "life", set: { pin: +(CRUISE_E23).toFixed(2) }, press: ["csub"], wait: 1 } },
  ],
  think: ["负反馈除了稳定增益、展宽频带，还改变了什么（输入、输出电阻，非线性失真）？为什么增益带宽积是常数？反馈太深会带来什么问题（相位裕度、振荡）？",
          "Besides steadying gain and widening bandwidth, what else does negative feedback change (input and output resistance, distortion)? Why is the gain-bandwidth product constant? What goes wrong with too much feedback (phase margin, oscillation)?"],

  setupCircuit(api) { load_E23(api); },
  reset(api, s) { s.msg = s.msg || ""; load_E23(api); },
  change(api, s) { s.msg = ""; load_E23(api); },
  action(id, api, s) {
    const p = api.p, sc = api.scene, f = api.fmt, n = AFS_E23[p.ai];
    if (id === "rec" && sc !== "life") { rec_E23[n] = { af: af_E23(n, OA_E23.A), bw: bw_E23(n), sens: sens_E23(n) }; s.key = p.ai; if (sc === "bench" && rec_E23[10] && rec_E23[100]) api.done("fb");
      s.msg = api.T(`理想增益 ${n}：A_f = ${f(rec_E23[n].af, 3)}，带宽 ${f(rec_E23[n].bw / 1000, 0)} kHz，开环增益掉一半时 A_f 变 ${f(rec_E23[n].sens * 100, 4)}%。`, `Ideal gain ${n}: A_f = ${f(rec_E23[n].af, 3)}, bandwidth ${f(rec_E23[n].bw / 1000, 0)} kHz, A_f changes ${f(rec_E23[n].sens * 100, 4)}% if the open-loop gain halves.`); }
    if (id === "use" && sc === "robot") { if (s.key !== p.ai) { s.msg = api.T("先记录这个增益。", "Record this gain first."); return; }
      if (n === BEST_E23) { api.done("pick"); s.msg = api.T(`对了：增益 ${n} 带宽 ${f(bw_E23(n) / 1000, 0)} kHz，变化 ${f(sens_E23(n) * 100, 4)}%；增益 50 带宽刚够，但变化 ${f(sens_E23(50) * 100, 3)}% 超了。`, `Correct: gain ${n} gives ${f(bw_E23(n) / 1000, 0)} kHz and ${f(sens_E23(n) * 100, 4)}% change; gain 50 just meets bandwidth but changes ${f(sens_E23(50) * 100, 3)}%.`); }
      else s.msg = OK_E23.includes(n) ? api.T("满足，但还能取更大的增益。", "It passes, but a larger gain would too.") : bw_E23(n) < NEED_E23.bw ? api.T("带宽不够 20 kHz。", "Bandwidth below 20 kHz.") : api.T("温度稳定性不够：变化超过 0.03%。", "Not stable enough: change over 0.03%."); }
    if (id === "csub" && sc === "life") { if (Math.abs(p.pin - CRUISE_E23) <= 0.01) { api.done("life"); s.msg = api.T(`对了：20% / (1 + 50) = ${f(CRUISE_E23, 2)}%；反馈把扰动压小了 1 + 环路增益 倍。`, `Correct: 20% / (1 + 50) = ${f(CRUISE_E23, 2)}%; feedback shrinks the disturbance by 1 + loop gain.`); } else s.msg = api.T("不对：扰动除以 (1 + 环路增益)。", "Not right: divide the disturbance by (1 + loop gain)."); }
  },
  results(api) { const o = { best: String(BEST_E23), cruise: CRUISE_E23.toFixed(2) }; AFS_E23.forEach((n) => { const r = rec_E23[n]; o["f" + n] = r ? r.af.toFixed(3) : ""; o["b" + n] = r ? (r.bw / 1000).toFixed(0) : ""; o["s" + n] = r ? (r.sens * 100).toFixed(4) : ""; }); return o; },
  readouts(api, s) { const rows = [], f = api.fmt, v = api.v("Vo"); if (api.scene !== "life") rows.push([["仿真输出（输入 0.1 V）", "Simulated output (0.1 V in)"], Number.isFinite(v) ? f(v, 4) + " V" : "—"]); if (s.msg) rows.push([["结果", "Result"], s.msg]); return rows; },
  draw(api, s) {
    const { w, h } = api, css = api.css, mu = css("--muted"), sc = api.scene;
    if (sc === "life") { const x0 = w * 0.3, bw = w * 0.55; [[api.T("不加反馈", "no feedback"), 20, "#e53935"], [api.T("定速巡航", "cruise control"), CRUISE_E23, "#43a047"]].forEach(([t, v, c], i) => { const y = h * 0.28 + i * h * 0.3; api.label(t, x0 - 8, y + 14, css("--ink"), 13, "right"); api.rect(x0, y, Math.max(2, bw * v / 22), h * 0.18, c, null, 3); api.label(api.T("掉速", "drop") + (i ? " ?" : " 20%"), x0 + Math.max(2, bw * v / 22) + 6, y + 14, css("--ink"), 12); }); return; }
    const series = [], cs = ["#90caf9", "#64b5f6", "#1e88e5", "#1565c0", "#0d47a1"]; AFS_E23.forEach((n, i) => { if (!rec_E23[n] && n !== AFS_E23[api.p.ai]) return; const pts = []; for (let k = 0; k <= 120; k++) { const fr = 10 ** (1 + 6 * k / 120); pts.push([Math.log10(fr), 20 * Math.log10(n / Math.hypot(1, fr / bw_E23(n)))]); } series.push({ pts, color: cs[i] }); });
    const ol = []; for (let k = 0; k <= 120; k++) { const fr = 10 ** (1 + 6 * k / 120); ol.push([Math.log10(fr), 20 * Math.log10(OA_E23.A / Math.hypot(1, fr / (OA_E23.gbw / OA_E23.A)))]); } series.unshift({ pts: ol, color: "#bdbdbd" });
    const o = api.plot(w * 0.08, h * 0.1, w * 0.86, h * 0.72, series, { xmin: 1, xmax: 7, ymin: 0, ymax: 100, xlabel: "lg(f / Hz)", ylabel: api.T("增益 / dB", "gain / dB") });
    ticks_E23(api, o, [1, 7, 1, 0], [0, 100, 20, 0]); if (sc === "robot") api.line(o.X(Math.log10(20000)), o.Y(0), o.X(Math.log10(20000)), o.Y(100), "#fb8c00", 1, [5, 4]);
    api.label(api.T("灰：开环　蓝：闭环（记录过的和当前的）", "grey: open loop  blue: closed loop (recorded and current)"), o.X(1), o.Y(0) + 28, mu, 11);
  },
});
