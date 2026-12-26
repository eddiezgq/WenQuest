// R12-2 多关节同步（综合性，第 207 轮新写）。
// 平面 2R（0.40 / 0.36 m）用末端画一条竖直线：(0.45, 0.10) → (0.45, 0.45) m，五次多项式 0.4 s（峰值约 1.6 m/s，示例值）；主站 1 kHz 发关节设定值，驱动器在两个设定值之间插补。
// 不用同步：关节按报文到达就执行，关节 1 晚 135 µs、关节 2 晚 270 µs（各差一帧），两个关节不在同一时刻换值，末端离开直线；
// 用 SYNC：主站每周期发 SYNC 报文，各关节收到后同时执行上一帧的设定值——统一延时一点，但末端在直线上。路径误差 = 末端离直线的距离。
// 时钟漂移：关节各用自己的晶振（±50 ppm，示例值），两个关节相对漂移最多 100 ppm；隔 T_r 重新对一次时（SYNC 时间戳），偏差最多 100 ppm × T_r。
//   要路径误差 ≤ 0.02 mm，在可选的对时间隔里选最大的。
// 生活：手机时钟晶振误差 20 ppm（示例值），一天不对时走偏 86400 × 20 × 10⁻⁶ = 1.728 s。
const ARM_R122 = { l1: 0.4, l2: 0.36 }, LINE_R122 = { x: 0.45, y0: 0.10, y1: 0.45, T: 0.4 }, TS_R122 = 0.001, FR_R122 = 135e-6, PPM_R122 = 100e-6;
const TRS_R122 = [0.01, 0.05, 0.1, 0.2, 0.5, 1, 2], PHONE_R122 = 86400 * 20e-6;
function ikq_R122(t) { const u = Math.min(Math.max(t / LINE_R122.T, 0), 1), s = 10 * u ** 3 - 15 * u ** 4 + 6 * u ** 5, x = LINE_R122.x, y = LINE_R122.y0 + (LINE_R122.y1 - LINE_R122.y0) * s, A = ARM_R122;
  const c2 = (x * x + y * y - A.l1 ** 2 - A.l2 ** 2) / (2 * A.l1 * A.l2), q2 = -Math.acos(Math.max(-1, Math.min(1, c2))), q1 = Math.atan2(y, x) - Math.atan2(A.l2 * Math.sin(q2), A.l1 + A.l2 * Math.cos(q2)); return [q1, q2]; }
function run_R122(off) {                      // off：两个关节的执行延时 [s]；返回 {hist: [t, 误差 mm], emax}
  const hist = []; let emax = 0;
  for (let i = 0; i <= 2400; i++) { const t = i * 0.0002, q = off.map((o, k) => ikq_R122(t - o)[k]);   // 驱动器在相邻两个设定值之间插补，所以按连续时间算
    const x = ARM_R122.l1 * Math.cos(q[0]) + ARM_R122.l2 * Math.cos(q[0] + q[1]), e = Math.abs(x - LINE_R122.x) * 1000; emax = Math.max(emax, e); if (i % 8 === 0) hist.push([t, e]); }
  return { hist, emax };
}
const NOSYNC_R122 = run_R122([FR_R122, 2 * FR_R122]), SYNC_R122 = run_R122([2 * FR_R122 + 0.0001, 2 * FR_R122 + 0.0001]);
const drift_R122 = (tr) => run_R122([0.0005, 0.0005 + PPM_R122 * tr]).emax;
const BESTTR_R122 = Math.max(...TRS_R122.filter((t) => drift_R122(t) <= 0.02)), runs_R122 = {};

WQ.lab({
  title: ["R12-2 多关节同步", "R12-2 Multi-joint synchronisation"],
  goal: ["看关节按报文先后各自执行时，末端为什么画不直；用 SYNC 让各关节同时执行；再看各关节晶振漂移，定多久重新对一次时；最后算手机时钟一天走偏多少。",
         "See why the tool path bends when joints act on setpoints in the order the frames arrive; use SYNC so all joints act together; then, with each joint's crystal drifting, decide how often to re-synchronise; finally work out how far a phone clock drifts in a day."],
  scenes: [
    { id: "bench", name: ["同步与不同步", "With and without SYNC"], hide: ["tr", "pin"],
      problem: { title: ["实验台：每个关节都对，末端却歪了", "Test rig: every joint is right, yet the tool path is off"],
                 text: ["末端以五次多项式在 0.4 s 内画一条 0.35 m 的竖直线。不用同步时，关节 1、2 在各自报文到达时执行（差 135 µs）；用 SYNC 时两个关节在同一时刻执行。各跑一遍，比较末端离直线最远多少。", "The tool draws a 0.35 m vertical line in 0.4 s on a quintic. Without SYNC, joints 1 and 2 act when their frames arrive (135 µs apart); with SYNC they act at the same instant. Run both and compare how far the tool strays from the line."] } },
    { id: "robot", robot: true, name: ["晶振漂移与对时", "Crystal drift and re-sync"], hide: ["sync", "pin"],
      problem: { title: ["机器人问题：各关节的钟走得不一样快", "Robot problem: the joints' clocks run at slightly different speeds"],
                 text: ["用 SYNC 的时间戳对时，但两次对时之间各关节靠自己的晶振（相对漂移最多 100 ppm）。对时间隔 T_r 越长，偏差越大。要路径误差 ≤ 0.02 mm，T_r 最长选哪一档？", "Clocks are aligned at each SYNC time stamp, but between alignments each joint runs on its own crystal (up to 100 ppm relative drift). The longer the interval T_r, the larger the offset. For path error ≤ 0.02 mm, what is the longest T_r allowed?"] } },
    { id: "life", name: ["手机对时", "Phone clock"], hide: ["sync", "tr"],
      problem: { title: ["生活中的例子：手机为什么要联网对时", "Everyday example: why does a phone sync its clock over the network?"],
                 text: ["手机晶振误差 20 ppm（示例值）。一整天不对时，时钟会走偏多少秒？", "The phone's crystal is off by 20 ppm (sample value). Without syncing for a whole day, how many seconds does its clock drift?"] } },
  ],
  params: [
    { id: "sync", name: ["SYNC：0 不用 / 1 用", "SYNC: 0 off / 1 on"], min: 0, max: 1, step: 1, value: 0, unit: "", digits: 0 },
    { id: "tr", name: ["对时间隔档：0 0.01 / 1 0.05 / 2 0.1 / 3 0.2 / 4 0.5 / 5 1 / 6 2 s", "Re-sync interval: 0 0.01 / 1 0.05 / 2 0.1 / 3 0.2 / 4 0.5 / 5 1 / 6 2 s"], min: 0, max: 6, step: 1, value: 6, unit: "", digits: 0 },
    { id: "pin", name: ["你算出的一天漂移", "Your drift per day"], min: 0, max: 10, step: 0.001, value: 0, unit: "s", digits: 3 },
  ],
  buttons: [{ id: "run", name: ["画一条线", "Draw the line"], primary: true }, { id: "tsub", name: ["用这个对时间隔", "Use this interval"] }, { id: "psub", name: ["提交漂移", "Submit drift"] }],
  tasks: [
    { id: "cmp", text: ["实验台：不用和用 SYNC 各画一次，比较路径误差（表 1）。", "Rig: draw once without and once with SYNC and compare the path errors (Table 1)."],
      demo: { scene: "bench", steps: [{ set: { sync: 0 }, press: ["run"] }, { set: { sync: 1 }, press: ["run"] }], press: [], wait: 1 } },
    { id: "tr", robot: true, text: ["对时：选路径误差 ≤ 0.02 mm 的最长对时间隔（要先画过）。", "Re-sync: choose the longest interval keeping path error ≤ 0.02 mm (draw it first)."], demo: { scene: "robot", set: { tr: TRS_R122.indexOf(BESTTR_R122) }, press: ["run", "tsub"], wait: 1 } },
    { id: "life", text: ["手机：算一天的漂移，提交（差 1% 以内）。", "Phone: compute the drift per day and submit (within 1%)."], demo: { scene: "life", set: { pin: +PHONE_R122.toFixed(3) }, press: ["psub"], wait: 1 } },
  ],
  think: ["为什么“每个关节都按指令走了”末端还会歪——误差和末端速度、两个关节的时间差各是什么关系？SYNC 加了一点统一延时，为什么不影响路径？EtherCAT 的分布式时钟和 CAN 的 SYNC 有什么不同？",
          "Why does the tool stray even though every joint follows its command — how does the error depend on tool speed and on the time offset? SYNC adds a common delay: why does that not bend the path? How do EtherCAT distributed clocks differ from CAN SYNC?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p, sc = api.scene, f = api.fmt;
    if (id === "run" && sc === "bench") { const r = p.sync ? SYNC_R122 : NOSYNC_R122; s.run = r; runs_R122[p.sync] = r.emax; if (runs_R122[0] != null && runs_R122[1] != null) api.done("cmp");
      s.msg = api.T(`${p.sync ? "用 SYNC" : "不用 SYNC"}：末端离直线最远 ${f(r.emax, 4)} mm。`, `${p.sync ? "With SYNC" : "Without SYNC"}: largest distance from the line ${f(r.emax, 4)} mm.`); }
    if (id === "run" && sc === "robot") { const tr = TRS_R122[p.tr], e = drift_R122(tr); s.run = run_R122([0.0005, 0.0005 + PPM_R122 * tr]); s.key = p.tr;
      s.msg = api.T(`对时间隔 ${tr} s：两关节偏差最多 ${f(PPM_R122 * tr * 1e6, 0)} µs，路径误差 ${f(e, 4)} mm。`, `Interval ${tr} s: up to ${f(PPM_R122 * tr * 1e6, 0)} µs offset, path error ${f(e, 4)} mm.`); }
    if (id === "tsub" && sc === "robot") { if (s.key !== p.tr) { s.msg = api.T("先按这个间隔画一次。", "Draw with this interval first."); return; } const tr = TRS_R122[p.tr];
      if (tr === BESTTR_R122) { api.done("tr"); s.msg = api.T(`对了：${tr} s 时误差 ${f(drift_R122(tr), 4)} mm；再长一档就超 0.02 mm。`, `Correct: ${f(drift_R122(tr), 4)} mm at ${tr} s; the next step up exceeds 0.02 mm.`); }
      else s.msg = drift_R122(tr) > 0.02 ? api.T("超过 0.02 mm 了。", "Over 0.02 mm.") : api.T("满足，但还能隔更久再对。", "It passes, but a longer interval would too."); }
    if (id === "psub" && sc === "life") { if (Math.abs(p.pin - PHONE_R122) <= 0.01 * PHONE_R122) { api.done("life"); s.msg = api.T(`对了：86400 × 20 × 10⁻⁶ = ${f(PHONE_R122, 3)} s，一个月差将近一分钟。`, `Correct: 86400 × 20 × 10⁻⁶ = ${f(PHONE_R122, 3)} s, nearly a minute a month.`); } else s.msg = api.T("不对：一天的秒数 × 相对误差。", "Not right: seconds in a day × relative error."); }
  },
  results(api) { return { e0: runs_R122[0] != null ? runs_R122[0].toFixed(4) : "", e1: runs_R122[1] != null ? runs_R122[1].toFixed(4) : "", tr: String(TRS_R122[api.p.tr]), etr: drift_R122(TRS_R122[api.p.tr]).toFixed(4), best: String(BESTTR_R122), phone: PHONE_R122.toFixed(3) }; },
  readouts(api, s) { const rows = [], f = api.fmt; if (api.scene === "bench") rows.push([["不用 / 用 SYNC 的误差", "Error without / with SYNC"], `${runs_R122[0] != null ? f(runs_R122[0], 4) : "—"} / ${runs_R122[1] != null ? f(runs_R122[1], 4) : "—"} mm`]); if (s.msg) rows.push([["结果", "Result"], s.msg]); return rows; },
  draw(api, s) {
    const { w, h } = api, css = api.css, mu = css("--muted"), sc = api.scene, ink = css("--ink");
    if (sc === "life") { const cx = w * 0.45, cy = h * 0.5; api.rect(cx - 60, cy - 110, 120, 220, "#263238", ink, 16); api.label("23:59:58", cx, cy, "#fff", 18, "center"); api.label("+1.728 s / " + api.T("天", "day"), cx, cy + 40, "#ffcc80", 12, "center"); return; }
    const r = s.run, lim = r ? Math.max(0.03, Math.ceil(r.emax * 120) / 100) : 0.1;
    const o = api.plot(w * 0.08, h * 0.08, w * 0.56, h * 0.7, r ? [{ pts: r.hist, color: "#e53935" }] : [], { xmin: 0, xmax: 0.48, ymin: 0, ymax: lim, xlabel: "t / s", ylabel: api.T("末端离直线 / mm", "distance from line / mm") });
    if (sc === "robot") api.line(o.X(0), o.Y(0.02), o.X(0.48), o.Y(0.02), "#fb8c00", 1, [5, 4]);
    if (!r) api.label(api.T("按“画一条线”", "press Draw the line"), o.X(0.1), o.Y(lim / 2), mu, 13);
    const S = h * 0.6, ox = w * 0.7, oy = h * 0.72, A = ARM_R122, q = ikq_R122(0.2), E = [A.l1 * Math.cos(q[0]), A.l1 * Math.sin(q[0])];
    api.line(ox + LINE_R122.x * S * 0.9, oy - LINE_R122.y0 * S * 0.9, ox + LINE_R122.x * S * 0.9, oy - LINE_R122.y1 * S * 0.9, css("--line"), 2, [4, 3]);
    api.line(ox, oy, ox + E[0] * S * 0.9, oy - E[1] * S * 0.9, "#90a4ae", 6); api.line(ox + E[0] * S * 0.9, oy - E[1] * S * 0.9, ox + LINE_R122.x * S * 0.9, oy - ((LINE_R122.y0 + LINE_R122.y1) / 2) * S * 0.9, "#b0bec5", 5); api.circle(ox, oy, 5, "#fff", ink);
    void ink;
  },
});
