// J5-7 集成运放的应用（第 207 轮新写）。
// 运放 ±12 V 供电，输出最大约 ±11 V（超出就削波）；看作理想运放。
// 反相放大：R1 = 10 kΩ，A_u = −Rf/R1；输入 1 kHz 正弦，峰值 0.20 V。
// 积分器：R = 10 kΩ，输入 1 kHz、±1 V 方波，输出三角波峰峰值 = 1 V × (T/2)/(RC)。
// 差分放大（应变电桥）：两路输入 2.501 V、2.499 V（差 2 mV、共模 2.5 V），R1 = R2 = 1 kΩ，Rf = R3，u_o = (Rf/R1)(u₊ − u₋)。
// 示波器读峰值到 0.01 V。
const RAIL_J57 = 11;
const clip_J57 = (v) => Math.max(-RAIL_J57, Math.min(RAIL_J57, v));
function wave_J57(sc, p, t) {                 // t 以周期计；返回 [输入, 输出]（V）
  if (sc === "inv") { const vi = 0.2 * Math.sin(2 * Math.PI * t); return [vi, clip_J57(-p.Rf / 10 * vi)]; }
  if (sc === "integ") {
    const ph = ((t % 1) + 1) % 1, vi = ph < 0.5 ? 1 : -1, Vpp = 0.5e-3 / (10e3 * p.C * 1e-9);
    const vo = ph < 0.5 ? Vpp / 2 - Vpp * ph * 2 : -Vpp / 2 + Vpp * (ph - 0.5) * 2;      // 反相积分：输入为正时输出下降
    return [vi, clip_J57(vo)];
  }
  return [0.002, clip_J57(p.Rf / 1 * 0.002)];
}
const rec_J57 = {};

WQ.lab({
  title: ["J5-7 集成运放的应用", "J5-7 Applications of operational amplifiers"],
  goal: ["用运放搭反相放大器、积分器和差分放大器，测放大倍数、积分波形，按要求选电阻、电容。", "Build an inverting amplifier, an integrator and a difference amplifier with an op-amp; measure gain and waveforms; choose resistors and capacitors to a requirement."],
  scenes: [
    { id: "inv", name: ["反相放大器（话筒前置）", "Inverting amplifier (mic preamp)"], hide: ["C"],
      problem: { title: ["生活中的例子：话筒前置放大", "Everyday example: a microphone preamp"],
                 text: ["话筒信号只有零点几伏，先用运放放大 10 倍再送去录音。增益太大会削波。", "A microphone gives only a few tenths of a volt; an op-amp amplifies it tenfold before recording. Too much gain clips."] } },
    { id: "integ", name: ["积分器", "Integrator"], hide: ["Rf"], params: { C: { value: 10 } } },
    { id: "diff", robot: true, name: ["应变电桥差分放大", "Strain-bridge difference amplifier"], hide: ["C"], params: { Rf: { value: 100 } },
      problem: { title: ["机器人问题：力传感器电桥信号放大", "Robot problem: amplifying a force-sensor bridge"],
                 text: ["机器人手腕力传感器的应变电桥满载只输出 2 mV 差模信号，还叠着 2.5 V 共模电压。用差分放大器把它放大到 2.00 V 送进 ADC，共模电压要被抑制掉。", "A robot wrist sensor's strain bridge gives only 2 mV differential at full load, riding on 2.5 V common mode. A difference amplifier must raise it to 2.00 V for the ADC while rejecting the common mode."] } },
  ],
  params: [
    { id: "Rf", name: ["反馈电阻 Rf", "Feedback Rf"], min: 1, max: 2000, step: 1, value: 50, unit: "kΩ", digits: 0 },
    { id: "C", name: ["积分电容 C", "Integrating C"], min: 1, max: 200, step: 0.5, value: 10, unit: "nF", digits: 1 },
  ],
  buttons: [{ id: "start", name: ["开机", "Power on"], primary: true }, { id: "reset", name: ["关机", "Off"] }, { id: "rec", name: ["记录波形读数", "Record the readings"] }],
  tasks: [
    { id: "inv", text: ["反相放大：选 Rf 使 A_u = −10，开机看输入、输出反相，读出输出峰值并记录（A_u 相差 1% 以内）。再把 Rf 加大，看什么时候削波。", "Inverting: choose Rf for A_u = −10, power on, see the inverted output, read its peak and record (A_u within 1%). Then raise Rf and see when it clips."],
      demo: { scene: "inv", set: { Rf: 100 }, press: ["start", "rec"], wait: 1 } },
    { id: "integ", text: ["积分器：选 C 使输出三角波峰峰值为 2.0 V（相差 5% 以内），记录。", "Integrator: choose C for a 2.0 V peak-to-peak triangle (within 5%) and record."],
      demo: { scene: "integ", set: { C: 25 }, press: ["start", "rec"], wait: 1 } },
    { id: "diff", robot: true, text: ["差分放大：选 Rf 使满载输出 2.00 V（相差 1% 以内），记录。输出里还有没有 2.5 V 共模？", "Difference amplifier: choose Rf for a 2.00 V full-load output (within 1%) and record. Is any of the 2.5 V common mode left?"],
      demo: { scene: "diff", set: { Rf: 1000 }, press: ["start", "rec"], wait: 1 } },
  ],
  think: ["“虚短”“虚断”是什么意思？反相放大器的输入电阻是多少？积分器为什么要在电容两端并一个大电阻？差分放大器的四个电阻不匹配会怎样？", "What do “virtual short” and “virtual open” mean? What is the inverting amplifier's input resistance? Why does an integrator need a large resistor across C? What if the difference amplifier's resistors are mismatched?"],

  reset(api, s) { s.t = 0; s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  update(dt, api, s) { s.t += dt * 0.5; },
  action(id, api, s) {
    if (id !== "rec") return;
    if (!api.running) { s.msg = api.T("先开机。", "Power on first."); return; }
    const sc = api.scene, p = api.p;
    let mx = -1e9, mn = 1e9; for (let k = 0; k < 400; k++) { const [, o] = wave_J57(sc, p, k / 400); mx = Math.max(mx, o); mn = Math.min(mn, o); }
    rec_J57[sc] = { Rf: p.Rf, C: p.C, mx, mn };
    if (sc === "inv" && Math.abs(-p.Rf / 10 + 10) <= 0.1 && mx < RAIL_J57) api.done("inv");
    if (sc === "integ" && Math.abs((mx - mn) / 2 - 1) <= 0.05) api.done("integ");
    if (sc === "diff" && Math.abs(mx / 2 - 1) <= 0.01) api.done("diff");
    s.msg = api.T("已记录。", "Recorded.");
  },
  results(api) { const r = rec_J57[api.scene]; return r ? { Rf: r.Rf, C: r.C, vmax: r.mx.toFixed(2), vmin: r.mn.toFixed(2), vpp: (r.mx - r.mn).toFixed(2) } : {}; },
  readouts(api, s) {
    const sc = api.scene, p = api.p, f = api.fmt, rows = [];
    if (!api.running) rows.push([["状态", "State"], api.T("没开机", "off")]);
    else {
      let mx = -1e9, mn = 1e9; for (let k = 0; k < 400; k++) { const [, o] = wave_J57(sc, p, k / 400); mx = Math.max(mx, o); mn = Math.min(mn, o); }
      if (sc === "diff") rows.push([["输入 u₊ / u₋", "Inputs u₊ / u₋"], "2.501 / 2.499 V"], [["输出", "Output"], `${f(mx, 2)} V`]);
      else rows.push([["输出最大 / 最小", "Output max / min"], `${f(mx, 2)} / ${f(mn, 2)} V`], [["输出峰峰值", "Output peak-to-peak"], `${f(mx - mn, 2)} V`]);
      if (mx >= RAIL_J57 - 1e-9 || mn <= -RAIL_J57 + 1e-9) rows.push([["注意", "Note"], api.T("输出到了电源限幅（±11 V），削波了", "output hits the ±11 V limit: clipped")]);
    }
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api, s) {
    const { w, h } = api, css = api.css, sc = api.scene, p = api.p, on = api.running;
    const ip = [], op = []; for (let k = 0; k <= 400; k++) { const t = (s.t || 0) + k / 200; const [i, o] = on ? wave_J57(sc, p, t) : [0, 0]; ip.push([k / 200, sc === "diff" ? i * 1000 : sc === "inv" ? i * 10 : i]); op.push([k / 200, o]); }
    const ym = sc === "diff" ? 4 : 12;
    api.plot(w * 0.06, h * 0.06, w * 0.88, h * 0.5, [{ pts: ip, color: css("--muted") }, { pts: op, color: css("--accent") }], { xmin: 0, xmax: 2, ymin: -ym, ymax: ym, xlabel: api.T("周期", "periods"),
      ylabel: api.T(sc === "inv" ? "蓝：输出 / V；灰：输入 ×10" : sc === "diff" ? "蓝：输出 / V；灰：差模输入 / mV" : "蓝：输出 / V；灰：输入 / V", sc === "inv" ? "blue: output / V; grey: input ×10" : sc === "diff" ? "blue: output / V; grey: differential input / mV" : "blue: output / V; grey: input / V") });
    const y = h * 0.7, x = w * 0.5;
    const txt = sc === "inv" ? api.T(`反相放大：R1 = 10 kΩ，Rf = ${p.Rf} kΩ，A_u = −Rf/R1 = ${(-p.Rf / 10).toFixed(1)}`, `inverting: R1 = 10 kΩ, Rf = ${p.Rf} kΩ, A_u = −Rf/R1 = ${(-p.Rf / 10).toFixed(1)}`)
      : sc === "integ" ? api.T(`积分器：R = 10 kΩ，C = ${p.C} nF，RC = ${(10 * p.C / 1000).toFixed(3)} ms`, `integrator: R = 10 kΩ, C = ${p.C} nF, RC = ${(10 * p.C / 1000).toFixed(3)} ms`)
        : api.T(`差分放大：R1 = R2 = 1 kΩ，Rf = R3 = ${p.Rf} kΩ`, `difference amp: R1 = R2 = 1 kΩ, Rf = R3 = ${p.Rf} kΩ`);
    api.label(txt, x, y, css("--ink"), 13, "center");
    api.label(api.T("运放 ±12 V 供电，输出最大约 ±11 V", "op-amp on ±12 V, output up to about ±11 V"), x, y + 24, css("--muted"), 12, "center");
  },
});
