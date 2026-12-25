// J5-6 单管共射放大电路（第 207 轮新写）。
// 分压式偏置：VCC = 12 V，Rb1 = 电位器（20–100 kΩ），Rb2 = 20 kΩ，Rc = 2.4 kΩ，Re = 1 kΩ（有旁路电容），负载 RL = ∞ 或 2.4 kΩ。
// 晶体管 β = 120（学生不知道），U_BE = 0.7 V，r_be = 300 Ω + (β+1)·26 mV / I_E。
// 电压放大倍数 A_u = −β (Rc ∥ RL) / r_be；输出在 U_CE 降到 0.3 V（饱和）或 i_C 降到 0（截止）时削波。
// 表：直流电压读到 0.01 V；示波器读交流峰值到 1 mV（输出 0.01 V）。
const VCC_J56 = 12, RB2_J56 = 20e3, RC_J56 = 2400, RE_J56 = 1000, B_J56 = 120;
function q_J56(Rb1k) {
  const Rb1 = Rb1k * 1e3, VBB = VCC_J56 * RB2_J56 / (Rb1 + RB2_J56), RB = Rb1 * RB2_J56 / (Rb1 + RB2_J56);
  let IB = Math.max(0, (VBB - 0.7) / (RB + (B_J56 + 1) * RE_J56)), IC = B_J56 * IB;
  let VCE = VCC_J56 - IC * RC_J56 - (IC + IB) * RE_J56;
  if (VCE < 0.3) { IC = (VCC_J56 - 0.3) / (RC_J56 + RE_J56); VCE = 0.3; }      // 饱和
  const IE = IC + IB, rbe = 300 + (B_J56 + 1) * 0.026 / Math.max(IE, 1e-6);
  return { IC, VCE, VE: IE * RE_J56, VB: IE * RE_J56 + 0.7, rbe };
}
function out_J56(p, t) {                       // 输出瞬时值（交流部分，V）
  const Q = q_J56(p.Rb1), RLp = p.RL ? RC_J56 * 2400 / (RC_J56 + 2400) : RC_J56, Au = B_J56 * RLp / Q.rbe;
  const vi = p.ui / 1000 * Math.sin(2 * Math.PI * t), vo = -Au * vi;
  const lo = -(Q.VCE - 0.3), hi = Q.IC * RLp;           // 削波：下饱和、上截止
  return { vi, vo: Math.max(lo, Math.min(hi, vo)), Au, lo, hi };
}
const rec_J56 = { robot: [], life: [] };

WQ.lab({
  title: ["J5-6 单管共射放大电路", "J5-6 Single-transistor common-emitter amplifier"],
  goal: ["调静态工作点，测电压放大倍数和负载的影响，看工作点过高、过低时的饱和失真和截止失真，测最大不失真输出。",
         "Set the operating point, measure the voltage gain and the effect of the load, see saturation and cut-off distortion when the point is too high or too low, and find the largest undistorted output."],
  scenes: [
    { id: "life", name: ["耳机放大器", "Headphone amplifier"],
      problem: { title: ["生活中的例子：声音为什么会“破”", "Everyday example: why sound “breaks up”"],
                 text: ["小功放把音量开得太大，声音就破了——输出波形被削平了。先把工作点调好，测放大倍数。", "Turn a small amplifier up too far and the sound breaks up: the output waveform is clipped. Set the operating point and measure the gain."] } },
    { id: "robot", robot: true, name: ["力传感器信号放大", "Force-sensor amplifier"],
      problem: { title: ["机器人问题：力传感器的信号多大会削顶", "Robot problem: how large a force signal clips"],
                 text: ["机器人手腕力传感器的交流信号先经一级共射放大再进 ADC。信号太大就削顶，测量就错了。工作点设好后，输入加到多大开始失真？", "A robot wrist force sensor's AC signal passes one common-emitter stage before the ADC. Too large a signal clips and the reading is wrong. With the operating point set, how large can the input be?"] } },
  ],
  params: [
    { id: "Rb1", name: ["上偏电阻 Rb1（电位器）", "Upper bias Rb1 (pot)"], min: 20, max: 100, step: 0.5, value: 30, unit: "kΩ", digits: 1 },
    { id: "RL", name: ["负载：0 不接（∞）/ 1 接 2.4 kΩ", "Load: 0 none (∞) / 1 2.4 kΩ"], min: 0, max: 1, step: 1, value: 0, unit: "", digits: 0 },
    { id: "ui", name: ["输入信号峰值 u_i", "Input peak u_i"], min: 1, max: 100, step: 1, value: 10, unit: "mV", digits: 0 },
    { id: "Ain", name: ["你测得的放大倍数 |A_u|（RL = 2.4 kΩ）", "Your gain |A_u| (RL = 2.4 kΩ)"], min: 0, max: 300, step: 0.1, value: 0, unit: "", digits: 1 },
    { id: "vom", name: ["你测得的最大不失真输出峰值", "Your largest undistorted output peak"], min: 0, max: 10, step: 0.01, value: 0, unit: "V", digits: 2 },
  ],
  buttons: [{ id: "rec", name: ["记录静态工作点", "Record operating point"], primary: true }, { id: "start", name: ["加信号", "Apply signal"] }, { id: "reset", name: ["去掉信号", "Remove signal"] }, { id: "submit", name: ["提交", "Submit"] }],
  tasks: [
    { id: "q", text: ["调 Rb1 使 U_CE 在 5.5–6.5 V 之间，测 U_B、U_E、U_C，记录静态工作点。", "Adjust Rb1 so U_CE is 5.5–6.5 V, measure U_B, U_E, U_C and record the operating point."],
      demo: { scene: "life", set: { Rb1: 69 }, press: ["rec"], wait: 1 } },
    { id: "gain", text: ["工作点调好后，u_i = 10 mV，分别测 RL = ∞ 和 2.4 kΩ 时的输出，提交 RL = 2.4 kΩ 时的 |A_u|（相差 5% 以内）。", "With the point set and u_i = 10 mV, measure the output with RL = ∞ and 2.4 kΩ; submit |A_u| for RL = 2.4 kΩ (within 5%)."],
      demo: { scene: "life", set: { Rb1: 69, RL: 1, ui: 10, Ain: 69.3 }, press: ["rec", "start", "submit"], wait: 1 } },
    { id: "vom", robot: true, text: ["力传感器：工作点在 U_CE ≈ 6 V、RL = 2.4 kΩ，逐渐加大输入，看哪一边先削波，提交最大不失真输出峰值（相差 10% 以内）。再把工作点调高、调低，各是什么失真？", "Force sensor: with U_CE ≈ 6 V and RL = 2.4 kΩ, raise the input until one side clips and submit the largest undistorted output peak (within 10%). Then move the point up and down: which distortion is which?"],
      demo: { scene: "robot", set: { Rb1: 69, RL: 1, ui: 30, vom: 2.11 }, press: ["rec", "start", "submit"], wait: 1 } },
  ],
  think: ["输出削顶（波形上半部被削平）是饱和失真还是截止失真？接上负载后放大倍数为什么下降？旁路电容去掉会怎样？", "Is a flattened top saturation or cut-off distortion? Why does the gain drop with a load? What happens without the bypass capacitor?"],

  reset(api, s) { s.t = 0; s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  update(dt, api, s) { s.t += dt * 0.6; },
  action(id, api, s) {
    const p = api.p, Q = q_J56(p.Rb1), r = rec_J56[api.scene];
    if (id === "rec") { r.push({ Rb1: p.Rb1, VB: Q.VB, VE: Q.VE, VC: Q.VE + Q.VCE, VCE: Q.VCE }); if (Q.VCE >= 5.5 && Q.VCE <= 6.5 && api.scene === "life") api.done("q"); s.msg = api.T("已记录。", "Recorded."); }
    if (id === "submit") {
      const ok = Q.VCE >= 5.5 && Q.VCE <= 6.5;
      if (!ok) { s.msg = api.T("先把工作点调到 U_CE 5.5–6.5 V。", "Set U_CE to 5.5–6.5 V first."); return; }
      if (api.scene === "life") {
        const Au = B_J56 * (RC_J56 * 2400 / (RC_J56 + 2400)) / Q.rbe;
        if (Math.abs(p.Ain / Au - 1) <= 0.05) { api.done("gain"); s.msg = api.T("对了。", "Correct."); } else s.msg = api.T("不对：|A_u| = 输出峰值 / 输入峰值，RL 要接 2.4 kΩ。", "Not quite: |A_u| = output peak / input peak with RL = 2.4 kΩ.");
      } else {
        const o = out_J56({ ...p, RL: 1 }, 0.25), m = Math.min(-o.lo, o.hi);
        if (!p.RL) { s.msg = api.T("要接 RL = 2.4 kΩ。", "Use RL = 2.4 kΩ."); return; }
        if (Math.abs(p.vom / m - 1) <= 0.1) { api.done("vom"); s.msg = api.T(`对了：先削波的是${-o.lo < o.hi ? "下半周（饱和）" : "上半周（截止）"}。`, `Correct: the ${-o.lo < o.hi ? "lower half (saturation)" : "upper half (cut-off)"} clips first.`); }
        else s.msg = api.T("不对：慢慢加大输入，刚开始削波时输出的峰值。", "Not quite: the output peak just as clipping begins.");
      }
    }
  },
  results(api) { const o = {}; rec_J56[api.scene].slice(-4).forEach((q, i) => { o[`Rb${i + 1}`] = q.Rb1.toFixed(1); o[`VB${i + 1}`] = q.VB.toFixed(2); o[`VE${i + 1}`] = q.VE.toFixed(2); o[`VC${i + 1}`] = q.VC.toFixed(2); o[`VCE${i + 1}`] = q.VCE.toFixed(2); }); return o; },
  readouts(api, s) {
    const p = api.p, Q = q_J56(p.Rb1), f = api.fmt;
    const rows = [[["U_B / U_E / U_C", "U_B / U_E / U_C"], `${f(Q.VB, 2)} / ${f(Q.VE, 2)} / ${f(Q.VE + Q.VCE, 2)} V`], [["U_CE（= U_C − U_E）", "U_CE (= U_C − U_E)"], `${f(Q.VCE, 2)} V`]];
    if (api.running) {
      let mx = -1e9, mn = 1e9; for (let k = 0; k < 200; k++) { const o = out_J56(p, k / 200); mx = Math.max(mx, o.vo); mn = Math.min(mn, o.vo); }
      rows.push([["示波器：输入 / 输出峰值", "Scope: input / output peak"], `${p.ui} mV / +${f(mx, 2)} −${f(-mn, 2)} V`]);
      if (Math.abs(mx + mn) > 0.02 * Math.max(mx, -mn)) rows.push([["波形", "Waveform"], api.T("失真（上下不对称，被削平）", "distorted (clipped, asymmetric)")]);
    } else rows.push([["示波器", "Scope"], api.T("没加信号：点“加信号”", "no signal: press Apply signal")]);
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api, s) {
    const { w, h } = api, css = api.css, p = api.p;
    const o0 = out_J56(p, 0), vmax = Math.max(0.5, Math.abs(o0.Au) * p.ui / 1000 * 1.2, 6);
    const pts = [], ipts = [];
    for (let k = 0; k <= 300; k++) { const t = (s.t || 0) + k / 300 * 2; const o = out_J56(p, t); pts.push([k / 150, api.running ? o.vo : 0]); ipts.push([k / 150, api.running ? o.vi * 1000 / 100 * vmax : 0]); }
    api.plot(w * 0.06, h * 0.08, w * 0.88, h * 0.4, [{ pts: ipts, color: css("--muted") }, { pts, color: css("--accent") }], { xmin: 0, xmax: 2, ymin: -vmax, ymax: vmax, xlabel: api.T("周期", "periods"), ylabel: api.T("蓝：输出 u_o / V；灰：输入（放大显示）", "blue: output u_o / V; grey: input (scaled)") });
    // 电路简图
    const y = h * 0.62, x = w * 0.5;
    api.label(`VCC 12 V`, x, y, css("--ink"), 12, "center");
    api.label(`Rb1 ${p.Rb1.toFixed(1)} kΩ   Rc 2.4 kΩ`, x, y + 22, css("--ink"), 12, "center");
    api.label(`Rb2 20 kΩ   Re 1 kΩ（${api.T("旁路", "bypassed")}）   RL ${p.RL ? "2.4 kΩ" : "∞"}`, x, y + 44, css("--ink"), 12, "center");
    const Q = q_J56(p.Rb1);
    api.label(api.T(`工作点 I_C = ${(Q.IC * 1000).toFixed(2)} mA，U_CE = ${Q.VCE.toFixed(2)} V`, `operating point I_C = ${(Q.IC * 1000).toFixed(2)} mA, U_CE = ${Q.VCE.toFixed(2)} V`), x, y + 72, css("--accent"), 13, "center");
  },
});
