// R2-3 正运动学（验证性，第 207 轮新写；第二部分取自《机器人学》12.3，指数积公式与三维模型对照）。
// 平面 3R：x = l1c1 + l2c12 + l3c123，y = l1s1 + l2s12 + l3s123，φ = θ1 + θ2 + θ3（c12 = cos(θ1 + θ2)）。l = 0.40、0.30、0.10 m。
// SCARA（示例尺寸）：大臂 0.325 m、小臂 0.275 m，两臂所在平面高 0.35 m，丝杆下行 d3，工具长 0.05 m：x = l1c1 + l2c12，y = l1s1 + l2s12，z = 0.35 − d3 − 0.05。
// 生活：台灯，底座高 0.10 m，下臂 0.35 m（与水平面夹角 θ1），上臂 0.30 m（相对下臂转 θ2），灯头到桌面高度与伸出距离。
const D2R_R23 = Math.PI / 180;
const fk3_R23 = (q1, q2, q3, L) => { const a = q1 * D2R_R23, b = (q1 + q2) * D2R_R23, c = (q1 + q2 + q3) * D2R_R23; return { x: L[0] * Math.cos(a) + L[1] * Math.cos(b) + L[2] * Math.cos(c), y: L[0] * Math.sin(a) + L[1] * Math.sin(b) + L[2] * Math.sin(c), phi: q1 + q2 + q3 }; };
const L3_R23 = [0.4, 0.3, 0.1], SC_R23 = { l1: 0.325, l2: 0.275, z0: 0.35, tool: 0.05 };
const scara_R23 = (q1, q2, d3) => ({ x: SC_R23.l1 * Math.cos(q1 * D2R_R23) + SC_R23.l2 * Math.cos((q1 + q2) * D2R_R23), y: SC_R23.l1 * Math.sin(q1 * D2R_R23) + SC_R23.l2 * Math.sin((q1 + q2) * D2R_R23), z: SC_R23.z0 - d3 - SC_R23.tool });
const lamp_R23 = (q1, q2) => ({ x: 0.35 * Math.cos(q1 * D2R_R23) + 0.3 * Math.cos((q1 + q2) * D2R_R23), y: 0.1 + 0.35 * Math.sin(q1 * D2R_R23) + 0.3 * Math.sin((q1 + q2) * D2R_R23) });
const B0_R23 = fk3_R23(30, 45, -30, L3_R23), R0_R23 = scara_R23(-20, 70, 0.08), H0_R23 = lamp_R23(60, -100);

WQ.lab({
  title: ["R2-3 正运动学", "R2-3 Forward kinematics"],
  goal: ["由关节角手算平面 3R 臂末端的位置和姿态；按示教器上的关节读数算 SCARA 的 TCP 坐标；算台灯灯头的位置。第二部分用指数积公式算 UR5e 末端，和三维模型对照。",
         "Compute a planar 3R arm's end position and orientation from its joint angles by hand; compute a SCARA's TCP from the pendant's joint readings; find where a desk lamp's head is. Part 2 computes UR5e's end pose by the PoE formula and checks it against the 3D model."],
  scenes: [
    { id: "bench", name: ["平面 3R 臂", "Planar 3R arm"], hide: ["d3"],
      problem: { title: ["实验台：关节转多少，手到哪里", "Test rig: given the joint angles, where is the hand?"],
                 text: ["三段臂长 0.40、0.30、0.10 m。关节角 (30°, 45°, −30°) 时，末端的 x、y 和姿态角 φ 是多少？先手算，再提交核对。", "Links 0.40, 0.30, 0.10 m. At joint angles (30°, 45°, −30°), what are the end's x, y and orientation φ? Work it out by hand, then submit."] } },
    { id: "robot", robot: true, name: ["SCARA 的 TCP", "SCARA TCP"], hide: ["q3"],
      problem: { title: ["机器人问题：示教器只显示关节角，吸嘴在哪", "Robot problem: the pendant shows joint angles; where is the nozzle?"],
                 text: ["SCARA 示教器显示 J1 = −20°、J2 = 70°、J3（丝杆下行）= 0.08 m。大臂 0.325 m、小臂 0.275 m，臂平面高 0.35 m，吸嘴长 0.05 m。吸嘴在基座坐标系里的 x、y、z？", "The SCARA pendant shows J1 = −20°, J2 = 70°, J3 (screw down) = 0.08 m. Upper arm 0.325 m, forearm 0.275 m, arm plane 0.35 m high, nozzle 0.05 m long. Where is the nozzle in base coordinates (x, y, z)?"] } },
    { id: "life", name: ["台灯", "Desk lamp"], hide: ["q3", "d3"],
      problem: { title: ["生活中的例子：台灯头在哪", "Everyday example: where is the lamp head?"],
                 text: ["台灯底座高 0.10 m，下臂 0.35 m 抬起 60°，上臂 0.30 m 相对下臂向下转 100°。灯头离底座轴线多远、离桌面多高？", "The lamp base is 0.10 m high; the lower arm (0.35 m) is raised 60°, the upper arm (0.30 m) turned 100° down relative to it. How far out from the base axis and how high above the desk is the head?"] } },
  ],
  params: [
    { id: "q1", name: ["θ1 / J1", "θ1 / J1"], min: -180, max: 180, step: 1, value: 0, unit: "°", digits: 0 },
    { id: "q2", name: ["θ2 / J2", "θ2 / J2"], min: -180, max: 180, step: 1, value: 0, unit: "°", digits: 0 },
    { id: "q3", name: ["θ3", "θ3"], min: -180, max: 180, step: 1, value: 0, unit: "°", digits: 0 },
    { id: "d3", name: ["J3 丝杆下行", "J3 screw travel"], min: 0, max: 0.15, step: 0.005, value: 0, unit: "m", digits: 3 },
    { id: "ix", name: ["你算出的 x（伸出距离）", "Your x (reach)"], min: -1, max: 1, step: 0.0001, value: 0, unit: "m", digits: 4 },
    { id: "iy", name: ["你算出的 y（灯头高度）", "Your y (lamp height)"], min: -1, max: 1, step: 0.0001, value: 0, unit: "m", digits: 4 },
    { id: "iw", name: ["你算出的 φ（°）或 z（m）", "Your φ (°) or z (m)"], min: -360, max: 360, step: 0.0001, value: 0, unit: "", digits: 4 },
  ],
  buttons: [{ id: "sub", name: ["提交", "Submit"], primary: true }],
  tasks: [
    { id: "arm", text: ["平面 3R：关节角 (30°, 45°, −30°)，算 x、y、φ，提交（x、y 差 1 mm，φ 差 0.1° 以内）。", "Planar 3R: at (30°, 45°, −30°) compute x, y, φ and submit (x, y within 1 mm, φ within 0.1°)."],
      demo: { scene: "bench", set: { q1: 30, q2: 45, q3: -30, ix: +B0_R23.x.toFixed(4), iy: +B0_R23.y.toFixed(4), iw: B0_R23.phi }, press: ["sub"], wait: 1 } },
    { id: "scara", robot: true, text: ["SCARA：J1 = −20°、J2 = 70°、J3 = 0.08 m，算吸嘴 x、y、z，提交（差 1 mm 以内）。", "SCARA: at J1 = −20°, J2 = 70°, J3 = 0.08 m compute the nozzle's x, y, z and submit (within 1 mm)."],
      demo: { scene: "robot", set: { q1: -20, q2: 70, d3: 0.08, ix: +R0_R23.x.toFixed(4), iy: +R0_R23.y.toFixed(4), iw: +R0_R23.z.toFixed(4) }, press: ["sub"], wait: 1 } },
    { id: "lamp", text: ["台灯：θ1 = 60°、θ2 = −100°，算灯头伸出距离和高度，提交（差 1 mm 以内）。", "Lamp: at θ1 = 60°, θ2 = −100° compute the head's reach and height and submit (within 1 mm)."],
      demo: { scene: "life", set: { q1: 60, q2: -100, ix: +H0_R23.x.toFixed(4), iy: +H0_R23.y.toFixed(4) }, press: ["sub"], wait: 1 } },
  ],
  think: ["正运动学的解为什么总是唯一的，而逆运动学常常有多个解？SCARA 的 z 为什么和 J1、J2 无关？", "Why is the forward-kinematics answer always unique, while inverse kinematics often has several? Why does the SCARA's z not depend on J1 and J2?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p, sc = api.scene;
    if (sc === "bench") { if (p.q1 !== 30 || p.q2 !== 45 || p.q3 !== -30) { s.msg = api.T("先把关节角设为 (30, 45, −30)°。", "Set the joints to (30, 45, −30)° first."); return; } const r = fk3_R23(p.q1, p.q2, p.q3, L3_R23); if (Math.abs(p.ix - r.x) <= 0.001 && Math.abs(p.iy - r.y) <= 0.001 && Math.abs(p.iw - r.phi) <= 0.1) { api.done("arm"); s.msg = api.T(`对了：(${r.x.toFixed(4)}, ${r.y.toFixed(4)}) m，φ = ${r.phi}°。`, `Correct: (${r.x.toFixed(4)}, ${r.y.toFixed(4)}) m, φ = ${r.phi}°.`); } else s.msg = api.T("不对：角度要累加，c12 = cos(θ1 + θ2)。", "Not right: angles accumulate; c12 = cos(θ1 + θ2)."); }
    if (sc === "robot") { if (p.q1 !== -20 || p.q2 !== 70 || p.d3 !== 0.08) { s.msg = api.T("先把关节设为 J1 −20°、J2 70°、J3 0.08 m。", "Set J1 −20°, J2 70°, J3 0.08 m first."); return; } const r = scara_R23(p.q1, p.q2, p.d3); if ([p.ix - r.x, p.iy - r.y, p.iw - r.z].every((v) => Math.abs(v) <= 0.001)) { api.done("scara"); s.msg = api.T(`对了：(${r.x.toFixed(4)}, ${r.y.toFixed(4)}, ${r.z.toFixed(4)}) m。`, `Correct: (${r.x.toFixed(4)}, ${r.y.toFixed(4)}, ${r.z.toFixed(4)}) m.`); } else s.msg = api.T("不对：x、y 同平面两连杆；z = 0.35 − d3 − 0.05。", "Not right: x, y as a planar two-link; z = 0.35 − d3 − 0.05."); }
    if (sc === "life") { if (p.q1 !== 60 || p.q2 !== -100) { s.msg = api.T("先设 θ1 = 60°、θ2 = −100°。", "Set θ1 = 60°, θ2 = −100° first."); return; } const r = lamp_R23(p.q1, p.q2); if (Math.abs(p.ix - r.x) <= 0.001 && Math.abs(p.iy - r.y) <= 0.001) { api.done("lamp"); s.msg = api.T(`对了：伸出 ${r.x.toFixed(4)} m，高 ${r.y.toFixed(4)} m。`, `Correct: reach ${r.x.toFixed(4)} m, height ${r.y.toFixed(4)} m.`); } else s.msg = api.T("不对：高度要加上底座 0.10 m。", "Not right: add the 0.10 m base to the height."); }
  },
  results(api) { const p = api.p, b = fk3_R23(p.q1, p.q2, p.q3, L3_R23), r = scara_R23(p.q1, p.q2, p.d3), l = lamp_R23(p.q1, p.q2);
    return { q1: String(p.q1), q2: String(p.q2), q3: String(p.q3), d3: String(p.d3), bx: B0_R23.x.toFixed(4), by: B0_R23.y.toFixed(4), bp: String(B0_R23.phi), sx: R0_R23.x.toFixed(4), sy: R0_R23.y.toFixed(4), sz: R0_R23.z.toFixed(4), lx: H0_R23.x.toFixed(4), ly: H0_R23.y.toFixed(4), cx: b.x.toFixed(4), cy: b.y.toFixed(4), rx: r.x.toFixed(4), ry: r.y.toFixed(4), lx2: l.x.toFixed(4) }; },
  readouts(api, s) {
    const sc = api.scene, rows = [];
    if (sc === "bench") rows.push([["臂长", "Links"], "0.40 / 0.30 / 0.10 m"]);
    if (sc === "robot") rows.push([["尺寸", "Dimensions"], api.T("大臂 0.325、小臂 0.275、臂面高 0.35、吸嘴 0.05 m", "upper 0.325, fore 0.275, plane 0.35, nozzle 0.05 m")]);
    if (sc === "life") rows.push([["尺寸", "Dimensions"], api.T("底座 0.10、下臂 0.35、上臂 0.30 m", "base 0.10, lower 0.35, upper 0.30 m")]);
    rows.push([["末端坐标", "End coordinates"], api.T("自己算，提交后核对", "work it out; checked when you submit")]);
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api) {
    const { w, h } = api, css = api.css, p = api.p, sc = api.scene, ink = css("--ink"), mu = css("--muted");
    if (sc === "bench" || sc === "robot") { const O = [w * 0.42, h * 0.62], S = Math.min(w, h) * 0.55 / (sc === "bench" ? 0.8 : 0.6), L = sc === "bench" ? L3_R23 : [SC_R23.l1, SC_R23.l2], qs = [p.q1, p.q2, p.q3];
      api.line(O[0] - S * 0.9, O[1], O[0] + S * 0.9, O[1], css("--grid"), 1); api.line(O[0], O[1] + S * 0.4, O[0], O[1] - S * 0.9, css("--grid"), 1); api.label("x", O[0] + S * 0.9, O[1] + 14, mu, 12); api.label("y", O[0] + 6, O[1] - S * 0.9, mu, 12);
      let x = O[0], y = O[1], a = 0; L.forEach((l, i) => { a += qs[i] * D2R_R23; const nx = x + l * S * Math.cos(a), ny = y - l * S * Math.sin(a); api.line(x, y, nx, ny, ink, 7 - i * 2); api.circle(x, y, 6, "#fff", ink); x = nx; y = ny; });
      api.circle(x, y, 5, css("--red")); api.label(api.T(sc === "bench" ? "俯视（平面 3R）" : "俯视（SCARA）", sc === "bench" ? "top view (planar 3R)" : "top view (SCARA)"), w * 0.05, h * 0.07, mu, 12);
      if (sc === "robot") { const zx = w * 0.85, zb = h * 0.85, zs = h * 0.5 / 0.4; api.rect(zx - 10, zb - SC_R23.z0 * zs, 20, SC_R23.z0 * zs, "#cfd8dc", ink); api.line(zx + 20, zb - SC_R23.z0 * zs, zx + 20, zb - (SC_R23.z0 - p.d3 - SC_R23.tool) * zs, css("--red"), 4); api.label(api.T("侧视：丝杆下行", "side: screw travel"), zx - 40, zb + 16, mu, 11); } }
    if (sc === "life") { const O = [w * 0.3, h * 0.85], S = Math.min(w, h) * 0.9 / 0.7; api.rect(O[0] - 40, O[1], 80, 8, "#8d6e63"); const b = [O[0], O[1] - 0.1 * S]; api.line(O[0], O[1], b[0], b[1], ink, 6);
      const e = [b[0] + 0.35 * S * Math.cos(p.q1 * D2R_R23), b[1] - 0.35 * S * Math.sin(p.q1 * D2R_R23)], t = [e[0] + 0.3 * S * Math.cos((p.q1 + p.q2) * D2R_R23), e[1] - 0.3 * S * Math.sin((p.q1 + p.q2) * D2R_R23)];
      api.line(...b, ...e, ink, 5); api.line(...e, ...t, ink, 4); api.circle(...b, 5, "#fff", ink); api.circle(...e, 5, "#fff", ink); api.circle(t[0], t[1], 14, "#ffca28", ink); api.line(w * 0.05, O[1], w * 0.95, O[1], mu, 2); api.label(api.T("桌面", "desk"), w * 0.9, O[1] + 16, mu, 11); }
  },
});
