// 实验 M0.3 调色盘：基、维数、子空间与投影（配 M0.3 节）。
// 两个场景：
//   mix     ：手里有几支颜料，调出来的颜色落在哪——去掉一支，能调的范围从整个空间塌成一个平面；
//   project ：想要的颜色不在那一片里，于是作垂线找垂足，调一个最接近的——这就是投影、就是最小二乘。
// 颜色就是三维向量（红、绿、蓝各一个分量），所有计算在浏览器里现算。
WQ.lab({
  title: ["实验 M0.3 调色盘：基、子空间与投影", "Lab M0.3 The palette: basis, subspace and projection"],
  goal: ["用一盒颜料把向量空间弄明白：手里的颜料就是「基」，最少要几支就是「维数」，能调出的那一片就是「子空间」。再给一个调不出的颜色，看作垂线找垂足怎么调出最接近的那一个——这就是投影，也就是最小二乘。",
         "Use a box of paints to see what a vector space is: the paints are the basis, the fewest you need is the dimension, and what you can mix is the subspace. Then take a colour you cannot mix and watch the perpendicular foot give you the closest one — projection, and with it least squares."],
  scenes: [
    { id: "mix", name: ["能调出哪些", "What you can mix"],
      problem: { title: ["问题：手上这几支，能调出多少颜色", "Problem: what can these paints make"],
                 text: ["红、绿、蓝三支，各挤多少由你定，调出的每种颜色都是 a×红 + b×绿 + c×蓝。所有能调出来的颜色合在一起，就是一个向量空间。收走一支会怎样？再加一支「黄＝红＋绿」又会怎样？",
                        "With red, green and blue in any amounts, every colour you mix is a×red + b×green + c×blue; all of them together form a vector space. What happens if you remove one? And if you add an orange that is already red plus green?"] } },
    { id: "project", name: ["调不出就调最接近的", "The nearest colour"],
      problem: { title: ["问题：想要的颜色不在那一片里", "Problem: the colour you want is out of reach"],
                 text: ["把蓝收走，只剩红和绿，能调的只是一个平面。现在要一个带蓝的颜色——调不出来。但总得交差：从那个颜色向平面作垂线，垂足就是平面上离它最近的点。最短的那条连线一定垂直于平面，这就是最小二乘的全部道理。",
                        "Without blue you can only reach a plane. Asked for a colour with blue in it, you cannot mix it — so you mix the nearest one: drop a perpendicular onto the plane and take its foot. The shortest connection is always perpendicular, and that is the whole of least squares."] } },
  ],
  params: [
    { id: "useB", name: ["带上蓝色颜料（0 = 收走）", "keep the blue paint (0 = remove)"], min: 0, max: 1, step: 1, value: 1, digits: 0 },
    { id: "extra", name: ["再加一支黄＝红+绿（0 = 不加）", "add orange = red + green (0 = no)"], min: 0, max: 1, step: 1, value: 0, digits: 0 },
    { id: "tr", name: ["想要的颜色：红的分量", "target: red"], min: 0, max: 1, step: 0.05, value: 0.62, digits: 2 },
    { id: "tg", name: ["想要的颜色：绿的分量", "target: green"], min: 0, max: 1, step: 0.05, value: 0.45, digits: 2 },
    { id: "tb", name: ["想要的颜色：蓝的分量", "target: blue"], min: 0, max: 1, step: 0.05, value: 0.75, digits: 2 },
  ],
  legend: [{ color: "var(--blue)", name: ["想要的颜色", "the colour you want"] },
           { color: "var(--amber)", name: ["调得最接近的那个", "the nearest you can mix"] },
           { color: "var(--red)", name: ["差的那一段（垂线）", "what is missing (the perpendicular)"] }],
  tasks: [
    { id: "three", text: ["三支颜料都在，维数是几？想要的颜色调得出来吗，差多少？",
                          "With all three paints, what is the dimension? Can you mix the target, and by how much do you miss?"],
      demo: { scene: "mix", set: { useB: 1, extra: 0 }, press: [] } },
    { id: "extra", text: ["再加一支「黄＝红＋绿」：维数变成 4 了吗？为什么？",
                          "Add an orange that equals red plus green: does the dimension become 4? Why not?"],
      demo: { scene: "mix", set: { useB: 1, extra: 1 }, press: [] } },
    { id: "drop", text: ["把蓝收走：维数变成几？能调出的那一片是什么形状？",
                         "Remove the blue: what is the dimension now, and what shape is the reachable set?"],
      demo: { scene: "mix", set: { useB: 0, extra: 0 }, press: [] } },
    { id: "foot", text: ["切到「调不出就调最接近的」，蓝仍然收走：垂足的配方是多少？差的那一段指向哪个方向？",
                         "Switch to the nearest-colour scene with the blue still removed: what is the recipe at the foot, and which way does the gap point?"],
      demo: { scene: "project", set: { useB: 0, extra: 0, tr: 0.62, tg: 0.45, tb: 0.75 }, press: [] } },
    { id: "zero", text: ["把想要的颜色的蓝分量调到 0：差的那一段变成多少？为什么？",
                         "Set the target's blue component to 0: what happens to the gap, and why?"],
      demo: { scene: "project", set: { useB: 0, extra: 0, tb: 0 }, press: [] } },
  ],
  think: ["投影矩阵「投两次等于投一次」。在这个实验里，这句话对应什么操作？",
          "A projection applied twice equals applying it once. Which action in this lab is that?"],

  // ---------- 手上的颜料（每支是一个三维向量）与它们张成的子空间
  paints(p) {
    const v = [[1, 0, 0], [0, 1, 0]];
    if (p.useB) v.push([0, 0, 1]);
    if (p.extra) v.push([1, 1, 0]);          // 黄＝红＋绿，线性相关，不增加维数
    return v;
  },
  dim(p) { return p.useB ? 3 : 2; },          // 黄是红绿调出来的，白带的
  // 蓝被收走时，子空间就是 z = 0 的平面：投影＝把第三个分量砍掉
  project(p, t) { return p.useB ? t.slice() : [t[0], t[1], 0]; },
  readouts(api) {
    const p = api.p, t = [p.tr, p.tg, p.tb];
    const f = this.project(p, t);
    const gap = Math.hypot(t[0] - f[0], t[1] - f[1], t[2] - f[2]);
    if (p.useB && !p.extra) api.done("three");
    if (p.extra) api.done("extra");
    if (!p.useB) api.done("drop");
    if (api.scene === "project" && !p.useB) api.done("foot");
    if (api.scene === "project" && !p.useB && Math.abs(p.tb) < 1e-9) api.done("zero");
    return [[["手上几支颜料", "paints in hand"], String(this.paints(p).length)],
            [["其中线性无关的有几支（＝维数）", "linearly independent (= dimension)"], String(this.dim(p))],
            [["能调出的那一片", "what you can reach"],
             this.dim(p) === 3 ? api.T("整个颜色空间", "the whole colour space") : api.T("一个平面（z = 0）", "a plane (z = 0)")],
            [["最接近的配方（红/绿/蓝）", "nearest recipe (R/G/B)"],
             f.map((x) => api.fmt(x, 2)).join(" / ")],
            [["差的那一段有多长", "length of the gap"], api.fmt(gap, 3) + (gap < 1e-9 ? api.T("（正好调得出）", " (exactly reachable)") : "")]];
  },
  draw(api) {
    const { w, h } = api, p = api.p;
    const t = [p.tr, p.tg, p.tb], f = this.project(p, t);
    // 等轴测投影：把三维画到平面上
    const s = Math.min(w - 120, h - 110) / 2.4, ox = w / 2 - s * 0.15, oy = h / 2 + s * 0.55;
    const P = (v) => [ox + (v[0] - v[1]) * s * 0.72, oy - (v[2] * s * 0.86 + (v[0] + v[1]) * s * 0.34)];
    // z = 0 的那个平面（红绿调得出的一片）
    const corners = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]].map(P);
    for (let i = 0; i < 4; i++) api.line(...corners[i], ...corners[(i + 1) % 4], api.css("--grid"), 1.4);
    api.label(api.T("红绿调得出的那一片", "what red and green reach"), corners[2][0] - 40, corners[2][1] + 16, api.css("--muted"), 11);
    // 三支颜料
    const axes = [[[1, 0, 0], "#d62728", api.T("红", "red")], [[0, 1, 0], "#2ca02c", api.T("绿", "green")],
                  [[0, 0, 1], "#1f77b4", api.T("蓝", "blue")]];
    for (const [v, col, name] of axes) {
      const on = v[2] === 0 || p.useB;
      const a = P([0, 0, 0]), b = P(v);
      api.line(a[0], a[1], b[0], b[1], on ? col : api.css("--grid"), on ? 2.6 : 1.2);
      api.label(on ? name : name + api.T("（收走了）", " (removed)"), b[0] + 6, b[1] - 4, on ? col : api.css("--muted"), 12);
    }
    if (p.extra) {
      const a = P([0, 0, 0]), b = P([1, 1, 0]);
      api.line(a[0], a[1], b[0], b[1], api.css("--amber"), 2.0);
      api.label(api.T("黄（＝红+绿，白带的）", "orange (= red + green, redundant)"), b[0] + 6, b[1] + 12, api.css("--amber"), 11);
    }
    // 想要的颜色、垂足、垂线
    const tp = P(t), fp = P(f);
    api.line(tp[0], tp[1], fp[0], fp[1], api.css("--red"), 2.4);
    api.rect(tp[0] - 5, tp[1] - 5, 10, 10, api.css("--blue"), api.css("--blue"));
    api.rect(fp[0] - 5, fp[1] - 5, 10, 10, api.css("--amber"), api.css("--amber"));
    api.label(api.T("想要的颜色", "the colour you want"), tp[0] + 9, tp[1] - 6, api.css("--blue"), 12);
    api.label(api.T("垂足＝最接近的", "the foot: the nearest"), fp[0] + 9, fp[1] + 14, api.css("--amber"), 12);
    const gap = Math.hypot(t[0] - f[0], t[1] - f[1], t[2] - f[2]);
    api.label(api.T(`维数 ${this.dim(p)}　差的那一段 ${gap.toFixed(3)}`,
                    `dimension ${this.dim(p)}, gap ${gap.toFixed(3)}`), 14, h - 10, api.css("--muted"), 12);
  },
});
