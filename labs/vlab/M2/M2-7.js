// M2-7 机构创新组合设计（设计性，4 学时；第 207 轮新写，对标“机构创意组合台”）。
// 给定运动要求，从三种基本机构里选型并定尺寸，用确定性公式校核：
//   0 偏置曲柄滑块（参数：曲柄 a、连杆 b、偏距 e = 参数 d）：行程 H = √((b+a)² − e²) − √((b−a)² − e²)，θ = asin(e/(b−a)) − asin(e/(b+a))，γmin = 90° − asin((a+e)/b)。
//   1 摆动导杆 + 连杆滑枕（牛头刨型；曲柄 a、连杆 b、导杆长 c、曲柄中心到导杆摆动中心 d）：导杆摆角 ψ = θ = 2 asin(a/d)，H = 2c sin(ψ/2)；
//     滑枕导路放在导杆端点弧的中间高度，连杆最大倾角 asin[c(1 − cos(ψ/2))/(2b)]，γmin = 90° − 该角。
//   2 曲柄摇杆（a、b、c、d 同 M2-2）：摇杆摆角、θ、γmin。
// K = (180° + θ)/(180° − θ)。
const TYPES_M27 = [["偏置曲柄滑块", "Offset slider-crank"], ["摆动导杆 + 滑枕（牛头刨型）", "Slotted lever + ram (shaper type)"], ["曲柄摇杆", "Crank-rocker"]];
function fourbar_M27(a, b, c, d) {
  const L = [a, b, c, d].slice().sort((x, y) => x - y);
  if (!(L[0] + L[3] <= L[1] + L[2]) || a !== L[0] || b === a) return null;
  const beta = (AC) => { const k = (AC * AC + d * d - c * c) / (2 * AC * d); return Math.abs(k) > 1 ? null : Math.acos(k); };
  const b2 = beta(b + a), b1 = beta(b - a); if (b1 == null || b2 == null) return null;
  const psi = (AC, bb) => Math.atan2(AC * Math.sin(bb), AC * Math.cos(bb) - d);
  const g = (BD) => { const v = Math.acos(Math.max(-1, Math.min(1, (b * b + c * c - BD * BD) / (2 * b * c)))) * 180 / Math.PI; return Math.min(v, 180 - v); };
  return { swing: Math.abs(psi(b + a, b2) - psi(b - a, b1)) * 180 / Math.PI, theta: Math.abs(b1 - b2) * 180 / Math.PI, gmin: Math.min(g(d - a), g(d + a)) };
}
function analyse_M27(p) {
  const { type, a, b, c, d } = p, D = Math.PI / 180;
  if (type === 0) {
    if (b - a <= d || a + d >= b) return { ok: false, why: ["连杆太短：要 b > a + e", "Coupler too short: need b > a + e"] };
    const H = Math.sqrt((b + a) ** 2 - d * d) - Math.sqrt((b - a) ** 2 - d * d), th = (Math.asin(d / (b - a)) - Math.asin(d / (b + a))) / D;
    return { ok: true, H, theta: th, gmin: 90 - Math.asin((a + d) / b) / D };
  }
  if (type === 1) {
    if (a >= d) return { ok: false, why: ["要 d > a，否则成了转动导杆", "Need d > a, otherwise the lever rotates fully"] };
    const half = Math.asin(a / d), H = 2 * c * Math.sin(half), dev = c * (1 - Math.cos(half)) / 2;
    if (dev >= b) return { ok: false, why: ["连杆太短", "Link too short"] };
    return { ok: true, H, theta: 2 * half / D, gmin: 90 - Math.asin(dev / b) / D };
  }
  const F = fourbar_M27(a, b, c, d);
  if (!F) return { ok: false, why: ["不是曲柄摇杆机构（曲柄要最短，且满足杆长条件）", "Not a crank-rocker (the crank must be shortest and the Grashof condition hold)"] };
  return { ok: true, swing: F.swing, theta: F.theta, gmin: F.gmin };
}
const K_M27 = (th) => (180 + th) / (180 - th);
const meets_M27 = (sc, p, A) => A.ok && (sc === "robot" ? Math.abs(A.H - 100) <= 2 && K_M27(A.theta) >= 1.4 && A.gmin >= 40 : p.type === 2 && Math.abs(A.swing - 90) <= 2 && A.gmin >= 35);
const log_M27 = { robot: [], life: [] };

WQ.lab({
  title: ["M2-7 机构创新组合设计", "M2-7 Creative mechanism design"],
  goal: ["根据运动要求选机构类型、定尺寸，用公式校核行程（摆角）、行程速比系数和最小传动角，比较不同方案，写出设计说明。",
         "Choose a mechanism type and its dimensions for a motion requirement, check the stroke (swing), time ratio and minimum transmission angle, compare alternatives and write a design note."],
  scenes: [
    { id: "robot", robot: true, name: ["推料机构", "Pusher"],
      problem: { title: ["机器人问题：给机器人工作站设计推料机构", "Robot problem: a pusher for a robot cell"],
                 text: ["电机匀速转，把料盒推到机器人抓取位：直线行程 100 ± 2 mm；推程慢、回程快，K ≥ 1.4；最小传动角 ≥ 40°。先试偏置曲柄滑块，再试摆动导杆，比较哪种能满足。",
                        "A constant-speed motor pushes a tote to the robot's pick position: straight stroke 100 ± 2 mm; slow push, fast return, K ≥ 1.4; minimum transmission angle ≥ 40°. Try an offset slider-crank first, then a slotted lever, and compare."] } },
    { id: "life", name: ["汽车雨刷", "Car wiper"], params: { type: { value: 2 } },
      problem: { title: ["生活中的例子：雨刷的摆动机构", "Everyday example: the wiper linkage"],
                 text: ["雨刷电机单向转，雨刷来回摆 90° ± 2°，来回速度差不多；传动角不小于 35°，免得卡死。", "The wiper motor turns one way while the blade swings 90° ± 2°, about equally fast each way; the transmission angle must stay at least 35° so it never jams."] } },
  ],
  params: [
    { id: "type", name: ["机构类型：0 偏置曲柄滑块 / 1 摆动导杆 / 2 曲柄摇杆", "Type: 0 offset slider-crank / 1 slotted lever / 2 crank-rocker"], min: 0, max: 2, step: 1, value: 0, unit: "", digits: 0 },
    { id: "a", name: ["曲柄 a", "Crank a"], min: 10, max: 100, step: 5, value: 50, unit: "mm", digits: 0 },
    { id: "b", name: ["连杆 b", "Coupler / link b"], min: 20, max: 300, step: 5, value: 150, unit: "mm", digits: 0 },
    { id: "c", name: ["摇杆 / 导杆 c（曲柄滑块不用）", "Rocker / lever c (unused for slider-crank)"], min: 20, max: 300, step: 5, value: 150, unit: "mm", digits: 0 },
    { id: "d", name: ["机架 d（曲柄滑块里是偏距 e）", "Ground d (offset e for slider-crank)"], min: 0, max: 300, step: 5, value: 20, unit: "mm", digits: 0 },
  ],
  buttons: [{ id: "check", name: ["校核这个方案", "Check this design"], primary: true }, { id: "start", name: ["动起来", "Run"] }, { id: "reset", name: ["停", "Stop"] }],
  tasks: [
    { id: "push", robot: true, text: ["推料机构：找到满足三项要求的方案并校核通过。在设计说明里写清为什么偏置曲柄滑块难以同时满足 K ≥ 1.4 和 γmin ≥ 40°。", "Pusher: find a design meeting all three requirements and pass the check. Explain in your note why an offset slider-crank struggles to give both K ≥ 1.4 and γmin ≥ 40°."],
      demo: { scene: "robot", set: { type: 1, a: 40, b: 60, c: 190, d: 150 }, press: ["check"], wait: 1 } },
    { id: "compare", robot: true, text: ["推料机构：至少校核 3 次、包含两种机构类型的不同方案，比较后再定。", "Pusher: check at least three designs (covering two types) before deciding."],
      demo: { scene: "robot", set: { type: 0, a: 50, b: 200, c: 150, d: 100 }, press: ["check", "check"], wait: 1 } },
    { id: "wiper", text: ["雨刷：用曲柄摇杆机构做到摆角 90° ± 2°、γmin ≥ 35°，校核通过。", "Wiper: use a crank-rocker for a 90° ± 2° swing with γmin ≥ 35° and pass the check."],
      demo: { scene: "life", set: { type: 2, a: 35, b: 125, c: 50, d: 130 }, press: ["check"], wait: 1 } },
  ],
  think: ["为什么牛头刨床用导杆机构而不用曲柄滑块？你的方案里传动角最小的位置在哪里？如果要求“推到位后停一会儿”，基本机构还够吗，要怎样组合？",
          "Why does a shaper use a slotted lever rather than a slider-crank? Where is the minimum transmission angle in your design? If the pusher had to dwell at the end, would a basic mechanism do, and how would you combine mechanisms?"],

  reset(api, s) { s.phi = s.phi || 0; s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  update(dt, api, s) { s.phi = (s.phi + 90 * dt) % 360; },
  action(id, api, s) {
    if (id !== "check") return;
    const p = { ...api.p }, A = analyse_M27(p), L = log_M27[api.scene];
    if (!A.ok) { s.msg = api.T(...A.why); return; }
    const pass = meets_M27(api.scene, p, A);
    L.push({ ...p, A, pass });
    if (api.scene === "robot") {
      if (pass) api.done("push");
      const keys = new Set(L.map((q) => [q.type, q.a, q.b, q.c, q.d].join(","))), types = new Set(L.map((q) => q.type));
      if (L.length >= 3 && keys.size >= 2 && types.size >= 2) api.done("compare");
    } else if (pass) api.done("wiper");
    s.msg = pass ? api.T("满足要求。", "Meets the requirements.") : api.T("还不满足，看读数里哪一项不够。", "Not yet; see which reading falls short.");
  },
  results(api) {
    const out = {};
    log_M27[api.scene].slice(-6).forEach((q, i) => {
      const n = i + 1;
      out[`type${n}`] = api.T(...TYPES_M27[q.type]); out[`dim${n}`] = `a ${q.a} / b ${q.b} / c ${q.c} / d ${q.d}`;
      out[`H${n}`] = q.A.H != null ? q.A.H.toFixed(1) : q.A.swing.toFixed(1) + "°"; out[`K${n}`] = K_M27(q.A.theta).toFixed(3); out[`g${n}`] = q.A.gmin.toFixed(1); out[`ok${n}`] = q.pass ? "✓" : "✗";
    });
    return out;
  },
  readouts(api, s) {
    const p = api.p, A = analyse_M27(p), f = api.fmt, rows = [[["机构类型", "Type"], api.T(...TYPES_M27[p.type])]];
    if (A.ok) {
      if (A.H != null) rows.push([["行程 H", "Stroke H"], f(A.H, 1) + " mm"]); else rows.push([["摇杆摆角 ψ", "Rocker swing ψ"], f(A.swing, 1) + "°"]);
      rows.push([["极位夹角 θ / K", "θ / K"], `${f(A.theta, 1)}° / ${f(K_M27(A.theta), 3)}`], [["最小传动角 γmin", "Min. transmission angle"], f(A.gmin, 1) + "°"]);
    } else rows.push([["校核", "Check"], api.T(...A.why)]);
    const L = log_M27[api.scene];
    rows.push([["已校核方案", "Designs checked"], L.length ? L.slice(-4).map((q) => `${q.pass ? "✓" : "✗"} ${q.type}: ${q.a}/${q.b}/${q.c}/${q.d}`).join("；") : "—"]);
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api, s) {
    const { w, h } = api, css = api.css, p = api.p, A = analyse_M27(p), ph = (s.phi || 0) * Math.PI / 180;
    const span = p.type === 0 ? p.a + p.b + 20 : p.type === 1 ? Math.max(p.c, p.d + p.a) + 40 : p.d + p.c + p.a + 20;
    let sc = Math.min(w * 0.85 / (2 * span), h * 0.8 / span), O = [w * 0.35, h * 0.62];
    if (p.type === 1) { sc = Math.min(w * 0.8 / (2 * p.c + p.b), h * 0.82 / (p.c + 20)); O = [w * 0.35, h * 0.92 - p.d * sc]; }
    const P = (x, y) => [O[0] + x * sc, O[1] - y * sc], pin = (q) => api.circle(q[0], q[1], 5, css("--panel"), css("--ink"));
    if (!A.ok) { api.label(api.T(...A.why), w / 2, h / 2, css("--red"), 14, "center"); return; }
    if (p.type === 0) {
      const B = [p.a * Math.cos(ph), p.a * Math.sin(ph)], x = B[0] + Math.sqrt(p.b * p.b - (B[1] - p.d) ** 2);
      api.line(...P(-p.a, p.d - 18), ...P(p.a + p.b + 20, p.d - 18), css("--line"), 2);
      api.line(...P(0, 0), ...P(...B), css("--red"), 6); api.line(...P(...B), ...P(x, p.d), css("--accent"), 6);
      const Q = P(x, p.d); api.rect(Q[0] - 22, Q[1] - 14, 44, 28, "#ef6c00", css("--ink"), 3);
      [P(0, 0), P(...B), Q].forEach(pin);
    } else if (p.type === 1) {
      const Cc = [0, 0], Op = [0, -p.d], B = [p.a * Math.cos(ph), p.a * Math.sin(ph)], ang = Math.atan2(B[1] - Op[1], B[0] - Op[0]);
      const T = [Op[0] + p.c * Math.cos(ang), Op[1] + p.c * Math.sin(ang)], half = Math.asin(p.a / p.d), yG = Op[1] + p.c * (1 + Math.cos(half)) / 2;
      const Rx = T[0] + Math.sqrt(Math.max(0, p.b * p.b - (T[1] - yG) ** 2));
      api.line(...P(-p.c, yG + 16), ...P(p.c + p.b, yG + 16), css("--line"), 2);
      api.line(...P(...Op), ...P(...T), "#2e7d32", 8); api.line(...P(...Cc), ...P(...B), css("--red"), 6);
      api.line(...P(...T), ...P(Rx, yG), css("--accent"), 5);
      const R = P(Rx, yG); api.rect(R[0] - 30, R[1] - 12, 60, 24, "#ef6c00", css("--ink"), 3);
      [P(...Cc), P(...Op), P(...B), P(...T), R].forEach(pin);
    } else {
      const { a, b, c, d } = p, B = [a * Math.cos(ph), a * Math.sin(ph)], dx = d - B[0], dy = -B[1], e = Math.hypot(dx, dy);
      const xx = (b * b - c * c + e * e) / (2 * e), yy = Math.sqrt(Math.max(0, b * b - xx * xx)), C = [B[0] + xx * dx / e - yy * dy / e, B[1] + xx * dy / e + yy * dx / e];
      api.line(...P(0, 0), ...P(...B), css("--red"), 6); api.line(...P(...B), ...P(...C), css("--accent"), 6); api.line(...P(d, 0), ...P(...C), "#2e7d32", 6);
      const ext = [d + (C[0] - d) * 2.2, (C[1]) * 2.2]; api.line(...P(...C), ...P(...ext), "rgba(46,125,50,0.35)", 3);
      [P(0, 0), P(d, 0), P(...B), P(...C)].forEach(pin);
      if (api.scene === "life") api.label(api.T("摇杆延长线 = 雨刷臂", "rocker extension = wiper arm"), ...P(...ext), css("--muted"), 11);
    }
    api.label(api.T(...TYPES_M27[p.type]), 12, 20, css("--ink"), 13);
  },
});
