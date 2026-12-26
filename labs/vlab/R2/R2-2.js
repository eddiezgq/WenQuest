// R2-2 DH 与旋量建模（验证性，第 207 轮新写；第二部分取自《机器人学》13.4，同一台机器人两种方法）。
// 标准 DH：Tᵢ = Rz(θᵢ)·Tz(dᵢ)·Tx(aᵢ)·Rx(αᵢ)。UR5e（厂家公布的 DH，单位 m）：d = [0.1625, 0, 0, 0.1333, 0.0997, 0.0996]，a = [0, −0.425, −0.3922, 0, 0, 0]，α = [90°, 0, 0, 90°, −90°, 0]。
// 指数积（空间形式）：T = e^[S₁]θ₁ ··· e^[S₆]θ₆ · M，Sᵢ = (ωᵢ, −ωᵢ × qᵢ) 是零位时第 i 轴在基座系里的旋量，M 是零位时的末端位姿。两种方法算出的末端必须一样。
// 实验台：表里 d1、a2、a3、d4 空着，按零位尺寸图填（注意 UR 的 a2、a3 取负号的约定），让 DH 正解与“真机”的 TCP 在测试关节角下一致；再按尺寸图算零位时的 TCP。
const D2R_R22 = Math.PI / 180;
const UR_R22 = { d: [0.1625, 0, 0, 0.1333, 0.0997, 0.0996], a: [0, -0.425, -0.3922, 0, 0, 0], al: [90, 0, 0, 90, -90, 0].map((v) => v * D2R_R22) };
const QT_R22 = [30, -60, 80, -110, -90, 45].map((v) => v * D2R_R22);
const mul_R22 = (A, B) => A.map((r) => B[0].map((_, j) => r.reduce((s, v, k) => s + v * B[k][j], 0)));
const dh_R22 = (th, d, a, al) => { const ct = Math.cos(th), st = Math.sin(th), ca = Math.cos(al), sa = Math.sin(al); return [[ct, -st * ca, st * sa, a * ct], [st, ct * ca, -ct * sa, a * st], [0, sa, ca, d], [0, 0, 0, 1]]; };
function fk_R22(q, P) { let T = [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]]; const pts = [[0, 0, 0]]; for (let i = 0; i < 6; i++) { T = mul_R22(T, dh_R22(q[i], P.d[i], P.a[i], P.al[i])); pts.push([T[0][3], T[1][3], T[2][3]]); } return { T, pts }; }
// 指数积：零位时各轴（由 DH 零位正解得到 z 轴方向与原点）
function poe_R22(q) { const axes = []; let T = [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]];
  for (let i = 0; i < 6; i++) { axes.push({ w: [T[0][2], T[1][2], T[2][2]], p: [T[0][3], T[1][3], T[2][3]] }); T = mul_R22(T, dh_R22(0, UR_R22.d[i], UR_R22.a[i], UR_R22.al[i])); }
  const M = T; let G = [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]];
  axes.forEach((ax, i) => { const [x, y, z] = ax.w, th = q[i], c = Math.cos(th), s = Math.sin(th), v = 1 - c;
    const R = [[c + x * x * v, x * y * v - z * s, x * z * v + y * s], [y * x * v + z * s, c + y * y * v, y * z * v - x * s], [z * x * v - y * s, z * y * v + x * s, c + z * z * v]];
    const pq = ax.p, t = [0, 1, 2].map((r) => pq[r] - (R[r][0] * pq[0] + R[r][1] * pq[1] + R[r][2] * pq[2]));
    G = mul_R22(G, [[...R[0], t[0]], [...R[1], t[1]], [...R[2], t[2]], [0, 0, 0, 1]]); });
  return { T: mul_R22(G, M), axes }; }
const REF_R22 = fk_R22(QT_R22, UR_R22).T, HOME_R22 = fk_R22([0, 0, 0, 0, 0, 0], UR_R22).T;
const tcp_R22 = (T) => [T[0][3], T[1][3], T[2][3]];
const dist_R22 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

WQ.lab({
  title: ["R2-2 DH 与旋量建模", "R2-2 DH and screw modelling"],
  goal: ["按 UR5e 的零位尺寸图补齐 DH 表，让 DH 正解与真机一致；算零位时的末端位置；看指数积（旋量）方法算出的末端与 DH 完全相同。第二部分在三维里对照两种方法。",
         "Complete UR5e's DH table from its zero-pose drawing so the DH forward kinematics matches the real robot; compute the end position at zero; see that the product-of-exponentials (screw) method gives exactly the same end pose. Part 2 compares the two methods in 3D."],
  scenes: [
    { id: "bench", robot: true, name: ["补齐 UR5e 的 DH 表", "Completing UR5e's DH table"], hide: [],
      problem: { title: ["机器人问题：仿真里的 UR5e 和真机对不上", "Robot problem: the simulated UR5e does not match the real one"],
                 text: ["同事建的 UR5e 模型 DH 表缺了 d1、a2、a3、d4，仿真里末端和真机差了几十厘米。照零位尺寸图（单位 mm）补齐，让测试关节角 (30, −60, 80, −110, −90, 45)° 下的 TCP 与真机相差不到 1 mm。", "A colleague's UR5e model is missing d1, a2, a3, d4 in its DH table, so the simulated tool is tens of centimetres from the real one. Complete them from the zero-pose drawing (mm) so that at test angles (30, −60, 80, −110, −90, 45)° the TCP is within 1 mm of the real robot."] } },
  ],
  params: [
    { id: "d1", name: ["d1", "d1"], min: -0.5, max: 0.5, step: 0.0001, value: 0, unit: "m", digits: 4 },
    { id: "a2", name: ["a2", "a2"], min: -0.6, max: 0.6, step: 0.0001, value: 0, unit: "m", digits: 4 },
    { id: "a3", name: ["a3", "a3"], min: -0.6, max: 0.6, step: 0.0001, value: 0, unit: "m", digits: 4 },
    { id: "d4", name: ["d4", "d4"], min: -0.5, max: 0.5, step: 0.0001, value: 0, unit: "m", digits: 4 },
    { id: "px", name: ["你算出的零位 TCP x", "Your zero-pose TCP x"], min: -1, max: 1, step: 0.0001, value: 0, unit: "m", digits: 4 },
    { id: "py", name: ["你算出的零位 TCP y", "Your zero-pose TCP y"], min: -1, max: 1, step: 0.0001, value: 0, unit: "m", digits: 4 },
    { id: "pz", name: ["你算出的零位 TCP z", "Your zero-pose TCP z"], min: -1, max: 1, step: 0.0001, value: 0, unit: "m", digits: 4 },
  ],
  buttons: [{ id: "dsub", name: ["核对 DH 表", "Check DH table"], primary: true }, { id: "hsub", name: ["提交零位 TCP", "Submit zero-pose TCP"] }, { id: "poe", name: ["用指数积再算一遍", "Recompute by PoE"] }],
  tasks: [
    { id: "dh", robot: true, text: ["补齐 d1、a2、a3、d4，按“核对”：测试关节角下 TCP 与真机差 1 mm 以内。", "Fill in d1, a2, a3, d4 and press Check: at the test angles the TCP must be within 1 mm of the real robot."],
      demo: { scene: "bench", set: { d1: 0.1625, a2: -0.425, a3: -0.3922, d4: 0.1333 }, press: ["dsub"], wait: 1 } },
    { id: "home", robot: true, text: ["按尺寸图和 DH 表算全部关节为 0 时的 TCP (x, y, z)，提交（每个分量差 1 mm 以内）。", "From the drawing and the DH table compute the TCP (x, y, z) with every joint at 0 and submit (each within 1 mm)."],
      demo: { scene: "bench", set: { px: +HOME_R22[0][3].toFixed(4), py: +HOME_R22[1][3].toFixed(4), pz: +HOME_R22[2][3].toFixed(4) }, press: ["hsub"], wait: 1 } },
    { id: "poe", robot: true, text: ["DH 表对了以后，按“用指数积再算一遍”，比较两种方法的末端位姿。", "Once the DH table is right, press Recompute by PoE and compare the two end poses."],
      demo: { scene: "bench", set: { d1: 0.1625, a2: -0.425, a3: -0.3922, d4: 0.1333 }, press: ["poe"], wait: 1 } },
  ],
  think: ["UR 的 a2、a3 为什么是负的？换成改进 DH，表会怎样变？指数积方法不需要给每个连杆建坐标系，好在哪里？", "Why are UR's a2 and a3 negative? How would the table change in modified DH? What is gained by the PoE method not needing a frame on every link?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p, P = { d: [p.d1, 0, 0, p.d4, 0.0997, 0.0996], a: [0, p.a2, p.a3, 0, 0, 0], al: UR_R22.al };
    const mine = tcp_R22(fk_R22(QT_R22, P).T), err = dist_R22(mine, tcp_R22(REF_R22)) * 1000;
    if (id === "dsub") { if (err <= 1) { api.done("dh"); s.msg = api.T(`对了：TCP 差 ${err.toFixed(3)} mm。`, `Correct: TCP off by ${err.toFixed(3)} mm.`); } else s.msg = api.T(`TCP 还差 ${err.toFixed(1)} mm。看尺寸图：基座高、大臂、小臂、肩部横向偏置。`, `TCP still ${err.toFixed(1)} mm off. Check the drawing: base height, upper arm, forearm, shoulder offset.`); }
    if (id === "hsub") { const h = tcp_R22(HOME_R22), ok = [p.px, p.py, p.pz].every((v, i) => Math.abs(v - h[i]) <= 0.001); if (ok) { api.done("home"); s.msg = api.T(`对了：零位 TCP = (${h.map((v) => v.toFixed(4)).join(", ")}) m。`, `Correct: zero-pose TCP = (${h.map((v) => v.toFixed(4)).join(", ")}) m.`); } else s.msg = api.T("不对：零位时 UR5e 手臂水平伸向 −x，x = a2 + a3，y = −(d4 + d6)，z = d1 − d5。", "Not right: at zero UR5e stretches along −x: x = a2 + a3, y = −(d4 + d6), z = d1 − d5."); }
    if (id === "poe") { if (err > 1) { s.msg = api.T("先把 DH 表填对。", "Get the DH table right first."); return; } const T1 = fk_R22(QT_R22, P).T, T2 = poe_R22(QT_R22).T; let d = 0; for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) d = Math.max(d, Math.abs(T1[i][j] - T2[i][j]));
      api.done("poe"); s.msg = api.T(`两种方法最大差 ${d.toExponential(1)}：同一个末端位姿。`, `Largest difference ${d.toExponential(1)}: the same end pose.`); }
  },
  results(api) { const p = api.p, P = { d: [p.d1, 0, 0, p.d4, 0.0997, 0.0996], a: [0, p.a2, p.a3, 0, 0, 0], al: UR_R22.al }, m = tcp_R22(fk_R22(QT_R22, P).T), r = tcp_R22(REF_R22), h = tcp_R22(HOME_R22), pe = tcp_R22(poe_R22(QT_R22).T);
    return { d1: String(p.d1), a2: String(p.a2), a3: String(p.a3), d4: String(p.d4), mx: m[0].toFixed(4), my: m[1].toFixed(4), mz: m[2].toFixed(4), rx: r[0].toFixed(4), ry: r[1].toFixed(4), rz: r[2].toFixed(4), err: (dist_R22(m, r) * 1000).toFixed(3), hx: h[0].toFixed(4), hy: h[1].toFixed(4), hz: h[2].toFixed(4), ex: pe[0].toFixed(4), ey: pe[1].toFixed(4), ez: pe[2].toFixed(4) }; },
  readouts(api, s) {
    const p = api.p, f = api.fmt, P = { d: [p.d1, 0, 0, p.d4, 0.0997, 0.0996], a: [0, p.a2, p.a3, 0, 0, 0], al: UR_R22.al }, m = tcp_R22(fk_R22(QT_R22, P).T), r = tcp_R22(REF_R22), rows = [];
    rows.push([["真机 TCP（测试角）", "Real TCP (test angles)"], r.map((v) => f(v, 4)).join(", ") + " m"], [["你的 DH 算出的 TCP", "TCP from your DH"], m.map((v) => f(v, 4)).join(", ") + " m"], [["相差", "Difference"], `${f(dist_R22(m, r) * 1000, 2)} mm`], [["已知行", "Known rows"], "d5 = 0.0997, d6 = 0.0996, α = (90, 0, 0, 90, −90, 0)°"]);
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api) {
    const { w, h } = api, css = api.css, p = api.p, ink = css("--ink"), mu = css("--muted");
    // 左：零位尺寸图（侧视示意，mm）
    const x0 = w * 0.06, yb = h * 0.82, s = Math.min(w * 0.42 / 900, h * 0.6 / 400), X = (mm) => x0 + 40 + mm * s, Y = (mm) => yb - mm * s;
    api.label(api.T("零位尺寸图（示意，mm）", "Zero-pose drawing (sketch, mm)"), x0, h * 0.07, mu, 12);
    api.rect(X(-40), Y(0), 80 * s, 10, "#90a4ae"); api.line(X(0), Y(0), X(0), Y(162.5), ink, 6); api.line(X(0), Y(162.5), X(425), Y(162.5), ink, 6); api.line(X(425), Y(162.5), X(817.2), Y(162.5), ink, 5); api.line(X(817.2), Y(162.5), X(817.2), Y(62.8), ink, 4);
    [[0, 162.5], [425, 162.5], [817.2, 162.5], [817.2, 62.8]].forEach(([a, b]) => api.circle(X(a), Y(b), 5, "#fff", ink));
    const dim = (xa, ya, xb, yb2, t, dy) => { api.line(xa, ya + dy, xb, yb2 + dy, mu, 1); api.label(t, (xa + xb) / 2, (ya + yb2) / 2 + dy - 4, mu, 11, "center"); };
    dim(X(0), Y(162.5), X(425), Y(162.5), "425", -14); dim(X(425), Y(162.5), X(817.2), Y(162.5), "392.2", -14);
    api.line(X(-60), Y(0), X(-60), Y(162.5), mu, 1); api.label("162.5", X(-64), Y(81), mu, 11, "right"); api.line(X(860), Y(162.5), X(860), Y(62.8), mu, 1); api.label("99.7", X(866), Y(112), mu, 11);
    api.label(api.T("肩部横向偏置 133.3（垂直纸面）", "shoulder side offset 133.3 (into the page)"), X(0), Y(162.5) - 36, mu, 11); api.label(api.T("法兰再沿垂直纸面 99.6", "flange a further 99.6 into the page"), X(600), Y(40), mu, 11);
    api.label(api.T("零位时手臂沿 −x 伸出（UR 约定）", "at zero the arm points along −x (UR convention)"), x0, h * 0.93, mu, 11);
    // 右：测试关节角下，你的 DH 链与真机（俯视 x–y）
    const P = { d: [p.d1, 0, 0, p.d4, 0.0997, 0.0996], a: [0, p.a2, p.a3, 0, 0, 0], al: UR_R22.al }, mine = fk_R22(QT_R22, P).pts, ref = fk_R22(QT_R22, UR_R22).pts, O = [w * 0.8, h * 0.8], S2 = Math.min(w * 0.28, h * 0.45) / 0.8;
    const Q = (v) => [O[0] + S2 * (v[1] - 0.45 * v[0]), O[1] - S2 * (v[2] - 0.3 * v[0])];
    api.label(api.T("测试关节角下", "At the test angles"), w * 0.6, h * 0.07, mu, 12); api.label(api.T("黑：真机  红：你的 DH", "black: real  red: your DH"), w * 0.6, h * 0.12, mu, 12);
    [[ref, ink, 4], [mine, css("--red"), 2]].forEach(([pts, c, lw]) => { for (let i = 0; i < pts.length - 1; i++) { const a = Q(pts[i]), b = Q(pts[i + 1]); api.line(a[0], a[1], b[0], b[1], c, lw); } const e = Q(pts[pts.length - 1]); api.circle(e[0], e[1], 4, c); });
  },
});
