// M2-5 凸轮机构运动规律（第 207 轮新写；参考缝纫机凸轮网页实验与问渠凸轮）。
// 对心直动滚子从动件盘形凸轮：推程角 Φ、远休止 30°、回程角 Φ（与推程同一规律）、其余近休止；行程 h，基圆半径 r0，滚子半径 5 mm。
// 四种规律（u = φ/Φ）：等速 s = hu；等加速等减速；余弦加速度（简谐）s = h(1 − cos πu)/2；正弦加速度（摆线）s = h(u − sin 2πu / 2π)。
// v = hω f′(u)/Φ，a = hω² f″(u)/Φ²；压力角 tan α = (ds/dφ)/(r0 + s)。
const LAWS_M25 = [["等速", "Constant velocity"], ["等加速等减速", "Constant acceleration"], ["余弦加速度（简谐）", "Cosine (simple harmonic)"], ["正弦加速度（摆线）", "Sine (cycloidal)"]];
const IMPACT_M25 = [["刚性冲击（速度突变，加速度理论上无穷大）", "Rigid impact (velocity jumps, infinite acceleration)"], ["柔性冲击（加速度突变）", "Soft impact (acceleration jumps)"],
                    ["柔性冲击（起止处加速度突变）", "Soft impact (acceleration jumps at the ends)"], ["无冲击（速度、加速度都连续）", "No impact (velocity and acceleration continuous)"]];
const f_M25 = (law, u) => {                    // [f, f′, f″]，u ∈ [0, 1]
  if (law === 0) return [u, 1, 0];
  if (law === 1) return u < 0.5 ? [2 * u * u, 4 * u, 4] : [1 - 2 * (1 - u) ** 2, 4 * (1 - u), -4];
  if (law === 2) return [(1 - Math.cos(Math.PI * u)) / 2, Math.PI / 2 * Math.sin(Math.PI * u), Math.PI * Math.PI / 2 * Math.cos(Math.PI * u)];
  return [u - Math.sin(2 * Math.PI * u) / (2 * Math.PI), 1 - Math.cos(2 * Math.PI * u), 2 * Math.PI * Math.sin(2 * Math.PI * u)];
};
function motion_M25(p, phi) {                  // phi 度 → s (mm)、ds/dφ (mm/rad)、v (m/s)、a (m/s²)
  const Phi = p.Phi, h = p.h, Pr = Phi * Math.PI / 180, w = p.n * 2 * Math.PI / 60, x = ((phi % 360) + 360) % 360;
  let s = 0, ds = 0, dds = 0;
  if (x < Phi) { const [f, f1, f2] = f_M25(p.law, x / Phi); s = h * f; ds = h * f1 / Pr; dds = h * f2 / (Pr * Pr); }
  else if (x < Phi + 30) s = h;
  else if (x < 2 * Phi + 30) { const [f, f1, f2] = f_M25(p.law, (x - Phi - 30) / Phi); s = h * (1 - f); ds = -h * f1 / Pr; dds = -h * f2 / (Pr * Pr); }
  return { s, ds, v: ds * w / 1000, a: dds * w * w / 1000 };
}
const alphaMax_M25 = (p) => { let m = 0; for (let x = 0; x <= p.Phi; x += 0.5) { const q = motion_M25(p, x); m = Math.max(m, Math.atan(Math.abs(q.ds) / (p.r0 + q.s)) * 180 / Math.PI); } return m; };
const extreme_M25 = (p, key) => { let m = 0; for (let x = 0; x < 360; x += 0.5) m = Math.max(m, Math.abs(motion_M25(p, x)[key])); return m; };
const rmin_M25 = (p) => { for (let r = 10; r <= 80; r++) if (alphaMax_M25({ ...p, r0: r }) <= 30) return r; return null; };

WQ.lab({
  title: ["M2-5 凸轮机构运动规律", "M2-5 Follower motion laws of cam mechanisms"],
  goal: ["比较等速、等加速等减速、余弦加速度、正弦加速度四种运动规律的位移、速度、加速度曲线和冲击，看基圆半径怎样影响压力角。",
         "Compare the displacement, velocity and acceleration of four follower motion laws and their impacts, and see how the base-circle radius affects the pressure angle."],
  scenes: [
    { id: "robot", robot: true, name: ["高速送料凸轮", "High-speed feed cam"],
      problem: { title: ["机器人问题：自动装配线的送料凸轮", "Robot problem: the feed cam of an assembly line"],
                 text: ["给装配机器人送料的凸轮每分钟转 300 转，推杆行程 20 mm、推程角 120°。推杆端部有冲击，零件会跳；压力角太大，推杆卡滞。选一种运动规律和基圆半径，既无冲击、最大压力角又不超过 30°。",
                        "A cam feeding parts to an assembly robot turns at 300 r/min, with a 20 mm stroke over 120°. Impacts make the parts jump; a large pressure angle jams the follower. Choose a motion law and base radius with no impact and a maximum pressure angle of at most 30°."] } },
    { id: "life", name: ["发动机配气凸轮", "Engine valve cam"], params: { h: { value: 10 }, Phi: { value: 90 }, law: { value: 1 } },
      problem: { title: ["生活中的例子：汽车发动机的配气凸轮", "Everyday example: an engine's valve cam"],
                 text: ["凸轮轴每转一圈，气门开、关一次。凸轮做得越小，发动机越紧凑，但压力角会变大。", "Each turn of the camshaft opens and closes a valve once. A smaller cam makes the engine more compact but raises the pressure angle."] } },
  ],
  params: [
    { id: "law", name: ["运动规律：0 等速 / 1 等加速等减速 / 2 余弦 / 3 正弦", "Law: 0 const. vel. / 1 const. acc. / 2 cosine / 3 sine"], min: 0, max: 3, step: 1, value: 2, unit: "", digits: 0 },
    { id: "h", name: ["行程 h", "Stroke h"], min: 5, max: 30, step: 1, value: 20, unit: "mm", digits: 0 },
    { id: "Phi", name: ["推程角 Φ（回程同）", "Rise angle Φ (return the same)"], min: 60, max: 160, step: 10, value: 120, unit: "°", digits: 0 },
    { id: "r0", name: ["基圆半径 r0", "Base radius r0"], min: 10, max: 80, step: 1, value: 40, unit: "mm", digits: 0 },
    { id: "n", name: ["凸轮转速 n", "Cam speed n"], min: 60, max: 600, step: 30, value: 300, unit: "r/min", digits: 0 },
    { id: "ain", name: ["你算出的最大加速度", "Your maximum acceleration"], min: 0, max: 100, step: 0.01, value: 0, unit: "m/s²", digits: 2 },
  ],
  buttons: [{ id: "start", name: ["转动凸轮", "Turn the cam"], primary: true }, { id: "reset", name: ["停", "Stop"] }, { id: "submit", name: ["提交", "Submit"] }],
  tasks: [
    { id: "amax", robot: true, text: ["余弦加速度规律、h = 20 mm、Φ = 120°、n = 300 r/min：用 a_max = π²hω²/(2Φ²) 算出最大加速度，调到“你算出的最大加速度”提交（相差 2% 以内），再和右下图对照。",
                                      "Cosine law, h = 20 mm, Φ = 120°, n = 300 r/min: compute a_max = π²hω²/(2Φ²), set it and submit (within 2%), then compare with the lower graph."],
      demo: { scene: "robot", set: { law: 2, h: 20, Phi: 120, n: 300, ain: 22.21 }, press: ["submit"], wait: 1 } },
    { id: "noimpact", robot: true, text: ["选一种无冲击的规律，h = 20 mm、Φ = 120°，调基圆半径使最大压力角 ≤ 30°，转动凸轮。", "Choose a law with no impact, h = 20 mm, Φ = 120°, adjust r0 so the maximum pressure angle is at most 30°, and turn the cam."],
      demo: { scene: "robot", set: { law: 3, h: 20, Phi: 120, r0: 40 }, press: ["start"], wait: 2 } },
    { id: "rmin", text: ["配气凸轮：等加速等减速规律、h = 10 mm、Φ = 90°，找出使最大压力角不超过 30° 的最小基圆半径（取整 mm），调好后提交。", "Valve cam: constant-acceleration law, h = 10 mm, Φ = 90°; find the smallest whole-mm base radius that keeps the pressure angle at or below 30°, set it and submit."],
      demo: { scene: "life", set: { law: 1, h: 10, Phi: 90, r0: 18 }, press: ["submit"], wait: 1 } },
  ],
  think: ["等速规律为什么只适合低速？正弦规律的最大加速度比余弦规律大，为什么高速时反而选它？压力角太大会发生什么？",
          "Why is the constant-velocity law only for low speeds? The sine law has a larger peak acceleration than the cosine law, so why is it preferred at high speed? What happens when the pressure angle is too large?"],

  reset(api, s) { s.phi = 0; s.turned = 0; s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  update(dt, api, s) {
    s.phi = (s.phi + 90 * dt) % 360; s.turned += 90 * dt;
    if (s.turned >= 360) {
      const p = api.p;
      if (api.scene === "robot" && p.law === 3 && p.h === 20 && p.Phi === 120 && alphaMax_M25(p) <= 30) api.done("noimpact");
    }
  },
  action(id, api, s) {
    if (id !== "submit") return;
    const p = api.p;
    if (api.scene === "robot") {
      if (p.law !== 2 || p.h !== 20 || p.Phi !== 120 || p.n !== 300) { s.msg = api.T("这一题要求余弦规律、h = 20 mm、Φ = 120°、n = 300 r/min。", "This task needs the cosine law, h = 20 mm, Φ = 120°, n = 300 r/min."); return; }
      const am = Math.PI * Math.PI * 0.020 * (p.n * Math.PI / 30) ** 2 / (2 * (p.Phi * Math.PI / 180) ** 2);
      if (Math.abs(p.ain / am - 1) <= 0.02) { api.done("amax"); s.msg = api.T("对了。", "Correct."); }
      else s.msg = api.T("不对：ω = 2πn/60，Φ 用弧度，h 用米。", "Not quite: ω = 2πn/60, Φ in radians, h in metres.");
    } else {
      if (p.law !== 1 || p.h !== 10 || p.Phi !== 90) { s.msg = api.T("这一题要求等加速等减速、h = 10 mm、Φ = 90°。", "This task needs the constant-acceleration law, h = 10 mm, Φ = 90°."); return; }
      const rm = rmin_M25(p);
      if (p.r0 === rm) { api.done("rmin"); s.msg = api.T("对了：再小 1 mm 压力角就超过 30°。", "Correct: 1 mm smaller and the angle exceeds 30°."); }
      else s.msg = p.r0 < rm ? api.T("压力角超过 30° 了。", "The pressure angle exceeds 30°.") : api.T("满足要求，但还能更小。", "It works, but it can be smaller.");
    }
  },
  results(api) { const p = api.p, f = (v, n) => v.toFixed(n); return { law: api.T(...LAWS_M25[p.law]), h: p.h, Phi: p.Phi, r0: p.r0, n: p.n, vmax: f(extreme_M25(p, "v"), 3), amax: f(extreme_M25(p, "a"), 2), alpha: f(alphaMax_M25(p), 1) }; },
  readouts(api, s) {
    const p = api.p, f = api.fmt, q = motion_M25(p, s.phi || 0);
    const rows = [[["规律 / 冲击", "Law / impact"], `${api.T(...LAWS_M25[p.law])}；${api.T(...IMPACT_M25[p.law])}`],
                  [["最大速度 / 最大加速度", "Max. velocity / acceleration"], p.law === 0 ? `${f(extreme_M25(p, "v"), 3)} m/s / ∞` : `${f(extreme_M25(p, "v"), 3)} m/s / ${f(extreme_M25(p, "a"), 2)} m/s²`],
                  [["推程最大压力角 αmax", "Max. pressure angle αmax"], f(alphaMax_M25(p), 1) + "°"],
                  [["当前转角 / 位移 s", "Current angle / displacement s"], `${f(s.phi || 0, 0)}° / ${f(q.s, 2)} mm`]];
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api, s) {
    const { w, h } = api, css = api.css, p = api.p, phi = s.phi || 0;
    // 凸轮与从动件
    const cx = w * 0.2, cy = h * 0.62, R = p.r0 + p.h + 8, sc = Math.min(w * 0.17, h * 0.3) / R, rr = 5;
    const ctx = api.ctx;
    ctx.save(); ctx.translate(cx, cy);
    ctx.beginPath();
    for (let x = 0; x <= 360; x += 2) {            // 理论廓线（滚子中心轨迹）沿凸轮转向画；凸轮逆时针转，从动件在正上方
      const q = motion_M25(p, x), r = (p.r0 + q.s - rr) * sc, ang = Math.PI / 2 + (x - phi) * Math.PI / 180;
      const X = r * Math.cos(ang), Y = -r * Math.sin(ang);
      if (x) ctx.lineTo(X, Y); else ctx.moveTo(X, Y);
    }
    ctx.closePath(); ctx.fillStyle = "#cfd8dc"; ctx.fill(); ctx.strokeStyle = css("--ink"); ctx.lineWidth = 1.5; ctx.stroke();
    ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.arc(0, 0, p.r0 * sc, 0, 2 * Math.PI); ctx.strokeStyle = css("--muted"); ctx.lineWidth = 1; ctx.stroke(); ctx.setLineDash([]);
    ctx.restore();
    api.circle(cx, cy, 4, css("--ink"));
    const q = motion_M25(p, phi), yr = cy - (p.r0 + q.s) * sc;
    api.circle(cx, yr, rr * sc, css("--panel"), css("--ink"));
    api.rect(cx - 5, yr - h * 0.28 - rr * sc, 10, h * 0.28, "#90a4ae", css("--ink"), 2);
    api.label(api.T("基圆（虚线）", "base circle (dashed)"), cx, cy + R * sc + 16, css("--muted"), 11, "center");
    // 曲线 s、v、a
    const px = w * 0.46, pw = w * 0.5, ph = h * 0.25, keys = [["s", "s / mm", "#2e7d32"], ["v", "v / (m/s)", css("--accent")], ["a", "a / (m/s²)", css("--red")]];
    keys.forEach(([k, name, col], i) => {
      const pts = []; for (let x = 0; x <= 360; x += 1) pts.push([x, motion_M25(p, x)[k]]);
      const m = Math.max(...pts.map((t) => Math.abs(t[1])), 1e-6) * 1.15, y0 = h * 0.04 + i * (ph + h * 0.07);
      const o = api.plot(px, y0, pw, ph, [{ pts, color: col }], { xmin: 0, xmax: 360, ymin: k === "s" ? 0 : -m, ymax: m, xlabel: i === 2 ? "φ / °" : "", ylabel: name });
      api.line(o.X(phi), y0, o.X(phi), y0 + ph, css("--muted"), 1);
      if (k === "v" && p.law === 0) api.label(api.T("速度突变 → 刚性冲击", "velocity jumps → rigid impact"), px + pw - 4, y0 + 24, css("--red"), 11, "right");
      if (i === 2) [0, 90, 180, 270].forEach((v) => api.label(String(v), o.X(v), y0 + ph + 14, css("--muted"), 10, "center"));
    });
  },
});
