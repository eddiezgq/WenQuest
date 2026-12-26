// M7-7 车铣复合（综合性，第 207 轮新写）。对标车铣复合机床：主轴变成 C 轴，刀塔上装动力刀，一次装夹完成车、铣、钻。
// 极坐标插补（端面铣六方、铣扁）：端面上的点 (x, y) 对应 X（直径）= 2√(x² + y²)、C = atan2(y, x)。刀心经过中心附近时 C 轴转速 = F/(2πr)。
// 圆柱插补（圆柱面上铣槽）：把圆柱面展开，圆周方向的长度 s 对应 C = s/R（弧度）。D 形扁位宽度 = 2√(R² − h²)，h 为扁面到轴线的距离。
const HEX_M77 = { af: 17 }, CORNER_M77 = [HEX_M77.af / 2, HEX_M77.af / 2 * Math.tan(Math.PI / 6)];
const XC_M77 = { X: 2 * Math.hypot(...CORNER_M77), C: Math.atan2(CORNER_M77[1], CORNER_M77[0]) * 180 / Math.PI };
const CRPM_M77 = 300 / (2 * Math.PI * 1);
const DF_M77 = { R: 10, h: 8.5 }, W_M77 = 2 * Math.sqrt(DF_M77.R ** 2 - DF_M77.h ** 2);
const CAM_M77 = { R: 4, s: 6 }, CDEG_M77 = CAM_M77.s / CAM_M77.R * 180 / Math.PI;

WQ.lab({
  title: ["M7-7 车铣复合（综合）", "M7-7 Mill-turn machining (integrated)"],
  goal: ["在车铣复合机床上用 C 轴和动力刀：极坐标插补铣端面六方，算刀心过中心附近时 C 轴的转速；圆柱插补铣凸轮槽；算 D 形扁位的尺寸。",
         "Use the C axis and live tools on a mill-turn machine: polar interpolation for an end-face hexagon and the C speed near the centre; cylindrical interpolation for a cam groove; the size of a D-flat."],
  scenes: [
    { id: "bench", name: ["端面六方（极坐标插补）", "End-face hexagon (polar interpolation)"], hide: ["cdeg", "w"],
      problem: { title: ["实验台：Φ20 棒料端头铣六方，对边 17", "Test rig: a hexagon 17 across flats on a Φ20 bar end"],
                 text: ["六角螺栓的头部在车铣复合上一次做成：车完外圆，主轴锁成 C 轴，用端面动力刀铣六方。程序按直角坐标写，机床实际走的是 X（直径）和 C。把刀尖移到六方的一个角上。", "A hex bolt head is finished in one setup: turn the diameter, lock the spindle as a C axis and mill the flats with a live end mill. The program is Cartesian; the machine moves X (diameter) and C. Put the tool tip on one corner of the hexagon."] } },
    { id: "robot", robot: true, name: ["关节输出轴 D 形扁位", "D-flat on a joint output shaft"], hide: ["X", "C", "cdeg", "crpm"],
      problem: { title: ["机器人问题：输出轴上铣一个 D 形扁", "Robot problem: mill a D-flat on the output shaft"],
                 text: ["关节输出轴 Φ20，要铣一个 D 形扁传递转矩，扁面到轴线 8.5 mm。车完不卸工件，C 轴定位后用动力刀铣。扁面有多宽？（选配的扁孔要按它定尺寸）", "The Φ20 joint output shaft gets a D-flat for torque, its face 8.5 mm from the axis, milled with a live tool after C-axis indexing without unclamping. How wide is the flat? (The mating D-hole is sized from it.)"] } },
    { id: "life", name: ["圆珠笔的凸轮槽", "A ballpoint pen's cam groove"], hide: ["X", "C", "w", "crpm"],
      problem: { title: ["生活中的例子：按动圆珠笔里的凸轮槽", "Everyday example: the cam groove in a click pen"],
                 text: ["按动笔的旋转套（Φ8）外圆上有一段斜槽，展开后沿圆周方向长 6 mm。用圆柱插补铣这段槽，C 轴要转多少度？", "The rotating sleeve (Φ8) of a click pen has a slanted groove whose unrolled length round the circumference is 6 mm. Milling it by cylindrical interpolation, how far must C turn?"] } },
  ],
  params: [
    { id: "X", name: ["X（直径）", "X (diameter)"], min: 0, max: 30, step: 0.01, value: 10, unit: "mm", digits: 2 },
    { id: "C", name: ["C 轴", "C axis"], min: -180, max: 180, step: 0.1, value: 0, unit: "°", digits: 1 },
    { id: "crpm", name: ["你算出的 C 轴转速", "Your C speed"], min: 0, max: 200, step: 0.1, value: 0, unit: "r/min", digits: 1 },
    { id: "w", name: ["你算出的扁位宽度", "Your flat width"], min: 0, max: 20, step: 0.01, value: 0, unit: "mm", digits: 2 },
    { id: "cdeg", name: ["你算出的 C 转角", "Your C rotation"], min: 0, max: 360, step: 0.1, value: 0, unit: "°", digits: 1 },
  ],
  buttons: [{ id: "sub", name: ["提交", "Submit"], primary: true }],
  tasks: [
    { id: "polar", text: ["六方：算出右上角那个角 (8.5, 4.91) 的 X（直径）和 C，调好提交（X 差 0.02、C 差 0.2° 以内）。", "Hexagon: compute X (diameter) and C for the upper-right corner (8.5, 4.91), set them and submit (X within 0.02, C within 0.2°)."],
      demo: { scene: "bench", set: { X: +XC_M77.X.toFixed(2), C: +XC_M77.C.toFixed(1) }, press: ["sub"], wait: 1 } },
    { id: "centre", text: ["六方：刀心离中心只有 1 mm 时，进给 F300 mm/min 要求 C 轴转多快？提交（差 2% 以内）。", "Hexagon: with the tool centre only 1 mm from the centre at F300 mm/min, how fast must C turn? Submit (within 2%)."],
      demo: { scene: "bench", set: { crpm: +CRPM_M77.toFixed(1) }, press: ["sub"], wait: 1 } },
    { id: "dflat", robot: true, text: ["D 形扁：算扁面宽度，提交（差 0.02 mm 以内）。", "D-flat: compute the width of the flat and submit (within 0.02 mm)."],
      demo: { scene: "robot", set: { w: +W_M77.toFixed(2) }, press: ["sub"], wait: 1 } },
    { id: "cyl", text: ["凸轮槽：按圆柱插补算 C 转角，提交（差 0.5° 以内）。", "Cam groove: compute the C rotation for cylindrical interpolation and submit (within 0.5°)."],
      demo: { scene: "life", set: { cdeg: +CDEG_M77.toFixed(1) }, press: ["sub"], wait: 1 } },
  ],
  think: ["车铣复合一次装夹比车床加铣床两次装夹好在哪里（位置精度、时间）？极坐标插补为什么在中心附近要降速？圆柱插补的程序为什么写成展开图上的直线？", "What does one mill-turn setup gain over a lathe plus a mill (position accuracy, time)? Why must polar interpolation slow near the centre? Why is a cylindrical-interpolation program written as lines on the unrolled surface?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p, sc = api.scene; if (id !== "sub") return;
    if (sc === "bench") {
      const a = Math.abs(p.X - XC_M77.X) <= 0.02 && Math.abs(p.C - XC_M77.C) <= 0.2, b = p.crpm > 0 && Math.abs(p.crpm / CRPM_M77 - 1) <= 0.02;
      if (a) api.done("polar"); if (b) api.done("centre");
      s.msg = api.T(`角点 ${a ? "对" : "不对"}${p.crpm > 0 ? `；C 轴转速 ${b ? "对" : "不对"}` : ""}`, `corner ${a ? "right" : "wrong"}${p.crpm > 0 ? `; C speed ${b ? "right" : "wrong"}` : ""}`);
    }
    if (sc === "robot") { if (Math.abs(p.w - W_M77) <= 0.02) { api.done("dflat"); s.msg = api.T(`对了：宽 ${W_M77.toFixed(2)} mm。`, `Correct: ${W_M77.toFixed(2)} mm wide.`); } else s.msg = api.T("不对：宽度 = 2√(R² − h²)。", "Not quite: width = 2√(R² − h²)."); }
    if (sc === "life") { if (Math.abs(p.cdeg - CDEG_M77) <= 0.5) { api.done("cyl"); s.msg = api.T(`对了：约 ${CDEG_M77.toFixed(1)}°。`, `Correct: about ${CDEG_M77.toFixed(1)}°.`); } else s.msg = api.T("不对：C = s/R（弧度）。", "Not quite: C = s/R (radians)."); }
  },
  results(api) { const p = api.p; return { X: p.X.toFixed(2), C: p.C.toFixed(1) }; },
  readouts(api, s) {
    const p = api.p, sc = api.scene, f = api.fmt, rows = [];
    if (sc === "bench") { const r = p.X / 2, x = r * Math.cos(p.C * Math.PI / 180), y = r * Math.sin(p.C * Math.PI / 180); rows.push([["刀尖在端面上的位置", "Tool tip on the face"], `(${f(x, 3)}, ${f(y, 3)}) mm`], [["离目标角点", "Distance to the corner"], `${f(Math.hypot(x - CORNER_M77[0], y - CORNER_M77[1]), 3)} mm`]); }
    if (sc === "robot") rows.push([["轴径 / 扁面到轴线", "Diameter / flat-to-axis"], "Φ20 / 8.5 mm"]);
    if (sc === "life") rows.push([["旋转套直径 / 槽展开长", "Sleeve diameter / unrolled length"], "Φ8 / 6 mm"]);
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api) {
    const { w, h } = api, css = api.css, p = api.p, sc = api.scene, c = api.ctx;
    if (sc === "bench") { const k = Math.min(w, h) * 0.4 / 12, cx = w * 0.42, cy = h * 0.5, X = (x) => cx + x * k, Y = (y) => cy - y * k;
      api.circle(cx, cy, 10 * k, "#eceff1", css("--ink")); for (let r = 2; r <= 12; r += 2) api.circle(cx, cy, r * k, null, "rgba(0,0,0,0.06)");
      c.beginPath(); for (let i = 0; i <= 6; i++) { const t = (i * 60 + 30) * Math.PI / 180, R = HEX_M77.af / 2 / Math.cos(Math.PI / 6); c.lineTo(X(R * Math.cos(t - Math.PI / 6 + Math.PI / 6)), Y(R * Math.sin(t))); } c.closePath(); c.fillStyle = "#cfd8dc"; c.fill(); c.strokeStyle = css("--ink"); c.stroke();
      api.circle(X(CORNER_M77[0]), Y(CORNER_M77[1]), 4, null, css("--red"));
      const r = p.X / 2, th = p.C * Math.PI / 180; api.line(cx, cy, X(r * Math.cos(th)), Y(r * Math.sin(th)), css("--accent"), 1.5); api.circle(X(r * Math.cos(th)), Y(r * Math.sin(th)), 5, "#ffb74d", css("--ink"));
      api.label("C = 0°", X(11.5), Y(0) + 4, css("--muted"), 10); api.label(api.T("蓝：X/2 与 C 决定刀尖位置　红圈：目标角点", "blue: X/2 and C set the tip  red ring: target corner"), w * 0.03, h * 0.06, css("--muted"), 11); return; }
    if (sc === "robot") { const k = Math.min(w, h) * 0.35 / 10, cx = w * 0.3, cy = h * 0.5; c.beginPath(); const a = Math.acos(DF_M77.h / DF_M77.R); c.arc(cx, cy, 10 * k, -Math.PI / 2 + a, 3 * Math.PI / 2 - a); c.closePath(); c.fillStyle = "#cfd8dc"; c.fill(); c.strokeStyle = css("--ink"); c.stroke();
      api.line(cx - 12 * k, cy - DF_M77.h * k, cx + 12 * k, cy - DF_M77.h * k, css("--red"), 1); api.label("h = 8.5", cx + 12 * k, cy - DF_M77.h * k - 4, css("--red"), 11); api.label("Φ20", cx + 10 * k + 6, cy + 4, css("--muted"), 11);
      api.rect(w * 0.55, cy - 12, w * 0.38, 24, "#cfd8dc", css("--ink"), 2); api.rect(w * 0.7, cy - 12, w * 0.12, 6, "#90a4ae", null, 0); api.label(api.T("侧视：扁位", "side: the flat"), w * 0.55, cy - 20, css("--muted"), 11); return; }
    const W = 2 * Math.PI * CAM_M77.R, k = Math.min(w * 0.8 / W, h * 0.6 / 12), x0 = w * 0.1, y0 = h * 0.75;
    api.rect(x0, y0 - 12 * k, W * k, 12 * k, "#eceff1", css("--ink"), 0); api.line(x0 + 4 * k, y0 - 3 * k, x0 + (4 + CAM_M77.s) * k, y0 - 9 * k, css("--red"), 5);
    api.label(api.T("展开图：横向是圆周方向（长 πD = 25.1 mm），红线是槽", "unrolled: across is round the circumference (πD = 25.1 mm); red is the groove"), x0, y0 + 18, css("--muted"), 11);
  },
});
