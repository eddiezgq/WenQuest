// R12-3 实时性测量（验证性，第 207 轮新写）。
// PC 上跑 1 kHz 控制循环，测每个周期被唤醒的延迟（应该 1000 µs 醒来，实际晚了多少）。延迟分布按配置给出（示例值，按公开的 cyclictest 测量量级设定，固定种子）：
//   基础延迟 + 正态抖动 + 偶发尖峰（概率 p、幅度均匀分布到上限）。普通内核在高负载下会有毫秒级尖峰；PREEMPT_RT 实时内核 + SCHED_FIFO 高优先级把尖峰压到百微秒级；
//   再把控制线程绑到隔离的 CPU 核上，最坏延迟几十微秒。
// 截止期：控制计算本身要 300 µs，延迟 + 300 µs 超过 1000 µs 就错过这个周期（误差、抖动、驱动器看门狗报警）。
// 机器人：按测得的最坏延迟定控制频率：要求周期 ≥ 2 × 最坏延迟 + 计算时间（R12-4 用同样的规则）。
// 生活：游戏 60 帧/秒，0.1% 的帧超过 33 ms 就会“卡一下”：一分钟卡 60 × 60 × 0.001 = 3.6 次。
const CFG_R123 = {           // [基础 µs, 抖动 σ µs, 尖峰概率, 尖峰上限 µs]：键 = 内核 优先级 隔离 负载
  "0000": [50, 15, 1e-3, 600], "0001": [80, 50, 5e-3, 2800], "0100": [25, 10, 1e-3, 400], "0101": [40, 25, 3e-3, 1500], "0110": [20, 8, 5e-4, 300], "0111": [30, 20, 2e-3, 1100],
  "1000": [30, 10, 1e-3, 250], "1001": [45, 25, 3e-3, 900], "1100": [8, 4, 1e-3, 60], "1101": [10, 6, 1e-3, 110], "1110": [4, 2, 1e-3, 30], "1111": [5, 2, 1e-3, 40],
  "0010": [45, 12, 1e-3, 500], "0011": [70, 40, 4e-3, 2400], "1010": [25, 8, 1e-3, 200], "1011": [40, 20, 3e-3, 800] };
const COMP_R123 = 300, PER_R123 = 1000, RATES_R123 = [1000, 2000, 4000, 8000], GAME_R123 = 60 * 60 * 0.001;
function measure_R123(key, n, seed) {          // 返回 {max, p999, miss, hist: 直方图（对数分箱）}
  let st = seed >>> 0 || 7; const u = () => { st = (st * 16807) % 2147483647; return st / 2147483647; }, c = CFG_R123[key];
  let mx = 0, miss = 0; const bins = new Array(40).fill(0), lat = new Float32Array(n);
  for (let i = 0; i < n; i++) { let l = c[0] + Math.abs(Math.sqrt(-2 * Math.log(u() + 1e-12)) * Math.cos(2 * Math.PI * u())) * c[1]; if (u() < c[2]) l += u() * c[3]; lat[i] = l; if (l > mx) mx = l; if (l + COMP_R123 > PER_R123) miss++; bins[Math.min(39, Math.floor(Math.log10(Math.max(l, 1)) * 10))]++; }
  const srt = Array.from(lat).sort((a, b) => a - b); return { max: mx, p999: srt[Math.floor(0.999 * n)], miss, bins };
}
const keyOf_R123 = (p) => `${p.kern}${p.prio}${p.iso}${p.load}`;
const maxRate_R123 = (worst) => Math.max(0, ...RATES_R123.filter((r) => 1e6 / r >= 2 * worst + Math.min(COMP_R123, 1e6 / r / 2)));   // 周期 ≥ 2 × 最坏延迟 + 计算时间
const results_R123 = {};

WQ.lab({
  title: ["R12-3 实时性测量", "R12-3 Measuring real-time behaviour"],
  goal: ["在 PC 上测控制循环的唤醒延迟：比较普通内核和实时内核、普通优先级和实时优先级、绑不绑隔离的 CPU 核，空闲和高负载下的最坏延迟和错过截止期的次数；按测得的最坏延迟定控制频率；再算游戏一分钟卡几次。",
         "Measure a control loop's wake-up latency on a PC: compare a standard and a real-time kernel, normal and real-time priority, with and without an isolated CPU core, idle and under heavy load, for worst-case latency and missed deadlines; set the control rate from the measured worst case; then work out how often a game stutters per minute."],
  scenes: [
    { id: "bench", name: ["延迟测量", "Latency measurement"], hide: ["rate", "gin"],
      problem: { title: ["实验台：平均很快没用，要看最坏的那一次", "Test rig: a fast average is useless; what counts is the worst case"],
                 text: ["1 kHz 控制循环，每周期计算要 300 µs，延迟超过 700 µs 就错过截止期。改内核、优先级、CPU 隔离、负载，测 10 分钟（60 万个周期），看最坏延迟、99.9% 延迟和错过截止期的次数。要在高负载下 10 分钟零错过。", "A 1 kHz control loop whose computation takes 300 µs per cycle: latency above 700 µs misses the deadline. Change the kernel, priority, CPU isolation and load, measure for 10 minutes (600,000 cycles), and read the worst-case and 99.9% latencies and the missed deadlines. Under heavy load there must be no misses in 10 minutes."] } },
    { id: "robot", robot: true, name: ["按延迟定控制频率", "Setting the rate from latency"], hide: ["gin"],
      problem: { title: ["机器人问题：力控要更快，这台 PC 能跑多快", "Robot problem: force control wants a faster loop; how fast can this PC go?"],
                 text: ["规则：周期 ≥ 2 × 最坏延迟 + 计算时间（计算时间按 300 µs，周期比它短时按周期的一半算）。用实时内核 + 实时优先级 + 隔离核、高负载下测出的最坏延迟，选能用的最高控制频率。", "Rule: period ≥ 2 × worst-case latency + computation (300 µs, or half the period if the period is shorter). With the RT kernel, real-time priority and an isolated core, under heavy load, choose the highest usable control rate from the measured worst case."] } },
    { id: "life", name: ["游戏卡顿", "Game stutter"], hide: ["kern", "prio", "iso", "load", "rate"],
      problem: { title: ["生活中的例子：平均 60 帧，为什么还会觉得卡", "Everyday example: 60 fps on average, yet it still feels jerky"],
                 text: ["游戏 60 帧/秒，平均帧时间 16.7 ms，但有 0.1% 的帧超过 33 ms（示例值），每一次都会让人觉得“卡一下”。一分钟会卡几次？", "A game runs at 60 fps with 16.7 ms average frame time, but 0.1% of frames exceed 33 ms (sample value), each felt as a stutter. How many stutters per minute?"] } },
  ],
  params: [
    { id: "kern", name: ["内核：0 普通 / 1 PREEMPT_RT", "Kernel: 0 standard / 1 PREEMPT_RT"], min: 0, max: 1, step: 1, value: 0, unit: "", digits: 0 },
    { id: "prio", name: ["优先级：0 普通 / 1 SCHED_FIFO 80", "Priority: 0 normal / 1 SCHED_FIFO 80"], min: 0, max: 1, step: 1, value: 0, unit: "", digits: 0 },
    { id: "iso", name: ["隔离 CPU 核：0 否 / 1 是", "Isolated CPU core: 0 no / 1 yes"], min: 0, max: 1, step: 1, value: 0, unit: "", digits: 0 },
    { id: "load", name: ["负载：0 空闲 / 1 高负载（编译 + 网络 + 硬盘）", "Load: 0 idle / 1 heavy (compile + network + disk)"], min: 0, max: 1, step: 1, value: 1, unit: "", digits: 0 },
    { id: "rate", name: ["控制频率档：0 1 / 1 2 / 2 4 / 3 8 kHz", "Control rate: 0 1 / 1 2 / 2 4 / 3 8 kHz"], min: 0, max: 3, step: 1, value: 0, unit: "", digits: 0 },
    { id: "gin", name: ["你算出的每分钟卡顿", "Your stutters per minute"], min: 0, max: 60, step: 0.1, value: 0, unit: "", digits: 1 },
  ],
  buttons: [{ id: "run", name: ["测 10 分钟", "Measure 10 minutes"], primary: true }, { id: "rsub", name: ["用这个频率", "Use this rate"] }, { id: "gsub", name: ["提交次数", "Submit count"] }],
  tasks: [
    { id: "cmp", text: ["实验台：高负载下普通内核和实时内核（+ 实时优先级）各测一次，比较最坏延迟（表 1）。", "Rig: under heavy load, measure the standard kernel and the RT kernel (with real-time priority) once each; compare the worst cases (Table 1)."],
      demo: { scene: "bench", steps: [{ set: { kern: 0, prio: 0, iso: 0, load: 1 }, press: ["run"] }, { set: { kern: 1, prio: 1, iso: 0, load: 1 }, press: ["run"] }], press: [], wait: 1 } },
    { id: "zero", text: ["实验台：找一种配置，高负载下 10 分钟零错过截止期。", "Rig: find a configuration with no missed deadlines in 10 minutes under heavy load."], demo: { scene: "bench", set: { kern: 1, prio: 1, iso: 0, load: 1 }, press: ["run"], wait: 1 } },
    { id: "rate", robot: true, text: ["力控：实时内核 + 实时优先级 + 隔离核、高负载下测一次，选能用的最高控制频率。", "Force control: measure with RT kernel, real-time priority and an isolated core under heavy load, then choose the highest usable rate."],
      demo: { scene: "robot", set: { kern: 1, prio: 1, iso: 1, load: 1, rate: 2 }, press: ["run", "rsub"], wait: 1 } },
    { id: "life", text: ["游戏：算每分钟卡顿次数，提交（差 2% 以内）。", "Game: compute the stutters per minute and submit (within 2%)."], demo: { scene: "life", set: { gin: GAME_R123 }, press: ["gsub"], wait: 1 } },
  ],
  think: ["为什么实时系统看最坏延迟而不看平均？测 10 分钟零错过，能保证一年都不错过吗（还要做长时间、各种负载的测试）？绑隔离核为什么有效？如果控制放在驱动器的单片机里，PC 只发轨迹，对 PC 的实时性要求会怎样变？",
          "Why do real-time systems care about the worst case rather than the average? Does zero misses in 10 minutes guarantee none in a year (long tests under many loads are still needed)? Why does an isolated core help? If control ran in the drive's microcontroller and the PC only sent trajectories, how would the PC's real-time demands change?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p, sc = api.scene, f = api.fmt;
    if (id === "run" && sc !== "life") { const k = keyOf_R123(p), r = measure_R123(k, 600000, 11 + parseInt(k, 2)); s.run = r; s.key = k; results_R123[k] = r;
      if (sc === "bench" && results_R123["0001"] && (results_R123["1101"] || results_R123["1111"])) api.done("cmp");
      if (sc === "bench" && p.load === 1 && r.miss === 0) api.done("zero");
      s.msg = api.T(`最坏 ${f(r.max, 0)} µs，99.9% ${f(r.p999, 0)} µs，错过截止期 ${r.miss} 次。`, `Worst ${f(r.max, 0)} µs, 99.9% ${f(r.p999, 0)} µs, ${r.miss} missed deadlines.`); }
    if (id === "rsub" && sc === "robot") {
      if (!s.run || s.key !== "1111") { s.msg = api.T("先用实时内核 + 实时优先级 + 隔离核、高负载测一次。", "Measure with RT kernel, real-time priority, isolated core and heavy load first."); return; }
      const best = maxRate_R123(s.run.max), r = RATES_R123[p.rate];
      if (r === best) { api.done("rate"); s.msg = api.T(`对了：最坏 ${f(s.run.max, 0)} µs，${r / 1000} kHz 周期 ${1e6 / r} µs 够用；再快一档就不够。`, `Correct: worst ${f(s.run.max, 0)} µs; a ${r / 1000} kHz period of ${1e6 / r} µs is enough, the next step is not.`); }
      else s.msg = r > best ? api.T(`${r / 1000} kHz 周期 ${1e6 / r} µs，装不下 2 × ${f(s.run.max, 0)} µs 加计算。`, `A ${1e6 / r} µs period at ${r / 1000} kHz cannot fit 2 × ${f(s.run.max, 0)} µs plus computation.`) : api.T("够用，但还能更快。", "It works, but faster is possible."); }
    if (id === "gsub" && sc === "life") { if (Math.abs(p.gin - GAME_R123) <= 0.02 * GAME_R123) { api.done("life"); s.msg = api.T("对了：一分钟 3600 帧 × 0.1% = 3.6 次——平均帧率再高也挡不住偶尔的卡顿，和控制循环看最坏延迟一个道理。", "Correct: 3600 frames a minute × 0.1% = 3.6 — a high average cannot hide the occasional hitch, just as control loops care about the worst case."); }
      else s.msg = api.T("不对：一分钟的帧数 × 超时比例。", "Not right: frames per minute × the fraction that run late."); }
  },
  results(api) { const o = { game: GAME_R123.toFixed(1) }; Object.entries(results_R123).forEach(([k, r]) => { o[`m${k}`] = r.max.toFixed(0); o[`x${k}`] = String(r.miss); });
    const r4 = results_R123["1111"]; o.rate = r4 ? String(maxRate_R123(r4.max) / 1000) : ""; return o; },
  readouts(api, s) { const p = api.p, rows = [];
    rows.push([["当前配置", "Configuration"], `${p.kern ? "PREEMPT_RT" : api.T("普通内核", "standard")} / ${p.prio ? "SCHED_FIFO 80" : api.T("普通优先级", "normal")} / ${p.iso ? api.T("隔离核", "isolated core") : api.T("不隔离", "shared cores")} / ${p.load ? api.T("高负载", "heavy load") : api.T("空闲", "idle")}`]);
    if (api.scene === "robot") rows.push([["控制频率", "Control rate"], `${RATES_R123[p.rate] / 1000} kHz（${api.T("周期", "period")} ${1e6 / RATES_R123[p.rate]} µs）`]);
    if (s.msg) rows.push([["结果", "Result"], s.msg]); return rows; },
  draw(api, s) {
    const { w, h } = api, css = api.css, mu = css("--muted"), sc = api.scene, ink = css("--ink");
    if (sc === "life") { const pts = []; let st = 5; const u = () => { st = (st * 16807) % 2147483647; return st / 2147483647; }; for (let i = 0; i < 300; i++) pts.push([i, 16.7 + (u() - 0.5) * 2 + (u() < 0.01 ? 25 : 0)]);
      const o = api.plot(w * 0.08, h * 0.1, w * 0.86, h * 0.7, [{ pts, color: "#1e88e5" }], { xmin: 0, xmax: 300, ymin: 0, ymax: 50, xlabel: api.T("帧序号", "frame"), ylabel: api.T("帧时间 / ms", "frame time / ms") }); api.line(o.X(0), o.Y(33), o.X(300), o.Y(33), css("--red"), 1, [5, 4]); return; }
    const r = s.run; if (!r) { api.label(api.T("按“测 10 分钟”", "press Measure 10 minutes"), w * 0.3, h * 0.4, mu, 14); return; }
    const bx = w * 0.08, by = h * 0.1, bw = w * 0.86, bh = h * 0.62, mxb = Math.max(...r.bins.map((v) => Math.log10(v + 1)));
    api.rect(bx, by, bw, bh, null, css("--line"));
    r.bins.forEach((v, i) => { const x = bx + bw * i / 40, hh = Math.log10(v + 1) / mxb * bh; if (v) api.rect(x + 1, by + bh - hh, bw / 40 - 2, hh, 10 ** (i / 10) + COMP_R123 > PER_R123 ? "#e53935" : "#1e88e5"); });
    [1, 10, 100, 1000].forEach((v) => { const x = bx + bw * Math.log10(v) * 10 / 40; api.line(x, by + bh, x, by + bh + 5, ink, 1); api.label(`${v} µs`, x, by + bh + 18, ink, 11, "center"); });
    const xd = bx + bw * Math.log10(PER_R123 - COMP_R123) * 10 / 40; api.line(xd, by, xd, by + bh, "#fb8c00", 1.5, [5, 4]); api.label(api.T("700 µs：再晚就错过截止期", "700 µs: later misses the deadline"), xd + 4, by + 14, "#ef6c00", 11);
    api.label(api.T("延迟分布（对数坐标，高度 = 次数的对数）", "latency distribution (log axes; height = log of count)"), bx, by - 8, mu, 12);
  },
});
