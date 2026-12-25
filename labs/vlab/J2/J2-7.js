// J2-7 静电场描绘（第 207 轮新写；用稳恒电流场模拟静电场）。
// 导电纸上两种电极，电极间加 10.00 V，探针读电位到 0.01 V。
// 同轴电极：内半径 a = 1.00 cm（10 V），外半径 b = 7.00 cm（0 V），V(r) = 10·ln(b/r)/ln(b/a)。
// 两平行圆柱电极（圆心 x = ±4.00 cm，半径 0.50 cm，左 10 V、右 0 V）：按等效线电荷，V = 5 + 5·ln(r_R/r_L)/ln((2d − ρ)/ρ)。
const A_J27 = 1, B_J27 = 7, D_J27 = 4, RHO_J27 = 0.5;
function V_J27(sc, x, y) {
  if (sc === "coax") { const r = Math.hypot(x, y); if (r <= A_J27) return 10; if (r >= B_J27) return 0; return 10 * Math.log(B_J27 / r) / Math.log(B_J27 / A_J27); }
  const rl = Math.hypot(x + D_J27, y), rr = Math.hypot(x - D_J27, y);
  if (rl <= RHO_J27) return 10; if (rr <= RHO_J27) return 0;
  return Math.max(0, Math.min(10, 5 + 5 * Math.log(rr / rl) / Math.log((2 * D_J27 - RHO_J27) / RHO_J27)));
}
const rd2_J27 = (v) => Math.round(v * 100) / 100;
const pts_J27 = { coax: [], two: [] };
function trace_J27(sc, lev, n) {                // 沿等势线取 n 个点（演示“描一条”用）
  const out = [];
  for (let k = 0; k < n; k++) {
    const ang = 2 * Math.PI * k / n;
    let lo = sc === "coax" ? A_J27 : 0.05, hi = sc === "coax" ? B_J27 : 7.9;
    const cx = sc === "coax" ? 0 : (lev > 5 ? -D_J27 : D_J27);
    const f = (r) => V_J27(sc, cx + r * Math.cos(ang), r * Math.sin(ang)) - lev;
    if (f(lo) * f(hi) > 0) continue;
    for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; if (f(lo) * f(m) <= 0) hi = m; else lo = m; }
    const r = (lo + hi) / 2, q = (v) => Math.round(v * 50) / 50;
    out.push([q(cx + r * Math.cos(ang)), q(r * Math.sin(ang))]);
  }
  return out;
}

WQ.lab({
  title: ["J2-7 静电场描绘", "J2-7 Mapping an electrostatic field"],
  goal: ["用导电纸上的电流场模拟静电场，用探针找等势点，描出等势线，与同轴电极的理论公式比较，画出电场线。",
         "Simulate an electrostatic field with the current field on conductive paper, find equipotential points with a probe, draw equipotentials, compare with the coaxial formula and sketch field lines."],
  scenes: [
    { id: "coax", name: ["同轴电极", "Coaxial electrodes"],
      problem: { title: ["生活中的例子：同轴电缆", "Everyday example: a coaxial cable"],
                 text: ["电视、网络用的同轴电缆，内芯和外层屏蔽之间的电场就是同轴电极的电场。", "The field between the core and shield of a TV or network coaxial cable is the field of coaxial electrodes."] } },
    { id: "two", robot: true, name: ["两平行电极（电容式接近传感器）", "Two parallel electrodes (capacitive proximity sensor)"],
      problem: { title: ["机器人问题：协作机器人的电容式接近皮肤", "Robot problem: a cobot's capacitive proximity skin"],
                 text: ["协作机器人外壳上贴着电容式接近传感器：两块电极之间的电场伸到外面，人手靠近时电容变化，机器人就减速。描出两电极之间的等势线，看电场伸到哪里。",
                        "A cobot's shell carries capacitive proximity sensors: the field between two electrodes reaches outward, a hand changes the capacitance and the robot slows. Map the equipotentials between the electrodes to see where the field reaches."] } },
  ],
  params: [
    { id: "x", name: ["探针 x", "Probe x"], min: -8, max: 8, step: 0.02, value: 2, unit: "cm", digits: 2 },
    { id: "y", name: ["探针 y", "Probe y"], min: -8, max: 8, step: 0.02, value: 0, unit: "cm", digits: 2 },
    { id: "rin", name: ["你量出的 6 V 等势线半径", "Your radius of the 6 V line"], min: 0, max: 7, step: 0.01, value: 0, unit: "cm", digits: 2 },
  ],
  buttons: [{ id: "rec", name: ["记录这个点", "Record this point"], primary: true }, { id: "sweep", name: ["自动描等势线", "Trace equipotentials"] },
            { id: "clear", name: ["清空", "Clear"] }, { id: "submit", name: ["提交半径", "Submit radius"] }],
  tasks: [
    { id: "line", text: ["同轴：移动探针找电位 6.00 V（相差 0.05 V 以内）的点，至少记 8 个，连成等势线。", "Coaxial: move the probe to points at 6.00 V (within 0.05 V), record at least 8 and join them into an equipotential."],
      demo: { scene: "coax", press: ["clear", "sweep"], wait: 1 } },
    { id: "r", text: ["同轴：由记下的点算出 6 V 等势线的平均半径，与 r = b(a/b)^{V/V0} 比较，提交量出的半径（相差 2% 以内）。", "Coaxial: compute the mean radius of the 6 V line from your points, compare with r = b(a/b)^{V/V0}, and submit your measured radius (within 2%)."],
      demo: { scene: "coax", set: { rin: 2.18 }, press: ["sweep", "submit"], wait: 1 } },
    { id: "two", robot: true, text: ["两平行电极：描出 3 V 和 7 V 两条等势线（每条至少 6 个点），再按“电场线与等势线垂直”画几条电场线。", "Two electrodes: map the 3 V and 7 V equipotentials (at least 6 points each), then sketch field lines crossing them at right angles."],
      demo: { scene: "two", press: ["clear", "sweep"], wait: 1 } },
  ],
  think: ["为什么可以用稳恒电流场模拟静电场？导电纸不均匀会让等势线怎样变形？同轴电极中，电场强度随 r 怎样变？", "Why can a steady current field stand in for an electrostatic one? How would uneven paper distort the lines? How does the field strength vary with r between coaxial electrodes?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const sc = api.scene, P = pts_J27[sc];
    if (id === "clear") { pts_J27[sc] = []; s.msg = ""; }
    if (id === "rec") P.push([api.p.x, api.p.y, rd2_J27(V_J27(sc, api.p.x, api.p.y))]);
    if (id === "sweep") (sc === "coax" ? [6] : [3, 7]).forEach((lev) => trace_J27(sc, lev, sc === "coax" ? 10 : 8).forEach(([x, y]) => pts_J27[sc].push([x, y, rd2_J27(V_J27(sc, x, y))])));
    const near = (lev) => pts_J27[sc].filter((q) => Math.abs(q[2] - lev) <= 0.05).length;
    if (sc === "coax" && near(6) >= 8) api.done("line");
    if (sc === "two" && near(3) >= 6 && near(7) >= 6) api.done("two");
    if (id === "submit") {
      if (sc !== "coax" || near(6) < 8) { s.msg = api.T("先在同轴电极上描出 6 V 等势线。", "Map the 6 V line on the coaxial electrodes first."); return; }
      const r = B_J27 * Math.pow(A_J27 / B_J27, 0.6);
      if (Math.abs(api.p.rin / r - 1) <= 0.02) { api.done("r"); s.msg = api.T(`对了（理论 ${r.toFixed(2)} cm）。`, `Correct (theory ${r.toFixed(2)} cm).`); }
      else s.msg = api.T("不对：半径 = √(x² + y²) 的平均。", "Not quite: radius = mean of √(x² + y²).");
    }
  },
  results(api) { const o = {}; pts_J27[api.scene].slice(-16).forEach(([x, y, v], i) => { o[`x${i + 1}`] = x.toFixed(2); o[`y${i + 1}`] = y.toFixed(2); o[`v${i + 1}`] = v.toFixed(2); }); return o; },
  readouts(api, s) {
    const v = rd2_J27(V_J27(api.scene, api.p.x, api.p.y)), P = pts_J27[api.scene];
    const rows = [[["探针电位", "Probe potential"], `${v.toFixed(2)} V`], [["探针位置", "Probe at"], `(${api.p.x.toFixed(2)}, ${api.p.y.toFixed(2)}) cm`], [["已记录的点", "Points recorded"], String(P.length)]];
    if (api.scene === "coax" && P.length) rows.push([["记下的点到圆心的距离", "Distances from centre"], P.slice(-8).map((q) => Math.hypot(q[0], q[1]).toFixed(2)).join(" ") + " cm"]);
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api) {
    const { w, h } = api, css = api.css, sc = api.scene, sz = Math.min(w * 0.62, h * 0.9), u = sz / 17, cx = w * 0.36, cy = h * 0.5;
    const P = (x, y) => [cx + x * u, cy - y * u];
    api.rect(cx - 8.5 * u, cy - 8.5 * u, 17 * u, 17 * u, "#f5f0e6", css("--line"), 2);
    for (let g = -8; g <= 8; g++) { api.line(...P(g, -8.5), ...P(g, 8.5), "rgba(0,0,0,0.06)", 1); api.line(...P(-8.5, g), ...P(8.5, g), "rgba(0,0,0,0.06)", 1); }
    if (sc === "coax") { api.circle(cx, cy, B_J27 * u, null, "#455a64"); api.circle(cx, cy, A_J27 * u, "#b87333", css("--ink")); api.label("10 V", cx, cy + 4, "#fff", 11, "center"); api.label("0 V", cx + B_J27 * u * 0.72, cy - B_J27 * u * 0.72, css("--muted"), 12); }
    else { api.circle(...P(-D_J27, 0), RHO_J27 * u, "#b87333", css("--ink")); api.circle(...P(D_J27, 0), RHO_J27 * u, "#78909c", css("--ink")); api.label("10 V", ...P(-D_J27 - 0.4, 1), css("--ink"), 12); api.label("0 V", ...P(D_J27 - 0.3, 1), css("--ink"), 12); }
    pts_J27[sc].forEach(([x, y, v]) => api.circle(...P(x, y), 3.5, v > 5 ? css("--red") : css("--accent")));
    const q = P(api.p.x, api.p.y); api.line(q[0] - 10, q[1], q[0] + 10, q[1], css("--ink"), 1.5); api.line(q[0], q[1] - 10, q[0], q[1] + 10, css("--ink"), 1.5);
    api.label(`${rd2_J27(V_J27(sc, api.p.x, api.p.y)).toFixed(2)} V`, q[0] + 12, q[1] - 8, css("--ink"), 12);
  },
});
