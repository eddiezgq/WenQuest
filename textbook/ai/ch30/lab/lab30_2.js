// 实验 30.2 几个点就能认出一个人吗（配 30.2 节）。
//   ident ：拖“已知的（时刻，地点）点数”、空间并格、时间并格——看**唯一识别比例**与
//           “和他一样的人”的中位数；空间与时间两个分辨率**不对等**：时间并格几乎不起作用。
//   dp    ：拖差分隐私的 ε（对数刻度）与保护对象（一条记录 / 一个人的全部点）——
//           大格子与小格子的相对误差分叉：同一个 ε，差约三个数量级。
// 与 code/ex30_5.py 同一套口径：一座合成城市、400 个格子、14 天×24 小时；每人一个家、一个工作地
// （工作地集中在 20 个中心格子），工作日 9—18 点在工作地、其余在家，6% 的时刻去随机的第三个地方；
// 已知的点是随机抽的（不是挑出最有区分度的那几个）；时间并格取每段的第一个小时（等价于降采样）。
// 人数 20000、每档抽 10 次（算例抽 20 次），随机数流不同，数字与算例不会逐位相同，只有方向与量级可以对照。
// 差分隐私只试了拉普拉斯加噪；大格子 ≥ 500 人、小格子 1—10 人，同算例。
// 全部是合成数据与显式假设，不取自任何真实人群。随机数用 mulberry32（第 198 轮定）。
WQ.lab({
  title: ["实验 30.2 几个点就能认出一个人吗",
          "Lab 30.2 Can a handful of points identify a person?"],
  goal: ["先在第一个场景里只拖“已知点数”：1 个点几乎认不出谁，4 个点也只锁定约三成，要八九个点才过半——**“几个点就认出一个人”这句话离开抽点方式与分辨率就没有意义**。然后把空间并格拖到 8、时间并格留 1：唯一比例明显掉下来（4 个点时从约三成掉到不到两成），“和他一样的人”的中位数涨十倍上下；再反过来，空间留 1、只把时间并格拖到 6：几乎没变。这座城里的人每天在固定的两个地方之间往返，“几点”泄露得很少，“在哪”才泄露。降分辨率对“被唯一锁定的比例”只是削掉一部分，对“藏在多大一群人里”帮助更大，两个口径要一起读。切到第二个场景，拖 ε：同一个 ε，大格子的相对误差只有千分之一，小格子的相对误差四成多——差四百多倍（约 2.6 个数量级）。再把保护对象换成“一个人的全部点”，连大格子也废了。做完要能回答：说“已知几个点”时，必须同时说清哪两件事；说“加了差分隐私”时，又必须同时说清哪三个数。",
         "In the first scene drag only the number of known points: one point identifies almost nobody, four points still pin down only about three in ten, and it takes eight or nine to pass half — the phrase 'a few points identify a person' means nothing without the sampling rule and the resolution. Then set the space merge to 8 and keep time at 1: the unique share drops visibly (with 4 points from about three in ten to under two in ten) and the median group size grows about tenfold; the other way round, keep space at 1 and merge time to 6: almost no change. People in this city commute between two fixed places, so the hour reveals little and the place reveals a lot. Lowering the resolution only trims the share who are uniquely identified, while it does more for how large a crowd each person hides in; read both. In the second scene drag epsilon: at the same epsilon large cells have a relative error of about a thousandth while small cells are above forty per cent, over four hundred times apart (about 2.6 orders of magnitude). Then switch what is protected to a person's whole track and even the large cells are ruined. You should be able to say which two things must accompany 'a few known points', and which three numbers must accompany 'we added differential privacy'."],
  scenes: [
    { id: "ident", name: ["可识别性：几个点、什么分辨率", "Identifiability: how many points, at what resolution"],
      problem: { title: ["问题：已知几个（时刻，地点）点，就能在全城里唯一锁定一个人",
                         "Problem: how many known (time, place) points single a person out of the whole city?"],
                 text: ["一座合成城市：每个人有一个家、一个工作地，白天在工作地、夜里在家，偶尔去第三个地方。攻击者手里只有这个人的 n 个（小时，格子）记录，随机抽出来，去全城的轨迹里找谁和这 n 个点全吻合。这个场景让你拖 n，再把空间并格（几个格子并成一个）、时间并格（每几小时只留一个点）拖开，看两个数：**唯一识别比例**（只有他一个人吻合）与**和他一样的人的中位数**。注意：脱离抽点方式与分辨率，“几个点”没有意义。",
                        "A synthetic city: everyone has a home and a workplace, is at work in the daytime and at home at night, and occasionally goes somewhere else. The attacker holds n randomly drawn (hour, cell) records of one person and looks for who in the whole city matches all n. Drag n, then the space merge (how many cells are merged into one) and the time merge (keep one point per so many hours), and read two numbers: the share of people who are uniquely identified, and the median number of people who look just like them. Without the sampling rule and the resolution, 'a few points' means nothing."] } },
    { id: "dp", name: ["差分隐私：ε 与保护对象", "Differential privacy: epsilon and what is protected"],
      problem: { title: ["问题：加了噪声之后，统计量还能不能用",
                         "Problem: after adding noise, are the statistics still usable?"],
                 text: ["把全城每个格子每小时的人数统计出来发布，加拉普拉斯噪声：噪声尺度 = 敏感度 ÷ ε。ε 越小保护越强。这个场景让你拖 ε（对数刻度，向左保护更强），并选保护对象：敏感度取 1 保护的是“某人在某小时的那一条记录”，取一个人的全部点数保护的是“这个人整段行踪在不在数据里”。读两个相对误差：大格子（≥ 500 人）与小格子（1—10 人）。**同样的噪声，对大小不同的格子是两回事**；而保护对象换一换，噪声整个放大几百倍。",
                        "Publish the head-count of every cell for every hour, with Laplace noise: scale = sensitivity divided by epsilon, and a smaller epsilon is stronger protection. Drag epsilon on a log scale (further left is stronger) and choose what is protected: sensitivity 1 protects one person's record in one hour, sensitivity equal to the number of hours protects whether that person's whole track is in the data at all. Read two relative errors, for large cells (500 people or more) and small cells (1 to 10 people). The same noise means different things to cells of different sizes, and changing what is protected scales the noise up several hundredfold."] } },
  ],
  params: [
    { id: "npts", name: ["已知的（时刻，地点）点数 n", "known (time, place) points n"], min: 1, max: 32, step: 1, value: 4, digits: 0 },
    { id: "space", name: ["空间并格（几个格子并成一个，1 ＝ 原始 400 格）", "space merge (cells per merged cell, 1 = original 400)"], min: 1, max: 8, step: 1, value: 1, digits: 0 },
    { id: "time", name: ["时间并格（每几小时只留一个点，1 ＝ 每小时）", "time merge (keep one point per so many hours, 1 = hourly)"], min: 1, max: 12, step: 1, value: 1, digits: 0 },
    { id: "lgeps", name: ["差分隐私 ε 的以 10 为底的对数（0 ＝ ε 为 1）", "log10 of the privacy budget epsilon (0 means epsilon = 1)"], min: -1.3, max: 1.3, step: 0.1, value: 0, digits: 1 },
    { id: "prot", name: ["保护对象（1 一条记录 / 2 一个人的全部点）", "protects (1 one record / 2 a person's whole track)"], min: 1, max: 2, step: 1, value: 1, digits: 0 },
  ],
  legend: [{ color: "var(--blue)", name: ["唯一识别比例（%）", "uniquely identified (%)"] },
           { color: "var(--amber)", name: ["和他一样的人（中位数，对数）", "people like him (median, log)"] },
           { color: "var(--red)", name: ["小格子相对误差（对数）", "small-cell relative error (log)"] },
           { color: "var(--green)", name: ["大格子相对误差（对数）", "large-cell relative error (log)"] },
           { color: "var(--muted)", name: ["当前这一档", "where you are now"] }],
  tasks: [
    { id: "k4", text: ["第一个场景，已知 4 个点、两个并格都留 1：唯一识别比例是多少？比你原先以为的“几个点就认出一个人”高还是低？",
                       "In the first scene set 4 known points and both merges at 1: what share is uniquely identified? Is that higher or lower than 'a few points identify a person' led you to expect?"],
      demo: { scene: "ident", set: { npts: 4, space: 1, time: 1, lgeps: 0, prot: 1 }, press: [] } },
    { id: "k12", text: ["把已知点数拖到 12、并格不动：唯一识别比例过半了吗？“和他一样的人”的中位数是几个？",
                        "Drag the known points to 12 with the merges unchanged: does the unique share pass a half? What is the median number of people who look like him?"],
      demo: { scene: "ident", set: { npts: 12, space: 1, time: 1, lgeps: 0, prot: 1 }, press: [] } },
    { id: "space", text: ["已知点数拖回 4，把空间并格拖到 8、时间并格留 1：唯一比例变成多少？“和他一样的人”的中位数涨了多少倍？",
                          "Set 4 known points again, set space merge 8 and time merge 1: what is the unique share now, and by what factor did the median group size grow?"],
      demo: { scene: "ident", set: { npts: 4, space: 8, time: 1, lgeps: 0, prot: 1 }, press: [] } },
    { id: "time", text: ["回到已知 4 个点，空间并格 1，只把时间并格拖到 6：唯一比例和 4 个点的原始值比差多少？空间与时间，哪个维度起作用？为什么这座城里是这样？",
                         "Back to 4 known points with space merge 1, merge only time to 6: how far is the unique share from the original 4-point value? Which dimension matters, and why in this city?"],
      demo: { scene: "ident", set: { npts: 4, space: 1, time: 6, lgeps: 0, prot: 1 }, press: [] } },
    { id: "dp1", need: ["lgeps", "prot"], text: ["切到第二个场景，ε 取 1（对数 0）、保护对象选 1（一条记录）：大格子和小格子的相对误差各是多少？差几倍？",
                        "Switch to the second scene with epsilon 1 (log 0) and protection 1 (one record): what are the relative errors of large and small cells, and how many times apart?"],
      demo: { scene: "dp", set: { npts: 4, space: 1, time: 1, lgeps: 0, prot: 1 }, press: [] } },
    { id: "dpT", text: ["保护对象改成 2（一个人的全部点），ε 仍取 1：大格子的相对误差变成多少？统计量还能用吗？",
                        "Change what is protected to 2 (a person's whole track) with epsilon still 1: what is the large-cell relative error now? Are the statistics still usable?"],
      demo: { scene: "dp", set: { npts: 4, space: 1, time: 1, lgeps: 0, prot: 2 }, press: [] } },
  ],
  think: ["回到你手里的一份“已脱敏”的位置数据（手机信令、公交刷卡、网约车订单都可以）：去掉姓名与手机号，就算脱敏了吗？一个人一天里去过的几个地方，放在全城的人里是不是几乎唯一？发布这份数据的人，说清楚了“已知几个点、什么分辨率”吗？",
          "Think of a de-identified location dataset you have seen (mobile signalling, transit cards, ride-hailing orders): is removing names and phone numbers enough? Within the whole city, are the few places one person visits in a day almost unique? Did whoever published it say how many known points and at what resolution their claim holds?"],

  // ---------------- 显式假设（与 code/_ch30.py 的 make_mobility 相同，人数缩小）
  NP: 20000, NC: 400, DAYS: 14, HPD: 24, CENTERS: 20, ROAM: 0.06, TRIALS: 10, BIG: 500, SMALL_MAX: 10,
  TT: 336,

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

  // ---------------- 一座城的行踪：每人每小时在哪个格子
  city() {
    if (this._m) return this._m;
    const r = this.rng(5151), N = this.NP, T = this.DAYS * this.HPD, NC = this.NC;
    const home = new Int16Array(N), work = new Int16Array(N), other = new Int16Array(N);
    const centers = []; for (let i = 0; i < this.CENTERS; i++) centers.push(Math.floor(r() * NC));
    for (let i = 0; i < N; i++) home[i] = Math.floor(r() * NC);
    for (let i = 0; i < N; i++) work[i] = centers[Math.floor(r() * centers.length)];
    for (let i = 0; i < N; i++) other[i] = Math.floor(r() * NC);
    const atWork = new Uint8Array(T);
    for (let t = 0; t < T; t++) { const hr = t % this.HPD, dw = Math.floor(t / this.HPD) % 7; atWork[t] = (hr >= 9 && hr < 18 && dw < 5) ? 1 : 0; }
    const traj = new Int16Array(N * T);
    for (let i = 0; i < N; i++) {
      for (let t = 0; t < T; t++) {
        let c = atWork[t] ? work[i] : home[i];
        if (r() < this.ROAM) c = other[i];
        traj[i * T + t] = c;
      }
    }
    // 每小时每格人数（差分隐私要发布的那张表）
    const cnt = new Float64Array(NC * T);
    for (let i = 0; i < N; i++) for (let t = 0; t < T; t++) cnt[traj[i * T + t] * T + t] += 1;
    // 固定的标准拉普拉斯噪声（每个格子一个），ε 与保护对象只改它的尺度——每一档用同一批噪声，比较才干净
    const rn = this.rng(2626), noise = new Float64Array(NC * T);
    for (let k = 0; k < noise.length; k++) { const u = rn() - 0.5; noise[k] = -Math.sign(u) * Math.log(1 - 2 * Math.abs(u) + 1e-12); }
    // 大小格子的集合：只留下标，后面算 mean(|noise|/count)
    let sb = 0, nb = 0, ss = 0, ns = 0;
    for (let k = 0; k < cnt.length; k++) {
      if (cnt[k] >= this.BIG) { sb += Math.abs(noise[k]) / cnt[k]; nb++; }
      else if (cnt[k] >= 1 && cnt[k] <= this.SMALL_MAX) { ss += Math.abs(noise[k]) / cnt[k]; ns++; }
    }
    this._m = { traj, N, T, cnt, noise, nb, ns, kb: nb ? sb / nb : 0, ks: ns ? ss / ns : 0, nCells: cnt.reduce((a, v) => a + (v >= 1 ? 1 : 0), 0) };
    return this._m;
  },

  // 唯一识别比例：随机抽 n 个（时刻，地点），多次平均；也返回“和他一样的人”的中位数
  ident(n, sf, th) {
    const key = [n, sf, th].join("|");
    this._i = this._i || new Map();
    if (this._i.has(key)) return this._i.get(key);
    const m = this.city(), N = m.N, T = m.T, Tc = Math.floor(T / th);
    const g = this.rng(919 + n * 31 + sf * 7 + th * 3);
    let uniq = 0, tot = 0; const sizes = [];
    for (let tr = 0; tr < this.TRIALS; tr++) {
      const cols = [], seen = new Set();
      while (cols.length < Math.min(n, Tc)) { const c = Math.floor(g() * Tc); if (!seen.has(c)) { seen.add(c); cols.push(c * th); } }
      const keys = new Float64Array(N), cntMap = new Map();
      for (let i = 0; i < N; i++) {
        let h1 = 2166136261 >>> 0, h2 = 5381 >>> 0;
        for (let j = 0; j < cols.length; j++) {
          const v = Math.floor(m.traj[i * T + cols[j]] / sf) + 1;
          h1 = Math.imul(h1 ^ v, 16777619) >>> 0;
          h2 = (Math.imul(h2, 33) + v + j * 977) >>> 0;
        }
        const k = (h1 >>> 6) * 134217728 + (h2 >>> 5);      // 26 位 + 27 位，合成 53 位以内的整数键
        keys[i] = k; cntMap.set(k, (cntMap.get(k) || 0) + 1);
      }
      const sz = new Int32Array(N);
      for (let i = 0; i < N; i++) { const c = cntMap.get(keys[i]); sz[i] = c; if (c === 1) uniq++; }
      tot += N;
      const sorted = Array.from(sz).sort((a, b) => a - b);
      sizes.push(sorted[Math.floor(N / 2)]);
    }
    sizes.sort((a, b) => a - b);
    const out = { n, sf, th, frac: uniq / tot, med: sizes[Math.floor(sizes.length / 2)] };
    this._i.set(key, out);
    return out;
  },
  // 差分隐私：噪声尺度 = 敏感度 / ε；相对误差 = 尺度 × mean(|标准拉普拉斯| / 人数)
  dp(eps, prot) {
    const m = this.city(), sens = prot === 2 ? m.T : 1, scale = sens / eps;
    return { eps, sens, scale, big: scale * m.kb, small: scale * m.ks };
  },
  cur(api) {
    return { n: Math.round(api.p.npts), sf: Math.round(api.p.space), th: Math.round(api.p.time),
             lg: Math.round(api.p.lgeps * 10) / 10, prot: Math.round(api.p.prot) };
  },
  NGRID: [1, 2, 3, 4, 6, 8, 12, 16, 24, 32],
  EGRID: [-1.3, -1, -0.7, -0.4, -0.1, 0.2, 0.5, 0.8, 1.1, 1.3],

  reset(api, s) { },
  update(dt, api, s) { api.stop(); },

  readouts(api, s) {
    const q = this.cur(api);
    if (api.scene === "ident") {
      const r = this.ident(q.n, q.sf, q.th), r0 = this.ident(q.n, 1, 1);
      if (q.n === 4 && q.sf === 1 && q.th === 1) api.done("k4");
      if (q.n === 12 && q.sf === 1 && q.th === 1) api.done("k12");
      if (q.n === 4 && q.sf === 8 && q.th === 1) api.done("space");
      if (q.n === 4 && q.sf === 1 && q.th === 6) api.done("time");
      return [[["已知点数", "known points"], String(q.n)],
              [["分辨率：空间并格 × 时间并格", "resolution: space merge x time merge"], "×" + q.sf + api.T("（", " (") + Math.round(this.NC / q.sf) + api.T(" 格）× 每 ", " cells) x one point per ") + q.th + api.T(" 小时留 1 点", " h")],
              [["唯一识别比例", "uniquely identified"], (r.frac * 100).toFixed(1) + "%"],
              [["原始分辨率下的唯一比例", "unique share at full resolution"], (r0.frac * 100).toFixed(1) + "%"],
              [["降分辨率少了几个百分点", "percentage points removed by coarsening"], ((r0.frac - r.frac) * 100).toFixed(1)],
              [["和他一样的人（中位数）", "people like him (median)"], String(r.med) + api.T(" 人", "")],
              [["原始分辨率下的中位数", "median at full resolution"], String(r0.med) + api.T(" 人", "")],
              [["中位数涨了几倍", "median grew by a factor of"], (r.med / Math.max(r0.med, 1)).toFixed(0)],
              [["满足 k=2 的人占比（和他一样的至少还有 1 人）", "people satisfying k = 2 (at least one look-alike)"], (100 - r.frac * 100).toFixed(1) + "%"]];
    }
    const d = this.dp(Math.pow(10, q.lg), q.prot), m = this.city();
    if (Math.abs(q.lg) < 0.05 && q.prot === 1) api.done("dp1");
    if (Math.abs(q.lg) < 0.05 && q.prot === 2) api.done("dpT");
    return [[["ε", "epsilon"], d.eps.toFixed(2)],
            [["保护对象（敏感度）", "protects (sensitivity)"], api.T(q.prot === 2 ? "一个人的全部点（" + d.sens + "）" : "一条记录（1）", q.prot === 2 ? "a person's whole track (" + d.sens + ")" : "one record (1)")],
            [["噪声尺度（人）", "noise scale (people)"], d.scale.toFixed(d.scale < 10 ? 2 : 0)],
            [["大格子（≥ 500 人）相对误差", "large cells (>= 500) relative error"], (d.big * 100).toFixed(d.big < 0.01 ? 3 : 1) + "%"],
            [["小格子（1—10 人）相对误差", "small cells (1-10) relative error"], (d.small * 100).toFixed(d.small < 1 ? 1 : 0) + "%"],
            [["小 ÷ 大", "small / large"], (d.small / d.big).toFixed(0) + api.T(" 倍（", "x (") + Math.log10(d.small / d.big).toFixed(1) + api.T(" 个数量级）", " orders of magnitude)")],
            [["格子-小时个数（大 / 小）", "cell-hours (large / small)"], m.nb + " / " + m.ns],
            [["大格子这一档能用吗（误差 < 10%）", "usable at large cells (error < 10%)"], api.T(d.big < 0.1 ? "能" : "不能", d.big < 0.1 ? "yes" : "no")]];
  },

  draw(api, s) {
    const { w, h } = api, q = this.cur(api), m = this.city();
    const top = 56, gh = Math.max(150, h - top - 50);
    if (api.scene === "ident") {
      const rows = this.NGRID.map((n) => ({ a: this.ident(n, 1, 1), b: this.ident(n, q.sf, q.th) }));
      const cur = this.ident(q.n, q.sf, q.th);
      const g = api.graph({ x: 58, y: top, w: w - 108, h: gh, xmin: 0, xmax: 33, ymin: 0, ymax: 105,
                            xlabel: api.T("已知点数 n（随机抽取）", "known points n (random)"),
                            ylabel: api.T("唯一识别比例（%）", "uniquely identified (%)") }).axes();
      g.pts(rows.map((r) => [r.a.n, r.a.frac * 100]), api.css("--blue"), 2.4, [6, 4]);
      g.pts(rows.map((r) => [r.b.n, r.b.frac * 100]), api.css("--blue"), 2.8);
      g.dots(rows.map((r) => [r.b.n, r.b.frac * 100]), api.css("--blue"), 3);
      g.vline(q.n, api.css("--muted"));
      g.point(q.n, cur.frac * 100, api.css("--amber"), (cur.frac * 100).toFixed(1) + "%");
      g.text(api.T("虚线：原始分辨率（400 格、每小时一点）　实线：当前分辨率 空间 ×" + q.sf + "、时间 ×" + q.th,
                   "dashed: full resolution (400 cells, hourly); solid: current space x" + q.sf + ", time x" + q.th),
             0.8, 100, api.css("--ink"), 13);
      api.label(api.T(`当前：已知 ${q.n} 个点，唯一识别 ${(cur.frac * 100).toFixed(1)}%，和他一样的人中位数 ${cur.med}`,
                      `now: ${q.n} points, ${(cur.frac * 100).toFixed(1)}% unique, median ${cur.med} people like him`), 58, top - 32, api.css("--ink"), 13);
    } else {
      const lg = (v) => Math.log10(Math.max(v, 1e-6));
      const rows = this.EGRID.map((e) => this.dp(Math.pow(10, e), q.prot));
      const g = api.graph({ x: 58, y: top, w: w - 108, h: gh, xmin: -1.4, xmax: 1.4, ymin: -4.5, ymax: 1.5,
                            xlabel: api.T("lg ε（越往左保护越强）", "lg epsilon (further left = stronger protection)"),
                            ylabel: api.T("lg 相对误差　红：小格子　绿：大格子", "lg relative error: red small cells, green large cells") }).axes();
      g.pts(rows.map((d, i) => [this.EGRID[i], lg(d.small)]), api.css("--red"), 2.8);
      g.dots(rows.map((d, i) => [this.EGRID[i], lg(d.small)]), api.css("--red"), 3);
      g.pts(rows.map((d, i) => [this.EGRID[i], lg(d.big)]), api.css("--green"), 2.8);
      g.dots(rows.map((d, i) => [this.EGRID[i], lg(d.big)]), api.css("--green"), 3);
      g.hline(-1, api.css("--muted"));
      g.vline(q.lg, api.css("--muted"));
      const d = this.dp(Math.pow(10, q.lg), q.prot);
      g.point(q.lg, lg(d.small), api.css("--red"), (d.small * 100).toFixed(d.small < 1 ? 1 : 0) + "%");
      g.point(q.lg, lg(d.big), api.css("--green"), (d.big * 100).toFixed(d.big < 0.01 ? 3 : 1) + "%");
      g.text(api.T("灰横线：相对误差 10%。红绿两线平行，差约 2.6 个数量级（保护一条记录时）", "grey line: 10% relative error. The two lines run parallel, about 2.6 orders apart (when protecting one record)"),
             -1.35, 1.3, api.css("--ink"), 13);
      api.label(api.T(`当前：ε = ${d.eps.toFixed(2)}，保护${q.prot === 2 ? "一个人的全部点" : "一条记录"}，噪声尺度 ${d.scale.toFixed(d.scale < 10 ? 2 : 0)} 人`,
                      `now: epsilon ${d.eps.toFixed(2)}, protecting ${q.prot === 2 ? "a person's whole track" : "one record"}, noise scale ${d.scale.toFixed(d.scale < 10 ? 2 : 0)}`), 58, top - 32, api.css("--ink"), 13);
    }
  },
});
