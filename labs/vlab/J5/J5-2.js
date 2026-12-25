// J5-2 戴维南定理（第 207 轮新写）。
// 有源二端网络对外可以等效为电压源 Uoc 串内阻 Req。测开路电压 Uoc、短路电流 Isc，Req = Uoc/Isc；再接负载测外特性，与等效电路比较。
// 真值（学生不知道）：编码器接口板 Uoc = 7.80 V、Req = 238 Ω；充电宝 E = 5.12 V、r = 0.180 Ω（不许短路）。
// 电压表内阻 10 MΩ（可忽略），电流表内阻 1.0 Ω（短路电流因此略小）；电压读到 0.01 V、电流读到 0.01 mA（充电宝 0.001 A）。
const NET_J52 = { robot: { E: 7.80, R: 238, k: 1000, u: "mA" }, life: { E: 5.12, R: 0.180, k: 1, u: "A" } }, RA_J52 = 1.0;
const meas_J52 = (sc, mode, RL) => {                    // [U, I]（I 按 k 换算）
  const n = NET_J52[sc];
  if (mode === 0) return [n.E, 0];
  if (mode === 2) { const I = n.E / (n.R + RA_J52); return [0, I]; }
  const I = n.E / (n.R + RL); return [I * RL, I];
};
const load_J52 = { robot: [], life: [] };

WQ.lab({
  title: ["J5-2 戴维南定理", "J5-2 Thévenin's theorem"],
  goal: ["测有源二端网络的开路电压和短路电流，求等效电阻，测外特性和最大功率传输条件，验证戴维南定理。",
         "Measure the open-circuit voltage and short-circuit current of a two-terminal network, find its equivalent resistance, measure its load line and the maximum-power condition, and verify Thévenin's theorem."],
  scenes: [
    { id: "robot", robot: true, name: ["编码器接口板", "Encoder interface board"], hide: ["rin"],
      problem: { title: ["机器人问题：接口板能带多重的负载", "Robot problem: how much load the interface board can drive"],
                 text: ["关节编码器接口板的输出端口内部是一堆电阻和稳压源。不拆板，只在端口上量，把它等效成一个电压源串一个电阻，就能算出接不同负载时的电压。",
                        "A joint encoder's interface board hides resistors and a regulator behind its output. Without opening it, measure at the port, reduce it to a voltage source and a series resistor, and predict the voltage under any load."] } },
    { id: "life", name: ["充电宝", "Power bank"], hide: ["Rin"], params: { RL: { min: 0.5, max: 20, step: 0.1, value: 5 } },
      problem: { title: ["生活中的例子：充电宝的内阻", "Everyday example: a power bank's internal resistance"],
                 text: ["充电宝输出口不能短路。换两个负载电阻各测一次电压和电流，就能算出它的电动势和内阻。", "A power bank must never be shorted. Measure voltage and current with two loads and work out its EMF and internal resistance."] } },
  ],
  params: [
    { id: "mode", name: ["接法：0 开路 / 1 接负载 / 2 短路（经电流表）", "Connection: 0 open / 1 load / 2 short (through the ammeter)"], min: 0, max: 2, step: 1, value: 0, unit: "", digits: 0 },
    { id: "RL", name: ["负载电阻 RL", "Load RL"], min: 10, max: 2000, step: 1, value: 500, unit: "Ω", digits: 1 },
    { id: "Rin", name: ["你算出的 Req", "Your Req"], min: 0, max: 1000, step: 0.1, value: 0, unit: "Ω", digits: 1 },
    { id: "rin", name: ["你算出的内阻 r", "Your internal resistance r"], min: 0, max: 1, step: 0.001, value: 0, unit: "Ω", digits: 3 },
  ],
  buttons: [{ id: "rec", name: ["记录这组读数", "Record these readings"], primary: true }, { id: "sweep", name: ["RL 取一组值测外特性", "Load line for a set of RL"] }, { id: "submit", name: ["提交", "Submit"] }],
  tasks: [
    { id: "req", robot: true, text: ["接口板：测开路电压和短路电流，算 Req = Uoc/Isc 并提交（相差 2% 以内；想想电流表内阻带来多大误差）。", "Board: measure Uoc and Isc, compute Req = Uoc/Isc and submit (within 2%; consider the ammeter's resistance)."],
      demo: { scene: "robot", set: { Rin: 238 }, press: ["submit"], wait: 1 } },
    { id: "pmax", robot: true, text: ["接口板：RL 取一组值测外特性，算出每点功率，找出功率最大时的 RL（应等于 Req），把 RL 调到那里并记录。", "Board: take the load line, compute the power at each point, find the RL for maximum power (it should equal Req), set it and record."],
      demo: { scene: "robot", set: { mode: 1, RL: 238 }, press: ["sweep", "rec"], wait: 1 } },
    { id: "life", text: ["充电宝：接两个不同负载各记一组读数（不许短路），由 E = U1 + I1·r = U2 + I2·r 解出 r 并提交（相差 3% 以内）。", "Power bank: record readings with two different loads (no short circuit), solve E = U1 + I1·r = U2 + I2·r for r and submit (within 3%)."],
      demo: { scene: "life", set: { mode: 1, RL: 2, rin: 0.18 }, press: ["sweep", "submit"], wait: 1 } },
  ],
  think: ["为什么最大功率出现在 RL = Req？此时效率是多少？实际的电源（如充电宝）为什么不工作在最大功率点？", "Why is power greatest at RL = Req, and what is the efficiency there? Why do real supplies such as power banks not run at the maximum-power point?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const sc = api.scene, n = NET_J52[sc], L = load_J52[sc];
    if (sc === "life" && api.p.mode === 2) { s.msg = api.T("充电宝不许短路！会烧坏，甚至起火。", "Never short a power bank: it can burn out or catch fire."); return; }
    if (id === "rec") { const [U, I] = meas_J52(sc, api.p.mode, api.p.RL); if (api.p.mode === 1) L.push([api.p.RL, U, I]); s.msg = api.T("已记录。", "Recorded."); if (sc === "robot" && api.p.mode === 1 && Math.abs(api.p.RL / n.R - 1) <= 0.05) api.done("pmax"); }
    if (id === "sweep") (sc === "robot" ? [50, 100, 150, 200, 238, 300, 400, 600, 1000] : [1, 2, 3, 5, 10, 20]).forEach((RL) => { const [U, I] = meas_J52(sc, 1, RL); L.push([RL, U, I]); });
    if (id === "submit") {
      if (sc === "robot") {
        if (Math.abs(api.p.Rin / n.R - 1) <= 0.02) { api.done("req"); s.msg = api.T("对了。", "Correct."); } else s.msg = api.T("不对：Req = Uoc / Isc（Isc 用安培）。", "Not quite: Req = Uoc / Isc (Isc in amperes).");
      } else {
        if (new Set(L.map((q) => q[0])).size < 2) { s.msg = api.T("要两个不同负载的读数。", "Need readings at two different loads."); return; }
        if (Math.abs(api.p.rin / n.R - 1) <= 0.03) { api.done("life"); s.msg = api.T("对了。", "Correct."); } else s.msg = api.T("不对：r = (U1 − U2)/(I2 − I1)。", "Not quite: r = (U1 − U2)/(I2 − I1).");
      }
    }
  },
  results(api) { const o = {}; load_J52[api.scene].slice(-9).forEach(([R, U, I], i) => { o[`R${i + 1}`] = String(R); o[`U${i + 1}`] = U.toFixed(api.scene === "life" ? 3 : 2); o[`I${i + 1}`] = (I * NET_J52[api.scene].k).toFixed(api.scene === "life" ? 3 : 2); }); return o; },
  readouts(api, s) {
    const sc = api.scene, n = NET_J52[sc], [U, I] = meas_J52(sc, api.p.mode, api.p.RL), f = api.fmt;
    const rows = [[["电压表", "Voltmeter"], `${f(U, sc === "life" ? 3 : 2)} V`], [["电流表", "Ammeter"], `${f(I * n.k, sc === "life" ? 3 : 2)} ${n.u}`]];
    if (api.p.mode === 1) rows.push([["负载功率", "Load power"], `${f(U * I * (sc === "life" ? 1 : 1000), 2)} ${sc === "life" ? "W" : "mW"}`]);
    const L = load_J52[sc]; if (L.length) rows.push([["外特性（RL：U，I）", "Load line (RL: U, I)"], L.slice(-6).map(([R, u, i]) => `${R}：${u.toFixed(2)}，${(i * n.k).toFixed(2)}`).join("；")]);
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api) {
    const { w, h } = api, css = api.css, sc = api.scene, n = NET_J52[sc];
    api.rect(w * 0.06, h * 0.2, w * 0.22, h * 0.5, "#37474f", css("--ink"), 8);
    api.label(api.T(sc === "robot" ? "接口板（看不见里面）" : "充电宝", sc === "robot" ? "interface board (closed)" : "power bank"), w * 0.17, h * 0.45, "#fff", 12, "center");
    const a = [w * 0.28, h * 0.3], b = [w * 0.28, h * 0.6];
    api.line(a[0], a[1], w * 0.5, a[1], css("--ink"), 2); api.line(b[0], b[1], w * 0.5, b[1], css("--ink"), 2);
    const m = api.p.mode;
    if (m === 1) { api.rect(w * 0.5 - 10, a[1], 20, b[1] - a[1], css("--panel"), css("--ink"), 2); api.label(`RL ${api.p.RL} Ω`, w * 0.5 + 16, (a[1] + b[1]) / 2, css("--ink"), 12); }
    else if (m === 2) { api.line(w * 0.5, a[1], w * 0.5, b[1], css("--red"), 3); api.label(api.T("短路", "short"), w * 0.5 + 8, (a[1] + b[1]) / 2, css("--red"), 12); }
    else api.label(api.T("开路", "open"), w * 0.5, (a[1] + b[1]) / 2, css("--muted"), 12, "center");
    const L = load_J52[sc];
    if (L.length) {
      const Imax = n.E / n.R * n.k, pts = L.map(([R, U, I]) => [I * n.k, U]).sort((p, q) => p[0] - q[0]);
      const o = api.plot(w * 0.62, h * 0.1, w * 0.34, h * 0.7, [{ pts: [[0, n.E], [Imax, 0]], color: css("--muted") }], { xmin: 0, xmax: Imax, ymin: 0, ymax: n.E * 1.1, xlabel: `I / ${n.u}`, ylabel: "U / V" });
      pts.forEach((q) => api.circle(o.X(q[0]), o.Y(q[1]), 4, css("--accent")));
    }
  },
});
