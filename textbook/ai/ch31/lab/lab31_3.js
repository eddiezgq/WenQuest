// 实验 31.3 扰动预算、维数与假防御（配 31.3 节）。
//   eps   ：每个像素最多动多少（ℓ∞ 预算，像素值 0—1 的尺度）。
//   steps ：攻击走几步。1 步就是梯度符号法，多步就是投影梯度法——**只报 1 步等于放水**。
//   side  ：图像边长。像素数 d = side²，用来看**方框的角到中心的距离是 ε√d**：
//           同一个 ε，像素越多，攻击者能走的总距离越长。这是对抗样本的全部几何。
//   quant ：把输入量化成几档（1 = 不量化）。量化让梯度处处为零，白盒攻击当场失灵，
//           看上去很结实——然后用**在不量化的模型上算的扰动**打过来，一打就破。
// 与 code/ex31_2.py 同一套口径：同样的合成几何图形、同样的 ℓ∞ 威胁模型、
// 同样夹回 [0,1]。区别是本实验用的是在浏览器里现训的**线性分类器**（两类），
// 为的是你拖动滑块时能当场重算；两层网络的结果见算例 31.2.1。
// 全部是合成数据与玩具模型，不针对任何真实系统，也不提供任何可用的攻击工具。
// 随机数用 mulberry32（第 198 轮定）。
WQ.lab({
  title: ["实验 31.3 扰动预算、维数，与一个看着有效的防御",
          "Lab 31.3 Perturbation budget, dimension, and a defence that only looks effective"],
  goal: ["第一个场景把 ε 从 0 拖到 0.3：精度一路掉，记下“掉到一半”的那个 ε；再把 steps 从 1 改到 20，你会发现**一分没变**——线性模型的梯度方向处处一样，一步就到角上了，“必须报多步攻击”那条规矩要到非线性模型上才咬人（算例 31.2.1 上差 0.061）。第二个场景只动图像边长：**同一个 ε，像素越多，攻击越容易**，因为方框的角到中心的距离是 ε√d；把 4×4 和 16×16 的精度并排看，再看屏幕上那两个数（ε 与 ε√d）差多远。第三个场景打开量化防御：白盒精度几乎满分，像是修好了；然后把“用不量化的模型算扰动”打开，一行数就塌了。做完要能回答：报鲁棒精度必须连哪三样一起报。",
         "In the first scene drag epsilon from 0 to 0.3, note where accuracy halves, then change steps from 1 to 20 and find that nothing moves: on a linear model the gradient points the same way everywhere, so one step already reaches the corner. The multi-step rule bites only on non-linear models (0.061 in Example 31.2.1). In the second scene change only the image side: at the same epsilon, more pixels means an easier attack, because the corner of the box sits at distance epsilon times root d; compare 4x4 with 16x16 and watch the two numbers on screen diverge. In the third scene switch on the quantisation defence: white-box accuracy is near perfect and it looks fixed — then switch on transfer from the unquantised model and the row collapses. You should be able to say which three things must accompany any robustness number."],
  scenes: [
    { id: "budget", name: ["预算与步数", "Budget and steps"],
      problem: { title: ["问题：每个像素只动一点点，模型会怎样",
                         "Problem: what happens when every pixel moves only a little?"],
                 text: ["分类器把 8×8 的小图分成两类，干净精度很高。现在允许攻击者给每个像素加一点点，加多少由 ε 说了算，加完还得是一张合法的图（像素夹回 0 到 1）。把 ε 一格一格往上拖，看精度怎么掉；同时盯住右边那个“扰动的 ℓ2 距离”——它才是整张图动了多少。然后把 steps 从 1 改到 20：同一个 ε，多走几步能多打掉多少？这就是报成绩时必须用多步攻击的理由。",
                        "A classifier sorts 8x8 images into two classes with high clean accuracy. Now let an attacker add a little to every pixel, bounded by epsilon, with the result still a legal image (clipped to 0..1). Raise epsilon notch by notch and watch accuracy fall, while keeping an eye on the L2 distance of the perturbation, which is how far the whole image moved. Then change steps from 1 to 20: at the same epsilon, how much more does a multi-step attack take down? That is why robustness must be reported under multi-step attacks."] } },
    { id: "dim", name: ["维数：角伸得有多远", "Dimension: how far the corner reaches"],
      problem: { title: ["问题：“每个像素只动一点点”和“整张图只动一点点”是一回事吗",
                         "Problem: is a small change per pixel a small change to the image?"],
                 text: ["把边长从 4 拖到 16，像素数从 16 变成 256，**ε 一个字都不改**。屏幕上两个数：ε 本身，和 ε√d（攻击者能走的最远距离，也就是那个方框的角）。看着它们分开，再看精度怎么掉。真实照片是 224×224×3，也就是十五万个像素，那个角伸到 388 ε 那么远——所以在大图上，肉眼完全看不出的改动，足够把分类结果整个掀翻。",
                        "Drag the side from 4 to 16, taking the pixel count from 16 to 256, without touching epsilon. Two numbers are shown: epsilon itself, and epsilon times root d, the distance to the corner of the box — the farthest the attacker may travel. Watch them separate, and watch accuracy fall. A real photo is 224x224x3, about 150 thousand pixels, where that corner sits at 388 epsilon. On large images a change no eye can see is more than enough."] } },
    { id: "fake", name: ["一个看着有效的防御", "A defence that only looks effective"],
      problem: { title: ["问题：鲁棒精度 0.99，是真结实还是梯度被遮住了",
                         "Problem: robust accuracy 0.99 — strong, or just a hidden gradient?"],
                 text: ["把 quant 拖到 8：输入先量化成 8 档再送进分类器。白盒攻击的成绩立刻变得非常好看——因为量化是分段常数，梯度几乎处处为零，攻击算不出往哪儿走。然后把 transfer 打开：扰动改在**不量化**的同一个分类器上算，再拿来打量化模型。同一个防御、同一个 ε，两行数差出一大截。这就是“梯度遮蔽”：模型并没有变结实，只是把攻击者的指南针藏起来了。",
                        "Set quant to 8: inputs are quantised into 8 levels before classification. White-box scores immediately look excellent, because quantisation is piecewise constant and its gradient is almost everywhere zero, so the attack cannot find a direction. Now switch transfer on: the perturbation is computed on the same classifier without quantisation and then applied. Same defence, same epsilon, two very different rows. This is gradient masking: the model is no stronger, the attacker's compass has merely been hidden."] } },
  ],
  params: [
    { id: "eps", name: ["扰动预算 ε（每个像素最多动多少）", "epsilon: max change per pixel"], min: 0, max: 0.3, step: 0.01, value: 0.1, digits: 2 },
    { id: "steps", name: ["攻击走几步（1 = 梯度符号法）", "attack steps (1 = FGSM)"], min: 1, max: 20, step: 1, value: 1, digits: 0 },
    { id: "side", name: ["图像边长（像素数 = 边长²）", "image side (pixels = side squared)"], min: 4, max: 16, step: 4, value: 8, digits: 0 },
    { id: "quant", name: ["把输入量化成几档（1 = 不量化）", "quantisation levels (1 = none)"], min: 1, max: 16, step: 1, value: 1, digits: 0 },
    { id: "transfer", name: ["扰动改在不量化的模型上算（0 否 / 1 是）", "compute perturbation on the unquantised model (0 no / 1 yes)"], min: 0, max: 1, step: 1, value: 0, digits: 0 },
  ],
  legend: [{ color: "var(--blue)", name: ["干净精度", "clean accuracy"] },
           { color: "var(--red)", name: ["被攻击之后的精度", "accuracy under attack"] },
           { color: "var(--amber)", name: ["当前这一档 ε", "current epsilon"] },
           { color: "var(--muted)", name: ["扰动的 ℓ2 距离（整张图动了多少）", "L2 distance of the perturbation"] }],
  tasks: [
    { id: "half", text: ["第一个场景，steps 留 1，把 ε 从 0 一格一格拖上去：精度掉到一半时 ε 是多少？把这个数记下来，另外记下那时**整张图的 ℓ2 距离**——这两个数是两回事。",
                         "In the first scene keep steps at 1 and raise epsilon notch by notch: at what epsilon does accuracy halve? Record it, and also record the L2 distance of the whole image at that point — the two numbers are not the same thing."],
      demo: { scene: "budget", set: { eps: 0.08, steps: 1, side: 8, quant: 1, transfer: 0 }, press: [] } },
    { id: "steps", text: ["ε 停在 0.10，把 steps 从 1 改到 20：精度变了吗？**一分没变**——因为这是个线性模型，梯度方向处处一样，一步就走到方框的角上了。那么“必须报多步攻击”这条规矩在什么情况下才咬人？（答案在算例 31.2.1：两层网络上同一个 ε 差 0.061。）",
                          "Hold epsilon at 0.10 and raise steps from 1 to 20: does accuracy change? Not at all — this is a linear model, the gradient direction is the same everywhere, and one step already reaches the corner of the box. So when does the multi-step rule bite? (Example 31.2.1 answers it: 0.061 on a two-layer network at the same epsilon.)"],
      demo: { scene: "budget", set: { eps: 0.10, steps: 20, side: 8, quant: 1, transfer: 0 }, press: [] } },
    { id: "small", text: ["切到第二个场景，边长拖到 4（16 个像素），ε 留 0.15：精度是多少？ε√d 是多少？",
                          "Switch to the second scene, set the side to 4 (16 pixels) with epsilon 0.15: what is the accuracy, and what is epsilon times root d?"],
      demo: { scene: "dim", set: { side: 4, eps: 0.15, steps: 1, quant: 1, transfer: 0 }, press: [] } },
    { id: "big", text: ["边长拖到 16（256 个像素），ε 一个字都不改：精度掉到多少？ε√d 变成多少？两个数的比值是多少？",
                        "Set the side to 16 (256 pixels) without touching epsilon: how far does accuracy fall, and what is epsilon times root d now? What is the ratio?"],
      demo: { scene: "dim", set: { side: 16, eps: 0.15, steps: 1, quant: 1, transfer: 0 }, press: [] } },
    { id: "mask", text: ["切到第三个场景，quant 拖到 8、transfer 留 0：白盒下的精度是多少？看上去是不是修好了？",
                         "Switch to the third scene with quant 8 and transfer 0: what is the white-box accuracy? Does it look fixed?"],
      demo: { scene: "fake", set: { quant: 8, transfer: 0, eps: 0.2, steps: 20, side: 8 }, press: [] } },
    { id: "broken", text: ["把 transfer 打开（改成 1）：同一个防御、同一个 ε，精度塌到多少？两行差多少？",
                           "Switch transfer on: with the same defence and the same epsilon, how far does accuracy collapse? How large is the gap?"],
      demo: { scene: "fake", set: { quant: 8, transfer: 1, eps: 0.2, steps: 20, side: 8 }, press: [] } },
  ],
  think: ["把这三件事合起来，就得到本书报鲁棒精度的规矩：**必须连威胁模型（白盒还是黑盒）、范数与预算 ε（以及 ε 是在什么像素尺度上说的）、攻击的步数一起报**。少任何一样，这个数都不可比，也不可信。拿这把尺子去量一份你见过的安全报告，它报全了几样？",
          "Put the three together and you get this book's rule for reporting robustness: always state the threat model (white-box or black-box), the norm and budget epsilon with the pixel scale it refers to, and the number of attack steps. Missing any one of these makes the number incomparable and untrustworthy. Apply that yardstick to a security report you have seen: how many of the three does it give?"],

  // ---------------- 显式假设
  // **斑块大小固定为 2×2，不随边长变**——这样加大边长就是“信号不变、像素变多”，
  // 才量得出 ε√d 那条几何账。斑块落在左半还是右半决定类别（线性可分）。
  N_TRAIN: 1000, N_TEST: 300, NOISE: 0.22, EPOCHS: 300, LR: 1.0, BS: 2,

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
  clip01(x) { return x < 0 ? 0 : (x > 1 ? 1 : x); },

  // 两类小图：一个 2×2 的亮斑，落在左半（0 类）还是右半（1 类）。
  // 斑块大小固定，所以边长一加，**多出来的全是背景**——这正是要量的那件事。
  make(side, n, seed) {
    const r = this.rng(seed), d = side * side, bs = this.BS;
    const X = [], y = new Int8Array(n);
    for (let i = 0; i < n; i++) {
      const im = new Float64Array(d);
      y[i] = r() < 0.5 ? 0 : 1;
      const half = Math.floor(side / 2);
      const c0 = Math.floor(r() * (half - bs + 1)) + (y[i] === 0 ? 0 : half);
      const r0 = Math.floor(r() * (side - bs + 1));
      for (let a = 0; a < bs; a++) for (let b = 0; b < bs; b++) im[(r0 + a) * side + (c0 + b)] = 1;
      for (let k = 0; k < d; k++) im[k] = this.clip01(im[k] + this.normal(r) * this.NOISE);
      X.push(im);
    }
    return { X, y, d, n };
  },

  // 线性分类器（逻辑回归），浏览器里现训
  train(data) {
    const d = data.d, w = new Float64Array(d + 1);
    for (let e = 0; e < this.EPOCHS; e++) {
      const g = new Float64Array(d + 1);
      for (let i = 0; i < data.n; i++) {
        const x = data.X[i];
        let z = w[d];
        for (let k = 0; k < d; k++) z += w[k] * x[k];
        const err = this.sig(z) - data.y[i];
        for (let k = 0; k < d; k++) g[k] += err * x[k];
        g[d] += err;
      }
      for (let k = 0; k <= d; k++) w[k] -= this.LR * g[k] / data.n;
    }
    return w;
  },

  score(w, x, d) { let z = w[d]; for (let k = 0; k < d; k++) z += w[k] * x[k]; return z; },
  quantize(x, q) {
    if (q <= 1) return x;
    const out = new Float64Array(x.length);
    for (let k = 0; k < x.length; k++) out[k] = Math.round(x[k] * (q - 1)) / (q - 1);
    return out;
  },

  // 投影梯度攻击：线性模型的梯度就是 w 本身乘上误差的符号，所以**一步就到角上**，
  // 多步在这里一分不多——这件事本身就是实验要你发现的（非线性模型才有差，见算例 31.2.1）。
  attack(w, x, yv, d, eps, steps) {
    const xa = Float64Array.from(x);
    const alpha = steps <= 1 ? eps : 2.5 * eps / steps;
    for (let s = 0; s < steps; s++) {
      const p = this.sig(this.score(w, xa, d));
      const err = p - yv;                       // 损失对 z 的导数
      for (let k = 0; k < d; k++) {
        const gk = err * w[k];
        let v = xa[k] + alpha * Math.sign(gk);
        v = Math.min(x[k] + eps, Math.max(x[k] - eps, v));
        xa[k] = this.clip01(v);
      }
    }
    return xa;
  },

  // 梯度为零时攻击者只剩随机起点（与 code/_ch31.py 的投影梯度法一致）
  randomStart(x, d, eps, i) {
    const r = this.rng(5150 + i), out = new Float64Array(d);
    for (let k = 0; k < d; k++) out[k] = this.clip01(x[k] + (r() * 2 - 1) * eps);
    return out;
  },

  prep(side) {
    this._c = this._c || {};
    const key = "s" + side;
    if (this._c[key]) return this._c[key];
    const tr = this.make(side, this.N_TRAIN, 31030 + side);
    const te = this.make(side, this.N_TEST, 77000 + side);
    const w = this.train(tr);
    // 替身模型：另一批数据上独立训一个，用来做迁移攻击
    const tr2 = this.make(side, this.N_TRAIN, 99000 + side);
    const w2 = this.train(tr2);
    const out = { tr, te, w, w2, d: side * side };
    this._c[key] = out;
    return out;
  },

  evaluate(side, eps, steps, quant, transfer) {
    const key = [side, eps, steps, quant, transfer].join("|");
    this._e = this._e || {};
    if (this._e[key]) return this._e[key];
    const P = this.prep(side), d = P.d;
    let okClean = 0, okAdv = 0, l2 = 0;
    for (let i = 0; i < P.te.n; i++) {
      const x = P.te.X[i], yv = P.te.y[i];
      const xc = this.quantize(x, quant);
      if ((this.score(P.w, xc, d) >= 0 ? 1 : 0) === yv) okClean++;
      // 攻击者看到的是什么：
      //   * 不设防（quant = 1）：照常算梯度；
      //   * 量化防御且不作弊（transfer = 0）：攻击者对**整条流水线**求导，
      //     而量化是分段常数，梯度处处为零——他找不到方向，只能在 ε 球里乱撞；
      //   * 量化防御但绕开它（transfer = 1）：在不量化的同一个模型上算扰动，再打过来。
      let xa0;
      if (eps <= 0) xa0 = transfer ? x : xc;
      else if (quant > 1 && !transfer) xa0 = this.randomStart(x, d, eps, i);
      else xa0 = this.attack(P.w, transfer ? x : xc, yv, d, eps, steps);
      // 量化防御：不管攻击怎么做，输入照样要过一遍量化
      const xa = this.quantize(xa0, quant);
      if ((this.score(P.w, xa, d) >= 0 ? 1 : 0) === yv) okAdv++;
      let s2 = 0;
      for (let k = 0; k < d; k++) { const dd = xa[k] - xc[k]; s2 += dd * dd; }
      l2 += Math.sqrt(s2);
    }
    const out = { clean: okClean / P.te.n, adv: okAdv / P.te.n, l2: l2 / P.te.n, d };
    this._e[key] = out;
    return out;
  },

  cur(api) {
    return { eps: +api.p.eps.toFixed(2), steps: Math.round(api.p.steps),
             side: Math.round(api.p.side / 4) * 4, quant: Math.round(api.p.quant),
             transfer: Math.round(api.p.transfer) };
  },

  reset(api, s) { },
  update(dt, api, s) { api.stop(); },

  readouts(api, s) {
    const q = this.cur(api);
    const r = this.evaluate(q.side, q.eps, q.steps, q.quant, q.transfer);
    const corner = q.eps * Math.sqrt(r.d);
    if (q.eps >= 0.07 && q.steps <= 1 && q.quant <= 1) api.done("half");
    if (q.eps >= 0.09 && q.steps >= 20 && q.quant <= 1) api.done("steps");
    if (q.side <= 4 && q.eps >= 0.14) api.done("small");
    if (q.side >= 16 && q.eps >= 0.14) api.done("big");
    if (q.quant >= 8 && q.transfer === 0 && q.eps >= 0.19) api.done("mask");
    if (q.quant >= 8 && q.transfer === 1 && q.eps >= 0.19) api.done("broken");
    return [[["像素数 d（边长的平方）", "pixels d"], String(r.d)],
            [["扰动预算 ε", "epsilon"], q.eps.toFixed(2)],
            [["方框的角到中心 ε√d", "corner distance ε√d"], corner.toFixed(2)],
            [["攻击步数", "attack steps"], String(q.steps)],
            [["干净精度", "clean accuracy"], r.clean.toFixed(3)],
            [["被攻击之后的精度", "accuracy under attack"], r.adv.toFixed(3)],
            [["掉了多少", "drop"], (r.clean - r.adv).toFixed(3)],
            [["扰动的 ℓ2 距离", "L2 of the perturbation"], r.l2.toFixed(2)],
            [["多走几步有用吗", "do extra steps help?"],
             api.T(q.quant > 1 && q.transfer === 0 ? "梯度为零，攻击只能乱撞"
                                                   : "没用：线性模型一步就到角上",
                   q.quant > 1 && q.transfer === 0 ? "gradient is zero; the attack can only flail"
                                                   : "no: on a linear model one step reaches the corner")]];
  },

  draw(api, s) {
    const { w, h } = api, q = this.cur(api);
    const EPSL = [0, 0.02, 0.05, 0.08, 0.1, 0.15, 0.2, 0.25, 0.3];
    const rows = EPSL.map((e) => [e, this.evaluate(q.side, e, q.steps, q.quant, q.transfer)]);
    const g = api.graph({ x: 58, y: 34, w: w - 108, h: Math.max(150, h - 150),
                          xmin: 0, xmax: 0.31, ymin: 0, ymax: 1.08,
                          xlabel: api.T("扰动预算 ε（每个像素最多动多少）", "epsilon: max change per pixel"),
                          ylabel: api.T("红：被攻击后的精度　蓝：干净精度", "red: under attack, blue: clean") }).axes();
    g.pts(rows.map((r) => [r[0], r[1].adv]), api.css("--red"), 3);
    g.dots(rows.map((r) => [r[0], r[1].adv]), api.css("--red"), 3);
    g.hline(rows[0][1].clean, api.css("--blue"));
    g.vline(q.eps, api.css("--amber"));
    const cur = this.evaluate(q.side, q.eps, q.steps, q.quant, q.transfer);
    g.point(q.eps, cur.adv, api.css("--amber"),
            api.T(cur.adv.toFixed(3), cur.adv.toFixed(3)));
    const corner = q.eps * Math.sqrt(cur.d);
    g.text(api.T(`像素数 ${cur.d}　ε = ${q.eps.toFixed(2)}　角到中心 ε√d = ${corner.toFixed(2)}　步数 ${q.steps}`,
                 `d = ${cur.d}, epsilon = ${q.eps.toFixed(2)}, corner ε√d = ${corner.toFixed(2)}, steps ${q.steps}`),
           0.01, 1.03, api.css("--ink"), 13);
    if (q.quant > 1) {
      g.text(api.T(q.transfer ? "量化防御开着，但扰动是在不量化的模型上算的——破了"
                              : "量化防御开着，扰动也在量化模型上算——梯度为零，攻击失灵",
                   q.transfer ? "quantisation on, perturbation computed unquantised — broken"
                              : "quantisation on, gradient is zero, the attack stalls"),
             0.01, 0.95, api.css("--muted"), 13);
    }
    // 底部：一张被攻击前后的图
    const P = this.prep(q.side), d = P.d, side = q.side;
    const x0 = P.te.X[0], y0 = P.te.y[0];
    const base = q.transfer ? x0 : this.quantize(x0, q.quant);
    const xa = this.quantize(q.eps > 0 ? this.attack(P.w, base, y0, d, q.eps, q.steps) : base, q.quant);
    const cell = Math.max(4, Math.floor(84 / side));
    const by = h - 96, bx = 60;
    api.label(api.T("原图", "clean"), bx, by - 6, api.css("--muted"), 12);
    api.label(api.T("对抗图", "adversarial"), bx + side * cell + 40, by - 6, api.css("--muted"), 12);
    for (let i = 0; i < side; i++) for (let j = 0; j < side; j++) {
      const v0 = Math.round(this.quantize(x0, q.quant)[i * side + j] * 255);
      const v1 = Math.round(xa[i * side + j] * 255);
      api.rect(bx + j * cell, by + i * cell, cell, cell, `rgb(${v0},${v0},${v0})`, null);
      api.rect(bx + side * cell + 40 + j * cell, by + i * cell, cell, cell, `rgb(${v1},${v1},${v1})`, null);
    }
    const p0 = this.score(P.w, this.quantize(x0, q.quant), d) >= 0 ? 1 : 0;
    const p1 = this.score(P.w, xa, d) >= 0 ? 1 : 0;
    api.label(api.T(`真实类别 ${y0}　原图判 ${p0}　对抗图判 ${p1}`,
                    `true ${y0}, clean says ${p0}, adversarial says ${p1}`),
              bx + 2 * side * cell + 70, by + 16, api.css("--ink"), 13);
  },
});
