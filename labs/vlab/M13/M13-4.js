// M13-4 散热器自然对流（综合性，第 207 轮新写）。竖放平板肋片散热器：底板 100 × 100 mm（竖向长 L = 100 mm），肋厚 2 mm、高 H、片数 N，间距 s = (W − Nt)/(N − 1)。
// 对流：竖直平行板通道（Bar-Cohen 与 Rohsenow）Nu_s = hs/k = [576/El² + 2.873/El^0.5]^(−1/2)，El = Ra_s·s/L，Ra_s = gβΔT s³/(να)；空气物性按膜温取。
// 肋效率 η = tanh(mHc)/(mHc)，m = √(2h/(k_Al t))，Hc = H + t/2，k_Al = 200 W/(m·K)。辐射：阳极氧化 ε = 0.85，按外包络面积 W·L + 2H·L 算。
// 热阻 R = ΔT/Q = 1/(h·A_eff + h_r·A_r)，h 随 ΔT 变，迭代求。实验台加热 10 W，环境 25 °C；铝散热器热容按质量 × 900 J/(kg·K)，网页里时间加速。
// 机器人：关节伺服驱动器损耗 15 W，柜内 40 °C，散热器底板不得超过 85 °C，12 片肋，求肋高最小值（5 mm 一档）。
// 生活：手机背板 150 × 70 mm，两面散热，综合换热系数（对流 + 辐射）按 6 W/(m²·K)，玩游戏 3 W，表面比环境高多少。
const SIG_M134 = 5.67e-8, HSB_M134 = { W: 0.1, L: 0.1, t: 0.002, tb: 0.006, kal: 200, eps: 0.85 };
const air_M134 = (Tf) => ({ nu: 1.589e-5 * (Tf / 300) ** 1.75, k: 0.0263 * (Tf / 300) ** 0.81, Pr: 0.707, beta: 1 / Tf });
function hs_M134(N, H, Q, Ta) {
  const { W, L, t, kal, eps } = HSB_M134, s = (W - N * t) / (N - 1); let dT = 30, o = null;
  for (let it = 0; it < 80; it++) {
    const Tb = Ta + dT, a = air_M134((Tb + Ta) / 2 + 273.15), al = a.nu / a.Pr, Ras = 9.81 * a.beta * dT * s ** 3 / (a.nu * al), El = Ras * s / L;
    const Nu = (576 / El ** 2 + 2.873 / El ** 0.5) ** -0.5, h = Nu * a.k / s, Hc = H + t / 2, m = Math.sqrt(2 * h / (kal * t)), eta = Math.tanh(m * Hc) / (m * Hc);
    const Ac = N * 2 * Hc * L * eta + (N - 1) * s * L, Tbk = Tb + 273.15, Tak = Ta + 273.15, hr = eps * SIG_M134 * (Tbk ** 4 - Tak ** 4) / (Tbk - Tak), Ar = W * L + 2 * H * L;
    const Gc = h * Ac, Gr = hr * Ar, nd = Q / (Gc + Gr); o = { s, h, eta, hr, Gc, Gr, dT: nd, R: nd / Q, conv: Gc / (Gc + Gr) };
    if (Math.abs(nd - dT) < 1e-7) break; dT = 0.5 * dT + 0.5 * nd;
  }
  return o;
}
const mass_M134 = (N, H) => 2700 * (HSB_M134.W * HSB_M134.L * HSB_M134.tb + N * HSB_M134.t * H * HSB_M134.L);
const NOPT_M134 = (() => { let b = 0, br = 1e9; for (let N = 5; N <= 30; N++) { const r = hs_M134(N, 0.03, 10, 25).R; if (r < br) { br = r; b = N; } } return { N: b, R: br }; })();
const HMIN_M134 = (() => { for (let H = 10; H <= 50; H += 5) if (hs_M134(12, H / 1000, 15, 40).dT <= 45) return H; return 50; })();
const PH_M134 = 3 / (6 * 2 * 0.15 * 0.07);

WQ.lab({
  title: ["M13-4 散热器自然对流", "M13-4 Heat sink in natural convection"],
  goal: ["给铝散热器通电加热，看底板温度怎样升到稳态、测出热阻，和自然对流关联式加辐射的计算对照；改片数找最优间距；给机器人关节驱动器定肋高；估算手机背板的温升。",
         "Heat an aluminium heat sink, watch the base temperature rise to steady state and measure its thermal resistance, checked against a natural-convection correlation plus radiation; change the fin count to find the best spacing; size the fins for a robot joint drive; estimate the temperature rise of a phone's back."],
  scenes: [
    { id: "bench", name: ["散热器实验台", "Heat-sink rig"], hide: ["H", "dtp"],
      problem: { title: ["实验台：片数越多越好吗", "Test rig: are more fins always better?"],
                 text: ["竖放的铝肋片散热器，底板 100 × 100 mm，肋高 30 mm，底板贴 10 W 加热片，环境 25 °C。按“通电加热”看温度升到稳态，读热阻；再改片数，看计算热阻怎样变。", "A vertical aluminium finned heat sink, base 100 × 100 mm, fins 30 mm high, a 10 W heater on the base, ambient 25 °C. Press Heat and watch it reach steady state, then read the resistance; change the fin count and watch the computed resistance."] } },
    { id: "robot", robot: true, name: ["关节驱动器散热", "Joint-drive cooling"], hide: ["N", "dtp"],
      problem: { title: ["机器人问题：驱动器夏天过热报警", "Robot problem: the drive trips on overtemperature in summer"],
                 text: ["关节伺服驱动器损耗 15 W，电控柜里 40 °C，散热器底板不能超过 85 °C。散热器 12 片肋、底板 100 × 100 mm，肋至少多高（5 mm 一档）？", "The joint servo drive dissipates 15 W, the cabinet is at 40 °C and the heat-sink base must stay below 85 °C. With 12 fins on a 100 × 100 mm base, how tall must the fins be at least (5 mm steps)?"] } },
    { id: "life", name: ["手机发烫", "Hot phone"], hide: ["N", "H"],
      problem: { title: ["生活中的例子：打游戏手机发烫", "Everyday example: the phone gets hot in games"],
                 text: ["手机 150 × 70 mm，正反两面散热，对流加辐射的综合换热系数约 6 W/(m²·K)，玩游戏时功耗 3 W。表面比环境高多少度？", "A 150 × 70 mm phone loses heat from both faces with a combined coefficient of about 6 W/(m²·K); in games it uses 3 W. How far above ambient is its surface?"] } },
  ],
  params: [
    { id: "N", name: ["肋片数", "Number of fins"], min: 5, max: 30, step: 1, value: 12, unit: "", digits: 0 },
    { id: "H", name: ["肋高", "Fin height"], min: 10, max: 50, step: 5, value: 30, unit: "mm", digits: 0 },
    { id: "dtp", name: ["你算出的温升", "Your temperature rise"], min: 0, max: 60, step: 0.1, value: 0, unit: "K", digits: 1 },
  ],
  buttons: [{ id: "start", name: ["通电加热", "Heat"], primary: true }, { id: "reset", name: ["断电重置", "Off / reset"] }, { id: "nsub", name: ["提交片数", "Submit fin count"] }, { id: "sub", name: ["提交", "Submit"] }],
  tasks: [
    { id: "R", text: ["实验台：12 片肋，通电加热到稳态，读底板温升，算热阻 R = ΔT/Q，和关联式计算对照（到稳态即完成）。辐射占了多少？", "Rig: 12 fins, heat to steady state, read the base rise, compute R = ΔT/Q and compare with the correlation (done at steady state). How much is radiation?"],
      demo: { scene: "bench", set: { N: 12 }, press: ["start"], wait: 12 } },
    { id: "opt", text: ["实验台：改片数，找热阻最小的片数，提交。片多了为什么反而变差？", "Rig: change the fin count, find the lowest resistance and submit. Why do more fins eventually make it worse?"],
      demo: { scene: "bench", set: { N: NOPT_M134.N }, press: ["nsub"], wait: 1 } },
    { id: "drv", robot: true, text: ["关节驱动器：找出底板不超过 85 °C 的最小肋高，提交。", "Joint drive: find the least fin height keeping the base at or below 85 °C and submit."],
      demo: { scene: "robot", set: { H: HMIN_M134 }, press: ["sub"], wait: 1 } },
    { id: "phone", text: ["手机：算表面温升，提交（差 3% 以内）。", "Phone: compute the surface rise and submit (within 3%)."],
      demo: { scene: "life", set: { dtp: +PH_M134.toFixed(1) }, press: ["sub"], wait: 1 } },
  ],
  think: ["自然对流里最优间距由什么决定（边界层厚度）？散热器横放会怎样？为什么散热器常做黑色阳极氧化？", "What sets the best spacing in natural convection (boundary-layer thickness)? What happens if the heat sink is laid flat? Why are heat sinks often black-anodised?"],

  reset(api, s) { s.msg = s.msg || ""; s.T = 25; s.tsim = 0; s.hist = []; s.steady = false; },
  start(api, s) { s.T = 25; s.tsim = 0; s.hist = [[0, 25]]; s.steady = false; s.N = api.p.N; s.r = null; },
  update(dt, api, s) {
    if (s.steady) return; const N = s.N || api.p.N, C = mass_M134(N, 0.03) * 900, Q = 10; if (!s.r) s.r = hs_M134(N, 0.03, Q, 25);
    for (let k = 0; k < 10; k++) { s.T += (Q - (s.T - 25) / s.r.R) / C * 2; s.tsim += 2; }
    s.hist.push([s.tsim, s.T]);
    const r = s.r; if (Math.abs(s.T - 25 - r.dT) < 0.02) { s.steady = true; api.stop();
      if (N === 12) { api.done("R"); } s.msg = api.T(`稳态：底板 ${s.T.toFixed(1)} °C，R = ${((s.T - 25) / 10).toFixed(3)} K/W；对流占 ${(r.conv * 100).toFixed(0)}%、辐射占 ${(100 - r.conv * 100).toFixed(0)}%，用了约 ${(s.tsim / 60).toFixed(0)} 分钟（时间已加速）。`, `Steady: base ${s.T.toFixed(1)} °C, R = ${((s.T - 25) / 10).toFixed(3)} K/W; convection ${(r.conv * 100).toFixed(0)}%, radiation ${(100 - r.conv * 100).toFixed(0)}%, about ${(s.tsim / 60).toFixed(0)} min (time accelerated).`); }
  },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p, sc = api.scene;
    if (id === "nsub" && sc === "bench") { const r = hs_M134(p.N, 0.03, 10, 25).R; if (r <= NOPT_M134.R * 1.005) { api.done("opt"); s.msg = api.T(`对了：${p.N} 片，间距 ${(hs_M134(p.N, 0.03, 10, 25).s * 1000).toFixed(1)} mm，R = ${r.toFixed(3)} K/W。`, `Correct: ${p.N} fins, spacing ${(hs_M134(p.N, 0.03, 10, 25).s * 1000).toFixed(1)} mm, R = ${r.toFixed(3)} K/W.`); } else s.msg = api.T("还不是最小，再试试。", "Not the lowest yet: keep trying."); }
    if (id === "sub" && sc === "robot") { const r = hs_M134(12, p.H / 1000, 15, 40); if (p.H === HMIN_M134) { api.done("drv"); s.msg = api.T(`对了：${p.H} mm，底板 ${(40 + r.dT).toFixed(1)} °C。`, `Correct: ${p.H} mm, base ${(40 + r.dT).toFixed(1)} °C.`); } else s.msg = 40 + r.dT > 85 ? api.T(`底板 ${(40 + r.dT).toFixed(1)} °C，超了。`, `Base ${(40 + r.dT).toFixed(1)} °C: too hot.`) : api.T("够了，但还能再矮。", "Enough, but could be shorter."); }
    if (id === "sub" && sc === "life") { if (Math.abs(p.dtp / PH_M134 - 1) <= 0.03) { api.done("phone"); s.msg = api.T(`对了：约 ${PH_M134.toFixed(1)} K，25 °C 房间里摸着约 ${(25 + PH_M134).toFixed(0)} °C。`, `Correct: about ${PH_M134.toFixed(1)} K, so about ${(25 + PH_M134).toFixed(0)} °C to the touch in a 25 °C room.`); } else s.msg = api.T("不对：ΔT = P/(hA)，两面 A = 2 × 0.15 × 0.07 m²。", "Not right: ΔT = P/(hA), two faces A = 2 × 0.15 × 0.07 m²."); }
  },
  results(api, s) { const p = api.p, r = hs_M134(p.N, 0.03, 10, 25), rr = hs_M134(12, p.H / 1000, 15, 40);
    return { N: String(p.N), s: (r.s * 1000).toFixed(2), h: r.h.toFixed(2), eta: r.eta.toFixed(3), R: r.R.toFixed(3), conv: (r.conv * 100).toFixed(0), Tst: s.steady ? s.T.toFixed(1) : "", Nopt: String(NOPT_M134.N), Ropt: NOPT_M134.R.toFixed(3), H: String(p.H), Tb: (40 + rr.dT).toFixed(1), Hmin: String(HMIN_M134), ph: PH_M134.toFixed(1) }; },
  readouts(api, s) {
    const p = api.p, sc = api.scene, f = api.fmt, rows = [];
    if (sc === "bench") { const r = hs_M134(p.N, 0.03, 10, 25); rows.push([["底板温度（热电偶）", "Base temperature"], `${f(s.T, 1)} °C`], [["间距 / 对流 h / 肋效率", "Spacing / h / fin efficiency"], `${f(r.s * 1000, 1)} mm / ${f(r.h, 2)} W/(m²K) / ${f(r.eta, 3)}`], [["关联式热阻（对流 + 辐射）", "Correlation R (conv + rad)"], `${f(r.R, 3)} K/W`], [["散热器质量", "Mass"], `${f(mass_M134(p.N, 0.03) * 1000, 0)} g`]); }
    if (sc === "robot") { const r = hs_M134(12, p.H / 1000, 15, 40); rows.push([["底板温度 / 上限", "Base / limit"], `${f(40 + r.dT, 1)} / 85 °C`], [["热阻", "Resistance"], `${f(r.R, 3)} K/W`], [["散热器质量", "Mass"], `${f(mass_M134(12, p.H / 1000) * 1000, 0)} g`]); }
    if (sc === "life") rows.push([["尺寸 / 功耗 / 综合 h", "Size / power / h"], "150 × 70 mm / 3 W / 6 W/(m²K)"]);
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api, s) {
    const { w, h } = api, css = api.css, p = api.p, sc = api.scene;
    if (sc === "life") { const x = w * 0.4, y = h * 0.15, pw = w * 0.16, ph = h * 0.6; api.rect(x, y, pw, ph, "#ef6c00", css("--ink"), 14); api.rect(x + 8, y + 12, pw - 16, ph - 24, "#263238", null, 6);
      for (let k = 0; k < 4; k++) { const yy = y + ph * (0.2 + k * 0.2); api.arrow(x + pw + 10, yy, x + pw + 50, yy - 20, "#ef6c00", 2); api.arrow(x - 10, yy, x - 50, yy - 20, "#ef6c00", 2); } return; }
    const N = sc === "bench" ? p.N : 12, H = sc === "bench" ? 30 : p.H, x0 = w * 0.05, y0 = h * 0.1, sz = Math.min(w * 0.4, h * 0.72), sc2 = sz / 100;
    api.rect(x0, y0 + sz - 6 * sc2, sz, 6 * sc2, "#90a4ae", css("--ink"));
    const s2 = (100 - N * 2) / (N - 1); for (let i = 0; i < N; i++) { const fx = x0 + i * (2 + s2) * sc2; api.rect(fx, y0 + sz - 6 * sc2 - H * sc2 * 1.4, 2 * sc2, H * sc2 * 1.4, "#b0bec5", css("--ink")); }
    api.label(api.T(`${N} 片 × 高 ${H} mm（端视）`, `${N} fins × ${H} mm (end view)`), x0, y0 - 4, css("--muted"), 12);
    if (sc === "bench") { const pts = []; for (let n = 5; n <= 30; n++) pts.push([n, hs_M134(n, 0.03, 10, 25).R]);
      const o = api.plot(w * 0.55, h * 0.08, w * 0.4, h * 0.34, [{ pts, color: css("--blue") }], { xmin: 5, xmax: 30, ymin: 0, ymax: 7, xlabel: "N", ylabel: "R / (K/W)" }); api.circle(o.X(p.N), o.Y(hs_M134(p.N, 0.03, 10, 25).R), 5, css("--red"));
      if (s.hist && s.hist.length > 1) { const mx = Math.max(60, s.hist[s.hist.length - 1][0] / 60); api.plot(w * 0.55, h * 0.56, w * 0.4, h * 0.3, [{ pts: s.hist.map((q) => [q[0] / 60, q[1]]), color: css("--red") }], { xmin: 0, xmax: mx, ymin: 20, ymax: 60, xlabel: "t / min", ylabel: "T / °C" }); } }
    else { const pts = []; for (let Hh = 10; Hh <= 50; Hh += 1) pts.push([Hh, 40 + hs_M134(12, Hh / 1000, 15, 40).dT]); const o = api.plot(w * 0.55, h * 0.1, w * 0.4, h * 0.7, [{ pts, color: css("--blue") }], { xmin: 10, xmax: 50, ymin: 60, ymax: 100, xlabel: "H / mm", ylabel: "T_base / °C" });
      api.line(o.X(10), o.Y(85), o.X(50), o.Y(85), css("--red"), 1); api.circle(o.X(p.H), o.Y(40 + hs_M134(12, p.H / 1000, 15, 40).dT), 5, css("--red")); }
  },
});
