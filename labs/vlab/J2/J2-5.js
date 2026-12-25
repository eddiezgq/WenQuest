// J2-5 霍尔效应测磁场（第 207 轮新写）。
// 霍尔元件放在电磁铁气隙里，霍尔灵敏度 K_H = 180 mV/(mA·T)（铭牌）。气隙磁场 B = 0.430 T/A × I_M（学生不知道）。
// 测得电压 U = ±K_H·I_s·B + 不等位电压 r0·(±I_s)（r0 = 2.0 mV/mA）+ 温差电压 0.05 mV；电压表读到 0.01 mV。
// 换向法：I_s、B 各正反一次，四个读数 U_H = (U1 − U2 + U3 − U4)/4 消去不等位电压和温差电压。
const KH_J25 = 180, KB_J25 = 0.430, R0_J25 = 2.0, UE_J25 = 0.05;
const u_J25 = (Is, IM, sI, sB) => Math.round((KH_J25 * sI * Is * sB * KB_J25 * IM + R0_J25 * sI * Is + UE_J25) * 100) / 100;     // mV
const rec_J25 = {};          // "IM" → {"++": U, "+-": U, "--": U, "-+": U}
const COMB_J25 = [["++", 1, 1], ["+-", 1, -1], ["--", -1, -1], ["-+", -1, 1]];
const uh_J25 = (r) => (r["++"] - r["+-"] + r["--"] - r["-+"]) / 4;

WQ.lab({
  title: ["J2-5 霍尔效应测磁场", "J2-5 Measuring magnetic field with the Hall effect"],
  goal: ["用换向法测霍尔电压，消去副效应，算出电磁铁气隙的磁感应强度，验证 B 与励磁电流成正比。",
         "Measure the Hall voltage with current and field reversals to cancel side effects, compute the gap field of an electromagnet and check that B is proportional to the magnet current."],
  scenes: [
    { id: "robot", robot: true, name: ["关节电机的磁场", "Joint motor field"], hide: ["kin"],
      problem: { title: ["机器人问题：磁铁退磁了没有", "Robot problem: has the magnet weakened"],
                 text: ["关节电机里的磁场强弱决定转矩常数。维修时用霍尔探头测磁场。先在电磁铁上练：I_M = 0.500 A 时气隙磁场是多少？",
                        "The field in a joint motor sets its torque constant; servicing uses a Hall probe. Practise on an electromagnet first: what is the gap field at I_M = 0.500 A?"] } },
    { id: "life", name: ["B 与励磁电流的关系", "B against magnet current"], hide: ["Bin"],
      problem: { title: ["生活中的例子：手机皮套的霍尔开关", "Everyday example: the Hall switch of a phone case"],
                 text: ["手机皮套一合上屏幕就灭，靠的是皮套里的小磁铁和手机里的霍尔开关。霍尔电压正比于磁场。", "Closing a phone case turns off the screen thanks to a small magnet and a Hall switch; the Hall voltage is proportional to the field."] } },
  ],
  params: [
    { id: "Is", name: ["工作电流 I_s", "Working current I_s"], min: 0, max: 10, step: 0.1, value: 5, unit: "mA", digits: 1 },
    { id: "IM", name: ["励磁电流 I_M", "Magnet current I_M"], min: 0, max: 0.8, step: 0.01, value: 0.5, unit: "A", digits: 2 },
    { id: "sI", name: ["I_s 方向：0 正 / 1 反", "I_s direction: 0 + / 1 −"], min: 0, max: 1, step: 1, value: 0, unit: "", digits: 0 },
    { id: "sB", name: ["I_M 方向：0 正 / 1 反", "I_M direction: 0 + / 1 −"], min: 0, max: 1, step: 1, value: 0, unit: "", digits: 0 },
    { id: "Bin", name: ["你算出的 B", "Your B"], min: 0, max: 0.5, step: 0.001, value: 0, unit: "T", digits: 3 },
    { id: "kin", name: ["你算出的 B/I_M 斜率", "Your slope B/I_M"], min: 0, max: 1, step: 0.001, value: 0, unit: "T/A", digits: 3 },
  ],
  buttons: [{ id: "rec", name: ["记录这个读数", "Record this reading"], primary: true }, { id: "four", name: ["四种方向各测一次", "All four directions"] },
            { id: "sweep", name: ["I_M 取 0.1–0.5 A 各测四次", "Four readings at I_M = 0.1–0.5 A"] }, { id: "submit", name: ["提交", "Submit"] }],
  tasks: [
    { id: "four", robot: true, text: ["I_s = 5.0 mA、I_M = 0.50 A：I_s 和 I_M 各正反换向，记下四个读数，算出 U_H。", "I_s = 5.0 mA, I_M = 0.50 A: reverse I_s and I_M to get four readings and compute U_H."],
      demo: { scene: "robot", set: { Is: 5, IM: 0.5 }, press: ["four"], wait: 1 } },
    { id: "B", robot: true, text: ["由 B = U_H/(K_H·I_s) 算出气隙磁场并提交（相差 2% 以内；只用一个读数会差 5%）。", "Compute B = U_H/(K_H·I_s) and submit (within 2%; one reading alone is 5% off)."],
      demo: { scene: "robot", set: { Is: 5, IM: 0.5, Bin: 0.215 }, press: ["four", "submit"], wait: 1 } },
    { id: "slope", text: ["I_M 取 0.1–0.5 A 各测四次，作 B–I_M 图，求斜率并提交（相差 2% 以内）。", "Take four readings at I_M = 0.1–0.5 A, plot B against I_M and submit the slope (within 2%)."],
      demo: { scene: "life", set: { Is: 5, kin: 0.43 }, press: ["sweep", "submit"], wait: 1 } },
  ],
  think: ["不等位电压是怎么来的？为什么它随 I_s 换向、不随 B 换向？电磁铁电流再加大，B 还会成正比吗？", "Where does the misalignment voltage come from? Why does it follow I_s but not B? Will B stay proportional if the magnet current keeps rising?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p, key = p.IM.toFixed(2);
    const put = (IM, c, sI, sB) => { const k = IM.toFixed(2); (rec_J25[k] = rec_J25[k] || {})[c] = u_J25(p.Is, IM, sI, sB); };
    if (id === "rec") { const c = COMB_J25.find((q) => q[1] === (p.sI ? -1 : 1) && q[2] === (p.sB ? -1 : 1)); put(p.IM, c[0], c[1], c[2]); }
    if (id === "four") COMB_J25.forEach(([c, sI, sB]) => put(p.IM, c, sI, sB));
    if (id === "sweep") [0.1, 0.2, 0.3, 0.4, 0.5].forEach((IM) => COMB_J25.forEach(([c, sI, sB]) => put(IM, c, sI, sB)));
    const r = rec_J25["0.50"];
    if (r && Object.keys(r).length === 4 && Math.abs(p.Is - 5) < 1e-9) api.done("four");
    if (id === "submit") {
      if (api.scene === "robot") {
        if (!(rec_J25[key] && Object.keys(rec_J25[key]).length === 4)) { s.msg = api.T("先把四种方向都测了。", "Take all four readings first."); return; }
        if (Math.abs(p.Bin / (KB_J25 * p.IM) - 1) <= 0.02 && Math.abs(p.IM - 0.5) < 1e-9) { api.done("B"); s.msg = api.T("对了。", "Correct."); }
        else s.msg = api.T("不对：U_H 用四个读数换向平均，B = U_H/(K_H·I_s)，注意 mV、mA 的单位。", "Not quite: average the four reversed readings; B = U_H/(K_H·I_s), mind mV and mA.");
      } else {
        const full = Object.values(rec_J25).filter((x) => Object.keys(x).length === 4).length;
        if (full < 4) { s.msg = api.T("至少要四个 I_M 各测四次。", "Need four readings at four or more I_M values."); return; }
        if (Math.abs(p.kin / KB_J25 - 1) <= 0.02) { api.done("slope"); s.msg = api.T("对了。", "Correct."); } else s.msg = api.T("不对：斜率 = ΔB/ΔI_M。", "Not quite: slope = ΔB/ΔI_M.");
      }
    }
  },
  results(api) {
    const out = {};
    Object.keys(rec_J25).sort().forEach((k, i) => { const r = rec_J25[k]; out[`IM${i + 1}`] = k; COMB_J25.forEach(([c], j) => { out[`U${i + 1}_${j + 1}`] = r[c] != null ? r[c].toFixed(2) : ""; }); });
    return out;
  },
  readouts(api, s) {
    const p = api.p, f = api.fmt, U = u_J25(p.Is, p.IM, p.sI ? -1 : 1, p.sB ? -1 : 1);
    const rows = [[["霍尔电压表", "Hall voltmeter"], `${f(U, 2)} mV`], [["K_H（铭牌）", "K_H (nameplate)"], "180 mV/(mA·T)"]];
    Object.keys(rec_J25).sort().forEach((k) => {
      const r = rec_J25[k], v = COMB_J25.map(([c]) => (r[c] != null ? r[c].toFixed(2) : "—")).join(" / ");
      rows.push([[`I_M = ${k} A：U1/U2/U3/U4`, `I_M = ${k} A: U1/U2/U3/U4`], v + " mV"]);
    });
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api) {
    const { w, h } = api, css = api.css, p = api.p;
    const cx = w * 0.32, cy = h * 0.5, gap = 26;
    api.rect(cx - 150, cy - 110, 50, 220, "#90a4ae", css("--ink"), 4); api.rect(cx + 100, cy - 110, 50, 220, "#90a4ae", css("--ink"), 4);
    api.rect(cx - 150, cy - 110, 300, 40, "#90a4ae", css("--ink"), 4);
    api.rect(cx - 100, cy - gap, 80, 2 * gap, "#90a4ae", css("--ink"), 2); api.rect(cx + 20, cy - gap, 80, 2 * gap, "#90a4ae", css("--ink"), 2);
    for (let i = 0; i < 6; i++) api.line(cx - 160, cy - 60 + i * 14, cx - 90, cy - 54 + i * 14, "#b87333", 3);
    const sB = p.sB ? -1 : 1, mag = Math.min(1, p.IM / 0.8);
    for (let i = -1; i <= 1; i++) { const x = cx + i * 12; if (mag > 0) api.arrow(x, sB > 0 ? cy - gap + 2 : cy + gap - 2, x, sB > 0 ? cy + gap - 2 : cy - gap + 2, css("--accent"), 1 + mag * 2); }
    api.rect(cx - 16, cy - 4, 32, 8, "#ffd54f", css("--ink"), 1);
    api.label(api.T("霍尔元件", "Hall element"), cx, cy + gap + 18, css("--ink"), 12, "center");
    api.label(`B ${sB > 0 ? "↓" : "↑"}   I_s ${p.sI ? "←" : "→"}`, cx, cy - gap - 52, css("--ink"), 13, "center");
    const pts = Object.keys(rec_J25).sort().map((k) => [Number(k), Object.keys(rec_J25[k]).length === 4 ? uh_J25(rec_J25[k]) / (KH_J25 * p.Is) : null]).filter((q) => q[1] != null);
    if (pts.length) {
      const o = api.plot(w * 0.62, h * 0.12, w * 0.34, h * 0.66, [{ pts: [[0, 0], ...pts] }], { xmin: 0, xmax: 0.8, ymin: 0, ymax: 0.4, xlabel: "I_M / A", ylabel: "B / T" });
      pts.forEach((q) => api.circle(o.X(q[0]), o.Y(q[1]), 4, css("--accent")));
    }
  },
});
