// R3-3 动力学参数辨识（综合性，规划作品“一份动力学参数辨识报告”；第 207 轮新写，第二部分取《机器人学》26.2 激励轨迹与条件数，第三部分取 26.4 关节摩擦恒速试验）。
// 单关节（竖直平面内的一段臂，θ 从水平量起）：τ = J θ̈ + mgl cos θ + f_c sign θ̇ + f_v θ̇，对参数是线性的：τ = [θ̈, cos θ, sign θ̇, θ̇]·(J, mgl, f_c, f_v)。
// “真值”（示例值）：J 0.42 kg·m²（含电机转子折算）、mgl 8.5 N·m、f_c 1.2 N·m、f_v 0.8 N·m·s/rad；电机电流换算的力矩噪声 σ = 0.4 N·m（固定种子），采样 100 Hz。
// 激励：θ = θ0 + A sin(2πft)，记录 L 秒；关节限位 ±90°、限速 180°/s、加速度 800°/s²。最小二乘 x = (YᵀY)⁻¹Yᵀτ，标准差 σ̂·√diag((YᵀY)⁻¹)，条件数按列归一化后的 √(λmax/λmin)（雅可比法）。
// 合格：四个参数的相对标准差都 ≤ 2%（默认的小幅度慢速轨迹 J 13.8%、f_v 24.5% 不合格；45°、0.6 Hz、20 s 全部 ≤ 1.75%）。
// 机器人：协作机器人碰撞检测。测试动作 40° × 0.5 Hz × 10 s，t = 6.2 s 起 0.3 s 内有 2.5 N·m 的碰撞；残差 r = τ测 − τ模型(辨识值)，|r| > 阈值报警。
//   合格辨识下正常段 |r| 最大约 1.5 N·m、碰撞段最大约 3.4 N·m，阈值要在两者之间。
// 生活：自行车轮滑行试验（J = 0.12 kg·m² 已知；f_c 0.040 N·m、f_v 0.0010 N·m·s/rad，示例值），−J dω/dt = f_c + f_v ω，测 8 个转速下的减速度（±1% 噪声）拟合截距 f_c。
const TRUE_R33 = { J: 0.42, mgl: 8.5, fc: 1.2, fv: 0.8 }, SIG_R33 = 0.4, DR_R33 = Math.PI / 180, FS_R33 = 100, TT_R33 = 10;
function gauss_R33(seed) { let s = seed >>> 0 || 1; const u = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; return () => Math.sqrt(-2 * Math.log(u() + 1e-12)) * Math.cos(2 * Math.PI * u()); }
const row_R33 = (th, w, a) => [a, Math.cos(th), Math.sign(w), w];
const tauOf_R33 = (P, th, w, a) => P.J * a + P.mgl * Math.cos(th) + P.fc * Math.sign(w) + P.fv * w;
function excite_R33(A, f, th0, L, seed) {      // 激励：θ = θ0 + A sin(2πft)；返回采样 [t, θ, θ̇, θ̈, τ测]
  const g = gauss_R33(seed), out = [], a = A * DR_R33, wv = 2 * Math.PI * f;
  for (let i = 0; i < FS_R33 * L; i++) { const t = i / FS_R33, th = th0 * DR_R33 + a * Math.sin(wv * t), w = a * wv * Math.cos(wv * t), ac = -a * wv * wv * Math.sin(wv * t);
    out.push([t, th, w, ac + 0.05 * g(), tauOf_R33(TRUE_R33, th, w, ac) + SIG_R33 * g()]); }
  return out;
}
function solve_R33(Mx, b) { const n = b.length, M = Mx.map((r, i) => [...r, b[i]]); for (let c = 0; c < n; c++) { let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r; [M[c], M[p]] = [M[p], M[c]]; if (Math.abs(M[c][c]) < 1e-300) return null; for (let r = 0; r < n; r++) if (r !== c) { const k = M[r][c] / M[c][c]; for (let j = c; j <= n; j++) M[r][j] -= k * M[c][j]; } } return M.map((r, i) => r[n] / r[i]); }
function ident_R33(data) {                  // 最小二乘：x = (YᵀY)⁻¹Yᵀτ；标准差 σ̂²·diag((YᵀY)⁻¹)
  const N = data.length, Y = data.map((d) => row_R33(d[1], d[2], d[3])), A = [0, 1, 2, 3].map((i) => [0, 1, 2, 3].map((j) => Y.reduce((s, r) => s + r[i] * r[j], 0))), b = [0, 1, 2, 3].map((i) => Y.reduce((s, r, k) => s + r[i] * data[k][4], 0));
  const x = solve_R33(A, b); if (!x || x.some((v) => !isFinite(v))) return null;
  const res = data.map((d, k) => d[4] - Y[k].reduce((s, v, i) => s + v * x[i], 0)), s2 = res.reduce((s, v) => s + v * v, 0) / (N - 4);
  const inv = [0, 1, 2, 3].map((i) => solve_R33(A, [0, 1, 2, 3].map((j) => (i === j ? 1 : 0)))), sd = [0, 1, 2, 3].map((i) => Math.sqrt(s2 * inv[i][i]));
  const sc = [0, 1, 2, 3].map((i) => Math.sqrt(A[i][i])), An = A.map((r, i) => r.map((v, j) => v / (sc[i] * sc[j])));
  let lmax = 0, lmin = Infinity; { const ev = jacobiEig_R33(An); lmax = Math.max(...ev); lmin = Math.min(...ev); }
  return { x: { J: x[0], mgl: x[1], fc: x[2], fv: x[3] }, sd: { J: sd[0], mgl: sd[1], fc: sd[2], fv: sd[3] }, rms: Math.sqrt(s2), cond: Math.sqrt(lmax / Math.max(lmin, 1e-300)) };
}
function jacobiEig_R33(S) { const n = S.length, a = S.map((r) => r.slice()); for (let sw = 0; sw < 60; sw++) { let off = 0; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) off += a[i][j] ** 2; if (off < 1e-24) break;
  for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) { if (Math.abs(a[p][q]) < 1e-300) continue; const th = (a[q][q] - a[p][p]) / (2 * a[p][q]), t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1)), c = 1 / Math.sqrt(t * t + 1), s = t * c;
    for (let k = 0; k < n; k++) { const akp = a[k][p], akq = a[k][q]; a[k][p] = c * akp - s * akq; a[k][q] = s * akp + c * akq; } for (let k = 0; k < n; k++) { const apk = a[p][k], aqk = a[q][k]; a[p][k] = c * apk - s * aqk; a[q][k] = s * apk + c * aqk; } } }
  return a.map((r, i) => r[i]); }
const LIM_R33 = { th: 90, v: 180, a: 800 }, BUMP_R33 = { t0: 6.2, t1: 6.5, tau: 2.5 }, WH_R33 = { J: 0.12, fc: 0.04, fv: 0.001 }, WS_R33 = [40, 35, 30, 25, 20, 15, 10, 5];
const last_R33 = { r: null, ok: false, set: null };
const limits_R33 = (p) => ({ v: p.A * 2 * Math.PI * p.f, a: p.A * (2 * Math.PI * p.f) ** 2, th: Math.abs(p.th0) + p.A });
const good_R33 = (r) => r && ["J", "mgl", "fc", "fv"].every((k) => r.sd[k] <= 0.02 * Math.abs(r.x[k]));
function collide_R33(P) {                    // 测试动作的残差序列 [t, r]
  const g = gauss_R33(99), out = [], a = 40 * DR_R33, wv = Math.PI;
  for (let i = 0; i < 1000; i++) { const t = i / 100, th = a * Math.sin(wv * t), w = a * wv * Math.cos(wv * t), ac = -a * wv * wv * Math.sin(wv * t), ext = t >= BUMP_R33.t0 && t < BUMP_R33.t1 ? BUMP_R33.tau : 0;
    out.push([t, tauOf_R33(TRUE_R33, th, w, ac) + ext + SIG_R33 * g() - tauOf_R33(P, th, w, ac)]); }
  return out;
}
const wheel_R33 = WS_R33.map((w, i) => [w, -(WH_R33.fc + WH_R33.fv * w) / WH_R33.J * (1 + 0.01 * Math.sin(i * 2.7 + 0.4))]);
const WFIT_R33 = (() => { const n = wheel_R33.length, X = wheel_R33.map((d) => d[0]), Y = wheel_R33.map((d) => -WH_R33.J * d[1]), mx = X.reduce((a, b) => a + b) / n, my = Y.reduce((a, b) => a + b) / n, b = X.reduce((s, x, i) => s + (x - mx) * (Y[i] - my), 0) / X.reduce((s, x) => s + (x - mx) ** 2, 0); return { fc: my - b * mx, fv: b }; })();
const COL_R33 = (() => { const r = collide_R33(ident_R33(excite_R33(45, 0.6, 0, 20, 7)).x); return { out: Math.max(...r.filter((v) => v[0] < BUMP_R33.t0 || v[0] >= BUMP_R33.t1).map((v) => Math.abs(v[1]))), inn: Math.max(...r.filter((v) => v[0] >= BUMP_R33.t0 && v[0] < BUMP_R33.t1).map((v) => v[1])) }; })();

WQ.lab({
  title: ["R3-3 动力学参数辨识", "R3-3 Dynamic parameter identification"],
  goal: ["给一个关节设计激励轨迹，用最小二乘从电机力矩里辨识转动惯量、重力矩和摩擦，要求每个参数都辨识得足够准；用辨识出的模型给协作机器人定碰撞检测的阈值；再用滑行试验测自行车轮的摩擦。写成一份辨识报告。第二部分看 UR5e 激励轨迹的条件数，第三部分做关节摩擦的恒速试验。",
         "Design an exciting trajectory for one joint and identify its inertia, gravity moment and friction from the motor torque by least squares, each parameter accurately enough; use the model to set a cobot's collision-detection threshold; then measure a bicycle wheel's friction by a coast-down test. Write it up as an identification report. Part 2 studies the condition number of UR5e exciting trajectories; Part 3 runs constant-speed friction tests."],
  scenes: [
    { id: "bench", name: ["单关节辨识实验台", "Single-joint identification rig"], hide: ["thr", "fcin"],
      problem: { title: ["实验台：轨迹怎么走，四个参数才都辨识得准", "Test rig: how should the joint move so all four parameters come out accurately?"],
                 text: ["关节带一段臂在竖直平面里转，模型 τ = J θ̈ + mgl cos θ + f_c sign θ̇ + f_v θ̇。电机力矩噪声 σ = 0.4 N·m。改幅度 A、频率 f、中心角 θ0、记录时长 L，跑一遍辨识，看每个参数的相对标准差；都 ≤ 2% 才合格。限位 ±90°、限速 180°/s、加速度 800°/s²。", "A joint swings a link in a vertical plane: τ = J θ̈ + mgl cos θ + f_c sign θ̇ + f_v θ̇, motor-torque noise σ = 0.4 N·m. Change amplitude A, frequency f, centre θ0 and record length L, identify, and read each parameter's relative standard deviation; all must be ≤ 2%. Limits ±90°, 180°/s, 800°/s²."] } },
    { id: "robot", robot: true, name: ["碰撞检测阈值", "Collision-detection threshold"], hide: ["A", "f", "th0", "L", "fcin"],
      problem: { title: ["机器人问题：模型准了，碰撞才能分得出来", "Robot problem: only an accurate model tells a collision apart"],
                 text: ["协作机器人不装力传感器，靠“实测力矩 − 模型力矩”的残差判断撞没撞。用你辨识出的模型跑测试动作（40°、0.5 Hz、10 s），中途有一次 2.5 N·m 的轻碰。阈值定多少，正常运动不误报、这次轻碰又能报出来？", "The cobot has no force sensor; it judges collisions from the residual measured − modelled torque. Run the test move (40°, 0.5 Hz, 10 s) with your identified model; midway there is a light 2.5 N·m bump. What threshold gives no false alarm in normal motion yet catches the bump?"] } },
    { id: "life", name: ["自行车轮滑行试验", "Bicycle wheel coast-down"], hide: ["A", "f", "th0", "L", "thr"],
      problem: { title: ["生活中的例子：轮子转得越慢，减速越慢，说明了什么", "Everyday example: the slower the wheel turns, the slower it slows; what does that tell us?"],
                 text: ["把自行车倒过来，前轮转到约 380 r/min 后放手滑行。轮子 J = 0.12 kg·m²。测 8 个转速下的减速度，按 −J dω/dt = f_c + f_v ω 拟合直线：截距是库仑摩擦（轴承密封），斜率是黏性摩擦。", "Turn a bicycle upside down, spin the front wheel to about 380 rpm and let it coast. J = 0.12 kg·m². Measure the deceleration at eight speeds and fit −J dω/dt = f_c + f_v ω: the intercept is Coulomb friction (bearing seals), the slope viscous."] } },
  ],
  params: [
    { id: "A", name: ["激励幅度 A", "Amplitude A"], min: 2, max: 90, step: 1, value: 10, unit: "°", digits: 0 },
    { id: "f", name: ["激励频率 f", "Frequency f"], min: 0.1, max: 2, step: 0.05, value: 0.2, unit: "Hz", digits: 2 },
    { id: "th0", name: ["中心角 θ0", "Centre θ0"], min: -80, max: 80, step: 5, value: 0, unit: "°", digits: 0 },
    { id: "L", name: ["记录时长 L", "Record length L"], min: 5, max: 30, step: 1, value: 10, unit: "s", digits: 0 },
    { id: "thr", name: ["碰撞报警阈值", "Collision threshold"], min: 0.2, max: 6, step: 0.05, value: 0.8, unit: "N·m", digits: 2 },
    { id: "fcin", name: ["你拟合的 f_c", "Your f_c"], min: 0, max: 0.2, step: 0.0001, value: 0, unit: "N·m", digits: 4 },
  ],
  buttons: [{ id: "run", name: ["跑激励轨迹并辨识", "Run and identify"], primary: true }, { id: "test", name: ["跑测试动作", "Run the test move"] }, { id: "meas", name: ["一键测 8 个转速", "Measure 8 speeds"] }, { id: "fsub", name: ["提交 f_c", "Submit f_c"] }],
  tasks: [
    { id: "id", text: ["实验台：设计激励轨迹（不超限位、速度、加速度），使四个参数的相对标准差都 ≤ 2%。", "Rig: design an exciting trajectory within the limits so that all four parameters have relative standard deviation ≤ 2%."],
      demo: { scene: "bench", set: { A: 45, f: 0.6, th0: 0, L: 20 }, press: ["run"], wait: 1 } },
    { id: "col", robot: true, text: ["碰撞检测：在合格的辨识结果上跑测试动作，定一个阈值：正常段不误报、轻碰报出来。", "Collision detection: on a passing identification, run the test move and set a threshold with no false alarm that still catches the bump."],
      demo: { scene: "robot", set: { A: 45, f: 0.6, th0: 0, L: 20, thr: +((COL_R33.out + COL_R33.inn) / 2).toFixed(2) }, press: ["run", "test"], wait: 1 } },
    { id: "life", text: ["自行车轮：测 8 个转速的减速度，拟合 f_c，提交（差 5% 以内）。", "Wheel: measure the deceleration at eight speeds, fit f_c and submit (within 5%)."],
      demo: { scene: "life", set: { fcin: +WFIT_R33.fc.toFixed(4) }, press: ["meas", "fsub"], wait: 1 } },
  ],
  think: ["相对标准差小就一定准吗？如果 θ̈ 是由编码器两次差分得来、本身有噪声，最小二乘会把 J 估偏还是估大（误差在变量里）？为什么激励要“丰富”：哪个参数靠大加速度、哪个靠大速度、哪个靠长时间平均？碰撞阈值定得低有什么代价？",
          "Does a small relative standard deviation guarantee accuracy? If θ̈ comes from double-differencing the encoder and is itself noisy, does least squares bias J (errors in variables)? Why must excitation be rich: which parameter needs large acceleration, which large speed, which long averaging? What does a low collision threshold cost?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; if (api.scene === "robot") s.col = null; },
  action(id, api, s) {
    const p = api.p, sc = api.scene, f = api.fmt;
    if (id === "run") {
      const L = limits_R33(p);
      if (L.th > LIM_R33.th || L.v > LIM_R33.v || L.a > LIM_R33.a) { s.msg = api.T(`超限：最大角 ${f(L.th, 0)}°、速度 ${f(L.v, 0)}°/s、加速度 ${f(L.a, 0)}°/s²（限 90°、180°/s、800°/s²），控制器拒绝执行。`, `Over the limits: angle ${f(L.th, 0)}°, speed ${f(L.v, 0)}°/s, acceleration ${f(L.a, 0)}°/s² (limits 90°, 180°/s, 800°/s²); the controller refuses.`); return; }
      const data = excite_R33(p.A, p.f, p.th0, p.L, 7), r = ident_R33(data); s.data = data.filter((d, i) => i % 2 === 0 && d[0] <= 5);
      if (!r) { s.msg = api.T("矩阵奇异，辨识不出来：轨迹太单调。", "Singular: the trajectory is too monotonous to identify anything."); return; }
      last_R33.r = r; last_R33.ok = good_R33(r); last_R33.set = { A: p.A, f: p.f, th0: p.th0, L: p.L };
      if (last_R33.ok) { api.done("id"); s.msg = api.T("合格：四个参数的相对标准差都 ≤ 2%。把结果记进报告。", "Pass: every relative standard deviation is ≤ 2%. Record the results in the report."); }
      else s.msg = api.T("还不合格：看哪个参数的标准差最大，它靠哪种运动激励（加速度、速度、时长）。", "Not yet: find the parameter with the largest deviation and the kind of motion it needs (acceleration, speed, duration).");
    }
    if (id === "test" && sc === "robot") {
      if (!last_R33.r) { s.msg = api.T("先在实验台上辨识一次。", "Identify on the rig first."); return; }
      const r = collide_R33(last_R33.r.x), fa = r.filter((v) => (v[0] < BUMP_R33.t0 || v[0] >= BUMP_R33.t1) && Math.abs(v[1]) > p.thr).length, hit = r.some((v) => v[0] >= BUMP_R33.t0 && v[0] < BUMP_R33.t1 && Math.abs(v[1]) > p.thr);
      s.col = { r, fa, hit, thr: p.thr };
      if (!last_R33.ok) { s.msg = api.T(`误报 ${fa} 次，碰撞${hit ? "报出" : "没报出"}。但辨识结果还不合格，先回实验台把模型辨识好。`, `${fa} false alarms, bump ${hit ? "caught" : "missed"}. But the identification has not passed yet; go back to the rig first.`); return; }
      if (fa === 0 && hit) { api.done("col"); s.msg = api.T(`对了：不误报，碰撞报出来了。正常段 |r| 最大 ${f(COL_R33.out, 2)}、碰撞段最大 ${f(COL_R33.inn, 2)} N·m，阈值要在中间。`, `Correct: no false alarm and the bump is caught. Normal |r| peaks at ${f(COL_R33.out, 2)}, the bump at ${f(COL_R33.inn, 2)} N·m; the threshold must lie between.`); }
      else s.msg = fa ? api.T(`误报 ${fa} 次：阈值太低，噪声和模型误差就超了。`, `${fa} false alarms: too low; noise and model error cross it.`) : api.T("没误报，但碰撞也没报出来：阈值太高。", "No false alarm, but the bump was missed: too high.");
    }
    if (id === "meas" && sc === "life") { s.wheel = true; s.msg = api.T("测得 8 组 (ω, dω/dt)，见右侧表。", "Eight (ω, dω/dt) pairs measured; see the table."); }
    if (id === "fsub" && sc === "life") {
      if (!s.wheel) { s.msg = api.T("先测一组。", "Measure first."); return; }
      if (Math.abs(p.fcin - WFIT_R33.fc) <= 0.05 * WFIT_R33.fc) { api.done("life"); s.msg = api.T(`对了：f_c = ${f(WFIT_R33.fc, 4)} N·m，f_v = ${f(WFIT_R33.fv, 5)} N·m·s/rad。`, `Correct: f_c = ${f(WFIT_R33.fc, 4)} N·m, f_v = ${f(WFIT_R33.fv, 5)} N·m·s/rad.`); }
      else s.msg = api.T("不对：先把减速度乘以 −J 变成摩擦力矩，再对 ω 拟合直线取截距。", "Not right: multiply each deceleration by −J to get friction torque, then fit a line against ω and take the intercept.");
    }
  },
  results(api, s) { const r = last_R33.r, q = last_R33.set || {}, o = { A: String(q.A ?? ""), f: String(q.f ?? ""), th0: String(q.th0 ?? ""), L: String(q.L ?? ""), thr: String(api.p.thr), fa: s.col ? String(s.col.fa) : "", hit: s.col ? (s.col.hit ? "是 yes" : "否 no") : "", fc_w: WFIT_R33.fc.toFixed(4), fv_w: WFIT_R33.fv.toFixed(5), rout: COL_R33.out.toFixed(2), rin: COL_R33.inn.toFixed(2) };
    if (r) { o.J = r.x.J.toFixed(4); o.mgl = r.x.mgl.toFixed(3); o.fc = r.x.fc.toFixed(3); o.fv = r.x.fv.toFixed(3); ["J", "mgl", "fc", "fv"].forEach((k) => { o["s_" + k] = (100 * r.sd[k] / Math.abs(r.x[k])).toFixed(2); }); o.rms = r.rms.toFixed(3); o.cond = r.cond.toFixed(2); }
    return o; },
  readouts(api, s) {
    const p = api.p, sc = api.scene, f = api.fmt, rows = [], r = last_R33.r;
    if (sc === "bench") { const L = limits_R33(p); rows.push([["最大角 / 速度 / 加速度", "Peak angle / speed / accel."], `${f(L.th, 0)}° / ${f(L.v, 0)}°/s / ${f(L.a, 0)}°/s²`]);
      if (r) rows.push([["J / mgl", "J / mgl"], `${f(r.x.J, 4)} ± ${f(r.sd.J, 4)} kg·m² / ${f(r.x.mgl, 3)} ± ${f(r.sd.mgl, 3)} N·m`], [["f_c / f_v", "f_c / f_v"], `${f(r.x.fc, 3)} ± ${f(r.sd.fc, 3)} N·m / ${f(r.x.fv, 3)} ± ${f(r.sd.fv, 3)} N·m·s/rad`], [["残差 RMS / 条件数", "Residual RMS / condition no."], `${f(r.rms, 3)} N·m / ${f(r.cond, 2)}`]); }
    if (sc === "robot") rows.push([["用的模型", "Model in use"], r ? `J ${f(r.x.J, 3)}, mgl ${f(r.x.mgl, 2)}, f_c ${f(r.x.fc, 2)}, f_v ${f(r.x.fv, 2)}${last_R33.ok ? "" : api.T("（不合格）", " (not passed)")}` : "—"], [["误报 / 碰撞", "False alarms / bump"], s.col ? `${s.col.fa} / ${s.col.hit ? api.T("报出", "caught") : api.T("漏报", "missed")}` : "—"]);
    if (sc === "life" && s.wheel) rows.push([["ω / (rad/s) → dω/dt / (rad/s²)", "ω / (rad/s) → dω/dt / (rad/s²)"], wheel_R33.map((d) => `${d[0]} → ${f(d[1], 4)}`).join("; ")]);
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api, s) {
    const { w, h } = api, css = api.css, sc = api.scene, mu = css("--muted"), r = last_R33.r;
    if (sc === "bench") {
      const d = s.data || [];
      api.plot(w * 0.07, h * 0.07, w * 0.5, h * 0.36, d.length ? [{ pts: d.map((v) => [v[0], v[1] / DR_R33]), color: "#1e88e5" }] : [], { xmin: 0, xmax: 5, ymin: -90, ymax: 90, xlabel: "t / s", ylabel: "θ / °" });
      api.plot(w * 0.07, h * 0.56, w * 0.5, h * 0.34, d.length ? [{ pts: d.map((v) => [v[0], v[4]]), color: "#e53935" }] : [], { xmin: 0, xmax: 5, ymin: -25, ymax: 25, xlabel: "t / s", ylabel: api.T("电机力矩 / N·m", "motor torque / N·m") });
      if (!d.length) api.label(api.T("按“跑激励轨迹并辨识”", "press Run and identify"), w * 0.2, h * 0.25, mu, 12);
      const bx = w * 0.66, bw = w * 0.3, by = h * 0.12, bh = h * 0.7, keys = ["J", "mgl", "fc", "fv"], axmax = 10;
      api.label(api.T("相对标准差 / %", "relative std / %"), bx, by - 8, mu, 12);
      api.rect(bx, by, bw, bh, null, css("--line")); const yv = (v) => by + bh - Math.min(v, axmax) / axmax * bh;
      api.line(bx, yv(2), bx + bw, yv(2), css("--red"), 1.5, [5, 4]); api.label("2%", bx + bw + 4, yv(2) + 4, css("--red"), 11);
      keys.forEach((k, i) => { const x = bx + bw * (i + 0.2) / 4, v = r ? 100 * r.sd[k] / Math.abs(r.x[k]) : 0; if (r) api.rect(x, yv(v), bw / 4 * 0.6, by + bh - yv(v), v <= 2 ? "#43a047" : "#fb8c00"); api.label(k, x + bw / 8 * 0.6, by + bh + 16, css("--ink"), 12, "center"); if (r) api.label(api.fmt(v, 2), x + bw / 8 * 0.6, yv(v) - 4, css("--ink"), 11, "center"); });
    }
    if (sc === "robot") {
      const c = s.col, o = api.plot(w * 0.08, h * 0.1, w * 0.86, h * 0.72, c ? [{ pts: c.r.map((v) => [v[0], v[1]]), color: "#1e88e5" }] : [], { xmin: 0, xmax: 10, ymin: -4, ymax: 4.5, xlabel: "t / s", ylabel: api.T("残差 r / N·m", "residual r / N·m") });
      const thr = api.p.thr; [thr, -thr].forEach((v) => api.line(o.X(0), o.Y(v), o.X(10), o.Y(v), css("--red"), 1.5, [5, 4]));
      api.rect(o.X(BUMP_R33.t0), o.Y(4.5), o.X(BUMP_R33.t1) - o.X(BUMP_R33.t0), o.Y(-4) - o.Y(4.5), "rgba(251,140,0,0.15)");
      api.label(api.T("轻碰 2.5 N·m", "bump 2.5 N·m"), o.X(BUMP_R33.t1) + 6, o.Y(4.1), "#ef6c00", 12);
      if (!c) api.label(api.T("按“跑测试动作”", "press Run the test move"), o.X(0.5), o.Y(3.5), mu, 12);
    }
    if (sc === "life") {
      const pts = []; let wv = 40, t = 0; while (wv > 0 && t < 200) { pts.push([t, wv]); const dw = -(WH_R33.fc + WH_R33.fv * wv) / WH_R33.J; wv += dw * 0.5; t += 0.5; }
      api.plot(w * 0.08, h * 0.1, w * 0.4, h * 0.7, [{ pts, color: "#1e88e5" }], { xmin: 0, xmax: Math.ceil(t / 10) * 10, ymin: 0, ymax: 42, xlabel: "t / s", ylabel: "ω / (rad/s)" });
      const o = api.plot(w * 0.58, h * 0.1, w * 0.38, h * 0.7, s.wheel ? [] : [], { xmin: 0, xmax: 45, ymin: 0, ymax: 0.1, xlabel: "ω / (rad/s)", ylabel: api.T("−J dω/dt / N·m", "−J dω/dt / N·m") });
      if (s.wheel) wheel_R33.forEach((d) => api.circle(o.X(d[0]), o.Y(-WH_R33.J * d[1]), 4, css("--red")));
      else api.label(api.T("按“一键测 8 个转速”", "press Measure 8 speeds"), o.X(3), o.Y(0.09), mu, 12);
    }
  },
});
