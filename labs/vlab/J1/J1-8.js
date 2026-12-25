// J1-8 稳态平板法测不良导体的导热系数（第 207 轮新写）。
// 上盘（加热盘）温控在 T1 = 75.0 °C；样品圆片直径 130 mm；下盘（散热盘）黄铜 D = 130 mm、h_P = 7.0 mm、m = 0.790 kg、c = 380 J/(kg·K)。
// 下盘向室温（22.0 °C）散热：全裸时 K = 0.353 W/K（牛顿冷却）；稳态时上表面被样品盖住，散热按面积打折 (R+2h_P)/(2R+2h_P)。
// 稳态：λA(T1−T2)/h_B = 下盘散热；冷却法：取走样品，下盘加热到 T2+10 °C 后裸放冷却，每 30 s 读一次，求 T2 处的冷却速率。
// λ = m c (dT/dt)|T2 · (R+2h_P)/(2R+2h_P) · h_B / [(T1−T2) πR²]。温度计读到 0.1 °C。
// 真值（学生不知道）：尼龙 PA6 λ = 0.250 W/(m·K)，厚 6.00 mm；软木 λ = 0.0450 W/(m·K)，厚 5.00 mm。
const T1_J18 = 75.0, ROOM_J18 = 22.0, R_J18 = 0.065, HP_J18 = 0.0070, M_J18 = 0.790, C_J18 = 380, K_J18 = 0.353;
const F_J18 = (R_J18 + 2 * HP_J18) / (2 * R_J18 + 2 * HP_J18), A_J18 = Math.PI * R_J18 * R_J18;
const SAMPLE_J18 = { nylon: { lam: 0.250, h: 0.0060 }, cork: { lam: 0.0450, h: 0.0050 } };
const rec_J18 = { nylon: { steady: false, cool: null }, cork: { steady: false, cool: null } };
const G_J18 = (sc) => SAMPLE_J18[sc].lam * A_J18 / SAMPLE_J18[sc].h;
const T2ss_J18 = (sc) => (G_J18(sc) * T1_J18 + K_J18 * F_J18 * ROOM_J18) / (G_J18(sc) + K_J18 * F_J18);
const T2at_J18 = (sc, t) => {      // 从室温开始加热，t 秒后下盘温度
  const ss = T2ss_J18(sc), tau = M_J18 * C_J18 / (G_J18(sc) + K_J18 * F_J18);
  return ss - (ss - ROOM_J18) * Math.exp(-t / tau);
};
const r1_J18 = (x) => Math.round(x * 10) / 10;
function cooling_J18(sc) {
  const T0 = r1_J18(T2ss_J18(sc)) + 10, tau = M_J18 * C_J18 / K_J18, out = [];
  for (let t = 0; t <= 600; t += 30) out.push([t, r1_J18(ROOM_J18 + (T0 - ROOM_J18) * Math.exp(-t / tau))]);
  return out;
}
const ok_J18 = (sc, lam) => Math.abs(lam / SAMPLE_J18[sc].lam - 1) <= 0.03;

WQ.lab({
  title: ["J1-8 稳态平板法测导热系数", "J1-8 Thermal conductivity by the steady-state plate method"],
  goal: ["加热到稳态，读出样品上下两面的温度；再用冷却法测出下盘在稳态温度处的散热速率，求出不良导体的导热系数。",
         "Heat to steady state and read the temperatures on both faces of the sample; then find the lower plate's cooling rate at that temperature and compute the thermal conductivity of the poor conductor."],
  scenes: [
    { id: "nylon", robot: true, name: ["尼龙电机支架", "Nylon motor bracket"],
      problem: { title: ["机器人问题：电机的热会不会传到电池上", "Robot problem: will the motor's heat reach the battery"],
                 text: ["移动机器人的轮毂电机连续爬坡时外壳能到 75 °C，电机通过一块 6 mm 厚的尼龙支架装在电池仓上。要估算传到电池仓的热流，先得知道尼龙的导热系数。",
                        "A mobile robot's hub motor can reach 75 °C on a long climb. It is mounted on the battery bay through a 6 mm nylon bracket. To estimate the heat reaching the battery you first need nylon's thermal conductivity."] } },
    { id: "cork", name: ["软木杯垫", "Cork coaster"],
      problem: { title: ["生活中的例子：软木垫为什么不烫桌子", "Everyday example: why a cork mat protects the table"],
                 text: ["热锅放在 5 mm 厚的软木垫上，桌面几乎不热。测一测软木的导热系数，和尼龙比一比。", "A hot pot on a 5 mm cork mat barely warms the table. Measure cork's conductivity and compare with nylon."] } },
  ],
  params: [
    { id: "lam", name: ["你算出的 λ", "Your λ"], min: 0, max: 0.5, step: 0.001, value: 0, unit: "W/(m·K)", digits: 3 },
  ],
  buttons: [{ id: "start", name: ["通电加热（100 min）", "Heat for 100 min"], primary: true }, { id: "reset", name: ["重置", "Reset"] },
            { id: "cool", name: ["冷却法：取走样品测下盘", "Cooling run: remove sample, time the plate"] }, { id: "submit", name: ["提交", "Submit"] }],
  tasks: [
    { id: "steady", robot: true, text: ["尼龙：通电加热，看 T2 读数到 10 min 内不再变化（稳态），记下 T1、T2。", "Nylon: heat until T2 stops changing for 10 min (steady state) and record T1 and T2."],
      demo: { scene: "nylon", press: ["start"], wait: 30 } },
    { id: "lam", robot: true, text: ["尼龙：做冷却法，用 T2 前后的读数求冷却速率，算出 λ 并提交（相差 3% 以内）。", "Nylon: do the cooling run, get the cooling rate at T2 from the readings around it, compute λ and submit (within 3%)."],
      demo: { scene: "nylon", set: { lam: 0.25 }, press: ["cool", "submit"], wait: 1 } },
    { id: "cork", text: ["软木：同样测出 λ 并提交（相差 3% 以内）。", "Cork: measure λ the same way and submit (within 3%)."],
      demo: { scene: "cork", set: { lam: 0.045 }, press: ["cool", "start"], wait: 30 } },
  ],
  think: ["为什么要等到稳态？为什么冷却速率要在 T2 处取、而不是随便哪个温度？为什么要乘 (R+2h_P)/(2R+2h_P)？样品和盘之间有空气隙，结果偏大还是偏小？",
          "Why wait for steady state? Why take the cooling rate at T2 and not at any temperature? Why the factor (R+2h_P)/(2R+2h_P)? If there is an air gap between sample and plates, is the result too big or too small?"],

  reset(api, s) { s.t = 0; s.msg = s.msg || ""; },
  update(dt, api, s) {
    s.t = Math.min(6000, s.t + dt * 240);             // 演示加速：1 s 当 4 min
    if (s.t >= 6000) {
      const r = rec_J18[api.scene]; r.steady = true;
      if (api.scene === "nylon") api.done("steady");
      if (api.scene === "cork" && r.cool && ok_J18("cork", api.p.lam)) api.done("cork");
      api.stop();
    }
  },
  action(id, api, s) {
    const r = rec_J18[api.scene];
    if (id === "cool") { r.cool = cooling_J18(api.scene); s.msg = api.T("冷却数据已记下（每 30 s 一个）。", "Cooling readings taken (every 30 s)."); }
    if (id === "submit") {
      if (!r.steady || !r.cool) { s.msg = api.T("先做完稳态加热和冷却法两步。", "Finish both the steady-state run and the cooling run first."); return; }
      if (ok_J18(api.scene, api.p.lam)) { api.done(api.scene === "nylon" ? "lam" : "cork"); s.msg = api.T("对了。", "Correct."); }
      else s.msg = api.T("不对：λ = m c (dT/dt)·(R+2h_P)/(2R+2h_P)·h_B / [(T1−T2)πR²]，dT/dt 取 T2 处。", "Not quite: λ = m c (dT/dt)·(R+2h_P)/(2R+2h_P)·h_B / [(T1−T2)πR²], with dT/dt at T2.");
    }
  },
  results(api, s) {
    const r = rec_J18[api.scene], out = {};
    if (r.steady) { out.T1 = T1_J18.toFixed(1); out.T2 = r1_J18(T2at_J18(api.scene, 6000)).toFixed(1); }
    (r.cool || []).forEach(([t, T]) => { out[`c${t}`] = T.toFixed(1); });
    return out;
  },
  readouts(api, s) {
    const f = api.fmt, S = SAMPLE_J18[api.scene], r = rec_J18[api.scene];
    const t = api.running ? s.t : (r.steady ? 6000 : 0);
    const rows = [[["样品厚度 h_B / 直径", "Sample thickness h_B / diameter"], `${f(S.h * 1000, 2)} mm / 130.0 mm`],
                  [["下盘 m / c / h_P", "Lower plate m / c / h_P"], "790.0 g / 380 J/(kg·K) / 7.0 mm"],
                  [["加热时间", "Heating time"], f(t / 60, 0) + " min"],
                  [["T1（上盘）/ T2（下盘）", "T1 (upper) / T2 (lower)"], `${f(T1_J18, 1)} / ${t > 0 ? f(r1_J18(T2at_J18(api.scene, t)), 1) : f(ROOM_J18, 1)} °C`]];
    if (t > 0) {
      const marks = []; for (let m = 10; m <= t / 60 + 1e-6; m += 10) marks.push(`${m}′ ${r1_J18(T2at_J18(api.scene, m * 60)).toFixed(1)}`);
      if (marks.length) rows.push([["T2 每 10 min", "T2 every 10 min"], marks.join("  ")]);
    }
    if (r.cool) for (let i = 0; i < r.cool.length; i += 7) {
      const g = r.cool.slice(i, i + 7);
      rows.push([[`冷却 ${g[0][0]}–${g[g.length - 1][0]} s`, `Cooling ${g[0][0]}–${g[g.length - 1][0]} s`], g.map((x) => x[1].toFixed(1)).join("  ") + " °C"]);
    }
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api, s) {
    const { w, h } = api, css = api.css, r = rec_J18[api.scene];
    // 装置剖面
    const x0 = w * 0.05, ww = w * 0.32, y0 = h * 0.22;
    api.rect(x0, y0, ww, 26, "#ef9a9a", css("--ink"), 3); api.label(api.T("加热盘 T1", "heater plate T1"), x0 + ww / 2, y0 + 17, css("--ink"), 12, "center");
    const th = api.scene === "nylon" ? 22 : 18;
    api.rect(x0, y0 + 26, ww, th, api.scene === "nylon" ? "#eceff1" : "#c8a27a", css("--ink"), 0);
    api.label(api.T(api.scene === "nylon" ? "尼龙样品" : "软木样品", "sample"), x0 + ww / 2, y0 + 26 + th / 2 + 4, css("--ink"), 12, "center");
    api.rect(x0, y0 + 26 + th, ww, 24, "#d4af37", css("--ink"), 3); api.label(api.T("黄铜下盘 T2", "brass plate T2"), x0 + ww / 2, y0 + 26 + th + 16, css("--ink"), 12, "center");
    [[y0 + 13, "T1"], [y0 + 26 + th + 12, "T2"]].forEach(([yy, n]) => { api.line(x0 + ww, yy, x0 + ww + 24, yy, css("--red"), 2); api.label(n, x0 + ww + 28, yy + 4, css("--red"), 12); });
    for (let i = 0; i < 3; i++) api.arrow(x0 + ww * (0.25 + i * 0.25), y0 + 26 + th + 30, x0 + ww * (0.25 + i * 0.25), y0 + 26 + th + 58, css("--muted"));
    api.label(api.T("向空气散热", "loses heat to air"), x0 + ww / 2, y0 + 26 + th + 76, css("--muted"), 12, "center");
    // 曲线
    const t = api.running ? s.t : (r.steady ? 6000 : 0), pts = [];
    for (let k = 0; k <= t; k += 60) pts.push([k / 60, T2at_J18(api.scene, k)]);
    const px = w * 0.5, pw = w * 0.46, ph = h * 0.32;
    const o1 = api.plot(px, h * 0.06, pw, ph, [{ pts, color: css("--red") }], { xmin: 0, xmax: 100, ymin: 20, ymax: 80, xlabel: "t / min", ylabel: api.T("加热：T2 / °C", "heating: T2 / °C") });
    for (let T = 20; T <= 80; T += 20) api.label(String(T), px - 6, o1.Y(T) + 4, css("--muted"), 10, "right");
    for (let m = 0; m < 100; m += 20) api.label(String(m), o1.X(m), h * 0.06 + ph + 14, css("--muted"), 10, "center");
    const y2 = h * 0.56, cpts = (r.cool || []).map(([tt, T]) => [tt, T]);
    const o2 = api.plot(px, y2, pw, ph, [{ pts: cpts, color: css("--accent") }], { xmin: 0, xmax: 600, ymin: 30, ymax: 80, xlabel: "t / s", ylabel: api.T("冷却法：下盘 T / °C", "cooling run: plate T / °C") });
    cpts.forEach((q) => api.circle(o2.X(q[0]), o2.Y(q[1]), 2.5, css("--accent")));
    for (let T = 30; T <= 80; T += 10) api.label(String(T), px - 6, o2.Y(T) + 4, css("--muted"), 10, "right");
    for (let tt = 0; tt < 600; tt += 120) api.label(String(tt), o2.X(tt), y2 + ph + 14, css("--muted"), 10, "center");
    if (r.steady) { const t2 = r1_J18(T2at_J18(api.scene, 6000)); api.line(px, o2.Y(t2), px + pw, o2.Y(t2), css("--red"), 1); api.label("T2", px + pw + 4, o2.Y(t2) + 4, css("--red"), 11); }
  },
});
