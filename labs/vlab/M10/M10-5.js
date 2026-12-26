// M10-5 温度测量（第 207 轮新写）。对标温度测量实验台：热电偶（冷端补偿）、铂电阻（二线、三线、四线接法）、传感器的动态响应。
// 热电偶：E = S·(T热 − T冷)，K 型在 0–500 °C 近似 S ≈ 0.041 mV/°C（线性近似，示例；精确计算查分度表）。
// 铂电阻 Pt100（IEC 60751，t ≥ 0）：R = 100·(1 + At + Bt²)，A = 3.9083×10⁻³、B = −5.775×10⁻⁷。二线制把两根导线电阻 2r 也算进去；三线制在电桥里抵消；四线制完全不受导线影响。
// 一阶传感器阶跃响应：T(t) = T∞ − (T∞ − T0)e^{−t/τ}，到 63.2% 的时间就是 τ。体温计示例：τ = 20 s（示例值）。
const S_M105 = 0.041, TC_M105 = { hot: 400, cold: 25 }, E_M105 = S_M105 * (TC_M105.hot - TC_M105.cold);
const PT_M105 = (t) => 100 * (1 + 3.9083e-3 * t - 5.775e-7 * t * t);
const PTinv_M105 = (R) => { const A = 3.9083e-3, B = -5.775e-7; return (-A + Math.sqrt(A * A - 4 * B * (1 - R / 100))) / (2 * B); };
const RT_M105 = { t: 100, r: 0.5 }, ERR2_M105 = PTinv_M105(PT_M105(RT_M105.t) + 2 * RT_M105.r) - RT_M105.t;
const meas_M105 = (wiring) => PTinv_M105(PT_M105(RT_M105.t) + [2 * RT_M105.r, 0.01, 0][wiring]) ;          // 三线制剩下导线不一致造成的一点点（示例 0.01 Ω）
const TH_M105 = { tau: 20, T0: 25, Tf: 37 }, TNEED_M105 = TH_M105.tau * Math.log((TH_M105.Tf - TH_M105.T0) / 0.1);
const rec_M105 = [];

WQ.lab({
  title: ["M10-5 温度测量", "M10-5 Temperature measurement"],
  goal: ["热电偶测温要做冷端补偿；铂电阻的导线电阻会带来误差，三线制、四线制怎样消除；由阶跃响应求传感器时间常数，算体温计要夹多久。",
         "A thermocouple needs cold-junction compensation; an RTD's lead resistance causes error that three- and four-wire connections remove; find a sensor's time constant from its step response and work out how long to hold a thermometer."],
  scenes: [
    { id: "bench", name: ["热电偶测炉温", "Thermocouple in a furnace"], hide: ["err", "wiring", "tn"],
      problem: { title: ["实验台：K 型热电偶，冷端在室温", "Test rig: a type-K thermocouple with its cold end at room temperature"],
                 text: ["热电偶插在电炉里，冷端接线盒在 25 °C 的室温里，毫伏表读到热电势。炉温是多少？（K 型按 0.041 mV/°C 近似）", "The thermocouple is in a furnace; its cold-end terminal box sits at 25 °C room temperature and a millivoltmeter reads the EMF. What is the furnace temperature? (Type K approximated as 0.041 mV/°C.)"] } },
    { id: "robot", robot: true, name: ["关节电机绕组测温", "Joint-motor winding temperature"], hide: ["Tin", "tn"],
      problem: { title: ["机器人问题：电机温度读高了 2 度多", "Robot problem: the motor temperature reads over 2 °C high"],
                 text: ["关节电机绕组埋了 Pt100，信号线穿过机械臂到控制柜，每根导线电阻 0.5 Ω。绕组实际 100 °C，二线制读数偏高多少？换哪种接法能让误差小于 0.2 °C？", "A Pt100 is buried in the joint-motor winding; its leads run through the arm to the cabinet at 0.5 Ω each. With the winding truly at 100 °C, how high does a two-wire reading come out? Which connection gets the error below 0.2 °C?"] } },
    { id: "life", name: ["电子体温计", "Electronic thermometer"], hide: ["Tin", "err", "wiring"],
      problem: { title: ["生活中的例子：体温计要夹多久", "Everyday example: how long to hold a thermometer"],
                 text: ["体温计从 25 °C 放到 37 °C 的腋下，读数按一阶系统上升（右图）。先读出时间常数，再算读数离真实体温不到 0.1 °C 要等多久。", "The thermometer goes from 25 °C into a 37 °C armpit and its reading rises as a first-order system (right). Read the time constant, then work out how long until the reading is within 0.1 °C."] } },
  ],
  params: [
    { id: "Tin", name: ["你算出的炉温", "Your furnace temperature"], min: 0, max: 1000, step: 0.5, value: 0, unit: "°C", digits: 1 },
    { id: "err", name: ["你算出的二线制误差", "Your two-wire error"], min: 0, max: 5, step: 0.01, value: 0, unit: "°C", digits: 2 },
    { id: "wiring", name: ["接法：0 二线 / 1 三线 / 2 四线", "Wiring: 0 two / 1 three / 2 four"], min: 0, max: 2, step: 1, value: 0, unit: "", digits: 0 },
    { id: "tn", name: ["你算出的等待时间", "Your waiting time"], min: 0, max: 300, step: 0.5, value: 0, unit: "s", digits: 1 },
  ],
  buttons: [{ id: "rec", name: ["记录读数", "Record reading"], primary: true }, { id: "sub", name: ["提交", "Submit"] }],
  tasks: [
    { id: "cjc", text: ["热电偶：由热电势和冷端温度算炉温，提交（差 1 °C 以内）。忘了冷端补偿会差多少？", "Thermocouple: from the EMF and cold-end temperature compute the furnace temperature and submit (within 1 °C). How far off without compensation?"],
      demo: { scene: "bench", set: { Tin: TC_M105.hot }, press: ["sub"], wait: 1 } },
    { id: "rtd", robot: true, text: ["电机绕组：算二线制的温度误差，提交（差 0.05 °C 以内）。", "Motor winding: compute the two-wire temperature error and submit (within 0.05 °C)."],
      demo: { scene: "robot", set: { err: +ERR2_M105.toFixed(2) }, press: ["sub"], wait: 1 } },
    { id: "wire", robot: true, text: ["电机绕组：三种接法各记录一次读数，找出误差小于 0.2 °C 的接法。", "Motor winding: record a reading with each connection and find those with error below 0.2 °C."],
      demo: { scene: "robot", set: {}, press: [], steps: [0, 1, 2].map((k) => ({ set: { wiring: k }, press: ["rec"] })), wait: 1 } },
    { id: "therm", text: ["体温计：读出时间常数，算读数到 37 °C 差 0.1 °C 以内要等的时间，提交（差 2% 以内）。", "Thermometer: read the time constant and compute the time to come within 0.1 °C of 37 °C; submit (within 2%)."],
      demo: { scene: "life", set: { tn: +TNEED_M105.toFixed(1) }, press: ["sub"], wait: 1 } },
  ],
  think: ["热电偶测的是哪两点的温差？为什么要用补偿导线把冷端引到温度稳定的地方？三线制为什么能抵消导线电阻？时间常数小的传感器有什么代价？", "Which two points does a thermocouple measure between? Why carry the cold end to a stable place with compensating cable? Why does three-wire cancel lead resistance? What does a small time constant cost?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p, sc = api.scene;
    if (id === "rec" && sc === "robot") { const t = meas_M105(p.wiring); rec_M105.push({ wiring: p.wiring, t }); s.msg = api.T(`读数 ${t.toFixed(2)} °C`, `reading ${t.toFixed(2)} °C`); if (new Set(rec_M105.map((r) => r.wiring)).size === 3) api.done("wire"); }
    if (id === "sub") {
      if (sc === "bench") { if (Math.abs(p.Tin - TC_M105.hot) <= 1) { api.done("cjc"); s.msg = api.T(`对了：${TC_M105.hot} °C；不补偿会读成 ${(E_M105 / S_M105).toFixed(0)} °C。`, `Correct: ${TC_M105.hot} °C; uncompensated you would read ${(E_M105 / S_M105).toFixed(0)} °C.`); } else s.msg = api.T("不对：T热 = E/S + T冷。", "Not quite: T_hot = E/S + T_cold."); }
      if (sc === "robot") { if (Math.abs(p.err - ERR2_M105) <= 0.05) { api.done("rtd"); s.msg = api.T(`对了：约 ${ERR2_M105.toFixed(2)} °C。`, `Correct: about ${ERR2_M105.toFixed(2)} °C.`); } else s.msg = api.T("不对：二线制多算了 2r = 1 Ω。", "Not quite: two-wire adds 2r = 1 Ω."); }
      if (sc === "life") { if (Math.abs(p.tn / TNEED_M105 - 1) <= 0.02) { api.done("therm"); s.msg = api.T(`对了：约 ${TNEED_M105.toFixed(0)} s，差不多 5τ。`, `Correct: about ${TNEED_M105.toFixed(0)} s, nearly 5τ.`); } else s.msg = api.T("不对：12·e^{−t/τ} = 0.1。", "Not quite: 12·e^{−t/τ} = 0.1."); }
    }
  },
  results() { const o = {}; rec_M105.slice(-6).forEach((r, i) => { o[`w${i + 1}`] = ["二线", "三线", "四线"][r.wiring]; o[`t${i + 1}`] = r.t.toFixed(2); }); return o; },
  readouts(api, s) {
    const p = api.p, sc = api.scene, f = api.fmt, rows = [];
    if (sc === "bench") rows.push([["热电势", "EMF"], `${f(E_M105, 3)} mV`], [["冷端温度", "Cold-end temperature"], `${TC_M105.cold} °C`]);
    if (sc === "robot") rows.push([["当前接法读数", "Reading with this wiring"], `${f(meas_M105(p.wiring), 2)} °C`], [["导线电阻（每根）", "Lead resistance (each)"], "0.5 Ω"]);
    if (sc === "life") rows.push([["起始 / 腋下温度", "Start / armpit"], "25 / 37 °C"]);
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api) {
    const { w, h } = api, css = api.css, p = api.p, sc = api.scene;
    if (sc === "life") { const pts = []; for (let t = 0; t <= 150; t += 1) pts.push([t, TH_M105.Tf - (TH_M105.Tf - TH_M105.T0) * Math.exp(-t / TH_M105.tau)]);
      const o = api.plot(w * 0.08, h * 0.08, w * 0.88, h * 0.76, [{ pts }], { xmin: 0, xmax: 150, ymin: 24, ymax: 38, xlabel: "t / s", ylabel: "T / °C" });
      for (let t = 0; t <= 150; t += 10) api.line(o.X(t), o.Y(24), o.X(t), o.Y(38), "rgba(0,0,0,0.05)", 1); for (let T = 25; T <= 37; T += 1) api.line(o.X(0), o.Y(T), o.X(150), o.Y(T), "rgba(0,0,0,0.05)", 1); return; }
    if (sc === "bench") { const x0 = w * 0.1, y0 = h * 0.5; api.rect(x0, y0 - 60, 140, 120, "#ffccbc", css("--ink"), 6); api.label(api.T("电炉", "furnace"), x0 + 10, y0 - 40, css("--ink"), 12);
      api.line(x0 + 70, y0, x0 + 320, y0 - 10, css("--red"), 3); api.line(x0 + 70, y0 + 6, x0 + 320, y0 + 10, css("--accent"), 3); api.rect(x0 + 320, y0 - 30, 60, 60, "#eceff1", css("--ink"), 4); api.label(api.T("冷端 25 °C", "cold end 25 °C"), x0 + 300, y0 + 50, css("--muted"), 11);
      api.rect(x0 + 440, y0 - 30, 90, 60, "#263238", null, 6); api.label(`${E_M105.toFixed(3)} mV`, x0 + 450, y0 + 6, "#80cbc4", 14); return; }
    const x0 = w * 0.08, y0 = h * 0.5; api.rect(x0, y0 - 30, 60, 60, "#ffe0b2", css("--ink"), 4); api.label("Pt100", x0 + 8, y0 + 4, css("--ink"), 12);
    const n = [2, 3, 4][p.wiring]; for (let k = 0; k < n; k++) api.line(x0 + 60, y0 - 20 + k * 40 / (n - 1), x0 + w * 0.6, y0 - 20 + k * 40 / (n - 1), [css("--red"), css("--accent"), "#2e7d32", "#6a1b9a"][k], 2);
    api.rect(x0 + w * 0.6, y0 - 40, 100, 80, "#263238", null, 6); api.label(`${meas_M105(p.wiring).toFixed(2)} °C`, x0 + w * 0.6 + 10, y0 + 6, "#80cbc4", 14);
    api.label(api.T(`${n} 根线穿过机械臂（每根 0.5 Ω）`, `${n} leads through the arm (0.5 Ω each)`), x0 + 70, y0 - 40, css("--muted"), 11);
  },
});
