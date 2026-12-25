// J8-3 特征值与主成分（第 207 轮新写）。
// 点云主成分：零件表面 200 个点，沿长轴 σ1 = 40 mm、短轴 σ2 = 8 mm（固定种子），长轴与 x 轴夹 33.0°（学生不知道）。
// 协方差矩阵 S = [[Sxx, Sxy], [Sxy, Syy]]，最大特征值对应的特征向量就是主方向：θ = ½·atan2(2Sxy, Sxx − Syy)。
// 三层楼的振动：每层质量 m = 2.0×10⁵ kg，层间刚度 k = 8.0×10⁷ N/m，K = k·[[2, −1, 0], [−1, 2, −1], [0, −1, 1]]，ω² 是 M⁻¹K 的特征值。
// 幂法求最大特征值，反幂法求最小特征值；瑞利商 λ = xᵀAx / xᵀx。
const TH_J83 = 33 * Math.PI / 180;
function gauss2_J83(k) { const r = (j) => { const x = Math.sin((k * 2 + j) * 12.9898 + 4.1) * 43758.5453; return x - Math.floor(x); }; const u = Math.max(1e-9, r(0)), v = r(1); return [Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v), Math.sqrt(-2 * Math.log(u)) * Math.sin(2 * Math.PI * v)]; }
const PTS_J83 = Array.from({ length: 200 }, (_, i) => { const [a, b] = gauss2_J83(i), x = 40 * a, y = 8 * b; return [x * Math.cos(TH_J83) - y * Math.sin(TH_J83) + 5, x * Math.sin(TH_J83) + y * Math.cos(TH_J83) - 3]; });
const A_J83 = [[2, -1, 0], [-1, 2, -1], [0, -1, 1]].map((r) => r.map((v) => v * 8.0e7 / 2.0e5));
const mv_J83 = (A, x) => A.map((r) => r.reduce((s, a, j) => s + a * x[j], 0));
const ray_J83 = (x) => { const Ax = mv_J83(A_J83, x); return x.reduce((s, v, i) => s + v * Ax[i], 0) / x.reduce((s, v) => s + v * v, 0); };
function solve3_J83(A, b) { const M = A.map((r, i) => [...r, b[i]]); for (let k = 0; k < 3; k++) for (let i = k + 1; i < 3; i++) { const f = M[i][k] / M[k][k]; for (let j = k; j < 4; j++) M[i][j] -= f * M[k][j]; } const x = [0, 0, 0]; for (let i = 2; i >= 0; i--) { let s = M[i][3]; for (let j = i + 1; j < 3; j++) s -= M[i][j] * x[j]; x[i] = s / M[i][i]; } return x; }
const it_J83 = { x: [1, 0, 0], lam: [], mode: null };
const cov_J83 = { done: false };

WQ.lab({
  title: ["J8-3 特征值与主成分", "J8-3 Eigenvalues and principal components"],
  goal: ["用协方差矩阵的特征向量找点云的主方向；用幂法、反幂法求楼房振动的最大、最小固有频率，看迭代怎样收敛。",
         "Find a point cloud's principal direction from the covariance matrix's eigenvectors; find a building's highest and lowest natural frequencies by power and inverse iteration and watch them converge."],
  scenes: [
    { id: "robot", robot: true, name: ["点云主方向（抓取方向）", "Point-cloud principal axis (grasp direction)"], hide: ["fin"],
      problem: { title: ["机器人问题：零件朝哪个方向放", "Robot problem: which way the part lies"],
                 text: ["3D 相机拍到传送带上一个细长零件的点云。机器人要沿零件的长轴方向抓，先用主成分分析算出长轴的方向角。", "A 3D camera captures the point cloud of a slender part on a conveyor. The robot must grasp along its long axis; principal component analysis gives the axis angle."] } },
    { id: "life", name: ["三层楼的振动", "Vibration of a three-storey building"], hide: ["thin"],
      problem: { title: ["生活中的例子：地震时楼房的固有频率", "Everyday example: a building's natural frequencies in an earthquake"],
                 text: ["地震波的频率和楼房的固有频率接近时会共振。把三层楼简化成三个质量、三根弹簧，固有频率由矩阵的特征值决定。", "Resonance occurs when an earthquake's frequency nears the building's natural frequencies. Model three storeys as three masses and springs; the eigenvalues of a matrix give the frequencies."] } },
  ],
  params: [
    { id: "thin", name: ["你算出的主方向角 θ", "Your principal angle θ"], min: -90, max: 90, step: 0.1, value: 0, unit: "°", digits: 1 },
    { id: "fin", name: ["你算出的最低固有频率 f1", "Your lowest frequency f1"], min: 0, max: 10, step: 0.001, value: 0, unit: "Hz", digits: 3 },
  ],
  buttons: [{ id: "cov", name: ["计算协方差矩阵", "Compute the covariance"], primary: true }, { id: "pow", name: ["幂法迭代一步", "Power iteration step"] }, { id: "inv", name: ["反幂法迭代一步", "Inverse iteration step"] },
            { id: "run", name: ["迭代到收敛", "Iterate to convergence"] }, { id: "submit", name: ["提交", "Submit"] }],
  tasks: [
    { id: "pca", robot: true, text: ["点云：算协方差矩阵，由 θ = ½·atan2(2Sxy, Sxx − Syy) 求主方向角，提交（相差 1° 以内）。", "Point cloud: compute the covariance, get θ = ½·atan2(2Sxy, Sxx − Syy) and submit (within 1°)."],
      demo: { scene: "robot", set: { thin: 33 }, press: ["cov", "submit"], wait: 1 } },
    { id: "pow", text: ["楼房：用幂法一步一步迭代，看瑞利商怎样收敛到最大特征值，直到相邻两步相差小于 10⁻⁶（相对）。", "Building: step the power method and watch the Rayleigh quotient converge to the largest eigenvalue until successive values differ by less than 10⁻⁶ (relative)."],
      demo: { scene: "life", press: ["pow", "run"], wait: 1 } },
    { id: "f1", text: ["楼房：用反幂法求最小特征值 ω1²，算 f1 = ω1/(2π) 并提交（相差 1% 以内）。", "Building: use inverse iteration for the smallest eigenvalue ω1², compute f1 = ω1/(2π) and submit (within 1%)."],
      demo: { scene: "life", set: { fin: 1.417 }, press: ["inv", "run", "submit"], wait: 1 } },
  ],
  think: ["幂法收敛快慢由什么决定？反幂法为什么求的是最小特征值？主成分的两个特征值之比说明零件有多“细长”？", "What sets the power method's convergence rate? Why does inverse iteration find the smallest eigenvalue? What does the ratio of the two principal eigenvalues say about the part's slenderness?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const sc = api.scene;
    if (id === "cov") { if (sc !== "robot") return; cov_J83.done = true; s.msg = api.T("协方差矩阵见读数。", "Covariance shown in the readings."); }
    const step = (mode) => {
      if (it_J83.mode !== mode) { it_J83.x = [1, 0.5, 0.25]; it_J83.lam = []; it_J83.mode = mode; }
      const y = mode === "pow" ? mv_J83(A_J83, it_J83.x) : solve3_J83(A_J83, it_J83.x), n = Math.hypot(...y);
      it_J83.x = y.map((v) => v / n); it_J83.lam.push(ray_J83(it_J83.x));
    };
    if (sc === "life" && (id === "pow" || id === "inv")) step(id);
    if (sc === "life" && id === "run" && it_J83.mode) for (let k = 0; k < 200; k++) { step(it_J83.mode); const L = it_J83.lam; if (L.length > 2 && Math.abs(L[L.length - 1] / L[L.length - 2] - 1) < 1e-9) break; }
    const L = it_J83.lam;
    if (sc === "life" && it_J83.mode === "pow" && L.length > 2 && Math.abs(L[L.length - 1] / L[L.length - 2] - 1) < 1e-6) api.done("pow");
    if (id === "submit") {
      if (sc === "robot") {
        if (!cov_J83.done) { s.msg = api.T("先算协方差矩阵。", "Compute the covariance first."); return; }
        const th = pcaAngle_J83();
        if (Math.abs(api.p.thin - th) <= 1) { api.done("pca"); s.msg = api.T(`对了（${th.toFixed(1)}°）。`, `Correct (${th.toFixed(1)}°).`); } else s.msg = api.T("不对：θ = ½·atan2(2Sxy, Sxx − Syy)，换成度。", "Not quite: θ = ½·atan2(2Sxy, Sxx − Syy), in degrees.");
      } else {
        if (it_J83.mode !== "inv" || L.length < 3) { s.msg = api.T("先用反幂法迭代。", "Run inverse iteration first."); return; }
        const f1 = Math.sqrt(api.la.eigSym(A_J83).values[0]) / (2 * Math.PI);
        if (Math.abs(api.p.fin / f1 - 1) <= 0.01) { api.done("f1"); s.msg = api.T("对了。", "Correct."); } else s.msg = api.T("不对：f1 = √λ_min / (2π)。", "Not quite: f1 = √λ_min / (2π).");
      }
    }
  },
  results(api) {
    if (api.scene === "robot") { const S = covm_J83(); return { Sxx: S[0].toFixed(1), Syy: S[1].toFixed(1), Sxy: S[2].toFixed(1) }; }
    const o = {}; it_J83.lam.slice(0, 8).forEach((v, i) => { o[`l${i + 1}`] = v.toFixed(3); }); return o;
  },
  readouts(api, s) {
    const rows = [];
    if (api.scene === "robot") {
      if (cov_J83.done) { const S = covm_J83(); rows.push([["Sxx / Syy / Sxy", "Sxx / Syy / Sxy"], `${S[0].toFixed(1)} / ${S[1].toFixed(1)} / ${S[2].toFixed(1)} mm²`]); }
      rows.push([["点数", "Points"], "200"]);
    } else {
      const L = it_J83.lam;
      rows.push([["迭代方法", "Method"], it_J83.mode ? api.T(it_J83.mode === "pow" ? "幂法" : "反幂法", it_J83.mode === "pow" ? "power" : "inverse") : "—"]);
      if (L.length) rows.push([["迭代次数 / 瑞利商 λ", "Iterations / Rayleigh quotient λ"], `${L.length} / ${L[L.length - 1].toFixed(6)} s⁻²`], [["当前向量 x", "Current vector x"], it_J83.x.map((v) => v.toFixed(4)).join(", ")]);
    }
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api) {
    const { w, h } = api, css = api.css;
    if (api.scene === "robot") {
      const cx = w * 0.4, cy = h * 0.5, k = Math.min(w, h) / 260;
      api.rect(cx - 125 * k, cy - 100 * k, 250 * k, 200 * k, "#eceff1", css("--line"), 6);
      PTS_J83.forEach(([x, y]) => api.circle(cx + x * k, cy - y * k, 2.2, css("--accent")));
      const t = api.p.thin * Math.PI / 180; api.line(cx - Math.cos(t) * 110 * k, cy + Math.sin(t) * 110 * k, cx + Math.cos(t) * 110 * k, cy - Math.sin(t) * 110 * k, css("--red"), 2);
      api.label(api.T(`红线：你的方向 ${api.p.thin.toFixed(1)}°`, `red: your axis ${api.p.thin.toFixed(1)}°`), w * 0.04, h * 0.08, css("--red"), 12);
      return;
    }
    const x = it_J83.x, bx = w * 0.18, by = h * 0.85, fh = h * 0.2;
    api.line(bx - 60, by, bx + 60, by, css("--ink"), 3);
    for (let i = 0; i < 3; i++) { const dx = x[i] * 50, y0 = by - (i + 1) * fh; api.rect(bx - 50 + dx, y0 - 8, 100, 16, "#90a4ae", css("--ink"), 3); api.line(bx - 45 + (i ? x[i - 1] * 50 : 0), y0 + fh - 8, bx - 45 + dx, y0 + 8, css("--ink"), 2); api.line(bx + 45 + (i ? x[i - 1] * 50 : 0), y0 + fh - 8, bx + 45 + dx, y0 + 8, css("--ink"), 2); }
    api.label(api.T("振型（当前迭代向量）", "mode shape (current vector)"), bx, h * 0.08, css("--muted"), 12, "center");
    const L = it_J83.lam; if (L.length) { const pts = L.map((v, i) => [i + 1, v]); const lo = Math.min(...L), hi = Math.max(...L); api.plot(w * 0.45, h * 0.1, w * 0.5, h * 0.7, [{ pts }], { xmin: 1, xmax: Math.max(5, L.length), ymin: lo - (hi - lo + 1) * 0.1, ymax: hi + (hi - lo + 1) * 0.1, xlabel: api.T("迭代次数", "iteration"), ylabel: "λ / s⁻²" }); }
  },
});
function covm_J83() { const n = PTS_J83.length, mx = PTS_J83.reduce((s, p) => s + p[0], 0) / n, my = PTS_J83.reduce((s, p) => s + p[1], 0) / n; let a = 0, b = 0, c = 0; PTS_J83.forEach(([x, y]) => { a += (x - mx) ** 2; b += (y - my) ** 2; c += (x - mx) * (y - my); }); return [a / (n - 1), b / (n - 1), c / (n - 1)]; }
function pcaAngle_J83() { const [a, b, c] = covm_J83(); return 0.5 * Math.atan2(2 * c, a - b) * 180 / Math.PI; }
