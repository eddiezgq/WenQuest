// M6-3 切削温度（第 207 轮新写）。对标自然热电偶法：刀具与工件构成热电偶，切削区是热端，测热电势 E 再按标定曲线换算温度。
// 标定曲线（示例值，硬质合金–45 钢热电偶）：E = 0.0128θ + 2.0×10⁻⁶θ²（mV，θ 为 °C），先在标定炉里测几组 (θ, E)。
// 切削温度经验式（示例值，与教材常见指数同量级）：θ = Cθ·v^0.35·f^0.15·ap^0.05；车 45 钢 Cθ = 140；
//   车谐波减速器柔轮材料（40CrNiMo）Cθ = 170；钻头钻钢板 θ = 110·v^0.35·f^0.15（f = 0.05 mm/r）。测量有 ±1.5% 噪声（固定种子）。
const E_M63 = (t) => 0.0128 * t + 2.0e-6 * t * t;
const T_M63 = (E) => (-0.0128 + Math.sqrt(0.0128 ** 2 + 4 * 2.0e-6 * E)) / (2 * 2.0e-6);
const theta_M63 = (C, v, f, ap) => C * v ** 0.35 * f ** 0.15 * ap ** 0.05;
function nz_M63(a, b, c) { const x = Math.sin(a * 12.99 + b * 78.23 + c * 3.31) * 43758.5453; return 1 + 0.015 * (2 * (x - Math.floor(x)) - 1); }
const VMAX_M63 = (800 / (170 * 0.15 ** 0.15 * 0.5 ** 0.05)) ** (1 / 0.35);
const NMAX_M63 = (300 / (110 * 0.05 ** 0.15)) ** (1 / 0.35) * 1000 / (Math.PI * 3);
const E85_M63 = T_M63(8.5);
const cal_M63 = [], rec_M63 = [];
function fit_M63(pts) { const n = pts.length, mx = pts.reduce((s, q) => s + q[0], 0) / n, my = pts.reduce((s, q) => s + q[1], 0) / n;
  const sxx = pts.reduce((s, q) => s + (q[0] - mx) ** 2, 0); return sxx > 0 ? pts.reduce((s, q) => s + (q[0] - mx) * (q[1] - my), 0) / sxx : null; }

WQ.lab({
  title: ["M6-3 切削温度", "M6-3 Cutting temperature"],
  goal: ["标定自然热电偶，把热电势换算成温度；做单因素实验求切削速度对温度的指数；用温度限制定机器人零件和家用电钻的切削速度。",
         "Calibrate the tool–work thermocouple and convert EMF to temperature; find the speed exponent of cutting temperature; use a temperature limit to set the speed for a robot part and a home drill."],
  scenes: [
    { id: "bench", name: ["自然热电偶测温", "Tool–work thermocouple"], hide: ["tin", "zin", "n"],
      problem: { title: ["实验台：刀和工件本身就是热电偶", "Test rig: the tool and work form the thermocouple"],
                 text: ["硬质合金车刀和 45 钢工件接触处是热端，主轴尾端接电刷引出冷端，毫伏表读热电势。先在标定炉里标定，再去切削。", "Where the carbide tool touches the 45 steel work is the hot junction; a brush at the spindle end gives the cold end and a millivoltmeter reads the EMF. Calibrate in a furnace first, then cut."] } },
    { id: "robot", robot: true, name: ["精车谐波减速器柔轮", "Finishing a harmonic-drive flexspline"], hide: ["temp", "tin", "zin", "f", "ap", "n"], params: { f: { value: 0.15 }, ap: { value: 0.5 }, v: { value: 150 } },
      problem: { title: ["机器人问题：柔轮材料难切，刀很快磨损", "Robot problem: flexspline steel is hard to cut and wears tools fast"],
                 text: ["精车协作机器人谐波减速器的柔轮（40CrNiMo 调质），f = 0.15 mm/r、ap = 0.5 mm。切削温度超过 800 °C 刀具磨损急剧加快。切削速度最高取多少？", "Finishing a cobot harmonic-drive flexspline (quenched and tempered 40CrNiMo) at f = 0.15 mm/r and ap = 0.5 mm, tool wear accelerates above 800 °C. What is the highest cutting speed?"] } },
    { id: "life", name: ["家用电钻钻钢板", "Drilling steel with a home drill"], hide: ["temp", "tin", "zin", "v", "f", "ap"],
      problem: { title: ["生活中的例子：钻头为什么会“烧蓝”", "Everyday example: why a drill bit turns blue"],
                 text: ["用 3 mm 高速钢钻头在钢板上打孔，钻头温度超过约 300 °C 就开始回火变软（发蓝）。电钻转速最高开到多少？", "Drilling steel with a 3 mm HSS bit, above about 300 °C the bit tempers and softens (turns blue). What is the highest drill speed?"] } },
  ],
  params: [
    { id: "temp", name: ["标定炉温度", "Furnace temperature"], min: 100, max: 1000, step: 50, value: 200, unit: "°C", digits: 0 },
    { id: "v", name: ["切削速度 v", "Cutting speed v"], min: 20, max: 300, step: 5, value: 100, unit: "m/min", digits: 0 },
    { id: "f", name: ["进给量 f", "Feed f"], min: 0.05, max: 0.6, step: 0.01, value: 0.3, unit: "mm/r", digits: 2 },
    { id: "ap", name: ["背吃刀量 ap", "Depth ap"], min: 0.2, max: 5, step: 0.1, value: 2, unit: "mm", digits: 1 },
    { id: "n", name: ["电钻转速 n", "Drill speed n"], min: 500, max: 15000, step: 50, value: 3000, unit: "r/min", digits: 0 },
    { id: "tin", name: ["你换算的温度", "Your temperature"], min: 0, max: 1000, step: 1, value: 0, unit: "°C", digits: 0 },
    { id: "zin", name: ["你拟合的速度指数 z", "Your speed exponent z"], min: 0, max: 1, step: 0.01, value: 0, unit: "", digits: 2 },
  ],
  buttons: [{ id: "cal", name: ["标定一点", "Calibrate one point"], primary: true }, { id: "rec", name: ["切削并记录", "Cut and record"] }, { id: "sub", name: ["提交", "Submit"] }],
  tasks: [
    { id: "cal", text: ["标定：标定炉至少取 4 个温度，记录热电势，画标定曲线；切削时读到 8.5 mV，换算成温度提交（相差 2% 以内）。", "Calibration: record the EMF at four or more furnace temperatures and draw the curve; a cut reads 8.5 mV — convert it and submit (within 2%)."],
      demo: { scene: "bench", set: {}, press: [], steps: [200, 400, 600, 800].map((t) => ({ set: { temp: t }, press: ["cal"] })).concat([{ set: { tin: Math.round(E85_M63) }, press: ["sub"] }]), wait: 1 } },
    { id: "z", text: ["f = 0.3、ap = 2 不变，v 至少取 4 个值切削，换算温度，在 lg θ–lg v 上拟合，提交指数 z（相差 0.04 以内）。", "Keep f = 0.3 and ap = 2, cut at four or more speeds, convert to temperature, fit lg θ against lg v and submit z (within 0.04)."],
      demo: { scene: "bench", set: {}, press: [], steps: [50, 100, 150, 250].map((v) => ({ set: { f: 0.3, ap: 2, v }, press: ["rec"] })).concat([{ set: { zin: 0.35 }, press: ["sub"] }]), wait: 1 } },
    { id: "vmax", robot: true, text: ["柔轮：求 θ = 800 °C 时的切削速度，调好提交（不超过它，且低不超过 5%）。", "Flexspline: find the speed giving 800 °C, set it and submit (not above it, at most 5% below)."],
      demo: { scene: "robot", set: { v: Math.floor(VMAX_M63 / 5) * 5 }, press: ["sub"], wait: 1 } },
    { id: "nmax", text: ["电钻：v = πdn/1000，求钻头 300 °C 时的转速，调好提交（不超过它，且低不超过 5%）。", "Drill: with v = πdn/1000 find the speed giving 300 °C, set it and submit (not above it, at most 5% below)."],
      demo: { scene: "life", set: { n: Math.floor(NMAX_M63 / 50) * 50 }, press: ["sub"], wait: 1 } },
  ],
  think: ["为什么切削速度对温度影响最大、背吃刀量影响最小？切削热主要传到哪里？加切削液为什么能延长刀具寿命？", "Why does speed affect temperature most and depth of cut least? Where does most cutting heat go? Why does coolant extend tool life?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p, sc = api.scene;
    if (id === "cal" && sc === "bench") { const E = E_M63(p.temp) * nz_M63(p.temp, 1, 2); cal_M63.push({ t: p.temp, E }); s.msg = api.T(`${p.temp} °C：E = ${E.toFixed(3)} mV`, `${p.temp} °C: E = ${E.toFixed(3)} mV`); }
    if (id === "rec" && sc === "bench") { const th = theta_M63(140, p.v, p.f, p.ap) * nz_M63(p.v, p.f, p.ap), E = E_M63(th); rec_M63.push({ v: p.v, f: p.f, ap: p.ap, E, th }); s.msg = api.T(`E = ${E.toFixed(3)} mV`, `E = ${E.toFixed(3)} mV`); }
    if (id === "sub") {
      if (sc === "bench") {
        const calN = new Set(cal_M63.map((q) => q.t)).size, vs = rec_M63.filter((q) => Math.abs(q.f - 0.3) < 1e-9 && Math.abs(q.ap - 2) < 1e-9), vN = new Set(vs.map((q) => q.v)).size;
        const z = vN >= 4 ? fit_M63(vs.map((q) => [Math.log10(q.v), Math.log10(q.th)])) : null;
        if (calN >= 4 && Math.abs(p.tin / E85_M63 - 1) <= 0.02) api.done("cal");
        if (z != null && p.zin > 0 && Math.abs(p.zin - z) <= 0.04) api.done("z");
        s.msg = api.T(`标定 ${calN} 点${calN >= 4 ? `，温度 ${Math.abs(p.tin / E85_M63 - 1) <= 0.02 ? "对" : "不对"}` : "（不够 4 点）"}；速度组 ${vN} 点${z != null ? `，z ${Math.abs(p.zin - z) <= 0.04 ? "对" : "不对"}` : "（不够 4 点）"}`,
          `calibration ${calN} pts${calN >= 4 ? `, temperature ${Math.abs(p.tin / E85_M63 - 1) <= 0.02 ? "right" : "wrong"}` : " (need 4)"}; speed set ${vN} pts${z != null ? `, z ${Math.abs(p.zin - z) <= 0.04 ? "right" : "wrong"}` : " (need 4)"}`);
      }
      if (sc === "robot") { if (p.v <= VMAX_M63 && p.v >= VMAX_M63 * 0.95) { api.done("vmax"); s.msg = api.T(`对了：约 ${VMAX_M63.toFixed(0)} m/min。`, `Correct: about ${VMAX_M63.toFixed(0)} m/min.`); } else s.msg = p.v > VMAX_M63 ? api.T("太热了。", "Too hot.") : api.T("还能再快。", "It can go faster."); }
      if (sc === "life") { if (p.n <= NMAX_M63 && p.n >= NMAX_M63 * 0.95) { api.done("nmax"); s.msg = api.T(`对了：约 ${NMAX_M63.toFixed(0)} r/min。`, `Correct: about ${NMAX_M63.toFixed(0)} r/min.`); } else s.msg = p.n > NMAX_M63 ? api.T("钻头会烧蓝。", "The bit will blue.") : api.T("还能再快。", "It can go faster."); }
    }
  },
  results(api) { const o = {}; cal_M63.slice(-8).forEach((q, i) => { o[`ct${i + 1}`] = String(q.t); o[`ce${i + 1}`] = q.E.toFixed(3); }); rec_M63.slice(-8).forEach((q, i) => { o[`v${i + 1}`] = String(q.v); o[`f${i + 1}`] = q.f.toFixed(2); o[`a${i + 1}`] = q.ap.toFixed(1); o[`e${i + 1}`] = q.E.toFixed(3); }); return o; },
  readouts(api, s) {
    const p = api.p, sc = api.scene, f = api.fmt, rows = [];
    if (sc === "bench") rows.push([["标定炉里的热电势", "EMF in the furnace"], `${f(E_M63(p.temp) * nz_M63(p.temp, 1, 2), 3)} mV`], [["切削时的热电势", "EMF while cutting"], `${f(E_M63(theta_M63(140, p.v, p.f, p.ap) * nz_M63(p.v, p.f, p.ap)), 3)} mV`]);
    if (sc === "robot") rows.push([["切削温度", "Cutting temperature"], `${f(theta_M63(170, p.v, 0.15, 0.5), 0)} °C`]);
    if (sc === "life") { const v = Math.PI * 3 * p.n / 1000; rows.push([["切削速度", "Cutting speed"], `${f(v, 1)} m/min`], [["钻头温度", "Bit temperature"], `${f(110 * v ** 0.35 * 0.05 ** 0.15, 0)} °C`]); }
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api) {
    const { w, h } = api, css = api.css, p = api.p, sc = api.scene;
    if (sc === "bench") {
      const o = api.plot(w * 0.06, h * 0.08, w * 0.4, h * 0.74, [{ pts: [] }], { xmin: 0, xmax: 1000, ymin: 0, ymax: 16, xlabel: "θ / °C", ylabel: "E / mV" });
      cal_M63.forEach((q) => api.circle(o.X(q.t), o.Y(q.E), 4, css("--red")));
      const pts = rec_M63.filter((q) => Math.abs(q.f - 0.3) < 1e-9 && Math.abs(q.ap - 2) < 1e-9).map((q) => [Math.log10(q.v), Math.log10(q.th)]);
      const o2 = api.plot(w * 0.56, h * 0.08, w * 0.4, h * 0.74, [{ pts: [] }], { xmin: 1.2, xmax: 2.6, ymin: 2.4, ymax: 3.1, xlabel: "lg v", ylabel: "lg θ" });
      pts.forEach((q) => api.circle(o2.X(q[0]), o2.Y(q[1]), 4, css("--accent")));
      api.label(api.T("左：你的标定点；右：速度组", "left: your calibration points; right: speed set"), w * 0.06, h * 0.95, css("--muted"), 11);
      return;
    }
    const th = sc === "robot" ? theta_M63(170, p.v, 0.15, 0.5) : 110 * (Math.PI * 3 * p.n / 1000) ** 0.35 * 0.05 ** 0.15, lim = sc === "robot" ? 800 : 300;
    const x0 = w * 0.3, y0 = h * 0.85, H = h * 0.7;
    api.rect(x0, y0 - H, 40, H, "#eceff1", css("--ink"), 20); api.rect(x0 + 6, y0 - Math.min(H, th / (lim * 1.5) * H), 28, Math.min(H, th / (lim * 1.5) * H), th > lim ? css("--red") : "#ffb74d", null, 14);
    const yl = y0 - lim / (lim * 1.5) * H; api.line(x0 - 20, yl, x0 + 60, yl, css("--red"), 2); api.label(`${lim} °C`, x0 + 66, yl + 4, css("--red"), 12);
    api.label(`${th.toFixed(0)} °C`, x0 + 66, y0 - Math.min(H, th / (lim * 1.5) * H) + 4, css("--ink"), 13);
  },
});
