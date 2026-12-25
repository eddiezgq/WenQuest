// M6-5 第一部分 工艺系统刚度的静态测定（第 207 轮新写；第二部分“受力变形与误差复映”取自《机械制造技术》54.4）。
// 静态加载法：在两顶尖间装刚性试棒，加载器在刀架与试棒之间加径向力 F，三个百分表测头架、尾座、刀架的位移。
//   加载点在试棒 u = x/L 处时：头架 y_h = F(1 − u)/k_h，尾座 y_t = F·u/k_t，刀架 y_c = F/k_c。
//   实际机床加载、卸载曲线不重合（接触变形、摩擦造成迟滞），卸载时同一力下位移偏大；用加载段拟合刚度。
// 示例值：k_h = 60 000、k_t = 40 000、k_c = 30 000 N/mm；机器人铣削时末端刚度 k_r = 1 500 N/mm；迟滞约为弹性位移的 8%。
// 刚性工件车外圆时，工艺系统位移 y(u) = Fp[(1 − u)²/k_h + u²/k_t + 1/k_c]，在 u = k_t/(k_h + k_t) 处最小（直径最小）。
const K_M65 = { h: 60000, t: 40000, c: 30000, r: 1500 }, L_M65 = 500;
const st_M65 = { last: null, pts: [] };
const unl_M65 = (sc, u, F) => !!st_M65.last && st_M65.last.sc === sc && st_M65.last.u === u && F < st_M65.last.F;
function dial_M65(sc, F, u, unloading) { const hy = (y) => y * (1 + (unloading ? 0.08 : 0) * (1 - F / 2000)) ;
  if (sc === "robot") return { r: hy(F / K_M65.r) };
  return { h: hy(F * (1 - u) / K_M65.h), t: hy(F * u / K_M65.t), c: hy(F / K_M65.c) }; }
const yturn_M65 = (u, Fp) => Fp * ((1 - u) ** 2 / K_M65.h + u ** 2 / K_M65.t + 1 / K_M65.c);
const UMIN_M65 = K_M65.t / (K_M65.h + K_M65.t);
const FR_M65 = 0.05 * K_M65.r;                                      // 机器人：路径误差 0.05 mm
const FL_M65 = 0.005 * 3 * 70000 * (Math.PI * 20 ** 4 / 64) / 60 ** 3;   // 小车床悬臂：铝棒 Φ20、伸出 60 mm、挠度 0.005 mm
function fit0_M65(pts) { const sxy = pts.reduce((s, q) => s + q[0] * q[1], 0), sxx = pts.reduce((s, q) => s + q[0] * q[0], 0); return sxx > 0 ? sxy / sxx : null; }   // 过原点 y = F/k，返回 1/k

WQ.lab({
  title: ["M6-5 第一部分 工艺系统刚度的静态测定", "M6-5 Part 1 Measuring machine stiffness by static loading"],
  goal: ["用静态加载法测车床头架、尾座的刚度，看加载与卸载的迟滞；由刚度预测车出的工件形状；测机器人末端刚度，定机器人铣削的最大切削力。",
         "Measure the stiffness of a lathe's headstock and tailstock by static loading and see the loading–unloading hysteresis; predict the turned shape from the stiffnesses; measure a robot's tip stiffness and set its largest milling force."],
  scenes: [
    { id: "bench", name: ["车床静刚度测定", "Lathe static stiffness"], hide: ["Fin"], params: { F: { max: 2000 } },
      problem: { title: ["实验台：三个百分表、一个加载器", "Test rig: three dial gauges and a loader"],
                 text: ["两顶尖间装刚性试棒（长 500 mm），加载器在刀架和试棒之间加力。加载点可以在头架端、中间、尾座端。逐级加载再卸载，读三个百分表。", "A rigid test bar 500 mm long sits between centres; a loader pushes between the tool post and the bar at the headstock end, the middle or the tailstock end. Load in steps, unload, and read the three gauges."] } },
    { id: "robot", robot: true, name: ["机器人铣削的刚度", "Stiffness for robot milling"], hide: ["u", "khin", "ktin", "xin"], params: { F: { max: 300, value: 0 } },
      problem: { title: ["机器人问题：机器人铣削为什么只能轻切", "Robot problem: why robot milling must cut lightly"],
                 text: ["用六轴机器人拿电主轴铣铝件去毛刺。机器人末端刚度比机床低几十倍。先加载测末端刚度，再算路径误差不超过 0.05 mm 时的最大切削力。", "A six-axis robot carries a spindle to deburr aluminium. Its tip stiffness is tens of times below a machine tool's. Load it to measure the stiffness, then find the largest cutting force for a path error within 0.05 mm."] } },
    { id: "life", name: ["小车床不顶尾座", "Mini lathe without the tailstock"], hide: ["u", "F", "khin", "ktin", "xin"],
      problem: { title: ["生活中的例子：伸出太长就车不圆", "Everyday example: too much overhang and it won't turn true"],
                 text: ["家用小车床卡盘夹住 Φ20 铝棒，伸出 60 mm 不顶尾座。棒料就是一根悬臂梁。要让直径误差不超过 0.01 mm，背向力最大多少？（E = 70 GPa）", "A hobby lathe's chuck holds a Φ20 aluminium bar with 60 mm overhang and no tailstock, so the bar is a cantilever. For a diameter error within 0.01 mm, what is the largest passive force? (E = 70 GPa)"] } },
  ],
  params: [
    { id: "u", name: ["加载点位置 u = x/L", "Load position u = x/L"], min: 0, max: 1, step: 0.05, value: 0, unit: "", digits: 2 },
    { id: "F", name: ["加载力 F", "Load F"], min: 0, max: 2000, step: 50, value: 0, unit: "N", digits: 0 },
    { id: "khin", name: ["你算出的头架刚度 k_h", "Your headstock stiffness"], min: 0, max: 100000, step: 500, value: 0, unit: "N/mm", digits: 0 },
    { id: "ktin", name: ["你算出的尾座刚度 k_t", "Your tailstock stiffness"], min: 0, max: 100000, step: 500, value: 0, unit: "N/mm", digits: 0 },
    { id: "xin", name: ["直径最小处 x", "Position of smallest diameter x"], min: 0, max: 500, step: 5, value: 0, unit: "mm", digits: 0 },
    { id: "Fin", name: ["你算出的最大力", "Your largest force"], min: 0, max: 200, step: 0.5, value: 0, unit: "N", digits: 1 },
  ],
  buttons: [{ id: "rec", name: ["记录百分表", "Record gauges"], primary: true }, { id: "turn", name: ["车一刀看形状", "Turn a pass"] }, { id: "sub", name: ["提交", "Submit"] }],
  tasks: [
    { id: "kh", text: ["实验台：加载点放在头架端（u = 0），F 从 0 加到 2000 N 再卸回 0，每级记录；用加载段拟合头架刚度，提交（相差 5% 以内）。卸载曲线为什么在上面？", "Rig: load at the headstock end (u = 0) from 0 to 2000 N and back, recording each step; fit the headstock stiffness on the loading branch and submit (within 5%). Why is the unloading curve higher?"],
      demo: { scene: "bench", set: {}, press: [], steps: [500, 1000, 1500, 2000].map((F) => ({ set: { u: 0, F }, press: ["rec"] })).concat([{ set: { khin: 60000 }, press: ["sub"] }]), wait: 1 } },
    { id: "kt", text: ["实验台：加载点放在尾座端（u = 1），同样求尾座刚度，提交（相差 5% 以内）。", "Rig: load at the tailstock end (u = 1) and likewise find the tailstock stiffness (within 5%)."],
      demo: { scene: "bench", set: {}, press: [], steps: [500, 1000, 1500, 2000].map((F) => ({ set: { u: 1, F }, press: ["rec"] })).concat([{ set: { ktin: 40000 }, press: ["sub"] }]), wait: 1 } },
    { id: "shape", text: ["实验台：用两个刚度预测刚性工件车出的形状，求直径最小处离头架的距离，提交（相差 15 mm 以内）。可以“车一刀”验证。", "Rig: from the two stiffnesses predict the turned shape of a rigid bar and submit where the diameter is smallest, measured from the headstock (within 15 mm). Turn a pass to check."],
      demo: { scene: "bench", set: { xin: UMIN_M65 * L_M65 }, press: ["turn", "sub"], wait: 1 } },
    { id: "robot", robot: true, text: ["机器人：加载测末端刚度，求路径误差 0.05 mm 时的最大切削力，提交（相差 3% 以内）。", "Robot: load to measure the tip stiffness and submit the largest force for a 0.05 mm path error (within 3%)."],
      demo: { scene: "robot", set: {}, press: [], steps: [50, 100, 150, 200].map((F) => ({ set: { F }, press: ["rec"] })).concat([{ set: { Fin: FR_M65 }, press: ["sub"] }]), wait: 1 } },
    { id: "life", text: ["小车床：按悬臂梁 y = FL³/(3EI) 求最大背向力，提交（相差 3% 以内）。", "Mini lathe: from y = FL³/(3EI) find the largest passive force and submit (within 3%)."],
      demo: { scene: "life", set: { Fin: Math.round(FL_M65 * 2) / 2 }, press: ["sub"], wait: 1 } },
  ],
  think: ["为什么机床刚度要用加载段拟合？迟滞面积代表什么？头架比尾座硬时，工件哪头粗？机器人铣削要怎样提高精度？", "Why fit the loading branch? What does the hysteresis area represent? If the headstock is stiffer than the tailstock, which end of the work is fatter? How can robot milling be made more accurate?"],

  reset(api, s) { s.msg = s.msg || ""; s.turned = false; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p, sc = api.scene;
    if (id === "rec") { const unl = unl_M65(sc, p.u, p.F); st_M65.last = { sc, u: p.u, F: p.F }; const d = dial_M65(sc, p.F, p.u, unl); st_M65.pts.push({ sc, u: p.u, F: p.F, unl, ...d }); s.msg = api.T(unl ? "已记录（卸载）。" : "已记录（加载）。", unl ? "Recorded (unloading)." : "Recorded (loading)."); }
    if (id === "turn" && sc === "bench") { s.turned = true; s.msg = api.T("车出的直径误差见右图。", "The diameter error is plotted on the right."); }
    if (id === "sub") {
      if (sc === "bench") {
        const H = st_M65.pts.filter((q) => q.sc === "bench" && q.u === 0 && !q.unl && q.F > 0), T = st_M65.pts.filter((q) => q.sc === "bench" && q.u === 1 && !q.unl && q.F > 0);
        const hOK = new Set(H.map((q) => q.F)).size >= 4 && Math.abs(p.khin / K_M65.h - 1) <= 0.05, tOK = new Set(T.map((q) => q.F)).size >= 4 && Math.abs(p.ktin / K_M65.t - 1) <= 0.05, xOK = p.xin > 0 && Math.abs(p.xin - UMIN_M65 * L_M65) <= 15;
        if (hOK) api.done("kh"); if (tOK) api.done("kt"); if (xOK) api.done("shape");
        s.msg = api.T(`头架 ${hOK ? "对" : "未完成"}；尾座 ${tOK ? "对" : "未完成"}；形状 ${xOK ? "对" : "未完成"}（每个刚度要 4 个以上加载点）`, `head ${hOK ? "right" : "not yet"}; tail ${tOK ? "right" : "not yet"}; shape ${xOK ? "right" : "not yet"} (4+ loading points each)`);
      }
      if (sc === "robot") { const R = st_M65.pts.filter((q) => q.sc === "robot" && !q.unl && q.F > 0);
        if (new Set(R.map((q) => q.F)).size >= 4 && Math.abs(p.Fin / FR_M65 - 1) <= 0.03) { api.done("robot"); s.msg = api.T(`对了：约 ${FR_M65.toFixed(0)} N。`, `Correct: about ${FR_M65.toFixed(0)} N.`); } else s.msg = api.T("先记 4 个以上加载点，再按 F = k·0.05 算。", "Record 4+ loading points, then F = k·0.05."); }
      if (sc === "life") { if (Math.abs(p.Fin / FL_M65 - 1) <= 0.03) { api.done("life"); s.msg = api.T(`对了：约 ${FL_M65.toFixed(1)} N。`, `Correct: about ${FL_M65.toFixed(1)} N.`); } else s.msg = api.T("不对：直径误差是挠度的 2 倍。", "Not quite: diameter error is twice the deflection."); }
    }
  },
  results(api) { const o = {}; st_M65.pts.filter((q) => q.sc === api.scene).slice(-16).forEach((q, i) => { o[`u${i + 1}`] = q.u.toFixed(2); o[`F${i + 1}`] = String(q.F); o[`d${i + 1}`] = q.unl ? "卸" : "加";
    if (api.scene === "robot") o[`h${i + 1}`] = (q.r * 1000).toFixed(1); else { o[`h${i + 1}`] = (q.h * 1000).toFixed(1); o[`t${i + 1}`] = (q.t * 1000).toFixed(1); o[`c${i + 1}`] = (q.c * 1000).toFixed(1); } }); return o; },
  readouts(api, s) {
    const p = api.p, sc = api.scene, f = api.fmt, rows = [];
    if (sc === "bench") { const d = dial_M65(sc, p.F, p.u, unl_M65(sc, p.u, p.F)); rows.push([["头架 / 尾座 / 刀架百分表", "Head / tail / tool-post gauges"], `${f(d.h * 1000, 1)} / ${f(d.t * 1000, 1)} / ${f(d.c * 1000, 1)} μm`]); }
    if (sc === "robot") rows.push([["末端位移", "Tip displacement"], `${f(dial_M65(sc, p.F, p.u, unl_M65(sc, p.u, p.F)).r * 1000, 1)} μm`]);
    if (sc === "life") rows.push([["棒料", "Bar"], api.T("Φ20 铝，伸出 60 mm，E = 70 GPa", "Φ20 aluminium, 60 mm overhang, E = 70 GPa")], [["允许直径误差", "Allowed diameter error"], "0.01 mm"]);
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api, s) {
    const { w, h } = api, css = api.css, p = api.p, sc = api.scene;
    if (sc === "bench") {
      const x0 = w * 0.06, y0 = h * 0.3, W = w * 0.4;
      api.rect(x0 - 30, y0 - 40, 30, 80, "#90a4ae", css("--ink"), 4); api.rect(x0 + W, y0 - 30, 30, 60, "#90a4ae", css("--ink"), 4); api.rect(x0, y0 - 12, W, 24, "#cfd8dc", css("--ink"), 2);
      api.label(api.T("头架", "head"), x0 - 30, y0 - 50, css("--muted"), 11); api.label(api.T("尾座", "tail"), x0 + W, y0 - 40, css("--muted"), 11);
      const xl = x0 + p.u * W; api.rect(xl - 14, y0 + 20, 28, 40, "#ffb74d", css("--ink"), 2); if (p.F > 0) api.arrow(xl, y0 + 20, xl, y0 + 12, css("--red"), 3); api.label(`F ${p.F} N`, xl + 18, y0 + 50, css("--red"), 11);
      const pts = st_M65.pts.filter((q) => q.sc === "bench");
      const o = api.plot(w * 0.06, h * 0.52, w * 0.4, h * 0.38, [{ pts: [] }], { xmin: 0, xmax: 2000, ymin: 0, ymax: 80, xlabel: "F / N", ylabel: "y / μm" });
      pts.forEach((q) => { if (q.u === 0) api.circle(o.X(q.F), o.Y(q.h * 1000), 3.5, q.unl ? null : css("--red"), css("--red")); if (q.u === 1) api.circle(o.X(q.F), o.Y(q.t * 1000), 3.5, q.unl ? null : css("--accent"), css("--accent")); });
      api.label(api.T("红：头架；蓝：尾座；空心：卸载", "red: head; blue: tail; hollow: unloading"), w * 0.06, h * 0.97, css("--muted"), 11);
      if (s && s.turned) { const prof = Array.from({ length: 51 }, (_, i) => [i * 10, 2 * yturn_M65(i / 50, 500) * 1000]);
        api.plot(w * 0.56, h * 0.1, w * 0.4, h * 0.6, [{ pts: prof }], { xmin: 0, xmax: 500, ymin: 0, ymax: 80, xlabel: api.T("离头架 x / mm", "x from head / mm"), ylabel: api.T("直径误差 / μm", "diameter error / μm") });
        api.label(api.T("背向力 500 N", "passive force 500 N"), w * 0.56, h * 0.8, css("--muted"), 11); }
      return;
    }
    if (sc === "robot") { const pts = st_M65.pts.filter((q) => q.sc === "robot");
      const o = api.plot(w * 0.5, h * 0.1, w * 0.46, h * 0.7, [{ pts: [] }], { xmin: 0, xmax: 300, ymin: 0, ymax: 0.25, xlabel: "F / N", ylabel: "y / mm" });
      pts.forEach((q) => api.circle(o.X(q.F), o.Y(q.r), 3.5, q.unl ? null : css("--red"), css("--red")));
      const bx = w * 0.18, by = h * 0.8; api.rect(bx - 40, by, 80, 20, "#90a4ae", css("--ink"), 2); api.line(bx, by, bx + 20, by - 160, css("--ink"), 12); api.line(bx + 20, by - 160, bx + 150, by - 120, css("--ink"), 10);
      api.rect(bx + 140, by - 130, 24, 50, "#ffb74d", css("--ink"), 3); if (p.F > 0) api.arrow(bx + 200, by - 100, bx + 168, by - 100, css("--red"), 3); return; }
    const cx = w * 0.2, cy = h * 0.45; api.rect(cx - 80, cy - 60, 80, 120, "#90a4ae", css("--ink"), 4); api.rect(cx, cy - 20, 200, 40, "#cfd8dc", css("--ink"), 2);
    api.arrow(cx + 200, cy + 70, cx + 200, cy + 22, css("--red"), 3); api.label("Fp", cx + 206, cy + 60, css("--red"), 12); api.label(api.T("伸出 60 mm", "60 mm overhang"), cx + 60, cy - 30, css("--muted"), 11);
  },
});
