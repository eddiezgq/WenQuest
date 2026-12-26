// R1-3 典型机器人拆装（综合性，第 207 轮新写）。拆装对象：WQ-CR5 第 3 关节模组（中空关节，结构示意、零件为示例），沿轴线从输出端到尾端：
// 输出法兰、交叉滚子轴承、柔轮、刚轮（固定在壳体上）、波发生器（锁在电机空心轴前端）、电机转子（连空心轴）、电机定子（压在壳体里）、制动器、编码器、后盖。
// 拆卸约束：零件 Y 要拆，挡在它外面的零件（前提表）必须先拆；装配反过来：零件 X 要装，所有以 X 为前提的零件必须已经装好。
// 机器人：J2 关节核算减速比（示例值）：负载 5 kg 在 0.86 m，两段手臂折合 6 kg 在 0.40 m；峰值力矩取重力矩 × 1.4（加速度）；电机额定 0.64 N·m、峰值 1.91 N·m、最高 6000 r/min；
// 谐波减速器效率 0.70；关节最高转速要 180°/s（30 r/min）。备选减速比 50、80、100、120、160。条件：峰值 T峰·i·η ≥ 峰值需求；额定 T额·i·η ≥ 重力矩；6000/i ≥ 30。
// 生活：拆装一把充电式电动螺丝刀。
const JOINT_R13 = [
  { id: "flange", zh: "输出法兰", en: "Output flange", dep: [], x: 0.06, w: 0.05, h: 0.62, c: "#90a4ae" },
  { id: "bearing", zh: "交叉滚子轴承", en: "Cross-roller bearing", dep: ["flange"], x: 0.12, w: 0.06, h: 0.72, c: "#b0bec5" },
  { id: "flex", zh: "柔轮", en: "Flexspline", dep: ["bearing"], x: 0.19, w: 0.1, h: 0.5, c: "#ffb74d" },
  { id: "circ", zh: "刚轮", en: "Circular spline", dep: ["flex"], x: 0.3, w: 0.04, h: 0.6, c: "#ff8a65" },
  { id: "wave", zh: "波发生器", en: "Wave generator", dep: ["flex"], x: 0.21, w: 0.05, h: 0.34, c: "#4db6ac" },
  { id: "rotor", zh: "电机转子（连空心轴）", en: "Motor rotor (with hollow shaft)", dep: ["brake", "wave"], x: 0.38, w: 0.18, h: 0.3, c: "#7986cb" },
  { id: "stator", zh: "电机定子", en: "Motor stator", dep: ["rotor"], x: 0.38, w: 0.18, h: 0.52, c: "#5c6bc0" },
  { id: "brake", zh: "制动器", en: "Brake", dep: ["encoder"], x: 0.6, w: 0.07, h: 0.46, c: "#e57373" },
  { id: "encoder", zh: "编码器", en: "Encoder", dep: ["cover"], x: 0.7, w: 0.05, h: 0.4, c: "#81c784" },
  { id: "cover", zh: "后盖", en: "Rear cover", dep: [], x: 0.78, w: 0.04, h: 0.66, c: "#78909c" },
];
const DRILL_R13 = [
  { id: "battery", zh: "电池包", en: "Battery pack", dep: [], x: 0.62, w: 0.14, h: 0.5, c: "#66bb6a" },
  { id: "screws", zh: "外壳螺钉", en: "Housing screws", dep: ["battery"], x: 0.5, w: 0.04, h: 0.2, c: "#90a4ae" },
  { id: "shell", zh: "半边外壳", en: "Housing half", dep: ["screws"], x: 0.14, w: 0.6, h: 0.8, c: "#ffca28" },
  { id: "chuck", zh: "批头夹头", en: "Bit chuck", dep: [], x: 0.04, w: 0.08, h: 0.24, c: "#b0bec5" },
  { id: "switch", zh: "开关", en: "Switch", dep: ["shell"], x: 0.46, w: 0.06, h: 0.26, c: "#ef5350" },
  { id: "gear", zh: "行星齿轮箱", en: "Planetary gearbox", dep: ["shell", "chuck"], x: 0.16, w: 0.12, h: 0.36, c: "#8d6e63" },
  { id: "motor", zh: "电机", en: "Motor", dep: ["gear"], x: 0.29, w: 0.14, h: 0.34, c: "#5c6bc0" },
];
const SETS_R13 = { bench: JOINT_R13, life: DRILL_R13 };
const ST_R13 = { bench: { out: new Set(), seq: [], dis: false, err: 0 }, life: { out: new Set(), seq: [], dis: false, err: 0 } };
const canRemove_R13 = (set, st, k) => !st.out.has(set[k].id) && set[k].dep.every((d) => st.out.has(d));
const canInstall_R13 = (set, st, k) => st.out.has(set[k].id) && set.every((y) => !y.dep.includes(set[k].id) || !st.out.has(y.id));
const RATIOS_R13 = [50, 80, 100, 120, 160];
const J2_R13 = { Tg: (5 * 0.86 + 6 * 0.4) * 9.81, kd: 1.4, Tr: 0.64, Tp: 1.91, nmax: 6000, eta: 0.7, njoint: 30 };
const chk_R13 = (i) => ({ peak: J2_R13.Tp * i * J2_R13.eta, cont: J2_R13.Tr * i * J2_R13.eta, sp: J2_R13.nmax / i });
const okRatio_R13 = (i) => { const c = chk_R13(i); return c.peak >= J2_R13.Tg * J2_R13.kd && c.cont >= J2_R13.Tg && c.sp >= J2_R13.njoint; };
const IBEST_R13 = RATIOS_R13.find(okRatio_R13);
const disOrder_R13 = (set) => { const out = new Set(), seq = []; while (seq.length < set.length) { const k = set.findIndex((p, i) => !out.has(p.id) && p.dep.every((d) => out.has(d))); out.add(set[k].id); seq.push(k); } return seq; };

WQ.lab({
  title: ["R1-3 典型机器人拆装", "R1-3 Taking a typical robot apart"],
  goal: ["按正确顺序拆开、再装回 WQ-CR5 的一个关节模组，认识电机、制动器、编码器、谐波减速器、交叉滚子轴承各在哪、管什么；为 J2 关节核算减速比；拆装一把电动螺丝刀。",
         "Take a WQ-CR5 joint module apart in the right order and put it back, learning where the motor, brake, encoder, harmonic drive and cross-roller bearing sit and what each does; check the reduction ratio for joint J2; take a cordless screwdriver apart."],
  scenes: [
    { id: "bench", name: ["关节模组拆装", "Joint module"], hide: ["ratio"],
      problem: { title: ["实验台：机器人关节里面装了什么", "Test rig: what is inside a robot joint?"],
                 text: ["WQ-CR5 第 3 关节模组（剖面示意，左边输出、右边尾端）。用“选择零件”挑一个，按“拆下”。被别的零件挡住的拆不下来——先想清楚从哪头拆。全部拆完再按相反顺序装回去。", "WQ-CR5 joint 3 module (section; output on the left, rear on the right). Pick a part with Select part and press Remove. A part blocked by another will not come out: think about which end to start from. When all are out, put them back in reverse order."] } },
    { id: "robot", robot: true, name: ["J2 关节减速比核算", "Sizing J2's reduction ratio"], hide: ["part"],
      problem: { title: ["机器人问题：抬满载时 J2 电机过载报警", "Robot problem: J2's motor overloads when lifting full payload"],
                 text: ["J2 要扛住整条手臂和 5 kg 负载。电机额定 0.64 N·m、峰值 1.91 N·m、最高 6000 r/min，谐波减速器效率 0.70，关节要能转到 30 r/min。备选减速比 50～160，选哪一个能同时满足峰值、持续和转速三条？", "J2 carries the whole arm and a 5 kg payload. The motor is rated 0.64 N·m, peaks at 1.91 N·m and runs to 6000 r/min; the harmonic drive is 70% efficient; the joint must reach 30 r/min. Which ratio from 50–160 meets peak, continuous and speed at once?"] } },
    { id: "life", name: ["电动螺丝刀", "Cordless screwdriver"], hide: ["ratio"], params: { part: { min: 0, max: 6, step: 1, value: 0 } },
      problem: { title: ["生活中的例子：螺丝刀不转了，拆开看看", "Everyday example: the screwdriver stopped; open it up"],
                 text: ["充电式电动螺丝刀：电池包、外壳螺钉、外壳、开关、电机、行星齿轮箱、夹头。按能拆的顺序全部拆开。", "A cordless screwdriver: battery, housing screws, housing, switch, motor, planetary gearbox, chuck. Take it all apart in an order that works."] } },
  ],
  params: [
    { id: "part", name: ["选择零件", "Select part"], min: 0, max: 9, step: 1, value: 0, unit: "", digits: 0 },
    { id: "ratio", name: ["减速比：0 50 / 1 80 / 2 100 / 3 120 / 4 160", "Ratio: 0 50 / 1 80 / 2 100 / 3 120 / 4 160"], min: 0, max: 4, step: 1, value: 0, unit: "", digits: 0 },
  ],
  buttons: [{ id: "rm", name: ["拆下", "Remove"], primary: true }, { id: "ins", name: ["装上", "Install"] }, { id: "rsub", name: ["选定减速比", "Choose ratio"] }],
  tasks: [
    { id: "dis", text: ["关节模组：把 10 个零件全部拆下来（拆不下的会提示被谁挡住）。", "Joint module: remove all 10 parts (a blocked part tells you what is in the way)."],
      demo: { scene: "bench", steps: disOrder_R13(JOINT_R13).map((k) => ({ set: { part: k }, press: ["rm"] })), wait: 1 } },
    { id: "asm", text: ["关节模组：全部拆完后，再全部装回去。", "Joint module: once all are out, put them all back."],
      demo: { scene: "bench", steps: disOrder_R13(JOINT_R13).map((k) => ({ set: { part: k }, press: ["rm"] })).concat(disOrder_R13(JOINT_R13).slice().reverse().map((k) => ({ set: { part: k }, press: ["ins"] }))), wait: 1 } },
    { id: "ratio", robot: true, text: ["J2：逐个检查五种减速比，选出三条都满足的，按“选定”。哪一条最紧？", "J2: check the five ratios and choose the one meeting all three conditions; press Choose. Which condition is tightest?"],
      demo: { scene: "robot", set: { ratio: RATIOS_R13.indexOf(IBEST_R13) }, press: ["rsub"], wait: 1 } },
    { id: "drill", text: ["电动螺丝刀：全部拆开。", "Screwdriver: take it all apart."],
      demo: { scene: "life", steps: disOrder_R13(DRILL_R13).map((k) => ({ set: { part: k }, press: ["rm"] })), wait: 1 } },
  ],
  think: ["为什么制动器、编码器放在电机尾端、减速器放在输出端？中空关节的“中空”是给什么用的？谐波减速器为什么在机器人关节里这么常见？", "Why do the brake and encoder sit at the motor's rear and the reducer at the output? What is the hollow in a hollow joint for? Why are harmonic drives so common in robot joints?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p, sc = api.scene;
    if ((id === "rm" || id === "ins") && SETS_R13[sc]) { const set = SETS_R13[sc], st = ST_R13[sc], k = Math.min(p.part, set.length - 1), part = set[k], nm = api.T(part.zh, part.en);
      if (id === "rm") { if (st.out.has(part.id)) { s.msg = api.T(`${nm}已经拆下了。`, `${nm} is already out.`); return; }
        if (!canRemove_R13(set, st, k)) { const blk = part.dep.filter((d) => !st.out.has(d)).map((d) => { const q = set.find((x) => x.id === d); return api.T(q.zh, q.en); }); st.err++; s.msg = api.T(`拆不下：${nm}被${blk.join("、")}挡着。`, `Cannot remove: ${nm} is blocked by ${blk.join(", ")}.`); return; }
        st.out.add(part.id); st.seq.push("−" + part.zh); s.msg = api.T(`拆下${nm}。`, `${nm} removed.`);
        if (st.out.size === set.length) { st.dis = true; api.done(sc === "bench" ? "dis" : "drill"); s.msg = api.T(`全部拆完，碰壁 ${st.err} 次。`, `All apart, ${st.err} blocked attempts.`); } }
      else { if (!st.out.has(part.id)) { s.msg = api.T(`${nm}还在机器里。`, `${nm} is still in place.`); return; }
        if (!canInstall_R13(set, st, k)) { const need = set.filter((y) => y.dep.includes(part.id) && st.out.has(y.id)).map((y) => api.T(y.zh, y.en)); s.msg = api.T(`现在装${nm}会挡住${need.join("、")}，先装它们。`, `Installing ${nm} now would block ${need.join(", ")}: fit those first.`); return; }
        st.out.delete(part.id); st.seq.push("+" + part.zh); s.msg = api.T(`装上${nm}。`, `${nm} installed.`);
        if (st.dis && st.out.size === 0 && sc === "bench") { api.done("asm"); s.msg = api.T("全部装回，关节模组复原。", "All back: the joint module is whole again."); } } }
    if (id === "rsub" && sc === "robot") { const i = RATIOS_R13[p.ratio], c = chk_R13(i); if (okRatio_R13(i) && i === IBEST_R13) { api.done("ratio"); s.msg = api.T(`对了：i = ${i}。持续 ${c.cont.toFixed(1)} ≥ ${J2_R13.Tg.toFixed(1)} N·m 这条最紧。`, `Correct: i = ${i}. Continuous ${c.cont.toFixed(1)} ≥ ${J2_R13.Tg.toFixed(1)} N·m is the tightest.`); }
      else { const why = []; if (c.peak < J2_R13.Tg * J2_R13.kd) why.push(api.T("峰值不够", "peak too low")); if (c.cont < J2_R13.Tg) why.push(api.T("持续力矩不够", "continuous too low")); if (c.sp < J2_R13.njoint) why.push(api.T("转速不够", "too slow")); s.msg = why.join(api.T("，", ", ")) || api.T("满足，但不是唯一合格的那个。", "It passes, but is not the one."); } }
  },
  results(api) { const p = api.p, i = RATIOS_R13[p.ratio], c = chk_R13(i), o = { seq: ST_R13.bench.seq.join(" "), err: String(ST_R13.bench.err), i: String(i), pk: c.peak.toFixed(1), ct: c.cont.toFixed(1), sp: c.sp.toFixed(1), Tg: J2_R13.Tg.toFixed(1), Tp: (J2_R13.Tg * J2_R13.kd).toFixed(1), ib: String(IBEST_R13), dseq: ST_R13.life.seq.join(" ") };
    RATIOS_R13.forEach((r, k) => { const q = chk_R13(r); o["r" + (k + 1)] = String(r); o["p" + (k + 1)] = q.peak.toFixed(1); o["c" + (k + 1)] = q.cont.toFixed(1); o["s" + (k + 1)] = q.sp.toFixed(1); }); return o; },
  readouts(api, s) {
    const p = api.p, sc = api.scene, f = api.fmt, rows = [];
    if (SETS_R13[sc]) { const set = SETS_R13[sc], st = ST_R13[sc], k = Math.min(p.part, set.length - 1), part = set[k];
      rows.push([["选中的零件", "Selected part"], `${k}：${api.T(part.zh, part.en)}（${st.out.has(part.id) ? api.T("已拆下", "out") : api.T("在机器里", "fitted")}）`], [["已拆下 / 总数", "Out / total"], `${st.out.size} / ${set.length}`], [["现在能拆的", "Removable now"], set.filter((x, i) => canRemove_R13(set, st, i)).map((x) => api.T(x.zh, x.en)).join("、") || "—"]); }
    if (sc === "robot") { const i = RATIOS_R13[p.ratio], c = chk_R13(i); rows.push([["重力矩 / 峰值需求", "Gravity / peak demand"], `${f(J2_R13.Tg, 1)} / ${f(J2_R13.Tg * J2_R13.kd, 1)} N·m`], [["输出峰值 / 持续", "Output peak / continuous"], `${f(c.peak, 1)} / ${f(c.cont, 1)} N·m`], [["关节最高转速", "Joint top speed"], `${f(c.sp, 1)} r/min（≥ 30）`]); }
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api) {
    const { w, h } = api, css = api.css, p = api.p, sc = api.scene, ink = css("--ink");
    if (SETS_R13[sc]) { const set = SETS_R13[sc], st = ST_R13[sc], x0 = w * 0.06, W = w * 0.88, yc = h * 0.36, H = h * 0.44, selk = Math.min(p.part, set.length - 1);
      if (sc === "bench") { api.rect(x0 + W * 0.1, yc - H * 0.42, W * 0.74, H * 0.84, null, css("--muted")); api.line(x0, yc, x0 + W, yc, css("--muted"), 1, [6, 4]); api.label(api.T("壳体（剖面）", "housing (section)"), x0 + W * 0.1, yc - H * 0.46, css("--muted"), 11); api.label(api.T("← 输出", "← output"), x0, yc + H * 0.55, css("--muted"), 12); api.label(api.T("尾端 →", "rear →"), x0 + W, yc + H * 0.55, css("--muted"), 12, "right"); }
      set.map((q, k) => [q, k]).sort((a, b) => b[0].h - a[0].h).forEach(([q, k]) => { if (st.out.has(q.id)) return; const X = x0 + q.x * W, ww = q.w * W, hh = q.h * H, sel = k === selk;
        api.rect(X, yc - hh / 2, ww, hh, q.c, sel ? css("--red") : ink, 3); if (sel) api.rect(X - 2, yc - hh / 2 - 2, ww + 4, hh + 4, null, css("--red")); api.label(String(k), X + ww / 2, yc + hh / 2 + 13, sel ? css("--red") : css("--muted"), 11, "center"); });
      const ty = h * 0.8, outs = st.seq.filter((x) => x[0] === "−").map((x) => x.slice(1)).filter((zh, i, arr) => arr.lastIndexOf(zh) === i && st.out.has(set.find((q) => q.zh === zh).id));
      api.line(x0, ty + 26, x0 + W, ty + 26, css("--muted"), 2); api.label(api.T("零件盘（按拆下的先后）", "parts tray (in removal order)"), x0, ty - 24, css("--muted"), 11);
      outs.forEach((zh, i) => { const k = set.findIndex((q) => q.zh === zh), q = set[k], tw = W / Math.max(set.length, 1), X = x0 + i * tw + 4, hh = Math.min(40, Math.max(14, q.h * H * 0.3)), ww = Math.min(tw - 10, Math.max(10, q.w * W * 0.6)), sel = k === selk;
        api.rect(X, ty + 24 - hh, ww, hh, q.c, sel ? css("--red") : ink, 3); api.label(String(k), X + ww / 2, ty + 40, sel ? css("--red") : css("--muted"), 11, "center"); });
      const q = set[selk]; api.label(api.T(`选中 ${selk}：${q.zh}${st.out.has(q.id) ? "（在零件盘里）" : ""}`, `Selected ${selk}: ${q.en}${st.out.has(q.id) ? " (in the tray)" : ""}`), x0, h * 0.06, css("--red"), 13);
      return; }
    const xs = RATIOS_R13.map((r) => r), o = api.plot(w * 0.1, h * 0.1, w * 0.8, h * 0.65, [{ pts: xs.map((r) => [r, chk_R13(r).peak]), color: "#1e88e5" }, { pts: xs.map((r) => [r, chk_R13(r).cont]), color: "#43a047" }], { xmin: 40, xmax: 170, ymin: 0, ymax: 230, xlabel: api.T("减速比 i", "ratio i"), ylabel: "N·m" });
    api.line(o.X(40), o.Y(J2_R13.Tg * J2_R13.kd), o.X(170), o.Y(J2_R13.Tg * J2_R13.kd), "#1e88e5", 1, [5, 4]); api.line(o.X(40), o.Y(J2_R13.Tg), o.X(170), o.Y(J2_R13.Tg), "#43a047", 1, [5, 4]);
    RATIOS_R13.forEach((r, k) => { api.circle(o.X(r), o.Y(chk_R13(r).peak), 4, "#1e88e5"); api.circle(o.X(r), o.Y(chk_R13(r).cont), 4, "#43a047"); if (k === p.ratio) api.line(o.X(r), o.Y(0), o.X(r), o.Y(230), css("--red"), 1.5); });
    api.label(api.T("蓝：输出峰值（虚线为峰值需求）  绿：输出持续（虚线为重力矩）", "blue: output peak (dashed: peak demand)   green: continuous (dashed: gravity)"), w * 0.1, h * 0.86, css("--muted"), 11); api.label(api.T("转速条件：6000/i ≥ 30，即 i ≤ 200（五种都满足）", "speed: 6000/i ≥ 30, so i ≤ 200 (all five pass)"), w * 0.1, h * 0.92, css("--muted"), 11);
  },
});
