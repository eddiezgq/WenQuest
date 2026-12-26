// M10-4 信号的频谱分析（第 207 轮新写）。对标动态信号分析仪：采样频率 fs、点数 N、窗函数，FFT 求幅值谱；光标读频率和幅值。
// 频率分辨率 Δf = fs/N；fs < 2f 时混叠，表观频率 = |f − k·fs| 中最小的那个；汉宁窗减小泄漏，但主瓣变宽，分开两个相近频率要更多点数。
// 齿轮箱：啮合频率 fm = z·n/60，两边的边频间隔等于轴频（示例：z = 30）。吉他 A 弦基频 110 Hz，二次谐波可能比基频还强（示例谱）。
const SIG_M104 = {
  two: [[50, 1.0], [120, 0.5]], alias: [[900, 1.0]], close: [[100, 1.0], [103, 1.0]],
  gear: [[25, 0.2], [725, 0.3], [750, 1.0], [775, 0.3]], guitar: [[110, 0.6], [220, 1.0], [330, 0.5], [440, 0.25]],
};
function nz_M104(k) { const x = Math.sin(k * 12.9898 + 4.7) * 43758.5453; return 2 * (x - Math.floor(x)) - 1; }
function fft_M104(re, im) { const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) { const a = -2 * Math.PI / len, wr = Math.cos(a), wi = Math.sin(a); for (let i = 0; i < n; i += len) { let cr = 1, ci = 0; for (let k = 0; k < len / 2; k++) { const ur = re[i + k], ui = im[i + k], vr = re[i + k + len / 2] * cr - im[i + k + len / 2] * ci, vi = re[i + k + len / 2] * ci + im[i + k + len / 2] * cr;
    re[i + k] = ur + vr; im[i + k] = ui + vi; re[i + k + len / 2] = ur - vr; im[i + k + len / 2] = ui - vi; const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } } } }
function spec_M104(sig, fs, N, win) { const re = new Float64Array(N), im = new Float64Array(N); let ws = 0;
  for (let k = 0; k < N; k++) { const t = k / fs, wv = win ? 0.5 - 0.5 * Math.cos(2 * Math.PI * k / N) : 1; ws += wv; let x = 0.03 * nz_M104(k); sig.forEach(([f, a]) => { x += a * Math.sin(2 * Math.PI * f * t); }); re[k] = x * wv; }
  fft_M104(re, im); const mag = []; for (let i = 0; i <= N / 2; i++) mag.push(Math.hypot(re[i], im[i]) * 2 / ws); return { df: fs / N, mag }; }
function resolved_M104(N) { const s = spec_M104(SIG_M104.close, 1000, N, 1), i0 = Math.round(100 / s.df), i1 = Math.round(103 / s.df); if (i1 - i0 < 2) return false;
  const pk = Math.min(Math.max(...s.mag.slice(i0 - 1, i0 + 2)), Math.max(...s.mag.slice(i1 - 1, i1 + 2))), dip = Math.min(...s.mag.slice(i0 + 1, i1)); return dip < pk * Math.SQRT1_2; }
const NMIN_M104 = [64, 128, 256, 512, 1024, 2048, 4096, 8192].find((N) => resolved_M104(N));
const st_M104 = {};

WQ.lab({
  title: ["M10-4 信号的频谱分析", "M10-4 Spectrum analysis of signals"],
  goal: ["用 FFT 看信号的频谱：用光标读频率；体会混叠、频率分辨率和窗函数；从齿轮箱振动谱的啮合频率和边频反推转速；从吉他弦的谱里找基频。",
         "Look at signal spectra with an FFT: read frequencies with a cursor; experience aliasing, frequency resolution and windows; work back to shaft speed from a gearbox's mesh frequency and sidebands; find a guitar string's fundamental."],
  scenes: [
    { id: "bench", name: ["动态信号分析仪", "Dynamic signal analyser"], hide: ["rpm"],
      problem: { title: ["实验台：信号发生器接分析仪", "Test rig: a signal generator into the analyser"],
                 text: ["信号 0：两个正弦叠加加一点噪声；信号 1：一个 900 Hz 正弦。调采样频率、点数、窗函数，用光标找峰。注意 fs 太低时会看到“不存在”的频率。", "Signal 0: two sines plus a little noise; signal 1: a single 900 Hz sine. Adjust sample rate, length and window and find peaks with the cursor. Watch for frequencies that 'are not there' when fs is too low."] } },
    { id: "close", name: ["分开两个相近频率", "Resolving two close frequencies"], hide: ["sig", "fs", "win", "rpm"], params: { win: { value: 1 } },
      problem: { title: ["实验台：100 Hz 和 103 Hz 两个等幅分量", "Test rig: equal components at 100 Hz and 103 Hz"],
                 text: ["fs = 1000 Hz、汉宁窗。点数太少，两个峰糊成一个。点数最少取多少，两峰之间才凹下去 3 dB 以上？", "fs = 1000 Hz with a Hann window. Too few points and the two peaks merge. What is the smallest length that gives a dip of at least 3 dB between them?"] } },
    { id: "robot", robot: true, name: ["关节减速器振动谱", "Joint reducer vibration spectrum"], hide: ["sig"], params: { fs: { value: 4000 }, nexp: { value: 12 } },
      problem: { title: ["机器人问题：从振动谱看减速器的输入转速", "Robot problem: input speed from the reducer's spectrum"],
                 text: ["机器人关节减速器输入级小齿轮 z = 30。振动谱上有啮合频率峰和两边的边频。读出啮合频率和边频间隔，算输入轴转速。", "The input pinion of a robot joint reducer has z = 30. The spectrum shows a mesh-frequency peak with sidebands. Read the mesh frequency and sideband spacing and compute the input shaft speed."] } },
    { id: "life", name: ["吉他调音器", "Guitar tuner"], hide: ["sig", "rpm"], params: { fs: { value: 4000 }, nexp: { value: 13 } },
      problem: { title: ["生活中的例子：调音器怎么知道弹的是哪个音", "Everyday example: how a tuner knows which note you play"],
                 text: ["拨一下 A 弦，麦克风录到的声音频谱有好几个峰，最高的那个不一定是基频。找出基频。", "Pluck the A string: the microphone spectrum has several peaks and the tallest is not necessarily the fundamental. Find the fundamental."] } },
  ],
  params: [
    { id: "sig", name: ["信号：0 两个正弦 / 1 900 Hz", "Signal: 0 two sines / 1 900 Hz"], min: 0, max: 1, step: 1, value: 0, unit: "", digits: 0 },
    { id: "fs", name: ["采样频率 fs", "Sample rate fs"], min: 200, max: 5000, step: 100, value: 1000, unit: "Hz", digits: 0 },
    { id: "nexp", name: ["点数 N = 2^n 的 n", "Length N = 2^n, n ="], min: 6, max: 13, step: 1, value: 10, unit: "", digits: 0 },
    { id: "win", name: ["窗：0 矩形 / 1 汉宁", "Window: 0 rectangular / 1 Hann"], min: 0, max: 1, step: 1, value: 0, unit: "", digits: 0 },
    { id: "cur", name: ["光标频率", "Cursor frequency"], min: 0, max: 2500, step: 0.5, value: 50, unit: "Hz", digits: 1 },
    { id: "fin", name: ["你读出的频率", "Your frequency"], min: 0, max: 2500, step: 0.5, value: 0, unit: "Hz", digits: 1 },
    { id: "rpm", name: ["你算出的输入转速", "Your input speed"], min: 0, max: 3000, step: 1, value: 0, unit: "r/min", digits: 0 },
  ],
  buttons: [{ id: "sub", name: ["提交", "Submit"], primary: true }],
  tasks: [
    { id: "freq", text: ["信号 0：用光标找出第二个分量的频率，提交（差 1 Hz 以内）。点数大一点读得更准。", "Signal 0: find the second component's frequency with the cursor and submit (within 1 Hz). More points read more precisely."],
      demo: { scene: "bench", set: { sig: 0, fs: 1000, nexp: 12, fin: 120 }, press: ["sub"], wait: 1 } },
    { id: "alias", text: ["信号 1：fs = 1000 Hz 时谱上的峰在哪里？提交这个“表观频率”（差 1 Hz 以内），再把 fs 提到 2000 Hz 看真频率。", "Signal 1: at fs = 1000 Hz where is the peak? Submit this apparent frequency (within 1 Hz), then raise fs to 2000 Hz to see the true one."],
      demo: { scene: "bench", set: { sig: 1, fs: 1000, nexp: 12, fin: 100 }, press: ["sub"], wait: 1 } },
    { id: "res", text: ["相近频率：调点数，找出能分开两峰（凹下 3 dB）的最少点数，提交（停在那个 N 上按提交）。", "Close frequencies: adjust the length, find the fewest points that separate the peaks (3 dB dip) and submit at that N."],
      demo: { scene: "close", set: { nexp: Math.log2(NMIN_M104) }, press: ["sub"], wait: 1 } },
    { id: "gear", robot: true, text: ["减速器：读啮合频率和边频间隔，算输入转速（r/min），提交（差 1% 以内）。", "Reducer: read the mesh frequency and sideband spacing, compute the input speed (r/min) and submit (within 1%)."],
      demo: { scene: "robot", set: { rpm: 1500 }, press: ["sub"], wait: 1 } },
    { id: "guitar", text: ["吉他：找出基频（不是最高的峰），提交（差 1 Hz 以内）。", "Guitar: find the fundamental (not the tallest peak) and submit (within 1 Hz)."],
      demo: { scene: "life", set: { fin: 110 }, press: ["sub"], wait: 1 } },
  ],
  think: ["采样前为什么要加抗混叠滤波器？矩形窗和汉宁窗各适合什么信号？边频说明齿轮有什么问题？", "Why put an anti-aliasing filter before sampling? Which signals suit rectangular and Hann windows? What fault do sidebands suggest in a gear?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p, sc = api.scene; if (id !== "sub") return;
    if (sc === "bench") { if (p.sig === 0) { if (Math.abs(p.fin - 120) <= 1) { api.done("freq"); s.msg = api.T("对了：120 Hz。", "Correct: 120 Hz."); } else s.msg = api.T("不对，再用光标找。", "Not quite; use the cursor."); }
      else { if (p.fs !== 1000) { s.msg = api.T("这一题看 fs = 1000 Hz 时的谱。", "This one is at fs = 1000 Hz."); return; } if (Math.abs(p.fin - 100) <= 1) { api.done("alias"); s.msg = api.T("对了：900 Hz 混叠到 100 Hz。", "Correct: 900 Hz aliases to 100 Hz."); } else s.msg = api.T("不对：看谱上实际的峰。", "Not quite: read the peak actually shown."); } }
    if (sc === "close") { const N = 2 ** p.nexp; if (N === NMIN_M104) { api.done("res"); s.msg = api.T(`对了：N = ${N}，Δf = ${(1000 / N).toFixed(2)} Hz。`, `Correct: N = ${N}, Δf = ${(1000 / N).toFixed(2)} Hz.`); } else s.msg = resolved_M104(N) ? api.T("分开了，但点数还能更少。", "Resolved, but fewer points would do.") : api.T("还没分开。", "Not resolved yet."); }
    if (sc === "robot") { if (Math.abs(p.rpm / 1500 - 1) <= 0.01) { api.done("gear"); s.msg = api.T("对了：750 Hz ÷ 30 × 60 = 1500 r/min，边频 25 Hz 就是轴频。", "Correct: 750 Hz ÷ 30 × 60 = 1500 r/min; the 25 Hz sidebands are the shaft rate."); } else s.msg = api.T("不对：n = 60·fm/z。", "Not quite: n = 60·fm/z."); }
    if (sc === "life") { if (Math.abs(p.fin - 110) <= 1) { api.done("guitar"); s.msg = api.T("对了：110 Hz，其余是它的整数倍。", "Correct: 110 Hz; the others are its multiples."); } else s.msg = api.T("不对：基频是各峰频率的“最大公约数”。", "Not quite: the fundamental is the greatest common divisor of the peaks."); }
  },
  results(api) { const p = api.p; return { fs: String(p.fs), N: String(2 ** p.nexp), df: (p.fs / 2 ** p.nexp).toFixed(3), cur: p.cur.toFixed(1) }; },
  readouts(api, s) {
    const p = api.p, sc = api.scene, f = api.fmt, fs = sc === "close" ? 1000 : p.fs, N = 2 ** p.nexp, win = sc === "close" ? 1 : p.win, sig = sc === "bench" ? (p.sig ? SIG_M104.alias : SIG_M104.two) : sc === "close" ? SIG_M104.close : sc === "robot" ? SIG_M104.gear : SIG_M104.guitar;
    const sp = spec_M104(sig, fs, N, win), i = Math.min(sp.mag.length - 1, Math.round(p.cur / sp.df));
    const rows = [[["频率分辨率 Δf", "Resolution Δf"], `${f(sp.df, 3)} Hz`], [["光标处（最近的谱线）", "At the cursor (nearest line)"], `${f(i * sp.df, 2)} Hz：${f(sp.mag[i], 3)}`], [["分析带宽 fs/2", "Bandwidth fs/2"], `${f(fs / 2, 0)} Hz`]];
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api) {
    const { w, h } = api, css = api.css, p = api.p, sc = api.scene, fs = sc === "close" ? 1000 : p.fs, N = 2 ** p.nexp, win = sc === "close" ? 1 : p.win, sig = sc === "bench" ? (p.sig ? SIG_M104.alias : SIG_M104.two) : sc === "close" ? SIG_M104.close : sc === "robot" ? SIG_M104.gear : SIG_M104.guitar;
    const sp = spec_M104(sig, fs, N, win), xmax = sc === "close" ? 130 : sc === "robot" ? 1000 : sc === "life" ? 600 : fs / 2, xmin = sc === "close" ? 80 : 0;
    const pts = sp.mag.map((m, i) => [i * sp.df, m]).filter((q) => q[0] >= xmin && q[0] <= xmax);
    const o = api.plot(w * 0.08, h * 0.08, w * 0.88, h * 0.76, [{ pts }], { xmin, xmax, ymin: 0, ymax: 1.2, xlabel: "f / Hz", ylabel: api.T("幅值", "amplitude") });
    if (p.cur >= xmin && p.cur <= xmax) api.line(o.X(p.cur), o.Y(0), o.X(p.cur), o.Y(1.2), css("--red"), 1);
  },
});
