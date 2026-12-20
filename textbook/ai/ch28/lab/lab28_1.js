// 实验 28.1 重排：多样性约束的真实代价（配 28.6 节）。
//   cap    ：拖“同一主题最多几条”——榜内多样性真的买到了，点击率也真的降了，
//            可**全平台覆盖率不升反降**，曝光基尼系数还往上走。这是本章最反直觉的一条。
//   demote ：换一种约束，按全局曝光降权（分数 − λ×log(1+历史曝光)）——温和的那几档
//            覆盖率、点击率、学完率**三样同涨**，过了甜点三样一起塌。
// 与 code/ex28_6.py 同一套口径：同一个合成课程平台（600 用户 / 200 课 / 8 主题，质量与
// 标题吸引力独立抽样）、同一个日志策略攒 8 轮历史、同一个手写交替最小二乘（d=8）打分、
// 长候选 40 条、推荐位 10 条、4 个实例取平均；点击只看标题吸引力与主题匹配度，
// 学完只看真实质量与主题匹配度，**学完与标题吸引力无关**。
// 全部是合成数据与显式假设，不取自任何平台，也不印任何平台的内部指标。
// 随机数用 mulberry32（第 198 轮定）。
WQ.lab({
  title: ["实验 28.1 多样性约束到底买到了什么",
          "Lab 28.1 What does a diversity constraint actually buy?"],
  goal: ["先在第一个场景里把“同一主题最多几条”从 10 收到 1：榜内主题数一路涨、点击率一路降——这是预料之中的代价。可是把眼睛挪到第三个数上：**全平台覆盖率不但没升，还降了约一成**，曝光基尼系数反而升到 0.81。原因是“一张榜里主题多”和“全平台露出的课多”根本是两件事：人人都被迫去凑那八个主题，而每个主题里排在最前面的就那么几门课。然后切到第二个场景，换一种约束——按全局曝光降权。λ 拖到 0.5 时覆盖率、点击率、学完率**三样一起涨**（因为排序模型本来就是在一份被流行度压偏的日志上训出来的），再往上拖三样一起塌。做完要能回答两件事：你要买的是榜内多样性还是目录多样性；以及重排参数为什么必须扫，不能拍脑袋定。",
         "In the first scene tighten the cap on items per topic from 10 down to 1: topics per list rise and the click rate falls, exactly as expected. Then look at the third number: catalogue coverage does not rise — it falls by about a tenth, and the exposure Gini climbs to 0.81. 'Many topics in one list' and 'many items shown across the platform' are two different things: every user is forced to fill the same eight topics, and each topic has only a few items at its head. Then switch scenes and try another constraint, a global exposure penalty. At lambda 0.5 coverage, clicks and completions all rise together, because the ranker was trained on a popularity-skewed log in the first place; push further and all three collapse. You should be able to say which kind of diversity you are buying, and why re-ranking parameters must be swept rather than guessed."],
  scenes: [
    { id: "cap", name: ["榜内约束：同一主题最多几条", "In-list cap: items per topic"],
      problem: { title: ["问题：把榜做“杂”一点，平台上露出来的课是不是就多了",
                         "Problem: does a more varied list mean more of the catalogue gets seen?"],
                 text: ["运营提了一条很合理的要求：首页十条不要全是同一个主题。工程上最省事的做法就是加一条硬规矩——同一主题最多 c 条，从长候选里从上往下挑，挑满十条为止。这个场景让你把 c 从 10（等于不约束）一路收到 1，四个数一起看：点击率、学完率、全平台覆盖率、曝光基尼系数。前两个会按你预想的方向走；**后两个不会**。先别急着解释，先把四列数记下来。",
                        "Operations ask for something reasonable: the ten slots on the home page should not all be one topic. The cheapest implementation is a hard rule — at most c items per topic, taken in order from a long candidate list until ten are filled. Drag c from 10 (no constraint) down to 1 and watch four numbers together: click rate, completion rate, catalogue coverage and the exposure Gini. The first two move the way you expect; the last two do not. Record all four columns before trying to explain them."] } },
    { id: "demote", name: ["全局约束：按曝光降权", "Global constraint: penalise exposure"],
      problem: { title: ["问题：换一种约束，还要不要拿点击去换",
                         "Problem: with another constraint, must diversity still be paid for in clicks?"],
                 text: ["这一次不限主题，改成在分数上直接扣一项：分数 − λ×log(1+这门课的历史曝光)，两边都先标准化。λ 就是“多冷的课值得往前提一点”。拖拖看：λ 小的时候覆盖率、点击率、学完率一起往上走——这不是魔法，是因为排序模型本来就是在一份被流行度压偏的日志上训出来的，扣掉一点偏差它反而排得更准。但只有那几档不要钱：λ 再大，所有用户被推去同一批没人看过的冷门课，榜单又变成了同一张，三样一起塌。",
                        "This time there is no topic rule; the score itself is docked: score minus lambda times log(1 + that item's historical exposure), both standardised. Lambda says how much a cold item is worth lifting. At small lambda coverage, clicks and completions rise together — no magic: the ranker was trained on a popularity-skewed log, so removing a little of that bias makes it rank better. Only those few notches are free: push lambda higher and every user is pushed towards the same unseen cold items, the lists become identical again, and all three collapse."] } },
  ],
  params: [
    { id: "cap", name: ["同一主题最多几条（10 = 不约束）", "cap: items per topic (10 = no constraint)"], min: 1, max: 10, step: 1, value: 10, digits: 0 },
    { id: "lam", name: ["曝光降权强度 λ", "exposure penalty λ"], min: 0, max: 2, step: 0.05, value: 0, digits: 2 },
    { id: "k", name: ["榜单长度（推荐位条数）", "list length (slots)"], min: 5, max: 20, step: 5, value: 10, digits: 0 },
  ],
  legend: [{ color: "var(--blue)", name: ["点击率", "click rate"] },
           { color: "var(--green)", name: ["学完率", "completion rate"] },
           { color: "var(--amber)", name: ["全平台覆盖率", "catalogue coverage"] },
           { color: "var(--red)", name: ["曝光基尼系数（越大越不平均）", "exposure Gini (higher = less even)"] },
           { color: "var(--muted)", name: ["当前这一档", "where you are now"] }],
  tasks: [
    { id: "free", text: ["第一个场景，把上限拖到 10（等于不约束）：把点击率、学完率、覆盖率、基尼系数四个数抄下来，这是后面所有比较的基准。",
                         "In the first scene set the cap to 10 (no constraint) and copy down all four numbers: click rate, completion rate, coverage and Gini. Everything later is compared with these."],
      demo: { scene: "cap", set: { cap: 10, lam: 0, k: 10 }, press: [] } },
    { id: "tight", text: ["把上限收到 2：榜上主题数升了多少、点击率降了多少？再看**覆盖率**那一格——它是升了还是降了？基尼系数呢？",
                          "Tighten the cap to 2: how far do topics per list rise and the click rate fall? Now read the coverage box — did it rise or fall? And the Gini?"],
      demo: { scene: "cap", set: { cap: 2, lam: 0, k: 10 }, press: [] } },
    { id: "long", text: ["上限留在 2，把榜单长度拖到 20 条（位置多一倍）：读数里“覆盖率最低的那一档”换到哪个上限上去了？位置加倍以后，收紧约束还是买不到目录多样性吗？",
                         "Keep the cap at 2 and drag the list length to 20, doubling the slots: which cap now has the worst coverage? With twice the room, does tightening the cap buy catalogue diversity yet?"],
      demo: { scene: "cap", set: { cap: 2, lam: 0, k: 20 }, press: [] } },
    { id: "sweet", text: ["切到第二个场景，把 λ 拖到 0.50：覆盖率、点击率、学完率三样各变了百分之几？这一档为什么不要钱？",
                          "Switch to the second scene and set lambda to 0.50: by what percentage do coverage, clicks and completions each move? Why is this notch free?"],
      demo: { scene: "demote", set: { lam: 0.5, cap: 10, k: 10 }, press: [] } },
    { id: "over", text: ["把 λ 拖到 2.00：三个数各塌到多少？榜单又变成了什么样？把“甜点”与“塌掉”之间的那一档也扫一遍，记下兑换率。",
                         "Drag lambda to 2.00: how far do the three numbers fall, and what have the lists become? Sweep the notches between the sweet spot and the collapse and record the exchange rate."],
      demo: { scene: "demote", set: { lam: 2, cap: 10, k: 10 }, press: [] } },
  ],
  think: ["回到你自己的平台：你要买的是“每个用户这一张榜里花样多”，还是“全平台露出来的东西多”？这两件事要用两条不同的约束去买，而且第一条买不到第二条。把你们现在写在需求文档里的那一条拿出来读一遍，它写的是哪一个？",
          "Back on your own platform: do you want variety within each user's list, or more of the catalogue reaching users at all? Those need two different constraints, and the first does not buy the second. Read the line in your own requirements document and ask which of the two it actually specifies."],

  // ---------------- 平台与模型的显式假设（与 code/_ch28.py 相同）
  NU: 600, NI: 200, NT: 8, LC: 40, WARM: 8, D: 8, REG: 0.3, ALPHA: 18, ITERS: 8,
  SEEDS: [0, 1, 2, 3],
  CAPS: [1, 2, 3, 4, 5, 6, 8, 10],
  LAMS: [0, 0.1, 0.25, 0.5, 0.75, 1, 2],
  CB: -1.60, CA: 1.60, CM: 4.20, PD: 0.55,          // 点击模型
  DB: -0.55, DQ: 3.20, DM: 1.60,                    // 学完模型（不含标题吸引力）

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
  normal(r) { const u = 1 - r(), v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); },
  gamma(r, k) {                                  // Marsaglia—Tsang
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

  // ---------------- 合成课程平台：质量与标题吸引力**独立抽样**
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
  topk(score, k, nI) {
    const idx = []; for (let i = 0; i < nI; i++) idx.push(i);
    idx.sort((a, b) => score[b] - score[a]);
    return idx.slice(0, k);
  },
  // 把排好的推荐位推出去，采样点击与学完（学完只在点击之后才可能发生）
  expose(P, lists, seed) {
    const r = this.rng(seed), k = lists[0].length, pb = this.posBias(k);
    const E = new Float64Array(P.nI), clicks = [];
    let nc = 0, nd = 0;
    for (let u = 0; u < P.nU; u++) {
      const row = new Map();
      for (let j = 0; j < k; j++) {
        const i = lists[u][j]; E[i] += 1;
        if (r() < P.pClick[u][i] * pb[j]) { nc++; row.set(i, (row.get(i) || 0) + 1); if (r() < P.pDone[u][i]) nd++; } else r();
      }
      clicks.push(row);
    }
    const slots = P.nU * k;
    return { clicks, exposure: E, ctr: nc / slots, done: nd / slots, nDones: nd };
  },
  // 上一版策略攒出来的历史日志：**曝光势能 + 弱个性化 + 随机**，这就是训练数据的来处
  buildLog(P, rounds, k, seed) {
    const r = this.rng(seed + 40817);
    const R = []; for (let u = 0; u < P.nU; u++) R.push(new Map());
    const E = new Float64Array(P.nI), base = new Float64Array(P.nI);
    for (let i = 0; i < P.nI; i++) base[i] = 0.9 * Math.log(P.prior[i] + 1e-12);
    for (let t = 0; t < rounds; t++) {
      const lists = [];
      for (let u = 0; u < P.nU; u++) {
        const s = new Float64Array(P.nI);
        for (let i = 0; i < P.nI; i++) s[i] = base[i] + 3.0 * P.match[u][i] + 1.1 * this.normal(r);
        lists.push(this.topk(s, k, P.nI));
      }
      const pb = this.posBias(k);
      for (let u = 0; u < P.nU; u++) {
        for (let j = 0; j < k; j++) {
          const i = lists[u][j]; E[i] += 1;
          if (r() < P.pClick[u][i] * pb[j]) { R[u].set(i, (R[u].get(i) || 0) + 1); if (r() < P.pDone[u][i]) { /* 学完要几周后才看得到 */ } } else r();
        }
      }
    }
    return { R, E };
  },
  // 隐式反馈的矩阵分解，交替最小二乘（手写，与算例同一套）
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
  als(R, nU, nI, seed) {
    const d = this.D, reg = this.REG, al = this.ALPHA, g = this.rng(seed + 991);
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
        if (!arr.length) { V[i].fill(0); continue; }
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
  coverage(lists) { const seen = new Set(); for (const row of lists) for (const i of row) seen.add(i); return seen.size / this.NI; },

  // ---------------- 一次性的准备：平台、历史日志、打分模型、长候选（与参数无关，算一次就够）
  prep() {
    if (this._p) return this._p;
    this._p = this.SEEDS.map((sd) => {
      const P = this.platform(sd);
      const log = this.buildLog(P, this.WARM, 10, sd);
      const m = this.als(log.R, this.NU, this.NI, sd);
      const S = [];
      for (let u = 0; u < this.NU; u++) {
        const s = new Float64Array(this.NI), uu = m.U[u];
        for (let i = 0; i < this.NI; i++) { const v = m.V[i]; let t = 0; for (let j = 0; j < this.D; j++) t += uu[j] * v[j]; s[i] = t; }
        S.push(s);
      }
      // 标准化的分数与标准化的历史热度（第二个场景要用）
      let mu = 0, n2 = 0;
      for (const row of S) for (const v of row) { mu += v; n2++; }
      mu /= n2;
      let sd2 = 0;
      for (const row of S) for (const v of row) sd2 += (v - mu) * (v - mu);
      sd2 = Math.sqrt(sd2 / n2) || 1;
      const hot = new Float64Array(this.NI);
      let hm = 0;
      for (let i = 0; i < this.NI; i++) { hot[i] = Math.log(1 + log.E[i]); hm += hot[i]; }
      hm /= this.NI;
      let hs = 0;
      for (let i = 0; i < this.NI; i++) hs += (hot[i] - hm) * (hot[i] - hm);
      hs = Math.sqrt(hs / this.NI) || 1;
      const cand = S.map((s) => this.topk(s, this.LC, this.NI));
      return { P, S, cand, mu, sd: sd2, hot, hm, hs };
    });
    return this._p;
  },
  rerank(cand, main, k, cap) {
    return cand.map((row) => {
      const cnt = new Map(), picked = [];
      for (const i of row) {
        const t = main[i];
        if ((cnt.get(t) || 0) < cap) { picked.push(i); cnt.set(t, (cnt.get(t) || 0) + 1); }
        if (picked.length === k) break;
      }
      if (picked.length < k) for (const i of row) { if (picked.indexOf(i) < 0) picked.push(i); if (picked.length === k) break; }
      return picked.slice(0, k);
    });
  },
  demoteLists(pr, k, lam) {
    const out = [];
    for (let u = 0; u < this.NU; u++) {
      const s = new Float64Array(this.NI);
      for (let i = 0; i < this.NI; i++) s[i] = (pr.S[u][i] - pr.mu) / pr.sd - lam * (pr.hot[i] - pr.hm) / pr.hs;
      out.push(this.topk(s, k, this.NI));
    }
    return out;
  },
  // 一档的成绩：四个数在几个实例上取平均（单个实例的噪声不小）
  one(mode, x, k) {
    const key = [mode, x, k].join("|");
    this._c = this._c || new Map();
    if (this._c.has(key)) return this._c.get(key);
    const pr = this.prep();
    let ctr = 0, done = 0, cov = 0, gi = 0, tp = 0;
    for (let si = 0; si < pr.length; si++) {
      const lists = mode === "cap" ? this.rerank(pr[si].cand, pr[si].P.main, k, x) : this.demoteLists(pr[si], k, x);
      const r = this.expose(pr[si].P, lists, this.SEEDS[si] + 2806 + Math.round(x * 100) + k * 7);
      ctr += r.ctr; done += r.done; cov += this.coverage(lists); gi += this.gini(r.exposure);
      let t = 0;
      for (const row of lists) t += new Set(row.map((i) => pr[si].P.main[i])).size;
      tp += t / this.NU;
    }
    const n = pr.length;
    const out = { x, ctr: ctr / n, done: done / n, cov: cov / n, gini: gi / n, topics: tp / n };
    this._c.set(key, out);
    return out;
  },
  sweep(mode, k) {
    const key = ["S", mode, k].join("|");
    this._s = this._s || new Map();
    if (this._s.has(key)) return this._s.get(key);
    const xs = mode === "cap" ? this.CAPS : this.LAMS;
    const rows = xs.map((x) => this.one(mode, x, k));
    const base = mode === "cap" ? rows[rows.length - 1] : rows[0];
    let best = rows[0];
    for (const r of rows) if (r.done > best.done) best = r;
    const out = { rows, base, best };
    this._s.set(key, out);
    return out;
  },
  snapLam(v) { let b = this.LAMS[0]; for (const l of this.LAMS) if (Math.abs(l - v) < Math.abs(b - v)) b = l; return b; },
  cur(api) {
    const k = Math.round(api.p.k / 5) * 5;
    if (api.scene === "cap") return { mode: "cap", x: Math.round(api.p.cap), k };
    return { mode: "demote", x: this.snapLam(api.p.lam), k };
  },

  reset(api, s) { },
  update(dt, api, s) { api.stop(); },

  readouts(api, s) {
    const q = this.cur(api), r = this.one(q.mode, q.x, q.k), sw = this.sweep(q.mode, q.k);
    const pct = (a, b) => ((a / b - 1) * 100).toFixed(0) + "%";
    if (q.mode === "cap") {
      if (q.x >= 10) api.done("free");
      if (q.x <= 2) api.done("tight");
      if (q.x <= 2 && q.k >= 20) api.done("long");
      let worst = sw.rows[0];
      for (const x of sw.rows) if (x.cov < worst.cov) worst = x;
      return [[["同一主题最多", "cap per topic"], q.x + api.T(" 条", "")],
              [["榜上平均几个主题", "topics per list"], r.topics.toFixed(2)],
              [["点击率", "click rate"], r.ctr.toFixed(4) + "　" + pct(r.ctr, sw.base.ctr)],
              [["学完率", "completion rate"], r.done.toFixed(4) + "　" + pct(r.done, sw.base.done)],
              [["全平台覆盖率", "catalogue coverage"], r.cov.toFixed(3) + "　" + pct(r.cov, sw.base.cov)],
              [["曝光基尼系数", "exposure Gini"], r.gini.toFixed(3) + "　" + (r.gini - sw.base.gini >= 0 ? "+" : "") + (r.gini - sw.base.gini).toFixed(3)],
              [["覆盖率最低的那一档", "worst coverage at cap"], worst.x + api.T(" 条", "")],
              [["收紧约束，覆盖率", "tightening the cap moves coverage"],
               api.T(worst.cov < sw.base.cov ? "不升反降（最多降 " + ((1 - worst.cov / sw.base.cov) * 100).toFixed(0) + "%）" : "升了",
                     worst.cov < sw.base.cov ? "down, not up (by up to " + ((1 - worst.cov / sw.base.cov) * 100).toFixed(0) + "%)" : "up")]];
    }
    if (Math.abs(q.x - 0.5) < 1e-9) api.done("sweet");
    if (q.x >= 2) api.done("over");
    return [[["曝光降权强度 λ", "exposure penalty λ"], q.x.toFixed(2)],
            [["点击率", "click rate"], r.ctr.toFixed(4) + "　" + pct(r.ctr, sw.base.ctr)],
            [["学完率", "completion rate"], r.done.toFixed(4) + "　" + pct(r.done, sw.base.done)],
            [["全平台覆盖率", "catalogue coverage"], r.cov.toFixed(3) + "　" + pct(r.cov, sw.base.cov)],
            [["曝光基尼系数", "exposure Gini"], r.gini.toFixed(3) + "　" + (r.gini - sw.base.gini >= 0 ? "+" : "") + (r.gini - sw.base.gini).toFixed(3)],
            [["学完率最高的 λ", "λ with the best completion rate"], sw.best.x.toFixed(2)],
            [["那一档三样同涨吗", "do all three rise there?"],
             api.T(sw.best.cov > sw.base.cov && sw.best.ctr >= sw.base.ctr && sw.best.done >= sw.base.done ? "是" : "否",
                   sw.best.cov > sw.base.cov && sw.best.ctr >= sw.base.ctr && sw.best.done >= sw.base.done ? "yes" : "no")],
            [["λ = 2 时覆盖率", "coverage at λ = 2"], sw.rows[sw.rows.length - 1].cov.toFixed(3) + "　" + pct(sw.rows[sw.rows.length - 1].cov, sw.base.cov)]];
  },

  draw(api, s) {
    const { w, h } = api, q = this.cur(api), pr = this.prep(), sw = this.sweep(q.mode, q.k);
    const cur = this.one(q.mode, q.x, q.k);
    // 上图：第 0 号用户这一张榜，一格一条，颜色就是主题
    const lists = q.mode === "cap" ? this.rerank(pr[0].cand, pr[0].P.main, q.k, q.x) : this.demoteLists(pr[0], q.k, q.x);
    const row = lists[0];
    const pal = ["var(--blue)", "var(--green)", "var(--amber)", "var(--red)", "var(--accent)", "var(--muted)", "var(--ink)", "var(--line)"];
    const cw = Math.min(54, Math.floor((w - 120) / Math.max(q.k, 10)));
    const gx = 60, gy = 34;
    api.label(api.T("第 0 号用户看到的这一张榜（一格一条课，颜色 = 主题）",
                    "the list one user sees (one box per course, colour = topic)"), gx, gy - 12, api.css("--ink"), 13);
    for (let j = 0; j < row.length; j++) {
      const t = pr[0].P.main[row[j]];
      api.rect(gx + j * (cw + 4), gy, cw, 30, pal[t % pal.length], api.css("--line"));
      api.label(String(t + 1), gx + j * (cw + 4) + cw / 2 - 3, gy + 20, api.css("--ink"), 12);
    }
    api.label(api.T(`榜上 ${new Set(row.map((i) => pr[0].P.main[i])).size} 个主题　全平台覆盖率 ${cur.cov.toFixed(3)}　基尼 ${cur.gini.toFixed(3)}`,
                    `${new Set(row.map((i) => pr[0].P.main[i])).size} topics in this list; coverage ${cur.cov.toFixed(3)}, Gini ${cur.gini.toFixed(3)}`),
              gx, gy + 52, api.css("--muted"), 13);
    // 下图：整条扫描曲线
    const top = gy + 78, gh = Math.max(130, h - top - 46);
    const xs = sw.rows.map((r) => r.x);
    const xmin = Math.min.apply(null, xs), xmax = Math.max.apply(null, xs);
    const g = api.graph({ x: 58, y: top, w: w - 108, h: gh, xmin: xmin - (xmax - xmin) * 0.06, xmax: xmax + (xmax - xmin) * 0.06,
                          ymin: 0, ymax: 1.12,
                          xlabel: q.mode === "cap" ? api.T("同一主题最多几条", "cap: items per topic") : api.T("曝光降权强度 λ", "exposure penalty λ"),
                          ylabel: api.T("蓝：点击率×2　绿：学完率×4　黄：覆盖率　红：基尼系数",
                                        "blue: click×2, green: completion×4, amber: coverage, red: Gini") }).axes();
    g.pts(sw.rows.map((r) => [r.x, r.ctr * 2]), api.css("--blue"), 2.6);
    g.dots(sw.rows.map((r) => [r.x, r.ctr * 2]), api.css("--blue"), 3);
    g.pts(sw.rows.map((r) => [r.x, r.done * 4]), api.css("--green"), 2.2, [5, 4]);
    g.pts(sw.rows.map((r) => [r.x, r.cov]), api.css("--amber"), 2.8);
    g.dots(sw.rows.map((r) => [r.x, r.cov]), api.css("--amber"), 3);
    g.pts(sw.rows.map((r) => [r.x, r.gini]), api.css("--red"), 2.2);
    g.vline(q.x, api.css("--muted"));
    g.hline(sw.base.cov, api.css("--amber"));
    if (q.mode === "cap") {
      g.text(api.T("黄线：不约束时的覆盖率。收紧约束，覆盖率走到它下面——不升反降",
                   "amber line: coverage with no constraint; tightening takes coverage below it"),
             xmin, 1.06, api.css("--ink"), 13);
    } else {
      g.point(sw.best.x, sw.best.cov, api.css("--amber"), api.T("甜点", "sweet spot"));
      g.text(api.T("温和的那几档：覆盖率、点击率、学完率一起涨；过了甜点三样一起塌",
                   "mild notches lift coverage, clicks and completions together; past the peak all three fall"),
             xmin, 1.06, api.css("--ink"), 13);
    }
  },
});
