// R4-1 关节 PID（验证性，第 207 轮新写；《机器人学》控制篇的实验还没写，本项全部新写）。
// 被控对象：一个关节带一段臂在竖直平面里转（θ 从水平量起），J θ̈ = τ − mgl cos θ − f_v θ̇；J 0.42 kg·m²（含转子折算）、mgl 8.5 N·m、f_v 0.8 N·m·s/rad（示例值，同 R3-3）。
// 控制器（1 kHz，积分步长 0.5 ms）：τ = K_p e + K_i ∫e dt − K_d θ̇（微分作用在测量值上，阶跃时不冲击），电机力矩限 ±40 N·m；抗积分饱和：输出饱和且误差与输出同号时停止积分。
// 指标：超调 %（相对阶跃量）、调节时间（进入并保持在 ±2% 带内）、稳态误差（最后 0.2 s 平均）。
// 只用 P 时稳态误差 e ≈ mgl cos θ / K_p（重力要靠误差“撑”住）。
// 机器人：同一关节换成重一倍的负载（J 0.84、mgl 17），同一组增益要两种负载都合格。
// 生活：汽车定速巡航只用 P：上 3% 的坡，速度差 Δv = m𝔤 sin α / K_p（1500 kg、K_p = 2000 N·s/m，sin α ≈ 0.03）。
const PL_R41 = [{ J: 0.42, mgl: 8.5, fv: 0.8 }, { J: 0.84, mgl: 17, fv: 0.8 }], DR_R41 = Math.PI / 180, LIM_R41 = 40, STEP_R41 = 30;
const SPEC_R41 = { os: 5, ts: 0.3, ess: 0.05 }, CAR_R41 = { m: 1500, kp: 2000, s: 0.03 };
function sim_R41(o, P) {                    // 返回 {hist: [t, θ°, τ], os, ts, ess, sat}
  const dt = 0.0005, T = 1.5, tgt = STEP_R41 * DR_R41, hist = []; let th = 0, w = 0, I = 0, mx = 0, sat = false;
  for (let i = 0; i <= T / dt; i++) {
    const e = tgt - th, u = o.kp * e + o.ki * I - o.kd * w, us = Math.max(-LIM_R41, Math.min(LIM_R41, u));
    if (us !== u) sat = true;
    if (!(o.aw && us !== u && Math.sign(e) === Math.sign(u))) I += e * dt;
    const a = (us - P.mgl * Math.cos(th) - P.fv * w) / P.J; w += a * dt; th += w * dt; mx = Math.max(mx, th);
    if (i % 10 === 0) hist.push([i * dt, th / DR_R41, us]);
  }
  let ts = 0; for (let k = hist.length - 1; k >= 0; k--) if (Math.abs(hist[k][1] - STEP_R41) > 0.02 * STEP_R41) { ts = hist[k][0] + 0.005; break; }
  const tail = hist.filter((h) => h[0] > T - 0.2), ess = STEP_R41 - tail.reduce((s, h) => s + h[1], 0) / tail.length;
  return { hist, os: Math.max(0, (mx / DR_R41 - STEP_R41) / STEP_R41 * 100), ts: ts > T - 0.01 ? Infinity : ts, ess, sat };
}
const meets_R41 = (r) => r.os <= SPEC_R41.os && r.ts <= SPEC_R41.ts && Math.abs(r.ess) <= SPEC_R41.ess;
const GOOD_R41 = { kp: 800, ki: 1000, kd: 30, aw: 1 }, GOOD2_R41 = { kp: 1200, ki: 3000, kd: 40, aw: 1 };
const DV_R41 = CAR_R41.m * 9.81 * CAR_R41.s / CAR_R41.kp * 3.6;

WQ.lab({
  title: ["R4-1 关节 PID", "R4-1 Joint PID"],
  goal: ["给一个举着臂的关节调 PID：先看只用比例时重力留下的稳态误差，再加积分、微分，调到超调、调节时间、稳态误差都合格，体会力矩饱和时的积分饱和和抗饱和；然后让同一组增益对轻、重两种负载都合格；最后算定速巡航上坡的速度差。",
         "Tune a PID for a joint holding up a link: see the steady error gravity leaves under proportional control alone, add integral and derivative action until overshoot, settling time and steady error all pass, and meet integrator windup and anti-windup under torque saturation; then make one set of gains pass for both a light and a heavy load; finally work out the speed drop of a cruise control on a hill."],
  scenes: [
    { id: "bench", name: ["关节阶跃响应", "Joint step response"], hide: ["essin", "dvin"],
      problem: { title: ["实验台：从 0° 转到 30°，又快又稳又准", "Test rig: go from 0° to 30° fast, steady and exact"],
                 text: ["关节 J 0.42 kg·m²、重力矩 8.5 cos θ N·m、黏性摩擦 0.8 N·m·s/rad，电机力矩限 ±40 N·m。改 K_p、K_i、K_d 和抗饱和开关，按“阶跃 30°”。合格：超调 ≤ 5%、调节时间（±2%）≤ 0.3 s、稳态误差 ≤ 0.05°。", "Joint J 0.42 kg·m², gravity moment 8.5 cos θ N·m, viscous friction 0.8 N·m·s/rad, torque limit ±40 N·m. Change K_p, K_i, K_d and the anti-windup switch and press Step 30°. Pass: overshoot ≤ 5%, settling (±2%) ≤ 0.3 s, steady error ≤ 0.05°."] } },
    { id: "robot", robot: true, name: ["轻、重两种负载", "Light and heavy loads"], hide: ["essin", "dvin"],
      problem: { title: ["机器人问题：换了重夹爪，原来的增益还行吗", "Robot problem: with a heavier gripper, do the old gains still work?"],
                 text: ["同一个关节，有时装轻夹爪（J 0.42、重力矩 8.5），有时装重夹爪（J 0.84、重力矩 17）。控制器不换增益。按“两种负载各跑一次”，要两种都合格（指标同实验台）。", "The same joint sometimes carries a light gripper (J 0.42, gravity 8.5), sometimes a heavy one (J 0.84, gravity 17); the gains stay the same. Press Run both loads: both must pass (rig criteria)."] } },
    { id: "life", name: ["定速巡航上坡", "Cruise control on a hill"], hide: ["kp", "ki", "kd", "aw", "essin"],
      problem: { title: ["生活中的例子：开定速巡航上坡，车速为什么掉一点", "Everyday example: why does a car on cruise control slow a little uphill?"],
                 text: ["1500 kg 的车，巡航控制只用比例：牵引力增量 = 2000 N·s/m × 速度差。上 3% 的坡（sin α ≈ 0.03），稳定后车速比设定低多少 km/h？", "A 1500 kg car whose cruise control is proportional only: extra traction = 2000 N·s/m × speed error. On a 3% grade (sin α ≈ 0.03), how many km/h below the set speed does it settle?"] } },
  ],
  params: [
    { id: "kp", name: ["比例 K_p", "Proportional K_p"], min: 0, max: 3000, step: 50, value: 200, unit: "N·m/rad", digits: 0 },
    { id: "ki", name: ["积分 K_i", "Integral K_i"], min: 0, max: 8000, step: 100, value: 0, unit: "N·m/(rad·s)", digits: 0 },
    { id: "kd", name: ["微分 K_d", "Derivative K_d"], min: 0, max: 120, step: 1, value: 10, unit: "N·m·s/rad", digits: 0 },
    { id: "aw", name: ["抗积分饱和：0 关 / 1 开", "Anti-windup: 0 off / 1 on"], min: 0, max: 1, step: 1, value: 0, unit: "", digits: 0 },
    { id: "essin", name: ["你预测的稳态误差", "Your predicted steady error"], min: 0, max: 10, step: 0.01, value: 0, unit: "°", digits: 2 },
    { id: "dvin", name: ["你算出的车速差", "Your speed drop"], min: 0, max: 5, step: 0.01, value: 0, unit: "km/h", digits: 2 },
  ],
  buttons: [{ id: "run", name: ["阶跃 30°", "Step 30°"], primary: true }, { id: "esub", name: ["提交稳态误差预测", "Submit predicted error"] }, { id: "both", name: ["两种负载各跑一次", "Run both loads"] }, { id: "vsub", name: ["提交车速差", "Submit speed drop"] }],
  tasks: [
    { id: "p", text: ["实验台：只用 P（K_i = 0），K_p = 200，先预测稳态误差，跑一次阶跃，提交预测（与实测差 3% 以内）。", "Rig: proportional only (K_i = 0), K_p = 200; predict the steady error, run a step and submit your prediction (within 3% of the measured)."],
      demo: { scene: "bench", set: { kp: 200, ki: 0, kd: 10, aw: 0, essin: 2.11 }, press: ["run", "esub"], wait: 1 } },
    { id: "pid", text: ["实验台：调 PID，阶跃 30° 时超调 ≤ 5%、调节时间 ≤ 0.3 s、稳态误差 ≤ 0.05°。", "Rig: tune the PID so a 30° step has overshoot ≤ 5%, settling ≤ 0.3 s and steady error ≤ 0.05°."],
      demo: { scene: "bench", set: GOOD_R41, press: ["run"], wait: 1 } },
    { id: "rob", robot: true, text: ["两种负载：同一组增益，轻、重负载都合格。", "Two loads: one set of gains that passes with both the light and the heavy load."],
      demo: { scene: "robot", set: GOOD2_R41, press: ["both"], wait: 1 } },
    { id: "life", text: ["定速巡航：算上 3% 坡后的车速差，提交（差 2% 以内）。", "Cruise control: compute the speed drop on the 3% grade and submit (within 2%)."], demo: { scene: "life", set: { dvin: +DV_R41.toFixed(2) }, press: ["vsub"], wait: 1 } },
  ],
  think: ["为什么只用 P 时稳态误差不为零，而加了积分就没了？力矩饱和时积分为什么会“越积越多”，抗饱和怎样避免它？负载变重后，为什么同一组增益响应变慢、超调变大？如果要两种负载都很好，还有什么办法（重力前馈、增益调度，见 R4-2）？",
          "Why does proportional control leave a steady error that integral action removes? Why does the integral keep growing during torque saturation, and how does anti-windup stop it? With a heavier load, why does the same set of gains respond slower with more overshoot? What else would make both loads good (gravity feedforward, gain scheduling; see R4-2)?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; s.runs = null; },
  action(id, api, s) {
    const p = api.p, sc = api.scene, f = api.fmt, g = { kp: p.kp, ki: p.ki, kd: p.kd, aw: p.aw };
    const say = (r) => `${api.T("超调", "overshoot")} ${f(r.os, 1)}%, ${api.T("调节时间", "settling")} ${isFinite(r.ts) ? f(r.ts, 3) + " s" : api.T("没进入 ±2%", "never within ±2%")}, ${api.T("稳态误差", "steady error")} ${f(r.ess, 3)}°${r.sat ? api.T("（力矩饱和过）", " (torque saturated)") : ""}`;
    if (id === "run" && sc === "bench") { const r = sim_R41(g, PL_R41[0]); s.runs = [r]; s.last = r;
      if (meets_R41(r)) { api.done("pid"); s.msg = api.T("合格：", "Pass: ") + say(r); } else s.msg = say(r); }
    if (id === "esub" && sc === "bench") {
      if (!s.last || p.ki !== 0 || p.kp !== 200 || !s.runs) { s.msg = api.T("先把 K_i 设为 0、K_p 设为 200，跑一次阶跃。", "Set K_i = 0 and K_p = 200 and run a step first."); return; }
      const e = s.last.ess; if (Math.abs(p.essin - e) <= 0.03 * e) { api.done("p"); s.msg = api.T(`对了：实测稳态误差 ${f(e, 3)}°，e ≈ mgl cos θ / K_p。`, `Correct: measured steady error ${f(e, 3)}°, e ≈ mgl cos θ / K_p.`); }
      else s.msg = api.T(`实测 ${f(e, 3)}°。稳态时 K_p e = mgl cos θ。`, `Measured ${f(e, 3)}°. At steady state K_p e = mgl cos θ.`);
    }
    if (id === "both" && sc === "robot") { const r = PL_R41.map((P) => sim_R41(g, P)); s.runs = r;
      if (r.every(meets_R41)) { api.done("rob"); s.msg = api.T("两种负载都合格。", "Both loads pass."); }
      else s.msg = api.T(`轻：${say(r[0])}；重：${say(r[1])}`, `Light: ${say(r[0])}; heavy: ${say(r[1])}`); }
    if (id === "vsub" && sc === "life") { if (Math.abs(p.dvin - DV_R41) <= 0.02 * DV_R41) { api.done("life"); s.msg = api.T(`对了：Δv = m𝔤 sin α / K_p = ${f(DV_R41 / 3.6, 3)} m/s = ${f(DV_R41, 2)} km/h。`, `Correct: Δv = m𝔤 sin α / K_p = ${f(DV_R41 / 3.6, 3)} m/s = ${f(DV_R41, 2)} km/h.`); }
      else s.msg = api.T("不对：稳态时比例项要补上坡道分力 m𝔤 sin α，别忘了换成 km/h。", "Not right: at steady state the proportional term supplies the grade force m𝔤 sin α; convert to km/h."); }
  },
  results(api, s) { const p = api.p, r = (s.runs || [])[0], r2 = (s.runs || [])[1], o = { kp: String(p.kp), ki: String(p.ki), kd: String(p.kd), aw: p.aw ? "开 on" : "关 off", dv: DV_R41.toFixed(2) };
    if (r) { o.os = r.os.toFixed(1); o.ts = isFinite(r.ts) ? r.ts.toFixed(3) : "—"; o.ess = r.ess.toFixed(3); }
    if (r2) { o.os2 = r2.os.toFixed(1); o.ts2 = isFinite(r2.ts) ? r2.ts.toFixed(3) : "—"; o.ess2 = r2.ess.toFixed(3); }
    return o; },
  readouts(api, s) {
    const rows = [], f = api.fmt;
    if (api.scene !== "life") rows.push([["指标", "Criteria"], api.T("超调 ≤ 5%、调节 ≤ 0.3 s、稳态误差 ≤ 0.05°", "overshoot ≤ 5%, settling ≤ 0.3 s, error ≤ 0.05°")]);
    if (api.scene === "life") rows.push([["车重 / 增益 / 坡度", "Mass / gain / grade"], "1500 kg / 2000 N·s/m / 3%"]);
    if (s.msg) rows.push([["结果", "Result"], s.msg]);
    void f; return rows;
  },
  draw(api, s) {
    const { w, h } = api, css = api.css, mu = css("--muted"), sc = api.scene;
    if (sc === "life") {
      const ctx = api.ctx, x0 = w * 0.08, y0 = h * 0.8, x1 = w * 0.92, y1 = y0 - (x1 - x0) * 0.12;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.lineTo(x1, y0); ctx.closePath(); ctx.fillStyle = "#e8f5e9"; ctx.fill(); api.line(x0, y0, x1, y1, css("--ink"), 2);
      const cx = w * 0.5, cy = y0 - (cx - x0) * 0.12; ctx.save(); ctx.translate(cx, cy); ctx.rotate(-Math.atan(0.12)); api.rect(-50, -40, 100, 28, "#1e88e5", css("--ink"), 6); api.rect(-28, -58, 52, 20, "#90caf9", css("--ink"), 4); api.circle(-30, -10, 10, "#333"); api.circle(30, -10, 10, "#333"); ctx.restore();
      api.label(api.T("设定 100 km/h，上坡 3%", "set 100 km/h, 3% grade"), w * 0.08, h * 0.12, mu, 13); api.label(api.T("牵引力增量 = K_p × 速度差", "extra traction = K_p × speed error"), w * 0.08, h * 0.12 + 20, mu, 13);
      return;
    }
    const runs = s.runs || [], cols = ["#1e88e5", "#e53935"];
    const o = api.plot(w * 0.08, h * 0.06, w * 0.86, h * 0.5, runs.map((r, i) => ({ pts: r.hist.map((v) => [v[0], v[1]]), color: cols[i] })), { xmin: 0, xmax: 1.5, ymin: 0, ymax: 45, xlabel: "t / s", ylabel: "θ / °" });
    [STEP_R41 * 0.98, STEP_R41 * 1.02].forEach((v) => api.line(o.X(0), o.Y(v), o.X(1.5), o.Y(v), css("--line"), 1, [4, 4])); api.line(o.X(0), o.Y(STEP_R41), o.X(1.5), o.Y(STEP_R41), mu, 1);
    api.line(o.X(SPEC_R41.ts), o.Y(0), o.X(SPEC_R41.ts), o.Y(45), "#fb8c00", 1, [5, 4]); api.label("0.3 s", o.X(SPEC_R41.ts) + 4, o.Y(42), "#ef6c00", 11);
    const o2 = api.plot(w * 0.08, h * 0.66, w * 0.86, h * 0.26, runs.map((r, i) => ({ pts: r.hist.map((v) => [v[0], v[2]]), color: cols[i] })), { xmin: 0, xmax: 1.5, ymin: -45, ymax: 45, xlabel: "t / s", ylabel: "τ / N·m" });
    [LIM_R41, -LIM_R41].forEach((v) => api.line(o2.X(0), o2.Y(v), o2.X(1.5), o2.Y(v), css("--red"), 1, [4, 4]));
    if (sc === "robot" && runs.length) { api.label(api.T("蓝：轻负载　红：重负载", "blue: light   red: heavy"), o.X(0.9), o.Y(10), mu, 12); }
    if (!runs.length) api.label(api.T(sc === "robot" ? "按“两种负载各跑一次”" : "按“阶跃 30°”", sc === "robot" ? "press Run both loads" : "press Step 30°"), o.X(0.5), o.Y(20), mu, 13);
  },
});
