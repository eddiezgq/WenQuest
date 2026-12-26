// R3-4 负载辨识（综合性，第 207 轮新写；第二部分取自《机器人学》26.3，UR5e 按激励轨迹辨识负载的十个惯性参数和摩擦）。
// 竖直平面 2R 臂（同 R3-1，手臂参数已知），法兰上装一个未知负载：质量 m，质心在连杆 2 坐标系里离法兰 (cx, cy)（cx 沿连杆向外，cy 垂直于连杆向上）。
// 静止时负载产生的关节力矩：τp2 = m𝔤[(l2 + cx) cos b − cy sin b]，τp1 = τp2 + m𝔤 l1 cos a（a = q1，b = q1 + q2）。
// 测法：每个姿态读两个关节力矩传感器，减去空载模型力矩得 τp；τp1 − τp2 = m𝔤 l1 cos a 直接给 m；两个以上 b 不同的姿态解出 m(l2 + cx) 和 m·cy。
// “真实”负载（示例值）：m 2.6 kg、cx 0.060 m、cy 0.025 m；力矩传感器读数带 ±0.02 N·m 误差（固定种子，按姿态），显示到 0.01 N·m。
// 机器人：拖动示教（手动引导）要求控制器里的负载设置与实际一致，否则松开手臂会自己往下掉或往上飘；测试姿态 (20°, 25°) 的残余力矩 ≤ 0.3 N·m 算合格。
// 生活：反作用板测人体重心：板长 2.00 m，两端刀口支撑，头端压在秤上；空板读数 4.0 kg，人（68 kg）脚底对齐脚端刀口躺下，秤读 R，重心离脚底 x = (R − 4.0)·2.00/68。
const G_R34 = 9.81, ARM_R34 = { l1: 0.4, l2: 0.35, m1: 6, c1: 0.2, m2: 4, c2: 0.175 }, PAY_R34 = { m: 2.6, cx: 0.06, cy: 0.025 }, DR_R34 = Math.PI / 180;
const BOARD_R34 = { L: 2.0, R0: 4.0, m: 68, x: 0.95 }, TEST_R34 = [20, 25], TOL_R34 = 0.3;
function nz_R34(a, b, k) { const x = Math.sin(a * 12.9898 + b * 78.233 + k * 37.719) * 43758.5453; return 0.02 * (2 * (x - Math.floor(x)) - 1); }
function armT_R34(q1, q2) { const A = ARM_R34, a = q1 * DR_R34, b = (q1 + q2) * DR_R34; return [G_R34 * ((A.m1 * A.c1 + A.m2 * A.l1) * Math.cos(a) + A.m2 * A.c2 * Math.cos(b)), G_R34 * A.m2 * A.c2 * Math.cos(b)]; }
function payT_R34(q1, q2, P) { const a = q1 * DR_R34, b = (q1 + q2) * DR_R34, t2 = P.m * G_R34 * ((ARM_R34.l2 + P.cx) * Math.cos(b) - P.cy * Math.sin(b)); return [t2 + P.m * G_R34 * ARM_R34.l1 * Math.cos(a), t2]; }
const meas_R34 = (q1, q2) => { const A = armT_R34(q1, q2), P = payT_R34(q1, q2, PAY_R34); return [0, 1].map((i) => Math.round((A[i] + P[i] + nz_R34(q1, q2, i)) * 100) / 100); };
const rows_R34 = [];                          // 记下的姿态：[q1, q2, τ1, τ2]
function fit_R34(rows) {                      // 用记下的姿态最小二乘解 m、m(l2 + cx)、m·cy
  if (rows.length < 2) return null;
  const Y = [], y = [];
  rows.forEach(([q1, q2, t1, t2]) => { const A = armT_R34(q1, q2), p1 = t1 - A[0], p2 = t2 - A[1], a = q1 * DR_R34, b = (q1 + q2) * DR_R34;
    Y.push([G_R34 * ARM_R34.l1 * Math.cos(a), G_R34 * Math.cos(b), -G_R34 * Math.sin(b)]); y.push(p1); Y.push([0, G_R34 * Math.cos(b), -G_R34 * Math.sin(b)]); y.push(p2); });
  const N = [0, 1, 2].map((i) => [0, 1, 2].map((j) => Y.reduce((s, r) => s + r[i] * r[j], 0))), r = [0, 1, 2].map((i) => Y.reduce((s, row, k) => s + row[i] * y[k], 0));
  const M = N.map((row, i) => [...row, r[i]]);
  for (let c = 0; c < 3; c++) { let p = c; for (let k = c + 1; k < 3; k++) if (Math.abs(M[k][c]) > Math.abs(M[p][c])) p = k; [M[c], M[p]] = [M[p], M[c]]; if (Math.abs(M[c][c]) < 1e-9) return null; for (let k = 0; k < 3; k++) if (k !== c) { const f = M[k][c] / M[c][c]; for (let j = c; j <= 3; j++) M[k][j] -= f * M[c][j]; } }
  const x = M.map((row, i) => row[3] / row[i]); return { m: x[0], cx: x[1] / x[0] - ARM_R34.l2, cy: x[2] / x[0] };
}
const REF_R34 = fit_R34([[0, 0, ...meas_R34(0, 0)], [0, 90, ...meas_R34(0, 90)], [30, -30, ...meas_R34(30, -30)]]);
const resid_R34 = (P) => { const t = payT_R34(...TEST_R34, PAY_R34), e = payT_R34(...TEST_R34, P); return [t[0] - e[0], t[1] - e[1]]; };
const RB_R34 = Math.round((BOARD_R34.R0 + BOARD_R34.m * BOARD_R34.x / BOARD_R34.L) * 10) / 10, XB_R34 = (RB_R34 - BOARD_R34.R0) * BOARD_R34.L / BOARD_R34.m;

WQ.lab({
  title: ["R3-4 负载辨识", "R3-4 Payload identification"],
  goal: ["摆几个静止姿态读关节力矩，减去空载模型，求法兰上未知负载的质量和质心；把结果设进控制器，检查拖动示教时手臂不再自己漂；再用反作用板测人体重心。第二部分让 UR5e 按激励轨迹动一遍，辨识负载的十个惯性参数和关节摩擦。",
         "Read the joint torques at a few still poses, subtract the empty-arm model, and find the mass and centre of mass of an unknown payload on the flange; set the result in the controller and check the arm no longer drifts in hand-guiding; then find a person's centre of mass with a reaction board. Part 2 runs a UR5e along an exciting trajectory to identify the payload's ten inertial parameters and the joint friction."],
  scenes: [
    { id: "bench", name: ["静止姿态测负载", "Payload from still poses"], hide: ["min", "cxin", "cyin", "xin"],
      problem: { title: ["实验台：夹爪换了，新夹爪多重、重心在哪", "Test rig: a new gripper is fitted; how heavy is it and where is its centre?"],
                 text: ["手臂参数已知（同 R3-1），右边给出每个姿态的空载模型力矩。摆一个姿态，按“记下这个姿态”读两个传感器；记下几个姿态后解出负载质量 m 和质心 (cx, cy)。哪些姿态最有用？", "The arm data are known (as in R3-1); the empty-arm model torque at each pose is shown. Set a pose and press Record this pose to read both sensors; after a few poses solve for the payload mass m and centre (cx, cy). Which poses help most?"] } },
    { id: "robot", robot: true, name: ["拖动示教前设负载", "Set the payload before hand-guiding"], hide: ["q1", "q2", "xin"],
      problem: { title: ["机器人问题：负载设错了，松开手臂会自己掉下去", "Robot problem: with a wrong payload setting the arm sags when released"],
                 text: ["拖动示教时控制器按设定的负载做重力补偿。设定和实际差多少，手上就要多托多少。把你辨识出的 m、cx、cy 填进控制器，在测试姿态 (20°, 25°) 松开：两个关节的残余力矩都 ≤ 0.3 N·m 才算合格。", "In hand-guiding the controller compensates gravity for the payload it is told. Any difference is what your hand must hold. Enter your identified m, cx, cy and release at the test pose (20°, 25°): both joints' residual torques must be ≤ 0.3 N·m."] } },
    { id: "life", name: ["反作用板测重心", "Reaction board"], hide: ["q1", "q2", "min", "cxin", "cyin"],
      problem: { title: ["生活中的例子：人的重心离脚底多高", "Everyday example: how high is a person's centre of mass?"],
                 text: ["2.00 m 长的木板两端搁在刀口上，头端的刀口压在秤上。空板时秤读 4.0 kg。68 kg 的人脚底对齐脚端躺下，读秤。按力矩平衡求重心离脚底的距离（和负载辨识一样，用支反力反推质心）。", "A 2.00 m board rests on knife edges at both ends; the head end sits on a scale, which reads 4.0 kg with the board empty. A 68 kg person lies with the soles at the foot end. Read the scale and find the centre of mass from the soles by moment balance (as in payload identification, from the support force back to the centre)."] } },
  ],
  params: [
    { id: "q1", name: ["关节 1 角 q1", "Joint 1 angle q1"], min: -90, max: 90, step: 5, value: 0, unit: "°", digits: 0 },
    { id: "q2", name: ["关节 2 角 q2", "Joint 2 angle q2"], min: -150, max: 150, step: 5, value: 0, unit: "°", digits: 0 },
    { id: "min", name: ["负载质量 m", "Payload mass m"], min: 0, max: 6, step: 0.001, value: 0, unit: "kg", digits: 3 },
    { id: "cxin", name: ["质心 cx（沿连杆）", "Centre cx (along link)"], min: -100, max: 200, step: 0.1, value: 0, unit: "mm", digits: 1 },
    { id: "cyin", name: ["质心 cy（垂直连杆）", "Centre cy (normal to link)"], min: -100, max: 100, step: 0.1, value: 0, unit: "mm", digits: 1 },
    { id: "xin", name: ["你算出的重心离脚底", "Your centre from the soles"], min: 0.5, max: 1.5, step: 0.001, value: 1, unit: "m", digits: 3 },
  ],
  buttons: [{ id: "rec", name: ["记下这个姿态", "Record this pose"], primary: true }, { id: "clr", name: ["清空记录", "Clear records"] }, { id: "sub", name: ["提交 m、cx、cy", "Submit m, cx, cy"] },
            { id: "rel", name: ["设进控制器并松开", "Set and release"] }, { id: "weigh", name: ["人躺上去读秤", "Lie down and read"] }, { id: "xsub", name: ["提交重心", "Submit centre"] }],
  tasks: [
    { id: "mass", text: ["实验台：记下几个姿态，求负载质量 m，填好按“提交 m、cx、cy”（m 差 2% 以内）。", "Rig: record some poses, find the payload mass m and press Submit m, cx, cy (m within 2%)."],
      demo: { scene: "bench", steps: [{ press: ["clr"] }, { set: { q1: 0, q2: 0 }, press: ["rec"] }, { set: { q1: 0, q2: 90 }, press: ["rec"] }, { set: { min: +REF_R34.m.toFixed(3), cxin: +(REF_R34.cx * 1000).toFixed(1), cyin: +(REF_R34.cy * 1000).toFixed(1) }, press: ["sub"] }], press: [], wait: 1 } },
    { id: "com", text: ["实验台：同时求出质心 cx、cy，提交（各差 5 mm 以内）。需要连杆 2 朝向不同的姿态。", "Rig: also find the centre cx, cy and submit (each within 5 mm). You need poses with link 2 pointing in different directions."],
      demo: { scene: "bench", steps: [{ press: ["clr"] }, { set: { q1: 0, q2: 0 }, press: ["rec"] }, { set: { q1: 0, q2: 90 }, press: ["rec"] }, { set: { min: +REF_R34.m.toFixed(3), cxin: +(REF_R34.cx * 1000).toFixed(1), cyin: +(REF_R34.cy * 1000).toFixed(1) }, press: ["sub"] }], press: [], wait: 1 } },
    { id: "guide", robot: true, text: ["拖动示教：把辨识结果设进控制器，在 (20°, 25°) 松开，两个关节残余力矩都 ≤ 0.3 N·m。", "Hand-guiding: set your result in the controller and release at (20°, 25°); both residual torques ≤ 0.3 N·m."],
      demo: { scene: "robot", set: { min: +REF_R34.m.toFixed(3), cxin: +(REF_R34.cx * 1000).toFixed(1), cyin: +(REF_R34.cy * 1000).toFixed(1) }, press: ["rel"], wait: 1 } },
    { id: "life", text: ["反作用板：人躺上去读秤，算重心离脚底多远，提交（差 1 cm 以内）。", "Reaction board: read the scale with the person lying down, compute the centre's distance from the soles and submit (within 1 cm)."],
      demo: { scene: "life", set: { xin: +XB_R34.toFixed(3) }, press: ["weigh", "xsub"], wait: 1 } },
  ],
  think: ["为什么 τ1 − τ2 只和 m 有关？在 b = 90°（连杆 2 竖直）的姿态里，τ2 对 cx 还敏感吗——这说明要怎样选姿态？静止姿态能不能辨识出负载的转动惯量？要辨识惯量需要什么样的运动（看第二部分）？",
          "Why does τ1 − τ2 depend only on m? At b = 90° (link 2 upright), is τ2 still sensitive to cx, and what does that say about choosing poses? Can still poses identify the payload's moment of inertia? What motion would be needed (see Part 2)?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; if (api.scene === "robot") s.rel = null; },
  action(id, api, s) {
    const p = api.p, sc = api.scene, f = api.fmt;
    if (id === "rec" && sc === "bench") { if (rows_R34.length >= 8) { s.msg = api.T("最多记 8 个姿态。", "Up to 8 poses."); return; } const m = meas_R34(p.q1, p.q2); rows_R34.push([p.q1, p.q2, ...m]); s.msg = api.T(`记下第 ${rows_R34.length} 个姿态。`, `Pose ${rows_R34.length} recorded.`); }
    if (id === "clr" && sc === "bench") { rows_R34.length = 0; s.msg = api.T("记录已清空。", "Records cleared."); }
    if (id === "sub" && sc === "bench") {
      const ref = fit_R34(rows_R34);
      if (!ref) { s.msg = api.T("记下的姿态不够：至少两个、连杆 2 朝向要不同。", "Not enough poses: at least two, with link 2 pointing differently."); return; }
      const okm = Math.abs(p.min - PAY_R34.m) <= 0.02 * PAY_R34.m, okc = Math.abs(p.cxin / 1000 - PAY_R34.cx) <= 0.005 && Math.abs(p.cyin / 1000 - PAY_R34.cy) <= 0.005;
      if (okm) api.done("mass"); if (okm && okc) api.done("com");
      s.msg = okm && okc ? api.T(`对了：m、cx、cy 都在误差范围内（按你记下的 ${rows_R34.length} 个姿态，最小二乘得 m = ${f(ref.m, 3)} kg、cx = ${f(ref.cx * 1000, 1)} mm、cy = ${f(ref.cy * 1000, 1)} mm）。`, `Correct: m, cx, cy all within tolerance (least squares on your ${rows_R34.length} poses gives m = ${f(ref.m, 3)} kg, cx = ${f(ref.cx * 1000, 1)} mm, cy = ${f(ref.cy * 1000, 1)} mm).`)
        : okm ? api.T("m 对了，质心还不对：用 τ2 列两个方程，未知数是 m(l2 + cx) 和 m·cy。", "m is right; the centre is not: write two τ2 equations in m(l2 + cx) and m·cy.")
        : api.T("m 不对：同一个姿态里 τp1 − τp2 = m𝔤 l1 cos q1（先减去空载模型力矩）。", "m is wrong: at one pose τp1 − τp2 = m𝔤 l1 cos q1 (subtract the empty-arm torque first).");
    }
    if (id === "rel" && sc === "robot") { const r = resid_R34({ m: p.min, cx: p.cxin / 1000, cy: p.cyin / 1000 }); s.rel = r;
      if (Math.max(Math.abs(r[0]), Math.abs(r[1])) <= TOL_R34) { api.done("guide"); s.msg = api.T(`合格：残余力矩 (${f(r[0], 2)}, ${f(r[1], 2)}) N·m，松开手臂基本不动。`, `Pass: residual torques (${f(r[0], 2)}, ${f(r[1], 2)}) N·m; the arm stays put when released.`); }
      else s.msg = api.T(`残余力矩 (${f(r[0], 2)}, ${f(r[1], 2)}) N·m：手臂会${r[0] > 0 ? "往下掉" : "往上飘"}。`, `Residual torques (${f(r[0], 2)}, ${f(r[1], 2)}) N·m: the arm would ${r[0] > 0 ? "sag" : "float up"}.`); }
    if (id === "weigh" && sc === "life") { s.board = true; s.msg = api.T(`秤读 ${f(RB_R34, 1)} kg。`, `The scale reads ${f(RB_R34, 1)} kg.`); }
    if (id === "xsub" && sc === "life") { if (!s.board) { s.msg = api.T("先让人躺上去读秤。", "Read the scale with the person on first."); return; }
      if (Math.abs(p.xin - XB_R34) <= 0.01) { api.done("life"); s.msg = api.T(`对了：x = (R − R0)·L/m = ${f(XB_R34, 3)} m，约为身高的 55%。`, `Correct: x = (R − R0)·L/m = ${f(XB_R34, 3)} m, about 55% of body height.`); }
      else s.msg = api.T("不对：对脚端刀口取矩，秤多出来的读数 × 板长 = 人重 × x。", "Not right: take moments about the foot-end edge: extra reading × board length = body mass × x."); }
  },
  results(api, s) { const p = api.p, r = fit_R34(rows_R34), o = { n: String(rows_R34.length), m_in: p.min.toFixed(3), cx_in: p.cxin.toFixed(1), cy_in: p.cyin.toFixed(1), R: RB_R34.toFixed(1), x: XB_R34.toFixed(3) };
    rows_R34.slice(0, 4).forEach((row, i) => { o[`p${i + 1}`] = `(${row[0]}°, ${row[1]}°) ${row[2].toFixed(2)} / ${row[3].toFixed(2)} N·m`; });
    if (r) { o.m = r.m.toFixed(3); o.cx = (r.cx * 1000).toFixed(1); o.cy = (r.cy * 1000).toFixed(1); }
    if (s.rel) { o.r1 = s.rel[0].toFixed(2); o.r2 = s.rel[1].toFixed(2); }
    return o; },
  readouts(api, s) {
    const p = api.p, sc = api.scene, f = api.fmt, rows = [];
    if (sc === "bench") { const A = armT_R34(p.q1, p.q2); rows.push([["空载模型 τ1 / τ2", "Empty-arm model τ1 / τ2"], `${f(A[0], 2)} / ${f(A[1], 2)} N·m`]);
      rows_R34.forEach((r, i) => rows.push([[`姿态 ${i + 1}：(${r[0]}°, ${r[1]}°)`, `Pose ${i + 1}: (${r[0]}°, ${r[1]}°)`], `τ1 ${f(r[2], 2)}, τ2 ${f(r[3], 2)} N·m`])); }
    if (sc === "robot") rows.push([["测试姿态", "Test pose"], "(20°, 25°)"], [["残余力矩", "Residual torques"], s.rel ? `(${f(s.rel[0], 2)}, ${f(s.rel[1], 2)}) N·m` : "—"]);
    if (sc === "life") rows.push([["空板读数", "Empty board"], "4.0 kg"], [["秤读数", "Scale"], s.board ? `${f(RB_R34, 1)} kg` : "—"]);
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api, s) {
    const { w, h } = api, css = api.css, p = api.p, sc = api.scene, ink = css("--ink"), mu = css("--muted"), A = ARM_R34;
    if (sc === "bench" || sc === "robot") {
      const q = sc === "robot" ? TEST_R34 : [p.q1, p.q2], S = Math.min(w * 0.5, h * 0.7) / (A.l1 + A.l2 + 0.1) * 0.85, O = [w * 0.36, h * 0.56];
      const a = q[0] * DR_R34, b = (q[0] + q[1]) * DR_R34, E = [O[0] + A.l1 * S * Math.cos(a), O[1] - A.l1 * S * Math.sin(a)], T = [E[0] + A.l2 * S * Math.cos(b), E[1] - A.l2 * S * Math.sin(b)];
      api.rect(O[0] - 26, O[1] + 8, 52, 18, css("--line"), ink); api.line(...O, ...E, "#90a4ae", 14); api.line(...E, ...T, "#b0bec5", 10); api.circle(...O, 7, "#fff", ink); api.circle(...E, 6, "#fff", ink);
      const u = [Math.cos(b), -Math.sin(b)], n = [-Math.sin(b), -Math.cos(b)], G = (x, y) => [T[0] + (u[0] * x + n[0] * y) * S, T[1] + (u[1] * x + n[1] * y) * S];
      const ctx = api.ctx, corners = [G(0, -0.035), G(0.12, -0.035), G(0.12, 0.05), G(0, 0.05)]; ctx.beginPath(); corners.forEach((c, i) => (i ? ctx.lineTo(...c) : ctx.moveTo(...c))); ctx.closePath(); ctx.fillStyle = "#ffe0b2"; ctx.fill(); ctx.strokeStyle = ink; ctx.stroke();
      api.label(api.T("未知负载", "unknown payload"), G(0.13, 0.06)[0] + 4, G(0.13, 0.06)[1], mu, 12);
      if (sc === "robot") { const r = s.rel; api.label(api.T("测试姿态 (20°, 25°)，拖动示教", "test pose (20°, 25°), hand-guiding"), w * 0.05, h * 0.08, mu, 12);
        if (r) [[O, r[0]], [E, r[1]]].forEach(([P, v], i) => { const ok = Math.abs(v) <= TOL_R34; api.arrow(P[0] + 30, P[1] - 10, P[0] + 30, P[1] - 10 + Math.max(-60, Math.min(60, v * 40)), ok ? "#43a047" : css("--red"), 2); api.label(`Δτ${i + 1} = ${api.fmt(v, 2)}`, P[0] + 36, P[1] + 6, ok ? "#2e7d32" : css("--red"), 12); }); }
      else { api.label(api.T(`已记 ${rows_R34.length} 个姿态`, `${rows_R34.length} poses recorded`), w * 0.05, h * 0.08, mu, 12);
        const tx = w * 0.62; let ty = h * 0.76; [`l1 0.40 m, m1 6 kg, c1 0.20 m`, `l2 0.35 m, m2 4 kg, c2 0.175 m`, api.T("负载 m、(cx, cy) 未知", "payload m, (cx, cy) unknown")].forEach((t) => { api.label(t, tx, ty, mu, 12); ty += 18; }); }
    }
    if (sc === "life") {
      const x0 = w * 0.1, x1 = w * 0.9, y = h * 0.55, L = x1 - x0;
      api.rect(x0, y - 8, L, 10, "#d7b98e", ink);
      api.ctx.beginPath(); api.ctx.moveTo(x0, y + 2); api.ctx.lineTo(x0 - 12, y + 26); api.ctx.lineTo(x0 + 12, y + 26); api.ctx.closePath(); api.ctx.fillStyle = css("--line"); api.ctx.fill();
      api.rect(x1 - 30, y + 2, 60, 34, "#eceff1", ink); api.label(s.board ? `${api.fmt(RB_R34, 1)} kg` : "4.0 kg", x1, y + 24, ink, 13, "center");
      if (s.board) { const hx = x0 + L * 0.86; api.rect(x0 + 6, y - 26, L * 0.8, 18, "#90caf9", ink); api.circle(hx + 8, y - 20, 13, "#f5d6b8", ink); api.label(api.T("脚", "feet"), x0 + 8, y - 34, mu, 11); api.circle(x0 + L * BOARD_R34.x / BOARD_R34.L, y - 17, 5, css("--red")); api.label("?", x0 + L * BOARD_R34.x / BOARD_R34.L - 4, y - 32, css("--red"), 13); }
      api.label("L = 2.00 m", w * 0.5, y + 50, mu, 12, "center"); api.label(api.T("脚端刀口", "foot-end edge"), x0 - 12, y + 44, mu, 11);
    }
  },
});
