// M3-2 滑动轴承油膜压力与摩擦特性（第 207 轮新写）。对标滑动轴承实验台：轴颈中截面一周 12 个压力表，测摩擦力矩。
// 短轴承理论（Ocvirk）：载荷 W = μUL³ε/(4c²(1 − ε²)²)·√[π²(1 − ε²) + 16ε²]，U = ωR；偏位角 φ = atan[π√(1 − ε²)/(4ε)]；
//   中截面压力 p(θ) = 3μU/(Rc²)·(L²/4)·ε sinθ/(1 + ε cosθ)³（0 < θ < π，其余取 0），θ 从最大间隙处量起，最小油膜 h_min = c(1 − ε) 在 θ = π。
//   摩擦力 F = μU·2πRL/(c√(1 − ε²)) + cεW sinφ/(2R)。h_min 小于临界值 h_c（粗糙峰开始接触，示例值）后进入混合摩擦：f 加 0.12(1 − h_min/h_c)^1.5。
// 几何与油：实验台 D = 60 mm、L = 40 mm、c = 0.06 mm、μ = 0.030 Pa·s、h_c = 6 μm；试验台主轴 D = 80、L = 60、c = 0.08、μ = 0.040、h_c = 8 μm；
//   发动机主轴承 D = 55、L = 22、c = 0.03、h_c = 3 μm（都是示例值）。
const BRG_M32 = { bench: { D: 60, L: 40, c: 0.06, mu: 0.030, hc: 6 }, robot: { D: 80, L: 60, c: 0.08, mu: 0.040, hc: 8, W: 6 }, life: { D: 55, L: 22, c: 0.03, hc: 3, W: 9, n: 750 } };
function solve_M32(g, n, W, mu) {            // W kN，n r/min，mu Pa·s
  const R = g.D / 2000, L = g.L / 1000, c = g.c / 1000, U = n * Math.PI / 30 * R, K = mu * U * L ** 3 / (4 * c * c), Wn = W * 1000;
  const load = (e) => K * e / (1 - e * e) ** 2 * Math.sqrt(Math.PI ** 2 * (1 - e * e) + 16 * e * e);
  let lo = 1e-6, hi = 0.999999; for (let i = 0; i < 80; i++) { const m = (lo + hi) / 2; if (load(m) < Wn) lo = m; else hi = m; }
  const e = lo, phi = Math.atan(Math.PI * Math.sqrt(1 - e * e) / (4 * e)), hmin = c * (1 - e) * 1e6;
  const F = mu * U * 2 * Math.PI * R * L / (c * Math.sqrt(1 - e * e)) + c * e * Wn * Math.sin(phi) / (2 * R);
  const fh = F / Wn, fm = hmin < g.hc ? 0.12 * (1 - hmin / g.hc) ** 1.5 : 0;
  const pr = (th) => (th > 0 && th < Math.PI ? 3 * mu * U / (R * c * c) * (L * L / 4) * e * Math.sin(th) / (1 + e * Math.cos(th)) ** 3 / 1e6 : 0);
  return { e, phi, hmin, f: fh + fm, mixed: hmin < g.hc, pr, pbar: Wn / (L * g.D / 1000) / 1e6, char: mu * n / 60 / (Wn / (L * g.D / 1000)) };
}
const gauge_M32 = (r, k) => { const t = (Math.PI + k * Math.PI / 6 - r.phi) % (2 * Math.PI); return r.pr(t < 0 ? t + 2 * Math.PI : t); };   // 第 k 个表：从载荷作用线顺转向 30°·k
const NCRIT_M32 = (() => { let b = null; for (let n = 5; n <= 1500; n += 1) { const r = solve_M32(BRG_M32.bench, n, 4, 0.030); if (!b || r.f < b.f) b = { n, f: r.f }; } return b.n; })();
const NMIN_M32 = (() => { for (let n = 1; n <= 3000; n += 0.5) if (solve_M32(BRG_M32.robot, n, 6, 0.040).hmin >= 8) return n; return null; })();
const MUMIN_M32 = (() => { for (let m = 0.001; m <= 0.2; m += 0.0001) if (solve_M32(BRG_M32.life, 750, 9, m).hmin >= 3) return m; return null; })();
const prof_M32 = [], rec_M32 = [];

WQ.lab({
  title: ["M3-2 滑动轴承油膜压力与摩擦特性", "M3-2 Oil-film pressure and friction of a journal bearing"],
  goal: ["测动压油膜沿圆周的压力分布，看转速、载荷怎样改变它；测摩擦系数随转速的变化（Stribeck 曲线），找出流体润滑与混合润滑的分界。",
         "Measure the hydrodynamic film pressure round the journal and how speed and load change it; measure friction against speed (the Stribeck curve) and find the boundary between full-film and mixed lubrication."],
  scenes: [
    { id: "bench", name: ["滑动轴承实验台", "Journal bearing test rig"], hide: ["mu"],
      problem: { title: ["实验台：12 个压力表围一圈", "Test rig: twelve gauges round the bearing"],
                 text: ["轴颈 60 mm、轴瓦宽 40 mm、半径间隙 0.06 mm，加载 W 向下。改转速和载荷，读压力表和摩擦力矩。", "A 60 mm journal in a 40 mm wide shell with 0.06 mm radial clearance, loaded downward by W. Change speed and load; read the gauges and the friction torque."] } },
    { id: "robot", robot: true, name: ["减速器试验台加载主轴", "Loading spindle of a gearbox test bench"], hide: ["W", "mu"], params: { n: { value: 300 } },
      problem: { title: ["机器人问题：低速时轴瓦会不会磨", "Robot problem: will the shell wear at low speed?"],
                 text: ["数字工厂减速器试验台的加载主轴用滑动轴承（D 80 mm、L 60 mm、c 0.08 mm、油 0.040 Pa·s），载荷 6 kN。最小油膜不能小于 8 μm（再小粗糙峰就接触），最低允许转速是多少？", "The loading spindle of the digital factory's gearbox test bench runs in journal bearings (D 80 mm, L 60 mm, c 0.08 mm, oil 0.040 Pa·s) under 6 kN. The minimum film must stay above 8 μm; what is the lowest allowed speed?"] } },
    { id: "life", name: ["发动机怠速与机油黏度", "Engine idle and oil viscosity"], hide: ["n", "W"], params: { mu: { value: 0.02 } },
      problem: { title: ["生活中的例子：机油太稀为什么伤发动机", "Everyday example: why oil that is too thin hurts an engine"],
                 text: ["发动机主轴承（D 55 mm、L 22 mm、c 0.03 mm）怠速 750 r/min 时载荷约 9 kN。热机后机油变稀，黏度最低能到多少还保持最小油膜 3 μm？", "An engine main bearing (D 55 mm, L 22 mm, c 0.03 mm) carries about 9 kN at 750 r/min idle. As hot oil thins, what is the lowest viscosity that keeps a 3 μm minimum film?"] } },
  ],
  params: [
    { id: "n", name: ["转速 n", "Speed n"], min: 5, max: 1500, step: 5, value: 500, unit: "r/min", digits: 0 },
    { id: "W", name: ["载荷 W", "Load W"], min: 0.5, max: 8, step: 0.1, value: 3, unit: "kN", digits: 1 },
    { id: "mu", name: ["机油黏度 μ", "Oil viscosity μ"], min: 0.002, max: 0.06, step: 0.0005, value: 0.02, unit: "Pa·s", digits: 4 },
  ],
  buttons: [{ id: "prof", name: ["记录压力分布", "Record pressures"], primary: true }, { id: "prof2", name: ["500 和 150 r/min 各记一次压力", "Record pressures at 500 and 150 r/min"] }, { id: "rec", name: ["记录摩擦系数", "Record friction"] }, { id: "submit", name: ["提交当前值", "Submit current value"] }],
  tasks: [
    { id: "prof", text: ["实验台 W = 3 kN：在 500 r/min 和 150 r/min 各记录一次压力分布。转速降低后，压力峰往哪里移、变高还是变低？", "Rig, W = 3 kN: record the pressures at 500 and at 150 r/min. As speed falls, where does the peak move, and does it rise?"],
      demo: { scene: "bench", set: { W: 3 }, press: ["prof2"], wait: 1 } },
    { id: "stribeck", text: ["实验台 W = 4 kN：转速从 1500 往下调，记录摩擦系数，找出摩擦系数最小的转速（流体与混合润滑的分界），停在那里提交（相差 10% 以内）。", "Rig, W = 4 kN: lower the speed from 1500, recording friction, find the speed of least friction (the full-film / mixed boundary), set it and submit (within 10%)."],
      demo: { scene: "bench", set: { W: 4, n: Math.round(NCRIT_M32 / 5) * 5 }, press: ["rec", "submit"], wait: 1 } },
    { id: "nmin", robot: true, text: ["试验台主轴：找出最小油膜刚好 8 μm 的最低转速，提交（不低于它，且高出不超过 5%）。", "Test spindle: find the lowest speed with an 8 μm minimum film and submit (not below it, at most 5% above)."],
      demo: { scene: "robot", set: { n: Math.ceil(NMIN_M32 / 5) * 5 }, press: ["submit"], wait: 1 } },
    { id: "mumin", text: ["发动机：找出最小油膜刚好 3 μm 的最低黏度，提交（不低于它，且高出不超过 5%）。", "Engine: find the lowest viscosity giving a 3 μm minimum film and submit (not below it, at most 5% above)."],
      demo: { scene: "life", set: { mu: Math.ceil(MUMIN_M32 / 0.0005) * 0.0005 }, press: ["submit"], wait: 1 } },
  ],
  think: ["为什么动压油膜要有“楔形间隙”和足够的转速？偏位角 φ 随转速怎样变？启动、停车时轴瓦为什么磨得最多？", "Why does a hydrodynamic film need a converging wedge and enough speed? How does the attitude angle φ change with speed? Why does most wear happen at start and stop?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p, sc = api.scene, g = BRG_M32[sc], n = sc === "life" ? g.n : p.n, W = sc === "bench" ? p.W : g.W, mu = sc === "life" ? p.mu : g.mu, r = solve_M32(g, n, W, mu);
    if (id === "prof2" && sc === "bench") [500, 150].forEach((nn) => { const rr = solve_M32(g, nn, W, mu); prof_M32.push({ n: nn, W, p: Array.from({ length: 12 }, (_, k) => gauge_M32(rr, k)) }); });
    if ((id === "prof" || id === "prof2") && sc === "bench") {
      if (id === "prof") prof_M32.push({ n, W, p: Array.from({ length: 12 }, (_, k) => gauge_M32(r, k)) });
      const ns = new Set(prof_M32.filter((q) => Math.abs(q.W - 3) < 1e-9).map((q) => q.n));
      if (ns.has(500) && ns.has(150)) api.done("prof");
      s.msg = api.T(`已记录 n = ${n}、W = ${W} kN 的压力分布。`, `Recorded pressures at n = ${n}, W = ${W} kN.`);
    }
    if (id === "rec") { rec_M32.push({ sc, n, W, mu, f: r.f, char: r.char, hmin: r.hmin }); s.msg = api.T(`f = ${r.f.toFixed(4)}`, `f = ${r.f.toFixed(4)}`); }
    if (id === "submit") {
      if (sc === "bench") { if (Math.abs(W - 4) > 1e-9) { s.msg = api.T("请用 W = 4 kN。", "Use W = 4 kN."); return; } if (Math.abs(n / NCRIT_M32 - 1) <= 0.1) { api.done("stribeck"); s.msg = api.T(`对了：约 ${NCRIT_M32} r/min。`, `Correct: about ${NCRIT_M32} r/min.`); } else s.msg = api.T("不对：看 f 最小在哪里。", "Not quite: where is f least?"); }
      if (sc === "robot") { if (n >= NMIN_M32 && n <= NMIN_M32 * 1.05) { api.done("nmin"); s.msg = api.T(`对了：最低约 ${NMIN_M32.toFixed(0)} r/min。`, `Correct: about ${NMIN_M32.toFixed(0)} r/min.`); } else s.msg = n < NMIN_M32 ? api.T("油膜太薄。", "Film too thin.") : api.T("还能再低。", "It can go lower."); }
      if (sc === "life") { if (mu >= MUMIN_M32 - 1e-9 && mu <= MUMIN_M32 * 1.05) { api.done("mumin"); s.msg = api.T(`对了：最低约 ${MUMIN_M32.toFixed(4)} Pa·s。`, `Correct: about ${MUMIN_M32.toFixed(4)} Pa·s.`); } else s.msg = mu < MUMIN_M32 ? api.T("油膜太薄。", "Film too thin.") : api.T("还能再稀。", "It can be thinner."); }
    }
  },
  results(api) {
    const o = {};
    if (api.scene === "bench") prof_M32.slice(-2).forEach((q, j) => { o[`n${j + 1}`] = String(q.n); q.p.forEach((v, k) => { o[`p${j + 1}_${k}`] = v.toFixed(2); }); });
    rec_M32.filter((q) => q.sc === api.scene).slice(-10).forEach((q, i) => { o[`rn${i + 1}`] = String(q.n); o[`rf${i + 1}`] = q.f.toFixed(4); o[`rh${i + 1}`] = q.hmin.toFixed(1); o[`rc${i + 1}`] = q.char.toExponential(2); });
    return o;
  },
  readouts(api, s) {
    const p = api.p, sc = api.scene, g = BRG_M32[sc], n = sc === "life" ? g.n : p.n, W = sc === "bench" ? p.W : g.W, mu = sc === "life" ? p.mu : g.mu, r = solve_M32(g, n, W, mu), f = api.fmt;
    const rows = [[["压力表 0°…330° / MPa", "Gauges 0°…330° / MPa"], Array.from({ length: 12 }, (_, k) => gauge_M32(r, k).toFixed(2)).join(" ")],
      [["平均压强 p", "Mean pressure p"], `${f(r.pbar, 2)} MPa`], [["摩擦系数 f", "Friction f"], f(r.f, 4)], [["最小油膜 h_min", "Min film h_min"], `${f(r.hmin, 1)} μm`],
      [["润滑状态", "Regime"], r.mixed ? api.T("混合润滑", "mixed") : api.T("流体润滑", "full film")]];
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api) {
    const { w, h } = api, css = api.css, p = api.p, sc = api.scene, g = BRG_M32[sc], n = sc === "life" ? g.n : p.n, W = sc === "bench" ? p.W : g.W, mu = sc === "life" ? p.mu : g.mu, r = solve_M32(g, n, W, mu);
    const cx = w * 0.28, cy = h * 0.5, Rb = Math.min(w, h) * 0.22, off = r.e * Rb * 0.12;
    const ang = Math.PI / 2 + r.phi;                      // 轴颈中心偏向：从载荷线（向下）逆转向转过 φ
    api.circle(cx, cy, Rb, null, css("--ink"));
    api.circle(cx + off * Math.cos(Math.PI / 2 - r.phi), cy + off * Math.sin(Math.PI / 2 - r.phi), Rb * 0.88, "#cfd8dc", css("--ink"));
    const pmax = Math.max(1, ...Array.from({ length: 12 }, (_, k) => gauge_M32(r, k)));
    for (let k = 0; k < 12; k++) { const a = Math.PI / 2 - k * Math.PI / 6, v = gauge_M32(r, k), L = v / pmax * Rb * 0.9;
      api.line(cx + Rb * Math.cos(a), cy + Rb * Math.sin(a), cx + (Rb + L) * Math.cos(a), cy + (Rb + L) * Math.sin(a), css("--red"), 3);
      api.label(`${k * 30}°`, cx + Rb * 0.7 * Math.cos(a), cy + Rb * 0.7 * Math.sin(a) + 4, css("--ink"), 10, "center"); }
    api.arrow(cx, cy - Rb * 0.3, cx, cy + Rb * 0.3, css("--ink"), 2); api.label("W", cx + 6, cy, css("--ink"), 12);
    api.label(api.T("红线：油膜压力（转向逆时针）", "red: film pressure (rotation anticlockwise)"), w * 0.03, h * 0.07, css("--muted"), 11);
    const pts = rec_M32.filter((q) => q.sc === sc).map((q) => [Math.log10(q.char), q.f]);
    const o = api.plot(w * 0.6, h * 0.1, w * 0.36, h * 0.7, [{ pts: [] }], { xmin: -9, xmax: -6, ymin: 0, ymax: 0.06, xlabel: "lg(μn/p)", ylabel: "f" });
    pts.forEach((q) => api.circle(o.X(Math.max(-9, Math.min(-6, q[0]))), o.Y(Math.min(0.06, q[1])), 3.5, css("--accent")));
  },
});
