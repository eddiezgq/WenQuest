// M7-3 CAM 刀路生成（第 207 轮新写）。对标 CAM 软件的型腔铣与曲面精加工：行切（往复）与环切两种策略、行距、刀具与内圆角、球头刀残留高度。
// 残料用 0.25 mm 网格统计：刀心沿刀路每 0.25 mm 盖一个刀具圆，型腔里没被盖到的格子就是残料。进给 F = 800 mm/min（示例值）。
// 球头刀残留高度 h = R − √(R² − (s/2)²)，h ≤ 0.010 mm 时 s ≤ 2√(2Rh − h²)。
// 割草机器人：割幅 0.5 m，定位误差 ±0.05 m，最坏情况相邻两趟各往外偏，不漏割要 s + 2e ≤ 割幅。
const PK_M73 = { bench: { W: 60, H: 40, R: 6 }, robot: { W: 50, H: 30, R: 4 } }, F_M73 = 800, RES_M73 = 0.25;
function rrLoop_M73(A, B, Rc) {                               // 圆角矩形一圈（中心在原点，半宽 A、半高 B、圆角 Rc），逆时针，从右边中点出发
  const pts = [], arc = (cx, cy, t0) => { if (Rc <= 1e-9) { pts.push([cx, cy]); return; } for (let k = 0; k <= 12; k++) { const t = t0 + Math.PI / 2 * k / 12; pts.push([cx + Rc * Math.cos(t), cy + Rc * Math.sin(t)]); } };
  pts.push([A, 0]); arc(A - Rc, B - Rc, 0); arc(-(A - Rc), B - Rc, Math.PI / 2); arc(-(A - Rc), -(B - Rc), Math.PI); arc(A - Rc, -(B - Rc), 1.5 * Math.PI); pts.push([A, 0]); return pts; }
function paths_M73(pk, r, s, strat) {
  const { W, H, R } = pk, out = [];
  if (strat === 0) {                                          // 行切：沿 X 往复，最后沿边光一圈
    const A = W / 2 - r, B = H / 2 - r, Rc = Math.max(R - r, 0), ys = []; for (let y = -B; y < B - 1e-9; y += s) ys.push(y); ys.push(B);
    const xm = (y) => { const yy = Math.abs(y) - (B - Rc); return yy <= 0 ? A : (A - Rc) + Math.sqrt(Math.max(0, Rc * Rc - yy * yy)); };
    ys.forEach((y, i) => { const x = xm(y), a = [i % 2 ? x : -x, y], b = [i % 2 ? -x : x, y]; out.push(a, b); });
    rrLoop_M73(A, B, Rc).forEach((q) => out.push(q));
  } else {                                                    // 环切：由外向里一圈圈偏移
    for (let d = r; ; d += s) { const A = W / 2 - d, B = H / 2 - d; if (A <= 0 || B < 0) break; rrLoop_M73(A, Math.max(B, 0), Math.min(Math.max(R - d, 0), Math.max(B, 0))).forEach((q) => out.push(q)); }
  }
  return out;
}
function inPk_M73(pk, x, y) { const qx = Math.abs(x) - (pk.W / 2 - pk.R), qy = Math.abs(y) - (pk.H / 2 - pk.R); return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - pk.R < 0; }
function sim_M73(pk, r, s, strat) {
  const path = paths_M73(pk, r, s, strat), nx = Math.round(pk.W / RES_M73), ny = Math.round(pk.H / RES_M73), cov = new Uint8Array(nx * ny), rr = Math.ceil(r / RES_M73);
  const stamp = (x, y) => { const ci = Math.floor((x + pk.W / 2) / RES_M73), cj = Math.floor((y + pk.H / 2) / RES_M73);
    for (let dj = -rr; dj <= rr; dj++) for (let di = -rr; di <= rr; di++) { const i = ci + di, j = cj + dj; if (i < 0 || j < 0 || i >= nx || j >= ny) continue; const cx = -pk.W / 2 + (i + 0.5) * RES_M73 - x, cy = -pk.H / 2 + (j + 0.5) * RES_M73 - y; if (cx * cx + cy * cy <= r * r + 1e-9) cov[j * nx + i] = 1; } };
  let len = 0; for (let k = 0; k < path.length; k++) { if (k) { const a = path[k - 1], b = path[k], L = Math.hypot(b[0] - a[0], b[1] - a[1]); len += L; const n = Math.max(1, Math.ceil(L / RES_M73)); for (let t = 0; t <= n; t++) stamp(a[0] + (b[0] - a[0]) * t / n, a[1] + (b[1] - a[1]) * t / n); } else stamp(path[0][0], path[0][1]); }
  const left = []; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const x = -pk.W / 2 + (i + 0.5) * RES_M73, y = -pk.H / 2 + (j + 0.5) * RES_M73; if (inPk_M73(pk, x, y) && !cov[j * nx + i]) left.push([x, y]); }
  return { path, len, t: len / F_M73 * 60, left, area: left.length * RES_M73 * RES_M73 };
}
let MAXSO_M73 = null;                                           // 环切无残料的最大行距（%），第一次提交时扫描求出（10%–100% 逐个仿真）
const maxso_M73 = () => { if (MAXSO_M73 == null) { MAXSO_M73 = 0; for (let p = 100; p >= 10; p--) if (sim_M73(PK_M73.bench, 5, 10 * p / 100, 1).area === 0) { MAXSO_M73 = p; break; } } return MAXSO_M73; };
const FAST_M73 = (() => { const a = sim_M73(PK_M73.bench, 5, 5, 0), b = sim_M73(PK_M73.bench, 5, 5, 1); return a.len <= b.len ? 0 : 1; })();
const TOOL_M73 = [12, 10, 8, 6].find((D) => sim_M73(PK_M73.robot, D / 2, D / 2, 1).area === 0 && sim_M73(PK_M73.robot, D / 2, D / 2, 0).area === 0);
const SMAX_M73 = 2 * Math.sqrt(2 * 5 * 0.01 - 0.01 * 0.01);
const scal_M73 = (s) => 5 - Math.sqrt(25 - (s / 2) ** 2);
const OVMIN_M73 = (1 - (0.5 - 2 * 0.05) / 0.5) * 100;
const st_M73 = { runs: [] };

WQ.lab({
  title: ["M7-3 CAM 刀路生成", "M7-3 Generating CAM toolpaths"],
  goal: ["用 CAM 生成型腔的行切、环切刀路，比较路程和时间、看残料；按内圆角选刀；按残留高度定球头刀行距；割草机器人的覆盖路径也是同一道题。",
         "Generate zigzag and offset pocket toolpaths, compare length, time and leftover stock; choose a cutter for the inner corner radius; set a ball-mill stepover from the scallop height; a mowing robot's coverage path is the same problem."],
  scenes: [
    { id: "bench", name: ["型腔：行切与环切", "Pocket: zigzag and offset"], hide: ["D", "s", "ov"],
      problem: { title: ["实验台：60 × 40 型腔，四角 R6，Φ10 立铣刀", "Test rig: a 60 × 40 pocket, R6 corners, Φ10 end mill"],
                 text: ["分别用行切（往复，最后沿边光一圈）和环切（由外向里偏移）生成刀路，看路程、时间和残料（橙色）。行距用刀具直径的百分比表示。", "Generate zigzag (back and forth, then one pass round the wall) and offset (inward rings) paths and compare length, time and leftover stock (orange). Stepover is a percentage of the cutter diameter."] } },
    { id: "robot", robot: true, name: ["关节壳体型腔选刀", "Choosing a cutter for a joint-housing pocket"], hide: ["s", "ov"],
      problem: { title: ["机器人问题：型腔四角是 R4", "Robot problem: the pocket corners are R4"],
                 text: ["关节壳体里装驱动板的型腔 50 × 30，四角 R4。刀越粗越快，但刀具半径大于内圆角就清不干净角。选能一次清干净的最粗的刀。", "The drive-board pocket in a joint housing is 50 × 30 with R4 corners. A bigger cutter is faster, but one whose radius exceeds the corner radius leaves the corners uncut. Choose the largest cutter that clears it."] } },
    { id: "ball", robot: true, name: ["外壳曲面精加工", "Finishing a housing surface"], hide: ["strat", "so", "D", "ov"],
      problem: { title: ["机器人问题：外壳曲面要光到 0.01", "Robot problem: the housing surface must be within 0.01"],
                 text: ["协作机器人外壳曲面用 Φ10 球头刀精加工，两刀之间留下的残留高度不能超过 0.010 mm。行距越小越光，但时间越长。行距最大取多少？", "A cobot housing surface is finished with a Φ10 ball mill; the scallop between passes must not exceed 0.010 mm. Smaller stepover is smoother but slower. What is the largest stepover?"] } },
    { id: "life", name: ["割草机器人的路线", "A mowing robot's route"], hide: ["strat", "so", "D", "s"],
      problem: { title: ["生活中的例子：割草机器人也在“行切”", "Everyday example: a mowing robot zigzags too"],
                 text: ["10 × 6 m 的草坪，割草机器人割幅 0.5 m，定位误差 ±0.05 m。相邻两趟要重叠多少，最坏情况也不漏割？", "A 10 × 6 m lawn, a 0.5 m cutting width and ±0.05 m positioning error. How much must adjacent passes overlap so nothing is missed even in the worst case?"] } },
  ],
  params: [
    { id: "strat", name: ["策略：0 行切 / 1 环切", "Strategy: 0 zigzag / 1 offset"], min: 0, max: 1, step: 1, value: 0, unit: "", digits: 0 },
    { id: "so", name: ["行距（刀径的 %）", "Stepover (% of diameter)"], min: 10, max: 100, step: 1, value: 50, unit: "%", digits: 0 },
    { id: "D", name: ["刀具直径", "Cutter diameter"], min: 6, max: 12, step: 2, value: 12, unit: "mm", digits: 0 },
    { id: "s", name: ["球头刀行距", "Ball-mill stepover"], min: 0.1, max: 2, step: 0.01, value: 1, unit: "mm", digits: 2 },
    { id: "ov", name: ["相邻两趟重叠", "Overlap of adjacent passes"], min: 0, max: 40, step: 1, value: 5, unit: "%", digits: 0 },
  ],
  buttons: [{ id: "gen", name: ["生成刀路", "Generate"], primary: true }, { id: "pick0", name: ["行切更快", "Zigzag is faster"] }, { id: "pick1", name: ["环切更快", "Offset is faster"] }, { id: "sub", name: ["就用这个（提交）", "Use this (submit)"] }],
  tasks: [
    { id: "fast", text: ["型腔：行距 50%，两种策略各生成一次（都要没有残料），比较时间，选更快的。", "Pocket: at 50% stepover generate both strategies (both without leftover), compare the times and pick the faster."],
      demo: { scene: "bench", set: {}, press: [], steps: [{ set: { so: 50, strat: 0 }, press: ["gen"] }, { set: { strat: 1 }, press: ["gen", FAST_M73 ? "pick1" : "pick0"] }], wait: 1 } },
    { id: "maxso", text: ["型腔：环切时行距加到多大还没有残料？找出来提交（不超过它，且小不超过 5 个百分点）。", "Pocket: with offset rings, how large can the stepover be with no leftover? Find it and submit (not above, at most 5 points below)."],
      demo: { scene: "bench", set: { strat: 1, so: 75 }, press: ["gen", "sub"], wait: 1 } },
    { id: "tool", robot: true, text: ["关节壳体：选能把 R4 角清干净的最粗的刀（两种策略都试），提交。", "Joint housing: choose the largest cutter that clears the R4 corners (try both strategies) and submit."],
      demo: { scene: "robot", set: { D: TOOL_M73, strat: 1, so: 50 }, press: ["gen", "sub"], wait: 1 } },
    { id: "scallop", robot: true, text: ["外壳曲面：求残留高度 0.010 mm 时的最大行距，提交（不超过它，且小不超过 2%）。", "Housing surface: find the largest stepover for a 0.010 mm scallop and submit (not above, at most 2% below)."],
      demo: { scene: "ball", set: { s: Math.floor(SMAX_M73 * 100) / 100 }, press: ["sub"], wait: 1 } },
    { id: "lawn", text: ["割草机器人：求最坏情况下不漏割的最小重叠，提交（不小于它，且多不超过 1 个百分点）。", "Mowing robot: find the least overlap that misses nothing in the worst case and submit (not below, at most 1 point above)."],
      demo: { scene: "life", set: { ov: Math.ceil(OVMIN_M73 - 1e-9) }, press: ["sub"], wait: 1 } },
  ],
  think: ["行切和环切各适合什么形状的型腔？为什么环切的刀具负荷更均匀？球头刀行距减半，残留高度变成多少？割草机器人为什么也要“重叠”？", "Which pocket shapes suit zigzag and which suit offset paths? Why does an offset path load the cutter more evenly? If the ball-mill stepover halves, what happens to the scallop? Why must a mower overlap too?"],

  reset(api, s) { s.sim = null; s.msg = s.msg || ""; },
  change(api, s) { s.sim = null; s.msg = ""; },
  action(id, api, s) {
    const p = api.p, sc = api.scene;
    if (id === "gen" && (sc === "bench" || sc === "robot")) { const r = sc === "bench" ? 5 : p.D / 2; s.sim = sim_M73(PK_M73[sc], r, 2 * r * p.so / 100, p.strat);
      st_M73.runs.push({ sc, strat: p.strat, so: p.so, D: sc === "bench" ? 10 : p.D, len: s.sim.len, t: s.sim.t, area: s.sim.area });
      s.msg = api.T(`路程 ${s.sim.len.toFixed(0)} mm，时间 ${s.sim.t.toFixed(0)} s，残料 ${s.sim.area.toFixed(1)} mm²`, `length ${s.sim.len.toFixed(0)} mm, time ${s.sim.t.toFixed(0)} s, leftover ${s.sim.area.toFixed(1)} mm²`); }
    if (id === "pick0" || id === "pick1") { const done = [0, 1].every((k) => st_M73.runs.some((q) => q.sc === "bench" && q.strat === k && q.so === 50 && q.area === 0));
      if (!done) { s.msg = api.T("先在行距 50% 时两种策略都生成一次。", "First generate both strategies at 50% stepover."); return; }
      if ((id === "pick1" ? 1 : 0) === FAST_M73) { api.done("fast"); s.msg = api.T("对了。", "Correct."); } else s.msg = api.T("不对：比一比两次的时间。", "No: compare the two times."); }
    if (id === "sub") {
      if (sc === "bench") { const r = sim_M73(PK_M73.bench, 5, 10 * p.so / 100, 1); const mx = maxso_M73(); if (p.strat === 1 && r.area === 0 && p.so >= mx - 5) { api.done("maxso"); s.msg = api.T(`对了：环切行距最大约 ${mx}%。`, `Correct: offset stepover up to about ${mx}%.`); } else s.msg = p.strat !== 1 ? api.T("这一题用环切。", "Use offset rings here.") : r.area > 0 ? api.T("有残料。", "There is leftover.") : api.T("还能再大。", "It can be larger."); }
      if (sc === "robot") { const ok = [0, 1].every((k) => sim_M73(PK_M73.robot, p.D / 2, p.D / 2, k).area === 0); if (p.D === TOOL_M73) { api.done("tool"); s.msg = api.T(`对了：Φ${TOOL_M73}，半径不大于内圆角 R4。`, `Correct: Φ${TOOL_M73}, radius no larger than the R4 corner.`); } else s.msg = ok ? api.T("清得干净，但还有更粗的也行。", "It clears, but a larger cutter also works.") : api.T("角上清不干净。", "The corners are left uncut."); }
      if (sc === "ball") { if (p.s <= SMAX_M73 + 1e-9 && p.s >= SMAX_M73 * 0.98) { api.done("scallop"); s.msg = api.T(`对了：s ≤ ${SMAX_M73.toFixed(3)} mm。`, `Correct: s ≤ ${SMAX_M73.toFixed(3)} mm.`); } else s.msg = p.s > SMAX_M73 ? api.T("残留太高。", "Scallop too high.") : api.T("还能再大。", "It can be larger."); }
      if (sc === "life") { if (p.ov >= OVMIN_M73 - 1e-9 && p.ov <= OVMIN_M73 + 1) { api.done("lawn"); s.msg = api.T(`对了：重叠 ${OVMIN_M73.toFixed(0)}%。`, `Correct: ${OVMIN_M73.toFixed(0)}% overlap.`); } else s.msg = p.ov < OVMIN_M73 ? api.T("最坏情况会漏割。", "It misses strips in the worst case.") : api.T("够了，但重叠太多费时间。", "Enough, but too much overlap wastes time."); }
    }
  },
  results() { const o = {}; st_M73.runs.slice(-8).forEach((q, i) => { o[`s${i + 1}`] = q.strat ? "环切" : "行切"; o[`d${i + 1}`] = String(q.D); o[`p${i + 1}`] = String(q.so); o[`l${i + 1}`] = q.len.toFixed(0); o[`t${i + 1}`] = q.t.toFixed(0); o[`a${i + 1}`] = q.area.toFixed(1); }); return o; },
  readouts(api, s) {
    const p = api.p, sc = api.scene, f = api.fmt, rows = [];
    if (sc === "bench" || sc === "robot") { if (s.sim) rows.push([["路程 / 时间", "Length / time"], `${f(s.sim.len, 0)} mm / ${f(s.sim.t, 0)} s`], [["残料", "Leftover"], `${f(s.sim.area, 1)} mm²`]); else rows.push([["状态", "State"], api.T("选好参数后按“生成刀路”", "set the parameters, then Generate")]); }
    if (sc === "ball") { const lanes = Math.ceil(80 / p.s) + 1; rows.push([["轮廓仪测得残留高度", "Profilometer scallop"], `${f(scal_M73(p.s) * 1000, 2)} μm`], [["80 × 80 曲面精加工时间（F2000）", "80 × 80 finishing time (F2000)"], `${f(lanes * 80 / 2000, 1)} min`]); }
    if (sc === "life") { const sp = 0.5 * (1 - p.ov / 100), lanes = Math.ceil((6 - 0.5) / sp) + 1; rows.push([["行距", "Lane spacing"], `${f(sp, 3)} m`], [["趟数 / 路程", "Passes / length"], `${lanes} / ${f(lanes * 9.5 + (lanes - 1) * sp, 1)} m`], [["最坏情况两趟之间", "Worst gap between passes"], sp + 0.1 > 0.5 + 1e-9 ? api.T(`漏 ${f((sp + 0.1 - 0.5) * 100, 1)} cm`, `miss ${f((sp + 0.1 - 0.5) * 100, 1)} cm`) : api.T("不漏", "none")]); }
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api, s) {
    const { w, h } = api, css = api.css, p = api.p, sc = api.scene, c = api.ctx;
    if (sc === "bench" || sc === "robot") {
      const pk = PK_M73[sc], k = Math.min(w * 0.9 / pk.W, h * 0.8 / pk.H), X = (x) => w / 2 + x * k, Y = (y) => h * 0.5 - y * k;
      const bd = rrLoop_M73(pk.W / 2, pk.H / 2, pk.R); c.beginPath(); bd.forEach((q, i) => (i ? c.lineTo(X(q[0]), Y(q[1])) : c.moveTo(X(q[0]), Y(q[1])))); c.closePath(); c.fillStyle = "#eceff1"; c.fill(); c.strokeStyle = css("--ink"); c.lineWidth = 2; c.stroke();
      if (!s || !s.sim) return;
      s.sim.left.forEach((q) => api.rect(X(q[0] - RES_M73 / 2), Y(q[1] + RES_M73 / 2), RES_M73 * k + 0.5, RES_M73 * k + 0.5, "#ef6c00", null, 0));
      c.beginPath(); s.sim.path.forEach((q, i) => (i ? c.lineTo(X(q[0]), Y(q[1])) : c.moveTo(X(q[0]), Y(q[1])))); c.strokeStyle = css("--red"); c.lineWidth = 1.2; c.stroke();
      const r = sc === "bench" ? 5 : p.D / 2, q0 = s.sim.path[0]; api.circle(X(q0[0]), Y(q0[1]), r * k, "rgba(255,183,77,0.35)", css("--ink"));
      api.label(api.T("红：刀心路径　橙：残料　圆：刀具", "red: tool-centre path  orange: leftover  circle: cutter"), w * 0.03, h * 0.05, css("--muted"), 11); return;
    }
    if (sc === "ball") {
      const R = 5, sv = p.s, hv = scal_M73(sv), k = Math.min(w * 0.8 / (4 * sv + 2 * R), 60), base = h * 0.75, ex = Math.max(1, 0.15 * h / Math.max(hv * k, 1e-6));
      api.line(w * 0.05, base, w * 0.95, base, css("--muted"), 1);
      for (let i = -2; i <= 2; i++) { const cx = w / 2 + i * sv * k; c.beginPath(); for (let t = -sv / 2; t <= sv / 2 + 1e-9; t += sv / 40) { const z = (R - Math.sqrt(R * R - t * t)) * k * ex; const xx = cx + t * k; t === -sv / 2 ? c.moveTo(xx, base - z) : c.lineTo(xx, base - z); } c.strokeStyle = css("--red"); c.lineWidth = 2; c.stroke(); api.circle(cx, base - R * k * Math.min(ex, 1), 3, css("--accent")); }
      api.label(api.T(`竖直方向放大 ${ex.toFixed(0)} 倍`, `vertical exaggeration ×${ex.toFixed(0)}`), w * 0.05, h * 0.1, css("--muted"), 11);
      api.label(`h = ${(hv * 1000).toFixed(2)} μm`, w * 0.05, h * 0.16, hv <= 0.01 ? "#2e7d32" : css("--red"), 13); return;
    }
    const k = Math.min(w * 0.9 / 10, h * 0.8 / 6), X = (x) => w * 0.05 + x * k, Y = (y) => h * 0.9 - y * k, sp = 0.5 * (1 - p.ov / 100);
    api.rect(X(0), Y(6), 10 * k, 6 * k, "#c8e6c9", css("--ink"), 0);
    for (let i = 0, y = 0.25; y <= 5.75 + 1e-9 || i === 0; i++, y += sp) { const yy = Math.min(y, 5.75) + (i % 2 ? 0.05 : -0.05); api.rect(X(0.25), Y(yy + 0.25), 9.5 * k, 0.5 * k, "rgba(255,255,255,0.55)", null, 0); api.line(X(0.25), Y(yy), X(9.75), Y(yy), css("--accent"), 1); if (y >= 5.75) break; }
    api.label(api.T("白：割到的草（最坏情况：相邻两趟各往外偏 5 cm）", "white: mown strips (worst case: adjacent passes 5 cm apart outward)"), w * 0.05, h * 0.06, css("--muted"), 11);
  },
});
