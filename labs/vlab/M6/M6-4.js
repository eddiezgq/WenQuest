// M6-4 第一部分 加工误差统计分析（综合性，第 207 轮新写；第二部分“均值–极差图与判异”取自《机械制造技术》54.7）。
// 一批零件的尺寸近似正态分布 N(μ, σ²)。工序能力系数 Cp = T/(6s)，Cpk = min(USL − x̄, x̄ − LSL)/(3s)（s 为样本标准差）。
// 实验台：车销轴 Φ20(−0.05, 0)，过程 μ = 19.982、σ = 0.008，100 件（固定种子，示例值）。
// 机器人：关节输出轴轴承位 Φ35 k6（+0.018/+0.002），过程 σ = 0.0022、均值偏到 35.0145（示例值）；调刀补把均值移到公差中心 35.010。
// 生活：灌装 500 g，σ = 3 g，按定量包装要求取“少于 495 g 的不超过 2%”（示例要求），μ ≥ 495 + 2.054σ。
function rn_M64(seed, k) { const r = (j) => { const x = Math.sin((seed * 131 + k * 2 + j) * 12.9898 + 4.1) * 43758.5453; return x - Math.floor(x); }; return Math.sqrt(-2 * Math.log(Math.max(1e-9, r(0)))) * Math.cos(2 * Math.PI * r(1)); }
const batch_M64 = (seed, mu, sg, n) => Array.from({ length: n }, (_, k) => +(mu + sg * rn_M64(seed, k)).toFixed(4));
const stat_M64 = (a) => { const n = a.length, m = a.reduce((s, v) => s + v, 0) / n, s = Math.sqrt(a.reduce((t, v) => t + (v - m) ** 2, 0) / (n - 1)); return { m, s }; };
const B_M64 = batch_M64(1, 19.982, 0.008, 100), BS_M64 = stat_M64(B_M64), LSL_M64 = 19.95, USL_M64 = 20.0;
const CP_M64 = (USL_M64 - LSL_M64) / (6 * BS_M64.s), CPK_M64 = Math.min(USL_M64 - BS_M64.m, BS_M64.m - LSL_M64) / (3 * BS_M64.s);
const MUL_M64 = 495 + 2.054 * 3;
const st_M64 = { measured: false, rob: [] };

WQ.lab({
  title: ["M6-4 第一部分 加工误差统计分析（综合）", "M6-4 Part 1 Statistical analysis of machining errors (integrated)"],
  goal: ["测一批零件，画直方图，算均值、标准差和工序能力系数 Cp、Cpk；区分常值系统误差和随机误差，用调刀补消除常值误差；再到第二部分用控制图监控过程。",
         "Measure a batch, draw the histogram, compute mean, standard deviation, Cp and Cpk; tell constant systematic error from random error and remove the former with a tool offset; then monitor the process with control charts in Part 2."],
  scenes: [
    { id: "bench", name: ["一批销轴", "A batch of pins"], hide: ["off", "mu"],
      problem: { title: ["实验台：车 100 件 Φ20(−0.05, 0) 的销轴", "Test rig: 100 pins of Φ20(−0.05, 0)"],
                 text: ["数控车床连续车了 100 件，逐件用千分尺测直径。这台机床的加工能力够不够？", "A CNC lathe has turned 100 pins in a row; each diameter is measured with a micrometer. Is the machine capable?"] } },
    { id: "robot", robot: true, name: ["机器人关节轴承位", "Robot-joint bearing seat"], hide: ["cpin", "cpkin", "mu"],
      problem: { title: ["机器人问题：轴承位总是偏大", "Robot problem: the bearing seats run large"],
                 text: ["关节输出轴的轴承位 Φ35 k6（35.002–35.018）。抽测一批发现均值偏向上限，偶尔超差。调多少刀补（直径方向）能把均值移到公差中心？", "The output-shaft bearing seat is Φ35 k6 (35.002–35.018). A sample shows the mean near the upper limit with an occasional reject. What diameter offset centres the mean?"] } },
    { id: "life", name: ["灌装机定量", "Filling-machine setting"], hide: ["cpin", "cpkin", "off"],
      problem: { title: ["生活中的例子：500 g 一袋的米为什么常常多一点", "Everyday example: why a 500 g bag usually holds a little more"],
                 text: ["灌装机每袋误差 σ = 3 g。要求少于 495 g 的袋子不超过 2%。灌装机的平均值最少要调到多少？", "The filler's spread is σ = 3 g. No more than 2% of bags may weigh under 495 g. What is the lowest mean setting?"] } },
  ],
  params: [
    { id: "cpin", name: ["你算出的 Cp", "Your Cp"], min: 0, max: 2, step: 0.01, value: 0, unit: "", digits: 2 },
    { id: "cpkin", name: ["你算出的 Cpk", "Your Cpk"], min: 0, max: 2, step: 0.01, value: 0, unit: "", digits: 2 },
    { id: "off", name: ["刀补（直径）", "Tool offset (diameter)"], min: -0.01, max: 0.01, step: 0.0005, value: 0, unit: "mm", digits: 4 },
    { id: "mu", name: ["灌装平均值", "Fill mean"], min: 495, max: 510, step: 0.1, value: 500, unit: "g", digits: 1 },
  ],
  buttons: [{ id: "meas", name: ["测量这一批", "Measure this batch"], primary: true }, { id: "sub", name: ["提交", "Submit"] }],
  tasks: [
    { id: "cp", text: ["测量 100 件，画直方图，算样本均值 x̄、标准差 s 和 Cp，提交（相差 3% 以内）。", "Measure the 100 pins, draw the histogram, compute x̄, s and Cp and submit (within 3%)."],
      demo: { scene: "bench", set: { cpin: +CP_M64.toFixed(2) }, press: ["meas", "sub"], wait: 1 } },
    { id: "cpk", text: ["算 Cpk 提交（相差 3% 以内），估计超差率。Cp 和 Cpk 为什么不一样？", "Compute Cpk and submit (within 3%); estimate the reject rate. Why do Cp and Cpk differ?"],
      demo: { scene: "bench", set: { cpin: +CP_M64.toFixed(2), cpkin: +CPK_M64.toFixed(2) }, press: ["meas", "sub"], wait: 1 } },
    { id: "off", robot: true, text: ["关节轴：先测一批（刀补 0）算均值，再按偏差调刀补，测下一批；新一批均值离公差中心不超过 0.0015 mm 即完成。", "Joint shaft: measure a batch at zero offset, set the offset from the mean's error and measure again; done when the new mean is within 0.0015 mm of the centre."],
      demo: { scene: "robot", set: {}, press: [], steps: [{ set: { off: 0 }, press: ["meas"] }, { set: { off: -0.0045 }, press: ["meas"] }], wait: 1 } },
    { id: "fill", text: ["灌装：求最低平均值，调好提交（不低于它，且高不超过 0.3 g）。", "Filling: find the lowest mean, set it and submit (not below, at most 0.3 g above)."],
      demo: { scene: "life", set: { mu: Math.ceil(MUL_M64 * 10) / 10 }, press: ["sub"], wait: 1 } },
  ],
  think: ["直方图偏向一边说明什么误差？变宽说明什么？刀具磨损会让分布怎样变化？为什么灌装机宁可多灌一点？", "What does a histogram shifted to one side reveal? A wider one? How does tool wear change the distribution? Why does a filler prefer to overfill a little?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p, sc = api.scene;
    if (id === "meas") {
      if (sc === "bench") { st_M64.measured = true; s.msg = api.T("100 件的直径见数据表和直方图。", "The 100 diameters are in the table and histogram."); }
      if (sc === "robot") { const b = batch_M64(10 + st_M64.rob.length, 35.0145 + p.off, 0.0022, 25), m = stat_M64(b); st_M64.rob.push({ off: p.off, b, ...m });
        if (st_M64.rob.length >= 2 && Math.abs(m.m - 35.010) <= 0.0015) { api.done("off"); s.msg = api.T(`对了：新一批均值 ${m.m.toFixed(4)} mm。`, `Correct: new mean ${m.m.toFixed(4)} mm.`); } else s.msg = api.T(`这一批均值 ${m.m.toFixed(4)} mm`, `this batch mean ${m.m.toFixed(4)} mm`); }
    }
    if (id === "sub") {
      if (sc === "bench") { if (!st_M64.measured) { s.msg = api.T("先测量。", "Measure first."); return; }
        const a = Math.abs(p.cpin / CP_M64 - 1) <= 0.03, b = p.cpkin > 0 && Math.abs(p.cpkin / CPK_M64 - 1) <= 0.03; if (a) api.done("cp"); if (b) api.done("cpk");
        s.msg = api.T(`Cp ${a ? "对" : "不对"}${p.cpkin > 0 ? `；Cpk ${b ? "对" : "不对"}` : ""}`, `Cp ${a ? "right" : "wrong"}${p.cpkin > 0 ? `; Cpk ${b ? "right" : "wrong"}` : ""}`); }
      if (sc === "life") { if (p.mu >= MUL_M64 && p.mu <= MUL_M64 + 0.3) { api.done("fill"); s.msg = api.T(`对了：μ ≥ ${MUL_M64.toFixed(2)} g。`, `Correct: μ ≥ ${MUL_M64.toFixed(2)} g.`); } else s.msg = p.mu < MUL_M64 ? api.T("太低：轻的袋子会超过 2%。", "Too low: more than 2% light bags.") : api.T("够了，但多灌浪费。", "Enough, but wasteful."); }
    }
  },
  results(api) { const o = {}; if (api.scene === "bench" && st_M64.measured) B_M64.forEach((v, i) => { o[`d${i + 1}`] = v.toFixed(4); });
    if (api.scene === "robot") st_M64.rob.slice(-4).forEach((q, i) => { o[`o${i + 1}`] = q.off.toFixed(4); o[`m${i + 1}`] = q.m.toFixed(4); o[`s${i + 1}`] = q.s.toFixed(4); }); return o; },
  readouts(api, s) {
    const p = api.p, sc = api.scene, f = api.fmt, rows = [];
    if (sc === "bench") rows.push([["公差", "Tolerance"], "19.950 – 20.000 mm"], [["已测", "Measured"], st_M64.measured ? api.T(`100 件，超差 ${B_M64.filter((v) => v < LSL_M64 || v > USL_M64).length} 件`, `100, rejects ${B_M64.filter((v) => v < LSL_M64 || v > USL_M64).length}`) : "—"]);
    if (sc === "robot") { rows.push([["公差", "Tolerance"], "35.002 – 35.018 mm"]); const q = st_M64.rob[st_M64.rob.length - 1]; if (q) rows.push([["上一批 25 件", "Last batch of 25"], q.b.map((v) => v.toFixed(4)).join(" ")]); }
    if (sc === "life") { const z = (495 - p.mu) / 3, P = 0.5 * (1 + Math.tanh(0.7978845608 * (z + 0.044715 * z ** 3))); rows.push([["少于 495 g 的比例", "Share under 495 g"], `${f(P * 100, 2)} %`]); }
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api) {
    const { w, h } = api, css = api.css, sc = api.scene, p = api.p;
    const hist = (data, lo, hi, bins, L, U, label) => { const bw = (hi - lo) / bins, c = Array(bins).fill(0); data.forEach((v) => { const k = Math.floor((v - lo) / bw); if (k >= 0 && k < bins) c[k]++; });
      const ym = Math.max(...c) + 2, o = api.plot(w * 0.08, h * 0.08, w * 0.86, h * 0.74, [{ pts: [] }], { xmin: lo, xmax: hi, ymin: 0, ymax: ym, xlabel: label, ylabel: api.T("件数", "count") });
      c.forEach((n, k) => api.rect(o.X(lo + k * bw) + 1, o.Y(n), o.X(lo + (k + 1) * bw) - o.X(lo + k * bw) - 2, o.Y(0) - o.Y(n), css("--accent"), null, 2));
      [L, U].forEach((x) => api.line(o.X(x), o.Y(0), o.X(x), o.Y(ym), css("--red"), 2)); };
    if (sc === "bench") { if (st_M64.measured) hist(B_M64, 19.94, 20.01, 14, LSL_M64, USL_M64, "d / mm"); return; }
    if (sc === "robot") { const q = st_M64.rob[st_M64.rob.length - 1]; if (q) hist(q.b, 34.998, 35.022, 12, 35.002, 35.018, "d / mm"); return; }
    const pts = Array.from({ length: 121 }, (_, i) => { const x = 485 + i * 0.25; return [x, Math.exp(-0.5 * ((x - p.mu) / 3) ** 2) / (3 * Math.sqrt(2 * Math.PI))]; });
    const o = api.plot(w * 0.08, h * 0.08, w * 0.86, h * 0.74, [{ pts }], { xmin: 485, xmax: 515, ymin: 0, ymax: 0.15, xlabel: api.T("每袋 / g", "bag / g"), ylabel: api.T("概率密度", "density") });
    api.line(o.X(495), o.Y(0), o.X(495), o.Y(0.15), css("--red"), 2);
  },
});
