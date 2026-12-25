// J5-9 安全用电（第 207 轮新写）。
// TT 系统：电源中性点接地 Rn = 4 Ω，相电压 220 V。设备外壳与相线之间绝缘损坏（相线碰壳，故障电阻 Rf = 0.5 Ω）。
// 人体电阻按 1000 Ω、鞋与地面 500 Ω 计；人摸外壳时流过人体的电流 I_b。外壳保护接地 Rg = 4 Ω 时外壳电压约为 220·Rg/(Rf + Rg∥(人) + Rn)。
// 漏电保护器（RCD）：额定动作电流 30 mA，这一只实际在 22 mA 跳闸（学生不知道），动作时间 0.03 s。
// 人体电流的危险：1 mA 有感觉，10 mA 摆脱不了，30 mA 以上可能致命（取决于时间）；安全电压按 50 V 以下。
const UP_J59 = 220, RN_J59 = 4, RF_J59 = 0.5, RBODY_J59 = 1500, RG_J59 = 4, TRIP_J59 = 22;
function fault_J59(p) {                         // 返回 { Ub 外壳对地电压, Ib 人体电流 mA, Ileak 漏电流 mA, trip }
  const par = (a, b) => (a * b) / (a + b), touch = p.touch ? RBODY_J59 : Infinity;
  const Rload = p.ground ? (p.touch ? par(RG_J59, touch) : RG_J59) : (p.touch ? touch : Infinity);
  if (!isFinite(Rload)) return { Ub: UP_J59, Ib: 0, Ileak: 0, trip: false };
  const I = UP_J59 / (RF_J59 + Rload + RN_J59), U = I * Rload, Ib = p.touch ? U / RBODY_J59 * 1000 : 0;
  const trip = !!p.rcd && I * 1000 >= TRIP_J59;
  return { Ub: trip ? 0 : U, Ib: trip ? 0 : Ib, Ileak: I * 1000, trip };
}
const rec_J59 = {};
const test_J59 = { trips: [] };

WQ.lab({
  title: ["J5-9 安全用电", "J5-9 Electrical safety"],
  goal: ["看设备绝缘损坏后人摸外壳会怎样，比较不接地、保护接地、加漏电保护器三种情况；测漏电保护器的实际动作电流。",
         "See what happens when someone touches a faulty appliance's case, compare no earthing, protective earthing and an RCD, and measure an RCD's actual tripping current."],
  scenes: [
    { id: "robot", robot: true, name: ["机器人控制柜漏电", "Leaking robot cabinet"], hide: ["leak", "Iin"],
      problem: { title: ["机器人问题：控制柜外壳带电了", "Robot problem: the cabinet case is live"],
                 text: ["机器人控制柜里一根电源线的绝缘被柜门磨破，碰到了金属外壳。维修工伸手去开柜门……分别看不接地、外壳保护接地、再加漏电保护器时的情况。",
                        "In a robot cabinet a supply wire's insulation was worn through by the door and touches the metal case. A technician reaches for the door. Compare no earthing, protective earthing, and earthing plus an RCD."] } },
    { id: "life", name: ["热水器的漏电保护器", "The water heater's RCD"], hide: ["ground", "rcd", "touch", "Ibin"],
      problem: { title: ["生活中的例子：为什么每月要按一下漏电保护器的试验按钮", "Everyday example: why press the RCD's test button every month"],
                 text: ["卫生间热水器的插座都接漏电保护器，铭牌写 30 mA。用可调漏电电流测一测它到底多大电流跳闸。", "Bathroom water heaters are on an RCD rated 30 mA. Use an adjustable leakage current to find where it actually trips."] } },
  ],
  params: [
    { id: "ground", name: ["外壳保护接地：0 无 / 1 有（4 Ω）", "Protective earth: 0 none / 1 yes (4 Ω)"], min: 0, max: 1, step: 1, value: 0, unit: "", digits: 0 },
    { id: "rcd", name: ["漏电保护器：0 无 / 1 有（30 mA）", "RCD: 0 none / 1 yes (30 mA)"], min: 0, max: 1, step: 1, value: 0, unit: "", digits: 0 },
    { id: "touch", name: ["人摸外壳：0 没摸 / 1 摸了", "Person touches: 0 no / 1 yes"], min: 0, max: 1, step: 1, value: 0, unit: "", digits: 0 },
    { id: "Ibin", name: ["你算出的不接地时人体电流", "Your body current with no earthing"], min: 0, max: 300, step: 0.1, value: 0, unit: "mA", digits: 1 },
    { id: "leak", name: ["试验漏电电流", "Test leakage current"], min: 0, max: 40, step: 0.5, value: 10, unit: "mA", digits: 1 },
    { id: "Iin", name: ["你测得的动作电流", "Your tripping current"], min: 0, max: 40, step: 0.5, value: 0, unit: "mA", digits: 1 },
  ],
  buttons: [{ id: "rec", name: ["记录这种情况", "Record this case"], primary: true }, { id: "all3", name: ["三种情况各记一次", "Record all three cases"] }, { id: "test", name: ["合上试验漏电", "Apply test leakage"] }, { id: "submit", name: ["提交", "Submit"] }],
  tasks: [
    { id: "three", robot: true, text: ["控制柜：人摸外壳时，分别记录“不接地”“只接地”“接地 + 漏电保护器”三种情况的外壳电压和人体电流。只接地安全吗？", "Cabinet: with the person touching, record the case voltage and body current for no earth, earth only, and earth plus RCD. Is earthing alone safe?"],
      demo: { scene: "robot", set: { touch: 1 }, press: ["all3"], wait: 1 } },
    { id: "ib", robot: true, text: ["控制柜：按人体 1000 Ω、鞋和地面 500 Ω，算不接地时的人体电流（I = U/(Rf + R人 + Rn)，Rf = 0.5 Ω），提交（相差 5% 以内）。", "Cabinet: with body 1000 Ω and shoes/floor 500 Ω, compute the body current with no earth (I = U/(Rf + R_body + Rn)) and submit (within 5%)."],
      demo: { scene: "robot", set: { Ibin: 146.2 }, press: ["submit"], wait: 1 } },
    { id: "trip", text: ["热水器：漏电电流从小往大调，每次“合上试验漏电”，找出刚好跳闸的电流，提交（相差 1 mA 以内）。合格吗？", "Water heater: raise the leakage step by step, applying it each time, find where it just trips and submit (within 1 mA). Does it pass?"],
      demo: { scene: "life", set: { leak: 22, Iin: 22 }, press: ["test", "submit"], wait: 1 } },
  ],
  think: ["为什么只做保护接地，外壳电压还有一百多伏？漏电保护器为什么能区分“漏电”和“正常用电”？为什么要每月按试验按钮？", "Why is the case still over 100 V with earthing alone? How does an RCD tell leakage from normal load current? Why press its test button monthly?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p;
    if (id === "rec" && api.scene === "robot") {
      if (!p.touch) { s.msg = api.T("要人摸着外壳时记录。", "Record with the person touching."); return; }
      const f = fault_J59(p); rec_J59[`${p.ground}${p.rcd}`] = f;
      const keys = Object.keys(rec_J59);
      s.msg = api.T(`外壳 ${f.Ub.toFixed(1)} V，人体 ${f.Ib.toFixed(1)} mA${f.trip ? "（漏电保护器已跳闸）" : ""}`, `case ${f.Ub.toFixed(1)} V, body ${f.Ib.toFixed(1)} mA${f.trip ? " (RCD tripped)" : ""}`);
      if (["00", "10", "11"].every((k) => keys.includes(k))) api.done("three");
    }
    if (id === "all3" && api.scene === "robot") { [[0, 0], [1, 0], [1, 1]].forEach(([g, r]) => { rec_J59[`${g}${r}`] = fault_J59({ ...p, touch: 1, ground: g, rcd: r }); }); api.done("three"); s.msg = api.T("三种情况都记了。", "All three cases recorded."); }
    if (id === "test" && api.scene === "life") { const t = p.leak >= TRIP_J59; test_J59.trips.push([p.leak, t]); s.msg = t ? api.T(`${p.leak} mA：跳闸`, `${p.leak} mA: tripped`) : api.T(`${p.leak} mA：没跳`, `${p.leak} mA: held`); }
    if (id === "submit") {
      if (api.scene === "robot") {
        const Ib = UP_J59 / (RF_J59 + RBODY_J59 + RN_J59) * 1000;
        if (Math.abs(p.Ibin / Ib - 1) <= 0.05) { api.done("ib"); s.msg = api.T(`对了：约 ${Ib.toFixed(0)} mA，足以致命。`, `Correct: about ${Ib.toFixed(0)} mA, potentially lethal.`); }
        else s.msg = api.T("不对：I = 220 V / (0.5 + 1500 + 4) Ω。", "Not quite: I = 220 V / (0.5 + 1500 + 4) Ω.");
      } else {
        const tr = test_J59.trips, ok = tr.some((q) => q[1]) && tr.length >= 1;
        if (!ok) { s.msg = api.T("先做试验，找到会跳闸的电流。", "Test until it trips first."); return; }
        if (Math.abs(p.Iin - TRIP_J59) <= 1) { api.done("trip"); s.msg = api.T("对了：22 mA 跳闸，小于额定 30 mA，合格。", "Correct: trips at 22 mA, below the rated 30 mA: it passes."); }
        else s.msg = api.T("不对：找刚好跳闸的那个电流。", "Not quite: find the current where it just trips.");
      }
    }
  },
  results(api) {
    if (api.scene === "robot") { const o = {}; [["00", "n"], ["10", "g"], ["11", "r"]].forEach(([k, n]) => { const f = rec_J59[k]; if (f) { o[`U${n}`] = f.Ub.toFixed(1); o[`I${n}`] = f.Ib.toFixed(1); } }); return o; }
    const o = {}; test_J59.trips.slice(-8).forEach(([I, t], i) => { o[`L${i + 1}`] = String(I); o[`T${i + 1}`] = t ? "跳" : "不跳"; }); return o;
  },
  readouts(api, s) {
    const p = api.p, T = api.T, f = api.fmt;
    if (api.scene === "life") {
      const rows = [[["漏电保护器额定动作电流", "RCD rated tripping current"], "30 mA"]];
      if (test_J59.trips.length) rows.push([["试验记录", "Tests"], test_J59.trips.slice(-8).map(([I, t]) => `${I} mA ${t ? T("跳", "trip") : T("不跳", "hold")}`).join("；")]);
      if (s.msg) rows.push([["提示", "Note"], s.msg]);
      return rows;
    }
    const r = fault_J59(p), danger = r.Ib >= 30 ? T("可能致命", "potentially lethal") : r.Ib >= 10 ? T("摆脱不了", "cannot let go") : r.Ib >= 1 ? T("有感觉", "felt") : T("安全", "safe");
    const rows = [[["外壳对地电压", "Case-to-earth voltage"], `${f(r.Ub, 1)} V${r.Ub > 50 ? T("（超过 50 V 安全电压）", " (above the 50 V safe limit)") : ""}`],
                  [["人体电流", "Body current"], p.touch ? `${f(r.Ib, 1)} mA：${danger}` : T("（没摸）", "(not touching)")],
                  [["漏电保护器", "RCD"], p.rcd ? (r.trip ? T("已跳闸，断电", "tripped: power off") : T("没动作", "not tripped")) : T("没装", "none")]];
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api) {
    const { w, h } = api, css = api.css, p = api.p;
    if (api.scene === "life") {
      const tripped = test_J59.trips.length && test_J59.trips[test_J59.trips.length - 1][1];
      api.rect(w * 0.18, h * 0.2, w * 0.24, h * 0.5, "#eceff1", css("--ink"), 10);
      api.label("RCD 30 mA", w * 0.3, h * 0.28, css("--ink"), 13, "center");
      api.rect(w * 0.27, h * (tripped ? 0.5 : 0.36), w * 0.06, h * 0.1, tripped ? "#90a4ae" : "#43a047", css("--ink"), 4);
      api.label(tripped ? api.T("已跳闸", "tripped") : api.T("合闸", "on"), w * 0.3, h * 0.66, css("--ink"), 13, "center");
      api.label(api.T(`试验漏电 ${p.leak} mA`, `test leakage ${p.leak} mA`), w * 0.62, h * 0.45, css("--ink"), 14);
      return;
    }
    const r = fault_J59(p);
    api.rect(w * 0.3, h * 0.12, w * 0.24, h * 0.56, "#b0bec5", css("--ink"), 6);
    api.label(api.T("机器人控制柜", "robot cabinet"), w * 0.42, h * 0.2, css("--ink"), 13, "center");
    api.line(w * 0.06, h * 0.3, w * 0.36, h * 0.3, css("--red"), 3); api.label("L", w * 0.06, h * 0.27, css("--red"), 13);
    api.label(api.T("绝缘破损，碰壳", "worn insulation touches the case"), w * 0.36, h * 0.36, css("--red"), 12);
    if (p.ground) { api.line(w * 0.42, h * 0.68, w * 0.42, h * 0.86, "#2e7d32", 3); api.label("PE 4 Ω", w * 0.44, h * 0.8, "#2e7d32", 12); }
    if (p.rcd) api.label(api.T(r.trip ? "RCD 已跳闸" : "RCD", r.trip ? "RCD tripped" : "RCD"), w * 0.06, h * 0.22, r.trip ? css("--accent") : css("--ink"), 13);
    api.line(0, h * 0.86, w, h * 0.86, css("--ink"), 2);
    // 人
    const px = w * 0.68, py = h * 0.86;
    api.circle(px, py - 150, 14, p.touch && r.Ib > 10 ? "#ffcdd2" : css("--panel"), css("--ink"));
    api.line(px, py - 136, px, py - 70, css("--ink"), 3); api.line(px, py - 70, px - 16, py, css("--ink"), 3); api.line(px, py - 70, px + 16, py, css("--ink"), 3);
    api.line(px, py - 120, p.touch ? w * 0.54 : px + 26, p.touch ? h * 0.45 : py - 90, css("--ink"), 3);
    if (p.touch && r.Ib > 0) api.label(`${r.Ib.toFixed(0)} mA`, px + 20, py - 100, r.Ib >= 30 ? css("--red") : css("--ink"), 14);
  },
});
