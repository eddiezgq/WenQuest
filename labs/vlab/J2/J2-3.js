// J2-3 示波器使用（第 207 轮新写）。
// 屏幕 10 × 8 格。垂直灵敏度 0.1–5 V/格，扫描速度 1 μs–10 ms/格，触发电平；X-Y 方式看李萨如图形。
// 触发电平超出信号范围时扫描不同步，波形左右跑动。
// 真值（学生不知道）：未知正弦 f = 1370 Hz、Vpp = 3.20 V；电机驱动 PWM 20.0 kHz、0–5 V、占空比 37.0%；X 输入 50.0 Hz。
const VD_J23 = [0.1, 0.2, 0.5, 1, 2, 5], TD_J23 = [1e-6, 2e-6, 5e-6, 1e-5, 2e-5, 5e-5, 1e-4, 2e-4, 5e-4, 1e-3, 2e-3, 5e-3, 1e-2];
const SIG_J23 = { sig: { f: 1370, A: 1.6 }, pwm: { f: 20000, duty: 0.37, V: 5 } };
const fmtT_J23 = (t) => (t >= 1e-3 ? `${t * 1e3} ms` : `${Math.round(t * 1e6)} μs`);
const v_J23 = (sc, t) => (sc === "pwm" ? ((t * SIG_J23.pwm.f) % 1 < SIG_J23.pwm.duty ? 5 : 0) : SIG_J23.sig.A * Math.sin(2 * Math.PI * SIG_J23.sig.f * t));
const lisRec_J23 = [];

WQ.lab({
  title: ["J2-3 示波器使用", "J2-3 Using an oscilloscope"],
  goal: ["调垂直灵敏度、扫描速度和触发，读出电压幅度、周期和频率；用李萨如图形比较频率。",
         "Set the vertical scale, sweep speed and trigger; read amplitude, period and frequency; compare frequencies with Lissajous figures."],
  scenes: [
    { id: "sig", name: ["未知正弦信号", "Unknown sine wave"], hide: ["fy", "duty"] },
    { id: "pwm", robot: true, name: ["电机驱动 PWM", "Motor-drive PWM"], hide: ["fy", "fin", "vin"], params: { vd: { value: 5 }, td: { value: 3 }, trig: { value: 2.5 } },
      problem: { title: ["机器人问题：电机驱动器输出的 PWM 对不对", "Robot problem: is the motor driver's PWM right"],
                 text: ["关节电机的速度由驱动器的 PWM 占空比控制。控制器说给的是 37%，用示波器量驱动器输出，看看频率和占空比。",
                        "A joint motor's speed is set by the driver's PWM duty cycle. The controller claims 37%; measure the driver output with the scope and check frequency and duty."] } },
    { id: "liss", name: ["李萨如图形", "Lissajous figures"], hide: ["fin", "vin", "duty", "td", "trig"], params: { vd: { value: 3 } },
      problem: { title: ["生活中的例子：用市电频率校信号发生器", "Everyday example: checking a generator against the mains"],
                 text: ["X 接 50 Hz 的变压器输出，Y 接信号发生器。图形停住不动时，两路频率成整数比。", "X takes the 50 Hz transformer output, Y the generator. When the figure stands still, the two frequencies are in a whole-number ratio."] } },
  ],
  params: [
    { id: "vd", name: ["垂直灵敏度挡（0.1、0.2、0.5、1、2、5 V/格）", "Vertical (0.1, 0.2, 0.5, 1, 2, 5 V/div)"], min: 0, max: 5, step: 1, value: 3, unit: "", digits: 0 },
    { id: "td", name: ["扫描速度挡（1 μs … 10 ms/格）", "Sweep (1 μs … 10 ms/div)"], min: 0, max: 12, step: 1, value: 9, unit: "", digits: 0 },
    { id: "trig", name: ["触发电平", "Trigger level"], min: -5, max: 5, step: 0.1, value: 3, unit: "V", digits: 1 },
    { id: "fy", name: ["Y 路信号发生器频率", "Y generator frequency"], min: 20, max: 200, step: 0.1, value: 60, unit: "Hz", digits: 1 },
    { id: "fin", name: ["你读出的频率", "Your frequency"], min: 0, max: 5000, step: 1, value: 0, unit: "Hz", digits: 0 },
    { id: "vin", name: ["你读出的峰峰值", "Your peak-to-peak"], min: 0, max: 10, step: 0.01, value: 0, unit: "V", digits: 2 },
    { id: "duty", name: ["你读出的占空比", "Your duty cycle"], min: 0, max: 100, step: 0.1, value: 0, unit: "%", digits: 1 },
  ],
  buttons: [{ id: "start", name: ["开机", "Power on"], primary: true }, { id: "reset", name: ["关机", "Off"] }, { id: "submit", name: ["提交读数", "Submit readings"] }, { id: "rec", name: ["图形停住了，记录", "Figure still: record"] }],
  tasks: [
    { id: "sig", text: ["未知正弦：调挡位和触发让波形稳定、占满屏幕，读出峰峰值和频率并提交（峰峰值相差 3%、频率相差 2% 以内）。", "Unknown sine: get a steady trace filling the screen, read peak-to-peak and frequency and submit (within 3% and 2%)."],
      demo: { scene: "sig", set: { vd: 2, td: 7, trig: 0, fin: 1370, vin: 3.2 }, press: ["submit"], wait: 1 } },
    { id: "pwm", robot: true, text: ["PWM：读出频率和占空比，把占空比调到“你读出的占空比”提交（相差 2 个百分点以内）。控制器说的 37% 对吗？", "PWM: read frequency and duty, set the duty and submit (within 2 points). Is the controller's 37% right?"],
      demo: { scene: "pwm", set: { vd: 5, td: 3, trig: 2.5, duty: 37 }, press: ["submit"], wait: 1 } },
    { id: "liss", text: ["李萨如：调 Y 路频率，找一个不是 1:1 的整数比（比如 1:2、1:3、2:3）让图形停住，记录；在报告里由切点数说明频率比。", "Lissajous: tune the Y frequency to a whole-number ratio other than 1:1 (1:2, 1:3, 2:3 …) where the figure stands still, and record it; in the report, read the ratio from the tangent points."],
      demo: { scene: "liss", set: { fy: 100 }, press: ["start", "rec"], wait: 1 } },
  ],
  think: ["触发电平为什么要在信号的范围内？用李萨如图形测频率时，怎样由图形与水平线、竖直线的切点数读出频率比？", "Why must the trigger level lie within the signal? How do the tangent points on horizontal and vertical lines give the frequency ratio?"],

  reset(api, s) { s.t = 0; s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  update(dt, api, s) { s.t += dt; },
  action(id, api, s) {
    const p = api.p;
    if (id === "submit") {
      if (api.scene === "sig") {
        const ok = Math.abs(p.fin / 1370 - 1) <= 0.02 && Math.abs(p.vin / 3.2 - 1) <= 0.03;
        if (ok) { api.done("sig"); s.msg = api.T("对了。", "Correct."); } else s.msg = api.T("不对：峰峰值 = 格数 × V/格，频率 = 1 / (一个周期的格数 × 时间/格)。", "Not quite: Vpp = divisions × V/div; f = 1 / (divisions per period × time/div).");
      } else if (api.scene === "pwm") {
        if (Math.abs(p.duty - 37) <= 2) { api.done("pwm"); s.msg = api.T("对了：占空比 = 高电平格数 / 周期格数。", "Correct: duty = high divisions / period divisions."); }
        else s.msg = api.T("不对：占空比 = 高电平格数 / 一个周期的格数。", "Not quite: duty = high divisions / period divisions.");
      } else s.msg = api.T("李萨如图形用“记录”。", "Use “record” for Lissajous figures.");
    }
    if (id === "rec") {
      if (api.scene !== "liss") return;
      const r = p.fy / 50, n = [0.5, 1 / 3, 2 / 3, 1.5, 2, 3, 2.5, 4, 1].find((q) => Math.abs(r - q) * 50 <= 0.2);
      if (!n) { s.msg = api.T("图形还在转，不是整数比。", "Still rotating: not a whole-number ratio."); return; }
      if (n === 1) { s.msg = api.T("1:1 是一样的频率，找一个别的比。", "1:1 is the same frequency; find another ratio."); return; }
      const key = n.toFixed(3);
      if (!lisRec_J23.includes(key)) lisRec_J23.push(key);
      api.done("liss");
      s.msg = api.T(`记录：fy/fx ≈ ${(+key).toFixed(3)}`, `Recorded: fy/fx ≈ ${(+key).toFixed(3)}`);
    }
  },
  results(api) { return { vd: VD_J23[api.p.vd], td: fmtT_J23(TD_J23[api.p.td]), fy: api.p.fy.toFixed(1), liss: lisRec_J23.join(", ") }; },
  readouts(api, s) {
    const rows = api.scene === "liss" ? [[["X 路 / Y 路", "X / Y"], `50.0 Hz / ${api.fmt(api.p.fy, 1)} Hz`], [["已记录的比", "Ratios recorded"], lisRec_J23.join("，") || "—"]]
      : [[["垂直 / 扫描", "Vertical / sweep"], `${VD_J23[api.p.vd]} V/${api.T("格", "div")} / ${fmtT_J23(TD_J23[api.p.td])}/${api.T("格", "div")}`],
         [["触发", "Trigger"], api.T(stable_J23(api) ? "同步（波形稳定）" : "不同步（波形跑动）", stable_J23(api) ? "locked" : "not locked (trace runs)")]];
    if (!api.running) rows.push([["状态", "State"], api.T("没开机：点“开机”", "off: press Power on")]);
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api, s) {
    const { w, h } = api, css = api.css, gw = Math.min(w * 0.9, h * 1.15), gh = gw * 0.8, x0 = (w - gw) / 2, y0 = (h - gh) / 2;
    api.rect(x0 - 8, y0 - 8, gw + 16, gh + 16, "#0b1d17", "#0b1d17", 8);
    for (let i = 0; i <= 10; i++) api.line(x0 + gw * i / 10, y0, x0 + gw * i / 10, y0 + gh, i === 5 ? "#3c6b58" : "#1f3d33", 1);
    for (let j = 0; j <= 8; j++) api.line(x0, y0 + gh * j / 8, x0 + gw, y0 + gh * j / 8, j === 4 ? "#3c6b58" : "#1f3d33", 1);
    if (!api.running) return;
    const ctx = api.ctx; ctx.strokeStyle = "#7CFFB2"; ctx.lineWidth = 2; ctx.shadowColor = "#7CFFB2"; ctx.shadowBlur = 6; ctx.beginPath();
    const vd = VD_J23[api.p.vd], Y = (v) => y0 + gh / 2 - v / vd * gh / 8;
    if (api.scene === "liss") {
      const ph = 2 * Math.PI * drift_J23(api.p.fy) * s.t;
      for (let k = 0; k <= 2000; k++) {
        const t = k / 2000 * 0.12, x = x0 + gw / 2 + 3.5 * Math.sin(2 * Math.PI * 50 * t) * gw / 10, y = Y(3 * vd * Math.sin(2 * Math.PI * api.p.fy * t + ph));
        if (k) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      }
    } else {
      const td = TD_J23[api.p.td], span = td * 10, sig = SIG_J23[api.scene], period = 1 / sig.f;
      let t0 = 0;
      if (stable_J23(api)) {                     // 上升沿过触发电平的时刻
        for (let k = 0; k < 2000; k++) { const t = k / 2000 * period * 1.01; if (v_J23(api.scene, t) <= api.p.trig && v_J23(api.scene, t + period / 2000) > api.p.trig) { t0 = t; break; } }
      } else t0 = s.t * period * 0.37;
      const N = Math.min(4000, Math.max(400, Math.round(span / period * 60)));
      for (let k = 0; k <= N; k++) { const t = t0 + k / N * span, x = x0 + k / N * gw, y = Math.max(y0, Math.min(y0 + gh, Y(v_J23(api.scene, t)))); if (k) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
    }
    ctx.stroke(); ctx.shadowBlur = 0;
  },
});
function stable_J23(api) { const lo = api.scene === "pwm" ? 0 : -SIG_J23.sig.A, hi = api.scene === "pwm" ? 5 : SIG_J23.sig.A; return api.p.trig > lo && api.p.trig < hi; }
function drift_J23(fy) {                        // 图形转动的快慢 = 离最近整数比的差
  let best = 1e9;
  for (const q of [0.5, 1 / 3, 2 / 3, 1.5, 2, 3, 2.5, 4, 1]) best = Math.min(best, Math.abs(fy - 50 * q));
  return best <= 0.2 ? 0 : best;
}
