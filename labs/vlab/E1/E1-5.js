// E1-5 二端口网络（验证性，第 207 轮新写；电路在 CircuitJS 里实时仿真，判定用解析值）。
// 实验台：T 形电阻网络 Za = 100 Ω、Zb = 200 Ω（串臂）、Zc = 300 Ω（并臂）。端口 1 加 10 mA、端口 2 开路，测 U1、U2；再反过来。
//   z11 = U1/I1 = 400 Ω，z21 = U2/I1 = 300 Ω，z22 = 500 Ω，z12 = 300 Ω；z12 = z21（互易网络）。
// 机器人问题：传感器（1 V、内阻 Rs = 100 Ω）经这个 T 形网络（当作线缆和滤波的等效）接 ADC 输入 RL = 1 kΩ（示例值）。用 z 参数算电压增益：
//   U2/Us = z21·RL / ((Rs + z11)(z22 + RL) − z12·z21) = 300 000 / 660 000 = 0.4545，仿真读数对照。
// 生活：音量电位器 10 kΩ 拨到 30%（上 7 kΩ、下 3 kΩ），后面接 10 kΩ 的功放输入：z11 = 10 k、z12 = z21 = z22 = 3 k，增益 = 30/121 = 0.248（不接负载是 0.3）。
const T_E15 = { a: 100, b: 200, c: 300 }, Z_E15 = { z11: T_E15.a + T_E15.c, z22: T_E15.b + T_E15.c, z12: T_E15.c, z21: T_E15.c }, I_E15 = 0.01;
const gain_E15 = (Z, Rs, RL) => Z.z21 * RL / ((Rs + Z.z11) * (Z.z22 + RL) - Z.z12 * Z.z21);
const ROB_E15 = { Rs: 100, RL: 1000 }, GR_E15 = gain_E15(Z_E15, ROB_E15.Rs, ROB_E15.RL);
const POT_E15 = { z11: 10000, z22: 3000, z12: 3000, z21: 3000 }, GP_E15 = gain_E15(POT_E15, 0, 10000), tests_E15 = {};
const H_E15 = "$ 1 0.000005 10.2 50 5 50", TNET_E15 = (a, b, c) => [b ? `r 288 96 416 96 0 ${b}` : "w 288 96 416 96 0", `r 160 96 288 96 0 ${a}`, `r 288 96 288 320 0 ${c}`, "w 160 320 288 320 0", "w 288 320 416 320 0", "g 288 320 288 352 0", "207 160 96 160 48 0 U1", "207 416 96 416 48 0 U2"];
function load_E15(api) { const p = api.p, sc = api.scene; let L;
  if (sc === "bench") L = [...TNET_E15(100, 200, 300), p.test ? "i 416 320 416 96 0 0.01" : "i 160 320 160 96 0 0.01"];
  else if (sc === "robot") L = [...TNET_E15(100, 200, 300), "v 64 320 64 96 0 0 40 1 0 0 0.5", "r 64 96 160 96 0 100", "w 64 320 160 320 0", "r 416 96 416 320 0 1000"];
  else L = [...TNET_E15(7000, 0, 3000), "v 64 320 64 96 0 0 40 1 0 0 0.5", "w 64 96 160 96 0", "w 64 320 160 320 0", "r 416 96 416 320 0 10000"];
  api.load([H_E15, ...L].join("\n") + "\n"); }

WQ.lab({
  title: ["E1-5 二端口网络", "E1-5 Two-port networks"],
  goal: ["用两次开路试验测出 T 形网络的 z 参数，验证互易；用 z 参数算传感器经网络接到 ADC 时的电压增益，和仿真对照；最后算接了功放的音量电位器的增益。",
         "Measure a T network's z-parameters with two open-circuit tests and check reciprocity; use them to compute the voltage gain from a sensor through the network into an ADC, and compare with the simulation; finally work out the gain of a volume potentiometer feeding an amplifier."],
  view: "circuit",
  circuit: "",
  scenes: [
    { id: "bench", name: ["测 z 参数", "Measure z-parameters"], hide: ["pin"],
      problem: { title: ["实验台：不打开盒子，用两次试验把网络描述清楚", "Test rig: describe the network fully from two tests, without opening the box"],
                 text: ["T 形网络（100 Ω、200 Ω 串臂，300 Ω 并臂）。端口 1 加 10 mA、端口 2 开路，记 U1、U2；再端口 2 加 10 mA、端口 1 开路，记一次。算 z11、z21、z22、z12。", "A T network (100 Ω and 200 Ω series arms, 300 Ω shunt). Drive port 1 with 10 mA with port 2 open and record U1, U2; then drive port 2 with port 1 open and record again. Work out z11, z21, z22, z12."] } },
    { id: "robot", robot: true, name: ["传感器到 ADC", "Sensor to ADC"], hide: ["test"],
      problem: { title: ["机器人问题：传感器信号经过线缆和滤波，到 ADC 还剩多少？", "Robot problem: how much of the sensor signal survives the cable and filter to reach the ADC?"],
                 text: ["传感器 1 V、内阻 100 Ω，经上面的 T 形网络接到 ADC，ADC 输入电阻 1 kΩ（示例值）。用 z 参数算电压增益 U2/Us，提交，再看仿真的 U2。", "A 1 V sensor with 100 Ω source resistance feeds the T network above into an ADC with 1 kΩ input (sample values). Compute the voltage gain U2/Us from the z-parameters, submit it, and compare with the simulated U2."] } },
    { id: "life", name: ["音量电位器", "Volume knob"], hide: ["test"],
      problem: { title: ["生活中的例子：音量旋钮拨到 30%，声音为什么不到 30%？", "Everyday example: at 30% the volume knob gives less than 30%"],
                 text: ["10 kΩ 电位器拨到 30%（上 7 kΩ、下 3 kΩ），后面接 10 kΩ 的功放输入，信号源内阻忽略。电压增益是多少？", "A 10 kΩ potentiometer at 30% (7 kΩ above, 3 kΩ below) feeds a 10 kΩ amplifier input; ignore the source resistance. What is the voltage gain?"] } },
  ],
  params: [
    { id: "test", name: ["试验：0 端口 1 加电流 / 1 端口 2 加电流", "Test: 0 drive port 1 / 1 drive port 2"], min: 0, max: 1, step: 1, value: 0, unit: "", digits: 0 },
    { id: "pin", name: ["你算出的电压增益", "Your voltage gain"], min: 0, max: 1, step: 0.001, value: 0, unit: "", digits: 3 },
  ],
  buttons: [{ id: "rec", name: ["记录读数", "Record reading"], primary: true }, { id: "gsub", name: ["提交增益", "Submit gain"] }],
  tasks: [
    { id: "z", text: ["z 参数：两次开路试验各记一次（表 1）。", "z-parameters: record both open-circuit tests (Table 1)."],
      demo: { scene: "bench", steps: [{ set: { test: 0 }, press: ["rec"] }, { set: { test: 1 }, press: ["rec"] }], press: [], wait: 1 } },
    { id: "adc", robot: true, text: ["传感器到 ADC：算出电压增益提交（差 1% 以内）。", "Sensor to ADC: compute the voltage gain and submit (within 1%)."], demo: { scene: "robot", set: { pin: +GR_E15.toFixed(3) }, press: ["gsub"], wait: 1 } },
    { id: "life", text: ["音量电位器：算出电压增益提交（差 1% 以内）。", "Volume knob: compute the voltage gain and submit (within 1%)."], demo: { scene: "life", set: { pin: +GP_E15.toFixed(3) }, press: ["gsub"], wait: 1 } },
  ],
  think: ["为什么互易网络只需要测三个 z 参数？两个二端口串接（级联）时，用哪种参数（z、y 还是传输参数 ABCD）最方便？ADC 输入电阻越大，增益趋向什么值？",
          "Why does a reciprocal network need only three z-parameters? When two two-ports are cascaded, which parameter set — z, y or transmission (ABCD) — is easiest? As the ADC input resistance grows, what does the gain approach?"],

  setupCircuit(api) { load_E15(api); },
  reset(api, s) { s.msg = s.msg || ""; load_E15(api); },
  change(api, s) { s.msg = ""; load_E15(api); },
  action(id, api, s) {
    const p = api.p, sc = api.scene, f = api.fmt;
    if (id === "rec" && sc === "bench") { const Z = Z_E15, r = p.test ? { u1: Z.z12 * I_E15, u2: Z.z22 * I_E15 } : { u1: Z.z11 * I_E15, u2: Z.z21 * I_E15 }; tests_E15[p.test] = r; const both = tests_E15[0] && tests_E15[1]; if (both) api.done("z");
      s.msg = api.T(`端口 ${p.test + 1} 加 10 mA：U1 = ${f(r.u1, 3)} V，U2 = ${f(r.u2, 3)} V。${both ? `z11 = ${Z.z11}、z21 = ${Z.z21}、z22 = ${Z.z22}、z12 = ${Z.z12} Ω，z12 = z21，互易。` : ""}`,
        `10 mA into port ${p.test + 1}: U1 = ${f(r.u1, 3)} V, U2 = ${f(r.u2, 3)} V.${both ? ` z11 = ${Z.z11}, z21 = ${Z.z21}, z22 = ${Z.z22}, z12 = ${Z.z12} Ω; z12 = z21, reciprocal.` : ""}`); }
    if (id === "gsub" && sc === "robot") { if (Math.abs(p.pin - GR_E15) <= 0.01 * GR_E15) { api.done("adc"); s.msg = api.T(`对了：300 × 1000 / ((100 + 400)(500 + 1000) − 300 × 300) = ${f(GR_E15, 4)}；对照“测量”里仿真的 U2。`, `Correct: 300 × 1000 / ((100 + 400)(500 + 1000) − 300 × 300) = ${f(GR_E15, 4)}; compare with the simulated U2 under Measurements.`); }
      else s.msg = api.T("不对：U2/Us = z21·RL / ((Rs + z11)(z22 + RL) − z12·z21)。", "Not right: U2/Us = z21·RL / ((Rs + z11)(z22 + RL) − z12·z21)."); }
    if (id === "gsub" && sc === "life") { if (Math.abs(p.pin - GP_E15) <= 0.01 * GP_E15) { api.done("life"); s.msg = api.T(`对了：3 × 10 / (10 × 13 − 9) = ${f(GP_E15, 3)}，比不接负载的 0.3 小。`, `Correct: 3 × 10 / (10 × 13 − 9) = ${f(GP_E15, 3)}, less than the unloaded 0.3.`); }
      else s.msg = api.T("不对：z11 = 10 k、z12 = z21 = z22 = 3 k，Rs = 0，代入增益公式。", "Not right: z11 = 10 k, z12 = z21 = z22 = 3 k, Rs = 0; use the gain formula."); }
  },
  results(api) { const g = (k, n) => (tests_E15[k] ? tests_E15[k][n].toFixed(3) : ""); return { a1: g(0, "u1"), a2: g(0, "u2"), b1: g(1, "u1"), b2: g(1, "u2"), z11: String(Z_E15.z11), z21: String(Z_E15.z21), z22: String(Z_E15.z22), z12: String(Z_E15.z12), gr: GR_E15.toFixed(4), gp: GP_E15.toFixed(3) }; },
  readouts(api, s) { const rows = [], f = api.fmt, v = (n) => { const x = api.v(n); return Number.isFinite(x) ? f(x, 4) + " V" : "—"; };
    rows.push([["仿真 U1 / U2", "Simulated U1 / U2"], `${v("U1")} / ${v("U2")}`]); if (s.msg) rows.push([["结果", "Result"], s.msg]); return rows; },
  draw(api, s) {
    const { w, h } = api, css = api.css, mu = css("--muted"), ink = css("--ink"), sc = api.scene, f = api.fmt, cell = (x, y, t, c) => api.label(t, x, y, c || ink, 13);
    if (sc === "bench") { const xs = [w * 0.04, w * 0.34, w * 0.6]; [api.T("试验", "Test"), "U1 / V", "U2 / V"].forEach((t, i) => cell(xs[i], h * 0.22, t, mu));
      [0, 1].forEach((k) => { const r = tests_E15[k], y = h * (0.48 + k * 0.26); cell(xs[0], y, api.T(`端口 ${k + 1} 加 10 mA`, `10 mA into port ${k + 1}`)); cell(xs[1], y, r ? f(r.u1, 3) : "—"); cell(xs[2], y, r ? f(r.u2, 3) : "—"); }); return; }
    const x0 = w * 0.06, y = h * 0.5; api.rect(x0, y - 24, w * 0.12, 48, "#e3f2fd", ink, 6); api.label("Us", x0 + w * 0.06, y + 5, ink, 13, "center");
    api.arrow(x0 + w * 0.13, y, x0 + w * 0.26, y, mu, 2); api.rect(x0 + w * 0.27, y - 30, w * 0.24, 60, "#fff3e0", ink, 6); api.label(api.T("二端口 z", "two-port z"), x0 + w * 0.39, y + 5, ink, 13, "center");
    api.arrow(x0 + w * 0.52, y, x0 + w * 0.65, y, mu, 2); api.rect(x0 + w * 0.66, y - 24, w * 0.14, 48, "#e8f5e9", ink, 6); api.label(sc === "robot" ? "ADC 1 kΩ" : api.T("功放 10 kΩ", "amp 10 kΩ"), x0 + w * 0.73, y + 5, ink, 12, "center");
  },
});
