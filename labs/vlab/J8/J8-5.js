// J8-5 第一部分 优化（第 207 轮新写；第二部分“最小二乘的梯度与梯度下降”取自线性代数 21.7）。
// 连杆轻量化：铝合金方管悬臂 L = 0.60 m，末端载荷 F = 150 N，外宽 b、壁厚 t。E = 70 GPa，ρ = 2700 kg/m³。
//   I = [b⁴ − (b − 2t)⁴]/12，挠度 δ = FL³/(3EI) ≤ 0.50 mm，应力 σ = FL(b/2)/I ≤ 100 MPa，局部屈曲 b/t ≤ 30；质量 m = ρL[b² − (b − 2t)²]，最小化 m。
// 生产计划（线性规划）：关节模组 A 每台利润 600 元，B 400 元；机加工 2A + B ≤ 100 h，装配 A + B ≤ 80 h，测试 A + 3B ≤ 180 h；最优 A = 24、B = 52、利润 35 200 元。
// 易拉罐：容积 330 mL，圆柱，求表面积最小的半径：r = (V/2π)^{1/3}，h = 2r。
const LK_J85 = { L: 0.6, F: 150, E: 70e9, rho: 2700, dmax: 0.5e-3, smax: 100e6 };
function link_J85(b, t) {                  // mm → 指标
  const B = b / 1000, T = t / 1000, I = (B ** 4 - Math.max(0, B - 2 * T) ** 4) / 12;
  return { m: LK_J85.rho * LK_J85.L * (B * B - Math.max(0, B - 2 * T) ** 2), d: LK_J85.F * LK_J85.L ** 3 / (3 * LK_J85.E * I), s: LK_J85.F * LK_J85.L * B / 2 / I, bt: b / t };
}
const ok_J85 = (r) => r.d <= LK_J85.dmax && r.s <= LK_J85.smax && r.bt <= 30;
const OPT_J85 = (() => { let best = null; for (let b = 20; b <= 80; b += 0.5) for (let t = 1; t <= 6; t += 0.05) { const r = link_J85(b, t); if (ok_J85(r) && (!best || r.m < best.m)) best = { b, t, m: r.m }; } return best; })();
const profit_J85 = (a, b) => 600 * a + 400 * b;
const feas_J85 = (a, b) => 2 * a + b <= 100 && a + b <= 80 && a + 3 * b <= 180;
const RCAN_J85 = Math.cbrt(330e3 / (2 * Math.PI));
const tried_J85 = [];

WQ.lab({
  title: ["J8-5 第一部分 优化", "J8-5 Part 1 Optimization"],
  goal: ["在约束下找最优设计：连杆轻量化（非线性约束）、生产计划（线性规划，图解法）、易拉罐用料最省（无约束极值）。",
         "Find optimal designs under constraints: a lightweight link (nonlinear constraints), a production plan (linear programming, graphical method) and a least-material can (unconstrained optimum)."],
  scenes: [
    { id: "link", robot: true, name: ["机械臂连杆轻量化", "Lightweight arm link"], hide: ["qa", "qb", "rin"],
      problem: { title: ["机器人问题：小臂越轻越好，但不能软", "Robot problem: the forearm should be light but stiff"],
                 text: ["协作机器人小臂用铝合金方管，长 0.6 m，末端负载 150 N。末端挠度不超过 0.5 mm、应力不超过 100 MPa、壁不能太薄（b/t ≤ 30）。选外宽和壁厚，让质量最小。",
                        "A cobot forearm is an aluminium square tube 0.6 m long with 150 N at the tip. Tip deflection ≤ 0.5 mm, stress ≤ 100 MPa, walls not too thin (b/t ≤ 30). Choose width and wall for minimum mass."] } },
    { id: "plan", robot: true, name: ["关节模组生产计划", "Joint-module production plan"], hide: ["b", "t", "rin"],
      problem: { title: ["机器人问题：两种关节模组各生产多少", "Robot problem: how many of each joint module"],
                 text: ["工厂生产两种机器人关节模组，A 每台赚 600 元、B 400 元，受机加工、装配、测试工时限制。这个月各做多少台利润最大？", "A factory makes two joint modules, A earning 600 and B 400 each, limited by machining, assembly and test hours. How many of each maximise this month's profit?"] } },
    { id: "can", name: ["易拉罐用料最省", "Least-material can"], hide: ["b", "t", "qa", "qb"],
      problem: { title: ["生活中的例子：易拉罐为什么是这个形状", "Everyday example: why a drink can has its shape"],
                 text: ["330 mL 的圆柱罐，半径多大时铁皮最省？真实的易拉罐为什么比最优形状更细高？", "For a 330 mL cylinder, what radius uses the least metal? Why are real cans slimmer than the optimum?"] } },
  ],
  params: [
    { id: "b", name: ["外宽 b", "Outer width b"], min: 20, max: 80, step: 0.5, value: 50, unit: "mm", digits: 1 },
    { id: "t", name: ["壁厚 t", "Wall t"], min: 1, max: 6, step: 0.05, value: 3, unit: "mm", digits: 2 },
    { id: "qa", name: ["A 的产量", "Units of A"], min: 0, max: 60, step: 1, value: 10, unit: "", digits: 0 },
    { id: "qb", name: ["B 的产量", "Units of B"], min: 0, max: 80, step: 1, value: 10, unit: "", digits: 0 },
    { id: "rin", name: ["你算出的最优半径 r", "Your optimal radius r"], min: 20, max: 60, step: 0.01, value: 30, unit: "mm", digits: 2 },
  ],
  buttons: [{ id: "rec", name: ["记录这个方案", "Record this design"], primary: true }, { id: "submit", name: ["提交半径", "Submit radius"] }],
  tasks: [
    { id: "link", robot: true, text: ["连杆：调 b、t，在满足三项约束的方案里找质量最小的，记录（与真正最优相差 2% 以内）。哪个约束起作用？", "Link: adjust b and t to find the lightest design satisfying all three constraints and record it (within 2% of the true optimum). Which constraint is active?"],
      demo: { scene: "link", set: { b: OPT_J85.b, t: OPT_J85.t }, press: ["rec"], wait: 1 } },
    { id: "plan", robot: true, text: ["生产计划：画出可行域，在顶点上比较利润，找出最优产量，调好记录。", "Plan: draw the feasible region, compare profits at the vertices, set the optimal quantities and record."],
      demo: { scene: "plan", set: { qa: 24, qb: 52 }, press: ["rec"], wait: 1 } },
    { id: "can", text: ["易拉罐：写出表面积 S(r)，令 dS/dr = 0 求最优半径，提交（相差 1% 以内）。", "Can: write the area S(r), set dS/dr = 0 for the optimal radius and submit (within 1%)."],
      demo: { scene: "can", set: { rin: 37.45 }, press: ["submit"], wait: 1 } },
  ],
  think: ["连杆的最优解为什么落在约束边界上？线性规划的最优解为什么总在顶点？利润系数变了，最优顶点什么时候会换？", "Why does the link optimum lie on a constraint boundary? Why is a linear programme's optimum always at a vertex? When would a change in profits move the optimum to another vertex?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p, sc = api.scene;
    if (id === "rec") {
      if (sc === "link") {
        const r = link_J85(p.b, p.t); tried_J85.push({ sc, b: p.b, t: p.t, m: r.m, ok: ok_J85(r) });
        if (!ok_J85(r)) { s.msg = api.T("这个方案不满足约束。", "This design violates a constraint."); return; }
        if (r.m <= OPT_J85.m * 1.02) { api.done("link"); s.msg = api.T(`对了：${(r.m * 1000).toFixed(0)} g，接近最优。`, `Correct: ${(r.m * 1000).toFixed(0)} g, near the optimum.`); }
        else s.msg = api.T(`可行，${(r.m * 1000).toFixed(0)} g，还能更轻。`, `Feasible, ${(r.m * 1000).toFixed(0)} g; it can be lighter.`);
      } else if (sc === "plan") {
        tried_J85.push({ sc, a: p.qa, b: p.qb, pr: profit_J85(p.qa, p.qb), ok: feas_J85(p.qa, p.qb) });
        if (!feas_J85(p.qa, p.qb)) { s.msg = api.T("超出工时限制。", "Exceeds the available hours."); return; }
        if (profit_J85(p.qa, p.qb) >= 35200) { api.done("plan"); s.msg = api.T("对了：35 200 元。", "Correct: 35,200."); } else s.msg = api.T(`可行，利润 ${profit_J85(p.qa, p.qb)} 元，还能更多。`, `Feasible, profit ${profit_J85(p.qa, p.qb)}; it can be more.`);
      }
    }
    if (id === "submit" && sc === "can") { if (Math.abs(p.rin / RCAN_J85 - 1) <= 0.01) { api.done("can"); s.msg = api.T(`对了：r = ${RCAN_J85.toFixed(2)} mm，h = 2r。`, `Correct: r = ${RCAN_J85.toFixed(2)} mm, h = 2r.`); } else s.msg = api.T("不对：S = 2πr² + 2V/r。", "Not quite: S = 2πr² + 2V/r."); }
  },
  results(api) { const o = {}; tried_J85.filter((q) => q.sc === api.scene).slice(-6).forEach((q, i) => { if (q.sc === "link") { o[`b${i + 1}`] = q.b.toFixed(1); o[`t${i + 1}`] = q.t.toFixed(2); o[`m${i + 1}`] = (q.m * 1000).toFixed(0); } else { o[`a${i + 1}`] = String(q.a); o[`q${i + 1}`] = String(q.b); o[`p${i + 1}`] = String(q.pr); } o[`ok${i + 1}`] = q.ok ? "✓" : "✗"; }); return o; },
  readouts(api, s) {
    const p = api.p, f = api.fmt, rows = [];
    if (api.scene === "link") { const r = link_J85(p.b, p.t); rows.push([["质量", "Mass"], `${f(r.m * 1000, 0)} g`], [["挠度 / 限值", "Deflection / limit"], `${f(r.d * 1000, 3)} / 0.500 mm`], [["应力 / 限值", "Stress / limit"], `${f(r.s / 1e6, 1)} / 100 MPa`], [["b/t / 限值", "b/t / limit"], `${f(r.bt, 1)} / 30`], [["约束", "Constraints"], ok_J85(r) ? api.T("都满足", "all met") : api.T("有不满足的", "violated")]); }
    else if (api.scene === "plan") rows.push([["利润", "Profit"], `${profit_J85(p.qa, p.qb)} 元`], [["机加工 / 装配 / 测试", "Machining / assembly / test"], `${2 * p.qa + p.qb}/100、${p.qa + p.qb}/80、${p.qa + 3 * p.qb}/180 h`], [["可行吗", "Feasible?"], feas_J85(p.qa, p.qb) ? api.T("可行", "yes") : api.T("超出工时", "no")]);
    else { const r = p.rin / 1000, V = 330e-6, h = V / (Math.PI * r * r); rows.push([["高 h", "Height h"], `${f(h * 1000, 1)} mm`], [["表面积 S", "Area S"], `${f((2 * Math.PI * r * r + 2 * V / r) * 1e4, 1)} cm²`]); }
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api) {
    const { w, h } = api, css = api.css, p = api.p, sc = api.scene;
    if (sc === "link") {
      const x0 = w * 0.1, y0 = h * 0.1, W = w * 0.55, H = h * 0.75, X = (b) => x0 + (b - 20) / 60 * W, Y = (t) => y0 + H - (t - 1) / 5 * H;
      for (let b = 20; b <= 80; b += 1.5) for (let t = 1; t <= 6; t += 0.125) { const r = link_J85(b, t), ok = ok_J85(r); api.rect(X(b), Y(t + 0.125), W / 40 + 1, H / 40 + 1, ok ? `rgba(46,125,50,${0.15 + 0.5 * (1 - (r.m - OPT_J85.m) / 3)})` : "rgba(198,40,40,0.08)", null, 0); }
      api.rect(x0, y0, W, H, null, css("--line"), 0);
      api.circle(X(p.b), Y(p.t), 6, ok_J85(link_J85(p.b, p.t)) ? "#2e7d32" : css("--red"), css("--ink"));
      api.label("b / mm", x0 + W, y0 + H + 32, css("--muted"), 11, "right"); api.label("t / mm", x0 + 4, y0 - 4, css("--muted"), 11);
      [20, 40, 60, 80].forEach((b) => api.label(String(b), X(b), y0 + H + 16, css("--muted"), 10, "center")); [1, 3, 5].forEach((t) => api.label(String(t), x0 - 4, Y(t) + 4, css("--muted"), 10, "right"));
      api.label(api.T("绿：可行，越深越轻", "green: feasible, darker = lighter"), w * 0.69, h * 0.12, css("--muted"), 12); api.label(api.T("红：不可行", "red: infeasible"), w * 0.69, h * 0.12 + 18, css("--muted"), 12);
      const B = p.b, T = p.t, cx = w * 0.82, cy = h * 0.55, k = 1.6; api.rect(cx - B * k / 2, cy - B * k / 2, B * k, B * k, "#b0bec5", css("--ink"), 0); api.rect(cx - (B - 2 * T) * k / 2, cy - (B - 2 * T) * k / 2, (B - 2 * T) * k, (B - 2 * T) * k, css("--panel"), css("--ink"), 0);
    } else if (sc === "plan") {
      const x0 = w * 0.1, y0 = h * 0.08, W = w * 0.6, H = h * 0.78, X = (a) => x0 + a / 60 * W, Y = (b) => y0 + H - b / 80 * H;
      for (let a = 0; a <= 60; a += 1) for (let b = 0; b <= 80; b += 1) if (feas_J85(a, b)) api.rect(X(a), Y(b + 1), W / 60 + 1, H / 80 + 1, "rgba(21,101,192,0.12)", null, 0);
      [[[10, 80], [50, 0], "2A + B ≤ 100"], [[0, 80], [60, 20], "A + B ≤ 80"], [[0, 60], [60, 40], "A + 3B ≤ 180"]].forEach(([a, b, n], i) => { api.line(X(a[0]), Y(a[1]), X(b[0]), Y(b[1]), [css("--red"), "#2e7d32", "#ef6c00"][i], 2); api.label(n, X(b[0]) - 4, Y(b[1]) - 6, [css("--red"), "#2e7d32", "#ef6c00"][i], 11, "right"); });
      const P = profit_J85(p.qa, p.qb), cx = api.ctx; cx.save(); cx.beginPath(); cx.rect(x0, y0, W, H); cx.clip(); api.line(X(0), Y(P / 400), X(Math.min(60, P / 600)), Y(Math.max(0, (P - 600 * Math.min(60, P / 600)) / 400)), css("--muted"), 1); cx.restore();
      api.circle(X(p.qa), Y(p.qb), 6, feas_J85(p.qa, p.qb) ? css("--accent") : css("--red"), css("--ink"));
      api.label("A", x0 + W, y0 + H + 16, css("--muted"), 11, "right"); api.label("B", x0 + 4, y0 - 2, css("--muted"), 11);
      api.label(api.T("灰线：等利润线", "grey: iso-profit line"), w * 0.73, h * 0.12, css("--muted"), 12);
    } else {
      const pts = []; for (let r = 20; r <= 60; r += 0.5) { const R = r / 1000; pts.push([r, (2 * Math.PI * R * R + 2 * 330e-6 / R) * 1e4]); }
      const o = api.plot(w * 0.1, h * 0.1, w * 0.5, h * 0.7, [{ pts }], { xmin: 20, xmax: 60, ymin: 250, ymax: 450, xlabel: "r / mm", ylabel: "S / cm²" });
      const R = p.rin / 1000; api.circle(o.X(p.rin), o.Y((2 * Math.PI * R * R + 2 * 330e-6 / R) * 1e4), 5, css("--red"));
      const hh = 330e-6 / (Math.PI * R * R) * 1000, cx = w * 0.8, k = 1.8; api.rect(cx - p.rin * k, h * 0.85 - hh * k, 2 * p.rin * k, hh * k, "#cfd8dc", css("--ink"), 4);
    }
  },
});
