// E1-3 二阶电路（验证性，第 207 轮新写；电路在 CircuitJS 里实时仿真，曲线上叠加仿真采样点，判定用解析值）。
// 实验台：RLC 串联接 5 V 阶跃，L = 10 mH、C = 1 µF，ω0 = 1/√(LC) = 10⁴ rad/s，临界电阻 2√(L/C) = 200 Ω，阻尼比 ζ = R/200。
//   欠阻尼（ζ < 1）振荡衰减，超调 M_p = e^(−πζ/√(1−ζ²))；临界（ζ = 1）最快不超调；过阻尼（ζ > 1）慢慢爬上去。
// 机器人问题：关节位置环常近似为二阶系统，用这台 RLC 当模拟：要超调 ≤ 5%，取最小的 R（档距 10 Ω）→ ζ ≥ 0.690 → R = 140 Ω。
// 生活：汽车悬架（四分之一车）m = 400 kg、k = 20000 N/m（示例值），临界阻尼 c = 2√(km) = 5657 N·s/m。
const L_E13 = 0.01, C_E13 = 1e-6, W0_E13 = 1 / Math.sqrt(L_E13 * C_E13), RC_E13 = 2 * Math.sqrt(L_E13 / C_E13), V_E13 = 5;
const zeta_E13 = (R) => R / RC_E13, mp_E13 = (R) => { const z = zeta_E13(R); return z < 1 ? Math.exp(-Math.PI * z / Math.sqrt(1 - z * z)) : 0; };
function uc_E13(R, t) {                       // 电容电压阶跃响应
  const z = zeta_E13(R), w = W0_E13;
  if (Math.abs(z - 1) < 1e-9) return V_E13 * (1 - (1 + w * t) * Math.exp(-w * t));
  if (z < 1) { const wd = w * Math.sqrt(1 - z * z); return V_E13 * (1 - Math.exp(-z * w * t) * (Math.cos(wd * t) + z / Math.sqrt(1 - z * z) * Math.sin(wd * t))); }
  const s1 = -w * (z - Math.sqrt(z * z - 1)), s2 = -w * (z + Math.sqrt(z * z - 1)); return V_E13 * (1 + (s2 * Math.exp(s1 * t) - s1 * Math.exp(s2 * t)) / (s1 - s2));
}
const RS_E13 = []; for (let r = 10; r <= 600; r += 10) RS_E13.push(r);
const RBEST_E13 = RS_E13.find((r) => mp_E13(r) <= 0.05), CAR_E13 = { m: 400, k: 20000 }, CCRIT_E13 = 2 * Math.sqrt(CAR_E13.k * CAR_E13.m), buf_E13 = [], kinds_E13 = {};
const kind_E13 = (R) => (R < RC_E13 ? 0 : R === RC_E13 ? 1 : 2);
const ticks_E13 = (api, o, xr, yr) => { const mu = api.css("--muted"), g = api.css("--grid");
  for (let x = xr[0]; x <= xr[1] + 1e-9; x += xr[2]) { api.line(o.X(x), o.Y(yr[0]), o.X(x), o.Y(yr[0]) - 4, mu, 1); if (x < xr[1] - 1e-9) api.label(api.fmt(x, xr[3] || 0), o.X(x), o.Y(yr[0]) + 13, mu, 10, "center"); }
  for (let y = yr[0]; y <= yr[1] + 1e-9; y += yr[2]) { api.line(o.X(xr[0]), o.Y(y), o.X(xr[1]), o.Y(y), g, 1); api.label(api.fmt(y, yr[3] || 0), o.X(xr[0]) - 4, o.Y(y) + 3, mu, 10, "right"); } };
function load_E13(api) { buf_E13.length = 0; api.load(["$ 1 0.000002 10.2 50 5 50", "v 64 320 64 96 0 0 40 5 0 0 0.5", `r 64 96 192 96 0 ${api.p.R}`, "l 192 96 320 96 0 0.01 0", "c 320 96 320 320 0 0.000001 0", "w 64 320 320 320 0", "g 64 320 64 352 0", "207 320 96 384 96 0 Uc"].join("\n") + "\n"); }

WQ.lab({
  title: ["E1-3 二阶电路", "E1-3 Second-order circuits"],
  goal: ["改 RLC 串联电路的电阻，看阶跃响应从欠阻尼、临界阻尼到过阻尼的变化，记超调；把它当成关节位置环的模拟，找超调 ≤ 5% 的最小电阻；最后算汽车悬架的临界阻尼。",
         "Change the resistance of a series RLC circuit and watch its step response go from underdamped through critical to overdamped, noting the overshoot; treat it as a model of a joint position loop and find the smallest resistance with ≤ 5% overshoot; finally compute a car suspension's critical damping."],
  view: "circuit",
  circuit: "",
  scenes: [
    { id: "bench", name: ["三种阻尼", "Three damping cases"], hide: ["pin"],
      problem: { title: ["实验台：同一个电路，电阻一变，响应就换了样子", "Test rig: change one resistor and the response changes character"],
                 text: ["RLC 串联接 5 V 阶跃（L = 10 mH、C = 1 µF）。把 R 分别调成欠阻尼、临界阻尼、过阻尼，各记一次电容电压的响应。临界电阻是多少？", "A series RLC (L = 10 mH, C = 1 µF) takes a 5 V step. Set R for underdamped, critically damped and overdamped and record the capacitor voltage each time. What is the critical resistance?"] } },
    { id: "robot", robot: true, name: ["关节位置环的模拟", "Model of a joint loop"], hide: ["pin"],
      problem: { title: ["机器人问题：超调不超过 5%，又要尽量快", "Robot problem: no more than 5% overshoot, yet as fast as possible"],
                 text: ["关节位置环的阶跃响应常近似为二阶系统。用这台 RLC 当模拟：电阻（档距 10 Ω）越小越快但超调越大。找超调 ≤ 5% 的最小电阻。", "A joint position loop's step response is often approximated as second order. Use this RLC as a model: smaller resistance (10 Ω steps) is faster but overshoots more. Find the smallest resistance with ≤ 5% overshoot."] } },
    { id: "life", name: ["汽车悬架", "Car suspension"], hide: ["R"],
      problem: { title: ["生活中的例子：减振器的“阻尼”", "Everyday example: the damping of a shock absorber"],
                 text: ["四分之一车模型：质量 400 kg、弹簧刚度 20000 N/m（示例值）。和 RLC 对应（m ↔ L、c ↔ R、k ↔ 1/C），临界阻尼系数是多少？", "Quarter-car model: 400 kg, spring 20000 N/m (sample values). By analogy with RLC (m ↔ L, c ↔ R, k ↔ 1/C), what is the critical damping coefficient?"] } },
  ],
  params: [
    { id: "R", name: ["电阻 R", "Resistance R"], min: 10, max: 600, step: 10, value: 50, unit: "Ω", digits: 0 },
    { id: "pin", name: ["你算出的临界阻尼", "Your critical damping"], min: 0, max: 20000, step: 1, value: 0, unit: "N·s/m", digits: 0 },
  ],
  buttons: [{ id: "rec", name: ["记录响应", "Record response"], primary: true }, { id: "use", name: ["用这个电阻", "Use this resistance"] }, { id: "csub", name: ["提交阻尼", "Submit damping"] }],
  tasks: [
    { id: "three", text: ["三种阻尼：欠、临界、过阻尼各记一次（表 1）。", "Three cases: record underdamped, critical and overdamped (Table 1)."],
      demo: { scene: "bench", steps: [{ set: { R: 50 }, press: ["rec"] }, { set: { R: 200 }, press: ["rec"] }, { set: { R: 500 }, press: ["rec"] }], press: [], wait: 1 } },
    { id: "loop", robot: true, text: ["关节环：找超调 ≤ 5% 的最小电阻，按“用这个电阻”（要先记录过）。", "Joint loop: find the smallest resistance with ≤ 5% overshoot and press Use this resistance (record it first)."],
      demo: { scene: "robot", set: { R: RBEST_E13 }, press: ["rec", "use"], wait: 1 } },
    { id: "life", text: ["悬架：算出临界阻尼系数提交（差 1% 以内）。", "Suspension: compute the critical damping coefficient and submit (within 1%)."], demo: { scene: "life", set: { pin: Math.round(CCRIT_E13) }, press: ["csub"], wait: 1 } },
  ],
  think: ["临界阻尼“最快且不超调”，为什么关节伺服通常反而取 ζ ≈ 0.7？欠阻尼时振荡频率 ω_d 和 ω0 什么关系？电阻上的能量损耗和阻尼是什么关系？",
          "Critical damping is “fastest without overshoot”, so why do joint servos usually use ζ ≈ 0.7? How is the ringing frequency ω_d related to ω0 when underdamped? How does energy lost in the resistor relate to damping?"],

  setupCircuit(api) { load_E13(api); },
  reset(api, s) { s.msg = s.msg || ""; load_E13(api); },
  change(api, s) { s.msg = ""; load_E13(api); },
  action(id, api, s) {
    const p = api.p, sc = api.scene, f = api.fmt;
    if (id === "rec") { const k = kind_E13(p.R), mp = mp_E13(p.R); s.key = p.R; if (sc === "bench") { kinds_E13[k] = { R: p.R, mp }; if ([0, 1, 2].every((x) => kinds_E13[x])) api.done("three"); }
      s.msg = api.T(`R = ${p.R} Ω：ζ = ${f(zeta_E13(p.R), 3)}，${["欠阻尼", "临界阻尼", "过阻尼"][k]}，超调 ${f(mp * 100, 1)}%。`, `R = ${p.R} Ω: ζ = ${f(zeta_E13(p.R), 3)}, ${["underdamped", "critically damped", "overdamped"][k]}, overshoot ${f(mp * 100, 1)}%.`); }
    if (id === "use" && sc === "robot") { if (s.key !== p.R) { s.msg = api.T("先记录这个电阻的响应。", "Record this resistance first."); return; }
      if (mp_E13(p.R) > 0.05) s.msg = api.T(`超调 ${f(mp_E13(p.R) * 100, 1)}%，超过 5%。`, `Overshoot ${f(mp_E13(p.R) * 100, 1)}% exceeds 5%.`);
      else if (p.R > RBEST_E13) s.msg = api.T("满足，但电阻还能再小一点（更快）。", "It passes, but a smaller resistance (faster) would too.");
      else { api.done("loop"); s.msg = api.T(`对了：R = ${p.R} Ω，ζ = ${f(zeta_E13(p.R), 2)}，超调 ${f(mp_E13(p.R) * 100, 2)}%；再小一档就超 5%。`, `Correct: R = ${p.R} Ω, ζ = ${f(zeta_E13(p.R), 2)}, overshoot ${f(mp_E13(p.R) * 100, 2)}%; one step lower exceeds 5%.`); } }
    if (id === "csub" && sc === "life") { if (Math.abs(p.pin - CCRIT_E13) <= 0.01 * CCRIT_E13) { api.done("life"); s.msg = api.T(`对了：c = 2√(km) = 2√(20000 × 400) = ${f(CCRIT_E13, 0)} N·s/m；实际悬架取 ζ ≈ 0.2～0.4，舒适优先。`, `Correct: c = 2√(km) = 2√(20000 × 400) = ${f(CCRIT_E13, 0)} N·s/m; real cars use ζ ≈ 0.2–0.4 for comfort.`); }
      else s.msg = api.T("不对：临界阻尼 c = 2√(km)，对应 R = 2√(L/C)。", "Not right: critical damping c = 2√(km), the analogue of R = 2√(L/C)."); }
  },
  results(api) { const g = (k, key) => (kinds_E13[k] ? (key === "R" ? String(kinds_E13[k].R) : (kinds_E13[k].mp * 100).toFixed(1)) : "");
    return { r0: g(0, "R"), m0: g(0, "mp"), r1: g(1, "R"), m1: g(1, "mp"), r2: g(2, "R"), m2: g(2, "mp"), rc: RC_E13.toFixed(0), rbest: String(RBEST_E13), mpb: (mp_E13(RBEST_E13) * 100).toFixed(2), ccrit: CCRIT_E13.toFixed(0) }; },
  readouts(api, s) { const rows = [], f = api.fmt, t = api.simTime(), v = api.v("Uc");
    if (Number.isFinite(v) && t > 1e-6) { const last = buf_E13[buf_E13.length - 1]; if (last && t < last[0]) buf_E13.length = 0; if (!buf_E13.length || t - buf_E13[buf_E13.length - 1][0] > 0.00004) buf_E13.push([t, v]); if (buf_E13.length > 400) buf_E13.shift(); }
    if (api.scene !== "life") rows.push([["阻尼比 ζ", "Damping ratio ζ"], f(zeta_E13(api.p.R), 3)], [["仿真 u_C", "Simulated u_C"], Number.isFinite(v) ? f(v, 3) + " V" : "—"]);
    if (s.msg) rows.push([["结果", "Result"], s.msg]); return rows; },
  draw(api, s) {
    const { w, h } = api, css = api.css, sc = api.scene, T = 0.004;
    if (sc === "life") { const z = [0.25, 1], c = ["#e53935", "#1e88e5"], series = z.map((zz, i) => { const pts = []; for (let k = 0; k <= 120; k++) { const t = 3 * k / 120; pts.push([t, uc_E13(zz * RC_E13, t / Math.sqrt(CAR_E13.m / CAR_E13.k) / W0_E13) / V_E13]); } return { pts, color: c[i] }; });
      const o = api.plot(w * 0.08, h * 0.1, w * 0.86, h * 0.72, series, { xmin: 0, xmax: 3, ymin: 0, ymax: 1.9, xlabel: "t / s", ylabel: api.T("车身位移（相对）", "body travel (rel.)") });
      ticks_E13(api, o, [0, 3, 0.5, 1], [0, 1.8, 0.3, 1]); api.label(api.T("红：ζ = 0.25（普通轿车）　蓝：临界阻尼", "red: ζ = 0.25 (typical car)  blue: critical"), o.X(0), o.Y(0) + 28, css("--muted"), 11); return; }
    const pts = []; for (let k = 0; k <= 200; k++) { const t = T * k / 200; pts.push([t * 1000, uc_E13(api.p.R, t)]); }
    const o = api.plot(w * 0.08, h * 0.1, w * 0.86, h * 0.72, [{ pts, color: "#1e88e5" }], { xmin: 0, xmax: T * 1000, ymin: 0, ymax: 9.5, xlabel: "t / ms", ylabel: "u_C / V" });
    ticks_E13(api, o, [0, 4, 0.5, 1], [0, 9, 1, 0]);
    buf_E13.filter(([t]) => t <= T).forEach(([t, v]) => api.circle(o.X(t * 1000), o.Y(v), 2.5, "#e53935", null));
    api.line(o.X(0), o.Y(5.25), o.X(T * 1000), o.Y(5.25), "#fb8c00", 1, [5, 4]); api.label("+5%", o.X(T * 1000) - 4, o.Y(5.25) - 4, "#fb8c00", 11, "right");
    api.label(api.T("蓝：解析曲线　红点：仿真", "blue: analytic  red: simulation"), o.X(0), o.Y(0) + 28, css("--muted"), 11);
  },
});
