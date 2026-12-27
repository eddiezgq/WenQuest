// 实验 M0.8 学习率与地形：四种结局，以及把山谷压圆（配 M0.7、M0.8 节）。
// 两个场景：
//   walk  ：同一片地形、同一个起点，拖学习率看小球走出太慢／刚好／震荡／发散四种结局；
//   round ：拖“谷有多扁”（条件数），看同一个学习率怎么从难缠变好用——归一化干的就是这件事。
// 地形取 L = (x² + k y²)/2，梯度与等值线都能当场算出来，浏览器里现算，不需要显卡。
WQ.lab({
  title: ["实验 M0.8 下山：学习率、震荡与发散", "Lab M0.8 Descent: learning rate, oscillation and divergence"],
  goal: ["亲手把学习率从小调到大，看着同一个小球走出四种完全不同的结局，并找出这片地形上发散的那条分界线。再把山谷压圆，看同一个学习率立刻变好用——这就是归一化为什么有效。",
         "Turn the learning rate up by hand and watch the same ball produce four completely different outcomes; find the threshold where it diverges. Then make the valley round and watch the same learning rate suddenly work — which is why normalisation helps."],
  scenes: [
    { id: "walk", name: ["四种结局", "Four outcomes"],
      problem: { title: ["问题：一步该迈多大", "Problem: how big a step"],
                 text: ["方向由梯度给出，但一步迈多大要自己定。太小，几万步还在半山腰；太大，一步跨过谷底弹到对面坡上，越弹越高直接发散。中间那一段才是能用的，而它比大多数人想的窄。",
                        "The gradient gives the direction, but the step size is yours to choose. Too small and you are still on the hillside after thousands of steps; too large and you overshoot the valley, bounce higher each time, and diverge. The usable band in between is narrower than most people expect."] } },
    { id: "round", name: ["把谷压圆", "Round the valley"],
      problem: { title: ["问题：为什么同样的学习率，换个地形就不行", "Problem: why the same rate fails on another landscape"],
                 text: ["真实的损失地形，山谷往往又细又长。小球在谷壁上，脚下最陡的方向横着指向对面谷壁，于是它来回撞墙，沿谷底却几乎没动。谷有多扁，用条件数衡量。归一化做的就是把扁椭圆压回接近圆形。",
                        "Real loss landscapes have long narrow valleys. On the wall of such a valley the steepest direction points across it, so the ball bounces between the walls and barely advances along the floor. How narrow the valley is, is the condition number; normalisation squeezes the ellipse back towards a circle."] } },
  ],
  params: [
    { id: "lr", name: ["学习率 η", "learning rate"], min: 0.005, max: 0.22, step: 0.005, value: 0.03, digits: 3 },
    { id: "kappa", name: ["谷有多扁（条件数）", "how narrow (condition number)"], min: 1, max: 30, step: 1, value: 12, digits: 0 },
    { id: "steps", name: ["走几步", "steps"], min: 5, max: 120, step: 5, value: 40, digits: 0 },
  ],
  legend: [{ color: "var(--blue)", name: ["等值线", "contours"] },
           { color: "var(--amber)", name: ["走过的路", "the path"] },
           { color: "var(--red)", name: ["起点", "start"] }],
  tasks: [
    { id: "slow", text: ["把学习率调到 0.01，走 40 步：损失还剩多少？小球到谷底了吗？",
                         "Set the rate to 0.01 and take 40 steps: how much loss is left, and did the ball reach the floor?"],
      demo: { scene: "walk", set: { lr: 0.01, kappa: 12, steps: 40 }, press: [] } },
    { id: "good", text: ["调到 0.08：40 步之后损失降到百分之一以下了吗？这就是「刚好」。",
                         "Set it to 0.08: after 40 steps is the loss below a hundredth? That is 'just right'."],
      demo: { scene: "walk", set: { lr: 0.08, kappa: 12, steps: 40 }, press: [] } },
    { id: "osc", text: ["调到 0.16：数一数小球穿过谷底几次。它还在靠近吗？",
                        "Set it to 0.16: count how many times the ball crosses the valley floor. Is it still getting closer?"],
      demo: { scene: "walk", set: { lr: 0.16, kappa: 12, steps: 40 }, press: [] } },
    { id: "diverge", text: ["一格一格往上调，找出这片地形上第一个会发散的学习率。把它和 2/条件数 比一比。",
                            "Step the rate up until it first diverges. Compare that value with 2 divided by the condition number."],
      demo: { scene: "walk", set: { lr: 0.18, kappa: 12, steps: 40 }, press: [] } },
    { id: "round", text: ["切到「把谷压圆」，学习率固定 0.16，把条件数从 12 调到 1：同样的学习率，结果变成什么样？",
                          "Switch to the round-valley scene, keep the rate at 0.16 and take the condition number from 12 down to 1: what happens to the same learning rate?"],
      demo: { scene: "round", set: { lr: 0.16, kappa: 1, steps: 40 }, press: [] } },
  ],
  think: ["这片地形上，发散的临界学习率恰好是 2 除以条件数。把条件数调成 25，临界值应当是多少？验证一下。",
          "Here the critical rate is exactly 2 divided by the condition number. Set it to 25 and predict the threshold, then check."],

  // ---------- 地形：L = (x² + k y²)/2，梯度 (x, k y)
  run(p) {
    const k = p.kappa;
    let x = 2.0, y = 1.0;
    const path = [[x, y]];
    let cross = 0, blew = false;
    for (let i = 0; i < p.steps; i++) {
      const py = y;
      x -= p.lr * x;
      y -= p.lr * k * y;
      if (py * y < 0) cross++;
      if (!isFinite(x) || !isFinite(y) || Math.abs(x) > 1e6 || Math.abs(y) > 1e6) { blew = true; break; }
      path.push([x, y]);
    }
    const loss = blew ? Infinity : (x * x + k * y * y) / 2;
    return { path, loss, cross, blew, crit: 2 / k };
  },
  readouts(api) {
    const p = api.p, r = this.run(p);
    if (p.lr <= 0.015) api.done("slow");
    if (Math.abs(p.lr - 0.08) < 1e-6 && r.loss < 0.01) api.done("good");
    if (r.cross >= 8 && !r.blew) api.done("osc");
    if (r.blew || r.loss > 1e4) api.done("diverge");
    if (api.scene === "round" && p.kappa <= 2 && p.lr >= 0.12 && r.loss < 0.01) api.done("round");
    return [[["走完后的损失", "loss after the walk"], r.blew ? "发散（溢出）" : api.fmt(r.loss, 4)],
            [["穿过谷底几次", "crossings of the floor"], String(r.cross)],
            [["这片地形的临界学习率 2/κ", "critical rate 2/kappa"], api.fmt(r.crit, 3)],
            [["现在这个学习率", "your rate"], api.fmt(p.lr, 3) + (p.lr >= r.crit ? api.T("（已过临界，必发散）", " (past the threshold)") : "")],
            [["结论", "verdict"], r.blew ? api.T("发散", "diverges")
              : r.cross >= 8 ? api.T("震荡，但还在靠近", "oscillating but converging")
              : r.loss > 0.5 ? api.T("太慢", "too slow") : api.T("收敛", "converged")]];
  },
  draw(api) {
    const { w, h } = api, p = api.p, r = this.run(p);
    const lim = 2.8, s = Math.min(w - 40, h - 56) / (2 * lim);
    const cx = w / 2, cy = (h - 26) / 2;
    const X = (x) => cx + x * s, Y = (y) => cy - y * s;
    // 等值线：L = c 是椭圆 x²/(2c) + y²/(2c/k) = 1
    for (let i = 1; i <= 10; i++) {
      const c = i * i * 0.09, a = Math.sqrt(2 * c), b = Math.sqrt(2 * c / p.kappa);
      let px = null;
      for (let t = 0; t <= 120; t++) {
        const th = t / 120 * 2 * Math.PI;
        const u = [X(a * Math.cos(th)), Y(b * Math.sin(th))];
        if (px) api.line(px[0], px[1], u[0], u[1], api.css("--blue"), 1);
        px = u;
      }
    }
    api.line(X(-lim), Y(0), X(lim), Y(0), api.css("--grid"), 1);
    api.line(X(0), Y(-lim), X(0), Y(lim), api.css("--grid"), 1);
    let prev = null;
    for (const [x, y] of r.path) {
      const u = [X(Math.max(-lim, Math.min(lim, x))), Y(Math.max(-lim, Math.min(lim, y)))];
      if (prev) api.line(prev[0], prev[1], u[0], u[1], api.css("--amber"), 2.2);
      api.rect(u[0] - 2, u[1] - 2, 4, 4, api.css("--amber"), api.css("--amber"));
      prev = u;
    }
    const st = r.path[0];
    api.rect(X(st[0]) - 4, Y(st[1]) - 4, 8, 8, api.css("--red"), api.css("--red"));
    api.label(api.T(`η = ${p.lr.toFixed(3)}　条件数 = ${p.kappa}　${r.blew ? "发散了" : "损失 " + r.loss.toExponential(2)}`,
                    `eta = ${p.lr.toFixed(3)}, condition number = ${p.kappa}, ${r.blew ? "diverged" : "loss " + r.loss.toExponential(2)}`),
              14, h - 10, api.css("--muted"), 12);
  },
});
