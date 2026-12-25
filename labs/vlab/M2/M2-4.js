// M2-4 齿轮参数测定（第 207 轮新写）。
// 拿到一个不知道参数的直齿圆柱齿轮：数齿数 z，用公法线千分尺跨 k 个齿量公法线长度 W_k、W_{k+1}，用卡尺量齿顶圆直径 da。
// W_k = m cos α [(k − 0.5)π + z inv α] + 2xm sin α；基圆齿距 pb = W_{k+1} − W_k = πm cos α；从标准模数系列和压力角（20° 或 15°）里找出对得上的一组，再由 W_k 求变位系数 x。
// 读数：公法线读到 0.01 mm，带 ±0.005 mm 以内的误差；齿顶圆读到 0.02 mm。同一读数重复量相同。
// 真值（学生不知道）：机器人关节减速器太阳轮 z = 23、m = 1.25 mm、α = 20°、x = +0.25；车床挂轮 z = 40、m = 2 mm、α = 15°、x = 0。
const MSER_M24 = [0.5, 0.8, 1, 1.25, 1.5, 2, 2.5, 3];
const GEAR_M24 = { robot: { z: 23, m: 1.25, a: 20, x: 0.25 }, life: { z: 40, m: 2, a: 15, x: 0 } };
const inv_M24 = (a) => Math.tan(a) - a;
function h_M24(a) { const x = Math.sin(a * 12.9898 + 78.233) * 43758.5453; return x - Math.floor(x); }
const W_M24 = (g, k) => { const a = g.a * Math.PI / 180; return g.m * Math.cos(a) * ((k - 0.5) * Math.PI + g.z * inv_M24(a)) + 2 * g.x * g.m * Math.sin(a); };
const Wread_M24 = (sc, k) => Math.round((W_M24(GEAR_M24[sc], k) + (h_M24(k + (sc === "life" ? 20 : 0)) - 0.5) * 0.01) * 100) / 100;
const daRead_M24 = (sc) => { const g = GEAR_M24[sc]; return Math.round((g.m * (g.z + 2 + 2 * g.x) + (h_M24(99 + (sc === "life" ? 1 : 0)) - 0.5) * 0.02) * 50) / 50; };
const rec_M24 = { robot: { W: {}, da: null }, life: { W: {}, da: null } };
function outline_M24(m, z, x, a) {            // 渐开线齿形（不计齿顶、齿根圆角），返回极坐标点列 [r, θ]
  const al = a * Math.PI / 180, r = m * z / 2, rb = r * Math.cos(al), ra = r + m * (1 + x), rf = r - m * (1.25 - x);
  const s = m * (Math.PI / 2 + 2 * x * Math.tan(al)), psiP = s / (2 * r) + inv_M24(al);
  const half = (ry) => psiP - inv_M24(Math.acos(Math.min(1, rb / ry)));
  const flank = []; const r0 = Math.max(rb, rf);
  for (let i = 0; i <= 12; i++) { const ry = r0 + (ra - r0) * i / 12; flank.push([ry, half(ry)]); }
  const pts = [], pitch = 2 * Math.PI / z;
  for (let k = 0; k < z; k++) {
    const c = k * pitch;
    if (rf < rb) pts.push([rf, c - half(rb)]);
    flank.forEach(([ry, hh]) => pts.push([ry, c - Math.max(0, hh)]));
    flank.slice().reverse().forEach(([ry, hh]) => pts.push([ry, c + Math.max(0, hh)]));
    if (rf < rb) pts.push([rf, c + half(rb)]);
    pts.push([rf, c + pitch / 2]);
  }
  return { pts, ra, rf, rb };
}

WQ.lab({
  title: ["M2-4 齿轮参数测定", "M2-4 Measuring the parameters of a gear"],
  goal: ["对一个不知道参数的齿轮，用公法线长度和齿顶圆直径反算模数、压力角和变位系数。", "For a gear of unknown parameters, work back from span measurements and the tip diameter to the module, pressure angle and profile shift."],
  scenes: [
    { id: "robot", robot: true, name: ["关节减速器太阳轮", "Joint gearbox sun gear"],
      problem: { title: ["机器人问题：坏了的减速器齿轮要配一个", "Robot problem: a replacement for a broken gearbox gear"],
                 text: ["一台旧机器人关节的行星减速器坏了，太阳轮要重新加工，可图纸找不到了。数齿数，量公法线和齿顶圆，把模数、压力角、变位系数测出来。",
                        "An old robot joint's planetary gearbox has failed; the sun gear must be remade, but the drawing is lost. Count the teeth, measure the span and the tip, and find the module, pressure angle and shift."] } },
    { id: "life", name: ["老式车床挂轮", "Old lathe change gear"],
      problem: { title: ["生活中的例子：老机床的挂轮", "Everyday example: the change gears of an old lathe"],
                 text: ["老式车床的挂轮有的是 15° 压力角，和现在 20° 的齿轮不能互换。量一量手上这个挂轮是哪一种。", "Some old lathe change gears have a 15° pressure angle and cannot mesh with today's 20° gears. Find out which kind this one is."] } },
  ],
  params: [
    { id: "k", name: ["跨测齿数 k", "Teeth spanned k"], min: 2, max: 8, step: 1, value: 3, unit: "", digits: 0 },
    { id: "mi", name: ["你判断的模数（标准系列序号：0.5、0.8、1、1.25、1.5、2、2.5、3）", "Your module (series index: 0.5, 0.8, 1, 1.25, 1.5, 2, 2.5, 3)"], min: 0, max: 7, step: 1, value: 2, unit: "", digits: 0 },
    { id: "al", name: ["你判断的压力角", "Your pressure angle"], min: 15, max: 20, step: 5, value: 20, unit: "°", digits: 0 },
    { id: "xin", name: ["你算出的变位系数 x", "Your shift x"], min: -0.8, max: 0.8, step: 0.01, value: 0, unit: "", digits: 2 },
  ],
  buttons: [{ id: "measure", name: ["量公法线 W_k", "Measure W_k"], primary: true }, { id: "sweep", name: ["量 W_k 和 W_k+1", "Measure W_k and W_k+1"] },
            { id: "tip", name: ["量齿顶圆 da", "Measure da"] }, { id: "submit", name: ["提交", "Submit"] }],
  tasks: [
    { id: "ma", robot: true, text: ["太阳轮：按 k ≈ zα/180° + 0.5 选跨齿数，量 W_k、W_k+1，由 pb = W_k+1 − W_k = πm cos α 判断模数和压力角，调好提交。", "Sun gear: choose k ≈ zα/180° + 0.5, measure W_k and W_k+1, decide the module and pressure angle from pb = W_k+1 − W_k = πm cos α, set them and submit."],
      demo: { scene: "robot", set: { k: 3, mi: 3, al: 20 }, press: ["sweep", "submit"], wait: 1 } },
    { id: "x", robot: true, text: ["太阳轮：由 W_k 求变位系数 x 并提交（相差 0.03 以内）；用齿顶圆 da 核对。", "Sun gear: compute x from W_k and submit (within 0.03); check it against da."],
      demo: { scene: "robot", set: { k: 3, mi: 3, al: 20, xin: 0.25 }, press: ["sweep", "submit"], wait: 1 } },
    { id: "life", text: ["车床挂轮：测出模数、压力角和变位系数并提交。", "Change gear: find the module, pressure angle and shift and submit."],
      demo: { scene: "life", set: { k: 4, mi: 5, al: 15, xin: 0 }, press: ["sweep", "submit"], wait: 1 } },
  ],
  think: ["为什么用公法线而不直接量齿厚？跨齿数 k 取得太多或太少会怎样？只量齿顶圆为什么判断不了变位？", "Why measure the span instead of the tooth thickness directly? What goes wrong if k is too large or too small? Why can't the tip diameter alone reveal the shift?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const r = rec_M24[api.scene], k = api.p.k;
    if (id === "measure") r.W[k] = Wread_M24(api.scene, k);
    if (id === "sweep") { r.W[k] = Wread_M24(api.scene, k); r.W[k + 1] = Wread_M24(api.scene, k + 1); }
    if (id === "tip") r.da = daRead_M24(api.scene);
    if (id === "submit") {
      const ks = Object.keys(r.W).map(Number);
      if (!ks.some((q) => r.W[q + 1] != null)) { s.msg = api.T("先量相邻两个跨齿数的公法线。", "Measure the span for two adjacent k first."); return; }
      const g = GEAR_M24[api.scene], mOk = MSER_M24[api.p.mi] === g.m && api.p.al === g.a, xOk = Math.abs(api.p.xin - g.x) <= 0.03;
      if (!mOk) { s.msg = api.T("模数或压力角不对：m cos α = pb/π，逐个试标准模数和 20°、15°。", "Module or pressure angle wrong: m cos α = pb/π; try the standard modules with 20° and 15°."); return; }
      if (api.scene === "robot") {
        api.done("ma");
        if (xOk) { api.done("x"); s.msg = api.T("模数、压力角、变位系数都对。", "Module, pressure angle and shift are all correct."); }
        else s.msg = api.T("模数、压力角对了；x 还不对：x = [W_k − m cos α((k − 0.5)π + z inv α)] / (2m sin α)。", "Module and angle correct; x not yet: x = [W_k − m cos α((k − 0.5)π + z inv α)] / (2m sin α).");
      } else if (xOk) { api.done("life"); s.msg = api.T("对了。", "Correct."); }
      else s.msg = api.T("模数、压力角对了；x 还不对。", "Module and angle correct; x not yet.");
    }
  },
  results(api) {
    const r = rec_M24[api.scene], out = { z: GEAR_M24[api.scene].z, da: r.da == null ? "" : r.da.toFixed(2) };
    Object.entries(r.W).forEach(([k, v]) => { out[`W${k}`] = v.toFixed(2); });
    return out;
  },
  readouts(api, s) {
    const r = rec_M24[api.scene], rows = [[["齿数 z（数出来的）", "Teeth z (counted)"], String(GEAR_M24[api.scene].z)]];
    const ks = Object.keys(r.W).map(Number).sort((a, b) => a - b);
    rows.push([["公法线 W_k", "Span W_k"], ks.length ? ks.map((k) => `W${k} = ${r.W[k].toFixed(2)}`).join("；") + " mm" : "—"]);
    rows.push([["齿顶圆 da", "Tip diameter da"], r.da == null ? "—" : r.da.toFixed(2) + " mm"]);
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api, s) {
    const { w, h } = api, css = api.css, g = GEAR_M24[api.scene], k = api.p.k;
    const O = outline_M24(g.m, g.z, g.x, g.a), sc = Math.min(w * 0.8, h * 0.82) / (2 * O.ra) * 0.95;
    const cx = w * 0.45, cy = h * 0.5, pitch = 2 * Math.PI / g.z;
    const rot = Math.PI / 2 - ((k - 1) / 2) * pitch;      // 让跨测的 k 个齿关于竖直轴对称
    const ctx = api.ctx; ctx.beginPath();
    O.pts.forEach(([rr, th], i) => { const X = cx + rr * sc * Math.cos(th + rot), Y = cy - rr * sc * Math.sin(th + rot); if (i) ctx.lineTo(X, Y); else ctx.moveTo(X, Y); });
    ctx.closePath(); ctx.fillStyle = "#cfd8dc"; ctx.fill(); ctx.strokeStyle = css("--ink"); ctx.lineWidth = 1; ctx.stroke();
    api.circle(cx, cy, O.rf * sc * 0.25, css("--panel"), css("--ink"));
    ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.arc(cx, cy, O.rb * sc, 0, 2 * Math.PI); ctx.strokeStyle = "#2e7d32"; ctx.stroke(); ctx.setLineDash([]);
    // 公法线千分尺：两个平行量爪，公法线与基圆相切
    const W = W_M24(g, k), yN = cy - O.rb * sc;
    [-1, 1].forEach((sg) => { const X = cx + sg * W / 2 * sc; api.rect(X - (sg > 0 ? 0 : 8), yN - 40, 8, 80, "rgba(198,40,40,0.25)", css("--red"), 1); });
    api.line(cx - W / 2 * sc, yN, cx + W / 2 * sc, yN, css("--red"), 1);
    api.label(api.T(`跨 ${k} 个齿`, `span ${k} teeth`), cx, yN - 48, css("--red"), 12, "center");
    api.label(api.T("绿色虚线：基圆（公法线与它相切）", "green dashed: base circle (the span is tangent to it)"), 12, h - 12, css("--muted"), 11);
  },
});
