// M11-1 单自由度自由振动与阻尼（第 207 轮新写）。对标弹簧–质量–阻尼实验台：改附加质量测固有频率，求弹簧刚度和弹簧等效质量；给初位移看衰减。
// fn = √(k/(m + ms/3))/(2π)（瑞利法，弹簧等效质量取其三分之一）⇒ 1/(2πfn)² = (m + ms/3)/k，对 m 作直线：斜率 1/k、截距 (ms/3)/k。
// 黏性阻尼：振幅按指数衰减，δ = ln(x1/x2)，ζ = δ/√(4π² + δ²)。库仑（干）摩擦：振幅每周期线性减少 4F/k，停在 |x| < F/k 的“死区”里。
// 实验台（示例值）：k = 2000 N/m、弹簧质量 ms = 0.3 kg、空气阻尼 ζ ≈ 0.015、油阻尼器 ζ ≈ 0.08。读数带 ±0.3% 噪声（固定种子）。
const RIG_M111 = { k: 2000, ms: 0.3 }, ZD_M111 = [0.015, 0.08];
function nz_M111(a, b) { const x = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return 1 + 0.003 * (2 * (x - Math.floor(x)) - 1); }
const fn_M111 = (m) => Math.sqrt(RIG_M111.k / (m + RIG_M111.ms / 3)) / (2 * Math.PI);
const JT_M111 = { k: 120, F: 1.5 };                                  // 机器人：关节（扭簧等效）k 120 N·m/rad、库仑摩擦力矩 1.5 N·m（示例）
const CAR_M111 = { m: 400, k: 20000, c: 1700 }, ZC_M111 = CAR_M111.c / (2 * Math.sqrt(CAR_M111.k * CAR_M111.m));
const rec_M111 = [];

WQ.lab({
  title: ["M11-1 单自由度自由振动与阻尼", "M11-1 Free vibration and damping of a one-degree-of-freedom system"],
  goal: ["改附加质量测固有频率，用直线拟合求弹簧刚度和弹簧等效质量；由对数衰减率求阻尼比；分清黏性阻尼和干摩擦；算汽车悬架的阻尼比。",
         "Measure natural frequency against added mass and fit a line for spring stiffness and effective spring mass; find damping ratio from the log decrement; tell viscous damping from dry friction; compute a car suspension's damping ratio."],
  scenes: [
    { id: "bench", name: ["弹簧–质量实验台", "Spring–mass rig"], hide: ["Fin", "zc"],
      problem: { title: ["实验台：挂不同的砝码测振动频率", "Test rig: hang different masses and time the oscillation"],
                 text: ["弹簧下挂砝码盘，加 0.2–1.0 kg 砝码。拉下 10 mm 放手，测振动频率和衰减。弹簧本身也有质量（不可忽略）。可选空气阻尼或油阻尼器。", "A spring carries a weight pan with 0.2–1.0 kg added. Pull down 10 mm and release; measure frequency and decay. The spring's own mass is not negligible. Choose air damping or the oil damper."] } },
    { id: "robot", robot: true, name: ["关节自由摆动的衰减", "Decay of a free-swinging joint"], hide: ["m", "damp", "kin", "zin", "zc"],
      problem: { title: ["机器人问题：关节的振幅为什么是直线减小的", "Robot problem: why does the joint's swing shrink linearly?"],
                 text: ["关节松开抱闸后在弹性联轴器上自由摆动（等效扭转刚度 120 N·m/rad）。记录的振幅每周期减少同样多，最后停在零位附近一个小角度。这是干摩擦（库仑摩擦）。由振幅递减量求摩擦力矩。", "With the brake released, a joint swings freely on an elastic coupling (equivalent torsional stiffness 120 N·m/rad). Its amplitude drops by the same amount each cycle and stops a little off zero: dry (Coulomb) friction. Find the friction torque from the decrement."] } },
    { id: "life", name: ["汽车悬架", "Car suspension"], hide: ["m", "damp", "kin", "zin", "Fin"],
      problem: { title: ["生活中的例子：按一下车头，车身晃几下就停", "Everyday example: push the bonnet and the car settles in a bounce or two"],
                 text: ["四分之一车模型：簧上质量 400 kg、弹簧 20 kN/m、减振器阻尼系数 1700 N·s/m。阻尼比多大？轿车一般取 0.2–0.4。", "Quarter-car model: sprung mass 400 kg, spring 20 kN/m, damper 1700 N·s/m. What is the damping ratio? Cars usually use 0.2–0.4."] } },
  ],
  params: [
    { id: "m", name: ["附加质量", "Added mass"], min: 0.2, max: 1.0, step: 0.1, value: 0.2, unit: "kg", digits: 1 },
    { id: "damp", name: ["阻尼：0 空气 / 1 油阻尼器", "Damping: 0 air / 1 oil damper"], min: 0, max: 1, step: 1, value: 0, unit: "", digits: 0 },
    { id: "kin", name: ["你算出的弹簧刚度", "Your spring stiffness"], min: 0, max: 4000, step: 5, value: 0, unit: "N/m", digits: 0 },
    { id: "zin", name: ["你算出的阻尼比（油阻尼器）", "Your damping ratio (oil damper)"], min: 0, max: 0.2, step: 0.001, value: 0, unit: "", digits: 3 },
    { id: "Fin", name: ["你算出的摩擦力矩", "Your friction torque"], min: 0, max: 5, step: 0.01, value: 0, unit: "N·m", digits: 2 },
    { id: "zc", name: ["你算出的悬架阻尼比", "Your suspension damping ratio"], min: 0, max: 1, step: 0.005, value: 0, unit: "", digits: 3 },
  ],
  buttons: [{ id: "rec", name: ["放手并记录", "Release and record"], primary: true }, { id: "sub", name: ["提交", "Submit"] }],
  tasks: [
    { id: "k", text: ["实验台：至少 4 种附加质量各测一次频率，画 1/(2πf)² – m 直线，由斜率求弹簧刚度，提交（差 2% 以内）。截距说明了什么？", "Rig: measure the frequency for at least four masses, plot 1/(2πf)² against m and find k from the slope; submit (within 2%). What does the intercept tell you?"],
      demo: { scene: "bench", set: {}, press: [], steps: [0.2, 0.4, 0.6, 0.8].map((m) => ({ set: { m, damp: 0 }, press: ["rec"] })).concat([{ set: { kin: 2000 }, press: ["sub"] }]), wait: 1 } },
    { id: "zeta", text: ["实验台：换油阻尼器，由相邻峰值的对数衰减率求阻尼比，提交（差 5% 以内）。", "Rig: switch to the oil damper and find the damping ratio from the log decrement of successive peaks; submit (within 5%)."],
      demo: { scene: "bench", set: { damp: 1, zin: ZD_M111[1] }, press: ["rec", "sub"], wait: 1 } },
    { id: "coulomb", robot: true, text: ["关节：由每周期振幅减少量 ΔA = 4F/k 求摩擦力矩，提交（差 3% 以内）。", "Joint: from the decrement per cycle ΔA = 4F/k find the friction torque and submit (within 3%)."],
      demo: { scene: "robot", set: { Fin: JT_M111.F }, press: ["sub"], wait: 1 } },
    { id: "car", text: ["悬架：ζ = c/(2√(km))，提交（差 0.005 以内）。", "Suspension: ζ = c/(2√(km)); submit (within 0.005)."],
      demo: { scene: "life", set: { zc: +ZC_M111.toFixed(3) }, press: ["sub"], wait: 1 } },
  ],
  think: ["为什么弹簧质量要算三分之一？黏性阻尼和干摩擦的衰减曲线怎样一眼分开？汽车减振器坏了，开起来会怎样？", "Why count a third of the spring mass? How can viscous and dry-friction decay be told apart at a glance? What happens to a car whose dampers have failed?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p, sc = api.scene;
    if (id === "rec" && sc === "bench") { const f = fn_M111(p.m) * nz_M111(p.m, p.damp), z = ZD_M111[p.damp]; rec_M111.push({ m: p.m, damp: p.damp, f, z }); s.last = { m: p.m, damp: p.damp, f, z }; s.msg = api.T(`频率 ${f.toFixed(3)} Hz`, `frequency ${f.toFixed(3)} Hz`); }
    if (id === "sub") {
      if (sc === "bench") { const ms = new Set(rec_M111.filter((r) => r.damp === 0).map((r) => r.m)).size, a = ms >= 4 && Math.abs(p.kin / RIG_M111.k - 1) <= 0.02, oil = rec_M111.some((r) => r.damp === 1), b = oil && p.zin > 0 && Math.abs(p.zin / ZD_M111[1] - 1) <= 0.05;
        if (a) api.done("k"); if (b) api.done("zeta");
        s.msg = api.T(`刚度${ms < 4 ? "（空气阻尼下要测满 4 种质量）" : a ? "对" : "不对"}${p.zin > 0 ? `；阻尼比${!oil ? "（先用油阻尼器记录一次）" : b ? "对" : "不对"}` : ""}`, `stiffness ${ms < 4 ? "(record four masses with air damping)" : a ? "right" : "wrong"}${p.zin > 0 ? `; damping ${!oil ? "(record once with the oil damper)" : b ? "right" : "wrong"}` : ""}`); }
      if (sc === "robot") { if (Math.abs(p.Fin / JT_M111.F - 1) <= 0.03) { api.done("coulomb"); s.msg = api.T(`对了：${JT_M111.F} N·m。`, `Correct: ${JT_M111.F} N·m.`); } else s.msg = api.T("不对：F = k·ΔA/4（ΔA 用弧度）。", "Not quite: F = k·ΔA/4 (ΔA in radians)."); }
      if (sc === "life") { if (Math.abs(p.zc - ZC_M111) <= 0.005) { api.done("car"); s.msg = api.T(`对了：ζ ≈ ${ZC_M111.toFixed(3)}，在常用范围里。`, `Correct: ζ ≈ ${ZC_M111.toFixed(3)}, within the usual range.`); } else s.msg = api.T("不对，再算一遍。", "Not quite; recompute."); }
    }
  },
  results() { const o = {}; rec_M111.slice(-8).forEach((r, i) => { o[`m${i + 1}`] = r.m.toFixed(1); o[`d${i + 1}`] = r.damp ? "油" : "空气"; o[`f${i + 1}`] = r.f.toFixed(3); o[`y${i + 1}`] = (1 / (2 * Math.PI * r.f) ** 2 * 1e3).toFixed(4); }); return o; },
  readouts(api, s) {
    const f = api.fmt, sc = api.scene, rows = [];
    if (sc === "bench" && s.last) { const L = s.last, wn = 2 * Math.PI * L.f / Math.sqrt(1 - L.z * L.z), pk = [0, 1, 2, 3].map((k) => 10 * Math.exp(-L.z * wn * k / L.f)); rows.push([["振动频率（阻尼振动）", "Frequency (damped)"], `${f(L.f, 3)} Hz`], [["相邻峰值", "Successive peaks"], pk.map((q) => f(q, 3)).join(" ") + " mm"]); }
    if (sc === "robot") { const A = [0.2], d = 4 * JT_M111.F / JT_M111.k; for (let k = 1; k < 6; k++) A.push(Math.max(0, A[k - 1] - d)); rows.push([["相邻峰值（rad）", "Successive peaks (rad)"], A.map((q) => f(q, 4)).join(" ")], [["等效扭转刚度", "Torsional stiffness"], "120 N·m/rad"]); }
    if (sc === "life") rows.push([["m / k / c", "m / k / c"], "400 kg / 20 kN/m / 1700 N·s/m"]);
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api, s) {
    const { w, h } = api, css = api.css, sc = api.scene, pts = [];
    if (sc === "bench") { const L = s && s.last; if (L) { const wn = 2 * Math.PI * L.f / Math.sqrt(1 - L.z * L.z); for (let i = 0; i <= 500; i++) { const t = 3 * i / 500; pts.push([t, 10 * Math.exp(-L.z * wn * t) * Math.cos(2 * Math.PI * L.f * t)]); } }
      api.plot(w * 0.06, h * 0.08, w * 0.5, h * 0.76, [{ pts }], { xmin: 0, xmax: 3, ymin: -11, ymax: 11, xlabel: "t / s", ylabel: "x / mm" });
      const R = rec_M111.filter((r) => r.damp === 0).map((r) => [r.m, 1e3 / (2 * Math.PI * r.f) ** 2]);
      const o = api.plot(w * 0.64, h * 0.08, w * 0.32, h * 0.76, [{ pts: [] }], { xmin: 0, xmax: 1.1, ymin: 0, ymax: 0.6, xlabel: "m / kg", ylabel: "1/ω² ×10³" }); R.forEach((q) => api.circle(o.X(q[0]), o.Y(q[1]), 4, css("--red"))); return; }
    if (sc === "robot") { const d = 4 * JT_M111.F / JT_M111.k, wn = Math.sqrt(JT_M111.k / 0.6); let x = 0.2, v = 0; for (let i = 0; i <= 3000; i++) { const dt = 0.001; const fr = Math.abs(v) > 1e-6 ? -Math.sign(v) * JT_M111.F : (Math.abs(JT_M111.k * x) > JT_M111.F ? -Math.sign(x) * JT_M111.F : -JT_M111.k * x); const a = (-JT_M111.k * x + fr) / 0.6; v += a * dt; x += v * dt; if (Math.abs(v) < 1e-4 && Math.abs(JT_M111.k * x) <= JT_M111.F) v = 0; if (i % 6 === 0) pts.push([i * dt, x]); } void d; void wn;
      api.plot(w * 0.08, h * 0.08, w * 0.88, h * 0.76, [{ pts }], { xmin: 0, xmax: 3, ymin: -0.22, ymax: 0.22, xlabel: "t / s", ylabel: "θ / rad" }); return; }
    const wn = Math.sqrt(CAR_M111.k / CAR_M111.m); for (let i = 0; i <= 400; i++) { const t = 4 * i / 400; pts.push([t, 50 * Math.exp(-ZC_M111 * wn * t) * Math.cos(wn * Math.sqrt(1 - ZC_M111 ** 2) * t)]); }
    api.plot(w * 0.08, h * 0.08, w * 0.88, h * 0.76, [{ pts }], { xmin: 0, xmax: 4, ymin: -55, ymax: 55, xlabel: "t / s", ylabel: api.T("车身位移 / mm", "body / mm") });
  },
});
