// R4-3 阻抗与导纳控制（综合性，第 207 轮新写；《机器人学》控制篇的实验还没写，本项全部新写）。
// 一维模型：末端在法向上的等效质量 m = 2 kg（力矩控制的关节折算到末端），墙在 x = 0，墙面刚度 k_w = 50 kN/m、阻尼 20 N·s/m（示例值）。
// 阻抗控制：F = K(x_d − x) + D(ẋ_d − ẋ)，机器人像一个虚拟弹簧—阻尼器；x_d 从 −10 mm 以接近速度 v 走到墙里 5 mm 后停住。
//   稳态时虚拟弹簧和墙串联：F = K k_w/(K + k_w) · 5 mm，要 20 N 需 K = 4000 k_w/(k_w − 4000) ≈ 4348 N/m（只按 K·5 mm 算会差 7.4%）。
//   碰墙瞬间的冲击峰值主要由接近速度决定（约 v√(m k_w)），D 大了反而更冲。积分步长 0.05 ms。
// 机器人：导纳控制拖动示教：力传感器读人手的力 F_h，控制器按 M ẍ + D ẋ = F_h 算出运动给位置环；10 N 推力要 0.10 m/s（D = 100 N·s/m），时间常数 M/D 0.1～0.2 s。
// 生活：接鸡蛋：手像一根弹簧，鸡蛋 60 g 从 0.5 m 落下，蛋壳受力不超过 25 N（示例值），手的刚度最大 K = (F/v)²/m。
const WALL_R43 = { m: 2, kw: 50000, cw: 20 }, XD_R43 = 0.005, FD_R43 = 20, PK_R43 = 25, EGG_R43 = { m: 0.06, h: 0.5, F: 25 };
const KOK_R43 = FD_R43 / XD_R43 * WALL_R43.kw / (WALL_R43.kw - FD_R43 / XD_R43);
function wall_R43(K, D, vap) {                // 返回 {hist: [t, x(mm), F], pk, fs}
  const dt = 0.00005, x0 = -0.01, T = (XD_R43 - x0) / vap + 0.3, hist = []; let x = x0, v = 0, pk = 0, Fe = 0;
  for (let i = 0; i <= T / dt; i++) {
    const t = i * dt, xd = Math.min(XD_R43, x0 + vap * t), vd = xd < XD_R43 ? vap : 0, Fr = K * (xd - x) + D * (vd - v);
    Fe = x > 0 ? Math.max(0, WALL_R43.kw * x + WALL_R43.cw * v) : 0; v += (Fr - Fe) / WALL_R43.m * dt; x += v * dt; pk = Math.max(pk, Fe);
    if (i % 100 === 0) hist.push([t, x * 1000, Fe]);
  }
  return { hist, pk, fs: Fe };
}
const VMAX_R43 = (() => { let lo = 0.005, hi = 0.2; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (wall_R43(KOK_R43, 100, m).pk > PK_R43) hi = m; else lo = m; } return lo; })();
function adm_R43(M, D) {                       // 人手推 10 N（0.1 s 内升上去）保持 1 s 再松手；返回 [t, F, v]
  const dt = 0.001, hist = []; let v = 0;
  for (let i = 0; i <= 1600; i++) { const t = i * dt, F = t < 0.1 ? 100 * t : t < 1.1 ? 10 : 0; v += (F - D * v) / M * dt; if (i % 10 === 0) hist.push([t, F, v]); }
  return hist;
}
const EGGV_R43 = Math.sqrt(2 * 9.81 * EGG_R43.h), EGGK_R43 = (EGG_R43.F / EGGV_R43) ** 2 / EGG_R43.m;

WQ.lab({
  title: ["R4-3 阻抗与导纳控制", "R4-3 Impedance and admittance control"],
  goal: ["让机器人像弹簧—阻尼器一样去顶墙：按墙面刚度定虚拟刚度，使压紧力正好 20 N；找出碰墙冲击不超标的最大接近速度；再用导纳控制做拖动示教，定虚拟质量和阻尼；最后算接鸡蛋时手要多“软”。",
         "Make the robot push a wall like a spring–damper: choose the virtual stiffness, allowing for the wall's stiffness, so the pressing force is exactly 20 N; find the fastest approach that keeps the impact within limits; then set virtual mass and damping for admittance-controlled hand-guiding; finally work out how 'soft' a hand must be to catch an egg."],
  scenes: [
    { id: "bench", name: ["阻抗控制顶墙", "Impedance against a wall"], hide: ["M", "Da", "kin"],
      problem: { title: ["实验台：位置控制一碰墙力就爆了，阻抗控制怎么定参数", "Test rig: position control blows up the force on contact; how should impedance control be tuned?"],
                 text: ["末端等效质量 2 kg，墙面刚度 50 kN/m。设定点从墙外 10 mm 以接近速度 v 走到墙里 5 mm 停住。机器人表现为 F = K(x_d − x) + D(ẋ_d − ẋ)。要稳态压紧力 20 N（差 5% 以内），碰墙冲击峰值不超过 25 N。", "End-point mass 2 kg, wall stiffness 50 kN/m. The set point travels from 10 mm outside the wall at approach speed v to 5 mm inside and stops. The robot behaves as F = K(x_d − x) + D(ẋ_d − ẋ). Steady pressing force 20 N (within 5%), impact peak no more than 25 N."] } },
    { id: "robot", robot: true, name: ["导纳控制拖动示教", "Admittance hand-guiding"], hide: ["K", "D", "vap", "kin"],
      problem: { title: ["机器人问题：用手拖着机器人走，要轻快又不飘", "Robot problem: guiding the robot by hand should feel light but not floaty"],
                 text: ["工业机器人只有位置环，在法兰上装力传感器做导纳控制：M ẍ + D ẋ = F_h。要求：人手推 10 N 时稳定在 0.10 m/s；时间常数 M/D 在 0.1～0.2 s（太小会抖，太大像推重车）。", "An industrial robot with only a position loop and a wrist force sensor runs admittance control: M ẍ + D ẋ = F_h. Requirements: a 10 N push gives a steady 0.10 m/s; time constant M/D between 0.1 and 0.2 s (too small jitters, too large feels like pushing a heavy cart)."] } },
    { id: "life", name: ["接鸡蛋", "Catching an egg"], hide: ["K", "D", "vap", "M", "Da"],
      problem: { title: ["生活中的例子：接鸡蛋为什么要顺势往下带", "Everyday example: why give with the egg when catching it?"],
                 text: ["60 g 的鸡蛋从 0.5 m 高落到手上。把手看成一根弹簧（刚度 K），蛋壳受力超过 25 N 就碎（示例值）。手的刚度最大能多大？那时手要往下带多远？", "A 60 g egg falls 0.5 m onto your hand. Treat the hand as a spring of stiffness K; the shell breaks above 25 N (sample value). How stiff can the hand be at most, and how far must it give?"] } },
  ],
  params: [
    { id: "K", name: ["虚拟刚度 K", "Virtual stiffness K"], min: 500, max: 20000, step: 10, value: 4000, unit: "N/m", digits: 0 },
    { id: "D", name: ["虚拟阻尼 D", "Virtual damping D"], min: 0, max: 800, step: 10, value: 100, unit: "N·s/m", digits: 0 },
    { id: "vap", name: ["接近速度 v", "Approach speed v"], min: 0.005, max: 0.2, step: 0.001, value: 0.1, unit: "m/s", digits: 3 },
    { id: "M", name: ["虚拟质量 M", "Virtual mass M"], min: 1, max: 60, step: 0.5, value: 5, unit: "kg", digits: 1 },
    { id: "Da", name: ["虚拟阻尼 D（导纳）", "Virtual damping D (admittance)"], min: 10, max: 400, step: 5, value: 50, unit: "N·s/m", digits: 0 },
    { id: "kin", name: ["你算出的手的最大刚度", "Your largest hand stiffness"], min: 0, max: 3000, step: 1, value: 0, unit: "N/m", digits: 0 },
  ],
  buttons: [{ id: "run", name: ["顶一次墙", "Push the wall"], primary: true }, { id: "vsub", name: ["这个速度最快", "This speed is the fastest"] }, { id: "push", name: ["用手推一下", "Push by hand"] }, { id: "ksub", name: ["提交刚度", "Submit stiffness"] }],
  tasks: [
    { id: "force", text: ["实验台：定 K，使稳态压紧力 20 N（差 5% 以内）。墙也是弹簧。", "Rig: choose K for a steady 20 N (within 5%). The wall is a spring too."],
      demo: { scene: "bench", set: { K: Math.round(KOK_R43 / 10) * 10, D: 100, vap: 0.05 }, press: ["run"], wait: 1 } },
    { id: "impact", text: ["实验台：用上一步的 K、D = 100 N·s/m，找冲击峰值不超过 25 N 的最快接近速度，按“这个速度最快”（不超过它，慢不超过 0.003 m/s；要先顶过）。", "Rig: with that K and D = 100 N·s/m, find the fastest approach keeping the impact within 25 N and press This speed is the fastest (not above it, at most 0.003 m/s slower; it must have been run)."],
      demo: { scene: "bench", set: { K: Math.round(KOK_R43 / 10) * 10, D: 100, vap: Math.floor(VMAX_R43 * 1000) / 1000 }, press: ["run", "vsub"], wait: 1 } },
    { id: "adm", robot: true, text: ["拖动示教：定 M 和 D，10 N 时稳态 0.10 m/s（差 5% 以内），时间常数 0.1～0.2 s，推一下验证。", "Hand-guiding: choose M and D for a steady 0.10 m/s at 10 N (within 5%) and a time constant of 0.1–0.2 s; push to check."],
      demo: { scene: "robot", set: { M: 15, Da: 100 }, press: ["push"], wait: 1 } },
    { id: "life", text: ["接鸡蛋：算手的最大刚度，提交（差 3% 以内）。", "Egg: compute the largest hand stiffness and submit (within 3%)."], demo: { scene: "life", set: { kin: Math.round(EGGK_R43) }, press: ["ksub"], wait: 1 } },
  ],
  think: ["阻抗控制和导纳控制各适合什么样的机器人（力矩控制的协作臂、只有位置环的工业臂）？顶墙时 D 加大，冲击为什么反而变大？接触刚的环境（金属件）和软的环境（人体）时，K 应该怎样选？",
          "Which robots suit impedance control and which admittance control (torque-controlled cobots, position-only industrial arms)? Why does a larger D make the impact worse against the wall? How should K be chosen for stiff environments (metal parts) versus soft ones (a person)?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p, sc = api.scene, f = api.fmt;
    if (id === "run" && sc === "bench") { const r = wall_R43(p.K, p.D, p.vap); s.wall = r; s.key = `${p.K}|${p.D}|${p.vap}`;
      const okF = Math.abs(r.fs - FD_R43) <= 0.05 * FD_R43; if (okF) api.done("force");
      s.msg = api.T(`稳态 ${f(r.fs, 2)} N，冲击峰值 ${f(r.pk, 1)} N。`, `Steady ${f(r.fs, 2)} N, impact peak ${f(r.pk, 1)} N.`) + (okF ? "" : api.T(" 稳态不是 20 N：虚拟弹簧和墙是串联的。", " Not 20 N: the virtual spring and the wall act in series.")); }
    if (id === "vsub" && sc === "bench") {
      if (!s.wall || s.key !== `${p.K}|${p.D}|${p.vap}`) { s.msg = api.T("先按这个速度顶一次墙。", "Push the wall at this speed first."); return; }
      if (Math.abs(s.wall.fs - FD_R43) > 0.05 * FD_R43 || p.D !== 100) { s.msg = api.T("先让稳态是 20 N，D 用 100。", "Get 20 N steady first, with D = 100."); return; }
      if (s.wall.pk <= PK_R43 && p.vap >= VMAX_R43 - 0.003) { api.done("impact"); s.msg = api.T(`对了：最快约 ${f(VMAX_R43, 3)} m/s，冲击 ≈ v√(m k_w) 加上压紧力的过冲。`, `Correct: about ${f(VMAX_R43, 3)} m/s at most; the impact ≈ v√(m k_w) plus the overshoot of the pressing force.`); }
      else s.msg = s.wall.pk > PK_R43 ? api.T("冲击超过 25 N。", "The impact exceeds 25 N.") : api.T("没超，但还能更快。", "Within limits, but it can go faster.");
    }
    if (id === "push" && sc === "robot") { s.adm = adm_R43(p.M, p.Da); const vs = 10 / p.Da, tau = p.M / p.Da;
      if (Math.abs(vs - 0.1) <= 0.005 && tau >= 0.1 && tau <= 0.2) { api.done("adm"); s.msg = api.T(`合格：稳态 ${f(vs, 3)} m/s，时间常数 ${f(tau, 3)} s。`, `Pass: steady ${f(vs, 3)} m/s, time constant ${f(tau, 3)} s.`); }
      else s.msg = api.T(`稳态 ${f(vs, 3)} m/s（v = F/D），时间常数 M/D = ${f(tau, 3)} s。`, `Steady ${f(vs, 3)} m/s (v = F/D), time constant M/D = ${f(tau, 3)} s.`); }
    if (id === "ksub" && sc === "life") { if (Math.abs(p.kin - EGGK_R43) <= 0.03 * EGGK_R43) { api.done("life"); s.msg = api.T(`对了：v = √(2𝔤h) = ${f(EGGV_R43, 2)} m/s，F_max = v√(mK) ⇒ K ≤ ${f(EGGK_R43, 0)} N/m，手要往下带 ${f(EGGV_R43 * Math.sqrt(EGG_R43.m / EGGK_R43) * 100, 1)} cm。`, `Correct: v = √(2𝔤h) = ${f(EGGV_R43, 2)} m/s, F_max = v√(mK) ⇒ K ≤ ${f(EGGK_R43, 0)} N/m; the hand must give ${f(EGGV_R43 * Math.sqrt(EGG_R43.m / EGGK_R43) * 100, 1)} cm.`); }
      else s.msg = api.T("不对：动能 ½mv² 全变成弹簧能 ½Kx²，最大力 Kx = v√(mK)。", "Not right: the kinetic energy ½mv² becomes spring energy ½Kx², and the peak force Kx = v√(mK)."); }
  },
  results(api, s) { const p = api.p, o = { K: String(p.K), D: String(p.D), vap: p.vap.toFixed(3), kok: KOK_R43.toFixed(0), vmax: VMAX_R43.toFixed(3), M: String(p.M), Da: String(p.Da), vs: (10 / p.Da).toFixed(3), tau: (p.M / p.Da).toFixed(3), egg: EGGK_R43.toFixed(0), give: (EGGV_R43 * Math.sqrt(EGG_R43.m / EGGK_R43) * 100).toFixed(1) };
    if (s.wall) { o.fs = s.wall.fs.toFixed(2); o.pk = s.wall.pk.toFixed(1); } return o; },
  readouts(api, s) {
    const rows = [];
    if (api.scene === "bench") rows.push([["要求", "Requirement"], api.T("稳态 20 N ± 5%，冲击 ≤ 25 N", "steady 20 N ± 5%, impact ≤ 25 N")]);
    if (api.scene === "robot") rows.push([["要求", "Requirement"], api.T("10 N → 0.10 m/s，M/D 0.1～0.2 s", "10 N → 0.10 m/s, M/D 0.1–0.2 s")]);
    if (s.msg) rows.push([["结果", "Result"], s.msg]);
    return rows;
  },
  draw(api, s) {
    const { w, h } = api, css = api.css, mu = css("--muted"), sc = api.scene, ink = css("--ink");
    if (sc === "bench") { const r = s.wall, tmax = r ? r.hist[r.hist.length - 1][0] : 0.5;
      const o = api.plot(w * 0.08, h * 0.06, w * 0.86, h * 0.48, r ? [{ pts: r.hist.map((v) => [v[0], v[2]]), color: "#e53935" }] : [], { xmin: 0, xmax: tmax, ymin: 0, ymax: Math.max(40, r ? Math.ceil(r.pk / 10) * 10 : 40), xlabel: "t / s", ylabel: api.T("接触力 / N", "contact force / N") });
      api.line(o.X(0), o.Y(PK_R43), o.X(tmax), o.Y(PK_R43), "#fb8c00", 1, [5, 4]); api.label("25 N", o.X(tmax) - 4, o.Y(PK_R43) - 4, "#ef6c00", 11, "right");
      api.line(o.X(0), o.Y(FD_R43), o.X(tmax), o.Y(FD_R43), css("--line"), 1, [3, 3]);
      api.plot(w * 0.08, h * 0.64, w * 0.86, h * 0.28, r ? [{ pts: r.hist.map((v) => [v[0], v[1]]), color: "#1e88e5" }] : [], { xmin: 0, xmax: tmax, ymin: -10, ymax: 6, xlabel: "t / s", ylabel: "x / mm" });
      if (!r) api.label(api.T("按“顶一次墙”", "press Push the wall"), o.X(tmax * 0.3), o.Y(30), mu, 13); }
    if (sc === "robot") { const r = s.adm;
      api.plot(w * 0.08, h * 0.06, w * 0.86, h * 0.36, r ? [{ pts: r.map((v) => [v[0], v[1]]), color: "#8e24aa" }] : [], { xmin: 0, xmax: 1.6, ymin: 0, ymax: 12, xlabel: "t / s", ylabel: api.T("人手的力 / N", "hand force / N") });
      const o = api.plot(w * 0.08, h * 0.54, w * 0.86, h * 0.38, r ? [{ pts: r.map((v) => [v[0], v[2]]), color: "#1e88e5" }] : [], { xmin: 0, xmax: 1.6, ymin: 0, ymax: Math.max(0.15, r ? Math.ceil(Math.max(...r.map((v) => v[2])) * 25) / 20 : 0.15), xlabel: "t / s", ylabel: api.T("末端速度 / (m/s)", "tool speed / (m/s)") });
      api.line(o.X(0), o.Y(0.1), o.X(1.6), o.Y(0.1), "#fb8c00", 1, [5, 4]); if (!r) api.label(api.T("按“用手推一下”", "press Push by hand"), o.X(0.4), o.Y(0.07), mu, 13); }
    if (sc === "life") { const cx = w * 0.45, y = h * 0.7; api.ctx.beginPath(); api.ctx.ellipse(cx, h * 0.2, 14, 19, 0, 0, Math.PI * 2); api.ctx.fillStyle = "#fff8e1"; api.ctx.fill(); api.ctx.strokeStyle = ink; api.ctx.stroke();
      api.arrow(cx + 40, h * 0.18, cx + 40, h * 0.5, mu, 1.5); api.label("h = 0.5 m", cx + 48, h * 0.34, mu, 12);
      api.rect(cx - 50, y, 100, 16, "#f5d6b8", ink, 8); for (let i = 0; i < 6; i++) api.line(cx - 30 + i * 12, y + 16, cx - 24 + i * 12, y + 46, mu, 1.5);
      api.label(api.T("手 = 弹簧 K", "hand = spring K"), cx + 60, y + 20, mu, 12); api.label(api.T("蛋壳 > 25 N 就碎", "shell breaks above 25 N"), w * 0.06, h * 0.1, mu, 12); }
  },
});
