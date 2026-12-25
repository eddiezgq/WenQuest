// J8-2 线性方程组：条件数、直接法与迭代法（第 207 轮新写）。
// 机器人 TCP 标定：法兰转 n = 8 个姿态（转角在 ±s/2 内等分），测工具尖端位置 p_i = c + R(φ_i)t + 噪声（σ = 0.05 mm，固定种子），
// 未知量 t = (tx, ty)、c = (cx, cy)，方程 R(φ_i)t + c = p_i，正规方程 (AᵀA)x = Aᵀb 用高斯消去法解。转角范围小时 AᵀA 病态，误差放大。
// 真值 t = (120, 35) mm、c = (650, 150) mm。
// 杆的稳态热传导：−u″ = f（f = 1），两端 u = 0，n 个内点，差分方程 2u_i − u_{i−1} − u_{i+1} = h²；雅可比、高斯-赛德尔、SOR 迭代到相邻两步最大差 < 1e-8。
const T_J82 = [120, 35], C_J82 = [650, 150], SIG_J82 = 0.05;
function rnd_J82(k) { const x = Math.sin(k * 91.17 + 3.3) * 43758.5453; return (x - Math.floor(x)) - 0.5; }
function gauss_J82(A, b) {                   // 列主元高斯消去
  const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let k = 0; k < n; k++) {
    let p = k; for (let i = k + 1; i < n; i++) if (Math.abs(M[i][k]) > Math.abs(M[p][k])) p = i;
    [M[k], M[p]] = [M[p], M[k]];
    for (let i = k + 1; i < n; i++) { const f = M[i][k] / M[k][k]; for (let j = k; j <= n; j++) M[i][j] -= f * M[k][j]; }
  }
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) { let s = M[i][n]; for (let j = i + 1; j < n; j++) s -= M[i][j] * x[j]; x[i] = s / M[i][i]; }
  return x;
}
function tcp_J82(api, spread) {
  const n = 8, rows = [], rhs = [];
  for (let i = 0; i < n; i++) {
    const ph = (-spread / 2 + spread * i / (n - 1)) * Math.PI / 180, c = Math.cos(ph), s = Math.sin(ph);
    const p = [C_J82[0] + c * T_J82[0] - s * T_J82[1] + SIG_J82 * 3.46 * rnd_J82(2 * i), C_J82[1] + s * T_J82[0] + c * T_J82[1] + SIG_J82 * 3.46 * rnd_J82(2 * i + 1)];
    rows.push([c, -s, 1, 0], [s, c, 0, 1]); rhs.push(p[0], p[1]);
  }
  const AtA = [0, 1, 2, 3].map((i) => [0, 1, 2, 3].map((j) => rows.reduce((a, r) => a + r[i] * r[j], 0)));
  const Atb = [0, 1, 2, 3].map((i) => rows.reduce((a, r, k) => a + r[i] * rhs[k], 0));
  const x = gauss_J82(AtA, Atb), ev = api.la.eigSym(AtA).values;
  return { x, cond: ev[3] / ev[0], err: Math.hypot(x[0] - T_J82[0], x[1] - T_J82[1]) };
}
function iterate_J82(n, method, w) {          // 返回迭代次数（上限 20000）
  const h = 1 / (n + 1), u = new Array(n + 2).fill(0);
  for (let it = 1; it <= 20000; it++) {
    let d = 0;
    if (method === 0) { const old = u.slice(); for (let i = 1; i <= n; i++) { const v = (old[i - 1] + old[i + 1] + h * h) / 2; d = Math.max(d, Math.abs(v - u[i])); u[i] = v; } }
    else for (let i = 1; i <= n; i++) { const gs = (u[i - 1] + u[i + 1] + h * h) / 2, v = method === 1 ? gs : u[i] + w * (gs - u[i]); d = Math.max(d, Math.abs(v - u[i])); u[i] = v; }
    if (d < 1e-8) return it;
  }
  return 20000;
}
const wopt_J82 = (n) => 2 / (1 + Math.sin(Math.PI / (n + 1)));
const runs_J82 = {};

WQ.lab({
  title: ["J8-2 线性方程组：条件数、直接法与迭代法", "J8-2 Linear systems: conditioning, direct and iterative methods"],
  goal: ["用高斯消去法解标定的正规方程，看条件数怎样放大测量误差；用雅可比、高斯-赛德尔、SOR 迭代解热传导差分方程，比较收敛快慢，找最佳松弛因子。",
         "Solve calibration normal equations by Gaussian elimination and see how the condition number amplifies measurement error; solve a heat-conduction difference equation by Jacobi, Gauss–Seidel and SOR, compare convergence and find the best relaxation factor."],
  scenes: [
    { id: "robot", robot: true, name: ["TCP 标定的病态方程", "Ill-conditioned TCP calibration"], hide: ["n", "method", "w"],
      problem: { title: ["机器人问题：标定时法兰该转多大角度", "Robot problem: how far to turn the flange when calibrating"],
                 text: ["标定工具中心点（TCP）时让工具尖端对准一个顶针，法兰转几个姿态，解线性方程组求 TCP。姿态转得太小，方程病态，0.05 mm 的测量误差会被放大成几毫米的 TCP 误差。",
                        "To calibrate the tool centre point, the tool tip touches a fixed pin in several flange orientations and a linear system gives the TCP. Too little rotation makes the system ill-conditioned, turning 0.05 mm of measurement error into millimetres of TCP error."] } },
    { id: "life", name: ["杆的热传导（迭代法）", "Heat in a rod (iterative methods)"], hide: ["spread"],
      problem: { title: ["生活中的例子：暖气片里的温度分布", "Everyday example: temperature along a radiator fin"],
                 text: ["把杆分成 n 段，每个点的温度满足一个线性方程，合起来是一个大方程组。点多了，直接消去太费，常用迭代法。", "Divide a rod into n segments; each point's temperature satisfies a linear equation, making a large system. With many points elimination is costly, so iterative methods are used."] } },
  ],
  params: [
    { id: "spread", name: ["姿态转角范围 s", "Rotation range s"], min: 2, max: 120, step: 1, value: 5, unit: "°", digits: 0 },
    { id: "n", name: ["内点数 n", "Interior points n"], min: 10, max: 60, step: 5, value: 20, unit: "", digits: 0 },
    { id: "method", name: ["迭代法：0 雅可比 / 1 高斯-赛德尔 / 2 SOR", "Method: 0 Jacobi / 1 Gauss–Seidel / 2 SOR"], min: 0, max: 2, step: 1, value: 0, unit: "", digits: 0 },
    { id: "w", name: ["松弛因子 ω（SOR）", "Relaxation ω (SOR)"], min: 1, max: 1.99, step: 0.01, value: 1.5, unit: "", digits: 2 },
  ],
  buttons: [{ id: "solve", name: ["求解并记录", "Solve and record"], primary: true }, { id: "sweep", name: ["扫一遍（s 或 ω）", "Sweep (s or ω)"] }, { id: "both", name: ["雅可比、高斯-赛德尔各解一次", "Jacobi and Gauss–Seidel once each"] }],
  tasks: [
    { id: "spread", robot: true, text: ["TCP 标定：转角范围从小到大试，看条件数和 TCP 误差，找到误差 < 0.2 mm 的转角范围并记录（用最小的那个）。", "TCP: try increasing rotation ranges, watch the condition number and TCP error, and record the smallest range giving error < 0.2 mm."],
      demo: { scene: "robot", set: { spread: 25 }, press: ["sweep", "solve"], wait: 1 } },
    { id: "gs", text: ["热传导 n = 20：雅可比和高斯-赛德尔各解一次，比较迭代次数。", "Heat, n = 20: solve once by Jacobi and once by Gauss–Seidel and compare iteration counts."],
      demo: { scene: "life", set: { n: 20 }, press: ["both"], wait: 1 } },
    { id: "sor", text: ["热传导 n = 20：用 SOR，扫一遍 ω，找出迭代次数最少的 ω，调到那里求解（与理论最佳值相差 0.03 以内）。", "Heat, n = 20: with SOR, sweep ω, find the ω with fewest iterations, set it and solve (within 0.03 of the theoretical optimum)."],
      demo: { scene: "life", set: { n: 20, method: 2, w: 1.74 }, press: ["sweep", "solve"], wait: 1 } },
  ],
  think: ["条件数大意味着什么？为什么用正规方程会把条件数平方？迭代法什么时候比直接法省？SOR 的最佳 ω 随 n 怎样变？", "What does a large condition number mean? Why do normal equations square it? When do iterative methods beat direct ones? How does the best ω change with n?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p, sc = api.scene, R = (runs_J82[sc] = runs_J82[sc] || []);
    if (sc === "robot") {
      if (id === "sweep") [2, 5, 10, 20, 30, 40, 60, 90, 120].forEach((sp) => { const r = tcp_J82(api, sp); R.push({ s: sp, cond: r.cond, err: r.err }); });
      if (id === "solve") {
        const r = tcp_J82(api, p.spread); R.push({ s: p.spread, cond: r.cond, err: r.err });
        let smin = 999; for (let sp = 2; sp <= 120; sp++) if (tcp_J82(api, sp).err < 0.2) { smin = sp; break; }
        if (r.err < 0.2 && p.spread <= smin + 10) { api.done("spread"); s.msg = api.T(`误差 ${r.err.toFixed(3)} mm，合格。`, `Error ${r.err.toFixed(3)} mm: OK.`); }
        else s.msg = r.err >= 0.2 ? api.T(`误差 ${r.err.toFixed(2)} mm，还太大。`, `Error ${r.err.toFixed(2)} mm: too large.`) : api.T("合格，但转角还能更小一些。", "OK, but a smaller range would do.");
      }
    } else {
      if (id === "both") { [0, 1].forEach((m) => R.push({ m, n: p.n, w: 1, it: iterate_J82(p.n, m, 1) })); if (p.n === 20) api.done("gs"); }
      if (id === "sweep") for (let w = 1; w < 1.985; w += 0.05) R.push({ m: 2, n: p.n, w: +w.toFixed(2), it: iterate_J82(p.n, 2, w) });
      if (id === "solve") {
        const it = iterate_J82(p.n, p.method, p.w); R.push({ m: p.method, n: p.n, w: p.w, it });
        const has = (m) => R.some((q) => q.m === m && q.n === 20);
        if (p.n === 20 && has(0) && has(1)) api.done("gs");
        if (p.method === 2 && p.n === 20 && Math.abs(p.w - wopt_J82(20)) <= 0.03) api.done("sor");
        s.msg = api.T(`迭代 ${it} 次`, `${it} iterations`);
      }
    }
  },
  results(api) {
    const o = {}; (runs_J82[api.scene] || []).slice(-9).forEach((q, i) => {
      if (api.scene === "robot") { o[`s${i + 1}`] = String(q.s); o[`k${i + 1}`] = q.cond.toExponential(2); o[`e${i + 1}`] = q.err.toFixed(3); }
      else { o[`m${i + 1}`] = ["雅可比", "高斯-赛德尔", "SOR"][q.m]; o[`w${i + 1}`] = q.w.toFixed(2); o[`it${i + 1}`] = String(q.it); }
    }); return o;
  },
  readouts(api, s) {
    const p = api.p, f = api.fmt, R = runs_J82[api.scene] || [], rows = [];
    if (api.scene === "robot") {
      const r = tcp_J82(api, p.spread);
      rows.push([["cond(AᵀA)", "cond(AᵀA)"], r.cond.toExponential(2)], [["解出的 t", "Solved t"], `(${f(r.x[0], 3)}, ${f(r.x[1], 3)}) mm`], [["TCP 误差", "TCP error"], `${f(r.err, 3)} mm`]);
    } else rows.push([["当前方法", "Method"], api.T(["雅可比", "高斯-赛德尔", `SOR（ω = ${p.w.toFixed(2)}）`][p.method], ["Jacobi", "Gauss–Seidel", `SOR (ω = ${p.w.toFixed(2)})`][p.method])]);
    if (R.length) rows.push([["记录", "Records"], R.slice(-5).map((q) => (api.scene === "robot" ? `${q.s}°: ${q.err.toFixed(3)} mm` : `${["J", "GS", "SOR"][q.m]}${q.m === 2 ? " ω" + q.w.toFixed(2) : ""}: ${q.it}`)).join("；")]);
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api) {
    const { w, h } = api, css = api.css, p = api.p, R = runs_J82[api.scene] || [];
    if (api.scene === "robot") {
      const cx = w * 0.25, cy = h * 0.55, k = Math.min(w, h) * 0.0022;
      api.circle(cx, cy, 5, css("--red")); api.label(api.T("顶针", "pin"), cx + 8, cy + 16, css("--red"), 11);
      for (let i = 0; i < 8; i++) {
        const ph = (-p.spread / 2 + p.spread * i / 7) * Math.PI / 180, c = Math.cos(ph), sn = Math.sin(ph);
        const fx = cx - (c * T_J82[0] - sn * T_J82[1]) * k, fy = cy + (sn * T_J82[0] + c * T_J82[1]) * k;
        api.line(fx, fy, cx, cy, "rgba(21,101,192,0.4)", 2); api.circle(fx, fy, 6, css("--panel"), css("--accent"));
      }
      api.label(api.T(`8 个法兰姿态，转角范围 ${p.spread}°`, `8 flange poses over ${p.spread}°`), w * 0.04, h * 0.1, css("--muted"), 12);
      const pts = R.map((q) => [Math.log10(q.s), Math.log10(Math.max(q.err, 1e-3))]).sort((a, b) => a[0] - b[0]);
      if (pts.length) { const o = api.plot(w * 0.55, h * 0.1, w * 0.4, h * 0.7, [{ pts }], { xmin: 0.2, xmax: 2.1, ymin: -3, ymax: 2, xlabel: "lg s", ylabel: api.T("lg 误差 / mm", "lg error / mm") }); pts.forEach((q) => api.circle(o.X(q[0]), o.Y(q[1]), 3.5, css("--accent"))); api.line(o.X(0.2), o.Y(Math.log10(0.2)), o.X(2.1), o.Y(Math.log10(0.2)), css("--red"), 1); }
    } else {
      const n = p.n, hh = 1 / (n + 1), pts = []; for (let i = 0; i <= n + 1; i++) { const x = i * hh; pts.push([x, x * (1 - x) / 2]); }
      api.plot(w * 0.06, h * 0.1, w * 0.4, h * 0.6, [{ pts, color: css("--red") }], { xmin: 0, xmax: 1, ymin: 0, ymax: 0.14, xlabel: "x", ylabel: "u" });
      const sw = R.filter((q) => q.m === 2 && q.n === n).map((q) => [q.w, q.it]).sort((a, b) => a[0] - b[0]);
      if (sw.length) { const mx = Math.max(...sw.map((q) => q[1])); const o = api.plot(w * 0.56, h * 0.1, w * 0.4, h * 0.6, [{ pts: sw }], { xmin: 1, xmax: 2, ymin: 0, ymax: mx * 1.1, xlabel: "ω", ylabel: api.T("迭代次数", "iterations") }); sw.forEach((q) => api.circle(o.X(q[0]), o.Y(q[1]), 3, css("--accent"))); }
    }
  },
});
