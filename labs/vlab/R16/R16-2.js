// R16-2 产线集成与节拍（综合性，第 207 轮新写）。
// 一个机器人给数控机床上下料的工作站（示例值）：一班净时间 7.5 h = 27000 s，需求 1200 件 → 节拍要求 22.5 s；每件加工 40 s。
// 机器人动作（100% 速度）：入料台→机床 3 s、机床→出料台 3 s、出料台→入料台 2 s；抓、放各 1 s，卸、装各 1.5 s，双夹爪换手 1 s。
// 单夹爪：机器人先卸下成品、送到出料台，再去入料台取毛坯、回来装——机床空等 13 s。双夹爪：先取好毛坯，到机床卸、转、装，机床只空等 4 s。
// 每件节拍 = max(机器人每件忙时, (加工 + 机床空等) / 机床台数)。机床 15 万美元/台，双夹爪 0.8 万美元（示例值）。
// 生活：奶茶店每小时要出 180 杯，一个店员做一杯 70 s（示例值），要几个店员？
const NET_R162 = 27000, DEMAND_R162 = 1200, TAKT_R162 = NET_R162 / DEMAND_R162, MACH_R162 = 40;   // 一班净时间 7.5 h、需求 1200 件、加工 40 s（示例值）
const MV_R162 = { inM: 3, mOut: 3, outIn: 2 }, GR_R162 = { pick: 1, place: 1, unload: 1.5, load: 1.5, turn: 1 };   // 100% 速度下的移动时间、抓放时间 [s]（示例值）
const COST_R162 = { mach: 150, grip2: 8 };   // 千美元（示例值）
function cycle_R162(n, g2, v) {               // n 台机床、g2 双夹爪、v 速度 0–1：返回机器人每件忙时、机床每件空等、节拍
  const m = (t) => t / v, G = GR_R162;
  const idle = g2 ? G.unload + G.turn + G.load : G.unload + m(MV_R162.mOut) + G.place + m(MV_R162.outIn) + G.pick + m(MV_R162.inM) + G.load;
  const busy = g2 ? G.pick + m(MV_R162.inM) + G.unload + G.turn + G.load + m(MV_R162.mOut) + G.place + m(MV_R162.outIn) : idle;
  const ct = Math.max(busy, (MACH_R162 + idle) / n);
  return { idle, busy, ct, robotUse: busy / ct, machUse: MACH_R162 / (ct * n), bottle: busy >= (MACH_R162 + idle) / n ? "robot" : "mach" };
}
const CFG_R162 = []; for (let n = 1; n <= 3; n++) for (const g2 of [0, 1]) CFG_R162.push({ n, g2, cost: n * COST_R162.mach + g2 * COST_R162.grip2, ...cycle_R162(n, g2, 1) });
const BEST_R162 = CFG_R162.filter((c) => c.ct <= TAKT_R162).sort((a, b) => a.cost - b.cost)[0];
const TEA_R162 = { cups: 180, each: 70 }, TEATAKT_R162 = 3600 / TEA_R162.cups, MAKERS_R162 = Math.ceil(TEA_R162.each / TEATAKT_R162), runs_R162 = {};
const bestAt_R162 = (v) => CFG_R162.map((c) => ({ ...c, ...cycle_R162(c.n, c.g2, v) })).filter((c) => c.ct <= TAKT_R162).sort((a, b) => a.cost - b.cost)[0];

WQ.lab({
  title: ["R16-2 产线集成与节拍", "R16-2 Line integration and cycle time"],
  goal: ["从需求和净工作时间算出节拍要求；看机器人上下料工作站的每件节拍由谁决定（机器人还是机床）；用最少的钱让工作站跟上节拍；最后算奶茶店要几个店员。",
         "Work out the required takt from demand and net working time; see what sets the station's cycle time — the robot or the machine; meet the takt for the least money; finally work out how many staff a bubble-tea shop needs."],
  scenes: [
    { id: "bench", name: ["节拍要求", "Required takt"], hide: ["n", "g2", "v"],
      problem: { title: ["实验台：一班要出 1200 件，每件最多能用几秒？", "Test rig: 1200 parts per shift — how many seconds per part at most?"],
                 text: ["一班 8 h，扣掉休息和交接，净工作时间 7.5 h；客户每班要 1200 件（示例值）。算出节拍要求，提交。然后看一台机床、单夹爪的工作站实际多久出一件。", "A shift is 8 h; after breaks and handover 7.5 h is net working time; the customer needs 1200 parts per shift (sample values). Work out the required takt and submit it. Then see how often a one-machine, single-gripper station actually delivers a part."] } },
    { id: "robot", robot: true, name: ["配置工作站", "Configure the station"], hide: ["pin"],
      problem: { title: ["机器人问题：加机床还是换双夹爪？", "Robot problem: add a machine or fit a double gripper?"],
                 text: ["机床每件加工 40 s。可以用 1～3 台机床共用一台机器人，夹爪可选单夹爪或双夹爪（双夹爪先取好毛坯，到机床直接换），机器人速度可以调低（协作模式）。在满足 22.5 s 节拍的配置里选最便宜的。", "Each part machines for 40 s. One robot can serve 1–3 machines, with a single or double gripper (the double gripper brings the blank along and swaps at the machine), and the robot speed can be lowered (collaborative mode). Among the configurations meeting the 22.5 s takt, pick the cheapest."] } },
    { id: "life", name: ["奶茶店", "Bubble-tea shop"], hide: ["n", "g2", "v"],
      problem: { title: ["生活中的例子：奶茶店高峰要几个店员", "Everyday example: how many staff at the tea-shop rush hour?"],
                 text: ["高峰每小时要出 180 杯，一个店员做一杯 70 s（示例值）。至少要几个店员同时做？", "At the rush 180 cups an hour are needed, and one person takes 70 s per cup (sample values). How many people must make drinks at once?"] } },
  ],
  params: [
    { id: "n", name: ["机床台数", "Machines"], min: 1, max: 3, step: 1, value: 1, unit: "", digits: 0 },
    { id: "g2", name: ["夹爪：0 单夹爪 / 1 双夹爪", "Gripper: 0 single / 1 double"], min: 0, max: 1, step: 1, value: 0, unit: "", digits: 0 },
    { id: "v", name: ["机器人速度", "Robot speed"], min: 50, max: 100, step: 10, value: 100, unit: "%", digits: 0 },
    { id: "pin", name: ["你算出的数", "Your answer"], min: 0, max: 100, step: 0.1, value: 0, unit: "", digits: 1 },
  ],
  buttons: [{ id: "tsub", name: ["提交节拍", "Submit takt"] }, { id: "run", name: ["仿真一轮", "Simulate"], primary: true }, { id: "use", name: ["用这个配置", "Use this configuration"] }, { id: "psub", name: ["提交人数", "Submit staff"] }],
  tasks: [
    { id: "takt", text: ["实验台：算节拍要求并提交（差 0.1 s 以内），再仿真一台机床的工作站，和节拍比。", "Rig: compute the required takt and submit (within 0.1 s), then simulate the one-machine station and compare."],
      demo: { scene: "bench", set: { pin: TAKT_R162 }, press: ["tsub", "run"], wait: 1 } },
    { id: "cfg", robot: true, text: ["配置：在满足节拍的配置里选最便宜的，按“用这个配置”（要先仿真过）。", "Configure: choose the cheapest configuration that meets the takt and press Use this configuration (simulate first)."],
      demo: { scene: "robot", set: { n: BEST_R162.n, g2: BEST_R162.g2, v: 100 }, press: ["run", "use"], wait: 1 } },
    { id: "life", text: ["奶茶店：算出最少店员数，提交。", "Tea shop: work out the minimum staff and submit."], demo: { scene: "life", set: { pin: MAKERS_R162 }, press: ["psub"], wait: 1 } },
  ],
  think: ["双夹爪为什么能省下一台机床——它缩短的是机器人的时间还是机床的空等？什么时候瓶颈会转到机器人身上（把速度调到 50% 看看）？节拍要求有余量时，多出的时间应该留给什么？",
          "Why can a double gripper save a whole machine — does it shorten the robot's time or the machine's idle wait? When does the bottleneck move to the robot (try 50% speed)? If the takt leaves slack, what should the spare time be kept for?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p, sc = api.scene, f = api.fmt;
    if (id === "tsub" && sc === "bench") { if (Math.abs(p.pin - TAKT_R162) <= 0.1) { s.takt = true; s.msg = api.T(`节拍对了：27000 / 1200 = ${f(TAKT_R162, 1)} s。再按“仿真一轮”。`, `Takt correct: 27000 / 1200 = ${f(TAKT_R162, 1)} s. Now press Simulate.`); } else s.msg = api.T("不对：净工作秒数 ÷ 需求件数。", "Not right: net working seconds ÷ parts demanded."); }
    if (id === "run") { const n = sc === "bench" ? 1 : p.n, g2 = sc === "bench" ? 0 : p.g2, v = sc === "bench" ? 1 : p.v / 100, c = cycle_R162(n, g2, v); s.cyc = { n, g2, v, ...c }; s.key = `${n}:${g2}:${p.v}`; runs_R162[`${n}:${g2}`] = c.ct;
      if (sc === "bench" && s.takt) api.done("takt");
      s.msg = api.T(`${n} 台机床、${g2 ? "双" : "单"}夹爪、速度 ${Math.round(v * 100)}%：机器人每件忙 ${f(c.busy, 2)} s，机床每件空等 ${f(c.idle, 2)} s，每件节拍 ${f(c.ct, 2)} s（瓶颈：${c.bottle === "robot" ? "机器人" : "机床"}）${c.ct <= TAKT_R162 ? "，跟得上" : "，跟不上"} ${f(TAKT_R162, 1)} s。`,
        `${n} machine(s), ${g2 ? "double" : "single"} gripper, ${Math.round(v * 100)}% speed: robot busy ${f(c.busy, 2)} s/part, machine idle ${f(c.idle, 2)} s/part, cycle ${f(c.ct, 2)} s (bottleneck: ${c.bottle === "robot" ? "robot" : "machine"}) — ${c.ct <= TAKT_R162 ? "meets" : "misses"} ${f(TAKT_R162, 1)} s.`); }
    if (id === "use" && sc === "robot") { if (s.key !== `${p.n}:${p.g2}:${p.v}`) { s.msg = api.T("先按这个配置仿真一轮。", "Simulate this configuration first."); return; } const c = s.cyc, b = bestAt_R162(p.v / 100), cost = p.n * COST_R162.mach + p.g2 * COST_R162.grip2;
      if (c.ct > TAKT_R162) s.msg = api.T("跟不上节拍。", "It misses the takt.");
      else if (!b || cost > b.cost) s.msg = api.T(`跟得上，但花了 ${cost} 千美元，还有更便宜的配置。`, `It meets the takt, but costs ${cost} k$; a cheaper configuration exists.`);
      else { api.done("cfg"); s.msg = api.T(`对了：${p.n} 台机床 + ${p.g2 ? "双" : "单"}夹爪，${cost} 千美元，每件 ${f(c.ct, 2)} s；三台机床单夹爪也行，但要 ${3 * COST_R162.mach} 千美元。`, `Correct: ${p.n} machines + ${p.g2 ? "double" : "single"} gripper, ${cost} k$, ${f(c.ct, 2)} s per part; three machines with a single gripper also work but cost ${3 * COST_R162.mach} k$.`); } }
    if (id === "psub" && sc === "life") { if (Math.round(p.pin) === MAKERS_R162 && Math.abs(p.pin - MAKERS_R162) < 0.05) { api.done("life"); s.msg = api.T(`对了：节拍 3600 / 180 = 20 s，70 / 20 = 3.5，向上取整 ${MAKERS_R162} 人。`, `Correct: takt 3600 / 180 = 20 s, 70 / 20 = 3.5, round up to ${MAKERS_R162}.`); } else s.msg = api.T("不对：先算节拍，再用一杯的时间除以节拍，向上取整。", "Not right: find the takt, divide the time per cup by it, round up."); }
  },
  results(api) { const c = cycle_R162(api.p.n, api.p.g2, api.p.v / 100), g = (k) => (runs_R162[k] != null ? runs_R162[k].toFixed(2) : "");
    return { takt: TAKT_R162.toFixed(1), c10: g("1:0"), c11: g("1:1"), c20: g("2:0"), c21: g("2:1"), c30: g("3:0"), c31: g("3:1"), cfg: `${api.p.n} / ${api.p.g2 ? "双" : "单"} / ${api.p.v}%`, ct: c.ct.toFixed(2), best: `${BEST_R162.n} / ${BEST_R162.g2 ? "双" : "单"}`, cost: String(BEST_R162.cost), staff: String(MAKERS_R162) }; },
  readouts(api, s) { const rows = [], f = api.fmt; rows.push([["节拍要求", "Required takt"], api.scene === "life" ? `${f(TEATAKT_R162, 0)} s / ${api.T("杯", "cup")}` : `${f(TAKT_R162, 1)} s`]);
    if (api.scene === "robot") rows.push([["配置费用", "Configuration cost"], `${api.p.n * COST_R162.mach + api.p.g2 * COST_R162.grip2} k$`]);
    if (s.msg) rows.push([["结果", "Result"], s.msg]); return rows; },
  draw(api, s) {
    const { w, h } = api, css = api.css, mu = css("--muted"), ink = css("--ink"), sc = api.scene;
    if (sc === "life") { const x = w * 0.18; api.circle(x, h * 0.4, 18, "#ffcc80", ink); api.rect(x - 22, h * 0.48, 44, 50, "#a1887f", ink, 6); api.label("× ?", x + 40, h * 0.5, ink, 22);
      for (let i = 0; i < 8; i++) { const cx = w * 0.4 + i * w * 0.04; api.rect(cx, h * 0.52, w * 0.025, h * 0.1, "#d7ccc8", ink, 3); } api.label(api.T("70 s / 杯 / 人", "70 s per cup per person"), w * 0.4, h * 0.47, mu, 12);
      api.rect(w * 0.1, h * 0.66, w * 0.6, 14, "#8d6e63", null, 3); api.label(api.T("180 杯 / 小时 → 每 20 s 一杯", "180 cups / h → one every 20 s"), w * 0.1, h * 0.85, mu, 13); return; }
    const c = s.cyc, n = c ? c.n : (sc === "bench" ? 1 : api.p.n);
    // 布局：入料台、机器人、n 台机床、出料台
    const lx = w * 0.04, ly = h * 0.08, cs = Math.min(w * 0.36, h * 0.46);
    api.rect(lx, ly + cs * 0.75, cs * 0.28, cs * 0.12, "#90caf9", ink, 3); api.label(api.T("入料", "in"), lx + cs * 0.14, ly + cs * 0.95, mu, 11, "center");
    api.rect(lx + cs * 0.72, ly + cs * 0.75, cs * 0.28, cs * 0.12, "#a5d6a7", ink, 3); api.label(api.T("出料", "out"), lx + cs * 0.86, ly + cs * 0.95, mu, 11, "center");
    api.circle(lx + cs * 0.5, ly + cs * 0.55, cs * 0.09, "#ffb74d", ink); api.label("R", lx + cs * 0.5, ly + cs * 0.57, ink, 12, "center");
    for (let k = 0; k < n; k++) { const x = lx + cs * (0.5 + (k - (n - 1) / 2) * 0.32) - cs * 0.13; api.rect(x, ly, cs * 0.26, cs * 0.24, "#cfd8dc", ink, 4); api.label("CNC " + (k + 1), x + cs * 0.13, ly + cs * 0.14, ink, 11, "center"); }
    if (!c) { api.label(api.T("按“仿真一轮”", "press Simulate"), w * 0.55, h * 0.4, mu, 13); return; }
    // 甘特图：两个机床周期
    const gx = w * 0.46, gy = h * 0.08, gw = w * 0.5, rowH = 22, span = 2 * n * c.ct + 1, X = (t) => gx + t / span * gw;
    const row = (i, name) => { api.label(name, gx - 6, gy + i * (rowH + 8) + 15, mu, 11, "right"); };
    row(0, api.T("机器人", "robot")); for (let t = 0; t + c.busy <= span; t += c.ct) api.rect(X(t), gy, X(t + c.busy) - X(t), rowH, "#ffb74d", null, 3);
    for (let k = 0; k < n; k++) { const y = gy + (k + 1) * (rowH + 8); row(k + 1, "CNC " + (k + 1));
      for (let t0 = k * c.ct; t0 < span; t0 += n * c.ct) { const t1 = Math.min(t0 + c.idle, span), t2 = Math.min(t1 + MACH_R162, span); api.rect(X(t0), y, X(t1) - X(t0), rowH, "#e57373", null, 2); if (t2 > t1) api.rect(X(t1), y, X(t2) - X(t1), rowH, "#81c784", null, 2); } }
    const yb = gy + (n + 1) * (rowH + 8) + 6; api.line(gx, yb, gx + gw, yb, css("--line"), 1); api.label(`${api.fmt(span, 0)} s`, gx + gw, yb + 14, mu, 11, "right");
    [["#ffb74d", "机器人忙", "robot busy"], ["#e57373", "机床等上下料", "machine waiting"], ["#81c784", "机床加工", "machining"]].forEach(([c0, z, e], i) => { const y = yb + 26 + i * 16; api.rect(gx, y - 9, 10, 10, c0, null, 2); api.label(api.T(z, e), gx + 16, y, mu, 11); });
    // 节拍对比
    const bx = w * 0.46, by = h * 0.62, bw = w * 0.46, top = Math.max(60, c.ct * 1.1), Xs = (v) => bx + v / top * bw;
    api.rect(bx, by, Xs(c.ct) - bx, 22, c.ct <= TAKT_R162 ? "#66bb6a" : "#ef5350", null, 3); api.label(`${api.T("每件节拍", "cycle")} ${api.fmt(c.ct, 2)} s`, bx + 4, by + 38, ink, 12);
    api.line(Xs(TAKT_R162), by - 8, Xs(TAKT_R162), by + 30, "#fb8c00", 2, [5, 4]); api.label(`${api.T("要求", "takt")} ${api.fmt(TAKT_R162, 1)} s`, Xs(TAKT_R162) + 4, by - 10, "#fb8c00", 12);
    api.label(api.T(`机器人利用率 ${api.fmt(c.robotUse * 100, 0)}%，机床利用率 ${api.fmt(c.machUse * 100, 0)}%`, `robot use ${api.fmt(c.robotUse * 100, 0)}%, machine use ${api.fmt(c.machUse * 100, 0)}%`), bx, by + 62, mu, 12);
  },
});
