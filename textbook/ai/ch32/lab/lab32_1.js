// 实验 32.1 外推：窗口、区间，与区间盖不住的那一种错（配 32.1 节）。
//   win_lo / win_hi ：用第几个点到第几个点来拟合——**同一条曲线，换一段拟，外推差几倍**。
//   noise           ：数据的噪声（对数空间的标准差）。
//   span            ：外推到拟合范围的多少倍。
//   bend_at / new_b ：第二个场景里曲线在哪儿拐弯、拐成什么指数。
//                     只用拐弯之前的点拟合，再去看真值落不落在区间里。
// 与 code/ex32_1.py 同一套口径：同一条带噪声的幂律（a = 3.0、b = −0.35），
// 同样在对数空间做最小二乘，同样用自助法给区间（400 次重抽，2.5%—97.5% 分位）。
// 全部是合成数据：拐弯的位置与幅度都是设出来的，本实验不说明任何真实规律会不会拐。
// 随机数用 mulberry32（第 198 轮定）。
WQ.lab({
  title: ["实验 32.1 外推：区间给的那点安心，到底值多少",
          "Lab 32.1 Extrapolation: how much comfort is that interval worth?"],
  goal: ["第一个场景先把噪声放在 0.10，看一眼读数里的两个误差：对数空间的决定系数在 0.98 开外，线性空间的平均相对误差却有百分之几——**同一条拟合，两把尺子**。然后把拟合窗口从前半段挪到后半段，外推到同一个点能差出一倍上下，而两段的决定系数都很好看：所以报外推必须同时报用哪一段拟的。再把外推跨度从 2 倍拉到 1000 倍，盯住“区间上界 ÷ 下界”这一个数——它几乎不动。这不是好消息：**外推 1000 倍的那个数，看上去和外推 10 倍的一样有把握**。第二个场景把曲线在中途拐个弯，只用拐弯之前的点拟合：预测与真值差好几倍，而真值**根本不在区间里**。做完要能回答：那个算得出来的不确定度，到底覆盖了什么、没覆盖什么。",
         "In the first scene set the noise to 0.10 and read the two errors: the coefficient of determination in log space is above 0.98 while the mean relative error in linear space is several percent — one fit, two yardsticks. Then move the fitting window from the first half to the second: the same extrapolation target differs by about a factor of two, though both windows look excellent. So any extrapolation must say which stretch it was fitted on. Now pull the span from two times to a thousand and watch one number, the ratio of the interval's upper to lower bound: it barely moves. That is not reassuring — a thousand-fold extrapolation looks as confident as a ten-fold one. In the second scene bend the curve midway and fit only on the part before the bend: the prediction is off by several times and the truth falls outside the interval entirely. You should be able to say what that computable uncertainty covers, and what it does not."],
  scenes: [
    { id: "window", name: ["窗口与跨度", "Window and span"],
      problem: { title: ["问题：一条拟合得很好的幂律，外推出去有多可信",
                         "Problem: a well-fitted power law — how far can it be trusted?"],
                 text: ["屏幕上是一条带噪声的幂律，双对数坐标。先只看拟合：决定系数通常在 0.98 以上，线直得没话说。可读数里还有另一个数——线性空间的平均相对误差，它量的才是“这个数准不准”。接着拖拟合窗口：只用前几个点、只用后几个点，外推到同一个地方差多少？最后拖外推跨度，盯住区间上界除以下界那一个数。",
                        "On screen is a noisy power law on log-log axes. Look at the fit first: the coefficient of determination is usually above 0.98 and the line could not look straighter. But the readout also carries another number, the mean relative error in linear space, which is the one that says whether the value is accurate. Now drag the fitting window: using only the early points, or only the late ones, how far apart are the extrapolations? Finally drag the span and watch the ratio of the interval's bounds."] } },
    { id: "bend", name: ["曲线拐了弯", "When the curve bends"],
      problem: { title: ["问题：区间里写着不确定度，它包含“规律本身会变”吗",
                         "Problem: the interval states an uncertainty — does it include the law changing?"],
                 text: ["这一次曲线在某处换了指数。拟合只许用拐弯之前的点（这正是现实的处境：你永远只有已经发生的那一段）。看三件事：点估计与真值差几倍、真值在不在区间里、以及把拐点往后挪（拐得更晚）结论会不会变。记住：自助法的区间只覆盖“拟合点有限”和“残差有散布”两件事，这两件都和规律会不会拐弯没有关系。",
                        "Here the curve changes exponent partway. The fit may use only the points before the bend, which is the real situation: you only ever have the stretch that has already happened. Watch three things: how many times off the point estimate is, whether the truth lies inside the interval, and whether moving the bend later changes the verdict. The bootstrap interval covers only two things, a finite sample and scattered residuals, and neither has anything to do with the law bending."] } },
  ],
  params: [
    { id: "win_lo", name: ["拟合窗口的起点（第几个点）", "window start (point index)"], min: 1, max: 10, step: 1, value: 1, digits: 0 },
    { id: "win_hi", name: ["拟合窗口的终点（第几个点）", "window end (point index)"], min: 4, max: 16, step: 1, value: 16, digits: 0 },
    { id: "noise", name: ["噪声（对数空间的标准差）", "noise (sd in log space)"], min: 0.02, max: 0.30, step: 0.01, value: 0.10, digits: 2 },
    { id: "span", name: ["外推到拟合范围的多少倍", "extrapolate to this multiple of the fitted range"], min: 2, max: 1000, step: 1, value: 10, digits: 0 },
    { id: "bend_at", name: ["第二个场景：在第几个点之后拐弯", "second scene: bend after this point"], min: 6, max: 14, step: 1, value: 10, digits: 0 },
    { id: "new_b", name: ["第二个场景：拐弯之后的指数", "second scene: exponent after the bend"], min: -0.60, max: 0.00, step: 0.01, value: -0.12, digits: 2 },
  ],
  legend: [{ color: "var(--blue)", name: ["数据点", "data points"] },
           { color: "var(--green)", name: ["拟合窗口内的点", "points inside the window"] },
           { color: "var(--amber)", name: ["外推的点估计与区间", "extrapolated estimate and interval"] },
           { color: "var(--red)", name: ["真值（第二个场景）", "the truth (second scene)"] }],
  tasks: [
    { id: "two", text: ["第一个场景，窗口用全部 16 个点、噪声 0.10：抄下对数空间的决定系数与线性空间的平均相对误差。两个数讲的是同一件事吗？",
                        "In the first scene use all sixteen points with noise 0.10: copy the coefficient of determination in log space and the mean relative error in linear space. Do the two say the same thing?"],
      demo: { scene: "window", set: { win_lo: 1, win_hi: 16, noise: 0.10, span: 10, bend_at: 10, new_b: -0.12 }, press: [] } },
    { id: "early", text: ["窗口改成只用前 8 个点（起点 1、终点 8），跨度留 10：记下拟出来的指数与外推的点估计。",
                          "Set the window to the first eight points (start 1, end 8) with the span at 10, and record the exponent and the extrapolated estimate."],
      demo: { scene: "window", set: { win_lo: 1, win_hi: 8, noise: 0.10, span: 10, bend_at: 10, new_b: -0.12 }, press: [] } },
    { id: "late", text: ["窗口改成只用后 8 个点（起点 9、终点 16）：指数与点估计各变成多少？两段各自的决定系数都是多少？外推差了几倍？",
                         "Now use the last eight points (start 9, end 16): what are the exponent and the estimate, what is each window's coefficient of determination, and how many times apart are the two extrapolations?"],
      demo: { scene: "window", set: { win_lo: 9, win_hi: 16, noise: 0.10, span: 10, bend_at: 10, new_b: -0.12 }, press: [] } },
    { id: "span", text: ["窗口回到全部 16 个点，把跨度从 10 拖到 1000：区间上界除以下界这个数变了多少？跨度拉大 100 倍，区间宽了几成？",
                         "Return to all sixteen points and pull the span from 10 to 1000: how much does the ratio of the interval's bounds change? The span grew a hundredfold — by what fraction did the interval widen?"],
      demo: { scene: "window", set: { win_lo: 1, win_hi: 16, noise: 0.10, span: 1000, bend_at: 10, new_b: -0.12 }, press: [] } },
    { id: "bend", text: ["切到第二个场景，拐点放在第 10 个点、拐后指数 −0.12：点估计与真值差几倍？真值落在区间里吗？",
                         "Switch to the second scene with the bend after point 10 and a new exponent of −0.12: how many times off is the estimate, and does the truth lie inside the interval?"],
      demo: { scene: "bend", set: { bend_at: 10, new_b: -0.12, noise: 0.10, win_lo: 1, win_hi: 16, span: 10 }, press: [] } },
    { id: "later", text: ["把拐点拖到第 14 个点（拐得更晚，拟合能用的点更多）：差的倍数变小了吗？真值进区间了吗？多给几个点，救得回来吗？",
                          "Move the bend to point 14, so the fit has more points: does the factor shrink, does the truth come inside the interval, and do extra points rescue it?"],
      demo: { scene: "bend", set: { bend_at: 14, new_b: -0.12, noise: 0.10, win_lo: 1, win_hi: 16, span: 10 }, press: [] } },
  ],
  think: ["下次看到一张“某某能力随算力增长”的图：先找三样东西——它用哪一段数据拟的、外推了多少倍、区间是怎么算的。三样里缺一样，这条外推就不可比。再问第四句，也是最要紧的一句：**这个区间包不包含“规律本身会变”？** 本实验的答案是不包含，而且没有哪种算法能让它包含——那不是统计问题。",
          "Next time you see a chart of some capability against compute, look for three things: which stretch it was fitted on, how far it was extrapolated, and how the interval was computed. Missing any one makes it incomparable. Then ask the fourth and most important question: does that interval include the possibility that the law itself changes? Here the answer is no, and no algorithm can make it yes — that is not a statistical question."],

  // ---------------- 显式假设（与 code/_ch32.py、ex32_1.py 相同）
  N: 16, A: 3.0, B: -0.35, X0: 1e2, X1: 1e5, NBOOT: 240,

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

  // 一条带噪声的幂律；第二个场景在第 k 个点之后换指数
  series(noise, bendAt, newB) {
    const key = [noise, bendAt, newB].join("|");
    this._s = this._s || {};
    if (this._s[key]) return this._s[key];
    const r = this.rng(991), n = this.N, x = [], y = [], ytrue = [];
    const lo = Math.log(this.X0), hi = Math.log(this.X1);
    for (let i = 0; i < n; i++) x.push(Math.exp(lo + (hi - lo) * i / (n - 1)));
    for (let i = 0; i < n; i++) {
      let t = this.A * Math.pow(x[i], this.B);
      if (bendAt !== null && i >= bendAt) {
        const xb = x[bendAt - 1], base = this.A * Math.pow(xb, this.B);
        t = base * Math.pow(x[i] / xb, newB);
      }
      ytrue.push(t);
      y.push(t * Math.exp(this.normal(r) * noise));
    }
    const out = { x, y, ytrue };
    this._s[key] = out;
    return out;
  },

  fit(xs, ys) {
    const n = xs.length;
    let sx = 0, sy = 0, sxx = 0, sxy = 0;
    for (let i = 0; i < n; i++) {
      const X = Math.log(xs[i]), Y = Math.log(ys[i]);
      sx += X; sy += Y; sxx += X * X; sxy += X * Y;
    }
    const b = (n * sxy - sx * sy) / (n * sxx - sx * sx);
    const la = (sy - b * sx) / n;
    let ssr = 0, sst = 0;
    const my = sy / n;
    for (let i = 0; i < n; i++) {
      const X = Math.log(xs[i]), Y = Math.log(ys[i]);
      ssr += Math.pow(Y - (la + b * X), 2);
      sst += Math.pow(Y - my, 2);
    }
    return { a: Math.exp(la), b, r2: 1 - ssr / Math.max(sst, 1e-12),
             sigma: Math.sqrt(ssr / Math.max(n - 2, 1)), xmax: Math.max.apply(null, xs) };
  },

  relErr(xs, ys, f) {
    let s = 0;
    for (let i = 0; i < xs.length; i++) s += Math.abs(f.a * Math.pow(xs[i], f.b) - ys[i]) / ys[i];
    return s / xs.length;
  },

  // 自助法区间
  boot(xs, ys, target, seed) {
    const r = this.rng(seed), n = xs.length, draws = [];
    for (let k = 0; k < this.NBOOT; k++) {
      const bx = [], by = [];
      for (let i = 0; i < n; i++) { const j = Math.floor(r() * n) % n; bx.push(xs[j]); by.push(ys[j]); }
      if (new Set(bx).size < 2) continue;
      const f = this.fit(bx, by);
      draws.push(f.a * Math.pow(target, f.b) * Math.exp(this.normal(r) * f.sigma));
    }
    draws.sort((p, q) => p - q);
    const q = (t) => draws[Math.max(0, Math.min(draws.length - 1, Math.floor(t * draws.length)))];
    return { lo: q(0.025), hi: q(0.975) };
  },

  cur(api) {
    let lo = Math.round(api.p.win_lo), hi = Math.round(api.p.win_hi);
    if (hi < lo + 3) hi = Math.min(this.N, lo + 3);
    return { lo, hi, noise: +api.p.noise.toFixed(2), span: Math.round(api.p.span),
             bendAt: Math.round(api.p.bend_at), newB: +api.p.new_b.toFixed(2) };
  },

  state(api) {
    const q = this.cur(api);
    const isBend = api.scene === "bend";
    const s = this.series(q.noise, isBend ? q.bendAt : null, q.newB);
    // 拐弯场景：只许用拐点之前的点
    const lo = isBend ? 1 : q.lo;
    const hi = isBend ? q.bendAt : q.hi;
    const xs = s.x.slice(lo - 1, hi), ys = s.y.slice(lo - 1, hi);
    const f = this.fit(xs, ys);
    const target = isBend ? s.x[this.N - 1] : f.xmax * q.span;
    const point = f.a * Math.pow(target, f.b);
    const bi = this.boot(xs, ys, target, 7001);
    const truth = isBend ? s.ytrue[this.N - 1] : null;
    return { q, s, xs, ys, f, target, point, bi, truth, isBend, lo, hi,
             rel: this.relErr(xs, ys, f),
             band: bi.hi / Math.max(bi.lo, 1e-30),
             factor: truth ? Math.max(point / truth, truth / point) : null,
             inside: truth ? (bi.lo <= truth && truth <= bi.hi) : null };
  },

  reset(api, s) { },
  update(dt, api, s) { api.stop(); },

  readouts(api, st0) {
    const S = this.state(api), q = S.q;
    if (!S.isBend && q.lo === 1 && q.hi >= this.N) api.done("two");
    if (!S.isBend && q.lo === 1 && q.hi === 8) api.done("early");
    if (!S.isBend && q.lo === 9 && q.hi >= this.N) api.done("late");
    if (!S.isBend && q.span >= 1000 && q.hi >= this.N) api.done("span");
    if (S.isBend && q.bendAt <= 10) api.done("bend");
    if (S.isBend && q.bendAt >= 14) api.done("later");
    const rows = [[["拟合用了第几到第几个点", "window (points)"], `${S.lo} – ${S.hi}`],
                  [["拟出来的指数", "fitted exponent"], S.f.b.toFixed(3)],
                  [["对数空间的决定系数", "R² in log space"], S.f.r2.toFixed(4)],
                  [["线性空间的平均相对误差", "mean relative error, linear"], (S.rel * 100).toFixed(1) + "%"],
                  [["外推的点估计", "extrapolated estimate"], S.point.toExponential(3)],
                  [["区间", "interval"], S.bi.lo.toExponential(2) + " – " + S.bi.hi.toExponential(2)],
                  [["区间上界 ÷ 下界", "upper over lower"], S.band.toFixed(2)]];
    if (S.isBend) {
      rows.push([["真值", "the truth"], S.truth.toExponential(3)]);
      rows.push([["差了几倍", "off by a factor of"], S.factor.toFixed(2)]);
      rows.push([["真值在区间里吗", "is the truth inside?"],
                 api.T(S.inside ? "在" : "不在", S.inside ? "yes" : "no")]);
    } else {
      rows.push([["外推跨度（倍）", "span (multiple)"], String(q.span)]);
    }
    return rows;
  },

  draw(api, s) {
    const { w, h } = api, S = this.state(api);
    const allx = S.s.x.concat([S.target]);
    const ally = S.s.y.concat([S.point, S.bi.lo, S.bi.hi]);
    const lx = (t) => Math.log10(t);
    const g = api.graph({ x: 62, y: 30, w: w - 112, h: Math.max(150, h - 90),
                          xmin: lx(Math.min.apply(null, allx)) - 0.15,
                          xmax: lx(Math.max.apply(null, allx)) + 0.15,
                          ymin: lx(Math.min.apply(null, ally)) - 0.2,
                          ymax: lx(Math.max.apply(null, ally)) + 0.2,
                          xlabel: api.T("x（以 10 为底的对数）", "x (log10)"),
                          ylabel: api.T("y（以 10 为底的对数）", "y (log10)") }).axes();
    // 拟合线延伸到外推点
    const xa = Math.min.apply(null, S.xs), xb = S.target;
    const line = [];
    for (let i = 0; i <= 60; i++) {
      const t = Math.exp(Math.log(xa) + (Math.log(xb) - Math.log(xa)) * i / 60);
      line.push([lx(t), lx(S.f.a * Math.pow(t, S.f.b))]);
    }
    g.pts(line, api.css("--muted"), 2);
    // 数据点：窗口内外分色
    const inwin = [], outwin = [];
    for (let i = 0; i < S.s.x.length; i++) {
      const p = [lx(S.s.x[i]), lx(S.s.y[i])];
      (i + 1 >= S.lo && i + 1 <= S.hi ? inwin : outwin).push(p);
    }
    g.dots(outwin, api.css("--blue"), 3);
    g.dots(inwin, api.css("--green"), 4);
    // 外推的点与区间
    g.pts([[lx(S.target), lx(S.bi.lo)], [lx(S.target), lx(S.bi.hi)]], api.css("--amber"), 3);
    g.point(lx(S.target), lx(S.point), api.css("--amber"),
            api.T("外推", "estimate"));
    if (S.isBend) {
      g.point(lx(S.s.x[this.N - 1]), lx(S.truth), api.css("--red"), api.T("真值", "truth"));
      g.text(api.T(`只用拐弯之前的 ${S.hi} 个点拟合；差 ${S.factor.toFixed(1)} 倍，真值${S.inside ? "在" : "不在"}区间里`,
                   `fitted on the ${S.hi} points before the bend; off by ${S.factor.toFixed(1)}×, truth ${S.inside ? "inside" : "outside"} the interval`),
             g.xmin + 0.1, g.ymax - 0.15, api.css("--ink"), 13);
    } else {
      g.text(api.T(`决定系数 ${S.f.r2.toFixed(4)}（对数）／平均相对误差 ${(S.rel * 100).toFixed(1)}%（线性）／区间上下界差 ${S.band.toFixed(2)} 倍`,
                   `R² ${S.f.r2.toFixed(4)} (log) / mean relative error ${(S.rel * 100).toFixed(1)}% (linear) / interval ratio ${S.band.toFixed(2)}`),
             g.xmin + 0.1, g.ymax - 0.15, api.css("--ink"), 13);
    }
  },
});
