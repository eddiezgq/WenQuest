// E2-8 直流稳压电源设计（设计性，第 207 轮新写；桥式整流 + 电容滤波在 CircuitJS 里仿真，看纹波；稳压器按“输入至少比输出高 2 V”的线性稳压器计，判定用解析值）。
// 输出 5 V、1 A（线性稳压器，压差 2 V → 输入最低点要 ≥ 7 V）。变压器次级有效值 6、9、12、15 V，滤波电容 1000、2200、4700、10000 µF；电网 −10% 时也要满足。
//   峰值 U_p = 1.414 U_rms，桥式两管压降 1.4 V，纹波峰峰值 ΔU ≈ I/(2fC)（f = 50 Hz）；最低点 U_min = 0.9 U_p − 1.4 − ΔU，平均 U_avg ≈ U_p − 1.4 − ΔU/2，稳压器发热 (U_avg − 5) × 1 A。
//   可行方案里发热最小：9 V + 4700 µF（低压最低点 7.93 V，发热 5.26 W）。
// 生活：这种线性电源效率只有 5 / 10.26 = 48.7%，手机充电器为什么都用开关电源。
const ticks_E28 = (api, o, xr, yr) => { const mu = api.css("--muted"), g = api.css("--grid");
  for (let x = xr[0]; x <= xr[1] + 1e-9; x += xr[2]) { api.line(o.X(x), o.Y(yr[0]), o.X(x), o.Y(yr[0]) - 4, mu, 1); if (x < xr[1] - 1e-9) api.label(api.fmt(x, xr[3] || 0), o.X(x), o.Y(yr[0]) + 13, mu, 10, "center"); }
  for (let y = yr[0]; y <= yr[1] + 1e-9; y += yr[2]) { api.line(o.X(xr[0]), o.Y(y), o.X(xr[1]), o.Y(y), g, 1); api.label(api.fmt(y, yr[3] || 0), o.X(xr[0]) - 4, o.Y(y) + 3, mu, 10, "right"); } };
const PS_E28 = { vo: 5, io: 1, drop: 2, fl: 50, vd: 1.4, low: 0.9 }, VRS_E28 = [6, 9, 12, 15], CS_E28 = [1000, 2200, 4700, 10000];
const dv_E28 = (c) => PS_E28.io / (2 * PS_E28.fl * c * 1e-6), vmin_E28 = (vr, c) => 1.4142 * vr * PS_E28.low - PS_E28.vd - dv_E28(c), vavg_E28 = (vr, c) => 1.4142 * vr - PS_E28.vd - dv_E28(c) / 2, pdis_E28 = (vr, c) => (vavg_E28(vr, c) - PS_E28.vo) * PS_E28.io;
const OK_E28 = []; VRS_E28.forEach((v) => CS_E28.forEach((c) => { if (vmin_E28(v, c) >= PS_E28.vo + PS_E28.drop) OK_E28.push({ v, c, p: pdis_E28(v, c) }); }));
const BEST_E28 = OK_E28.slice().sort((a, b) => a.p - b.p)[0], EFF_E28 = PS_E28.vo / vavg_E28(BEST_E28.v, BEST_E28.c) * 100, rec_E28 = {}, chk_E28 = {}, buf_E28 = [];
function load_E28(api) { buf_E28.length = 0; const p = api.p, vr = api.scene === "robot" ? VRS_E28[p.vi] : 9, c = api.scene === "bench" ? CS_E28[p.ci] : api.scene === "robot" ? CS_E28[p.ci] : 4700;
  api.load(["$ 1 0.00002 10.2 50 5 50", `v 64 336 64 144 0 1 50 ${(1.4142 * vr).toFixed(3)} 0 0 0.5`, "w 64 144 128 144 0", "w 64 336 192 336 0", "d 128 144 128 64 2 default", "d 128 416 128 144 2 default", "d 192 336 192 64 2 default", "d 192 416 192 336 2 default",
    "w 128 64 192 64 0", "w 192 64 352 64 0", "w 128 416 192 416 0", "w 192 416 352 416 0", `c 352 64 352 416 0 ${c * 1e-6} 0`, "w 352 64 448 64 0", "i 448 64 448 416 0 1", "w 352 416 448 416 0", "g 448 416 448 448 0", "207 448 64 512 64 0 Vdc"].join("\n") + "\n"); }

WQ.lab({
  title: ["E2-8 直流稳压电源设计", "E2-8 DC power supply design"],
  goal: ["在仿真器里看桥式整流、电容滤波后的纹波，验证纹波和电容成反比；为机器人控制器设计一台 5 V、1 A 的线性稳压电源：选变压器电压和滤波电容，电网低 10% 时稳压器仍有足够压差，同时发热最小；最后算这种电源的效率。",
         "Watch the ripple after bridge rectification and capacitor filtering in the simulator and confirm it falls as 1/C; design a 5 V, 1 A linear supply for a robot controller — choose transformer voltage and filter capacitor so the regulator keeps enough headroom at 10% low mains, with the least heat; finally compute the supply's efficiency."],
  view: "circuit",
  circuit: "",
  scenes: [
    { id: "bench", name: ["整流与滤波", "Rectifying and filtering"], hide: ["vi", "pin"],
      problem: { title: ["实验台：电容越大，纹波越小", "Test rig: the bigger the capacitor, the smaller the ripple"],
                 text: ["9 V 变压器、桥式整流、1 A 负载。换不同的滤波电容，记录纹波峰峰值，看是否 ΔU ≈ I/(2fC)。至少记 3 种电容。", "A 9 V transformer, bridge rectifier and 1 A load. Try different filter capacitors, record the peak-to-peak ripple, and check ΔU ≈ I/(2fC). Record at least three capacitors."] } },
    { id: "robot", robot: true, name: ["设计 5 V 电源", "Design the 5 V supply"], hide: ["pin"],
      problem: { title: ["机器人问题：给控制器做一台 5 V、1 A 的电源", "Robot problem: build a 5 V, 1 A supply for the controller"],
                 text: ["线性稳压器压差 2 V，输入最低点要 ≥ 7 V；电网低 10% 时也要满足。变压器次级 6、9、12、15 V，电容 1000、2200、4700、10000 µF。在满足要求的组合里选稳压器发热最小的。", "The linear regulator needs 2 V headroom, so its input must never dip below 7 V, even at 10% low mains. Transformer secondary 6, 9, 12 or 15 V; capacitor 1000, 2200, 4700 or 10000 µF. Among combinations that work, choose the one with least regulator heat."] } },
    { id: "life", name: ["充电器为什么用开关电源", "Why chargers switch"], hide: ["vi", "ci"],
      problem: { title: ["生活中的例子：线性电源一半的电都变成了热", "Everyday example: half a linear supply's power turns into heat"],
                 text: ["按你设计的方案，稳压器输入平均约 10.26 V，输出 5 V、电流相同。效率是百分之几？", "In your design the regulator input averages about 10.26 V, output 5 V, at the same current. What is the efficiency in percent?"] } },
  ],
  params: [
    { id: "vi", name: ["变压器次级：0 6 V / 1 9 V / 2 12 V / 3 15 V", "Secondary: 0 6 V / 1 9 V / 2 12 V / 3 15 V"], min: 0, max: 3, step: 1, value: 0, unit: "", digits: 0 },
    { id: "ci", name: ["滤波电容：0 1000 / 1 2200 / 2 4700 / 3 10000 µF", "Capacitor: 0 1000 / 1 2200 / 2 4700 / 3 10000 µF"], min: 0, max: 3, step: 1, value: 0, unit: "", digits: 0 },
    { id: "pin", name: ["你算出的效率", "Your efficiency"], min: 0, max: 100, step: 0.1, value: 0, unit: "%", digits: 1 },
  ],
  buttons: [{ id: "rec", name: ["记录纹波", "Record ripple"], primary: true }, { id: "chk", name: ["校核这个方案", "Check this design"] }, { id: "use", name: ["定这个方案", "Adopt this design"] }, { id: "esub", name: ["提交效率", "Submit efficiency"] }],
  tasks: [
    { id: "rip", text: ["整流滤波：记录至少 3 种电容的纹波（表 1）。", "Rectifying: record the ripple for at least three capacitors (Table 1)."], demo: { scene: "bench", steps: [0, 1, 2].map((k) => ({ set: { ci: k }, press: ["rec"] })), press: [], wait: 1 } },
    { id: "design", robot: true, text: ["设计：校核方案，选可行且发热最小的组合，按“定这个方案”（要先校核过）。", "Design: check designs and adopt the feasible one with least heat (check it first)."],
      demo: { scene: "robot", set: { vi: VRS_E28.indexOf(BEST_E28.v), ci: CS_E28.indexOf(BEST_E28.c) }, press: ["chk", "use"], wait: 1 } },
    { id: "life", text: ["效率：算出线性电源效率提交（差 0.5% 以内）。", "Efficiency: compute the linear supply's efficiency and submit (within 0.5%)."], demo: { scene: "life", set: { pin: +EFF_E28.toFixed(1) }, press: ["esub"], wait: 1 } },
  ],
  think: ["为什么不能只按电网正常时设计？电容再加大，纹波小了，为什么发热反而略增？稳压器 5 W 的热量要多大的散热器？换成开关稳压器，变压器和电容的选法会怎么变？",
          "Why can't you design only for normal mains? A bigger capacitor cuts ripple, so why does the heat rise slightly? What heatsink does 5 W need? With a switching regulator, how would the transformer and capacitor choices change?"],

  setupCircuit(api) { load_E28(api); },
  reset(api, s) { s.msg = s.msg || ""; load_E28(api); },
  change(api, s) { s.msg = ""; load_E28(api); },
  action(id, api, s) {
    const p = api.p, sc = api.scene, f = api.fmt;
    if (id === "rec" && sc === "bench") { const c = CS_E28[p.ci]; rec_E28[c] = dv_E28(c); if (Object.keys(rec_E28).length >= 3) api.done("rip");
      s.msg = api.T(`${c} µF：纹波峰峰值 ≈ 1 A/(2 × 50 Hz × ${c} µF) = ${f(rec_E28[c], 2)} V。`, `${c} µF: ripple ≈ 1 A/(2 × 50 Hz × ${c} µF) = ${f(rec_E28[c], 2)} V p-p.`); }
    if (id === "chk" && sc === "robot") { const v = VRS_E28[p.vi], c = CS_E28[p.ci], lo = vmin_E28(v, c), pd = pdis_E28(v, c); chk_E28[v + ":" + c] = { lo, pd }; s.key = v + ":" + c;
      s.msg = api.T(`${v} V + ${c} µF：电网低 10% 时最低点 ${f(lo, 2)} V（要 ≥ 7 V，${lo >= 7 ? "满足" : "不满足"}），正常时稳压器发热 ${f(pd, 2)} W。`, `${v} V + ${c} µF: low-mains minimum ${f(lo, 2)} V (needs ≥ 7 V, ${lo >= 7 ? "OK" : "fails"}), regulator heat at normal mains ${f(pd, 2)} W.`); }
    if (id === "use" && sc === "robot") { const v = VRS_E28[p.vi], c = CS_E28[p.ci]; if (s.key !== v + ":" + c) { s.msg = api.T("先校核这个方案。", "Check this design first."); return; }
      if (v === BEST_E28.v && c === BEST_E28.c) { api.done("design"); s.msg = api.T(`对了：9 V + 4700 µF，最低点 ${f(vmin_E28(v, c), 2)} V，发热 ${f(pdis_E28(v, c), 2)} W；9 V + 10000 µF 也可行但发热 ${f(pdis_E28(9, 10000), 2)} W，12 V 起更热。`, `Correct: 9 V + 4700 µF, minimum ${f(vmin_E28(v, c), 2)} V, heat ${f(pdis_E28(v, c), 2)} W; 9 V + 10000 µF also works but heats ${f(pdis_E28(9, 10000), 2)} W, and 12 V and up run hotter.`); }
      else s.msg = vmin_E28(v, c) < 7 ? api.T("电网低时最低点不到 7 V，稳压器会掉压。", "At low mains the minimum dips below 7 V and the regulator drops out.") : api.T("可行，但还有发热更小的组合。", "It works, but another combination runs cooler."); }
    if (id === "esub" && sc === "life") { if (Math.abs(p.pin - EFF_E28) <= 0.5) { api.done("life"); s.msg = api.T(`对了：5 / ${f(vavg_E28(BEST_E28.v, BEST_E28.c), 2)} = ${f(EFF_E28, 1)}%（还没算变压器和整流管损耗）；开关电源可到 85%～90%。`, `Correct: 5 / ${f(vavg_E28(BEST_E28.v, BEST_E28.c), 2)} = ${f(EFF_E28, 1)}% (transformer and diode losses not counted); switching supplies reach 85–90%.`); } else s.msg = api.T("不对：线性稳压器效率 ≈ 输出电压 / 输入电压。", "Not right: a linear regulator's efficiency ≈ output voltage / input voltage."); }
  },
  results(api) { const o = { best: `${BEST_E28.v} V + ${BEST_E28.c} µF`, lo: vmin_E28(BEST_E28.v, BEST_E28.c).toFixed(2), pd: BEST_E28.p.toFixed(2), eff: EFF_E28.toFixed(1) }; CS_E28.forEach((c, i) => { o["r" + i] = rec_E28[c] != null ? rec_E28[c].toFixed(2) : ""; }); return o; },
  readouts(api, s) { const rows = [], f = api.fmt, t = api.simTime(), v = api.v("Vdc");
    if (Number.isFinite(v)) { const last = buf_E28[buf_E28.length - 1]; if (last && t < last[0]) buf_E28.length = 0; buf_E28.push([t, v]); if (buf_E28.length > 600) buf_E28.shift(); }
    const ss = buf_E28.filter(([tt]) => tt > 0.03).map((x) => x[1]); if (ss.length > 20) rows.push([["仿真输出 最高 / 最低", "Simulated output max / min"], `${f(Math.max(...ss), 2)} / ${f(Math.min(...ss), 2)} V`]);
    if (s.msg) rows.push([["结果", "Result"], s.msg]); return rows; },
  draw(api, s) {
    const { w, h } = api, css = api.css, mu = css("--muted"), ink = css("--ink"), sc = api.scene;
    if (sc === "robot") { const xs = [w * 0.04, w * 0.24, w * 0.42, w * 0.6, w * 0.78]; [api.T("次级 \\ 电容", "sec. \\ cap"), "1000", "2200", "4700", "10000 µF"].forEach((t, i) => api.label(t, xs[i], h * 0.14, mu, 12));
      VRS_E28.forEach((v, r) => { const y = h * (0.32 + r * 0.18); api.label(v + " V", xs[0], y, ink, 12); CS_E28.forEach((c, k) => { const x = chk_E28[v + ":" + c]; api.label(x ? `${api.fmt(x.lo, 1)} V / ${api.fmt(x.pd, 1)} W` : "—", xs[k + 1], y, x ? (x.lo >= 7 ? "#2e7d32" : "#c62828") : mu, 12); }); });
      api.label(api.T("格子：低压最低点 / 稳压器发热（校核过的）", "cells: low-mains minimum / regulator heat (checked ones)"), xs[0], h * 0.98, mu, 11); return; }
    if (sc === "life") { api.label(api.T("η = 5 V / 10.26 V = ? %", "η = 5 V / 10.26 V = ? %"), w * 0.05, h * 0.5, ink, 15); return; }
    const pts = buf_E28, t1 = pts.length ? pts[pts.length - 1][0] : 0, t0 = Math.max(0, t1 - 0.06), sel = pts.filter(([t]) => t >= t0);
    const o = api.plot(w * 0.08, h * 0.1, w * 0.86, h * 0.72, [{ pts: sel.map(([t, v]) => [(t - t0) * 1000, v]), color: "#e53935" }], { xmin: 0, xmax: 60, ymin: 0, ymax: 14, xlabel: "t / ms", ylabel: api.T("滤波后电压 / V", "filtered voltage / V") });
    ticks_E28(api, o, [0, 60, 10, 0], [0, 14, 2, 0]); api.line(o.X(0), o.Y(7), o.X(60), o.Y(7), "#fb8c00", 1, [5, 4]); api.label(api.T("7 V：稳压器最低输入", "7 V: regulator minimum"), o.X(60) - 4, o.Y(7) - 4, "#fb8c00", 11, "right");
    api.label(api.T("仿真波形：二极管导通时充电，其余时间电容放电", "simulated: charges while the diodes conduct, discharges in between"), o.X(0), o.Y(0) + 28, mu, 11);
  },
});
