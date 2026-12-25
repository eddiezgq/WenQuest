// J8-7 数学建模综合（设计性，第 207 轮新写）：建模 → 拟合 → 用没参与拟合的数据检验 → 预测。
// 机器人：AGV 电池恒流放电曲线（仿真测量数据，示例值）。真实规律按 Shepherd 型 V = 12.5 − 0.012t + 0.40·ln(1 − t/105)，
//   加 0.01 V 噪声（固定种子），每 3 min 一个点到 84 min；t ≤ 60 min 的 21 点拟合，63–84 min 的 8 点检验。截止电压 10.5 V 的真实时刻 93.36 min。
//   候选模型：线性 a + bt（预测 114.9 min）、二次 a + bt + ct²（103.0 min）、物理型 a + bt + c·ln(1 − t/Q)（Q 由学生扫，Q ≈ 110 时检验误差最小，预测 93.7 min）。
// 生活：细菌培养的浊度（仿真数据，示例值），按逻辑斯蒂 K = 1.20、r = 0.35/h、t0 = 14 h 生成，加 3% 噪声，0–22 h 共 12 点（还没到平台）；
//   比较指数模型（只拟合前 12 h）与逻辑斯蒂模型 ln[y/(K − y)] = a + bt（加权 y(K − y)，K 由学生扫；按这组数据误差最小的 K ≈ 1.24，比生成用的 1.20 高约 3%）。
function g_J87(k) { const r = (j) => { const x = Math.sin((k * 2 + j) * 78.233 + 1.7) * 43758.5453; return x - Math.floor(x); }; const u = Math.max(1e-9, r(0)); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r(1)); }
const BT_J87 = Array.from({ length: 29 }, (_, i) => 3 * i);
const BV_J87 = BT_J87.map((t, i) => Math.round((12.5 - 0.012 * t + 0.40 * Math.log(1 - t / 105) + 0.01 * g_J87(200 + i)) * 1000) / 1000);
const CUT_J87 = 93.36;
const CT_J87 = Array.from({ length: 12 }, (_, i) => 2 * i);
const CY_J87 = CT_J87.map((t, i) => Math.round(1.2 / (1 + Math.exp(-0.35 * (t - 14))) * (1 + 0.03 * g_J87(300 + i)) * 1000) / 1000);
function lsq_J87(rows, ys, ws) {                  // ws：可选的权（乘在残差上）                      // 法方程 + 高斯消元，列数 ≤ 3
  const n = rows[0].length, A = Array.from({ length: n }, () => Array(n + 1).fill(0));
  rows.forEach((r, k) => { const w2 = ws ? ws[k] * ws[k] : 1; for (let i = 0; i < n; i++) { for (let j = 0; j < n; j++) A[i][j] += w2 * r[i] * r[j]; A[i][n] += w2 * r[i] * ys[k]; } });
  for (let i = 0; i < n; i++) { let m = i; for (let k = i + 1; k < n; k++) if (Math.abs(A[k][i]) > Math.abs(A[m][i])) m = k; [A[i], A[m]] = [A[m], A[i]];
    for (let k = 0; k < n; k++) if (k !== i) { const f = A[k][i] / A[i][i]; for (let j = i; j <= n; j++) A[k][j] -= f * A[i][j]; } }
  return A.map((r, i) => r[n] / r[i]);
}
function basis_J87(model, Q) { return model === 1 ? (t) => [1, t] : model === 2 ? (t) => [1, t, t * t] : (t) => [1, t, t < Q ? Math.log(1 - t / Q) : -50]; }
function batFit_J87(model, Q) {
  const B = basis_J87(model, Q), tr = BT_J87.map((t, i) => i).filter((i) => BT_J87[i] <= 60), te = BT_J87.map((t, i) => i).filter((i) => BT_J87[i] > 60);
  const c = lsq_J87(tr.map((i) => B(BT_J87[i])), tr.map((i) => BV_J87[i])), f = (t) => B(t).reduce((s, v, k) => s + v * c[k], 0);
  const rm = (idx) => Math.sqrt(idx.reduce((s, i) => s + (BV_J87[i] - f(BT_J87[i])) ** 2, 0) / idx.length);
  let tc = null; for (let t = 0; t < 200; t += 0.01) if (f(t) <= 10.5) { tc = t; break; }
  return { f, train: rm(tr), test: rm(te), tc };
}
function cellFit_J87(model, K) {
  if (model === 1) { const idx = CT_J87.map((t, i) => i).filter((i) => CT_J87[i] <= 12); const c = lsq_J87(idx.map((i) => [1, CT_J87[i]]), idx.map((i) => Math.log(CY_J87[i]))); const f = (t) => Math.exp(c[0] + c[1] * t); return { f, rmse: Math.sqrt(CY_J87.reduce((s, y, i) => s + (y - f(CT_J87[i])) ** 2, 0) / CY_J87.length) }; }
  const idx = CY_J87.map((y, i) => i).filter((i) => CY_J87[i] < K); const c = lsq_J87(idx.map((i) => [1, CT_J87[i]]), idx.map((i) => Math.log(CY_J87[i] / (K - CY_J87[i]))), idx.map((i) => CY_J87[i] * (K - CY_J87[i])));
  const f = (t) => K / (1 + Math.exp(-(c[0] + c[1] * t))); return { f, rmse: Math.sqrt(CY_J87.reduce((s, y, i) => s + (y - f(CT_J87[i])) ** 2, 0) / CY_J87.length), r: c[1] };
}
const KBEST_J87 = (() => { let b = null; for (let K = 1.165; K <= 2; K += 0.001) { const r = cellFit_J87(2, K).rmse; if (!b || r < b.r) b = { K, r }; } return b.K; })();
const runs_J87 = [];

WQ.lab({
  title: ["J8-7 数学建模综合（设计）", "J8-7 Mathematical modelling project (design)"],
  goal: ["自己选模型：拟合一部分数据，用没参与拟合的数据检验，选检验误差最小的模型去预测。体会“拟合得好 ≠ 预测得准”。",
         "Choose your own model: fit part of the data, test on data not used in fitting, and predict with the model of smallest test error. Learn that a good fit is not a good forecast."],
  scenes: [
    { id: "robot", robot: true, name: ["AGV 电池还能跑多久", "How long the AGV battery lasts"], hide: ["K"],
      problem: { title: ["机器人问题：电压掉到 10.5 V 以前回去充电", "Robot problem: return to charge before 10.5 V"],
                 text: ["AGV 电池恒流放电，前 60 分钟的电压已经测到（仿真数据，示例值），60–84 分钟的数据留作检验。建立电压—时间模型，预测电压降到 10.5 V（截止）的时刻，调度系统要据此安排回充。", "An AGV battery discharges at constant current. Voltages for the first 60 min are measured (simulated example data); 60–84 min is held out for testing. Model voltage against time and predict when it reaches the 10.5 V cutoff, so dispatch can schedule charging."] } },
    { id: "life", name: ["细菌培养的生长曲线", "Bacterial growth curve"], hide: ["Q", "tin"],
      problem: { title: ["生活中的例子：为什么不会一直指数增长", "Everyday example: why growth is not exponential forever"],
                 text: ["培养液的浊度每 2 小时测一次，已测到第 22 小时（仿真数据，示例值）。前期像指数增长，后来慢下来。比较指数模型和逻辑斯蒂模型，估计环境容量 K，预测第 36 小时的浊度。", "Culture turbidity is measured every 2 h up to 22 h (simulated example data). Early growth looks exponential, then slows. Compare exponential and logistic models, estimate the carrying capacity K and forecast turbidity at 36 h."] } },
  ],
  params: [
    { id: "model", name: ["模型：1 线性(指数) / 2 二次(逻辑斯蒂) / 3 物理型", "Model: 1 linear (exp.) / 2 quadratic (logistic) / 3 physical"], min: 1, max: 3, step: 1, value: 1, unit: "", digits: 0 },
    { id: "Q", name: ["物理型的容量时间 Q", "Physical model capacity time Q"], min: 85, max: 160, step: 1, value: 130, unit: "min", digits: 0 },
    { id: "K", name: ["逻辑斯蒂的容量 K", "Logistic capacity K"], min: 1.165, max: 2, step: 0.005, value: 1.6, unit: "", digits: 3 },
    { id: "tin", name: ["你预测的截止时刻", "Your predicted cutoff time"], min: 60, max: 150, step: 0.1, value: 60, unit: "min", digits: 1 },
  ],
  buttons: [{ id: "fit", name: ["拟合并检验", "Fit and test"], primary: true }, { id: "all3", name: ["三种模型各拟合一次（物理型用当前 Q）", "Fit all three (physical at current Q)"] }, { id: "submit", name: ["提交预测", "Submit forecast"] }],
  tasks: [
    { id: "compare", robot: true, text: ["电池：三种模型都拟合一次（物理型多试几个 Q），比较拟合误差和检验误差，记录。", "Battery: fit all three models (several Q for the physical one); compare training and test errors and record."],
      demo: { scene: "robot", set: { Q: 110 }, press: ["all3"], wait: 1 } },
    { id: "predict", robot: true, text: ["电池：用检验误差最小的模型预测截止时刻，提交（与真实值相差 3% 以内，且所选模型检验误差不超过 0.01 V）。", "Battery: predict the cutoff with the model of smallest test error and submit (within 3% of the true time, with that model's test error ≤ 0.01 V)."],
      demo: { scene: "robot", set: { model: 3, Q: 110, tin: 93.7 }, press: ["fit", "submit"], wait: 1 } },
    { id: "logistic", text: ["细菌：先拟合指数模型看外推，再用逻辑斯蒂模型扫 K，找到误差最小的 K（相差 3% 以内）后拟合记录。", "Bacteria: fit the exponential model and look at its extrapolation, then scan K for the logistic model and fit at the K of least error (within 3%)."],
      demo: { scene: "life", set: { model: 2, K: Math.round(KBEST_J87 * 200) / 200 }, press: ["fit"], wait: 1 } },
  ],
  think: ["二次模型拟合误差也很小，为什么外推不准？物理型模型的 ln(1 − t/Q) 项对应电池的什么现象？用检验集选模型，检验集还能再用来报告精度吗？", "The quadratic fits well too; why does it extrapolate badly? What battery behaviour does the ln(1 − t/Q) term represent? If the test set chose the model, can it still be used to report accuracy?"],

  reset(api, s) { s.msg = s.msg || ""; s.fit = null; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p;
    if (id === "all3" && api.scene === "robot") {
      [1, 2, 3].forEach((m) => { const r = batFit_J87(m, p.Q); runs_J87.push({ sc: "robot", model: m, Q: m === 3 ? p.Q : null, train: r.train, test: r.test, tc: r.tc }); if (m === p.model) s.fit = { model: m, Q: p.Q, ...r }; });
      api.done("compare"); s.msg = api.T("三种模型的结果见数据表。", "Results for the three models are in the table."); return;
    }
    if (id === "fit") {
      if (api.scene === "robot") {
        const r = batFit_J87(p.model, p.Q); s.fit = { model: p.model, Q: p.Q, ...r };
        runs_J87.push({ sc: "robot", model: p.model, Q: p.model === 3 ? p.Q : null, train: r.train, test: r.test, tc: r.tc });
        if (new Set(runs_J87.filter((q) => q.sc === "robot").map((q) => q.model)).size === 3) api.done("compare");
        s.msg = api.T(`拟合误差 ${r.train.toFixed(4)} V，检验误差 ${r.test.toFixed(4)} V`, `train ${r.train.toFixed(4)} V, test ${r.test.toFixed(4)} V`);
      } else {
        const m = p.model === 1 ? 1 : 2, r = cellFit_J87(m, p.K); s.fit = { model: m, K: p.K, ...r };
        runs_J87.push({ sc: "life", model: m, K: m === 2 ? p.K : null, rmse: r.rmse, f36: r.f(36) });
        if (m === 2 && Math.abs(p.K / KBEST_J87 - 1) <= 0.03) { api.done("logistic"); s.msg = api.T(`对了：K ≈ ${KBEST_J87.toFixed(3)}，误差 ${r.rmse.toFixed(4)}。`, `Correct: K ≈ ${KBEST_J87.toFixed(3)}, error ${r.rmse.toFixed(4)}.`); }
        else s.msg = api.T(`误差 ${r.rmse.toFixed(4)}`, `error ${r.rmse.toFixed(4)}`);
      }
    }
    if (id === "submit" && api.scene === "robot") {
      if (!s.fit) { s.msg = api.T("先拟合并检验。", "Fit and test first."); return; }
      if (s.fit.test > 0.01) { s.msg = api.T("所选模型检验误差太大，换一个模型。", "This model's test error is too large; choose another."); return; }
      if (Math.abs(p.tin / CUT_J87 - 1) <= 0.03) { api.done("predict"); s.msg = api.T(`对了：真实截止时刻 ${CUT_J87} min。`, `Correct: the true cutoff is ${CUT_J87} min.`); }
      else s.msg = api.T("预测值和所选模型的曲线对不上。", "The forecast does not match your model's curve.");
    }
  },
  results(api) {
    const o = {}; runs_J87.filter((q) => q.sc === api.scene).slice(-6).forEach((q, i) => {
      o[`m${i + 1}`] = api.scene === "robot" ? ["", "线性", "二次", `物理 Q=${q.Q}`][q.model] : (q.model === 1 ? "指数" : `逻辑斯蒂 K=${q.K.toFixed(3)}`);
      if (api.scene === "robot") { o[`e${i + 1}`] = q.train.toFixed(4); o[`v${i + 1}`] = q.test.toFixed(4); o[`c${i + 1}`] = q.tc == null ? "—" : q.tc.toFixed(1); } else { o[`e${i + 1}`] = q.rmse.toFixed(4); o[`p${i + 1}`] = q.f36.toFixed(3); }
    }); return o;
  },
  readouts(api, s) {
    const rows = [], f = api.fmt;
    if (api.scene === "robot") { rows.push([["数据", "Data"], api.T("每 3 min 一点；● 拟合用，○ 检验用", "every 3 min; ● fitting, ○ testing")]); if (s.fit) rows.push([["拟合 / 检验误差", "Train / test error"], `${f(s.fit.train, 4)} / ${f(s.fit.test, 4)} V`], [["模型预测的截止时刻", "Model's cutoff time"], s.fit.tc == null ? "—" : `${f(s.fit.tc, 1)} min`]); }
    else { rows.push([["浊度数据", "Turbidity"], CY_J87.map((v) => v.toFixed(3)).join(" ")]); if (s.fit) rows.push([["均方根误差", "RMS error"], f(s.fit.rmse, 4)], [["模型预测第 36 h 浊度", "Model forecast at 36 h"], f(s.fit.f(36), 3)]); }
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api, s) {
    const { w, h } = api, css = api.css;
    if (api.scene === "robot") {
      const series = s && s.fit ? [{ pts: Array.from({ length: 151 }, (_, k) => [k * 0.8, s.fit.f(k * 0.8)]).filter((q) => q[1] > 10) }] : [{ pts: [] }];
      const o = api.plot(w * 0.08, h * 0.08, w * 0.86, h * 0.76, series, { xmin: 0, xmax: 120, ymin: 10, ymax: 12.8, xlabel: "t / min", ylabel: "V / V" });
      BT_J87.forEach((t, i) => api.circle(o.X(t), o.Y(BV_J87[i]), 3.5, t <= 60 ? css("--accent") : null, css("--accent")));
      api.line(o.X(0), o.Y(10.5), o.X(120), o.Y(10.5), css("--red"), 1); api.label(api.T("截止 10.5 V", "cutoff 10.5 V"), o.X(2), o.Y(10.5) - 4, css("--red"), 11);
      api.line(o.X(60), o.Y(10), o.X(60), o.Y(12.8), css("--muted"), 1);
    } else {
      const series = s && s.fit ? [{ pts: Array.from({ length: 121 }, (_, k) => [k * 0.3, Math.min(2.5, s.fit.f(k * 0.3))]) }] : [{ pts: [] }];
      const o = api.plot(w * 0.08, h * 0.08, w * 0.86, h * 0.76, series, { xmin: 0, xmax: 36, ymin: 0, ymax: 2.5, xlabel: "t / h", ylabel: api.T("浊度", "OD") });
      CT_J87.forEach((t, i) => api.circle(o.X(t), o.Y(CY_J87[i]), 3.5, css("--accent")));
    }
  },
});
