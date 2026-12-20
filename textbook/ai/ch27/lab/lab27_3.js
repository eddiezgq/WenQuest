// 实验 27.3 回测的四个陷阱（配 27.3 节，算例 27.3.1）。
// 两个场景：
//   switches：四个开关（前视偏差、幸存者偏差、不计交易成本、在多少条规则里挑最好的），
//             实时看“相对起点的倍数”那条曲线怎么被抬上去，并把**四个单项之和**与**全开**摆在一起；
//   tries   ：固定其余三个，只扫尝试次数——样本内最好的那一条一路往上爬，样本外原地不动。
// 与 code/_ch27.py 的 price_paths / random_rules / rule_signal / wealth_multiple 同一套公式：
// 合成的对数收益序列（随机游走 + 一个很弱的一阶自回归成分）、随机挑出来的规则族、
// 0/1 持仓、每换一次手扣 8 个基点。
// **本实验一个收益率数字都没有**：不报年化收益、不报夏普比率、不报净值绝对值；纵轴是
// “相对起点的倍数”（折算成老实口径的多少倍），没有货币单位。规则是**随机挑的**，不是策略建议。
// 随机数用 mulberry32（第 198 轮定）。
WQ.lab({
  title: ["实验 27.3 回测的四个陷阱",
          "Lab 27.3 The four traps in a backtest"],
  goal: ["先看一条老实的曲线：规则是随机挑出来的，四个开关一个都没开。然后一个一个打开——前视偏差（决定今天持不持仓时，把今天收盘才知道的收益也算进信号）、幸存者偏差（只留活到最后的一半标的）、不计交易成本、在三百条规则里挑样本内最好的那一条。每打开一个，那条“相对起点的倍数”的曲线就往上抬一截，单看每一截都不吓人。接着把四个一起打开：结果比四个单项之和大几十倍。要亲手撞上的就是这件事——**陷阱是相乘的，不是相加的**，所以“这几项各占多少”这种归因根本不成立。最后切到第二个场景，只扫尝试次数：样本内最好的那一条一路往上爬，而同一条规则到了样本外原地不动。",
         "Start from an honest curve: the rule was picked at random and all four switches are off. Then turn them on one at a time — look-ahead (today's close, known only afterwards, let into today's signal), survivorship (keep only the half that lasted), no trading costs, and reporting the best in-sample of three hundred rules. Each one lifts the 'multiple of the starting point' curve by a slice that looks harmless on its own. Then turn all four on at once: the result is tens of times larger than the four slices added up. That is what you are here to run into — the traps multiply, they do not add, so attributing 'how much each contributed' does not hold. Finally sweep the number of tries: the best in-sample value climbs while the same rule's out-of-sample value stays put."],
  scenes: [
    { id: "switches", name: ["四个开关", "The four switches"],
      problem: { title: ["问题：这四件事各偷走多少，加起来够不够", "Problem: how much does each steal, and do they add up?"],
                 text: ["回测报告里最常见的辩护是：“前视偏差有一点，交易成本少算了点，样本也挑过——但都不大，扣掉一些还是好的。”这个场景让你把这句话算一遍。四个开关单独打开，每一个都只把结果往好里修一点点；四个一起打开，结果好得面目全非。把读数里的“四个单项之和”与“当前这一档是基准的多少倍”并排看，就知道“扣掉一些”这句话错在哪里。",
                        "The commonest defence of a backtest is: 'there is a little look-ahead, the costs were understated, the sample was picked over — but none of it is large, discount a bit and it still stands.' This scene computes that sentence. Each switch alone nudges the result; all four together make it unrecognisable. Put 'the four singles added up' beside 'what this setting is a multiple of' and you will see where 'discount a bit' goes wrong."] } },
    { id: "tries", name: ["只扫尝试次数", "Sweep the number of tries"],
      problem: { title: ["问题：多试几条，挑出来的那条到底强在哪", "Problem: try more rules — where is the winner's strength?"],
                 text: ["在一族规则里多试几条，报样本内最好的那一条，这件事几乎没人觉得是作弊。这个场景把四十条互相独立的合成序列各做一遍：每条序列上都在前三分之一（样本内）挑最好的规则，再把同一条规则拿到后三分之二（样本外）去量。尝试次数一拖，样本内那条线一路往上爬——因为挑的就是最大值；样本外那条线几乎不动。两条线之间的距离，就是“挑出来的”那一部分。",
                        "Trying a few more rules and reporting the best in-sample is rarely felt to be cheating. Here forty independent synthetic series are each put through it: on every series the best rule is chosen on the first third and the same rule is then measured on the remaining two thirds. Drag the number of tries and the in-sample line climbs, because a maximum is what is being taken; the out-of-sample line barely moves. The distance between them is the part that was selected, not earned."] } },
  ],
  params: [
    { id: "look", name: ["① 前视偏差（0 关　1 开）", "1 look-ahead (0 off, 1 on)"], min: 0, max: 1, step: 1, value: 0, digits: 0 },
    { id: "surv", name: ["② 幸存者偏差（0 关　1 只留活到最后的一半）", "2 survivorship (0 off, 1 keep the survivors)"], min: 0, max: 1, step: 1, value: 0, digits: 0 },
    { id: "cost", name: ["③ 交易成本（1 照扣　0 不计）", "3 trading costs (1 charged, 0 ignored)"], min: 0, max: 1, step: 1, value: 1, digits: 0 },
    { id: "tries", name: ["④ 在多少条规则里挑样本内最好的", "4 how many rules to pick the best in-sample from"], min: 1, max: 300, step: 1, value: 1, digits: 0 },
  ],
  legend: [{ color: "var(--blue)", name: ["老实口径（终值定成 1 倍）", "the honest setting (final value set to 1)"] },
           { color: "var(--red)", name: ["当前这一档", "the current setting"] },
           { color: "var(--amber)", name: ["四个单项之和", "the four singles added up"] },
           { color: "var(--green)", name: ["样本外", "out of sample"] },
           { color: "var(--muted)", name: ["参照线", "reference"] }],
  tasks: [
    { id: "one", text: ["只打开①前视偏差（其余不动）：曲线抬到基准的多少倍？这个量在上线那一刻拿得到吗？",
                        "Turn on look-ahead alone: how many times the baseline does the curve reach, and could that quantity be had live?"],
      demo: { scene: "switches", set: { look: 1, surv: 0, cost: 1, tries: 1 }, press: [] } },
    { id: "two", text: ["关掉①，打开②幸存者偏差与③不计成本：这两个各是几倍？是不是“看着都不大”？",
                        "Turn look-ahead off and switch on survivorship and no-costs: how large is each, and do they look harmless?"],
      demo: { scene: "switches", set: { look: 0, surv: 1, cost: 0, tries: 1 }, press: [] } },
    { id: "pick", text: ["只开④：把尝试次数拖到 300（其余全关、成本照扣）。只挑一次最好的，又是几倍？四个单项之和是多少？",
                         "Switch 4 only: drag the tries to 300 with the rest off and costs charged. How large is picking the best, and what do the four singles add up to?"],
      demo: { scene: "switches", set: { tries: 300, look: 0, surv: 0, cost: 1 }, press: [] } },
    { id: "all", text: ["四个一起打开（前视、幸存者、不计成本、尝试 300 次）：现在是基准的多少倍？比四个单项之和大几倍？",
                        "Turn all four on: how many times the baseline now, and how many times larger than the four singles added up?"],
      demo: { scene: "switches", set: { look: 1, surv: 1, cost: 0, tries: 300 }, press: [] } },
    { id: "climb", text: ["切到第二个场景，把尝试次数拖到 300：样本内那条线爬到多少？样本外那条呢？两条线之间差多少？",
                          "In the second scene drag the tries to 300: how high does the in-sample line climb, where is the out-of-sample line, and how far apart are they?"],
      demo: { scene: "tries", set: { tries: 300, look: 0, surv: 0, cost: 1 }, press: [] } },
    { id: "back", text: ["把尝试次数拖回 1：两条线几乎挨在一起（差只有百分之几）。那么从 1 拖到 300 多出来的那一段，是赚来的还是挑出来的？",
                         "Drag the tries back to 1 and the two lines all but touch, a few percent apart. So was the gap between 1 and 300 earned, or merely selected?"],
      demo: { scene: "tries", set: { tries: 1, look: 0, surv: 0, cost: 1 }, press: [] } },
  ],
  think: ["把你们见过的一份回测报告拿出来，对着这四个开关逐条问：决定持仓用的每一个量，在那一刻真的拿得到吗？标的名单是什么时候定的，退市、停牌、并购的那些还在不在里面？成本按什么扣的，换手率是多少？这套参数一共试过多少组，报的是第几组？四条里只要答不上一条，这份报告的数就不能按“扣掉几个点”来折价——本实验量出来的差距是几十倍，不是几个点。",
          "Take a backtest report you have seen and put the four switches to it one by one: was every quantity used to decide a position really available at that moment? When was the list of instruments fixed, and are the delisted, suspended and merged ones still in it? How were costs charged, and at what turnover? How many parameter sets were tried, and which one is reported? If even one question has no answer, the report cannot be discounted by a few points: the gap measured here is tens of times, not a few points."],

  // ---------------- 合成序列与随机规则族（显式假设，与 _ch27 同一套公式）
  NA: 40, NS: 1200, VOL: 0.012, DRIFT: 0.0002, PRED: 0.06, COST: 0.0008,
  NTRY: 300, LBMAX: 20, RULE_SEED: 88, IN_FRAC: 3,

  rng(seed) {                                 // mulberry32（第 198 轮定）
    let a = (seed * 2654435761) >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a) >>> 0;
      t = (((t + Math.imul(t ^ (t >>> 7), 61 | t)) >>> 0) ^ t) >>> 0;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  },
  gauss(r) { const u = Math.max(r(), 1e-12), v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); },

  data() {
    if (this._d) return this._d;
    const r = this.rng(2703), R = [], cs = [], sd = [], tot = [];
    for (let j = 0; j < this.NA; j++) {
      const col = new Float64Array(this.NS);
      let prev = 0;
      for (let k = 0; k < this.NS; k++) {
        const x = this.DRIFT + this.PRED * prev + this.VOL * this.gauss(r);
        col[k] = x; prev = x;
      }
      R.push(col);
      const p = new Float64Array(this.NS + 1);
      let m = 0;
      for (let k = 0; k < this.NS; k++) { p[k + 1] = p[k] + col[k]; m += col[k]; }
      cs.push(p); tot.push(m);
      m /= this.NS;
      let v = 0;
      for (let k = 0; k < this.NS; k++) v += (col[k] - m) * (col[k] - m);
      sd.push(Math.sqrt(v / this.NS) + 1e-12);
    }
    const all = R.map((_, j) => j);
    const alive = all.slice().sort((p, q) => tot[q] - tot[p]).slice(0, this.NA / 2).sort((p, q) => p - q);
    const rr = this.rng(this.RULE_SEED), rules = [];
    for (let i = 0; i < this.NTRY; i++) {
      rules.push({ L: 1 + Math.floor(rr() * this.LBMAX), s: rr() < 0.5 ? -1 : 1, q: -0.4 + 0.8 * rr() });
    }
    this._d = { R, cs, sd, all, alive, rules, half: Math.round(this.NS / this.IN_FRAC) };
    return this._d;
  },

  // 一条规则在一条序列上的对数倍数（k0…k1−1 期）。look=true 把当天的收益也算进信号。
  one(j, rule, look, cost, k0, k1) {
    const d = this.data(), c = d.R[j], cs = d.cs[j], sd = d.sd[j], shift = look ? 0 : 1;
    let acc = 0, prev = 0;
    for (let k = k0; k < k1; k++) {
      const hi = k + 1 - shift;
      let pos = 0;
      if (hi - rule.L >= 0) { const m = (cs[hi] - cs[hi - rule.L]) / rule.L; pos = rule.s * m / sd > rule.q ? 1 : 0; }
      acc += pos * c[k] - cost * Math.abs(pos - prev);
      prev = pos;
    }
    return acc;
  },
  geo(sel, rule, look, cost, k0, k1) {        // 各条序列的几何平均（**中间量，只拿去做比值**）
    let s = 0;
    for (const j of sel) s += this.one(j, rule, look, cost, k0, k1);
    return Math.exp(s / sel.length);
  },
  path(sel, rule, look, cost) {               // 逐期的“相对起点的倍数”，每 5 期取一个点
    const d = this.data(), out = [];
    const acc = sel.map(() => 0), prev = sel.map(() => 0);
    for (let k = 0; k < this.NS; k++) {
      let s = 0;
      for (let q = 0; q < sel.length; q++) {
        const j = sel[q], cs = d.cs[j], sd = d.sd[j], shift = look ? 0 : 1, hi = k + 1 - shift;
        let pos = 0;
        if (hi - rule.L >= 0) { const m = (cs[hi] - cs[hi - rule.L]) / rule.L; pos = rule.s * m / sd > rule.q ? 1 : 0; }
        acc[q] += pos * d.R[j][k] - cost * Math.abs(pos - prev[q]);
        prev[q] = pos;
        s += acc[q];
      }
      if (k % 5 === 0 || k === this.NS - 1) out.push([k + 1, Math.exp(s / sel.length)]);
    }
    return out;
  },

  base() {                                    // 老实口径：四个开关全关，规则是随机挑的那一条
    if (this._b) return this._b;
    const d = this.data();
    this._b = { rule: d.rules[0], w: this.geo(d.all, d.rules[0], false, this.COST, 0, this.NS) };
    return this._b;
  },
  // 一个配置下 300 条规则各自的终值（算一次存起来，尝试次数就是这条前缀最大值）
  scan(look, surv, cost) {
    const key = [look ? 1 : 0, surv ? 1 : 0, cost].join("|");
    this._s = this._s || new Map();
    if (this._s.has(key)) return this._s.get(key);
    const d = this.data(), sel = surv ? d.alive : d.all;
    const ends = d.rules.map((r) => this.geo(sel, r, look, cost, 0, this.NS));
    const bestIdx = new Int32Array(this.NTRY);
    let bi = 0;
    for (let k = 0; k < this.NTRY; k++) { if (ends[k] > ends[bi]) bi = k; bestIdx[k] = bi; }
    const out = { ends, bestIdx, sel };
    this._s.set(key, out);
    return out;
  },
  conf(look, surv, cost, tries) {             // 当前这一档：规则、终值、是基准的多少倍
    const d = this.data(), sc = this.scan(look, surv, cost);
    const rule = tries <= 1 ? d.rules[0] : d.rules[sc.bestIdx[Math.min(tries, this.NTRY) - 1]];
    const w = tries <= 1 ? this.geo(sc.sel, d.rules[0], look, cost, 0, this.NS) : sc.ends[sc.bestIdx[tries - 1]];
    return { rule, sel: sc.sel, w, ratio: w / this.base().w, look, cost };
  },
  singles() {                                 // 四个开关**单独**打开，各是基准的多少倍
    if (this._sg) return this._sg;
    const d = this.data(), wb = this.base().w;
    const sc = this.scan(false, false, this.COST);
    const v = { look: this.geo(d.all, d.rules[0], true, this.COST, 0, this.NS) / wb,
                surv: this.geo(d.alive, d.rules[0], false, this.COST, 0, this.NS) / wb,
                cost: this.geo(d.all, d.rules[0], false, 0, 0, this.NS) / wb,
                pick: sc.ends[sc.bestIdx[this.NTRY - 1]] / wb };
    v.sum = v.look + v.surv + v.cost + v.pick;
    this._sg = v;
    return v;
  },
  // 第二个场景：四十条序列各挑各的——样本内一路爬，样本外不动
  sweep() {
    if (this._sw) return this._sw;
    const d = this.data(), half = d.half, nIn = [], nOut = [], mIn = [], mOut = [];
    for (const j of d.all) {
      const a = d.rules.map((r) => this.one(j, r, false, this.COST, 0, half));
      const b = d.rules.map((r) => this.one(j, r, false, this.COST, half, this.NS));
      nIn.push(a); nOut.push(b);
      mIn.push(a.reduce((p, q) => p + q, 0) / this.NTRY);
      mOut.push(b.reduce((p, q) => p + q, 0) / this.NTRY);
    }
    const bestv = d.all.map(() => -1e9), besti = d.all.map(() => 0), rows = [];
    for (let k = 0; k < this.NTRY; k++) {
      for (let q = 0; q < d.all.length; q++) if (nIn[q][k] > bestv[q]) { bestv[q] = nIn[q][k]; besti[q] = k; }
      let a = 0, b = 0;
      for (let q = 0; q < d.all.length; q++) { a += bestv[q] - mIn[q]; b += nOut[q][besti[q]] - mOut[q]; }
      rows.push([k + 1, Math.exp(a / d.all.length), Math.exp(b / d.all.length)]);
    }
    this._sw = rows;
    return rows;
  },

  reset(api, s) { },
  update(dt, api, s) { api.stop(); },

  readouts(api, s) {
    const q = api.p, look = Math.round(q.look) === 1, surv = Math.round(q.surv) === 1;
    const cost = Math.round(q.cost) === 1 ? this.COST : 0;
    const tries = Math.round(q.tries);
    const v = this.singles();
    if (api.scene === "tries") {
      const rows = this.sweep(), row = rows[Math.min(tries, this.NTRY) - 1];
      if (tries >= 300) api.done("climb");
      if (tries <= 1) api.done("back");
      return [[["试了多少条规则", "rules tried"], String(tries)],
              [["样本内最好的那条（比这一族的平均一条）", "best in sample, against the family's average rule"],
               "×" + row[1].toFixed(3)],
              [["同一条规则在样本外", "the same rule out of sample"], "×" + row[2].toFixed(3)],
              [["两者之差（挑出来的那一部分）", "the gap: the part that was selected"],
               "×" + (row[1] / row[2]).toFixed(3)],
              [["样本内窗口", "in-sample window"], api.T("前 " + this.data().half + " 期", "first " + this.data().half + " steps")],
              [["样本外窗口", "out-of-sample window"], api.T("后 " + (this.NS - this.data().half) + " 期", "last " + (this.NS - this.data().half) + " steps")],
              [["试 1 条时两者之差", "the gap at one try"], "×" + (rows[0][1] / rows[0][2]).toFixed(3)],
              [["这一幕不开任何偏差开关", "no bias switch is on in this scene"], api.T("只扫尝试次数", "only the tries move")]];
    }
    const c = this.conf(look, surv, cost, tries);
    const on = (look ? 1 : 0) + (surv ? 1 : 0) + (cost === 0 ? 1 : 0) + (tries > 1 ? 1 : 0);
    if (look && !surv && cost > 0 && tries <= 1) api.done("one");
    if (!look && surv && cost === 0 && tries <= 1) api.done("two");
    if (!look && !surv && cost > 0 && tries >= 300) api.done("pick");
    if (look && surv && cost === 0 && tries >= 300) api.done("all");
    return [[["打开了几个开关", "switches on"], on + " / 4"],
            [["①前视偏差单独打开", "look-ahead alone"], "×" + v.look.toFixed(2)],
            [["②幸存者偏差单独打开", "survivorship alone"], "×" + v.surv.toFixed(2)],
            [["③不计交易成本单独打开", "no trading costs alone"], "×" + v.cost.toFixed(2)],
            [["④在 300 条里挑最好单独打开", "best of 300 alone"], "×" + v.pick.toFixed(2)],
            [["四个单项加起来", "the four singles added up"], "×" + v.sum.toFixed(1)],
            [["当前这一档是基准的", "the current setting, against the baseline"],
             "×" + (c.ratio >= 100 ? c.ratio.toFixed(0) : c.ratio.toFixed(2))],
            [["当前这一档 ÷ 四个单项之和", "the current setting over the sum of the singles"],
             (c.ratio / v.sum >= 10 ? (c.ratio / v.sum).toFixed(0) : (c.ratio / v.sum).toFixed(2)) + api.T(" 倍", "×")]];
  },

  draw(api, s) {
    const { w, h } = api, q = api.p;
    const look = Math.round(q.look) === 1, surv = Math.round(q.surv) === 1;
    const cost = Math.round(q.cost) === 1 ? this.COST : 0;
    const tries = Math.round(q.tries);
    const v = this.singles(), wb = this.base().w;
    const top = 48, gh = Math.max(140, h - top - 62);
    if (api.scene === "switches") {
      const c = this.conf(look, surv, cost, tries);
      const ymax = 3.4, ymin = -0.6;
      const g = api.graph({ x: 64, y: top, w: w - 110, h: gh, ticks: false,
                            xmin: 0, xmax: this.NS, ymin, ymax,
                            xlabel: api.T("横轴：第几期（1200 期合成序列）", "step (1200 synthetic steps)"),
                            ylabel: api.T("纵轴：相对起点的倍数（折算成老实口径的多少倍，无货币单位）",
                                          "multiple of the starting point, expressed as a multiple of the honest setting") }).axes();
      for (let p = 0; p <= 3; p++) {
        g.text("×" + Math.pow(10, p).toFixed(0), -18, p, api.css("--muted"), 11, "right");
        g.hline(p, api.css("--grid"));
      }
      const lg = (x) => Math.max(ymin, Math.min(ymax, Math.log10(Math.max(x, 1e-6))));
      const basePath = this.path(this.data().all, this.base().rule, false, this.COST);
      g.pts(basePath.map((p) => [p[0], lg(p[1] / wb)]), api.css("--blue"), 2.6);
      g.text(api.T("老实口径（终值 ×1）", "the honest setting, final value ×1"),
             this.NS * 0.52, lg(1) + 0.18, api.css("--blue"), 12);
      g.hline(Math.log10(v.sum), api.css("--amber"));
      g.text(api.T(`四个单项之和 ×${v.sum.toFixed(1)}`, `the four singles added up, ×${v.sum.toFixed(1)}`),
             20, Math.log10(v.sum) + 0.12, api.css("--amber"), 12);
      const curPath = this.path(c.sel, c.rule, look, cost);
      g.pts(curPath.map((p) => [p[0], lg(p[1] / wb)]), api.css("--red"), 3.4);
      g.point(this.NS, lg(c.ratio), api.css("--red"),
              "×" + (c.ratio >= 100 ? c.ratio.toFixed(0) : c.ratio.toFixed(2)), -70, -12);
      const msg = c.ratio > v.sum
        ? api.T(`当前这一档已经是单项之和的 ${(c.ratio / v.sum).toFixed(0)} 倍——陷阱是相乘的`,
                `the current setting is already ${(c.ratio / v.sum).toFixed(0)}× the sum of the singles: the traps multiply`)
        : api.T("一个一个打开，每一个看着都不大——把四个一起打开再看一次",
                "one at a time each looks small; now turn all four on");
      g.text(msg, 20, ymax - 0.18, api.css("--ink"), 13);
      // 四个开关的状态条
      const names = [["① 前视偏差", "1 look-ahead", look], ["② 幸存者偏差", "2 survivorship", surv],
                     ["③ 不计成本", "3 no costs", cost === 0], ["④ 挑最好 " + tries + " 条", "4 best of " + tries, tries > 1]];
      names.forEach((nm, i) => {
        const x = 64 + i * (w - 128) / 4;
        api.rect(x, 16, (w - 160) / 4, 20, nm[2] ? api.css("--red") : api.css("--grid"), null);
        api.label(api.T(nm[0], nm[1]), x + 8, 30, nm[2] ? api.css("--bg") : api.css("--muted"), 12);
      });
      return;
    }
    const rows = this.sweep(), cur = rows[Math.min(tries, this.NTRY) - 1];
    let ymax = 1.05;
    for (const r of rows) ymax = Math.max(ymax, r[1], r[2]);
    const g = api.graph({ x: 64, y: top, w: w - 110, h: gh, ticks: false,
                          xmin: 0, xmax: Math.log10(300), ymin: 0.85, ymax: ymax * 1.08,
                          xlabel: api.T("横轴：试了多少条规则（对数刻度）", "rules tried (log scale)"),
                          ylabel: api.T("纵轴：相对起点的倍数（折算成这一族平均一条的多少倍，无货币单位）",
                                        "multiple of the starting point, against the family's average rule") }).axes();
    for (const tick of [1, 2, 5, 10, 30, 100, 300]) {
      g.text(String(tick), Math.log10(tick), 0.845, api.css("--muted"), 11, "center");
    }
    for (let yy = 0.9; yy <= ymax * 1.05; yy += 0.1) {
      g.text("×" + yy.toFixed(1), -0.03, yy, api.css("--muted"), 11, "right");
      g.hline(yy, api.css("--grid"));
    }
    g.pts(rows.map((r) => [Math.log10(r[0]), r[1]]), api.css("--red"), 3.2);
    g.pts(rows.map((r) => [Math.log10(r[0]), r[2]]), api.css("--green"), 3.2);
    g.hline(1.0, api.css("--muted"));
    g.vline(Math.log10(tries), api.css("--muted"));
    g.point(Math.log10(tries), cur[1], api.css("--red"), "×" + cur[1].toFixed(2));
    g.point(Math.log10(tries), cur[2], api.css("--green"), "×" + cur[2].toFixed(2));
    g.text(api.T("红：样本内最好的那一条（挑的就是最大值，所以只会往上爬）",
                 "red: the best in sample — a maximum, so it only climbs"),
           0.02, ymax * 1.05, api.css("--red"), 12);
    g.text(api.T("绿：同一条规则到了样本外（几乎不动）",
                 "green: the same rule out of sample, barely moving"),
           0.02, ymax * 1.005, api.css("--green"), 12);
    api.label(api.T(`四十条互相独立的合成序列各挑各的；样本内 ${this.data().half} 期，样本外 ${this.NS - this.data().half} 期`,
                    `forty independent synthetic series, each chosen on its own ${this.data().half} in-sample steps`),
              64, 28, api.css("--muted"), 13);
  },
});
