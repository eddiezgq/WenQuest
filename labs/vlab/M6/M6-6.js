// M6-6 第一部分 工艺路线拟定（设计性，第 207 轮新写；第二部分“工序尺寸与余量”取自《机械制造技术》57.2，第三部分“切削用量的选择与校核”取自 57.5）。
// 零件：协作机器人关节输出轴（40Cr，调质，轴承位 Φ35 k6、Ra 0.4，轴颈高频淬火，一个键槽）。
// 排工序的原则：基准先行、先粗后精、先主后次、热处理穿插（调质在粗加工后、淬火在磨削前），检验在关键工序后和最后。
// 生活例子：装修顺序（先隐蔽后表面、先脏后净）。
const ROUTE_M66 = {
  robot: { items: [["rough", "粗车外圆、台阶", "Rough-turn diameters and shoulders"], ["grind", "粗磨、精磨轴承位", "Rough- and finish-grind the bearing seats"], ["cut", "下料（锯 Φ45 棒料）", "Saw the Φ45 bar"], ["semi", "半精车各外圆", "Semi-finish-turn the diameters"], ["key", "铣键槽", "Mill the keyway"],
      ["qt", "调质", "Quench and temper"], ["center", "车端面、打中心孔", "Face the ends and drill centres"], ["hf", "轴颈高频淬火", "Induction-harden the journals"], ["insp", "终检", "Final inspection"]],
    order: ["cut", "center", "rough", "qt", "semi", "key", "hf", "grind", "insp"],
    why: { center: "先下料。", rough: "中心孔是车削和磨削的定位基准，要先打。", qt: "调质前先粗车，去掉大部分余量。", semi: "粗车后先调质，消除内应力、改善切削性能。", key: "先半精车外圆，键槽以外圆定位。", hf: "键槽要在淬火前铣，淬硬后铣不动。", grind: "磨削之前要先淬火，磨削去掉淬火变形。", insp: "最后才终检。" } },
  life: { items: [["paint", "刷墙面漆", "Paint the walls"], ["wire", "水电改造（开槽埋管）", "Plumbing and wiring (chasing walls)"], ["fit", "装灯具、洁具", "Fit lights and sanitaryware"], ["tile", "贴墙地砖", "Lay wall and floor tiles"], ["wood", "木作吊顶", "Carpentry and ceilings"]],
    order: ["wire", "tile", "wood", "paint", "fit"],
    why: { tile: "水电要先做，贴了砖再开槽就要砸。", wood: "瓷砖施工脏，先贴砖再做木作。", paint: "吊顶做完才能刷漆，不然打磨弄脏墙。", fit: "漆干了才装灯具洁具。" } },
};
const DATUMS_M66 = [["外圆（三爪卡盘）", "Outer diameter (3-jaw chuck)"], ["两端中心孔（两顶尖）", "Both centre holes (between centres)"], ["一夹一顶", "Chuck and tailstock centre"], ["端面", "End face"]];
const CHAINS_M66 = [["粗车—半精车—精车", "rough – semi – finish turn"], ["粗车—半精车—淬火—粗磨—精磨", "rough – semi turn – harden – rough grind – finish grind"], ["粗车—精车—淬火", "rough – finish turn – harden"], ["粗车—半精车—精车—研磨", "rough – semi – finish turn – lap"]];
const st_M66 = { robot: [], life: [] };

WQ.lab({
  title: ["M6-6 第一部分 工艺路线拟定（设计）", "M6-6 Part 1 Laying out a process route (design)"],
  goal: ["给机器人关节输出轴排工艺路线：工序顺序、定位基准、轴承位的加工方案；再到第二部分定工序尺寸和余量，第三部分定切削用量。",
         "Lay out the process route of a robot-joint output shaft: operation order, locating datums and the method for the bearing seats; then set operation sizes and stock in Part 2 and cutting data in Part 3."],
  scenes: [
    { id: "robot", robot: true, name: ["关节输出轴工艺路线", "Route for a joint output shaft"], hide: [], params: { pick: { max: 9 } },
      problem: { title: ["机器人问题：一根关节输出轴怎么做出来", "Robot problem: how a joint output shaft is made"],
                 text: ["协作机器人关节输出轴：40Cr 调质，轴承位 Φ35 k6、Ra 0.4 μm，轴颈高频淬火，有一个键槽。排出从棒料到成品的工序顺序，选定位基准和轴承位的加工方案。", "A cobot joint output shaft: 40Cr quenched and tempered, bearing seats Φ35 k6 with Ra 0.4 μm, induction-hardened journals and one keyway. Order the operations from bar to finished part and choose the datums and the bearing-seat method."] } },
    { id: "life", name: ["装修的顺序", "The order of a home renovation"], hide: ["datum", "chain"], params: { pick: { max: 5 } },
      problem: { title: ["生活中的例子：装修也有“工艺路线”", "Everyday example: a renovation has a process route too"],
                 text: ["装修有五项大活。顺序排错了就要返工：贴了砖再开槽、刷了漆再打吊顶，都白干。排出正确的顺序。", "A renovation has five big jobs. In the wrong order you redo work — chasing walls after tiling, or building ceilings after painting. Put them in order."] } },
  ],
  params: [
    { id: "pick", name: ["选工序编号（见左边清单）", "Operation number (see the list)"], min: 1, max: 9, step: 1, value: 1, unit: "", digits: 0 },
    { id: "datum", name: ["车削、磨削的定位基准：0 外圆 / 1 两中心孔 / 2 一夹一顶 / 3 端面", "Datum: 0 OD / 1 centres / 2 chuck + centre / 3 end face"], min: 0, max: 3, step: 1, value: 0, unit: "", digits: 0 },
    { id: "chain", name: ["轴承位加工方案（0–3，见左边）", "Bearing-seat method (0–3, see left)"], min: 0, max: 3, step: 1, value: 0, unit: "", digits: 0 },
  ],
  buttons: [{ id: "take", name: ["排入下一道", "Place next"], primary: true }, { id: "undo", name: ["撤回一道", "Undo one"] }, { id: "dsub", name: ["提交基准", "Submit datum"] }, { id: "csub", name: ["提交加工方案", "Submit method"] }],
  tasks: [
    { id: "route", robot: true, text: ["关节轴：按原则把 9 道工序排成顺序（排错会提示原因）。", "Joint shaft: order the nine operations by the rules (a wrong choice tells you why)."],
      demo: { scene: "robot", set: {}, press: [], steps: ROUTE_M66.robot.order.map((id) => ({ set: { pick: ROUTE_M66.robot.items.findIndex((q) => q[0] === id) + 1 }, press: ["take"] })), wait: 1 } },
    { id: "datum", robot: true, text: ["选车削、磨削共用的精基准，提交。为什么它能保证各轴承位同轴？", "Choose the finishing datum shared by turning and grinding and submit. Why does it keep the bearing seats coaxial?"],
      demo: { scene: "robot", set: { datum: 1 }, press: ["dsub"], wait: 1 } },
    { id: "chain", robot: true, text: ["轴承位 IT6、Ra 0.4、要淬硬：选加工方案，提交。", "Bearing seat IT6, Ra 0.4, hardened: choose the method and submit."],
      demo: { scene: "robot", set: { chain: 1 }, press: ["csub"], wait: 1 } },
    { id: "reno", text: ["装修：排出五项活的顺序。", "Renovation: order the five jobs."],
      demo: { scene: "life", set: {}, press: [], steps: ROUTE_M66.life.order.map((id) => ({ set: { pick: ROUTE_M66.life.items.findIndex((q) => q[0] === id) + 1 }, press: ["take"] })), wait: 1 } },
  ],
  think: ["为什么调质放在粗车之后、高频淬火放在磨削之前？键槽为什么不能最后铣？如果轴承位只要 IT8、不淬火，路线可以怎样简化？", "Why does quench-and-temper follow rough turning, and induction hardening precede grinding? Why can the keyway not be milled last? If the seats needed only IT8 without hardening, how could the route be simplified?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p, sc = api.scene, R = ROUTE_M66[sc], done = st_M66[sc];
    if (id === "take") {
      if (p.pick > R.items.length) { s.msg = api.T("没有这个编号。", "No such number."); return; }
      const it = R.items[p.pick - 1], next = R.order[done.length];
      if (!next) { s.msg = api.T("已经排完。", "All placed."); return; }
      if (done.includes(it[0])) { s.msg = api.T("这道已经排了。", "Already placed."); return; }
      if (it[0] === next) { done.push(it[0]); s.msg = api.T(`第 ${done.length} 道：${it[1]}`, `Step ${done.length}: ${it[2]}`); if (done.length === R.order.length) api.done(sc === "robot" ? "route" : "reno"); }
      else s.msg = api.T(`还不能排：${R.why[it[0]] || "这一道还不该做。"}`, "Not yet: the order is wrong.");
    }
    if (id === "undo") { done.pop(); s.msg = api.T("撤回了一道。", "Removed one."); }
    if (id === "dsub" && sc === "robot") { if (p.datum === 1) { api.done("datum"); s.msg = api.T("对了：两中心孔是统一的精基准，车、磨都用它，各外圆同轴。", "Correct: the centres are one common datum for turning and grinding, so all diameters are coaxial."); } else s.msg = api.T("不对：要各道工序都用同一个基准。", "No: every operation should use the same datum."); }
    if (id === "csub" && sc === "robot") { if (p.chain === 1) { api.done("chain"); s.msg = api.T("对了：淬硬后只能磨，IT6、Ra 0.4 要粗磨、精磨。", "Correct: hardened steel can only be ground; IT6 and Ra 0.4 need rough and finish grinding."); } else s.msg = api.T("不对：看硬度、精度和粗糙度三个要求。", "No: check hardness, accuracy and roughness."); }
  },
  results(api) { const o = {}, sc = api.scene, R = ROUTE_M66[sc]; st_M66[sc].forEach((id, i) => { o[`s${i + 1}`] = R.items.find((q) => q[0] === id)[1]; }); if (sc === "robot") { o.datum = DATUMS_M66[api.p.datum][0]; o.chain = CHAINS_M66[api.p.chain][0]; } return o; },
  readouts(api, s) {
    const p = api.p, sc = api.scene, rows = [[["已排", "Placed"], `${st_M66[sc].length} / ${ROUTE_M66[sc].order.length}`]];
    if (sc === "robot") rows.push([["基准", "Datum"], api.T(...DATUMS_M66[p.datum])], [["轴承位方案", "Seat method"], api.T(...CHAINS_M66[p.chain])]);
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api) {
    const { w, h } = api, css = api.css, sc = api.scene, R = ROUTE_M66[sc], done = st_M66[sc];
    R.items.forEach((q, i) => { const y = h * 0.07 + i * h * (sc === "robot" ? 0.075 : 0.1), ok = done.includes(q[0]);
      api.label(`${i + 1}`, w * 0.04, y + 4, ok ? css("--muted") : css("--accent"), 14); api.label(q[1] + (ok ? "  ✓" : ""), w * 0.07, y, ok ? css("--muted") : css("--ink"), 12); api.label(q[2], w * 0.07, y + 15, css("--muted"), 10); });
    api.label(api.T("你排的路线", "Your route"), w * 0.5, h * 0.07, css("--ink"), 13);
    done.forEach((id, i) => { const q = R.items.find((x) => x[0] === id), y = h * 0.12 + i * h * 0.075; api.rect(w * 0.5, y - 12, w * 0.47, 30, "#e3f2fd", null, 4); api.label(`${i + 1}. ${q[1]}`, w * 0.51, y + 1, css("--ink"), 12); api.label(q[2], w * 0.525, y + 14, css("--muted"), 10); });
    if (sc === "robot") { const y = h * 0.8; api.label(api.T("轴承位加工方案：", "Bearing-seat methods:"), w * 0.04, y, css("--muted"), 11); CHAINS_M66.forEach((c, i) => api.label(`${i}. ${c[0]}  ${c[1]}`, w * 0.04, y + 16 + i * 15, css("--muted"), 11)); }
  },
});
