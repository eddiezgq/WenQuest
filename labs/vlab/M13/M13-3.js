// M13-3 管道沿程阻力（验证性，第 207 轮新写）。达西公式 h_f = λ·(L/d)·v²/(2g)；层流 λ = 64/Re；湍流按科尔布鲁克 1/√λ = −2lg(ε/(3.7d) + 2.51/(Re√λ))。
// 实验台：测压段长 L = 1.5 m，内径 d = 10 mm，20 °C 水（ν = 1.003×10⁻⁶ m²/s）；两种管：光滑铜管 ε = 0.0015 mm、镀锌钢管 ε = 0.15 mm（示例值）。
// 2300 < Re < 4000 的过渡区按层流与湍流值线性插值（台架在这一段读数不稳）。压差计读数带 ±1% 误差。
// 机器人：液压机械臂的软管，ISO VG46 液压油（40 °C 时 ν = 46×10⁻⁶ m²/s，ρ = 870 kg/m³），内径 8 mm、长 3 m，流量 10 L/min，求压力损失（bar）。
const PIPE_M133 = { L: 1.5, d: 0.01, nu: 1.003e-6, eps: [0.0015e-3, 0.15e-3] }, G_M133 = 9.81;
function colebrook_M133(Re, er) { let l = 0.02; for (let i = 0; i < 60; i++) l = (-2 * Math.log10(er / 3.7 + 2.51 / (Re * Math.sqrt(l)))) ** -2; return l; }
function lam_M133(Re, er) { if (Re < 2300) return 64 / Re; const lt = colebrook_M133(Math.max(Re, 4000), er); if (Re >= 4000) return lt; const f = (Re - 2300) / 1700; return 64 / 2300 * (1 - f) + lt * f; }
const noise_M133 = (Q, k) => { const x = Math.sin(Q * 91.7 + k * 13.1) * 43758.5453; return 1 + 0.01 * (2 * (x - Math.floor(x)) - 1); };
function meas_M133(Qlpm, k) { const Q = Qlpm / 60000, v = Q / (Math.PI / 4 * PIPE_M133.d ** 2), Re = v * PIPE_M133.d / PIPE_M133.nu, l = lam_M133(Re, PIPE_M133.eps[k] / PIPE_M133.d);
  const dh = l * PIPE_M133.L / PIPE_M133.d * v * v / (2 * G_M133) * 1000 * noise_M133(Qlpm, k); return { v, Re, l, dh: Math.round(dh * 10) / 10 }; }
const lamFrom_M133 = (dhmm, v) => dhmm / 1000 * PIPE_M133.d * 2 * G_M133 / (PIPE_M133.L * v * v);
const REC_M133 = [];
const Q2_M133 = 10;
const HY_M133 = (() => { const nu = 46e-6, d = 0.008, Q = 10 / 60000, v = Q / (Math.PI / 4 * d * d), Re = v * d / nu, l = Re < 2300 ? 64 / Re : colebrook_M133(Re, 0); return { Re, v, l, dp: l * 3 / d * 870 * v * v / 2 / 1e5 }; })();

WQ.lab({
  title: ["M13-3 管道沿程阻力", "M13-3 Pipe friction loss"],
  goal: ["在沿程阻力实验台上改流量、读压差，算摩擦系数 λ 和雷诺数，自己画出穆迪图：层流段落在 64/Re 上、湍流段和管壁粗糙度有关；给液压机械臂的软管算压力损失。",
         "On a pipe-friction rig change the flow, read the pressure difference, compute λ and Re and draw your own Moody chart: laminar points fall on 64/Re, turbulent ones depend on wall roughness; work out the pressure loss in a hydraulic robot arm's hose."],
  scenes: [
    { id: "bench", name: ["沿程阻力实验台", "Pipe-friction rig"], hide: ["dp"],
      problem: { title: ["实验台：同样的流量，旧管子为什么更费泵", "Test rig: why does an old pipe take more pumping for the same flow?"],
                 text: ["内径 10 mm 的管子，两个测压孔相距 1.5 m。流量从 0.1 L/min 开到 15 L/min，每一级记录压差，算 λ 和 Re。光滑铜管和镀锌钢管各做一组。", "A 10 mm bore pipe with pressure taps 1.5 m apart. Raise the flow from 0.1 to 15 L/min, recording the pressure difference at each step, and compute λ and Re. Do one set with smooth copper and one with galvanised steel."] } },
    { id: "robot", robot: true, name: ["液压机械臂软管", "Hydraulic arm hose"], hide: ["Q", "pipe", "lam"],
      problem: { title: ["机器人问题：液压臂伸到末端就没劲", "Robot problem: the hydraulic arm is weak at full reach"],
                 text: ["液压机械臂末端油缸的软管内径 8 mm、长 3 m，ISO VG46 液压油（40 °C 时 ν = 46×10⁻⁶ m²/s，ρ = 870 kg/m³），流量 10 L/min。软管上损失多少 bar？", "The hose to the arm's end cylinder is 8 mm bore and 3 m long, with ISO VG46 oil (ν = 46×10⁻⁶ m²/s at 40 °C, ρ = 870 kg/m³), at 10 L/min. How many bar are lost in the hose?"] } },
  ],
  params: [
    { id: "Q", name: ["流量", "Flow"], min: 0.1, max: 15, step: 0.1, value: 0.5, unit: "L/min", digits: 1 },
    { id: "pipe", name: ["管子：0 光滑铜管 / 1 镀锌钢管", "Pipe: 0 smooth copper / 1 galvanised steel"], min: 0, max: 1, step: 1, value: 0, unit: "", digits: 0 },
    { id: "lam", name: ["你算出的摩擦系数 λ", "Your friction factor λ"], min: 0, max: 0.2, step: 0.0001, value: 0, unit: "", digits: 4 },
    { id: "dp", name: ["你算出的压力损失", "Your pressure loss"], min: 0, max: 10, step: 0.01, value: 0, unit: "bar", digits: 2 },
  ],
  buttons: [{ id: "rec", name: ["记录这一级", "Record this step"], primary: true }, { id: "lsub", name: ["提交 λ", "Submit λ"] }, { id: "sub", name: ["提交压力损失", "Submit loss"] }],
  tasks: [
    { id: "moody", text: ["实验台：同一种管子至少记录 6 级，其中层流（Re < 2300）和湍流（Re > 4000）各至少 2 级，看点子落在哪条线上。", "Rig: record at least 6 steps on one pipe, including at least 2 laminar (Re < 2300) and 2 turbulent (Re > 4000), and see which curve the points follow."],
      demo: { scene: "bench", steps: [0.2, 0.4, 0.6, 0.8, 5, 10].map((q) => ({ set: { pipe: 0, Q: q }, press: ["rec"] })), wait: 1 } },
    { id: "lam", text: ["实验台：镀锌钢管、10 L/min，由读出的压差算 λ，提交（差 3% 以内），和科尔布鲁克公式比较。", "Rig: galvanised steel at 10 L/min; compute λ from the reading, submit (within 3%) and compare with Colebrook."],
      demo: { scene: "bench", set: { pipe: 1, Q: Q2_M133, lam: +lamFrom_M133(meas_M133(Q2_M133, 1).dh, meas_M133(Q2_M133, 1).v).toFixed(4) }, press: ["lsub"], wait: 1 } },
    { id: "hose", robot: true, text: ["液压软管：先判断流态，再算压力损失，提交（差 3% 以内）。", "Hydraulic hose: judge the regime first, then compute the loss and submit (within 3%)."],
      demo: { scene: "robot", set: { dp: +HY_M133.dp.toFixed(2) }, press: ["sub"], wait: 1 } },
  ],
  think: ["层流时 λ 和粗糙度无关，为什么？湍流到了“完全粗糙区”λ 为什么不再随 Re 变？液压油冬天冷了黏度变大，软管损失怎样变？", "Why is λ independent of roughness in laminar flow? Why does λ stop changing with Re in the fully rough zone? When the oil is cold in winter and more viscous, how does the hose loss change?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p, sc = api.scene;
    if (id === "rec" && sc === "bench") { const m = meas_M133(p.Q, p.pipe), i = REC_M133.findIndex((r) => r.Q === p.Q && r.k === p.pipe); if (i >= 0) REC_M133.splice(i, 1);
      REC_M133.push({ Q: p.Q, k: p.pipe, dh: m.dh, v: m.v, Re: m.Re, l: lamFrom_M133(m.dh, m.v) }); REC_M133.sort((a, b) => a.k - b.k || a.Q - b.Q);
      const mine = REC_M133.filter((r) => r.k === p.pipe);
      if (mine.length >= 6 && mine.filter((r) => r.Re < 2300).length >= 2 && mine.filter((r) => r.Re > 4000).length >= 2) { api.done("moody"); s.msg = api.T("够了：层流点落在 64/Re 上，湍流点落在本管的科尔布鲁克曲线附近。", "Enough: laminar points lie on 64/Re, turbulent ones near this pipe's Colebrook curve."); }
      else s.msg = api.T(`已记录：Δh = ${m.dh} mm，Re = ${m.Re.toFixed(0)}。`, `Recorded: Δh = ${m.dh} mm, Re = ${m.Re.toFixed(0)}.`); }
    if (id === "lsub" && sc === "bench") { if (p.pipe !== 1 || p.Q !== Q2_M133) { s.msg = api.T("先选镀锌钢管、10 L/min。", "Choose galvanised steel at 10 L/min first."); return; } const m = meas_M133(p.Q, 1), lm = lamFrom_M133(m.dh, m.v), lc = colebrook_M133(m.Re, PIPE_M133.eps[1] / PIPE_M133.d);
      if (Math.abs(p.lam / lm - 1) <= 0.03) { api.done("lam"); s.msg = api.T(`对了：测得 λ = ${lm.toFixed(4)}，科尔布鲁克 ${lc.toFixed(4)}（Re = ${m.Re.toFixed(0)}）。`, `Correct: measured λ = ${lm.toFixed(4)}, Colebrook ${lc.toFixed(4)} (Re = ${m.Re.toFixed(0)}).`); } else s.msg = api.T("不对：λ = Δh·d·2g/(L·v²)，v = Q/A。", "Not right: λ = Δh·d·2g/(L·v²), v = Q/A."); }
    if (id === "sub" && sc === "robot") { if (Math.abs(p.dp / HY_M133.dp - 1) <= 0.03) { api.done("hose"); s.msg = api.T(`对了：Re = ${HY_M133.Re.toFixed(0)} 层流，λ = 64/Re = ${HY_M133.l.toFixed(4)}，损失 ${HY_M133.dp.toFixed(2)} bar。`, `Correct: Re = ${HY_M133.Re.toFixed(0)} laminar, λ = 64/Re = ${HY_M133.l.toFixed(4)}, loss ${HY_M133.dp.toFixed(2)} bar.`); } else s.msg = api.T("不对：先算 Re，层流用 64/Re，Δp = λ(L/d)ρv²/2。", "Not right: find Re first; laminar uses 64/Re; Δp = λ(L/d)ρv²/2."); }
  },
  results(api) { const p = api.p, m = meas_M133(p.Q, p.pipe), o = { Q: String(p.Q), pipe: p.pipe ? "镀锌钢管" : "光滑铜管", dh: String(m.dh), Re: m.Re.toFixed(0), lam: lamFrom_M133(m.dh, m.v).toFixed(4), hRe: HY_M133.Re.toFixed(0), hl: HY_M133.l.toFixed(4), hdp: HY_M133.dp.toFixed(2) };
    REC_M133.slice(0, 16).forEach((r, i) => { o["p" + (i + 1)] = r.k ? "镀锌" : "铜"; o["q" + (i + 1)] = String(r.Q); o["h" + (i + 1)] = String(r.dh); o["v" + (i + 1)] = r.v.toFixed(3); o["r" + (i + 1)] = r.Re.toFixed(0); o["l" + (i + 1)] = r.l.toFixed(4); }); return o; },
  readouts(api, s) {
    const p = api.p, sc = api.scene, f = api.fmt, rows = [];
    if (sc === "bench") { const m = meas_M133(p.Q, p.pipe); rows.push([["压差 Δh（水柱）", "Δh (water column)"], `${m.dh} mm`], [["已记录", "Recorded"], `${api.T("铜", "Cu")} ${REC_M133.filter((r) => !r.k).length}，${api.T("镀锌", "galv.")} ${REC_M133.filter((r) => r.k).length}`]); }
    if (sc === "robot") rows.push([["软管 / 油 / 流量", "Hose / oil / flow"], "Φ8 × 3 m / VG46 / 10 L/min"]);
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api) {
    const { w, h } = api, css = api.css, p = api.p, sc = api.scene;
    const lx = (x) => Math.log10(x), ser = [], lam = []; for (let lr = 2.4; lr <= 3.37; lr += 0.02) lam.push([lr, lx(64 / 10 ** lr)]);
    ser.push({ pts: lam, color: css("--muted") });
    [0, 1].forEach((k) => { const pts = []; for (let lr = 3.6; lr <= 4.7; lr += 0.02) pts.push([lr, lx(colebrook_M133(10 ** lr, PIPE_M133.eps[k] / PIPE_M133.d))]); ser.push({ pts, color: k ? "#ef6c00" : "#1e88e5" }); });
    const o = api.plot(w * 0.1, h * 0.08, w * 0.82, h * 0.74, ser, { xmin: 2.4, xmax: 4.7, ymin: -1.7, ymax: -0.6, xlabel: "lg Re", ylabel: "lg λ" });
    REC_M133.forEach((r) => api.circle(o.X(lx(r.Re)), o.Y(lx(r.l)), 4.5, r.k ? "#ef6c00" : "#1e88e5"));
    api.rect(o.X(lx(2300)), o.Y(-0.6), o.X(lx(4000)) - o.X(lx(2300)), o.Y(-1.7) - o.Y(-0.6), "rgba(255,193,7,0.12)");
    if (sc === "bench") { const m = meas_M133(p.Q, p.pipe); api.line(o.X(lx(m.Re)), o.Y(-0.6), o.X(lx(m.Re)), o.Y(-1.7), css("--red"), 1, [3, 3]); }
    if (sc === "robot") api.circle(o.X(lx(HY_M133.Re)), o.Y(lx(HY_M133.l)), 6, css("--red"));
    api.label(api.T("灰：64/Re   蓝：光滑铜管   橙：镀锌钢管   黄带：过渡区", "grey: 64/Re   blue: smooth copper   orange: galvanised   yellow: transition"), w * 0.1, h * 0.93, css("--muted"), 11);
  },
});
