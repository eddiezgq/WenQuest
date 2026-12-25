// J2-4 RC、RLC 电路的暂态过程（第 207 轮新写）。
// 方波（0 → 5 V 的阶跃）加在电路上，示波器看电容电压。光标读某一时刻的电压，读到 0.01 V。
// RC：R = 10.00 kΩ，C 未知（真值 46.2 nF），τ = RC，电压升到 63.2% 的时间就是 τ。
// RLC 串联：L = 10.0 mH（真值，学生在第三题求它），C = 0.100 μF；临界电阻 Rc = 2√(L/C) = 632.5 Ω。
const C_J24 = 46.2e-9, R_J24 = 10000, L_J24 = 0.010, C2_J24 = 0.1e-6, E_J24 = 5;
function vc_J24(sc, R, t) {
  if (t <= 0) return 0;
  if (sc === "rc") return E_J24 * (1 - Math.exp(-t / (R_J24 * C_J24)));
  const a = R / (2 * L_J24), w0 = 1 / Math.sqrt(L_J24 * C2_J24);
  if (Math.abs(a - w0) < 1e-6 * w0) return E_J24 * (1 - (1 + a * t) * Math.exp(-a * t));
  if (a < w0) { const wd = Math.sqrt(w0 * w0 - a * a); return E_J24 * (1 - Math.exp(-a * t) * (Math.cos(wd * t) + a / wd * Math.sin(wd * t))); }
  const s1 = -a + Math.sqrt(a * a - w0 * w0), s2 = -a - Math.sqrt(a * a - w0 * w0);
  return E_J24 * (1 - (s2 * Math.exp(s1 * t) - s1 * Math.exp(s2 * t)) / (s2 - s1));
}
const span_J24 = (sc) => (sc === "rc" ? 3e-3 : 1e-3);
const crit_J24 = [];

WQ.lab({
  title: ["J2-4 RC、RLC 电路的暂态过程", "J2-4 Transients in RC and RLC circuits"],
  goal: ["用示波器看 RC 电路充电，读出时间常数求电容；调 RLC 电路的电阻，看欠阻尼、临界阻尼、过阻尼，找出临界电阻，由振荡周期求电感。",
         "Watch an RC circuit charge on the scope, read the time constant and find C; vary R in an RLC circuit to see under-, critical and over-damping, find the critical resistance and get L from the ringing period."],
  scenes: [
    { id: "rc", robot: true, name: ["急停按钮的 RC 消抖", "RC debounce of an e-stop button"], hide: ["R", "Lin"],
      problem: { title: ["机器人问题：急停按钮的消抖电容", "Robot problem: the debounce capacitor of an e-stop"],
                 text: ["机器人急停按钮按下时触点会抖动，控制板用 10 kΩ 电阻和一个电容滤掉抖动。电容上的字磨掉了，量出它的时间常数，算出电容。",
                        "An e-stop's contacts bounce when pressed; the controller board filters them with a 10 kΩ resistor and a capacitor whose marking has worn off. Measure the time constant and work out C."] } },
    { id: "rlc", name: ["RLC 串联电路", "Series RLC circuit"], hide: ["Cin"],
      problem: { title: ["生活中的例子：收音机的调谐回路", "Everyday example: a radio's tuning circuit"],
                 text: ["收音机的调谐回路就是 L 和 C；电阻决定它“响”得多久。调电阻看三种阻尼状态。", "A radio's tuning circuit is an L and a C; the resistance decides how long it rings. Vary R to see the three kinds of damping."] } },
  ],
  params: [
    { id: "R", name: ["电阻 R", "Resistance R"], min: 10, max: 3000, step: 1, value: 100, unit: "Ω", digits: 0 },
    { id: "cur", name: ["光标时刻", "Cursor time"], min: 0, max: 3000, step: 1, value: 200, unit: "μs", digits: 0 },
    { id: "Cin", name: ["你算出的电容 C", "Your capacitance C"], min: 0, max: 200, step: 0.1, value: 0, unit: "nF", digits: 1 },
    { id: "Lin", name: ["你算出的电感 L", "Your inductance L"], min: 0, max: 50, step: 0.01, value: 0, unit: "mH", digits: 2 },
  ],
  buttons: [{ id: "submit", name: ["提交", "Submit"], primary: true }, { id: "rec", name: ["这是临界阻尼，记录", "This is critical: record"] }],
  tasks: [
    { id: "tau", robot: true, text: ["RC：用光标找出电压升到 63.2%（3.16 V）的时刻，就是 τ；算出 C 提交（相差 3% 以内）。", "RC: find with the cursor when the voltage reaches 63.2% (3.16 V); that is τ. Compute C and submit (within 3%)."],
      demo: { scene: "rc", set: { cur: 462, Cin: 46.2 }, press: ["submit"], wait: 1 } },
    { id: "crit", text: ["RLC：调 R，找到刚好不过冲、又最快到达 5 V 的临界阻尼，记录（R 与理论值 2√(L/C) 相差 3% 以内）。", "RLC: adjust R to the critical case, no overshoot yet fastest to 5 V, and record (R within 3% of 2√(L/C))."],
      demo: { scene: "rlc", set: { R: 632 }, press: ["rec"], wait: 1 } },
    { id: "L", text: ["RLC：R = 100 Ω 时用光标量出振荡周期 T，由 T ≈ 2π√(LC) 求 L 并提交（相差 3% 以内）。", "RLC: with R = 100 Ω, measure the ringing period T with the cursor, get L from T ≈ 2π√(LC) and submit (within 3%)."],
      demo: { scene: "rlc", set: { R: 100, Lin: 10.0 }, press: ["submit"], wait: 1 } },
  ],
  think: ["为什么测 τ 时取 63.2%？换成 0 → 90% 的时间要乘多少？欠阻尼时振荡周期为什么比 2π√(LC) 稍长？", "Why 63.2% for τ? What factor turns the 0–90% time into τ? Why is the underdamped period slightly longer than 2π√(LC)?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p;
    if (id === "submit") {
      if (api.scene === "rc") {
        if (Math.abs(p.Cin * 1e-9 / C_J24 - 1) <= 0.03) { api.done("tau"); s.msg = api.T("对了。", "Correct."); } else s.msg = api.T("不对：C = τ / R，R = 10.00 kΩ。", "Not quite: C = τ / R with R = 10.00 kΩ.");
      } else {
        if (p.R !== 100) { s.msg = api.T("这一题要求 R = 100 Ω。", "This task needs R = 100 Ω."); return; }
        if (Math.abs(p.Lin * 1e-3 / L_J24 - 1) <= 0.03) { api.done("L"); s.msg = api.T("对了。", "Correct."); } else s.msg = api.T("不对：L ≈ T² / (4π²C)，C = 0.100 μF。", "Not quite: L ≈ T² / (4π²C), C = 0.100 μF.");
      }
    }
    if (id === "rec") {
      if (api.scene !== "rlc") return;
      const Rc = 2 * Math.sqrt(L_J24 / C2_J24);
      crit_J24.push(p.R);
      if (Math.abs(p.R / Rc - 1) <= 0.03) { api.done("crit"); s.msg = api.T("对了：这就是临界阻尼。", "Correct: critical damping."); }
      else s.msg = p.R < Rc ? api.T("还有过冲：欠阻尼。", "Still overshoots: underdamped.") : api.T("太慢：过阻尼。", "Too slow: overdamped.");
    }
  },
  results(api) { return { R: api.p.R, cur: api.p.cur, v: vc_J24(api.scene, api.p.R, api.p.cur * 1e-6).toFixed(2), crit: crit_J24.join(", ") }; },
  readouts(api, s) {
    const p = api.p, f = api.fmt, v = vc_J24(api.scene, p.R, p.cur * 1e-6);
    const rows = [[["光标处电压", "Voltage at cursor"], `${f(v, 2)} V（t = ${p.cur} μs）`]];
    if (api.scene === "rc") rows.push([["R", "R"], "10.00 kΩ"]);
    else {
      let peak = 0; for (let t = 0; t < 1e-3; t += 1e-6) peak = Math.max(peak, vc_J24("rlc", p.R, t));
      rows.push([["L / C", "L / C"], api.T("未知 / 0.100 μF", "unknown / 0.100 μF")], [["过冲", "Overshoot"], `${f(Math.max(0, peak / E_J24 - 1) * 100, 1)}%`]);
    }
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api) {
    const { w, h } = api, css = api.css, sc = api.scene, span = span_J24(sc), p = api.p;
    const pts = []; for (let k = 0; k <= 600; k++) { const t = k / 600 * span; pts.push([t * 1e6, vc_J24(sc, p.R, t)]); }
    const o = api.plot(w * 0.08, h * 0.08, w * 0.86, h * 0.78, [{ pts: [[0, 0], [0, E_J24], [span * 1e6, E_J24]], color: css("--muted") }, { pts, color: css("--accent") }],
      { xmin: 0, xmax: span * 1e6, ymin: 0, ymax: sc === "rc" ? 5.5 : 9, xlabel: "t / μs", ylabel: api.T("电容电压 u_C / V", "capacitor voltage u_C / V") });
    const xc = o.X(Math.min(p.cur, span * 1e6)); api.line(xc, h * 0.08, xc, h * 0.86, css("--red"), 1.5);
    api.circle(xc, o.Y(vc_J24(sc, p.R, p.cur * 1e-6)), 4, css("--red"));
    for (let k = 0; k <= 5; k++) { const t = span * 1e6 * k / 5; api.label(String(Math.round(t)), o.X(t), h * 0.86 + 14, css("--muted"), 10, "center"); }
    [0, 2.5, 5].forEach((v) => api.label(String(v), w * 0.08 - 4, o.Y(v) + 4, css("--muted"), 10, "right"));
    if (sc === "rc") { api.line(w * 0.08, o.Y(3.16), w * 0.94, o.Y(3.16), "rgba(198,40,40,0.35)", 1); api.label("63.2%", w * 0.94, o.Y(3.16) - 4, css("--red"), 11, "right"); }
  },
});
