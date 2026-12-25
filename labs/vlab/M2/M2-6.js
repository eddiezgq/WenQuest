// M2-6 刚性转子动平衡（第 207 轮新写；对标仪器“动平衡机”）。
// 刚性转子的不平衡可以等效到两个校正平面 I、II 上：U₁、U₂（g·mm，复数，相位从转子上的键相标记量起）。
// 两个轴承 A、B 的振动（复数，μm）与不平衡成线性关系：A = α_A1 U₁ + α_A2 U₂，B = α_B1 U₁ + α_B2 U₂（影响系数，学生不知道）。
// 影响系数法：先测原始振动；在平面 I 加试重测一次，取下，在平面 II 加试重再测一次；解出影响系数，再解出 U₁、U₂，校正质量 = −U/r。
// 读数：振幅读到 0.1 μm，相位读到 1°。
const ROTOR_M26 = {
  robot: { r: 50, T: 3, U: [[120, 35], [80, 210]], al: [[[0.40, -20], [0.12, -35]], [[0.10, -30], [0.35, -15]]] },
  life: { r: 190, T: 10, U: [[1710, 140], [950, 300]], al: [[[0.012, -25], [0.004, -40]], [[0.003, -35], [0.011, -20]]] },
};
const cp_M26 = (mag, deg) => [mag * Math.cos(deg * Math.PI / 180), mag * Math.sin(deg * Math.PI / 180)];
const cm_M26 = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const ca_M26 = (a, b) => [a[0] + b[0], a[1] + b[1]];
function vib_M26(sc, add1, add2) {             // add = [g, 度]，在校正半径上；返回 [[振幅, 相位], ...]（A、B）
  const R = ROTOR_M26[sc], U1 = ca_M26(cp_M26(...R.U[0]), cp_M26(add1[0] * R.r, add1[1])), U2 = ca_M26(cp_M26(...R.U[1]), cp_M26(add2[0] * R.r, add2[1]));
  return R.al.map((row) => {
    const v = ca_M26(cm_M26(cp_M26(...row[0]), U1), cm_M26(cp_M26(...row[1]), U2));
    const amp = Math.round(Math.hypot(...v) * 10) / 10, ph = ((Math.round(Math.atan2(v[1], v[0]) * 180 / Math.PI) % 360) + 360) % 360;
    return [amp, ph];
  });
}
const rec_M26 = { robot: {}, life: {} };

WQ.lab({
  title: ["M2-6 刚性转子动平衡", "M2-6 Dynamic balancing of a rigid rotor"],
  goal: ["用影响系数法给刚性转子做双面动平衡：测原始振动，分别在两个校正平面加试重，算出校正质量和方位，装上后把振动降到原来的 5% 以下。",
         "Balance a rigid rotor in two planes by the influence-coefficient method: measure the original vibration, add a trial mass in each correction plane in turn, compute the correction masses and angles, and bring the vibration below 5% of the original."],
  scenes: [
    { id: "robot", robot: true, name: ["电主轴转子", "Spindle rotor"],
      problem: { title: ["机器人问题：打磨机器人的电主轴振得厉害", "Robot problem: a grinding robot's spindle vibrates"],
                 text: ["打磨机器人末端的电主轴换了砂轮后振动大，工件表面出现振纹。主轴转子两端各有一个校正面（半径 50 mm，可以加配重螺钉），在平衡机上用两个轴承的振动来找配重。",
                        "After a wheel change, the grinding robot's spindle vibrates and leaves chatter marks. The rotor has a correction plane at each end (radius 50 mm, for balancing screws); find the weights from the vibration at the two bearings."] } },
    { id: "life", name: ["汽车轮胎动平衡", "Car tyre balancing"],
      problem: { title: ["生活中的例子：补胎后要做动平衡", "Everyday example: balancing a tyre after a repair"],
                 text: ["轮辋内、外两侧就是两个校正平面（半径 190 mm），平衡块卡在轮辋边上。不平衡的轮胎高速时方向盘抖。", "The inner and outer rim edges are the two correction planes (radius 190 mm), where clip-on weights go. An unbalanced tyre makes the steering wheel shake at speed."] } },
  ],
  params: [
    { id: "m1", name: ["平面 I 校正质量", "Plane I correction mass"], min: 0, max: 15, step: 0.1, value: 0, unit: "g", digits: 1 },
    { id: "t1", name: ["平面 I 校正方位", "Plane I correction angle"], min: 0, max: 359, step: 1, value: 0, unit: "°", digits: 0 },
    { id: "m2", name: ["平面 II 校正质量", "Plane II correction mass"], min: 0, max: 15, step: 0.1, value: 0, unit: "g", digits: 1 },
    { id: "t2", name: ["平面 II 校正方位", "Plane II correction angle"], min: 0, max: 359, step: 1, value: 0, unit: "°", digits: 0 },
  ],
  buttons: [{ id: "measure", name: ["装上校正质量，开机测振", "Fit the corrections and measure"], primary: true },
            { id: "sweep", name: ["原始 + 两次试重各测一次", "Original run + both trial runs"] }, { id: "clear", name: ["清空记录", "Clear records"] }],
  tasks: [
    { id: "trial", robot: true, text: ["电主轴：测原始振动，再在平面 I、平面 II 各加 3 g 试重（0° 方位）各测一次，记下三次的振幅和相位。", "Spindle: measure the original vibration, then with a 3 g trial mass at 0° in plane I and then in plane II, recording amplitude and phase three times."],
      demo: { scene: "robot", press: ["sweep"], wait: 1 } },
    { id: "bal", robot: true, text: ["电主轴：算出两个平面的校正质量和方位，装上后测振，A、B 两处都降到原来的 5% 以下。", "Spindle: compute both corrections, fit them and measure; both A and B must fall below 5% of the original."],
      demo: { scene: "robot", set: { m1: 2.4, t1: 215, m2: 1.6, t2: 30 }, press: ["measure"], wait: 1 } },
    { id: "tire", text: ["轮胎：同样做双面平衡，把振动降到原来的 5% 以下。", "Tyre: balance in two planes the same way, below 5% of the original."],
      demo: { scene: "life", set: { m1: 9.0, t1: 320, m2: 5.0, t2: 120 }, press: ["measure"], wait: 1 } },
  ],
  think: ["只在一个平面加配重，为什么一般平衡不了两个轴承？什么样的转子只做静平衡就够了？试重加多大合适？",
          "Why can't a weight in one plane usually balance both bearings? Which rotors need only static balancing? How large should the trial mass be?"],

  reset(api, s) { s.ang = 0; s.msg = s.msg || ""; },
  update(dt, api, s) { s.ang += dt * 6; },
  action(id, api, s) {
    const r = rec_M26[api.scene];
    if (id === "clear") { rec_M26[api.scene] = {}; s.msg = ""; return; }
    if (id === "sweep") { r.o = vib_M26(api.scene, [0, 0], [0, 0]); r.t1 = vib_M26(api.scene, [ROTOR_M26[api.scene].T, 0], [0, 0]); r.t2 = vib_M26(api.scene, [0, 0], [ROTOR_M26[api.scene].T, 0]); if (api.scene === "robot") api.done("trial"); s.msg = api.T("三次都测了。", "All three runs done."); }
    if (id === "measure") {
      const p = api.p, v = vib_M26(api.scene, [p.m1, p.t1], [p.m2, p.t2]), o = vib_M26(api.scene, [0, 0], [0, 0]);
      r.now = v;
      if (p.m1 === 0 && p.m2 === 0) { r.o = v; s.msg = api.T("这是原始振动。", "This is the original vibration."); return; }
      const ra = v[0][0] / o[0][0], rb = v[1][0] / o[1][0];
      if (ra <= 0.05 && rb <= 0.05) { api.done(api.scene === "robot" ? "bal" : "tire"); s.msg = api.T(`平衡好了：A 剩 ${(ra * 100).toFixed(1)}%，B 剩 ${(rb * 100).toFixed(1)}%。`, `Balanced: A ${(ra * 100).toFixed(1)}%, B ${(rb * 100).toFixed(1)}% remain.`); }
      else s.msg = api.T(`还不够：A 剩 ${(ra * 100).toFixed(0)}%，B 剩 ${(rb * 100).toFixed(0)}%。`, `Not yet: A ${(ra * 100).toFixed(0)}%, B ${(rb * 100).toFixed(0)}% remain.`);
    }
  },
  results(api) {
    const r = rec_M26[api.scene], out = {};
    [["o", r.o], ["t1", r.t1], ["t2", r.t2], ["n", r.now]].forEach(([k, v]) => { if (v) { out[`${k}Aa`] = v[0][0].toFixed(1); out[`${k}Ap`] = v[0][1]; out[`${k}Ba`] = v[1][0].toFixed(1); out[`${k}Bp`] = v[1][1]; } });
    return out;
  },
  readouts(api, s) {
    const r = rec_M26[api.scene], f = (v) => (v ? `A ${v[0][0].toFixed(1)} μm ∠${v[0][1]}°，B ${v[1][0].toFixed(1)} μm ∠${v[1][1]}°` : "—");
    const rows = [[["校正半径 / 试重", "Correction radius / trial mass"], `${ROTOR_M26[api.scene].r} mm / ${ROTOR_M26[api.scene].T} g ∠0°`],
                  [["原始", "Original"], f(r.o)], [["平面 I 加试重", "Trial in plane I"], f(r.t1)], [["平面 II 加试重", "Trial in plane II"], f(r.t2)], [["装上校正后", "With corrections"], f(r.now)]];
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api, s) {
    const { w, h } = api, css = api.css, r = rec_M26[api.scene], p = api.p;
    // 侧视：转子、两个校正平面、两个轴承
    const y = h * 0.3, x0 = w * 0.06, x1 = w * 0.56, life = api.scene === "life";
    api.line(x0, y, x1, y, css("--ink"), 6);
    const discs = life ? [[x0 + (x1 - x0) * 0.42, 70], [x0 + (x1 - x0) * 0.58, 70]] : [[x0 + (x1 - x0) * 0.3, 46], [x0 + (x1 - x0) * 0.7, 46]];
    if (life) api.rect(discs[0][0], y - 70, discs[1][0] - discs[0][0], 140, "#455a64", css("--ink"), 10);
    discs.forEach(([x, R], i) => { api.rect(x - 5, y - R, 10, 2 * R, "#b0bec5", css("--ink"), 2); api.label(i ? "II" : "I", x, y - R - 8, css("--ink"), 13, "center"); });
    [[x0 + 14, "A"], [x1 - 14, "B"]].forEach(([x, n]) => { api.rect(x - 12, y + 6, 24, 22, css("--panel"), css("--ink"), 3); api.label(n, x, y + 44, css("--ink"), 13, "center"); });
    const shake = r.now || r.o;
    if (shake) [[x0 + 14, shake[0][0]], [x1 - 14, shake[1][0]]].forEach(([x, a]) => { const d = Math.min(18, a / 3); api.arrow(x - 24, y + 17, x - 24, y + 17 - d, css("--red")); api.arrow(x - 24, y + 17, x - 24, y + 17 + d, css("--red")); });
    // 极坐标图：A、B 的振动矢量
    [[0, "A"], [1, "B"]].forEach(([i, n]) => {
      const cx = w * (0.2 + 0.32 * i) + w * 0.02, cy = h * 0.74, R = Math.min(w * 0.13, h * 0.2);
      api.circle(cx, cy, R, null, css("--line")); api.line(cx - R, cy, cx + R, cy, css("--grid"), 1); api.line(cx, cy - R, cx, cy + R, css("--grid"), 1);
      api.label(api.T(`轴承 ${n} 振动矢量`, `bearing ${n} vibration`), cx, cy - R - 8, css("--muted"), 11, "center");
      const ref = r.o ? Math.max(...[r.o, r.t1, r.t2, r.now].filter(Boolean).map((v) => v[i][0])) : null;
      const draw = (v, col) => { if (!v || !ref) return; const a = v[i][0] / ref * R, t = v[i][1] * Math.PI / 180; api.arrow(cx, cy, cx + a * Math.cos(t), cy - a * Math.sin(t), col); };
      draw(r.o, css("--muted")); draw(r.t1, css("--accent")); draw(r.t2, "#2e7d32"); draw(r.now, css("--red"));
      if (i === 1) api.label(api.T("灰：原始  蓝：I 试重  绿：II 试重  红：校正后", "grey: original  blue: trial I  green: trial II  red: corrected"), w * 0.04, h - 8, css("--muted"), 11);
    });
    if (p.m1 || p.m2) api.label(api.T(`已装：I ${p.m1.toFixed(1)} g ∠${p.t1}°，II ${p.m2.toFixed(1)} g ∠${p.t2}°`, `fitted: I ${p.m1.toFixed(1)} g ∠${p.t1}°, II ${p.m2.toFixed(1)} g ∠${p.t2}°`), w * 0.6, y, css("--ink"), 12);
  },
});
