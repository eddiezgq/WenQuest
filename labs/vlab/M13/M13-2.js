// M13-2 伯努利方程（验证性，第 207 轮新写）。z + p/(ρg) + v²/(2g) = H（总水头），沿程有损失 h_w。水平管 z 相同：测压管读静压水头 h，皮托管读总水头 H，H − h = v²/(2g)。
// 实验台：文丘里试验段，6 个截面内径 25、20、14、12（喉部）、17、25 mm；上游总水头 450 mm。损失（示例值）：收缩段到喉部累计 0.02·v₃²/2g，扩散段累计 0.15·v₃²/2g。读数取整到 1 mm。
// 文丘里流量计：Q理 = A₃√(2gΔh/(1 − (A₃/A₁)⁴))，Δh = h₁ − h₃，流量系数 Cd = Q/Q理。
// 机器人：户外巡检机器人用皮托管测风速，动压读数 54 Pa，空气 ρ = 1.2 kg/m³，v = √(2Δp/ρ)。
// 生活：水桶侧壁底部 Φ8 mm 小孔，水面高出孔 0.6 m，托里拆利 v = √(2gh)，小孔流量系数 0.62。
const D_M132 = [25, 20, 14, 12, 17, 25], H0_M132 = 450, KC_M132 = 0.02, KD_M132 = 0.15, G_M132 = 9.81;
const area_M132 = (d) => Math.PI / 4 * (d / 1000) ** 2;
function heads_M132(Qlpm) {
  const Q = Qlpm / 60000, vt = Q / area_M132(12), hvt = vt * vt / (2 * G_M132) * 1000;   // mm
  const loss = [0, KC_M132 * 0.3, KC_M132 * 0.7, KC_M132, KC_M132 + KD_M132 * 0.5, KC_M132 + KD_M132].map((k) => k * hvt);
  return D_M132.map((d, i) => { const v = Q / area_M132(d), hv = v * v / (2 * G_M132) * 1000, H = H0_M132 - loss[i]; return { d, v, hv, H: Math.round(H), h: Math.round(H - hv) }; });
}
const Q0_M132 = 15;
const VT_M132 = (Q0_M132 / 60000) / area_M132(12);
const CD_M132 = (Qlpm) => { const r = heads_M132(Qlpm), dh = (r[0].h - r[3].h) / 1000, b4 = (12 / 25) ** 4, Qth = area_M132(12) * Math.sqrt(2 * G_M132 * dh / (1 - b4)); return (Qlpm / 60000) / Qth; };
const VAIR_M132 = Math.sqrt(2 * 54 / 1.2);
const QB_M132 = 0.62 * area_M132(8) * Math.sqrt(2 * G_M132 * 0.6) * 60000;

WQ.lab({
  title: ["M13-2 伯努利方程", "M13-2 Bernoulli's equation"],
  goal: ["在文丘里试验段上读测压管和皮托管，看静压水头、速度水头、总水头怎样沿程转换，验证伯努利方程；用文丘里管测流量、求流量系数；给巡检机器人的皮托管换算风速；算水桶小孔的流量。",
         "Read the piezometers and Pitot tubes along a Venturi section, watch static, velocity and total head trade off, and verify Bernoulli's equation; measure flow with the Venturi and find its discharge coefficient; convert an inspection robot's Pitot reading to wind speed; work out the flow from a hole in a bucket."],
  scenes: [
    { id: "bench", name: ["文丘里试验段", "Venturi section"], hide: ["va", "qb"],
      problem: { title: ["实验台：管子细的地方，压力反而低", "Test rig: where the pipe narrows, the pressure drops"],
                 text: ["水平试验段 6 个截面，每处一根测压管（静压水头 h）和一根皮托管（总水头 H）。改流量，看两排水柱怎样变；喉部的速度从水柱差能算出来吗？", "A horizontal section with six stations, each with a piezometer (static head h) and a Pitot tube (total head H). Change the flow and watch both rows of columns; can the throat velocity be found from the difference in heights?"] } },
    { id: "robot", robot: true, name: ["巡检机器人测风速", "Inspection robot wind speed"], hide: ["Q", "vt", "cd", "qb"],
      problem: { title: ["机器人问题：户外巡检机器人要知道风有多大", "Robot problem: an outdoor inspection robot needs the wind speed"],
                 text: ["风大时巡检机器人的桅杆相机会晃，要按风速限速。机器人上装了皮托管，动压读数 54 Pa，空气密度 1.2 kg/m³，风速多少？", "In strong wind the mast camera shakes, so the robot slows down by wind speed. Its Pitot tube reads a dynamic pressure of 54 Pa, air density 1.2 kg/m³: what is the wind speed?"] } },
    { id: "life", name: ["水桶小孔", "Hole in a bucket"], hide: ["Q", "vt", "cd", "va"],
      problem: { title: ["生活中的例子：水桶漏了", "Everyday example: a leaking bucket"],
                 text: ["水桶侧壁底部有个 Φ8 mm 的小孔，水面比孔高 0.6 m。流出速度多大？考虑小孔收缩（流量系数 0.62），每分钟漏多少升？", "A Φ8 mm hole near the bottom of a bucket, the water 0.6 m above it. How fast does it come out? Allowing for contraction (discharge coefficient 0.62), how many litres a minute leak?"] } },
  ],
  params: [
    { id: "Q", name: ["流量", "Flow"], min: 5, max: 18, step: 0.5, value: 10, unit: "L/min", digits: 1 },
    { id: "vt", name: ["你算出的喉部流速", "Your throat velocity"], min: 0, max: 5, step: 0.01, value: 0, unit: "m/s", digits: 2 },
    { id: "cd", name: ["你算出的流量系数", "Your discharge coefficient"], min: 0.8, max: 1.1, step: 0.001, value: 0.8, unit: "", digits: 3 },
    { id: "va", name: ["你算出的风速", "Your wind speed"], min: 0, max: 30, step: 0.01, value: 0, unit: "m/s", digits: 2 },
    { id: "qb", name: ["你算出的漏水流量", "Your leak flow"], min: 0, max: 20, step: 0.01, value: 0, unit: "L/min", digits: 2 },
  ],
  buttons: [{ id: "vsub", name: ["提交喉部流速", "Submit throat velocity"], primary: true }, { id: "csub", name: ["提交流量系数", "Submit Cd"] }, { id: "sub", name: ["提交", "Submit"] }],
  tasks: [
    { id: "vt", text: ["实验台：流量 15 L/min，由喉部皮托管与测压管的水柱差 H − h 算喉部流速，提交（差 2% 以内），和 Q/A 比较。", "Rig: at 15 L/min compute the throat velocity from the throat's H − h, submit (within 2%) and compare with Q/A."],
      demo: { scene: "bench", set: { Q: Q0_M132, vt: +Math.sqrt(2 * G_M132 * (heads_M132(Q0_M132)[3].H - heads_M132(Q0_M132)[3].h) / 1000).toFixed(2) }, press: ["vsub"], wait: 1 } },
    { id: "cd", text: ["实验台：同一流量，用截面 1 和喉部的测压管差按文丘里公式算理论流量，求流量系数，提交（差 1% 以内）。为什么小于 1？", "Rig: at the same flow compute the theoretical flow from the station-1 and throat piezometer difference by the Venturi formula, find Cd and submit (within 1%). Why is it below 1?"],
      demo: { scene: "bench", set: { Q: Q0_M132, cd: +CD_M132(Q0_M132).toFixed(3) }, press: ["csub"], wait: 1 } },
    { id: "air", robot: true, text: ["巡检机器人：由动压算风速，提交（差 2% 以内）。", "Inspection robot: compute the wind speed from the dynamic pressure and submit (within 2%)."],
      demo: { scene: "robot", set: { va: +VAIR_M132.toFixed(2) }, press: ["sub"], wait: 1 } },
    { id: "bucket", text: ["水桶：算漏水流量，提交（差 3% 以内）。", "Bucket: compute the leak flow and submit (within 3%)."],
      demo: { scene: "life", set: { qb: +QB_M132.toFixed(2) }, press: ["sub"], wait: 1 } },
  ],
  think: ["总水头线为什么只降不升？扩散段的损失为什么比收缩段大得多？飞机机翼的升力能完全用伯努利方程解释吗？", "Why does the total-head line only fall? Why is the loss in the diffuser much larger than in the contraction? Can wing lift be explained entirely by Bernoulli's equation?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p, sc = api.scene;
    if (id === "vsub" && sc === "bench") { if (p.Q !== Q0_M132) { s.msg = api.T("先把流量调到 15 L/min。", "Set the flow to 15 L/min first."); return; } const r = heads_M132(p.Q)[3], vm = Math.sqrt(2 * G_M132 * (r.H - r.h) / 1000);
      if (Math.abs(p.vt / vm - 1) <= 0.02) { api.done("vt"); s.msg = api.T(`对了：v = √(2g·${r.H - r.h} mm) = ${vm.toFixed(2)} m/s，Q/A = ${VT_M132.toFixed(2)} m/s。`, `Correct: v = √(2g·${r.H - r.h} mm) = ${vm.toFixed(2)} m/s; Q/A = ${VT_M132.toFixed(2)} m/s.`); } else s.msg = api.T("不对：v = √(2g(H − h))，水柱差换成 m。", "Not right: v = √(2g(H − h)), heights in metres."); }
    if (id === "csub" && sc === "bench") { if (p.Q !== Q0_M132) { s.msg = api.T("先把流量调到 15 L/min。", "Set the flow to 15 L/min first."); return; } const c = CD_M132(p.Q);
      if (Math.abs(p.cd / c - 1) <= 0.01) { api.done("cd"); s.msg = api.T(`对了：Cd = ${c.toFixed(3)}。`, `Correct: Cd = ${c.toFixed(3)}.`); } else s.msg = api.T("不对：Q理 = A₃√(2gΔh/(1 − (d₃/d₁)⁴))，Cd = Q/Q理。", "Not right: Q_th = A₃√(2gΔh/(1 − (d₃/d₁)⁴)), Cd = Q/Q_th."); }
    if (id === "sub" && sc === "robot") { if (Math.abs(p.va / VAIR_M132 - 1) <= 0.02) { api.done("air"); s.msg = api.T(`对了：${VAIR_M132.toFixed(2)} m/s（约 5 级风）。`, `Correct: ${VAIR_M132.toFixed(2)} m/s (about force 5).`); } else s.msg = api.T("不对：Δp = ½ρv²。", "Not right: Δp = ½ρv²."); }
    if (id === "sub" && sc === "life") { if (Math.abs(p.qb / QB_M132 - 1) <= 0.03) { api.done("bucket"); s.msg = api.T(`对了：v = ${Math.sqrt(2 * G_M132 * 0.6).toFixed(2)} m/s，约 ${QB_M132.toFixed(2)} L/min。`, `Correct: v = ${Math.sqrt(2 * G_M132 * 0.6).toFixed(2)} m/s, about ${QB_M132.toFixed(2)} L/min.`); } else s.msg = api.T("不对：Q = 0.62·A·√(2gh)，再换成 L/min。", "Not right: Q = 0.62·A·√(2gh), then in L/min."); }
  },
  results(api) { const p = api.p, r = heads_M132(p.Q), o = { Q: String(p.Q), cd: CD_M132(p.Q).toFixed(3), va: VAIR_M132.toFixed(2), qb: QB_M132.toFixed(2) };
    r.forEach((x, i) => { o["d" + (i + 1)] = String(x.d); o["h" + (i + 1)] = String(x.h); o["H" + (i + 1)] = String(x.H); o["v" + (i + 1)] = x.v.toFixed(2); o["k" + (i + 1)] = x.hv.toFixed(0); }); return o; },
  readouts(api, s) {
    const p = api.p, sc = api.scene, f = api.fmt, rows = [];
    if (sc === "bench") { const r = heads_M132(p.Q); rows.push([["测压管 h / mm", "Piezometers h / mm"], r.map((x) => x.h).join("  ")], [["皮托管 H / mm", "Pitot tubes H / mm"], r.map((x) => x.H).join("  ")], [["流量（流量计）", "Flow (meter)"], `${f(p.Q, 1)} L/min`]); }
    if (sc === "robot") rows.push([["动压 / 空气密度", "Dynamic pressure / air density"], "54 Pa / 1.2 kg/m³"]);
    if (sc === "life") rows.push([["孔径 / 水头 / 流量系数", "Hole / head / Cd"], "8 mm / 0.6 m / 0.62"]);
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api) {
    const { w, h } = api, css = api.css, p = api.p, sc = api.scene, ctx = api.ctx;
    if (sc === "bench") { const r = heads_M132(p.Q), x0 = w * 0.08, x1 = w * 0.92, yc = h * 0.82, sc2 = (h * 0.6) / 460, dx = (x1 - x0) / 6;
      const X = (i) => x0 + dx * (i + 0.5), rad = (d) => d * 1.3;
      ctx.fillStyle = "rgba(120,170,220,0.35)"; ctx.beginPath(); ctx.moveTo(x0, yc - rad(25)); r.forEach((q, i) => ctx.lineTo(X(i), yc - rad(q.d))); ctx.lineTo(x1, yc - rad(25)); ctx.lineTo(x1, yc + rad(25)); for (let i = 5; i >= 0; i--) ctx.lineTo(X(i), yc + rad(r[i].d)); ctx.lineTo(x0, yc + rad(25)); ctx.closePath(); ctx.fill(); ctx.strokeStyle = css("--ink"); ctx.lineWidth = 1.5; ctx.stroke();
      r.forEach((q, i) => { const top = yc - rad(q.d); api.rect(X(i) - 9, top - q.h * sc2, 6, q.h * sc2, "#1e88e5"); api.rect(X(i) + 3, top - q.H * sc2, 6, q.H * sc2, "#0d47a1");
        api.label(String(q.h), X(i) - 6, top - q.h * sc2 - 4, "#1e88e5", 10, "center"); api.label(`Φ${q.d}`, X(i), yc + rad(25) + 16, css("--muted"), 11, "center"); });
      const yH = (v) => yc - rad(25) - v * sc2; api.line(x0, yH(H0_M132), x1, yH(H0_M132), css("--muted"), 1, [4, 4]); api.label(api.T("上游总水头 450 mm", "upstream total head 450 mm"), x0, yH(H0_M132) - 6, css("--muted"), 11);
      ctx.strokeStyle = "#0d47a1"; ctx.lineWidth = 1.5; ctx.setLineDash([]); ctx.beginPath(); r.forEach((q, i) => (i ? ctx.lineTo(X(i) + 6, yH(q.H) + rad(25) - rad(q.d)) : ctx.moveTo(X(i) + 6, yH(q.H) + rad(25) - rad(q.d)))); ctx.stroke();
      api.label(api.T("浅蓝：测压管 h   深蓝：皮托管 H", "light: piezometer h   dark: Pitot H"), x0, h * 0.06, css("--muted"), 12); }
    if (sc === "robot") { const x = w * 0.3, y = h * 0.55; api.rect(x - 60, y, 120, 50, css("--accent"), null, 8); api.line(x, y, x, y - 140, css("--ink"), 3); api.rect(x - 18, y - 170, 36, 26, css("--ink"), null, 4);
      api.line(x + 18, y - 120, x + 90, y - 120, css("--ink"), 3); api.circle(x + 92, y - 120, 4, css("--red"));
      for (let k = 0; k < 5; k++) api.arrow(w * 0.95, y - 160 + k * 30, w * 0.7, y - 160 + k * 30, "#90caf9", 2);
      api.label(api.T("皮托管 Δp = 54 Pa", "Pitot Δp = 54 Pa"), x + 60, y - 134, css("--ink"), 12); api.label(api.T("风", "wind"), w * 0.82, y - 170, "#1e88e5", 13); }
    if (sc === "life") { const bx = w * 0.3, by = h * 0.2, bw = w * 0.22, bh = h * 0.6, lvl = by + bh * 0.15; api.rect(bx, lvl, bw, by + bh - lvl, "rgba(120,170,220,0.4)"); ctx.strokeStyle = css("--ink"); ctx.lineWidth = 2; ctx.strokeRect(bx, by, bw, bh);
      const hy = by + bh - 12; ctx.strokeStyle = "#1e88e5"; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(bx + bw, hy); for (let k = 0; k <= 30; k++) { const tt = k / 30 * 0.32, X = bx + bw + Math.sqrt(2 * 9.81 * 0.6) * tt * 120, Y = hy + 0.5 * 9.81 * tt * tt * 120; ctx.lineTo(X, Y); } ctx.stroke();
      api.line(bx - 20, lvl, bx - 20, hy, css("--muted"), 1); api.label("0.6 m", bx - 26, (lvl + hy) / 2, css("--muted"), 12, "right"); }
  },
});
