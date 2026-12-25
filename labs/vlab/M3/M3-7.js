// M3-7 第一部分 轴系结构设计（设计性，第 207 轮新写；第二部分“轴的结构设计核对”取自《机械设计》33.2）。
// AGV 驱动轮减速器输出轴：P = 0.75 kW、n = 60 r/min；斜齿轮分度圆 d = 200 mm、β = 15°、αn = 20°，装在两轴承中间（跨距 120 mm）；
//   驱动轮装在轴伸端（离右轴承 60 mm），地面反力 3000 N（示例值）。Ft = 2T/d，Fr = Ft·tanαn/cosβ，Fa = Ft·tanβ（轴向力由右轴承承受）。
// 最小轴径 d ≥ A0·(P/n)^{1/3}，45 钢 A0 = 112，有一个键槽加大 5%。轴承：P = fp·Fr（Fa/Fr ≤ e 时），fp = 1.2，要求 20 000 h。
// 支承方式：两端固定适合跨距短、温升小的轴（热伸长小于可调的轴向间隙，这里按 0.2 mm）；长轴或温升大用一端固定一端游动。钢 α = 11.5×10⁻⁶ /°C。
// 候选轴承 C、C0 为示例值（与常见样本同量级）。
const SH_M37 = (() => { const P = 0.75, n = 60, T = 9550 * P / n, d = 0.2, b = 15 * Math.PI / 180, an = 20 * Math.PI / 180;
  const Ft = 2 * T / d, Fr = Ft * Math.tan(an) / Math.cos(b), Fa = Ft * Math.tan(b), W = 3000, L = 0.12, a = 0.06, c = 0.06;
  const RBy = -(W * (L + c) - Fr * a + Fa * d / 2) / L, RAy = Fr - W - RBy, RAz = Ft / 2, RBz = Ft / 2;
  return { P, n, T, Ft, Fr, Fa, RA: Math.hypot(RAy, RAz), RB: Math.hypot(RBy, RBz), dmin: 112 * Math.cbrt(P / n) * 1.05 }; })();
const BRG_M37 = [["6206", 30, 19.5, 11.3], ["6207", 35, 25.5, 15.3], ["6307", 35, 33.2, 19.0], ["6208", 40, 29.5, 18.0], ["6308", 40, 40.8, 24.0]];
function life_M37(k) { const [nm, bore, C, C0] = BRG_M37[k], P = 1.2 * SH_M37.RB; return { nm, bore, C, C0, P, Lh: 1e6 / (60 * SH_M37.n) * (C * 1000 / P) ** 3 }; }
const PICK_M37 = [0, 1, 2, 3, 4].filter((k) => BRG_M37[k][1] >= SH_M37.dmin + 5 && life_M37(k).Lh >= 20000).sort((a, b) => BRG_M37[a][2] - BRG_M37[b][2])[0];
const SCN_M37 = { robot: { L: 120, dT: 30 }, life: { L: 1200, dT: 40 } };
const elong_M37 = (sc) => 11.5e-6 * SCN_M37[sc].L * SCN_M37[sc].dT;
const tried_M37 = [];

WQ.lab({
  title: ["M3-7 第一部分 轴系结构设计（设计）", "M3-7 Part 1 Designing a shaft system (design)"],
  goal: ["给 AGV 驱动轮减速器输出轴做轴系设计：受力分析、估算最小轴径、选轴承、定支承方式；再到第二部分核对结构。",
         "Design the output-shaft system of an AGV wheel gearbox: load analysis, minimum diameter, bearing choice and support arrangement; then check the layout in Part 2."],
  scenes: [
    { id: "robot", robot: true, name: ["AGV 驱动轮输出轴", "AGV wheel output shaft"], hide: [],
      problem: { title: ["机器人问题：AGV 驱动轮的轴怎么定", "Robot problem: sizing an AGV wheel shaft"],
                 text: ["电机经减速器带驱动轮，输出轴传 0.75 kW、60 r/min。斜齿轮（d 200 mm、β 15°）在两轴承中间，跨距 120 mm；驱动轮装在轴伸端，离右轴承 60 mm，地面反力 3000 N。工作温升约 30 °C。", "A motor drives the wheel through a gearbox; the output shaft carries 0.75 kW at 60 r/min. A helical gear (d 200 mm, β 15°) sits midway between bearings 120 mm apart; the wheel is overhung 60 mm beyond the right bearing with a 3000 N ground reaction. Temperature rise about 30 °C."] } },
    { id: "life", name: ["输送带滚筒长轴", "Long conveyor drum shaft"], hide: ["din", "k"],
      problem: { title: ["生活中的例子：超市收银台输送带的滚筒", "Everyday example: a checkout conveyor drum"],
                 text: ["滚筒轴两轴承相距 1200 mm，夏天晒着工作温升约 40 °C。两端固定行不行？", "The drum shaft's bearings are 1200 mm apart and it warms about 40 °C in summer sun. Can both ends be fixed?"] } },
  ],
  params: [
    { id: "din", name: ["你算出的最小轴径", "Your minimum diameter"], min: 10, max: 60, step: 0.1, value: 10, unit: "mm", digits: 1 },
    { id: "k", name: ["轴承：0 6206 / 1 6207 / 2 6307 / 3 6208 / 4 6308", "Bearing: 0 6206 / 1 6207 / 2 6307 / 3 6208 / 4 6308"], min: 0, max: 4, step: 1, value: 0, unit: "", digits: 0 },
    { id: "arr", name: ["支承方式：0 两端固定 / 1 一端固定一端游动", "Supports: 0 both ends fixed / 1 fixed–floating"], min: 0, max: 1, step: 1, value: 1, unit: "", digits: 0 },
  ],
  buttons: [{ id: "dsub", name: ["提交轴径", "Submit diameter"], primary: true }, { id: "bsub", name: ["提交轴承", "Submit bearing"] }, { id: "asub", name: ["提交支承方式", "Submit supports"] }],
  tasks: [
    { id: "dmin", robot: true, text: ["算转矩和最小轴径（A0 = 112，键槽加大 5%），提交（相差 2% 以内）。", "Compute the torque and minimum diameter (A0 = 112, +5% for the keyway) and submit (within 2%)."],
      demo: { scene: "robot", set: { din: +SH_M37.dmin.toFixed(1) }, press: ["dsub"], wait: 1 } },
    { id: "bear", robot: true, text: ["求齿轮三个分力和两轴承的支反力，对受力大的轴承选型：内径要比最小轴径大至少 5 mm（轴肩、轴颈），寿命 ≥ 20 000 h，C 尽量小。提交。", "Find the three gear force components and both bearing reactions; for the more loaded bearing choose one whose bore exceeds the minimum diameter by at least 5 mm, with life ≥ 20,000 h and the smallest C. Submit."],
      demo: { scene: "robot", set: { k: PICK_M37 }, press: ["bsub"], wait: 1 } },
    { id: "arrR", robot: true, text: ["AGV 输出轴：算热伸长，和 0.2 mm 比，定支承方式，提交。", "AGV shaft: compute the thermal elongation, compare with 0.2 mm, choose the supports and submit."],
      demo: { scene: "robot", set: { arr: 0 }, press: ["asub"], wait: 1 } },
    { id: "arrL", text: ["输送带滚筒：同样判断支承方式，提交。", "Conveyor drum: decide the supports the same way and submit."],
      demo: { scene: "life", set: { arr: 1 }, press: ["asub"], wait: 1 } },
  ],
  think: ["轴伸端的驱动轮为什么让右轴承受力比左轴承大得多？轴向力该让哪个轴承承受？如果把驱动轮挪到两轴承之间，轴系会有什么变化？", "Why does the overhung wheel load the right bearing far more than the left? Which bearing should take the axial force? What changes if the wheel moves between the bearings?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p, sc = api.scene;
    if (id === "dsub" && sc === "robot") { if (Math.abs(p.din / SH_M37.dmin - 1) <= 0.02) { api.done("dmin"); s.msg = api.T(`对了：T = ${SH_M37.T.toFixed(1)} N·m，d ≥ ${SH_M37.dmin.toFixed(1)} mm。`, `Correct: T = ${SH_M37.T.toFixed(1)} N·m, d ≥ ${SH_M37.dmin.toFixed(1)} mm.`); } else s.msg = api.T("不对：d ≥ A0(P/n)^{1/3} × 1.05。", "Not quite: d ≥ A0(P/n)^{1/3} × 1.05."); }
    if (id === "bsub" && sc === "robot") { const r = life_M37(p.k); tried_M37.push(p.k);
      if (p.k === PICK_M37) { api.done("bear"); s.msg = api.T(`对了：${r.nm}，寿命 ${r.Lh.toFixed(0)} h。`, `Correct: ${r.nm}, ${r.Lh.toFixed(0)} h.`); }
      else s.msg = r.bore < SH_M37.dmin + 5 ? api.T("内径太小，装不上轴颈。", "Bore too small for the journal.") : r.Lh < 20000 ? api.T("寿命不够。", "Life too short.") : api.T("够了，但有 C 更小的。", "Enough, but a smaller C works."); }
    if (id === "asub") { const need = elong_M37(sc) > 0.2 ? 1 : 0;
      if (p.arr === need) { api.done(sc === "robot" ? "arrR" : "arrL"); s.msg = api.T(`对了：热伸长 ${elong_M37(sc).toFixed(3)} mm。`, `Correct: elongation ${elong_M37(sc).toFixed(3)} mm.`); } else s.msg = api.T("不对：比较热伸长和可调的轴向间隙。", "Not quite: compare the elongation with the adjustable end play."); }
  },
  results(api) { const o = {}; if (api.scene === "robot") { o.T = SH_M37.T.toFixed(1); o.Ft = SH_M37.Ft.toFixed(0); o.Fr = SH_M37.Fr.toFixed(0); o.Fa = SH_M37.Fa.toFixed(0); o.RA = SH_M37.RA.toFixed(0); o.RB = SH_M37.RB.toFixed(0);
    [0, 1, 2, 3, 4].forEach((k) => { const r = life_M37(k); o[`n${k + 1}`] = r.nm; o[`d${k + 1}`] = String(r.bore); o[`C${k + 1}`] = r.C.toFixed(1); o[`L${k + 1}`] = r.Lh.toFixed(0); }); } return o; },
  readouts(api, s) {
    const p = api.p, f = api.fmt, rows = [];
    if (api.scene === "robot") { const r = life_M37(p.k); rows.push([["支反力 RA / RB（合成）", "Reactions RA / RB"], `${f(SH_M37.RA, 0)} / ${f(SH_M37.RB, 0)} N`], [["轴承 内径 / C / C0", "Bearing bore / C / C0"], `${r.nm}：${r.bore} mm / ${r.C} / ${r.C0} kN（示例值）`], [["跨距 / 温升", "Span / temperature rise"], "120 mm / 30 °C"]); }
    else rows.push([["跨距 / 温升", "Span / temperature rise"], "1200 mm / 40 °C"]);
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api) {
    const { w, h } = api, css = api.css, sc = api.scene, p = api.p;
    const x0 = w * 0.12, y0 = h * 0.5, k = sc === "robot" ? w * 0.6 / 180 : w * 0.7 / 1200, L = sc === "robot" ? 120 : 1200;
    api.line(x0 - 10, y0, x0 + (sc === "robot" ? 190 : 1210) * k, y0, css("--ink"), 8);
    const brg = (x, fixed) => { api.rect(x - 12, y0 - 22, 24, 44, fixed ? "#ffb74d" : "#e0e0e0", css("--ink"), 3); api.label(fixed ? api.T("固定", "fixed") : api.T("游动", "floating"), x, y0 + 40, css("--muted"), 10, "center"); };
    brg(x0, true); brg(x0 + L * k, p.arr === 0);
    if (sc === "robot") { api.rect(x0 + 60 * k - 10, y0 - 50, 20, 100, "#90caf9", css("--ink"), 2); api.rect(x0 + 180 * k - 14, y0 - 60, 28, 120, "#424242", css("--ink"), 6);
      api.arrow(x0 + 180 * k, y0 + 110, x0 + 180 * k, y0 + 62, css("--red"), 3); api.label("3000 N", x0 + 180 * k + 6, y0 + 100, css("--red"), 11);
      api.label(`Ft ${SH_M37.Ft.toFixed(0)} N · Fr ${SH_M37.Fr.toFixed(0)} N · Fa ${SH_M37.Fa.toFixed(0)} N`, x0, h * 0.12, css("--muted"), 12); }
    else { api.rect(x0 + 40, y0 - 40, (L - 80) * k, 80, "#cfd8dc", css("--ink"), 6); }
    api.label(api.T(`热伸长 ${elong_M37(sc).toFixed(3)} mm`, `elongation ${elong_M37(sc).toFixed(3)} mm`), x0, h * 0.9, css("--muted"), 12);
  },
});
