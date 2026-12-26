// R9-2 谐波与 RV 减速器结构（验证性，第 207 轮新写；第二部分取自《机器人学》32.1 背隙对定位精度的影响）。
// 谐波：波发生器（椭圆凸轮）输入、刚轮固定、柔轮输出，柔轮比刚轮少 2 齿：i = −Z_f/(Z_c − Z_f)（负号：输出与输入反向）。Z_f = 200、Z_c = 202 ⇒ −100。
// RV：第一级渐开线齿轮 Z1 → Z2（并联多个曲柄），第二级摆线针轮（针齿 Z_p，摆线轮少一齿），针齿壳固定、行星架输出：i = 1 + (Z2/Z1)·Z_p。Z_p = 40 时 Z2/Z1 = 2 ⇒ 81。
// 机器人：20 kg 工业机器人 J2，要求额定输出 550 N·m、急停瞬时 2500 N·m，在零件库谐波（D-RDC-HD-CSF，减速比 100）和 RV（D-RDC-NABTESCO-RVN，额定 T0、瞬时最大 TS2）里选最小的：RV-60N。
// 生活：电动螺丝刀两级行星（太阳轮 12 齿、内齿圈 48 齿，示例值）：每级 1 + 48/12 = 5，两级 25。
const HAR_R92 = { zf: 200, zc: 202 }, RV_R92 = { zp: 40, target: 81 }, NEED_R92 = { T: 550, Tem: 2500 }, PLAN_R92 = { zs: 12, zr: 48, n: 2 };
const RED_R92 = [["HD CSF 25-100", 67, 284, 0.42], ["HD CSF 32-100", 137, 647, 0.89], ["RV-25N", 245, 1225, 3.8], ["RV-42N", 412, 2058, 6.3], ["RV-60N", 600, 3000, 8.9], ["RV-80N", 784, 3920, 9.3]];   // 名称、额定、瞬时最大 N·m、质量 kg（零件库）
const IHAR_R92 = -HAR_R92.zf / (HAR_R92.zc - HAR_R92.zf), IPLAN_R92 = (1 + PLAN_R92.zr / PLAN_R92.zs) ** PLAN_R92.n;
const BESTRED_R92 = RED_R92.findIndex((r) => r[1] >= NEED_R92.T && r[2] >= NEED_R92.Tem);
const irv_R92 = (z1, z2) => 1 + z2 / z1 * RV_R92.zp;

WQ.lab({
  title: ["R9-2 谐波与 RV 减速器结构", "R9-2 Harmonic and RV reducer structure"],
  goal: ["看懂谐波减速器“柔轮比刚轮少两齿”的传动原理，算减速比和转向；给 RV 减速器的第一级配齿数，凑出 81 的总减速比；为 20 kg 工业机器人的 J2 在谐波和 RV 里选型；再算电动螺丝刀的行星减速比。第二部分看背隙怎样影响定位精度。",
         "Understand how a harmonic drive works with a flexspline two teeth short of the circular spline and work out its ratio and direction; choose first-stage teeth for an RV reducer to make an overall 81:1; select between harmonic and RV reducers for a 20 kg industrial robot's J2; then work out a power screwdriver's planetary ratio. Part 2 shows how backlash affects positioning."],
  scenes: [
    { id: "bench", name: ["谐波与 RV 的减速比", "Harmonic and RV ratios"], hide: ["pick", "ipin"],
      problem: { title: ["实验台：一个椭圆凸轮，怎么就减速 100 倍", "Test rig: how does an elliptical cam give 100:1?"],
                 text: ["谐波：柔轮 200 齿、刚轮 202 齿，刚轮固定。拖“输入转角”看柔轮转多少、往哪边转，算减速比（带符号）。RV：针齿 40 个、针齿壳固定，第一级渐开线齿轮 Z1 → Z2，配齿数使总减速比正好 81。", "Harmonic: flexspline 200 teeth, circular spline 202, circular spline fixed. Drag the input angle, see how far and which way the flexspline turns, and compute the ratio (with sign). RV: 40 pins, pin housing fixed; choose the first-stage spur teeth Z1 → Z2 so the total ratio is exactly 81."] } },
    { id: "robot", robot: true, name: ["工业机器人 J2 选减速器", "Reducer for an industrial robot's J2"], hide: ["ang", "iin", "z1", "z2", "ipin"],
      problem: { title: ["机器人问题：20 kg 的工业机器人，谐波扛得住吗", "Robot problem: can a harmonic drive take a 20 kg industrial robot?"],
                 text: ["J2 要求额定输出 550 N·m、急停瞬时 2500 N·m。候选是零件库里的谐波（CSF 25、32 号，减速比 100）和 RV（RV-25N～RV-80N）真实样本数据。选两项都满足的最小一款。", "J2 needs 550 N·m rated output and 2500 N·m momentary at e-stop. Candidates are real catalogue entries from the parts library: harmonic CSF sizes 25 and 32 (ratio 100) and RV-25N to RV-80N. Choose the smallest that meets both."] } },
    { id: "life", name: ["电动螺丝刀", "Power screwdriver"], hide: ["ang", "iin", "z1", "z2", "pick"],
      problem: { title: ["生活中的例子：电动螺丝刀里的行星齿轮", "Everyday example: the planetary gears in a power screwdriver"],
                 text: ["两级行星减速，每级太阳轮 12 齿输入、内齿圈 48 齿固定、行星架输出（示例值）。总减速比多少？", "Two planetary stages, each with a 12-tooth sun as input, a fixed 48-tooth ring and the carrier as output (sample values). What is the total ratio?"] } },
  ],
  params: [
    { id: "ang", name: ["输入转角（波发生器）", "Input angle (wave generator)"], min: 0, max: 720, step: 5, value: 0, unit: "°", digits: 0 },
    { id: "iin", name: ["你算出的谐波减速比（带符号）", "Your harmonic ratio (signed)"], min: -200, max: 200, step: 1, value: 0, unit: "", digits: 0 },
    { id: "z1", name: ["RV 第一级小齿轮 Z1", "RV first-stage pinion Z1"], min: 10, max: 40, step: 1, value: 20, unit: "", digits: 0 },
    { id: "z2", name: ["RV 第一级大齿轮 Z2", "RV first-stage gear Z2"], min: 10, max: 80, step: 1, value: 30, unit: "", digits: 0 },
    { id: "pick", name: ["选减速器：0 HD25 / 1 HD32 / 2 RV-25N / 3 RV-42N / 4 RV-60N / 5 RV-80N", "Reducer: 0 HD25 / 1 HD32 / 2 RV-25N / 3 RV-42N / 4 RV-60N / 5 RV-80N"], min: 0, max: 5, step: 1, value: 0, unit: "", digits: 0 },
    { id: "ipin", name: ["你算出的螺丝刀减速比", "Your screwdriver ratio"], min: 0, max: 100, step: 0.5, value: 0, unit: "", digits: 1 },
  ],
  buttons: [{ id: "hsub", name: ["提交谐波减速比", "Submit harmonic ratio"], primary: true }, { id: "rsub", name: ["这组 RV 齿数", "These RV teeth"] }, { id: "psub", name: ["选这款", "Choose this"] }, { id: "lsub", name: ["提交减速比", "Submit ratio"] }],
  tasks: [
    { id: "har", text: ["实验台：转动输入看输出，算谐波减速比（带符号），提交。", "Rig: turn the input and watch the output; compute the harmonic ratio (with sign) and submit."], demo: { scene: "bench", set: { ang: 360, iin: IHAR_R92 }, press: ["hsub"], wait: 1 } },
    { id: "rv", text: ["实验台：配 RV 第一级齿数，使总减速比正好 81。", "Rig: choose the RV first-stage teeth for exactly 81:1."], demo: { scene: "bench", set: { z1: 15, z2: 30 }, press: ["rsub"], wait: 1 } },
    { id: "pick", robot: true, text: ["工业机器人 J2：选额定和瞬时都满足的最小减速器。", "Industrial robot J2: choose the smallest reducer meeting both rated and momentary torque."], demo: { scene: "robot", set: { pick: BESTRED_R92 }, press: ["psub"], wait: 1 } },
    { id: "life", text: ["螺丝刀：算两级行星的总减速比，提交。", "Screwdriver: compute the two-stage planetary ratio and submit."], demo: { scene: "life", set: { ipin: IPLAN_R92 }, press: ["lsub"], wait: 1 } },
  ],
  think: ["谐波减速器为什么能做到零背隙、又轻，却扭转刚度低、怕冲击？RV 减速器为什么适合大负载和冲击（多齿同时啮合、两级分担）？协作臂和 20 kg 工业臂为什么常常一个用谐波、一个用 RV？",
          "Why can a harmonic drive be backlash-free and light, yet torsionally soft and shock-sensitive? Why does an RV reducer suit heavy loads and shocks (many teeth in mesh, two stages sharing the work)? Why do cobots usually use harmonic drives and 20 kg industrial arms RV reducers?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p, sc = api.scene, f = api.fmt;
    if (id === "hsub" && sc === "bench") { if (p.ang === 0) { s.msg = api.T("先转一转输入，看看输出。", "Turn the input first and watch the output."); return; }
      if (p.iin === IHAR_R92) { api.done("har"); s.msg = api.T("对了：i = −Z_f/(Z_c − Z_f) = −200/2 = −100：输入转一圈，柔轮反向转 3.6°（错过 2 齿）。", "Correct: i = −Z_f/(Z_c − Z_f) = −200/2 = −100: one input turn moves the flexspline 3.6° the other way (two teeth)."); }
      else s.msg = p.iin === -IHAR_R92 ? api.T("大小对了，方向反了：看输出往哪边转。", "Right size, wrong direction: watch which way the output turns.") : api.T("不对：波发生器每转一圈，柔轮相对刚轮错过 Z_c − Z_f 个齿。", "Not right: each wave-generator turn, the flexspline slips Z_c − Z_f teeth relative to the circular spline."); }
    if (id === "rsub" && sc === "bench") { const i = irv_R92(p.z1, p.z2); if (Math.abs(i - RV_R92.target) < 1e-9) { api.done("rv"); s.msg = api.T(`对了：1 + (${p.z2}/${p.z1}) × 40 = 81。`, `Correct: 1 + (${p.z2}/${p.z1}) × 40 = 81.`); } else s.msg = api.T(`现在 i = ${f(i, 2)}。要 Z2/Z1 = (81 − 1)/40。`, `Now i = ${f(i, 2)}. You need Z2/Z1 = (81 − 1)/40.`); }
    if (id === "psub" && sc === "robot") { const r = RED_R92[p.pick], ok = r[1] >= NEED_R92.T && r[2] >= NEED_R92.Tem;
      if (p.pick === BESTRED_R92) { api.done("pick"); s.msg = api.T(`对了：${r[0]}，额定 ${r[1]}、瞬时 ${r[2]} N·m，${r[3]} kg。谐波最大的 32 号额定才 137 N·m。`, `Correct: ${r[0]}, rated ${r[1]}, momentary ${r[2]} N·m, ${r[3]} kg. Even the largest harmonic, size 32, is rated only 137 N·m.`); }
      else s.msg = ok ? api.T("够用，但不是最小的。", "Enough, but not the smallest.") : api.T(`不够：${r[0]} 额定 ${r[1]}、瞬时 ${r[2]} N·m。`, `Not enough: ${r[0]} is rated ${r[1]}, momentary ${r[2]} N·m.`); }
    if (id === "lsub" && sc === "life") { if (Math.abs(p.ipin - IPLAN_R92) < 0.01) { api.done("life"); s.msg = api.T("对了：每级 1 + Z_r/Z_s = 5，两级 25。", "Correct: each stage 1 + Z_r/Z_s = 5, two stages 25."); } else s.msg = api.T("不对：内齿圈固定、行星架输出时每级 i = 1 + Z_r/Z_s，两级相乘。", "Not right: with the ring fixed and carrier output each stage is i = 1 + Z_r/Z_s; multiply the stages."); }
  },
  results(api) { const p = api.p, r = RED_R92[p.pick]; return { ih: String(IHAR_R92), z1: String(p.z1), z2: String(p.z2), irv: irv_R92(p.z1, p.z2).toFixed(2), red: r[0], rT: String(r[1]), rTem: String(r[2]), rm: String(r[3]), ip: String(IPLAN_R92) }; },
  readouts(api, s) {
    const p = api.p, f = api.fmt, rows = [];
    if (api.scene === "bench") rows.push([["柔轮转过", "Flexspline turned"], `${f(p.ang / IHAR_R92, 2)}°`], [["RV 总减速比", "RV total ratio"], f(irv_R92(p.z1, p.z2), 2)]);
    if (api.scene === "robot") { const r = RED_R92[p.pick]; rows.push([[r[0], r[0]], api.T(`额定 ${r[1]} N·m、瞬时最大 ${r[2]} N·m、${r[3]} kg（零件库）`, `rated ${r[1]} N·m, momentary ${r[2]} N·m, ${r[3]} kg (parts library)`)], [["要求", "Required"], "550 N·m / 2500 N·m"]); }
    if (s.msg) rows.push([["结果", "Result"], s.msg]);
    return rows;
  },
  draw(api) {
    const { w, h } = api, css = api.css, mu = css("--muted"), sc = api.scene, ink = css("--ink"), p = api.p, ctx = api.ctx;
    if (sc === "bench") {
      const cx = w * 0.27, cy = h * 0.48, R = Math.min(w * 0.2, h * 0.36), a = p.ang * Math.PI / 180, out = a / IHAR_R92;
      api.circle(cx, cy, R * 1.12, "#eceff1", ink); api.label(api.T("刚轮 202 齿（固定）", "circular spline 202 (fixed)"), cx, cy - R * 1.12 - 8, mu, 11, "center");
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(-a); ctx.beginPath(); ctx.ellipse(0, 0, R * 1.0, R * 0.9, 0, 0, Math.PI * 2); ctx.fillStyle = "#bbdefb"; ctx.fill(); ctx.strokeStyle = ink; ctx.stroke();
      ctx.beginPath(); ctx.ellipse(0, 0, R * 0.8, R * 0.66, 0, 0, Math.PI * 2); ctx.fillStyle = "#ffe0b2"; ctx.fill(); ctx.stroke(); ctx.restore();
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(-out); api.line(0, 0, R * 0.98, 0, css("--red"), 3); ctx.restore(); api.line(cx, cy, cx + R * 0.7 * Math.cos(a), cy - R * 0.7 * Math.sin(a), "#1e88e5", 2);
      api.label(api.T("蓝：输入（椭圆波发生器）　红：柔轮上的记号（输出）", "blue: input (elliptic wave generator)   red: mark on the flexspline (output)"), w * 0.03, h * 0.94, mu, 11);
      const x0 = w * 0.58, y0 = h * 0.2; api.label(api.T("RV 两级：", "RV, two stages:"), x0, y0, ink, 13);
      api.circle(x0 + 30, y0 + 50, 6 + p.z1 * 0.6, "#c5cae9", ink); api.circle(x0 + 30 + 6 + p.z1 * 0.6 + 6 + p.z2 * 0.6, y0 + 50, 6 + p.z2 * 0.6, "#9fa8da", ink);
      api.label(`Z1 = ${p.z1}`, x0 + 30, y0 + 50 + 4, ink, 11, "center"); api.label(`Z2 = ${p.z2}`, x0 + 42 + p.z1 * 0.6 + p.z2 * 0.6, y0 + 50 + 4, ink, 11, "center");
      const cx2 = x0 + 120, cy2 = h * 0.66, R2 = h * 0.16; api.circle(cx2, cy2, R2 * 1.15, "#eceff1", ink); for (let k = 0; k < 40; k++) { const t = k / 40 * 2 * Math.PI; api.circle(cx2 + R2 * 1.1 * Math.cos(t), cy2 + R2 * 1.1 * Math.sin(t), 2.5, "#607d8b"); }
      api.circle(cx2 + 6, cy2, R2 * 0.95, "rgba(255,204,128,0.7)", ink); api.label(api.T("摆线轮 39 齿，针齿 40", "cycloid 39 lobes, 40 pins"), cx2, cy2 + R2 * 1.15 + 16, mu, 11, "center");
    }
    if (sc === "robot") { const bx = w * 0.08, by = h * 0.12, bw = w * 0.84, bh = h * 0.7, mx = 4000;
      api.rect(bx, by, bw, bh, null, css("--line")); RED_R92.forEach((r, i) => { const x = bx + bw * (i + 0.15) / RED_R92.length, ww = bw / RED_R92.length * 0.3;
        api.rect(x, by + bh - r[1] / mx * bh, ww, r[1] / mx * bh, i === p.pick ? "#1e88e5" : "#90caf9"); api.rect(x + ww, by + bh - r[2] / mx * bh, ww, r[2] / mx * bh, i === p.pick ? "#e53935" : "#ef9a9a"); api.label(r[0].replace("HD CSF ", "HD"), x + ww, by + bh + 16, ink, 11, "center"); });
      [[NEED_R92.T, "#1e88e5"], [NEED_R92.Tem, "#e53935"]].forEach(([v, c]) => api.line(bx, by + bh - v / mx * bh, bx + bw, by + bh - v / mx * bh, c, 1, [5, 4]));
      api.label(api.T("蓝：额定　红：瞬时最大（N·m）；虚线：J2 要求 550 / 2500", "blue: rated   red: momentary (N·m); dashed: J2 needs 550 / 2500"), bx, by - 8, mu, 11); }
    if (sc === "life") { const cx = w * 0.42, cy = h * 0.5, R = h * 0.3; api.circle(cx, cy, R, "#eceff1", ink); api.circle(cx, cy, R * 0.25, "#ffcc80", ink);
      for (let k = 0; k < 3; k++) { const t = k * 2 * Math.PI / 3; api.circle(cx + R * 0.62 * Math.cos(t), cy + R * 0.62 * Math.sin(t), R * 0.37, "rgba(144,202,249,0.8)", ink); }
      api.label(api.T("太阳轮 12　内齿圈 48（固定）　行星架输出", "sun 12   ring 48 (fixed)   carrier output"), w * 0.06, h * 0.08, mu, 12); }
  },
});
