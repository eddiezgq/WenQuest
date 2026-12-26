// R3-2 牛顿-欧拉递推（验证性，第 207 轮新写；第二部分取自《机器人学》25.2，UR5e 关节里的力与 MuJoCo 对照）。
// 竖直平面 2R 臂（同 R3-1：l1 0.40、l2 0.35 m，m1 6、m2 4 kg，c1 0.20、c2 0.175 m，Ii = mi·li²/12 对质心，示例值）。
// 前向（基座 → 末端）：ω1 = q̇1、α1 = q̈1、ω2 = q̇1 + q̇2、α2 = q̈1 + q̈2；a_E = α1 k × r1 − ω1² r1；a_c2 = a_E + α2 k × r_c2 − ω2² r_c2（平面里 k × r = (−r_y, r_x)）。
// 反向（末端 → 基座）：f2 = m2(a_c2 + 𝔤ŷ)，τ2 = I2α2 + r_c2 × f2；f1 = f2 + m1(a_c1 + 𝔤ŷ)，τ1 = τ2 + r1 × f2 + I1α1 + r_c1 × m1(a_c1 + 𝔤ŷ)。
// 拉格朗日式（R3-1）算出的 τ 与递推逐位相同；递推多给出关节里的力 f2（关节 2 的轴承和减速器输出端要扛的力）。
// 机器人：取放动作 (−60°, 90°) → (60°, −30°)，五次多项式，用时 T；末端 3 kg 工件并入连杆 2。关节 2 允许径向力 150 N（示例值，已含安全系数），求最短 T。
// 生活：16 kg 壶铃（质心距肩 0.65 m，手臂伸直当摆）从与竖直成 θ0 处荡下，最低点手上的拉力 F = m𝔤(3 − 2 cos θ0)。
const G_R32 = 9.81, ARM_R32 = { l1: 0.4, l2: 0.35, m1: 6, c1: 0.2, m2: 4, c2: 0.175 };
ARM_R32.I1 = ARM_R32.m1 * ARM_R32.l1 ** 2 / 12; ARM_R32.I2 = ARM_R32.m2 * ARM_R32.l2 ** 2 / 12;
const DR_R32 = Math.PI / 180, S0_R32 = { q: [30, 60], qd: [1.5, 2], qdd: [3, 4] }, FLIM_R32 = 150, MP_R32 = 3, KB_R32 = { m: 16, r: 0.65 };
const Q0_R32 = [-60, 90], Q1_R32 = [60, -30];
function link2_R32(mp) { const A = ARM_R32, m = A.m2 + mp, c = (A.m2 * A.c2 + mp * A.l2) / m; return { m, c, I: A.I2 + A.m2 * (A.c2 - c) ** 2 + mp * (A.l2 - c) ** 2 }; }
function rnea_R32(qdeg, qd, qdd, mp) {
  const A = ARM_R32, L2 = link2_R32(mp), a = qdeg[0] * DR_R32, b = (qdeg[0] + qdeg[1]) * DR_R32, e1 = [Math.cos(a), Math.sin(a)], e2 = [Math.cos(b), Math.sin(b)];
  const w1 = qd[0], al1 = qdd[0], w2 = qd[0] + qd[1], al2 = qdd[0] + qdd[1], acc = (al, w, r) => [-al * r[1] - w * w * r[0], al * r[0] - w * w * r[1]], cr = (r, f) => r[0] * f[1] - r[1] * f[0];
  const r1 = e1.map((v) => v * A.l1), rc1 = e1.map((v) => v * A.c1), rc2 = e2.map((v) => v * L2.c);
  const ac1 = acc(al1, w1, rc1), aE = acc(al1, w1, r1), t2 = acc(al2, w2, rc2), ac2 = [aE[0] + t2[0], aE[1] + t2[1]];
  const f2 = [L2.m * ac2[0], L2.m * (ac2[1] + G_R32)], fc1 = [A.m1 * ac1[0], A.m1 * (ac1[1] + G_R32)], tau2 = L2.I * al2 + cr(rc2, f2);
  const tau1 = tau2 + cr(r1, f2) + A.I1 * al1 + cr(rc1, fc1);
  return { w: [w1, w2], al: [al1, al2], aE, ac1, ac2, f2, f1: [f2[0] + fc1[0], f2[1] + fc1[1]], tau: [tau1, tau2] };
}
function lag_R32(qdeg, qd, qdd) {           // R3-1 的拉格朗日式（不带负载），用来对照
  const A = ARM_R32, q = qdeg.map((v) => v * DR_R32), c2 = Math.cos(q[1]), s2 = Math.sin(q[1]), h = A.m2 * A.l1 * A.c2 * s2;
  const M11 = A.I1 + A.I2 + A.m1 * A.c1 ** 2 + A.m2 * (A.l1 ** 2 + A.c2 ** 2 + 2 * A.l1 * A.c2 * c2), M12 = A.I2 + A.m2 * (A.c2 ** 2 + A.l1 * A.c2 * c2), M22 = A.I2 + A.m2 * A.c2 ** 2;
  const g1 = G_R32 * ((A.m1 * A.c1 + A.m2 * A.l1) * Math.cos(q[0]) + A.m2 * A.c2 * Math.cos(q[0] + q[1])), g2 = G_R32 * A.m2 * A.c2 * Math.cos(q[0] + q[1]);
  return [M11 * qdd[0] + M12 * qdd[1] - h * (2 * qd[0] * qd[1] + qd[1] ** 2) + g1, M12 * qdd[0] + M22 * qdd[1] + h * qd[0] ** 2 + g2];
}
function move_R32(T, n = 240) {             // 取放动作：返回 [t, |f2|, τ1, τ2] 的序列
  const out = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n, s = 10 * u ** 3 - 15 * u ** 4 + 6 * u ** 5, sd = (30 * u ** 2 - 60 * u ** 3 + 30 * u ** 4) / T, sdd = (60 * u - 180 * u ** 2 + 120 * u ** 3) / (T * T);
    const d = [0, 1].map((k) => (Q1_R32[k] - Q0_R32[k]) * DR_R32), r = rnea_R32([0, 1].map((k) => Q0_R32[k] + (Q1_R32[k] - Q0_R32[k]) * s), d.map((v) => v * sd), d.map((v) => v * sdd), MP_R32);
    out.push([u * T, Math.hypot(...r.f2), r.tau[0], r.tau[1]]);
  }
  return out;
}
const peak_R32 = (T) => Math.max(...move_R32(T).map((r) => r[1]));
const TMIN_R32 = (() => { let lo = 0.2, hi = 3; for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; if (peak_R32(m) > FLIM_R32) lo = m; else hi = m; } return hi; })();
const R0_R32 = rnea_R32(S0_R32.q, S0_R32.qd, S0_R32.qdd, 0), AC2_R32 = Math.hypot(...R0_R32.ac2);
const KBF_R32 = (th) => KB_R32.m * G_R32 * (3 - 2 * Math.cos(th * DR_R32));
const runs_R32 = {};

WQ.lab({
  title: ["R3-2 牛顿-欧拉递推", "R3-2 Recursive Newton–Euler"],
  goal: ["对两连杆臂一级一级向外推速度和加速度、再一级一级向里推力和力矩，结果与拉格朗日式逐位相同；用递推多出来的关节力给取放动作定最短用时，再算荡壶铃时手上的拉力。第二部分对 UR5e 六个关节做同样的递推并与 MuJoCo 比较。",
         "Push velocities and accelerations outward link by link, then forces and moments inward, and see the result equal the Lagrangian one digit for digit; use the joint forces the recursion also gives to set the shortest time for a pick-and-place move, then the pull on the hands in a kettlebell swing. Part 2 runs the same recursion on all six UR5e joints and compares it with MuJoCo."],
  scenes: [
    { id: "bench", name: ["两连杆臂：一步一步递推", "Two-link arm, step by step"], hide: ["T", "th0", "tin2", "fin"],
      problem: { title: ["实验台：手算一遍递推，和测到的一样吗", "Test rig: work the recursion by hand; does it match the measurement?"],
                 text: ["臂在 q = (30°, 60°)，q̇ = (1.5, 2) rad/s，q̈ = (3, 4) rad/s² 这一瞬间（参数同 R3-1）。先向外推：肘点加速度、连杆 2 质心加速度 |a_c2|；再向里推：连杆 2 受肘关节的力 f2、关节 2 的力矩 τ2。", "The arm at the instant q = (30°, 60°), q̇ = (1.5, 2) rad/s, q̈ = (3, 4) rad/s² (data as in R3-1). Outward: the elbow's acceleration and link 2's centre-of-mass acceleration |a_c2|; inward: the elbow force f2 on link 2 and joint 2's torque τ2."] } },
    { id: "robot", robot: true, name: ["取放动作的关节受力", "Joint loads in a pick-and-place move"], hide: ["q1", "q2", "ain", "tin2", "th0", "fin"],
      problem: { title: ["机器人问题：动作越快，关节 2 的轴承受力越大，最快能多快", "Robot problem: the faster the move, the harder joint 2's bearing works; how fast can it go?"],
                 text: ["末端拿 3 kg 工件，从 (−60°, 90°) 走到 (60°, −30°)，五次多项式。关节 2 的交叉滚子轴承和减速器输出端允许的径向力 150 N（示例值，已含安全系数）。改用时 T 跑一遍，看 |f2| 曲线，找最短的 T。", "Carrying a 3 kg part from (−60°, 90°) to (60°, −30°) on a quintic. Joint 2's crossed-roller bearing and gearbox output allow 150 N radial force (sample value, safety factor included). Change T, run it, read the |f2| curve and find the shortest T."] } },
    { id: "life", name: ["荡壶铃", "Kettlebell swing"], hide: ["q1", "q2", "ain", "tin2", "T"],
      problem: { title: ["生活中的例子：壶铃荡到最低点，手上的力是它重量的几倍", "Everyday example: at the bottom of a kettlebell swing, how many times its weight do the hands hold?"],
                 text: ["16 kg 壶铃，手臂伸直，质心距肩 0.65 m，从与竖直成 θ0 的地方荡下（不发力）。按牛顿-欧拉的思路 f = m(a + 𝔤)：最低点向心加速度多大，手上拉力多大？", "A 16 kg kettlebell on straight arms, its centre 0.65 m from the shoulders, swinging down from θ0 off vertical without pushing. In Newton–Euler terms f = m(a + 𝔤): what is the centripetal acceleration at the bottom, and the pull on the hands?"] } },
  ],
  params: [
    { id: "q1", name: ["看第几步：1 速度 2 加速度 3 力", "Show step: 1 velocity 2 acceleration 3 force"], min: 1, max: 3, step: 1, value: 1, unit: "", digits: 0 },
    { id: "q2", name: ["显示箭头比例", "Arrow scale"], min: 1, max: 5, step: 1, value: 3, unit: "", digits: 0 },
    { id: "ain", name: ["你算出的 |a_c2|", "Your |a_c2|"], min: 0, max: 20, step: 0.001, value: 0, unit: "m/s²", digits: 3 },
    { id: "tin2", name: ["你算出的 τ2", "Your τ2"], min: -20, max: 20, step: 0.001, value: 0, unit: "N·m", digits: 3 },
    { id: "T", name: ["动作用时 T", "Move time T"], min: 0.3, max: 2, step: 0.01, value: 1, unit: "s", digits: 2 },
    { id: "th0", name: ["起始角 θ0（与竖直）", "Start angle θ0 (from vertical)"], min: 10, max: 90, step: 1, value: 45, unit: "°", digits: 0 },
    { id: "fin", name: ["你算出的拉力", "Your pull"], min: 0, max: 600, step: 0.1, value: 0, unit: "N", digits: 1 },
  ],
  buttons: [{ id: "asub", name: ["提交 |a_c2|", "Submit |a_c2|"], primary: true }, { id: "tsub", name: ["提交 τ2", "Submit τ2"] }, { id: "run", name: ["按 T 跑一遍", "Run with T"] }, { id: "Tsub", name: ["这个 T 最短", "This T is the shortest"] }, { id: "fsub", name: ["提交拉力", "Submit pull"] }],
  tasks: [
    { id: "fwd", text: ["实验台：向外递推，算连杆 2 质心加速度 |a_c2|，提交（差 2% 以内）。", "Rig: recurse outward, compute |a_c2| of link 2 and submit (within 2%)."], demo: { scene: "bench", set: { ain: +AC2_R32.toFixed(3) }, press: ["asub"], wait: 1 } },
    { id: "bwd", text: ["实验台：向里递推，算关节 2 的力矩 τ2，提交（与传感器差 1% 以内），并和拉格朗日式对照。", "Rig: recurse inward, compute joint 2's torque τ2 and submit (within 1% of the sensor); compare with the Lagrangian form."], demo: { scene: "bench", set: { tin2: +R0_R32.tau[1].toFixed(3) }, press: ["tsub"], wait: 1 } },
    { id: "move", robot: true, text: ["取放：跑几次不同的 T，找关节 2 受力刚好 150 N 的最短用时，按“这个 T 最短”（不短于它，长不超过 0.03 s；要先跑过这个 T）。", "Pick-and-place: run several T and find the shortest time keeping joint 2 at 150 N; press This T is the shortest (not below it, at most 0.03 s above; that T must have been run)."],
      demo: { scene: "robot", set: { T: Math.ceil(TMIN_R32 * 100) / 100 }, press: ["run", "Tsub"], wait: 1 } },
    { id: "life", text: ["壶铃：θ0 = 70°，算最低点手上的拉力，提交（差 2% 以内）。", "Kettlebell: with θ0 = 70°, compute the pull on the hands at the bottom and submit (within 2%)."], demo: { scene: "life", set: { th0: 70, fin: +KBF_R32(70).toFixed(1) }, press: ["fsub"], wait: 1 } },
  ],
  think: ["递推每一步只用到相邻两根连杆的量，为什么比拉格朗日式更适合实时控制（计算量随关节数怎样增长）？拉格朗日式为什么得不到 f2？取放动作里 |f2| 的峰值出现在动作的哪一段，主要来自哪一项（重力、切向、向心）？",
          "Each step uses only two neighbouring links: why is the recursion better suited to real-time control (how does the work grow with the number of joints)? Why does the Lagrangian form not give f2? Where in the move does |f2| peak, and which term (gravity, tangential, centripetal) dominates?"],

  reset(api, s) { s.msg = s.msg || ""; s.shown = s.shown || 0; },
  change(api, s, pid) { if (pid !== "q1" && pid !== "q2") { s.msg = ""; } },
  action(id, api, s) {
    const p = api.p, sc = api.scene, f = api.fmt, r = R0_R32;
    if (id === "asub" && sc === "bench") { if (Math.abs(p.ain - AC2_R32) <= 0.02 * AC2_R32) { api.done("fwd"); s.shown = Math.max(s.shown, 1); s.msg = api.T(`对了：a_E = (${f(r.aE[0], 3)}, ${f(r.aE[1], 3)})，a_c2 = (${f(r.ac2[0], 3)}, ${f(r.ac2[1], 3)}) m/s²，|a_c2| = ${f(AC2_R32, 3)}。`, `Correct: a_E = (${f(r.aE[0], 3)}, ${f(r.aE[1], 3)}), a_c2 = (${f(r.ac2[0], 3)}, ${f(r.ac2[1], 3)}) m/s², |a_c2| = ${f(AC2_R32, 3)}.`); }
      else s.msg = api.T("不对：肘点加速度加上连杆 2 自己的切向项 α2 k × r_c2 和向心项 −ω2² r_c2（ω2 = q̇1 + q̇2）。", "Not right: add link 2's own tangential α2 k × r_c2 and centripetal −ω2² r_c2 terms to the elbow's acceleration (ω2 = q̇1 + q̇2)."); }
    if (id === "tsub" && sc === "bench") { const meas = r.tau[1] * (1 + 0.003 * Math.sin(17.3)); const L = lag_R32(S0_R32.q, S0_R32.qd, S0_R32.qdd);
      if (Math.abs(p.tin2 - meas) <= 0.01 * Math.abs(meas)) { api.done("bwd"); s.shown = 2; s.msg = api.T(`传感器 τ2 = ${f(meas, 3)} N·m。递推 τ = (${f(r.tau[0], 4)}, ${f(r.tau[1], 4)})，拉格朗日式 (${f(L[0], 4)}, ${f(L[1], 4)})：一样。f2 = (${f(r.f2[0], 2)}, ${f(r.f2[1], 2)}) N。`, `Sensor τ2 = ${f(meas, 3)} N·m. Recursion τ = (${f(r.tau[0], 4)}, ${f(r.tau[1], 4)}), Lagrangian (${f(L[0], 4)}, ${f(L[1], 4)}): the same. f2 = (${f(r.f2[0], 2)}, ${f(r.f2[1], 2)}) N.`); }
      else s.msg = api.T("不对：f2 = m2(a_c2 + 𝔤ŷ)，τ2 = I2α2 + r_c2 × f2（对肘取矩）。", "Not right: f2 = m2(a_c2 + 𝔤ŷ), τ2 = I2α2 + r_c2 × f2 (moments about the elbow)."); }
    if (id === "run" && sc === "robot") { runs_R32[p.T.toFixed(2)] = peak_R32(p.T); s.run = move_R32(p.T); s.msg = api.T(`T = ${f(p.T, 2)} s：|f2| 峰值 ${f(runs_R32[p.T.toFixed(2)], 1)} N。`, `T = ${f(p.T, 2)} s: peak |f2| ${f(runs_R32[p.T.toFixed(2)], 1)} N.`); }
    if (id === "Tsub" && sc === "robot") {
      if (runs_R32[p.T.toFixed(2)] == null) { s.msg = api.T("先按这个 T 跑一遍。", "Run this T first."); return; }
      if (p.T >= TMIN_R32 - 1e-9 && p.T <= TMIN_R32 + 0.03) { api.done("move"); s.msg = api.T(`对了：最短 ${f(TMIN_R32, 3)} s（更快 |f2| 就超 150 N）。`, `Correct: shortest ${f(TMIN_R32, 3)} s (faster and |f2| exceeds 150 N).`); }
      else s.msg = p.T < TMIN_R32 ? api.T("超了：这个 T 下 |f2| 超过 150 N。", "Over: at this T |f2| exceeds 150 N.") : api.T("没超，但还能再快。", "Within limits, but it can go faster.");
    }
    if (id === "fsub" && sc === "life") { if (p.th0 !== 70) { s.msg = api.T("先把 θ0 设成 70°。", "Set θ0 to 70° first."); return; }
      const F = KBF_R32(70); if (Math.abs(p.fin - F) <= 0.02 * F) { api.done("life"); s.msg = api.T(`对了：v² = 2𝔤r(1 − cos θ0)，a = v²/r，F = m(𝔤 + a) = ${f(F, 1)} N，是重量的 ${f(F / (KB_R32.m * G_R32), 2)} 倍。`, `Correct: v² = 2𝔤r(1 − cos θ0), a = v²/r, F = m(𝔤 + a) = ${f(F, 1)} N, ${f(F / (KB_R32.m * G_R32), 2)} times its weight.`); }
      else s.msg = api.T("不对：最低点加速度向上（向心），手要提供 m(𝔤 + v²/r)。", "Not right: at the bottom the acceleration points up (centripetal); the hands supply m(𝔤 + v²/r)."); }
  },
  results(api, s) { const p = api.p, r = R0_R32; return { aex: r.aE[0].toFixed(3), aey: r.aE[1].toFixed(3), ac2: AC2_R32.toFixed(3), f2x: r.f2[0].toFixed(2), f2y: r.f2[1].toFixed(2), tau1: r.tau[0].toFixed(3), tau2: r.tau[1].toFixed(3), T: p.T.toFixed(2), pk: (runs_R32[p.T.toFixed(2)] ?? peak_R32(p.T)).toFixed(1), tmin: TMIN_R32.toFixed(3), kb: KBF_R32(70).toFixed(1) }; },
  readouts(api, s) {
    const p = api.p, sc = api.scene, f = api.fmt, rows = [], r = R0_R32;
    if (sc === "bench") { rows.push([["ω = (ω1, ω2)", "ω = (ω1, ω2)"], `(${f(r.w[0], 2)}, ${f(r.w[1], 2)}) rad/s`], [["α = (α1, α2)", "α = (α1, α2)"], `(${f(r.al[0], 2)}, ${f(r.al[1], 2)}) rad/s²`]);
      if (s.shown >= 1) rows.push([["a_c2", "a_c2"], `(${f(r.ac2[0], 3)}, ${f(r.ac2[1], 3)}) m/s²`]); if (s.shown >= 2) rows.push([["f2 / τ", "f2 / τ"], `(${f(r.f2[0], 2)}, ${f(r.f2[1], 2)}) N / (${f(r.tau[0], 3)}, ${f(r.tau[1], 3)}) N·m`]); }
    if (sc === "robot") rows.push([["允许 |f2|", "Allowed |f2|"], "150 N"], [["跑过的 T → 峰值", "Runs: T → peak"], Object.keys(runs_R32).length ? Object.entries(runs_R32).map(([k, v]) => `${k} s → ${f(v, 0)} N`).join("; ") : "—"]);
    if (sc === "life") rows.push([["壶铃重量", "Kettlebell weight"], `${f(KB_R32.m * G_R32, 1)} N`]);
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api, s) {
    const { w, h } = api, css = api.css, p = api.p, sc = api.scene, ink = css("--ink"), mu = css("--muted"), A = ARM_R32;
    const arm = (q, O, S, mp) => { const a = q[0] * DR_R32, b = (q[0] + q[1]) * DR_R32, E = [O[0] + A.l1 * S * Math.cos(a), O[1] - A.l1 * S * Math.sin(a)], T = [E[0] + A.l2 * S * Math.cos(b), E[1] - A.l2 * S * Math.sin(b)];
      api.rect(O[0] - 22, O[1] + 8, 44, 14, css("--line"), ink); api.line(...O, ...E, "#90a4ae", 12); api.line(...E, ...T, "#b0bec5", 9); api.circle(...O, 6, "#fff", ink); api.circle(...E, 5, "#fff", ink);
      if (mp) api.rect(T[0] - 9, T[1] - 9, 18, 18, "#d7b98e", ink); return { O, E, T, a, b }; };
    if (sc === "bench") {
      const S = Math.min(w * 0.5, h * 0.7) / 0.75 * 0.8, g = arm(S0_R32.q, [w * 0.3, h * 0.62], S, 0), r = R0_R32, k = [0.6, 1.2, 2, 3, 4.5][p.q2 - 1];
      const c2 = [g.E[0] + A.c2 * S * Math.cos(g.b), g.E[1] - A.c2 * S * Math.sin(g.b)]; api.circle(...c2, 4, css("--red"));
      if (p.q1 === 1) { api.label(api.T(`第 1 步（向外）：ω1 = ${r.w[0]}、ω2 = ${r.w[1]} rad/s`, `step 1 (outward): ω1 = ${r.w[0]}, ω2 = ${r.w[1]} rad/s`), w * 0.04, h * 0.07, ink, 13); }
      if (p.q1 === 2) { api.label(api.T("第 2 步（向外）：肘点和质心的加速度（提交 |a_c2| 后画出）", "step 2 (outward): elbow and c.o.m. accelerations (drawn after you submit |a_c2|)"), w * 0.04, h * 0.07, ink, 13);
        if (s.shown >= 1) { api.arrow(g.E[0], g.E[1], g.E[0] + r.aE[0] * 12 * k, g.E[1] - r.aE[1] * 12 * k, "#1e88e5", 2); api.label("a_E", g.E[0] + r.aE[0] * 12 * k + 4, g.E[1] - r.aE[1] * 12 * k, "#1e88e5", 12); api.arrow(c2[0], c2[1], c2[0] + r.ac2[0] * 12 * k, c2[1] - r.ac2[1] * 12 * k, css("--red"), 2); api.label("a_c2", c2[0] + r.ac2[0] * 12 * k + 4, c2[1] - r.ac2[1] * 12 * k, css("--red"), 12); } }
      if (p.q1 === 3) { api.label(api.T("第 3 步（向里）：肘关节给连杆 2 的力 f2（提交 τ2 后画出）", "step 3 (inward): the elbow's force f2 on link 2 (drawn after you submit τ2)"), w * 0.04, h * 0.07, ink, 13);
        if (s.shown >= 2) { api.arrow(g.E[0], g.E[1], g.E[0] + r.f2[0] * k, g.E[1] - r.f2[1] * k, "#2e7d32", 2.5); api.label(`f2 = ${api.fmt(Math.hypot(...r.f2), 1)} N`, g.E[0] + r.f2[0] * k + 6, g.E[1] - r.f2[1] * k, "#2e7d32", 12); } }
      const tx = w * 0.64; let ty = h * 0.16; [`q = (30°, 60°)`, `q̇ = (1.5, 2) rad/s`, `q̈ = (3, 4) rad/s²`, `l1 0.40, l2 0.35 m; m1 6, m2 4 kg`, `c1 0.20, c2 0.175 m; Ii = mi·li²/12`].forEach((t) => { api.label(t, tx, ty, mu, 12); ty += 18; });
    }
    if (sc === "robot") {
      const S = Math.min(w * 0.3, h * 0.42) / 0.75, O = [w * 0.24, h * 0.56];
      [Q0_R32, Q1_R32].forEach((q, i) => { const a = q[0] * DR_R32, b = (q[0] + q[1]) * DR_R32, E = [O[0] + A.l1 * S * Math.cos(a), O[1] - A.l1 * S * Math.sin(a)], T = [E[0] + A.l2 * S * Math.cos(b), E[1] - A.l2 * S * Math.sin(b)]; api.line(...O, ...E, css("--line"), 6, [4, 4]); api.line(...E, ...T, css("--line"), 5, [4, 4]); api.label(i ? "B" : "A", T[0] + 8, T[1], mu, 13); });
      arm(Q0_R32, O, S, 1);
      const run = s.run, pts = run ? run.map((r) => [r[0], r[1]]) : [], tm = run ? run[run.length - 1][0] : p.T;
      const o = api.plot(w * 0.52, h * 0.1, w * 0.44, h * 0.62, run ? [{ pts, color: "#1e88e5" }] : [], { xmin: 0, xmax: Math.max(tm, 0.5), ymin: 0, ymax: 320, xlabel: "t / s", ylabel: "|f2| / N" });
      api.line(o.X(0), o.Y(FLIM_R32), o.X(Math.max(tm, 0.5)), o.Y(FLIM_R32), css("--red"), 1.5); api.label("150 N", o.X(Math.max(tm, 0.5)) - 4, o.Y(FLIM_R32) - 6, css("--red"), 11, "right");
      if (!run) api.label(api.T("按“按 T 跑一遍”画出 |f2|(t)", "press Run with T to draw |f2|(t)"), o.X(0) + 10, o.Y(250), mu, 12);
    }
    if (sc === "life") {
      const O = [w * 0.42, h * 0.16], R = h * 0.55, th = p.th0 * DR_R32;
      api.circle(O[0], O[1] - 22, 16, "#f5d6b8", ink); api.line(O[0] - 40, O[1], O[0] + 40, O[1], ink, 3);
      const ctx = api.ctx; ctx.save(); ctx.setLineDash([4, 4]); ctx.strokeStyle = css("--line"); ctx.beginPath(); ctx.arc(O[0], O[1], R, Math.PI / 2 - th, Math.PI / 2 + th); ctx.stroke(); ctx.restore();
      const P0 = [O[0] - R * Math.sin(th), O[1] + R * Math.cos(th)], B = [O[0], O[1] + R];
      api.line(...O, ...P0, css("--line"), 4, [5, 4]); api.circle(...P0, 14, "#cfd8dc", mu); api.label(`θ0 = ${p.th0}°`, P0[0] - 10, P0[1] - 22, mu, 12, "right");
      api.line(...O, ...B, "#e0a878", 7); api.circle(...B, 18, "#37474f", ink); api.label("16 kg", B[0] + 24, B[1] + 4, ink, 12);
      api.arrow(B[0] + 60, B[1] + 20, B[0] + 60, B[1] - 40, css("--red"), 2); api.label(api.T("加速度向上（向心）", "acceleration up (centripetal)"), B[0] + 68, B[1] - 20, css("--red"), 12);
      api.label("r = 0.65 m", O[0] + 8, O[1] + R / 2, mu, 12);
    }
  },
});
