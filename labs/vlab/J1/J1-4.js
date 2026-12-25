// J1-4 拉伸法测杨氏模量：钢丝 + 光杠杆 + 望远镜标尺（第 207 轮新写；《大学物理》实验 14.5 是拉伸试验机，方法不同）。
// 钢丝长 L = 0.800 m、直径 d = 0.600 mm（千分尺已测，给出）；光杠杆臂长 b = 70.0 mm；镜面到标尺 D = 1.500 m。
// 每加 1 kg，钢丝伸长 ΔL = mgL/(EA)，望远镜里标尺读数变化 Δn = 2DΔL/b。读数读到 0.01 cm，带 ±0.02 cm 以内的误差（同一状态读数相同）；
// 卸载时读数比加载时略大（钢丝的弹性后效，约 0.03 cm），所以要取加、卸两次的平均，再用逐差法。
// 真值（学生不知道）：钢丝 E = 1.98×10¹¹ Pa；黄铜丝（生活例子，同尺寸）E = 1.05×10¹¹ Pa。
const L_J14 = 0.800, DW_J14 = 0.600e-3, B_J14 = 0.0700, DS_J14 = 1.500, G_J14 = 9.80, N0_J14 = 2.00;
const E_J14 = { steel: 1.98e11, brass: 1.05e11 };
const A_J14 = Math.PI * DW_J14 * DW_J14 / 4;
function h_J14(a) { const x = Math.sin(a * 63.71 + 4.1) * 43758.5453; return x - Math.floor(x); }
const read_J14 = (sc, kg, down) => {                     // 望远镜读数（cm）
  const dn = 2 * DS_J14 * (kg * G_J14 * L_J14 / (E_J14[sc] * A_J14)) / B_J14 * 100;
  return Math.round((N0_J14 + dn + (down ? 0.03 : 0) + (h_J14(kg * 3 + (down ? 17 : 0) + (sc === "brass" ? 40 : 0)) - 0.5) * 0.04) * 100) / 100;
};
const rec_J14 = { steel: { up: {}, down: {} }, brass: { up: {}, down: {} } };
const full_J14 = (sc) => [0, 1, 2, 3, 4, 5, 6, 7].every((k) => rec_J14[sc].up[k] != null && rec_J14[sc].down[k] != null);
const Eby_J14 = (sc) => {                                   // 逐差法：Δn₄ = 平均[(n₄−n₀)…(n₇−n₃)]，对应 4 kg
  const r = rec_J14[sc], n = (k) => (r.up[k] + r.down[k]) / 2;
  const dn4 = ((n(4) - n(0)) + (n(5) - n(1)) + (n(6) - n(2)) + (n(7) - n(3))) / 4 / 100;
  return 8 * 4 * G_J14 * L_J14 * DS_J14 / (Math.PI * DW_J14 * DW_J14 * B_J14 * dn4);
};

WQ.lab({
  title: ["J1-4 拉伸法测杨氏模量（光杠杆）", "J1-4 Young's modulus by stretching (optical lever)"],
  goal: ["用光杠杆把钢丝的微小伸长放大成标尺读数的变化，加载、卸载各读一遍，用逐差法处理数据，求出杨氏模量。",
         "Use an optical lever to magnify a wire's tiny stretch into a scale reading, read it while loading and unloading, process the data by successive differences and find Young's modulus."],
  scenes: [
    { id: "steel", robot: true, name: ["钢丝", "Steel wire"],
      problem: { title: ["机器人问题：腱绳驱动手指的钢丝会伸长多少", "Robot problem: how far does a tendon-driven finger's steel wire stretch"],
                 text: ["腱绳驱动的机器人手指用细钢丝拉动指节。钢丝受力会伸长，指尖位置就会偏。要算伸长，先要知道钢丝的杨氏模量。用光杠杆法测一根 0.6 mm 钢丝。",
                        "A tendon-driven robot finger pulls its joints with a thin steel wire. Under load the wire stretches and the fingertip drifts. To compute the stretch you need the wire's Young's modulus: measure a 0.6 mm steel wire with an optical lever."] } },
    { id: "brass", name: ["黄铜丝", "Brass wire"],
      problem: { title: ["生活中的例子：琴弦为什么会“跑音”", "Everyday example: why strings go out of tune"],
                 text: ["琴弦被拉紧后会慢慢伸长，音调就降了。换一根同样粗细的黄铜丝，测它的杨氏模量，和钢丝比一比。",
                        "A tight string slowly stretches and the pitch drops. Swap in a brass wire of the same size, measure its Young's modulus and compare with steel."] } },
  ],
  params: [
    { id: "kg", name: ["砝码（每个 1 kg）", "Weights (1 kg each)"], min: 0, max: 7, step: 1, value: 0, unit: "kg", digits: 0 },
    { id: "Ehat", name: ["你算出的 E", "Your E"], min: 0, max: 3, step: 0.01, value: 0, unit: "×10¹¹ Pa", digits: 2 },
  ],
  buttons: [{ id: "rec", name: ["记录读数", "Record reading"], primary: true }, { id: "sweep", name: ["加卸一遍并记录", "Load, unload and record"] },
            { id: "clear", name: ["清空记录", "Clear records"] }, { id: "submit", name: ["提交", "Submit"] }],
  tasks: [
    { id: "data", robot: true, text: ["钢丝：从 0 加到 7 kg 再卸到 0，每个状态都记录读数（16 个）。", "Steel: load from 0 to 7 kg and back to 0, recording the reading at every step (16 readings)."],
      demo: { scene: "steel", press: ["clear", "sweep"], wait: 1 } },
    { id: "E", robot: true, text: ["钢丝：取加、卸平均，用逐差法求 Δn（对应 4 kg），算出 E，调到“你算出的 E”后提交（相差 3% 以内）。", "Steel: average loading and unloading, get Δn for 4 kg by successive differences, compute E, set it and submit (within 3%)."],
      demo: { scene: "steel", set: { Ehat: 1.98 }, press: ["submit"], wait: 1 } },
    { id: "brass", text: ["黄铜丝：同样测出 E 并提交（相差 3% 以内）。", "Brass: measure E the same way and submit (within 3%)."],
      demo: { scene: "brass", set: { Ehat: 1.05 }, press: ["clear", "sweep", "submit"], wait: 1 } },
  ],
  think: ["光杠杆把伸长放大了多少倍（2D/b）？逐差法比用相邻两次读数相减好在哪里？测钢丝直径时为什么要在不同位置、不同方向多测几次？",
          "By what factor does the optical lever magnify the stretch (2D/b)? Why are successive differences better than subtracting neighbouring readings? Why measure the wire's diameter at several places and directions?"],

  reset(api, s) { s.msg = s.msg || ""; s.dir = s.dir || "up"; },
  change(api, s, pid) { if (pid === "kg") { s.dir = api.p.kg < (s.lastKg ?? 0) ? "down" : api.p.kg === 7 ? "down" : "up"; s.lastKg = api.p.kg; } },
  action(id, api, s) {
    const sc = api.scene, r = rec_J14[sc];
    if (id === "clear") { r.up = {}; r.down = {}; s.msg = ""; s.dir = "up"; s.lastKg = 0; }
    if (id === "rec") {
      const down = s.dir === "down" && api.p.kg < 7, kg = api.p.kg;
      if (down) r.down[kg] = read_J14(sc, kg, true); else { r.up[kg] = read_J14(sc, kg, false); if (kg === 7) r.down[7] = r.up[7]; }
      s.msg = api.T(`已记录 ${kg} kg（${down ? "卸载" : "加载"}）`, `Recorded ${kg} kg (${down ? "unloading" : "loading"})`);
    }
    if (id === "sweep") {
      for (let k = 0; k <= 7; k++) r.up[k] = read_J14(sc, k, false);
      for (let k = 7; k >= 0; k--) r.down[k] = k === 7 ? r.up[7] : read_J14(sc, k, true);
      s.msg = api.T("已加载到 7 kg 再卸到 0，16 个读数都记下了。", "Loaded to 7 kg and back; all 16 readings recorded.");
    }
    if (full_J14(sc) && sc === "steel") api.done("data");
    if (id === "submit") {
      if (!full_J14(sc)) { s.msg = api.T("要先把加载、卸载的读数都记全。", "Record every loading and unloading reading first."); return; }
      const ok = Math.abs(api.p.Ehat * 1e11 / E_J14[sc] - 1) <= 0.03;
      if (ok) { api.done(sc === "steel" ? "E" : "brass"); s.msg = api.T(`对了。按你的数据，逐差法得 E = ${api.fmt(Eby_J14(sc) / 1e11, 3)}×10¹¹ Pa。`, `Correct. From your data, E = ${api.fmt(Eby_J14(sc) / 1e11, 3)}×10¹¹ Pa.`); }
      else s.msg = api.T("不对：E = 8FLD/(πd²bΔn)，F 是 4 kg 砝码的重力，Δn 用米。", "Not quite: E = 8FLD/(πd²bΔn), F the weight of 4 kg, Δn in metres.");
    }
  },
  results(api) {
    const r = rec_J14[api.scene], out = {};
    for (let k = 0; k <= 7; k++) { out[`u${k}`] = r.up[k] == null ? "" : r.up[k].toFixed(2); out[`d${k}`] = r.down[k] == null ? "" : r.down[k].toFixed(2); }
    return out;
  },
  readouts(api, s) {
    const f = api.fmt, sc = api.scene, r = rec_J14[sc];
    const cnt = Object.keys(r.up).length + Object.keys(r.down).length;
    const rows = [[["望远镜读数", "Telescope reading"], f(read_J14(sc, api.p.kg, s.dir === "down" && api.p.kg < 7), 2) + " cm"],
                  [["L / d / b / D", "L / d / b / D"], "800.0 mm / 0.600 mm / 70.0 mm / 1500 mm"],
                  [["已记录", "Recorded"], `${cnt} / 16`]];
    const line = (o) => [0, 1, 2, 3, 4, 5, 6, 7].map((k) => (o[k] == null ? "—" : o[k].toFixed(2))).join(" ");
    rows.push([["加载 n₀…n₇（cm）", "Loading n₀…n₇ (cm)"], line(r.up)]);
    rows.push([["卸载 n₀…n₇（cm）", "Unloading n₀…n₇ (cm)"], line(r.down)]);
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api, s) {
    const { w, h } = api, css = api.css, sc = api.scene;
    const n = read_J14(sc, api.p.kg, s.dir === "down" && api.p.kg < 7);
    // 左：支架、钢丝、砝码、光杠杆
    const x = w * 0.18, top = h * 0.08, bot = h * 0.62;
    api.rect(x - 60, top - 10, 120, 10, css("--ink"));
    api.line(x, top, x, bot, sc === "steel" ? "#78909c" : "#c9a227", 2);
    api.rect(x - 40, bot - 70, 80, 8, css("--panel"), css("--ink"));                       // 平台
    api.rect(x - 8, bot - 20, 16, 20, css("--muted"));                                        // 夹头
    for (let k = 0; k < api.p.kg; k++) api.rect(x - 22, bot + 6 + k * 10, 44, 8, css("--amber"), css("--ink"), 2);
    api.line(x + 10, bot - 66, x + 70, bot - 66, css("--ink"), 2);                            // 光杠杆
    api.rect(x + 66, bot - 96, 6, 34, "#90caf9", css("--ink"));                               // 镜子
    api.label(api.T("光杠杆", "optical lever"), x + 30, bot - 106, css("--muted"), 11, "center");
    // 中：望远镜与标尺（示意）
    api.rect(w * 0.42, bot - 92, 90, 18, css("--panel"), css("--ink"), 4);
    api.line(w * 0.42 + 90, bot - 106, w * 0.42 + 90, bot - 40, css("--ink"), 2);
    api.label(api.T("望远镜 + 标尺，距镜面 1.50 m", "telescope + scale, 1.50 m from the mirror"), w * 0.42, bot - 116, css("--muted"), 11);
    // 右：望远镜视野
    const cx = w * 0.8, cy = h * 0.4, R = Math.min(w * 0.16, h * 0.3);
    api.circle(cx, cy, R, "#f7f9fa", css("--ink"));
    const px = R / 1.2;                                                                     // 视野里 1 cm 的像素
    for (let mm = Math.floor((n - 1.3) * 10); mm <= Math.ceil((n + 1.3) * 10); mm++) {
      const y = cy + (mm / 10 - n) * px;
      if (Math.abs(y - cy) > R - 6) continue;
      const len = mm % 10 === 0 ? 34 : mm % 5 === 0 ? 24 : 14;
      api.line(cx - R * 0.15, y, cx - R * 0.15 + len, y, css("--ink"), 1.4);
      if (mm % 10 === 0) api.label(String(mm / 10), cx - R * 0.15 + 40, y + 4, css("--ink"), 13);
    }
    api.line(cx - R + 8, cy, cx + R - 8, cy, css("--red"), 1.2);
    api.label(api.T("十字线对准的读数（cm）", "reading at the crosshair (cm)"), cx, cy + R + 18, css("--muted"), 11, "center");
    api.label(`${api.p.kg} kg · ${s.dir === "down" && api.p.kg < 7 ? api.T("卸载", "unloading") : api.T("加载", "loading")}`, 12, 18, css("--muted"), 13);
  },
});
