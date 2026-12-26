// R4-4 力位混合控制（综合性，第 207 轮新写；《机器人学》控制篇的实验还没写，本项全部新写）。
// 抛光：沿表面切向按位置控制走（速度 v），法向按力控制压住 15 N。机器人只有位置环（法向用一阶滞后 τ = 20 ms 表示），力控做成速度型：
//   ż_cmd = −K_f (F_d − F)（相当于对力误差积分，平面上稳态误差为零），抛光盘与工件接触刚度 k_e = 20 kN/m（示例值），积分步长 0.2 ms。
//   回路增益 K_f k_e 越大越快，但受位置环滞后限制，太大就超调、振荡。
// 波纹表面：起伏 ±0.3 mm、波长 20 mm（示例值）；纯位置控制压力会在 15 ± 6 N 间跳；力控能把它压到 ±2 N 以内，但走得越快、扰动频率越高，压不住。
// 机器人：斜面去毛刺，控制器里“力控方向”要与表面法向一致；偏了 Δ，切向运动就有 v sin Δ 顶进 / 离开表面，力的稳态误差 ≈ v sin Δ / K_f。
//   斜面在 200 mm 内升高 115.5 mm（30.0°）。
// 生活：竖直白板上按住板擦（0.1 kg，与白板静摩擦系数 0.3，示例值）不让它往下滑，至少要压多大的力：N = m𝔤/μ。
const ENV_R44 = { ke: 20000, tau: 0.02 }, FD_R44 = 15, WAVE_R44 = { A: 0.0003, lam: 0.02 }, BAND_R44 = 2;
function hybrid_R44(o) {                     // o: {kf, v, wavy, dphi(°)} → {hist: [t, F], os, ts, swing, ess}
  const dt = 0.0002, T = o.T || 1.2, hist = []; let zc = 0.001, zt = 0.001, x = 0, mx = 0, Fmin = Infinity, Fmax = -Infinity, ts = 0;
  const sd = Math.sin((o.dphi || 0) * Math.PI / 180);
  for (let i = 0; i <= T / dt; i++) {
    const t = i * dt, zs = o.wavy ? WAVE_R44.A * Math.sin(2 * Math.PI * x / WAVE_R44.lam) : 0, pen = zs - zt, F = pen > 0 ? ENV_R44.ke * pen : 0;
    const vz = -o.kf * (FD_R44 - F) - o.v * sd;            // 力控方向：速度型（相当于对力积分）；方向角错了，切向运动有一部分顶进 / 离开表面
    zc += vz * dt; zt += (zc - zt) / ENV_R44.tau * dt; x += (t > 0.4 ? o.v : 0) * dt;
    if (F > mx) mx = F; if (t > 0.6) { Fmin = Math.min(Fmin, F); Fmax = Math.max(Fmax, F); }
    if (Math.abs(F - FD_R44) > 0.05 * FD_R44 && t < 0.4) ts = t;
    if (i % 25 === 0) hist.push([t, F]);
  }
  const tail = hist.filter((h) => h[0] > T - 0.2), Fm = tail.reduce((s, h) => s + h[1], 0) / tail.length;
  return { hist, os: Math.max(0, (mx - FD_R44) / FD_R44 * 100), ts, swing: Math.max(FD_R44 - Fmin, Fmax - FD_R44), ess: Fm - FD_R44 };
}
const OSLIM_R44 = 10, TSLIM_R44 = 0.3, SLOPE_R44 = Math.atan2(115.5, 200) * 180 / Math.PI, ERASER_R44 = { m: 0.1, mu: 0.3 };
const okStep_R44 = (r) => r.os <= OSLIM_R44 && r.ts <= TSLIM_R44;
const KFMAX_R44 = (() => { let lo = 0.0005, hi = 0.004; for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (hybrid_R44({ kf: m, v: 0 }).os > OSLIM_R44) hi = m; else lo = m; } return lo; })();
const VMAX_R44 = (() => { let lo = 0.001, hi = 0.1; for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (hybrid_R44({ kf: KFMAX_R44, v: m, wavy: true }).swing > BAND_R44) hi = m; else lo = m; } return lo; })();
const NMIN_R44 = ERASER_R44.m * 9.81 / ERASER_R44.mu, GOODKF_R44 = Math.floor(KFMAX_R44 * 1e5) / 1e5;

WQ.lab({
  title: ["R4-4 力位混合控制", "R4-4 Hybrid force/position control"],
  goal: ["抛光时切向管位置、法向管力：先调力控增益让压紧力快而不冲，再看波纹表面上能走多快还压得稳；斜面上把“力控方向”对准表面法向；最后算按住白板擦要多大的力。",
         "In polishing, position is controlled along the surface and force along its normal: first tune the force gain so the pressing force rises fast without overshoot, then find how fast the tool can travel over a wavy surface while holding the force; on a slope, align the force-controlled direction with the surface normal; finally work out how hard to press a whiteboard eraser."],
  scenes: [
    { id: "bench", name: ["法向力控实验台", "Normal-force rig"], hide: ["phi", "nin"],
      problem: { title: ["实验台：压力要稳在 15 N，表面还不平", "Test rig: hold 15 N on a surface that is not flat"],
                 text: ["抛光盘离工件 1 mm 起步，接触刚度 20 kN/m，位置环滞后 20 ms。法向 ż = −K_f(F_d − F)。先在平面上调 K_f：超调 ≤ 10%、0.3 s 内进入 ±5%。再换波纹表面（±0.3 mm，波长 20 mm），找压力保持在 15 ± 2 N 的最快切向速度。", "The pad starts 1 mm above the part; contact stiffness 20 kN/m; position-loop lag 20 ms; along the normal ż = −K_f(F_d − F). First tune K_f on a flat surface: overshoot ≤ 10% and within ±5% by 0.3 s. Then on the wavy surface (±0.3 mm, 20 mm wavelength) find the fastest travel that keeps 15 ± 2 N."] } },
    { id: "robot", robot: true, name: ["斜面去毛刺", "Deburring a slope"], hide: ["wavy", "nin"],
      problem: { title: ["机器人问题：在斜面上走，压力越走越偏", "Robot problem: on a slope, the force drifts as the tool moves"],
                 text: ["工件斜面在 200 mm 内升高 115.5 mm。控制器要知道哪个方向管力（法向）、哪个方向管位置（切向）。力控方向角 φ（从竖直量起）设得和斜面不一致，切向运动就会顶进或离开表面。用 50 mm/s 走，要稳态压力误差 ≤ 0.5 N。", "The part's slope rises 115.5 mm over 200 mm. The controller must know which direction is force-controlled (normal) and which position-controlled (tangent). If the force direction φ (from vertical) does not match the slope, the tangential motion pushes into or away from the surface. At 50 mm/s the steady force error must be ≤ 0.5 N."] } },
    { id: "life", name: ["按住白板擦", "Holding an eraser"], hide: ["kf", "v", "wavy", "phi"],
      problem: { title: ["生活中的例子：擦竖直白板，法向管力、切向管位置", "Everyday example: erasing a vertical whiteboard: force along the normal, position along the board"],
                 text: ["板擦 0.1 kg，与白板的静摩擦系数 0.3（示例值）。手只往板上压、不往上托，至少要压多大的力板擦才不往下滑？", "The eraser is 0.1 kg; static friction with the board 0.3 (sample value). Pressing only into the board without lifting, how hard must you press so it does not slide down?"] } },
  ],
  params: [
    { id: "kf", name: ["力控增益 K_f", "Force gain K_f"], min: 0.0001, max: 0.004, step: 0.00001, value: 0.0003, unit: "m/(N·s)", digits: 5 },
    { id: "v", name: ["切向速度 v", "Travel speed v"], min: 0, max: 0.08, step: 0.001, value: 0, unit: "m/s", digits: 3 },
    { id: "wavy", name: ["表面：0 平面 / 1 波纹", "Surface: 0 flat / 1 wavy"], min: 0, max: 1, step: 1, value: 0, unit: "", digits: 0 },
    { id: "phi", name: ["力控方向角 φ", "Force direction φ"], min: 0, max: 60, step: 0.1, value: 0, unit: "°", digits: 1 },
    { id: "nin", name: ["你算出的最小压力", "Your least pressing force"], min: 0, max: 10, step: 0.01, value: 0, unit: "N", digits: 2 },
  ],
  buttons: [{ id: "run", name: ["压上去走一遍", "Press and travel"], primary: true }, { id: "vsub", name: ["这个速度最快", "This speed is the fastest"] }, { id: "nsub", name: ["提交压力", "Submit force"] }],
  tasks: [
    { id: "step", text: ["实验台（平面、v = 0）：调 K_f，超调 ≤ 10%、0.3 s 内进入 15 N ± 5%。", "Rig (flat, v = 0): tune K_f for overshoot ≤ 10% and within 15 N ± 5% by 0.3 s."],
      demo: { scene: "bench", set: { kf: GOODKF_R44, v: 0, wavy: 0 }, press: ["run"], wait: 1 } },
    { id: "wave", text: ["实验台（波纹）：K_f 满足上一步，找压力保持 15 ± 2 N 的最快速度，按“这个速度最快”（不慢于最快值的 90%；要先跑过）。", "Rig (wavy): with a K_f that passes step 1, find the fastest travel holding 15 ± 2 N and press This speed is the fastest (at least 90% of the true fastest; it must have been run)."],
      demo: { scene: "bench", set: { kf: GOODKF_R44, v: Math.floor(VMAX_R44 * 1000) / 1000, wavy: 1 }, press: ["run", "vsub"], wait: 1 } },
    { id: "slope", robot: true, text: ["斜面：设好力控方向角 φ，以 50 mm/s 走一遍，稳态压力误差 ≤ 0.5 N。", "Slope: set the force direction φ, travel at 50 mm/s, and keep the steady force error ≤ 0.5 N."],
      demo: { scene: "robot", set: { kf: GOODKF_R44, v: 0.05, phi: +SLOPE_R44.toFixed(1) }, press: ["run"], wait: 1 } },
    { id: "life", text: ["白板擦：算最小压力，提交（差 3% 以内）。", "Eraser: compute the least pressing force and submit (within 3%)."], demo: { scene: "life", set: { nin: +NMIN_R44.toFixed(2) }, press: ["nsub"], wait: 1 } },
  ],
  think: ["为什么速度型力控（对力误差积分）在平面上没有稳态误差，在斜面方向角偏了时却有？力控增益能不能无限加大（位置环滞后、接触刚度越硬越难）？纯位置控制抛光波纹表面会怎样？",
          "Why does velocity-type force control (integrating the force error) leave no steady error on a flat surface but one when the direction is off on a slope? Can the force gain be raised without limit (position-loop lag; stiffer contact is harder)? What would pure position control do on the wavy surface?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p, sc = api.scene, f = api.fmt;
    if (id === "run" && sc === "bench") {
      const r = hybrid_R44({ kf: p.kf, v: p.v, wavy: !!p.wavy }); s.run = r; s.key = `${p.kf}|${p.v}|${p.wavy}`; s.flat = hybrid_R44({ kf: p.kf, v: 0 });
      if (!p.wavy && p.v === 0 && okStep_R44(r)) api.done("step");
      s.msg = p.wavy ? api.T(`波纹表面 v = ${f(p.v * 1000, 0)} mm/s：压力最大偏离 ${f(r.swing, 2)} N（纯位置控制约 6 N）。`, `Wavy surface at ${f(p.v * 1000, 0)} mm/s: largest force deviation ${f(r.swing, 2)} N (about 6 N under pure position control).`)
        : api.T(`超调 ${f(r.os, 1)}%，进入 ±5% 用 ${f(r.ts, 3)} s，稳态误差 ${f(r.ess, 2)} N。`, `Overshoot ${f(r.os, 1)}%, within ±5% at ${f(r.ts, 3)} s, steady error ${f(r.ess, 2)} N.`) + (okStep_R44(r) ? api.T(" 合格。", " Pass.") : "");
    }
    if (id === "vsub" && sc === "bench") {
      if (!s.run || s.key !== `${p.kf}|${p.v}|${p.wavy}` || !p.wavy) { s.msg = api.T("先在波纹表面按这个速度跑一遍。", "Run the wavy surface at this speed first."); return; }
      if (!okStep_R44(s.flat)) { s.msg = api.T("这个 K_f 在平面上就不合格（超调或太慢），先满足第一步。", "This K_f fails step 1 on the flat surface; meet that first."); return; }
      if (s.run.swing <= BAND_R44 && p.v >= 0.9 * VMAX_R44) { api.done("wave"); s.msg = api.T(`对了：K_f 取上限 ${f(KFMAX_R44, 5)} 时最快约 ${f(VMAX_R44 * 1000, 0)} mm/s。`, `Correct: with K_f at its limit ${f(KFMAX_R44, 5)}, about ${f(VMAX_R44 * 1000, 0)} mm/s at most.`); }
      else s.msg = s.run.swing > BAND_R44 ? api.T("压力超出 ±2 N。", "The force leaves ±2 N.") : api.T("压得住，但还能更快（K_f 也可以再大一点）。", "It holds, but faster is possible (K_f can be a bit larger too).");
    }
    if (id === "run" && sc === "robot") {
      const d = p.phi - SLOPE_R44, r = hybrid_R44({ kf: p.kf, v: 0.05, dphi: d }); s.run = r;
      if (Math.abs(r.ess) <= 0.5 && okStep_R44(hybrid_R44({ kf: p.kf, v: 0 })) && p.v === 0.05) { api.done("slope"); s.msg = api.T(`合格：稳态误差 ${f(r.ess, 2)} N（方向偏 ${f(d, 2)}°）。`, `Pass: steady error ${f(r.ess, 2)} N (direction off by ${f(d, 2)}°).`); }
      else s.msg = api.T(`稳态误差 ${f(r.ess, 2)} N。`, `Steady error ${f(r.ess, 2)} N.`) + (p.v !== 0.05 ? api.T(" 速度要设 50 mm/s。", " Set the speed to 50 mm/s.") : api.T(" 力控方向要垂直于斜面；K_f 要满足实验台第一步。", " The force direction must be normal to the slope, and K_f must pass rig step 1."));
    }
    if (id === "nsub" && sc === "life") { if (Math.abs(p.nin - NMIN_R44) <= 0.03 * NMIN_R44) { api.done("life"); s.msg = api.T(`对了：μN ≥ m𝔤 ⇒ N ≥ ${f(NMIN_R44, 2)} N。擦的时候切向移动靠手的位置，法向压力只要够。`, `Correct: μN ≥ m𝔤 ⇒ N ≥ ${f(NMIN_R44, 2)} N. Sideways motion is position; the normal push just has to be enough.`); }
      else s.msg = api.T("不对：静摩擦力最多 μN，要托住重力 m𝔤。", "Not right: static friction is at most μN and must hold the weight m𝔤."); }
  },
  results(api, s) { const p = api.p, o = { kf: p.kf.toFixed(5), v: (p.v * 1000).toFixed(0), kfmax: KFMAX_R44.toFixed(5), vmax: (VMAX_R44 * 1000).toFixed(0), slope: SLOPE_R44.toFixed(2), phi: p.phi.toFixed(1), n: NMIN_R44.toFixed(2) };
    if (s.run) { o.os = s.run.os.toFixed(1); o.ts = s.run.ts.toFixed(3); o.sw = s.run.swing.toFixed(2); o.ess = s.run.ess.toFixed(2); } return o; },
  readouts(api, s) {
    const rows = [];
    if (api.scene === "bench") rows.push([["要求", "Requirement"], api.T("平面：超调 ≤ 10%、0.3 s 进 ±5%；波纹：15 ± 2 N", "flat: overshoot ≤ 10%, ±5% by 0.3 s; wavy: 15 ± 2 N")]);
    if (api.scene === "robot") rows.push([["斜面", "Slope"], api.T("200 mm 内升高 115.5 mm；速度 50 mm/s", "rises 115.5 mm over 200 mm; 50 mm/s")]);
    if (s.msg) rows.push([["结果", "Result"], s.msg]);
    return rows;
  },
  draw(api, s) {
    const { w, h } = api, css = api.css, mu = css("--muted"), sc = api.scene, ink = css("--ink");
    if (sc === "life") { const x = w * 0.45; api.rect(x, h * 0.08, 16, h * 0.8, "#eceff1", ink); api.rect(x - 34, h * 0.42, 34, 60, "#5d4037", ink, 4);
      api.arrow(x - 110, h * 0.42 + 30, x - 38, h * 0.42 + 30, css("--red"), 2.5); api.label(api.T("压力 N", "push N"), x - 110, h * 0.42 + 20, css("--red"), 12);
      api.arrow(x - 17, h * 0.42 + 60, x - 17, h * 0.42 + 110, mu, 2); api.label("m𝔤", x - 12, h * 0.42 + 108, mu, 12); api.arrow(x - 4, h * 0.42 + 30, x - 4, h * 0.42 - 20, "#2e7d32", 2); api.label("μN", x + 22, h * 0.42 - 10, "#2e7d32", 12); return; }
    const r = s.run, tm = r ? r.hist[r.hist.length - 1][0] : 1.2;
    const o = api.plot(w * 0.08, h * 0.08, w * 0.86, h * 0.56, r ? [{ pts: r.hist.map((v) => [v[0], v[1]]), color: "#e53935" }] : [], { xmin: 0, xmax: tm, ymin: 0, ymax: 30, xlabel: "t / s", ylabel: api.T("法向压力 / N", "normal force / N") });
    api.line(o.X(0), o.Y(FD_R44), o.X(tm), o.Y(FD_R44), mu, 1); [FD_R44 - BAND_R44, FD_R44 + BAND_R44].forEach((v) => api.line(o.X(0), o.Y(v), o.X(tm), o.Y(v), "#fb8c00", 1, [5, 4]));
    api.line(o.X(0.4), o.Y(0), o.X(0.4), o.Y(30), css("--line"), 1, [3, 3]); api.label(api.T("0.4 s 起开始走", "travel starts at 0.4 s"), o.X(0.42), o.Y(28), mu, 11);
    if (!r) api.label(api.T("按“压上去走一遍”", "press Press and travel"), o.X(0.3), o.Y(22), mu, 13);
    const gy = h * 0.86, gx = w * 0.1, gw = w * 0.8, ang = sc === "robot" ? SLOPE_R44 * Math.PI / 180 : 0, ctx = api.ctx;
    ctx.save(); ctx.translate(gx + gw / 2, gy); ctx.rotate(-ang * 0.25); ctx.beginPath(); for (let i = 0; i <= 120; i++) { const xx = -gw / 2 + gw * i / 120, yy = sc === "bench" && api.p.wavy ? -4 * Math.sin(i / 120 * 16 * Math.PI) : 0; i ? ctx.lineTo(xx, yy) : ctx.moveTo(xx, yy); } ctx.strokeStyle = ink; ctx.lineWidth = 2; ctx.stroke();
    api.rect(-20, -26, 40, 18, "#ffcc80", ink, 4); api.arrow(0, -60, 0, -28, css("--red"), 2); api.arrow(30, -17, 80, -17, "#1e88e5", 2); ctx.restore();
    api.label(api.T(sc === "robot" ? "斜面（示意，未按比例）：力沿法向，位置沿切向" : "红：法向力控　蓝：切向位置控", sc === "robot" ? "slope (sketch, not to scale): force along normal, position along tangent" : "red: force along normal   blue: position along tangent"), gx, gy + 18, mu, 11);
  },
});
