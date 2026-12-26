// E2-1 单管共射放大（验证性，第 207 轮新写；静态工作点在 CircuitJS 里仿真，交流增益按小信号模型计算，判定用解析值）。
// 实验台：分压偏置共射放大，V_CC = 12 V，R_B1 = 47 kΩ、R_B2 = 10 kΩ、R_C、R_E = 1 kΩ（交流旁路），β = 100，V_BE ≈ 0.6 V（与仿真器的晶体管模型一致）。
//   V_B = 12 × 10/57 = 2.105 V，R_B = 8.25 kΩ，I_E = (V_B − 0.6)/(R_E + R_B/(β+1)) = 1.391 mA，I_C = 1.377 mA，r_be = βV_T/I_C（V_T = 25.9 mV，与仿真器一致），A_u = −βR_C/r_be = −R_C·I_C/V_T。
// 机器人问题：超声波测距的回波只有 5 mV（示例值），比较器要 ≥ 1 V：|A_u| ≥ 200，同时 V_CE ≥ 3 V 留输出摆幅。R_C 从 1、2.2、3.3、4.7、6.8 kΩ 里选。
// 生活：放大倍数 176 倍合多少分贝？20 lg 176 = 44.9 dB。
const ticks_E21 = (api, o, xr, yr) => { const mu = api.css("--muted"), g = api.css("--grid");
  for (let x = xr[0]; x <= xr[1] + 1e-9; x += xr[2]) { api.line(o.X(x), o.Y(yr[0]), o.X(x), o.Y(yr[0]) - 4, mu, 1); if (x < xr[1] - 1e-9) api.label(api.fmt(x, xr[3] || 0), o.X(x), o.Y(yr[0]) + 13, mu, 10, "center"); }
  for (let y = yr[0]; y <= yr[1] + 1e-9; y += yr[2]) { api.line(o.X(xr[0]), o.Y(y), o.X(xr[1]), o.Y(y), g, 1); api.label(api.fmt(y, yr[3] || 0), o.X(xr[0]) - 4, o.Y(y) + 3, mu, 10, "right"); } };
const CE_E21 = { vcc: 12, rb1: 47000, rb2: 10000, re: 1000, beta: 100, vbe: 0.6, vt: 0.025865 }, RCS_E21 = [1000, 2200, 3300, 4700, 6800];
function q_E21(rc) { const c = CE_E21, vb = c.vcc * c.rb2 / (c.rb1 + c.rb2), rb = c.rb1 * c.rb2 / (c.rb1 + c.rb2), ie = (vb - c.vbe) / (c.re + rb / (c.beta + 1)), ic = ie * c.beta / (c.beta + 1);
  const ve = ie * c.re, vc = c.vcc - ic * rc, vce = vc - ve, sat = vce < 0.3; return { vb, ve, vc, vce, ic, ie, rbe: c.beta * c.vt / ic, av: -rc * ic / c.vt, sat }; }
const NEED_E21 = { av: 200, vce: 3 }, RCOK_E21 = RCS_E21.filter((r) => { const q = q_E21(r); return Math.abs(q.av) >= NEED_E21.av && q.vce >= NEED_E21.vce; });
const DB_E21 = 20 * Math.log10(Math.abs(q_E21(3300).av)), rec_E21 = {};
function load_E21(api) { const rc = api.scene === "robot" ? RCS_E21[api.p.rci] : 3300;
  api.load(["$ 1 0.000005 10.2 50 5 50", "v 64 400 64 80 0 0 40 12 0 0 0.5", "w 64 80 224 80 0", "w 224 80 304 80 0", "r 224 80 224 240 0 47000", "r 224 240 224 400 0 10000", "w 224 240 256 240 0",
    `r 304 80 304 224 0 ${rc}`, "t 256 240 304 240 0 1 -0.5 0.5 100 default", "r 304 256 304 400 0 1000", "w 64 400 224 400 0", "w 224 400 304 400 0", "g 64 400 64 432 0",
    "207 304 224 368 224 0 C", "207 304 256 368 256 0 E", "207 224 240 176 240 0 B"].join("\n") + "\n"); }

WQ.lab({
  title: ["E2-1 单管共射放大", "E2-1 Common-emitter amplifier"],
  goal: ["在仿真器里测分压偏置共射放大电路的静态工作点，和估算对照；按小信号模型算电压放大倍数；给超声波测距的回波放大器选集电极电阻，同时满足增益和输出摆幅；最后把放大倍数换成分贝。",
         "Measure the bias point of a divider-biased common-emitter amplifier in the simulator and compare with the estimate; compute its voltage gain from the small-signal model; choose the collector resistor for an ultrasonic echo amplifier that meets both gain and output swing; finally express the gain in decibels."],
  view: "circuit",
  circuit: "",
  scenes: [
    { id: "bench", name: ["静态工作点", "Bias point"], hide: ["rci", "pin"],
      problem: { title: ["实验台：先把直流工作点调对，交流才能不失真", "Test rig: get the DC bias right first, or the AC output distorts"],
                 text: ["V_CC = 12 V，R_B1 = 47 kΩ、R_B2 = 10 kΩ、R_C = 3.3 kΩ、R_E = 1 kΩ，β = 100。在仿真器里读 V_B、V_E、V_C，算 I_C 和电压放大倍数（R_E 被电容旁路）。提交 I_C。", "V_CC = 12 V, R_B1 = 47 kΩ, R_B2 = 10 kΩ, R_C = 3.3 kΩ, R_E = 1 kΩ, β = 100. Read V_B, V_E, V_C in the simulator and work out I_C and the voltage gain (R_E bypassed). Submit I_C."] } },
    { id: "robot", robot: true, name: ["超声波回波放大", "Ultrasonic echo amplifier"], hide: ["pin"],
      problem: { title: ["机器人问题：5 mV 的回波要放大到比较器能认", "Robot problem: a 5 mV echo must be amplified enough for the comparator"],
                 text: ["回波 5 mV（示例值），比较器要 ≥ 1 V，所以 |A_u| ≥ 200；同时 V_CE ≥ 3 V，输出才有摆幅。R_C 可选 1、2.2、3.3、4.7、6.8 kΩ，选一个两条都满足的。", "The echo is 5 mV (sample value) and the comparator needs ≥ 1 V, so |A_u| ≥ 200; V_CE must stay ≥ 3 V for output swing. R_C can be 1, 2.2, 3.3, 4.7 or 6.8 kΩ: pick one meeting both."] } },
    { id: "life", name: ["分贝", "Decibels"], hide: ["rci"],
      problem: { title: ["生活中的例子：音响上的增益为什么用分贝标", "Everyday example: why audio gain is marked in decibels"],
                 text: ["实验台这台放大器电压放大 176 倍，合多少分贝（20 lg |A_u|）？", "The rig amplifier has a voltage gain of 176: how many decibels is that (20 lg |A_u|)?"] } },
  ],
  params: [
    { id: "rci", name: ["R_C：0 1k / 1 2.2k / 2 3.3k / 3 4.7k / 4 6.8k", "R_C: 0 1k / 1 2.2k / 2 3.3k / 3 4.7k / 4 6.8k"], min: 0, max: 4, step: 1, value: 0, unit: "", digits: 0 },
    { id: "pin", name: ["你算出的数", "Your answer"], min: 0, max: 100, step: 0.01, value: 0, unit: "", digits: 2 },
  ],
  buttons: [{ id: "isub", name: ["提交 I_C（mA）", "Submit I_C (mA)"], primary: true }, { id: "rec", name: ["记录这个 R_C", "Record this R_C"] }, { id: "use", name: ["用这个 R_C", "Use this R_C"] }, { id: "dsub", name: ["提交分贝", "Submit dB"] }],
  tasks: [
    { id: "q", text: ["静态工作点：算出 I_C（mA）提交（差 3% 以内），对照仿真读数。", "Bias point: compute I_C (mA) and submit (within 3%); compare with the simulated readings."], demo: { scene: "bench", set: { pin: +(q_E21(3300).ic * 1000).toFixed(2) }, press: ["isub"], wait: 1 } },
    { id: "rc", robot: true, text: ["回波放大：选满足 |A_u| ≥ 200、V_CE ≥ 3 V 的 R_C，按“用这个 R_C”（要先记录过）。", "Echo amplifier: choose R_C with |A_u| ≥ 200 and V_CE ≥ 3 V and press Use this R_C (record it first)."],
      demo: { scene: "robot", set: { rci: RCS_E21.indexOf(RCOK_E21[0]) }, press: ["rec", "use"], wait: 1 } },
    { id: "life", text: ["分贝：算出 20 lg 176 提交（差 0.1 dB 以内）。", "Decibels: compute 20 lg 176 and submit (within 0.1 dB)."], demo: { scene: "life", set: { pin: +DB_E21.toFixed(2) }, press: ["dsub"], wait: 1 } },
  ],
  think: ["为什么分压偏置加 R_E 能让工作点不随 β 变化（把 β 换成 200 算算 I_C）？R_E 不加旁路电容时放大倍数变成多少？R_C 再大一档为什么反而不能用？",
          "Why does divider bias with R_E keep the bias point steady against β (recompute I_C with β = 200)? What is the gain if R_E is not bypassed? Why can't the next larger R_C be used?"],

  setupCircuit(api) { load_E21(api); },
  reset(api, s) { s.msg = s.msg || ""; load_E21(api); },
  change(api, s) { s.msg = ""; load_E21(api); },
  action(id, api, s) {
    const p = api.p, sc = api.scene, f = api.fmt;
    if (id === "isub" && sc === "bench") { const q = q_E21(3300); if (Math.abs(p.pin - q.ic * 1000) <= 0.03 * q.ic * 1000) { api.done("q"); s.msg = api.T(`对了：V_B = ${f(q.vb, 3)} V，I_E = (V_B − 0.6)/(R_E + R_B/101) = ${f(q.ie * 1000, 3)} mA，I_C = ${f(q.ic * 1000, 3)} mA，V_C = ${f(q.vc, 2)} V；r_be = ${f(q.rbe, 0)} Ω，A_u = ${f(q.av, 0)}。`, `Correct: V_B = ${f(q.vb, 3)} V, I_E = (V_B − 0.6)/(R_E + R_B/101) = ${f(q.ie * 1000, 3)} mA, I_C = ${f(q.ic * 1000, 3)} mA, V_C = ${f(q.vc, 2)} V; r_be = ${f(q.rbe, 0)} Ω, A_u = ${f(q.av, 0)}.`); }
      else s.msg = api.T("不对：先用戴维南等效求基极回路，再算 I_E，I_C = β/(β+1) × I_E。", "Not right: reduce the base circuit to its Thévenin equivalent, find I_E, then I_C = β/(β+1) × I_E."); }
    if (id === "rec" && sc === "robot") { const rc = RCS_E21[p.rci], q = q_E21(rc); rec_E21[rc] = q; s.key = p.rci;
      s.msg = api.T(`R_C = ${rc / 1000} kΩ：V_CE = ${f(q.vce, 2)} V，|A_u| = ${f(Math.abs(q.av), 0)}。`, `R_C = ${rc / 1000} kΩ: V_CE = ${f(q.vce, 2)} V, |A_u| = ${f(Math.abs(q.av), 0)}.`); }
    if (id === "use" && sc === "robot") { if (s.key !== p.rci) { s.msg = api.T("先记录这个 R_C。", "Record this R_C first."); return; } const rc = RCS_E21[p.rci], q = q_E21(rc);
      if (RCOK_E21.includes(rc)) { api.done("rc"); s.msg = api.T(`对了：${rc / 1000} kΩ 时 |A_u| = ${f(Math.abs(q.av), 0)} ≥ 200，V_CE = ${f(q.vce, 2)} V ≥ 3 V；5 mV 回波放大到 ${f(0.005 * Math.abs(q.av), 2)} V。`, `Correct: at ${rc / 1000} kΩ |A_u| = ${f(Math.abs(q.av), 0)} ≥ 200 and V_CE = ${f(q.vce, 2)} V ≥ 3 V; the 5 mV echo becomes ${f(0.005 * Math.abs(q.av), 2)} V.`); }
      else s.msg = Math.abs(q.av) < 200 ? api.T("增益不够 200。", "Gain below 200.") : api.T("V_CE 不到 3 V，输出摆幅不够，接近饱和。", "V_CE below 3 V: too little swing, close to saturation."); }
    if (id === "dsub" && sc === "life") { if (Math.abs(p.pin - DB_E21) <= 0.1) { api.done("life"); s.msg = api.T(`对了：20 lg ${f(Math.abs(q_E21(3300).av), 0)} = ${f(DB_E21, 1)} dB；每增大 10 倍加 20 dB。`, `Correct: 20 lg ${f(Math.abs(q_E21(3300).av), 0)} = ${f(DB_E21, 1)} dB; each factor of 10 adds 20 dB.`); } else s.msg = api.T("不对：20 × lg(放大倍数)。", "Not right: 20 × lg(gain)."); }
  },
  results(api) { const q = q_E21(3300), o = { vb: q.vb.toFixed(3), ve: q.ve.toFixed(3), vc: q.vc.toFixed(2), ic: (q.ic * 1000).toFixed(3), av: q.av.toFixed(0), rc: String(RCOK_E21[0] / 1000), db: DB_E21.toFixed(1) };
    RCS_E21.forEach((r, i) => { const x = rec_E21[r]; o["v" + i] = x ? x.vce.toFixed(2) : ""; o["a" + i] = x ? Math.abs(x.av).toFixed(0) : ""; }); return o; },
  readouts(api, s) { const rows = [], f = api.fmt, v = (n) => { const x = api.v(n); return Number.isFinite(x) ? f(x, 3) : "—"; };
    if (api.scene !== "life") rows.push([["仿真 V_B / V_E / V_C", "Simulated V_B / V_E / V_C"], `${v("B")} / ${v("E")} / ${v("C")} V`]);
    if (s.msg) rows.push([["结果", "Result"], s.msg]); return rows; },
  draw(api, s) {
    const { w, h } = api, css = api.css, mu = css("--muted"), ink = css("--ink"), sc = api.scene;
    if (sc === "robot") { const xs = [w * 0.04, w * 0.24, w * 0.39, w * 0.54, w * 0.69, w * 0.84]; [api.T("R_C / kΩ", "R_C / kΩ"), "1", "2.2", "3.3", "4.7", "6.8"].forEach((t, i) => api.label(t, xs[i], h * 0.24, mu, 13));
      api.label("V_CE / V", xs[0], h * 0.52, ink, 13); api.label("|A_u|", xs[0], h * 0.8, ink, 13); RCS_E21.forEach((r, i) => { const q = rec_E21[r]; api.label(q ? api.fmt(q.vce, 2) : "—", xs[i + 1], h * 0.52, ink, 13); api.label(q ? api.fmt(Math.abs(q.av), 0) : "—", xs[i + 1], h * 0.8, ink, 13); }); return; }
    const q = q_E21(3300), amp = sc === "life" ? 0.005 : 0.005, pts = [], pin = []; for (let k = 0; k <= 200; k++) { const t = k / 200 * 2; pin.push([t, amp * Math.sin(2 * Math.PI * t) * 100]); pts.push([t, q.av * amp * Math.sin(2 * Math.PI * t)]); }
    const o = api.plot(w * 0.08, h * 0.1, w * 0.86, h * 0.72, [{ pts: pin, color: "#90a4ae" }, { pts, color: "#1e88e5" }], { xmin: 0, xmax: 2, ymin: -1.2, ymax: 1.2, xlabel: api.T("周期", "periods"), ylabel: "V" });
    ticks_E21(api, o, [0, 2, 0.5, 1], [-1.2, 1.2, 0.6, 1]); api.label(api.T("灰：输入 5 mV（放大 100 倍画）　蓝：输出（反相）", "grey: 5 mV input (drawn ×100)  blue: output (inverted)"), o.X(0), o.Y(-1.2) + 28, mu, 11);
  },
});
