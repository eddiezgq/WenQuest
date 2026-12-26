// R5-5 抱闸与受控停车（验证性，第 207 轮新写）。
// 竖直平面里的关节（关节侧，示例值）：惯量 0.6 kg·m²，水平时重力矩 20 N·m（按 cos θ 变），抱闸力矩 40 N·m、闭合延时 30 ms，电机最大力矩 60 N·m；从 10° 起算。
// 停止类别（按 IEC 60204-1 的分类）：0 类——立即切断电机能量（STO），抱闸 30 ms 后才闭合，这段时间关节在重力下自由下落；
//   1 类——电机按设定减速度受控减速，停稳后再断能量、闭抱闸；电机要保持力矩到抱闸真正闭合（保持时间 ≥ 30 ms），否则交接空档里关节会掉一下。积分步长 0.1 ms。
// 静止托住时突然 0 类停止：下落 ½αt_b² + v²/(2α_b)，α = τ_g/J、α_b = (T_b − τ_g)/J——约 1.7°。
// 机器人：协作机器人向下 60°/s 运动中急停：用 1 类停止，停止角 ≤ 3°，停稳后下沉 ≤ 0.05°。
// 生活：汽车 50 km/h 刹车：反应 1 s 加 7 m/s² 减速，停车距离 v t + v²/(2a) = 27.7 m（示例值）。
const JT_R55 = { J: 0.6, tg: 20, Tb: 40, Tm: 60, tb: 0.03 }, DR_R55 = Math.PI / 180;   // 关节侧：惯量、水平时重力矩、抱闸力矩、电机最大力矩、抱闸闭合延时
function stop_R55(o) {                        // o: {cat: 0 | 1, v0 (°/s，负 = 向下), a (°/s²), th (s 电机保持时间), react (s)}；返回 [t, θ°, ω°/s, 电机力矩, 抱闸?]
  const dt = 1e-4, hist = []; let th = 10 * DR_R55, w = o.v0 * DR_R55, tStop = null, tBrake = o.cat === 0 ? JT_R55.tb : null, ang0 = th, still = false;
  for (let i = 0; i <= 0.8 / dt; i++) {
    const t = i * dt, g = -JT_R55.tg * Math.cos(th);              // 重力矩（让关节往下）
    let Tm = 0;
    if (o.cat === 1) {
      if (tStop === null) { if (t < o.react) Tm = -g; else { const need = JT_R55.J * (-Math.sign(w) * o.a * DR_R55) - g; Tm = Math.max(-JT_R55.Tm, Math.min(JT_R55.Tm, need)); if (Math.abs(w) < 0.002) { tStop = t; tBrake = t + JT_R55.tb; } } }
      else if (t < tStop + o.th) Tm = -g - 200 * w;                // 停下后电机保持（带一点阻尼）
    }
    const braking = tBrake !== null && t >= tBrake;
    let net = Tm + g, acc;
    if (braking) { if (still || Math.abs(w) < 1e-3) { if (Math.abs(net) <= JT_R55.Tb) { w = 0; acc = 0; still = true; } else acc = (net - Math.sign(net) * JT_R55.Tb) / JT_R55.J; } else acc = (net - Math.sign(w) * JT_R55.Tb) / JT_R55.J; }
    else acc = net / JT_R55.J;
    if (!(braking && still)) { const w1 = w + acc * dt; if (braking && w * w1 < 0) { w = 0; still = true; } else w = w1; th += w * dt; }
    if (i % 20 === 0) hist.push([t, th / DR_R55, w / DR_R55, Tm, braking ? 1 : 0]);
  }
  const stopAng = Math.abs(hist[hist.length - 1][1] - ang0 / DR_R55);
  const tStill = (() => { for (let k = 0; k < hist.length; k++) if (hist.slice(k).every((v) => Math.abs(v[2]) < 0.05)) return hist[k][0]; return Infinity; })();
  const droop = tStop !== null ? Math.abs(hist[hist.length - 1][1] - (hist.find((v) => v[0] >= tStop) || hist[hist.length - 1])[1]) : 0;
  return { hist, stopAng, tStill, droop };
}
const HOLD_R55 = stop_R55({ cat: 0, v0: 0 }).stopAng, ROB_R55 = { ang: 3, droop: 0.05 }, CAR_R55 = { v: 50 / 3.6, t: 1, a: 7 }, DCAR_R55 = CAR_R55.v * CAR_R55.t + CAR_R55.v ** 2 / (2 * CAR_R55.a);
const runs_R55 = {};

WQ.lab({
  title: ["R5-5 抱闸与受控停车", "R5-5 Holding brakes and controlled stops"],
  goal: ["看竖直关节断电时抱闸来不及闭合会掉多少；比较 0 类（直接断电）和 1 类（受控减速再断电）停止；给协作机器人定急停的减速度和电机保持时间，使停得快又不下沉；再算汽车的停车距离。",
         "See how far a vertical joint drops on power loss before the brake closes; compare a category 0 stop (power cut at once) with category 1 (controlled deceleration, then power off); set a cobot's emergency-stop deceleration and motor hold time so it stops fast without sagging; finally work out a car's stopping distance."],
  scenes: [
    { id: "bench", name: ["竖直关节停车", "Stopping a vertical joint"], hide: ["dpin", "din"],
      problem: { title: ["实验台：断电那一刻，抱闸还没合上", "Test rig: at power loss, the brake has not yet closed"],
                 text: ["关节惯量 0.6 kg·m²，水平时重力矩 20 N·m，抱闸 40 N·m、闭合要 30 ms，电机最多 60 N·m。先算：静止托住时突然 0 类停止，关节一共往下掉多少度（下落 + 抱闸刹住）？按“停车”验证。再让关节以 60°/s 向下运动，分别做 0 类和 1 类停止比较。", "Joint inertia 0.6 kg·m², gravity 20 N·m at horizontal, brake 40 N·m taking 30 ms to close, motor up to 60 N·m. First compute how far the joint drops in total (fall plus braking) on a category 0 stop while holding still; press Stop to check. Then compare category 0 and 1 stops from 60°/s moving down."] } },
    { id: "robot", robot: true, name: ["协作机器人急停", "Cobot emergency stop"], hide: ["cat", "v0", "dpin", "din"],
      problem: { title: ["机器人问题：急停要快，停住了还不能往下沉", "Robot problem: stop fast, and do not sag once stopped"],
                 text: ["关节以 60°/s 向下运动时按下急停，用 1 类停止：电机按减速度 a 减速（不能超过电机力矩），停稳后保持 t_h 再断电。要求停止角 ≤ 3°、停稳后下沉 ≤ 0.05°。", "An e-stop at 60°/s moving down, handled as category 1: the motor decelerates at a (within its torque), holds for t_h after standstill, then power goes off. Required: stopping angle ≤ 3°, sag after standstill ≤ 0.05°."] } },
    { id: "life", name: ["汽车停车距离", "Car stopping distance"], hide: ["cat", "v0", "a", "th", "dpin"],
      problem: { title: ["生活中的例子：从看见到停下，车走了多远", "Everyday example: from seeing to stopping, how far does the car go?"],
                 text: ["50 km/h，司机反应 1 s（这段车照原速走，像抱闸的闭合延时），然后以 7 m/s² 刹车。停车距离多少米？", "At 50 km/h the driver takes 1 s to react (the car keeps its speed, like the brake's closing delay), then brakes at 7 m/s². What is the stopping distance in metres?"] } },
  ],
  params: [
    { id: "cat", name: ["停止类别：0 / 1", "Stop category: 0 / 1"], min: 0, max: 1, step: 1, value: 0, unit: "", digits: 0 },
    { id: "v0", name: ["停车前速度（负 = 向下）", "Speed before stop (negative = down)"], min: -90, max: 0, step: 5, value: 0, unit: "°/s", digits: 0 },
    { id: "a", name: ["1 类减速度 a", "Category 1 deceleration a"], min: 100, max: 3000, step: 50, value: 300, unit: "°/s²", digits: 0 },
    { id: "th", name: ["停稳后电机保持 t_h", "Motor hold after standstill t_h"], min: 0, max: 0.1, step: 0.005, value: 0, unit: "s", digits: 3 },
    { id: "dpin", name: ["你算出的下落角度", "Your drop angle"], min: 0, max: 5, step: 0.01, value: 0, unit: "°", digits: 2 },
    { id: "din", name: ["你算出的停车距离", "Your stopping distance"], min: 0, max: 60, step: 0.1, value: 0, unit: "m", digits: 1 },
  ],
  buttons: [{ id: "stop", name: ["停车", "Stop"], primary: true }, { id: "dsub", name: ["提交下落角度", "Submit drop"] }, { id: "csub", name: ["提交停车距离", "Submit distance"] }],
  tasks: [
    { id: "drop", text: ["实验台：静止（速度 0）时 0 类停止，先算下落角度，按“停车”验证，提交（差 5% 以内）。", "Rig: a category 0 stop from standstill; compute the drop, press Stop to check, and submit (within 5%)."],
      demo: { scene: "bench", set: { cat: 0, v0: 0, dpin: +HOLD_R55.toFixed(2) }, press: ["stop", "dsub"], wait: 1 } },
    { id: "cmp", text: ["实验台：以 −60°/s 运动，0 类和 1 类（a = 600°/s²、t_h = 0.05 s）各停一次，比较停止角（表 1）。", "Rig: from −60°/s, stop once in category 0 and once in category 1 (a = 600°/s², t_h = 0.05 s); compare the stopping angles (Table 1)."],
      demo: { scene: "bench", steps: [{ set: { cat: 0, v0: -60 }, press: ["stop"] }, { set: { cat: 1, v0: -60, a: 600, th: 0.05 }, press: ["stop"] }], press: [], wait: 1 } },
    { id: "rob", robot: true, text: ["协作机器人急停：1 类，停止角 ≤ 3°、停稳后下沉 ≤ 0.05°。", "Cobot e-stop: category 1, stopping angle ≤ 3°, sag after standstill ≤ 0.05°."], demo: { scene: "robot", set: { a: 1000, th: 0.05 }, press: ["stop"], wait: 1 } },
    { id: "life", text: ["汽车：算停车距离，提交（差 2% 以内）。", "Car: compute the stopping distance and submit (within 2%)."], demo: { scene: "life", set: { din: +DCAR_R55.toFixed(1) }, press: ["csub"], wait: 1 } },
  ],
  think: ["为什么竖直轴的抱闸要“常闭”（断电即合）？1 类停止为什么比 0 类停得近，什么时候又必须用 0 类？电机保持时间小于抱闸闭合时间会怎样？安全距离为什么要按最慢的停止来算？",
          "Why must a vertical axis brake be normally closed (applied without power)? Why does a category 1 stop come to rest sooner than category 0, and when must category 0 be used anyway? What happens if the motor hold time is shorter than the brake's closing time? Why are safety distances based on the slowest stop?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p, sc = api.scene, f = api.fmt;
    if (id === "stop" && sc !== "life") {
      const o = sc === "robot" ? { cat: 1, v0: -60, a: p.a, th: p.th, react: 0.01 } : { cat: p.cat, v0: p.v0, a: p.a, th: p.th, react: 0.01 }, r = stop_R55(o); s.run = r; s.key = `${o.cat}|${o.v0}`;
      if (sc === "bench") { if (o.v0 === -60 && o.cat === 0) runs_R55.c0 = r.stopAng; if (o.v0 === -60 && o.cat === 1 && p.a === 600 && p.th === 0.05) runs_R55.c1 = r.stopAng; if (runs_R55.c0 != null && runs_R55.c1 != null) api.done("cmp"); }
      if (sc === "robot" && r.stopAng <= ROB_R55.ang && r.droop <= ROB_R55.droop) api.done("rob");
      s.msg = api.T(`${o.cat} 类停止：停止角 ${f(r.stopAng, 2)}°，用时 ${isFinite(r.tStill) ? f(r.tStill, 3) + " s" : "—"}${o.cat === 1 ? `，停稳后下沉 ${f(r.droop, 3)}°` : ""}。`, `Category ${o.cat}: stopping angle ${f(r.stopAng, 2)}°, ${isFinite(r.tStill) ? f(r.tStill, 3) + " s" : "—"}${o.cat === 1 ? `, sag after standstill ${f(r.droop, 3)}°` : ""}.`) +
        (sc === "robot" ? (r.stopAng <= ROB_R55.ang && r.droop <= ROB_R55.droop ? api.T(" 合格。", " Pass.") : r.droop > ROB_R55.droop ? api.T(" 停住后又掉了一下：电机断得比抱闸合上还早。", " It sagged after stopping: the motor let go before the brake closed.") : api.T(" 停得不够快。", " Not stopping fast enough.")) : "");
    }
    if (id === "dsub" && sc === "bench") { if (!s.run || s.key !== "0|0") { s.msg = api.T("先在速度 0、0 类下停一次车。", "Stop once in category 0 from standstill first."); return; }
      if (Math.abs(p.dpin - HOLD_R55) <= 0.05 * HOLD_R55) { api.done("drop"); s.msg = api.T(`对了：实测 ${f(HOLD_R55, 2)}°（30 ms 自由下落约 0.86°，抱闸再刹约 0.86°）。`, `Correct: ${f(HOLD_R55, 2)}° measured (about 0.86° falling for 30 ms, about 0.86° more while braking).`); }
      else s.msg = api.T(`实测 ${f(HOLD_R55, 2)}°。分两段：30 ms 里 α = τ_g/J 自由下落，然后抱闸以 (T_b − τ_g)/J 减速。`, `Measured ${f(HOLD_R55, 2)}°. Two parts: free fall at α = τ_g/J for 30 ms, then braking at (T_b − τ_g)/J.`); }
    if (id === "csub" && sc === "life") { if (Math.abs(p.din - DCAR_R55) <= 0.02 * DCAR_R55) { api.done("life"); s.msg = api.T(`对了：反应 ${f(CAR_R55.v, 1)} m + 刹车 ${f(CAR_R55.v ** 2 / 14, 1)} m = ${f(DCAR_R55, 1)} m，一半是在“反应”里走掉的。`, `Correct: ${f(CAR_R55.v, 1)} m reacting + ${f(CAR_R55.v ** 2 / 14, 1)} m braking = ${f(DCAR_R55, 1)} m; half goes during the reaction.`); }
      else s.msg = api.T("不对：反应段 v·t 加刹车段 v²/(2a)，速度先换成 m/s。", "Not right: v·t while reacting plus v²/(2a) braking, with v in m/s."); }
  },
  results(api, s) { const o = { hold: HOLD_R55.toFixed(2), c0: runs_R55.c0 != null ? runs_R55.c0.toFixed(2) : "", c1: runs_R55.c1 != null ? runs_R55.c1.toFixed(2) : "", a: String(api.p.a), th: String(api.p.th), car: DCAR_R55.toFixed(1) };
    if (s.run) { o.ang = s.run.stopAng.toFixed(2); o.droop = s.run.droop.toFixed(3); o.t = isFinite(s.run.tStill) ? s.run.tStill.toFixed(3) : ""; } return o; },
  readouts(api, s) {
    const rows = [], f = api.fmt;
    if (api.scene === "bench") rows.push([["−60°/s 停止角：0 类 / 1 类", "Stopping angle from −60°/s: cat. 0 / cat. 1"], `${runs_R55.c0 != null ? f(runs_R55.c0, 2) + "°" : "—"} / ${runs_R55.c1 != null ? f(runs_R55.c1, 2) + "°" : "—"}`]);
    if (api.scene === "robot") rows.push([["要求", "Requirement"], api.T("停止角 ≤ 3°、下沉 ≤ 0.05°", "stopping angle ≤ 3°, sag ≤ 0.05°")]);
    if (s.msg) rows.push([["结果", "Result"], s.msg]);
    return rows;
  },
  draw(api, s) {
    const { w, h } = api, css = api.css, mu = css("--muted"), sc = api.scene, ink = css("--ink");
    if (sc === "life") { const y = h * 0.6, x0 = w * 0.08, x1 = w * 0.92, L = x1 - x0, tot = DCAR_R55, xr = x0 + L * CAR_R55.v / tot;
      api.line(x0, y, x1, y, ink, 2); api.rect(x0, y - 30, 50, 24, "#1e88e5", ink, 6); api.rect(x0, y + 10, xr - x0, 10, "#fb8c00"); api.rect(xr, y + 10, x1 - xr, 10, "#e53935");
      api.label(api.T("反应 1 s", "reaction 1 s"), (x0 + xr) / 2, y + 40, "#ef6c00", 12, "center"); api.label(api.T("刹车 7 m/s²", "braking 7 m/s²"), (xr + x1) / 2, y + 40, css("--red"), 12, "center"); api.label("50 km/h", x0, y - 40, ink, 12); return; }
    const r = s.run;
    if (!r) { api.label(api.T("按“停车”", "press Stop"), w * 0.35, h * 0.4, mu, 14); return; }
    const a0 = r.hist[0][1], pts = r.hist.map((v) => [v[0], v[1] - a0]), mn = Math.min(...pts.map((v) => v[1]));
    const o = api.plot(w * 0.08, h * 0.08, w * 0.6, h * 0.5, [{ pts, color: "#1e88e5" }], { xmin: 0, xmax: 0.4, ymin: Math.floor(mn - 1), ymax: 1, xlabel: "t / s", ylabel: api.T("角度变化 / °", "angle change / °") });
    const tb = r.hist.find((v) => v[4]); if (tb) { api.line(o.X(tb[0]), o.Y(Math.floor(mn - 1)), o.X(tb[0]), o.Y(1), "#e53935", 1, [5, 4]); api.label(api.T("抱闸合上", "brake closed"), o.X(tb[0]) + 4, o.Y(0.6), css("--red"), 11); }
    api.plot(w * 0.08, h * 0.68, w * 0.6, h * 0.24, [{ pts: r.hist.map((v) => [v[0], v[3]]), color: "#8e24aa" }], { xmin: 0, xmax: 0.4, ymin: -65, ymax: 65, xlabel: "t / s", ylabel: api.T("电机力矩 / N·m", "motor torque / N·m") });
    const cx = w * 0.84, cy = h * 0.42, L = 90, ang = r.hist[r.hist.length - 1][1] * DR_R55;
    api.rect(cx - 16, cy - 16, 32, 32, "#cfd8dc", ink, 4); api.line(cx, cy, cx + L * Math.cos(ang), cy - L * Math.sin(ang), "#90a4ae", 10); api.circle(cx, cy, 6, "#fff", ink);
    api.label(api.T("竖直平面关节", "vertical-plane joint"), cx, cy + 60, mu, 11, "center");
  },
});
