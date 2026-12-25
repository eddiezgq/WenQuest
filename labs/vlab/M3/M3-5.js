// M3-5 齿轮传动效率（第 207 轮新写）。对标封闭功率流齿轮实验台：两台相同的齿轮箱首尾相连，加载器在封闭环里施加转矩 Tc，
//   电机只补损失：Tm = Tc(1/η总 − 1)，η总 = Tc/(Tc + Tm)，单台效率 η = √η总。
// 损失模型（示例系数）：一台齿轮箱的损失转矩 Tl = Tc(1 − ηm) + Tch + 4(0.02 + 0.0004Tc)（四个轴承），
//   啮合效率近似 ηm = 1 − (πfεα/2)(1/z1 + 1/z2)，f = 0.06、εα = 1.6；搅油损失 Tch = 0.08·√[(n/1000)(ν/46)] N·m，ν 为油的运动黏度 mm²/s。
// 实验台 z1 = z2 = 38；机器人关节另加油封等空载阻力 1.5 N·m；机器人关节齿轮箱 z1 = 20、z2 = 60（转矩按输出轴计）；油黏度 ν(t) = 46·e^{−0.035(t − 40)}（示例近似）。
const etam_M35 = (z1, z2) => 1 - Math.PI * 0.06 * 1.6 / 2 * (1 / z1 + 1 / z2);
const nu_M35 = (t) => 46 * Math.exp(-0.035 * (t - 40));
function loss_M35(Tc, n, z1, z2, t) { return Tc * (1 - etam_M35(z1, z2)) + 0.08 * Math.sqrt(n / 1000 * nu_M35(t) / 46) + 4 * (0.02 + 0.0004 * Tc); }
function loop_M35(Tc, n, t) { const Tl = loss_M35(Tc, n, 38, 38, t), eta = Tc / (Tc + Tl), Tm = Tc * (1 / (eta * eta) - 1); return { Tl, eta, Tm, etaTot: eta * eta }; }
const joint_M35 = (T) => T / (T + loss_M35(T, 600, 20, 60, 40) + 1.5);   // 关节另有油封和多级的空载阻力 1.5 N·m（示例值）
const T90_M35 = (() => { let lo = 0.01, hi = 200; for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (joint_M35(m) < 0.9) lo = m; else hi = m; } return hi; })();
const DCOLD_M35 = (loop_M35(20, 2000, 80).eta - loop_M35(20, 2000, -10).eta) * 100;
const rec_M35 = [];

WQ.lab({
  title: ["M3-5 齿轮传动效率", "M3-5 Efficiency of a gear drive"],
  goal: ["用封闭功率流实验台测齿轮箱效率随载荷、转速的变化，和啮合效率公式比较；看轻载时效率为什么低；看油温对效率的影响。",
         "Measure gearbox efficiency against load and speed on a closed-loop (power-recirculating) rig and compare with the mesh-efficiency formula; see why light-load efficiency is low and how oil temperature matters."],
  scenes: [
    { id: "bench", name: ["封闭功率流实验台", "Closed-loop gear rig"], hide: ["t", "ein", "Tin", "din"],
      problem: { title: ["实验台：电机只补损失", "Test rig: the motor supplies only the losses"],
                 text: ["两台 z = 38 的齿轮箱首尾相接，加载器在环里加转矩 Tc，功率在环里循环，电机只需要提供损失。测 Tc 和电机转矩 Tm。", "Two z = 38 gearboxes are joined in a loop; a loader applies torque Tc so power circulates, and the motor supplies only the losses. Tc and the motor torque Tm are measured."] } },
    { id: "robot", robot: true, name: ["协作机器人关节轻载效率", "Cobot joint at light load"], hide: ["n", "t", "ein", "din"], params: { Tc: { value: 5, max: 60 } },
      problem: { title: ["机器人问题：轻载时靠电机电流估外力不准", "Robot problem: light-load current gives a poor force estimate"],
                 text: ["协作机器人靠电机电流估计碰撞力。关节齿轮箱（z 20/60，600 r/min）轻载时空载损失占比大，效率低，估计误差大。输出转矩至少多大时效率才到 90%？", "A cobot estimates contact force from motor current. Its joint gearbox (z 20/60, 600 r/min) has a large share of no-load loss at light load, so efficiency and the estimate suffer. Above what output torque does efficiency reach 90%?"] } },
    { id: "life", name: ["冬天汽车变速箱", "A car gearbox in winter"], hide: ["Tc", "ein", "Tin"], params: { n: { value: 2000, max: 3000 } },
      problem: { title: ["生活中的例子：冬天刚开车为什么费油", "Everyday example: why a cold car uses more fuel"],
                 text: ["变速箱一对齿轮在 2000 r/min、20 N·m 下工作。−10 °C 时齿轮油很稠，搅油损失大；跑热到 80 °C 后变稀。两种油温下效率差多少？", "A gear pair in a gearbox runs at 2000 r/min and 20 N·m. At −10 °C the oil is thick and churning loss is high; warmed to 80 °C it thins. How much does the efficiency differ?"] } },
  ],
  params: [
    { id: "Tc", name: ["封闭转矩 / 输出转矩 Tc", "Loop / output torque Tc"], min: 1, max: 120, step: 0.5, value: 20, unit: "N·m", digits: 1 },
    { id: "n", name: ["转速 n", "Speed n"], min: 100, max: 1500, step: 50, value: 600, unit: "r/min", digits: 0 },
    { id: "t", name: ["油温 t", "Oil temperature t"], min: -20, max: 100, step: 1, value: 40, unit: "°C", digits: 0 },
    { id: "ein", name: ["你算出的啮合效率 ηm", "Your mesh efficiency ηm"], min: 0.95, max: 1, step: 0.0001, value: 0.95, unit: "", digits: 4 },
    { id: "din", name: ["你算出的效率差", "Your efficiency difference"], min: 0, max: 10, step: 0.01, value: 0, unit: "%", digits: 2 },
  ],
  buttons: [{ id: "rec", name: ["记录这一点", "Record this point"], primary: true }, { id: "sweep", name: ["Tc 从 10 到 120 每隔 10 各记一次", "Record Tc = 10…120 in steps of 10"] }, { id: "submit", name: ["提交", "Submit"] }],
  tasks: [
    { id: "curve", text: ["实验台 n = 600 r/min：Tc 从 10 到 120 N·m 至少记录 6 个点，画 η–Tc 曲线。效率为什么随载荷上升又趋平？", "Rig, n = 600 r/min: record at least six loads from 10 to 120 N·m and plot η against Tc. Why does efficiency rise then level off?"],
      demo: { scene: "bench", set: { n: 600 }, press: ["sweep"], wait: 1 } },
    { id: "mesh", text: ["按 ηm = 1 − (πfεα/2)(1/z1 + 1/z2) 算啮合效率（f = 0.06、εα = 1.6、z = 38），提交（相差 0.0005 以内），和高载时测得的效率比较。", "Compute ηm = 1 − (πfεα/2)(1/z1 + 1/z2) (f = 0.06, εα = 1.6, z = 38), submit (within 0.0005) and compare with the efficiency measured at high load."],
      demo: { scene: "bench", set: { ein: +etam_M35(38, 38).toFixed(4) }, press: ["submit"], wait: 1 } },
    { id: "light", robot: true, text: ["协作机器人关节：调输出转矩，找出效率刚到 90% 的转矩，停在那里提交（相差 5% 以内）。", "Cobot joint: adjust the output torque, find where efficiency just reaches 90%, set it and submit (within 5%)."],
      demo: { scene: "robot", set: { Tc: Math.round(T90_M35 * 2) / 2 }, press: ["submit"], wait: 1 } },
    { id: "cold", text: ["变速箱：分别在 −10 °C 和 80 °C 记录效率，算两者之差（百分点），提交（相差 0.05 以内）。", "Gearbox: record efficiency at −10 °C and 80 °C, compute the difference in percentage points and submit (within 0.05)."],
      demo: { scene: "life", set: { n: 2000, din: +DCOLD_M35.toFixed(2) }, press: ["submit"], wait: 1 } },
  ],
  think: ["封闭功率流实验台为什么省电？为什么轻载、高速、油稠时效率低？要提高轻载效率，齿轮箱该怎么设计？", "Why does a closed-loop rig save power? Why is efficiency low at light load, high speed and with thick oil? How should a gearbox be designed for better light-load efficiency?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p, sc = api.scene;
    const push = (Tc) => { const t = sc === "life" ? p.t : 40, n = sc === "robot" ? 600 : p.n, Tq = sc === "life" ? 20 : Tc;
      const eta = sc === "robot" ? joint_M35(Tq) : loop_M35(Tq, n, t).eta, Tm = sc === "bench" ? loop_M35(Tq, n, t).Tm : null; rec_M35.push({ sc, Tc: Tq, n, t, eta, Tm }); };
    if (id === "rec") { push(p.Tc); s.msg = api.T("已记录。", "Recorded."); }
    if (id === "sweep" && sc === "bench") { for (let T = 10; T <= 120; T += 10) push(T); s.msg = api.T("已记录 12 点。", "Recorded 12 points."); }
    const pts = rec_M35.filter((q) => q.sc === "bench" && q.n === 600); if (new Set(pts.map((q) => q.Tc)).size >= 6) api.done("curve");
    if (id === "submit") {
      if (sc === "bench") { if (Math.abs(p.ein - etam_M35(38, 38)) <= 0.0005) { api.done("mesh"); s.msg = api.T(`对了：ηm = ${etam_M35(38, 38).toFixed(4)}。`, `Correct: ηm = ${etam_M35(38, 38).toFixed(4)}.`); } else s.msg = api.T("不对，再算一遍。", "Not quite; recompute."); }
      if (sc === "robot") { if (Math.abs(p.Tc / T90_M35 - 1) <= 0.05) { api.done("light"); s.msg = api.T(`对了：约 ${T90_M35.toFixed(1)} N·m。`, `Correct: about ${T90_M35.toFixed(1)} N·m.`); } else s.msg = api.T("不对：看效率读数。", "Not quite: watch the efficiency."); }
      if (sc === "life") { if (Math.abs(p.din - DCOLD_M35) <= 0.05) { api.done("cold"); s.msg = api.T(`对了：约 ${DCOLD_M35.toFixed(2)} 个百分点。`, `Correct: about ${DCOLD_M35.toFixed(2)} points.`); } else s.msg = api.T("不对：两种油温各记一次再相减。", "Not quite: record both temperatures and subtract."); }
    }
  },
  results(api) { const o = {}; rec_M35.filter((q) => q.sc === api.scene).slice(-12).forEach((q, i) => { o[`T${i + 1}`] = q.Tc.toFixed(1); o[`n${i + 1}`] = String(q.n); o[`t${i + 1}`] = String(q.t); o[`m${i + 1}`] = q.Tm == null ? "—" : q.Tm.toFixed(3); o[`e${i + 1}`] = (q.eta * 100).toFixed(2); }); return o; },
  readouts(api, s) {
    const p = api.p, f = api.fmt, rows = [];
    if (api.scene === "bench") { const r = loop_M35(p.Tc, p.n, 40); rows.push([["电机转矩 Tm", "Motor torque Tm"], `${f(r.Tm, 3)} N·m`], [["总效率 η总", "Loop efficiency"], `${f(r.etaTot * 100, 2)} %`], [["单台效率 η", "One gearbox η"], `${f(r.eta * 100, 2)} %`]); }
    else if (api.scene === "robot") rows.push([["关节齿轮箱效率", "Joint gearbox efficiency"], `${f(joint_M35(p.Tc) * 100, 2)} %`]);
    else { const r = loop_M35(20, p.n, p.t); rows.push([["油黏度 ν", "Oil viscosity ν"], `${f(nu_M35(p.t), 1)} mm²/s`], [["效率 η（20 N·m）", "Efficiency η (20 N·m)"], `${f(r.eta * 100, 2)} %`]); }
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api) {
    const { w, h } = api, css = api.css, p = api.p, sc = api.scene;
    const gear = (cx, cy, R, z, rot) => { api.circle(cx, cy, R, "#cfd8dc", css("--ink")); for (let k = 0; k < z; k += 2) { const a = rot + k * 2 * Math.PI / z; api.line(cx + R * Math.cos(a), cy + R * Math.sin(a), cx + (R + 6) * Math.cos(a), cy + (R + 6) * Math.sin(a), css("--ink"), 3); } };
    const tt = performance.now() / 1000;
    if (sc === "bench") { gear(w * 0.12, h * 0.3, 40, 38, tt); gear(w * 0.12 + 86, h * 0.3, 40, 38, -tt); gear(w * 0.12, h * 0.7, 40, 38, -tt); gear(w * 0.12 + 86, h * 0.7, 40, 38, tt);
      api.line(w * 0.12, h * 0.3, w * 0.12, h * 0.7, css("--red"), 4); api.line(w * 0.12 + 86, h * 0.3, w * 0.12 + 86, h * 0.7, css("--red"), 4); api.label(api.T("功率在环里循环", "power circulates"), w * 0.04, h * 0.93, css("--muted"), 11); }
    else if (sc === "robot") { gear(w * 0.16, h * 0.5, 30, 20, tt); gear(w * 0.16 + 126, h * 0.5, 90, 60, -tt / 3); }
    else { gear(w * 0.16, h * 0.4, 50, 30, tt); gear(w * 0.16 + 106, h * 0.4, 50, 30, -tt); api.rect(w * 0.05, h * 0.55, 260, h * 0.2, `rgba(255,${Math.round(150 + p.t)},0,0.3)`, null, 0); api.label(api.T("油池", "oil sump"), w * 0.06, h * 0.72, css("--muted"), 11); }
    const pts = rec_M35.filter((q) => q.sc === sc).map((q) => [sc === "life" ? q.t : q.Tc, q.eta * 100]);
    const o = api.plot(w * 0.56, h * 0.1, w * 0.4, h * 0.7, [{ pts: [] }], sc === "life" ? { xmin: -20, xmax: 100, ymin: 90, ymax: 100, xlabel: "t / °C", ylabel: "η / %" } : { xmin: 0, xmax: sc === "robot" ? 60 : 120, ymin: sc === "robot" ? 50 : 90, ymax: 100, xlabel: "Tc / N·m", ylabel: "η / %" });
    const ylo = sc === "robot" ? 50 : 90; pts.forEach((q) => api.circle(o.X(q[0]), o.Y(Math.max(ylo, q[1])), 3.5, css("--accent")));
  },
});
