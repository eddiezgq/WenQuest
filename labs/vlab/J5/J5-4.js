// J5-4 三相电路（第 207 轮新写）。
// 三相四线制，相电压 220 V、线电压 380 V（50 Hz）。星形负载：每相若干盏 220 V / 40 W 灯（每盏 1210 Ω，并联）。
// 有中线时各相负载电压都是相电压；中线断开且负载不对称时，中性点漂移 V_N = Σ(U_x/R_x)/Σ(1/R_x)，有的相电压升高、有的降低。
// 表：电压读到 0.1 V，电流读到 0.001 A。
const UP_J54 = 220, RLAMP_J54 = 1210;
const MQ_J54 = [["U_A′", "U_A′"], ["U_B′", "U_B′"], ["U_C′", "U_C′"], ["U_AB", "U_AB"], ["I_A", "I_A"], ["I_B", "I_B"], ["I_C", "I_C"], ["I_N", "I_N"]];
function solve_J54(p) {
  const ph = [0, -2 * Math.PI / 3, 2 * Math.PI / 3], n = [p.nA, p.nB, p.nC], G = n.map((k) => k / RLAMP_J54);
  const E = ph.map((a) => [UP_J54 * Math.cos(a), UP_J54 * Math.sin(a)]);
  let VN = [0, 0];
  if (!p.neu) { const s = G.reduce((a, b) => a + b, 0); VN = [E.reduce((a, e, i) => a + e[0] * G[i], 0) / s, E.reduce((a, e, i) => a + e[1] * G[i], 0) / s]; }
  const Ul = E.map((e) => [e[0] - VN[0], e[1] - VN[1]]), I = Ul.map((u, i) => [u[0] * G[i], u[1] * G[i]]);
  const IN = p.neu ? [I[0][0] + I[1][0] + I[2][0], I[0][1] + I[1][1] + I[2][1]] : [0, 0];
  const mag = (v) => Math.hypot(v[0], v[1]);
  return { vals: [...Ul.map(mag), UP_J54 * Math.sqrt(3), ...I.map(mag), mag(IN)], Ul, VN, E };
}
const rd_J54 = (i, v) => (i < 4 ? Math.round(v * 10) / 10 : Math.round(v * 1000) / 1000);
const rec_J54 = { robot: {}, life: {} };

WQ.lab({
  title: ["J5-4 三相电路", "J5-4 Three-phase circuits"],
  goal: ["测星形负载的线电压、相电压、线电流和中线电流，验证对称时 U_L = √3 U_P；看不对称负载有中线、断中线时各相电压怎样变，明白中线的作用。",
         "Measure line and phase voltages, line currents and the neutral current of a star load, verify U_L = √3 U_P when balanced, and see how phase voltages change with an unbalanced load with and without the neutral."],
  scenes: [
    { id: "robot", robot: true, name: ["三台机器人控制柜", "Three robot cabinets"], hide: ["vmax"], params: { nA: { value: 3 }, nB: { value: 3 }, nC: { value: 3 } },
      problem: { title: ["机器人问题：三台控制柜接在三相电上", "Robot problem: three cabinets on a three-phase supply"],
                 text: ["车间三相四线制配电，三台机器人控制柜各接一相（星形接法）。三台都开时负载对称；只开一两台时不对称，中线上就有电流。用灯泡模拟各相负载来测。",
                        "A workshop's three-phase four-wire supply feeds three robot cabinets, one per phase (star). With all three on the load is balanced; with one or two, it is not, and the neutral carries current. Lamps stand in for the loads."] } },
    { id: "life", name: ["居民楼零线断了", "A building's neutral breaks"], hide: ["ratio"], params: { nA: { value: 1 }, nB: { value: 4 }, nC: { value: 2 }, neu: { value: 0 } },
      problem: { title: ["生活中的例子：为什么零线断了会烧电器", "Everyday example: why a broken neutral burns out appliances"],
                 text: ["居民楼三相进线，各户分接在不同相上。零线（中线）一断，用电少的那一相电压会升得很高，家里的电器就被烧坏。", "Flats are spread over the three phases. If the neutral breaks, the lightly loaded phase's voltage soars and appliances there burn out."] } },
  ],
  params: [
    { id: "nA", name: ["A 相灯数", "Lamps on A"], min: 1, max: 5, step: 1, value: 3, unit: "", digits: 0 },
    { id: "nB", name: ["B 相灯数", "Lamps on B"], min: 1, max: 5, step: 1, value: 3, unit: "", digits: 0 },
    { id: "nC", name: ["C 相灯数", "Lamps on C"], min: 1, max: 5, step: 1, value: 3, unit: "", digits: 0 },
    { id: "neu", name: ["中线：0 断开 / 1 接通", "Neutral: 0 open / 1 connected"], min: 0, max: 1, step: 1, value: 1, unit: "", digits: 0 },
    { id: "sel", name: ["测量：0 U_A′ 1 U_B′ 2 U_C′ 3 U_AB 4 I_A 5 I_B 6 I_C 7 I_N", "Measure: 0 U_A′ 1 U_B′ 2 U_C′ 3 U_AB 4 I_A 5 I_B 6 I_C 7 I_N"], min: 0, max: 7, step: 1, value: 0, unit: "", digits: 0 },
    { id: "ratio", name: ["你算出的 U_L / U_P", "Your U_L / U_P"], min: 1, max: 2, step: 0.001, value: 1, unit: "", digits: 3 },
    { id: "vmax", name: ["你测得的最高相电压", "Highest phase voltage you measured"], min: 0, max: 400, step: 0.1, value: 0, unit: "V", digits: 1 },
  ],
  buttons: [{ id: "rec", name: ["记录这个读数", "Record this reading"], primary: true }, { id: "all", name: ["八个量各测一次", "Measure all eight"] }, { id: "submit", name: ["提交", "Submit"] }],
  tasks: [
    { id: "ratio", robot: true, text: ["对称负载（三相灯数相同）、接中线：测 U_AB 和 U_A′，算 U_L/U_P 并提交（相差 1% 以内）。", "Balanced load with neutral: measure U_AB and U_A′, compute U_L/U_P and submit (within 1%)."],
      demo: { scene: "robot", set: { nA: 3, nB: 3, nC: 3, neu: 1, ratio: 1.732 }, press: ["all", "submit"], wait: 1 } },
    { id: "in", robot: true, text: ["不对称负载（灯数不同）、接中线：测三相电流和中线电流 I_N，记录；对称时 I_N 是多少？", "Unbalanced load with neutral: measure the three line currents and the neutral current I_N and record. What is I_N when balanced?"],
      demo: { scene: "robot", set: { nA: 1, nB: 3, nC: 5, neu: 1 }, press: ["all"], wait: 1 } },
    { id: "life", text: ["零线断了：测三相负载电压，找出最高的那一相，提交它的电压（相差 2% 以内）。哪一相的灯最亮？", "Broken neutral: measure the three load voltages, find the highest and submit it (within 2%). Which phase's lamps glow brightest?"],
      demo: { scene: "life", set: { nA: 1, nB: 4, nC: 2, neu: 0, vmax: 288.0 }, press: ["all", "submit"], wait: 1 } },
  ],
  think: ["为什么三相四线制的中线上不允许装熔断器和开关？三角形接法有没有中线问题？", "Why may the neutral of a four-wire system carry no fuse or switch? Does a delta connection have a neutral problem?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p, sc = api.scene, S = solve_J54(p), key = `${p.nA}${p.nB}${p.nC}${p.neu}`, r = (rec_J54[sc][key] = rec_J54[sc][key] || {});
    if (id === "rec") r[p.sel] = rd_J54(p.sel, S.vals[p.sel]);
    if (id === "all") S.vals.forEach((v, i) => { r[i] = rd_J54(i, v); });
    const unbal = !(p.nA === p.nB && p.nB === p.nC);
    if (sc === "robot" && unbal && p.neu && [4, 5, 6, 7].every((i) => r[i] != null)) api.done("in");
    if (id === "submit") {
      if (sc === "robot") {
        if (unbal || !p.neu || r[0] == null || r[3] == null) { s.msg = api.T("要对称负载、接中线，先测 U_AB 和 U_A′。", "Use a balanced load with neutral and measure U_AB and U_A′ first."); return; }
        if (Math.abs(p.ratio / Math.sqrt(3) - 1) <= 0.01) { api.done("ratio"); s.msg = api.T("对了：√3。", "Correct: √3."); } else s.msg = api.T("不对：U_L / U_P = U_AB / U_A′。", "Not quite: U_L / U_P = U_AB / U_A′.");
      } else {
        if (p.neu || !unbal || [0, 1, 2].some((i) => r[i] == null)) { s.msg = api.T("要不对称、断中线，先测三相电压。", "Unbalanced, neutral open: measure the three phase voltages first."); return; }
        const vm = Math.max(...S.vals.slice(0, 3)), target = p.vmax || 0;
        if (Math.abs(target / vm - 1) <= 0.02) { api.done("life"); s.msg = api.T("对了：灯最少的那一相电压最高。", "Correct: the phase with fewest lamps gets the highest voltage."); }
        else s.msg = api.T("不对：比较三相的负载电压，取最大的。", "Not quite: compare the three load voltages and take the largest.");
      }
    }
  },
  results(api) { const p = api.p, r = rec_J54[api.scene][`${p.nA}${p.nB}${p.nC}${p.neu}`] || {}, o = { nA: p.nA, nB: p.nB, nC: p.nC, neu: p.neu ? "有" : "无" }; MQ_J54.forEach(([n], i) => { if (r[i] != null) o[`m${i}`] = String(r[i]); }); return o; },
  readouts(api, s) {
    const p = api.p, S = solve_J54(p), i = p.sel, r = rec_J54[api.scene][`${p.nA}${p.nB}${p.nC}${p.neu}`] || {};
    const rows = [[["表的读数", "Meter reading"], `${MQ_J54[i][0]} = ${rd_J54(i, S.vals[i])} ${i < 4 ? "V" : "A"}`]];
    const got = MQ_J54.map(([n], k) => (r[k] != null ? `${n} ${r[k]}` : null)).filter(Boolean);
    if (got.length) rows.push([["这种接法已记录", "Recorded for this setup"], got.join("；")]);
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api) {
    const { w, h } = api, css = api.css, p = api.p, S = solve_J54(p);
    const cx = w * 0.28, cy = h * 0.52, k = Math.min(w, h) * 0.32 / UP_J54, P = (v) => [cx + v[0] * k, cy - v[1] * k];
    const cols = [css("--red"), "#2e7d32", css("--accent")];
    S.E.forEach((e, i) => { api.arrow(cx, cy, ...P(e), "rgba(120,120,120,0.5)", 1.5); api.label("ABC"[i], ...P([e[0] * 1.12, e[1] * 1.12]), css("--muted"), 13, "center"); });
    const N = P(S.VN); S.E.forEach((e, i) => api.arrow(N[0], N[1], ...P(e), cols[i], 3));
    api.circle(N[0], N[1], 5, css("--ink")); api.label(p.neu ? "N" : "N′", N[0] + 8, N[1] + 14, css("--ink"), 13);
    api.label(api.T("相量图：彩色为各相负载电压", "phasors: coloured = load phase voltages"), w * 0.04, h * 0.08, css("--muted"), 12);
    // 灯
    ["A", "B", "C"].forEach((nm, i) => {
      const U = S.vals[i], n = [p.nA, p.nB, p.nC][i], y = h * (0.25 + i * 0.22), b = Math.max(0, Math.min(1, (U / UP_J54) ** 3.4));
      api.label(`${nm} ${U.toFixed(0)} V`, w * 0.6, y + 5, css("--ink"), 13);
      for (let j = 0; j < n; j++) { const x = w * 0.72 + j * 38; api.circle(x, y, 13, `rgba(255, ${200 + 55 * b | 0}, 60, ${0.15 + 0.85 * Math.min(1, b)})`, U > 260 ? css("--red") : css("--ink")); }
    });
  },
});
