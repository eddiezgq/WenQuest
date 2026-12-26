// M11-2 第一部分 强迫振动与共振（第 207 轮新写；第二部分“PD 控制的关节与受迫振动”取自《微积分》20.7）。
// 对标激振器 + 简支梁（等效单自由度）：激振力幅值不变，扫频测振幅和相位。X = (F0/k)/√[(1 − r²)² + (2ζr)²]，相位 φ = atan2(2ζr, 1 − r²)。
// 共振峰在 r = √(1 − 2ζ²)，相位在 r = 1 时为 90°；半功率点 X = Xmax/√2 的两频率之差 Δf ≈ 2ζfn。实验台：fn = 25 Hz、ζ = 0.02、F0/k = 0.1 mm（示例值），读数 ±0.3% 噪声。
const RIG_M112 = { fn: 25, z: 0.02, x0: 0.1 };
function nz_M112(a) { const x = Math.sin(a * 12.9898 + 3.3) * 43758.5453; return 1 + 0.003 * (2 * (x - Math.floor(x)) - 1); }
const X_M112 = (f, fn, z, x0) => { const r = f / fn; return x0 / Math.sqrt((1 - r * r) ** 2 + (2 * z * r) ** 2); };
const PH_M112 = (f, fn, z) => { const r = f / fn; return Math.atan2(2 * z * r, 1 - r * r) * 180 / Math.PI; };
const FPK_M112 = RIG_M112.fn * Math.sqrt(1 - 2 * RIG_M112.z ** 2);
const ARM_M112 = { fn: 8, z: 0.03 }, FMAX_M112 = (() => { let lo = 0, hi = ARM_M112.fn; for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (X_M112(m, ARM_M112.fn, ARM_M112.z, 1) <= 1.5) lo = m; else hi = m; } return lo; })();
const FL_M112 = { fn: 2.2, z: 0.02, f: 2.0 }, MAG_M112 = X_M112(FL_M112.f, FL_M112.fn, FL_M112.z, 1);
const rec_M112 = [];

WQ.lab({
  title: ["M11-2 第一部分 强迫振动与共振", "M11-2 Part 1 Forced vibration and resonance"],
  goal: ["用激振器扫频，测幅频、相频曲线，找共振频率，用半功率带宽求阻尼比；给机械臂选不引起大振动的运动节拍；算楼板在脚步下的放大倍数。",
         "Sweep a shaker in frequency, measure amplitude and phase curves, find resonance and get the damping ratio from the half-power bandwidth; choose a robot-arm cycle rate that avoids large vibration; compute a floor's magnification under footsteps."],
  scenes: [
    { id: "bench", name: ["激振器扫频", "Shaker sweep"], hide: ["fa", "mag"],
      problem: { title: ["实验台：激振力不变，改频率看振幅", "Test rig: constant force, varying frequency"],
                 text: ["电磁激振器给梁中点加正弦力，幅值不变。频率从 10 Hz 扫到 40 Hz，记录振幅和相位（位移落后于力的角度）。共振附近要测密一些。", "An electromagnetic shaker drives the beam's centre with a constant-amplitude sine. Sweep from 10 to 40 Hz recording amplitude and phase (displacement lag behind force); take closer steps near resonance."] } },
    { id: "robot", robot: true, name: ["机械臂节拍避开共振", "Keeping an arm's cycle off resonance"], hide: ["f", "fpk", "zin", "mag"],
      problem: { title: ["机器人问题：搬运节拍太快，末端抖得厉害", "Robot problem: too fast a cycle and the tip shakes"],
                 text: ["机械臂伸出时一阶固有频率 8 Hz、阻尼比 0.03。往复搬运相当于给它周期性激励。要求振动放大倍数不超过 1.5（在共振以下工作），激励频率最高多少？", "With the arm outstretched its first natural frequency is 8 Hz and damping 0.03. Back-and-forth handling excites it periodically. Keeping magnification at or below 1.5 (working below resonance), what is the highest excitation frequency?"] } },
    { id: "life", name: ["人走在楼板上", "Walking on a floor"], hide: ["f", "fpk", "zin", "fa"],
      problem: { title: ["生活中的例子：有人走路，楼板跟着颤", "Everyday example: the floor trembles when someone walks"],
                 text: ["大跨度楼板固有频率 2.2 Hz、阻尼比 0.02；人走路步频约 2.0 Hz。楼板振动比静力作用放大多少倍？", "A long-span floor has fn = 2.2 Hz and ζ = 0.02; walking pace is about 2.0 Hz. How many times does the floor's response exceed the static deflection?"] } },
  ],
  params: [
    { id: "f", name: ["激振频率", "Excitation frequency"], min: 10, max: 40, step: 0.1, value: 10, unit: "Hz", digits: 1 },
    { id: "fpk", name: ["你测出的共振频率", "Your resonance frequency"], min: 10, max: 40, step: 0.05, value: 10, unit: "Hz", digits: 2 },
    { id: "zin", name: ["你算出的阻尼比", "Your damping ratio"], min: 0, max: 0.1, step: 0.0005, value: 0, unit: "", digits: 4 },
    { id: "fa", name: ["你算出的最高激励频率", "Your highest excitation frequency"], min: 0, max: 8, step: 0.01, value: 0, unit: "Hz", digits: 2 },
    { id: "mag", name: ["你算出的放大倍数", "Your magnification"], min: 0, max: 30, step: 0.01, value: 0, unit: "", digits: 2 },
  ],
  buttons: [{ id: "rec", name: ["记录这一频率", "Record this frequency"], primary: true }, { id: "sub", name: ["提交", "Submit"] }],
  tasks: [
    { id: "peak", text: ["实验台：扫频至少记录 10 个点（共振附近密一些），找出共振频率，提交（差 0.5% 以内）。共振时相位是多少？", "Rig: record at least ten frequencies (closer near resonance), find the resonance and submit (within 0.5%). What is the phase at resonance?"],
      demo: { scene: "bench", set: {}, press: [], steps: [10, 15, 20, 23, 24, 24.5, 25, 25.5, 26, 30, 35].map((f) => ({ set: { f }, press: ["rec"] })).concat([{ set: { fpk: 25 }, press: ["sub"] }]), wait: 1 } },
    { id: "hp", text: ["实验台：找出振幅为峰值 1/√2 的两个频率，用 ζ = Δf/(2fn) 求阻尼比，提交（差 10% 以内）。", "Rig: find the two frequencies where amplitude is 1/√2 of the peak and use ζ = Δf/(2fn); submit (within 10%)."],
      demo: { scene: "bench", set: {}, press: [], steps: [24.5, 25.5].map((f) => ({ set: { f }, press: ["rec"] })).concat([{ set: { fpk: 25, zin: 0.02 }, press: ["sub"] }]), wait: 1 } },
    { id: "arm", robot: true, text: ["机械臂：求放大倍数 1.5 时的激励频率（共振以下），提交（不超过它，且低不超过 2%）。", "Arm: find the excitation frequency giving magnification 1.5 (below resonance) and submit (not above it, at most 2% below)."],
      demo: { scene: "robot", set: { fa: Math.floor(FMAX_M112 * 100) / 100 }, press: ["sub"], wait: 1 } },
    { id: "floor", text: ["楼板：算放大倍数，提交（差 2% 以内）。", "Floor: compute the magnification and submit (within 2%)."],
      demo: { scene: "life", set: { mag: +MAG_M112.toFixed(2) }, press: ["sub"], wait: 1 } },
  ],
  think: ["共振时振幅主要由什么限制？为什么测阻尼比要用半功率点而不是只看峰值？机械臂节拍为什么常要求避开 1/2、1/3 固有频率（谐波）？", "What limits amplitude at resonance? Why use half-power points rather than the peak alone? Why must a robot's cycle also avoid 1/2 and 1/3 of the natural frequency (harmonics)?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p, sc = api.scene;
    if (id === "rec" && sc === "bench") { const X = X_M112(p.f, RIG_M112.fn, RIG_M112.z, RIG_M112.x0) * nz_M112(p.f), ph = PH_M112(p.f, RIG_M112.fn, RIG_M112.z); rec_M112.push({ f: p.f, X, ph }); s.msg = api.T(`振幅 ${X.toFixed(4)} mm、相位 ${ph.toFixed(1)}°`, `amplitude ${X.toFixed(4)} mm, phase ${ph.toFixed(1)}°`); }
    if (id === "sub") {
      if (sc === "bench") { const n = new Set(rec_M112.map((r) => r.f)).size, a = n >= 10 && Math.abs(p.fpk / FPK_M112 - 1) <= 0.005, b = n >= 10 && p.zin > 0 && Math.abs(p.zin / RIG_M112.z - 1) <= 0.1; if (a) api.done("peak"); if (b) api.done("hp");
        s.msg = api.T(`已记录 ${n} 个频率；共振频率${a ? "对" : "不对或点数不够"}${p.zin > 0 ? `；阻尼比${b ? "对" : "不对"}` : ""}`, `${n} frequencies; resonance ${a ? "right" : "wrong or too few points"}${p.zin > 0 ? `; damping ${b ? "right" : "wrong"}` : ""}`); }
      if (sc === "robot") { if (p.fa <= FMAX_M112 && p.fa >= FMAX_M112 * 0.98) { api.done("arm"); s.msg = api.T(`对了：约 ${FMAX_M112.toFixed(2)} Hz。`, `Correct: about ${FMAX_M112.toFixed(2)} Hz.`); } else s.msg = p.fa > FMAX_M112 ? api.T("放大倍数超过 1.5。", "Magnification exceeds 1.5.") : api.T("还能再快。", "It can be faster."); }
      if (sc === "life") { if (Math.abs(p.mag / MAG_M112 - 1) <= 0.02) { api.done("floor"); s.msg = api.T(`对了：约 ${MAG_M112.toFixed(2)} 倍。`, `Correct: about ${MAG_M112.toFixed(2)}×.`); } else s.msg = api.T("不对：1/√[(1 − r²)² + (2ζr)²]。", "Not quite: 1/√[(1 − r²)² + (2ζr)²]."); }
    }
  },
  results() { const o = {}; [...rec_M112].sort((a, b) => a.f - b.f).slice(0, 16).forEach((r, i) => { o[`f${i + 1}`] = r.f.toFixed(1); o[`x${i + 1}`] = r.X.toFixed(4); o[`p${i + 1}`] = r.ph.toFixed(1); }); return o; },
  readouts(api, s) {
    const p = api.p, sc = api.scene, f = api.fmt, rows = [];
    if (sc === "bench") rows.push([["振幅", "Amplitude"], `${f(X_M112(p.f, RIG_M112.fn, RIG_M112.z, RIG_M112.x0) * nz_M112(p.f), 4)} mm`], [["相位（位移落后于力）", "Phase (lag)"], `${f(PH_M112(p.f, RIG_M112.fn, RIG_M112.z), 1)}°`]);
    if (sc === "robot") rows.push([["fn / ζ", "fn / ζ"], "8 Hz / 0.03"]);
    if (sc === "life") rows.push([["楼板 fn / ζ / 步频", "Floor fn / ζ / pace"], "2.2 Hz / 0.02 / 2.0 Hz"]);
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api) {
    const { w, h } = api, css = api.css, sc = api.scene;
    if (sc === "bench") { const R = [...rec_M112].sort((a, b) => a.f - b.f);
      const o = api.plot(w * 0.08, h * 0.06, w * 0.86, h * 0.48, [{ pts: [] }], { xmin: 10, xmax: 40, ymin: 0, ymax: 2.8, xlabel: "f / Hz", ylabel: "X / mm" }); R.forEach((r) => api.circle(o.X(r.f), o.Y(Math.min(2.8, r.X)), 3.5, css("--red")));
      const o2 = api.plot(w * 0.08, h * 0.62, w * 0.86, h * 0.3, [{ pts: [] }], { xmin: 10, xmax: 40, ymin: 0, ymax: 180, xlabel: "f / Hz", ylabel: "φ / °" }); R.forEach((r) => api.circle(o2.X(r.f), o2.Y(r.ph), 3, css("--accent")));
      api.line(o.X(api.p.f), o.Y(0), o.X(api.p.f), o.Y(2.8), css("--muted"), 1); return; }
    const P = sc === "robot" ? ARM_M112 : FL_M112, pts = []; for (let r = 0; r <= 2; r += 0.005) pts.push([r, Math.min(30, X_M112(r * P.fn, P.fn, P.z, 1))]);
    const o = api.plot(w * 0.08, h * 0.08, w * 0.88, h * 0.76, [{ pts }], { xmin: 0, xmax: 2, ymin: 0, ymax: sc === "robot" ? 6 : 30, xlabel: "r = f/fn", ylabel: api.T("放大倍数", "magnification") });
    if (sc === "robot") api.line(o.X(0), o.Y(1.5), o.X(2), o.Y(1.5), css("--red"), 1); else api.line(o.X(FL_M112.f / FL_M112.fn), o.Y(0), o.X(FL_M112.f / FL_M112.fn), o.Y(30), css("--red"), 1);
  },
});
