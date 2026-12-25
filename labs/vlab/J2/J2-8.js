// J2-8 铁磁材料的磁滞回线（第 207 轮新写）。
// 环形样品，磁化电流的幅值决定最大磁场 Hm；示波器 X-Y 显示 B–H 回线（已按 H = N1·i/L、B = R2C2·u/(N2·S) 标定好刻度）。
// 回线模型：上升支 B = μ0H + f(H − hc) + δ，下降支 B = μ0H + f(H + hc) − δ，f(x) = Bs·tanh(x/H0)，δ 使回线在 ±Hm 处闭合；Hm 小时回线也小。
// 光标放在某个 H 上，读两支的 B（读到 0.001 T）。
// 真值（饱和时）：电机硅钢片 Bs = 1.45 T、hc = 45 A/m、H0 = 60 A/m（Hc ≈ 45 A/m，Br ≈ 0.91 T）；充电器软磁铁氧体 Bs = 0.38 T、hc = 12 A/m、H0 = 25 A/m。
const MAT_J28 = { robot: { Bs: 1.45, hc: 45, H0: 60 }, life: { Bs: 0.38, hc: 12, H0: 25 } }, MU0_J28 = 4 * Math.PI * 1e-7;
function loop_J28(sc, Hm) {
  const m = MAT_J28[sc], f = (x) => m.Bs * Math.tanh(x / m.H0);
  const d = (f(Hm + m.hc) - f(Hm - m.hc)) / 2;
  return { up: (H) => MU0_J28 * H + f(H - m.hc) + d, down: (H) => MU0_J28 * H + f(H + m.hc) - d };
}
function hc_J28(sc, Hm) {                       // 下降支过 B = 0 的 H（取绝对值）
  const L = loop_J28(sc, Hm); let lo = -Hm, hi = 0;
  for (let i = 0; i < 60; i++) { const mm = (lo + hi) / 2; if (L.down(mm) > 0) hi = mm; else lo = mm; }
  return -(lo + hi) / 2;
}
const tips_J28 = { robot: [], life: [] };

WQ.lab({
  title: ["J2-8 铁磁材料的磁滞回线", "J2-8 Hysteresis loops of ferromagnetic materials"],
  goal: ["用示波器显示 B–H 磁滞回线，测饱和磁滞回线的矫顽力和剩磁，测基本磁化曲线，比较两种软磁材料。",
         "Show the B–H hysteresis loop on a scope, measure the coercivity and remanence of the saturated loop, trace the normal magnetization curve and compare two soft magnetic materials."],
  scenes: [
    { id: "robot", robot: true, name: ["电机硅钢片", "Motor lamination steel"],
      problem: { title: ["机器人问题：关节电机的铁心损耗", "Robot problem: core loss in a joint motor"],
                 text: ["关节电机的定子用硅钢片叠成。每转一圈铁心被反复磁化，磁滞回线包围的面积就是每个周期每立方米的损耗。测出这种硅钢片的矫顽力和剩磁。",
                        "A joint motor's stator is a stack of silicon-steel laminations, magnetised back and forth every turn; the loop area is the loss per cycle per cubic metre. Measure this steel's coercivity and remanence."] } },
    { id: "life", name: ["充电器里的铁氧体", "Ferrite in a charger"],
      problem: { title: ["生活中的例子：手机充电器的变压器磁芯", "Everyday example: the transformer core in a phone charger"],
                 text: ["手机充电器里的小变压器工作在几十千赫兹，磁芯用软磁铁氧体，回线很窄、损耗小。和硅钢片比一比。", "A phone charger's small transformer runs at tens of kilohertz on a soft ferrite core with a narrow, low-loss loop. Compare it with silicon steel."] } },
  ],
  params: [
    { id: "Hm", name: ["磁化场幅值 Hm", "Field amplitude Hm"], min: 0, max: 1000, step: 5, value: 100, unit: "A/m", digits: 0 },
    { id: "hcur", name: ["光标 H", "Cursor H"], min: -1000, max: 1000, step: 0.5, value: 0, unit: "A/m", digits: 1 },
    { id: "hcin", name: ["你读出的矫顽力 Hc", "Your coercivity Hc"], min: 0, max: 200, step: 0.5, value: 0, unit: "A/m", digits: 1 },
    { id: "brin", name: ["你读出的剩磁 Br", "Your remanence Br"], min: 0, max: 1.5, step: 0.001, value: 0, unit: "T", digits: 3 },
  ],
  buttons: [{ id: "tip", name: ["记录回线顶点", "Record the loop tip"], primary: true }, { id: "sweep", name: ["Hm 从小到大测一组顶点", "Tips for increasing Hm"] }, { id: "submit", name: ["提交", "Submit"] }],
  tasks: [
    { id: "hc", robot: true, text: ["硅钢片：加大 Hm 直到回线饱和（顶部变平），用光标找下降支与 H 轴的交点，读出矫顽力 Hc 提交（相差 5% 以内）。", "Steel: raise Hm until the loop saturates (flat top), find with the cursor where the falling branch crosses the H axis, and submit Hc (within 5%)."],
      demo: { scene: "robot", set: { Hm: 800, hcur: -45, hcin: 45 }, press: ["submit"], wait: 1 } },
    { id: "br", robot: true, text: ["硅钢片：饱和回线上 H = 0 时下降支的 B 就是剩磁 Br，读出并提交（相差 5% 以内）。", "Steel: on the saturated loop the falling branch's B at H = 0 is the remanence Br; read it and submit (within 5%)."],
      demo: { scene: "robot", set: { Hm: 800, hcur: 0, brin: 0.91 }, press: ["submit"], wait: 1 } },
    { id: "life", text: ["铁氧体：Hm 从小到大记录回线顶点（至少 5 个），连成基本磁化曲线；再读出饱和回线的 Hc 提交（相差 10% 以内）。", "Ferrite: record loop tips for increasing Hm (at least 5) to get the normal magnetization curve; then submit the saturated loop's Hc (within 10%)."],
      demo: { scene: "life", set: { Hm: 400, hcin: 12 }, press: ["sweep", "submit"], wait: 1 } },
  ],
  think: ["回线面积代表什么？电机、变压器为什么用矫顽力小的材料，永磁体为什么相反？怎样给一块磁化了的铁退磁？", "What does the loop area represent? Why do motors and transformers use low-coercivity materials while magnets do the opposite? How do you demagnetise a piece of iron?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p, sc = api.scene, m = MAT_J28[sc];
    if (id === "tip") tips_J28[sc].push([p.Hm, loop_J28(sc, p.Hm).up(p.Hm)]);
    if (id === "sweep") [10, 20, 40, 60, 100, 150, 250, 400].forEach((H) => tips_J28[sc].push([H, loop_J28(sc, H).up(H)]));
    if (id === "submit") {
      const sat = p.Hm >= 8 * m.H0, Hc = hc_J28(sc, Math.max(p.Hm, 8 * m.H0)), Br = loop_J28(sc, Math.max(p.Hm, 8 * m.H0)).down(0);
      if (!sat) { s.msg = api.T("回线还没饱和，再加大 Hm。", "The loop is not saturated yet: raise Hm."); return; }
      const msgs = [];
      if (sc === "robot") {
        if (p.hcin && Math.abs(p.hcin / Hc - 1) <= 0.05) { api.done("hc"); msgs.push(api.T("Hc 对了", "Hc correct")); } else if (p.hcin) msgs.push(api.T("Hc 不对", "Hc wrong"));
        if (p.brin && Math.abs(p.brin / Br - 1) <= 0.05) { api.done("br"); msgs.push(api.T("Br 对了", "Br correct")); } else if (p.brin) msgs.push(api.T("Br 不对", "Br wrong"));
      } else if (tips_J28.life.length < 5) msgs.push(api.T("先记至少 5 个顶点。", "Record at least five tips first."));
      else if (Math.abs(p.hcin / Hc - 1) <= 0.1) { api.done("life"); msgs.push(api.T("对了", "Correct")); } else msgs.push(api.T("Hc 不对", "Hc wrong"));
      s.msg = msgs.join("；");
    }
  },
  results(api) { const o = {}; tips_J28[api.scene].slice(-8).forEach(([H, B], i) => { o[`H${i + 1}`] = String(H); o[`B${i + 1}`] = B.toFixed(3); }); return o; },
  readouts(api, s) {
    const p = api.p, L = loop_J28(api.scene, p.Hm), f = api.fmt, H = Math.max(-p.Hm, Math.min(p.Hm, p.hcur));
    const rows = [[["光标 H", "Cursor H"], `${f(H, 1)} A/m${H !== p.hcur ? api.T("（已到回线端点）", " (clipped to the loop)") : ""}`],
                  [["上升支 / 下降支 B", "Rising / falling B"], `${f(L.up(H), 3)} / ${f(L.down(H), 3)} T`]];
    const t = tips_J28[api.scene]; if (t.length) rows.push([["已记顶点（Hm, B）", "Tips (Hm, B)"], t.slice(-8).map(([a, b]) => `${a}, ${b.toFixed(3)}`).join("；")]);
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api) {
    const { w, h } = api, css = api.css, p = api.p, sc = api.scene, L = loop_J28(sc, p.Hm), Bmax = MAT_J28[sc].Bs * 1.15, Hmax = Math.max(50, p.Hm) * 1.1;
    const gw = Math.min(w * 0.9, h * 1.2), gh = h * 0.84, x0 = (w - gw) / 2, y0 = h * 0.08;
    api.rect(x0, y0, gw, gh, "#0b1d17", "#0b1d17", 6);
    const X = (H) => x0 + gw / 2 + H / Hmax * gw / 2, Y = (B) => y0 + gh / 2 - B / Bmax * gh / 2;
    for (let i = 0; i <= 10; i++) api.line(x0 + gw * i / 10, y0, x0 + gw * i / 10, y0 + gh, i === 5 ? "#3c6b58" : "#1f3d33", 1);
    for (let j = 0; j <= 8; j++) api.line(x0, y0 + gh * j / 8, x0 + gw, y0 + gh * j / 8, j === 4 ? "#3c6b58" : "#1f3d33", 1);
    api.label(`${(Hmax / 5).toFixed(0)} A/m / ${api.T("格", "div")}   ${(Bmax / 4).toFixed(3)} T / ${api.T("格", "div")}`, x0 + 8, y0 + 16, "#7CFFB2", 11);
    if (p.Hm > 0) {
      const ctx = api.ctx; ctx.strokeStyle = "#7CFFB2"; ctx.lineWidth = 2; ctx.beginPath();
      for (let k = 0; k <= 200; k++) { const H = -p.Hm + 2 * p.Hm * k / 200; const q = [X(H), Y(L.up(H))]; if (k) ctx.lineTo(...q); else ctx.moveTo(...q); }
      for (let k = 0; k <= 200; k++) { const H = p.Hm - 2 * p.Hm * k / 200; ctx.lineTo(X(H), Y(L.down(H))); }
      ctx.stroke();
    }
    tips_J28[sc].forEach(([H, B]) => { if (H <= Hmax) api.circle(X(H), Y(B), 3, "#ffd54f"); });
    const H = Math.max(-p.Hm, Math.min(p.Hm, p.hcur)); api.line(X(H), y0, X(H), y0 + gh, "#ff5252", 1);
  },
});
