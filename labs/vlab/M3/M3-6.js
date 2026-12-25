// M3-6 减速器拆装与结构分析（综合性，第 207 轮新写）。对标减速器拆装实验：二级展开式斜齿圆柱齿轮减速器（数字工厂减速器厂的产品形式）。
// 齿数与几何（示例值）：高速级 z1 = 23、z2 = 97、mn = 2 mm、中心距 a1 = 125 mm；低速级 z3 = 19、z4 = 83、mn = 3 mm、a2 = 160 mm。
//   斜齿轮中心距 a = mn(z1 + z2)/(2cosβ) → β = arccos[mn(z1 + z2)/(2a)]。总传动比 i = (z2/z1)(z4/z3)。
// 装配：高速轴深沟球轴承两端固定，靠端盖垫片留轴向间隙 0.05–0.10 mm；不加垫片时端盖与箱体之间量得间隙 0.62 mm（示例值），垫片厚 0.05 mm 一档。
const PARTS_M36 = [
  { id: "bolt", zh: "箱盖与箱座的联接螺栓、定位销", en: "Cover bolts and dowel pins" },
  { id: "drain", zh: "放油螺塞（先放油）", en: "Drain plug (drain the oil first)" },
  { id: "bearcap", zh: "各轴承端盖", en: "Bearing end caps" },
  { id: "shafts", zh: "三根轴系组件", en: "The three shaft assemblies" },
  { id: "vent", zh: "观察孔盖和通气器", en: "Inspection cover and breather" },
  { id: "cover", zh: "箱盖（用起盖螺钉顶开）", en: "Housing cover (jacked off with jack screws)" },
  { id: "onshaft", zh: "轴上的齿轮、轴承、挡油环", en: "Gears, bearings and oil rings on the shafts" },
];
const ORDER_M36 = ["drain", "vent", "bolt", "cover", "bearcap", "shafts", "onshaft"];
const WHY_M36 = { vent: "先放油，不然一开就洒。", bolt: "观察孔盖、通气器先拆，箱盖才好起。", cover: "螺栓、定位销还没拆。", bearcap: "箱盖还压着。", shafts: "端盖还卡着轴承。", onshaft: "轴还在箱里。" };
const RED_M36 = { z: [23, 97, 19, 83], mn: [2, 3], a: [125, 160] };
const I_M36 = RED_M36.z[1] / RED_M36.z[0] * RED_M36.z[3] / RED_M36.z[2];
const B1_M36 = Math.acos(RED_M36.mn[0] * (RED_M36.z[0] + RED_M36.z[1]) / (2 * RED_M36.a[0])) * 180 / Math.PI;
const GAP_M36 = 0.62, SHIM_M36 = [GAP_M36 - 0.10, GAP_M36 - 0.05];
const EXTRA_M36 = 1400 / I_M36 / 15;
const st_M36 = { done: [], measured: false };

WQ.lab({
  title: ["M3-6 减速器拆装与结构分析（综合）", "M3-6 Taking a gear reducer apart (integrated)"],
  goal: ["按正确顺序拆开二级斜齿轮减速器，看清各零件的作用；数齿数、量中心距，求传动比和螺旋角；装回时用垫片调好轴承间隙。",
         "Take a two-stage helical reducer apart in the right order and see what each part does; count teeth and measure centre distances to get the ratio and helix angle; set the bearing clearance with shims on reassembly."],
  scenes: [
    { id: "robot", robot: true, name: ["输送线二级减速器", "Two-stage conveyor reducer"], hide: ["xin"],
      problem: { title: ["机器人问题：搬运线减速器要检修", "Robot problem: a handling-line reducer needs overhaul"],
                 text: ["数字工厂机器人搬运线输送机的二级斜齿轮减速器异响，要拆开检查再装回。拆的顺序错了会损坏零件或漏油。", "The two-stage helical reducer on the digital factory's robot handling-line conveyor is noisy and must be opened, checked and reassembled. The wrong order damages parts or spills oil."] } },
    { id: "life", name: ["电动卷帘门", "Electric roller shutter"], hide: ["pick", "iin", "bin", "shim"],
      problem: { title: ["生活中的例子：卷帘门电机里也有减速器", "Everyday example: a shutter motor has a reducer too"],
                 text: ["用这台减速器带卷帘门卷轴，电机 1400 r/min。卷轴要 15 r/min，还要再加一级多大的传动比？", "Driving a shutter roller with this reducer from a 1400 r/min motor, the roller needs 15 r/min. What extra ratio is still needed?"] } },
  ],
  params: [
    { id: "pick", name: ["选零件编号（见左边清单）", "Part number (see the list)"], min: 1, max: 7, step: 1, value: 1, unit: "", digits: 0 },
    { id: "iin", name: ["你算出的总传动比 i", "Your total ratio i"], min: 1, max: 40, step: 0.01, value: 1, unit: "", digits: 2 },
    { id: "bin", name: ["你算出的高速级螺旋角 β", "Your high-speed helix angle β"], min: 0, max: 30, step: 0.05, value: 0, unit: "°", digits: 2 },
    { id: "shim", name: ["端盖垫片总厚度", "End-cap shim thickness"], min: 0, max: 1, step: 0.05, value: 0, unit: "mm", digits: 2 },
    { id: "xin", name: ["还要的传动比", "Extra ratio needed"], min: 1, max: 20, step: 0.01, value: 1, unit: "", digits: 2 },
  ],
  buttons: [{ id: "take", name: ["拆下所选零件", "Remove this part"], primary: true }, { id: "measure", name: ["数齿数、量中心距", "Count teeth, measure centres"] }, { id: "submit", name: ["提交", "Submit"] }],
  tasks: [
    { id: "order", robot: true, text: ["按正确顺序把 7 类零件拆下来。顺序错了会提示原因。", "Remove the seven groups of parts in the right order; a wrong choice tells you why."],
      demo: { scene: "robot", set: {}, press: [], steps: ORDER_M36.map((id) => ({ set: { pick: PARTS_M36.findIndex((q) => q.id === id) + 1 }, press: ["take"] })), wait: 1 } },
    { id: "ratio", robot: true, text: ["取出轴系后数齿数，算总传动比，提交（相差 0.5% 以内）。", "With the shafts out, count the teeth, compute the total ratio and submit (within 0.5%)."],
      demo: { scene: "robot", set: { iin: +I_M36.toFixed(2) }, press: ["measure", "submit"], wait: 1 } },
    { id: "helix", robot: true, text: ["由高速级 mn、齿数和中心距求螺旋角 β，提交（相差 0.2° 以内）。", "From the high-speed stage's mn, teeth and centre distance find β and submit (within 0.2°)."],
      demo: { scene: "robot", set: { bin: +B1_M36.toFixed(2) }, press: ["measure", "submit"], wait: 1 } },
    { id: "shim", robot: true, text: ["装回：不加垫片时端盖间隙 0.62 mm，轴承要留 0.05–0.10 mm 轴向间隙，选垫片总厚度，提交。", "Reassembly: with no shims the cap gap is 0.62 mm and the bearing needs 0.05–0.10 mm end play. Choose the total shim thickness and submit."],
      demo: { scene: "robot", set: { shim: 0.55 }, press: ["submit"], wait: 1 } },
    { id: "shutter", text: ["卷帘门：用测得的传动比算还要加多大的传动比，提交（相差 2% 以内）。", "Shutter: using the measured ratio, compute the extra ratio and submit (within 2%)."],
      demo: { scene: "life", set: { xin: +EXTRA_M36.toFixed(2) }, press: ["submit"], wait: 1 } },
  ],
  think: ["为什么要先拆定位销再起盖？轴承端盖和垫片有什么作用？高速级和低速级的齿轮为什么宽度、模数不同？油面应该到哪里？", "Why remove the dowels before lifting the cover? What do end caps and shims do? Why do the two stages differ in width and module? Where should the oil level be?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p, sc = api.scene;
    if (id === "take" && sc === "robot") {
      const part = PARTS_M36[p.pick - 1], next = ORDER_M36[st_M36.done.length];
      if (!next) { s.msg = api.T("已经全部拆完。", "Everything is off."); return; }
      if (part.id === next) { st_M36.done.push(part.id); s.msg = api.T(`拆下：${part.zh}`, `Removed: ${part.en}`); if (st_M36.done.length === ORDER_M36.length) api.done("order"); }
      else if (st_M36.done.includes(part.id)) s.msg = api.T("这个已经拆了。", "Already removed.");
      else s.msg = api.T(`还不能拆：${WHY_M36[part.id] || "顺序不对。"}`, "Not yet: the order is wrong.");
    }
    if (id === "measure") { if (!st_M36.done.includes("shafts")) { s.msg = api.T("先把轴系取出来。", "Take the shafts out first."); return; } st_M36.measured = true; s.msg = api.T("齿数、模数、中心距见读数。", "Teeth, module and centres are in the readings."); }
    if (id === "submit") {
      if (sc === "life") { if (Math.abs(p.xin / EXTRA_M36 - 1) <= 0.02) { api.done("shutter"); s.msg = api.T(`对了：约 ${EXTRA_M36.toFixed(2)}。`, `Correct: about ${EXTRA_M36.toFixed(2)}.`); } else s.msg = api.T("不对：1400/(i·15)。", "Not quite: 1400/(i·15)."); return; }
      if (st_M36.measured && Math.abs(p.iin / I_M36 - 1) <= 0.005) api.done("ratio");
      if (st_M36.measured && Math.abs(p.bin - B1_M36) <= 0.2) api.done("helix");
      const play = GAP_M36 - p.shim; if (p.shim > 0 && play >= 0.05 - 1e-9 && play <= 0.10 + 1e-9) api.done("shim");
      s.msg = !st_M36.measured ? api.T("先数齿数、量中心距。", "Count and measure first.") : api.T(`传动比 ${Math.abs(p.iin / I_M36 - 1) <= 0.005 ? "对" : "不对"}；螺旋角 ${Math.abs(p.bin - B1_M36) <= 0.2 ? "对" : "不对"}；轴向间隙 ${(play).toFixed(2)} mm`, `ratio ${Math.abs(p.iin / I_M36 - 1) <= 0.005 ? "right" : "wrong"}; helix ${Math.abs(p.bin - B1_M36) <= 0.2 ? "right" : "wrong"}; end play ${play.toFixed(2)} mm`);
    }
  },
  results(api) { const o = {}; st_M36.done.forEach((id, i) => { const q = PARTS_M36.find((x) => x.id === id); o[`s${i + 1}`] = q.zh; }); if (st_M36.measured) { RED_M36.z.forEach((z, i) => { o[`z${i + 1}`] = String(z); }); o.mn1 = "2"; o.mn2 = "3"; o.a1 = "125"; o.a2 = "160"; } return o; },
  readouts(api, s) {
    const rows = [];
    if (api.scene === "robot") {
      rows.push([["已拆", "Removed"], `${st_M36.done.length} / 7`]);
      if (st_M36.measured) rows.push([["高速级", "High-speed stage"], "z1 = 23, z2 = 97, mn = 2 mm, a = 125 mm"], [["低速级", "Low-speed stage"], "z3 = 19, z4 = 83, mn = 3 mm, a = 160 mm"], [["不加垫片时端盖间隙", "Cap gap with no shims"], "0.62 mm"]);
    } else rows.push([["电机转速", "Motor speed"], "1400 r/min"], [["卷轴要的转速", "Roller speed needed"], "15 r/min"], [["减速器传动比", "Reducer ratio"], api.T("用拆装时测得的值", "use the value you measured")]);
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api) {
    const { w, h } = api, css = api.css, d = (id) => st_M36.done.includes(id);
    const x0 = w * 0.05, y0 = h * 0.15, W = w * 0.5, H = h * 0.66;
    PARTS_M36.forEach((q, i) => { const done = d(q.id), y = h * 0.12 + i * h * 0.11; api.label(`${i + 1}`, w * 0.6, y + 4, done ? css("--muted") : css("--accent"), 14);
      api.label(q.zh + (done ? "  ✓" : ""), w * 0.63, y, done ? css("--muted") : css("--ink"), 12); api.label(q.en, w * 0.63, y + 16, css("--muted"), 10); });
    if (!d("cover")) api.rect(x0 - 8, y0 - 8, W + 16, H + 16, "rgba(120,144,156,0.35)", css("--ink"), 8);
    api.rect(x0, y0, W, H, null, css("--ink"), 4);
    const sh = [[0.12, 0.25], [0.52, 0.55], [0.92, 0.85]];
    if (!d("shafts")) sh.forEach(([fx], i) => { const x = x0 + fx * W * 0.9 + W * 0.05; api.line(x, y0 - 30 + (i === 0 ? 0 : 30), x, y0 + H + (i === 2 ? 30 : 0), css("--ink"), 6);
      if (!d("bearcap")) { api.rect(x - 14, y0 - 6, 28, 12, "#ffb74d", css("--ink"), 2); api.rect(x - 14, y0 + H - 6, 28, 12, "#ffb74d", css("--ink"), 2); } });
    if (!d("shafts")) { const X = (fx) => x0 + fx * W * 0.9 + W * 0.05;
      api.rect(X(0.12) - 10, y0 + H * 0.2, 20, H * 0.18, "#90caf9", css("--ink"), 2); api.rect(X(0.52) - 34, y0 + H * 0.18, 68, H * 0.22, "#90caf9", css("--ink"), 2);
      api.rect(X(0.52) - 12, y0 + H * 0.55, 24, H * 0.25, "#a5d6a7", css("--ink"), 2); api.rect(X(0.92) - 40, y0 + H * 0.52, 80, H * 0.3, "#a5d6a7", css("--ink"), 2); }
    if (!d("drain")) { api.rect(x0 + W - 10, y0 + H - 20, 16, 12, "#6d4c41", null, 2); api.rect(x0 + 4, y0 + H * 0.82, W - 8, H * 0.17, "rgba(255,193,7,0.25)", null, 0); }
    api.label(api.T(`已拆 ${st_M36.done.length} / 7`, `removed ${st_M36.done.length} / 7`), x0, y0 + H + 40, css("--muted"), 12);
  },
});
