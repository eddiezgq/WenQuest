// 实验 27.1 复核预算与阈值（配 27.1、27.2 节，算例 27.1.1、27.2.1）。
// 两个场景：
//   budget：固定欺诈占比，扫“每天能复核多少单”——三个模型的排名会随预算换；
//   rate  ：固定预算，扫欺诈占比——“全判正常”的准确率一直在 98% 以上，可它一笔都没抓到。
// 与 code/_ch27.py 的 txn_stream / graph_features / LogReg / recall_at_budget 同一套口径：
// 同样的三个弱信号（金额尾巴厚、凌晨、共享设备与地址），同样**按时间切**（前 70% 训练、
// 后 30% 测试），图特征同样**只数过去 72 小时的边**，同样只报召回率、命中率与误扰单数。
// 本实验的交易流水全部是**合成的**（显式假设写在指导书的“注意”里），不取自任何真实机构的数据；
// 也不报任何金额损失、不给任何可照抄的规则。随机数用 mulberry32（第 198 轮定）。
WQ.lab({
  title: ["实验 27.1 每天只看得过来这么多单",
          "Lab 27.1 Only so many cases can be reviewed each day"],
  goal: ["先把“准确率”这把尺子弄坏给你看：欺诈占百分之零点几的时候，“全判正常”这个一行代码都不用写的模型，准确率 99% 以上，可它一笔都没抓到——占比怎么拖，这件事都不变。然后换成运营真正要的那个数：每天只复核得过来 N 单，这 N 单里抓到了全部欺诈的百分之几（召回率）、看的这些单里有多少是真的（命中率）、顺带误扰了多少正常客户。把预算从每天 2 单拖到 200 单，三个模型的排名会**换好几次**；再把按曲线下面积选出来的那个标出来，看它在多少档预算下其实不是最好的。做完要能回答两件事：验收一个风控模型，报表上必须写明哪几件事；以及“哪个模型好”这句话，在说出预算之前为什么没有答案。",
         "First the accuracy ruler is broken in front of you: at a fraud rate of a few tenths of a percent, the model that flags nothing — no code at all — scores above 99% and catches none, at any rate you drag to. Then switch to the number operations actually needs: with only N cases reviewable a day, what share of all fraud is caught (recall), how many of the reviewed cases are real (hit rate) and how many ordinary customers are disturbed. Drag the budget from 2 to 200 a day and the ranking of three models changes several times; mark the model chosen by area under a curve and see at how many budgets it is not the best. You should be able to say what an acceptance report must state, and why 'which model is better' has no answer until a budget is named."],
  scenes: [
    { id: "budget", name: ["扫复核预算", "Sweep the review budget"],
      problem: { title: ["问题：每天只看得过来 N 单，先看哪一单", "Problem: only N cases a day — which ones first?"],
                 text: ["反欺诈的人工复核队伍是有限的：一天能看 10 单就是 10 单。所以业务要的不是曲线下面积，是“在我这个预算里抓到了全部欺诈的百分之几”。这个场景把三个模型放在同一条预算轴上：甲是历史案件确认过的设备名单（极准，但名单之外什么也不知道），乙只看金额与时段，丙再加上共享设备与地址的图特征。把预算拖一遍，看三条曲线怎么互相穿过去。",
                        "A manual review team is finite: ten cases a day means ten. So the business does not want an area under a curve, it wants the share of all fraud caught inside that budget. Three models share one budget axis here: A is a device blacklist confirmed from past cases (very precise, blind outside the list), B sees only amount and hour, C adds shared-device and shared-address graph features. Drag the budget and watch the three curves cross."] } },
    { id: "rate", name: ["扫欺诈占比", "Sweep the fraud rate"],
      problem: { title: ["问题：占比越低，哪把尺子先坏", "Problem: as the rate falls, which ruler breaks first?"],
                 text: ["欺诈越稀少，“全判正常”的准确率就越高——这是算术，不是本事。这个场景把复核预算固定住，只拖欺诈占比：看“全判正常”的准确率怎么一路贴着 100%，而三个模型的召回率与命中率怎么真的在动。顺手把真模型在 0.5 阈值上的准确率也摆出来：它比“全判正常”还低，因为它敢报警，就要付假阳的账。按准确率选模型，会选中那个什么都不做的。",
                        "The rarer the fraud, the higher the accuracy of flagging nothing — arithmetic, not skill. Here the budget is fixed and only the fraud rate moves: accuracy hugs 100% while recall and hit rate really do change. The real model's accuracy at a 0.5 threshold is shown too: it is lower, because a model that dares to raise an alarm pays for its false positives. Pick on accuracy and you pick the model that does nothing."] } },
  ],
  params: [
    { id: "b", name: ["每天能复核多少单", "cases reviewable per day"], min: 2, max: 200, step: 1, value: 10, digits: 0 },
    { id: "rate", name: ["欺诈占比（%）", "fraud rate (%)"], min: 0.4, max: 2.0, step: 0.4, value: 0.4, digits: 1 },
    { id: "m", name: ["看哪个模型（1 甲名单　2 乙金额+时段　3 丙全特征+图）", "model (1 = A blacklist, 2 = B amount+hour, 3 = C all+graph)"], min: 1, max: 3, step: 1, value: 3, digits: 0 },
  ],
  legend: [{ color: "var(--blue)", name: ["甲 · 名单规则", "A · blacklist rule"] },
           { color: "var(--green)", name: ["乙 · 金额＋时段", "B · amount + hour"] },
           { color: "var(--amber)", name: ["丙 · 全特征＋图", "C · all features + graph"] },
           { color: "var(--red)", name: ["“全判正常”的准确率", "accuracy of flagging nothing"] },
           { color: "var(--muted)", name: ["当前这一档", "where you are now"] }],
  tasks: [
    { id: "allnormal", text: ["切到第二个场景，把欺诈占比拖到 2.0%（已经高得不像话了）：“全判正常”的准确率还有多少？它抓到了几笔？",
                              "In the second scene drag the fraud rate to 2.0%, already absurdly high: what is the accuracy of flagging nothing, and how much fraud does it catch?"],
      demo: { scene: "rate", set: { rate: 2.0, b: 10, m: 3 }, press: [] } },
    { id: "ratelow", text: ["把欺诈占比拖回 0.4%：准确率这一列动了几个百分点？三个模型的召回率与命中率动了多少？哪一列才是能分好坏的？",
                            "Drag the rate back to 0.4%: how far does the accuracy column move, and how far do recall and hit rate move? Which column separates good from bad?"],
      demo: { scene: "rate", set: { rate: 0.4, b: 10, m: 3 }, press: [] } },
    { id: "small", text: ["回到第一个场景，预算拖到每天 5 单、看甲（名单规则）：这一档谁的召回率最高？名单规则的命中率有多高？",
                          "Back in the first scene, set the budget to 5 a day and look at A: which model has the highest recall here, and how high is A's hit rate?"],
      demo: { scene: "budget", set: { b: 5, m: 1, rate: 0.4 }, press: [] } },
    { id: "mid", text: ["预算拖到每天 2 单、看丙：按 ROC 面积选中的就是丙，它在这一档是最好的吗？甲比它高几个百分点？",
                        "Set the budget to 2 a day and look at C, the model chosen by ROC area: is it best here, and by how many points does A beat it?"],
      demo: { scene: "budget", set: { b: 2, m: 3, rate: 0.4 }, press: [] } },
    { id: "large", text: ["预算拖到每天 200 单、看丙：现在谁最好？从 5 单到 200 单，排名一共换了几种？",
                          "Set the budget to 200 a day and look at C: who is best now, and how many different rankings appeared between 5 and 200?"],
      demo: { scene: "budget", set: { b: 200, m: 3, rate: 0.4 }, press: [] } },
    { id: "noise", text: ["预算留在每天 50 单：记下当前模型的误扰单数（看过的单里不是欺诈的那些）。这些人要不要被打电话？这一列为什么必须上报表？",
                          "At 50 a day, record the number of ordinary customers disturbed. Should they be phoned, and why must this column be on the report?"],
      demo: { scene: "budget", set: { b: 50, m: 3, rate: 0.4 }, press: [] } },
  ],
  think: ["把你们自己的复核队伍折成“每天多少单”，在第一个场景里找到那一档，看看这一档上三个模型的排名。如果供应商拿着一个曲线下面积来投标，你会怎么把“在我们这个预算下的召回率与命中率”写成验收条款？再想一层：预算翻倍换来几个百分点的召回？换一个模型又换来几个百分点？这两笔账哪一笔便宜，是可以在这个场景里当场量出来的。",
          "Express your own review team as cases per day, find that budget here and read off the ranking. If a supplier bids with an area under a curve, how would you write 'recall and hit rate at our budget' into the acceptance clause? Then ask: how many points of recall does doubling the budget buy, and how many does changing the model buy? Which is cheaper can be measured right here."],

  // ---------------- 合成交易流水（显式假设，与 _ch27.txn_stream 同一套）
  N: 60000, DAYS: 90, RING: 20, RING_SPAN_H: 400, NDEV_PER: 2, NRINGDEV: 4,
  PUB_P: 0.06, N_PUB: 150, BL_EVERY: 2, BL_FP: 3,
  AMT_MU: 3.40, AMT_SD: 0.85, F_AMT_MU: 4.60, F_AMT_SD: 1.40,
  NIGHT_N: 0.10, NIGHT_F: 0.78, WINDOW_H: 72, TRAIN_FRAC: 0.70, ITERS: 250, SUB_P: 0.20,
  DAILY: [2, 5, 10, 20, 50, 100, 200],
  NAMES: { a: ["甲 · 名单规则", "A · blacklist rule"], b: ["乙 · 金额＋时段", "B · amount + hour"],
           c: ["丙 · 全特征＋图", "C · all features + graph"] },

  rng(seed) {                                 // mulberry32：整数乘法走 Math.imul（第 198 轮定）
    let a = (seed * 2654435761) >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a) >>> 0;
      t = (((t + Math.imul(t ^ (t >>> 7), 61 | t)) >>> 0) ^ t) >>> 0;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  },
  gauss(r) { const u = Math.max(r(), 1e-12), v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); },
  lower(arr, x, len) {                        // 二分：第一个 ≥ x 的位置
    let lo = 0, hi = len == null ? arr.length : len;
    while (lo < hi) { const m = (lo + hi) >> 1; if (arr[m] < x) lo = m + 1; else hi = m; }
    return lo;
  },

  stream(rate, seed) {
    const n = this.N, r = this.rng(seed + 2701), T = this.DAYS * 24;
    const t = new Float64Array(n);
    for (let i = 0; i < n; i++) t[i] = r() * T;
    t.sort();
    const y = new Uint8Array(n), ring = new Int32Array(n).fill(-1);
    const k = Math.max(6, Math.round(n * rate));
    const nRings = Math.max(2, Math.round(k / this.RING));
    const per = Math.ceil(k / nRings);
    for (let q = 0; q < nRings; q++) {        // 欺诈成团出现：一个团伙一个时间窗
      const t0 = r() * Math.max(T - this.RING_SPAN_H, 1);
      let lo = this.lower(t, t0), hi = this.lower(t, t0 + this.RING_SPAN_H);
      if (hi - lo < per) { lo = Math.max(0, Math.min(lo, n - per * 4)); hi = lo + per * 4; }
      let got = 0, guard = 0;
      while (got < per && guard < per * 40) {
        const i = lo + Math.floor(r() * (hi - lo));
        guard += 1;
        if (!y[i]) { y[i] = 1; ring[i] = q; got += 1; }
      }
    }
    const nDev = Math.max(10, Math.floor(n / this.NDEV_PER));
    const device = new Int32Array(n), addr = new Int32Array(n);
    for (let i = 0; i < n; i++) {
      device[i] = Math.floor(r() * nDev); addr[i] = Math.floor(r() * nDev);
      if (r() < this.PUB_P) device[i] = Math.floor(r() * this.N_PUB);     // 公用终端：度天生很高
      if (r() < this.PUB_P) addr[i] = Math.floor(r() * this.N_PUB);
    }
    for (let i = 0; i < n; i++) {             // 团伙共用几台设备、几个地址
      if (ring[i] < 0) continue;
      device[i] = nDev + this.NRINGDEV * ring[i] + Math.floor(r() * this.NRINGDEV);
      addr[i] = nDev + 10000 + this.NRINGDEV * ring[i] + Math.floor(r() * this.NRINGDEV);
    }
    const amount = new Float64Array(n), hour = new Float64Array(n);
    const z1 = new Float64Array(n), z2 = new Float64Array(n), z3 = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const f = y[i] === 1;
      amount[i] = Math.exp((f ? this.F_AMT_MU : this.AMT_MU) + (f ? this.F_AMT_SD : this.AMT_SD) * this.gauss(r));
      hour[i] = r() < (f ? this.NIGHT_F : this.NIGHT_N) ? r() * 6 : t[i] % 24;
      z1[i] = this.gauss(r); z2[i] = this.gauss(r);
      z3[i] = -Math.log(Math.max(r(), 1e-12)) - Math.log(Math.max(r(), 1e-12));
    }
    const bl = new Set();                     // 名单：覆盖一部分团伙，还混进了几台正常设备
    for (let q = 0; q < nRings; q += this.BL_EVERY) {
      for (let j = 0; j < this.NRINGDEV; j++) bl.add(nDev + this.NRINGDEV * q + j);
    }
    const cnt = new Map();
    for (let i = 0; i < n; i++) if (!y[i]) cnt.set(device[i], (cnt.get(device[i]) || 0) + 1);
    const busy = [...cnt.entries()].sort((p, q) => q[1] - p[1]).slice(this.N_PUB, this.N_PUB + this.BL_FP);
    for (const [dv] of busy) bl.add(dv);
    const black = new Uint8Array(n);
    for (let i = 0; i < n; i++) black[i] = bl.has(device[i]) ? 1 : 0;
    let nf = 0;
    for (let i = 0; i < n; i++) nf += y[i];
    return { n, t, y, amount, hour, device, addr, black, z1, z2, z3, nFraud: nf };
  },

  degPast(ids, t, w) {                        // **只数过去 w 小时的边**——上线时算得出来
    const seen = new Map(), out = new Float64Array(ids.length);
    for (let i = 0; i < ids.length; i++) {
      let L = seen.get(ids[i]);
      if (!L) { L = []; seen.set(ids[i], L); }
      out[i] = L.length - this.lower(L, t[i] - w);
      L.push(t[i]);
    }
    return out;
  },
  features(d) {
    const dev = this.degPast(d.device, d.t, this.WINDOW_H), ad = this.degPast(d.addr, d.t, this.WINDOW_H);
    const X = [];
    for (let i = 0; i < d.n; i++) {
      const h = d.hour[i];
      X.push([Math.log(d.amount[i]), Math.sin(2 * Math.PI * h / 24), Math.cos(2 * Math.PI * h / 24),
              h < 6 ? 1 : 0, d.z1[i], d.z2[i], Math.log1p(d.z3[i]),
              Math.log1p(dev[i]), Math.log1p(ad[i])]);
    }
    return X;
  },

  // 自己写的逻辑回归（梯度下降，两类权重拉平），训练只用训练期的行
  logreg(X, y, cols, rows, iters) {
    const p = cols.length, nTr = rows.length;
    const mu = new Float64Array(p), sd = new Float64Array(p);
    for (let j = 0; j < p; j++) { let s = 0; for (const i of rows) s += X[i][cols[j]]; mu[j] = s / nTr; }
    for (let j = 0; j < p; j++) {
      let s = 0;
      for (const i of rows) { const dv = X[i][cols[j]] - mu[j]; s += dv * dv; }
      sd[j] = Math.sqrt(s / nTr) || 1;
    }
    const Z = new Float64Array(nTr * p);
    for (let i = 0; i < nTr; i++) for (let j = 0; j < p; j++) Z[i * p + j] = (X[rows[i]][cols[j]] - mu[j]) / sd[j];
    let nPos = 0;
    for (const i of rows) nPos += y[i];
    const wPos = nTr / (2 * Math.max(nPos, 1)), wNeg = nTr / (2 * Math.max(nTr - nPos, 1));
    const sw = new Float64Array(nTr);
    let swSum = 0;
    for (let i = 0; i < nTr; i++) { sw[i] = y[rows[i]] ? wPos : wNeg; swSum += sw[i]; }
    const w = new Float64Array(p), gw = new Float64Array(p);
    let b = 0;
    for (let it = 0; it < iters; it++) {
      gw.fill(0);
      let gb = 0;
      for (let i = 0; i < nTr; i++) {
        let z = b;
        const o = i * p;
        for (let j = 0; j < p; j++) z += Z[o + j] * w[j];
        const pr = 1 / (1 + Math.exp(-Math.max(-40, Math.min(40, z))));
        const rr = sw[i] * (pr - y[rows[i]]);
        for (let j = 0; j < p; j++) gw[j] += Z[o + j] * rr;
        gb += rr;
      }
      for (let j = 0; j < p; j++) w[j] -= 0.5 * (gw[j] / swSum + 1e-3 * w[j]);
      b -= 0.5 * gb / swSum;
    }
    return (i) => {
      let z = b;
      for (let j = 0; j < p; j++) z += (X[i][cols[j]] - mu[j]) / sd[j] * w[j];
      return z;
    };
  },

  rocAuc(y, s) {                              // 秩法：随便抽一正一负，正的分更高的概率
    const idx = s.map((v, i) => i).sort((p, q) => s[p] - s[q]);
    const rank = new Float64Array(s.length);
    let i = 0;
    while (i < idx.length) {
      let j = i;
      while (j + 1 < idx.length && s[idx[j + 1]] === s[idx[i]]) j += 1;
      const rr = 0.5 * (i + j) + 1;
      for (let q = i; q <= j; q++) rank[idx[q]] = rr;
      i = j + 1;
    }
    let nP = 0, sum = 0;
    for (let q = 0; q < y.length; q++) if (y[q]) { nP += 1; sum += rank[q]; }
    const nN = y.length - nP;
    return nP && nN ? (sum - nP * (nP + 1) / 2) / (nP * nN) : NaN;
  },
  prAuc(y, s) {                               // 阶梯和（average precision），不是梯形
    const idx = s.map((v, i) => i).sort((p, q) => s[q] - s[p]);
    let tp = 0, nP = 0, acc = 0;
    for (const q of y) nP += q;
    for (let r = 0; r < idx.length; r++) if (y[idx[r]]) { tp += 1; acc += tp / (r + 1); }
    return nP ? acc / nP : NaN;
  },

  // 一档欺诈占比的全部结果（算一次就存起来：训练很贵，查预算很便宜）
  build(ratePct) {
    const key = ratePct.toFixed(1);
    this._cache = this._cache || new Map();
    if (this._cache.has(key)) return this._cache.get(key);
    const d = this.stream(ratePct / 100, 1);
    const X = this.features(d);
    const cut = Math.floor(d.n * this.TRAIN_FRAC);
    const rows = [], rr = this.rng(77);
    for (let i = 0; i < cut; i++) if (d.y[i] || rr() < this.SUB_P) rows.push(i);
    const fB = this.logreg(X, d.y, [0, 1, 2, 3], rows, this.ITERS);
    const fC = this.logreg(X, d.y, [0, 1, 2, 3, 4, 5, 6, 7, 8], rows, this.ITERS);
    const te = [];
    for (let i = cut; i < d.n; i++) te.push(i);
    const yt = te.map((i) => d.y[i]);
    const days = (d.t[d.n - 1] - d.t[cut]) / 24;
    const sorted = te.map((i) => d.amount[i]).slice().sort((p, q) => p - q);
    const rankOf = (v) => this.lower(sorted, v) / sorted.length;
    const S = { a: te.map((i) => d.black[i] + 0.4 * rankOf(d.amount[i])),
                b: te.map((i) => fB(i)), c: te.map((i) => fC(i)) };
    let nPos = 0;
    for (const v of yt) nPos += v;
    const cum = {}, auc = {}, pr = {};
    for (const k of "abc") {
      const o = te.map((v, i) => i).sort((p, q) => S[k][q] - S[k][p]);
      const c = new Int32Array(te.length + 1);
      for (let i = 0; i < te.length; i++) c[i + 1] = c[i] + yt[o[i]];
      cum[k] = c;
      auc[k] = this.rocAuc(yt, S[k]);
      pr[k] = this.prAuc(yt, S[k]);
    }
    // 真模型（丙）在 0.5 概率阈值上的准确率——拿来和“全判正常”比
    let tp = 0, fp = 0;
    for (let i = 0; i < te.length; i++) {
      const prob = 1 / (1 + Math.exp(-Math.max(-40, Math.min(40, S.c[i]))));
      if (prob >= 0.5) { if (yt[i]) tp += 1; else fp += 1; }
    }
    const accModel = (tp + (te.length - nPos - fp)) / te.length;
    const byRoc = "abc".split("").sort((p, q) => auc[q] - auc[p])[0];
    const byPr = "abc".split("").sort((p, q) => pr[q] - pr[p])[0];
    const ranks = new Set();
    let missRoc = 0, missPr = 0;
    for (const bg of this.DAILY) {
      const tot = Math.min(Math.round(bg * days), te.length);
      const ord = "abc".split("").sort((p, q) => cum[q][tot] - cum[p][tot]);
      ranks.add(ord.join(""));
      if (ord[0] !== byRoc) missRoc += 1;
      if (ord[0] !== byPr) missPr += 1;
    }
    const out = { nTest: te.length, nPos, days, cum, auc, pr, byRoc, byPr,
                  nRanks: ranks.size, missRoc, missPr, accAllNormal: 1 - nPos / te.length,
                  accModel, flagged: tp + fp };
    this._cache.set(key, out);
    return out;
  },
  at(R, k, bg) {                              // 这一档预算下的召回率、命中率、误扰单数
    const tot = Math.min(Math.max(1, Math.round(bg * R.days)), R.nTest);
    const hits = R.cum[k][tot];
    return { tot, hits, recall: hits / Math.max(R.nPos, 1), hit: hits / tot, noise: tot - hits };
  },
  mkey(q) { return ["a", "b", "c"][Math.round(q.m) - 1] || "c"; },
  grid() {                                    // 画曲线用的预算点（按对数铺开）
    if (this._g) return this._g;
    const out = [];
    for (let i = 0; i <= 48; i++) out.push(Math.round(2 * Math.pow(100, i / 48)));
    this._g = [...new Set(out)];
    return this._g;
  },
  RATES: [0.4, 0.8, 1.2, 1.6, 2.0],

  reset(api, s) { },
  update(dt, api, s) { api.stop(); },

  readouts(api, s) {
    const q = api.p, bg = Math.round(q.b), rate = Math.round(q.rate * 10) / 10, k = this.mkey(q);
    const R = this.build(rate);
    const cur = this.at(R, k, bg);
    const ord = "abc".split("").sort((p, w) => this.at(R, w, bg).hits - this.at(R, p, bg).hits);
    const nm = (x) => api.T(this.NAMES[x][0], this.NAMES[x][1]);
    if (api.scene === "rate") {
      if (rate >= 2.0) api.done("allnormal");
      if (rate <= 0.4) api.done("ratelow");
      return [[["欺诈占比", "fraud rate"], rate.toFixed(1) + "%"],
              [["“全判正常”的准确率", "accuracy of flagging nothing"], (R.accAllNormal * 100).toFixed(2) + "%"],
              [["“全判正常”抓到几笔", "fraud caught by flagging nothing"], "0 / " + R.nPos],
              [["丙在 0.5 阈值上的准确率", "model C's accuracy at a 0.5 threshold"], (R.accModel * 100).toFixed(2) + "%"],
              [["当前模型", "current model"], nm(k)],
              [["这档预算下的召回率", "recall at this budget"], (cur.recall * 100).toFixed(1) + "%"],
              [["命中率", "hit rate"], (cur.hit * 100).toFixed(1) + "%"],
              [["误扰的正常客户", "ordinary customers disturbed"], cur.noise + api.T(" 单", "")]];
    }
    if (bg <= 5 && k === "a") api.done("small");
    if (bg <= 3) api.done("mid");
    if (bg >= 150 && k === "c") api.done("large");
    if (bg >= 40 && bg <= 60) api.done("noise");
    return [[["每天复核单数", "cases per day"], bg + api.T(" 单（测试期共 " + cur.tot + " 单）", " (" + cur.tot + " in the test window)")],
            [["当前模型", "current model"], nm(k)],
            [["召回率（抓到全部欺诈的几成）", "recall"], (cur.recall * 100).toFixed(1) + "%"],
            [["命中率（看的单里有多少是真的）", "hit rate"], (cur.hit * 100).toFixed(1) + "%"],
            [["误扰的正常客户", "ordinary customers disturbed"], cur.noise + api.T(" 单", "")],
            [["这一档谁最好", "best at this budget"], nm(ord[0])],
            [["按 ROC 面积选中的", "chosen by ROC area"],
             nm(R.byRoc) + api.T(R.byRoc === ord[0] ? "（这一档正好也是最好的）" : "（这一档不是最好的）",
                                 R.byRoc === ord[0] ? " (also best here)" : " (not best here)")],
            [["7 档预算里，排名出现几种 / 面积选错几档", "rankings across 7 budgets / times the area pick is not best"],
             R.nRanks + " / " + R.missRoc]];
  },

  draw(api, s) {
    const { w, h } = api, q = api.p;
    const bg = Math.round(q.b), rate = Math.round(q.rate * 10) / 10, k = this.mkey(q);
    const R = this.build(rate), cur = this.at(R, k, bg);
    const COL = { a: api.css("--blue"), b: api.css("--green"), c: api.css("--amber") };
    // 上图：这一档预算的复核队列——绿是真欺诈，灰是误扰，红是漏掉的
    const x0 = 26, y0 = 24, bw = w - 180, bh = 26;
    const frac = cur.hits / Math.max(cur.tot, 1);
    api.rect(x0, y0, bw, bh, null, api.css("--line"));
    api.rect(x0, y0, bw * frac, bh, api.css("--green"), null);
    api.rect(x0 + bw * frac, y0, bw * (1 - frac), bh, api.css("--grid"), null);
    api.label(api.T(`这一档预算要看 ${cur.tot} 单：抓到 ${cur.hits} 笔欺诈，误扰 ${cur.noise} 位正常客户`,
                    `${cur.tot} cases reviewed: ${cur.hits} fraud caught, ${cur.noise} ordinary customers disturbed`),
              x0, y0 - 7, api.css("--ink"), 13);
    const missed = R.nPos - cur.hits;
    api.rect(x0, y0 + bh + 12, bw, bh, null, api.css("--line"));
    api.rect(x0, y0 + bh + 12, bw * (cur.hits / Math.max(R.nPos, 1)), bh, api.css("--green"), null);
    api.label(api.T(`全部 ${R.nPos} 笔欺诈里漏掉 ${missed} 笔——“全判正常”会把这 ${R.nPos} 笔全漏掉，准确率仍有 ${(R.accAllNormal * 100).toFixed(2)}%`,
                    `${missed} of ${R.nPos} fraud cases missed; flagging nothing misses all ${R.nPos} and still scores ${(R.accAllNormal * 100).toFixed(2)}%`),
              x0, y0 + bh + 12 + bh + 15, api.css("--muted"), 13);
    const top = y0 + 2 * bh + 46, gh = Math.max(120, h - top - 54);
    if (api.scene === "budget") {
      const gd = this.grid();
      const g = api.graph({ x: 58, y: top, w: w - 108, h: gh, ticks: false,
                            xmin: Math.log10(2), xmax: Math.log10(200), ymin: 0, ymax: 1.08,
                            xlabel: api.T("横轴：每天能复核多少单（对数刻度）", "cases reviewable per day (log scale)"),
                            ylabel: api.T("纵轴：召回率（抓到全部欺诈的几成）",
                                          "recall: share of all fraud caught") }).axes();
      for (const tick of [2, 5, 10, 20, 50, 100, 200]) {
        g.text(String(tick), Math.log10(tick), -0.06, api.css("--muted"), 11, "center");
      }
      for (const yy of [0, 0.25, 0.5, 0.75, 1.0]) {
        g.text((yy * 100).toFixed(0) + "%", Math.log10(2) - 0.04, yy, api.css("--muted"), 11, "right");
        g.hline(yy, api.css("--grid"));
      }
      for (const kk of "abc") {
        g.pts(gd.map((x) => [Math.log10(x), this.at(R, kk, x).recall]), COL[kk], kk === k ? 3.4 : 1.8);
      }
      for (const tick of this.DAILY) {
        for (const kk of "abc") g.dots([[Math.log10(tick), this.at(R, kk, tick).recall]], COL[kk], 2.6);
      }
      g.vline(Math.log10(bg), api.css("--muted"));
      g.point(Math.log10(bg), cur.recall, COL[k],
              api.T(`${(cur.recall * 100).toFixed(1)}%`, `${(cur.recall * 100).toFixed(1)}%`));
      g.text(api.T("三条曲线会互相穿过去：小预算看名单，大预算看图特征——“哪个模型好”要先说预算",
                   "the curves cross: the blacklist wins small budgets, graph features win large ones"),
             Math.log10(2) + 0.03, 1.03, api.css("--ink"), 13);
      return;
    }
    const g = api.graph({ x: 58, y: top, w: w - 108, h: gh, ticks: false,
                          xmin: 0.2, xmax: 2.2, ymin: 0, ymax: 1.08,
                          xlabel: api.T("横轴：欺诈占比（%）", "fraud rate (%)"),
                          ylabel: api.T("纵轴：红＝“全判正常”的准确率　其余＝该预算下的召回率",
                                        "red = accuracy of flagging nothing; others = recall at this budget") }).axes();
    for (const tick of this.RATES) g.text(tick.toFixed(1) + "%", tick, -0.06, api.css("--muted"), 11, "center");
    for (const yy of [0, 0.25, 0.5, 0.75, 1.0]) {
      g.text((yy * 100).toFixed(0) + "%", 0.16, yy, api.css("--muted"), 11, "right");
      g.hline(yy, api.css("--grid"));
    }
    const rows = this.RATES.map((x) => [x, this.build(x)]);
    g.pts(rows.map(([x, Rx]) => [x, Rx.accAllNormal]), api.css("--red"), 3.4);
    g.dots(rows.map(([x, Rx]) => [x, Rx.accAllNormal]), api.css("--red"), 3);
    for (const kk of "abc") {
      g.pts(rows.map(([x, Rx]) => [x, this.at(Rx, kk, bg).recall]), COL[kk], kk === k ? 3.4 : 1.8);
      g.dots(rows.map(([x, Rx]) => [x, this.at(Rx, kk, bg).recall]), COL[kk], 2.6);
    }
    g.vline(rate, api.css("--muted"));
    g.text(api.T("红线一直贴在上面，而且是算出来的（1 − 欺诈占比）：它和模型好不好没有一点关系",
                 "the red line stays near the top and is pure arithmetic: 1 minus the fraud rate"),
           0.24, 1.03, api.css("--ink"), 13);
  },
});
