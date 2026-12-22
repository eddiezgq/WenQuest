// 实验 30.1 绿波的账：主路、支路、总平均三个数一起动（配 30.1 节）。
//   ctrl  ：拖饱和度、换配时方案（定时·韦伯斯特 / 感应 / 自适应）——三种控制并排，
//           **主路延误、支路延误、总平均延误**三个数一起看，哪个方案把代价压在了哪一组一目了然。
//   split ：只拖主路绿信比（定时控制）——偏向主路，主路赚、支路赔，而且支路赔得多；
//           总平均动得小，把一降一涨抹平。
// 与 code/ex30_3.py 同一套口径：一个十字路口、两个相位、没有换相损失；主路到达率 = 饱和度×1800/1.3，
// 支路为主路的 0.3 倍；饱和流量 1800 辆/小时；逐秒泊松到达、饱和流量放行；每档仿真 60 分钟；
// 感应 min_green 8 / gap_out 3 / max_green 60，自适应每个相位按当前排队分配（8—60 秒）；
// 定时周期取韦伯斯特（损失时间 4 秒×2）。**只有 6 个随机种子**（算例是 8 个），数字与算例不会逐位相同，
// 只有方向与量级可以对照。全部是合成数据与显式假设，不取自任何真实路口。
// 随机数用 mulberry32（第 198 轮定）。
WQ.lab({
  title: ["实验 30.1 绿波的账：主路、支路、总平均一起看",
          "Lab 30.1 The green-wave ledger: main road, side road and overall mean together"],
  goal: ["先在第一个场景里把饱和度停在 0.72，三种控制各看一遍：定时（韦伯斯特）的支路延误是主路的三倍多，总平均 11.7 秒看上去还行；感应反过来，支路最好、主路被压到八十几秒；自适应按排队分配，两组都不差，而且在这个路口、这三种里，总平均最低的和最差那一组最低的是同一个方案。**三个数要一起看**：总平均被主路的车数压着，支路的代价在里面只占一小块。再切到第二个场景，只拖主路绿信比：从按流量比分配的 0.77 拖到 0.80，主路降一成、支路涨两成多，总平均反而涨了一成；拖到 0.90 就崩——支路延误涨到近千秒。最后把饱和度拖到 1.08（过饱和）、绿信比放在 0.80：总平均几乎一动不动，支路却翻了一倍——只报总平均，这个改动看上去“无事发生”。（过饱和那一档的数取决于仿真时长，只能比方案之间的高低。）做完要能回答：只报总平均的时候，你漏掉了谁；以及一个公共系统该按哪一个数验收。",
         "In the first scene park the saturation at 0.72 and read each controller: fixed-time (Webster) leaves the side road more than three times worse than the main road while the overall mean, 11.7 s, looks fine; actuated does the opposite, best for the side road while the main road is pushed to eighty-odd seconds; adaptive allocates by queue and neither group is badly off — at this junction, among these three, the lowest overall mean and the lowest worst-group delay name the same scheme. Read all three numbers together: the overall mean is weighted by the many main-road vehicles and the side road's cost is a small part of it. In the second scene drag only the main-road green split from the flow-ratio 0.77 to 0.80: main delay falls about a tenth, side delay rises by more than a fifth, and the overall mean actually rises by a tenth; at 0.90 it collapses and side delay climbs to nearly a thousand seconds. Finally set saturation to 1.08 (oversaturated) and the split to 0.80: the overall mean hardly moves while the side road doubles, so reporting only the mean makes the change look like nothing happened. (Oversaturated numbers depend on the simulated hour and only rank schemes.) You should be able to say whom the overall mean leaves out, and which number a public system should be judged by."],
  scenes: [
    { id: "ctrl", name: ["三种控制并排", "Three controllers side by side"],
      problem: { title: ["问题：总平均最低的方案，对每一组都好吗",
                         "Problem: is the scheme with the lowest overall mean good for every group?"],
                 text: ["一个主路与支路相交的十字路口：主路车多、支路车少（支路是主路的 0.3 倍）。三种控制——定时（周期取韦伯斯特公式、绿信比按两路流量比分配）、感应（绿灯至少 8 秒，来车间隔小于 3 秒就延长）、自适应（每个相位按当前排队长短分配绿灯）——吃同一串随机到达。这个场景让你拖饱和度、换方案，把主路延误、支路延误、总平均延误三个数摆在一起。**不要只看总平均**：支路的车只占约两成，它的代价在总平均里被主路的车数压着。",
                        "A junction where a main road meets a side road: lots of main-road traffic, a side road at 0.3 times the main flow. Three controllers share the same random arrivals: fixed-time (cycle from Webster's formula, green split by the flow ratio), actuated (at least 8 s of green, extended while the gap between arrivals is under 3 s) and adaptive (each phase length set by the current queues). Drag the saturation and switch controllers to put main delay, side delay and overall mean side by side. Do not read the overall mean alone: side-road vehicles are only about a fifth of the total, so their cost is outweighed by the main road in the mean."] } },
    { id: "split", name: ["只拖主路绿信比", "Drag only the main-road green split"],
      problem: { title: ["问题：把绿灯多给主路一点，谁赚谁赔",
                         "Problem: give the main road a bit more green — who gains and who pays?"],
                 text: ["干线协调（绿波）最常用的手法，就是把绿灯多给主路。这个场景固定为定时控制（周期同样取韦伯斯特），只拖主路绿信比：0.77 是按流量比分配的值，往上拖就是“偏向主路”。主路延误降多少、支路延误涨多少、总平均动多少，三个数相对 0.77 那一档的变化一起读。**注意两件事**：一是支路涨的百分比比主路降的百分比大；二是总平均是两组按车数加权的平均，主路车多，所以它看上去比支路平静得多——在轻度过饱和的档上，一降一涨甚至会被它抹平。",
                        "The commonest tool of arterial coordination is to give the main road more green. This scene fixes fixed-time control (cycle again from Webster) and lets you drag only the main-road green split: 0.77 is the flow-ratio value, and going higher favours the main road. Read how much main delay falls, how much side delay rises and how much the overall mean moves, all against the 0.77 setting. Note two things: the side road rises by a larger percentage than the main road falls, and the overall mean, weighted by vehicle count, looks much calmer than the side road — on an oversaturated level it can even flatten the fall and the rise."] } },
  ],
  params: [
    { id: "sat", name: ["饱和度 x ＝（主路＋支路流量）／饱和流量", "degree of saturation x = (main + side flow) / saturation flow"], min: 0.40, max: 1.10, step: 0.01, value: 0.72, digits: 2 },
    { id: "ctl", name: ["控制方案（1 定时·韦伯斯特 / 2 感应 / 3 自适应）", "controller (1 fixed-time Webster / 2 actuated / 3 adaptive)"], min: 1, max: 3, step: 1, value: 1, digits: 0 },
    { id: "split", name: ["主路绿信比（第二个场景；0.77 ＝ 按流量比）", "main-road green split (second scene; 0.77 = flow ratio)"], min: 0.50, max: 0.95, step: 0.01, value: 0.77, digits: 2 },
  ],
  legend: [{ color: "var(--blue)", name: ["主路延误", "main-road delay"] },
           { color: "var(--green)", name: ["支路延误", "side-road delay"] },
           { color: "var(--amber)", name: ["总平均延误", "overall mean delay"] },
           { color: "var(--muted)", name: ["当前这一档", "where you are now"] }],
  tasks: [
    { id: "fixed", text: ["第一个场景，饱和度拖到 0.72、方案选 1（定时·韦伯斯特）：把主路延误、支路延误、总平均三个数抄下来，算支路是总平均的几倍。",
                          "In the first scene set saturation 0.72 and controller 1 (fixed-time Webster): copy the main delay, side delay and overall mean, and work out how many times the overall mean the side delay is."],
      demo: { scene: "ctrl", set: { sat: 0.72, ctl: 1, split: 0.77 }, press: [] } },
    { id: "act", text: ["方案换成 2（感应）：支路延误变成多少？再看**主路**——它被压到了多少？只看总平均的话，你能看出来吗？",
                        "Switch to controller 2 (actuated): what is the side delay now? Then look at the main road — how far has it been pushed? Could you see that from the overall mean alone?"],
      demo: { scene: "ctrl", set: { sat: 0.72, ctl: 2, split: 0.77 }, press: [] } },
    { id: "adapt", text: ["方案换成 3（自适应）：三个数各是多少？“总平均最低”与“最差那一组最低”这两行读数，指的还是同一个方案吗？",
                          "Switch to controller 3 (adaptive): what are the three numbers? Do the readouts for lowest overall mean and lowest worst-group delay still name the same scheme?"],
      demo: { scene: "ctrl", set: { sat: 0.72, ctl: 3, split: 0.77 }, press: [] } },
    { id: "base", need: ["split"], text: ["切到第二个场景，饱和度 0.72、主路绿信比停在 0.77（按流量比）：把三个数抄下来，这是后面所有变化的基准。",
                         "Switch to the second scene with saturation 0.72 and the green split at 0.77 (flow ratio): copy the three numbers as the baseline for every change that follows."],
      demo: { scene: "split", set: { sat: 0.72, ctl: 1, split: 0.77 }, press: [] } },
    { id: "bias", text: ["把主路绿信比拖到 0.90：主路延误变化多少百分比、支路变化多少？支路涨的与主路降的，哪个量更大？总平均呢？",
                         "Drag the main-road green split to 0.90: by what percentage do main delay and side delay change? Which is larger, the rise on the side road or the fall on the main road? And the overall mean?"],
      demo: { scene: "split", set: { sat: 0.72, ctl: 1, split: 0.90 }, press: [] } },
    { id: "hide", text: ["把饱和度拖到 1.08（过饱和）、主路绿信比放在 0.80：总平均延误变了多少百分比？主路、支路各变了多少？只报总平均的话，这个改动看上去是什么样？（这一档的数只能比高低。）",
                         "Set saturation to 1.08 (oversaturated) and the green split to 0.80: by what percentage does the overall mean change, and the main and side delays? What would this change look like if only the overall mean were reported? (Numbers at this level only rank schemes.)"],
      demo: { scene: "split", set: { sat: 1.08, ctl: 1, split: 0.80 }, press: [] } },
  ],
  think: ["回到你熟悉的一条干线：交警和大数据平台平时报的是“平均通行时间”还是“最堵那个路口的最长队”？把你们现在汇报里的那一个数拿出来问一句：如果支路的队伍长了一倍，这个数会动吗？公共系统的验收，应当按最差那一组来立标准，而不是按平均数。",
          "Take an arterial you know: do the traffic police and the data platform report average travel time or the longest queue at the worst junction? Ask of the number in your own reports: if the side-road queue doubled, would it move? A public system should be judged by its worst group, not by the mean."],

  // ---------------- 显式假设（与 code/_ch30.py 的 simulate_intersection 相同）
  SAT_FLOW: 1800, SIDE_RATIO: 0.3, MINUTES: 60, SEEDS: 6, CAP: 0.5,
  MIN_GREEN: 8, MAX_GREEN: 60, GAP_OUT: 3, CYC_ADAPT: 90, LOST: 8,
  SAT_GRID: [0.43, 0.58, 0.72, 0.87, 0.975, 1.08],
  SPLIT_GRID: [0.5, 0.55, 0.6, 0.65, 0.7, 0.77, 0.8, 0.85, 0.9, 0.95],
  NAMES: [["", ""], ["定时·韦伯斯特", "fixed-time (Webster)"], ["感应", "actuated"], ["自适应", "adaptive"]],

  // ---------------- 随机数：mulberry32（第 198 轮定；旧的线性同余在 JS 里会丢精度）
  rng(seed) {
    let a = (seed * 2654435761) >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a) >>> 0;
      t = (((t + Math.imul(t ^ (t >>> 7), 61 | t)) >>> 0) ^ t) >>> 0;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  },
  pois(r, L) { let k = 0, p = 1; do { k++; p *= r(); } while (p > L); return k - 1; },

  // 逐秒排队仿真：两股车流、两个相位，三种控制；返回两股各自的总延误与放行车数
  sim(rm, rs, pol, cycle, split, seed) {
    const r = this.rng(seed + 7001), n = this.MINUTES * 60, cap = this.CAP;
    const lm = Math.exp(-rm / 3600), ls = Math.exp(-rs / 3600);
    let q0 = 0, q1 = 0, d0 = 0, d1 = 0, s0 = 0, s1 = 0, m0 = 0, m1 = 0, phase = 0, tp = 0, since = 0;
    for (let t = 0; t < n; t++) {
      const a0 = this.pois(r, lm), a1 = this.pois(r, ls);
      q0 += a0; q1 += a1;
      if (phase === 0) { const s = Math.min(q0, cap); q0 -= s; s0 += s; }
      else { const s = Math.min(q1, cap); q1 -= s; s1 += s; }
      d0 += q0; d1 += q1;
      if (q0 > m0) m0 = q0;
      if (q1 > m1) m1 = q1;
      tp += 1;
      since = ((phase === 0 ? a0 : a1) > 0) ? 0 : since + 1;
      let sw = false;
      if (pol === 1) sw = tp >= (phase === 0 ? cycle * split : cycle * (1 - split));
      else if (pol === 2) sw = tp >= this.MIN_GREEN && (since >= this.GAP_OUT || tp >= this.MAX_GREEN);
      else {
        const tot = q0 + q1 + 1e-9, want = Math.max(this.MIN_GREEN, Math.min(this.MAX_GREEN, this.CYC_ADAPT * (phase === 0 ? q0 : q1) / tot));
        sw = tp >= want;
      }
      if (sw) { phase = 1 - phase; tp = 0; }
    }
    return { d0, d1, s0, s1, m0, m1 };
  },
  webster(x) {
    const ym = (x * this.SAT_FLOW / (1 + this.SIDE_RATIO)) / this.SAT_FLOW, ys = ym * this.SIDE_RATIO;
    const Y = Math.min(ym + ys, 0.92);
    return { cycle: (1.5 * this.LOST + 5) / Math.max(1 - Y, 0.08), share: ym / (ym + ys) };
  },
  // 一档的成绩：几个种子汇总，主路、支路、总平均（秒/辆）与最大排队
  one(x, pol, split) {
    const sp = pol === 1 ? Math.round(split * 100) / 100 : 0;
    const key = [Math.round(x * 100), pol, sp].join("|");
    this._c = this._c || new Map();
    if (this._c.has(key)) return this._c.get(key);
    const w = this.webster(x), rm = x * this.SAT_FLOW / (1 + this.SIDE_RATIO), rs = rm * this.SIDE_RATIO;
    const share = pol === 1 ? (sp > 0 ? sp : w.share) : 0.5;
    let d0 = 0, d1 = 0, s0 = 0, s1 = 0, m0 = 0, m1 = 0;
    for (let sd = 0; sd < this.SEEDS; sd++) {
      const o = this.sim(rm, rs, pol, w.cycle, share, sd);
      d0 += o.d0; d1 += o.d1; s0 += o.s0; s1 += o.s1; m0 = Math.max(m0, o.m0); m1 = Math.max(m1, o.m1);
    }
    const out = { x, pol, split: share, main: d0 / Math.max(s0, 1), side: d1 / Math.max(s1, 1),
                  all: (d0 + d1) / Math.max(s0 + s1, 1), qm: m0, qs: m1 };
    out.worst = Math.max(out.main, out.side);
    this._c.set(key, out);
    return out;
  },
  cur(api) {
    return { x: Math.round(api.p.sat * 100) / 100, pol: Math.round(api.p.ctl), split: Math.round(api.p.split * 100) / 100 };
  },
  satCurve(pol, split) { return this.SAT_GRID.map((x) => this.one(x, pol, split)); },
  splitCurve(x) { return this.SPLIT_GRID.map((sp) => this.one(x, 1, sp)); },
  pct(a, b) { return ((a / b - 1) * 100).toFixed(0) + "%"; },

  reset(api, s) { },
  update(dt, api, s) { api.stop(); },

  readouts(api, s) {
    const q = this.cur(api);
    if (api.scene === "ctrl") {
      const r = this.one(q.x, q.pol, 0);
      const all3 = [1, 2, 3].map((p) => this.one(q.x, p, 0));
      let bt = all3[0], bw = all3[0];
      for (const o of all3) { if (o.all < bt.all) bt = o; if (o.worst < bw.worst) bw = o; }
      if (Math.abs(q.x - 0.72) < 0.025 && q.pol === 1) api.done("fixed");
      if (Math.abs(q.x - 0.72) < 0.025 && q.pol === 2) api.done("act");
      if (Math.abs(q.x - 0.72) < 0.025 && q.pol === 3) api.done("adapt");
      const nm = (o) => api.T(this.NAMES[o.pol][0], this.NAMES[o.pol][1]);
      return [[["当前方案", "controller"], api.T(this.NAMES[q.pol][0], this.NAMES[q.pol][1])],
              [["主路平均延误（秒/辆）", "main-road delay (s/veh)"], r.main.toFixed(1)],
              [["支路平均延误（秒/辆）", "side-road delay (s/veh)"], r.side.toFixed(1)],
              [["总平均延误（秒/辆）", "overall mean delay (s/veh)"], r.all.toFixed(1)],
              [["支路延误 ÷ 总平均", "side delay / overall mean"], (r.side / r.all).toFixed(2) + api.T(" 倍", "x")],
              [["最差那一组的延误", "worst group's delay"], Math.max(r.main, r.side).toFixed(1) + api.T(r.main >= r.side ? "（主路）" : "（支路）", r.main >= r.side ? " (main)" : " (side)")],
              [["最大排队（主 / 支，辆）", "max queue (main / side, veh)"], r.qm.toFixed(0) + " / " + r.qs.toFixed(0)],
              [["三种里总平均最低的", "lowest overall mean of the three"], nm(bt)],
              [["三种里最差一组最低的", "lowest worst-group delay of the three"], nm(bw)]];
    }
    const base = this.one(q.x, 1, this.webster(q.x).share), r = this.one(q.x, 1, q.split);
    if (Math.abs(q.x - 0.72) < 0.025 && Math.abs(q.split - 0.77) < 0.015) api.done("base");
    if (Math.abs(q.x - 0.72) < 0.025 && q.split >= 0.88) api.done("bias");
    if (q.x >= 1.05 && Math.abs(q.split - 0.80) < 0.025) api.done("hide");
    return [[["主路绿信比", "main-road green split"], q.split.toFixed(2) + api.T("（按流量比为 ", " (flow ratio is ") + this.webster(q.x).share.toFixed(2) + api.T("）", ")")],
            [["主路延误（秒/辆）", "main-road delay (s/veh)"], r.main.toFixed(1) + "　" + this.pct(r.main, base.main)],
            [["支路延误（秒/辆）", "side-road delay (s/veh)"], r.side.toFixed(1) + "　" + this.pct(r.side, base.side)],
            [["总平均延误（秒/辆）", "overall mean delay (s/veh)"], r.all.toFixed(1) + "　" + this.pct(r.all, base.all)],
            [["支路延误 ÷ 总平均", "side delay / overall mean"], (r.side / r.all).toFixed(2) + api.T(" 倍", "x")],
            [["最大排队（主 / 支，辆）", "max queue (main / side, veh)"], r.qm.toFixed(0) + " / " + r.qs.toFixed(0)],
            [["支路涨的与主路降的", "side rise vs main fall"],
             api.T(r.side / base.side - 1 > 1 - r.main / base.main ? "支路涨得更多" : "主路降得更多",
                   r.side / base.side - 1 > 1 - r.main / base.main ? "the side road rises by more" : "the main road falls by more")]];
  },

  draw(api, s) {
    const { w, h } = api, q = this.cur(api);
    const LG = (d) => Math.log10(1 + d) / 3;               // 对数条高：1000 秒/辆封顶为 1
    const bx = 60, by = 52, bh = 118;
    const cols = [api.css("--blue"), api.css("--green"), api.css("--amber")];
    const clusters = api.scene === "ctrl"
      ? [1, 2, 3].map((p) => [api.T(this.NAMES[p][0], this.NAMES[p][1]), this.one(q.x, p, 0), p === q.pol])
      : [[api.T("按流量比", "flow ratio"), this.one(q.x, 1, this.webster(q.x).share), false],
         [api.T("当前绿信比 " + q.split.toFixed(2), "current split " + q.split.toFixed(2)), this.one(q.x, 1, q.split), true]];
    api.label(api.T("三个数（柱高按对数，1000 秒/辆封顶；左蓝＝主路、中绿＝支路、右黄＝总平均）",
                    "three numbers (log bar height, capped at 1000 s/veh; blue main, green side, amber overall)"), bx, by - 14, api.css("--ink"), 13);
    const cw = Math.min(150, (w - 2 * bx) / clusters.length - 20), bw = (cw - 12) / 3;
    clusters.forEach((c, ci) => {
      const x0 = bx + ci * (cw + 24);
      const vals = [c[1].main, c[1].side, c[1].all];
      if (c[2]) api.rect(x0 - 5, by - 2, cw + 10, bh + 36, "transparent", api.css("--muted"));
      vals.forEach((v, i) => {
        const hh = Math.max(2, LG(v) * bh > bh ? bh : LG(v) * bh);
        api.rect(x0 + i * (bw + 6), by + bh - hh, bw, hh, cols[i], api.css("--line"));
        api.label(v.toFixed(v < 100 ? 1 : 0), x0 + i * (bw + 6) - 2, by + bh - hh - 5, api.css("--ink"), 11);
      });
      api.label(c[0], x0, by + bh + 16, api.css("--muted"), 12);
    });
    // 下图：整条曲线
    const top = by + bh + 58, gh = Math.max(120, h - top - 44);
    if (api.scene === "ctrl") {
      const rows = this.satCurve(q.pol, 0);
      const g = api.graph({ x: 58, y: top, w: w - 108, h: gh, xmin: 0.40, xmax: 1.12, ymin: 0, ymax: 3.1,
                            xlabel: api.T("饱和度 x", "saturation x"),
                            ylabel: api.T("lg（1＋延误）　蓝：主路　绿：支路　黄虚：总平均", "lg(1 + delay): blue main, green side, amber dashed overall") }).axes();
      g.pts(rows.map((o) => [o.x, Math.log10(1 + o.main)]), api.css("--blue"), 2.6);
      g.dots(rows.map((o) => [o.x, Math.log10(1 + o.main)]), api.css("--blue"), 3);
      g.pts(rows.map((o) => [o.x, Math.log10(1 + o.side)]), api.css("--green"), 2.6);
      g.dots(rows.map((o) => [o.x, Math.log10(1 + o.side)]), api.css("--green"), 3);
      g.pts(rows.map((o) => [o.x, Math.log10(1 + o.all)]), api.css("--amber"), 2.2, [5, 4]);
      g.vline(q.x, api.css("--muted"));
      g.vline(1.0, api.css("--line"));
      g.text(api.T("当前方案：" + this.NAMES[q.pol][0] + "　右侧竖线：x = 1，过饱和，数只比高低", "controller: " + this.NAMES[q.pol][1] + "; right-hand line x = 1, oversaturated: numbers only rank"),
             0.41, 2.95, api.css("--ink"), 13);
    } else {
      const rows = this.splitCurve(q.x);
      const g = api.graph({ x: 58, y: top, w: w - 108, h: gh, xmin: 0.48, xmax: 0.97, ymin: 0, ymax: 3.1,
                            xlabel: api.T("主路绿信比", "main-road green split"),
                            ylabel: api.T("lg（1＋延误）　蓝：主路　绿：支路　黄虚：总平均", "lg(1 + delay): blue main, green side, amber dashed overall") }).axes();
      g.pts(rows.map((o) => [o.split, Math.log10(1 + o.main)]), api.css("--blue"), 2.6);
      g.dots(rows.map((o) => [o.split, Math.log10(1 + o.main)]), api.css("--blue"), 3);
      g.pts(rows.map((o) => [o.split, Math.log10(1 + o.side)]), api.css("--green"), 2.6);
      g.dots(rows.map((o) => [o.split, Math.log10(1 + o.side)]), api.css("--green"), 3);
      g.pts(rows.map((o) => [o.split, Math.log10(1 + o.all)]), api.css("--amber"), 2.2, [5, 4]);
      g.vline(q.split, api.css("--muted"));
      g.vline(this.webster(q.x).share, api.css("--line"));
      g.text(api.T("灰线：当前绿信比　浅线：按流量比分配（0.77）。往右拖，蓝降、绿涨，黄几乎不动",
                   "grey line: current split; pale line: flow-ratio split (0.77). Dragging right: blue falls, green rises, amber barely moves"),
             0.49, 2.95, api.css("--ink"), 13);
    }
  },
});
