// J1-2 第一部分 气垫导轨验证牛顿第二定律（第 207 轮新写；第二部分动量守恒在 J1-2.b.js）。
// 滑块在水平气垫导轨上，细线绕过滑轮挂砝码盘。两道光电门相距 s = 0.500 m，挡光片宽 d = 10.00 mm，计时读到 0.01 ms。
// 滑块从光电门 1 之前 0.200 m 处由静止释放。“真实”情况（学生不知道）：滑轮转动惯量折合质量 2.0 g，气垫残余阻力 0.0005 N。
// a = (m g − f) / (M + m + m_p)；由 v = d/Δt、a = (v₂² − v₁²)/(2s) 测加速度。
const G_J12 = 9.80, S_J12 = 0.500, D_J12 = 0.0100, X0_J12 = 0.200, MP_J12 = 0.0020, F0_J12 = 0.0005, TOT_J12 = 0.320;
const runs_J12 = { F: [], M: [] };
const masses_J12 = (api) => api.scene === "F" ? { m: api.p.mh / 1000, M: TOT_J12 - api.p.mh / 1000 } : { m: 0.020, M: api.p.Mg / 1000 };
const acc_J12 = (api) => { const { m, M } = masses_J12(api); return (m * G_J12 - F0_J12) / (M + m + MP_J12); };
const r2_J12 = (x) => Math.round(x * 1e5) / 1e5;                     // 计时器读到 0.01 ms
const gates_J12 = (a) => [r2_J12(D_J12 / Math.sqrt(2 * a * (X0_J12 + D_J12 / 2))), r2_J12(D_J12 / Math.sqrt(2 * a * (X0_J12 + S_J12 + D_J12 / 2)))];
function save_J12(scene, key, dt1, dt2, ms) {
  const v1 = D_J12 / dt1, v2 = D_J12 / dt2, a = (v2 * v2 - v1 * v1) / (2 * S_J12), list = runs_J12[scene];
  const row = { key, F: ms.m * G_J12, Mt: ms.M + ms.m, a, dt1, dt2 };
  const i = list.findIndex((r) => r.key === key);
  if (i >= 0) list[i] = row; else list.push(row);
}

WQ.lab({
  title: ["J1-2 第一部分 气垫导轨验证牛顿第二定律", "J1-2 Part 1 Newton's second law on an air track"],
  goal: ["用光电门测滑块的加速度：总质量不变时验证 a 与拉力成正比，拉力不变时验证 a 与总质量成反比。",
         "Measure a glider's acceleration with light gates: with the total mass fixed, show a ∝ F; with the force fixed, show a ∝ 1/(total mass)."],
  scenes: [
    { id: "F", robot: true, name: ["改变拉力", "Vary the force"], hide: ["Mg", "Fhat"],
      problem: { title: ["机器人问题：直线模组的滑台推多大力才够快", "Robot problem: how much thrust does a linear-stage carriage need"],
                 text: ["直线模组的滑台要在 0.2 s 内加速到 0.3 m/s，要多大推力，取决于运动部分的总质量。先在几乎没有摩擦的气垫导轨上弄清楚“力、质量、加速度”的关系：总质量保持 320 g，把砝码从滑块移到砝码盘，改变拉力。",
                        "A linear-stage carriage must reach 0.3 m/s in 0.2 s; the thrust it needs depends on the moving mass. First pin down force, mass and acceleration on an almost frictionless air track: keep the total at 320 g and move weights from the glider to the hanger to change the force."] } },
    { id: "M", name: ["改变质量", "Vary the mass"], hide: ["mh", "k"],
      problem: { title: ["生活中的例子：购物车装得越满越难推快", "Everyday example: a full trolley is harder to speed up"],
                 text: ["推力一样，购物车装得越满，加速越慢。保持砝码盘 20 g 不变，在滑块上加砝码，测几次加速度。",
                        "With the same push, a fuller trolley speeds up more slowly. Keep the hanger at 20 g, load the glider and measure the acceleration a few times."] } },
  ],
  params: [
    { id: "mh", name: ["砝码盘连砝码 m", "Hanger with weights m"], min: 5, max: 40, step: 5, value: 10, unit: "g", digits: 0 },
    { id: "Mg", name: ["滑块连砝码 M", "Glider with weights M"], min: 200, max: 500, step: 50, value: 200, unit: "g", digits: 0 },
    { id: "k", name: ["你拟合的斜率 a/F", "Your fitted slope a/F"], min: 0, max: 5, step: 0.001, value: 0, unit: "kg⁻¹", digits: 3 },
    { id: "Fhat", name: ["你算出的 a·(M+m)", "Your a·(M+m)"], min: 0, max: 0.3, step: 0.0005, value: 0, unit: "N", digits: 4 },
  ],
  buttons: [{ id: "start", name: ["释放滑块", "Release"], primary: true }, { id: "reset", name: ["重置", "Reset"] },
            { id: "sweep", name: ["自动测一组", "Measure a whole series"] }, { id: "clear", name: ["清空记录", "Clear records"] }, { id: "submit", name: ["提交", "Submit"] }],
  legend: [{ color: "var(--blue)", name: ["测得的点", "measured"] }],
  tasks: [
    { id: "lin", robot: true, text: ["改变拉力：在 4 个以上不同的 m 下各测一次，作 a–F 图，把拟合直线的斜率调到“你拟合的斜率”，提交（与理论 1/(M+m) 相差 3% 以内）。",
                                     "Vary the force: measure at four or more values of m, plot a against F, set the slope of your fitted line and submit (within 3% of 1/(M+m))."],
      demo: { scene: "F", set: { k: 3.08 }, press: ["clear", "sweep", "submit"], wait: 1 } },
    { id: "inv", text: ["改变质量：在 3 个以上不同的 M 下各测一次，算 a·(M+m)，看它是否不变，把平均值调到“你算出的 a·(M+m)”，提交（与 mg 相差 3% 以内）。",
                        "Vary the mass: measure at three or more values of M, compute a·(M+m), see whether it stays the same, set its mean and submit (within 3% of mg)."],
      demo: { scene: "M", set: { Fhat: 0.193 }, press: ["clear", "sweep", "submit"], wait: 1 } },
  ],
  think: ["实验里 a·(M+m) 比 mg 略小，为什么？如果不把砝码从滑块移到砝码盘，而是另外加砝码，a–F 图还是直线吗？",
          "a·(M+m) comes out slightly below mg: why? If you added weights to the hanger instead of moving them from the glider, would a against F still be a straight line?"],

  reset(api, s) { s.x = 0; s.t1 = s.t2 = null; s.dt1 = s.dt2 = null; s.msg = s.msg || ""; },
  update(dt, api, s) {
    const a = acc_J12(api);
    s.x += 0.5 * a * dt * dt + Math.sqrt(2 * a * s.x) * dt;               // 由 v² = 2ax 推进（从静止释放）
    const v = (x) => Math.sqrt(2 * a * x);
    if (s.dt1 == null && s.x >= X0_J12 + D_J12) s.dt1 = r2_J12(D_J12 / v(X0_J12 + D_J12 / 2));
    if (s.dt2 == null && s.x >= X0_J12 + S_J12 + D_J12) {
      s.dt2 = r2_J12(D_J12 / v(X0_J12 + S_J12 + D_J12 / 2));
      save_J12(api.scene, api.scene === "F" ? api.p.mh : api.p.Mg, s.dt1, s.dt2, masses_J12(api));
      api.stop();
    }
  },
  action(id, api, s) {
    if (id === "clear") { runs_J12[api.scene].length = 0; s.msg = ""; }
    if (id === "sweep") {          // 按常用的一组设置各测一次（与逐次“释放滑块”得到的读数相同）
      const keys = api.scene === "F" ? [10, 15, 20, 25, 30] : [200, 250, 300, 350, 400];
      keys.forEach((k) => {
        const ms = api.scene === "F" ? { m: k / 1000, M: TOT_J12 - k / 1000 } : { m: 0.020, M: k / 1000 };
        const a = (ms.m * G_J12 - F0_J12) / (ms.M + ms.m + MP_J12), [t1, t2] = gates_J12(a);
        save_J12(api.scene, k, t1, t2, ms);
      });
      s.msg = api.T("已按一组常用设置各测一次。", "Measured once at each setting of a standard series.");
    }
    if (id !== "submit") return;
    const list = runs_J12[api.scene];
    if (api.scene === "F") {
      if (list.length < 4) { s.msg = api.T(`至少测 4 个不同的 m（现在 ${list.length} 个）。`, `Measure at least four values of m (now ${list.length}).`); return; }
      if (Math.abs(api.p.k * (TOT_J12) - 1) <= 0.03) { api.done("lin"); s.msg = api.T("对了：a 与 F 成正比，斜率是 1/(M+m)。", "Correct: a ∝ F with slope 1/(M+m)."); }
      else s.msg = api.T("斜率不对：用最小二乘或过原点拟合 a–F 的点。", "Slope off: fit the a–F points (least squares, or through the origin).");
    } else {
      if (list.length < 3) { s.msg = api.T(`至少测 3 个不同的 M（现在 ${list.length} 个）。`, `Measure at least three values of M (now ${list.length}).`); return; }
      if (Math.abs(api.p.Fhat / (0.020 * G_J12) - 1) <= 0.03) { api.done("inv"); s.msg = api.T("对了：a·(M+m) 基本不变，约等于 mg。", "Correct: a·(M+m) stays about the same, close to mg."); }
      else s.msg = api.T("不对：每次算 a·(M+m)，再取平均。", "Not quite: compute a·(M+m) for each run and take the mean.");
    }
  },
  results(api) {
    const out = {};
    runs_J12[api.scene].forEach((r, i) => { out[`a${i + 1}`] = r.a.toFixed(4); out[`F${i + 1}`] = r.F.toFixed(4); out[`M${i + 1}`] = (r.Mt * 1000).toFixed(0); });
    return out;
  },
  readouts(api, s) {
    const f = api.fmt, rows = [];
    rows.push([["Δt₁（光电门 1）", "Δt₁ (gate 1)"], s.dt1 == null ? "—" : f(s.dt1 * 1000, 2) + " ms"]);
    rows.push([["Δt₂（光电门 2）", "Δt₂ (gate 2)"], s.dt2 == null ? "—" : f(s.dt2 * 1000, 2) + " ms"]);
    if (s.dt2 != null) rows.push([["a = (v₂² − v₁²)/(2s)", "a = (v₂² − v₁²)/(2s)"], f(((D_J12 / s.dt2) ** 2 - (D_J12 / s.dt1) ** 2) / (2 * S_J12), 4) + " m/s²"]);
    const list = runs_J12[api.scene];
    rows.push([["已测", "Runs"], String(list.length)]);
    list.slice(-6).forEach((r) => rows.push([api.scene === "F" ? [`F = ${f(r.F, 4)} N`, `F = ${f(r.F, 4)} N`] : [`M + m = ${f(r.Mt * 1000, 0)} g`, `M + m = ${f(r.Mt * 1000, 0)} g`],
      `a = ${f(r.a, 4)} m/s²（${f(r.dt1 * 1000, 2)} / ${f(r.dt2 * 1000, 2)} ms）`]));
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api, s) {
    const { w, h } = api, css = api.css;
    const y = h * 0.34, x0 = w * 0.06, L = w * 0.78, ppm = L / 1.0;                  // 导轨长 1.0 m
    api.rect(x0, y, L, 14, "#cfd8dc", css("--ink"), 4);
    for (let k = 0; k < 40; k++) api.circle(x0 + 10 + k * (L - 20) / 39, y + 7, 1.5, css("--muted"));
    const g1 = x0 + (X0_J12 + 0.05) * ppm, g2 = g1 + S_J12 * ppm;
    [g1, g2].forEach((gx, i) => { api.rect(gx - 4, y - 46, 8, 40, css("--accent")); api.label(api.T(`光电门 ${i + 1}`, `gate ${i + 1}`), gx, y - 52, css("--muted"), 11, "center"); });
    const ms = masses_J12(api), gx = x0 + (0.05 + Math.min(s.x, 0.95)) * ppm;
    const gw = 70 + ms.M * 120;
    api.rect(gx - gw, y - 22, gw, 22, css("--blue"), css("--ink"), 5);
    api.rect(gx - 6, y - 38, 3, 16, css("--ink"));
    const px = x0 + L + 12, pyy = y + 2;
    api.circle(px, pyy, 12, null, css("--ink")); api.line(gx, y - 11, px, pyy - 12, css("--ink"), 1.2);
    const hang = Math.min(h * 0.55, pyy + 40 + s.x * ppm * 0.4);
    api.line(px + 12, pyy, px + 12, hang, css("--ink"), 1.2);
    api.rect(px + 2, hang, 20, 10 + ms.m * 400, css("--amber"), css("--ink"), 3);
    api.label(`M = ${api.fmt(ms.M * 1000, 0)} g   m = ${api.fmt(ms.m * 1000, 0)} g`, 12, 18, css("--muted"), 13);
    // 已测数据图
    const list = runs_J12[api.scene];
    if (list.length) {
      const pts = api.scene === "F" ? list.map((r) => [r.F, r.a]) : list.map((r) => [1 / r.Mt, r.a]);
      const o = api.plot(w * 0.1, h * 0.62, w * 0.8, h * 0.3, [{ pts: [], color: css("--blue") }],
        { xmin: 0, ymin: 0, xmax: api.scene === "F" ? 0.42 : 5, ymax: 1.3, xlabel: api.scene === "F" ? "F / N" : "1/(M+m) / kg⁻¹", ylabel: "a / (m/s²)" });
      pts.forEach((p) => api.circle(o.X(p[0]), o.Y(p[1]), 5, css("--blue")));
    }
  },
});
