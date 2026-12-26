// M11-4 第一部分 转子临界转速与动平衡（第 207 轮新写；第二部分“临界转速的计算”取自《机械设计》33.7）。
// 对标转子实验台（杰夫考特转子）：Φ10 钢轴、两支承相距 400 mm、中间圆盘 1.2 kg；k = 48EI/L³，ωc = √(k/m)。不平衡偏心 e 产生的振幅 X = e·r²/√[(1 − r²)² + (2ζr)²]，ζ = 0.03（示例值）；过临界时相位由 0° 经 90° 变到 180°。
// 单面动平衡（影响系数法）：原始振动 V0 = H·U0；加试重 Ut 后 V1 = H·(U0 + Ut)；H = (V1 − V0)/Ut，校正量 Uc = −V0/H。振动用复数（幅值∠相位）表示。
// 机器人关节电机转子（示例）：U0 = 60 g·mm∠210°、H = 0.6 μm/(g·mm)∠−40°，试重 2 g 加在半径 20 mm 的 0° 处，读数 ±1% 噪声。
const ROT_M114 = (() => { const I = Math.PI * 10 ** 4 / 64, k = 48 * 206000 * I / 400 ** 3 * 1000, m = 1.2, wc = Math.sqrt(k / m); return { k, m, wc, nc: wc * 60 / (2 * Math.PI), e: 0.02, z: 0.03 }; })();
const XR_M114 = (n) => { const r = n / ROT_M114.nc; return ROT_M114.e * r * r / Math.sqrt((1 - r * r) ** 2 + (2 * ROT_M114.z * r) ** 2); };
const PR_M114 = (n) => { const r = n / ROT_M114.nc; return Math.atan2(2 * ROT_M114.z * r, 1 - r * r) * 180 / Math.PI; };
const C_M114 = { mul: (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]], div: (a, b) => { const d = b[0] * b[0] + b[1] * b[1]; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; }, pol: (r, deg) => [r * Math.cos(deg * Math.PI / 180), r * Math.sin(deg * Math.PI / 180)], abs: (a) => Math.hypot(a[0], a[1]), ang: (a) => ((Math.atan2(a[1], a[0]) * 180 / Math.PI) + 360) % 360 };
const BAL_M114 = { U0: C_M114.pol(60, 210), H: C_M114.pol(0.6, -40), r: 20, mt: 2 };
function vib_M114(masses, k) { let U = BAL_M114.U0.slice(); masses.forEach(([m, a]) => { const u = C_M114.pol(m * BAL_M114.r, a); U = [U[0] + u[0], U[1] + u[1]]; }); const V = C_M114.mul(BAL_M114.H, U), x = Math.sin(k * 12.9898 + 1.3) * 43758.5453; return C_M114.mul(V, [1 + 0.01 * (2 * (x - Math.floor(x)) - 1), 0]); }
const WH_M114 = { m: 0.03, r: 0.2, v: 100 / 3.6, R: 0.3 }, FW_M114 = WH_M114.m * WH_M114.r * (WH_M114.v / WH_M114.R) ** 2;
const rec_M114 = [], bal_M114 = {};

WQ.lab({
  title: ["M11-4 第一部分 转子临界转速与动平衡", "M11-4 Part 1 Rotor critical speed and balancing"],
  goal: ["转子实验台升速，测振幅和相位，找临界转速并与公式比较；用影响系数法给机器人关节电机转子做单面动平衡；算车轮不平衡在高速时的离心力。",
         "Run a rotor rig up in speed, measure amplitude and phase, find the critical speed and compare with the formula; single-plane balance a robot joint-motor rotor by influence coefficients; compute a wheel's unbalance force at speed."],
  scenes: [
    { id: "bench", name: ["转子台升速", "Rotor rig run-up"], hide: ["mc", "ac", "F"],
      problem: { title: ["实验台：转速一过某个值，轴就“甩”起来", "Test rig: past a certain speed the shaft whirls"],
                 text: ["Φ10 钢轴、支承相距 400 mm、中间 1.2 kg 圆盘，圆盘有一点不平衡。从 0 升速到 5000 r/min，记录圆盘处振幅和相位，找出临界转速，再用 k = 48EI/L³ 算一算对不对得上。", "A Φ10 steel shaft, bearings 400 mm apart, a 1.2 kg disc in the middle with slight unbalance. Run up from 0 to 5000 r/min recording amplitude and phase at the disc, find the critical speed and check it against k = 48EI/L³."] } },
    { id: "robot", robot: true, name: ["关节电机转子动平衡", "Balancing a joint-motor rotor"], hide: ["n", "ncin", "F"],
      problem: { title: ["机器人问题：关节电机高速时嗡嗡响", "Robot problem: the joint motor hums at speed"],
                 text: ["关节电机转子在工作转速下振动偏大。按影响系数法：先测原始振动，再在半径 20 mm 的 0° 处加 2 g 试重测一次，算出校正质量和角度，取下试重、加上校正重，振动应降到原来的 10% 以下。", "The joint-motor rotor vibrates too much at operating speed. By influence coefficients: measure the original vibration, add a 2 g trial mass at 0° on a 20 mm radius and measure again, compute the correction mass and angle, remove the trial and fit the correction; vibration should fall below 10% of the original."] } },
    { id: "life", name: ["车轮动平衡", "Wheel balancing"], hide: ["n", "ncin", "mc", "ac"],
      problem: { title: ["生活中的例子：补胎后要做动平衡", "Everyday example: why a repaired tyre needs balancing"],
                 text: ["车轮上不平衡 30 g、在半径 0.2 m 处；轮胎滚动半径 0.3 m。车速 100 km/h 时这点不平衡产生多大的旋转离心力？", "A wheel has 30 g of unbalance at 0.2 m radius; the rolling radius is 0.3 m. At 100 km/h, how large is the rotating centrifugal force?"] } },
  ],
  params: [
    { id: "n", name: ["转速", "Speed"], min: 0, max: 5000, step: 50, value: 500, unit: "r/min", digits: 0 },
    { id: "ncin", name: ["你测出的临界转速", "Your critical speed"], min: 0, max: 5000, step: 5, value: 0, unit: "r/min", digits: 0 },
    { id: "mc", name: ["校正质量", "Correction mass"], min: 0, max: 10, step: 0.05, value: 0, unit: "g", digits: 2 },
    { id: "ac", name: ["校正角度", "Correction angle"], min: 0, max: 359, step: 1, value: 0, unit: "°", digits: 0 },
    { id: "F", name: ["你算出的离心力", "Your centrifugal force"], min: 0, max: 200, step: 0.1, value: 0, unit: "N", digits: 1 },
  ],
  buttons: [{ id: "rec", name: ["记录这一转速", "Record this speed"], primary: true }, { id: "v0", name: ["测原始振动", "Measure original"] }, { id: "v1", name: ["加试重测量", "Measure with trial mass"] }, { id: "vc", name: ["加校正重测量", "Measure with correction"] }, { id: "sub", name: ["提交", "Submit"] }],
  tasks: [
    { id: "nc", text: ["转子台：至少记录 12 个转速（临界附近密一些），由振幅峰值和 90° 相位找临界转速，提交（差 1% 以内）。", "Rotor rig: record at least twelve speeds (closer near critical), find the critical speed from the amplitude peak and the 90° phase, and submit (within 1%)."],
      demo: { scene: "bench", set: {}, press: [], steps: [500, 1000, 1500, 2000, 2200, 2300, 2350, 2400, 2450, 2500, 2600, 3000, 4000].map((n) => ({ set: { n }, press: ["rec"] })).concat([{ set: { ncin: Math.round(ROT_M114.nc / 5) * 5 }, press: ["sub"] }]), wait: 1 } },
    { id: "bal", robot: true, text: ["电机转子：测原始振动和加试重振动，算校正质量和角度，调好后“加校正重测量”，振动降到原来 10% 以下即完成。", "Motor rotor: measure the original and trial-mass vibrations, compute the correction mass and angle, set them and measure with the correction; done when vibration is below 10% of the original."],
      demo: { scene: "robot", set: {}, press: [], steps: [{ press: ["v0"] }, { press: ["v1"] }, { set: { mc: 3, ac: 30 }, press: ["vc"] }], wait: 1 } },
    { id: "wheel", text: ["车轮：F = m·r·ω²，ω = v/R，提交（差 2% 以内）。", "Wheel: F = m·r·ω² with ω = v/R; submit (within 2%)."],
      demo: { scene: "life", set: { F: +FW_M114.toFixed(1) }, press: ["sub"], wait: 1 } },
  ],
  think: ["过临界转速后振幅为什么反而变小（自动定心）？刚性转子和柔性转子的平衡有什么不同？为什么平衡一般要测“相位”，只看振幅不行吗？", "Why does amplitude shrink above the critical speed (self-centring)? How does balancing differ for rigid and flexible rotors? Why must balancing measure phase, not amplitude alone?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p, sc = api.scene, fmtV = (V) => `${C_M114.abs(V).toFixed(1)} μm∠${C_M114.ang(V).toFixed(0)}°`;
    if (id === "rec" && sc === "bench") { const X = XR_M114(p.n) * 1000, ph = PR_M114(p.n); rec_M114.push({ n: p.n, X, ph }); s.msg = api.T(`${p.n} r/min：${X.toFixed(1)} μm、${ph.toFixed(1)}°`, `${p.n} r/min: ${X.toFixed(1)} μm, ${ph.toFixed(1)}°`); }
    if (sc === "robot") {
      if (id === "v0") { bal_M114.V0 = vib_M114([], 1); s.msg = api.T(`原始振动 ${fmtV(bal_M114.V0)}`, `original ${fmtV(bal_M114.V0)}`); }
      if (id === "v1") { bal_M114.V1 = vib_M114([[BAL_M114.mt, 0]], 2); s.msg = api.T(`加 2 g∠0° 后 ${fmtV(bal_M114.V1)}`, `with 2 g∠0°: ${fmtV(bal_M114.V1)}`); }
      if (id === "vc") { if (!bal_M114.V0 || !bal_M114.V1) { s.msg = api.T("先测原始振动和试重振动。", "Measure the original and trial runs first."); return; }
        const V = vib_M114([[p.mc, p.ac]], 3), ratio = C_M114.abs(V) / C_M114.abs(bal_M114.V0); bal_M114.Vc = V; if (ratio <= 0.1) { api.done("bal"); s.msg = api.T(`平衡后 ${fmtV(V)}，降到原来的 ${(ratio * 100).toFixed(1)}%。`, `after balancing ${fmtV(V)}, ${(ratio * 100).toFixed(1)}% of the original.`); } else s.msg = api.T(`加校正重后 ${fmtV(V)}（原来的 ${(ratio * 100).toFixed(0)}%）`, `with correction ${fmtV(V)} (${(ratio * 100).toFixed(0)}% of the original)`); }
    }
    if (id === "sub") {
      if (sc === "bench") { const n = new Set(rec_M114.map((r) => r.n)).size; if (n >= 12 && Math.abs(p.ncin / ROT_M114.nc - 1) <= 0.01) { api.done("nc"); s.msg = api.T(`对了：约 ${ROT_M114.nc.toFixed(0)} r/min。`, `Correct: about ${ROT_M114.nc.toFixed(0)} r/min.`); } else s.msg = n < 12 ? api.T(`先记满 12 个转速（现在 ${n} 个）。`, `Record twelve speeds first (now ${n}).`) : api.T("不对：看振幅最大、相位 90° 的地方。", "Not quite: where amplitude peaks and phase is 90°."); }
      if (sc === "life") { if (Math.abs(p.F / FW_M114 - 1) <= 0.02) { api.done("wheel"); s.msg = api.T(`对了：约 ${FW_M114.toFixed(1)} N，每转一圈方向转一圈，方向盘就抖。`, `Correct: about ${FW_M114.toFixed(1)} N, rotating once per revolution, so the steering wheel shakes.`); } else s.msg = api.T("不对：ω = v/R。", "Not quite: ω = v/R."); }
    }
  },
  results() { const o = {}; [...rec_M114].sort((a, b) => a.n - b.n).slice(0, 16).forEach((r, i) => { o[`n${i + 1}`] = String(r.n); o[`x${i + 1}`] = r.X.toFixed(1); o[`p${i + 1}`] = r.ph.toFixed(1); });
    ["V0", "V1", "Vc"].forEach((k) => { if (bal_M114[k]) { o[`${k}a`] = C_M114.abs(bal_M114[k]).toFixed(1); o[`${k}p`] = C_M114.ang(bal_M114[k]).toFixed(0); } }); return o; },
  readouts(api, s) {
    const p = api.p, sc = api.scene, f = api.fmt, rows = [];
    if (sc === "bench") rows.push([["圆盘处振幅", "Amplitude at the disc"], `${f(XR_M114(p.n) * 1000, 1)} μm`], [["相位（振动落后于不平衡）", "Phase (lag behind unbalance)"], `${f(PR_M114(p.n), 1)}°`]);
    if (sc === "robot") { ["V0", "V1", "Vc"].forEach((k, i) => { if (bal_M114[k]) rows.push([[["原始", "试重", "校正后"][i], ["original", "trial", "corrected"][i]], `${f(C_M114.abs(bal_M114[k]), 1)} μm∠${f(C_M114.ang(bal_M114[k]), 0)}°`]); }); rows.push([["试重", "Trial mass"], "2 g ∠0°，r = 20 mm"]); }
    if (sc === "life") rows.push([["不平衡 / 半径 / 滚动半径 / 车速", "Unbalance / radius / rolling radius / speed"], "30 g / 0.2 m / 0.3 m / 100 km/h"]);
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api) {
    const { w, h } = api, css = api.css, sc = api.scene;
    if (sc === "bench") { const R = [...rec_M114].sort((a, b) => a.n - b.n);
      const o = api.plot(w * 0.08, h * 0.06, w * 0.86, h * 0.48, [{ pts: [] }], { xmin: 0, xmax: 5000, ymin: 0, ymax: 400, xlabel: "n / (r/min)", ylabel: "X / μm" }); R.forEach((r) => api.circle(o.X(r.n), o.Y(Math.min(400, r.X)), 3.5, css("--red")));
      const o2 = api.plot(w * 0.08, h * 0.62, w * 0.86, h * 0.3, [{ pts: [] }], { xmin: 0, xmax: 5000, ymin: 0, ymax: 180, xlabel: "n / (r/min)", ylabel: "φ / °" }); R.forEach((r) => api.circle(o2.X(r.n), o2.Y(r.ph), 3, css("--accent")));
      api.line(o.X(api.p.n), o.Y(0), o.X(api.p.n), o.Y(400), css("--muted"), 1); return; }
    if (sc === "robot") { const cx = w * 0.5, cy = h * 0.5, k = Math.min(w, h) * 0.4 / 50; api.circle(cx, cy, 50 * k, null, css("--line")); api.circle(cx, cy, 25 * k, null, "rgba(0,0,0,0.06)"); api.line(cx - 52 * k, cy, cx + 52 * k, cy, css("--line"), 1); api.line(cx, cy - 52 * k, cx, cy + 52 * k, css("--line"), 1);
      api.label("0°", cx + 52 * k + 4, cy + 4, css("--muted"), 11); api.label("90°", cx - 8, cy - 52 * k - 6, css("--muted"), 11);
      [["V0", css("--red")], ["V1", "#ef6c00"], ["Vc", "#2e7d32"]].forEach(([key, col]) => { const V = bal_M114[key]; if (V) { api.arrow(cx, cy, cx + V[0] * k, cy - V[1] * k, col, 3); api.label(key, cx + V[0] * k + 6, cy - V[1] * k, col, 12); } });
      api.label(api.T("极坐标图：振动矢量（μm）", "polar plot: vibration vectors (μm)"), w * 0.04, h * 0.06, css("--muted"), 11); return; }
    const cx = w * 0.4, cy = h * 0.5, R = Math.min(w, h) * 0.3, t = performance.now() / 300; api.circle(cx, cy, R, "#424242", css("--ink")); api.circle(cx, cy, R * 0.6, "#bdbdbd", css("--ink"));
    const a = t % (2 * Math.PI); api.circle(cx + R * 0.66 * Math.cos(a), cy + R * 0.66 * Math.sin(a), 6, css("--red")); api.arrow(cx + R * 0.66 * Math.cos(a), cy + R * 0.66 * Math.sin(a), cx + R * 1.1 * Math.cos(a), cy + R * 1.1 * Math.sin(a), css("--red"), 2);
  },
});
