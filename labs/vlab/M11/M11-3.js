// M11-3 第一部分 梁的模态测试与有限元对照（综合性，第 207 轮新写；第二部分“Go2 腿部的振动模态”取自《线性代数》16.4）。
// 对标力锤 + 加速度计 + 模态分析：敲击钢悬臂梁，频响函数（FRF）上的峰就是固有频率。再用梁单元有限元算，对照理论解，并用根部转动弹簧修正模型。
// 悬臂梁理论解 fn = (βnL)²/(2π)·√(EI/(ρAL⁴))，β1L = 1.8751、β2L = 4.6941、β3L = 7.8548。梁：L = 300、b = 25、t = 3 mm，E = 206 GPa，ρ = 7850 kg/m³。
// “实测”用 40 单元有限元加根部转动刚度 kθ = 3×10⁶ N·mm/rad（夹持不是绝对刚性，示例值）生成，各阶阻尼比 0.01。有限元：欧拉–伯努利梁单元、一致质量矩阵，单位 N、mm、t（吨）。
const BM_M113 = { L: 300, b: 25, t: 3, E: 206000, rho: 7.85e-9 }, EI_M113 = BM_M113.E * BM_M113.b * BM_M113.t ** 3 / 12, RA_M113 = BM_M113.rho * BM_M113.b * BM_M113.t;
const BL_M113 = [1.8751, 4.6941, 7.8548], FTH_M113 = BL_M113.map((x) => x * x / (2 * Math.PI) * Math.sqrt(EI_M113 / (RA_M113 * BM_M113.L ** 4)));
function jacobi_M113(A) { const n = A.length, a = A.map((r) => r.slice()); for (let sw = 0; sw < 60; sw++) { let off = 0; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) off += a[i][j] * a[i][j]; if (off < 1e-18 * n) break;
  for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) { if (Math.abs(a[p][q]) < 1e-30) continue; const th = (a[q][q] - a[p][p]) / (2 * a[p][q]), t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1)), c = 1 / Math.sqrt(t * t + 1), s = t * c;
    for (let k = 0; k < n; k++) { const akp = a[k][p], akq = a[k][q]; a[k][p] = c * akp - s * akq; a[k][q] = s * akp + c * akq; } for (let k = 0; k < n; k++) { const apk = a[p][k], aqk = a[q][k]; a[p][k] = c * apk - s * aqk; a[q][k] = s * apk + c * aqk; } } }
  return a.map((r, i) => r[i]).sort((x, y) => x - y); }
function fe_M113(ne, kth) {                                         // 返回前 3 阶频率（Hz）；kth = Infinity 为刚性固定
  const l = BM_M113.L / ne, nd = 2 * (ne + 1), K = Array.from({ length: nd }, () => new Float64Array(nd)), M = Array.from({ length: nd }, () => new Float64Array(nd));
  const ke = [[12, 6 * l, -12, 6 * l], [6 * l, 4 * l * l, -6 * l, 2 * l * l], [-12, -6 * l, 12, -6 * l], [6 * l, 2 * l * l, -6 * l, 4 * l * l]].map((r) => r.map((v) => v * EI_M113 / l ** 3));
  const me = [[156, 22 * l, 54, -13 * l], [22 * l, 4 * l * l, 13 * l, -3 * l * l], [54, 13 * l, 156, -22 * l], [-13 * l, -3 * l * l, -22 * l, 4 * l * l]].map((r) => r.map((v) => v * RA_M113 * l / 420));
  for (let e = 0; e < ne; e++) for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { K[2 * e + i][2 * e + j] += ke[i][j]; M[2 * e + i][2 * e + j] += me[i][j]; }
  let keep = [...Array(nd).keys()].filter((d) => d !== 0); if (!isFinite(kth)) keep = keep.filter((d) => d !== 1); else K[1][1] += kth;
  const Kr = keep.map((i) => keep.map((j) => K[i][j])), Mr = keep.map((i) => keep.map((j) => M[i][j])), n = keep.length;
  const Lc = Array.from({ length: n }, () => new Float64Array(n)); for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) { let s = Mr[i][j]; for (let k = 0; k < j; k++) s -= Lc[i][k] * Lc[j][k]; Lc[i][j] = i === j ? Math.sqrt(s) : s / Lc[j][j]; }
  const Li = Array.from({ length: n }, () => new Float64Array(n)); for (let j = 0; j < n; j++) { Li[j][j] = 1 / Lc[j][j]; for (let i = j + 1; i < n; i++) { let s = 0; for (let k = j; k < i; k++) s -= Lc[i][k] * Li[k][j]; Li[i][j] = s / Lc[i][i]; } }
  const T = Kr.map((r, i) => Array.from({ length: n }, (_, j) => { let s = 0; for (let k = 0; k <= i; k++) s += Li[i][k] * Kr[k][j]; return s; }));
  const A = T.map((r, i) => Array.from({ length: n }, (_, j) => { let s = 0; for (let k = 0; k <= j; k++) s += r[k] * Li[j][k]; return s; }));
  return jacobi_M113(A).slice(0, 3).map((lam) => Math.sqrt(Math.max(0, lam)) / (2 * Math.PI));   // N/mm 除以 t 正好是 1/s²
}
const KTH_M113 = 3e6, FMEAS_M113 = fe_M113(40, KTH_M113);
const err_M113 = (ne) => Math.abs(fe_M113(ne, Infinity)[2] / FTH_M113[2] - 1) * 100;
const NMIN_M113 = (() => { for (let n = 2; n <= 20; n++) if (err_M113(n) < 1) return n; return null; })();
const RUL_M113 = { f1: 12, L1: 20, L2: 14 }, RF_M113 = RUL_M113.f1 * (RUL_M113.L1 / RUL_M113.L2) ** 2;
const frf_M113 = (f) => FMEAS_M113.reduce((s, fn) => { const r = f / fn; return s + 1 / (fn * fn) / Math.sqrt((1 - r * r) ** 2 + (0.02 * r) ** 2); }, 0);

WQ.lab({
  title: ["M11-3 第一部分 梁的模态测试与有限元对照（综合）", "M11-3 Part 1 Modal testing of a beam and finite-element comparison (integrated)"],
  goal: ["用力锤敲击测悬臂梁的固有频率；用梁单元有限元计算，看单元数与收敛；发现实测比理论低，用根部转动刚度修正模型；钢尺伸出长度与音高。",
         "Measure a cantilever's natural frequencies with an impact hammer; compute them with beam finite elements and study convergence; find the measurement below theory and update the model with a root rotational spring; ruler overhang and pitch."],
  scenes: [
    { id: "bench", name: ["力锤模态测试", "Impact-hammer modal test"], hide: ["ne", "kth", "fr"],
      problem: { title: ["实验台：敲一下，看频响函数", "Test rig: tap it and look at the FRF"],
                 text: ["钢悬臂梁（300 × 25 × 3 mm）夹在台钳上，力锤敲梁端，加速度计也在梁端。频响函数上的峰就是各阶固有频率，用光标读出来，和理论解比。", "A steel cantilever (300 × 25 × 3 mm) is clamped in a vice; the hammer and accelerometer are at the tip. Peaks in the FRF are the natural frequencies: read them with the cursor and compare with theory."] } },
    { id: "fe", name: ["有限元计算与模型修正", "FE analysis and model updating"], hide: ["cur", "f1", "fr"],
      problem: { title: ["实验台：用有限元算同一根梁", "Test rig: model the same beam with finite elements"],
                 text: ["用欧拉–伯努利梁单元算前三阶频率。单元越多越准，但越慢。实测一阶比理论低——台钳夹持不是绝对刚性。在根部加一个转动弹簧 kθ，调到有限元的一阶与实测吻合。", "Compute the first three frequencies with Euler–Bernoulli beam elements: more elements are more accurate but slower. The measured first mode is below theory because the vice is not perfectly rigid. Add a rotational spring kθ at the root and tune it until the first mode matches the test."] } },
    { id: "life", name: ["桌边的钢尺", "A ruler on the table edge"], hide: ["cur", "f1", "ne", "kth"],
      problem: { title: ["生活中的例子：钢尺伸出越短，“嘣”得越高", "Everyday example: the shorter the overhang, the higher the twang"],
                 text: ["钢尺伸出桌边 20 cm 时拨一下，振动约 12 Hz。缩到 14 cm，频率是多少？", "With 20 cm of ruler over the table edge it twangs at about 12 Hz. At 14 cm, what is the frequency?"] } },
  ],
  params: [
    { id: "cur", name: ["光标频率", "Cursor frequency"], min: 0, max: 600, step: 0.1, value: 20, unit: "Hz", digits: 1 },
    { id: "f1", name: ["你读出的一阶频率", "Your first frequency"], min: 0, max: 60, step: 0.05, value: 0, unit: "Hz", digits: 2 },
    { id: "ne", name: ["单元数", "Number of elements"], min: 2, max: 20, step: 1, value: 2, unit: "", digits: 0 },
    { id: "kth", name: ["根部转动刚度 lg kθ", "Root rotational stiffness lg kθ"], min: 5, max: 9, step: 0.01, value: 9, unit: "lg(N·mm/rad)", digits: 2 },
    { id: "fr", name: ["你算出的频率", "Your frequency"], min: 0, max: 60, step: 0.1, value: 0, unit: "Hz", digits: 1 },
  ],
  buttons: [{ id: "tap", name: ["敲一下", "Tap"], primary: true }, { id: "sub", name: ["提交", "Submit"] }],
  tasks: [
    { id: "f1", text: ["力锤测试：敲击后用光标读出前三阶频率，提交一阶（差 0.5% 以内），和理论解比较。", "Hammer test: tap, read the first three frequencies with the cursor and submit the first (within 0.5%); compare with theory."],
      demo: { scene: "bench", set: { f1: +FMEAS_M113[0].toFixed(2) }, press: ["tap", "sub"], wait: 1 } },
    { id: "conv", text: ["有限元（刚性固定）：逐步加单元，找出三阶误差小于 1% 的最少单元数，停在那里提交。", "FE (rigid root): add elements until the third mode is within 1% of theory and submit at the fewest that do."],
      demo: { scene: "fe", set: { ne: NMIN_M113, kth: 9 }, press: ["sub"], wait: 1 } },
    { id: "upd", text: ["模型修正：单元数取 20，调根部转动刚度，让有限元一阶与实测相差小于 0.5%，提交。二、三阶也对上了吗？", "Model updating: with 20 elements tune the root stiffness until the first FE mode is within 0.5% of the test, and submit. Do the second and third match too?"],
      demo: { scene: "fe", set: { ne: 20, kth: Math.log10(KTH_M113) }, press: ["sub"], wait: 1 } },
    { id: "ruler", text: ["钢尺：fn ∝ 1/L²，算伸出 14 cm 时的频率，提交（差 2% 以内）。", "Ruler: fn ∝ 1/L²; compute the frequency at 14 cm and submit (within 2%)."],
      demo: { scene: "life", set: { fr: +RF_M113.toFixed(1) }, press: ["sub"], wait: 1 } },
  ],
  think: ["为什么实测频率往往比理论低？有限元的频率为什么从上方收敛（一致质量）？模型修正时为什么只改“不确定”的参数（夹持），不改材料和尺寸？", "Why are measured frequencies usually below theory? Why do consistent-mass FE frequencies converge from above? Why update only the uncertain parameter (the clamp), not material or dimensions?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p, sc = api.scene;
    if (id === "tap" && sc === "bench") { s.tapped = true; s.msg = api.T("频响函数见上图，用光标找峰。", "The FRF is plotted; find the peaks with the cursor."); }
    if (id !== "sub") return;
    if (sc === "bench") { if (!s.tapped) { s.msg = api.T("先敲一下。", "Tap first."); return; } if (Math.abs(p.f1 / FMEAS_M113[0] - 1) <= 0.005) { api.done("f1"); s.msg = api.T(`对了：实测 ${FMEAS_M113[0].toFixed(2)} Hz，理论 ${FTH_M113[0].toFixed(2)} Hz。`, `Correct: test ${FMEAS_M113[0].toFixed(2)} Hz, theory ${FTH_M113[0].toFixed(2)} Hz.`); } else s.msg = api.T("不对，把光标移到第一个峰上。", "Not quite; put the cursor on the first peak."); }
    if (sc === "fe") { const kth = 10 ** p.kth, F = fe_M113(p.ne, p.kth >= 8.999 ? Infinity : kth);
      if (p.kth >= 8.999) { if (p.ne === NMIN_M113) { api.done("conv"); s.msg = api.T(`对了：${NMIN_M113} 个单元，三阶误差 ${err_M113(NMIN_M113).toFixed(2)}%。`, `Correct: ${NMIN_M113} elements, third-mode error ${err_M113(NMIN_M113).toFixed(2)}%.`); } else s.msg = err_M113(p.ne) < 1 ? api.T("够准了，但单元还能更少。", "Accurate, but fewer elements would do.") : api.T(`三阶误差 ${err_M113(p.ne).toFixed(2)}%，还不够。`, `third-mode error ${err_M113(p.ne).toFixed(2)}%, not yet.`); }
      else { if (p.ne === 20 && Math.abs(F[0] / FMEAS_M113[0] - 1) <= 0.005) { api.done("upd"); s.msg = api.T(`对上了：kθ ≈ ${kth.toExponential(2)} N·mm/rad。`, `Matched: kθ ≈ ${kth.toExponential(2)} N·mm/rad.`); } else s.msg = p.ne !== 20 ? api.T("单元数取 20。", "Use 20 elements.") : api.T(`有限元一阶 ${F[0].toFixed(2)} Hz，实测 ${FMEAS_M113[0].toFixed(2)} Hz`, `FE first mode ${F[0].toFixed(2)} Hz, test ${FMEAS_M113[0].toFixed(2)} Hz`); } }
    if (sc === "life") { if (Math.abs(p.fr / RF_M113 - 1) <= 0.02) { api.done("ruler"); s.msg = api.T(`对了：约 ${RF_M113.toFixed(1)} Hz。`, `Correct: about ${RF_M113.toFixed(1)} Hz.`); } else s.msg = api.T("不对：f₂ = f₁(L₁/L₂)²。", "Not quite: f₂ = f₁(L₁/L₂)²."); }
  },
  results(api) { const p = api.p, F = fe_M113(p.ne, p.kth >= 8.999 ? Infinity : 10 ** p.kth); return { m1: FMEAS_M113[0].toFixed(2), m2: FMEAS_M113[1].toFixed(1), m3: FMEAS_M113[2].toFixed(1), t1: FTH_M113[0].toFixed(2), t2: FTH_M113[1].toFixed(1), t3: FTH_M113[2].toFixed(1), e1: F[0].toFixed(2), e2: F[1].toFixed(1), e3: F[2].toFixed(1), ne: String(p.ne), kth: (10 ** p.kth).toExponential(2) }; },
  readouts(api, s) {
    const p = api.p, sc = api.scene, f = api.fmt, rows = [];
    if (sc === "bench") { rows.push([["理论解（刚性固定）", "Theory (rigid root)"], FTH_M113.map((q) => f(q, 1)).join(" / ") + " Hz"]); if (s.tapped) rows.push([["光标处幅值（对数）", "At the cursor (log)"], f(Math.log10(frf_M113(p.cur)), 2)]); }
    if (sc === "fe") { const rigid = p.kth >= 8.999, F = fe_M113(p.ne, rigid ? Infinity : 10 ** p.kth); rows.push([["根部", "Root"], rigid ? api.T("刚性固定（lg kθ 拉到 9）", "rigid (lg kθ at 9)") : `kθ = ${(10 ** p.kth).toExponential(2)} N·mm/rad`], [["有限元前三阶", "FE first three"], F.map((q) => f(q, 2)).join(" / ") + " Hz"], [["与理论解误差", "Error vs theory"], F.map((q, i) => f((q / FTH_M113[i] - 1) * 100, 2) + "%").join(" / ")]);
      if (!rigid) rows.push([["实测前三阶", "Test first three"], FMEAS_M113.map((q) => f(q, 2)).join(" / ") + " Hz"]); }
    if (sc === "life") rows.push([["伸出 20 cm 时", "At 20 cm"], "≈ 12 Hz"]);
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api, s) {
    const { w, h } = api, css = api.css, p = api.p, sc = api.scene;
    if (sc === "bench") { if (!s || !s.tapped) { api.label(api.T("按“敲一下”", "press Tap"), w * 0.4, h * 0.5, css("--muted"), 14); return; }
      const pts = []; for (let fq = 1; fq <= 600; fq += 0.5) pts.push([fq, Math.log10(frf_M113(fq))]);
      const o = api.plot(w * 0.08, h * 0.08, w * 0.88, h * 0.76, [{ pts }], { xmin: 0, xmax: 600, ymin: -7, ymax: -1, xlabel: "f / Hz", ylabel: "lg|H|" }); api.line(o.X(p.cur), o.Y(-7), o.X(p.cur), o.Y(-1), css("--red"), 1); return; }
    if (sc === "fe") { const ne = p.ne, x0 = w * 0.08, y0 = h * 0.3, L = w * 0.8; api.rect(x0 - 20, y0 - 30, 20, 60, p.kth >= 8.999 ? "#90a4ae" : "#cfd8dc", css("--ink"), 0);
      for (let e = 0; e <= ne; e++) { const x = x0 + L * e / ne, y = y0 - 22 * Math.sin(Math.PI / 2 * e / ne) * (1 - Math.cos(Math.PI * e / ne)) / 2; api.circle(x, y, 4, css("--accent")); if (e) { const xp = x0 + L * (e - 1) / ne, yp = y0 - 22 * Math.sin(Math.PI / 2 * (e - 1) / ne) * (1 - Math.cos(Math.PI * (e - 1) / ne)) / 2; api.line(xp, yp, x, y, css("--ink"), 2); } }
      api.label(api.T(`${ne} 个梁单元（示意一阶振型）`, `${ne} beam elements (first mode, schematic)`), x0, y0 + 50, css("--muted"), 11);
      const errs = []; for (let n = 2; n <= 20; n++) errs.push([n, Math.min(20, err_M113(n))]);
      const o = api.plot(w * 0.08, h * 0.5, w * 0.88, h * 0.4, [{ pts: errs }], { xmin: 1, xmax: 20, ymin: 0, ymax: 20, xlabel: api.T("单元数", "elements"), ylabel: api.T("三阶误差 %", "3rd-mode error %") }); api.line(o.X(1), o.Y(1), o.X(20), o.Y(1), css("--red"), 1); return; }
    const x0 = w * 0.2, y0 = h * 0.45; api.rect(x0 - 160, y0, 160, 40, "#d7ccc8", css("--ink"), 0); api.rect(x0 - 120, y0 - 4, 120 + 200 * 1.4, 4, "#b0bec5", css("--ink"), 0);
    api.label("14 cm", x0 + 100, y0 - 12, css("--muted"), 12);
  },
});
