// M3-3 滚动轴承寿命与选型（第 207 轮新写）。对标滚动轴承寿命试验机：一组 20 套同型号轴承在同一载荷、转速下跑到疲劳点蚀。
// 基本额定寿命 L10 = (C/P)^ε 百万转（球轴承 ε = 3），L10h = 10⁶/(60n)·L10。当量动载荷 P = fp(XFr + YFa)，Fa/Fr ≤ e 时 P = fp·Fr。
// 深沟球轴承 X = 0.56，e、Y 按 Fa/C0 查教材表并线性插值。可靠度修正 a1（ISO 281）：90% 1、95% 0.64、99% 0.25。
// 试验台：C = 14.0 kN（示例值），P = 7 kN，n = 3000 r/min，额定 L10h = 44.4 h；试样寿命按威布尔分布 β = 1.5（固定种子，示例值），
//   这批的真实 L10 取额定值的 1.3 倍（实际轴承常比额定寿命长）。学生用中位秩 F = (i − 0.3)/(n + 0.4) 估计 L10。
// 轴承的 C、C0 是示例值（与常见样本同量级），选型练习用，不是某家样本的数据。
function g_M33(k) { const x = Math.sin((k + 1) * 91.731 + 3.3) * 43758.5453; return x - Math.floor(x); }
const TEST_M33 = { C: 14.0, P: 7, n: 3000 };
const RATED_M33 = (TEST_M33.C / TEST_M33.P) ** 3 * 1e6 / (60 * TEST_M33.n);
const LIFE_M33 = (() => { const eta = 1.3 * RATED_M33 / Math.pow(-Math.log(0.9), 1 / 1.5); return Array.from({ length: 20 }, (_, i) => +(eta * Math.pow(-Math.log(1 - (0.02 + 0.96 * g_M33(i))), 1 / 1.5)).toFixed(1)); })();
const L10EST_M33 = (() => { const t = [...LIFE_M33].sort((a, b) => a - b), F = (i) => (i - 0.3) / 20.4; let i = 1; while (F(i + 1) < 0.1) i++; return t[i - 1] + (0.1 - F(i)) / (F(i + 1) - F(i)) * (t[i] - t[i - 1]); })();
const BRGS_M33 = [["6205", 14.0, 7.8], ["6305", 22.5, 11.6], ["6206", 19.5, 11.3], ["6207", 25.5, 15.3], ["6306", 28.1, 16.0]];
const TAB_M33 = [[0.014, 0.19, 2.30], [0.028, 0.22, 1.99], [0.056, 0.26, 1.71], [0.084, 0.28, 1.55], [0.11, 0.30, 1.45], [0.17, 0.34, 1.31], [0.28, 0.38, 1.15], [0.42, 0.42, 1.04], [0.56, 0.44, 1.00]];
function eY_M33(r) { if (r <= TAB_M33[0][0]) return TAB_M33[0].slice(1); for (let i = 1; i < TAB_M33.length; i++) if (r <= TAB_M33[i][0]) { const a = TAB_M33[i - 1], b = TAB_M33[i], t = (r - a[0]) / (b[0] - a[0]); return [a[1] + t * (b[1] - a[1]), a[2] + t * (b[2] - a[2])]; } return TAB_M33[TAB_M33.length - 1].slice(1); }
const AGV_M33 = { Fr: 2.4, Fa: 0.9, n: 300, fp: 1.2, need: 20000 };
function agv_M33(k) { const [nm, C, C0] = BRGS_M33[k], [e, Y] = eY_M33(AGV_M33.Fa / C0), big = AGV_M33.Fa / AGV_M33.Fr > e;
  const P = AGV_M33.fp * (big ? 0.56 * AGV_M33.Fr + Y * AGV_M33.Fa : AGV_M33.Fr), Lh = 1e6 / (60 * AGV_M33.n) * (C / P) ** 3; return { nm, C, C0, e, Y, big, P, Lh }; }
const BEST_M33 = [0, 1, 2, 3, 4].filter((k) => agv_M33(k).Lh >= AGV_M33.need).sort((a, b) => BRGS_M33[a][1] - BRGS_M33[b][1])[0];
const BIKE_M33 = { C: 5.1, P: 0.9, D: 0.66 };
const KM_M33 = (BIKE_M33.C / BIKE_M33.P) ** 3 * 1e6 * Math.PI * BIKE_M33.D / 1000 * 0.64;
const st_M33 = { t: 0, tried: [] };

WQ.lab({
  title: ["M3-3 滚动轴承寿命与选型", "M3-3 Rolling bearing life and selection"],
  goal: ["做一组轴承的寿命试验，用中位秩估计 L10，与额定寿命公式比较；按当量动载荷给 AGV 驱动轮选轴承；用可靠度修正算寿命。",
         "Run a life test on a batch of bearings, estimate L10 by median ranks and compare with the rating formula; choose an AGV wheel bearing from the equivalent load; apply the reliability factor."],
  scenes: [
    { id: "bench", name: ["轴承寿命试验机", "Bearing life tester"], hide: ["k", "kmin"],
      problem: { title: ["试验：同一批轴承寿命差好几倍", "Test: bearings from one batch differ several-fold in life"],
                 text: ["20 套同型号深沟球轴承（C = 14.0 kN，示例值）在 P = 7 kN、3000 r/min 下跑到点蚀，记下每套的失效时间。", "Twenty identical deep-groove ball bearings (C = 14.0 kN, example) run at P = 7 kN and 3000 r/min until pitting; each failure time is recorded."] } },
    { id: "robot", robot: true, name: ["AGV 驱动轮轴承选型", "AGV drive-wheel bearing"], hide: ["Lin", "kmin"],
      problem: { title: ["机器人问题：AGV 驱动轮用哪个轴承", "Robot problem: which bearing for the AGV drive wheel"],
                 text: ["AGV 驱动轮轴承径向力 2.4 kN、转弯时轴向力 0.9 kN，转速 300 r/min，载荷系数 1.2，要求寿命 20 000 h。在候选轴承里选 C 最小又够用的。", "An AGV wheel bearing carries 2.4 kN radial and 0.9 kN axial when turning, at 300 r/min, load factor 1.2, needing 20,000 h. Choose the candidate with the smallest C that is enough."] } },
    { id: "life", name: ["电动自行车轮毂轴承", "E-bike hub bearing"], hide: ["Lin", "k"],
      problem: { title: ["生活中的例子：轮毂轴承能骑多少公里", "Everyday example: how far a hub bearing lasts"],
                 text: ["轮毂轴承 C = 5.1 kN（示例值），当量载荷 0.9 kN，车轮直径 0.66 m。按 95% 可靠度（a1 = 0.64），能骑多少公里？", "A hub bearing with C = 5.1 kN (example) carries 0.9 kN equivalent load on a 0.66 m wheel. At 95% reliability (a1 = 0.64), how many kilometres?"] } },
  ],
  params: [
    { id: "Lin", name: ["你估计的 L10", "Your L10"], min: 0, max: 200, step: 0.5, value: 0, unit: "h", digits: 1 },
    { id: "k", name: ["候选轴承：0 6205 / 1 6305 / 2 6206 / 3 6207 / 4 6306", "Bearing: 0 6205 / 1 6305 / 2 6206 / 3 6207 / 4 6306"], min: 0, max: 4, step: 1, value: 0, unit: "", digits: 0 },
    { id: "kmin", name: ["你算出的寿命", "Your life"], min: 0, max: 500, step: 1, value: 0, unit: "千公里 10³ km", digits: 0 },
  ],
  buttons: [{ id: "start", name: ["开始试验", "Start test"], primary: true }, { id: "ff", name: ["快进到全部失效", "Fast-forward to the end"] }, { id: "submit", name: ["提交", "Submit"] }],
  tasks: [
    { id: "l10", text: ["试验机：跑完 20 套，把失效时间从小到大排好，用中位秩求 10% 失效的时间 L10，提交（相差 10% 以内），与额定寿命比较。", "Tester: run all twenty, sort the failure times, find the 10% failure time L10 by median ranks and submit (within 10%); compare with the rating."],
      demo: { scene: "bench", set: { Lin: +L10EST_M33.toFixed(1) }, press: ["ff", "submit"], wait: 1 } },
    { id: "pick", robot: true, text: ["AGV：逐个候选算 e、Y、当量动载荷和寿命，选满足 20 000 h 且 C 最小的那个，提交。", "AGV: for each candidate find e, Y, the equivalent load and life; choose the one meeting 20,000 h with the smallest C and submit."],
      demo: { scene: "robot", set: { k: BEST_M33 }, press: ["submit"], wait: 1 } },
    { id: "km", text: ["电动车：算 95% 可靠度下的寿命（千公里），提交（相差 5% 以内）。", "E-bike: compute the 95% reliability life in thousand km and submit (within 5%)."],
      demo: { scene: "life", set: { kmin: Math.round(KM_M33 / 1000) }, press: ["submit"], wait: 1 } },
  ],
  think: ["同一批轴承寿命为什么差这么多？L10 的“10”是什么意思？载荷加倍，球轴承寿命变成多少？为什么 AGV 的轴向力不能忽略？", "Why do bearings from one batch differ so much? What does the 10 in L10 mean? If the load doubles, what happens to ball-bearing life? Why can the AGV's axial force not be ignored?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p, sc = api.scene;
    if (id === "start" && sc === "bench") { st_M33.t = 0; api.running = true; }
    if (id === "ff" && sc === "bench") { st_M33.t = Math.max(...LIFE_M33) + 1; api.running = false; }
    if (id === "submit") {
      if (sc === "bench") { if (st_M33.t < Math.max(...LIFE_M33)) { s.msg = api.T("先跑完全部 20 套。", "Run all twenty first."); return; }
        if (Math.abs(p.Lin / L10EST_M33 - 1) <= 0.1) { api.done("l10"); s.msg = api.T(`对了：L10 ≈ ${L10EST_M33.toFixed(1)} h，额定 ${RATED_M33.toFixed(1)} h。`, `Correct: L10 ≈ ${L10EST_M33.toFixed(1)} h; rating ${RATED_M33.toFixed(1)} h.`); } else s.msg = api.T("不对：F = (i − 0.3)/(n + 0.4)，在 F = 10% 处插值。", "Not quite: F = (i − 0.3)/(n + 0.4); interpolate at F = 10%."); }
      if (sc === "robot") { const r = agv_M33(p.k); st_M33.tried.push(p.k);
        if (p.k === BEST_M33) { api.done("pick"); s.msg = api.T(`对了：${r.nm}，寿命 ${r.Lh.toFixed(0)} h。`, `Correct: ${r.nm}, ${r.Lh.toFixed(0)} h.`); } else s.msg = r.Lh < AGV_M33.need ? api.T("寿命不够。", "Life too short.") : api.T("够了，但有 C 更小也够用的。", "Enough, but a smaller C also works."); }
      if (sc === "life") { if (Math.abs(p.kmin * 1000 / KM_M33 - 1) <= 0.05) { api.done("km"); s.msg = api.T(`对了：约 ${(KM_M33 / 1000).toFixed(0)} 千公里。`, `Correct: about ${(KM_M33 / 1000).toFixed(0)} thousand km.`); } else s.msg = api.T("不对：L = a1(C/P)³·10⁶ 转 × πD。", "Not quite: L = a1(C/P)³·10⁶ rev × πD."); }
    }
  },
  update(dt, api) { st_M33.t += dt * 60; if (st_M33.t > Math.max(...LIFE_M33)) api.stop(); },
  results(api) {
    const o = {};
    if (api.scene === "bench") [...LIFE_M33].sort((a, b) => a - b).forEach((v, i) => { o[`t${i + 1}`] = st_M33.t >= v ? v.toFixed(1) : ""; o[`F${i + 1}`] = ((i + 1 - 0.3) / 20.4 * 100).toFixed(1); });
    if (api.scene === "robot") [0, 1, 2, 3, 4].forEach((k) => { const r = agv_M33(k); o[`n${k + 1}`] = r.nm; o[`C${k + 1}`] = r.C.toFixed(1); o[`P${k + 1}`] = r.P.toFixed(2); o[`L${k + 1}`] = r.Lh.toFixed(0); });
    return o;
  },
  readouts(api, s) {
    const p = api.p, f = api.fmt, rows = [];
    if (api.scene === "bench") { const done = LIFE_M33.filter((v) => v <= st_M33.t).length; rows.push([["试验时间", "Test time"], `${f(Math.min(st_M33.t, Math.max(...LIFE_M33)), 1)} h`], [["已失效", "Failed"], `${done} / 20`], [["已失效的时间 / h", "Failure times / h"], LIFE_M33.filter((v) => v <= st_M33.t).join(" ") || "—"]); }
    else if (api.scene === "robot") { const r = agv_M33(p.k); rows.push([["型号 C / C0", "Type C / C0"], `${r.nm}  ${r.C} / ${r.C0} kN（示例值）`], [["Fa/C0 → e、Y", "Fa/C0 → e, Y"], `${f(AGV_M33.Fa / r.C0, 3)} → ${f(r.e, 3)}、${f(r.Y, 2)}`], [["Fa/Fr", "Fa/Fr"], f(AGV_M33.Fa / AGV_M33.Fr, 3)]); }
    else rows.push([["C / P", "C / P"], `${BIKE_M33.C} / ${BIKE_M33.P} kN`], [["车轮直径", "Wheel diameter"], `${BIKE_M33.D} m`]);
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api) {
    const { w, h } = api, css = api.css, sc = api.scene;
    if (sc === "bench") {
      const T = Math.max(...LIFE_M33) * 1.05;
      for (let i = 0; i < 20; i++) { const y = h * 0.08 + i * h * 0.04, L = LIFE_M33[i], run = Math.min(st_M33.t, L);
        api.label(`#${i + 1}`, w * 0.05, y + 9, css("--muted"), 10, "right");
        api.rect(w * 0.06, y, run / T * w * 0.5, h * 0.028, st_M33.t >= L ? css("--red") : css("--accent"), null, 2); }
      api.label(api.T("红：已失效", "red: failed"), w * 0.06, h * 0.93, css("--muted"), 11);
      const fails = [...LIFE_M33].filter((v) => v <= st_M33.t).sort((a, b) => a - b);
      const o = api.plot(w * 0.66, h * 0.1, w * 0.3, h * 0.7, [{ pts: [] }], { xmin: 0, xmax: T, ymin: 0, ymax: 100, xlabel: "t / h", ylabel: "F / %" });
      fails.forEach((v, i) => api.circle(o.X(v), o.Y((i + 1 - 0.3) / 20.4 * 100), 3.5, css("--red")));
      return;
    }
    const cx = w * 0.4, cy = h * 0.5, R = Math.min(w, h) * 0.28;
    api.circle(cx, cy, R, "#eceff1", css("--ink")); api.circle(cx, cy, R * 0.55, css("--panel"), css("--ink"));
    for (let k = 0; k < 9; k++) { const a = k * 2 * Math.PI / 9; api.circle(cx + R * 0.775 * Math.cos(a), cy + R * 0.775 * Math.sin(a), R * 0.17, "#b0bec5", css("--ink")); }
    if (sc === "robot") { api.arrow(cx, cy - R * 1.5, cx, cy - R * 1.02, css("--red"), 3); api.label("Fr 2.4 kN", cx + 8, cy - R * 1.3, css("--red"), 12); api.arrow(cx - R * 1.6, cy, cx - R * 1.05, cy, css("--accent"), 3); api.label("Fa 0.9 kN", cx - R * 1.6, cy - 8, css("--accent"), 12); }
  },
});
