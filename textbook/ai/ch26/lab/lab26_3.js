// 实验 26.3 阈值与代价（配 26.2 节）。
// 两个场景：
//   cost ：固定患病率与区分度，扫漏诊与误诊的代价比——看成本最优、F1 最优、约登指数最优
//          三个阈值各自跑到哪里，以及按 F1 选阈值在成本口径下要多付多少；
//   prev ：固定代价比，扫患病率——**成本最优阈值一动不动（它只由代价比定），F1 与约登跟着患病率跑**。
// 与 code/ex26_2.py 同一套口径：同一套玩具筛查模型（健康者读数 N(0,1)、患病者 N(sep,1)，
// 模型概率 p = sigmoid(sep·x − sep²/2 + logit(患病率)) 正是这群人的真后验），
// 同样的指标定义（灵敏度、特异度、F1 = 2TP/(2TP+FP+FN)、约登 = 灵敏度+特异度−1），
// 同样的代价定义（总代价 = 漏诊数×漏诊代价 + 误诊数×误诊代价）。算例是抽样算的，这里按正态
// 分布闭式算，所以数略有出入，结论一样。代价的单位不写，本实验只用它们的比。
WQ.lab({
  title: ["实验 26.3 “最优阈值”是哪一个最优",
          "Lab 26.3 'Optimal threshold' — optimal by which ruler?"],
  goal: ["同一个模型、同一群人、同一份打分，按三把常见的尺子各挑一次“最优阈值”，挑出来的是**三个不同的数**。拖代价比，看这三个数各自往哪儿跑：成本最优阈值一路往下（漏诊越贵越宁可错叫），F1 最优与约登最优**一动不动**——它们根本不知道谁贵。再看那笔账：在 20:1 的代价口径下，按 F1 选阈值要比按成本选多付七成。第二个场景换成扫患病率：这回轮到成本最优阈值一动不动（它只由代价比定），而 F1 与约登跟着患病率跑。做完要能说清一件事：**阈值不是模型的一部分，它是一个决策**——谁来定、按什么定，必须写在验收条款里。",
         "One model, one population, one set of scores: pick the 'optimal threshold' with three common rulers and you get three different numbers. Drag the cost ratio and watch where each goes: the cost-optimal threshold falls steadily as misses get dearer, while the F1 and Youden optima do not move at all — they do not know what anything costs. Then read the bill: at 20:1, choosing the threshold by F1 costs about seventy percent more than choosing it by cost. In the second scene sweep the prevalence instead, and now it is the cost-optimal threshold that stays put, because it depends only on the cost ratio, while F1 and Youden follow the prevalence. You should end able to say that a threshold is not part of the model but a decision — and that who makes it, and on what, belongs in the acceptance terms."],
  scenes: [
    { id: "cost", name: ["扫代价比", "Sweep the cost ratio"],
      problem: { title: ["问题：漏一个和错叫一个，哪个更贵，贵多少", "Problem: a miss or a false alarm — which is dearer, and by how much?"],
                 text: ["把一个连续的打分变成“叫不叫这个人回来”，中间隔着一个阈值。阈值往下挪，漏诊少、误诊多；往上挪，反过来。于是“哪个阈值最好”这个问题，在说清**谁承担哪一种错误、两种错误各值多少**之前，根本没有答案。这个场景让你拖漏诊与误诊的代价比，把三把尺子的“最优阈值”放在一条曲线上看：只有成本那一把会跟着代价比动，另外两把纹丝不动。",
                        "Turning a continuous score into a decision to call someone back requires a threshold. Lower it and misses fall while false alarms rise; raise it and the reverse. So 'which threshold is best' has no answer until you say who bears which error and what each is worth. Drag the ratio of the cost of a miss to the cost of a false alarm and watch the three rulers' optima on one curve: only the cost ruler moves."] } },
    { id: "prev", name: ["固定代价比，扫患病率", "Fix the ratio, sweep the prevalence"],
      problem: { title: ["问题：换一群人，阈值要不要跟着改", "Problem: a different population — must the threshold change?"],
                 text: ["把代价比钉死在 20:1，改动的只有人群的患病率。这个场景会让你看到一件漂亮的事：**只要模型吐出来的“概率”真是概率，成本最优阈值就等于 误诊代价/(漏诊代价+误诊代价)，与患病率无关**——本实验里一直是 0.048。可是 F1 最优与约登最优会跟着患病率跑出很远。换句话说，按 F1 调出来的阈值，换一群人就得重调；按代价比定出来的阈值不用。前提是那个“概率”真是概率——这个前提有多容易不成立，是 26.5 节的事。",
                        "Fix the ratio at 20:1 and change only the prevalence. Something elegant appears: as long as the model's 'probability' really is a probability, the cost-optimal threshold equals the false-alarm cost over the sum of the two costs, independent of prevalence — 0.048 throughout here. The F1 and Youden optima, by contrast, travel a long way. A threshold tuned by F1 must be retuned for every new population; one set from a cost ratio need not be. All of which assumes the probability is a probability — how easily that fails is section 26.5's business."] } },
  ],
  params: [
    { id: "ratio", name: ["漏诊代价 ÷ 误诊代价", "cost of a miss ÷ cost of a false alarm"], min: 1, max: 200, step: 1, value: 20, digits: 0 },
    { id: "prev", name: ["患病率", "prevalence"], min: 0.002, max: 0.5, step: 0.001, value: 0.06, digits: 3 },
    { id: "sep", name: ["模型区分度（患病者的读数高出几个标准差）", "separation (standard deviations)"], min: 0.5, max: 3.5, step: 0.1, value: 2, digits: 1 },
  ],
  legend: [{ color: "var(--blue)", name: ["成本最优阈值", "cost-optimal threshold"] },
           { color: "var(--red)", name: ["F1 最优阈值", "F1-optimal threshold"] },
           { color: "var(--green)", name: ["约登指数最优阈值", "Youden-optimal threshold"] },
           { color: "var(--amber)", name: ["总代价随阈值的曲线", "total cost against threshold"] },
           { color: "var(--muted)", name: ["当前这一档", "where you are now"] }],
  tasks: [
    { id: "r20", text: ["代价比 20:1、患病率 0.060、区分度 2.0：三把尺子给出的阈值各是多少？按 F1 选阈值，在成本口径下要多付百分之几？按约登呢？",
                        "At 20:1, prevalence 0.060 and separation 2.0: what threshold does each of the three rulers give, and how much more does the F1 choice cost in the cost ledger? And the Youden choice?"],
      demo: { scene: "cost", set: { ratio: 20, prev: 0.06, sep: 2 }, press: [] } },
    { id: "r5", text: ["把代价比拖到 5:1（漏了还有下一次机会）：成本最优阈值移到哪里？F1 与约登那两个阈值动了吗？这一档按 F1 选要多付百分之几？",
                       "Drag the ratio to 5:1: where does the cost-optimal threshold go, do the other two move at all, and what does the F1 choice cost here?"],
      demo: { scene: "cost", set: { ratio: 5, prev: 0.06, sep: 2 }, press: [] } },
    { id: "r100", text: ["拖到 100:1（漏了基本没救）：成本最优阈值低到多少？这一档的灵敏度与特异度各是多少，付出的误诊是几倍？按 F1 选要多付百分之几？",
                         "Now 100:1: how low does the cost-optimal threshold go, what sensitivity and specificity does it buy, and how much more would the F1 choice cost?"],
      demo: { scene: "cost", set: { ratio: 100, prev: 0.06, sep: 2 }, press: [] } },
    { id: "plow", text: ["切到第二个场景（代价比固定 20:1），把患病率拖到 0.005：成本最优阈值变了吗？它和闭式解 1/(1+代价比) 差多少？F1 最优阈值跑到哪里去了？",
                         "In the second scene, with the ratio fixed at 20:1, drag the prevalence to 0.005: does the cost-optimal threshold move, how close is it to the closed form, and where has the F1 optimum gone?"],
      demo: { scene: "prev", set: { prev: 0.005, ratio: 20, sep: 2 }, press: [] } },
    { id: "phigh", text: ["把患病率拖到 0.300：F1 最优阈值与约登最优阈值各跑到哪里？成本最优阈值还是那个数吗？按 F1 选阈值在这一档要多付百分之几——比 0.005 那一档多还是少？",
                          "Now 0.300: where are the F1 and Youden optima, is the cost-optimal threshold still the same number, and does the F1 penalty grow or shrink against the 0.005 case?"],
      demo: { scene: "prev", set: { prev: 0.3, ratio: 20, sep: 2 }, press: [] } },
  ],
  think: ["把你们自己那件事的两类错误折成代价：漏一个要花多少（晚发现、追责、赔付、人受的罪），错叫一个要花多少（一次复查、一次等待、一次白跑）。写不出这两个数，就先别说“阈值调到最优”——本实验里光是代价比从 5:1 变到 100:1，最优阈值就差了十几倍。再想一层：这两类代价**落在不同的人头上**——多做一次检查的是病人，多付一笔钱的可能是别人。把它们折成一个标量这一步本身就需要讨论，不是算出来的。",
          "Price your own two errors: what a miss costs (late discovery, liability, the harm to the person) and what a false alarm costs (a repeat test, a wait, a wasted trip). Without those two numbers, 'the threshold is optimally tuned' says nothing — here the ratio moving from 5:1 to 100:1 moves the optimum more than tenfold. Then note that the two costs fall on different people: the patient takes the extra test, someone else pays the bill. Collapsing them into one scalar is a decision to be argued, not computed."],

  N: 100000,                 // 折成十万人，便于把漏诊/误诊写成人头
  NT: 1201,                  // 阈值扫描的格数
  RATIOS: [1, 2, 3, 5, 8, 12, 20, 32, 50, 80, 125, 200],
  PREVS: [0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.35, 0.5],
  phi(z) {                                   // 标准正态分布函数（Abramowitz–Stegun 7.1.26 的误差函数近似）
    const s = z < 0 ? -1 : 1, x = Math.abs(z) / Math.SQRT2;
    const t = 1 / (1 + 0.3275911 * x);
    const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t
                   + 0.254829592) * t * Math.exp(-(x * x));
    return 0.5 * (1 + s * y);
  },
  at(prev, sep, thr) {                       // 一个阈值上的四格与各项指标（闭式，不抽样）
    const b = -0.5 * (sep ** 2) + Math.log(prev / (1 - prev));
    const xt = (Math.log(thr / (1 - thr)) - b) / sep;
    const sens = 1 - this.phi(xt - sep), spec = this.phi(xt);
    const tp = this.N * prev * sens, fn = this.N * prev * (1 - sens);
    const fp = this.N * (1 - prev) * (1 - spec), tn = this.N * (1 - prev) * spec;
    return { thr, sens, spec, tp, fn, fp, tn,
             f1: 2 * tp + fp + fn > 0 ? 2 * tp / (2 * tp + fp + fn) : 0,
             youden: sens + spec - 1 };
  },
  cost(r, ratio) { return ratio * r.fn + r.fp; },
  best(prev, sep, ratio) {                   // 三把尺子各挑一次，外加按 F1/约登选时要多付多少
    const key = [prev, sep, ratio].join("|");
    this._b = this._b || new Map();
    if (this._b.has(key)) return this._b.get(key);
    let c = null, f = null, y = null;
    for (let i = 1; i < this.NT; i++) {
      const r = this.at(prev, sep, i / this.NT);
      if (!c || this.cost(r, ratio) < this.cost(c, ratio)) c = r;
      if (!f || r.f1 > f.f1) f = r;
      if (!y || r.youden > y.youden) y = r;
    }
    const cc = this.cost(c, ratio);
    const out = { c, f, y, costC: cc, costF: this.cost(f, ratio), costY: this.cost(y, ratio),
                  penF: (this.cost(f, ratio) / cc - 1) * 100,
                  penY: (this.cost(y, ratio) / cc - 1) * 100,
                  closed: 1 / (1 + ratio),
                  spread: Math.max(c.thr, f.thr, y.thr) / Math.min(c.thr, f.thr, y.thr) };
    this._b.set(key, out);
    return out;
  },

  reset(api, s) { },
  update(dt, api, s) { api.stop(); },        // 这个实验是算出来的，不用仿真

  readouts(api, s) {
    const q = api.p, ratio = Math.round(q.ratio), prev = q.prev, sep = q.sep;
    const B = this.best(prev, sep, ratio);
    if (api.scene === "cost") {
      if (ratio >= 15 && ratio <= 30) api.done("r20");
      if (ratio <= 8) api.done("r5");
      if (ratio >= 80) api.done("r100");
    } else {
      if (prev <= 0.01) api.done("plow");
      if (prev >= 0.25) api.done("phigh");
    }
    return [[["代价比（漏诊:误诊）", "cost ratio (miss : false alarm)"], ratio + " : 1"],
            [["患病率 / 区分度", "prevalence / separation"], prev.toFixed(3) + " / " + sep.toFixed(1)],
            [["成本最优阈值（闭式 1/(1+代价比)）", "cost-optimal threshold (closed form)"],
             B.c.thr.toFixed(4) + "（" + B.closed.toFixed(4) + "）"],
            [["成本口径：灵敏度 / 特异度", "cost ruler: sensitivity / specificity"],
             B.c.sens.toFixed(3) + " / " + B.c.spec.toFixed(3)],
            [["F1 最优阈值：灵敏度 / 特异度", "F1-optimal threshold: sensitivity / specificity"],
             B.f.thr.toFixed(4) + "：" + B.f.sens.toFixed(3) + " / " + B.f.spec.toFixed(3)],
            [["约登最优阈值：灵敏度 / 特异度", "Youden-optimal threshold: sensitivity / specificity"],
             B.y.thr.toFixed(4) + "：" + B.y.sens.toFixed(3) + " / " + B.y.spec.toFixed(3)],
            [["按 F1 选阈值，在成本口径下要多付", "extra cost of choosing the threshold by F1"],
             B.penF.toFixed(1) + "%"],
            [["按约登选阈值，要多付", "extra cost of choosing it by Youden"], B.penY.toFixed(1) + "%"],
            [["三个阈值，最大的是最小的几倍", "largest threshold ÷ smallest"], B.spread.toFixed(1)]];
  },

  draw(api, s) {
    const { w, h } = api, q = api.p;
    const ratio = Math.round(q.ratio), prev = q.prev, sep = q.sep;
    const B = this.best(prev, sep, ratio);
    // 上图：总代价随阈值怎么走，三把尺子的最优点标在上面
    const top = 34, gh = Math.max(110, (h - 120) * 0.5);
    const pts = [];
    let cmax = 0;
    for (let i = 1; i < 300; i++) {
      const r = this.at(prev, sep, i / 300), c = this.cost(r, ratio);
      pts.push([i / 300, c]);
      cmax = Math.max(cmax, c);
    }
    const g1 = api.graph({ x: 64, y: top, w: w - 120, h: gh, xmin: 0, xmax: 1,
                           ymin: 0, ymax: Math.min(cmax, B.costC * 8) * 1.1,
                           xlabel: api.T("阈值（概率）", "threshold (probability)"),
                           ylabel: api.T("黄：总代价（十万人） 蓝/红/绿：成本、F1、约登各自挑的阈值",
                                         "amber: total cost per 100 000; blue/red/green: the three optima") }).axes();
    g1.pts(pts, api.css("--amber"), 2.4);
    g1.vline(B.c.thr, api.css("--blue"));
    g1.vline(B.f.thr, api.css("--red"));
    g1.vline(B.y.thr, api.css("--green"));
    g1.point(B.c.thr, B.costC, api.css("--blue"), api.T("成本最优", "cost"));
    g1.point(B.f.thr, B.costF, api.css("--red"), api.T(`F1（多付 ${B.penF.toFixed(0)}%）`,
                                                       `F1 (+${B.penF.toFixed(0)}%)`));
    g1.point(B.y.thr, B.costY, api.css("--green"), api.T("约登", "Youden"));
    // 下图：扫一遍看三个阈值各自往哪儿跑
    const t2 = top + gh + 56, g2h = Math.max(110, h - t2 - 46);
    const lg = (x) => Math.log(x) / Math.LN10;
    if (api.scene === "cost") {
      const rows = this.RATIOS.map((r) => ({ r, B: this.best(prev, sep, r) }));
      const g = api.graph({ x: 64, y: t2, w: w - 120, h: g2h, xmin: 0, xmax: lg(200),
                            ymin: 0, ymax: 0.55, ticks: false,
                            xlabel: api.T("代价比（对数轴）", "cost ratio (log axis)"),
                            ylabel: api.T("蓝：成本最优阈值　红：F1 最优　绿：约登最优",
                                          "blue: cost-optimal; red: F1; green: Youden") }).axes();
      g.pts(rows.map((x) => [lg(x.r), x.B.c.thr]), api.css("--blue"), 2.6);
      g.dots(rows.map((x) => [lg(x.r), x.B.c.thr]), api.css("--blue"), 3);
      g.pts(rows.map((x) => [lg(x.r), x.B.f.thr]), api.css("--red"), 2.2, [5, 4]);
      g.pts(rows.map((x) => [lg(x.r), x.B.y.thr]), api.css("--green"), 2.2, [2, 3]);
      g.vline(lg(ratio), api.css("--muted"));
      [1, 5, 20, 100, 200].forEach((r) => g.text(r + ":1", lg(r), -0.035, api.css("--muted"), 11, "center"));
      g.text(api.T("只有成本那一把尺子跟着代价比走；F1 与约登根本不知道谁贵",
                   "only the cost ruler follows the ratio; F1 and Youden do not know what anything costs"),
             0.03, 0.52, api.css("--ink"), 13);
      return;
    }
    const rows = this.PREVS.map((p) => ({ p, B: this.best(p, sep, ratio) }));
    const g = api.graph({ x: 64, y: t2, w: w - 120, h: g2h, xmin: lg(0.002), xmax: lg(0.5),
                          ymin: 0, ymax: 0.55, ticks: false,
                          xlabel: api.T("患病率（对数轴）", "prevalence (log axis)"),
                          ylabel: api.T("蓝：成本最优阈值（一动不动）　红：F1 最优　绿：约登最优",
                                        "blue: cost-optimal (immobile); red: F1; green: Youden") }).axes();
    g.pts(rows.map((x) => [lg(x.p), x.B.c.thr]), api.css("--blue"), 2.6);
    g.dots(rows.map((x) => [lg(x.p), x.B.c.thr]), api.css("--blue"), 3);
    g.pts(rows.map((x) => [lg(x.p), x.B.f.thr]), api.css("--red"), 2.2, [5, 4]);
    g.pts(rows.map((x) => [lg(x.p), x.B.y.thr]), api.css("--green"), 2.2, [2, 3]);
    g.vline(lg(prev), api.css("--muted"));
    [0.002, 0.005, 0.02, 0.06, 0.2, 0.5].forEach((p) => g.text(
      (p * 100).toFixed(p < 0.01 ? 1 : 0) + "%", lg(p), -0.035, api.css("--muted"), 11, "center"));
    g.text(api.T(`蓝线是一条水平线：成本最优阈值 = 1/(1+代价比) = ${B.closed.toFixed(4)}，与患病率无关`,
                 `the blue line is flat: the cost optimum is 1/(1+ratio) = ${B.closed.toFixed(4)}, whatever the prevalence`),
           lg(0.0022), 0.52, api.css("--blue"), 13);
    g.text(api.T("前提是模型吐出来的“概率”真是概率——这个前提有多容易不成立，见 26.5 节",
                 "provided the model's probability really is one — section 26.5 shows how easily it is not"),
           lg(0.0022), 0.47, api.css("--ink"), 13);
  },
});
