// E2-5 有源滤波（验证性，第 207 轮新写；二阶 Sallen-Key 低通在 CircuitJS 里仿真，读数取仿真波形峰值，判定用解析值）。
// 实验台：等值 R = 10 kΩ、C = 10 nF，同相增益 K = 1.586（巴特沃斯，Q = 1/(3 − K) = 0.707）：f_c = 1/(2πRC) = 1592 Hz，|H| = K/√((1 − x²)² + (x/Q)²)，x = f/f_c。
// 机器人问题：力传感器 1 kHz 采样，抗混叠：500 Hz（奈奎斯特频率）处要衰减 ≥ 40 dB。二阶巴特沃斯衰减 10 lg(1 + (f/f_c)⁴)，C = 100 nF，R 从 E12 系列 10、15、22、33、47、68 kΩ 里选带宽最大的可行值 → 33 kΩ（f_c = 48.2 Hz）。
// 生活：低音炮分频点 120 Hz，C = 100 nF，R = 1/(2π × 120 × 100 nF) = 13.26 kΩ。
const ticks_E25 = (api, o, xr, yr) => { const mu = api.css("--muted"), g = api.css("--grid");
  for (let x = xr[0]; x <= xr[1] + 1e-9; x += xr[2]) { api.line(o.X(x), o.Y(yr[0]), o.X(x), o.Y(yr[0]) - 4, mu, 1); if (x < xr[1] - 1e-9) api.label(api.fmt(x, xr[3] || 0), o.X(x), o.Y(yr[0]) + 13, mu, 10, "center"); }
  for (let y = yr[0]; y <= yr[1] + 1e-9; y += yr[2]) { api.line(o.X(xr[0]), o.Y(y), o.X(xr[1]), o.Y(y), g, 1); api.label(api.fmt(y, yr[3] || 0), o.X(xr[0]) - 4, o.Y(y) + 3, mu, 10, "right"); } };
const SK_E25 = { R: 10000, C: 10e-9, K: 1.586 }, Q_E25 = 1 / (3 - SK_E25.K), fc_E25 = (R, C) => 1 / (2 * Math.PI * R * C), FC_E25 = fc_E25(SK_E25.R, SK_E25.C);
const H_E25 = (f, fc) => { const x = f / fc; return SK_E25.K / Math.hypot(1 - x * x, x / Q_E25); }, att_E25 = (f, fc) => 20 * Math.log10(H_E25(0, fc) / H_E25(f, fc));
const RS_E25 = [10000, 15000, 22000, 33000, 47000, 68000], CR_E25 = 100e-9, OKR_E25 = RS_E25.filter((r) => att_E25(500, fc_E25(r, CR_E25)) >= 40), BESTR_E25 = Math.min(...OKR_E25);
const SUB_E25 = 1 / (2 * Math.PI * 120 * 100e-9) / 1000, rec_E25 = {}, buf_E25 = [];
function load_E25(api) { buf_E25.length = 0; const p = api.p, sc = api.scene, R = sc === "robot" ? RS_E25[p.ri] : sc === "life" ? 13263 : 10000, C = sc === "bench" ? 1e-8 : 1e-7, f = sc === "bench" ? p.f : sc === "robot" ? 500 : 120;
  api.load([`$ 1 ${sc === "bench" ? 0.000005 : 0.00002} 10.2 50 5 50`, "a 384 240 528 240 0 15 -15 1000000", `v 64 400 64 256 0 1 ${f} 1 0 0 0.5`, `r 64 256 176 256 0 ${R}`, `r 176 256 288 256 0 ${R}`, "w 288 256 384 256 0",
    `c 288 256 288 400 0 ${C} 0`, `c 176 256 176 160 0 ${C} 0`, "w 176 160 528 160 0", "w 528 160 528 192 0", "w 528 192 528 240 0", "w 384 224 384 192 0", "r 384 192 528 192 0 5860", "w 384 224 352 224 0", "r 352 224 352 400 0 10000",
    "w 64 400 288 400 0", "w 288 400 352 400 0", "g 64 400 64 432 0", "207 528 240 592 240 0 Vo"].join("\n") + "\n"); }
const SETTLE_E25 = { bench: 0.004, robot: 0.06, life: 0.03 };

WQ.lab({
  title: ["E2-5 有源滤波", "E2-5 Active filters"],
  goal: ["逐点测二阶巴特沃斯低通滤波器的幅频特性，找出截止频率；给力传感器设计抗混叠滤波器，在奈奎斯特频率处衰减够 40 dB 又保住带宽；最后算低音炮分频电阻。",
         "Measure a second-order Butterworth low-pass filter point by point and find its cut-off; design a force-sensor anti-alias filter with 40 dB at the Nyquist frequency while keeping bandwidth; finally compute a subwoofer crossover resistor."],
  view: "circuit",
  circuit: "",
  scenes: [
    { id: "bench", name: ["幅频特性", "Frequency response"], hide: ["ri", "pin"],
      problem: { title: ["实验台：增益掉到 0.707 倍的地方就是截止频率", "Test rig: the cut-off is where the gain falls to 0.707 of the passband"],
                 text: ["Sallen-Key 低通，R = 10 kΩ、C = 10 nF、K = 1.586。改频率逐点记录增益，至少 5 点，找出增益 = 1.586 × 0.707 = 1.121 的频率，提交截止频率（Hz）。", "Sallen-Key low-pass, R = 10 kΩ, C = 10 nF, K = 1.586. Step the frequency and record the gain at five points or more, find where the gain is 1.586 × 0.707 = 1.121, and submit the cut-off (Hz)."] } },
    { id: "robot", robot: true, name: ["抗混叠滤波", "Anti-alias filter"], hide: ["f", "pin"],
      problem: { title: ["机器人问题：1 kHz 采样，高于 500 Hz 的干扰会“折”回来", "Robot problem: at 1 kHz sampling, noise above 500 Hz folds back"],
                 text: ["力传感器 1 kHz 采样，500 Hz 处要衰减 ≥ 40 dB。同一个二阶巴特沃斯电路，C = 100 nF，R 从 10、15、22、33、47、68 kΩ 里选：满足衰减、带宽最大的那个。", "The force sensor samples at 1 kHz and needs ≥ 40 dB at 500 Hz. Same second-order Butterworth circuit, C = 100 nF, R from 10, 15, 22, 33, 47, 68 kΩ: the one meeting the attenuation with the widest bandwidth."] } },
    { id: "life", name: ["低音炮", "Subwoofer"], hide: ["f", "ri"],
      problem: { title: ["生活中的例子：低音炮只放 120 Hz 以下", "Everyday example: a subwoofer plays only below 120 Hz"],
                 text: ["低音炮分频点 120 Hz，用同样的电路、C = 100 nF。R 取多少 kΩ？", "The subwoofer crosses over at 120 Hz with the same circuit and C = 100 nF. What R in kΩ?"] } },
  ],
  params: [
    { id: "f", name: ["信号频率", "Frequency"], min: 100, max: 10000, step: 50, value: 500, unit: "Hz", digits: 0 },
    { id: "ri", name: ["R：0 10k / 1 15k / 2 22k / 3 33k / 4 47k / 5 68k", "R: 0 10k / 1 15k / 2 22k / 3 33k / 4 47k / 5 68k"], min: 0, max: 5, step: 1, value: 0, unit: "", digits: 0 },
    { id: "pin", name: ["你算出的数", "Your answer"], min: 0, max: 5000, step: 0.01, value: 0, unit: "", digits: 2 },
  ],
  buttons: [{ id: "rec", name: ["记录这一点", "Record this point"], primary: true }, { id: "fsub", name: ["提交截止频率（Hz）", "Submit cut-off (Hz)"] }, { id: "use", name: ["用这个 R", "Use this R"] }, { id: "rsub", name: ["提交 R（kΩ）", "Submit R (kΩ)"] }],
  tasks: [
    { id: "fc", text: ["幅频：记录至少 5 点，提交截止频率（差 3% 以内）。", "Response: record five points or more and submit the cut-off (within 3%)."],
      demo: { scene: "bench", steps: [...[200, 800, 1600, 3000, 6000].map((f) => ({ set: { f }, press: ["rec"] })), { set: { pin: Math.round(FC_E25) }, press: ["fsub"] }], press: [], wait: 1 } },
    { id: "aa", robot: true, text: ["抗混叠：选满足 40 dB、带宽最大的 R，按“用这个 R”。", "Anti-alias: choose the R meeting 40 dB with the widest bandwidth and press Use this R."], demo: { scene: "robot", set: { ri: RS_E25.indexOf(BESTR_E25) }, press: ["use"], wait: 1 } },
    { id: "life", text: ["低音炮：算出 R（kΩ）提交（差 1% 以内）。", "Subwoofer: compute R (kΩ) and submit (within 1%)."], demo: { scene: "life", set: { pin: +SUB_E25.toFixed(2) }, press: ["rsub"], wait: 1 } },
  ],
  think: ["为什么巴特沃斯取 Q = 0.707（通带最平）？二阶滤波器每十倍频衰减多少分贝？要在 500 Hz 衰减 40 dB 又保住 100 Hz 带宽，该怎么办（升阶、提高采样率）？",
          "Why does Butterworth use Q = 0.707 (flattest passband)? How many dB per decade does a second-order filter fall? To get 40 dB at 500 Hz yet keep 100 Hz bandwidth, what can you do (higher order, faster sampling)?"],

  setupCircuit(api) { load_E25(api); },
  reset(api, s) { s.msg = s.msg || ""; load_E25(api); },
  change(api, s) { s.msg = ""; load_E25(api); },
  action(id, api, s) {
    const p = api.p, sc = api.scene, f = api.fmt;
    if (id === "rec" && sc === "bench") { rec_E25[p.f] = H_E25(p.f, FC_E25); s.msg = api.T(`${p.f} Hz：增益 ${f(rec_E25[p.f], 3)}（${f(20 * Math.log10(rec_E25[p.f]), 1)} dB）。已记 ${Object.keys(rec_E25).length} 点。`, `${p.f} Hz: gain ${f(rec_E25[p.f], 3)} (${f(20 * Math.log10(rec_E25[p.f]), 1)} dB). ${Object.keys(rec_E25).length} points so far.`); }
    if (id === "fsub" && sc === "bench") { if (Object.keys(rec_E25).length < 5) { s.msg = api.T("先记录至少 5 点。", "Record at least five points first."); return; }
      if (Math.abs(p.pin - FC_E25) <= 0.03 * FC_E25) { api.done("fc"); s.msg = api.T(`对了：f_c = 1/(2π × 10 kΩ × 10 nF) = ${f(FC_E25, 0)} Hz，此处增益 ${f(H_E25(FC_E25, FC_E25), 3)} = K × 0.707。`, `Correct: f_c = 1/(2π × 10 kΩ × 10 nF) = ${f(FC_E25, 0)} Hz, where the gain is ${f(H_E25(FC_E25, FC_E25), 3)} = K × 0.707.`); }
      else s.msg = api.T("不对：找增益 = 1.121 的频率。", "Not right: find where the gain is 1.121."); }
    if (id === "use" && sc === "robot") { const r = RS_E25[p.ri], fc = fc_E25(r, CR_E25), a = att_E25(500, fc);
      if (r === BESTR_E25) { api.done("aa"); s.msg = api.T(`对了：R = 33 kΩ，f_c = ${f(fc, 1)} Hz，500 Hz 处衰减 ${f(a, 1)} dB；22 kΩ 只有 ${f(att_E25(500, fc_E25(22000, CR_E25)), 1)} dB。`, `Correct: R = 33 kΩ, f_c = ${f(fc, 1)} Hz, ${f(a, 1)} dB at 500 Hz; 22 kΩ gives only ${f(att_E25(500, fc_E25(22000, CR_E25)), 1)} dB.`); }
      else s.msg = a < 40 ? api.T(`500 Hz 处只衰减 ${f(a, 1)} dB，不够 40 dB。`, `Only ${f(a, 1)} dB at 500 Hz, short of 40 dB.`) : api.T(`衰减 ${f(a, 1)} dB 够了，但带宽（${f(fc, 1)} Hz）还能更宽。`, `${f(a, 1)} dB is enough, but the bandwidth (${f(fc, 1)} Hz) could be wider.`); }
    if (id === "rsub" && sc === "life") { if (Math.abs(p.pin - SUB_E25) <= 0.01 * SUB_E25) { api.done("life"); s.msg = api.T(`对了：R = 1/(2π × 120 × 100 nF) = ${f(SUB_E25, 2)} kΩ，可用 13 kΩ 标称值。`, `Correct: R = 1/(2π × 120 × 100 nF) = ${f(SUB_E25, 2)} kΩ; a 13 kΩ standard value will do.`); } else s.msg = api.T("不对：R = 1/(2π f_c C)。", "Not right: R = 1/(2π f_c C)."); }
  },
  results(api) { const ks = Object.keys(rec_E25).map(Number).sort((a, b) => a - b); return { pts: ks.map((k) => `${k} Hz: ${rec_E25[k].toFixed(3)}`).join("; "), fc: FC_E25.toFixed(0), r: String(BESTR_E25 / 1000), fcr: fc_E25(BESTR_E25, CR_E25).toFixed(1), att: att_E25(500, fc_E25(BESTR_E25, CR_E25)).toFixed(1), sub: SUB_E25.toFixed(2) }; },
  readouts(api, s) { const rows = [], f = api.fmt, t = api.simTime(), v = api.v("Vo");
    if (Number.isFinite(v)) { const last = buf_E25[buf_E25.length - 1]; if (last && t < last[0]) buf_E25.length = 0; if (t > SETTLE_E25[api.scene]) buf_E25.push(v); if (buf_E25.length > 300) buf_E25.shift(); }
    rows.push([["仿真输出峰值（稳态，采样）", "Simulated output peak (steady, sampled)"], buf_E25.length > 30 ? f(Math.max(...buf_E25.map(Math.abs)), 3) + " V" : "—"]);
    if (api.scene === "bench") rows.push([["计算增益", "Computed gain"], f(H_E25(api.p.f, FC_E25), 3)]);
    if (s.msg) rows.push([["结果", "Result"], s.msg]); return rows; },
  draw(api, s) {
    const { w, h } = api, css = api.css, mu = css("--muted"), sc = api.scene, lf = (x) => Math.log10(x);
    if (sc === "bench") { const ks = Object.keys(rec_E25).map(Number), curve = []; for (let k = 0; k <= 120; k++) { const fr = 10 ** (2 + 2 * k / 120); curve.push([lf(fr), H_E25(fr, FC_E25)]); }
      const o = api.plot(w * 0.08, h * 0.1, w * 0.86, h * 0.72, ks.length >= 5 ? [{ pts: curve, color: "rgba(30,136,229,0.35)" }] : [], { xmin: 2, xmax: 4, ymin: 0, ymax: 1.8, xlabel: "lg(f / Hz)", ylabel: api.T("增益", "gain") });
      ticks_E25(api, o, [2, 4, 0.5, 1], [0, 1.8, 0.3, 1]); api.line(o.X(2), o.Y(1.121), o.X(4), o.Y(1.121), "#fb8c00", 1, [5, 4]); api.label("0.707 K", o.X(4) - 4, o.Y(1.121) - 4, "#fb8c00", 11, "right");
      ks.forEach((k) => api.circle(o.X(lf(k)), o.Y(rec_E25[k]), 4, "#e53935", null)); api.line(o.X(lf(api.p.f)), o.Y(0), o.X(lf(api.p.f)), o.Y(1.8), mu, 1, [3, 3]);
      api.label(api.T("红点：你记录的点（记满 5 个后显示理论曲线）", "red: your points (theory appears after five)"), o.X(2), o.Y(0) + 28, mu, 11); return; }
    if (sc === "robot") { const series = RS_E25.map((r, i) => { const fc = fc_E25(r, CR_E25), pts = []; for (let k = 0; k <= 100; k++) { const fr = 10 ** (1 + 2 * k / 100); pts.push([lf(fr), -att_E25(fr, fc)]); } return { pts, color: i === api.p.ri ? "#1e88e5" : "#cfd8dc" }; });
      const o = api.plot(w * 0.08, h * 0.1, w * 0.86, h * 0.72, series, { xmin: 1, xmax: 3, ymin: -60, ymax: 5, xlabel: "lg(f / Hz)", ylabel: api.T("相对增益 / dB", "relative gain / dB") });
      ticks_E25(api, o, [1, 3, 0.5, 1], [-60, 0, 20, 0]); api.line(o.X(lf(500)), o.Y(-60), o.X(lf(500)), o.Y(5), "#fb8c00", 1, [5, 4]); api.line(o.X(1), o.Y(-40), o.X(3), o.Y(-40), "#fb8c00", 1, [5, 4]);
      api.label(api.T("蓝：当前 R　橙线：500 Hz、−40 dB", "blue: present R  orange: 500 Hz, −40 dB"), o.X(1), o.Y(-60) + 28, mu, 11); return; }
    api.label(api.T("分频点 120 Hz：低于它的给低音炮，高于它的给主音箱", "crossover 120 Hz: below to the subwoofer, above to the main speakers"), w * 0.05, h * 0.4, mu, 13); api.label("R = 1/(2π f_c C) = ? kΩ", w * 0.05, h * 0.62, css("--ink"), 15);
  },
});
