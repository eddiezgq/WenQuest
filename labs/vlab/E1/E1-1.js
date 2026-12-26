// E1-1 叠加定理与戴维南定理（验证性，第 207 轮新写；电路在 CircuitJS 里实时仿真，判定用解析值）。
// 实验台：V1 = 12 V 经 R1 = 2 kΩ、V2 = 6 V 经 R3 = 3 kΩ 接到节点 A，A 经 R2 = 6 kΩ 接地。两源同时作用、只留 V1（V2 短路）、只留 V2（V1 短路）各测 U_A，验证叠加。
//   解析：G = 1/2k + 1/3k + 1/6k = 1/1k，U_A = (12/2k + 6/3k)·1k = 8 V = 6 V + 2 V。
// 机器人问题：机器人 24 V 母线（示例值）：电源内阻 0.1 Ω、线缆 0.3 Ω，控制器负载 12 Ω 常接在末端；夹爪电磁阀接在端子 T 上。
//   测开路电压和短路电流，求端子 T 的戴维南等效：U_oc = 24 × 12/12.4 = 23.226 V，I_sc = 60 A，R_th = 0.387 Ω；电磁阀要求端电压 ≥ 22 V → 负载电阻 ≥ 6.95 Ω。
// 生活：手机电池开路 4.2 V，接 2 Ω 负载降到 4.0 V（示例值），求电池内阻 0.1 Ω。
const SRC_R_E11 = { V1: 12, V2: 6, R1: 2000, R2: 6000, R3: 3000 };
const UA_E11 = (m) => { const S = SRC_R_E11, G = 1 / S.R1 + 1 / S.R2 + 1 / S.R3; return ((m !== 2 ? S.V1 / S.R1 : 0) + (m !== 1 ? S.V2 / S.R3 : 0)) / G; };
const BUS_E11 = { V: 24, r: 0.1, cab: 0.3, ctl: 12, need: 22 }, VOC_E11 = BUS_E11.V * BUS_E11.ctl / (BUS_E11.ctl + BUS_E11.r + BUS_E11.cab), ISC_E11 = BUS_E11.V / (BUS_E11.r + BUS_E11.cab), RTH_E11 = VOC_E11 / ISC_E11;
const RLMIN_E11 = BUS_E11.need * RTH_E11 / (VOC_E11 - BUS_E11.need);
const UT_E11 = (mode, rl) => (mode === 0 ? VOC_E11 : mode === 1 ? 0 : VOC_E11 * rl / (rl + RTH_E11));
const BAT_E11 = { E: 4.2, r: 0.1, RL: 2 }, UBAT_E11 = (on) => (on ? BAT_E11.E * BAT_E11.RL / (BAT_E11.RL + BAT_E11.r) : BAT_E11.E);
const rec_E11 = {}, recT_E11 = {}, bat_E11 = {};
const H_E11 = "$ 1 0.000005 10.2 50 5 50";
function circuit_E11(sc, p) {
  if (sc === "bench") return [H_E11, p.mode === 2 ? "w 64 320 64 96 0" : "v 64 320 64 96 0 0 40 12 0 0 0.5", "w 64 96 160 96 0", "r 160 96 288 96 0 2000", "r 288 96 288 320 0 6000",
    "r 288 96 416 96 0 3000", "w 416 96 512 96 0", p.mode === 1 ? "w 512 320 512 96 0" : "v 512 320 512 96 0 0 40 6 0 0 0.5", "w 64 320 288 320 0", "w 288 320 512 320 0", "g 288 320 288 352 0",
    "207 288 96 288 48 0 A"].join("\n") + "\n";
  if (sc === "robot") { const L = ["v 64 320 64 96 0 0 40 24 0 0 0.5", "r 64 96 128 96 0 0.1", "r 128 96 224 96 0 0.3", "r 224 96 224 320 0 12", "w 224 96 352 96 0", "w 64 320 224 320 0", "w 224 320 352 320 0", "g 224 320 224 352 0", "207 352 96 400 96 0 T"];
    if (p.load === 1) L.push("w 352 96 352 320 0"); if (p.load === 2) L.push(`r 352 96 352 320 0 ${p.rl}`); return [H_E11, ...L].join("\n") + "\n"; }
  return [H_E11, "v 64 320 64 96 0 0 40 4.2 0 0 0.5", "r 64 96 192 96 0 0.1", `s 192 96 288 96 0 ${p.sw ? 0 : 1} false`, "r 288 96 288 320 0 2", "w 64 320 288 320 0", "g 64 320 64 352 0", "207 192 96 192 48 0 U"].join("\n") + "\n";
}

WQ.lab({
  title: ["E1-1 叠加定理与戴维南定理", "E1-1 Superposition and Thévenin's theorem"],
  goal: ["在电路仿真器里验证叠加定理：两个电源同时作用时的节点电压等于各自单独作用之和；用开路电压和短路电流求机器人 24 V 母线端子的戴维南等效电路，定电磁阀的最小负载电阻；最后求手机电池内阻。",
         "Verify superposition in the circuit simulator: the node voltage with both sources equals the sum of each acting alone; find the Thévenin equivalent at a terminal of a robot's 24 V bus from its open-circuit voltage and short-circuit current, and set the solenoid's minimum load resistance; finally find a phone battery's internal resistance."],
  view: "circuit",
  circuit: "",
  scenes: [
    { id: "bench", name: ["叠加定理", "Superposition"], hide: ["load", "rl", "sw", "pin"],
      problem: { title: ["实验台：两个电源一起作用，等于各作用一次再相加吗？", "Test rig: do two sources together equal each acting alone, added up?"],
                 text: ["V1 = 12 V 经 2 kΩ、V2 = 6 V 经 3 kΩ 接到节点 A，A 经 6 kΩ 接地。分别让两源同时作用、只留 V1（V2 处短路）、只留 V2（V1 处短路），各记一次 U_A。", "V1 = 12 V through 2 kΩ and V2 = 6 V through 3 kΩ feed node A, which goes to ground through 6 kΩ. Record U_A with both sources, with V1 only (V2 shorted) and with V2 only (V1 shorted)."] } },
    { id: "robot", robot: true, name: ["母线的戴维南等效", "Thévenin equivalent of the bus"], hide: ["mode", "sw"],
      problem: { title: ["机器人问题：夹爪电磁阀接上去，电压还够吗？", "Robot problem: will the gripper solenoid still get enough voltage?"],
                 text: ["24 V 电源内阻 0.1 Ω、线缆 0.3 Ω，控制器（12 Ω）常接在末端，电磁阀接端子 T（示例值）。端子开路、短路各测一次，求戴维南等效电阻 R_th。电磁阀要求端电压 ≥ 22 V，它的电阻最小可以多小？", "The 24 V supply has 0.1 Ω internal resistance and the cable 0.3 Ω; the controller (12 Ω) is always on at the end, and the solenoid goes on terminal T (sample values). Measure T open and shorted, and find the Thévenin resistance R_th. The solenoid needs ≥ 22 V at its terminals: how low may its resistance be?"] } },
    { id: "life", name: ["电池内阻", "Battery resistance"], hide: ["mode", "load", "rl"],
      problem: { title: ["生活中的例子：手机一开大功率，电压就往下掉", "Everyday example: a phone's voltage sags under heavy load"],
                 text: ["电池开路时 4.2 V，合上开关接 2 Ω 负载后端电压 4.0 V（示例值）。电池内阻多大？", "The battery reads 4.2 V open; with the switch closed onto 2 Ω it reads 4.0 V (sample values). What is its internal resistance?"] } },
  ],
  params: [
    { id: "mode", name: ["电源：0 两个都在 / 1 只留 V1 / 2 只留 V2", "Sources: 0 both / 1 V1 only / 2 V2 only"], min: 0, max: 2, step: 1, value: 0, unit: "", digits: 0 },
    { id: "load", name: ["端子 T：0 开路 / 1 短路 / 2 接负载", "Terminal T: 0 open / 1 short / 2 load"], min: 0, max: 2, step: 1, value: 0, unit: "", digits: 0 },
    { id: "rl", name: ["负载电阻 R_L", "Load R_L"], min: 1, max: 20, step: 0.1, value: 10, unit: "Ω", digits: 1 },
    { id: "sw", name: ["开关：0 断开 / 1 合上", "Switch: 0 open / 1 closed"], min: 0, max: 1, step: 1, value: 0, unit: "", digits: 0 },
    { id: "pin", name: ["你算出的电阻", "Your resistance"], min: 0, max: 5, step: 0.001, value: 0, unit: "Ω", digits: 3 },
  ],
  buttons: [{ id: "rec", name: ["记录读数", "Record reading"], primary: true }, { id: "rsub", name: ["提交电阻", "Submit resistance"] }],
  tasks: [
    { id: "sup", text: ["叠加：三种情况各记一次 U_A（表 1），看是否 U_A = U_A′ + U_A″。", "Superposition: record U_A in all three cases (Table 1) and check U_A = U_A′ + U_A″."],
      demo: { scene: "bench", steps: [{ set: { mode: 0 }, press: ["rec"] }, { set: { mode: 1 }, press: ["rec"] }, { set: { mode: 2 }, press: ["rec"] }], press: [], wait: 1 } },
    { id: "th", robot: true, text: ["戴维南：端子开路、短路各记一次，算出 R_th 提交（差 1% 以内）。", "Thévenin: record T open and shorted, compute R_th and submit (within 1%)."],
      demo: { scene: "robot", steps: [{ set: { load: 0 }, press: ["rec"] }, { set: { load: 1 }, press: ["rec"] }, { set: { pin: +RTH_E11.toFixed(3) }, press: ["rsub"] }], press: [], wait: 1 } },
    { id: "life", text: ["电池：断开、合上各看一次端电压，算内阻提交（差 0.005 Ω 以内）。", "Battery: read the voltage with the switch open and closed, compute the internal resistance and submit (within 0.005 Ω)."],
      demo: { scene: "life", steps: [{ set: { sw: 0 }, press: ["rec"] }, { set: { sw: 1 }, press: ["rec"] }, { set: { pin: BAT_E11.r }, press: ["rsub"] }], press: [], wait: 1 } },
  ],
  think: ["叠加定理为什么只对电压、电流成立，对功率不成立（用本电路的 R2 功率算一算）？戴维南等效电阻除了用 U_oc / I_sc，还能怎么测（真机上不能随便短路 24 V 母线）？",
          "Why does superposition hold for voltages and currents but not for power (check R2's power here)? Besides U_oc / I_sc, how else can R_th be measured — on a real machine you cannot simply short a 24 V bus?"],

  setupCircuit(api) { api.load(circuit_E11(api.scene, api.p)); },
  reset(api, s) { s.msg = s.msg || ""; api.load(circuit_E11(api.scene, api.p)); },
  change(api, s) { s.msg = ""; api.load(circuit_E11(api.scene, api.p)); },
  action(id, api, s) {
    const p = api.p, sc = api.scene, f = api.fmt;
    if (id === "rec" && sc === "bench") { rec_E11[p.mode] = UA_E11(p.mode); if ([0, 1, 2].every((k) => rec_E11[k] != null)) api.done("sup");
      s.msg = api.T(`${["两源同时", "只留 V1", "只留 V2"][p.mode]}：U_A = ${f(rec_E11[p.mode], 3)} V。${[0, 1, 2].every((k) => rec_E11[k] != null) ? `6 + 2 = 8 V，叠加成立。` : ""}`, `${["Both", "V1 only", "V2 only"][p.mode]}: U_A = ${f(rec_E11[p.mode], 3)} V.${[0, 1, 2].every((k) => rec_E11[k] != null) ? " 6 + 2 = 8 V: superposition holds." : ""}`); }
    if (id === "rec" && sc === "robot") { const u = UT_E11(p.load, p.rl), i = p.load === 0 ? 0 : p.load === 1 ? ISC_E11 : u / p.rl; recT_E11[p.load] = { u, i };
      s.msg = api.T(`${["开路", "短路", `接 ${f(p.rl, 1)} Ω`][p.load]}：U_T = ${f(u, 3)} V，I_T = ${f(i, 2)} A。`, `${["Open", "Short", `${f(p.rl, 1)} Ω load`][p.load]}: U_T = ${f(u, 3)} V, I_T = ${f(i, 2)} A.`); }
    if (id === "rec" && sc === "life") { bat_E11[p.sw] = UBAT_E11(p.sw); s.msg = api.T(`端电压 ${f(UBAT_E11(p.sw), 3)} V。`, `Terminal voltage ${f(UBAT_E11(p.sw), 3)} V.`); }
    if (id === "rsub" && sc === "robot") { if (!recT_E11[0] || !recT_E11[1]) { s.msg = api.T("先记开路和短路两次读数。", "Record the open and short readings first."); return; }
      if (Math.abs(p.pin - RTH_E11) <= 0.01 * RTH_E11) { api.done("th"); s.msg = api.T(`对了：R_th = ${f(VOC_E11, 3)} / ${f(ISC_E11, 1)} = ${f(RTH_E11, 3)} Ω（= 0.4 ∥ 12）。端电压 ≥ 22 V 要求电磁阀电阻 ≥ ${f(RLMIN_E11, 2)} Ω。`, `Correct: R_th = ${f(VOC_E11, 3)} / ${f(ISC_E11, 1)} = ${f(RTH_E11, 3)} Ω (= 0.4 ∥ 12). For ≥ 22 V the solenoid must be ≥ ${f(RLMIN_E11, 2)} Ω.`); }
      else s.msg = api.T("不对：R_th = 开路电压 ÷ 短路电流。", "Not right: R_th = open-circuit voltage ÷ short-circuit current."); }
    if (id === "rsub" && sc === "life") { if (bat_E11[0] == null || bat_E11[1] == null) { s.msg = api.T("先断开、合上各记一次。", "Record with the switch open and closed first."); return; }
      if (Math.abs(p.pin - BAT_E11.r) <= 0.005) { api.done("life"); s.msg = api.T("对了：电流 4.0 / 2 = 2 A，内阻 (4.2 − 4.0) / 2 = 0.1 Ω。", "Correct: current 4.0 / 2 = 2 A, internal resistance (4.2 − 4.0) / 2 = 0.1 Ω."); }
      else s.msg = api.T("不对：内阻 = 压降 ÷ 电流。", "Not right: internal resistance = voltage drop ÷ current."); }
  },
  results(api) { const g = (k) => (rec_E11[k] != null ? rec_E11[k].toFixed(3) : ""); return { ua: g(0), ua1: g(1), ua2: g(2), voc: VOC_E11.toFixed(3), isc: ISC_E11.toFixed(1), rth: RTH_E11.toFixed(3), rlmin: RLMIN_E11.toFixed(2), rbat: BAT_E11.r.toFixed(3) }; },
  readouts(api, s) { const rows = [], f = api.fmt, sc = api.scene, v = (n) => { const x = api.v(n); return Number.isFinite(x) ? f(x, 3) + " V" : "—"; };
    if (sc === "bench") rows.push([["仿真 U_A", "Simulated U_A"], v("A")]);
    if (sc === "robot") rows.push([["仿真 U_T", "Simulated U_T"], v("T")]);
    if (sc === "life") rows.push([["仿真端电压", "Simulated terminal voltage"], v("U")]);
    if (s.msg) rows.push([["结果", "Result"], s.msg]); return rows; },
  draw(api, s) {
    const { w, h } = api, css = api.css, mu = css("--muted"), ink = css("--ink"), sc = api.scene, f = api.fmt;
    const cell = (x, y, t, c) => api.label(t, x, y, c || ink, 13);
    if (sc === "bench") { const xs = [w * 0.04, w * 0.3, w * 0.52, w * 0.74]; [api.T("情况", "Case"), api.T("两源", "Both"), api.T("只留 V1", "V1 only"), api.T("只留 V2", "V2 only")].forEach((t, i) => cell(xs[i], h * 0.3, t, mu));
      cell(xs[0], h * 0.62, "U_A / V"); [0, 1, 2].forEach((k) => cell(xs[k + 1], h * 0.62, rec_E11[k] != null ? f(rec_E11[k], 3) : "—")); return; }
    if (sc === "robot") { const xs = [w * 0.04, w * 0.3, w * 0.52, w * 0.74]; [api.T("端子", "Terminal"), api.T("开路", "Open"), api.T("短路", "Short"), api.T("接负载", "Load")].forEach((t, i) => cell(xs[i], h * 0.24, t, mu));
      cell(xs[0], h * 0.52, "U_T / V"); cell(xs[0], h * 0.8, "I_T / A"); [0, 1, 2].forEach((k) => { const r = recT_E11[k]; cell(xs[k + 1], h * 0.52, r ? f(r.u, 3) : "—"); cell(xs[k + 1], h * 0.8, r ? f(r.i, 2) : "—"); }); return; }
    const xs = [w * 0.04, w * 0.36, w * 0.62]; [api.T("开关", "Switch"), api.T("断开", "Open"), api.T("合上", "Closed")].forEach((t, i) => cell(xs[i], h * 0.3, t, mu));
    cell(xs[0], h * 0.62, api.T("端电压 / V", "Voltage / V")); cell(xs[1], h * 0.62, bat_E11[0] != null ? f(bat_E11[0], 3) : "—"); cell(xs[2], h * 0.62, bat_E11[1] != null ? f(bat_E11[1], 3) : "—");
  },
});
