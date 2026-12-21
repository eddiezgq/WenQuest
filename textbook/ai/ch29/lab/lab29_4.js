// 实验 29.4 挂科预警：阈值、辅导预算与谁被白打扰（配 29.4 节）。
//   thr      ：风险分过了这条线才算“被预警”。
//   budget   ：辅导员每周联系得过来几个学生（每届 2500 人里取分最高的那几个）。
//   week     ：用前几周的平时成绩与作业提交做预警（越早越想帮，也越不准）。
//   noise_b  ：乙组平时成绩的观测噪声（甲组固定 0.45；算例里乙组是 0.95）。
// 与 code/ex29_4.py 同一套口径：一届学生的真实挂科只由能力与投入决定、**与分组无关**；
// 乙组只是成绩测得更糊（噪声大）；风险分是手写逻辑回归，用一届（3000 人）训、另三届（各 2500 人）测，
// 训练那一届的乙组噪声固定为 0.95，拖 noise_b 只改测试届——就像“拿上一届训、预警这一届”。
// 全部是合成数据与显式假设；这里没有“干预”，查全率只说明找到了谁，不说明救下了谁。
// 随机数用 mulberry32（第 198 轮定）。
WQ.lab({
  title: ["实验 29.4 预警的预算与谁被白打扰", "Lab 29.4 Warning budgets, and who gets needlessly bothered"],
  goal: ["先在第一个场景里拖预算：预算只有几十人时，查全率几乎贴着“预算 ÷ 挂科总人数”那条上限走——**漏掉的大头是预算不够，不是模型不准**；换更好的模型救不回来，只能加人。再拖阈值：把阈值抬高到被预警的人比预算还少，预算就用不满，精确率上去、查全率掉下来；把阈值放低，预算反正是用满的，阈值就不再起作用。然后切到第二个场景：真实挂科率两组一样，只是乙组的成绩测得更糊。早预警（第 1—2 周）时乙组被白打扰的比例明显高于甲组；晚预警差别就缩小；把乙组噪声拖回与甲组一样（0.45），乙 ÷ 甲回到 1 上下、两组的区间重叠；拖大，差别更大。做完要能回答：一个“对总体准确率没影响”的噪声差别，怎样变成了某一组被系统性地多打扰；以及只看总体指标为什么看不出来。",
         "In the first scene drag the budget: with a budget of a few dozen the recall hugs the ceiling of budget over number who fail, so most of what is missed is the budget, not the model; a better model cannot fix that, only more people can. Then drag the threshold: raise it until fewer students are flagged than the budget allows and the budget is no longer filled, so precision rises and recall falls; lower it and the budget is full anyway, so the threshold stops mattering. In the second scene the true failure rate is the same in both groups and only group B's grades are measured more noisily. With early warnings (week 1 or 2) group B is needlessly bothered noticeably more than group A; late warnings shrink the gap; set group B's noise back to group A's and the ratio returns to about 1 with overlapping intervals; raise it and the gap grows. You should be able to say how a noise difference that leaves overall accuracy untouched becomes a group being systematically bothered more, and why overall metrics never show it."],
  scenes: [
    { id: "budget", name: ["预算与阈值", "budget and threshold"],
      problem: { title: ["问题：辅导员只联系得过来这么多人，换更好的模型有用吗", "Problem: the adviser can only reach so many students; does a better model help?"],
                 text: ["一届 2500 个学生，期末约三成挂科。辅导员每周只联系得过来 budget 个人，系统给每个学生一个风险分，**只联系分最高的那几个**（并且得过 thr 这条线）。拖预算看查全率怎么走，对照灰线（预算 ÷ 挂科总人数，再封顶 100%）；再拖阈值，看被预警的人数、精确率、白打扰人数怎么变。",
                        "A cohort of 2500 students, about three in ten fail. The adviser can contact only budget students a week; the system gives each student a risk score and contacts only the highest-scoring ones that also clear thr. Drag the budget and read the recall against the grey ceiling (budget over number who fail, capped at 100%), then drag the threshold and watch how many are flagged, the precision and the number needlessly bothered."] } },
    { id: "group", name: ["两组学生", "two groups"],
      problem: { title: ["问题：真实挂科率一样，为什么乙组被白打扰得更多", "Problem: same true failure rate, so why is group B bothered more?"],
                 text: ["两组学生的真实挂科率没有差别——挂科只由能力与投入决定。差别只有一条：乙组的平时成绩**测得更糊**（噪声 noise_b，甲组固定 0.45）。噪声大，成绩分得开，极端高分的更多，进最高风险段的也更多。这个场景只报**误扰率**：没挂科、却被联系了的学生占没挂科学生的比例，分别看两组。先看第 2 周，再看第 8 周，再拖噪声。",
                        "True failure rates are the same in both groups, since failing depends only on ability and effort. The one difference: group B's grades are measured more noisily (noise_b; group A is fixed at 0.45). More noise spreads the grades, so more students land in the highest-risk band. This scene reports only the false-alarm rate: the share of students who would not fail but were contacted, per group. Look at week 2, then week 8, then drag the noise."] } },
  ],
  params: [
    { id: "thr", name: ["预警阈值（风险分过线才算被预警）", "warning threshold"], min: 0.2, max: 0.9, step: 0.01, value: 0.40, digits: 2 },
    { id: "budget", name: ["每周联系得过来几个学生（每届 2500 人）", "students the adviser can reach (per 2500)"], min: 20, max: 800, step: 10, value: 250, digits: 0 },
    { id: "week", name: ["第几周预警", "warning at week"], min: 1, max: 8, step: 1, value: 8, digits: 0 },
    { id: "noise_b", name: ["乙组成绩的观测噪声（甲组 0.45）", "group B grade noise (A = 0.45)"], min: 0.45, max: 1.6, step: 0.05, value: 0.95, digits: 2 },
  ],
  legend: [{ color: "var(--blue)", name: ["查全率 / 甲组", "recall / group A"] },
           { color: "var(--green)", name: ["精确率", "precision"] },
           { color: "var(--amber)", name: ["乙组", "group B"] },
           { color: "var(--muted)", name: ["预算 ÷ 挂科总人数（上限）/ 当前位置", "budget ceiling / where you are"] },
           { color: "var(--red)", name: ["白打扰人数", "needlessly contacted"] }],
  tasks: [
    { id: "base", text: ["第一个场景，阈值 0.40、预算 250、第 8 周：记下查全率、精确率、白打扰人数，以及“预算 ÷ 挂科总人数”的上限。模型离上限还差多少？",
                         "In the first scene set threshold 0.40, budget 250, week 8: record recall, precision, needless contacts and the budget ceiling. How far is the model from the ceiling?"],
      demo: { scene: "budget", set: { thr: 0.40, budget: 250, week: 8, noise_b: 0.95 }, press: [] } },
    { id: "small", text: ["把预算拖到 60：查全率是多少？预算上限是多少？漏掉的人里，多少个点是预算不够、多少个点是模型不准？这时候换更好的模型能救回来吗？",
                          "Drag the budget to 60: what are the recall and the ceiling? Of the students missed, how many points come from the budget and how many from the model? Could a better model recover them?"],
      demo: { scene: "budget", set: { thr: 0.40, budget: 60, week: 8, noise_b: 0.95 }, press: [] } },
    { id: "high", text: ["预算回到 250，阈值拖到 0.70：被预警的人数还够不够预算？精确率、查全率各怎么变？联系到的人数是多少？",
                         "Back to a budget of 250, raise the threshold to 0.70: do enough students clear the line to fill the budget? How do precision and recall move, and how many are contacted?"],
      demo: { scene: "budget", set: { thr: 0.70, budget: 250, week: 8, noise_b: 0.95 }, press: [] } },
    { id: "low", text: ["阈值拖到 0.20：和阈值 0.40 比，查全率、白打扰人数变了吗？为什么？（想想预算是不是早就用满了。）",
                        "Lower the threshold to 0.20: do recall and needless contacts differ from threshold 0.40? Why? (Was the budget already full?)"],
      demo: { scene: "budget", set: { thr: 0.20, budget: 250, week: 8, noise_b: 0.95 }, press: [] } },
    { id: "early", text: ["切到第二个场景，噪声 0.95、预算 250、阈值 0.40，预警时点拖到第 2 周：甲、乙两组的误扰率各是多少？乙 ÷ 甲是多少？再拖到第 8 周比一比。",
                          "Switch scenes with noise 0.95, budget 250, threshold 0.40 and the week at 2: what are the two groups' false-alarm rates and the B over A ratio? Then drag to week 8 and compare."],
      demo: { scene: "group", set: { thr: 0.40, budget: 250, week: 2, noise_b: 0.95 }, press: [] } },
    { id: "same", text: ["第 2 周，把乙组噪声拖到 0.45（与甲组一样）：乙 ÷ 甲回到多少（应在 1 上下，两组区间重叠吗）？再拖到 1.40，比值又是多少？两组的真实挂科率全程没变。",
                        "At week 2, set group B's noise to 0.45, the same as A's: what is B over A now (about 1, and do the intervals overlap)? Then drag it to 1.40. The true failure rates never changed."],
      demo: { scene: "group", set: { thr: 0.40, budget: 250, week: 2, noise_b: 0.45 }, press: [] } },
  ],
  think: ["你们学校的预警，每周能联系多少人？挂科（或退学）的有多少？先算“预算 ÷ 需要帮助的人数”，再谈换模型。如果预警系统按两个班、两个年级、两种家庭背景分开出报表，你会先看哪一列？一个“总体准确率没变”的上线，凭什么说它对每一组都没变？",
          "How many students can your advisers reach each week, and how many need help? Compute budget over the number who need help before discussing models. If the warning system reports by two classes, two years or two family backgrounds, which column do you read first? On what grounds can a release whose overall accuracy did not change be said to leave every group unchanged?"],

  // ---------------- 显式假设（与 code/_ch29.py 的 make_cohort 相同）
  N: 2500, NT: 3, NTRAIN: 3000, P_B: 0.35, NOISE_A: 0.45, NOISE_TRAIN: 0.95,

  rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  },
  gauss(r) { return Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r()); },
  sig(z) { return 1 / (1 + Math.exp(-z)); },
  clip(x, a, b) { return x < a ? a : (x > b ? b : x); },
  // 一届学生：把所有随机数先抽好，噪声大小之后再乘上去（各档之间用同一批随机数，曲线才平滑）
  draws(seed, n) {
    const r = this.rng(seed), d = { n, grp: new Uint8Array(n), ab: new Float64Array(n), ef: new Float64Array(n),
      eps: new Float64Array(n * 8), sn: new Float64Array(n * 8), fail: new Uint8Array(n), pf: new Float64Array(n) };
    for (let i = 0; i < n; i++) {
      d.grp[i] = r() < this.P_B ? 1 : 0;
      d.ab[i] = this.gauss(r);
      d.ef[i] = this.clip(0.55 + 0.22 * this.gauss(r), 0.02, 1.0);
      for (let k = 0; k < 8; k++) { d.eps[i * 8 + k] = this.gauss(r); d.sn[i * 8 + k] = this.gauss(r); }
      const z = -1.15 - 1.05 * d.ab[i] - 1.35 * (d.ef[i] - 0.55);
      d.pf[i] = this.sig(z);
      d.fail[i] = r() < d.pf[i] ? 1 : 0;
    }
    return d;
  },
  feats(d, nb, w) {
    const X = new Float64Array(d.n * 3);
    for (let i = 0; i < d.n; i++) {
      const noise = d.grp[i] === 1 ? nb : this.NOISE_A;
      let sw = 0, ss = 0, last = 0;
      for (let k = 0; k < w; k++) {
        const wk = this.clip(0.55 + 0.18 * d.ab[i] + 0.20 * (d.ef[i] - 0.55) + d.eps[i * 8 + k] * noise * 0.18, 0, 1);
        const sb = this.clip(d.ef[i] + 0.15 * d.sn[i * 8 + k], 0, 1) > 0.35 ? 1 : 0;
        sw += wk; ss += sb; last = wk;
      }
      X[i * 3] = sw / w; X[i * 3 + 1] = ss / w; X[i * 3 + 2] = last;
    }
    return X;
  },
  // 手写逻辑回归（标准化 + 梯度下降），与 `_ch29.logistic_fit` 同一思路
  model(w) {
    this._m = this._m || {};
    if (this._m[w]) return this._m[w];
    this._tr = this._tr || this.draws(29401, this.NTRAIN);
    const d = this._tr, X = this.feats(d, this.NOISE_TRAIN, w), n = d.n;
    const mu = [0, 0, 0], sd = [0, 0, 0];
    for (let j = 0; j < 3; j++) { for (let i = 0; i < n; i++) mu[j] += X[i * 3 + j]; mu[j] /= n;
      for (let i = 0; i < n; i++) sd[j] += (X[i * 3 + j] - mu[j]) ** 2; sd[j] = Math.sqrt(sd[j] / n) || 1; }
    const wt = [0, 0, 0, 0];
    for (let it = 0; it < 300; it++) {
      const gr = [0, 0, 0, 0];
      for (let i = 0; i < n; i++) {
        let z = wt[3];
        for (let j = 0; j < 3; j++) z += wt[j] * (X[i * 3 + j] - mu[j]) / sd[j];
        const e = this.sig(z) - d.fail[i];
        for (let j = 0; j < 3; j++) gr[j] += e * (X[i * 3 + j] - mu[j]) / sd[j];
        gr[3] += e;
      }
      for (let j = 0; j < 4; j++) wt[j] -= 0.35 * gr[j] / n;
    }
    this._m[w] = { mu, sd, wt };
    return this._m[w];
  },
  // 三届测试：风险分与按分从高到低的次序
  scored(w, nb) {
    const key = [w, nb.toFixed(2)].join("|");
    this._s = this._s || {}; this._t = this._t || [];
    if (this._s[key]) return this._s[key];
    const m = this.model(w), out = [];
    for (let c = 0; c < this.NT; c++) {
      if (!this._t[c]) this._t[c] = this.draws(29410 + c, this.N);
      const d = this._t[c], X = this.feats(d, nb, w), sc = new Float64Array(d.n);
      for (let i = 0; i < d.n; i++) {
        let z = m.wt[3];
        for (let j = 0; j < 3; j++) z += m.wt[j] * (X[i * 3 + j] - m.mu[j]) / m.sd[j];
        sc[i] = this.sig(z);
      }
      const ord = Array.from({ length: d.n }, (_, i) => i).sort((a, b) => sc[b] - sc[a]);
      out.push({ d, sc, ord });
    }
    this._s[key] = out;
    return out;
  },
  // 一档设置的成绩（三届合并）
  run(thr, budget, w, nb) {
    const S = this.scored(w, nb);
    let tp = 0, fp = 0, pos = 0, flagged = 0, contacted = 0;
    const g = [{ fp: 0, neg: 0, tp: 0, n: 0, cont: 0 }, { fp: 0, neg: 0, tp: 0, n: 0, cont: 0 }];
    for (const c of S) {
      let nf = 0;
      for (let i = 0; i < c.d.n; i++) if (c.sc[i] >= thr) nf++;
      const k = Math.min(budget, nf);
      flagged += nf; contacted += k;
      const sel = new Uint8Array(c.d.n);
      for (let j = 0; j < k; j++) sel[c.ord[j]] = 1;
      for (let i = 0; i < c.d.n; i++) {
        const gi = c.d.grp[i], y = c.d.fail[i];
        pos += y; g[gi].n++;
        if (y) { if (sel[i]) { tp++; g[gi].tp++; } } else { g[gi].neg++; if (sel[i]) { fp++; g[gi].fp++; } }
        if (sel[i]) g[gi].cont++;
      }
    }
    const nt = S.length;
    return { recall: tp / Math.max(pos, 1), precision: tp / Math.max(tp + fp, 1), wasted: fp / nt, tp: tp / nt, nfail: pos / nt,
             flagged: flagged / nt, contacted: contacted / nt, ceiling: Math.min(1, budget / (pos / nt)), g };
  },
  wilson(p, n, z = 1.96) {
    if (n <= 0) return [0, 0];
    const dd = 1 + z * z / n, c = (p + z * z / (2 * n)) / dd, hh = z * Math.sqrt(Math.max(p * (1 - p) / n + z * z / (4 * n * n), 0)) / dd;
    return [Math.max(0, c - hh), Math.min(1, c + hh)];
  },
  fprs(r) {
    const a = r.g[0], b = r.g[1], fa = a.fp / Math.max(a.neg, 1), fb = b.fp / Math.max(b.neg, 1);
    return { fa, fb, ratio: fa > 0 ? fb / fa : NaN, wa: this.wilson(fa, a.neg), wb: this.wilson(fb, b.neg),
             ta: a.cont / Math.max(a.n, 1), tb: b.cont / Math.max(b.n, 1) };
  },
  cur(api) {
    return { thr: +api.p.thr.toFixed(2), budget: Math.round(api.p.budget / 10) * 10, week: Math.round(api.p.week),
             nb: +api.p.noise_b.toFixed(2) };
  },

  reset(api, s) { },
  update(dt, api, s) { api.stop(); },

  readouts(api, s) {
    const q = this.cur(api), r = this.run(q.thr, q.budget, q.week, q.nb);
    if (api.scene === "budget") {
      if (Math.abs(q.thr - 0.40) < 0.015 && q.budget >= 240 && q.budget <= 260 && q.week === 8) api.done("base");
      if (q.budget <= 60) api.done("small");
      if (q.thr >= 0.68 && q.budget >= 240) api.done("high");
      if (q.thr <= 0.21 && q.budget >= 240) api.done("low");
      const miss = 1 - r.recall;
      return [[["挂科总人数（每届平均）", "students who fail (per cohort)"], r.nfail.toFixed(0)],
              [["过了阈值的人数（被预警）", "flagged (above threshold)"], r.flagged.toFixed(0)],
              [["实际联系人数（≤ 预算）", "actually contacted (≤ budget)"], r.contacted.toFixed(0) + api.T(r.contacted < q.budget - 0.5 ? "　预算没用满" : "　预算用满", r.contacted < q.budget - 0.5 ? "  budget not filled" : "  budget full")],
              [["查全率", "recall"], (r.recall * 100).toFixed(1) + "%"],
              [["预算上限（预算 ÷ 挂科总人数）", "budget ceiling"], (r.ceiling * 100).toFixed(1) + "%"],
              [["精确率", "precision"], (r.precision * 100).toFixed(1) + "%"],
              [["白打扰人数（联系了、其实不挂科）", "needlessly contacted"], r.wasted.toFixed(0)],
              [["漏掉的里：预算不够 / 模型不准（个百分点）", "missed: budget / model (points)"],
               ((1 - r.ceiling) * 100).toFixed(0) + " / " + ((r.ceiling - r.recall) * 100).toFixed(0)]];
    }
    const f = this.fprs(r);
    if (q.week <= 2 && Math.abs(q.nb - 0.95) < 0.03) api.done("early");
    if (q.week <= 2 && (q.nb <= 0.47 || q.nb >= 1.38)) api.done("same");
    return [[["甲组误扰率", "group A false-alarm rate"], (f.fa * 100).toFixed(1) + "%　" + api.T("区间 ", "CI ") + (f.wa[0] * 100).toFixed(1) + "—" + (f.wa[1] * 100).toFixed(1) + "%"],
            [["乙组误扰率", "group B false-alarm rate"], (f.fb * 100).toFixed(1) + "%　" + api.T("区间 ", "CI ") + (f.wb[0] * 100).toFixed(1) + "—" + (f.wb[1] * 100).toFixed(1) + "%"],
            [["乙 ÷ 甲（误扰率之比）", "B over A (false alarms)"], isFinite(f.ratio) ? f.ratio.toFixed(2) : "—"],
            [["两组被联系的比例（甲 / 乙）", "share contacted (A / B)"], (f.ta * 100).toFixed(1) + "% / " + (f.tb * 100).toFixed(1) + "%"],
            [["两组真实挂科率（甲 / 乙）", "true failure rate (A / B)"], this.frate(q, 0).toFixed(1) + "% / " + this.frate(q, 1).toFixed(1) + "%"],
            [["区间两头是否分开", "do the two intervals separate?"],
             api.T(f.wa[1] < f.wb[0] ? "分开（差别不是抽样波动）" : "相接或重叠（别当真）", f.wa[1] < f.wb[0] ? "separated" : "touching or overlapping: do not over-read")],
            [["本档总体：查全率 / 精确率", "overall recall / precision"], (r.recall * 100).toFixed(1) + "% / " + (r.precision * 100).toFixed(1) + "%"]];
  },
  frate(q, gi) {
    const S = this.scored(q.week, q.nb);
    let n = 0, y = 0;
    for (const c of S) for (let i = 0; i < c.d.n; i++) if (c.d.grp[i] === gi) { n++; y += c.d.fail[i]; }
    return (y / Math.max(n, 1)) * 100;
  },

  draw(api, s) {
    const { w, h } = api, q = this.cur(api), top = 30, gh = Math.max(120, Math.floor((h - 120) * 0.5));
    if (api.scene === "budget") {
      const xs = [];
      for (let b = 20; b <= 800; b += 30) xs.push(b);
      const cur = xs.map((b) => this.run(q.thr, b, q.week, q.nb));
      const g1 = api.graph({ x: 58, y: top, w: w - 108, h: gh, xmin: 0, xmax: 820, ymin: 0, ymax: 1.05,
                             xlabel: api.T("预算：每周联系得过来几个学生（每届 2500 人）", "budget: students reachable per week (of 2500)"),
                             ylabel: api.T("查全率", "recall") }).axes();
      g1.pts(xs.map((b, i) => [b, cur[i].ceiling]), api.css("--muted"), 2, [6, 4]);
      g1.pts(xs.map((b, i) => [b, cur[i].recall]), api.css("--blue"), 2.8);
      g1.dots(xs.map((b, i) => [b, cur[i].recall]), api.css("--blue"), 2.6);
      g1.vline(q.budget, api.css("--muted"));
      g1.text(api.T("灰虚线：预算上限；蓝线：当前阈值与时点下的查全率", "grey dashed: budget ceiling; blue: recall at the current threshold and week"), 20, 1.0, api.css("--ink"), 12);
      // 下图：阈值扫描里的精确率与查全率
      const by = top + gh + 48, bh = Math.max(110, h - by - 40);
      const ts = []; for (let t = 0.2; t <= 0.9001; t += 0.05) ts.push(+t.toFixed(2));
      const rr = ts.map((t) => this.run(t, q.budget, q.week, q.nb));
      const g2 = api.graph({ x: 58, y: by, w: w - 108, h: bh, xmin: 0.18, xmax: 0.92, ymin: 0, ymax: 1.05,
                             xlabel: api.T("预警阈值", "threshold"), ylabel: api.T("当前预算下", "at this budget") }).axes();
      g2.pts(ts.map((t, i) => [t, rr[i].recall]), api.css("--blue"), 2.6);
      g2.pts(ts.map((t, i) => [t, rr[i].precision]), api.css("--green"), 2.6);
      g2.pts(ts.map((t, i) => [t, rr[i].contacted / Math.max(q.budget, 1)]), api.css("--muted"), 2, [5, 4]);
      g2.vline(q.thr, api.css("--muted"));
      g2.text(api.T("蓝：查全率　绿：精确率　灰虚线：预算用满的程度", "blue: recall; green: precision; grey dashed: how full the budget is"), 0.2, 1.0, api.css("--ink"), 12);
      return;
    }
    // ---------- 第二个场景：两组的误扰率
    const f = this.fprs(this.run(q.thr, q.budget, q.week, q.nb));
    const g1 = api.graph({ x: 58, y: top, w: Math.floor((w - 108) * 0.42), h: gh, xmin: 0.4, xmax: 2.6, ymin: 0, ymax: Math.max(0.12, f.wb[1] * 1.2, f.wa[1] * 1.2),
                           xlabel: api.T("甲组 | 乙组", "group A | group B"), ylabel: api.T("误扰率", "false-alarm rate") }).axes();
    for (const [x, v, ci, col] of [[1, f.fa, f.wa, api.css("--blue")], [2, f.fb, f.wb, api.css("--amber")]]) {
      g1.pts([[x - 0.22, v], [x + 0.22, v]], col, 5);
      g1.pts([[x, ci[0]], [x, ci[1]]], api.css("--ink"), 1.6);
      g1.pts([[x - 0.08, ci[0]], [x + 0.08, ci[0]]], api.css("--ink"), 1.6);
      g1.pts([[x - 0.08, ci[1]], [x + 0.08, ci[1]]], api.css("--ink"), 1.6);
      g1.text((v * 100).toFixed(1) + "%", x - 0.18, ci[1] + 0.006, col, 13);
    }
    const x2 = 58 + Math.floor((w - 108) * 0.46), w2 = w - 108 - Math.floor((w - 108) * 0.46) + 50;
    const ns = []; for (let t = 0.45; t <= 1.6001; t += 0.1) ns.push(+t.toFixed(2));
    const rat = ns.map((t) => this.fprs(this.run(q.thr, q.budget, q.week, t)).ratio);
    const rmax = Math.max(1.6, ...rat.filter((x) => isFinite(x)));
    const g2 = api.graph({ x: x2, y: top, w: w2 - 10, h: gh, xmin: 0.4, xmax: 1.65, ymin: 0, ymax: rmax * 1.1,
                           xlabel: api.T("乙组观测噪声", "group B noise"), ylabel: api.T("乙 ÷ 甲 误扰率", "B over A") }).axes();
    g2.pts(ns.map((t, i) => [t, rat[i]]), api.css("--amber"), 2.6);
    g2.dots(ns.map((t, i) => [t, rat[i]]), api.css("--amber"), 3);
    g2.hline(1, api.css("--muted"));
    g2.vline(q.nb, api.css("--muted"));
    // 下图：同一噪声下，预警时点从 1 到 8 周，比值怎么走
    const by = top + gh + 48, bh = Math.max(110, h - by - 40);
    const ws = [1, 2, 3, 4, 5, 6, 7, 8];
    const rw = ws.map((k) => this.fprs(this.run(q.thr, q.budget, k, q.nb)).ratio);
    const g3 = api.graph({ x: 58, y: by, w: w - 108, h: bh, xmin: 0.5, xmax: 8.5, ymin: 0, ymax: Math.max(1.6, ...rw.filter((x) => isFinite(x))) * 1.1,
                           xlabel: api.T("第几周预警", "warning at week"), ylabel: api.T("乙 ÷ 甲 误扰率", "B over A") }).axes();
    g3.pts(ws.map((k, i) => [k, rw[i]]), api.css("--amber"), 2.6);
    g3.dots(ws.map((k, i) => [k, rw[i]]), api.css("--amber"), 3);
    g3.hline(1, api.css("--muted"));
    g3.vline(q.week, api.css("--muted"));
    g3.text(api.T("1 = 两组一样；越早预警，乙组被白打扰越多（当前噪声下）", "1 = equal; the earlier the warning, the more group B is bothered (at the current noise)"), 0.7, Math.max(1.6, ...rw.filter((x) => isFinite(x))) * 1.02, api.css("--ink"), 12);
  },
});
