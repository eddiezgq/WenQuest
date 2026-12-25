// J1-7 混合法测金属比热容（含散热修正）（第 207 轮新写）。
// 样品在沸水里加热到 T_h，迅速放进量热器（铝内筒 60.0 g，c = 900 J/(kg·K)；水 200.0 g，c = 4180 J/(kg·K)）。
// 样品与水之间换热有热阻（换热时间常数约 30 s），量热器向室温（22.0 °C）散热 1.0 W/K。温度计读到 0.1 °C，每 10 s 读一次。
// 散热让最高温度低于没有散热时的平衡温度，直接用最高温度算，比热容偏小 5% 以上；要在 T–t 图上把降温段外推回去修正。
// 真值（学生不知道）：6061 铝合金 c = 896 J/(kg·K)，铸铁 c = 460 J/(kg·K)。
const CW_J17 = 4180, CC_J17 = 900, MW_J17 = 0.200, MC_J17 = 0.060, ROOM_J17 = 22.0, T0_J17 = 18.0, TH_J17 = 99.5, LOSS_J17 = 1.0;
const SAMPLE_J17 = { al: { m: 0.150, c: 896, R: 0.24 }, iron: { m: 0.250, c: 460, R: 0.24 } };
const runs_J17 = { al: null, iron: null };
function simulate_J17(sc) {        // 返回每 10 s 的读数（0–300 s）
  const S = SAMPLE_J17[sc], Cs = S.m * S.c, Cc = MW_J17 * CW_J17 + MC_J17 * CC_J17;
  let Ts = TH_J17, T = T0_J17;
  const out = [];
  for (let k = 0; k <= 3000; k++) {
    if (k % 100 === 0) out.push([k / 10, Math.round(T * 10) / 10]);
    const q = (Ts - T) / S.R * 0.1;                  // 0.1 s 一步
    Ts -= q / Cs; T += (q - LOSS_J17 * (T - ROOM_J17) * 0.1) / Cc;
  }
  return out;
}

WQ.lab({
  title: ["J1-7 混合法测金属比热容", "J1-7 Specific heat of a metal by the method of mixtures"],
  goal: ["把热样品放进量热器，每 10 s 读一次温度，画出 T–t 图，用外推法修正散热，求出金属的比热容。",
         "Drop a hot sample into a calorimeter, read the temperature every 10 s, plot T against t, correct for heat loss by extrapolation and find the metal's specific heat."],
  scenes: [
    { id: "al", robot: true, name: ["铝合金散热器", "Aluminium heat sink"],
      problem: { title: ["机器人问题：伺服驱动器的散热片能吸多少热", "Robot problem: how much heat can a servo drive's heat sink soak up"],
                 text: ["关节伺服驱动器急停时，功率管在 1 s 内放出的热先被铝散热片吸收。散热片温升多少，取决于它的比热容。从散热片上切一块 150 g 的样品，用混合法测比热容。",
                        "When a joint servo drive stops hard, the heat its power devices release in 1 s is first absorbed by the aluminium heat sink. Its temperature rise depends on the specific heat. Cut a 150 g sample from the sink and measure c by the method of mixtures."] } },
    { id: "iron", name: ["铸铁锅片", "Cast-iron pan piece"],
      problem: { title: ["生活中的例子：铸铁锅为什么“蓄热”", "Everyday example: why a cast-iron pan holds heat"],
                 text: ["铸铁锅又厚又重，关火后还能煎一会儿。测一块 250 g 铸铁的比热容。", "A heavy cast-iron pan keeps cooking after the heat is off. Measure the specific heat of a 250 g piece of cast iron."] } },
  ],
  params: [
    { id: "chat", name: ["你算出的比热容 c", "Your specific heat c"], min: 0, max: 1200, step: 1, value: 0, unit: "J/(kg·K)", digits: 0 },
  ],
  buttons: [{ id: "start", name: ["放入样品", "Drop the sample"], primary: true }, { id: "reset", name: ["重置", "Reset"] }, { id: "submit", name: ["提交", "Submit"] }],
  tasks: [
    { id: "curve", robot: true, text: ["铝合金：放入样品，读完 0～300 s 的温度（每 10 s 一次）。", "Aluminium: drop the sample and read the temperature from 0 to 300 s (every 10 s)."],
      demo: { scene: "al", press: ["start"], wait: 30 } },
    { id: "al", robot: true, text: ["铝合金：在 T–t 图上把降温直线段外推到升温的中点时刻，得到修正后的末温，算出 c 并提交（相差 3% 以内；直接用最高温度会差 5% 以上）。",
                                     "Aluminium: extrapolate the straight cooling part back to the midpoint of the rise, take that as the corrected final temperature, compute c and submit (within 3%; using the peak directly misses by more than 5%)."],
      demo: { scene: "al", set: { chat: 890 }, press: ["submit"], wait: 1 } },
    { id: "iron", text: ["铸铁：同样测出 c 并提交（相差 3% 以内）。", "Cast iron: measure c the same way and submit (within 3%)."],
      demo: { scene: "iron", set: { chat: 455 }, press: ["start"], wait: 30 } },
  ],
  think: ["为什么让水的初温略低于室温？如果样品从沸水里取出、放进量热器花了 10 s，结果偏大还是偏小？",
          "Why start the water a little below room temperature? If moving the sample from the boiling water into the calorimeter took 10 s, is the result too big or too small?"],

  reset(api, s) { s.t = 0; s.msg = s.msg || ""; },
  update(dt, api, s) {
    s.t += dt * 10;                                   // 演示加速：1 s 当 10 s
    if (s.t >= 300) {
      runs_J17[api.scene] = simulate_J17(api.scene);
      if (api.scene === "al") api.done("curve");
      if (api.scene === "iron" && Math.abs(api.p.chat / SAMPLE_J17.iron.c - 1) <= 0.03) api.done("iron");
      api.stop();
    }
  },
  action(id, api, s) {
    if (id !== "submit") return;
    if (!runs_J17[api.scene]) { s.msg = api.T("先放入样品、读完温度。", "Drop the sample and take the readings first."); return; }
    if (Math.abs(api.p.chat / SAMPLE_J17[api.scene].c - 1) <= 0.03) { api.done(api.scene); s.msg = api.T("对了。", "Correct."); }
    else s.msg = api.T("不对：c = (m水c水 + m筒c筒)(T末 − T₀) / [m样(T_h − T末)]，T末用外推修正后的值。", "Not quite: c = (m_w c_w + m_c c_c)(T_f − T₀) / [m_s(T_h − T_f)], with the corrected T_f.");
  },
  results(api) { const r = runs_J17[api.scene] || [], out = {}; r.forEach(([t, T]) => { out[`T${t}`] = T.toFixed(1); }); return out; },
  readouts(api, s) {
    const f = api.fmt, S = SAMPLE_J17[api.scene], r = runs_J17[api.scene];
    const rows = [[["样品质量 / 初温", "Sample mass / start temp."], `${f(S.m * 1000, 1)} g / ${f(TH_J17, 1)} °C`],
                  [["水 / 内筒（铝）", "Water / inner cup (Al)"], "200.0 g / 60.0 g"], [["水的初温 T₀ / 室温", "Water start T₀ / room"], `${f(T0_J17, 1)} / ${f(ROOM_J17, 1)} °C`]];
    if (api.running) rows.push([["时间", "Time"], f(Math.min(300, s.t), 0) + " s"]);
    if (r) for (let i = 0; i < r.length; i += 6) rows.push([[`${r[i][0]}–${r[Math.min(i + 5, r.length - 1)][0]} s`, `${r[i][0]}–${r[Math.min(i + 5, r.length - 1)][0]} s`],
      r.slice(i, i + 6).map((x) => x[1].toFixed(1)).join("  ") + " °C"]);
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api, s) {
    const { w, h } = api, css = api.css;
    const full = runs_J17[api.scene] || (api.running ? simulate_J17(api.scene) : []);
    const shown = api.running ? full.filter((p) => p[0] <= s.t) : full;
    const o = api.plot(w * 0.1, h * 0.1, w * 0.62, h * 0.72, [{ pts: shown, color: css("--red") }],
      { xmin: 0, xmax: 300, ymin: 16, ymax: api.scene === "al" ? 32 : 30, xlabel: "t / s", ylabel: "T / °C" });
    shown.forEach((p) => api.circle(o.X(p[0]), o.Y(p[1]), 3, css("--red")));
    for (let T = 16; T <= 32; T += 2) api.label(String(T), w * 0.1 - 6, o.Y(T) + 4, css("--muted"), 10, "right");
    for (let t = 0; t < 300; t += 60) api.label(String(t), o.X(t), h * 0.82 + 14, css("--muted"), 10, "center");
    // 量热器示意
    const cx = w * 0.86, cy = h * 0.5;
    api.rect(cx - 50, cy - 70, 100, 130, css("--panel"), css("--ink"), 8);
    api.rect(cx - 36, cy - 50, 72, 100, "#e3f2fd", css("--ink"), 6);
    if (api.running || runs_J17[api.scene]) api.rect(cx - 14, cy + 10, 28, 24, api.scene === "al" ? "#b0bec5" : "#5d4037", css("--ink"), 3);
    api.line(cx + 22, cy - 90, cx + 22, cy + 20, css("--red"), 3);
    api.label(api.T("量热器", "calorimeter"), cx, cy + 80, css("--muted"), 12, "center");
  },
});
