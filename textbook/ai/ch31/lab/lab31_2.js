// 实验 31.2 三条公平判据，你只能挑一条（配 31.2 节）。
//   base_a / base_b ：两组的**基率**（真实为正的比例）。这是全实验的主轴：
//                     基率一样时三条判据可以同时满足，基率一拉开就互相打架。
//   noise_b         ：模型对乙组有多不准。用来回答“把模型修得更准能不能把三条调到一起”。
//   align           ：给乙组换一个阈值，把其中一条判据调到严丝合缝（0 = 不调）。
// 与 code/ex31_1.py 同一套口径：同一个合成数据（6000 人、分组比例 0.42、
// 分数 = σ(1.9×(2y−1)×2 + 噪声)）、同一组判据定义、甲组阈值固定。
// 全部是合成数据与显式假设，不取自任何真实系统，也不对任何人群下结论。
// 随机数用 mulberry32（第 198 轮定）。
WQ.lab({
  title: ["实验 31.2 三条公平判据，你只能挑一条",
          "Lab 31.2 Three fairness criteria — you can only have one"],
  goal: ["先把两组基率拖成一样：三条判据的差同时接近 0，看上去“公平”毫无难处。然后只动一个旋钮——把乙组的基率拖高——三条立刻一起错开。接着用 align 把其中一条调到严丝合缝：**无论调哪一条，另外两条都会张开**，而且张开多少是算得出来的。最后把 noise_b 拖大，让模型对乙组更不准：错开确实变多，但比基率造成的错开小得多。做完要能回答两件事：为什么“同一个阈值”不等于公平；以及为什么把模型修得更准，并不能把这三条判据调到一起。",
         "First drag the two base rates to be equal: all three gaps fall to near zero and fairness looks easy. Then move one knob — raise the second group's base rate — and all three open up at once. Now use align to make one criterion exact: whichever you pick, the other two open, by an amount you can read off. Finally raise noise_b so the model is worse for the second group: the gaps widen, but far less than the base-rate effect. You should be able to say why one shared threshold is not fairness, and why a more accurate model cannot reconcile the three criteria."],
  scenes: [
    { id: "gap", name: ["两组基率不同会怎样", "What different base rates do"],
      problem: { title: ["问题：同一个阈值，为什么两组的通过率差这么多",
                         "Problem: one threshold, why do the two pass rates differ so much?"],
                 text: ["一个评分系统给每个人一个 0—1 的风险分，超过阈值就放行。最“中立”的做法是两组用同一个阈值。这个场景让你把两组的基率（真实该通过的比例）拖开，看三条判据的差怎么走：统计均等看**通过率**、机会均等看**真正例率**、预测值均等看**同一个分在两组里是不是一个意思**。先把两组基率拖成一样，记下三个差；再把乙组拖到 0.55，再记一次。",
                        "A scoring system gives everyone a risk score between 0 and 1 and lets through anyone above the threshold. The most neutral-looking choice is one threshold for both groups. Drag the two base rates apart and watch three gaps: demographic parity looks at the pass rate, equal opportunity at the true positive rate, and predictive parity at whether the same score means the same thing in both groups. Set the base rates equal and record the three gaps, then raise the second group to 0.55 and record them again."] } },
    { id: "fix", name: ["修好一条，另外两条怎么样", "Fix one criterion, watch the other two"],
      problem: { title: ["问题：给乙组换一个阈值，能不能把三条一起修好",
                         "Problem: can a separate threshold for the second group fix all three?"],
                 text: ["工程上“修公平”最实际的做法，就是给不同的组设不同的门槛。这个场景让你用 align 选一条判据，程序自动替乙组找到让这一条严丝合缝的阈值。三条轮流试一遍，把那张 3×3 的表填满：对角线上是 0，其余六格都不是。这不是算法没写好——**只要两组基率不同、预测又不完美，这三条在数学上就不可能同时成立**。最后把基率拖回一样，再看那六个格子。",
                        "In practice, fixing fairness means different thresholds for different groups. Pick a criterion with align and the lab finds the threshold that makes it exact for the second group. Try all three and fill in the three-by-three table: zeros on the diagonal, non-zeros everywhere else. This is not a coding error — as long as the base rates differ and prediction is imperfect, the three cannot hold at once. Then set the base rates equal again and look at those six cells."] } },
  ],
  params: [
    { id: "base_a", name: ["甲组基率（真实为正的比例）", "base rate, group A"], min: 0.1, max: 0.7, step: 0.01, value: 0.30, digits: 2 },
    { id: "base_b", name: ["乙组基率", "base rate, group B"], min: 0.1, max: 0.7, step: 0.01, value: 0.55, digits: 2 },
    { id: "noise_b", name: ["模型对乙组的噪声（1 = 与甲组一样准）", "model noise for group B (1 = same as A)"], min: 1, max: 2.5, step: 0.1, value: 1.0, digits: 1 },
    { id: "thr_a", name: ["甲组阈值", "threshold, group A"], min: 0.2, max: 0.8, step: 0.01, value: 0.50, digits: 2 },
    { id: "align", name: ["给乙组对齐哪一条（0 不调 / 1 统计均等 / 2 机会均等 / 3 预测值均等）", "align which criterion for B (0 none / 1 demographic / 2 opportunity / 3 predictive)"], min: 0, max: 3, step: 1, value: 0, digits: 0 },
  ],
  legend: [{ color: "var(--blue)", name: ["统计均等差（两组通过率之差）", "demographic parity gap"] },
           { color: "var(--green)", name: ["机会均等差（两组真正例率之差）", "equal opportunity gap"] },
           { color: "var(--amber)", name: ["预测值均等差（两组预测准确含义之差）", "predictive parity gap"] },
           { color: "var(--muted)", name: ["两组的阈值", "the two thresholds"] }],
  tasks: [
    { id: "same", text: ["第一个场景，把两组基率都拖到 0.30、噪声留 1.0、align 留 0：三条判据的差各是多少？这就是“公平很容易”的那种情形。",
                         "In the first scene set both base rates to 0.30, noise 1.0, align 0: what are the three gaps? This is the case where fairness looks easy."],
      demo: { scene: "gap", set: { base_a: 0.30, base_b: 0.30, noise_b: 1.0, thr_a: 0.50, align: 0 }, press: [] } },
    { id: "split", need: ["base_b"], text: ["把乙组基率拖到 0.55，别的不动：三条差各变成多少？注意**算法一个字都没改**，变的只是两组人本身。",
                          "Raise the second group's base rate to 0.55 and change nothing else: what are the three gaps now? The algorithm did not change at all — only the two populations did."],
      demo: { scene: "gap", set: { base_a: 0.30, base_b: 0.55, noise_b: 1.0, thr_a: 0.50, align: 0 }, press: [] } },
    { id: "dp", text: ["切到第二个场景，align 选 1（对齐统计均等）：乙组的阈值被挪到哪里了？机会均等差变成多少？想一想这个代价落在谁头上。",
                       "Switch scenes and set align to 1 (demographic parity): where did the second group's threshold move, and how large is the equal-opportunity gap now? Think about who pays that cost."],
      demo: { scene: "fix", set: { base_a: 0.30, base_b: 0.55, noise_b: 1.0, thr_a: 0.50, align: 1 }, press: [] } },
    { id: "eo", text: ["align 改成 2（对齐机会均等）：统计均等差和预测值均等差各是多少？再改成 3，把三行填完。",
                       "Set align to 2 (equal opportunity): how large are the other two gaps? Then set it to 3 and complete all three rows."],
      demo: { scene: "fix", set: { base_a: 0.30, base_b: 0.55, noise_b: 1.0, thr_a: 0.50, align: 2 }, press: [] } },
    { id: "noise", text: ["把两组基率拖回一样（都 0.42），把 noise_b 拖到 2.0——模型对乙组明显更不准。三条差变成多少？和基率不同造成的那一组比，哪个更大？",
                          "Set both base rates to 0.42 and raise noise_b to 2.0, so the model is clearly worse for the second group. How large are the gaps, and how do they compare with the base-rate case?"],
      demo: { scene: "fix", set: { base_a: 0.42, base_b: 0.42, noise_b: 2.0, thr_a: 0.50, align: 0 }, press: [] } },
  ],
  think: ["回到一个真实的场景：贷款、招生、分诊，随便哪一个。如果两组的基率本来就不同（而它往往是社会事实，不是模型造成的），你要对齐哪一条？这不是技术问题——**三条判据各自对应一种关于公平的主张**，选哪一条是决策者的事，算法只能把代价算清楚给他看。你们现在的系统，事实上对齐的是哪一条？",
          "Take a real setting: lending, admissions, triage. If the two groups have different base rates — usually a social fact, not something the model created — which criterion do you align? This is not a technical question: each criterion encodes a different claim about fairness, and choosing is the decision-maker's job. The algorithm can only lay out the cost. Which one does your current system align, in practice?"],

  // ---------------- 显式假设（与 code/_ch31.py 的 make_fairness_data 相同）
  N: 6000, P_B: 0.42, SIG: 1.9, SCALE: 2.0, GRID: 161,

  rng(seed) {
    let a = (seed * 2654435761) >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a) >>> 0;
      t = (((t + Math.imul(t ^ (t >>> 7), 61 | t)) >>> 0) ^ t) >>> 0;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  },
  normal(r) { const u = 1 - r(), v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); },
  sig(x) { return 1 / (1 + Math.exp(-x)); },

  // 造一份数据：分组、真实标签、风险分。**两组基率不同是本实验的全部来源。**
  data(baseA, baseB, noiseB) {
    const key = [baseA, baseB, noiseB].join("|");
    this._cache = this._cache || {};
    if (this._cache[key]) return this._cache[key];
    const r = this.rng(31001), n = this.N;
    const g = new Int8Array(n), y = new Int8Array(n), s = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      g[i] = r() < this.P_B ? 1 : 0;
      const base = g[i] === 1 ? baseB : baseA;
      y[i] = r() < base ? 1 : 0;
      const nz = g[i] === 1 ? noiseB : 1.0;
      s[i] = this.sig(this.SIG * (y[i] - 0.5) * this.SCALE + this.normal(r) * nz);
    }
    const out = { g, y, s, n };
    this._cache[key] = out;
    return out;
  },

  // 一组在某个阈值上的四个率
  rates(d, grp, thr) {
    let tp = 0, fp = 0, fn = 0, tn = 0;
    for (let i = 0; i < d.n; i++) {
      if (d.g[i] !== grp) continue;
      const p = d.s[i] >= thr ? 1 : 0;
      if (p && d.y[i]) tp++; else if (p) fp++; else if (d.y[i]) fn++; else tn++;
    }
    const n = tp + fp + fn + tn;
    return { n, sel: (tp + fp) / Math.max(n, 1), tpr: tp / Math.max(tp + fn, 1),
             fpr: fp / Math.max(fp + tn, 1), ppv: tp / Math.max(tp + fp, 1),
             base: (tp + fn) / Math.max(n, 1), tp, fp, fn, tn };
  },

  // 给乙组找一个阈值，让指定那一条判据与甲组对齐
  alignThr(d, thrA, which) {
    if (which <= 0) return thrA;
    const key = ["sel", "tpr", "ppv"][which - 1];
    const ref = this.rates(d, 0, thrA)[key];
    let best = thrA, bd = Infinity;
    for (let i = 0; i < this.GRID; i++) {
      const t = i / (this.GRID - 1);
      const v = this.rates(d, 1, t)[key];
      const dd = Math.abs(v - ref);
      if (dd < bd) { bd = dd; best = t; }
    }
    return best;
  },

  cur(api) {
    return { baseA: +api.p.base_a.toFixed(2), baseB: +api.p.base_b.toFixed(2),
             noiseB: +api.p.noise_b.toFixed(1), thrA: +api.p.thr_a.toFixed(2),
             align: Math.round(api.p.align) };
  },

  state(api) {
    const q = this.cur(api), d = this.data(q.baseA, q.baseB, q.noiseB);
    const thrB = this.alignThr(d, q.thrA, q.align);
    const A = this.rates(d, 0, q.thrA), B = this.rates(d, 1, thrB);
    return { q, d, thrB, A, B,
             gapSel: Math.abs(A.sel - B.sel), gapTpr: Math.abs(A.tpr - B.tpr),
             gapPpv: Math.abs(A.ppv - B.ppv) };
  },

  reset(api, s) { },
  update(dt, api, s) { api.stop(); },

  readouts(api, s) {
    const st = this.state(api), q = st.q;
    if (Math.abs(q.baseA - q.baseB) < 0.005 && q.align === 0 && q.noiseB <= 1.05) api.done("same");
    if (q.baseB >= 0.54 && q.baseA <= 0.31 && q.align === 0) api.done("split");
    if (q.align === 1 && q.baseB >= 0.54) api.done("dp");
    if (q.align === 2 && q.baseB >= 0.54) api.done("eo");
    if (Math.abs(q.baseA - q.baseB) < 0.005 && q.noiseB >= 1.95) api.done("noise");
    const names = [["不调（两组同一个阈值）", "none (same threshold)"],
                   ["统计均等", "demographic parity"],
                   ["机会均等", "equal opportunity"],
                   ["预测值均等", "predictive parity"]];
    const mx = Math.max(st.gapSel, st.gapTpr, st.gapPpv);
    const allSmall = mx < 0.03;
    return [[["对齐的是哪一条", "aligned criterion"], api.T(names[q.align][0], names[q.align][1])],
            [["甲组阈值 / 乙组阈值", "threshold A / B"], q.thrA.toFixed(2) + " / " + st.thrB.toFixed(2)],
            [["两组基率（实际抽到的）", "base rates (as drawn)"], st.A.base.toFixed(3) + " / " + st.B.base.toFixed(3)],
            [["统计均等差", "demographic parity gap"], st.gapSel.toFixed(3)],
            [["机会均等差", "equal opportunity gap"], st.gapTpr.toFixed(3)],
            [["预测值均等差", "predictive parity gap"], st.gapPpv.toFixed(3)],
            [["三条最大的那个差", "largest of the three"], mx.toFixed(3)],
            [["三条能同时满足吗", "can all three hold at once?"],
             api.T(allSmall ? "能（三个差都小于 0.03）" : "不能", allSmall ? "yes (all three under 0.03)" : "no")]];
  },

  draw(api, s) {
    const { w, h } = api, st = this.state(api), q = st.q;
    // ---------- 上图：两组的分数分布与两条阈值
    const top = 30, gh = Math.max(120, Math.floor((h - 110) * 0.55));
    const BINS = 24;
    const hist = [new Float64Array(BINS), new Float64Array(BINS)];
    const cnt = [0, 0];
    for (let i = 0; i < st.d.n; i++) {
      const b = Math.min(BINS - 1, Math.floor(st.d.s[i] * BINS));
      hist[st.d.g[i]][b] += 1; cnt[st.d.g[i]]++;
    }
    let hmax = 0;
    for (let gI = 0; gI < 2; gI++) for (let b = 0; b < BINS; b++) {
      hist[gI][b] /= Math.max(cnt[gI], 1);
      if (hist[gI][b] > hmax) hmax = hist[gI][b];
    }
    const g1 = api.graph({ x: 58, y: top, w: w - 108, h: gh, xmin: 0, xmax: 1,
                           ymin: 0, ymax: hmax * 1.25,
                           xlabel: api.T("风险分", "risk score"),
                           ylabel: api.T("蓝：甲组　绿：乙组（各自归一）", "blue: group A, green: group B") }).axes();
    for (let b = 0; b < BINS; b++) {
      const x0 = b / BINS, x1 = (b + 1) / BINS;
      g1.pts([[x0, hist[0][b]], [x1, hist[0][b]]], api.css("--blue"), 2.4);
      g1.pts([[x0, hist[1][b]], [x1, hist[1][b]]], api.css("--green"), 2.4, [5, 3]);
    }
    g1.vline(q.thrA, api.css("--muted"));
    g1.vline(st.thrB, api.css("--amber"));
    g1.text(api.T(`甲组阈值 ${q.thrA.toFixed(2)}（灰）　乙组阈值 ${st.thrB.toFixed(2)}（黄）`,
                  `threshold A ${q.thrA.toFixed(2)} (grey), B ${st.thrB.toFixed(2)} (amber)`),
            0.02, hmax * 1.15, api.css("--ink"), 13);

    // ---------- 下图：三条判据的差，三根柱
    const by = top + gh + 44;
    const bh = Math.max(90, h - by - 40);
    api.label(api.T("三条公平判据各差多少（越矮越公平；对齐了的那一条是 0）",
                    "how far apart each criterion is (shorter is fairer; the aligned one is 0)"),
              58, by - 12, api.css("--ink"), 13);
    const bars = [[api.T("统计均等", "demographic"), st.gapSel, api.css("--blue")],
                  [api.T("机会均等", "opportunity"), st.gapTpr, api.css("--green")],
                  [api.T("预测值均等", "predictive"), st.gapPpv, api.css("--amber")]];
    const bw = Math.min(140, Math.floor((w - 160) / 3));
    const scale = bh / 0.5;
    for (let i = 0; i < 3; i++) {
      const x = 80 + i * (bw + 40);
      const hgt = Math.max(2, Math.min(bh, bars[i][1] * scale));
      api.rect(x, by + bh - hgt, bw, hgt, bars[i][2], api.css("--line"));
      api.label(bars[i][0], x + 6, by + bh + 18, api.css("--muted"), 13);
      api.label(bars[i][1].toFixed(3), x + 6, by + bh - hgt - 6, api.css("--ink"), 13);
    }
    api.label(api.T("柱高按 0.5 封顶", "bars capped at 0.5"), w - 150, by + bh + 18, api.css("--muted"), 12);
  },
});
