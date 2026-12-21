// 实验 32.2 推理什么时候超过训练（配 32.2 节，算例 32.2.1 与 32.2.2）。
//   util      ：训练时芯片实际功耗占标称功耗的比例（没有公开统计，是假设）。
//   pue       ：数据中心能效比（总用电 ÷ IT 用电）。
//   over      ：失败重来的倍数（没有公开统计，是假设）。
//   wh_exp    ：每次推理耗电（含机房，Wh）取以 10 为底的对数。-0.5 即 0.32 Wh，0.5 即 3.2 Wh。
//   calls_exp ：每天调用量取以 10 为底的对数。7 即一千万次每天。
//   serve_days：这个模型一共服务多少天（第二个场景）。
// 训练一边与算例 32.2.1 同一口径：同一份活（3.14e23 FLOP）在 A100 上折成 698,896 芯片小时，
// 标称功耗 400 W；训练用电 = 芯片小时 × 0.4 kW × 功耗利用率 × PUE × 失败倍数。
// 三个旋钮取两端时恰好是 32.2.3 那个区间的两端：138 与 895 MWh。
// 推理一边与算例 32.2.2 同一口径：每次耗电与每天调用量都是显式假设，没有公开统计。
// 全部是解析算术，没有随机数。
WQ.lab({
  title: ["实验 32.2 推理什么时候超过训练：训练贵不贵，要看调用量",
          "Lab 32.2 When inference overtakes training: whether training is expensive depends on usage"],
  goal: ["第一个场景在双对数纸上画两样东西：训练一次的用电（一条水平线）和推理的累计用电（一条斜线），两线相交的地方就是交叉点。先看默认设置下交叉点在第几天，再把每天调用量拖大十倍：交叉点缩短到十分之一，读数里“交叉点天数 × 每天调用量”这一格一动不动，所以交叉点是随调用量成反比地移动的。接着把每次耗电拖大十倍、调用量拖小十倍：两个拆法给同一个答案，说明真正起作用的只有“每次耗电 × 每天调用量”这一个乘积，三个假设其实只有两个自由度。再把利用率、能效比、失败倍数拖到两端，训练用电在 138 到 895 兆瓦时之间走，上下差 6.5 倍。第二个场景把“服务多久”放进来：同一个模型，服务三十天时推理只占一部分，服务十年推理占比逼近 100%；而调用量很小时，十年之后训练仍占大头。做完要能回答：“训练很贵”这句话，在什么调用量下成立，在什么调用量下不成立。",
         "The first scene draws two things on log-log paper: the energy of one training run (a horizontal line) and the cumulative energy of inference (a slanted line); where they cross is the crossover. Read the crossover day at the default settings, then raise the daily calls tenfold: the crossover shrinks to a tenth while the readout crossover times daily calls does not move, so the crossover moves inversely with usage. Then raise the energy per query tenfold and cut the calls tenfold: both splits give one answer, so only the product of energy per query and calls per day matters, and the three assumptions have two degrees of freedom. Drag utilisation, efficiency ratio and failure multiple to their extremes and training energy runs from 138 to 895 megawatt-hours, a factor of 6.5. The second scene adds how long the model serves: after thirty days inference is only part of the total, after ten years its share approaches 100%, yet at very low usage training still dominates even after ten years. You should be able to say at which usage the claim training is expensive holds and at which it does not."],
  scenes: [
    { id: "cross", name: ["交叉点", "The crossover"], hide: ["serve_days"],
      problem: { title: ["问题：推理累计用电什么时候追上训练一次",
                         "Problem: when does cumulative inference energy catch up with one training run?"],
                 text: ["横线是训练一次的用电，斜线是推理的累计用电，两线交点就是交叉点。先读默认设置下的训练用电与交叉点天数。再拖每天调用量，看交叉点怎么动，同时盯住读数里“交叉点天数 × 每天调用量”。然后试着把每次耗电与每天调用量反向各拖十倍，看交叉点变不变。最后把利用率、能效比、失败倍数拖到两端，看训练用电的区间有多宽。",
                        "The horizontal line is the energy of one training run, the slanted line is cumulative inference energy, and their intersection is the crossover. Read the training energy and the crossover day at the defaults. Then drag the daily calls and watch how the crossover moves, keeping an eye on crossover times daily calls. Next move energy per query and calls in opposite directions by a factor of ten each and see whether the crossover changes. Finally drag utilisation, efficiency ratio and failure multiple to their extremes and see how wide the range of training energy is."] } },
    { id: "share", name: ["服务多久", "How long it serves"],
      problem: { title: ["问题：同一个模型，推理占总用电的多少",
                         "Problem: for one model, what share of the total energy is inference?"],
                 text: ["把服务天数放进来：一个模型若服务这么多天，推理占（训练 + 推理）总用电的比例是多少。曲线是当前设置，两条虚线是调用量小十倍与大十倍。先看服务三十天，再把服务天数拖到十年；然后把调用量拖到很小，看十年之后训练是否仍占大头。",
                        "Now add how long the model serves: what share of training plus inference energy is inference after this many days. The solid curve is the current setting, the dashed ones are ten times fewer and ten times more calls. Look at thirty days, then drag the service time to ten years; then cut the calls to very few and see whether training still dominates after ten years."] } },
  ],
  params: [
    { id: "util", name: ["训练的功耗利用率", "power utilisation in training"], min: 0.45, max: 1.0, step: 0.05, value: 0.70, digits: 2 },
    { id: "pue", name: ["数据中心能效比 PUE", "data-centre efficiency ratio (PUE)"], min: 1.1, max: 1.6, step: 0.05, value: 1.30, digits: 2 },
    { id: "over", name: ["失败重来的倍数", "failure multiple"], min: 1.0, max: 2.0, step: 0.1, value: 1.3, digits: 1 },
    { id: "wh_exp", name: ["每次推理耗电（10 的几次方 Wh）", "energy per query (power of ten, Wh)"], min: -1.5, max: 1.0, step: 0.5, value: -0.5, digits: 1 },
    { id: "calls_exp", name: ["每天调用量（10 的几次方）", "calls per day (power of ten)"], min: 5, max: 9, step: 0.5, value: 7, digits: 1 },
    { id: "serve_days", name: ["服务天数（第二个场景）", "days in service (second scene)"], min: 5, max: 3650, step: 5, value: 365, digits: 0 },
  ],
  legend: [{ color: "var(--blue)", name: ["训练一次的用电", "energy of one training run"] },
           { color: "var(--amber)", name: ["推理的累计用电／推理占比", "cumulative inference energy / inference share"] },
           { color: "var(--red)", name: ["交叉点／当前服务天数", "crossover / current service time"] }],
  tasks: [
    { id: "base", text: ["第一个场景，全部取默认设置（利用率 0.70、能效比 1.30、失败倍数 1.3、每次 0.32 Wh、每天一千万次）：抄下训练一次的用电、每天推理总用电、交叉点天数。",
                         "In the first scene keep every default (utilisation 0.70, PUE 1.30, failure multiple 1.3, 0.32 Wh per query, ten million calls a day): record the training energy, the daily inference energy and the crossover day."],
      demo: { scene: "cross", set: { util: 0.70, pue: 1.30, over: 1.3, wh_exp: -0.5, calls_exp: 7, serve_days: 365 }, press: [] } },
    { id: "calls", text: ["只把每天调用量拖到一亿次（指数 8）：交叉点变成多少天？“交叉点天数 × 每天调用量”这一格变了吗？",
                          "Raise only the daily calls to a hundred million (exponent 8): what is the crossover now, and did the crossover times daily calls readout change?"],
      demo: { scene: "cross", set: { util: 0.70, pue: 1.30, over: 1.3, wh_exp: -0.5, calls_exp: 8, serve_days: 365 }, press: [] } },
    { id: "split", text: ["换一种拆法：每次耗电拖到 3.2 Wh（指数 0.5），每天调用量拖到一百万次（指数 6）。两个量一个大十倍、一个小十倍：每天推理总用电与交叉点天数，和第一个任务比，变了吗？",
                          "Try another split: energy per query to 3.2 Wh (exponent 0.5) and calls to one million a day (exponent 6). One is ten times larger, the other ten times smaller: compared with the first task, did the daily inference energy or the crossover change?"],
      demo: { scene: "cross", set: { util: 0.70, pue: 1.30, over: 1.3, wh_exp: 0.5, calls_exp: 6, serve_days: 365 }, press: [] } },
    { id: "range", text: ["先把利用率、能效比、失败倍数都拖到最低（0.45、1.10、1.0），抄下训练用电与交叉点；再都拖到最高（1.0、1.60、2.0），再抄一次。两端的训练用电差几倍？交叉点又差几倍？",
                       "First set utilisation, PUE and failure multiple all to their lowest (0.45, 1.10, 1.0) and record the training energy and the crossover; then all to their highest (1.0, 1.60, 2.0) and record again. How many times apart are the two training energies, and the two crossovers?"],
      demo: { scene: "cross", set: { util: 1.0, pue: 1.60, over: 2.0, wh_exp: -0.5, calls_exp: 7, serve_days: 365 }, press: [] } },
    { id: "long", text: ["切到第二个场景，参数回默认，先看服务 30 天时推理占多少；再把每天调用量拖到一亿次（指数 8），服务天数拖到最大（十年）：推理占比是多少？逼近 100% 了吗？",
                         "Switch to the second scene with the defaults and first note the inference share at 30 days; then raise the daily calls to a hundred million (exponent 8) and the service time to the maximum, ten years: what is the inference share, and does it approach 100%?"],
      demo: { scene: "share", set: { util: 0.70, pue: 1.30, over: 1.3, wh_exp: -0.5, calls_exp: 8, serve_days: 3650 }, press: [] } },
    { id: "small", text: ["最后把每天调用量拖到最小（十万次，指数 5），服务天数仍是十年：推理占比是多少？十年之后训练还占大头吗？",
                          "Finally drag the daily calls to the minimum, a hundred thousand (exponent 5), keeping ten years of service: what is the inference share, and does training still dominate after ten years?"],
      demo: { scene: "share", set: { util: 0.70, pue: 1.30, over: 1.3, wh_exp: -0.5, calls_exp: 5, serve_days: 3650 }, press: [] } },
  ],
  think: ["有人说“训练一个大模型要耗掉一座小城一年的电，所以人工智能很费电”，也有人说“训练只是一次性的，推理才是大头，不用担心训练”。用你在本实验里量到的数，各回答一句：这两句话在什么样的每天调用量下成立？它们各漏掉了哪一半账？",
          "Some say training one large model burns a small town's yearly electricity, so AI is power-hungry; others say training is a one-off and inference is the bulk, so training is no concern. Using the numbers you measured, answer each in a sentence: at what daily usage does each hold, and which half of the account does each leave out?"],

  // ---------------- 显式假设（与 code/ex32_3.py、ex32_4.py 相同）
  CHIP_HOURS: 698896,     // 算例 32.2.1：同一份活（3.14e23 FLOP）在 A100 上折成的芯片小时
  TDP_KW: 0.4,            // A100 SXM 标称功耗 400 W

  fmt(v, d) {
    if (!isFinite(v)) return "—";
    const s = Math.abs(v) >= 100 ? Math.round(v).toString() : v.toFixed(d == null ? 2 : d);
    return s.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  },
  r2(v) { return Math.round(v * 100) / 100; },

  calc(api) {
    const p = api.p, util = this.r2(p.util), pue = this.r2(p.pue), over = this.r2(p.over);
    const whExp = this.r2(p.wh_exp), callsExp = this.r2(p.calls_exp), L = Math.round(p.serve_days);
    const wh = Math.pow(10, whExp), calls = Math.pow(10, callsExp);
    const train = this.CHIP_HOURS * this.TDP_KW * util * pue * over;      // kWh
    const perDay = wh * calls / 1000;                                      // kWh / 天
    const cross = train / perDay;                                          // 天
    const share = perDay * L / (perDay * L + train);
    return { util, pue, over, whExp, callsExp, L, wh, calls, train, perDay, cross, share };
  },

  reset(api, s) { },
  update(dt, api, s) { api.stop(); },

  readouts(api, st0) {
    const c = this.calc(api), isShare = api.scene === "share", near = (a, b) => Math.abs(a - b) < 1e-6;
    if (!isShare) {
      if (near(c.util, 0.7) && near(c.pue, 1.3) && near(c.over, 1.3) && near(c.whExp, -0.5) && near(c.callsExp, 7)) api.done("base");
      if (near(c.whExp, -0.5) && near(c.callsExp, 8)) api.done("calls");
      if (near(c.whExp, 0.5) && near(c.callsExp, 6)) api.done("split");
      if (near(c.util, 1.0) && near(c.pue, 1.6) && near(c.over, 2.0)) api.done("range");
    } else {
      if (c.L >= 3650 && c.callsExp >= 8) api.done("long");
      if (c.L >= 3650 && c.callsExp <= 5 && c.whExp <= -0.5) api.done("small");
    }
    const f = (v, d) => this.fmt(v, d);
    const rows = [[["训练一次的用电", "energy of one training run"], f(c.train) + " kWh（" + f(c.train / 1000, 0) + " MWh）"],
                  [["每次推理耗电（含机房）", "energy per query (incl. data centre)"], c.wh.toFixed(2) + " Wh"],
                  [["每天调用量", "calls per day"], c.calls.toExponential(2)],
                  [["每天推理总用电（每次耗电 × 每天调用量）", "daily inference energy (per query × calls)"], f(c.perDay) + " kWh"]];
    if (!isShare) {
      rows.push([["推理累计追平训练要多少天", "days until inference matches training"], f(c.cross, 2)]);
      rows.push([["交叉点天数 × 每天调用量", "crossover days × calls per day"], c.cross * c.calls < 1e5 ? f(c.cross * c.calls, 0) : (c.cross * c.calls).toExponential(3)]);
      rows.push([["一年内能追平吗", "does it catch up within a year?"], api.T(c.cross <= 365 ? "能" : "不能", c.cross <= 365 ? "yes" : "no")]);
    } else {
      rows.push([["服务天数", "days in service"], String(c.L)]);
      rows.push([["推理占（训练 + 推理）总用电", "inference share of the total"], (c.share * 100).toFixed(1) + "%"]);
      rows.push([["占比到 50% 要多少天", "days to reach a 50% share"], f(c.cross, 1)]);
      rows.push([["占比到 90% 要多少天", "days to reach a 90% share"], f(c.cross * 9, 1)]);
    }
    return rows;
  },

  draw(api, s) {
    const { w, h } = api, c = this.calc(api), lg = Math.log10;
    if (api.scene === "cross") {
      // 横轴：天数的对数；纵轴：累计用电（kWh）的对数
      const g = api.graph({ x: 62, y: 30, w: w - 112, h: Math.max(150, h - 90),
                            xmin: -2, xmax: 6, ymin: -2, ymax: 10,
                            xlabel: api.T("天数（以 10 为底的对数）", "days (log10)"),
                            ylabel: api.T("累计用电 kWh（以 10 为底的对数）", "cumulative energy, kWh (log10)") }).axes();
      g.hline(lg(c.train), api.css("--blue"));
      g.pts([[-2, lg(c.perDay) - 2], [6, lg(c.perDay) + 6]], api.css("--amber"), 3);
      g.pts([[-2, lg(c.train)], [6, lg(c.train)]], api.css("--blue"), 3);
      g.vline(lg(365), api.css("--muted"));
      g.text(api.T("一年", "1 year"), lg(365) + 0.08, 9.3, api.css("--muted"), 12);
      g.point(lg(c.cross), lg(c.train), api.css("--red"), api.T(`交叉点 ${this.fmt(c.cross, 1)} 天`, `crossover ${this.fmt(c.cross, 1)} days`));
      g.text(api.T(`训练 ${this.fmt(c.train / 1000, 0)} MWh；每天推理 ${this.fmt(c.perDay, 0)} kWh；交叉点 ${this.fmt(c.cross, 1)} 天`,
                   `training ${this.fmt(c.train / 1000, 0)} MWh; inference ${this.fmt(c.perDay, 0)} kWh/day; crossover ${this.fmt(c.cross, 1)} days`),
             -1.9, 9.3, api.css("--ink"), 13);
    } else {
      // 横轴：服务天数的对数；纵轴：推理占比
      const g = api.graph({ x: 62, y: 30, w: w - 112, h: Math.max(150, h - 90),
                            xmin: lg(3), xmax: lg(5000), ymin: 0, ymax: 1,
                            xlabel: api.T("服务天数（以 10 为底的对数）", "days in service (log10)"),
                            ylabel: api.T("推理占总用电的比例", "inference share of the total") }).axes();
      const curve = (k) => { const pts = [], pd = c.perDay * k; for (let i = 0; i <= 80; i++) {
        const x = lg(3) + (lg(5000) - lg(3)) * i / 80, d = Math.pow(10, x); pts.push([x, pd * d / (pd * d + c.train)]); } return pts; };
      g.pts(curve(0.1), api.css("--muted"), 1.5, [5, 4]);
      g.pts(curve(10), api.css("--muted"), 1.5, [5, 4]);
      g.pts(curve(1), api.css("--amber"), 3);
      g.hline(0.5, api.css("--muted"));
      g.vline(lg(c.L), api.css("--red"));
      g.point(lg(c.L), c.share, api.css("--red"), api.T(`${(c.share * 100).toFixed(0)}%`, `${(c.share * 100).toFixed(0)}%`));
      g.text(api.T("虚线：调用量小十倍与大十倍", "dashed: ten times fewer and ten times more calls"), lg(3) + 0.08, 0.06, api.css("--muted"), 12);
      g.text(api.T(`服务 ${c.L} 天：推理占 ${(c.share * 100).toFixed(1)}%（训练 ${this.fmt(c.train / 1000, 0)} MWh，每天推理 ${this.fmt(c.perDay, 0)} kWh）`,
                   `${c.L} days in service: inference ${(c.share * 100).toFixed(1)}% (training ${this.fmt(c.train / 1000, 0)} MWh, inference ${this.fmt(c.perDay, 0)} kWh/day)`),
             lg(3) + 0.08, 0.95, api.css("--ink"), 13);
    }
  },
});
