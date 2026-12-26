// R4-2 计算力矩控制（综合性，第 207 轮新写；《机器人学》控制篇的实验还没写，本项全部新写）。
// 竖直平面 2R 臂（同 R3：l1 0.40、l2 0.35 m，m1 6、m2 4 kg，c1 0.20、c2 0.175 m，Ii = mi·li²/12；关节摩擦黏性 0.8 N·m·s/rad、库仑 0.5 N·m，示例值）。
// 动作：(−60°, 90°) → (60°, −30°)，五次多项式 0.8 s，再停 0.5 s；控制 1 kHz、积分 0.5 ms，力矩限 (200, 80) N·m。
// 三种控制器：0 独立关节 PD τ = K_p e + K_d ė；1 PD + 重力补偿 + ĝ(q)；2 计算力矩 τ = M̂(q)(q̈_r + K_v ė + K_p e) + ĉ + ĝ + f̂_v q̇，K_p = ωn²、K_v = 2ζωn
//   （模型含 R3-3 辨识的黏性摩擦，库仑摩擦不补；模型负载 m̂_p 由学生设）。计算力矩把每个关节的误差变成 ë + K_v ė + K_p e ≈ 0，与姿态、速度无关。
// 实测（本程序算）：PD K_p 800 时关节 1 最大误差 3.65°；计算力矩 ζ = 1 时两关节都 ≤ 0.2° 的最小 ωn ≈ 62.7 rad/s。
// 机器人：末端实际拿 3 kg 工件，模型负载 0 时误差 1.8°，按 R3-4 的辨识值设 3 kg 回到 0.12°。
// 生活：电梯开闸前的称重前馈：轿厢 800 kg + 载重 600 kg，对重 1250 kg，曳引轮半径 0.24 m（1:1），预加力矩 = (1400 − 1250)𝔤r，否则开闸瞬间溜车。
const G_R42 = 9.81, ARM_R42 = { l1: 0.4, l2: 0.35, m1: 6, c1: 0.2, m2: 4, c2: 0.175, fv: 0.8, fc: 0.5 };
ARM_R42.I1 = ARM_R42.m1 * ARM_R42.l1 ** 2 / 12; ARM_R42.I2 = ARM_R42.m2 * ARM_R42.l2 ** 2 / 12;
const DR_R42 = Math.PI / 180, TLIM_R42 = [200, 80];
function dyn_R42(q, qd, mp) {                // 2R 的 M、速度项 c、重力项 g（末端负载 mp 并入连杆 2）
  const A = ARM_R42, m = A.m2 + mp, c = (A.m2 * A.c2 + mp * A.l2) / m, I = A.I2 + A.m2 * (A.c2 - c) ** 2 + mp * (A.l2 - c) ** 2;
  const c2 = Math.cos(q[1]), s2 = Math.sin(q[1]), h = m * A.l1 * c * s2;
  const M11 = A.I1 + I + A.m1 * A.c1 ** 2 + m * (A.l1 ** 2 + c * c + 2 * A.l1 * c * c2), M12 = I + m * (c * c + A.l1 * c * c2), M22 = I + m * c * c;
  return { M: [[M11, M12], [M12, M22]], c: [-h * (2 * qd[0] * qd[1] + qd[1] ** 2), h * qd[0] ** 2],
           g: [G_R42 * ((A.m1 * A.c1 + m * A.l1) * Math.cos(q[0]) + m * c * Math.cos(q[0] + q[1])), G_R42 * m * c * Math.cos(q[0] + q[1])] };
}
function quintic_R42(q0, q1, T, t) {        // 五次多项式：返回 [q, q̇, q̈]（弧度）
  const u = Math.min(Math.max(t / T, 0), 1), s = 10 * u ** 3 - 15 * u ** 4 + 6 * u ** 5, sd = t > T ? 0 : (30 * u ** 2 - 60 * u ** 3 + 30 * u ** 4) / T, sdd = t > T ? 0 : (60 * u - 180 * u ** 2 + 120 * u ** 3) / (T * T);
  const d = [0, 1].map((k) => (q1[k] - q0[k]) * DR_R42);
  return [[0, 1].map((k) => q0[k] * DR_R42 + d[k] * s), d.map((v) => v * sd), d.map((v) => v * sdd)];
}
function step_R42(q, qd, tau, mp, dt, ext) {  // 半隐式欧拉一步（关节摩擦：黏性 fv + 库仑 fc）
  const D = dyn_R42(q, qd, mp), M = D.M, b = [0, 1].map((i) => tau[i] - D.c[i] - D.g[i] - ARM_R42.fv * qd[i] - ARM_R42.fc * Math.tanh(qd[i] / 0.01) + (ext ? ext[i] : 0));
  const det = M[0][0] * M[1][1] - M[0][1] * M[1][0], a = [(M[1][1] * b[0] - M[0][1] * b[1]) / det, (M[0][0] * b[1] - M[1][0] * b[0]) / det];
  const qd2 = [qd[0] + a[0] * dt, qd[1] + a[1] * dt]; return [[q[0] + qd2[0] * dt, q[1] + qd2[1] * dt], qd2];
}
const Q0_R42 = [-60, 90], Q1_R42 = [60, -30], TM_R42 = 0.8, TEND_R42 = 1.3;
function ctl_R42(o, q, qd, qr, qdr, qddr) {   // 三种控制器：0 独立 PD、1 PD + 重力补偿、2 计算力矩
  const e = [0, 1].map((k) => qr[k] - q[k]), ed = [0, 1].map((k) => qdr[k] - qd[k]);
  if (o.mode < 2) { const D = dyn_R42(q, qd, o.mpm); return [0, 1].map((k) => o.kpj * e[k] + o.kdj * ed[k] + (o.mode === 1 ? D.g[k] : 0)); }
  const kp = o.wn * o.wn, kv = 2 * o.zeta * o.wn, D = dyn_R42(q, qd, o.mpm), v = [0, 1].map((k) => qddr[k] + kv * ed[k] + kp * e[k]);
  return [0, 1].map((i) => D.M[i][0] * v[0] + D.M[i][1] * v[1] + D.c[i] + D.g[i] + ARM_R42.fv * qd[i]);   // 模型含黏性摩擦（R3-3 辨识值），库仑摩擦不补
}
function run_R42(o, mpt, test) {              // test：静止在 Q1，初始误差 1°（误差动态试验）；否则走取放动作
  const dt = 0.0005, n = Math.round(TEND_R42 / dt), hist = []; let emax = [0, 0], tmax = [0, 0], sat = false;
  let q = test ? [(Q1_R42[0] - 1) * DR_R42, (Q1_R42[1] - 1) * DR_R42] : Q0_R42.map((v) => v * DR_R42), qd = [0, 0], tau = [0, 0];
  for (let i = 0; i <= n; i++) {
    const t = i * dt, [qr, qdr, qddr] = test ? [Q1_R42.map((v) => v * DR_R42), [0, 0], [0, 0]] : quintic_R42(Q0_R42, Q1_R42, TM_R42, t);
    if (i % 2 === 0) { const u = ctl_R42(o, q, qd, qr, qdr, qddr); tau = u.map((x, k) => { const c = Math.max(-TLIM_R42[k], Math.min(TLIM_R42[k], x)); if (c !== x) sat = true; return c; }); }
    const e = [0, 1].map((k) => (qr[k] - q[k]) / DR_R42); emax = emax.map((m, k) => Math.max(m, Math.abs(e[k]))); tmax = tmax.map((m, k) => Math.max(m, Math.abs(tau[k])));
    if (i % 10 === 0) hist.push([t, e[0], e[1], tau[0], tau[1]]);
    [q, qd] = step_R42(q, qd, tau, mpt, dt);
  }
  return { hist, emax, tmax, sat };
}
const WNMIN_R42 = (() => { let lo = 20, hi = 150; for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (Math.max(...run_R42({ mode: 2, wn: m, zeta: 1, mpm: 0 }, 0).emax) > 0.2) lo = m; else hi = m; } return hi; })();
const LIFT_R42 = { car: 800, load: 600, cw: 1250, r: 0.24 }, FF_R42 = (LIFT_R42.car + LIFT_R42.load - LIFT_R42.cw) * G_R42 * LIFT_R42.r, SPEC_R42 = 0.2, MPT_R42 = 3;
const done3_R42 = {};
const NAMES_R42 = [["独立 PD", "independent PD"], ["PD + 重力补偿", "PD + gravity"], ["计算力矩", "computed torque"]];

WQ.lab({
  title: ["R4-2 计算力矩控制", "R4-2 Computed-torque control"],
  goal: ["让两连杆臂快速走一段取放动作，比较独立关节 PD、PD 加重力补偿和计算力矩三种控制器的跟踪误差；找出计算力矩达到 0.2° 精度需要的最小带宽；末端拿了工件后，把辨识出的负载放进模型；再算电梯开闸前的称重前馈。",
         "Drive a two-link arm through a fast pick-and-place move and compare the tracking error of independent-joint PD, PD with gravity compensation and computed torque; find the least bandwidth computed torque needs for 0.2° accuracy; put the identified payload into the model once the arm carries a part; then work out an elevator's load-weighing feedforward before the brake opens."],
  scenes: [
    { id: "bench", name: ["三种控制器对比", "Three controllers compared"], hide: ["mpm", "ffin"],
      problem: { title: ["实验台：动作越快，独立 PD 越跟不上", "Test rig: the faster the move, the worse independent PD tracks"],
                 text: ["取放动作 0.8 s 走完（参数同 R3）。改控制器类型和增益，按“跑一遍”，看两个关节的跟踪误差和力矩。计算力矩用模型把非线性抵消掉，误差只剩 ë + K_v ė + K_p e ≈ 0 的二阶动态，增益用 ωn、ζ 来定。", "The pick-and-place move takes 0.8 s (data as in R3). Change the controller type and gains, press Run, and read both joints' tracking errors and torques. Computed torque cancels the nonlinearity with the model, leaving error dynamics ë + K_v ė + K_p e ≈ 0, tuned by ωn and ζ."] } },
    { id: "robot", robot: true, name: ["拿上工件以后", "Carrying a part"], hide: ["mode", "kpj", "kdj", "ffin"],
      problem: { title: ["机器人问题：抓了 3 kg 工件，精度一下子没了", "Robot problem: picking up a 3 kg part ruins the accuracy"],
                 text: ["末端实际拿着 3 kg 工件，计算力矩的模型却还当是空手。用 R3-4 的负载辨识结果改模型负载 m̂_p，跑一遍，两关节误差都要回到 ≤ 0.2°（ωn、ζ 用你在实验台定的值）。", "The arm now carries a 3 kg part but the computed-torque model still assumes empty hands. Set the model payload m̂_p from R3-4's identification and run again; both joints must return to ≤ 0.2° (with the ωn, ζ you chose on the rig)."] } },
    { id: "life", name: ["电梯称重前馈", "Elevator load feedforward"], hide: ["mode", "kpj", "kdj", "wn", "zeta", "mpm"],
      problem: { title: ["生活中的例子：电梯开闸时为什么不往下溜", "Everyday example: why doesn't an elevator sag when the brake opens?"],
                 text: ["轿厢 800 kg、载重 600 kg，对重 1250 kg，曳引轮半径 0.24 m（1:1 绕法）。开闸前控制器按称重值让电机先出一个力矩托住，开闸时速度环就不必“先溜一下再追”。这个预加力矩多大？", "Car 800 kg plus 600 kg of passengers, counterweight 1250 kg, sheave radius 0.24 m (1:1 roping). Before the brake opens the drive applies a torque from the load-weighing reading, so the speed loop need not 'sag first, then catch up'. How large is it?"] } },
  ],
  params: [
    { id: "mode", name: ["控制器：0 独立 PD / 1 PD + 重力 / 2 计算力矩", "Controller: 0 PD / 1 PD + gravity / 2 computed torque"], min: 0, max: 2, step: 1, value: 0, unit: "", digits: 0 },
    { id: "kpj", name: ["PD 的 K_p", "PD K_p"], min: 100, max: 8000, step: 100, value: 800, unit: "N·m/rad", digits: 0 },
    { id: "kdj", name: ["PD 的 K_d", "PD K_d"], min: 5, max: 200, step: 5, value: 40, unit: "N·m·s/rad", digits: 0 },
    { id: "wn", name: ["计算力矩 ωn", "Computed torque ωn"], min: 5, max: 120, step: 1, value: 20, unit: "rad/s", digits: 0 },
    { id: "zeta", name: ["计算力矩 ζ", "Computed torque ζ"], min: 0.3, max: 2, step: 0.05, value: 1, unit: "", digits: 2 },
    { id: "mpm", name: ["模型里的负载 m̂_p", "Model payload m̂_p"], min: 0, max: 6, step: 0.1, value: 0, unit: "kg", digits: 1 },
    { id: "ffin", name: ["你算出的预加力矩", "Your feedforward torque"], min: 0, max: 800, step: 0.1, value: 0, unit: "N·m", digits: 1 },
  ],
  buttons: [{ id: "run", name: ["跑一遍", "Run"], primary: true }, { id: "wsub", name: ["这个 ωn 最小", "This ωn is the least"] }, { id: "fsub", name: ["提交预加力矩", "Submit feedforward"] }],
  tasks: [
    { id: "cmp", text: ["实验台：三种控制器各跑一遍（增益自定），比较两关节最大误差，记进表 1。", "Rig: run each of the three controllers once (your gains) and compare both joints' largest errors in Table 1."],
      demo: { scene: "bench", steps: [{ set: { mode: 0 }, press: ["run"] }, { set: { mode: 1 }, press: ["run"] }, { set: { mode: 2, wn: 40 }, press: ["run"] }], press: [], wait: 1 } },
    { id: "wn", text: ["实验台：计算力矩、ζ = 1，找两关节最大误差都 ≤ 0.2° 的最小 ωn，按“这个 ωn 最小”（不小于它，大不超过 5 rad/s；要先跑过）。", "Rig: computed torque with ζ = 1; find the least ωn keeping both joints within 0.2° and press This ωn is the least (not below it, at most 5 rad/s above; it must have been run)."],
      demo: { scene: "bench", set: { mode: 2, zeta: 1, wn: Math.ceil(WNMIN_R42) }, press: ["run", "wsub"], wait: 1 } },
    { id: "pay", robot: true, text: ["拿上工件：用辨识出的负载改模型，两关节误差都回到 ≤ 0.2°（ωn ≥ 实验台求出的最小值、ζ = 1）。", "With the part: put the identified payload in the model and bring both joints back within 0.2° (ωn at least the rig's minimum, ζ = 1)."],
      demo: { scene: "robot", set: { wn: Math.ceil(WNMIN_R42), zeta: 1, mpm: 3 }, press: ["run"], wait: 1 } },
    { id: "life", text: ["电梯：算开闸前的预加力矩，提交（差 2% 以内）。", "Elevator: compute the torque to apply before the brake opens and submit (within 2%)."], demo: { scene: "life", set: { ffin: +FF_R42.toFixed(1) }, press: ["fsub"], wait: 1 } },
  ],
  think: ["独立 PD 把重力、惯性耦合都当“扰动”，为什么动作越快误差越大？计算力矩为什么能把两个关节“解耦”成一样的二阶系统？模型不准时（负载、摩擦）会发生什么？ωn 能不能无限加大（力矩限、采样频率、编码器噪声、结构共振）？",
          "Independent PD treats gravity and inertial coupling as disturbances: why does its error grow with speed? Why does computed torque decouple both joints into identical second-order systems? What happens when the model is wrong (payload, friction)? Can ωn be raised without limit (torque limits, sample rate, encoder noise, structural resonance)?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p, sc = api.scene, f = api.fmt;
    if (id === "run" && sc !== "life") {
      const o = { mode: sc === "robot" ? 2 : p.mode, kpj: p.kpj, kdj: p.kdj, wn: p.wn, zeta: p.zeta, mpm: sc === "robot" ? p.mpm : 0 }, r = run_R42(o, sc === "robot" ? MPT_R42 : 0);
      s.run = r; s.key = `${o.mode}|${p.wn}|${p.zeta}`; const em = Math.max(...r.emax);
      if (sc === "bench") { done3_R42[o.mode] = r.emax; if ([0, 1, 2].every((k) => done3_R42[k])) api.done("cmp"); }
      s.msg = api.T(`${NAMES_R42[o.mode][0]}：最大误差 (${f(r.emax[0], 3)}°, ${f(r.emax[1], 3)}°)，最大力矩 (${f(r.tmax[0], 0)}, ${f(r.tmax[1], 0)}) N·m${r.sat ? "，力矩饱和" : ""}。`, `${NAMES_R42[o.mode][1]}: largest error (${f(r.emax[0], 3)}°, ${f(r.emax[1], 3)}°), largest torque (${f(r.tmax[0], 0)}, ${f(r.tmax[1], 0)}) N·m${r.sat ? ", saturated" : ""}.`);
      if (sc === "robot") { if (em <= SPEC_R42 && p.wn >= WNMIN_R42 - 1e-9 && p.zeta === 1) { api.done("pay"); s.msg += api.T(" 合格。", " Pass."); } else if (em > SPEC_R42) s.msg += api.T(" 超过 0.2°。", " Over 0.2°."); else s.msg += api.T(" ωn 要不小于实验台求出的最小值、ζ = 1。", " ωn must be at least the rig's minimum, with ζ = 1."); }
    }
    if (id === "wsub" && sc === "bench") {
      if (!s.run || s.key !== `2|${p.wn}|${p.zeta}` || p.mode !== 2) { s.msg = api.T("先用计算力矩按这个 ωn 跑一遍。", "Run computed torque with this ωn first."); return; }
      if (p.zeta !== 1) { s.msg = api.T("ζ 要设为 1。", "Set ζ to 1."); return; }
      if (p.wn >= WNMIN_R42 && p.wn <= WNMIN_R42 + 5) { api.done("wn"); s.msg = api.T(`对了：最小 ωn ≈ ${f(WNMIN_R42, 1)} rad/s（K_p = ${f(WNMIN_R42 ** 2, 0)}、K_v = ${f(2 * WNMIN_R42, 0)}）。`, `Correct: least ωn ≈ ${f(WNMIN_R42, 1)} rad/s (K_p = ${f(WNMIN_R42 ** 2, 0)}, K_v = ${f(2 * WNMIN_R42, 0)}).`); }
      else s.msg = p.wn < WNMIN_R42 ? api.T("这个 ωn 下误差超过 0.2°。", "At this ωn the error exceeds 0.2°.") : api.T("合格，但还能更小。", "It passes, but a smaller ωn would too.");
    }
    if (id === "fsub" && sc === "life") { if (Math.abs(p.ffin - FF_R42) <= 0.02 * FF_R42) { api.done("life"); s.msg = api.T(`对了：(1400 − 1250) × 9.81 × 0.24 = ${f(FF_R42, 1)} N·m，方向是把轿厢往上提。`, `Correct: (1400 − 1250) × 9.81 × 0.24 = ${f(FF_R42, 1)} N·m, lifting the car.`); }
      else s.msg = api.T("不对：只有轿厢侧比对重侧多出的重量要电机托住，乘以曳引轮半径。", "Not right: only the car side's excess weight over the counterweight needs holding, times the sheave radius."); }
  },
  results(api, s) { const o = { wnmin: WNMIN_R42.toFixed(1), ff: FF_R42.toFixed(1), mpm: String(api.p.mpm) };
    [0, 1, 2].forEach((k) => { const e = done3_R42[k]; o[`e${k}a`] = e ? e[0].toFixed(3) : ""; o[`e${k}b`] = e ? e[1].toFixed(3) : ""; });
    if (s.run) { o.ea = s.run.emax[0].toFixed(3); o.eb = s.run.emax[1].toFixed(3); o.ta = s.run.tmax[0].toFixed(0); o.tb = s.run.tmax[1].toFixed(0); }
    return o; },
  readouts(api, s) {
    const rows = [], f = api.fmt;
    if (api.scene === "bench") rows.push([["已跑过", "Runs so far"], [0, 1, 2].map((k) => done3_R42[k] ? `${api.T(NAMES_R42[k][0], NAMES_R42[k][1])} (${f(done3_R42[k][0], 2)}°, ${f(done3_R42[k][1], 2)}°)` : null).filter(Boolean).join("; ") || "—"]);
    if (api.scene === "robot") rows.push([["实际负载", "Actual payload"], "3 kg"]);
    if (api.scene === "life") rows.push([["轿厢 + 载重 / 对重", "Car + load / counterweight"], "1400 kg / 1250 kg"], [["曳引轮半径", "Sheave radius"], "0.24 m"]);
    if (s.msg) rows.push([["结果", "Result"], s.msg]);
    return rows;
  },
  draw(api, s) {
    const { w, h } = api, css = api.css, mu = css("--muted"), sc = api.scene, ink = css("--ink");
    if (sc === "life") {
      const cx = w * 0.5, ty = h * 0.14, R = 34; api.circle(cx, ty + R, R, "#cfd8dc", ink); api.label("r = 0.24 m", cx + R + 8, ty + R, mu, 12);
      api.line(cx - R, ty + R, cx - R, h * 0.5, ink, 2); api.line(cx + R, ty + R, cx + R, h * 0.62, ink, 2);
      api.rect(cx - R - 50, h * 0.5, 100, 110, "#bbdefb", ink); api.label(api.T("轿厢 + 载重", "car + load"), cx - R, h * 0.5 + 50, ink, 12, "center"); api.label("1400 kg", cx - R, h * 0.5 + 68, ink, 12, "center");
      api.rect(cx + R - 22, h * 0.62, 44, 70, "#90a4ae", ink); api.label(api.T("对重", "counterweight"), cx + R + 30, h * 0.62 + 30, ink, 12); api.label("1250 kg", cx + R + 30, h * 0.62 + 48, ink, 12);
      api.label(api.T("开闸前先出力矩托住，避免溜车", "apply torque before the brake opens, so the car does not sag"), w * 0.06, h * 0.92, mu, 12);
      return;
    }
    const r = s.run, cols = ["#1e88e5", "#e53935"], lim = r ? Math.max(0.3, Math.ceil(Math.max(...r.emax) * 12) / 10) : 1;
    const o = api.plot(w * 0.08, h * 0.06, w * 0.86, h * 0.5, r ? [1, 2].map((k, i) => ({ pts: r.hist.map((v) => [v[0], v[k]]), color: cols[i] })) : [], { xmin: 0, xmax: TEND_R42, ymin: -lim, ymax: lim, xlabel: "t / s", ylabel: api.T("跟踪误差 / °", "tracking error / °") });
    [SPEC_R42, -SPEC_R42].forEach((v) => { if (v < lim) api.line(o.X(0), o.Y(v), o.X(TEND_R42), o.Y(v), "#fb8c00", 1, [5, 4]); });
    api.line(o.X(TM_R42), o.Y(-lim), o.X(TM_R42), o.Y(lim), css("--line"), 1, [3, 3]);
    api.label(api.T("蓝：关节 1　红：关节 2　橙虚线：±0.2°", "blue: joint 1   red: joint 2   orange: ±0.2°"), o.X(0.02), o.Y(-lim) - 6, mu, 11);
    api.plot(w * 0.08, h * 0.66, w * 0.86, h * 0.26, r ? [3, 4].map((k, i) => ({ pts: r.hist.map((v) => [v[0], v[k]]), color: cols[i] })) : [], { xmin: 0, xmax: TEND_R42, ymin: -100, ymax: 100, xlabel: "t / s", ylabel: "τ / N·m" });
    if (!r) api.label(api.T("按“跑一遍”", "press Run"), o.X(0.5), o.Y(lim / 2), mu, 13);
  },
});
