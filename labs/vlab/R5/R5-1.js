// R5-1 直流电机特性（验证性，第 207 轮新写；第二部分取自《物理》34.6 直流电机与反电动势）。
// 对拖台：被测直流有刷电机（参数学生不知道）与磁粉制动器对拖，读电压 U、电流 I、转速 n、负载转矩 T。
// 模型：U = IR + Kω，电磁转矩 KI = T + T0（T0 = K·I0 为摩擦，空载电流 I0）。“真值”（示例值）：K = 0.06 V·s/rad（= N·m/A）、R = 1.2 Ω、I0 = 0.15 A。
// 读数带 ±0.5% 误差（固定种子，按工况）。堵转：I = U/R；空载：ω0 = (U − I0R)/K；机械特性 ω = (U − R(T/K + I0))/K 是一条直线。
// 机器人：AGV 两个驱动轮各一台这种电机，减速比 20、轮半径 75 mm，24 V 下每台出 0.25 N·m 时车速 v = ωr/i。
// 生活：18 V 电钻（电枢电阻 0.15 Ω，示例值）卡住时的堵转电流 U/R——电机为什么会烧。
const MOT_R51 = { K: 0.06, R: 1.2, I0: 0.15 }, AGV_R51 = { i: 20, r: 0.075, T: 0.25, U: 24 }, DRILL_R51 = { U: 18, R: 0.15 };
function nz_R51(a, b, k) { const x = Math.sin(a * 12.9898 + b * 78.233 + k * 37.719) * 43758.5453; return 1 + 0.005 * (2 * (x - Math.floor(x)) - 1); }
const omega_R51 = (U, T) => Math.max(0, (U - MOT_R51.R * (T / MOT_R51.K + MOT_R51.I0)) / MOT_R51.K);
const amp_R51 = (U, T) => (omega_R51(U, T) > 0 ? T / MOT_R51.K + MOT_R51.I0 : U / MOT_R51.R);
const RPM_R51 = 60 / (2 * Math.PI), N03_R51 = omega_R51(24, 0.3) * RPM_R51;
const VAGV_R51 = omega_R51(AGV_R51.U, AGV_R51.T) / AGV_R51.i * AGV_R51.r, ISTALL_R51 = DRILL_R51.U / DRILL_R51.R;
const rec_R51 = [];

WQ.lab({
  title: ["R5-1 直流电机特性", "R5-1 DC motor characteristics"],
  goal: ["在对拖台上做堵转、空载和加载试验，测出一台未知直流电机的转矩常数和电枢电阻，画出机械特性；用它算 AGV 的车速；再看电钻卡住时电流有多大。第二部分体会反电动势和拖动示教。",
         "On a motor test stand, run locked-rotor, no-load and loaded tests to measure an unknown DC motor's torque constant and armature resistance and plot its speed–torque line; use it to work out an AGV's speed; then see how large a stalled drill's current is. Part 2 explores back emf and hand-guiding."],
  scenes: [
    { id: "bench", name: ["电机对拖台", "Motor test stand"], hide: ["Kin", "Rin", "nin", "vin", "iin"],
      problem: { title: ["实验台：铭牌丢了，这台电机的 K 和 R 是多少", "Test rig: the nameplate is gone; what are this motor's K and R?"],
                 text: ["被测电机与磁粉制动器对拖。改电压 U 和负载转矩 T，按“测一组”记下 U、I、n；“锁住转子”测堵转电流。由堵转求 R，由空载求 K（注意空载也有摩擦电流），再预测 24 V、0.3 N·m 时的转速。", "The motor drives a magnetic-powder brake. Change the voltage U and load torque T and press Record to log U, I, n; Lock rotor measures the stall current. Get R from the locked rotor and K from no load (no-load current is not zero, it covers friction), then predict the speed at 24 V and 0.3 N·m."] } },
    { id: "robot", robot: true, name: ["AGV 驱动轮", "AGV drive wheels"], hide: ["U", "T", "Kin", "Rin", "nin", "iin"],
      problem: { title: ["机器人问题：这台电机装到 AGV 上能跑多快", "Robot problem: how fast will an AGV go on this motor?"],
                 text: ["AGV 两个驱动轮各用一台这种电机，减速比 20，轮半径 75 mm，电池 24 V。满载平路上每台电机要出 0.25 N·m。车速多少 m/s？", "Each of the AGV's two drive wheels uses this motor through a 20:1 gearbox; wheel radius 75 mm; battery 24 V. Fully loaded on the flat each motor supplies 0.25 N·m. How fast does it go, in m/s?"] } },
    { id: "life", name: ["电钻卡住", "A stalled drill"], hide: ["U", "T", "Kin", "Rin", "nin", "vin"],
      problem: { title: ["生活中的例子：电钻卡死了还按着开关，为什么会烧", "Everyday example: why does a drill burn out if you hold the trigger while it is jammed?"],
                 text: ["18 V 锂电电钻，电枢电阻 0.15 Ω（示例值）。正常钻孔时电流十几安；钻头卡死、转速为零时电流多大？", "An 18 V cordless drill with 0.15 Ω armature resistance (sample value) draws a dozen amps when drilling. With the bit jammed and the speed zero, what is the current?"] } },
  ],
  params: [
    { id: "U", name: ["电压 U", "Voltage U"], min: 0, max: 24, step: 0.5, value: 12, unit: "V", digits: 1 },
    { id: "T", name: ["负载转矩 T", "Load torque T"], min: 0, max: 1.2, step: 0.01, value: 0, unit: "N·m", digits: 2 },
    { id: "Kin", name: ["你测出的 K", "Your K"], min: 0, max: 0.2, step: 0.0001, value: 0, unit: "N·m/A", digits: 4 },
    { id: "Rin", name: ["你测出的 R", "Your R"], min: 0, max: 5, step: 0.001, value: 0, unit: "Ω", digits: 3 },
    { id: "nin", name: ["你预测的转速（24 V、0.3 N·m）", "Your predicted speed (24 V, 0.3 N·m)"], min: 0, max: 5000, step: 1, value: 0, unit: "r/min", digits: 0 },
    { id: "vin", name: ["你算出的车速", "Your AGV speed"], min: 0, max: 3, step: 0.001, value: 0, unit: "m/s", digits: 3 },
    { id: "iin", name: ["你算出的堵转电流", "Your stall current"], min: 0, max: 300, step: 0.1, value: 0, unit: "A", digits: 1 },
  ],
  buttons: [{ id: "rec", name: ["测一组", "Record"], primary: true }, { id: "lock", name: ["锁住转子", "Lock rotor"] }, { id: "clr", name: ["清空记录", "Clear"] },
            { id: "ksub", name: ["提交 K、R", "Submit K, R"] }, { id: "nsub", name: ["提交转速", "Submit speed"] }, { id: "vsub", name: ["提交车速", "Submit AGV speed"] }, { id: "isub", name: ["提交电流", "Submit current"] }],
  tasks: [
    { id: "kr", text: ["实验台：做堵转和空载试验，求 K 和 R，提交（各差 2% 以内）。", "Rig: run locked-rotor and no-load tests, find K and R and submit (each within 2%)."],
      demo: { scene: "bench", steps: [{ press: ["clr"] }, { set: { U: 6, T: 0 }, press: ["lock"] }, { set: { U: 24, T: 0 }, press: ["rec"] }, { set: { Kin: MOT_R51.K, Rin: MOT_R51.R }, press: ["ksub"] }], press: [], wait: 1 } },
    { id: "n", text: ["实验台：先预测 24 V、0.3 N·m 时的转速，提交后对拖台实测比较（差 1.5% 以内）。", "Rig: predict the speed at 24 V and 0.3 N·m, submit, and compare with the test (within 1.5%)."],
      demo: { scene: "bench", set: { U: 24, T: 0.3, nin: Math.round(N03_R51) }, press: ["nsub"], wait: 1 } },
    { id: "agv", robot: true, text: ["AGV：算满载平路的车速，提交（差 2% 以内）。", "AGV: compute the loaded speed on the flat and submit (within 2%)."], demo: { scene: "robot", set: { vin: +VAGV_R51.toFixed(3) }, press: ["vsub"], wait: 1 } },
    { id: "life", text: ["电钻：算卡死时的电流，提交（差 2% 以内）。", "Drill: compute the jammed current and submit (within 2%)."], demo: { scene: "life", set: { iin: ISTALL_R51 }, press: ["isub"], wait: 1 } },
  ],
  think: ["为什么空载电流不为零？电压不变时，负载越大转速越低，是谁在“自动调节”（反电动势）？电机的最大输出功率出现在机械特性的哪个点？为什么伺服驱动器要限电流？",
          "Why is the no-load current not zero? At constant voltage, more load means less speed: what regulates it automatically (back emf)? Where on the speed–torque line is the output power greatest? Why do servo drives limit current?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p, sc = api.scene, f = api.fmt;
    if (id === "rec" && sc === "bench") { if (rec_R51.length >= 12) { s.msg = api.T("最多记 12 组。", "Up to 12 records."); return; }
      const w = omega_R51(p.U, p.T), I = amp_R51(p.U, p.T); rec_R51.push([p.U, p.T, I * nz_R51(p.U, p.T, 1), w * RPM_R51 * nz_R51(p.U, p.T, 2)]); s.msg = api.T(`记下第 ${rec_R51.length} 组。`, `Record ${rec_R51.length} logged.`); }
    if (id === "lock" && sc === "bench") { if (rec_R51.length >= 12) return; rec_R51.push([p.U, NaN, p.U / MOT_R51.R * nz_R51(p.U, 9, 3), 0]); s.msg = api.T(`堵转：U = ${f(p.U, 1)} V 时电流 ${f(rec_R51[rec_R51.length - 1][2], 3)} A（堵转时间要短，电机会发热）。`, `Locked rotor: ${f(rec_R51[rec_R51.length - 1][2], 3)} A at ${f(p.U, 1)} V (keep it short; the motor heats up).`); }
    if (id === "clr" && sc === "bench") { rec_R51.length = 0; s.msg = api.T("记录已清空。", "Records cleared."); }
    if (id === "ksub" && sc === "bench") {
      if (!rec_R51.some((r) => r[3] === 0) || !rec_R51.some((r) => r[1] === 0)) { s.msg = api.T("先做堵转（锁住转子）和空载（T = 0）各一次。", "Run a locked-rotor test and a no-load (T = 0) test first."); return; }
      const okK = Math.abs(p.Kin - MOT_R51.K) <= 0.02 * MOT_R51.K, okR = Math.abs(p.Rin - MOT_R51.R) <= 0.02 * MOT_R51.R;
      if (okK && okR) { api.done("kr"); s.msg = api.T("对了：K、R 都在 2% 以内。", "Correct: K and R both within 2%."); }
      else s.msg = (okR ? "" : api.T("R 不对：堵转时没有反电动势，R = U/I。", "R is wrong: with the rotor locked there is no back emf, R = U/I. ")) + (okK ? "" : api.T("K 不对：空载时 K = (U − I0R)/ω，ω 要换成 rad/s。", "K is wrong: at no load K = (U − I0R)/ω, with ω in rad/s."));
    }
    if (id === "nsub" && sc === "bench") { if (p.U !== 24 || Math.abs(p.T - 0.3) > 1e-9) { s.msg = api.T("先把工况设为 24 V、0.3 N·m。", "Set 24 V and 0.3 N·m first."); return; }
      const meas = N03_R51 * nz_R51(24, 0.3, 2); if (Math.abs(p.nin - meas) <= 0.015 * meas) { api.done("n"); s.msg = api.T(`对拖台实测 ${f(meas, 0)} r/min，与你的预测相符。`, `The stand measures ${f(meas, 0)} r/min, matching your prediction.`); }
      else s.msg = api.T(`实测 ${f(meas, 0)} r/min。ω = (U − R(T/K + I0))/K。`, `Measured ${f(meas, 0)} r/min. ω = (U − R(T/K + I0))/K.`); }
    if (id === "vsub" && sc === "robot") { if (Math.abs(p.vin - VAGV_R51) <= 0.02 * VAGV_R51) { api.done("agv"); s.msg = api.T(`对了：电机 ${f(omega_R51(24, 0.25) * RPM_R51, 0)} r/min，车速 ${f(VAGV_R51, 3)} m/s。`, `Correct: motor ${f(omega_R51(24, 0.25) * RPM_R51, 0)} r/min, AGV ${f(VAGV_R51, 3)} m/s.`); }
      else s.msg = api.T("不对：先按机械特性求电机转速，再除以减速比、乘轮半径。", "Not right: get the motor speed from the line, divide by the ratio, multiply by the wheel radius."); }
    if (id === "isub" && sc === "life") { if (Math.abs(p.iin - ISTALL_R51) <= 0.02 * ISTALL_R51) { api.done("life"); s.msg = api.T(`对了：${f(ISTALL_R51, 0)} A，发热 I²R = ${f(ISTALL_R51 ** 2 * DRILL_R51.R / 1000, 2)} kW，几秒就能烧坏绕组；好电钻有电流保护。`, `Correct: ${f(ISTALL_R51, 0)} A, heating I²R = ${f(ISTALL_R51 ** 2 * DRILL_R51.R / 1000, 2)} kW, enough to burn the winding in seconds; good drills limit current.`); }
      else s.msg = api.T("不对：卡死时没有反电动势，电流只受电阻限制。", "Not right: jammed, there is no back emf; only the resistance limits the current."); }
  },
  results(api) { const o = { K: MOT_R51.K.toFixed(4), R: MOT_R51.R.toFixed(3), n03: N03_R51.toFixed(0), v: VAGV_R51.toFixed(3), ist: ISTALL_R51.toFixed(0), Kin: api.p.Kin.toFixed(4), Rin: api.p.Rin.toFixed(3) };
    rec_R51.slice(0, 6).forEach((r, i) => { o[`r${i + 1}`] = `${r[0]} V, ${isNaN(r[1]) ? api.T("堵转", "locked") : r[1] + " N·m"}: ${r[2].toFixed(3)} A, ${r[3].toFixed(0)} r/min`; }); return o; },
  readouts(api, s) {
    const rows = [], f = api.fmt;
    if (api.scene === "bench") { rows.push([["记录", "Records"], rec_R51.length ? rec_R51.map((r) => `${r[0]} V/${isNaN(r[1]) ? api.T("堵转", "locked") : r[1] + " N·m"} → ${f(r[2], 3)} A, ${f(r[3], 0)} r/min`).join("; ") : "—"]); }
    if (api.scene === "robot") rows.push([["减速比 / 轮半径 / 每台转矩", "Ratio / wheel radius / torque each"], "20 / 75 mm / 0.25 N·m"]);
    if (api.scene === "life") rows.push([["电压 / 电枢电阻", "Voltage / armature resistance"], "18 V / 0.15 Ω"]);
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api) {
    const { w, h } = api, css = api.css, mu = css("--muted"), sc = api.scene, ink = css("--ink"), p = api.p;
    if (sc === "bench") {
      const o = api.plot(w * 0.1, h * 0.08, w * 0.56, h * 0.76, [], { xmin: 0, xmax: 1.3, ymin: 0, ymax: 4000, xlabel: "T / N·m", ylabel: "n / (r/min)" });
      rec_R51.filter((r) => !isNaN(r[1])).forEach((r) => api.circle(o.X(r[1]), o.Y(r[3]), 4, css("--red")));
      api.circle(o.X(p.T), o.Y(Math.min(4000, omega_R51(p.U, p.T) * RPM_R51)), 3, mu);
      api.label(api.T("红点：测得的工况（同一电压的点连成直线）", "red: recorded points (one voltage gives a straight line)"), o.X(0.02), o.Y(-300), mu, 11);
      const x = w * 0.74, y = h * 0.38; api.circle(x, y, 34, "#b0bec5", ink); api.label("M", x, y + 5, ink, 16, "center"); api.rect(x + 34, y - 6, 40, 12, "#90a4ae", ink); api.rect(x + 74, y - 28, 44, 56, "#ffcc80", ink, 4); api.label(api.T("制动器", "brake"), x + 96, y + 46, mu, 11, "center");
      api.label(`U = ${p.U} V`, x - 40, y - 50, ink, 12); api.label(`T = ${p.T} N·m`, x + 60, y - 40, ink, 12);
    }
    if (sc === "robot") { const cx = w * 0.45, cy = h * 0.5; api.rect(cx - 140, cy - 50, 280, 70, "#e3f2fd", ink, 10); api.circle(cx - 95, cy + 30, 26, "#37474f"); api.circle(cx + 95, cy + 30, 26, "#37474f");
      api.rect(cx - 70, cy - 30, 40, 26, "#b0bec5", ink); api.label("M + 20:1", cx - 50, cy - 38, ink, 11, "center"); api.arrow(cx + 150, cy - 10, cx + 220, cy - 10, css("--accent"), 2.5); api.label("v ?", cx + 228, cy - 6, css("--accent"), 13); api.label("r = 75 mm", cx + 70, cy + 76, mu, 12); }
    if (sc === "life") { const cx = w * 0.42, cy = h * 0.45; api.rect(cx - 90, cy - 30, 140, 50, "#ffa726", ink, 12); api.rect(cx - 40, cy + 20, 36, 90, "#424242", ink, 6); api.rect(cx + 50, cy - 10, 70, 10, "#9e9e9e", ink);
      api.label(api.T("钻头卡死：ω = 0", "bit jammed: ω = 0"), cx + 40, cy - 40, css("--red"), 13); api.label("18 V, R = 0.15 Ω", w * 0.08, h * 0.1, mu, 12); }
  },
});
