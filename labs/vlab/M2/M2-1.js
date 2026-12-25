// M2-1 机构运动简图测绘（第 207 轮新写；对标“机构陈列柜”）。
// 看机构动起来，数活动构件 n、低副 P_L、高副 P_H，判断局部自由度 F′，用平面机构自由度公式 F = 3n − 2P_L − P_H − F′ 算自由度，与原动件数比较。
// 三个机构：机器人平行夹爪（曲柄驱动两个滑块手指）n = 5、P_L = 7、P_H = 0、F = 1；
// 牛头刨床主运动（曲柄—滑块—导杆—连杆—滑枕）n = 5、P_L = 7、P_H = 0、F = 1；
// 内燃机（曲柄滑块 + 齿轮 + 滚子凸轮配气）n = 6、P_L = 7、P_H = 2、F′ = 1（滚子）、F = 1，也可以把滚子与推杆看成一体：n = 5、P_L = 6、P_H = 2、F′ = 0。
const MECH_M21 = {
  grip: { F: 1, ok: [[5, 7, 0, 0]] },
  shaper: { F: 1, ok: [[5, 7, 0, 0]] },
  engine: { F: 1, ok: [[6, 7, 2, 1], [5, 6, 2, 0]] },
};
const done_M21 = {};

WQ.lab({
  title: ["M2-1 机构运动简图测绘", "M2-1 Kinematic sketches and degrees of freedom"],
  goal: ["观察机构运动，分清构件和运动副，数出活动构件和运动副，判断局部自由度，算出自由度并和原动件数比较。",
         "Watch mechanisms move, tell links from joints, count moving links and pairs, spot local freedoms, compute the mobility and compare it with the number of drivers."],
  scenes: [
    { id: "grip", robot: true, name: ["机器人平行夹爪", "Robot parallel gripper"],
      problem: { title: ["机器人问题：一个舵机怎么让两根手指一起动", "Robot problem: how one servo moves two fingers"],
                 text: ["平行夹爪里只有一个舵机。舵机带一根双头曲柄，两根连杆分别推两个滑块手指在导轨上开合。数一数，这个机构的自由度是不是 1？",
                        "A parallel gripper has a single servo. It turns a two-ended crank; two rods push two sliding fingers along a rail. Count: is the mobility 1?"] } },
    { id: "shaper", name: ["牛头刨床", "Shaping machine"],
      problem: { title: ["机构陈列柜：牛头刨床的主运动", "Mechanism cabinet: the main motion of a shaper"],
                 text: ["曲柄匀速转，曲柄销上的滑块在导杆的槽里滑，导杆摆动，经连杆带滑枕（刀架）往复运动，回程快。", "The crank turns steadily, a block on the crank pin slides in the slotted lever, the lever swings and drives the ram through a link, with a fast return."] } },
    { id: "engine", name: ["内燃机", "Engine"],
      problem: { title: ["生活中的例子：汽车发动机", "Everyday example: a car engine"],
                 text: ["活塞—连杆—曲轴组成曲柄滑块机构；曲轴通过一对齿轮带凸轮轴，凸轮推滚子从动件开气门。", "Piston, connecting rod and crankshaft form a slider-crank; a gear pair drives the camshaft, whose cam pushes a roller follower to open the valve."] } },
  ],
  params: [
    { id: "n", name: ["活动构件数 n", "Moving links n"], min: 1, max: 10, step: 1, value: 1, unit: "", digits: 0 },
    { id: "PL", name: ["低副数 P_L（转动副、移动副）", "Lower pairs P_L (revolute, prismatic)"], min: 0, max: 15, step: 1, value: 0, unit: "", digits: 0 },
    { id: "PH", name: ["高副数 P_H（齿轮、凸轮接触）", "Higher pairs P_H (gear, cam contact)"], min: 0, max: 5, step: 1, value: 0, unit: "", digits: 0 },
    { id: "Fl", name: ["局部自由度 F′", "Local freedoms F′"], min: 0, max: 2, step: 1, value: 0, unit: "", digits: 0 },
  ],
  buttons: [{ id: "start", name: ["动起来", "Run"], primary: true }, { id: "reset", name: ["停", "Stop"] }, { id: "label", name: ["给构件编号", "Number the links"] }, { id: "submit", name: ["提交", "Submit"] }],
  tasks: [
    { id: "grip", robot: true, text: ["平行夹爪：数 n、P_L、P_H，算 F 并提交。注意：曲柄两头各连一根连杆，是两个转动副。", "Gripper: count n, P_L, P_H, compute F and submit. Note: each end of the crank carries a rod, which makes two revolute pairs."],
      demo: { scene: "grip", set: { n: 5, PL: 7, PH: 0, Fl: 0 }, press: ["submit"], wait: 1 } },
    { id: "shaper", text: ["牛头刨床：数清构件和运动副（滑块与导杆之间是移动副），算 F 并提交。", "Shaper: count links and pairs (block and lever form a prismatic pair), compute F and submit."],
      demo: { scene: "shaper", set: { n: 5, PL: 7, PH: 0, Fl: 0 }, press: ["submit"], wait: 1 } },
    { id: "engine", text: ["内燃机：齿轮啮合、凸轮与滚子接触都是高副；滚子绕自身转动不影响气门运动，是局部自由度。算 F 并提交。", "Engine: the gear mesh and the cam–roller contact are higher pairs; the roller spinning on its pin does not affect the valve, a local freedom. Compute F and submit."],
      demo: { scene: "engine", set: { n: 6, PL: 7, PH: 2, Fl: 1 }, press: ["submit"], wait: 1 } },
  ],
  think: ["自由度等于原动件数时机构运动确定；小于、大于时各会怎样？复合铰链（三个构件在一处铰接）要算几个转动副？", "With mobility equal to the number of drivers the motion is determined; what happens if it is smaller or larger? How many revolute pairs does a compound hinge (three links at one pin) count as?"],

  reset(api, s) { s.t = s.t || 0; s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  update(dt, api, s) { s.t += dt; },
  action(id, api, s) {
    if (id === "label") { s.lab = !s.lab; return; }
    if (id !== "submit") return;
    const { n, PL, PH, Fl } = api.p, M = MECH_M21[api.scene], F = 3 * n - 2 * PL - PH - Fl;
    if (M.ok.some((q) => q[0] === n && q[1] === PL && q[2] === PH && q[3] === Fl)) { api.done(api.scene); done_M21[api.scene] = true; s.msg = api.T(`对了：F = ${F}，等于原动件数 1，运动确定。`, `Correct: F = ${F}, equal to the single driver, so the motion is determined.`); }
    else if (F === M.F) s.msg = api.T(`F = ${F} 碰巧对了，但构件或运动副数得不对，再数一遍（点“给构件编号”）。`, `F = ${F} happens to be right, but the counts are not; count again (press “Number the links”).`);
    else s.msg = api.T(`你算出 F = ${F}，可这个机构只有一个原动件却能确定地动——再数一遍。`, `You get F = ${F}, yet the mechanism moves determinately with one driver. Count again.`);
  },
  results(api) { const { n, PL, PH, Fl } = api.p; return { n, PL, PH, Fl, F: 3 * n - 2 * PL - PH - Fl }; },
  readouts(api, s) {
    const { n, PL, PH, Fl } = api.p;
    const rows = [[["原动件数", "Drivers"], "1"], [["F = 3n − 2P_L − P_H − F′", "F = 3n − 2P_L − P_H − F′"], `3×${n} − 2×${PL} − ${PH} − ${Fl} = ${3 * n - 2 * PL - PH - Fl}`]];
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api, s) {
    const { w, h } = api, css = api.css, t = s.t || 0, lab = !!s.lab;
    const bar = (a, b, col, wd = 6) => api.line(a[0], a[1], b[0], b[1], col, wd);
    const pin = (p) => api.circle(p[0], p[1], 5, css("--panel"), css("--ink"));
    const fix = (p) => { api.line(p[0] - 12, p[1] + 14, p[0] + 12, p[1] + 14, css("--ink"), 2); for (let i = -12; i < 12; i += 6) api.line(p[0] + i, p[1] + 14, p[0] + i - 5, p[1] + 20, css("--ink"), 1); api.line(p[0], p[1], p[0] - 6, p[1] + 14, css("--ink"), 1.5); api.line(p[0], p[1], p[0] + 6, p[1] + 14, css("--ink"), 1.5); };
    const tag = (p, n) => { if (lab) { api.circle(p[0], p[1], 10, "#fff3cd", css("--ink")); api.label(String(n), p[0], p[1] + 4, css("--ink"), 11, "center"); } };
    const C = ["#c62828", "#1565c0", "#2e7d32", "#6a1b9a", "#ef6c00", "#00838f"];
    if (api.scene === "grip") {
      const yR = h * 0.7, O = [w * 0.5, h * 0.4], r = h * 0.1, th = 0.5 * Math.sin(t * 1.5) + Math.PI / 2 + 0.6;
      const B1 = [O[0] + r * Math.cos(th), O[1] - r * Math.sin(th)], B2 = [O[0] - r * Math.cos(th), O[1] + r * Math.sin(th)];
      const L = Math.hypot(w * 0.22, yR - O[1]);
      const xs = (B, sg) => B[0] + sg * Math.sqrt(Math.max(0, L * L - (B[1] - yR) ** 2));
      const S1 = [xs(B1, -1), yR], S2 = [xs(B2, 1), yR];
      api.rect(w * 0.06, yR + 14, w * 0.88, 8, "#eceff1", css("--ink"), 2);
      api.label(api.T("导轨（机架）", "rail (frame)"), w * 0.08, yR + 40, css("--muted"), 11);
      [[S1, C[3]], [S2, C[4]]].forEach(([S, col]) => { api.rect(S[0] - 20, S[1] - 14, 40, 28, col, css("--ink"), 3); api.rect(S[0] - 6, S[1] - 14 - h * 0.5, 12, h * 0.5, col, css("--ink"), 2); });
      bar(B1, S1, C[1]); bar(B2, S2, C[2]); bar(B1, B2, C[0], 8);
      [O, B1, B2, S1, S2].forEach(pin); fix(O);
      tag([O[0] + 18, O[1] - 4], 1); tag([(B1[0] + S1[0]) / 2, (B1[1] + S1[1]) / 2 - 14], 2); tag([(B2[0] + S2[0]) / 2, (B2[1] + S2[1]) / 2 - 14], 3); tag([S1[0] - 22, S1[1] - h * 0.4], 4); tag([S2[0] + 22, S2[1] - h * 0.4], 5);
      api.label(api.T("舵机（曲柄 1 装在舵机轴上）", "servo (crank 1 on its shaft)"), O[0], O[1] + r + 34, css("--muted"), 11, "center");
    } else if (api.scene === "shaper") {
      const O = [w * 0.4, h * 0.9], Cc = [w * 0.4, h * 0.64], r = h * 0.12, ph = t * 1.5;
      const P = [Cc[0] + r * Math.cos(ph), Cc[1] - r * Math.sin(ph)], ang = Math.atan2(O[1] - P[1], P[0] - O[0]);
      const Ll = h * 0.62, T = [O[0] + Ll * Math.cos(ang), O[1] - Ll * Math.sin(ang)];
      const yRam = h * 0.16, Lk = h * 0.2, R = [T[0] + Math.sqrt(Math.max(0, Lk * Lk - (T[1] - yRam) ** 2)), yRam];
      api.rect(w * 0.05, yRam - 22, w * 0.9, 6, "#eceff1", css("--ink"), 2);
      api.circle(Cc[0], Cc[1], r, null, css("--line")); bar(O, T, C[2], 10); bar(Cc, P, C[0]);
      const ctx = api.ctx; ctx.save(); ctx.translate(P[0], P[1]); ctx.rotate(-ang); ctx.fillStyle = C[1]; ctx.fillRect(-16, -9, 32, 18); ctx.restore();
      bar(T, R, C[3]); api.rect(R[0] - 50, R[1] - 14, 100, 28, C[4], css("--ink"), 3);
      [O, Cc, P, T, R].forEach(pin); fix(O); fix(Cc);
      tag([Cc[0] + 20, Cc[1] + 16], 1); tag([P[0] + 22, P[1] - 16], 2); tag([(O[0] + T[0]) / 2 - 20, (O[1] + T[1]) / 2 + 30], 3); tag([(T[0] + R[0]) / 2, (T[1] + R[1]) / 2 + 18], 4); tag([R[0] + 62, R[1]], 5);
      api.label(api.T("滑枕（刀架）", "ram (tool head)"), R[0], R[1] - 30, css("--muted"), 11, "center");
    } else {
      const r = h * 0.08, O = [w * 0.28, h * 0.8], L = h * 0.32, ph = t * 1.5;
      const B = [O[0] + r * Math.cos(ph), O[1] - r * Math.sin(ph)], Pp = [O[0], B[1] - Math.sqrt(L * L - (B[0] - O[0]) ** 2)];
      api.rect(O[0] - 34, h * 0.1, 6, h * 0.5, "#eceff1", css("--ink"), 1); api.rect(O[0] + 28, h * 0.1, 6, h * 0.5, "#eceff1", css("--ink"), 1);
      const g1 = r * 1.3, g2 = r * 2.6, G = [O[0] + g1 + g2, O[1]], psi = -ph / 2;
      api.circle(O[0], O[1], g1, "rgba(198,40,40,0.08)", C[0]); api.circle(G[0], G[1], g2, "rgba(106,27,154,0.06)", C[3]);
      bar(O, B, C[0]); bar(B, Pp, C[1]); api.rect(Pp[0] - 26, Pp[1] - 30, 52, 40, C[2], css("--ink"), 4);
      const prof = []; for (let u = 0; u < 2 * Math.PI; u += 0.03) { const x = r * 0.8 * Math.cos(u), y = r * 0.4 + r * 1.2 * Math.sin(u); prof.push([x * Math.cos(psi) - y * Math.sin(psi), x * Math.sin(psi) + y * Math.cos(psi)]); }
      const ctx = api.ctx; ctx.beginPath(); prof.forEach(([x, y], k) => (k ? ctx.lineTo(G[0] + x, G[1] - y) : ctx.moveTo(G[0] + x, G[1] - y))); ctx.closePath(); ctx.fillStyle = "#ce93d8"; ctx.fill(); ctx.strokeStyle = css("--ink"); ctx.stroke();
      const rho = r * 0.3; let H = 0; prof.forEach(([x, y]) => { if (Math.abs(x) <= rho) H = Math.max(H, y + Math.sqrt(rho * rho - x * x)); });
      const roll = [G[0], G[1] - H];
      api.line(roll[0], roll[1], roll[0], h * 0.04, C[5], 8); api.circle(roll[0], roll[1], rho, C[4], css("--ink"));
      api.rect(roll[0] - 14, h * 0.2, 4, h * 0.14, "#eceff1", css("--ink"), 1); api.rect(roll[0] + 10, h * 0.2, 4, h * 0.14, "#eceff1", css("--ink"), 1);
      [O, B, Pp, G, roll].forEach(pin); fix(O); fix(G);
      tag([O[0] - 22, O[1] + 4], 1); tag([(B[0] + Pp[0]) / 2 + 16, (B[1] + Pp[1]) / 2], 2); tag([Pp[0] + 38, Pp[1] - 10], 3); tag([G[0] + g2 * 0.7, G[1] + g2 * 0.5], 4); tag([roll[0] + rho + 14, roll[1]], 5); tag([roll[0] + 18, h * 0.12], 6);
      api.label(api.T("曲轴 + 小齿轮", "crank + small gear"), O[0], O[1] + g1 + 16, css("--muted"), 11, "center");
      api.label(api.T("凸轮 + 大齿轮", "cam + large gear"), G[0] + g2 + 6, G[1] + g2 * 0.6, css("--muted"), 11, "left");
    }
    if (lab) api.label(api.T("黄圈：活动构件编号（机架不编号）", "yellow: moving links (the frame is not numbered)"), 12, 20, css("--muted"), 11);
  },
});
