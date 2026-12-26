// R2-6 轨迹规划（综合性，第 207 轮新写；第二部分取自《机器人学》22.4，笛卡尔直线与圆弧）。点到点运动的三种时间规律：
// 梯形速度：加速时间 ta = v/a；若 v²/a ≥ D（到不了最高速）则为三角形，T = 2√(D/a)，峰速 √(Da)；否则 T = D/v + v/a。
// S 形（七段，限加加速度 j）：tj = a/j（若 v·j < a² 则加速度到不了 a，a′ = √(vj)）；加速段距离 = v·(加速时间)/2；距离不够时降低最高速。
// 五次多项式 s(τ) = 10τ³ − 15τ⁴ + 6τ⁵：峰速 1.875D/T、峰加速度 5.7735D/T²，最短 T 取两者限制中较大者。
// 机器人：SCARA 取放，J1 摆 120° 再摆回，两端各停 0.2 s，梯形 360°/s、2000°/s²，求每分钟取放次数。生活：电梯 10 层 30 m，2.5 m/s、1 m/s²、1 m/s³ 的 S 形，求运行时间。
function trap_R26(D, v, a) { if (v * v / a >= D) { const ta = Math.sqrt(D / a); return { T: 2 * ta, vp: a * ta, segs: [[ta, a], [ta, -a]] }; } const ta = v / a, tv = (D - v * ta) / v; return { T: 2 * ta + tv, vp: v, segs: [[ta, a], [tv, 0], [ta, -a]] }; }
function scurveTimes_R26(V, A, J) { let tj, ta; if (V * J < A * A) { tj = Math.sqrt(V / J); ta = 0; } else { tj = A / J; ta = V / A - tj; } return { tj, ta, acc: 2 * tj + ta }; }
function scurve_R26(D, V, A, J) { let v = V, t = scurveTimes_R26(v, A, J); if (v * t.acc > D) { let lo = 0, hi = V; for (let i = 0; i < 80; i++) { const m = (lo + hi) / 2; if (m * scurveTimes_R26(m, A, J).acc > D) hi = m; else lo = m; } v = lo; t = scurveTimes_R26(v, A, J); }
  const tv = (D - v * t.acc) / v, jj = [[t.tj, J], [t.ta, 0], [t.tj, -J], [tv, 0], [t.tj, -J], [t.ta, 0], [t.tj, J]]; return { T: 2 * t.acc + tv, vp: v, jerk: jj }; }
function quintic_R26(D, v, a) { const T = Math.max(1.875 * D / v, Math.sqrt(5.7735 * D / a)); return { T, vp: 1.875 * D / T }; }
function sample_R26(kind, D, v, a, j) {   // [t, pos, vel, acc]，用 1/400 时间步
  const pts = []; if (kind === 2) { const q = quintic_R26(D, v, a); for (let k = 0; k <= 200; k++) { const tau = k / 200, t = tau * q.T; pts.push([t, D * (10 * tau ** 3 - 15 * tau ** 4 + 6 * tau ** 5), D / q.T * (30 * tau ** 2 - 60 * tau ** 3 + 30 * tau ** 4), D / q.T ** 2 * (60 * tau - 180 * tau ** 2 + 120 * tau ** 3)]); } return { T: q.T, vp: q.vp, pts }; }
  const r = kind === 0 ? trap_R26(D, v, a) : scurve_R26(D, v, a, j), dt = r.T / 400; let x = 0, vel = 0, acc = 0, t = 0; pts.push([0, 0, 0, 0]);
  const segs = kind === 0 ? r.segs.map(([d, aa]) => ({ d, aa })) : r.jerk.map(([d, jj]) => ({ d, jj }));
  for (const sg of segs) { let rem = sg.d; while (rem > 1e-12) { const h = Math.min(dt, rem); if (kind === 0) { x += vel * h + 0.5 * sg.aa * h * h; vel += sg.aa * h; acc = sg.aa; } else { x += vel * h + 0.5 * acc * h * h + sg.jj * h ** 3 / 6; vel += acc * h + 0.5 * sg.jj * h * h; acc += sg.jj * h; } t += h; rem -= h; pts.push([t, x, vel, acc]); } }
  return { T: r.T, vp: r.vp, pts }; }
const B1_R26 = trap_R26(90, 180, 600).T, B2_R26 = trap_R26(20, 180, 600).T, B3_R26 = quintic_R26(90, 180, 600).T;
const PICK_R26 = (() => { const t = trap_R26(120, 360, 2000).T; return 60 / (2 * (t + 0.2)); })();
const LIFT_R26 = scurve_R26(30, 2.5, 1, 1).T;

WQ.lab({
  title: ["R2-6 轨迹规划", "R2-6 Trajectory planning"],
  goal: ["比较梯形、S 形和五次多项式三种点到点时间规律，算运动时间，看速度、加速度曲线；按 SCARA 取放节拍算每分钟次数；算电梯走 10 层的时间。第二部分在三维里做笛卡尔直线与圆弧。",
         "Compare trapezoidal, S-curve and quintic point-to-point profiles, compute motion times and look at velocity and acceleration; work out a SCARA's picks per minute; compute an elevator's time over 10 floors. Part 2 does Cartesian lines and arcs in 3D."],
  scenes: [
    { id: "bench", name: ["一个关节点到点", "One joint, point to point"], hide: ["np"],
      problem: { title: ["实验台：同样转 90°，走法不同，时间和平稳性也不同", "Test rig: the same 90° turn, different profiles, different time and smoothness"],
                 text: ["关节最高 180°/s、最大 600°/s²。转 90°：梯形要多久？只转 20° 呢（到不了最高速）？用五次多项式、不超两个限制，最短多久？看三种速度、加速度曲线。", "Joint limits 180°/s and 600°/s². Turning 90°, how long does a trapezoid take? Only 20° (top speed never reached)? With a quintic polynomial within both limits, how short can it be? Compare the velocity and acceleration curves."] } },
    { id: "robot", robot: true, name: ["SCARA 取放节拍", "SCARA pick-and-place cycle"], hide: ["kind", "jk", "T"],
      problem: { title: ["机器人问题：客户要求每分钟 40 次，能达到吗", "Robot problem: the customer wants 40 picks a minute; can we?"],
                 text: ["SCARA 的 J1 每次摆 120° 再摆回，两端各停 0.2 s 吸放，J1 按梯形 360°/s、2000°/s² 运动（其他关节同时完成，不拖后腿）。每分钟能取放多少次？", "The SCARA's J1 swings 120° and back each cycle, pausing 0.2 s at each end; J1 follows a trapezoid of 360°/s and 2000°/s² (the other joints finish in time). How many picks a minute?"] } },
    { id: "life", name: ["电梯", "Elevator"], hide: ["kind", "np"],
      problem: { title: ["生活中的例子：电梯为什么起停都很柔", "Everyday example: why does an elevator start and stop so gently?"],
                 text: ["电梯走 10 层 30 m，最高 2.5 m/s、最大 1 m/s²，还限制加加速度 1 m/s³（S 形曲线，乘客才不觉得“顿”）。运行一次要多久？", "An elevator runs 10 floors, 30 m, at most 2.5 m/s and 1 m/s², with jerk limited to 1 m/s³ (an S-curve, so passengers feel no jolt). How long is the run?"] } },
  ],
  params: [
    { id: "kind", name: ["时间规律：0 梯形 / 1 S 形 / 2 五次多项式", "Profile: 0 trapezoid / 1 S-curve / 2 quintic"], min: 0, max: 2, step: 1, value: 0, unit: "", digits: 0 },
    { id: "D", name: ["行程（° 或 m）", "Distance (° or m)"], min: 1, max: 180, step: 1, value: 90, unit: "", digits: 0 },
    { id: "v", name: ["最高速度", "Speed limit"], min: 0.5, max: 400, step: 0.5, value: 180, unit: "", digits: 1 },
    { id: "a", name: ["最大加速度", "Acceleration limit"], min: 0.5, max: 2500, step: 0.5, value: 600, unit: "", digits: 1 },
    { id: "jk", name: ["最大加加速度（S 形）", "Jerk limit (S-curve)"], min: 0.5, max: 20000, step: 0.5, value: 6000, unit: "", digits: 1 },
    { id: "T", name: ["你算出的运动时间", "Your motion time"], min: 0, max: 20, step: 0.001, value: 0, unit: "s", digits: 3 },
    { id: "np", name: ["你算出的每分钟取放次数", "Your picks per minute"], min: 0, max: 100, step: 0.1, value: 0, unit: "", digits: 1 },
  ],
  buttons: [{ id: "tsub", name: ["提交时间", "Submit time"], primary: true }, { id: "psub", name: ["提交次数", "Submit picks"] }],
  tasks: [
    { id: "trap", text: ["实验台：梯形，转 90°，算运动时间，提交（差 1% 以内）。", "Rig: trapezoid, 90°; compute the time and submit (within 1%)."], demo: { scene: "bench", set: { kind: 0, D: 90, v: 180, a: 600, T: +B1_R26.toFixed(3) }, press: ["tsub"], wait: 1 } },
    { id: "tri", text: ["实验台：梯形，只转 20°，算运动时间，提交（差 1% 以内）。峰速是多少？", "Rig: trapezoid, only 20°; compute the time and submit (within 1%). What is the peak speed?"], demo: { scene: "bench", set: { kind: 0, D: 20, v: 180, a: 600, T: +B2_R26.toFixed(3) }, press: ["tsub"], wait: 1 } },
    { id: "quin", text: ["实验台：五次多项式，转 90°，不超过 180°/s 和 600°/s² 的最短时间，提交（差 1% 以内），和梯形比较。", "Rig: quintic, 90°; the shortest time within 180°/s and 600°/s², submit (within 1%) and compare with the trapezoid."], demo: { scene: "bench", set: { kind: 2, D: 90, v: 180, a: 600, T: +B3_R26.toFixed(3) }, press: ["tsub"], wait: 1 } },
    { id: "pick", robot: true, text: ["SCARA：算每分钟取放次数，提交（差 2% 以内）。达到 40 次了吗？", "SCARA: compute picks per minute and submit (within 2%). Does it reach 40?"], demo: { scene: "robot", set: { D: 120, v: 360, a: 2000, np: +PICK_R26.toFixed(1) }, press: ["psub"], wait: 1 } },
    { id: "lift", text: ["电梯：S 形曲线，算运行时间，提交（差 1% 以内）。", "Elevator: S-curve; compute the run time and submit (within 1%)."], demo: { scene: "life", set: { D: 30, v: 2.5, a: 1, jk: 1, T: +LIFT_R26.toFixed(3) }, press: ["tsub"], wait: 1 } },
  ],
  think: ["梯形曲线加速度突变，对机械结构有什么影响？S 形和五次多项式哪一个更适合高速取放？多关节同时运动时，怎样让各关节同时到达（同步）？", "A trapezoid's acceleration jumps: what does that do to the mechanism? Which suits fast picking better, the S-curve or the quintic? With several joints moving together, how are they made to arrive at the same time (synchronisation)?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p, sc = api.scene;
    if (id === "tsub" && sc === "bench") { const need = [[0, 90, B1_R26, "trap"], [0, 20, B2_R26, "tri"], [2, 90, B3_R26, "quin"]].find((x) => x[0] === p.kind && x[1] === p.D);
      if (!need || p.v !== 180 || p.a !== 600) { s.msg = api.T("先按任务设好规律、行程，限制用 180°/s 和 600°/s²。", "Set the profile and distance for the task, with limits 180°/s and 600°/s²."); return; }
      if (Math.abs(p.T / need[2] - 1) <= 0.01) { api.done(need[3]); s.msg = api.T(`对了：T = ${need[2].toFixed(3)} s。`, `Correct: T = ${need[2].toFixed(3)} s.`); } else s.msg = api.T("不对：先判断能不能到最高速。", "Not right: first check whether top speed is reached."); }
    if (id === "psub" && sc === "robot") { if (Math.abs(p.np / PICK_R26 - 1) <= 0.02) { api.done("pick"); s.msg = api.T(`对了：单程 ${trap_R26(120, 360, 2000).T.toFixed(3)} s，一个循环 ${(60 / PICK_R26).toFixed(3)} s，每分钟 ${PICK_R26.toFixed(1)} 次。`, `Correct: one way ${trap_R26(120, 360, 2000).T.toFixed(3)} s, cycle ${(60 / PICK_R26).toFixed(3)} s, ${PICK_R26.toFixed(1)} a minute.`); } else s.msg = api.T("不对：循环 = 2 ×（单程 + 停顿 0.2 s）。", "Not right: cycle = 2 × (one way + 0.2 s pause)."); }
    if (id === "tsub" && sc === "life") { if (Math.abs(p.T / LIFT_R26 - 1) <= 0.01) { api.done("lift"); s.msg = api.T(`对了：${LIFT_R26.toFixed(2)} s。`, `Correct: ${LIFT_R26.toFixed(2)} s.`); } else s.msg = api.T("不对：tj = a/j，加速段 = 2tj + (v/a − tj)，加速距离 = v × 加速时间 / 2。", "Not right: tj = a/j, accel time = 2tj + (v/a − tj), accel distance = v × accel time / 2."); }
  },
  results(api) { const p = api.p, k = api.scene === "bench" ? p.kind : api.scene === "life" ? 1 : 0, r = sample_R26(k, p.D, p.v, p.a, p.jk); return { kind: ["梯形", "S 形", "五次多项式"][k], D: String(p.D), v: String(p.v), a: String(p.a), T: r.T.toFixed(3), vp: r.vp.toFixed(2), b1: B1_R26.toFixed(3), b2: B2_R26.toFixed(3), b3: B3_R26.toFixed(3), np: PICK_R26.toFixed(1), lt: LIFT_R26.toFixed(2) }; },
  readouts(api, s) {
    const p = api.p, sc = api.scene, f = api.fmt, rows = [];
    const k = sc === "bench" ? p.kind : sc === "life" ? 1 : 0; const r = sample_R26(k, p.D, p.v, p.a, p.jk);
    rows.push([["规律", "Profile"], api.T(["梯形", "S 形", "五次多项式"][k], ["trapezoid", "S-curve", "quintic"][k])], [["峰速", "Peak speed"], f(r.vp, 2)], [["运动时间", "Motion time"], api.T("提交后显示", "shown after you submit")]);
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api) {
    const { w, h } = api, css = api.css, p = api.p, sc = api.scene, k = sc === "bench" ? p.kind : sc === "life" ? 1 : 0, r = sample_R26(k, p.D, p.v, p.a, p.jk), T = r.T;
    const rows = [[1, api.T("位置", "position"), "#43a047"], [2, api.T("速度", "velocity"), "#1e88e5"], [3, api.T("加速度", "acceleration"), "#e53935"]];
    rows.forEach(([c, nm, col], i) => { const vals = r.pts.map((q) => q[c]), lo = Math.min(0, ...vals), hi = Math.max(1e-9, ...vals); const o = api.plot(w * 0.1, h * (0.06 + i * 0.31), w * 0.82, h * 0.22, [{ pts: r.pts.map((q) => [q[0], q[c]]), color: col }], { xmin: 0, xmax: Math.max(T, 1e-3), ymin: lo * 1.1, ymax: hi * 1.1, xlabel: i === 2 ? "t / s" : "", ylabel: nm }); void o; });
  },
});
