// M11-5 隔振设计（设计性，第 207 轮新写）。力传递率（也等于位移传递率）T = √[1 + (2ζr)²]/√[(1 − r²)² + (2ζr)²]，r = f/fn；r > √2 才开始隔振。
// 设备：空压机 120 kg、1500 r/min（25 Hz），装在 4 个橡胶隔振器上。隔振器样本刚度（示例值）30、60、90、150 kN/m，阻尼比可选 0.05、0.10、0.15、0.20。
// 要求：工作频率处 T ≤ 0.12；启动经过共振时 T ≤ 6（共振处 T ≈ √(1 + 4ζ²)/(2ζ)）。静变形 δ = mg/k总，fn = √(g/δ)/(2π)。
// 机器人视觉工位：地面振动 10 Hz，要求传递率 ≤ 0.2（ζ = 0.05）。空调外机：40 kg、压缩机 900 r/min（15 Hz），4 个橡胶脚垫，ζ = 0.08，要求 T ≤ 0.25。
const KS_M115 = [30, 60, 90, 150], ZS_M115 = [0.05, 0.1, 0.15, 0.2], CMP_M115 = { m: 120, f: 25 };
const T_M115 = (r, z) => Math.sqrt(1 + (2 * z * r) ** 2) / Math.sqrt((1 - r * r) ** 2 + (2 * z * r) ** 2);
const fn_M115 = (kTot, m) => Math.sqrt(kTot / m) / (2 * Math.PI);
const Tres_M115 = (z) => { let mx = 0; for (let r = 0.5; r <= 1.5; r += 0.0005) mx = Math.max(mx, T_M115(r, z)); return mx; };
const KOK_M115 = [...KS_M115].reverse().find((k) => T_M115(CMP_M115.f / fn_M115(4 * k * 1000, CMP_M115.m), 0.05) <= 0.12);
const ZOK_M115 = ZS_M115.filter((z) => T_M115(CMP_M115.f / fn_M115(4 * KOK_M115 * 1000, CMP_M115.m), z) <= 0.12 && Tres_M115(z) <= 6);
const rFor_M115 = (Tt, z) => { let lo = 1.5, hi = 50; for (let i = 0; i < 80; i++) { const m = (lo + hi) / 2; if (T_M115(m, z) > Tt) lo = m; else hi = m; } return hi; };
const DEL_M115 = (() => { const fnMax = 10 / rFor_M115(0.2, 0.05); return 9.81 / (2 * Math.PI * fnMax) ** 2 * 1000; })();
const KF_M115 = (() => { const fnMax = 15 / rFor_M115(0.25, 0.08); return 40 * (2 * Math.PI * fnMax) ** 2 / 4 / 1000; })();

WQ.lab({
  title: ["M11-5 隔振设计（设计）", "M11-5 Vibration isolation design (design)"],
  goal: ["给空压机选隔振器刚度和阻尼，兼顾工作频率的隔振效果和启动过共振；给机器人视觉工位定隔振器静变形；给空调外机选脚垫。",
         "Choose isolator stiffness and damping for a compressor, balancing isolation at running speed against the resonance passed at start-up; set the static deflection for a robot vision station; choose feet for an air-conditioner outdoor unit."],
  scenes: [
    { id: "bench", name: ["空压机隔振", "Isolating a compressor"], hide: ["del", "kf"],
      problem: { title: ["实验台：空压机一开，整层楼都在抖", "Test rig: start the compressor and the whole floor shakes"],
                 text: ["空压机 120 kg、1500 r/min，装 4 个橡胶隔振器。要求工作时传到地面的力不超过 12%（T ≤ 0.12），启动经过共振时 T ≤ 6。先选刚度（尽量硬，静变形小、更稳），再选阻尼。", "A 120 kg compressor at 1500 r/min on four rubber isolators. At running speed no more than 12% of the force may reach the floor (T ≤ 0.12), and passing resonance at start-up T ≤ 6. Choose stiffness first (as stiff as possible: less static deflection, steadier), then damping."] } },
    { id: "robot", robot: true, name: ["机器人视觉工位", "Robot vision station"], hide: ["k", "z", "kf"],
      problem: { title: ["机器人问题：相机拍的图总有点糊", "Robot problem: the camera images are always a little blurred"],
                 text: ["机器人视觉检测工位旁边有冲床，地面振动约 10 Hz。要让传到相机支架的振动不超过 20%（ζ = 0.05），隔振器的静变形至少要多大？", "A press beside the robot vision station shakes the floor at about 10 Hz. To pass no more than 20% to the camera stand (ζ = 0.05), what is the least static deflection of the isolators?"] } },
    { id: "life", name: ["空调外机脚垫", "Air-conditioner feet"], hide: ["k", "z", "del"],
      problem: { title: ["生活中的例子：空调外机让墙嗡嗡响", "Everyday example: the outdoor unit makes the wall hum"],
                 text: ["空调外机 40 kg，压缩机 900 r/min，4 个橡胶脚垫（ζ = 0.08）。要让传到支架的力不超过 25%，每个脚垫刚度最大多少？", "A 40 kg outdoor unit, compressor at 900 r/min, four rubber feet (ζ = 0.08). To pass no more than 25% of the force to the bracket, what is the largest stiffness per foot?"] } },
  ],
  params: [
    { id: "k", name: ["每个隔振器刚度：0 30 / 1 60 / 2 90 / 3 150 kN/m", "Isolator stiffness: 0 30 / 1 60 / 2 90 / 3 150 kN/m"], min: 0, max: 3, step: 1, value: 3, unit: "", digits: 0 },
    { id: "z", name: ["阻尼比：0 0.05 / 1 0.10 / 2 0.15 / 3 0.20", "Damping: 0 0.05 / 1 0.10 / 2 0.15 / 3 0.20"], min: 0, max: 3, step: 1, value: 0, unit: "", digits: 0 },
    { id: "del", name: ["你算出的最小静变形", "Your least static deflection"], min: 0, max: 50, step: 0.1, value: 0, unit: "mm", digits: 1 },
    { id: "kf", name: ["你算出的每个脚垫最大刚度", "Your largest stiffness per foot"], min: 0, max: 100, step: 0.1, value: 0, unit: "kN/m", digits: 1 },
  ],
  buttons: [{ id: "ksub", name: ["提交刚度", "Submit stiffness"], primary: true }, { id: "zsub", name: ["提交阻尼", "Submit damping"] }, { id: "sub", name: ["提交", "Submit"] }],
  tasks: [
    { id: "stiff", text: ["空压机（先按 ζ = 0.05）：选满足 T ≤ 0.12 的最硬的隔振器，提交。", "Compressor (take ζ = 0.05 first): choose the stiffest isolator meeting T ≤ 0.12 and submit."],
      demo: { scene: "bench", set: { k: KS_M115.indexOf(KOK_M115), z: 0 }, press: ["ksub"], wait: 1 } },
    { id: "damp", text: ["空压机：刚度定好后选阻尼，同时满足工作时 T ≤ 0.12 和启动共振 T ≤ 6，提交。阻尼大了为什么工作时隔振反而变差？", "Compressor: with that stiffness choose damping meeting both T ≤ 0.12 running and T ≤ 6 at resonance, and submit. Why does more damping worsen isolation at running speed?"],
      demo: { scene: "bench", set: { k: KS_M115.indexOf(KOK_M115), z: ZS_M115.indexOf(ZOK_M115[0]) }, press: ["zsub"], wait: 1 } },
    { id: "cam", robot: true, text: ["视觉工位：求满足 T ≤ 0.2 的最小静变形，提交（不小于它，且大不超过 3%）。", "Vision station: find the least static deflection giving T ≤ 0.2 and submit (not below it, at most 3% above)."],
      demo: { scene: "robot", set: { del: Math.ceil(DEL_M115 * 10) / 10 }, press: ["sub"], wait: 1 } },
    { id: "ac", text: ["空调外机：求每个脚垫的最大刚度，提交（不超过它，且小不超过 3%）。", "Outdoor unit: find the largest stiffness per foot and submit (not above it, at most 3% below)."],
      demo: { scene: "life", set: { kf: Math.floor(KF_M115 * 10) / 10 }, press: ["sub"], wait: 1 } },
  ],
  think: ["为什么隔振器越软隔振越好，却不能无限软？阻尼对共振区和隔振区的作用为什么相反？精密设备常用空气弹簧，好在哪里？", "Why is a softer isolator better, yet cannot be infinitely soft? Why does damping act oppositely at resonance and in the isolation range? What makes air springs popular for precision equipment?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p, sc = api.scene, k = KS_M115[p.k], z = ZS_M115[p.z], fn = fn_M115(4 * k * 1000, CMP_M115.m), T = T_M115(CMP_M115.f / fn, z);
    if (id === "ksub" && sc === "bench") { const T5 = T_M115(CMP_M115.f / fn, 0.05); if (k === KOK_M115) { api.done("stiff"); s.msg = api.T(`对了：${k} kN/m，fn = ${fn.toFixed(2)} Hz，T = ${T5.toFixed(3)}。`, `Correct: ${k} kN/m, fn = ${fn.toFixed(2)} Hz, T = ${T5.toFixed(3)}.`); } else s.msg = T5 > 0.12 ? api.T("太硬，隔振不够。", "Too stiff: not enough isolation.") : api.T("够了，但还有更硬也满足的。", "It works, but a stiffer one does too."); }
    if (id === "zsub" && sc === "bench") { if (k !== KOK_M115) { s.msg = api.T("先把刚度选对。", "Choose the stiffness first."); return; } const Tr = Tres_M115(z); if (ZOK_M115.includes(z)) { api.done("damp"); s.msg = api.T(`对了：ζ = ${z}，工作 T = ${T.toFixed(3)}，共振 T = ${Tr.toFixed(1)}。`, `Correct: ζ = ${z}, running T = ${T.toFixed(3)}, resonance T = ${Tr.toFixed(1)}.`); } else s.msg = Tr > 6 ? api.T(`启动过共振 T = ${Tr.toFixed(1)}，太大。`, `start-up resonance T = ${Tr.toFixed(1)}, too high.`) : api.T(`工作时 T = ${T.toFixed(3)}，超过 0.12。`, `running T = ${T.toFixed(3)}, above 0.12.`); }
    if (id === "sub" && sc === "robot") { if (p.del >= DEL_M115 && p.del <= DEL_M115 * 1.03) { api.done("cam"); s.msg = api.T(`对了：δ ≥ ${DEL_M115.toFixed(1)} mm（fn ≤ ${(10 / rFor_M115(0.2, 0.05)).toFixed(2)} Hz）。`, `Correct: δ ≥ ${DEL_M115.toFixed(1)} mm (fn ≤ ${(10 / rFor_M115(0.2, 0.05)).toFixed(2)} Hz).`); } else s.msg = p.del < DEL_M115 ? api.T("太硬，隔振不够。", "Too stiff.") : api.T("够了，但太软不稳。", "Enough, but too soft to be steady."); }
    if (id === "sub" && sc === "life") { if (p.kf <= KF_M115 && p.kf >= KF_M115 * 0.97) { api.done("ac"); s.msg = api.T(`对了：每个 ≤ ${KF_M115.toFixed(1)} kN/m。`, `Correct: ≤ ${KF_M115.toFixed(1)} kN/m each.`); } else s.msg = p.kf > KF_M115 ? api.T("太硬。", "Too stiff.") : api.T("够了，但还能更硬一点。", "It works; it could be a little stiffer."); }
  },
  results(api) { const p = api.p, k = KS_M115[p.k], z = ZS_M115[p.z], fn = fn_M115(4 * k * 1000, CMP_M115.m); return { k: String(k), z: String(z), fn: fn.toFixed(2), r: (CMP_M115.f / fn).toFixed(2), T: T_M115(CMP_M115.f / fn, z).toFixed(3), Tr: Tres_M115(z).toFixed(1), d: (CMP_M115.m * 9.81 / (4 * k * 1000) * 1000).toFixed(1) }; },
  readouts(api, s) {
    const p = api.p, sc = api.scene, f = api.fmt, rows = [];
    if (sc === "bench") { const k = KS_M115[p.k], z = ZS_M115[p.z], fn = fn_M115(4 * k * 1000, CMP_M115.m); rows.push([["固有频率 / 频率比", "fn / ratio"], `${f(fn, 2)} Hz / ${f(CMP_M115.f / fn, 2)}`], [["工作时传递率", "Running transmissibility"], f(T_M115(CMP_M115.f / fn, z), 3)], [["启动过共振的传递率", "Start-up resonance"], f(Tres_M115(z), 1)], [["静变形", "Static deflection"], `${f(CMP_M115.m * 9.81 / (4 * k * 1000) * 1000, 1)} mm`]); }
    if (sc === "robot") rows.push([["地面振动 / ζ / 要求", "Floor / ζ / requirement"], "10 Hz / 0.05 / T ≤ 0.2"]);
    if (sc === "life") rows.push([["质量 / 转速 / ζ / 要求", "Mass / speed / ζ / requirement"], "40 kg / 900 r/min / 0.08 / T ≤ 0.25"]);
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api) {
    const { w, h } = api, css = api.css, p = api.p, sc = api.scene, z = sc === "bench" ? ZS_M115[p.z] : sc === "robot" ? 0.05 : 0.08, pts = [];
    for (let r = 0.05; r <= 5; r += 0.01) pts.push([r, Math.log10(Math.max(1e-3, T_M115(r, z)))]);
    const o = api.plot(w * 0.08, h * 0.08, w * 0.88, h * 0.76, [{ pts }], { xmin: 0, xmax: 5, ymin: -2, ymax: 1.5, xlabel: "r = f/fn", ylabel: "lg T" });
    api.line(o.X(Math.SQRT2), o.Y(-2), o.X(Math.SQRT2), o.Y(1.5), css("--muted"), 1); api.label("√2", o.X(Math.SQRT2) + 4, o.Y(1.4), css("--muted"), 11);
    const lim = sc === "bench" ? 0.12 : sc === "robot" ? 0.2 : 0.25; api.line(o.X(0), o.Y(Math.log10(lim)), o.X(5), o.Y(Math.log10(lim)), css("--red"), 1);
    if (sc === "bench") { const fn = fn_M115(4 * KS_M115[p.k] * 1000, CMP_M115.m), r = CMP_M115.f / fn; if (r <= 5) api.circle(o.X(r), o.Y(Math.log10(T_M115(r, z))), 5, css("--red")); api.line(o.X(0), o.Y(Math.log10(6)), o.X(5), o.Y(Math.log10(6)), "#ef6c00", 1); }
  },
});
