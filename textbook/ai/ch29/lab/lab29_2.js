// 实验 29.2 “连对 N 题”与“后验 ≥ 阈值”：掌握判据的两类误判（配 29.2 节）。
//   guess / slip / learn ：这个知识点的蒙对率、失手率、做一题学会的概率（学生按这三个数做题）。
//   nrun                 ：判据一，连对 N 题就算会了。
//   thr                  ：判据二，贝叶斯后验概率 ≥ thr 就算会了（用的是这个知识点的真参数）。
// 与 code/ex29_2.py 同一套口径：一上来就会的比例 0.20；每人做 20 题（一个知识点）；
// 假掌握 = 判了会、当时其实不会（上帝视角）；假未掌握 = 做完整段都没判会、而最后一题时他其实早会了。
// 学生数 6000（算例是 2000 × 八个知识点合并），用同一批随机数在各档之间比，曲线才不抖。
// 全部是合成数据与显式假设：会了不会忘、同一个知识点难度一样，真实学生都不是这样。
// 随机数用 mulberry32（第 198 轮定）。
WQ.lab({
  title: ["实验 29.2 “连对 N 题”到底判错了多少",
          "Lab 29.2 How often is “N correct in a row” wrong?"],
  goal: ["先在第一个场景把 N 从 1 拖到 6：**假掌握率**（判了会、其实不会）一路往下掉，**假未掌握率**（早就会了却没判会）一路往上涨，两条线在 N=3 与 4 之间交叉——没有哪个 N 让两类错误同时小。然后把蒙对率拖高（判断题、选择题），同一个 N=3，假掌握率翻了好几倍：**同一条规矩在不同知识点上根本不是一回事**。再把失手率拖高，看另一头：要求越高，会了的人越冤。最后切到第二个场景，换成“后验概率 ≥ 阈值”的判据：它能按知识点的参数自动调，但在假掌握与假未掌握的取舍上，与连对 N 题几乎在同一条曲线上——换判据不是换来免费的午餐。做完要能回答：判据的阈值该由什么决定（提示：不在数据里，在两类错误各值多少钱）。",
         "In the first scene drag N from 1 to 6: false mastery (judged mastered, was not) falls and false non-mastery (was mastered, never judged) rises, crossing between N = 3 and 4, so no N makes both small. Then raise the guess rate, as in true/false or multiple-choice items: at the same N = 3 false mastery multiplies, because the same rule is a different statement on a different skill. Raise the slip rate to see the other side: the stricter the rule, the more wrongly it holds back students who know the material. Finally switch to the posterior-threshold rule: it adapts to each skill's parameters, but on the trade between the two errors it sits almost on the same curve as N in a row. You should be able to say what fixes the threshold: not the data, but what each kind of error costs."],
  scenes: [
    { id: "run", name: ["连对 N 题", "N correct in a row"],
      problem: { title: ["问题：连对 N 题就算会了，N 取几才对", "Problem: which N makes “N correct in a row” right?"],
                 text: ["最常见的掌握判据是“连对 N 题”。N 越大越稳妥——这是直觉。这个场景用上帝视角量它：**假掌握率**是判了会而其实不会的比例，**假未掌握率**是做完整段仍没判会而其实早会了的比例。把 N 从 1 拖到 6，两条线怎么走？再换蒙对率、失手率，看同一个 N 在不同知识点上判错多少。",
                        "The most common mastery rule is N correct in a row, and the intuition is that a larger N is safer. This scene measures it from the God's-eye view: false mastery is the share judged mastered who were not; false non-mastery is the share never judged mastered who in fact were. Drag N from 1 to 6 and watch both lines, then change the guess and slip rates to see the same N on other skills."] } },
    { id: "post", name: ["后验 ≥ 阈值", "posterior ≥ threshold"],
      problem: { title: ["问题：换成“后验概率 ≥ 阈值”，是不是就不用再选 N 了",
                         "Problem: with a posterior threshold, is the choice gone?"],
                 text: ["智能辅导系统常用另一种判据：每答一题更新“他已经会了”的概率，超过阈值（常用 0.95）就判会。它用了这个知识点的蒙对率与失手率，所以蒙对率高的知识点会自动要得更多。把阈值拖到 0.95，与同一个 N 比：用的题数、假掌握率、假未掌握率各是多少？阈值与 N 一样，也是在两类错误之间选一个点。",
                        "Tutoring systems often use another rule: update the probability of mastery after each item and declare mastery above a threshold, commonly 0.95. It uses the skill's guess and slip rates, so a high-guess skill automatically asks for more. Set the threshold to 0.95 and compare it with N in a row: items used, false mastery and false non-mastery. The threshold, like N, just picks a point on the trade between the two errors."] } },
  ],
  params: [
    { id: "guess", name: ["蒙对率（不会时蒙对的概率）", "guess rate"], min: 0.05, max: 0.50, step: 0.01, value: 0.22, digits: 2 },
    { id: "slip", name: ["失手率（会了却做错的概率）", "slip rate"], min: 0.0, max: 0.30, step: 0.01, value: 0.08, digits: 2 },
    { id: "learn", name: ["做一题学会的概率", "learning rate per item"], min: 0.02, max: 0.30, step: 0.01, value: 0.12, digits: 2 },
    { id: "nrun", name: ["连对几题算会了（N）", "correct in a row (N)"], min: 1, max: 6, step: 1, value: 3, digits: 0 },
    { id: "thr", name: ["后验概率阈值", "posterior threshold"], min: 0.5, max: 0.99, step: 0.01, value: 0.95, digits: 2 },
  ],
  legend: [{ color: "var(--red)", name: ["假掌握率（判了会，其实不会）", "false mastery"] },
           { color: "var(--blue)", name: ["假未掌握率（早会了，没判会）", "false non-mastery"] },
           { color: "var(--green)", name: ["一直做对时的后验概率", "posterior when every answer is right"] },
           { color: "var(--amber)", name: ["错一题（第 3 题）时的后验概率 / 阈值", "posterior with one miss at item 3 / threshold"] },
           { color: "var(--muted)", name: ["当前的 N", "the current N"] }],
  tasks: [
    { id: "base", text: ["第一个场景，N 拖到 1，其余用默认值（蒙对率 0.22、失手率 0.08）：假掌握率是多少？“做对一题就算会了”会放过多少人？",
                         "In the first scene set N to 1 and keep the defaults (guess 0.22, slip 0.08): what is the false-mastery rate? How many students does “one correct answer” wave through?"],
      demo: { scene: "run", set: { guess: 0.22, slip: 0.08, learn: 0.12, nrun: 1, thr: 0.95 }, press: [] } },
    { id: "n3", text: ["把 N 依次拖到 3、4、5、6，每一档记下两类错误：假掌握率降到 5% 以内要 N 取几？到那时假未掌握率涨到多少？",
                       "Step N through 3, 4, 5 and 6 and record both errors: what N brings false mastery under 5%, and what has false non-mastery reached by then?"],
      demo: { scene: "run", set: { guess: 0.22, slip: 0.08, learn: 0.12, nrun: 4, thr: 0.95 }, press: [] } },
    { id: "guess", text: ["N 留在 3，把蒙对率拖到 0.33（判断题）：假掌握率是蒙对率 0.15（读图题）时的几倍？同一条规矩，换一个知识点，意思变了多少？",
                         "Leave N at 3 and raise the guess rate to 0.33, a true/false item: how many times the false-mastery rate at guess 0.15 is it? How much did the same rule change meaning?"],
      demo: { scene: "run", set: { guess: 0.33, slip: 0.08, learn: 0.12, nrun: 3, thr: 0.95 }, press: [] } },
    { id: "slip", text: ["把失手率拖到 0.25、N 拖到 5：假未掌握率是多少？会了的学生里，有多少被这条规矩一直留下刷题？",
                         "Set the slip rate to 0.25 and N to 5: what is false non-mastery? How many students who know the skill are kept doing practice?"],
      demo: { scene: "run", set: { guess: 0.22, slip: 0.25, learn: 0.12, nrun: 5, thr: 0.95 }, press: [] } },
    { id: "post", need: ["thr"], text: ["切到第二个场景，阈值拖到 0.95（其余默认、N = 3）：后验判据平均用几题、假掌握率与假未掌握率各是多少？和连对 3 题比，三个数差多少？",
                         "Switch scenes and set the threshold to 0.95, rest default and N = 3: how many items does it use, and what are the two errors? Against 3 in a row, how far apart are the three numbers?"],
      demo: { scene: "post", set: { guess: 0.22, slip: 0.08, learn: 0.12, nrun: 3, thr: 0.95 }, press: [] } },
    { id: "match", text: ["第二个场景，N 留在 4，把阈值拖到 0.98：两种判据的假掌握率相近吗？这时它们用的题数与假未掌握率差多少？这说明两条规矩是同一条取舍曲线上的两点，还是一条明显优于另一条？",
                          "In the second scene keep N at 4 and set the threshold to 0.98: are the two false-mastery rates close? How far apart are items used and false non-mastery? Are these two points on one trade-off curve, or is one clearly better?"],
      demo: { scene: "post", set: { guess: 0.22, slip: 0.08, learn: 0.12, nrun: 4, thr: 0.98 }, press: [] } },
  ],
  think: ["你们课里一个知识点只有三五道题可做。这时“连对 N 题”的假未掌握率里，有多少其实是“题还没做完”？把 N、题数、判定率放在一起看，你会把 N 定成几？定了之后谁来承担那个代价——被放过去的，还是被留下的？",
          "In your course a skill has only three to five items. How much of the false non-mastery of “N in a row” is just “not enough items yet”? Weigh N, item count and judged rate together: what N do you set, and who bears the cost, the students waved through or the ones held back?"],

  // ---------------- 显式假设（与 code/_ch29.py 的 BKT 生成过程相同）
  M: 6000, L: 20, INIT: 0.20, SEED: 29201,

  rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  },
  uniforms() {
    if (this._u) return this._u;
    const r = this.rng(this.SEED), n = this.M * this.L;
    const u0 = new Float64Array(this.M), u1 = new Float64Array(n), u2 = new Float64Array(n);
    for (let i = 0; i < this.M; i++) u0[i] = r();
    for (let k = 0; k < n; k++) { u1[k] = r(); u2[k] = r(); }
    this._u = { u0, u1, u2 };
    return this._u;
  },
  // 造一个班：每人每题（对错，做这一题时他真的会不会）
  cohort(g, s, l) {
    const key = [g, s, l].join("|");
    this._c = this._c || {};
    if (this._c[key]) return this._c[key];
    const { u0, u1, u2 } = this.uniforms(), M = this.M, L = this.L;
    const C = new Uint8Array(M * L), K = new Uint8Array(M * L);
    for (let i = 0; i < M; i++) {
      let st = u0[i] < this.INIT;
      for (let t = 0; t < L; t++) {
        const k = i * L + t;
        K[k] = st ? 1 : 0;
        C[k] = u1[k] < (st ? 1 - s : g) ? 1 : 0;
        if (!st && u2[k] < l) st = true;
      }
    }
    // 连对 N 题（N = 1..6）与后验阈值判据，在同一批人上量
    const res = { cohort: { C, K } };
    this._c[key] = res;
    return res;
  },
  post(pk, c, g, s, l) {
    let num, den;
    if (c) { num = pk * (1 - s); den = num + (1 - pk) * g; }
    else { num = pk * s; den = num + (1 - pk) * (1 - g); }
    const p = num / Math.max(den, 1e-12);
    return p + (1 - p) * l;
  },
  // 一条规则判的结果。rule(correctArray, offset) 返回第几题判掌握（从 1 数），没判返回 0
  judge(g, s, l, rule) {
    const { C, K } = this.cohort(g, s, l).cohort, L = this.L;
    let fm = 0, fnm = 0, nj = 0, items = 0;
    for (let i = 0; i < this.M; i++) {
      const t = rule(C, i * L);
      if (t === 0) { if (K[i * L + L - 1]) fnm++; }
      else { nj++; items += t; if (!K[i * L + t - 1]) fm++; }
    }
    return { fm: fm / Math.max(nj, 1), fnm: fnm / this.M, judged: nj / this.M, items: items / Math.max(nj, 1) };
  },
  runRule(n) {
    const L = this.L;
    return (C, o) => { let run = 0; for (let t = 0; t < L; t++) { run = C[o + t] ? run + 1 : 0; if (run >= n) return t + 1; } return 0; };
  },
  postRule(g, s, l, thr) {
    const L = this.L;
    return (C, o) => { let pk = this.INIT; for (let t = 0; t < L; t++) { pk = this.post(pk, C[o + t], g, s, l); if (pk >= thr) return t + 1; } return 0; };
  },
  cur(api) {
    return { g: +api.p.guess.toFixed(2), s: +api.p.slip.toFixed(2), l: +api.p.learn.toFixed(2),
             n: Math.round(api.p.nrun), thr: +api.p.thr.toFixed(2) };
  },
  runCurve(q) {
    const key = ["rc", q.g, q.s, q.l].join("|");
    this._k = this._k || {};
    if (!this._k[key]) { const a = []; for (let n = 1; n <= 6; n++) a.push(this.judge(q.g, q.s, q.l, this.runRule(n))); this._k[key] = a; }
    return this._k[key];
  },
  // 一条做题路径上的后验（含先验），miss = 第几题（从 1 数）做错，0 = 一直做对
  trail(q, miss, len) {
    const out = [this.INIT]; let pk = this.INIT;
    for (let t = 1; t <= len; t++) { pk = this.post(pk, t === miss ? 0 : 1, q.g, q.s, q.l); out.push(pk); }
    return out;
  },

  reset(api, s) { },
  update(dt, api, s) { api.stop(); },

  readouts(api, s) {
    const q = this.cur(api), curve = this.runCurve(q), r = curve[q.n - 1];
    const sc = api.scene;
    if (sc === "run") {
      if (q.n === 1 && Math.abs(q.g - 0.22) < 0.015 && Math.abs(q.s - 0.08) < 0.015) api.done("base");
      if (q.n >= 4 && Math.abs(q.g - 0.22) < 0.015 && Math.abs(q.s - 0.08) < 0.015) api.done("n3");
      if (q.n === 3 && q.g >= 0.32) api.done("guess");
      if (q.n >= 5 && q.s >= 0.24) api.done("slip");
      const floor = Math.pow(q.g, q.n);
      return [[["连对几题（N）", "N in a row"], String(q.n)],
              [["假掌握率", "false mastery"], (r.fm * 100).toFixed(1) + "%"],
              [["假未掌握率", "false non-mastery"], (r.fnm * 100).toFixed(1) + "%"],
              [["判定率（最终被判会的学生）", "judged-mastered share"], (r.judged * 100).toFixed(1) + "%"],
              [["被判会的人平均用几题", "mean items to judgement"], r.items.toFixed(1)],
              [["解析下界 g^N（完全不会的人蒙对 N 题）", "analytic floor g^N"], (floor * 100).toFixed(2) + "%"],
              [["假掌握率是下界的几倍", "false mastery ÷ floor"], r.fm > 0 ? (r.fm / floor).toFixed(1) : "—"],
              [["此刻哪类错误更大", "which error is larger"],
               api.T(r.fm > r.fnm ? "假掌握更大（放过的多）" : "假未掌握更大（留下的多）",
                     r.fm > r.fnm ? "false mastery (too many waved through)" : "false non-mastery (too many held back)")]];
    }
    const pr = this.judge(q.g, q.s, q.l, this.postRule(q.g, q.s, q.l, q.thr));
    if (Math.abs(q.thr - 0.95) < 0.015 && q.n === 3 && Math.abs(q.g - 0.22) < 0.015) api.done("post");
    if (q.n === 4 && q.thr >= 0.97 && Math.abs(q.g - 0.22) < 0.015 && Math.abs(q.s - 0.08) < 0.015) api.done("match");
    const d = (a, b, f) => (a - b >= 0 ? "+" : "") + f(a - b);
    return [[["后验阈值", "posterior threshold"], q.thr.toFixed(2)],
            [["后验判据：假掌握率", "posterior rule: false mastery"], (pr.fm * 100).toFixed(1) + "%"],
            [["后验判据：假未掌握率", "posterior rule: false non-mastery"], (pr.fnm * 100).toFixed(1) + "%"],
            [["后验判据：平均用几题", "posterior rule: mean items"], pr.items.toFixed(1)],
            [["连对 N 题（N = " + q.n + "）：假掌握率", "N in a row: false mastery"], (r.fm * 100).toFixed(1) + "%"],
            [["连对 N 题：假未掌握率", "N in a row: false non-mastery"], (r.fnm * 100).toFixed(1) + "%"],
            [["连对 N 题：平均用几题", "N in a row: mean items"], r.items.toFixed(1)],
            [["后验 − 连对（假掌握 / 假未掌握 / 题数）", "posterior minus run (FM / FNM / items)"],
             d(pr.fm * 100, r.fm * 100, (x) => x.toFixed(1)) + "% / " + d(pr.fnm * 100, r.fnm * 100, (x) => x.toFixed(1)) + "% / " + d(pr.items, r.items, (x) => x.toFixed(1))]];
  },

  draw(api, s) {
    const { w, h } = api, q = this.cur(api), curve = this.runCurve(q), sc = api.scene;
    const top = 30, gh = Math.max(110, Math.floor((h - 120) * 0.45));
    // ---------- 上图：后验概率随做对题数怎么抬
    const LEN = 12;
    const g1 = api.graph({ x: 58, y: top, w: w - 108, h: gh, xmin: 0, xmax: LEN, ymin: 0, ymax: 1.05,
                           xlabel: api.T("做了几题", "items answered"),
                           ylabel: api.T("他已经会了的概率", "P(already mastered)") }).axes();
    const a = this.trail(q, 0, LEN), b = this.trail(q, 3, LEN);
    g1.pts(a.map((v, i) => [i, v]), api.css("--green"), 2.6);
    g1.dots(a.map((v, i) => [i, v]), api.css("--green"), 3);
    g1.pts(b.map((v, i) => [i, v]), api.css("--amber"), 2.2, [5, 4]);
    if (sc === "run") {
      g1.vline(q.n, api.css("--muted"));
      g1.text(api.T(`连对 ${q.n} 题时的后验 ${a[q.n].toFixed(2)}`, `posterior after ${q.n} correct: ${a[q.n].toFixed(2)}`), Math.min(q.n + 0.2, LEN - 5), Math.min(a[q.n] - 0.1, 0.9), api.css("--ink"), 12);
    } else {
      g1.hline(q.thr, api.css("--amber"));
      let tt = -1;
      for (let i = 1; i < a.length; i++) if (a[i] >= q.thr) { tt = i; break; }
      g1.text(api.T(tt > 0 ? `一直做对时，第 ${tt} 题过线` : `做 ${LEN} 题仍没过线`, tt > 0 ? `all-correct crosses at item ${tt}` : `not reached in ${LEN} items`),
              0.3, Math.min(q.thr + 0.05, 1.0), api.css("--ink"), 12);
    }
    // ---------- 下图：两类误判随 N 怎么走
    const by = top + gh + 48, bh = Math.max(110, h - by - 40);
    const ymax = Math.max(0.3, Math.min(1.0, curve[0].fm * 1.08));
    const g2 = api.graph({ x: 58, y: by, w: w - 108, h: bh, xmin: 0.5, xmax: 6.5, ymin: 0, ymax,
                           xlabel: api.T("连对几题算会了（N）", "N in a row"),
                           ylabel: api.T("误判率", "error rate") }).axes();
    g2.pts(curve.map((r, i) => [i + 1, r.fm]), api.css("--red"), 2.6);
    g2.dots(curve.map((r, i) => [i + 1, r.fm]), api.css("--red"), 3);
    g2.pts(curve.map((r, i) => [i + 1, r.fnm]), api.css("--blue"), 2.6);
    g2.dots(curve.map((r, i) => [i + 1, r.fnm]), api.css("--blue"), 3);
    g2.vline(q.n, api.css("--muted"));
    if (sc === "post") {
      const pr = this.judge(q.g, q.s, q.l, this.postRule(q.g, q.s, q.l, q.thr));
      g2.hline(Math.min(pr.fm, ymax), api.css("--red"));
      g2.hline(pr.fnm, api.css("--blue"));
      g2.text(api.T("虚线：后验判据的两类误判", "dashed: the posterior rule's two errors"), 3.2, ymax * 0.93, api.css("--ink"), 12);
    }
  },
});
