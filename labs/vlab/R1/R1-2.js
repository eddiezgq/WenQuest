// R1-2 自由度与工作空间（验证性，第 207 轮新写；第二部分取自《机器人学》1.6）。
// 自由度（格鲁伯—库茨巴赫）：平面 M = 3(n − 1) − 2j₁ − j₂（j₁ 低副、j₂ 高副）；空间 M = 6(n − 1) − Σ(6 − fᵢ)，n 含机架，fᵢ 为第 i 个运动副的自由度。
// 平面 2R 臂（q1 整周，|q2| ≤ q2max）：工作空间是圆环，r_max = l1 + l2，r_min = √(l1² + l2² + 2l1l2·cos q2max)（q2max = 180° 时为 |l1 − l2|），面积 π(r_max² − r_min²)。
// 机器人：SCARA 臂要覆盖桌面区域 x 0.25～0.55 m、y −0.30～0.30 m，q2 限位 ±150°，l1、l2 每 0.05 m 一档，求总臂长最短的方案。
const MECH_R12 = [
  { zh: "平面四杆机构", en: "Planar four-bar", planar: true, n: 4, j: "4 个转动副", je: "4 revolute", M: 3 * 3 - 2 * 4 },
  { zh: "平面五杆机构", en: "Planar five-bar", planar: true, n: 5, j: "5 个转动副", je: "5 revolute", M: 3 * 4 - 2 * 5 },
  { zh: "曲柄滑块", en: "Slider-crank", planar: true, n: 4, j: "3 个转动副 + 1 个移动副", je: "3 revolute + 1 prismatic", M: 3 * 3 - 2 * 4 },
  { zh: "空间 6R 串联臂", en: "Spatial 6R serial arm", planar: false, n: 7, j: "6 个转动副（f = 1）", je: "6 revolute (f = 1)", M: 6 * 6 - 6 * 5 },
  { zh: "Stewart 六自由度平台", en: "Stewart platform", planar: false, n: 14, j: "6 个虎克铰（f = 2）+ 6 个移动副（f = 1）+ 6 个球铰（f = 3）", je: "6 universal (f = 2) + 6 prismatic (f = 1) + 6 spherical (f = 3)", M: 6 * 13 - (6 * 4 + 6 * 5 + 6 * 3) },
];
const rmin_R12 = (l1, l2, lim) => Math.sqrt(Math.max(0, l1 * l1 + l2 * l2 + 2 * l1 * l2 * Math.cos(lim * Math.PI / 180)));
const area_R12 = (l1, l2, lim) => Math.PI * ((l1 + l2) ** 2 - rmin_R12(l1, l2, lim) ** 2);
const AREA0_R12 = area_R12(0.4, 0.3, 180);
const TBL_R12 = { x0: 0.25, x1: 0.55, y0: -0.3, y1: 0.3, lim: 150 };
const covers_R12 = (l1, l2) => { const rmax = l1 + l2, rmn = rmin_R12(l1, l2, TBL_R12.lim); for (let x = TBL_R12.x0; x <= TBL_R12.x1 + 1e-9; x += 0.01) for (let y = TBL_R12.y0; y <= TBL_R12.y1 + 1e-9; y += 0.01) { const r = Math.hypot(x, y); if (r > rmax + 1e-9 || r < rmn - 1e-9) return false; } return true; };
const BEST_R12 = (() => { let b = null; for (let a = 0.1; a <= 0.6 + 1e-9; a += 0.05) for (let c = 0.1; c <= 0.6 + 1e-9; c += 0.05) { const l1 = Math.round(a * 100) / 100, l2 = Math.round(c * 100) / 100; if (covers_R12(l1, l2) && (!b || l1 + l2 < b.s - 1e-9)) b = { l1, l2, s: l1 + l2 }; } return b; })();

WQ.lab({
  title: ["R1-2 自由度与工作空间", "R1-2 Degrees of freedom and workspace"],
  goal: ["用格鲁伯—库茨巴赫公式算五种机构的自由度；看平面 2R 臂的工作空间圆环怎样随臂长和关节限位变化并算面积；给 SCARA 定两段臂长，让它刚好够到整个桌面区域。",
         "Compute the mobility of five mechanisms with the Grübler–Kutzbach formula; see how a planar 2R arm's annular workspace changes with link lengths and joint limits and compute its area; choose a SCARA's two link lengths so it just reaches a whole table area."],
  scenes: [
    { id: "bench", name: ["机构的自由度", "Mobility of mechanisms"], hide: ["l1", "l2", "lim", "area"],
      problem: { title: ["实验台：一个机构要几个电机才动得起来", "Test rig: how many motors does a mechanism need?"],
                 text: ["逐一选五种机构，数构件数 n（含机架）和运动副，按公式算自由度 M。M 就是要独立驱动的输入个数。", "Select the five mechanisms in turn, count the links n (including the frame) and the joints, and compute the mobility M by the formula. M is the number of independent inputs to drive."] } },
    { id: "ws", name: ["2R 臂的工作空间", "Workspace of a 2R arm"], hide: ["mech", "M"],
      problem: { title: ["实验台：两段臂能够到哪里", "Test rig: where can two links reach?"],
                 text: ["改两段臂长和第 2 关节的限位，看工作空间圆环。l1 = 0.4 m、l2 = 0.3 m、第 2 关节能转满 ±180° 时，面积多大？", "Change the link lengths and joint 2's limit and watch the annulus. With l1 = 0.4 m, l2 = 0.3 m and joint 2 free to ±180°, what is the area?"] } },
    { id: "robot", robot: true, name: ["SCARA 覆盖桌面", "SCARA covering a table"], hide: ["mech", "M", "lim", "area"],
      problem: { title: ["机器人问题：SCARA 要够到料盘的四个角", "Robot problem: the SCARA must reach every corner of the tray area"],
                 text: ["桌面工作区 x 0.25～0.55 m、y −0.30～0.30 m（灰色），第 2 关节限位 ±150°。两段臂各取多长（0.05 m 一档），总长最短又能覆盖整个区域？", "The table area is x 0.25–0.55 m, y −0.30–0.30 m (grey), joint 2 limited to ±150°. What link lengths (0.05 m steps) cover all of it with the shortest total?"] } },
  ],
  params: [
    { id: "mech", name: ["机构：0 四杆 / 1 五杆 / 2 曲柄滑块 / 3 6R 臂 / 4 Stewart", "Mechanism: 0 four-bar / 1 five-bar / 2 slider-crank / 3 6R arm / 4 Stewart"], min: 0, max: 4, step: 1, value: 0, unit: "", digits: 0 },
    { id: "M", name: ["你算出的自由度 M", "Your mobility M"], min: -3, max: 12, step: 1, value: 0, unit: "", digits: 0 },
    { id: "l1", name: ["臂长 l1", "Link l1"], min: 0.1, max: 0.6, step: 0.05, value: 0.4, unit: "m", digits: 2 },
    { id: "l2", name: ["臂长 l2", "Link l2"], min: 0.1, max: 0.6, step: 0.05, value: 0.3, unit: "m", digits: 2 },
    { id: "lim", name: ["第 2 关节限位 ±", "Joint 2 limit ±"], min: 60, max: 180, step: 5, value: 180, unit: "°", digits: 0 },
    { id: "area", name: ["你算出的工作空间面积", "Your workspace area"], min: 0, max: 4, step: 0.001, value: 0, unit: "m²", digits: 3 },
  ],
  buttons: [{ id: "msub", name: ["提交自由度", "Submit mobility"], primary: true }, { id: "asub", name: ["提交面积", "Submit area"] }, { id: "lsub", name: ["提交臂长", "Submit lengths"] }],
  tasks: [
    { id: "fb", text: ["四杆机构：算自由度，提交。", "Four-bar: compute the mobility and submit."], demo: { scene: "bench", set: { mech: 0, M: MECH_R12[0].M }, press: ["msub"], wait: 1 } },
    { id: "st", text: ["Stewart 平台：算自由度，提交。它和 6R 串联臂自由度一样，结构有什么不同？", "Stewart platform: compute the mobility and submit. It has the same mobility as a 6R arm: how does its structure differ?"], demo: { scene: "bench", set: { mech: 4, M: MECH_R12[4].M }, press: ["msub"], wait: 1 } },
    { id: "area", text: ["2R 臂：l1 = 0.4、l2 = 0.3 m、限位 ±180°，算工作空间面积，提交（差 1% 以内）。再把限位改成 ±90°，面积变多少？", "2R arm: with l1 = 0.4, l2 = 0.3 m and ±180°, compute the area and submit (within 1%). Then set ±90°: how does it change?"],
      demo: { scene: "ws", set: { l1: 0.4, l2: 0.3, lim: 180, area: +AREA0_R12.toFixed(3) }, press: ["asub"], wait: 1 } },
    { id: "scara", robot: true, text: ["SCARA：找出覆盖整个桌面区域、总臂长最短的 l1、l2，提交。", "SCARA: find l1 and l2 covering the whole table area with the shortest total, and submit."],
      demo: { scene: "robot", set: { l1: BEST_R12.l1, l2: BEST_R12.l2 }, press: ["lsub"], wait: 1 } },
  ],
  think: ["为什么人的手臂 7 个自由度、手却能在不动肩膀时转动肘部？Delta 用公式算出来常常不对，为什么（冗余约束）？SCARA 的 l1、l2 相等有什么好处？", "Why can a human arm with 7 DOF swing its elbow while the hand stays still? Why does the formula often give the wrong answer for a Delta (redundant constraints)? What is gained when a SCARA's l1 and l2 are equal?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p, sc = api.scene;
    if (id === "msub" && sc === "bench") { const m = MECH_R12[p.mech]; if (p.M === m.M) { if (p.mech === 0) api.done("fb"); if (p.mech === 4) api.done("st"); s.msg = api.T(`对了：${m.zh} M = ${m.M}。`, `Correct: ${m.en} M = ${m.M}.`); } else s.msg = api.T(m.planar ? "不对：M = 3(n − 1) − 2j₁ − j₂，n 含机架。" : "不对：M = 6(n − 1) − Σ(6 − fᵢ)，n 含机架。", m.planar ? "Not right: M = 3(n − 1) − 2j₁ − j₂, n includes the frame." : "Not right: M = 6(n − 1) − Σ(6 − fᵢ), n includes the frame."); }
    if (id === "asub" && sc === "ws") { if (p.l1 !== 0.4 || p.l2 !== 0.3 || p.lim !== 180) { s.msg = api.T("先设 l1 = 0.4、l2 = 0.3、限位 ±180°。", "Set l1 = 0.4, l2 = 0.3, ±180° first."); return; } if (Math.abs(p.area / AREA0_R12 - 1) <= 0.01) { api.done("area"); s.msg = api.T(`对了：π[(l1 + l2)² − (l1 − l2)²] = ${AREA0_R12.toFixed(3)} m²。`, `Correct: π[(l1 + l2)² − (l1 − l2)²] = ${AREA0_R12.toFixed(3)} m².`); } else s.msg = api.T("不对：圆环面积 π(r_max² − r_min²)。", "Not right: annulus area π(r_max² − r_min²)."); }
    if (id === "lsub" && sc === "robot") { const ok = covers_R12(p.l1, p.l2); if (ok && Math.abs(p.l1 + p.l2 - BEST_R12.s) < 1e-9) { api.done("scara"); s.msg = api.T(`对了：l1 = ${p.l1}、l2 = ${p.l2} m，总长 ${BEST_R12.s.toFixed(2)} m。`, `Correct: l1 = ${p.l1}, l2 = ${p.l2} m, total ${BEST_R12.s.toFixed(2)} m.`); } else s.msg = ok ? api.T("能覆盖，但总长还能更短。", "It covers, but the total could be shorter.") : api.T("有地方够不到（太远或离基座太近）。", "Some points are out of reach (too far or too close to the base)."); }
  },
  results(api) { const p = api.p, o = { l1: String(p.l1), l2: String(p.l2), lim: String(p.lim), rmin: rmin_R12(p.l1, p.l2, p.lim).toFixed(3), rmax: (p.l1 + p.l2).toFixed(2), A: area_R12(p.l1, p.l2, p.lim).toFixed(3), A0: AREA0_R12.toFixed(3), bl1: String(BEST_R12.l1), bl2: String(BEST_R12.l2) };
    MECH_R12.forEach((m, i) => { o["n" + (i + 1)] = String(m.n); o["m" + (i + 1)] = String(m.M); }); return o; },
  readouts(api, s) {
    const p = api.p, sc = api.scene, f = api.fmt, rows = [];
    if (sc === "bench") { const m = MECH_R12[p.mech]; rows.push([["构件数 n（含机架）", "Links n (incl. frame)"], String(m.n)], [["运动副", "Joints"], api.T(m.j, m.je)], [["公式", "Formula"], m.planar ? api.T("平面", "planar") + " M = 3(n − 1) − 2j₁ − j₂" : api.T("空间", "spatial") + " M = 6(n − 1) − Σ(6 − fᵢ)"]); }
    if (sc !== "bench") { const lim = sc === "robot" ? TBL_R12.lim : p.lim; rows.push([["r_min / r_max", "r_min / r_max"], `${f(rmin_R12(p.l1, p.l2, lim), 3)} / ${f(p.l1 + p.l2, 2)} m`], [["工作空间面积", "Workspace area"], `${f(area_R12(p.l1, p.l2, lim), 3)} m²`]); if (sc === "robot") rows.push([["覆盖整个区域", "Covers the whole area"], covers_R12(p.l1, p.l2) ? api.T("是", "yes") : api.T("否", "no")]); }
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api) {
    const { w, h } = api, css = api.css, p = api.p, sc = api.scene, ctx = api.ctx, ink = css("--ink");
    if (sc === "bench") { const k = p.mech, cx = w * 0.5, cy = h * 0.55, S = Math.min(w, h) * 0.28, J = (x, y) => { api.circle(x, y, 6, css("--panel") || "#fff", ink); };
      const gnd = (x, y) => { api.line(x - 14, y + 10, x + 14, y + 10, ink, 2); for (let i = -12; i <= 12; i += 6) api.line(x + i, y + 10, x + i - 5, y + 16, ink, 1); api.line(x, y, x - 8, y + 10, ink, 1.5); api.line(x, y, x + 8, y + 10, ink, 1.5); };
      if (k === 0 || k === 1 || k === 2) { const A = [cx - S, cy], D = [cx + S * (k === 1 ? 1.3 : 1), cy], B = [cx - S * 0.7, cy - S * 0.7], C = [cx + S * 0.6, cy - S * 0.9];
        gnd(...A); if (k !== 2) gnd(...D);
        if (k === 0) { api.line(...A, ...B, ink, 4); api.line(...B, ...C, ink, 4); api.line(...C, ...D, ink, 4); [A, B, C, D].forEach((q) => J(...q)); }
        if (k === 1) { const E = [cx + S * 1.0, cy - S * 0.5]; api.line(...A, ...B, ink, 4); api.line(...B, ...C, ink, 4); api.line(...C, ...E, ink, 4); api.line(...E, ...D, ink, 4); [A, B, C, E, D].forEach((q) => J(...q)); }
        if (k === 2) { const Cs = [cx + S * 0.9, cy]; api.line(...A, ...B, ink, 4); api.line(...B, ...Cs, ink, 4); api.rect(Cs[0] - 20, cy - 12, 40, 24, "#90a4ae", ink); api.line(cx - S * 0.2, cy + 13, cx + S * 1.6, cy + 13, ink, 2); [A, B, Cs].forEach((q) => J(...q)); } }
      if (k === 3) { let x = cx - S * 0.8, y = cy + S * 0.5; gnd(x, y); const pts = [[0, -0.5], [0.5, -0.4], [0.5, 0.1], [0.35, -0.3], [0.2, -0.1], [0.15, 0.05]]; pts.forEach((d, i) => { const nx = x + d[0] * S, ny = y + d[1] * S; api.line(x, y, nx, ny, ink, 5 - i * 0.5); J(x, y); x = nx; y = ny; }); }
      if (k === 4) { const base = [], plat = []; for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + (i % 2 ? 0.25 : -0.25); base.push([cx + S * Math.cos(a), cy + S * 0.25 * Math.sin(a) + S * 0.4]); const b = i * Math.PI / 3 + Math.PI / 6 + (i % 2 ? 0.3 : -0.3); plat.push([cx + S * 0.6 * Math.cos(b), cy + S * 0.15 * Math.sin(b) - S * 0.4]); }
        ctx.fillStyle = "rgba(144,164,174,0.5)"; ctx.beginPath(); base.forEach((q, i) => (i ? ctx.lineTo(...q) : ctx.moveTo(...q))); ctx.closePath(); ctx.fill(); ctx.beginPath(); plat.forEach((q, i) => (i ? ctx.lineTo(...q) : ctx.moveTo(...q))); ctx.closePath(); ctx.fill();
        for (let i = 0; i < 6; i++) { const t = plat[(i + (i % 2 ? 0 : 5)) % 6]; api.line(...base[i], ...t, ink, 3); api.circle(...base[i], 4, "#1e88e5"); api.circle(...t, 4, "#e53935"); } }
      api.label(api.T(MECH_R12[k].zh, MECH_R12[k].en), w * 0.5, h * 0.1, ink, 15, "center"); return; }
    const lim = sc === "robot" ? TBL_R12.lim : p.lim, O = [w * (sc === "robot" ? 0.3 : 0.5), h * 0.5], S = Math.min(w * 0.4, h * 0.4) / 1.2, rM = (p.l1 + p.l2) * S, rm = rmin_R12(p.l1, p.l2, lim) * S;
    ctx.beginPath(); ctx.arc(O[0], O[1], rM, 0, Math.PI * 2); ctx.arc(O[0], O[1], rm, 0, Math.PI * 2, true); ctx.fillStyle = "rgba(30,136,229,0.18)"; ctx.fill("evenodd"); ctx.strokeStyle = "#1e88e5"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(O[0], O[1], rM, 0, 7); ctx.stroke(); ctx.beginPath(); ctx.arc(O[0], O[1], rm, 0, 7); ctx.stroke();
    if (sc === "robot") { const X = (x) => O[0] + x * S, Y = (y) => O[1] - y * S; api.rect(X(TBL_R12.x0), Y(TBL_R12.y1), (TBL_R12.x1 - TBL_R12.x0) * S, (TBL_R12.y1 - TBL_R12.y0) * S, covers_R12(p.l1, p.l2) ? "rgba(46,160,67,0.35)" : "rgba(120,120,120,0.35)", ink); }
    const q1 = 0.5, q2 = Math.min(lim, 100) * Math.PI / 180, E = [O[0] + p.l1 * S * Math.cos(q1), O[1] - p.l1 * S * Math.sin(q1)], T = [E[0] + p.l2 * S * Math.cos(q1 + q2), E[1] - p.l2 * S * Math.sin(q1 + q2)];
    api.line(...O, ...E, ink, 6); api.line(...E, ...T, ink, 4); api.circle(...O, 7, "#fff", ink); api.circle(...E, 6, "#fff", ink); api.circle(...T, 4, css("--red"));
    api.label(`r_max = ${(p.l1 + p.l2).toFixed(2)} m   r_min = ${rmin_R12(p.l1, p.l2, lim).toFixed(3)} m`, w * 0.05, h * 0.06, css("--muted"), 12);
  },
});
