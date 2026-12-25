// J2-2 惠斯通电桥测电阻（第 207 轮新写）。
// 比率臂 R1/R2 取 0.01、0.1、1、10、100（标称值；真实比率有 +0.20% 的误差，学生不知道），比较臂 R3 电阻箱（0.1 Ω 一挡），电源 3.0 V。
// 检流计偏转 d = S·U_g（S = 2.0 格/mV，U_g 为桥路两点电压差），|d| ≤ 0.2 格算平衡。Rx = (R1/R2)·R3。
// 交换法：把 Rx 与 R3 对调重新平衡得 R3′，Rx = √(R3·R3′)，消去比率臂误差。
// 真值：应变片（受拉）350.71 Ω；NTC 热敏电阻（25 °C）9.873 kΩ。
const RX_J22 = { robot: 350.71, life: 9873 };
const RATIOS_J22 = [0.01, 0.1, 1, 10, 100], ERR_J22 = 1.002, E_J22 = 3.0;
const rec_J22 = { robot: {}, life: {} };
WQ.lab({
  title: ["J2-2 惠斯通电桥测电阻", "J2-2 Measuring resistance with a Wheatstone bridge"],
  goal: ["用惠斯通电桥测中值电阻，选合适的比率臂，用交换法消去比率臂误差，测出电桥灵敏度。",
         "Measure medium resistances with a Wheatstone bridge, choose the ratio arm, remove the ratio-arm error by the exchange method and find the bridge's sensitivity."],
  scenes: [
    { id: "robot", robot: true, name: ["机器人手腕力传感器的应变片", "Strain gauge in a robot wrist sensor"],
      problem: { title: ["机器人问题：应变片受力后电阻变了多少", "Robot problem: how much a strain gauge's resistance changes"],
                 text: ["机器人手腕六维力传感器里贴着 350 Ω 应变片。拧上 5 kg 砝码后应变片被拉长，阻值略增。用电桥测出受拉后的阻值，算出相对变化。",
                        "A robot wrist's six-axis force sensor carries 350 Ω strain gauges. With a 5 kg weight the gauge stretches and its resistance rises slightly. Measure it with the bridge and find the relative change."] } },
    { id: "life", name: ["热敏电阻", "Thermistor"],
      problem: { title: ["生活中的例子：电子体温计里的热敏电阻", "Everyday example: the thermistor in a digital thermometer"],
                 text: ["电子体温计、空调里用 10 kΩ 的 NTC 热敏电阻测温。在 25 °C 恒温下测它的阻值。", "Digital thermometers and air conditioners measure temperature with a 10 kΩ NTC thermistor. Measure it at 25 °C."] } },
  ],
  params: [
    { id: "ratio", name: ["比率臂 R1/R2：0 → 0.01，1 → 0.1，2 → 1，3 → 10，4 → 100", "Ratio R1/R2: 0 → 0.01, 1 → 0.1, 2 → 1, 3 → 10, 4 → 100"], min: 0, max: 4, step: 1, value: 2, unit: "", digits: 0 },
    { id: "R3", name: ["比较臂 R3", "Arm R3"], min: 0, max: 9999.9, step: 0.1, value: 100, unit: "Ω", digits: 1 },
    { id: "swap", name: ["交换 Rx 与 R3：0 原位 / 1 对调", "Exchange Rx and R3: 0 normal / 1 swapped"], min: 0, max: 1, step: 1, value: 0, unit: "", digits: 0 },
    { id: "Rin", name: ["你测得的 Rx", "Your Rx"], min: 0, max: 20000, step: 0.01, value: 0, unit: "Ω", digits: 2 },
  ],
  buttons: [{ id: "rec", name: ["平衡了，记录", "Balanced: record"], primary: true }, { id: "submit", name: ["提交 Rx", "Submit Rx"] }],
  tasks: [
    { id: "bal", robot: true, text: ["应变片：选比率臂让 R3 用满四位有效数字，调到平衡并记录。", "Strain gauge: choose the ratio so R3 uses four significant figures, balance and record."],
      demo: { scene: "robot", set: { ratio: 1, R3: 3500.1, swap: 0 }, press: ["rec"], wait: 1 } },
    { id: "swap", robot: true, text: ["应变片：再用交换法平衡一次，由 Rx = √(R3·R3′) 算出 Rx 并提交（相差 0.02% 以内；只测一次会差 0.2%）。", "Strain gauge: balance again with Rx and R3 exchanged, compute Rx = √(R3·R3′) and submit (within 0.02%; one balance alone is 0.2% off)."],
      demo: { scene: "robot", set: { ratio: 2, R3: 351.4, swap: 1, Rin: 350.71 }, press: ["rec", "submit"], wait: 1 } },
    { id: "life", text: ["热敏电阻：测出阻值并提交（相差 0.3% 以内）；想想比率臂怎么选灵敏度最高。", "Thermistor: measure and submit (within 0.3%); think which ratio gives the best sensitivity."],
      demo: { scene: "life", set: { ratio: 3, R3: 985.3, swap: 0, Rin: 9873 }, press: ["rec", "submit"], wait: 1 } },
  ],
  think: ["为什么比率臂要选得让 R3 有四位有效数字？电源电压提高一倍，灵敏度怎样变？交换法为什么能消去比率臂误差？",
          "Why choose the ratio so R3 has four significant figures? How does the sensitivity change if the supply doubles? Why does the exchange method cancel the ratio-arm error?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const d = defl_J22(api), r = rec_J22[api.scene];
    if (id === "rec") {
      if (Math.abs(d) > 0.2) { s.msg = api.T(`还没平衡（${d.toFixed(2)} 格）。`, `Not balanced yet (${d.toFixed(2)} div).`); return; }
      r[api.p.swap ? "b" : "a"] = { k: RATIOS_J22[api.p.ratio], R3: api.p.R3 };
      if (api.scene === "robot" && !api.p.swap && api.p.R3 >= 1000) api.done("bal");
      s.msg = api.T("已记录。", "Recorded.");
    }
    if (id === "submit") {
      const ok = Math.abs(api.p.Rin / RX_J22[api.scene] - 1);
      if (api.scene === "robot") {
        if (!(r.a && r.b)) { s.msg = api.T("要原位、对调各平衡记录一次。", "Record one balance in each position first."); return; }
        if (ok <= 0.0002) { api.done("swap"); s.msg = api.T("对了。", "Correct."); } else s.msg = api.T("不对：同一比率臂下 Rx = √(R3·R3′)。", "Not quite: with the same ratio, Rx = √(R3·R3′).");
      } else if (!r.a && !r.b) s.msg = api.T("先平衡并记录。", "Balance and record first.");
      else if (ok <= 0.003) { api.done("life"); s.msg = api.T("对了。", "Correct."); } else s.msg = api.T("不对。", "Not quite.");
    }
  },
  results(api) { const r = rec_J22[api.scene], o = {}; if (r.a) { o.ka = r.a.k; o.R3a = r.a.R3.toFixed(1); } if (r.b) { o.kb = r.b.k; o.R3b = r.b.R3.toFixed(1); } return o; },
  readouts(api, s) {
    const d = defl_J22(api), r = rec_J22[api.scene], f = api.fmt;
    const rows = [[["比率臂（标称）", "Ratio (nominal)"], String(RATIOS_J22[api.p.ratio])], [["检流计偏转", "Galvanometer"], `${f(d, 2)} ${api.T("格", "div")}${Math.abs(d) <= 0.2 ? api.T("（平衡）", " (balanced)") : ""}`],
                  [["灵敏度：R3 改 1 Ω 偏转", "Sensitivity: deflection per 1 Ω of R3"], `${f(Math.abs(defl_J22({ ...api, p: { ...api.p, R3: api.p.R3 + 1 } }) - d), 3)} ${api.T("格", "div")}`]];
    if (r.a) rows.push([["原位平衡", "Normal balance"], `k = ${r.a.k}，R3 = ${r.a.R3.toFixed(1)} Ω`]);
    if (r.b) rows.push([["对调平衡", "Exchanged balance"], `k = ${r.b.k}，R3′ = ${r.b.R3.toFixed(1)} Ω`]);
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api) {
    const { w, h } = api, css = api.css, d = defl_J22(api);
    const cx = w * 0.36, cy = h * 0.5, r = Math.min(w * 0.22, h * 0.36);
    const T = [cx, cy - r], B = [cx, cy + r], L = [cx - r, cy], R = [cx + r, cy];
    const arm = (p, q, name, col) => { api.line(...p, ...q, col, 3); api.label(name, (p[0] + q[0]) / 2 + (p[0] < q[0] ? -6 : 6), (p[1] + q[1]) / 2, col, 13, p[0] < q[0] ? "right" : "left"); };
    const sw = api.p.swap;
    arm(L, T, sw ? "R3" : "Rx", css("--accent")); arm(T, R, "R1", css("--ink"));
    arm(L, B, sw ? "Rx" : "R3", "#2e7d32"); arm(B, R, "R2", css("--ink"));
    api.line(T[0], T[1], B[0], B[1], css("--muted"), 1);
    api.circle(cx, cy, 22, css("--panel"), css("--ink"));
    const a = Math.max(-1, Math.min(1, d / 10)) * 1.1;
    api.line(cx, cy + 14, cx + Math.sin(a) * 18, cy + 14 - Math.cos(a) * 26, css("--red"), 2);
    api.label("G", cx, cy + 30 + 12, css("--ink"), 12, "center");
    api.line(L[0], L[1], L[0] - 30, L[1], css("--ink"), 2); api.line(R[0], R[1], R[0] + 30, R[1], css("--ink"), 2);
    api.label(api.T(`E = ${E_J22} V`, `E = ${E_J22} V`), cx, cy + r + 36, css("--muted"), 12, "center");
    api.label(api.T("检流计指针：向右 = R3 偏大", "needle right = R3 too large"), w * 0.64, h * 0.2, css("--muted"), 12);
  },
});

function defl_J22(api) {                       // 检流计偏转（格）：左上 Rx、右上 R1、左下 R3、右下 R2；比率 R1/R2 = k
  const k = RATIOS_J22[api.p.ratio] * ERR_J22, Rx = RX_J22[api.scene], R3 = api.p.R3;
  const up = api.p.swap ? R3 : Rx, down = api.p.swap ? Rx : R3;
  // 上支路 Rx—R1，下支路 R3—R2；平衡条件 up/down = R1/R2 → 按定义 Rx = k·R3（k 是 R1/R2，左边 Rx 对 R3）
  const R1 = 1000 * k, R2 = 1000;                       // 平衡：up/R1 = down/R2，即 up = k·down
  const vTop = E_J22 * R1 / (up + R1), vBot = E_J22 * R2 / (down + R2);
  return (vBot - vTop) * 1000 * 2.0 * (api.p.swap ? -1 : 1) * -1;
}
