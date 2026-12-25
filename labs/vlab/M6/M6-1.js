// M6-1 车刀几何角度测量（第 207 轮新写）。对标刀具角度测量仪：把车刀放在基面上，量角仪的指针分别贴主切削刃、副切削刃、前刀面、后刀面。
// 三个视图：基面 Pr 里量主偏角 κr、副偏角 κr'；正交平面 Po 里量前角 γo、后角 αo；切削平面 Ps 里量刃倾角 λs。指针贴合（差 ≤ 0.5°）时读数即该角。
// 楔角 βo = 90° − γo − αo，刀尖角 εr = 180° − κr − κr'。刀具角度为示例刀具（常见取值范围内）。
const TOOLS_M61 = {
  bench: { zh: "45° 外圆车刀", en: "45° turning tool", kr: 45, kr2: 45, go: 10, ao: 6, ls: -5 },
  A: { zh: "刀 A（93° 精车刀）", en: "Tool A (93° finishing)", kr: 93, kr2: 5, go: 15, ao: 8, ls: 0 },
  B: { zh: "刀 B（45° 车刀）", en: "Tool B (45°)", kr: 45, kr2: 45, go: 12, ao: 7, ls: -3 },
  plane: { zh: "木工刨刀", en: "Plane blade", kr: 90, kr2: 90, go: 45, ao: 20, ls: 0 },
};
const ANG_M61 = [["kr", "主偏角 κr", "Major cutting-edge angle κr", 0], ["kr2", "副偏角 κr'", "Minor cutting-edge angle κr'", 0], ["go", "前角 γo", "Rake angle γo", 1], ["ao", "后角 αo", "Clearance angle αo", 1], ["ls", "刃倾角 λs", "Inclination angle λs", 2]];
const VIEW_M61 = [["基面 Pr", "Reference plane Pr"], ["正交平面 Po", "Orthogonal plane Po"], ["切削平面 Ps", "Cutting-edge plane Ps"]];
const tool_M61 = (sc, p) => (sc === "robot" ? (p.tool ? "B" : "A") : sc === "life" ? "plane" : "bench");
const meas_M61 = {};                                   // meas[toolKey][angleKey] = reading
const got_M61 = (t, k) => meas_M61[t] && meas_M61[t][k] != null && Math.abs(meas_M61[t][k] - TOOLS_M61[t][k]) <= 0.5;

WQ.lab({
  title: ["M6-1 车刀几何角度测量", "M6-1 Measuring the angles of a turning tool"],
  goal: ["用量角仪在三个参考平面里量车刀的主偏角、副偏角、前角、后角、刃倾角，理解各角的定义和作用；按加工要求选刀。",
         "Measure a turning tool's major and minor edge angles, rake, clearance and inclination in the three reference planes with a protractor; understand what each angle does; choose a tool for a job."],
  scenes: [
    { id: "bench", name: ["刀具角度测量仪", "Tool-angle protractor"], hide: ["tool", "bin"],
      problem: { title: ["实验台：量一把 45° 外圆车刀", "Test rig: measure a 45° turning tool"],
                 text: ["车刀平放在量角台上。选要量的角，视图会切换到相应的参考平面；转动量角仪指针，让它贴合刀刃或刀面，读数并记录。", "The tool lies on the protractor table. Choose an angle and the view switches to its reference plane; turn the pointer until it lies along the edge or face, then read and record."] } },
    { id: "robot", robot: true, name: ["精车机器人关节细长轴选刀", "Tool for a slender robot-joint shaft"], hide: ["bin"],
      problem: { title: ["机器人问题：细长轴车出来中间粗", "Robot problem: a slender shaft comes out fat in the middle"],
                 text: ["精车机器人关节的细长输出轴，工件被径向力顶弯，车出来中间粗、有振纹。手边两把刀 A、B，量出主偏角，选径向力（背向力）小的那把。", "Finishing a slender robot-joint shaft, the radial force bends the work so the middle comes out fat with chatter. Measure the major edge angles of tools A and B and choose the one giving the smaller radial (passive) force."] } },
    { id: "life", name: ["木工刨刀", "Woodworking plane blade"], hide: ["tool"],
      problem: { title: ["生活中的例子：刨子也是一把“车刀”", "Everyday example: a plane is a cutting tool too"],
                 text: ["刨刀斜装在刨床上。量出它的前角和后角，算楔角。楔角太小刃口容易崩，太大刨起来费力。", "The blade sits at an angle in the plane. Measure its rake and clearance and compute the wedge angle: too small and the edge chips, too large and planing is hard work."] } },
  ],
  params: [
    { id: "tool", name: ["量哪把刀：0 刀 A / 1 刀 B", "Tool: 0 A / 1 B"], min: 0, max: 1, step: 1, value: 0, unit: "", digits: 0 },
    { id: "ang", name: ["要量的角：0 κr / 1 κr' / 2 γo / 3 αo / 4 λs", "Angle: 0 κr / 1 κr' / 2 γo / 3 αo / 4 λs"], min: 0, max: 4, step: 1, value: 0, unit: "", digits: 0 },
    { id: "phi", name: ["量角仪指针", "Protractor pointer"], min: -20, max: 120, step: 0.5, value: 0, unit: "°", digits: 1 },
    { id: "bin", name: ["你算出的楔角 βo", "Your wedge angle βo"], min: 0, max: 90, step: 0.5, value: 0, unit: "°", digits: 1 },
  ],
  buttons: [{ id: "rec", name: ["记录读数", "Record reading"], primary: true }, { id: "pickA", name: ["选刀 A", "Choose A"] }, { id: "pickB", name: ["选刀 B", "Choose B"] }, { id: "submit", name: ["提交楔角", "Submit wedge angle"] }],
  tasks: [
    { id: "pr", text: ["实验台：在基面里量主偏角和副偏角（指针贴合后记录），算刀尖角。", "Rig: in the reference plane measure κr and κr' (record when the pointer lies along the edge) and compute the nose angle."],
      demo: { scene: "bench", set: {}, press: [], steps: [{ set: { ang: 0, phi: 45 }, press: ["rec"] }, { set: { ang: 1, phi: 45 }, press: ["rec"] }], wait: 1 } },
    { id: "po", text: ["实验台：在正交平面里量前角、后角，在切削平面里量刃倾角。", "Rig: measure rake and clearance in the orthogonal plane and inclination in the cutting-edge plane."],
      demo: { scene: "bench", set: {}, press: [], steps: [{ set: { ang: 2, phi: 10 }, press: ["rec"] }, { set: { ang: 3, phi: 6 }, press: ["rec"] }, { set: { ang: 4, phi: -5 }, press: ["rec"] }], wait: 1 } },
    { id: "pick", robot: true, text: ["细长轴：两把刀都量出主偏角，按背向力 Fp ≈ F·cosκr 的关系选刀。", "Slender shaft: measure κr on both tools and choose by Fp ≈ F·cos κr."],
      demo: { scene: "robot", set: {}, press: [], steps: [{ set: { tool: 0, ang: 0, phi: 93 }, press: ["rec"] }, { set: { tool: 1, ang: 0, phi: 45 }, press: ["rec", "pickA"] }], wait: 1 } },
    { id: "wedge", text: ["刨刀：量前角、后角，算楔角提交（相差 0.5° 以内）。", "Plane blade: measure rake and clearance, compute the wedge angle and submit (within 0.5°)."],
      demo: { scene: "life", set: {}, press: [], steps: [{ set: { ang: 2, phi: 45 }, press: ["rec"] }, { set: { ang: 3, phi: 20 }, press: ["rec"] }, { set: { bin: 25 }, press: ["submit"] }], wait: 1 } },
  ],
  think: ["前角大有什么好处和坏处？加工铝合金和淬硬钢该怎样选前角？刃倾角为负时切屑流向哪里、刀尖为什么更结实？", "What are the pros and cons of a large rake angle? How should rake differ for aluminium and hardened steel? With negative inclination, where does the chip flow, and why is the tip stronger?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p, sc = api.scene, t = tool_M61(sc, p), a = ANG_M61[p.ang];
    if (id === "rec") {
      if (sc === "life" && (a[0] === "kr" || a[0] === "kr2" || a[0] === "ls")) { s.msg = api.T("刨刀只量前角和后角。", "For the plane blade measure only rake and clearance."); return; }
      (meas_M61[t] = meas_M61[t] || {})[a[0]] = p.phi;
      const ok = Math.abs(p.phi - TOOLS_M61[t][a[0]]) <= 0.5;
      s.msg = ok ? api.T(`记下 ${a[1]} = ${p.phi}°`, `Recorded ${a[2]} = ${p.phi}°`) : api.T("指针没贴合，读数不准，再调。", "The pointer is not on the line; adjust and record again.");
      if (got_M61("bench", "kr") && got_M61("bench", "kr2")) api.done("pr");
      if (got_M61("bench", "go") && got_M61("bench", "ao") && got_M61("bench", "ls")) api.done("po");
    }
    if ((id === "pickA" || id === "pickB") && sc === "robot") {
      if (!(got_M61("A", "kr") && got_M61("B", "kr"))) { s.msg = api.T("先把两把刀的主偏角都量准。", "Measure both tools' κr first."); return; }
      if (id === "pickA") { api.done("pick"); s.msg = api.T("对了：κr = 93° 时 cosκr ≈ −0.05，背向力很小。", "Correct: at κr = 93°, cos κr ≈ −0.05, so the passive force is tiny."); } else s.msg = api.T("不对：κr = 45° 时背向力约是主切削力的 0.7 倍。", "No: at 45° the passive force is about 0.7 of the main force.");
    }
    if (id === "submit" && sc === "life") {
      if (!(got_M61("plane", "go") && got_M61("plane", "ao"))) { s.msg = api.T("先量准前角和后角。", "Measure rake and clearance first."); return; }
      if (Math.abs(p.bin - 25) <= 0.5) { api.done("wedge"); s.msg = api.T("对了：βo = 90° − 45° − 20° = 25°。", "Correct: βo = 90° − 45° − 20° = 25°."); } else s.msg = api.T("不对：βo = 90° − γo − αo。", "Not quite: βo = 90° − γo − αo.");
    }
  },
  results(api) { const o = {}; ["bench", "A", "B", "plane"].forEach((t) => ANG_M61.forEach(([k]) => { const v = meas_M61[t] && meas_M61[t][k]; o[`${t}_${k}`] = v == null ? "" : v.toFixed(1); })); return o; },
  readouts(api, s) {
    const p = api.p, sc = api.scene, t = tool_M61(sc, p), a = ANG_M61[p.ang], rows = [[["刀具", "Tool"], api.T(TOOLS_M61[t].zh, TOOLS_M61[t].en)], [["视图", "View"], api.T(...VIEW_M61[a[3]])], [["量角仪读数", "Reading"], `${api.fmt(p.phi, 1)}°`]];
    const got = ANG_M61.filter(([k]) => meas_M61[t] && meas_M61[t][k] != null).map(([k, zh, en]) => `${api.T(zh, en)} ${meas_M61[t][k]}°`).join("  ");
    rows.push([["已记录", "Recorded"], got || "—"]);
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api) {
    const { w, h } = api, css = api.css, p = api.p, sc = api.scene, t = tool_M61(sc, p), T = TOOLS_M61[t], a = ANG_M61[p.ang], R = Math.min(w, h) * 0.38;
    const cx = w * 0.45, cy = a[3] === 0 ? h * 0.25 : h * 0.4, rad = (d) => d * Math.PI / 180;
    const ray = (deg, len, col, wd) => api.line(cx, cy, cx + len * Math.cos(rad(deg)), cy - len * Math.sin(rad(deg)), col, wd);
    const poly = (pts, fill) => { const c = api.ctx; c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(cx + x, cy - y) : c.moveTo(cx + x, cy - y))); c.closePath(); c.fillStyle = fill; c.fill(); c.strokeStyle = css("--ink"); c.stroke(); };
    const dir = (deg, L) => [L * Math.cos(rad(deg)), L * Math.sin(rad(deg))];
    let ref = 0, sgn = 1;
    if (a[3] === 0) {                                     // 基面：工件在上，刀尖朝上，进给向左
      api.rect(w * 0.05, cy - 70, w * 0.8, 50, "#eceff1", css("--muted"), 4); api.label(api.T("工件", "workpiece"), w * 0.06, cy - 50, css("--muted"), 11);
      poly([[0, 0], dir(180 + T.kr, R * 0.8), [dir(180 + T.kr, R * 0.8)[0], -R * 1.4], [dir(-T.kr2, R * 0.6)[0] + 40, -R * 1.4], dir(-T.kr2, R * 0.6)], "#b0bec5");
      api.arrow(cx - 20, cy - 10, cx - 90, cy - 10, css("--accent"), 2); api.label(api.T("进给", "feed"), cx - 90, cy - 16, css("--accent"), 11);
      if (a[0] === "kr") { ref = 180; sgn = 1; } else { ref = 0; sgn = -1; }
    } else if (a[3] === 1) {                              // 正交平面：刀体在左，后刀面朝右
      poly([[0, 0], dir(180 + T.go, R), [-R, -R * 1.2], dir(270 - T.ao, R * 1.2)], "#b0bec5");
      api.line(cx - R * 1.1, cy, cx + R * 0.4, cy, css("--muted"), 1); api.line(cx, cy - R * 0.4, cx, cy + R * 1.2, css("--muted"), 1);
      api.label(api.T("基面", "Pr"), cx + R * 0.42, cy + 4, css("--muted"), 11); api.label(api.T("切削平面", "Ps"), cx + 6, cy + R * 1.2, css("--muted"), 11);
      api.label(api.T("前刀面", "rake face"), cx - R * 0.9, cy - 8 + R * 0.9 * Math.tan(rad(T.go)), css("--muted"), 11);
      if (a[0] === "go") { ref = 180; sgn = 1; } else { ref = 270; sgn = -1; }
    } else {                                               // 切削平面：看主切削刃
      poly([[0, 0], dir(T.ls === 0 ? 0 : -T.ls, R * 1.2), [R * 1.2, -R * 0.8], [0, -R * 0.8]], "#b0bec5");
      api.line(cx - R * 0.2, cy, cx + R * 1.4, cy, css("--muted"), 1); api.label(api.T("基面", "Pr"), cx + R * 1.42, cy + 4, css("--muted"), 11);
      api.label(api.T("刀尖", "tip"), cx - 30, cy - 6, css("--muted"), 11);
      ref = 0; sgn = 1;
    }
    if (a[3] === 2) ray(p.phi === 0 ? 0 : -p.phi, R * 1.3, css("--red"), 2); else ray(ref + sgn * p.phi, R * 1.3, css("--red"), 2);
    api.circle(cx, cy, 5, css("--red"));
    const ok = Math.abs(p.phi - T[a[0]]) <= 0.5;
    api.label(api.T(`${a[1]}：指针${ok ? "已贴合" : "未贴合"}`, `${a[2]}: pointer ${ok ? "aligned" : "not aligned"}`), w * 0.04, h * 0.95, ok ? "#2e7d32" : css("--muted"), 12);
  },
});
