// R4-5 控制器设计与对比（设计性，规划作品“控制器设计与对比”；第 207 轮新写，《机器人学》控制篇的实验还没写）。
// 同 R4-2 的两连杆臂与取放动作（0.8 s，力矩限 (200, 80) N·m），但测量更真实：关节侧 14 位编码器（每格 0.022°），速度由位置后向差分再一阶滤波（τ_f 可设）。
// 三种控制器（独立 PD、PD + 重力补偿、计算力矩）都可选；模型负载 m̂_p 由设计者定。评测时实际负载取 0 和 3 kg 两种（扩展：再加 5 kg）。
// 指标：两关节最大跟踪误差 ≤ 0.5°；力矩抖动（相邻控制周期力矩差的均方根，反映编码器噪声被增益放大）≤ 10 N·m；不饱和。
//   增益高误差小但抖动大；滤波重抖动小但相位滞后；模型负载取中间值对两种负载都公平——没有唯一答案（本程序找到的可行解举例：
//   PD + 重力 K_p 6000、K_d 60、τ_f 4 ms；计算力矩 ωn 70、ζ 0.7、m̂_p 2.5 kg、τ_f 6 ms，后者到 5 kg 仍合格）。
// 生活：房间暖气的通断控制（回差 ±0.5 °C）：开时升温 0.2 °C/min、关时降温 0.1 °C/min，一个开关周期 = 1/0.2 + 1/0.1 = 15 min（示例值）。
const G_R45 = 9.81, ARM_R45 = { l1: 0.4, l2: 0.35, m1: 6, c1: 0.2, m2: 4, c2: 0.175, fv: 0.8, fc: 0.5 };
ARM_R45.I1 = ARM_R45.m1 * ARM_R45.l1 ** 2 / 12; ARM_R45.I2 = ARM_R45.m2 * ARM_R45.l2 ** 2 / 12;
const DR_R45 = Math.PI / 180, TLIM_R45 = [200, 80];
function dyn_R45(q, qd, mp) {                // 2R 的 M、速度项 c、重力项 g（末端负载 mp 并入连杆 2）
  const A = ARM_R45, m = A.m2 + mp, c = (A.m2 * A.c2 + mp * A.l2) / m, I = A.I2 + A.m2 * (A.c2 - c) ** 2 + mp * (A.l2 - c) ** 2;
  const c2 = Math.cos(q[1]), s2 = Math.sin(q[1]), h = m * A.l1 * c * s2;
  const M11 = A.I1 + I + A.m1 * A.c1 ** 2 + m * (A.l1 ** 2 + c * c + 2 * A.l1 * c * c2), M12 = I + m * (c * c + A.l1 * c * c2), M22 = I + m * c * c;
  return { M: [[M11, M12], [M12, M22]], c: [-h * (2 * qd[0] * qd[1] + qd[1] ** 2), h * qd[0] ** 2],
           g: [G_R45 * ((A.m1 * A.c1 + m * A.l1) * Math.cos(q[0]) + m * c * Math.cos(q[0] + q[1])), G_R45 * m * c * Math.cos(q[0] + q[1])] };
}
function quintic_R45(q0, q1, T, t) {        // 五次多项式：返回 [q, q̇, q̈]（弧度）
  const u = Math.min(Math.max(t / T, 0), 1), s = 10 * u ** 3 - 15 * u ** 4 + 6 * u ** 5, sd = t > T ? 0 : (30 * u ** 2 - 60 * u ** 3 + 30 * u ** 4) / T, sdd = t > T ? 0 : (60 * u - 180 * u ** 2 + 120 * u ** 3) / (T * T);
  const d = [0, 1].map((k) => (q1[k] - q0[k]) * DR_R45);
  return [[0, 1].map((k) => q0[k] * DR_R45 + d[k] * s), d.map((v) => v * sd), d.map((v) => v * sdd)];
}
function step_R45(q, qd, tau, mp, dt, ext) {  // 半隐式欧拉一步（关节摩擦：黏性 fv + 库仑 fc）
  const D = dyn_R45(q, qd, mp), M = D.M, b = [0, 1].map((i) => tau[i] - D.c[i] - D.g[i] - ARM_R45.fv * qd[i] - ARM_R45.fc * Math.tanh(qd[i] / 0.01) + (ext ? ext[i] : 0));
  const det = M[0][0] * M[1][1] - M[0][1] * M[1][0], a = [(M[1][1] * b[0] - M[0][1] * b[1]) / det, (M[0][0] * b[1] - M[1][0] * b[0]) / det];
  const qd2 = [qd[0] + a[0] * dt, qd[1] + a[1] * dt]; return [[q[0] + qd2[0] * dt, q[1] + qd2[1] * dt], qd2];
}
const Q0_R45 = [-60, 90], Q1_R45 = [60, -30], TM_R45 = 0.8, TEND_R45 = 1.3, QRES_R45 = 2 * Math.PI / 2 ** 14;   // 14 位编码器（关节侧）
function ctl_R45(o, q, qd, qr, qdr, qddr) {
  const e = [0, 1].map((k) => qr[k] - q[k]), ed = [0, 1].map((k) => qdr[k] - qd[k]);
  if (o.mode < 2) { const D = dyn_R45(q, qd, o.mpm); return [0, 1].map((k) => o.kpj * e[k] + o.kdj * ed[k] + (o.mode === 1 ? D.g[k] : 0)); }
  const kp = o.wn * o.wn, kv = 2 * o.zeta * o.wn, D = dyn_R45(q, qd, o.mpm), v = [0, 1].map((k) => qddr[k] + kv * ed[k] + kp * e[k]);
  return [0, 1].map((i) => D.M[i][0] * v[0] + D.M[i][1] * v[1] + D.c[i] + D.g[i] + ARM_R45.fv * qd[i]);
}
function run_R45(o, mpt) {                    // 编码器量化 + 后向差分测速（一阶滤波，时间常数 τ_f 由学生设）；返回误差、力矩、力矩抖动（相邻控制周期力矩差的均方根）
  const dt = 0.0005, n = Math.round(TEND_R45 / dt), hist = []; let emax = [0, 0], tmax = [0, 0], sat = false, dsum = [0, 0], dn = 0;
  let q = Q0_R45.map((v) => v * DR_R45), qd = [0, 0], tau = [0, 0], qm0 = null, vf = [0, 0];
  for (let i = 0; i <= n; i++) {
    const t = i * dt, [qr, qdr, qddr] = quintic_R45(Q0_R45, Q1_R45, TM_R45, t);
    if (i % 2 === 0) {
      const qm = q.map((v) => Math.round(v / QRES_R45) * QRES_R45);
      if (qm0) vf = vf.map((v, k) => v + ((qm[k] - qm0[k]) / (2 * dt) - v) * (2 * dt) / ((o.tf || 0.002) + 2 * dt)); qm0 = qm;
      const u = ctl_R45(o, qm, vf, qr, qdr, qddr), nt = u.map((x, k) => { const c = Math.max(-TLIM_R45[k], Math.min(TLIM_R45[k], x)); if (c !== x) sat = true; return c; });
      if (i > 0) { dsum = dsum.map((s, k) => s + (nt[k] - tau[k]) ** 2); dn++; } tau = nt;
    }
    const e = [0, 1].map((k) => (qr[k] - q[k]) / DR_R45); emax = emax.map((m, k) => Math.max(m, Math.abs(e[k]))); tmax = tmax.map((m, k) => Math.max(m, Math.abs(tau[k])));
    if (i % 10 === 0) hist.push([t, e[0], e[1], tau[0], tau[1]]);
    [q, qd] = step_R45(q, qd, tau, mpt, dt);
  }
  return { hist, emax, tmax, sat, chat: dsum.map((s) => Math.sqrt(s / dn)) };
}
const SPEC_R45 = { e: 0.5, ch: 10 }, NAMES_R45 = [["独立 PD", "independent PD"], ["PD + 重力补偿", "PD + gravity"], ["计算力矩", "computed torque"]];
const best_R45 = {}, HEAT_R45 = { up: 0.2, down: 0.1, band: 1 }, PER_R45 = HEAT_R45.band / HEAT_R45.up + HEAT_R45.band / HEAT_R45.down;
function evaluate_R45(o, cases) { const rs = cases.map((m) => run_R45(o, m)); return { rs, cases, ok: rs.every((r) => Math.max(...r.emax) <= SPEC_R45.e && Math.max(...r.chat) <= SPEC_R45.ch && !r.sat) }; }
const DES_R45 = { mode: 2, kpj: 6000, kdj: 60, wn: 70, zeta: 0.7, mpm: 2.5, tf: 6 };

WQ.lab({
  title: ["R4-5 控制器设计与对比", "R4-5 Controller design and comparison"],
  goal: ["在有编码器噪声的真实测量下，给两连杆臂的取放动作设计控制器：比较三种控制器，在误差、力矩抖动、负载变化之间权衡，选一个方案让 0 kg、3 kg 两种负载都合格，再扩展到 5 kg；写成设计对比报告。另算暖气通断控制的开关周期。",
         "With realistic, noisy encoder measurements, design the controller for the two-link arm's pick-and-place move: compare the three controllers, trade off error, torque chatter and payload change, and choose a design that passes with both 0 kg and 3 kg, then extend it to 5 kg; write it up as a design comparison report. Also work out the switching period of an on/off heater."],
  scenes: [
    { id: "bench", name: ["设计与评测", "Design and evaluation"], hide: ["pin"],
      problem: { title: ["实验台：增益一高，电机就“沙沙”响", "Test rig: raise the gains and the motors start to buzz"],
                 text: ["编码器每格 0.022°，速度靠差分再滤波，增益越高，量化噪声越被放大成力矩抖动（电机发热、噪声、激起共振）。要求：负载 0 kg 和 3 kg 两种情况下，两关节最大误差 ≤ 0.5°、力矩抖动 ≤ 10 N·m、力矩不饱和。选控制器、定增益、滤波时间常数和模型负载，按“评测”。", "The encoder resolves 0.022° and speed comes from differencing plus a filter, so the higher the gains, the more the quantisation noise becomes torque chatter (heat, noise, excited resonances). Requirement: with 0 kg and 3 kg payloads, both joints within 0.5°, chatter ≤ 10 N·m, no saturation. Choose the controller, gains, filter time constant and model payload, and press Evaluate."] } },
    { id: "robot", robot: true, name: ["负载扩到 5 kg", "Payload up to 5 kg"], hide: ["pin"],
      problem: { title: ["机器人问题：客户说有时要搬 5 kg 的件", "Robot problem: the customer sometimes moves 5 kg parts"],
                 text: ["同样的指标，评测负载 0、3、5 kg 三种。哪种控制器更容易做到？模型负载该取多少？", "The same requirements, evaluated at 0, 3 and 5 kg. Which controller makes this easier, and what model payload should it use?"] } },
    { id: "life", name: ["暖气的通断控制", "On/off heater"], hide: ["mode", "kpj", "kdj", "wn", "zeta", "mpm", "tf"],
      problem: { title: ["生活中的例子：最简单的控制器——通断加回差", "Everyday example: the simplest controller, on/off with a dead band"],
                 text: ["温控器设 20 °C、回差 ±0.5 °C：低于 19.5 °C 开、高于 20.5 °C 关。开着时室温每分钟升 0.2 °C，关了每分钟降 0.1 °C（示例值）。暖气多久开关一个来回？", "The thermostat is set to 20 °C with ±0.5 °C hysteresis: on below 19.5 °C, off above 20.5 °C. While on, the room warms 0.2 °C a minute; while off, it cools 0.1 °C a minute (sample values). How long is one on–off cycle?"] } },
  ],
  params: [
    { id: "mode", name: ["控制器：0 独立 PD / 1 PD + 重力 / 2 计算力矩", "Controller: 0 PD / 1 PD + gravity / 2 computed torque"], min: 0, max: 2, step: 1, value: 0, unit: "", digits: 0 },
    { id: "kpj", name: ["PD 的 K_p", "PD K_p"], min: 100, max: 10000, step: 100, value: 800, unit: "N·m/rad", digits: 0 },
    { id: "kdj", name: ["PD 的 K_d", "PD K_d"], min: 5, max: 200, step: 5, value: 40, unit: "N·m·s/rad", digits: 0 },
    { id: "wn", name: ["计算力矩 ωn", "Computed torque ωn"], min: 5, max: 120, step: 1, value: 40, unit: "rad/s", digits: 0 },
    { id: "zeta", name: ["计算力矩 ζ", "Computed torque ζ"], min: 0.3, max: 2, step: 0.05, value: 1, unit: "", digits: 2 },
    { id: "mpm", name: ["模型负载 m̂_p", "Model payload m̂_p"], min: 0, max: 6, step: 0.1, value: 0, unit: "kg", digits: 1 },
    { id: "tf", name: ["测速滤波 τ_f", "Speed filter τ_f"], min: 1, max: 20, step: 1, value: 2, unit: "ms", digits: 0 },
    { id: "pin", name: ["你算出的开关周期", "Your cycle time"], min: 0, max: 60, step: 0.1, value: 0, unit: "min", digits: 1 },
  ],
  buttons: [{ id: "eval", name: ["评测", "Evaluate"], primary: true }, { id: "psub", name: ["提交周期", "Submit period"] }],
  tasks: [
    { id: "cmp", text: ["实验台：三种控制器各评测至少一次，把最好的结果记进表 1（对比）。", "Rig: evaluate each of the three controllers at least once and log the best of each in Table 1 (comparison)."],
      demo: { scene: "bench", steps: [{ set: { mode: 0 }, press: ["eval"] }, { set: { mode: 1 }, press: ["eval"] }, { set: { mode: 2 }, press: ["eval"] }], press: [], wait: 1 } },
    { id: "des", text: ["实验台：找一个设计，0 kg、3 kg 两种负载都合格（误差 ≤ 0.5°、抖动 ≤ 10 N·m、不饱和）。", "Rig: find a design that passes with both 0 kg and 3 kg (error ≤ 0.5°, chatter ≤ 10 N·m, no saturation)."],
      demo: { scene: "bench", set: DES_R45, press: ["eval"], wait: 1 } },
    { id: "wide", robot: true, text: ["负载 0、3、5 kg 三种都合格。", "Pass at 0, 3 and 5 kg."], demo: { scene: "robot", set: DES_R45, press: ["eval"], wait: 1 } },
    { id: "life", text: ["暖气：算一个开关周期，提交（差 2% 以内）。", "Heater: compute one on–off cycle and submit (within 2%)."], demo: { scene: "life", set: { pin: PER_R45 }, press: ["psub"], wait: 1 } },
  ],
  think: ["为什么计算力矩的抖动主要出在关节 1（M11 大）？加大测速滤波为什么能降抖动、代价是什么？模型负载取 0、1.5、3 kg 时，0 kg 和 3 kg 两种情况的误差怎样变？如果要你向客户推荐一个方案，除了这三项指标还要看什么（调试工作量、对模型的依赖、计算量）？",
          "Why does computed torque chatter mainly at joint 1 (large M11)? Why does a heavier speed filter reduce chatter, and at what cost? How do the 0 kg and 3 kg errors change with a model payload of 0, 1.5 or 3 kg? Recommending a design to a customer, what else matters besides these three figures (tuning effort, reliance on the model, computation)?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p, sc = api.scene, f = api.fmt;
    if (id === "eval" && sc !== "life") {
      const o = { mode: p.mode, kpj: p.kpj, kdj: p.kdj, wn: p.wn, zeta: p.zeta, mpm: p.mpm, tf: p.tf / 1000 }, cases = sc === "robot" ? [0, 3, 5] : [0, 3], ev = evaluate_R45(o, cases);
      s.ev = ev; const worst = { e: Math.max(...ev.rs.map((r) => Math.max(...r.emax))), ch: Math.max(...ev.rs.map((r) => Math.max(...r.chat))), t: Math.max(...ev.rs.map((r) => r.tmax[0])), sat: ev.rs.some((r) => r.sat) };
      if (sc === "bench") { const b = best_R45[p.mode]; if (!b || (worst.e <= SPEC_R45.e) > (b.e <= SPEC_R45.e) || worst.e < b.e) best_R45[p.mode] = { ...worst, set: { ...p } }; if ([0, 1, 2].every((k) => best_R45[k])) api.done("cmp"); }
      if (ev.ok) api.done(sc === "robot" ? "wide" : "des");
      s.msg = api.T(`${NAMES_R45[p.mode][0]}（负载 ${cases.join("、")} kg）：最大误差 ${f(worst.e, 3)}°、抖动 ${f(worst.ch, 1)} N·m、关节 1 峰值 ${f(worst.t, 0)} N·m${worst.sat ? "、饱和" : ""}。${ev.ok ? "合格。" : "不合格。"}`,
                    `${NAMES_R45[p.mode][1]} (payload ${cases.join(", ")} kg): largest error ${f(worst.e, 3)}°, chatter ${f(worst.ch, 1)} N·m, joint 1 peak ${f(worst.t, 0)} N·m${worst.sat ? ", saturated" : ""}. ${ev.ok ? "Pass." : "Fail."}`);
    }
    if (id === "psub" && sc === "life") { if (Math.abs(p.pin - PER_R45) <= 0.02 * PER_R45) { api.done("life"); s.msg = api.T(`对了：升 1 °C 用 5 min、降 1 °C 用 10 min，周期 ${f(PER_R45, 0)} min。回差越小开关越频繁，温度越稳。`, `Correct: 5 min to rise 1 °C, 10 min to fall, a ${f(PER_R45, 0)} min cycle. A smaller dead band switches more often and holds the temperature tighter.`); }
      else s.msg = api.T("不对：温度在 19.5～20.5 °C 之间来回，各算升、降 1 °C 的时间。", "Not right: the temperature cycles between 19.5 and 20.5 °C; time the 1 °C rise and the 1 °C fall."); }
  },
  results(api, s) { const o = { per: PER_R45.toFixed(1) };
    [0, 1, 2].forEach((k) => { const b = best_R45[k]; o[`e${k}`] = b ? b.e.toFixed(3) : ""; o[`c${k}`] = b ? b.ch.toFixed(1) : ""; o[`t${k}`] = b ? b.t.toFixed(0) : ""; o[`g${k}`] = b ? (k < 2 ? `Kp ${b.set.kpj}, Kd ${b.set.kdj}` : `ωn ${b.set.wn}, ζ ${b.set.zeta}`) + `, m̂ ${b.set.mpm} kg, τf ${b.set.tf} ms` : ""; });
    const p = api.p; o.mode = api.T(NAMES_R45[p.mode][0], NAMES_R45[p.mode][1]); o.set = p.mode < 2 ? `Kp ${p.kpj}, Kd ${p.kdj}` : `ωn ${p.wn}, ζ ${p.zeta}`; o.mpm = String(p.mpm); o.tf = String(p.tf);
    if (s.ev) s.ev.cases.forEach((m, i) => { const r = s.ev.rs[i]; o[`r${m}`] = `${Math.max(...r.emax).toFixed(3)}° / ${Math.max(...r.chat).toFixed(1)} N·m`; });
    return o; },
  readouts(api, s) {
    const rows = [], f = api.fmt;
    if (api.scene !== "life") rows.push([["指标", "Requirement"], api.T("误差 ≤ 0.5°、抖动 ≤ 10 N·m、不饱和", "error ≤ 0.5°, chatter ≤ 10 N·m, no saturation")]);
    if (api.scene === "bench") rows.push([["各控制器最好结果", "Best of each controller"], [0, 1, 2].map((k) => best_R45[k] ? `${api.T(NAMES_R45[k][0], NAMES_R45[k][1])}: ${f(best_R45[k].e, 2)}° / ${f(best_R45[k].ch, 1)}` : null).filter(Boolean).join("; ") || "—"]);
    if (s.msg) rows.push([["结果", "Result"], s.msg]);
    return rows;
  },
  draw(api, s) {
    const { w, h } = api, css = api.css, mu = css("--muted"), sc = api.scene, ink = css("--ink");
    if (sc === "life") { const pts = []; let T = 19.5, on = true; for (let t = 0; t <= 60; t += 0.1) { pts.push([t, T]); T += (on ? HEAT_R45.up : -HEAT_R45.down) * 0.1; if (T >= 20.5) on = false; if (T <= 19.5) on = true; }
      const o = api.plot(w * 0.1, h * 0.1, w * 0.84, h * 0.7, [{ pts, color: "#e53935" }], { xmin: 0, xmax: 60, ymin: 19, ymax: 21, xlabel: "t / min", ylabel: "°C" });
      [19.5, 20.5].forEach((v) => api.line(o.X(0), o.Y(v), o.X(60), o.Y(v), "#fb8c00", 1, [5, 4])); api.label(api.T("开", "on"), o.X(1), o.Y(19.6), mu, 11); return; }
    const ev = s.ev, cols = ["#1e88e5", "#e53935", "#2e7d32"];
    const lim = ev ? Math.max(0.6, Math.ceil(Math.max(...ev.rs.map((r) => Math.max(...r.emax))) * 12) / 10) : 1;
    const series = ev ? ev.rs.flatMap((r, i) => [1, 2].map((k) => ({ pts: r.hist.map((v) => [v[0], v[k]]), color: cols[i], dash: k === 2 ? [4, 3] : undefined }))) : [];
    const o = api.plot(w * 0.08, h * 0.06, w * 0.86, h * 0.48, series, { xmin: 0, xmax: TEND_R45, ymin: -lim, ymax: lim, xlabel: "t / s", ylabel: api.T("跟踪误差 / °", "tracking error / °") });
    [0.5, -0.5].forEach((v) => api.line(o.X(0), o.Y(v), o.X(TEND_R45), o.Y(v), "#fb8c00", 1, [5, 4]));
    if (ev) api.label(ev.cases.map((m, i) => `${["●", "●", "●"][i]} ${m} kg`).join("   ") + api.T("（同色两条：关节 1、2）", " (two lines per colour: joints 1, 2)"), o.X(0.02), o.Y(-lim) - 6, mu, 11);
    if (ev) { const r = ev.rs[ev.rs.length - 1]; api.plot(w * 0.08, h * 0.66, w * 0.86, h * 0.26, [3, 4].map((k, i) => ({ pts: r.hist.map((v) => [v[0], v[k]]), color: cols[i] })), { xmin: 0, xmax: TEND_R45, ymin: -150, ymax: 150, xlabel: "t / s", ylabel: api.T(`τ / N·m（${ev.cases[ev.cases.length - 1]} kg）`, `τ / N·m (${ev.cases[ev.cases.length - 1]} kg)`) }); }
    else api.label(api.T("按“评测”", "press Evaluate"), o.X(0.5), o.Y(lim / 2), mu, 13);
    void ink;
  },
});
