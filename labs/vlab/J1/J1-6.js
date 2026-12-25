// J1-6 落球法测液体黏滞系数（第 207 轮新写）。
// 量筒内径 D = 40.0 mm，两条刻线相距 l = 0.200 m（上刻线离液面足够远，小球已到收尾速度）。钢球 ρs = 7.80×10³ kg/m³。
// 收尾速度 v = (ρs − ρ) g d² / (18η) / (1 + 2.4 d/D)（斯托克斯公式加管壁修正）；秒表读到 0.01 s，带人的反应误差（±0.04 s 以内，同一设置相同）。
// 真值（学生不知道）：减速器齿轮油（ISO VG 220，25 °C）ρ = 890 kg/m³，η = 0.420 Pa·s；甘油（20 °C）ρ = 1260 kg/m³，η = 1.41 Pa·s。
const G_J16 = 9.80, DT_J16 = 0.0400, L_J16 = 0.200, RS_J16 = 7800;
const LIQ_J16 = { oil: { rho: 890, eta: 0.420 }, gly: { rho: 1260, eta: 1.41 } };
function h_J16(a) { const x = Math.sin(a * 37.13 + 0.77) * 43758.5453; return x - Math.floor(x); }
const vt_J16 = (sc, d) => { const q = LIQ_J16[sc]; return (RS_J16 - q.rho) * G_J16 * d * d / (18 * q.eta) / (1 + 2.4 * d / DT_J16); };
const time_J16 = (sc, d) => Math.round((L_J16 / vt_J16(sc, d) + (h_J16(d * 1e4 + (sc === "oil" ? 0 : 9)) - 0.5) * 0.08) * 100) / 100;
const recs_J16 = { oil: {}, gly: {} };

WQ.lab({
  title: ["J1-6 落球法测液体黏滞系数", "J1-6 Viscosity of a liquid by the falling-ball method"],
  goal: ["测小球在液体中匀速下落的时间，用斯托克斯公式求黏滞系数，并做管壁修正；比较不同直径小球的结果。",
         "Time a ball falling steadily through a liquid, get the viscosity from Stokes's law with the wall correction, and compare balls of different diameters."],
  scenes: [
    { id: "oil", robot: true, name: ["减速器齿轮油", "Gear oil"],
      problem: { title: ["机器人问题：关节减速器加的油对不对", "Robot problem: is the joint gearbox filled with the right oil"],
                 text: ["机器人关节的减速器要用 ISO VG 220 齿轮油：黏度太低，齿面油膜撑不住；太高，低温启动电流大。拿一瓶来路不明的油，用落球法测它 25 °C 的黏度。",
                        "A robot joint gearbox needs ISO VG 220 gear oil: too thin and the film on the teeth breaks, too thick and the motor current is high at cold start. Take a bottle of unknown oil and measure its viscosity at 25 °C by the falling-ball method."] } },
    { id: "gly", name: ["甘油", "Glycerol"],
      problem: { title: ["生活中的例子：蜂蜜、甘油为什么“稠”", "Everyday example: why honey and glycerol are “thick”"],
                 text: ["用同样的办法测甘油（20 °C）的黏滞系数，和齿轮油比一比。", "Measure glycerol (20 °C) the same way and compare with the gear oil."] } },
  ],
  params: [
    { id: "d", name: ["钢球直径 d", "Ball diameter d"], min: 1.0, max: 4.0, step: 0.5, value: 2.0, unit: "mm", digits: 1 },
    { id: "eta", name: ["你算出的 η", "Your η"], min: 0, max: 2, step: 0.001, value: 0, unit: "Pa·s", digits: 3 },
  ],
  buttons: [{ id: "start", name: ["放球", "Drop the ball"], primary: true }, { id: "reset", name: ["重置", "Reset"] },
            { id: "sweep", name: ["2、3、4 mm 各放一次", "Drop 2, 3 and 4 mm balls"] }, { id: "clear", name: ["清空记录", "Clear records"] }, { id: "submit", name: ["提交", "Submit"] }],
  tasks: [
    { id: "three", robot: true, text: ["齿轮油：用 3 种不同直径的钢球各测一次下落时间。", "Gear oil: time balls of three different diameters."],
      demo: { scene: "oil", press: ["clear", "sweep"], wait: 1 } },
    { id: "eta", robot: true, text: ["齿轮油：做管壁修正，算出 η，调到“你算出的 η”后提交（相差 3% 以内；不修正会差 5% 以上）。判断它是不是 VG 220（25 °C 约 0.40～0.45 Pa·s）。",
                                     "Gear oil: apply the wall correction, compute η, set it and submit (within 3%; without the correction you are off by more than 5%). Is it VG 220 (about 0.40–0.45 Pa·s at 25 °C)?"],
      demo: { scene: "oil", set: { eta: 0.42 }, press: ["submit"], wait: 1 } },
    { id: "gly", text: ["甘油：测出 η 并提交（相差 3% 以内）。", "Glycerol: measure η and submit (within 3%)."],
      demo: { scene: "gly", set: { d: 3.0, eta: 1.41 }, press: ["clear", "start"], wait: 30 } },
  ],
  think: ["为什么上刻线不能紧挨液面？小球越大，管壁修正越大还是越小？液体温度升高 5 °C，下落时间会怎样？",
          "Why can't the upper mark sit right at the surface? Does the wall correction grow or shrink with ball size? What happens to the time if the liquid warms by 5 °C?"],

  reset(api, s) { s.y = 0; s.t = null; s.msg = s.msg || ""; },
  update(dt, api, s) {
    const v = vt_J16(api.scene, api.p.d / 1000), depth = 0.36;
    s.y = Math.min(depth, s.y + v * dt);
    if (s.t == null && s.y >= 0.08 + L_J16) {
      s.t = time_J16(api.scene, api.p.d / 1000);
      recs_J16[api.scene][api.p.d] = s.t;
      if (Object.keys(recs_J16.oil).length >= 3) api.done("three");
      if (api.scene === "gly" && Math.abs(api.p.eta / LIQ_J16.gly.eta - 1) <= 0.03) api.done("gly");
    }
    if (s.y >= depth) api.stop();
  },
  action(id, api, s) {
    if (id === "clear") { recs_J16[api.scene] = {}; s.msg = ""; }
    if (id === "sweep") {        // 与逐个“放球”得到的时间相同
      [2.0, 3.0, 4.0].forEach((d) => { recs_J16[api.scene][d] = time_J16(api.scene, d / 1000); });
      if (Object.keys(recs_J16.oil).length >= 3) api.done("three");
      s.msg = api.T("三种钢球各测了一次。", "Timed one ball of each size.");
    }
    if (id === "submit") {
      if (!Object.keys(recs_J16[api.scene]).length) { s.msg = api.T("先放球测时间。", "Drop a ball and time it first."); return; }
      if (Math.abs(api.p.eta / LIQ_J16[api.scene].eta - 1) <= 0.03) { api.done(api.scene === "oil" ? "eta" : "gly"); s.msg = api.T("对了。", "Correct."); }
      else s.msg = api.T("不对：η = (ρs − ρ)g d² t / [18 l (1 + 2.4 d/D)]，d 用米。", "Not quite: η = (ρs − ρ)g d² t / [18 l (1 + 2.4 d/D)], d in metres.");
    }
  },
  results(api) { const out = {}; Object.entries(recs_J16[api.scene]).forEach(([d, t], i) => { out[`d${i + 1}`] = (+d).toFixed(1); out[`t${i + 1}`] = t.toFixed(2); }); return out; },
  readouts(api, s) {
    const f = api.fmt, q = LIQ_J16[api.scene];
    const rows = [[["液体密度 ρ", "Liquid density ρ"], `${q.rho} kg/m³`], [["钢球密度 ρs", "Ball density ρs"], `${RS_J16} kg/m³`],
                  [["l / D", "l / D"], "200.0 mm / 40.0 mm"], [["这一次的时间 t", "Time t (this drop)"], s.t == null ? "—" : f(s.t, 2) + " s"]];
    const rec = recs_J16[api.scene];
    rows.push([["已测（d → t）", "Done (d → t)"], Object.keys(rec).length ? Object.entries(rec).map(([d, t]) => `${(+d).toFixed(1)} mm → ${t.toFixed(2)} s`).join("；") : "—"]);
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api, s) {
    const { w, h } = api, css = api.css;
    const cx = w * 0.42, top = h * 0.08, H = h * 0.82, cw = w * 0.16, ppm = H / 0.38;
    api.rect(cx - cw / 2, top, cw, H, api.scene === "oil" ? "#f3d68a" : "#eef6ff", css("--ink"), 6);
    const y1 = top + 0.08 * ppm, y2 = top + (0.08 + L_J16) * ppm;
    [y1, y2].forEach((yy, i) => { api.line(cx - cw / 2 - 10, yy, cx + cw / 2 + 10, yy, css("--red"), 1.5); api.label(api.T(i ? "下刻线" : "上刻线", i ? "lower mark" : "upper mark"), cx + cw / 2 + 16, yy + 4, css("--red"), 12); });
    const r = Math.max(3, api.p.d * 2.2);
    api.circle(cx, top + 6 + s.y * ppm, r, "#90a4ae", css("--ink"));
    api.label(`d = ${api.fmt(api.p.d, 1)} mm`, cx, top - 14, css("--muted"), 12, "center");
    const sw = w * 0.78, sy = h * 0.3;
    api.circle(sw, sy, 46, css("--panel"), css("--ink"));
    const shown = s.t != null ? s.t : (s.y > 0.08 ? (s.y - 0.08) / vt_J16(api.scene, api.p.d / 1000) : 0);
    api.label(api.fmt(shown, 2) + " s", sw, sy + 6, css("--ink"), 18, "center");
    api.label(api.T("秒表", "stopwatch"), sw, sy + 66, css("--muted"), 12, "center");
  },
});
