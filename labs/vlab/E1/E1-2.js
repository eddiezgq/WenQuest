// E1-2 一阶电路暂态（验证性，第 207 轮新写；电路在 CircuitJS 里实时仿真，曲线上叠加仿真采样点，判定用解析值）。
// 实验台：5 V 经电阻 R 给电容 C 充电（初始 0 V），u_C = 5(1 − e^(−t/τ))，τ = RC；在曲线上读出到 63.2% 的时间就是 τ。
// 机器人问题：关节抱闸线圈 24 V、R = 20 Ω、L = 0.2 H（示例值），τ = L/R = 10 ms；电流到稳态的 80% 才吸合松闸 → t = τ ln 5 = 16.09 ms。
// 生活：相机闪光灯电容 τ = 2 s（示例值），充到 90% 要 τ ln 10 = 4.61 s。
const RC_E12 = { V: 5 }, COIL_E12 = { V: 24, R: 20, L: 0.2, pull: 0.8 }, TAUL_E12 = COIL_E12.L / COIL_E12.R, TREL_E12 = -TAUL_E12 * Math.log(1 - COIL_E12.pull);
const FLASH_E12 = { tau: 2 }, T90_E12 = FLASH_E12.tau * Math.log(10), buf_E12 = [];
const H_E12 = "$ 1 0.000005 10.2 50 5 50";
function circuit_E12(sc, p) {
  if (sc === "bench") return [H_E12, "v 64 320 64 96 0 0 40 5 0 0 0.5", `r 64 96 224 96 0 ${p.R * 1000}`, `c 224 96 224 320 0 ${p.C * 1e-6} 0`, "w 64 320 224 320 0", "g 64 320 64 352 0", "207 224 96 288 96 0 Uc"].join("\n") + "\n";
  if (sc === "robot") return [H_E12, "v 64 320 64 96 0 0 40 24 0 0 0.5", "r 64 96 224 96 0 20", "l 224 96 224 320 0 0.2 0", "w 64 320 224 320 0", "g 64 320 64 352 0", "207 224 96 288 96 0 Ul"].join("\n") + "\n";
  return ["$ 1 0.0001 10.2 50 5 50", "v 64 320 64 96 0 0 40 300 0 0 0.5", "r 64 96 224 96 0 2000", "c 224 96 224 320 0 0.001 0", "w 64 320 224 320 0", "g 64 320 64 352 0", "207 224 96 288 96 0 Uc"].join("\n") + "\n";
}
const tauOf_E12 = (p) => p.R * 1000 * p.C * 1e-6;
const ticks_E12 = (api, o, xr, yr) => { const mu = api.css("--muted"), g = api.css("--grid");
  for (let x = xr[0]; x <= xr[1] + 1e-9; x += xr[2]) { api.line(o.X(x), o.Y(yr[0]), o.X(x), o.Y(yr[0]) - 4, mu, 1); if (x < xr[1] - 1e-9) api.label(api.fmt(x, xr[3] || 0), o.X(x), o.Y(yr[0]) + 13, mu, 10, "center"); }
  for (let y = yr[0]; y <= yr[1] + 1e-9; y += yr[2]) { api.line(o.X(xr[0]), o.Y(y), o.X(xr[1]), o.Y(y), g, 1); api.label(api.fmt(y, yr[3] || 0), o.X(xr[0]) - 4, o.Y(y) + 3, mu, 10, "right"); } };
function load_E12(api) { buf_E12.length = 0; api.load(circuit_E12(api.scene, api.p)); }

WQ.lab({
  title: ["E1-2 一阶电路暂态", "E1-2 First-order transients"],
  goal: ["看 RC 电路充电曲线，从曲线读出时间常数并和 RC 对照；算关节抱闸线圈通电后多久松闸；最后算闪光灯电容充到 90% 要多久。",
         "Watch an RC circuit charge, read the time constant off the curve and compare it with RC; work out how long a joint brake coil takes to release; finally find how long a flash capacitor takes to reach 90%."],
  view: "circuit",
  circuit: "",
  scenes: [
    { id: "bench", name: ["RC 充电", "RC charging"], hide: ["pin2"],
      problem: { title: ["实验台：电容充到 63.2% 用了多久？", "Test rig: how long until the capacitor reaches 63.2%?"],
                 text: ["5 V 经电阻 R 给电容 C 充电，初始电压为 0。在下方曲线上找出 u_C 到 3.16 V 的时间，提交时间常数 τ（ms），再和 R × C 对照。", "5 V charges capacitor C through R from 0 V. On the curve below find when u_C reaches 3.16 V, submit the time constant τ (ms), and compare with R × C."] } },
    { id: "robot", robot: true, name: ["抱闸线圈", "Brake coil"], hide: ["R", "C", "pin"],
      problem: { title: ["机器人问题：抱闸通电后多久才松开？", "Robot problem: how long after power-on does the brake release?"],
                 text: ["关节抱闸线圈 24 V、电阻 20 Ω、电感 0.2 H（示例值）。电流升到稳态值的 80% 衔铁才吸合、抱闸松开。从通电到松闸要多少毫秒？控制器要等这么久再让电机出力。", "A joint brake coil: 24 V, 20 Ω, 0.2 H (sample values). The armature pulls in and the brake releases when the current reaches 80% of its final value. How many milliseconds from power-on to release? The controller must wait this long before driving the motor."] } },
    { id: "life", name: ["闪光灯", "Camera flash"], hide: ["R", "C", "pin"],
      problem: { title: ["生活中的例子：闪光灯为什么要等几秒才能再闪", "Everyday example: why a flash needs a few seconds before it fires again"],
                 text: ["闪光灯电容的充电时间常数 τ = 2 s（示例值，仿真里是 2 kΩ × 1000 µF）。充到 90% 才能再闪，要多少秒？", "The flash capacitor charges with τ = 2 s (sample value; 2 kΩ × 1000 µF in the simulator). It may fire again at 90% charge: how many seconds?"] } },
  ],
  params: [
    { id: "R", name: ["电阻 R", "Resistance R"], min: 1, max: 20, step: 1, value: 10, unit: "kΩ", digits: 0 },
    { id: "C", name: ["电容 C", "Capacitance C"], min: 0.5, max: 2, step: 0.1, value: 1, unit: "µF", digits: 1 },
    { id: "pin", name: ["你读出的 τ", "Your τ"], min: 0, max: 50, step: 0.1, value: 0, unit: "ms", digits: 1 },
    { id: "pin2", name: ["你算出的时间", "Your time"], min: 0, max: 30, step: 0.01, value: 0, unit: "", digits: 2 },
  ],
  buttons: [{ id: "tsub", name: ["提交 τ", "Submit τ"], primary: true }, { id: "ssub", name: ["提交时间", "Submit time"] }],
  tasks: [
    { id: "tau", text: ["RC：读出 τ 提交（差 3% 以内）。", "RC: read τ off the curve and submit (within 3%)."], demo: { scene: "bench", set: { R: 10, C: 1, pin: 10 }, press: ["tsub"], wait: 1 } },
    { id: "coil", robot: true, text: ["抱闸：算出松闸时间（ms）提交（差 2% 以内）。", "Brake: compute the release time (ms) and submit (within 2%)."], demo: { scene: "robot", set: { pin2: +(TREL_E12 * 1000).toFixed(2) }, press: ["ssub"], wait: 1 } },
    { id: "life", text: ["闪光灯：算出充到 90% 的时间（s）提交（差 1% 以内）。", "Flash: compute the time to 90% (s) and submit (within 1%)."], demo: { scene: "life", set: { pin2: +T90_E12.toFixed(2) }, press: ["ssub"], wait: 1 } },
  ],
  think: ["为什么一阶电路过了 5τ 就当作已经到稳态？抱闸断电时线圈电流不能突变，不加续流二极管会怎样？加了续流二极管，抱闸合上又会变慢——怎样兼顾？",
          "Why is a first-order circuit taken as settled after 5τ? When the brake is switched off the coil current cannot jump: what happens without a freewheeling diode? With one, the brake closes more slowly — how do you get both?"],

  setupCircuit(api) { load_E12(api); },
  reset(api, s) { s.msg = s.msg || ""; load_E12(api); },
  change(api, s) { s.msg = ""; load_E12(api); },
  action(id, api, s) {
    const p = api.p, sc = api.scene, f = api.fmt;
    if (id === "tsub" && sc === "bench") { const tau = tauOf_E12(p) * 1000;
      if (Math.abs(p.pin - tau) <= 0.03 * tau) { api.done("tau"); s.msg = api.T(`对了：τ = ${p.R} kΩ × ${f(p.C, 1)} µF = ${f(tau, 1)} ms；到 5τ = ${f(5 * tau, 0)} ms 时已充到 99.3%。`, `Correct: τ = ${p.R} kΩ × ${f(p.C, 1)} µF = ${f(tau, 1)} ms; by 5τ = ${f(5 * tau, 0)} ms it is 99.3% charged.`); }
      else s.msg = api.T("不对：找曲线上 u_C = 0.632 × 5 V = 3.16 V 的时刻。", "Not right: find where u_C = 0.632 × 5 V = 3.16 V."); }
    if (id === "ssub" && sc === "robot") { const t = TREL_E12 * 1000; if (Math.abs(p.pin2 - t) <= 0.02 * t) { api.done("coil"); s.msg = api.T(`对了：τ = L/R = 10 ms，i = I(1 − e^(−t/τ)) = 0.8 I → t = τ ln 5 = ${f(t, 2)} ms。`, `Correct: τ = L/R = 10 ms, i = I(1 − e^(−t/τ)) = 0.8 I → t = τ ln 5 = ${f(t, 2)} ms.`); }
      else s.msg = api.T("不对：先算 τ = L/R，再解 1 − e^(−t/τ) = 0.8。", "Not right: find τ = L/R, then solve 1 − e^(−t/τ) = 0.8."); }
    if (id === "ssub" && sc === "life") { if (Math.abs(p.pin2 - T90_E12) <= 0.01 * T90_E12) { api.done("life"); s.msg = api.T(`对了：1 − e^(−t/τ) = 0.9 → t = τ ln 10 = ${f(T90_E12, 2)} s。`, `Correct: 1 − e^(−t/τ) = 0.9 → t = τ ln 10 = ${f(T90_E12, 2)} s.`); }
      else s.msg = api.T("不对：解 1 − e^(−t/τ) = 0.9。", "Not right: solve 1 − e^(−t/τ) = 0.9."); }
  },
  results(api) { return { R: String(api.p.R), C: api.p.C.toFixed(1), tau: (tauOf_E12(api.p) * 1000).toFixed(1), tread: api.p.pin.toFixed(1), trel: (TREL_E12 * 1000).toFixed(2), t90: T90_E12.toFixed(2) }; },
  readouts(api, s) { const rows = [], f = api.fmt, sc = api.scene, name = sc === "robot" ? "Ul" : "Uc", t = api.simTime(), v = api.v(name);
    if (Number.isFinite(v) && t > 1e-6) { const last = buf_E12[buf_E12.length - 1]; if (last && t < last[0]) buf_E12.length = 0; if (!buf_E12.length || t - buf_E12[buf_E12.length - 1][0] > (sc === "life" ? 0.05 : 0.0004)) buf_E12.push([t, v]); if (buf_E12.length > 400) buf_E12.shift(); }
    rows.push([["仿真时间", "Sim time"], `${f(t * 1000, 1)} ms`]);
    if (sc === "robot") rows.push([["仿真线圈电流", "Simulated coil current"], Number.isFinite(v) ? f((24 - v) / 20, 3) + " A" : "—"]);
    else rows.push([["仿真 u_C", "Simulated u_C"], Number.isFinite(v) ? f(v, 3) + " V" : "—"]);
    if (s.msg) rows.push([["结果", "Result"], s.msg]); return rows; },
  draw(api, s) {
    const { w, h } = api, css = api.css, sc = api.scene, p = api.p;
    const tau = sc === "bench" ? tauOf_E12(p) : sc === "robot" ? TAUL_E12 : FLASH_E12.tau, Y = sc === "bench" ? 5 : sc === "robot" ? 1.2 : 300, fin = sc === "bench" ? 5 : sc === "robot" ? 1.2 : 300;
    const curve = []; for (let i = 0; i <= 100; i++) { const t = 5 * tau * i / 100; curve.push([t * 1000, fin * (1 - Math.exp(-t / tau))]); }
    const sim = buf_E12.filter(([t]) => t <= 5 * tau).map(([t, v]) => [t * 1000, sc === "robot" ? (24 - v) / 20 : v]);
    const o = api.plot(w * 0.08, h * 0.1, w * 0.86, h * 0.72, [{ pts: curve, color: "#1e88e5" }], { xmin: 0, xmax: 5 * tau * 1000, ymin: 0, ymax: Y * 1.1, xlabel: "t / ms", ylabel: sc === "robot" ? api.T("线圈电流 / A", "coil current / A") : "u_C / V" });
    const xm = 5 * tau * 1000, xs = xm <= 50 ? (xm <= 25 ? 5 : 10) : xm <= 200 ? 20 : xm <= 1000 ? 100 : 1000;
    ticks_E12(api, o, [0, xm, xs, 0], sc === "bench" ? [0, 5, 1, 0] : sc === "robot" ? [0, 1.2, 0.2, 1] : [0, 300, 50, 0]);
    sim.forEach(([t, v]) => api.circle(o.X(t), o.Y(v), 2.5, "#e53935", null));
    const lv = sc === "robot" ? 0.8 * fin : sc === "life" ? 0.9 * fin : 0.632 * fin; api.line(o.X(0), o.Y(lv), o.X(5 * tau * 1000), o.Y(lv), "#fb8c00", 1, [5, 4]);
    api.label(sc === "robot" ? "80%" : sc === "life" ? "90%" : "63.2%", o.X(5 * tau * 1000) - 4, o.Y(lv) - 4, "#fb8c00", 11, "right");
    api.label(api.T("蓝：解析曲线　红点：仿真", "blue: analytic  red: simulation"), o.X(0), o.Y(0) + 28, css("--muted"), 11);
  },
});
