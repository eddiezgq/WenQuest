// R3-1 拉格朗日建模（验证性，第 207 轮新写；第二部分取自《机器人学》24.2，UR5e 力矩分成惯性、速度、重力三项）。
// 竖直平面 2R 臂（角度从水平量起、逆时针为正），拉格朗日方程得 τ = M(q)q̈ + C(q,q̇)q̇ + g(q)：
//   g1 = (m1c1 + m2l1)𝔤 cos q1 + m2c2𝔤 cos(q1+q2)，g2 = m2c2𝔤 cos(q1+q2)；
//   M11 = I1 + I2 + m1c1² + m2(l1² + c2² + 2l1c2 cos q2)，M12 = I2 + m2(c2² + l1c2 cos q2)，M22 = I2 + m2c2²（Ii 对质心）。
// 实验台（示例值，按 WQ-CR5 前两段量级）：l1 0.40 m、l2 0.35 m；m1 6 kg、c1 0.20 m、I1 = m1l1²/12；m2 4 kg、c2 0.175 m、I2 = m2l2²/12。
// 关节力矩传感器读数带 ±0.4% 噪声（固定种子，按姿态）。惯量试验：抱闸锁住关节 2、重力已补偿，关节 1 加 5 N·m 阶跃，测起始角加速度 θ̈1 = Δτ/M11。
// 机器人：小码垛臂（同一台臂）关节 1 减速电机额定 80 N·m，箱子挂在末端；最差姿态水平伸直，最大负载 (80 − g1(0,0))/(𝔤(l1+l2))。
// 生活：手臂水平伸直举 5 kg 哑铃（上臂 0.30 m、2.0 kg、质心距肩 0.13 m；前臂连手 1.6 kg、质心距肘 0.15 m，哑铃距肘 0.33 m，示例值）。
const G_R31 = 9.81, ARM_R31 = { l1: 0.4, l2: 0.35, m1: 6, c1: 0.2, m2: 4, c2: 0.175 };
ARM_R31.I1 = ARM_R31.m1 * ARM_R31.l1 ** 2 / 12; ARM_R31.I2 = ARM_R31.m2 * ARM_R31.l2 ** 2 / 12;
const DR_R31 = Math.PI / 180, DTAU_R31 = 5, RATED_R31 = 80;
function nz_R31(a, b, k) { const x = Math.sin(a * 12.9898 + b * 78.233 + k * 37.719) * 43758.5453; return 1 + 0.004 * (2 * (x - Math.floor(x)) - 1); }
function grav_R31(q1, q2, mp, A) {          // 静力矩（含末端负载 mp，质点在末端）；A 为臂参数
  const a = q1 * DR_R31, b = (q1 + q2) * DR_R31, L = A.l1;
  return [G_R31 * ((A.m1 * A.c1 + (A.m2 + mp) * L) * Math.cos(a) + (A.m2 * A.c2 + mp * A.l2) * Math.cos(b)), G_R31 * (A.m2 * A.c2 + mp * A.l2) * Math.cos(b)];
}
const M11_R31 = (q2) => { const A = ARM_R31; return A.I1 + A.I2 + A.m1 * A.c1 ** 2 + A.m2 * (A.l1 ** 2 + A.c2 ** 2 + 2 * A.l1 * A.c2 * Math.cos(q2 * DR_R31)); };
const MPMAX_R31 = (RATED_R31 - grav_R31(0, 0, 0, ARM_R31)[0]) / (G_R31 * (ARM_R31.l1 + ARM_R31.l2));
const HUM_R31 = { l1: 0.30, l2: 0.33, m1: 2.0, c1: 0.13, m2: 1.6, c2: 0.15 };   // 上臂 / 前臂连手（l2：肘到哑铃）
const SHOULDER_R31 = (q1, q2, mp) => grav_R31(q1, q2, mp, HUM_R31);
const SH0_R31 = SHOULDER_R31(0, 0, 5)[0];

WQ.lab({
  title: ["R3-1 拉格朗日建模", "R3-1 Lagrangian modelling"],
  goal: ["用拉格朗日方程写出竖直平面两连杆臂的重力项和质量矩阵，用关节力矩传感器和锁关节的惯量试验核对；再用它给码垛臂定最大负载、算举哑铃时肩上的力矩。第二部分在三维里把 UR5e 的力矩拆成惯性、速度、重力三项。",
         "Write the gravity terms and mass matrix of a two-link arm in a vertical plane with Lagrange's equations and check them with the joint torque sensors and a locked-joint inertia test; then use the model to rate a palletizing arm's payload and find the shoulder torque when lifting a dumbbell. Part 2 splits UR5e's torques into inertia, velocity and gravity terms in 3D."],
  scenes: [
    { id: "bench", name: ["两连杆臂实验台", "Two-link arm rig"], hide: ["mp", "mpin", "tsh"],
      problem: { title: ["实验台：模型算的力矩和传感器读的对得上吗", "Test rig: does the model's torque match the sensors?"],
                 text: ["两段臂 0.40 m / 0.35 m、6 kg / 4 kg，质心在各段中点附近（见画面右上角）。先手算 (30°, 45°) 时关节 1 要多大力矩才能托住，提交后看传感器读数。再锁住关节 2，在关节 1 上加 5 N·m 阶跃，量角加速度，核对 M11。", "Links 0.40 m / 0.35 m, 6 kg / 4 kg, centres of mass near mid-length (see top right of the picture). First compute by hand the joint 1 torque that holds the arm at (30°, 45°) and submit to see the sensor. Then lock joint 2, apply a 5 N·m step on joint 1, measure the angular acceleration and check M11."] } },
    { id: "robot", robot: true, name: ["码垛臂的最大负载", "Palletizing arm payload"], hide: ["tin", "min", "tsh"],
      problem: { title: ["机器人问题：这台臂最多能拿多重的箱子", "Robot problem: how heavy a box can this arm carry?"],
                 text: ["同一台臂当小码垛机用，箱子挂在末端。关节 1 的减速电机额定 80 N·m（静止托住也不能超）。哪个姿态最吃力？在那个姿态下最多能拿多少千克？", "The same arm used as a small palletizer, the box hanging at the tip. Joint 1's gearmotor is rated 80 N·m, holding still included. Which pose is the hardest, and how many kilograms can it carry there?"] } },
    { id: "life", name: ["举哑铃", "Lifting a dumbbell"], hide: ["tin", "min", "mp", "mpin"],
      problem: { title: ["生活中的例子：手臂伸直举哑铃，肩膀为什么那么累", "Everyday example: why does holding a dumbbell at arm's length tire the shoulder so fast?"],
                 text: ["上臂 0.30 m、2.0 kg（质心距肩 0.13 m），前臂连手 1.6 kg（质心距肘 0.15 m），哑铃 5 kg 距肘 0.33 m。手臂水平伸直时肩关节要出多大力矩？弯肘 90°（前臂竖直）时呢？", "Upper arm 0.30 m, 2.0 kg (centre 0.13 m from the shoulder); forearm and hand 1.6 kg (centre 0.15 m from the elbow); a 5 kg dumbbell 0.33 m from the elbow. What shoulder torque holds the arm straight out horizontally? And with the elbow bent 90° (forearm upright)?"] } },
  ],
  params: [
    { id: "q1", name: ["关节 1 角 q1（从水平量起）", "Joint 1 angle q1 (from horizontal)"], min: -90, max: 90, step: 1, value: 0, unit: "°", digits: 0 },
    { id: "q2", name: ["关节 2 角 q2（相对上一段）", "Joint 2 angle q2 (relative)"], min: -150, max: 150, step: 1, value: 0, unit: "°", digits: 0 },
    { id: "mp", name: ["末端负载", "Tip payload"], min: 0, max: 10, step: 0.1, value: 0, unit: "kg", digits: 1 },
    { id: "tin", name: ["你算出的 τ1（托住）", "Your τ1 (holding)"], min: 0, max: 60, step: 0.01, value: 0, unit: "N·m", digits: 2 },
    { id: "min", name: ["你算出的 M11", "Your M11"], min: 0, max: 3, step: 0.001, value: 0, unit: "kg·m²", digits: 3 },
    { id: "mpin", name: ["你定的最大负载", "Your payload rating"], min: 0, max: 10, step: 0.01, value: 0, unit: "kg", digits: 2 },
    { id: "tsh", name: ["你算出的肩力矩", "Your shoulder torque"], min: 0, max: 60, step: 0.01, value: 0, unit: "N·m", digits: 2 },
  ],
  buttons: [{ id: "tsub", name: ["提交 τ1", "Submit τ1"], primary: true }, { id: "acc", name: ["锁关节 2，加 5 N·m 阶跃", "Lock joint 2, 5 N·m step"] }, { id: "msub", name: ["提交 M11", "Submit M11"] },
            { id: "psub", name: ["提交最大负载", "Submit payload"] }, { id: "ssub", name: ["提交肩力矩", "Submit shoulder torque"] }],
  tasks: [
    { id: "grav", text: ["实验台：摆到 (30°, 45°)，手算托住所需的 τ1，提交（与传感器差 2% 以内）。", "Rig: set (30°, 45°), compute the holding τ1 by hand and submit (within 2% of the sensor)."],
      demo: { scene: "bench", set: { q1: 30, q2: 45, tin: +grav_R31(30, 45, 0, ARM_R31)[0].toFixed(2) }, press: ["tsub"], wait: 1 } },
    { id: "mass", text: ["实验台：q2 = 60° 时手算 M11，做一次锁关节阶跃试验，提交 M11（与试验差 2% 以内）。", "Rig: at q2 = 60° compute M11, run the locked-joint step test and submit M11 (within 2% of the test)."],
      demo: { scene: "bench", set: { q2: 60, min: +M11_R31(60).toFixed(3) }, press: ["acc", "msub"], wait: 1 } },
    { id: "pay", robot: true, text: ["码垛臂：找出最吃力的姿态，定关节 1 不超 80 N·m 的最大负载，提交（不超过它，且少不超过 0.1 kg）。", "Palletizer: find the hardest pose and rate the largest payload that keeps joint 1 within 80 N·m; submit (not above it, at most 0.1 kg below)."],
      demo: { scene: "robot", set: { q1: 0, q2: 0, mpin: Math.floor(MPMAX_R31 * 100) / 100 }, press: ["psub"], wait: 1 } },
    { id: "life", text: ["举哑铃：手臂水平伸直，算肩关节力矩，提交（差 2% 以内）。", "Dumbbell: with the arm straight out horizontally, compute the shoulder torque and submit (within 2%)."],
      demo: { scene: "life", set: { q1: 0, q2: 0, tsh: +SH0_R31.toFixed(2) }, press: ["ssub"], wait: 1 } },
  ],
  think: ["g(q) 只和姿态有关、M(q) 只和 q2 有关，为什么？关节 1 在 q2 = 0 和 q2 = 180° 时 M11 差几倍，对伺服调参有什么影响？举哑铃时把肘弯起来为什么省力——用拉格朗日模型里的哪一项说明？",
          "Why does g(q) depend only on the pose and M(q) only on q2? By how much does M11 differ between q2 = 0 and 180°, and what does that mean for servo tuning? Why is bending the elbow easier when holding a dumbbell, in terms of which term of the model?"],

  reset(api, s) { s.msg = s.msg || ""; s.acc = null; s.shown = s.shown || false; },
  change(api, s) { s.msg = ""; s.acc = null; s.shown = false; },
  action(id, api, s) {
    const p = api.p, sc = api.scene, f = api.fmt;
    if (id === "tsub" && sc === "bench") {
      const meas = grav_R31(p.q1, p.q2, 0, ARM_R31)[0] * nz_R31(p.q1, p.q2, 1); s.shown = true;
      if (Math.abs(p.tin - meas) <= 0.02 * Math.abs(meas) && Math.abs(meas) > 1) {
        if (p.q1 === 30 && p.q2 === 45) api.done("grav");
        s.msg = api.T(`传感器 τ1 = ${f(meas, 2)} N·m，你的模型差 ${f(100 * (p.tin / meas - 1), 1)}%：对得上。`, `Sensor τ1 = ${f(meas, 2)} N·m; your model is ${f(100 * (p.tin / meas - 1), 1)}% off: it matches.`);
      } else s.msg = api.T(`传感器 τ1 = ${f(meas, 2)} N·m，差得太多。两段的重力对关节 1 都有力臂。`, `Sensor τ1 = ${f(meas, 2)} N·m: too far off. Both links' weights have a lever arm about joint 1.`);
    }
    if (id === "acc" && sc === "bench") { s.acc = DTAU_R31 / M11_R31(p.q2) * nz_R31(p.q2, 3.3, 2); s.msg = api.T(`锁住关节 2 后关节 1 的起始角加速度 θ̈1 = ${f(s.acc, 3)} rad/s²。`, `With joint 2 locked, joint 1 starts at θ̈1 = ${f(s.acc, 3)} rad/s².`); }
    if (id === "msub" && sc === "bench") {
      if (!s.acc) { s.msg = api.T("先做一次阶跃试验。", "Run the step test first."); return; }
      const mt = DTAU_R31 / s.acc;
      if (Math.abs(p.min - mt) <= 0.02 * mt) { if (p.q2 === 60) api.done("mass"); s.msg = api.T(`试验得 M11 = Δτ/θ̈1 = ${f(mt, 3)} kg·m²，与你的 ${f(p.min, 3)} 对得上。`, `Test gives M11 = Δτ/θ̈1 = ${f(mt, 3)} kg·m², matching your ${f(p.min, 3)}.`); }
      else s.msg = api.T(`试验得 ${f(mt, 3)} kg·m²，不对。别忘了 I1、I2 是对质心的，还要加 m·d²。`, `The test gives ${f(mt, 3)} kg·m²: not right. I1 and I2 are about the centres of mass; add m·d².`);
    }
    if (id === "psub" && sc === "robot") {
      if (p.mpin <= MPMAX_R31 + 1e-9 && p.mpin >= MPMAX_R31 - 0.1) { api.done("pay"); s.msg = api.T(`对了：水平伸直最吃力，最大负载 ${f(MPMAX_R31, 2)} kg（这时 τ1 = 80 N·m）。`, `Correct: straight out horizontally is hardest; the rating is ${f(MPMAX_R31, 2)} kg (τ1 = 80 N·m there).`); }
      else s.msg = p.mpin > MPMAX_R31 ? api.T("超了：水平伸直时关节 1 会超过 80 N·m。", "Too much: straight out horizontally joint 1 would exceed 80 N·m.") : api.T("安全，但定得太保守。", "Safe, but too conservative.");
    }
    if (id === "ssub" && sc === "life") {
      if (p.q1 !== 0 || p.q2 !== 0) { s.msg = api.T("先把手臂摆成水平伸直（0°, 0°）。", "Put the arm straight out horizontally (0°, 0°) first."); return; }
      if (Math.abs(p.tsh - SH0_R31) <= 0.02 * SH0_R31) { api.done("life"); s.msg = api.T(`对了：${f(SH0_R31, 1)} N·m；弯肘 90° 只要 ${f(SHOULDER_R31(0, 90, 5)[0], 1)} N·m。`, `Correct: ${f(SH0_R31, 1)} N·m; with the elbow bent 90° only ${f(SHOULDER_R31(0, 90, 5)[0], 1)} N·m.`); }
      else s.msg = api.T("不对：上臂、前臂、哑铃三个重力对肩的力矩加起来。", "Not right: add the moments of the upper arm, forearm and dumbbell about the shoulder.");
    }
  },
  results(api, s) { const p = api.p; return { q1: String(p.q1), q2: String(p.q2), tau1: grav_R31(p.q1, p.q2, 0, ARM_R31)[0].toFixed(2), tau2: grav_R31(p.q1, p.q2, 0, ARM_R31)[1].toFixed(2), acc: s.acc ? s.acc.toFixed(3) : "", m11: M11_R31(p.q2).toFixed(3), m11a: M11_R31(0).toFixed(3), m11b: M11_R31(180).toFixed(3), mpmax: MPMAX_R31.toFixed(2), tsh: SH0_R31.toFixed(1), tsh90: SHOULDER_R31(0, 90, 5)[0].toFixed(1) }; },
  readouts(api, s) {
    const p = api.p, sc = api.scene, f = api.fmt, rows = [];
    if (sc === "robot") { const t = grav_R31(p.q1, p.q2, p.mp, ARM_R31)[0] * nz_R31(p.q1, p.q2 + p.mp, 4); rows.push([["关节 1 传感器（托住）", "Joint 1 sensor (holding)"], `${f(t, 1)} N·m`], [["额定", "Rated"], "80 N·m"]); }
    if (sc === "bench") rows.push([["关节 2 传感器（托住）", "Joint 2 sensor (holding)"], s.shown ? `${f(grav_R31(p.q1, p.q2, 0, ARM_R31)[1] * nz_R31(p.q1, p.q2, 5), 2)} N·m` : api.T("提交 τ1 后显示", "shown after you submit τ1")]);
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api, s) {
    const { w, h } = api, css = api.css, p = api.p, sc = api.scene, ink = css("--ink"), mu = css("--muted");
    const life = sc === "life", A = life ? HUM_R31 : ARM_R31, S = Math.min(w * 0.55, h * 0.75) / (A.l1 + A.l2) * 0.85, O = [w * 0.32, h * 0.55];
    const a = p.q1 * DR_R31, b = (p.q1 + p.q2) * DR_R31, E = [O[0] + A.l1 * S * Math.cos(a), O[1] - A.l1 * S * Math.sin(a)], T = [E[0] + A.l2 * S * Math.cos(b), E[1] - A.l2 * S * Math.sin(b)];
    if (life) { api.circle(O[0] - 8, O[1] - 46, 18, "#f5d6b8", ink); api.line(O[0] - 8, O[1] - 26, O[0] - 8, O[1] + 90, ink, 10); }
    else { api.rect(O[0] - 26, O[1] + 8, 52, 18, css("--line"), ink); api.line(O[0], O[1], O[0], O[1] + 8, ink, 6); }
    api.line(...O, ...E, life ? "#e0a878" : "#90a4ae", 14); api.line(...E, ...T, life ? "#e0a878" : "#b0bec5", 10);
    api.circle(...O, 7, "#fff", ink); api.circle(...E, 6, "#fff", ink);
    const c1 = [O[0] + A.c1 * S * Math.cos(a), O[1] - A.c1 * S * Math.sin(a)], c2 = [E[0] + A.c2 * S * Math.cos(b), E[1] - A.c2 * S * Math.sin(b)];
    [c1, c2].forEach((c, i) => { api.circle(...c, 4, css("--red")); api.arrow(c[0], c[1], c[0], c[1] + 28, css("--red"), 1.5); api.label(`m${i + 1}g`, c[0] + 5, c[1] + 26, css("--red"), 11); });
    const mp = life ? 5 : sc === "robot" ? p.mp : 0;
    if (mp > 0) { const bs = 10 + 3 * Math.sqrt(mp); if (life) { api.rect(T[0] - 5, T[1] - bs, 10, 2 * bs, "#455a64", ink); } else { api.line(T[0], T[1], T[0], T[1] + 16, ink, 1.5); api.rect(T[0] - bs, T[1] + 16, 2 * bs, 1.6 * bs, "#d7b98e", ink); } api.label(`${mp} kg`, T[0] + bs + 4, T[1] + 30, ink, 11); }
    if (sc === "bench" && s.acc) { api.arrow(O[0] + 40, O[1] - 40, O[0] + 22, O[1] - 58, css("--accent"), 2); api.label(`θ̈1 = ${api.fmt(s.acc, 3)} rad/s²`, O[0] + 44, O[1] - 44, css("--accent"), 12); api.label(api.T("关节 2 抱闸锁住", "joint 2 locked"), E[0] + 10, E[1] + 18, mu, 11); }
    const tx = w * 0.6; let ty = h * 0.08; const ln = (t) => { api.label(t, tx, ty, mu, 12); ty += 18; };
    if (life) { ln(api.T("上臂 0.30 m、2.0 kg、质心距肩 0.13 m", "upper arm 0.30 m, 2.0 kg, c = 0.13 m")); ln(api.T("前臂连手 1.6 kg、质心距肘 0.15 m", "forearm + hand 1.6 kg, c = 0.15 m")); ln(api.T("哑铃 5 kg、距肘 0.33 m", "dumbbell 5 kg, 0.33 m from elbow")); }
    else { ln(`l1 = 0.40 m, m1 = 6 kg, c1 = 0.20 m`); ln(`l2 = 0.35 m, m2 = 4 kg, c2 = 0.175 m`); ln(`I1 = m1·l1²/12, I2 = m2·l2²/12`); ln(api.T("（I 对各自质心）", "(I about each c.o.m.)")); ln(`g = 9.81 m/s²`); }
  },
});
