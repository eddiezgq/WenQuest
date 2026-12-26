// R12-4 PC 机器人控制器（设计性，规划作品“PC 机器人控制器”；第 207 轮新写）。
// 6 关节机器人，PC 做轨迹插补和控制，经现场总线给 6 个驱动器发设定值、收状态。设计选择：总线、控制频率、实时配置、SYNC、看门狗时间。
// 每周期总线占用（6 轴，每轴一发一收；示例值 / 估计）：经典 CAN 1 Mbit/s 12 帧 × 135 µs（两路 CAN 各一半）；CAN FD（仲裁 1 Mbit/s、数据 5 Mbit/s、16 字节）按每帧约 40 µs 估；
//   EtherCAT 100 Mbit/s 一帧走遍所有从站，约 25 µs。总线负载 = 每周期占用 × 频率，≤ 60%。
// 实时：高负载下最坏延迟取 R12-3 的测量（普通内核 2983 µs、实时内核 + SCHED_FIFO 128 µs、再加隔离核 49 µs），周期 ≥ 2 × 最坏延迟 + 计算时间（300 µs 或周期的一半）。
// 同步：要开 SYNC（或 EtherCAT 分布式时钟），否则末端路径误差超标（R12-2）。
// 看门狗：驱动器若 T_w 内收不到新设定值就自己按 10 m/s² 停下；末端 1 m/s 时停止距离 v·T_w + v²/2a ≤ 60 mm ⇒ T_w ≤ 10 ms；又要 ≥ 3 个周期，免得偶尔丢一帧就误停。
// 机器人：加力控，控制频率要 4 kHz，重新设计。
// 生活：汽车 ABS 每 10 ms 算一次，100 km/h 时两次计算之间车走 27.8 cm。
const BUS_R124 = [["经典 CAN 1 Mbit/s × 1", "classic CAN 1 Mbit/s × 1", 12 * 135], ["经典 CAN 1 Mbit/s × 2 路", "classic CAN 1 Mbit/s × 2", 6 * 135], ["CAN FD（数据 5 Mbit/s）", "CAN FD (5 Mbit/s data)", 12 * 40], ["EtherCAT 100 Mbit/s", "EtherCAT 100 Mbit/s", 25]];
const RT_R124 = [["普通内核", "standard kernel", 2983], ["实时内核 + SCHED_FIFO", "RT kernel + SCHED_FIFO", 128], ["实时内核 + SCHED_FIFO + 隔离核", "RT + SCHED_FIFO + isolated core", 49]];
const RATES_R124 = [1000, 2000, 4000], STOP_R124 = { v: 1, a: 10, max: 0.06 }, ABS_R124 = 100 / 3.6 * 0.01;
function check_R124(p) {
  const rate = RATES_R124[p.rate], per = 1e6 / rate, load = BUS_R124[p.bus][2] * rate / 1e6, worst = RT_R124[p.rt][2], need = 2 * worst + Math.min(300, per / 2);
  const stop = STOP_R124.v * p.tw / 1000 + STOP_R124.v ** 2 / (2 * STOP_R124.a);
  const c = { bus: load <= 0.6, rt: per >= need, sync: p.sync === 1 || p.bus === 3, wdA: stop <= STOP_R124.max + 1e-9, wdB: p.tw / 1000 >= 3 / rate - 1e-9 };
  return { ...c, ok: Object.values(c).every(Boolean), load, need, per, stop, rate };
}
const designs_R124 = {};

WQ.lab({
  title: ["R12-4 PC 机器人控制器", "R12-4 A PC robot controller"],
  goal: ["给 6 关节机器人设计 PC 控制器：选现场总线、控制频率、实时配置、同步方式和看门狗时间，让总线负载、实时余量、同步和安全停止都合格；加力控把频率提到 4 kHz 后重新设计；再算汽车 ABS 两次计算之间车走多远。",
         "Design the PC controller for a six-joint robot: choose the fieldbus, control rate, real-time setup, synchronisation and watchdog time so bus load, real-time margin, synchronisation and safe stopping all pass; redesign when force control raises the rate to 4 kHz; then work out how far a car travels between two ABS computations."],
  scenes: [
    { id: "bench", name: ["1 kHz 控制器", "A 1 kHz controller"], hide: ["ain"],
      problem: { title: ["实验台：一套能交付的 PC 控制器方案", "Test rig: a deliverable PC controller design"],
                 text: ["6 轴、1 kHz。要求：总线负载 ≤ 60%；周期 ≥ 2 × 最坏延迟 + 计算时间（最坏延迟用 R12-3 高负载下的测量）；多轴同步；看门狗 T_w 至少 3 个周期，且末端 1 m/s 时停止距离 ≤ 60 mm（驱动器按 10 m/s² 停）。逐项选好，按“评估”。", "Six axes at 1 kHz. Requirements: bus load ≤ 60%; period ≥ 2 × worst-case latency + computation (worst case from R12-3 under heavy load); synchronised axes; watchdog T_w at least three periods, and stopping distance ≤ 60 mm from 1 m/s at the tool (drives stop at 10 m/s²). Choose each item and press Evaluate."] } },
    { id: "robot", robot: true, name: ["4 kHz 力控", "4 kHz force control"], hide: ["ain"],
      problem: { title: ["机器人问题：加了力控，要 4 kHz", "Robot problem: force control needs 4 kHz"],
                 text: ["打磨要力控，力环带宽要求控制频率 4 kHz（周期 250 µs）。原来的方案哪几项不够了？重新选，让全部合格。", "Grinding needs force control, and the force loop's bandwidth needs a 4 kHz control rate (250 µs period). Which items of the old design no longer pass? Choose again so everything passes."] } },
    { id: "life", name: ["汽车 ABS", "Car ABS"], hide: ["bus", "rate", "rt", "sync", "tw"],
      problem: { title: ["生活中的例子：ABS 多久算一次才够", "Everyday example: how often must ABS compute?"],
                 text: ["ABS 控制器每 10 ms 根据轮速算一次刹车压力（示例值）。车速 100 km/h 时，两次计算之间车走多远？", "The ABS controller recomputes brake pressure from wheel speeds every 10 ms (sample value). At 100 km/h, how far does the car travel between two computations?"] } },
  ],
  params: [
    { id: "bus", name: ["总线：0 CAN × 1 / 1 CAN × 2 / 2 CAN FD / 3 EtherCAT", "Bus: 0 CAN × 1 / 1 CAN × 2 / 2 CAN FD / 3 EtherCAT"], min: 0, max: 3, step: 1, value: 0, unit: "", digits: 0 },
    { id: "rate", name: ["控制频率：0 1 / 1 2 / 2 4 kHz", "Control rate: 0 1 / 1 2 / 2 4 kHz"], min: 0, max: 2, step: 1, value: 0, unit: "", digits: 0 },
    { id: "rt", name: ["实时配置：0 普通 / 1 实时内核 + FIFO / 2 再加隔离核", "Real-time: 0 standard / 1 RT kernel + FIFO / 2 plus isolated core"], min: 0, max: 2, step: 1, value: 0, unit: "", digits: 0 },
    { id: "sync", name: ["SYNC：0 不用 / 1 用", "SYNC: 0 off / 1 on"], min: 0, max: 1, step: 1, value: 0, unit: "", digits: 0 },
    { id: "tw", name: ["看门狗时间 T_w", "Watchdog time T_w"], min: 0.5, max: 50, step: 0.5, value: 20, unit: "ms", digits: 1 },
    { id: "ain", name: ["你算出的距离", "Your distance"], min: 0, max: 2, step: 0.001, value: 0, unit: "m", digits: 3 },
  ],
  buttons: [{ id: "eval", name: ["评估", "Evaluate"], primary: true }, { id: "asub", name: ["提交距离", "Submit distance"] }],
  tasks: [
    { id: "k1", text: ["实验台：1 kHz 方案五项全部合格。", "Rig: a 1 kHz design passing all five checks."], demo: { scene: "bench", set: { bus: 2, rate: 0, rt: 1, sync: 1, tw: 5 }, press: ["eval"], wait: 1 } },
    { id: "k4", robot: true, text: ["力控：4 kHz 方案五项全部合格。", "Force control: a 4 kHz design passing all five checks."], demo: { scene: "robot", set: { bus: 3, rate: 2, rt: 2, sync: 1, tw: 2 }, press: ["eval"], wait: 1 } },
    { id: "life", text: ["ABS：算两次计算之间车走的距离，提交（差 1% 以内）。", "ABS: compute the distance between computations and submit (within 1%)."], demo: { scene: "life", set: { ain: +ABS_R124.toFixed(3) }, press: ["asub"], wait: 1 } },
  ],
  think: ["为什么经典 CAN 带不动 6 轴 1 kHz，而 EtherCAT 一帧就够？看门狗时间为什么既不能太长也不能太短？如果把位置环放进驱动器、PC 只发 250 Hz 的轨迹点，这套方案哪些要求会放宽，代价是什么？",
          "Why can classic CAN not carry six axes at 1 kHz while one EtherCAT frame suffices? Why must the watchdog time be neither too long nor too short? If the position loop moved into the drives and the PC sent trajectory points at 250 Hz, which requirements would relax, and at what cost?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; s.res = null; },
  action(id, api, s) {
    const p = api.p, sc = api.scene, f = api.fmt;
    if (id === "eval" && sc !== "life") { const c = check_R124(p); s.res = c;
      if (c.ok && c.rate === 1000 && sc === "bench") { api.done("k1"); designs_R124.k1 = { ...p }; }
      if (c.ok && c.rate === 4000 && sc === "robot") { api.done("k4"); designs_R124.k4 = { ...p }; }
      const bad = []; if (!c.bus) bad.push(api.T(`总线负载 ${f(c.load * 100, 0)}%`, `bus load ${f(c.load * 100, 0)}%`)); if (!c.rt) bad.push(api.T(`周期 ${f(c.per, 0)} µs < 需要 ${f(c.need, 0)} µs`, `period ${f(c.per, 0)} µs < needed ${f(c.need, 0)} µs`)); if (!c.sync) bad.push(api.T("没有同步", "not synchronised"));
      if (!c.wdA) bad.push(api.T(`停止距离 ${f(c.stop * 1000, 0)} mm`, `stopping distance ${f(c.stop * 1000, 0)} mm`)); if (!c.wdB) bad.push(api.T("看门狗短于 3 个周期", "watchdog under three periods"));
      s.msg = c.ok ? api.T(`全部合格（${c.rate / 1000} kHz）。`, `All pass (${c.rate / 1000} kHz).`) + (sc === "robot" && c.rate !== 4000 ? api.T(" 但力控要 4 kHz。", " But force control needs 4 kHz.") : sc === "bench" && c.rate !== 1000 ? api.T(" 这一步按 1 kHz 设计。", " This step is the 1 kHz design.") : "") : api.T("不合格：", "Fails: ") + bad.join(api.T("；", "; ")); }
    if (id === "asub" && sc === "life") { if (Math.abs(p.ain - ABS_R124) <= 0.01 * ABS_R124) { api.done("life"); s.msg = api.T(`对了：27.8 m/s × 0.01 s = ${f(ABS_R124, 3)} m。`, `Correct: 27.8 m/s × 0.01 s = ${f(ABS_R124, 3)} m.`); } else s.msg = api.T("不对：车速换成 m/s 再乘周期。", "Not right: convert the speed to m/s and multiply by the period."); }
  },
  results(api) { const o = { abs: ABS_R124.toFixed(3) }; for (const k of ["k1", "k4"]) { const d = designs_R124[k]; if (d) { const c = check_R124(d); o[`${k}bus`] = api.T(BUS_R124[d.bus][0], BUS_R124[d.bus][1]); o[`${k}rt`] = api.T(RT_R124[d.rt][0], RT_R124[d.rt][1]); o[`${k}tw`] = String(d.tw); o[`${k}load`] = (c.load * 100).toFixed(1); o[`${k}need`] = c.need.toFixed(0); o[`${k}stop`] = (c.stop * 1000).toFixed(0); } } return o; },
  readouts(api, s) { const rows = []; if (s.msg) rows.push([["结果", "Result"], s.msg]); return rows; },
  draw(api, s) {
    const { w, h } = api, css = api.css, mu = css("--muted"), sc = api.scene, ink = css("--ink"), p = api.p;
    if (sc === "life") { const y = h * 0.55; api.line(w * 0.06, y + 20, w * 0.94, y + 20, ink, 2); api.rect(w * 0.2, y - 10, 90, 28, "#1e88e5", ink, 6); api.rect(w * 0.2 + 260, y - 10, 90, 28, "rgba(30,136,229,0.35)", ink, 6);
      api.arrow(w * 0.2 + 90, y - 20, w * 0.2 + 260, y - 20, css("--red"), 2); api.label(api.T("10 ms 里走了多远？", "how far in 10 ms?"), w * 0.2 + 120, y - 30, css("--red"), 12); api.label("100 km/h", w * 0.2, y + 50, mu, 12); return; }
    const c = s.res || check_R124(p), items = [[api.T("总线负载 ≤ 60%", "bus load ≤ 60%"), c.bus, `${api.fmt(c.load * 100, 0)}%`], [api.T("实时余量", "real-time margin"), c.rt, `${api.fmt(c.per, 0)} / ${api.fmt(c.need, 0)} µs`], [api.T("多轴同步", "axis sync"), c.sync, p.bus === 3 ? "DC" : p.sync ? "SYNC" : "—"], [api.T("停止距离 ≤ 60 mm", "stop ≤ 60 mm"), c.wdA, `${api.fmt(c.stop * 1000, 0)} mm`], [api.T("看门狗 ≥ 3 周期", "watchdog ≥ 3 periods"), c.wdB, `${p.tw} ms`]];
    const x0 = w * 0.08, y0 = h * 0.14; items.forEach((it, i) => { const y = y0 + i * (h * 0.14); api.rect(x0, y, w * 0.84, h * 0.1, s.res ? (it[1] ? "#e8f5e9" : "#ffebee") : "#f5f5f5", css("--line"), 6); api.label(it[0], x0 + 14, y + h * 0.065, ink, 13); api.label(it[2], x0 + w * 0.84 - 14, y + h * 0.065, ink, 13, "right"); if (s.res) api.label(it[1] ? "✓" : "✗", x0 + w * 0.5, y + h * 0.065, it[1] ? "#2e7d32" : css("--red"), 16, "center"); });
    api.label(api.T(`方案：${BUS_R124[p.bus][0]}，${RATES_R124[p.rate] / 1000} kHz`, `design: ${BUS_R124[p.bus][1]}, ${RATES_R124[p.rate] / 1000} kHz`), x0, h * 0.08, mu, 12);
  },
});
