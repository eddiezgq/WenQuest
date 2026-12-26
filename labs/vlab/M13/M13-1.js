// M13-1 雷诺实验（验证性，第 207 轮新写）。Re = vd/ν = 4Q/(πdν)。水的运动黏度 ν = 1.792×10⁻⁶/(1 + 0.0337T + 0.000221T²) m²/s（T 为 °C）。
// 实验台：玻璃管 d = 20 mm，阀门开度 0～100% 对应流量约 0～90 mL/s；用量筒接 10 s 的水测流量（读数带 ±0.5% 误差）。
// 本台的下临界雷诺数（色线刚开始抖动）定为 2300（示例值，真实台架受入口扰动影响在 2000～2300 之间），4000 以上完全湍流。
// 机器人：关节电机液冷回路，乙二醇水溶液 ν = 3.0×10⁻⁶ m²/s，管内径 6 mm；要进入湍流（Re ≥ 4000）换热才好，流量至少多少 L/min。
// 生活：厨房水龙头出水口 12 mm，6 L/min，水温 20 °C，判断流态。
const nuW_M131 = (T) => 1.792e-6 / (1 + 0.0337 * T + 0.000221 * T * T);
const RIG_M131 = { d: 0.02, qmax: 90e-6, Rec: 2300, Ret: 4000 };
const Qof_M131 = (op) => RIG_M131.qmax * op / 100;
const Re_M131 = (Q, d, nu) => 4 * Q / (Math.PI * d * nu);
const regime_M131 = (Re) => (Re < RIG_M131.Rec ? 0 : Re < RIG_M131.Ret ? 1 : 2);
const RN_M131 = ["层流", "过渡", "湍流"], RNE_M131 = ["laminar", "transitional", "turbulent"];
let seed_M131 = 7; const rnd_M131 = () => { seed_M131 = (seed_M131 * 16807) % 2147483647; return seed_M131 / 2147483647; };
const MEAS_M131 = { V: 0, op: -1, T: -1 }, TEMP_M131 = { prevReg: -1, prevT: 0, msg: "" };
const QCOOL_M131 = 4000 * Math.PI * 0.006 * 3.0e-6 / 4 * 60000;   // L/min
const RETAP_M131 = Re_M131(6 / 60000, 0.012, nuW_M131(20));
const OPC_M131 = (T) => { const Q = RIG_M131.Rec * Math.PI * RIG_M131.d * nuW_M131(T) / 4; return Q / RIG_M131.qmax * 100; };   // 刚到临界的开度

WQ.lab({
  title: ["M13-1 雷诺实验", "M13-1 Reynolds experiment"],
  goal: ["在雷诺实验台上看色线：层流一条直线、过渡时抖动、湍流一下子散开；接水测流量算雷诺数，找下临界雷诺数；看水温怎样改变流态；给机器人液冷回路定流量；判断水龙头的流态。",
         "Watch the dye streak on a Reynolds rig: a straight line in laminar flow, wavering in transition, smeared out at once in turbulence; measure flow by collecting water, compute Re and find the lower critical Re; see how water temperature changes the regime; set the flow for a robot's liquid-cooling loop; judge the flow from a kitchen tap."],
  scenes: [
    { id: "bench", name: ["雷诺实验台", "Reynolds rig"], hide: ["qc"],
      problem: { title: ["实验台：同一根管子，水怎么一会儿“乖”一会儿“乱”", "Test rig: why is the same pipe's water orderly at one moment and chaotic the next?"],
                 text: ["玻璃管内径 20 mm，管中心注入红色墨水。慢慢开大阀门，看色线什么时候开始抖。每个开度“接水 10 s”测流量，算雷诺数。", "A glass tube of 20 mm bore with red dye injected on the axis. Open the valve slowly and watch for the streak to start wavering. At each opening, collect water for 10 s to measure flow and compute Re."] } },
    { id: "robot", robot: true, name: ["关节液冷回路", "Joint liquid-cooling loop"], hide: ["op", "T", "re"],
      problem: { title: ["机器人问题：电机液冷了还是烫", "Robot problem: the motor is liquid-cooled yet still hot"],
                 text: ["大负载关节电机用乙二醇水溶液冷却（ν = 3.0×10⁻⁶ m²/s），水道内径 6 mm，现在泵的流量 1 L/min，是层流，管壁边上的液体几乎不动、带不走热。流量至少多少 L/min 才进入湍流（Re ≥ 4000）？", "A heavy-duty joint motor is cooled with water–glycol (ν = 3.0×10⁻⁶ m²/s) in a 6 mm channel. The pump gives 1 L/min: laminar, the fluid at the wall barely moves and carries little heat away. What flow in L/min at least gives turbulence (Re ≥ 4000)?"] } },
    { id: "life", name: ["厨房水龙头", "Kitchen tap"], hide: ["op", "T", "qc"],
      problem: { title: ["生活中的例子：水龙头流出来的是层流吗", "Everyday example: is tap water laminar?"],
                 text: ["水龙头出水口内径 12 mm，流量 6 L/min，水温 20 °C。算雷诺数，判断流态。", "The tap outlet is 12 mm across, flow 6 L/min, water at 20 °C. Compute Re and judge the regime."] } },
  ],
  params: [
    { id: "op", name: ["阀门开度", "Valve opening"], min: 0, max: 100, step: 1, value: 20, unit: "%", digits: 0 },
    { id: "T", name: ["水温", "Water temperature"], min: 5, max: 50, step: 1, value: 20, unit: "°C", digits: 0 },
    { id: "re", name: ["你算出的雷诺数", "Your Reynolds number"], min: 0, max: 20000, step: 1, value: 0, unit: "", digits: 0 },
    { id: "qc", name: ["你算出的最小流量", "Your least flow"], min: 0, max: 10, step: 0.01, value: 0, unit: "L/min", digits: 2 },
  ],
  buttons: [{ id: "meas", name: ["接水 10 s", "Collect for 10 s"], primary: true }, { id: "sub", name: ["提交雷诺数", "Submit Re"] }, { id: "crit", name: ["提交临界雷诺数", "Submit critical Re"] }, { id: "qsub", name: ["提交流量", "Submit flow"] }],
  tasks: [
    { id: "re", text: ["实验台：开度 20%、水温 20 °C，接水 10 s，由体积算流量和雷诺数，提交（差 2% 以内），和看到的流态对照。", "Rig: at 20% opening and 20 °C collect water for 10 s, compute the flow and Re from the volume, submit (within 2%) and compare with the regime you see."],
      demo: { scene: "bench", set: { op: 20, T: 20 }, press: ["meas"], steps: [{ set: { re: Math.round(Re_M131(Qof_M131(20), RIG_M131.d, nuW_M131(20))) }, press: ["sub"] }], wait: 1 } },
    { id: "crit", text: ["实验台：慢慢开大阀门，找到色线刚开始抖动的开度，接水算这时的雷诺数，提交（差 5% 以内）。", "Rig: open the valve slowly to the point where the streak just starts to waver, collect water, compute Re there and submit (within 5%)."],
      demo: { scene: "bench", set: { op: Math.ceil(OPC_M131(20)), T: 20 }, press: ["meas"], steps: [{ set: { re: Math.round(Re_M131(Qof_M131(Math.ceil(OPC_M131(20))), RIG_M131.d, nuW_M131(20))) }, press: ["crit"] }], wait: 1 } },
    { id: "temp", text: ["实验台：开度不变，把水温从 10 °C 升到 40 °C，看流态怎样变；色线在哪个温度开始抖？（看到层流变过渡即算完成）", "Rig: keep the opening and raise the water from 10 °C to 40 °C; how does the regime change, and at what temperature does the streak start to waver? (Done when you see laminar turn transitional.)"],
      demo: { scene: "bench", steps: [{ set: { op: 34, T: 10 } }, { set: { T: 40 } }], wait: 1 } },
    { id: "cool", robot: true, text: ["液冷回路：求 Re = 4000 时的流量，提交（不小于它，且大不超过 3%）。", "Cooling loop: find the flow at Re = 4000 and submit (not below it, at most 3% above)."],
      demo: { scene: "robot", set: { qc: Math.ceil(QCOOL_M131 * 100) / 100 }, press: ["qsub"], wait: 1 } },
    { id: "tap", text: ["水龙头：算雷诺数，提交（差 2% 以内）。", "Tap: compute Re and submit (within 2%)."],
      demo: { scene: "life", set: { re: Math.round(RETAP_M131) }, press: ["sub"], wait: 1 } },
  ],
  think: ["为什么雷诺数能把流速、管径和黏度合成一个判据？上临界雷诺数为什么不稳定（与入口扰动有关）？血管里的血液大多是层流还是湍流？", "Why can Re combine velocity, diameter and viscosity into one criterion? Why is the upper critical Re unreliable (it depends on inlet disturbances)? Is blood flow in vessels mostly laminar or turbulent?"],

  reset(api, s) { s.msg = s.msg || ""; s.lastT = s.lastT || api.p.T; s.lastReg = regime_M131(Re_M131(Qof_M131(api.p.op), RIG_M131.d, nuW_M131(api.p.T))); },
  change(api, s, pid) {
    s.msg = ""; const p = api.p;
    if (api.scene === "bench" && (pid === "T" || pid === "op")) { const reg = regime_M131(Re_M131(Qof_M131(p.op), RIG_M131.d, nuW_M131(p.T)));
      if (pid === "T" && TEMP_M131.prevReg === 0 && reg === 1 && p.T > TEMP_M131.prevT) { api.done("temp"); TEMP_M131.msg = api.T(`到 ${p.T} °C 黏度降到 ${(nuW_M131(p.T) * 1e6).toFixed(3)}×10⁻⁶ m²/s，Re = ${Re_M131(Qof_M131(p.op), RIG_M131.d, nuW_M131(p.T)).toFixed(0)}，色线开始抖。`, `At ${p.T} °C viscosity falls to ${(nuW_M131(p.T) * 1e6).toFixed(3)}×10⁻⁶ m²/s, Re = ${Re_M131(Qof_M131(p.op), RIG_M131.d, nuW_M131(p.T)).toFixed(0)}: the streak starts to waver.`); }
      TEMP_M131.prevReg = reg; TEMP_M131.prevT = p.T; }
  },
  action(id, api, s) {
    const p = api.p, sc = api.scene; TEMP_M131.msg = "";
    if (id === "meas" && sc === "bench") { const Q = Qof_M131(p.op); MEAS_M131.V = Q * 10 * 1e6 * (1 + (rnd_M131() - 0.5) * 0.01); MEAS_M131.op = p.op; MEAS_M131.T = p.T; s.msg = api.T(`10 s 接水 ${MEAS_M131.V.toFixed(1)} mL。`, `${MEAS_M131.V.toFixed(1)} mL in 10 s.`); }
    if ((id === "sub" || id === "crit") && sc === "bench") { if (MEAS_M131.op !== p.op || MEAS_M131.T !== p.T) { s.msg = api.T("先在这个开度、水温下接水测流量。", "Collect water at this opening and temperature first."); return; }
      const ReM = Re_M131(MEAS_M131.V * 1e-7, RIG_M131.d, nuW_M131(p.T));
      if (id === "sub") { if (p.op !== 20 || p.T !== 20) { s.msg = api.T("任务 1 用开度 20%、20 °C。", "Task 1 uses 20% and 20 °C."); return; } if (Math.abs(p.re / ReM - 1) <= 0.02) { api.done("re"); s.msg = api.T(`对了：Re ≈ ${ReM.toFixed(0)}，${RN_M131[regime_M131(ReM)]}。`, `Correct: Re ≈ ${ReM.toFixed(0)}, ${RNE_M131[regime_M131(ReM)]}.`); } else s.msg = api.T("不对：Q = V/t，Re = 4Q/(πdν)，注意单位换成 m³/s、m。", "Not right: Q = V/t, Re = 4Q/(πdν), in m³/s and m."); }
      else { const Rt = Re_M131(Qof_M131(p.op), RIG_M131.d, nuW_M131(p.T)), onset = regime_M131(Rt) === 1 && Rt < RIG_M131.Rec * 1.06;
        if (!onset) { s.msg = regime_M131(Rt) === 0 ? api.T("色线还是直的，再开大一点。", "The streak is still straight: open a little more.") : api.T("已经抖得厉害了，往回关一点，找刚开始抖的位置。", "It is wavering a lot: close a little and find where it just starts."); return; }
        if (Math.abs(p.re / ReM - 1) <= 0.02) { api.done("crit"); s.msg = api.T(`对了：下临界雷诺数约 ${ReM.toFixed(0)}（本台 ${RIG_M131.Rec}）。`, `Correct: lower critical Re about ${ReM.toFixed(0)} (rig ${RIG_M131.Rec}).`); } else s.msg = api.T("由这次接水的体积重新算一下。", "Recompute from this collected volume."); } }
    if (id === "qsub" && sc === "robot") { if (p.qc >= QCOOL_M131 && p.qc <= QCOOL_M131 * 1.03) { api.done("cool"); s.msg = api.T(`对了：≥ ${QCOOL_M131.toFixed(2)} L/min（现在 1 L/min 时 Re = ${Re_M131(1 / 60000, 0.006, 3e-6).toFixed(0)}）。`, `Correct: ≥ ${QCOOL_M131.toFixed(2)} L/min (at 1 L/min Re = ${Re_M131(1 / 60000, 0.006, 3e-6).toFixed(0)}).`); } else s.msg = p.qc < QCOOL_M131 ? api.T("还不到湍流。", "Not yet turbulent.") : api.T("够了，但泵更费电。", "Enough, but the pump works harder than needed."); }
    if (id === "sub" && sc === "life") { if (Math.abs(p.re / RETAP_M131 - 1) <= 0.02) { api.done("tap"); s.msg = api.T(`对了：Re ≈ ${RETAP_M131.toFixed(0)}，湍流——水柱表面看着光，是因为出口有整流网。`, `Correct: Re ≈ ${RETAP_M131.toFixed(0)}, turbulent; the jet looks smooth only because of the aerator screen.`); } else s.msg = api.T("不对：6 L/min = 1×10⁻⁴ m³/s。", "Not right: 6 L/min = 1×10⁻⁴ m³/s."); }
  },
  results(api) { const p = api.p, Q = Qof_M131(p.op), nu = nuW_M131(p.T), Rt = Re_M131(Q, RIG_M131.d, nu); return { op: String(p.op), T: String(p.T), V: MEAS_M131.V ? MEAS_M131.V.toFixed(1) : "", nu: (nu * 1e6).toFixed(4), Re: Rt.toFixed(0), reg: RN_M131[regime_M131(Rt)], qc: QCOOL_M131.toFixed(2), ret: RETAP_M131.toFixed(0) }; },
  readouts(api, s) {
    const p = api.p, sc = api.scene, f = api.fmt, rows = [];
    if (sc === "bench") { const nu = nuW_M131(p.T), Rt = Re_M131(Qof_M131(p.op), RIG_M131.d, nu); rows.push([["运动黏度", "Kinematic viscosity"], `${f(nu * 1e6, 4)}×10⁻⁶ m²/s`], [["接水体积（10 s）", "Volume in 10 s"], MEAS_M131.op === p.op && MEAS_M131.T === p.T ? `${f(MEAS_M131.V, 1)} mL` : api.T("未测", "not measured")], [["看到的流态", "Regime seen"], api.T(RN_M131[regime_M131(Rt)], RNE_M131[regime_M131(Rt)])]); }
    if (sc === "robot") rows.push([["现在 1 L/min 的 Re", "Re at the present 1 L/min"], f(Re_M131(1 / 60000, 0.006, 3e-6), 0)]);
    if (sc === "life") rows.push([["出水口 / 流量 / 水温", "Outlet / flow / temperature"], "12 mm / 6 L/min / 20 °C"]);
    const m = s.msg || TEMP_M131.msg; if (m) rows.push([["提示", "Note"], m]);
    return rows;
  },
  draw(api) {
    const { w, h } = api, css = api.css, p = api.p, sc = api.scene, ctx = api.ctx, t = performance.now() / 1000;
    let Re = 0; if (sc === "bench") Re = Re_M131(Qof_M131(p.op), RIG_M131.d, nuW_M131(p.T)); if (sc === "robot") Re = Re_M131(1 / 60000, 0.006, 3e-6); if (sc === "life") Re = RETAP_M131;
    const x0 = w * 0.06, x1 = w * 0.94, yc = h * 0.42, R = h * 0.12, reg = regime_M131(Re);
    api.rect(x0, yc - R, x1 - x0, 2 * R, "rgba(120,170,220,0.18)", css("--muted"));
    api.rect(x0 - 14, yc - 3, 14, 6, css("--muted")); api.label(api.T("墨水针", "dye needle"), x0 - 10, yc - R - 8, css("--muted"), 11);
    const v = 0.2 + Math.min(1, Re / 6000) * 0.8;
    if (reg === 0) api.line(x0, yc, x1, yc, "#c62828", 2.5);
    else if (reg === 1) { const amp = (Re - RIG_M131.Rec) / (RIG_M131.Ret - RIG_M131.Rec); ctx.strokeStyle = "#c62828"; ctx.lineWidth = 2.5; ctx.beginPath();
      for (let x = x0; x <= x1; x += 3) { const u = (x - x0) / (x1 - x0), burst = 0.5 + 0.5 * Math.sin(2.1 * (u * 6 - t * v * 3)), a = R * 0.9 * Math.min(1, (0.08 + amp) * u * 1.6) * burst; const y = yc + a * Math.sin(u * 40 - t * 9 * v); if (x === x0) ctx.moveTo(x, y); else ctx.lineTo(x, y); } ctx.stroke(); }
    else { api.line(x0, yc, x0 + (x1 - x0) * 0.08, yc, "#c62828", 2.5); for (let k = 0; k < 900; k++) { const u = ((k * 0.6180339) % 1), x = x0 + (x1 - x0) * (0.08 + 0.92 * u), spread = Math.min(1, u * 6), ph = Math.sin(k * 12.9898 + t * 3) * 43758.5453, y = yc + R * 0.95 * spread * (2 * (ph - Math.floor(ph)) - 1); ctx.fillStyle = `rgba(198,40,40,${0.55 - 0.35 * spread})`; ctx.fillRect(x, y, 2.2, 2.2); } }
    api.label(api.T(`Re = ${Re.toFixed(0)}：${RN_M131[reg]}`, `Re = ${Re.toFixed(0)}: ${RNE_M131[reg]}`), x0, h * 0.14, css("--ink"), 15);
    const o = api.plot(w * 0.1, h * 0.66, w * 0.8, h * 0.06, [], { xmin: 0, xmax: 8000, ymin: 0, ymax: 1, xlabel: "Re" });
    api.rect(o.X(0), o.Y(1), o.X(RIG_M131.Rec) - o.X(0), o.Y(0) - o.Y(1), "rgba(46,160,67,0.3)"); api.rect(o.X(RIG_M131.Rec), o.Y(1), o.X(RIG_M131.Ret) - o.X(RIG_M131.Rec), o.Y(0) - o.Y(1), "rgba(255,193,7,0.35)"); api.rect(o.X(RIG_M131.Ret), o.Y(1), o.X(8000) - o.X(RIG_M131.Ret), o.Y(0) - o.Y(1), "rgba(214,39,40,0.25)");
    api.line(o.X(Math.min(8000, Re)), o.Y(1) - 6, o.X(Math.min(8000, Re)), o.Y(0) + 6, css("--ink"), 2);
    api.label(api.T("层流", "laminar"), o.X(1000), o.Y(1) - 8, css("--muted"), 11, "center"); api.label(api.T("过渡", "transition"), o.X(3150), o.Y(1) - 8, css("--muted"), 11, "center"); api.label(api.T("湍流", "turbulent"), o.X(6000), o.Y(1) - 8, css("--muted"), 11, "center");
  },
});
