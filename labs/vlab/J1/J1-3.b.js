// J1-3 第二部分 扭摆法测转动惯量（第 207 轮新写；规划对标仪器“扭摆”）。
// 扭摆：螺旋弹簧扭转常数 K，周期 T = 2π√(I/K)。先用已知转动惯量的标准圆柱标定 K，再测别的物体；滑块在细杆上移动验证平行轴定理。
// 计时：光电门测 10 个周期，读到 0.01 s，带 ±0.02 s 以内的误差（同一状态读数相同）。
// 真值（学生不知道）：K = 0.0350 N·m/rad；空托盘 I₀ = 5.20×10⁻⁴ kg·m²；机器人夹爪 I = 1.360×10⁻³ kg·m²；
// 细杆（含夹具）I = 3.10×10⁻³ kg·m²，每个滑块 m = 240.0 g、绕自身质心 1.6×10⁻⁵ kg·m²。
const K_J13 = 0.0350, I0_J13 = 5.20e-4, ICYL_J13 = 0.7110 * 0.1 * 0.1 / 8, IGRIP_J13 = 1.360e-3;
const IROD_J13 = 3.10e-3, MS_J13 = 0.2400, IS_J13 = 1.6e-5;
const LOADS_J13 = [["空托盘", "Empty tray"], ["标准圆柱（m = 711.0 g，D = 100.0 mm）", "Standard cylinder (m = 711.0 g, D = 100.0 mm)"], ["机器人夹爪", "Robot gripper"]];
function h_J13(a) { const x = Math.sin(a * 91.7 + 2.3) * 43758.5453; return x - Math.floor(x); }
const inertia_J13 = (sc, load, x) => sc === "life" ? IROD_J13 + 2 * (IS_J13 + MS_J13 * (x / 100) ** 2) : I0_J13 + [0, ICYL_J13, IGRIP_J13][load];
const ten_J13 = (sc, load, x) => Math.round((20 * Math.PI * Math.sqrt(inertia_J13(sc, load, x) / K_J13) + (h_J13(load * 7 + x * 1.3 + (sc === "life" ? 50 : 0)) - 0.5) * 0.04) * 100) / 100;
const rec_J13 = { robot: {}, life: {} };

WQ.lab({
  title: ["J1-3 第二部分 扭摆法测转动惯量", "J1-3 Part 2 Moment of inertia with a torsion pendulum"],
  goal: ["用标准圆柱标定扭摆的扭转常数，测出机器人夹爪的转动惯量；移动细杆上的滑块，验证平行轴定理。",
         "Calibrate the torsion constant with a standard cylinder, measure the moment of inertia of a robot gripper, and check the parallel-axis theorem by moving sliders on a rod."],
  scenes: [
    { id: "robot", robot: true, name: ["夹爪转动惯量", "Gripper inertia"], hide: ["x", "msub"],
      problem: { title: ["机器人问题：腕关节的伺服参数怎么设", "Robot problem: how to tune the wrist servo"],
                 text: ["腕关节伺服的速度环增益要按负载转动惯量来设。夹爪形状复杂，CAD 里材料没填全，算出来的转动惯量不可信——把夹爪放到扭摆上直接测。",
                        "The wrist servo's speed-loop gain must match the load inertia. The gripper's shape is complex and its CAD materials are incomplete, so the computed inertia can't be trusted: measure it on a torsion pendulum."] } },
    { id: "life", name: ["滑块与细杆（花样滑冰收臂）", "Rod and sliders (a skater pulling in her arms)"], hide: ["load", "Kin", "Iin"],
      problem: { title: ["生活中的例子：花样滑冰运动员收臂转得更快", "Everyday example: a skater spins faster with arms pulled in"],
                 text: ["手臂离转轴越远，转动惯量越大。用细杆上两个滑块模拟手臂，测不同位置的周期，验证 I = I₀ + 2mx²。",
                        "The farther the arms from the axis, the larger the moment of inertia. Two sliders on a rod play the arms: time the period at several positions and check I = I₀ + 2mx²."] } },
  ],
  params: [
    { id: "load", name: ["托盘上放", "On the tray"], min: 0, max: 2, step: 1, value: 0, unit: "", digits: 0 },
    { id: "x", name: ["滑块到转轴的距离 x", "Slider distance x"], min: 5, max: 25, step: 5, value: 5, unit: "cm", digits: 0 },
    { id: "Kin", name: ["你算出的 K", "Your K"], min: 0, max: 0.08, step: 0.0001, value: 0, unit: "N·m/rad", digits: 4 },
    { id: "Iin", name: ["你算出的夹爪 I", "Your gripper I"], min: 0, max: 3, step: 0.001, value: 0, unit: "×10⁻³ kg·m²", digits: 3 },
    { id: "msub", name: ["你算出的滑块质量 m", "Your slider mass m"], min: 0, max: 500, step: 0.1, value: 0, unit: "g", digits: 1 },
  ],
  buttons: [{ id: "start", name: ["转一下、测 10 个周期", "Twist and time 10 periods"], primary: true }, { id: "reset", name: ["重置", "Reset"] },
            { id: "sweep", name: ["每种情况各测一次", "Time every case once"] }, { id: "submit", name: ["提交", "Submit"] }],
  tasks: [
    { id: "K", robot: true, text: ["分别测空托盘和放标准圆柱时的 10T，算出扭转常数 K（I圆柱 = mD²/8），调到“你算出的 K”提交（相差 2% 以内）。",
                                   "Time 10 periods with the empty tray and with the standard cylinder, compute K (I_cyl = mD²/8), set it and submit (within 2%)."],
      demo: { scene: "robot", set: { Kin: 0.035 }, press: ["sweep", "submit"], wait: 1 } },
    { id: "I", robot: true, text: ["测放夹爪时的 10T，扣掉托盘，算出夹爪的转动惯量并提交（相差 3% 以内）。", "Time 10 periods with the gripper, subtract the tray, compute the gripper's inertia and submit (within 3%)."],
      demo: { scene: "robot", set: { Iin: 1.36 }, press: ["sweep", "submit"], wait: 1 } },
    { id: "slider", text: ["滑块放在 5、10、15、20、25 cm 各测一次，作 T²–x² 图；用斜率和第一题的 K 算出滑块质量 m 并提交（相差 3% 以内）。",
                           "Time the rod with sliders at 5, 10, 15, 20 and 25 cm, plot T² against x²; from the slope and your K compute the slider mass m and submit (within 3%)."],
      demo: { scene: "life", set: { msub: 240 }, press: ["sweep", "submit"], wait: 1 } },
  ],
  think: ["为什么测 10 个周期而不是 1 个？T²–x² 直线的截距代表什么？", "Why time 10 periods instead of one? What does the intercept of the T²–x² line represent?"],

  reset(api, s) { s.t = 0; s.msg = s.msg || ""; },
  update(dt, api, s) {
    const T = ten_J13(api.scene, api.p.load, api.p.x) / 10;
    s.t += dt * 4;                                    // 演示加速 4 倍
    if (s.t >= 10 * T) {
      const key = api.scene === "life" ? api.p.x : api.p.load;
      rec_J13[api.scene][key] = ten_J13(api.scene, api.p.load, api.p.x);
      api.stop();
    }
  },
  action(id, api, s) {
    const r = rec_J13[api.scene];
    if (id === "sweep") {
      if (api.scene === "life") [5, 10, 15, 20, 25].forEach((x) => { r[x] = ten_J13("life", 0, x); });
      else [0, 1, 2].forEach((k) => { r[k] = ten_J13("robot", k, 5); });
      s.msg = api.T("每种情况各测了一次。", "Timed every case once.");
    }
    if (id === "submit") {
      const ok = (v, t, tol) => Math.abs(v / t - 1) <= tol;
      if (api.scene === "robot") {
        if (r[0] == null || r[1] == null) { s.msg = api.T("先测空托盘和标准圆柱。", "Time the empty tray and the cylinder first."); return; }
        const msgs = [];
        if (ok(api.p.Kin, K_J13, 0.02)) { api.done("K"); msgs.push(api.T("K 对了", "K correct")); } else msgs.push(api.T("K 不对：K = 4π²I圆柱/(T₁² − T₀²)", "K wrong: K = 4π²I_cyl/(T₁² − T₀²)"));
        if (r[2] != null && api.p.Iin > 0) {
          if (ok(api.p.Iin * 1e-3, IGRIP_J13, 0.03)) { api.done("I"); msgs.push(api.T("夹爪 I 对了", "gripper I correct")); }
          else msgs.push(api.T("夹爪 I 不对：I = I₀(T₂² − T₀²)/T₀²，或 K(T₂² − T₀²)/(4π²)", "gripper I wrong: I = K(T₂² − T₀²)/(4π²)"));
        }
        s.msg = msgs.join("；");
      } else {
        if (Object.keys(r).length < 3) { s.msg = api.T("至少测 3 个位置。", "Time at least three positions."); return; }
        if (ok(api.p.msub / 1000, MS_J13, 0.03)) { api.done("slider"); s.msg = api.T("对了。", "Correct."); }
        else s.msg = api.T("不对：T² 对 x² 的斜率 = 8π²m/K，x 用米。", "Not quite: the slope of T² against x² is 8π²m/K, with x in metres.");
      }
    }
  },
  results(api) {
    const r = rec_J13[api.scene], out = {};
    if (api.scene === "life") Object.entries(r).forEach(([x, t]) => { out[`x${x}`] = t.toFixed(2); });
    else Object.entries(r).forEach(([k, t]) => { out[`L${k}`] = t.toFixed(2); });
    return out;
  },
  readouts(api, s) {
    const r = rec_J13[api.scene], rows = [];
    if (api.scene === "robot") {
      rows.push([["托盘上", "On the tray"], api.T(...LOADS_J13[api.p.load])]);
      LOADS_J13.forEach((nm, k) => rows.push([[`10T（${nm[0].split("（")[0]}）`, `10T (${nm[1].split(" (")[0]})`], r[k] == null ? "—" : r[k].toFixed(2) + " s"]));
    } else {
      rows.push([["滑块位置 x", "Slider position x"], api.p.x + " cm"]);
      const done = Object.keys(r).map(Number).sort((a, b) => a - b);
      rows.push([["已测（x → 10T）", "Done (x → 10T)"], done.length ? done.map((x) => `${x} cm → ${r[x].toFixed(2)} s`).join("；") : "—"]);
    }
    if (api.running) rows.push([["计时", "Timer"], api.fmt(s.t, 2) + " s"]);
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api, s) {
    const { w, h } = api, css = api.css;
    const cx = w * 0.4, cy = h * 0.5, R = Math.min(w, h) * 0.28;
    const T = ten_J13(api.scene, api.p.load, api.p.x) / 10;
    const th = api.running ? 0.9 * Math.cos(2 * Math.PI * s.t / T) : 0.9;
    api.circle(cx, cy, R * 1.05, null, css("--line"));
    api.label(api.T("俯视图（扭摆）", "top view (torsion pendulum)"), cx, cy - R * 1.15, css("--muted"), 12, "center");
    const ctx = api.ctx; ctx.save(); ctx.translate(cx, cy); ctx.rotate(th);
    if (api.scene === "life") {
      ctx.fillStyle = "#90a4ae"; ctx.fillRect(-R, -4, 2 * R, 8);
      const px = (api.p.x / 25) * R * 0.95;
      ctx.fillStyle = css("--accent"); [-1, 1].forEach((sg) => ctx.fillRect(sg * px - 10, -12, 20, 24));
    } else {
      ctx.fillStyle = "#cfd8dc"; ctx.beginPath(); ctx.arc(0, 0, R * 0.6, 0, 2 * Math.PI); ctx.fill();
      if (api.p.load === 1) { ctx.fillStyle = "#b0bec5"; ctx.beginPath(); ctx.arc(0, 0, R * 0.5, 0, 2 * Math.PI); ctx.fill(); }
      if (api.p.load === 2) { ctx.fillStyle = "#455a64"; ctx.fillRect(-R * 0.15, -R * 0.15, R * 0.3, R * 0.3); ctx.fillRect(-R * 0.75, -R * 0.08, R * 0.6, R * 0.16); ctx.fillRect(R * 0.15, -R * 0.08, R * 0.6, R * 0.16); }
      ctx.strokeStyle = css("--red"); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(R * 0.6, 0); ctx.stroke();
    }
    ctx.restore();
    api.circle(cx, cy, 5, css("--ink"));
    // 光电门
    api.rect(cx + R * 1.1, cy - 14, 22, 28, css("--panel"), css("--ink"), 3);
    api.label(api.T("光电门", "photogate"), cx + R * 1.1 + 11, cy + 30, css("--muted"), 11, "center");
  },
});
