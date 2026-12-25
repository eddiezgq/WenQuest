// J1-1 第二部分 质量：物理天平的复称法（第 207 轮新写；电子天平在 J1-1.c.js）。
// 天平两臂不等长（右臂 / 左臂 = 1.0011，学生不知道），感量 0.01 g；物左码右一次、物右码左一次，m = √(m₁m₂) 消去不等臂误差。
// 被测件：UR5e 夹爪的铝合金指块 86.47 g；10 枚一元硬币 61.03 g（真值学生不知道）。
// 指针偏转与两边力矩差成正比（感量 0.01 g 对应 0.5 格）；偏转不超过 0.3 格算平衡（砝码最小 0.01 g）。
const ARM_J11 = 1.0011, SENS_J11 = 0.01, MASS_J11 = { beam: 86.47, coins: 61.03 };
const rec_J11 = { beam: { left: null, right: null }, coins: { left: null, right: null } };
const tilt_J11 = (api) => {            // 指针偏转（格），正 = 左盘重
  const m = MASS_J11[api.scene], w = api.p.w;
  const diff = api.p.side === 0 ? m - w * ARM_J11 : w - m * ARM_J11;
  return Math.max(-10, Math.min(10, diff / SENS_J11 * 0.5));
};

WQ.lab({
  title: ["J1-1 第二部分 质量：物理天平与复称法", "J1-1 Part 2 Mass: the beam balance and double weighing"],
  goal: ["会用物理天平称质量，用复称法消去不等臂误差，写出带有效数字的结果。",
         "Weigh with a beam balance, cancel the unequal-arm error by double weighing and report the result with proper significant figures."],
  scenes: [
    { id: "beam", robot: true, name: ["称夹爪指块", "Gripper finger"],
      problem: { title: ["机器人问题：夹爪指块的质量", "Robot problem: the mass of a gripper finger"],
                 text: ["UR5e 二指夹爪的指块要配重，图样要求 86.5 ± 0.1 g。用物理天平（感量 0.01 g）称它。这台天平两臂不一定等长：先物左码右称一次，再物右码左称一次。",
                        "A UR5e gripper finger has to be balanced; the drawing asks for 86.5 ± 0.1 g. Weigh it on a beam balance (sensitivity 0.01 g). The arms may not be equal: weigh once with the part on the left, once with it on the right."] } },
    { id: "coins", name: ["称一摞硬币", "A stack of coins"],
      problem: { title: ["生活中的例子：10 枚一元硬币有多重", "Everyday example: how heavy are ten 1-yuan coins"],
                 text: ["用同一台天平称 10 枚一元硬币（每枚标称 6.10 g）。称过指块以后，你已经知道这台天平的两臂之比，硬币只称一次，再用臂比修正。", "Weigh ten 1-yuan coins (6.10 g each nominal) on the same balance. Having weighed the finger both ways you know the arm ratio: weigh the coins once and correct with it."] } },
  ],
  params: [
    { id: "side", name: ["放法：0 物左码右，1 物右码左", "Setup: 0 object left, weights right; 1 object right, weights left"], min: 0, max: 1, step: 1, value: 0, digits: 0 },
    { id: "w", name: ["砝码加游码", "Weights plus rider"], min: 55, max: 95, step: 0.01, value: 70, unit: "g", digits: 2 },
    { id: "mhat", name: ["你算出的质量 m", "Your mass m"], min: 55, max: 95, step: 0.01, value: 55, unit: "g", digits: 2 },
  ],
  buttons: [{ id: "rec", name: ["记录这次平衡", "Record this balance"], primary: true }, { id: "clear", name: ["清空记录", "Clear records"] },
            { id: "submit", name: ["提交", "Submit"] }],
  tasks: [
    { id: "one", robot: true, text: ["指块：物左码右，调砝码让天平平衡，记录 m₁。", "Finger: object on the left, adjust the weights until the beam balances and record m₁."],
      demo: { scene: "beam", set: { side: 0, w: 86.38 }, press: ["clear", "rec"], wait: 1 } },
    { id: "two", robot: true, text: ["指块：再物右码左称一次记录 m₂，用 m = √(m₁m₂) 算出质量，调到“你算出的质量”后提交（与真值相差不超过 0.02 g）。比较 m₁、m₂ 与 m：单称一次差多少？",
                                     "Finger: weigh again with the object on the right, record m₂, compute m = √(m₁m₂), set “Your mass” and submit (within 0.02 g). Compare m₁, m₂ and m: how far off is a single weighing?"],
      demo: { scene: "beam", set: { side: 1, w: 86.57, mhat: 86.47 }, press: ["rec", "submit"], wait: 1 } },
    { id: "coins", text: ["硬币：由指块的 m₁、m₂ 求出臂比 k = √(m₂/m₁)，硬币只称一次，用 k 修正后提交（相差不超过 0.02 g）。", "Coins: get the arm ratio k = √(m₂/m₁) from the finger, weigh the coins once, correct with k and submit (within 0.02 g)."],
      demo: { scene: "coins", set: { side: 1, w: 61.10, mhat: 61.03 }, press: ["rec", "submit"], wait: 1 } },
  ],
  think: ["m₁ 和 m₂ 一个偏大一个偏小，为什么取几何平均而不是算术平均？两者差多少？由 m₁、m₂ 能不能反过来求出两臂之比？",
          "m₁ and m₂ err in opposite directions: why the geometric mean rather than the arithmetic mean, and how much do they differ? Can you get the arm ratio back from m₁ and m₂?"],

  reset(api, s) { s.msg = s.msg || ""; },
  action(id, api, s) {
    const r = rec_J11[api.scene];
    if (id === "clear") { r.left = r.right = null; s.msg = ""; }
    if (id === "rec") {
      if (Math.abs(tilt_J11(api)) > 0.3) { s.msg = api.T("还没平衡：看指针往哪边偏，再调砝码。", "Not balanced yet: see which way the pointer leans and adjust."); return; }
      if (api.p.side === 0) { r.left = api.p.w; if (api.scene === "beam") api.done("one"); } else r.right = api.p.w;
      s.msg = api.T(`已记录 ${api.p.side === 0 ? "m₁" : "m₂"} = ${api.fmt(api.p.w, 2)} g`, `Recorded ${api.p.side === 0 ? "m₁" : "m₂"} = ${api.fmt(api.p.w, 2)} g`);
    }
    if (id === "submit") {
      const b = rec_J11.beam;
      if (b.left == null || b.right == null) { s.msg = api.T("要先把指块的两种放法都记录下来。", "Record both setups for the finger first."); return; }
      if (api.scene === "coins" && r.left == null && r.right == null) { s.msg = api.T("先称一次硬币。", "Weigh the coins once first."); return; }
      const k = Math.sqrt(b.right / b.left), truth = MASS_J11[api.scene];
      const m = api.scene === "beam" ? Math.sqrt(b.left * b.right) : (r.right != null ? r.right / k : r.left * k);
      if (Math.abs(api.p.mhat - truth) <= 0.02 && Math.abs(api.p.mhat - m) <= 0.02) { api.done(api.scene === "beam" ? "two" : "coins"); s.msg = api.T("对了。", "Correct."); }
      else s.msg = api.T(api.scene === "beam" ? "不对：m = √(m₁m₂)，再算一遍。" : "不对：物右码左时 m = w/k，物左码右时 m = w·k。", api.scene === "beam" ? "Not quite: m = √(m₁m₂); compute again." : "Not quite: object right, m = w/k; object left, m = w·k.");
    }
  },
  results(api) { const r = rec_J11[api.scene]; return { m1: r.left == null ? "" : r.left.toFixed(2), m2: r.right == null ? "" : r.right.toFixed(2) }; },
  readouts(api, s) {
    const f = api.fmt, r = rec_J11[api.scene];
    const rows = [[["指针偏转", "Pointer"], `${f(tilt_J11(api), 1)} ${api.T("格", "div")}`],
                  [["m₁（物左码右）", "m₁ (object left)"], r.left == null ? "—" : f(r.left, 2) + " g"],
                  [["m₂（物右码左）", "m₂ (object right)"], r.right == null ? "—" : f(r.right, 2) + " g"]];
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api) {
    const { w, h } = api, css = api.css;
    const cx = w / 2, top = h * 0.22, arm = Math.min(w * 0.32, 260), py = h * 0.74, len = py - top - 6;
    const t = tilt_J11(api), th = Math.asin(Math.max(-1, Math.min(1, t * 7 / len)));   // 指针尖每格移 7 px；横梁与指针一起转
    const lx = cx - arm * Math.cos(th), ly = top + arm * Math.sin(th), rx = cx + arm * Math.cos(th), ry = top - arm * Math.sin(th);
    api.line(cx, top, cx, h * 0.84, css("--ink"), 6);
    api.rect(cx - 90, h * 0.84, 180, 14, css("--panel"), css("--ink"), 4);
    api.line(lx, ly, rx, ry, css("--ink"), 5);
    const objLeft = api.p.side === 0, obj = api.scene === "beam" ? api.T("指块", "finger") : api.T("硬币", "coins");
    const pan = (x, y, what, color) => {
      api.line(x, y, x - 34, y + 90, css("--muted"), 1.5); api.line(x, y, x + 34, y + 90, css("--muted"), 1.5);
      api.line(x - 46, y + 92, x + 46, y + 92, css("--ink"), 4);
      api.rect(x - 22, y + 62, 44, 28, color, css("--ink"), 4);
      api.label(what, x, y + 112, css("--muted"), 12, "center");
    };
    pan(lx, ly, objLeft ? obj : api.T("砝码", "weights"), objLeft ? "#9aa8b4" : css("--amber"));
    pan(rx, ry, objLeft ? api.T("砝码", "weights") : obj, objLeft ? css("--amber") : "#9aa8b4");
    for (let k = -10; k <= 10; k++) { const x = cx + k * 7; api.line(x, py, x, py + (k % 5 === 0 ? 12 : 7), css("--ink"), 1); }
    api.line(cx, top, cx + Math.sin(th) * len, top + Math.cos(th) * len, css("--red"), 2);
    api.circle(cx, top, 7, css("--accent"));
    api.label(api.T("指针停在标尺中线（偏转不超过 0.3 格）即平衡", "balanced when the pointer rests on the centre mark (within 0.3 div)"), 12, 18, css("--muted"), 13);
  },
});
