// 实验 28.3 反馈回路跑几轮：推荐系统自己制造自己的训练数据（配 28.3 节）。
//   rounds ：拖轮数——不加探索时覆盖率一路降、曝光基尼系数一路升，而一门开局没被曝光的
//            好课**从第 1 轮起就钉住不动**（不是慢慢下沉，是从来没进过这场比赛）；
//   explore：拖探索比例——留一部分位置随机探索能把它拉前几十名，**代价是总学完数少一截**。
// 与 code/ex28_3.py 同一套口径：同一个合成课程平台（600 用户 / 200 课 / 8 主题，质量与标题
// 吸引力独立抽样）、同一个日志策略攒 4 轮开局日志、同一个手写交替最小二乘（d=16）每轮重训、
// 学完数据延迟几轮才看得到所以再训练一直只用点击；被盯的那一门是“开局一次曝光都没有、
// 而平均学完概率最高”的那一门。全部是合成数据与显式假设，不印任何平台的内部指标。
// 随机数用 mulberry32（第 198 轮定）。
WQ.lab({
  title: ["实验 28.3 反馈回路：它自己制造自己的训练数据",
          "Lab 28.3 The feedback loop: a recommender makes its own training data"],
  goal: ["第一个场景把轮数从 1 拖到 8，看三件事一起动：全平台覆盖率往下走、曝光基尼系数往上走，而那门被盯住的好课——真实质量排在全平台前十——的排名**一动不动**。请特别留意它不是“慢慢下沉”：没有点击记录的课，模型给它的向量一直是零附近的初值，它从第 1 轮起就在底部，连下沉的余地都没有。第二个场景把探索比例从 0 拖到 0.5：20% 的随机探索能把它拉前几十名、覆盖率拉满，**代价是八轮总学完数少了近一成**。做完要能回答两件事：你们的回路里有没有这种“从来没进过比赛”的东西；以及探索要花的那一笔钱该写在哪一行报表上。",
         "In the first scene drag the number of rounds from 1 to 8 and watch three things move together: catalogue coverage falls, the exposure Gini rises, and the rank of one particular course — among the ten best on the platform by true quality — does not move at all. Note that it is not sinking slowly: with no clicks, the model keeps its vector at its initial value, so it starts at the bottom and has nowhere to sink to. In the second scene drag the exploration share from 0 to 0.5: twenty percent of random exploration lifts it by dozens of places and fills coverage, at the cost of nearly a tenth of the eight rounds' completions. You should be able to say whether your own loop contains anything that never entered the contest, and on which line of the report exploration's bill belongs."],
  scenes: [
    { id: "rounds", name: ["跑几轮回路", "Run the loop"],
      problem: { title: ["问题：推荐系统训练用的数据，是谁发下去的",
                         "Problem: who handed out the data the recommender trains on?"],
                 text: ["平台上线以后每周都做同一件事：用上周的点击重训模型，再按新模型推一轮，收这一轮的点击，下周再训。听上去很正常，可这里有一个圈：**模型只看得见它自己推过的东西**。没推出去的课一条记录都没有，下一轮它还是推不出去。这个场景让你把这个圈跑 1 到 8 轮，三个数一起看：这一轮的全平台覆盖率、累计曝光的基尼系数，以及那门好课在模型心里排第几。它真实质量排在全平台前十，开局一次曝光都没有。",
                        "Every week the platform does the same thing: retrain on last week's clicks, serve a round with the new model, collect this week's clicks, retrain next week. It sounds unremarkable, but there is a circle in it: the model can only see what it has already served. A course that was never served has no record, so it is not served next time either. Run that circle for one to eight rounds and watch three numbers: this round's catalogue coverage, the Gini of cumulative exposure, and where one particular course stands in the model's ranking. It is among the ten best on the platform by true quality, and it was never exposed at the start."] } },
    { id: "explore", name: ["留多少位置给探索", "How much room for exploration"],
      problem: { title: ["问题：要它动，得花多少钱", "Problem: what does it cost to make it move?"],
                 text: ["既然问题出在“没数据”，办法就是花钱买数据：每一轮把榜尾的一部分位置让出来，随机推几门课，不管模型怎么想。这个场景让你拖这个比例。往好处说：覆盖率能拉满，基尼系数能压下来，那门好课也终于动了。往坏处说：这些位置本来可以放模型认为最好的课，**换出去的是实实在在的学完数**。随机探索还是最笨的那一种探索——它把位置平均撒给所有课，包括大量确实不好的课。把两边都记下来，这一笔账才算完。",
                        "If the trouble is missing data, the remedy is to buy data: each round give up some of the tail slots to random items, whatever the model thinks. Drag that share here. The good news: coverage fills up, the Gini comes down, and the good course finally moves. The bad news: those slots would otherwise have held what the model rates highest, and what is traded away is real completions. Random exploration is also the dumbest kind — it spreads slots evenly over every course, including the many that really are bad. Record both sides; only then is the account complete."] } },
  ],
  params: [
    { id: "ex", name: ["探索比例（榜尾留给随机课的位置）", "exploration share (tail slots given to random items)"], min: 0, max: 0.5, step: 0.1, value: 0, digits: 2 },
    { id: "rounds", name: ["跑几轮回路", "rounds of the loop"], min: 1, max: 8, step: 1, value: 8, digits: 0 },
    { id: "k", name: ["曝光位数（每人每轮推几条）", "slots per user per round"], min: 5, max: 20, step: 5, value: 10, digits: 0 },
  ],
  legend: [{ color: "var(--amber)", name: ["全平台覆盖率", "catalogue coverage"] },
           { color: "var(--red)", name: ["曝光基尼系数（越大越不平均）", "exposure Gini (higher = less even)"] },
           { color: "var(--blue)", name: ["那门好课的排名（越低越靠前）", "the good course's rank (lower = better)"] },
           { color: "var(--green)", name: ["总学完数（相对不探索）", "total completions, relative to no exploration"] },
           { color: "var(--muted)", name: ["当前这一档", "where you are now"] }],
  tasks: [
    { id: "first", text: ["第一个场景，探索比例 0、轮数拖到 1：记下第 1 轮的覆盖率、基尼系数，以及那门好课的排名。这是基准。",
                          "In the first scene with no exploration, set the rounds to 1 and record coverage, the Gini and the good course's rank. This is the baseline."],
      demo: { scene: "rounds", set: { ex: 0, rounds: 1, k: 10 }, press: [] } },
    { id: "stuck", need: ["rounds"], text: ["轮数拖到 8：覆盖率降了多少、基尼系数升了多少？再看那门好课的排名——**8 轮一共动了几名**？它是慢慢下沉，还是一开始就在底部？",
                          "Drag the rounds to 8: how far has coverage fallen and the Gini risen? Now read the good course's rank — how many places did it move in eight rounds? Is it sinking, or was it at the bottom all along?"],
      demo: { scene: "rounds", set: { ex: 0, rounds: 8, k: 10 }, press: [] } },
    { id: "slots", text: ["探索还是 0，把曝光位数从 10 加到 20 条：位置多一倍，覆盖率不再往下走了吗？那门好课动了吗？多给位置能不能代替探索？",
                          "Still with no exploration, raise the slots from 10 to 20: with twice the room, does coverage stop falling, and does the good course move? Can more slots stand in for exploration?"],
      demo: { scene: "rounds", set: { ex: 0, rounds: 8, k: 20 }, press: [] } },
    { id: "explore2", text: ["切到第二个场景，探索比例拖到 0.20、轮数 8：那门好课被拉前了几名？覆盖率与基尼系数各变成多少？**总学完数比不探索少了百分之几**？",
                             "Switch to the second scene, set the exploration share to 0.20 over eight rounds: how many places does the good course gain, what do coverage and the Gini become, and how many percent of completions are lost against no exploration?"],
      demo: { scene: "explore", set: { ex: 0.2, rounds: 8, k: 10 }, press: [] } },
    { id: "toomuch", text: ["把探索比例拖到 0.50：排名还能再前吗？学完数又少了多少？按这条曲线，你会把探索比例定在哪一档，理由是什么？",
                            "Drag the exploration share to 0.50: does the rank improve further, and how many more completions are lost? Where on this curve would you set the share, and why?"],
      demo: { scene: "explore", set: { ex: 0.5, rounds: 8, k: 10 }, press: [] } },
  ],
  think: ["回到你们自己的系统：有没有一类东西，从上线那天起就**一次都没被推出去过**？它们在你们的报表上是看不见的——报表只统计被推出去的东西的表现。要把它们找出来，你得先量一个平时不量的数：这一周有多少比例的目录**一次曝光都没有**。",
          "Back in your own system: is there a class of items that has never once been served since launch? They are invisible on your dashboards, because a dashboard reports the performance of what was served. To find them you must measure something you probably do not measure: what share of the catalogue got zero impressions this week."],

  // ---------------- 平台与回路的显式假设（与 code/_ch28.py、code/ex28_3.py 相同）
  NU: 600, NI: 200, NT: 8, WARM: 4, MAXR: 8, D: 16, REG: 0.08, ALPHA: 18, ITERS: 6, SEED: 4,
  EXPL: [0, 0.1, 0.2, 0.3, 0.5],
  CB: -1.60, CA: 1.60, CM: 4.20, PD: 0.55,          // 点击模型
  DB: -0.55, DQ: 3.20, DM: 1.60,                    // 学完模型（不含标题吸引力）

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
  gamma(r, k) {
    if (k < 1) return this.gamma(r, k + 1) * Math.pow(1 - r(), 1 / k);
    const d = k - 1 / 3, c = 1 / Math.sqrt(9 * d);
    for (let guard = 0; guard < 500; guard++) {
      const x = this.normal(r);
      let v = 1 + c * x;
      if (v <= 0) continue;
      v = v * v * v;
      const u = 1 - r();
      if (Math.log(u) < 0.5 * x * x + d - d * v + d * Math.log(v)) return d * v;
    }
    return d;
  },
  beta(r, a, b) { const x = this.gamma(r, a), y = this.gamma(r, b); return x / (x + y); },
  sig(x) { return 1 / (1 + Math.exp(-x)); },

  platform(seed) {
    const r = this.rng(seed + 20281), nU = this.NU, nI = this.NI, nT = this.NT;
    const main = new Int32Array(nI), itemTopic = [];
    for (let i = 0; i < nI; i++) {
      main[i] = Math.floor(r() * nT) % nT;
      const side = (main[i] + 1 + Math.floor(r() * (nT - 1)) % (nT - 1)) % nT;
      const v = new Float64Array(nT); v[main[i]] = 0.78; v[side] = 0.22; itemTopic.push(v);
    }
    const quality = new Float64Array(nI), appeal = new Float64Array(nI);
    for (let i = 0; i < nI; i++) { quality[i] = this.beta(r, 2, 2); appeal[i] = this.beta(r, 2, 2); }
    const pref = [];
    for (let u = 0; u < nU; u++) {
      const g = new Float64Array(nT); let s = 0;
      for (let t = 0; t < nT; t++) { g[t] = this.gamma(r, 0.45); s += g[t]; }
      for (let t = 0; t < nT; t++) g[t] /= s;
      pref.push(g);
    }
    const prior = new Float64Array(nI); let ps = 0;
    for (let i = 0; i < nI; i++) { prior[i] = Math.exp(0.90 * this.normal(r)); ps += prior[i]; }
    for (let i = 0; i < nI; i++) prior[i] /= ps;
    const match = []; let mmax = 0;
    for (let u = 0; u < nU; u++) {
      const row = new Float64Array(nI), pf = pref[u];
      for (let i = 0; i < nI; i++) {
        let s = 0; const it = itemTopic[i];
        for (let t = 0; t < nT; t++) s += pf[t] * it[t];
        row[i] = s; if (s > mmax) mmax = s;
      }
      match.push(row);
    }
    let msum = 0;
    for (let u = 0; u < nU; u++) { const row = match[u]; for (let i = 0; i < nI; i++) { row[i] /= mmax; msum += row[i]; } }
    const mm = msum / (nU * nI);
    const pClick = [], pDone = [];
    for (let u = 0; u < nU; u++) {
      const c = new Float64Array(nI), d = new Float64Array(nI), m = match[u];
      for (let i = 0; i < nI; i++) {
        c[i] = this.sig(this.CB + this.CA * appeal[i] + this.CM * (m[i] - mm));
        d[i] = this.sig(this.DB + this.DQ * (quality[i] - 0.5) + this.DM * (m[i] - mm));
      }
      pClick.push(c); pDone.push(d);
    }
    return { nU, nI, nT, main, quality, appeal, prior, match, pClick, pDone };
  },
  posBias(k) { const p = new Float64Array(k); for (let j = 0; j < k; j++) p[j] = 1 / Math.pow(1 + j, this.PD); return p; },
  // 取分最高的 k 个（部分选择，比整排快；k 很小）
  topk(score, k, nI) {
    const idx = new Int32Array(k).fill(-1), val = new Float64Array(k).fill(-Infinity);
    for (let i = 0; i < nI; i++) {
      const v = score[i];
      if (v <= val[k - 1]) continue;
      let j = k - 1;
      while (j > 0 && val[j - 1] < v) { val[j] = val[j - 1]; idx[j] = idx[j - 1]; j--; }
      val[j] = v; idx[j] = i;
    }
    return Array.from(idx);
  },
  // 开局的历史：上一版策略（曝光势能 + 弱个性化 + 随机）跑几轮攒出来的日志
  buildLog(P, rounds, k, seed) {
    const r = this.rng(seed + 40817);
    const R = []; for (let u = 0; u < P.nU; u++) R.push(new Map());
    const E = new Float64Array(P.nI), base = new Float64Array(P.nI), pb = this.posBias(k);
    for (let i = 0; i < P.nI; i++) base[i] = 0.9 * Math.log(P.prior[i] + 1e-12);
    for (let t = 0; t < rounds; t++) {
      const lists = [];
      for (let u = 0; u < P.nU; u++) {
        const s = new Float64Array(P.nI);
        for (let i = 0; i < P.nI; i++) s[i] = base[i] + 3.0 * P.match[u][i] + 1.1 * this.normal(r);
        lists.push(this.topk(s, k, P.nI));
      }
      for (let u = 0; u < P.nU; u++) {
        for (let j = 0; j < k; j++) {
          const i = lists[u][j]; E[i] += 1;
          if (r() < P.pClick[u][i] * pb[j]) { R[u].set(i, (R[u].get(i) || 0) + 1); r(); } else r();
        }
      }
    }
    return { R, E };
  },
  solve(A, b, d) {
    const M = A.slice(), x = b.slice();
    for (let c = 0; c < d; c++) {
      let p = c;
      for (let rr = c + 1; rr < d; rr++) if (Math.abs(M[rr * d + c]) > Math.abs(M[p * d + c])) p = rr;
      if (p !== c) {
        for (let j = 0; j < d; j++) { const t = M[c * d + j]; M[c * d + j] = M[p * d + j]; M[p * d + j] = t; }
        const t = x[c]; x[c] = x[p]; x[p] = t;
      }
      const piv = M[c * d + c] || 1e-12;
      for (let rr = c + 1; rr < d; rr++) {
        const f = M[rr * d + c] / piv;
        if (!f) continue;
        for (let j = c; j < d; j++) M[rr * d + j] -= f * M[c * d + j];
        x[rr] -= f * x[c];
      }
    }
    for (let c = d - 1; c >= 0; c--) { let s = x[c]; for (let j = c + 1; j < d; j++) s -= M[c * d + j] * x[j]; x[c] = s / (M[c * d + c] || 1e-12); }
    return x;
  },
  // 隐式反馈的矩阵分解，交替最小二乘（手写，与算例同一套）。没有任何交互的课拿到的是零向量
  als(R, seed) {
    const d = this.D, reg = this.REG, al = this.ALPHA, nU = this.NU, nI = this.NI, g = this.rng(seed + 991);
    const U = [], V = [];
    for (let u = 0; u < nU; u++) { const v = new Float64Array(d); for (let j = 0; j < d; j++) v[j] = 0.08 * this.normal(g); U.push(v); }
    for (let i = 0; i < nI; i++) { const v = new Float64Array(d); for (let j = 0; j < d; j++) v[j] = 0.08 * this.normal(g); V.push(v); }
    const rows = [], cols = [];
    for (let i = 0; i < nI; i++) cols.push([]);
    for (let u = 0; u < nU; u++) { const arr = [...R[u].entries()]; rows.push(arr); for (const e of arr) cols[e[0]].push([u, e[1]]); }
    for (let it = 0; it < this.ITERS; it++) {
      const VtV = new Float64Array(d * d);
      for (let i = 0; i < nI; i++) { const v = V[i]; for (let a = 0; a < d; a++) for (let b = 0; b < d; b++) VtV[a * d + b] += v[a] * v[b]; }
      for (let u = 0; u < nU; u++) {
        const arr = rows[u];
        if (!arr.length) { U[u].fill(0); continue; }
        const A = VtV.slice(), bv = new Float64Array(d);
        for (let a = 0; a < d; a++) A[a * d + a] += reg;
        for (const e of arr) {
          const v = V[e[0]], w = al * e[1], cc = 1 + al * e[1];
          for (let a = 0; a < d; a++) { const va = v[a]; bv[a] += cc * va; for (let b = 0; b < d; b++) A[a * d + b] += w * va * v[b]; }
        }
        U[u] = this.solve(A, bv, d);
      }
      const UtU = new Float64Array(d * d);
      for (let u = 0; u < nU; u++) { const v = U[u]; for (let a = 0; a < d; a++) for (let b = 0; b < d; b++) UtU[a * d + b] += v[a] * v[b]; }
      for (let i = 0; i < nI; i++) {
        const arr = cols[i];
        if (!arr.length) { V[i].fill(0); continue; }        // 一条点击记录都没有的课：零向量，所有人看它都是同一个分
        const A = UtU.slice(), bv = new Float64Array(d);
        for (let a = 0; a < d; a++) A[a * d + a] += reg;
        for (const e of arr) {
          const v = U[e[0]], w = al * e[1], cc = 1 + al * e[1];
          for (let a = 0; a < d; a++) { const va = v[a]; bv[a] += cc * va; for (let b = 0; b < d; b++) A[a * d + b] += w * va * v[b]; }
        }
        V[i] = this.solve(A, bv, d);
      }
    }
    return { U, V };
  },
  gini(c) {
    const x = Array.from(c).sort((a, b) => a - b), n = x.length;
    let s = 0; for (const v of x) s += v;
    if (s <= 0) return 0;
    let acc = 0; for (let i = 0; i < n; i++) acc += (2 * (i + 1) - n - 1) * x[i];
    return acc / (n * s);
  },

  // ---------------- 开局：平台、4 轮历史日志、挑出被盯的那一门
  prep(k) {
    this._p = this._p || new Map();
    if (this._p.has(k)) return this._p.get(k);
    const P = this.platform(this.SEED);
    const warm = this.buildLog(P, this.WARM, k, this.SEED);
    const never = [];
    for (let i = 0; i < this.NI; i++) if (warm.E[i] === 0) never.push(i);
    let watch = 0, best = -1;
    for (const i of never) {
      let s = 0;
      for (let u = 0; u < this.NU; u++) s += P.pDone[u][i];
      s /= this.NU;
      if (s > best) { best = s; watch = i; }
    }
    if (!never.length) {                      // 开局就人人有份时，退而取曝光最少的那一门
      let lo = Infinity;
      for (let i = 0; i < this.NI; i++) if (warm.E[i] < lo) { lo = warm.E[i]; watch = i; }
      best = 0;
      for (let u = 0; u < this.NU; u++) best += P.pDone[u][watch] / this.NU;
    }
    let qrank = 1;
    for (let i = 0; i < this.NI; i++) if (P.quality[i] > P.quality[watch]) qrank++;
    const out = { P, warm, watch, never: never.length, qrank, quality: P.quality[watch], meanDone: best,
                  warmCov: 1 - never.length / this.NI, warmGini: this.gini(warm.E) };
    this._p.set(k, out);
    return out;
  },
  // 跑满 MAXR 轮“推荐 → 曝光 → 收数据 → 再训练”，逐轮记账（轮数滑块只是切这条曲线）
  loop(explore, k) {
    const key = [explore, k].join("|");
    this._l = this._l || new Map();
    if (this._l.has(key)) return this._l.get(key);
    const pr = this.prep(k), P = pr.P, pb = this.posBias(k);
    const r = this.rng(this.SEED + 60221);
    const R = pr.warm.R.map((m) => new Map(m));
    const E = Float64Array.from(pr.warm.E);
    const nExp = Math.max(1, Math.round(explore * k));
    const rec = { cov: [], gini: [], rank: [], ctr: [], dones: [], cum: [] };
    let cum = 0;
    for (let t = 0; t < this.MAXR; t++) {
      const m = this.als(R, this.SEED + t);
      const S = [];
      for (let u = 0; u < this.NU; u++) {
        const s = new Float64Array(this.NI), uu = m.U[u];
        for (let i = 0; i < this.NI; i++) { const v = m.V[i]; let x = 0; for (let j = 0; j < this.D; j++) x += uu[j] * v[j]; s[i] = x; }
        S.push(s);
      }
      const lists = S.map((s) => this.topk(s, k, this.NI));
      if (explore > 0) for (let u = 0; u < this.NU; u++) for (let j = k - nExp; j < k; j++) lists[u][j] = Math.floor(r() * this.NI) % this.NI;
      let nc = 0, nd = 0;
      const seen = new Set();
      for (let u = 0; u < this.NU; u++) {
        for (let j = 0; j < k; j++) {
          const i = lists[u][j]; E[i] += 1; seen.add(i);
          if (r() < P.pClick[u][i] * pb[j]) { nc++; R[u].set(i, (R[u].get(i) || 0) + 1); if (r() < P.pDone[u][i]) nd++; } else r();
        }
      }
      const ms = new Float64Array(this.NI);
      for (let u = 0; u < this.NU; u++) for (let i = 0; i < this.NI; i++) ms[i] += S[u][i];
      let rk = 1;
      for (let i = 0; i < this.NI; i++) if (ms[i] > ms[pr.watch]) rk++;
      cum += nd;
      rec.cov.push(seen.size / this.NI);
      rec.gini.push(this.gini(E));
      rec.rank.push(rk);
      rec.ctr.push(nc / (this.NU * k));
      rec.dones.push(nd);
      rec.cum.push(cum);
    }
    rec.exposure = E;
    this._l.set(key, rec);
    return rec;
  },
  snapEx(v) { let b = this.EXPL[0]; for (const e of this.EXPL) if (Math.abs(e - v) < Math.abs(b - v)) b = e; return b; },
  cur(api) {
    return { ex: this.snapEx(api.p.ex), rounds: Math.round(api.p.rounds), k: Math.round(api.p.k / 5) * 5 };
  },

  reset(api, s) { },
  update(dt, api, s) { api.stop(); },

  readouts(api, s) {
    const q = this.cur(api), pr = this.prep(q.k), rec = this.loop(q.ex, q.k), zero = this.loop(0, q.k);
    const t = q.rounds - 1;
    const moved = rec.rank[t] - rec.rank[0];
    const costPct = (rec.cum[t] / zero.cum[t] - 1) * 100;
    if (api.scene === "rounds") {
      if (q.ex < 0.05 && q.rounds <= 1) api.done("first");
      if (q.ex < 0.05 && q.rounds >= 8) api.done("stuck");
      if (q.ex < 0.05 && q.rounds >= 8 && q.k >= 20) api.done("slots");
    } else {
      if (q.rounds >= 8 && Math.abs(q.ex - 0.2) < 1e-9) api.done("explore2");
      if (q.ex >= 0.5) api.done("toomuch");
    }
    return [[["跑到第几轮", "round"], q.rounds + " / " + this.MAXR],
            [["这一轮的全平台覆盖率", "coverage this round"],
             rec.cov[t].toFixed(3) + "　" + ((rec.cov[t] / rec.cov[0] - 1) * 100).toFixed(0) + "%"],
            [["累计曝光的基尼系数", "cumulative exposure Gini"],
             rec.gini[t].toFixed(3) + "　" + (rec.gini[t] - rec.gini[0] >= 0 ? "+" : "") + (rec.gini[t] - rec.gini[0]).toFixed(3)],
            [["那门好课的排名", "the good course's rank"], rec.rank[t] + " / " + this.NI],
            [["它的真实质量排第几", "its rank by true quality"], pr.qrank + " / " + this.NI],
            [["这几轮里它一共动了几名", "places it moved over these rounds"],
             (moved === 0 ? api.T("一名都没动", "none at all") : (moved > 0 ? api.T("下沉 ", "down ") : api.T("上浮 ", "up ")) + Math.abs(moved) + api.T(" 名", ""))],
            [["累计学完数", "completions so far"], rec.cum[t] + "　" + (costPct >= 0 ? "+" : "") + costPct.toFixed(1) + "%"],
            [["这一轮的点击率", "click rate this round"], rec.ctr[t].toFixed(4)]];
  },

  draw(api, s) {
    const { w, h } = api, q = this.cur(api), pr = this.prep(q.k), rec = this.loop(q.ex, q.k);
    const t = q.rounds - 1;
    // 上图：200 门课的累计曝光，一门一条竖线；那门好课标红
    const gx = 56, gy = 34, gw = w - 112, gh = 54;
    let emax = 1;
    for (const v of rec.exposure) if (v > emax) emax = v;
    const bw = gw / this.NI;
    api.label(api.T("每门课到这一轮为止拿到的累计曝光（红 = 被盯的那一门好课）",
                    "cumulative exposure per course up to this round (red = the course we are watching)"),
              gx, gy - 12, api.css("--ink"), 13);
    api.rect(gx, gy, gw, gh, null, api.css("--grid"));
    for (let i = 0; i < this.NI; i++) {
      const hh = Math.max(1, (rec.exposure[i] / emax) * gh);
      api.rect(gx + i * bw, gy + gh - hh, Math.max(1, bw - 0.4), hh,
               i === pr.watch ? api.css("--red") : api.css("--blue"));
    }
    api.label(api.T(`开局一次曝光都没有的课有 ${pr.never} 门；盯住其中真实质量最好的那一门（全平台第 ${pr.qrank} 名）`,
                    `${pr.never} courses were never exposed at the start; we watch the best of them (rank ${pr.qrank} by true quality)`),
              gx, gy + gh + 18, api.css("--muted"), 13);
    // 下图
    const top = gy + gh + 36, ghh = Math.max(130, h - top - 46);
    if (api.scene === "rounds") {
      const xs = [];
      for (let i = 1; i <= this.MAXR; i++) xs.push(i);
      const g = api.graph({ x: 58, y: top, w: w - 108, h: ghh, xmin: 0.6, xmax: this.MAXR + 0.4, ymin: 0, ymax: 1.14,
                            xlabel: api.T("第几轮“推荐 → 曝光 → 收数据 → 再训练”", "round of serve, log, retrain"),
                            ylabel: api.T("黄：覆盖率　红：基尼系数　蓝：那门好课的排名 ÷ 200",
                                          "amber: coverage, red: Gini, blue: the course's rank ÷ 200") }).axes();
      g.pts(xs.map((x, i) => [x, rec.cov[i]]), api.css("--amber"), 2.8);
      g.dots(xs.map((x, i) => [x, rec.cov[i]]), api.css("--amber"), 3);
      g.pts(xs.map((x, i) => [x, rec.gini[i]]), api.css("--red"), 2.2);
      g.pts(xs.map((x, i) => [x, rec.rank[i] / this.NI]), api.css("--blue"), 2.8);
      g.dots(xs.map((x, i) => [x, rec.rank[i] / this.NI]), api.css("--blue"), 3);
      g.hline(pr.qrank / this.NI, api.css("--green"));
      g.vline(q.rounds, api.css("--muted"));
      g.text(api.T("绿线：它的真实质量该排的位置。蓝线从第 1 轮起就贴着底，不是慢慢沉下去的",
                   "green: where its true quality would put it; the blue line sits at the bottom from round one"),
             0.8, 1.08, api.css("--ink"), 13);
      return;
    }
    const zero = this.loop(0, q.k);
    const rows = this.EXPL.map((e) => {
      const r = this.loop(e, q.k);
      return { e, cov: r.cov[t], gini: r.gini[t], rank: r.rank[t], rel: r.cum[t] / zero.cum[t] };
    });
    const g = api.graph({ x: 58, y: top, w: w - 108, h: ghh, xmin: -0.03, xmax: 0.53, ymin: 0, ymax: 1.14,
                          xlabel: api.T("探索比例（榜尾留给随机课的位置）", "exploration share"),
                          ylabel: api.T("黄：覆盖率　红：基尼系数　蓝：排名 ÷ 200　绿：学完数 ÷ 不探索时",
                                        "amber: coverage, red: Gini, blue: rank ÷ 200, green: completions ÷ no-exploration") }).axes();
    g.pts(rows.map((r) => [r.e, r.cov]), api.css("--amber"), 2.8);
    g.dots(rows.map((r) => [r.e, r.cov]), api.css("--amber"), 3);
    g.pts(rows.map((r) => [r.e, r.gini]), api.css("--red"), 2.2);
    g.pts(rows.map((r) => [r.e, r.rank / this.NI]), api.css("--blue"), 2.8);
    g.dots(rows.map((r) => [r.e, r.rank / this.NI]), api.css("--blue"), 3);
    g.pts(rows.map((r) => [r.e, r.rel]), api.css("--green"), 2.4, [5, 4]);
    g.hline(1.0, api.css("--green"));
    g.vline(q.ex, api.css("--muted"));
    g.text(api.T("蓝线往下＝那门好课被拉前了；绿线掉到 1 以下的那一截，就是探索的价钱",
                 "the blue line falling means the course moves up; the green line below 1 is the price of exploration"),
           -0.02, 1.08, api.css("--ink"), 13);
  },
});
