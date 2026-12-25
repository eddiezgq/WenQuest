// M6-2 切削力测定与经验公式（第 207 轮新写）。对标车床 + 三向测力仪：车削 45 钢，测主切削力 Fc、背向力 Fp、进给力 Ff。
// 经验公式 F = C_F·ap^x·f^y·v^n。仿真用的“真实”规律（示例值，与教材常用值同量级）：
//   Fc = 2795·ap^1.0·f^0.75·v^−0.15，Fp = 1940·ap^0.9·f^0.6·v^−0.3，Ff = 2880·ap^1.0·f^0.5·v^−0.4（N；ap mm，f mm/r，v m/min）。
//   测量有 ±2% 噪声（固定种子）。单因素实验：固定另两个量，在双对数坐标里拟合直线，斜率就是指数。
const CF_M62 = { c: [2795, 1.0, 0.75, -0.15], p: [1940, 0.9, 0.6, -0.3], f: [2880, 1.0, 0.5, -0.4] };
const law_M62 = (k, ap, f, v) => { const [C, x, y, n] = CF_M62[k]; return C * ap ** x * f ** y * v ** n; };
function nz_M62(ap, f, v, k) { const x = Math.sin(ap * 12.9898 + f * 78.233 + v * 3.17 + k * 1.7) * 43758.5453; return 1 + 0.02 * (2 * (x - Math.floor(x)) - 1); }
const meas_M62 = (ap, f, v) => ({ Fc: law_M62("c", ap, f, v) * nz_M62(ap, f, v, 0), Fp: law_M62("p", ap, f, v) * nz_M62(ap, f, v, 1), Ff: law_M62("f", ap, f, v) * nz_M62(ap, f, v, 2) });
const APR_M62 = (() => { let lo = 0.1, hi = 6; for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (law_M62("p", m, 0.2, 120) < 400) lo = m; else hi = m; } return lo; })();
const APL_M62 = 300 / (2795 * 0.1 ** 0.75 * 60 ** -0.15);      // 小车床：Fc·v/60 ≤ 300 W，v = 60 m/min → Fc ≤ 300 N
const rec_M62 = [];
function fit_M62(pts) { const n = pts.length, mx = pts.reduce((s, q) => s + q[0], 0) / n, my = pts.reduce((s, q) => s + q[1], 0) / n;
  const sxx = pts.reduce((s, q) => s + (q[0] - mx) ** 2, 0); return sxx > 0 ? pts.reduce((s, q) => s + (q[0] - mx) * (q[1] - my), 0) / sxx : null; }

WQ.lab({
  title: ["M6-2 切削力测定与经验公式", "M6-2 Measuring cutting forces and fitting the empirical formula"],
  goal: ["用三向测力仪测车削力，做单因素实验，在双对数坐标里求背吃刀量、进给量的指数，建立经验公式；用公式定机器人细长轴和小车床的切削用量。",
         "Measure turning forces with a three-component dynamometer, run one-factor experiments, find the exponents of depth of cut and feed on log–log axes, build the empirical formula and use it to set cutting data."],
  scenes: [
    { id: "bench", name: ["车床 + 三向测力仪", "Lathe with three-component dynamometer"], hide: ["xin", "yin"],
      problem: { title: ["实验台：车 45 钢，测三个分力", "Test rig: turn 45 steel and measure three forces"],
                 text: ["测力仪装在刀架下面，同时测主切削力 Fc、背向力 Fp、进给力 Ff。改背吃刀量 ap、进给量 f、切削速度 v，看力怎样变。", "The dynamometer under the tool post reads Fc, Fp and Ff together. Change depth ap, feed f and speed v and watch the forces."] } },
    { id: "robot", robot: true, name: ["机器人关节细长轴", "Slender robot-joint shaft"], hide: ["f", "v", "xin", "yin"], params: { f: { value: 0.2 }, v: { value: 120 }, ap: { value: 1 } },
      problem: { title: ["机器人问题：背向力太大，细长轴车成腰鼓形", "Robot problem: too much passive force barrels a slender shaft"],
                 text: ["精车机器人关节细长轴，f = 0.2 mm/r、v = 120 m/min。为了让变形不超差，背向力 Fp 不能超过 400 N。背吃刀量最大取多少？", "Finishing a slender robot-joint shaft at f = 0.2 mm/r and v = 120 m/min, the passive force Fp must stay below 400 N to keep the deflection in tolerance. What is the largest depth of cut?"] } },
    { id: "life", name: ["家用小车床", "Hobby mini lathe"], hide: ["f", "v", "xin", "yin"], params: { f: { value: 0.1 }, v: { value: 60 }, ap: { value: 0.5 } },
      problem: { title: ["生活中的例子：小车床一吃深就闷车", "Everyday example: a mini lathe stalls on a deep cut"],
                 text: ["家用小车床电机 0.4 kW，传到主轴约 0.3 kW。车 45 钢，f = 0.1 mm/r、v = 60 m/min，背吃刀量最大能吃多深？", "A hobby lathe's 0.4 kW motor gives about 0.3 kW at the spindle. Turning 45 steel at f = 0.1 mm/r and v = 60 m/min, how deep can it cut?"] } },
  ],
  params: [
    { id: "ap", name: ["背吃刀量 ap", "Depth of cut ap"], min: 0.2, max: 5, step: 0.05, value: 2, unit: "mm", digits: 2 },
    { id: "f", name: ["进给量 f", "Feed f"], min: 0.08, max: 0.6, step: 0.01, value: 0.3, unit: "mm/r", digits: 2 },
    { id: "v", name: ["切削速度 v", "Cutting speed v"], min: 40, max: 240, step: 5, value: 100, unit: "m/min", digits: 0 },
    { id: "xin", name: ["你拟合的 ap 指数 x", "Your ap exponent x"], min: 0, max: 2, step: 0.01, value: 0, unit: "", digits: 2 },
    { id: "yin", name: ["你拟合的 f 指数 y", "Your f exponent y"], min: 0, max: 2, step: 0.01, value: 0, unit: "", digits: 2 },
  ],
  buttons: [{ id: "rec", name: ["记录这一刀", "Record this cut"], primary: true }, { id: "sub", name: ["提交", "Submit"] }],
  tasks: [
    { id: "x", text: ["实验台：f = 0.3、v = 100 不变，ap 至少取 4 个值各记录一次，在 lg Fc–lg ap 图上拟合直线，提交斜率 x（相差 0.05 以内）。", "Rig: keep f = 0.3 and v = 100, record at least four values of ap, fit lg Fc against lg ap and submit the slope x (within 0.05)."],
      demo: { scene: "bench", set: {}, press: [], steps: [1, 2, 3, 4].map((a) => ({ set: { f: 0.3, v: 100, ap: a }, press: ["rec"] })).concat([{ set: { xin: 1.0 }, press: ["sub"] }]), wait: 1 } },
    { id: "y", text: ["实验台：ap = 2、v = 100 不变，f 至少取 4 个值，拟合 lg Fc–lg f，提交斜率 y（相差 0.05 以内）。", "Rig: keep ap = 2 and v = 100, record at least four feeds, fit lg Fc against lg f and submit y (within 0.05)."],
      demo: { scene: "bench", set: {}, press: [], steps: [0.1, 0.2, 0.3, 0.5].map((f) => ({ set: { ap: 2, v: 100, f }, press: ["rec"] })).concat([{ set: { yin: 0.75 }, press: ["sub"] }]), wait: 1 } },
    { id: "rob", robot: true, text: ["细长轴：用 Fp 的经验公式求 Fp = 400 N 时的 ap，调好提交（不超过它，且小不超过 3%）。", "Slender shaft: from the Fp formula find ap for Fp = 400 N, set it and submit (not above it, at most 3% below)."],
      demo: { scene: "robot", set: { ap: Math.floor(APR_M62 / 0.05) * 0.05 }, press: ["sub"], wait: 1 } },
    { id: "life", text: ["小车床：切削功率 Pc = Fc·v/60 不超过 0.3 kW，求最大 ap，调好提交（不超过它，且小不超过 5%）。", "Mini lathe: with Pc = Fc·v/60 ≤ 0.3 kW find the largest ap, set it and submit (not above it, at most 5% below)."],
      demo: { scene: "life", set: { ap: Math.floor(APL_M62 / 0.05) * 0.05 }, press: ["sub"], wait: 1 } },
  ],
  think: ["为什么 ap 的指数接近 1，而 f 的指数小于 1？切削速度提高时力为什么略降？三个分力里哪个决定功率，哪个决定工件变形？", "Why is the ap exponent near 1 but the feed exponent below 1? Why does force fall slightly with speed? Which force sets the power, and which bends the work?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p, sc = api.scene;
    if (id === "rec") { const m = meas_M62(p.ap, p.f, p.v); rec_M62.push({ sc, ap: p.ap, f: p.f, v: p.v, ...m }); s.msg = api.T(`Fc = ${m.Fc.toFixed(0)} N`, `Fc = ${m.Fc.toFixed(0)} N`); }
    if (id === "sub") {
      if (sc === "bench") {
        const ptsA = rec_M62.filter((q) => q.sc === "bench" && Math.abs(q.f - 0.3) < 1e-9 && q.v === 100), apN = new Set(ptsA.map((q) => q.ap)).size;
        const ptsF = rec_M62.filter((q) => q.sc === "bench" && Math.abs(q.ap - 2) < 1e-9 && q.v === 100), fN = new Set(ptsF.map((q) => q.f)).size;
        const xs = apN >= 4 ? fit_M62(ptsA.map((q) => [Math.log10(q.ap), Math.log10(q.Fc)])) : null, ys = fN >= 4 ? fit_M62(ptsF.map((q) => [Math.log10(q.f), Math.log10(q.Fc)])) : null;
        if (xs != null && p.xin > 0 && Math.abs(p.xin - xs) <= 0.05) api.done("x");
        if (ys != null && p.yin > 0 && Math.abs(p.yin - ys) <= 0.05) api.done("y");
        s.msg = api.T(`ap 组 ${apN} 点${xs != null ? `，你的 x ${Math.abs(p.xin - xs) <= 0.05 ? "对" : "不对"}` : "（不够 4 点）"}；f 组 ${fN} 点${ys != null ? `，你的 y ${Math.abs(p.yin - ys) <= 0.05 ? "对" : "不对"}` : "（不够 4 点）"}`,
          `ap set ${apN} pts${xs != null ? `, x ${Math.abs(p.xin - xs) <= 0.05 ? "right" : "wrong"}` : " (need 4)"}; f set ${fN} pts${ys != null ? `, y ${Math.abs(p.yin - ys) <= 0.05 ? "right" : "wrong"}` : " (need 4)"}`);
      }
      if (sc === "robot") { if (p.ap <= APR_M62 && p.ap >= APR_M62 * 0.97) { api.done("rob"); s.msg = api.T(`对了：ap 最大约 ${APR_M62.toFixed(2)} mm。`, `Correct: about ${APR_M62.toFixed(2)} mm.`); } else s.msg = p.ap > APR_M62 ? api.T("背向力超了。", "Fp too high.") : api.T("还能再深。", "It can go deeper."); }
      if (sc === "life") { if (p.ap <= APL_M62 && p.ap >= APL_M62 * 0.95) { api.done("life"); s.msg = api.T(`对了：ap 最大约 ${APL_M62.toFixed(2)} mm。`, `Correct: about ${APL_M62.toFixed(2)} mm.`); } else s.msg = p.ap > APL_M62 ? api.T("功率不够，会闷车。", "Not enough power; it stalls.") : api.T("还能再深。", "It can go deeper."); }
    }
  },
  results(api) { const o = {}; rec_M62.filter((q) => q.sc === api.scene).slice(-10).forEach((q, i) => { o[`a${i + 1}`] = q.ap.toFixed(2); o[`f${i + 1}`] = q.f.toFixed(2); o[`v${i + 1}`] = String(q.v); o[`c${i + 1}`] = q.Fc.toFixed(0); o[`p${i + 1}`] = q.Fp.toFixed(0); o[`r${i + 1}`] = q.Ff.toFixed(0); }); return o; },
  readouts(api, s) {
    const p = api.p, m = meas_M62(p.ap, p.f, p.v), f = api.fmt;
    const rows = [[["Fc / Fp / Ff", "Fc / Fp / Ff"], `${f(m.Fc, 0)} / ${f(m.Fp, 0)} / ${f(m.Ff, 0)} N`], [["切削功率 Pc", "Cutting power Pc"], `${f(m.Fc * p.v / 60000, 2)} kW`]];
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api) {
    const { w, h } = api, css = api.css, p = api.p, sc = api.scene, m = meas_M62(p.ap, p.f, p.v);
    const cx = w * 0.22, cy = h * 0.45;
    api.rect(cx - 150, cy - 60, 150, 120, "#eceff1", css("--ink"), 4); api.label(api.T("工件", "work"), cx - 140, cy - 44, css("--muted"), 11);
    api.rect(cx, cy - 10, 26, 110, "#b0bec5", css("--ink"), 2);
    const k = 90 / 4000;
    api.arrow(cx + 13, cy, cx + 13, cy + Math.min(140, m.Fc * k), css("--red"), 3); api.label("Fc", cx + 18, cy + Math.min(140, m.Fc * k), css("--red"), 12);
    api.arrow(cx + 13, cy, cx + 13 + Math.min(120, m.Fp * k), cy, "#ef6c00", 3); api.label("Fp", cx + 18 + Math.min(120, m.Fp * k), cy - 4, "#ef6c00", 12);
    api.arrow(cx + 13, cy, cx + 13, cy - Math.min(100, m.Ff * k), css("--accent"), 3); api.label("Ff", cx + 18, cy - Math.min(100, m.Ff * k), css("--accent"), 12);
    const A = rec_M62.filter((q) => q.sc === sc && Math.abs(q.f - 0.3) < 1e-9 && q.v === 100).map((q) => [Math.log10(q.ap), Math.log10(q.Fc)]);
    const F = rec_M62.filter((q) => q.sc === sc && Math.abs(q.ap - 2) < 1e-9 && q.v === 100).map((q) => [Math.log10(q.f), Math.log10(q.Fc)]);
    const o = api.plot(w * 0.52, h * 0.08, w * 0.44, h * 0.74, [{ pts: [] }], { xmin: -1.2, xmax: 0.8, ymin: 2, ymax: 4, xlabel: "lg ap、lg f", ylabel: "lg Fc" });
    A.forEach((q) => api.circle(o.X(q[0]), o.Y(q[1]), 4, css("--red"))); F.forEach((q) => api.circle(o.X(q[0]), o.Y(q[1]), 4, css("--accent")));
    api.label(api.T("红：改 ap（f 0.3、v 100）", "red: varying ap (f 0.3, v 100)"), w * 0.52, h * 0.91, css("--red"), 11); api.label(api.T("蓝：改 f（ap 2、v 100）", "blue: varying f (ap 2, v 100)"), w * 0.52, h * 0.96, css("--accent"), 11);
  },
});
