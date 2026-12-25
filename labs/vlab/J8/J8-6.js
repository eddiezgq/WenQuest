// J8-6 第一部分 统计与回归（第 207 轮新写；第二部分“多项式拟合：次数与过拟合”取自线性代数 10.5）。
// 重复定位精度（按 GB/T 12642 / ISO 9283）：机器人 30 次回到同一指令位置，测得实际位置；求重心，l_j 为各点到重心的距离，
//   RP = l̄ + 3·S_l，S_l = √[Σ(l_j − l̄)²/(n − 1)]。各轴随机误差 σ = 0.006 mm（固定种子），真值 RP ≈ 0.0196 mm。
// 减速器温升回归：转速 x（rpm）与稳定温升 y（°C）10 组数据，y = a + b·x + 噪声；斜率 b 的 95% 置信区间 b ± t(0.975, 8)·SE(b)，t = 2.306。
// 真值（按这组数据）：b = 0.01825 °C/rpm，区间 [0.01737, 0.01912]，不含厂家说的 0.020。
function g_J86(k) { const r = (j) => { const x = Math.sin((k * 2 + j) * 78.233 + 1.7) * 43758.5453; return x - Math.floor(x); }; const u = Math.max(1e-9, r(0)); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r(1)); }
const POS_J86 = Array.from({ length: 30 }, (_, j) => [500 + 0.006 * g_J86(3 * j), 200 + 0.006 * g_J86(3 * j + 1), 300 + 0.006 * g_J86(3 * j + 2)]);
function rp_J86() {
  const n = POS_J86.length, c = [0, 1, 2].map((k) => POS_J86.reduce((s, p) => s + p[k], 0) / n);
  const l = POS_J86.map((p) => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2])), lm = l.reduce((a, b) => a + b, 0) / n;
  const S = Math.sqrt(l.reduce((a, v) => a + (v - lm) ** 2, 0) / (n - 1));
  return { c, l, lm, S, RP: lm + 3 * S };
}
const XS_J86 = [500, 750, 1000, 1250, 1500, 1750, 2000, 2250, 2500, 2750];
const YS_J86 = XS_J86.map((x, i) => Math.round((8.0 + 0.0182 * x + 1.2 * g_J86(100 + i)) * 10) / 10);
function reg_J86() {
  const n = XS_J86.length, mx = XS_J86.reduce((a, b) => a + b, 0) / n, my = YS_J86.reduce((a, b) => a + b, 0) / n;
  const Sxx = XS_J86.reduce((a, x) => a + (x - mx) ** 2, 0), Sxy = XS_J86.reduce((a, x, i) => a + (x - mx) * (YS_J86[i] - my), 0);
  const b = Sxy / Sxx, a = my - b * mx, res = YS_J86.map((y, i) => y - a - b * XS_J86[i]), s2 = res.reduce((s, r) => s + r * r, 0) / (n - 2);
  const se = Math.sqrt(s2 / Sxx);
  return { a, b, se, lo: b - 2.306 * se, hi: b + 2.306 * se };
}
const seen_J86 = { robot: false, life: false };

WQ.lab({
  title: ["J8-6 第一部分 统计与回归", "J8-6 Part 1 Statistics and regression"],
  goal: ["按标准方法算机器人重复定位精度；对温升数据做线性回归，求斜率的置信区间，判断厂家的说法是否可信。",
         "Compute a robot's positioning repeatability by the standard method; fit a line to temperature-rise data, find the slope's confidence interval and judge whether the maker's claim holds."],
  scenes: [
    { id: "robot", robot: true, name: ["重复定位精度", "Positioning repeatability"], hide: ["bin", "claim"],
      problem: { title: ["机器人问题：样本上的 ±0.02 mm 是怎么测的", "Robot problem: how the ±0.02 mm in the brochure is measured"],
                 text: ["机器人样本写着“重复定位精度 ±0.02 mm”。按标准，让机器人 30 次回到同一位置，用测量仪测实际位置，算 RP = l̄ + 3S_l。这台机器人合格吗？", "A brochure claims ±0.02 mm repeatability. By the standard, the robot returns 30 times to one position, the actual positions are measured, and RP = l̄ + 3S_l. Does this robot pass?"] } },
    { id: "life", name: ["减速器温升回归", "Gearbox temperature regression"], hide: ["rpin"],
      problem: { title: ["生活中的例子：转速越高，减速器越热", "Everyday example: faster means hotter"],
                 text: ["测了 10 个转速下减速器的稳定温升。厂家说温升随转速的增长率是 0.020 °C/rpm，数据支持吗？", "Steady temperature rise was measured at ten speeds. The maker says it grows at 0.020 °C/rpm; do the data agree?"] } },
  ],
  params: [
    { id: "rpin", name: ["你算出的 RP", "Your RP"], min: 0, max: 0.1, step: 0.0001, value: 0, unit: "mm", digits: 4 },
    { id: "bin", name: ["你算出的斜率 b", "Your slope b"], min: 0, max: 0.05, step: 0.0001, value: 0, unit: "°C/rpm", digits: 4 },
    { id: "claim", name: ["0.020 在 95% 置信区间里吗：0 不在 / 1 在", "Is 0.020 inside the 95% CI: 0 no / 1 yes"], min: 0, max: 1, step: 1, value: 1, unit: "", digits: 0 },
  ],
  buttons: [{ id: "data", name: ["取出测量数据", "Show the data"], primary: true }, { id: "submit", name: ["提交", "Submit"] }],
  tasks: [
    { id: "rp", robot: true, text: ["取出 30 个位置，求重心、各点到重心的距离 l_j、l̄ 和 S_l，算 RP 提交（相差 2% 以内）。和 ±0.02 mm 比，合格吗？", "Show the 30 positions; compute the barycentre, each distance l_j, l̄ and S_l, and submit RP (within 2%). Does it meet ±0.02 mm?"],
      demo: { scene: "robot", set: { rpin: 0.0196 }, press: ["data", "submit"], wait: 1 } },
    { id: "slope", text: ["温升：用最小二乘求斜率 b 并提交（相差 2% 以内）。", "Temperature: compute the least-squares slope b and submit (within 2%)."],
      demo: { scene: "life", set: { bin: 0.0182 }, press: ["data", "submit"], wait: 1 } },
    { id: "ci", text: ["温升：算 b 的 95% 置信区间（t = 2.306），判断 0.020 °C/rpm 在不在区间里，选好后提交。", "Temperature: compute b's 95% confidence interval (t = 2.306), decide whether 0.020 °C/rpm is inside, and submit."],
      demo: { scene: "life", set: { bin: 0.0182, claim: 0 }, press: ["data", "submit"], wait: 1 } },
  ],
  think: ["为什么用 l̄ + 3S_l 而不是最大偏差？样本只有 10 个点时，置信区间为什么用 t 分布？R² 高就说明模型对吗？", "Why l̄ + 3S_l rather than the largest deviation? Why the t distribution with only ten points? Does a high R² mean the model is right?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p, sc = api.scene;
    if (id === "data") { seen_J86[sc] = true; s.msg = api.T("数据见读数和右图。", "Data in the readings and graph."); }
    if (id === "submit") {
      if (!seen_J86[sc]) { s.msg = api.T("先取出数据。", "Show the data first."); return; }
      if (sc === "robot") {
        const r = rp_J86();
        if (Math.abs(p.rpin / r.RP - 1) <= 0.02) { api.done("rp"); s.msg = api.T(`对了：RP = ${r.RP.toFixed(4)} mm，${r.RP <= 0.02 ? "合格" : "不合格"}。`, `Correct: RP = ${r.RP.toFixed(4)} mm, ${r.RP <= 0.02 ? "passes" : "fails"}.`); }
        else s.msg = api.T("不对：RP = l̄ + 3S_l。", "Not quite: RP = l̄ + 3S_l.");
      } else {
        const r = reg_J86(), slopeOk = Math.abs(p.bin / r.b - 1) <= 0.02, inside = 0.020 >= r.lo && 0.020 <= r.hi;
        if (!slopeOk) { s.msg = api.T("斜率不对：b = Sxy/Sxx。", "Slope wrong: b = Sxy/Sxx."); return; }
        api.done("slope");
        if ((p.claim === 1) === inside) { api.done("ci"); s.msg = api.T("斜率和区间判断都对。", "Slope and interval judgement both correct."); }
        else s.msg = api.T("斜率对了；区间判断不对：区间 = b ± 2.306·SE(b)。", "Slope correct; interval judgement wrong: interval = b ± 2.306·SE(b).");
      }
    }
  },
  results(api) {
    if (api.scene === "robot") { const r = rp_J86(), o = {}; r.l.forEach((v, i) => { o[`l${i + 1}`] = v.toFixed(4); }); return o; }
    const o = {}; XS_J86.forEach((x, i) => { o[`x${i + 1}`] = String(x); o[`y${i + 1}`] = YS_J86[i].toFixed(1); }); return o;
  },
  readouts(api, s) {
    const rows = [];
    if (api.scene === "robot") {
      if (seen_J86.robot) { const r = rp_J86(); rows.push([["指令位置", "Commanded position"], "(500, 200, 300) mm"], [["实测位置（前 3 个）", "Measured (first 3)"], POS_J86.slice(0, 3).map((q) => `(${q.map((v) => v.toFixed(4)).join(", ")})`).join(" ")], [["l_j（30 个，mm）", "l_j (30, mm)"], r.l.map((v) => v.toFixed(4)).join(" ")]); }
    } else if (seen_J86.life) rows.push([["x / rpm", "x / rpm"], XS_J86.join(" ")], [["y / °C", "y / °C"], YS_J86.map((v) => v.toFixed(1)).join(" ")]);
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api) {
    const { w, h } = api, css = api.css;
    if (api.scene === "robot") {
      if (!seen_J86.robot) return;
      const r = rp_J86(), cx = w * 0.35, cy = h * 0.5, k = Math.min(w, h) * 0.4 / 0.03;
      api.circle(cx, cy, 0.02 * k, null, css("--muted")); api.label("0.02 mm", cx + 0.02 * k * 0.72, cy - 0.02 * k * 0.72, css("--muted"), 11);
      POS_J86.forEach((q) => api.circle(cx + (q[0] - r.c[0]) * k, cy - (q[1] - r.c[1]) * k, 3, css("--accent")));
      api.circle(cx, cy, 3, css("--red")); api.label(api.T("x–y 投影（重心为原点）", "x–y projection (barycentre at origin)"), w * 0.04, h * 0.08, css("--muted"), 12);
      return;
    }
    if (!seen_J86.life) return;
    const pts = XS_J86.map((x, i) => [x, YS_J86[i]]);
    const o = api.plot(w * 0.08, h * 0.08, w * 0.86, h * 0.76, [{ pts: [] }], { xmin: 0, xmax: 3000, ymin: 0, ymax: 70, xlabel: "x / rpm", ylabel: "y / °C" });
    pts.forEach((q) => api.circle(o.X(q[0]), o.Y(q[1]), 4, css("--accent")));
  },
});
