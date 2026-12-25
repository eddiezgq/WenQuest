// M2-2 平面连杆机构运动分析（第 207 轮新写；参考缝纫机挑线机构网页实验的四杆机构）。
// 铰链四杆机构：机架 AD = d（A 在原点，D 在 (d, 0)），曲柄 AB = a，连杆 BC = b，摇杆 DC = c，取 C 在上方的装配。
// 读数：曲柄存在条件（格拉霍夫）、摇杆摆角 ψ、极位夹角 θ、行程速比系数 K = (180° + θ)/(180° − θ)、最小传动角 γmin。
// 曲柄不能整周转时，曲柄在能装配的范围内来回摆。
const fb_M22 = (a, b, c, d, phi) => {        // 返回 B、C 坐标，装不上返回 null
  const r = phi * Math.PI / 180, B = [a * Math.cos(r), a * Math.sin(r)];
  const dx = d - B[0], dy = -B[1], e = Math.hypot(dx, dy);
  if (e > b + c || e < Math.abs(b - c) || e < 1e-9) return null;
  const x = (b * b - c * c + e * e) / (2 * e), y = Math.sqrt(Math.max(0, b * b - x * x));
  const ux = dx / e, uy = dy / e;
  const C = [B[0] + x * ux - y * uy, B[1] + x * uy + y * ux];
  return { B, C };                           // 固定装配分支（φ = 0 时 C 在机架上方），运动中不换分支
};
const psi_M22 = (d, C) => Math.atan2(C[1], C[0] - d) * 180 / Math.PI;
const gamma_M22 = (b, c, B, C, d) => {
  const BD = Math.hypot(B[0] - d, B[1]), k = (b * b + c * c - BD * BD) / (2 * b * c);
  const g = Math.acos(Math.max(-1, Math.min(1, k))) * 180 / Math.PI;
  return Math.min(g, 180 - g);
};
function analyse_M22(a, b, c, d) {
  const L = [a, b, c, d].slice().sort((x, y) => x - y), grashof = L[0] + L[3] <= L[1] + L[2] + 1e-9;
  const type = !grashof ? "rocker2" : d === L[0] ? "crank2" : a === L[0] ? "crankrocker" : b === L[0] ? "rocker2" : "rocker2";
  const full = grashof && (a === L[0] || d === L[0]);
  const curve = [];
  let prev = null;
  for (let f = 0; f < 360; f += 1) {
    const q = fb_M22(a, b, c, d, f);
    if (!q) { curve.push(null); prev = null; continue; }
    let ps = psi_M22(d, q.C);
    if (prev != null) { while (ps - prev > 180) ps -= 360; while (ps - prev < -180) ps += 360; }
    prev = ps; curve.push([f, ps, gamma_M22(b, c, q.B, q.C, d)]);
  }
  const ok = curve.filter(Boolean);
  const out = { type, full, curve, feasible: ok.map((p) => p[0]) };
  if (!ok.length) return out;
  out.gmin = Math.min(...ok.map((p) => p[2]));
  if (type === "crankrocker" && b !== a) {
    const beta = (AC) => Math.acos((AC * AC + d * d - c * c) / (2 * AC * d)) * 180 / Math.PI;
    const b2 = beta(b + a), b1 = beta(b - a);
    out.theta = Math.abs(b1 - b2);
    out.K = (180 + out.theta) / (180 - out.theta);
    const ps = (AC, bb) => { const r = bb * Math.PI / 180; return psi_M22(d, [AC * Math.cos(r), AC * Math.sin(r)]); };
    out.swing = Math.abs(ps(b + a, b2) - ps(b - a, b1));
  }
  return out;
}
const TYPE_M22 = { crankrocker: ["曲柄摇杆机构", "Crank-rocker"], crank2: ["双曲柄机构", "Double crank"], rocker2: ["双摇杆机构（曲柄不能整周转）", "Double rocker (no full-turning crank)"] };

WQ.lab({
  title: ["M2-2 平面连杆机构运动分析", "M2-2 Kinematic analysis of planar linkages"],
  goal: ["改变铰链四杆机构的杆长，判断有没有曲柄，测摇杆摆角、极位夹角、行程速比系数和最小传动角，按要求设计杆长。",
         "Change the link lengths of a four-bar linkage, decide whether it has a crank, measure the rocker swing, the crank angle between limit positions, the time ratio and the minimum transmission angle, and design lengths to a specification."],
  scenes: [
    { id: "robot", robot: true, name: ["送料摆杆", "Feeder rocker"],
      problem: { title: ["机器人问题：上下料工位的摆动送料杆", "Robot problem: a swinging feeder at a loading station"],
                 text: ["机器人上下料工位用一台匀速电机带四杆机构，摇杆把零件推到机器人抓取点。要求：摇杆摆角 40° ± 1°；回程比推程快，行程速比系数 K ≥ 1.20；推起来省力，最小传动角 γmin ≥ 40°。",
                        "A loading station uses a constant-speed motor and a four-bar linkage; the rocker pushes parts to the robot's pick point. Required: rocker swing 40° ± 1°; faster return, time ratio K ≥ 1.20; minimum transmission angle γmin ≥ 40°."] } },
    { id: "life", name: ["惯性筛", "Shaker screen"],
      problem: { title: ["生活中的例子：惯性筛的双曲柄机构", "Everyday example: the double crank of a shaker screen"],
                 text: ["筛砂、筛米的惯性筛靠双曲柄机构：主动曲柄匀速转，从动曲柄忽快忽慢，筛子的加速度变化大，砂粒就被筛开。", "A shaker screen for sand or rice uses a double crank: the driver turns steadily, the follower speeds up and slows down, and the varying acceleration sorts the grains."] } },
  ],
  params: [
    { id: "a", name: ["曲柄 AB = a", "Crank AB = a"], min: 20, max: 80, step: 5, value: 40, unit: "mm", digits: 0 },
    { id: "b", name: ["连杆 BC = b", "Coupler BC = b"], min: 40, max: 180, step: 5, value: 120, unit: "mm", digits: 0 },
    { id: "c", name: ["摇杆 DC = c", "Rocker DC = c"], min: 40, max: 180, step: 5, value: 80, unit: "mm", digits: 0 },
    { id: "d", name: ["机架 AD = d", "Ground AD = d"], min: 30, max: 180, step: 5, value: 110, unit: "mm", digits: 0 },
    { id: "Kin", name: ["你算出的 K", "Your K"], min: 1, max: 2, step: 0.001, value: 1, unit: "", digits: 3 },
  ],
  buttons: [{ id: "start", name: ["转动曲柄", "Turn the crank"], primary: true }, { id: "reset", name: ["停", "Stop"] }, { id: "submit", name: ["提交 K", "Submit K"] }],
  tasks: [
    { id: "K", robot: true, text: ["按默认杆长（40、120、80、110 mm），用极位时 AC = b − a、b + a 的两个三角形算出极位夹角 θ 和 K，调到“你算出的 K”提交（相差 1% 以内）。转动曲柄，对照右图的急回。",
                                   "With the default lengths (40, 120, 80, 110 mm), use the two triangles at the limit positions (AC = b − a and b + a) to compute θ and K, set K and submit (within 1%). Turn the crank and compare with the quick return in the graph."],
      demo: { scene: "robot", set: { a: 40, b: 120, c: 80, d: 110, Kin: 1.241 }, press: ["submit"], wait: 1 } },
    { id: "design", robot: true, text: ["调杆长，满足送料杆的三项要求（摆角 40° ± 1°、K ≥ 1.20、γmin ≥ 40°），然后转动曲柄。", "Adjust the lengths to meet the feeder's three requirements (swing 40° ± 1°, K ≥ 1.20, γmin ≥ 40°), then turn the crank."],
      demo: { scene: "robot", set: { a: 40, b: 100, c: 125, d: 130 }, press: ["start"], wait: 2 } },
    { id: "crank2", text: ["惯性筛：把机构调成双曲柄机构并转动，观察从动曲柄的角速度比（右下图）。", "Shaker screen: make it a double crank, turn it, and watch the follower's speed ratio (lower graph)."],
      demo: { scene: "life", set: { a: 70, b: 100, c: 90, d: 40 }, press: ["start"], wait: 2 } },
  ],
  think: ["为什么要求传动角大于 40°？死点出现在什么位置，怎样让机构顺利通过死点？", "Why should the transmission angle exceed 40°? Where are the dead points, and how does a machine get through them?"],

  reset(api, s) { s.phi = 0; s.dir = 1; s.msg = s.msg || ""; s.turned = 0; },
  start(api, s) { const A = analyse_M22(api.p.a, api.p.b, api.p.c, api.p.d); s.phi = A.feasible.length ? A.feasible[0] : 0; s.turned = 0; },
  change(api, s) { s.msg = ""; },
  update(dt, api, s) {
    const { a, b, c, d } = api.p, A = analyse_M22(a, b, c, d);
    if (!A.feasible.length) { s.msg = api.T("这组杆长装不起来。", "These lengths cannot be assembled."); api.stop(); return; }
    const step = 120 * dt;
    if (A.full) s.phi = (s.phi + step) % 360;
    else {
      let n = s.phi + s.dir * step;
      if (!fb_M22(a, b, c, d, n)) { s.dir = -s.dir; n = s.phi; }
      s.phi = n;
    }
    s.turned += step;
    if (s.turned >= 360) {
      if (api.scene === "robot" && A.type === "crankrocker" && Math.abs(A.swing - 40) <= 1 && A.K >= 1.2 && A.gmin >= 40) api.done("design");
      if (api.scene === "life" && A.type === "crank2") api.done("crank2");
    }
  },
  action(id, api, s) {
    if (id !== "submit") return;
    const A = analyse_M22(api.p.a, api.p.b, api.p.c, api.p.d);
    if (A.type !== "crankrocker") { s.msg = api.T("现在不是曲柄摇杆机构，没有急回的 K。", "This is not a crank-rocker, so K is undefined."); return; }
    if (api.p.a === 40 && api.p.b === 120 && api.p.c === 80 && api.p.d === 110 && Math.abs(api.p.Kin / A.K - 1) <= 0.01) { api.done("K"); s.msg = api.T("对了。", "Correct."); }
    else if (Math.abs(api.p.Kin / A.K - 1) <= 0.01) s.msg = api.T("算得对；任务要求按默认杆长算。", "Correct, but the task asks for the default lengths.");
    else s.msg = api.T("不对：cos∠DAC = (AC² + d² − c²)/(2·AC·d)，θ = 两个角之差，K = (180° + θ)/(180° − θ)。", "Not quite: cos∠DAC = (AC² + d² − c²)/(2·AC·d), θ = difference of the two angles, K = (180° + θ)/(180° − θ).");
  },
  results(api) {
    const A = analyse_M22(api.p.a, api.p.b, api.p.c, api.p.d), f = (v, n) => (v == null ? "" : v.toFixed(n));
    return { a: api.p.a, b: api.p.b, c: api.p.c, d: api.p.d, type: api.T(...TYPE_M22[A.type]), swing: f(A.swing, 1), theta: f(A.theta, 1), K: f(A.K, 3), gmin: f(A.gmin, 1) };
  },
  readouts(api, s) {
    const { a, b, c, d } = api.p, A = analyse_M22(a, b, c, d), f = api.fmt;
    const L = [a, b, c, d].slice().sort((x, y) => x - y);
    const rows = [[["最短 + 最长 / 其余两杆之和", "Shortest + longest / sum of the others"], `${L[0] + L[3]} / ${L[1] + L[2]} mm`],
                  [["机构类型", "Type"], api.T(...TYPE_M22[A.type])]];
    if (A.swing != null) rows.push([["摇杆摆角 ψ", "Rocker swing ψ"], f(A.swing, 1) + "°"], [["极位夹角 θ", "Crank angle between limits θ"], f(A.theta, 1) + "°"]);
    if (A.gmin != null) rows.push([["最小传动角 γmin", "Min. transmission angle γmin"], f(A.gmin, 1) + "°"]);
    const q = fb_M22(a, b, c, d, s.phi || 0);
    if (q) rows.push([["曲柄转角 φ / 当前传动角 γ", "Crank angle φ / current γ"], `${f(((s.phi % 360) + 360) % 360, 0)}° / ${f(gamma_M22(b, c, q.B, q.C, d), 1)}°`]);
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api, s) {
    const { w, h } = api, css = api.css, { a, b, c, d } = api.p, A = analyse_M22(a, b, c, d);
    let x0 = 0, x1 = d, y0 = 0, y1 = 0;
    for (let f = 0; f < 360; f += 10) { const r = fb_M22(a, b, c, d, f); if (!r) continue; [r.B, r.C].forEach((p) => { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }); }
    const sc = Math.min(w * 0.46 / (x1 - x0 + 20), h * 0.8 / (y1 - y0 + 30));
    const ox = w * 0.03 + (10 - x0) * sc, oy = h * 0.1 + (y1 + 15) * sc, P = (q) => [ox + q[0] * sc, oy - q[1] * sc];
    api.line(ox - 20, oy + 10, ox + d * sc + 20, oy + 10, css("--line"), 1);
    const phi = A.feasible.length && !fb_M22(a, b, c, d, s.phi || 0) ? A.feasible[0] : (s.phi || 0);
    const q = fb_M22(a, b, c, d, phi);
    // 摇杆的两个极位（曲柄摇杆）
    if (A.swing != null) {
      const beta = (AC) => Math.acos((AC * AC + d * d - c * c) / (2 * AC * d));
      [[b + a, beta(b + a)], [b - a, beta(b - a)]].forEach(([AC, bb]) => {
        const C = [AC * Math.cos(bb), AC * Math.sin(bb)];
        api.line(...P([0, 0]), ...P(C), css("--muted"), 1); api.line(...P([d, 0]), ...P(C), css("--muted"), 1);
      });
    }
    if (q) {
      // 连杆点轨迹（BC 中点）
      const ctx = api.ctx; ctx.strokeStyle = "rgba(120,144,156,0.6)"; ctx.lineWidth = 1; ctx.beginPath(); let first = true;
      for (let f = 0; f <= 360; f += 3) { const r = fb_M22(a, b, c, d, f); if (!r) { first = true; continue; } const m = P([(r.B[0] + r.C[0]) / 2, (r.B[1] + r.C[1]) / 2]); if (first) { ctx.moveTo(...m); first = false; } else ctx.lineTo(...m); }
      ctx.stroke();
      api.line(...P([0, 0]), ...P(q.B), css("--red"), 5);
      api.line(...P(q.B), ...P(q.C), css("--accent"), 5);
      api.line(...P([d, 0]), ...P(q.C), "#2e7d32", 5);
      [[0, 0], [d, 0], q.B, q.C].forEach((p) => api.circle(...P(p), 5, css("--panel"), css("--ink")));
      ["A", "D", "B", "C"].forEach((n, i) => { const p = P([[0, 0], [d, 0], q.B, q.C][i]); api.label(n, p[0] + 8, p[1] - 8, css("--ink"), 13); });
    }
    // 曲线：ψ(φ) 与 ω3/ω1
    const pts = A.curve.filter(Boolean), px = w * 0.56, pw = w * 0.4;
    const ps = pts.map((p) => [p[0], p[1]]);
    const ymin = ps.length ? Math.floor(Math.min(...ps.map((p) => p[1])) / 10) * 10 - 10 : 0, ymax = ps.length ? Math.ceil(Math.max(...ps.map((p) => p[1])) / 10) * 10 + 10 : 180;
    const o1 = api.plot(px, h * 0.06, pw, h * 0.36, [{ pts: ps, color: "#2e7d32" }], { xmin: 0, xmax: 360, ymin, ymax, xlabel: api.T("曲柄转角 φ / °", "crank angle φ / °"), ylabel: api.T("摇杆角 ψ / °", "rocker angle ψ / °") });
    const om = []; for (let i = 1; i < pts.length; i++) if (pts[i][0] - pts[i - 1][0] === 1) om.push([pts[i][0], pts[i][1] - pts[i - 1][1]]);
    const om3 = Math.max(0.5, Math.ceil(Math.max(...om.map((p) => Math.abs(p[1])), 0) * 2.4) / 2);
    const o2 = api.plot(px, h * 0.56, pw, h * 0.34, [{ pts: om, color: css("--accent") }], { xmin: 0, xmax: 360, ymin: -om3, ymax: om3, xlabel: "φ / °", ylabel: api.T("角速度比 ω₃/ω₁", "speed ratio ω₃/ω₁") });
    [0, 90, 180, 270].forEach((v) => { api.label(String(v), o1.X(v), h * 0.42 + 14, css("--muted"), 10, "center"); api.label(String(v), o2.X(v), h * 0.9 + 14, css("--muted"), 10, "center"); });
    [ymin, ymax].forEach((v) => api.label(String(v), px - 4, o1.Y(v) + 4, css("--muted"), 10, "right"));
    [-om3, 0, om3].forEach((v) => api.label(String(v), px - 4, o2.Y(v) + 4, css("--muted"), 10, "right"));
    if (q) { api.line(o1.X(((phi % 360) + 360) % 360), h * 0.06, o1.X(((phi % 360) + 360) % 360), h * 0.42, css("--red"), 1); }
  },
});
