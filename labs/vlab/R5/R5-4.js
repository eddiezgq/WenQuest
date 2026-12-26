// R5-4 电流、速度、位置三环整定（综合性，规划作品“整定好的三环伺服参数与报告”；第 207 轮新写）。
// 电机侧模型：K_t 0.072 N·m/A（同 R5-3 的电机）、转子 1.2×10⁻⁴ + 折算负载 3.6×10⁻⁴ kg·m²（惯量比 3）、黏性 1×10⁻⁴ N·m·s；电流环按 R5-3 整定，等效一阶 ω_c = 7000 rad/s，电流限 ±10 A；减速比 50。
// 速度环 PI 5 kHz：i_ref = K_v (e + ∫e/T_i)，按带宽 ω_v 取 K_v = Jω_v/K_t、T_i = 4/ω_v；位置环 P 1 kHz：ω_ref = K_pp e_θ + k_ff ω_cmd（速度前馈）。积分步长 50 µs。
// 指标（本程序算）：速度阶跃 1 rad/s 超调 ≤ 16%、进入 ±5% ≤ 9 ms（ω_v ≈ 1000 rad/s 合格）；位置阶跃 0.1 rad 超调 ≤ 1%、进入 ±2% ≤ 20 ms（K_pp ≈ ω_v/4）。
// 机器人：关节匀速 60°/s 的动作（电机 52.4 rad/s，加减速各 50 ms），跟随误差 e = ω/K_pp：无前馈时关节侧约 0.3～0.4°，加满速度前馈降到 0.005°；要求匀速段 ≤ 0.02°、停下不过冲 ≤ 0.01°。
// 生活：3D 打印机 / 绘图仪的跟随误差：100 mm/s、位置环增益 40 1/s，e = v/K = 2.5 mm（示例值）——为什么快速转角会“抹圆”。
const SV_R54 = { Kt: 0.072, J: 4.8e-4, b: 1e-4, wc: 7000, Imax: 10, gear: 50 };   // 电机侧：转子 1.2e-4 + 折算负载 3.6e-4 kg·m²（惯量比 3）
function servo_R54(o) {                         // o: {kv (A·s/rad), ti (ms), kpp (1/s), ff (0..1), mode: "speed" | "pos" | "move"}
  const dt = 5e-5, T = o.T || 0.1, hist = []; let w = 0, th = 0, iq = 0, iref = 0, wref = 0, I = 0, sat = false;
  for (let i = 0; i <= T / dt; i++) {
    const t = i * dt;
    let thr = 0, wff = 0;
    if (o.mode === "pos") thr = t > 0.005 ? o.step : 0;
    if (o.mode === "move") { const vmax = o.vmax, ta = 0.05, tc = o.tc; const tt = t - 0.005; if (tt > 0) { if (tt < ta) { thr = vmax * tt * tt / (2 * ta); wff = vmax * tt / ta; } else if (tt < ta + tc) { thr = vmax * ta / 2 + vmax * (tt - ta); wff = vmax; } else if (tt < 2 * ta + tc) { const u = tt - ta - tc; thr = vmax * ta / 2 + vmax * tc + vmax * u - vmax * u * u / (2 * ta); wff = vmax * (1 - u / ta); } else { thr = vmax * (ta + tc); wff = 0; } } }
    if (i % 20 === 0) wref = o.mode === "speed" ? (t > 0.005 ? o.step : 0) : o.kpp * (thr - th) + (o.ff || 0) * wff;   // 位置环 1 kHz
    if (i % 4 === 0) { const e = wref - w; I += e * 4 * dt; let u = o.kv * (e + I / (o.ti / 1000)); if (Math.abs(u) > SV_R54.Imax) { u = Math.sign(u) * SV_R54.Imax; sat = true; I -= e * 4 * dt; } iref = u; }   // 速度环 5 kHz
    iq += (iref - iq) * SV_R54.wc * dt; const acc = (SV_R54.Kt * iq - SV_R54.b * w) / SV_R54.J; w += acc * dt; th += w * dt;
    if (i % 10 === 0) hist.push([t * 1000, w, th, iq, thr - th, thr]);
  }
  return { hist, sat };
}
function spdInfo_R54(r, step) { const h = r.hist.filter((v) => v[0] >= 5); const mx = Math.max(...h.map((v) => v[1])); let ts = 0; for (let k = h.length - 1; k >= 0; k--) if (Math.abs(h[k][1] - step) > 0.05 * step) { ts = h[k][0] - 5; break; } return { os: Math.max(0, (mx - step) / step * 100), ts }; }
function posInfo_R54(r, step) { const h = r.hist.filter((v) => v[0] >= 5); const mx = Math.max(...h.map((v) => v[2])); let ts = 0; for (let k = h.length - 1; k >= 0; k--) if (Math.abs(h[k][2] - step) > 0.02 * step) { ts = h[k][0] - 5; break; } return { os: Math.max(0, (mx - step) / step * 100), ts }; }
const SPECV_R54 = { os: 16, ts: 9 }, SPECP_R54 = { os: 1, ts: 20 }, MOVE_R54 = { vmax: 60 / 180 * Math.PI * SV_R54.gear, tc: 0.15 }, FE_R54 = 0.02, OSJ_R54 = 0.01;
const PR_R54 = { v: 100, k: 40 }, PFE_R54 = PR_R54.v / PR_R54.k, J2D_R54 = 180 / Math.PI / SV_R54.gear;
function moveInfo_R54(r) { const seg = r.hist.filter((v) => v[0] > 65 && v[0] < 195), fe = Math.max(...seg.map((v) => Math.abs(v[4]))) * J2D_R54, end = r.hist.filter((v) => v[0] > 260), os = Math.max(0, ...end.map((v) => v[2] - v[5])) * J2D_R54; return { fe, os }; }
const DEMO_R54 = { kv: 6.67, ti: 4, kpp: 200, ff: 1 };

WQ.lab({
  title: ["R5-4 电流、速度、位置三环整定", "R5-4 Tuning the current, speed and position loops"],
  goal: ["伺服驱动器是三个环套在一起：电流环最快（R5-3 已整定），外面是速度环 PI，最外面是位置环 P。按带宽从里往外整定速度环和位置环，再用速度前馈消掉匀速运动的跟随误差，交出一套整定好的参数和报告；最后算 3D 打印机的跟随误差。",
         "A servo drive is three nested loops: the fastest current loop (tuned in R5-3), a speed PI around it and a position P outside. Tune the speed and position loops from the inside out by bandwidth, then remove constant-speed following error with velocity feedforward, delivering a tuned parameter set and report; finally work out a 3D printer's following error."],
  scenes: [
    { id: "bench", name: ["速度环与位置环", "Speed and position loops"], hide: ["ff", "pin"],
      problem: { title: ["实验台：从里往外，一环一环调", "Test rig: from the inside out, one loop at a time"],
                 text: ["电流环带宽 7000 rad/s。先调速度环：速度阶跃 1 rad/s，超调 ≤ 16%、9 ms 内进入 ±5%（参考 K_v = Jω_v/K_t、T_i = 4/ω_v，J = 4.8×10⁻⁴ kg·m²、K_t = 0.072 N·m/A）。再调位置环：位置阶跃 0.1 rad，超调 ≤ 1%、20 ms 内进入 ±2%（位置环带宽约为速度环的 1/4）。", "Current-loop bandwidth 7000 rad/s. First the speed loop: a 1 rad/s step with overshoot ≤ 16% and within ±5% by 9 ms (guide: K_v = Jω_v/K_t, T_i = 4/ω_v, J = 4.8×10⁻⁴ kg·m², K_t = 0.072 N·m/A). Then the position loop: a 0.1 rad step with overshoot ≤ 1% and within ±2% by 20 ms (position bandwidth about a quarter of the speed loop's)."] } },
    { id: "robot", robot: true, name: ["匀速运动的跟随误差", "Following error at constant speed"], hide: ["pin"],
      problem: { title: ["机器人问题：涂胶时关节总是“慢半拍”", "Robot problem: when dispensing glue the joint always lags a little"],
                 text: ["关节以 60°/s 匀速走一段（减速比 50）。纯位置环 P 控制时，关节总落后指令 ω/K_pp，涂胶轨迹就偏了。速度前馈 k_ff，让匀速段关节跟随误差 ≤ 0.02°、停下时过冲 ≤ 0.01°。", "The joint moves at a constant 60°/s (50:1 gear). Under pure position-P control it always lags the command by ω/K_pp, so the glue bead drifts. Add velocity feedforward k_ff so the joint following error is ≤ 0.02° at constant speed and overshoot at the stop ≤ 0.01°."] } },
    { id: "life", name: ["3D 打印机拐角", "3D printer corners"], hide: ["kv", "ti", "kpp", "ff"],
      problem: { title: ["生活中的例子：打印机走快了，方角会变圆", "Everyday example: printed fast, square corners come out rounded"],
                 text: ["喷头以 100 mm/s 走直线，位置环增益 40 1/s（示例值，没有前馈）。喷头实际位置落后指令多少毫米？到了拐角，这个落后量会把尖角“抹圆”。", "The nozzle travels at 100 mm/s with a position gain of 40 1/s (sample value, no feedforward). How many millimetres does the actual nozzle lag the command? At a corner this lag rounds off the point."] } },
  ],
  params: [
    { id: "kv", name: ["速度环 K_v", "Speed K_v"], min: 0.1, max: 15, step: 0.01, value: 1, unit: "A·s/rad", digits: 2 },
    { id: "ti", name: ["速度环积分时间 T_i", "Speed integral time T_i"], min: 0.5, max: 50, step: 0.1, value: 20, unit: "ms", digits: 1 },
    { id: "kpp", name: ["位置环 K_pp", "Position K_pp"], min: 10, max: 400, step: 5, value: 50, unit: "1/s", digits: 0 },
    { id: "ff", name: ["速度前馈 k_ff", "Velocity feedforward k_ff"], min: 0, max: 1, step: 0.05, value: 0, unit: "", digits: 2 },
    { id: "pin", name: ["你算出的跟随误差", "Your following error"], min: 0, max: 10, step: 0.01, value: 0, unit: "mm", digits: 2 },
  ],
  buttons: [{ id: "vstep", name: ["速度阶跃", "Speed step"], primary: true }, { id: "pstep", name: ["位置阶跃", "Position step"] }, { id: "move", name: ["走匀速动作", "Run the move"] }, { id: "psub", name: ["提交误差", "Submit error"] }],
  tasks: [
    { id: "spd", text: ["实验台：整定速度环，速度阶跃超调 ≤ 16%、9 ms 内进入 ±5%。", "Rig: tune the speed loop: step overshoot ≤ 16% and within ±5% by 9 ms."], demo: { scene: "bench", set: { kv: DEMO_R54.kv, ti: DEMO_R54.ti }, press: ["vstep"], wait: 1 } },
    { id: "pos", text: ["实验台：速度环合格后整定位置环，位置阶跃超调 ≤ 1%、20 ms 内进入 ±2%。", "Rig: with the speed loop passing, tune the position loop: overshoot ≤ 1% and within ±2% by 20 ms."], demo: { scene: "bench", set: { kv: DEMO_R54.kv, ti: DEMO_R54.ti, kpp: DEMO_R54.kpp }, press: ["pstep"], wait: 1 } },
    { id: "ff", robot: true, text: ["涂胶：速度前馈，匀速段关节跟随误差 ≤ 0.02°、停下过冲 ≤ 0.01°（速度环、位置环要满足实验台指标）。", "Dispensing: add feedforward for joint following error ≤ 0.02° at constant speed and stop overshoot ≤ 0.01° (speed and position loops must meet the rig criteria)."], demo: { scene: "robot", set: DEMO_R54, press: ["move"], wait: 1 } },
    { id: "life", text: ["3D 打印机：算跟随误差，提交（差 2% 以内）。", "3D printer: compute the following error and submit (within 2%)."], demo: { scene: "life", set: { pin: PFE_R54 }, press: ["psub"], wait: 1 } },
  ],
  think: ["为什么要从里往外调，外环带宽要比内环低好几倍？惯量比变大（负载更重）时速度环要怎样改？速度前馈为什么能把跟随误差几乎消掉，它依赖什么（指令速度准确、速度环跟得上）？",
          "Why tune from the inside out, with each outer loop several times slower than the inner one? How must the speed loop change if the inertia ratio grows (a heavier load)? Why does velocity feedforward almost remove the following error, and what does it rely on (an accurate commanded speed, a speed loop that keeps up)?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p, sc = api.scene, f = api.fmt, o = { kv: p.kv, ti: p.ti, kpp: p.kpp, ff: p.ff };
    const spdOk = () => { const i = spdInfo_R54(servo_R54({ ...o, mode: "speed", step: 1, T: 0.06 }), 1); return i.os <= SPECV_R54.os && i.ts <= SPECV_R54.ts; };
    const posOk = () => { const i = posInfo_R54(servo_R54({ ...o, mode: "pos", step: 0.1, T: 0.12 }), 0.1); return i.os <= SPECP_R54.os && i.ts <= SPECP_R54.ts; };
    if (id === "vstep" && sc === "bench") { const r = servo_R54({ ...o, mode: "speed", step: 1, T: 0.06 }), i = spdInfo_R54(r, 1); s.run = r; s.kind = "speed";
      const ok = i.os <= SPECV_R54.os && i.ts <= SPECV_R54.ts; if (ok) api.done("spd");
      s.msg = api.T(`速度阶跃：超调 ${f(i.os, 1)}%、进入 ±5% 用 ${f(i.ts, 1)} ms。`, `Speed step: overshoot ${f(i.os, 1)}%, within ±5% at ${f(i.ts, 1)} ms.`) + (ok ? api.T(" 合格。", " Pass.") : ""); }
    if (id === "pstep" && sc === "bench") { const r = servo_R54({ ...o, mode: "pos", step: 0.1, T: 0.12 }), i = posInfo_R54(r, 0.1); s.run = r; s.kind = "pos";
      const ok = i.os <= SPECP_R54.os && i.ts <= SPECP_R54.ts && spdOk(); if (ok) api.done("pos");
      s.msg = api.T(`位置阶跃：超调 ${f(i.os, 2)}%、进入 ±2% 用 ${f(i.ts, 1)} ms。`, `Position step: overshoot ${f(i.os, 2)}%, within ±2% at ${f(i.ts, 1)} ms.`) + (ok ? api.T(" 合格。", " Pass.") : spdOk() ? "" : api.T(" 速度环还不合格，先调里面的环。", " The speed loop does not pass yet; tune the inner loop first.")); }
    if (id === "move" && sc === "robot") { const r = servo_R54({ ...o, mode: "move", vmax: MOVE_R54.vmax, tc: MOVE_R54.tc, T: 0.35 }), i = moveInfo_R54(r); s.run = r; s.kind = "move";
      const ok = i.fe <= FE_R54 && i.os <= OSJ_R54 && spdOk() && posOk(); if (ok) api.done("ff");
      s.msg = api.T(`匀速段关节跟随误差 ${f(i.fe, 4)}°、停下过冲 ${f(i.os, 4)}°（无前馈时约 ω/K_pp = ${f(MOVE_R54.vmax / p.kpp * J2D_R54, 3)}°）。`, `Joint following error at constant speed ${f(i.fe, 4)}°, stop overshoot ${f(i.os, 4)}° (without feedforward about ω/K_pp = ${f(MOVE_R54.vmax / p.kpp * J2D_R54, 3)}°).`) + (ok ? api.T(" 合格。", " Pass.") : !(spdOk() && posOk()) ? api.T(" 速度环、位置环要先满足实验台指标。", " The speed and position loops must meet the rig criteria first.") : ""); }
    if (id === "psub" && sc === "life") { if (Math.abs(p.pin - PFE_R54) <= 0.02 * PFE_R54) { api.done("life"); s.msg = api.T(`对了：e = v/K = 100/40 = ${f(PFE_R54, 2)} mm。拐角时喷头还没到角点就被指令拉向新方向，角就圆了；加前馈或拐角减速可以改善。`, `Correct: e = v/K = 100/40 = ${f(PFE_R54, 2)} mm. At a corner the nozzle is pulled onto the new direction before reaching the point, so the corner rounds; feedforward or corner slow-down helps.`); }
      else s.msg = api.T("不对：位置环 P 控制下，匀速时误差 × 增益 = 速度。", "Not right: under position-P control at constant speed, error × gain = speed."); }
  },
  results(api, s) { const p = api.p, o = { kv: String(p.kv), ti: String(p.ti), kpp: String(p.kpp), ff: String(p.ff), pfe: PFE_R54.toFixed(2), wv: (p.kv * SV_R54.Kt / SV_R54.J).toFixed(0) };
    const sp = spdInfo_R54(servo_R54({ ...p, mode: "speed", step: 1, T: 0.06 }), 1), ps = posInfo_R54(servo_R54({ ...p, mode: "pos", step: 0.1, T: 0.12 }), 0.1), mv = moveInfo_R54(servo_R54({ ...p, mode: "move", vmax: MOVE_R54.vmax, tc: MOVE_R54.tc, T: 0.35 }));
    o.sos = sp.os.toFixed(1); o.sts = sp.ts.toFixed(1); o.pos = ps.os.toFixed(2); o.pts = ps.ts.toFixed(1); o.fe = mv.fe.toFixed(4); o.mos = mv.os.toFixed(4); o.fe0 = (MOVE_R54.vmax / p.kpp * J2D_R54).toFixed(3); void s; return o; },
  readouts(api, s) {
    const rows = [], f = api.fmt, p = api.p;
    if (api.scene !== "life") rows.push([["当前速度环带宽 ≈ K_v K_t / J", "Speed bandwidth ≈ K_v K_t / J"], `${f(p.kv * SV_R54.Kt / SV_R54.J, 0)} rad/s`]);
    if (api.scene === "life") rows.push([["速度 / 位置环增益", "Speed / position gain"], "100 mm/s / 40 1/s"]);
    if (s.msg) rows.push([["结果", "Result"], s.msg]);
    return rows;
  },
  draw(api, s) {
    const { w, h } = api, css = api.css, mu = css("--muted"), sc = api.scene, ink = css("--ink");
    if (sc === "life") { const x0 = w * 0.15, y0 = h * 0.75, L = h * 0.55; const ctx = api.ctx; ctx.strokeStyle = mu; ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + L, y0); ctx.lineTo(x0 + L, y0 - L); ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = "#e53935"; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + L - 40, y0); ctx.quadraticCurveTo(x0 + L, y0, x0 + L, y0 - 40); ctx.lineTo(x0 + L, y0 - L); ctx.stroke(); ctx.lineWidth = 1;
      api.label(api.T("虚线：指令轨迹　红：实际（拐角被抹圆）", "dashed: command   red: actual (corner rounded)"), w * 0.06, h * 0.1, mu, 12); return; }
    const r = s.run;
    if (!r) { api.label(api.T(sc === "robot" ? "按“走匀速动作”" : "按“速度阶跃”或“位置阶跃”", sc === "robot" ? "press Run the move" : "press Speed step or Position step"), w * 0.3, h * 0.4, mu, 14); return; }
    if (s.kind === "speed") { const o = api.plot(w * 0.08, h * 0.08, w * 0.86, h * 0.54, [{ pts: r.hist.map((v) => [v[0], v[1]]), color: "#1e88e5" }], { xmin: 0, xmax: 60, ymin: 0, ymax: 1.4, xlabel: "t / ms", ylabel: "ω / (rad/s)" }); [0.95, 1.05].forEach((v) => api.line(o.X(0), o.Y(v), o.X(60), o.Y(v), "#fb8c00", 1, [5, 4])); api.line(o.X(5 + SPECV_R54.ts), o.Y(0), o.X(5 + SPECV_R54.ts), o.Y(1.4), css("--line"), 1, [3, 3]); }
    if (s.kind === "pos") { const o = api.plot(w * 0.08, h * 0.08, w * 0.86, h * 0.54, [{ pts: r.hist.map((v) => [v[0], v[2]]), color: "#1e88e5" }], { xmin: 0, xmax: 120, ymin: 0, ymax: 0.14, xlabel: "t / ms", ylabel: "θ / rad" }); [0.098, 0.102].forEach((v) => api.line(o.X(0), o.Y(v), o.X(120), o.Y(v), "#fb8c00", 1, [5, 4])); api.line(o.X(5 + SPECP_R54.ts), o.Y(0), o.X(5 + SPECP_R54.ts), o.Y(0.14), css("--line"), 1, [3, 3]); }
    if (s.kind === "move") { const pts = r.hist.map((v) => [v[0], v[4] * J2D_R54]), lim = Math.max(0.05, Math.ceil(Math.max(...pts.map((v) => Math.abs(v[1]))) * 20) / 20);
      const o = api.plot(w * 0.08, h * 0.08, w * 0.86, h * 0.54, [{ pts, color: "#e53935" }], { xmin: 0, xmax: 350, ymin: -lim, ymax: lim, xlabel: "t / ms", ylabel: api.T("关节跟随误差 / °", "joint following error / °") });
      [FE_R54, -FE_R54].forEach((v) => api.line(o.X(0), o.Y(v), o.X(350), o.Y(v), "#fb8c00", 1, [5, 4])); api.line(o.X(65), o.Y(-lim), o.X(65), o.Y(lim), css("--line"), 1, [3, 3]); api.line(o.X(195), o.Y(-lim), o.X(195), o.Y(lim), css("--line"), 1, [3, 3]); api.label(api.T("匀速段", "constant speed"), o.X(110), o.Y(lim) + 14, mu, 11); }
    api.plot(w * 0.08, h * 0.72, w * 0.86, h * 0.2, [{ pts: r.hist.map((v) => [v[0], v[3]]), color: "#8e24aa" }], { xmin: 0, xmax: r.hist[r.hist.length - 1][0], ymin: -11, ymax: 11, xlabel: "t / ms", ylabel: "i_q / A" });
    void ink;
  },
});
