// 实验 26.1 患病率、灵敏度、特异度（配 26.1 节）。
// 两个场景：
//   clinic    ：就诊人群——患病率高，拖特异度看假阳性掉得多快；
//   screening ：普查人群——患病率低，灵敏度拉满也救不了阳性预测值。
// 与 code/_ch26.py 的 expected_table / metrics 同一套口径（同一套玩具筛查模型、同样的指标定义）：
//   每千人 TP = 1000·患病率·灵敏度，FN = 1000·患病率·(1−灵敏度)，
//          TN = 1000·(1−患病率)·特异度，FP = 1000·(1−患病率)·(1−特异度)；
//   阳性预测值 = TP/(TP+FP)，阴性预测值 = TN/(TN+FN)。
// 患病率、灵敏度、特异度**全是显式假设**，不是任何真实病种或任何真实检测的数字。
// 抽样核对那一行用 mulberry32（第 198 轮定的随机数，旧的线性同余在 JS 里会撞号）。
WQ.lab({
  title: ["实验 26.1 同一台机器，换一群人",
          "Lab 26.1 The same machine, a different crowd"],
  goal: ["拖三个滑块——患病率、灵敏度、特异度——把每千人的四格结局、阳性预测值与阴性预测值一起看。要你自己摸出来的是三件事：①在低患病率下**把灵敏度拉满到 1.00 也救不了阳性预测值**（它只多抓回半个真阳性，假阳性一个没少）；②**特异度每提高一点，假阳性掉得非常快**——它乘的是“没病的那一大群人”；③把一台在就诊人群里好用的机器**原封不动搬到普查场景**，报告上的灵敏度与特异度一个数都没变，阳性报告却从十有八九是真的变成十有九次是假的。做完要能回答一句话：别人给你一个“阳性预测值”，你第一句要先问什么。",
         "Drag three sliders — prevalence, sensitivity, specificity — and read the four-cell outcome per thousand people together with the positive and negative predictive values. Three things are yours to find: at low prevalence, pushing sensitivity to 1.00 does almost nothing for the PPV (it recovers half a true positive and removes no false positives); a small gain in specificity removes false positives very fast, because it multiplies the large healthy group; and moving a machine that works in a clinic straight into a screening programme, with not one number on its report sheet changed, turns a positive result from probably true into probably false. You should end able to say what to ask first whenever someone quotes you a positive predictive value."],
  scenes: [
    { id: "clinic", name: ["就诊人群", "A clinic population"],
      problem: { title: ["问题：报告上那两个数，回答的是谁的问题", "Problem: whose question do those two numbers answer?"],
                 text: ["检测报告上印的是灵敏度与特异度：有病的人里查出来几成、没病的人里放过去几成。可是被叫回去做进一步检查的那个人，想知道的是另一个数——“我这个阳性，有多大可能是真的”。这个数叫阳性预测值，它**不是检测的性质**：同一台机器，换一群人，它就变。这个场景先在就诊人群（患病率拖到 20%—30% 那一档）里把四格数出来，再拖特异度，看假阳性掉得有多快。",
                        "A test report states sensitivity and specificity: what share of the sick it catches and what share of the healthy it lets through. But the person called back for further tests wants a different number — how likely it is that this positive is real. That is the positive predictive value, and it is not a property of the test: the same machine on a different crowd gives a different value. In this scene count the four cells in a clinic population, then drag the specificity and watch the false positives fall."] } },
    { id: "screening", name: ["普查人群", "A screening population"],
      problem: { title: ["问题：同一台机器搬去普查，会发生什么", "Problem: what happens when that machine is moved to screening?"],
                 text: ["普查的对象是没有症状的一般人群，患病率低一两个数量级。灵敏度与特异度一个数都不用改——报告可以照抄——可是分母变了：没病的人多得多，于是假阳性多得多。这个场景把患病率拖到 0.5% 那一档，让你看一件事：**阳性预测值掉到哪里去了**，以及要把它拉回来，特异度得做到多少位小数。顺手还能看到反方向的那一半：阴性预测值反而更高了。",
                        "Screening addresses an asymptomatic general population whose prevalence is one or two orders of magnitude lower. Sensitivity and specificity need not change — the report sheet can be copied verbatim — but the denominators do: far more healthy people, hence far more false positives. Drag the prevalence down to 0.5% and watch where the PPV goes, and how many decimal places of specificity it would take to bring it back. You will also see the other half of the story: the negative predictive value goes up."] } },
  ],
  params: [
    { id: "prev", name: ["患病率（这群人里本来有多少人有病）", "prevalence"], min: 0.001, max: 0.5, step: 0.001, value: 0.05, digits: 3 },
    { id: "sens", name: ["灵敏度（有病的人里查出来的比例）", "sensitivity"], min: 0.5, max: 1, step: 0.01, value: 0.9, digits: 2 },
    { id: "spec", name: ["特异度（没病的人里放过去的比例）", "specificity"], min: 0.9, max: 0.999, step: 0.001, value: 0.95, digits: 3 },
  ],
  legend: [{ color: "var(--amber)", name: ["真阳性（查出来、真有病）", "true positives"] },
           { color: "var(--red)", name: ["假阳性（叫回来、白跑一趟）", "false positives"] },
           { color: "var(--muted)", name: ["假阴性（漏掉的）", "false negatives"] },
           { color: "var(--grid)", name: ["真阴性（放过去、本来就没病）", "true negatives"] },
           { color: "var(--blue)", name: ["阳性预测值曲线与当前这一档", "the PPV curve and where you are"] }],
  tasks: [
    { id: "clinic", text: ["就诊人群：把患病率拖到 0.300、灵敏度 0.90、特异度 0.95。每千人里真阳性几人、假阳性几人？阳性预测值是多少？每一个真阳性背后白跑一趟的有几人？",
                           "In the clinic scene set prevalence 0.300, sensitivity 0.90, specificity 0.95. How many true and false positives per thousand, what is the PPV, and how many people walk in vain per true positive?"],
      demo: { scene: "clinic", set: { prev: 0.3, sens: 0.9, spec: 0.95 }, press: [] } },
    { id: "move", text: ["切到普查场景，患病率拖到 0.005，灵敏度与特异度**一个都不改**（0.90 / 0.95）：阳性预测值变成多少？白跑一趟的人数变成几人？报告上有任何一个数变过吗？",
                         "Switch to the screening scene and set the prevalence to 0.005, leaving sensitivity and specificity untouched at 0.90 / 0.95: what is the PPV now, and the wasted call-backs? Did any number on the report sheet change?"],
      demo: { scene: "screening", set: { prev: 0.005, sens: 0.9, spec: 0.95 }, press: [] } },
    { id: "maxsens", text: ["患病率留在 0.005，把灵敏度拖到 1.00（一个都不漏）：阳性预测值涨了多少？假阳性少了几人？这说明在普查里“提高灵敏度”买到的是什么、买不到什么。",
                            "Keep the prevalence at 0.005 and push the sensitivity to 1.00: how much does the PPV rise, and how many false positives disappear? Say what raising sensitivity buys in screening, and what it does not."],
      demo: { scene: "screening", set: { prev: 0.005, sens: 1, spec: 0.95 }, press: [] } },
    { id: "spec99", text: ["把灵敏度放回 0.90，特异度从 0.950 拖到 0.990：假阳性从几人掉到几人（掉了几倍）？阳性预测值从多少到多少？",
                           "Put the sensitivity back to 0.90 and raise the specificity from 0.950 to 0.990: by what factor do the false positives fall, and where does the PPV go?"],
      demo: { scene: "screening", set: { prev: 0.005, sens: 0.9, spec: 0.99 }, press: [] } },
    { id: "spec999", text: ["再把特异度拖到 0.999：阳性预测值到了多少？读数里“要达到 0.885 需要的特异度”是多少位小数？把这个数与你们现有设备的特异度比一比。",
                            "Now 0.999: where is the PPV? Read off the specificity that would be needed for a PPV of 0.885, and compare it with the specificity of the equipment you actually have."],
      demo: { scene: "screening", set: { prev: 0.005, sens: 0.9, spec: 0.999 }, press: [] } },
  ],
  think: ["下回有人给你一个“阳性预测值”或者一个“准确率”，第一句先问两件事：**阈值定在哪里、这群人的患病率是多少**。本实验里灵敏度与特异度一个数都没动，阳性预测值却能从 0.885 掉到 0.083——差十倍以上，差别全在患病率。再想一层：如果你们要把一台在门诊用得好好的设备推到体检中心去，按本实验的算法，特异度要提到小数点后几位才能维持同样的阳性报告质量？这件事要不要写进采购条款？",
          "Next time someone quotes a positive predictive value or an accuracy, ask two things first: at which threshold, and in a population of what prevalence. Here sensitivity and specificity never changed and the PPV still fell more than tenfold. Then consider moving a device that works well in your clinic into a health-check centre: by this arithmetic, how many decimal places of specificity would be needed to hold the quality of a positive report, and should that go into the purchase contract?"],

  PER: 1000,                 // 一切折成“每千人”
  N_SIM: 20000,              // 抽样核对的人数
  TARGET: 0.885,             // 高危组那一档的阳性预测值（算例 26.1.1 的数），用来反算需要的特异度
  rng(seed) {                // mulberry32：整数乘法走 Math.imul，旧的线性同余在 JS 里会撞号
    let a = (seed * 2654435761) >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a) >>> 0;
      t = (((t + Math.imul(t ^ (t >>> 7), 61 | t)) >>> 0) ^ t) >>> 0;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  },
  table(prev, sens, spec) {                    // 每千人的四格期望人数（不抽样，直接算）
    const n = this.PER;
    const tp = n * prev * sens, fn = n * prev * (1 - sens);
    const tn = n * (1 - prev) * spec, fp = n * (1 - prev) * (1 - spec);
    return { tp, fp, fn, tn, pos: tp + fp,
             ppv: tp + fp > 0 ? tp / (tp + fp) : NaN,
             npv: tn + fn > 0 ? tn / (tn + fn) : NaN,
             waste: tp > 0 ? fp / tp : NaN };
  },
  specNeeded(prev, sens, target) {             // 由 PPV 反解特异度：1 − spec = prev·sens·(1−PPV) / ((1−prev)·PPV)
    return 1 - prev * sens * (1 - target) / ((1 - prev) * target);
  },
  sample(prev, sens, spec) {                   // 抽样核对：算出来的和数出来的对不对得上
    const key = [prev, sens, spec].join("|");
    this._s = this._s || new Map();
    if (this._s.has(key)) return this._s.get(key);
    const r = this.rng(2601), n = this.N_SIM;
    let tp = 0, fp = 0, fn = 0, tn = 0;
    for (let i = 0; i < n; i++) {
      const sick = r() < prev, u = r();
      if (sick) { if (u < sens) tp++; else fn++; } else if (u < 1 - spec) fp++; else tn++;
    }
    const out = { tp, fp, fn, tn, ppv: tp + fp > 0 ? tp / (tp + fp) : NaN };
    this._s.set(key, out);
    return out;
  },

  reset(api, s) { },
  update(dt, api, s) { api.stop(); },          // 这个实验是算出来的，不用仿真

  readouts(api, s) {
    const q = api.p, prev = q.prev, sens = q.sens, spec = q.spec;
    const t = this.table(prev, sens, spec), sm = this.sample(prev, sens, spec);
    const need = this.specNeeded(prev, sens, this.TARGET);
    if (api.scene === "clinic" && prev >= 0.25) api.done("clinic");
    if (api.scene === "screening" && prev <= 0.01) {
      if (sens <= 0.95 && spec <= 0.96) api.done("move");
      if (sens >= 0.99 && spec <= 0.96) api.done("maxsens");
      if (spec >= 0.985 && spec < 0.9975) api.done("spec99");
      if (spec >= 0.9975) api.done("spec999");
    }
    return [[["患病率（这群人本来有多少人有病）", "prevalence"], (prev * 100).toFixed(2) + "%"],
            [["每千人：真阳性 / 假阳性", "per 1000: true / false positives"],
             t.tp.toFixed(1) + " / " + t.fp.toFixed(1)],
            [["每千人：假阴性 / 真阴性", "per 1000: false / true negatives"],
             t.fn.toFixed(1) + " / " + t.tn.toFixed(1)],
            [["一共叫回来几人（每千人）", "called back per 1000"], t.pos.toFixed(1)],
            [["阳性预测值（阳性里真有病的比例）", "positive predictive value"], t.ppv.toFixed(3)],
            [["阴性预测值", "negative predictive value"], t.npv.toFixed(4)],
            [["每个真阳性背后白跑几人", "wasted call-backs per true positive"], t.waste.toFixed(2)],
            [["抽样核对：两万人数一遍的阳性预测值", "sampled check: PPV counted over 20 000 people"],
             isFinite(sm.ppv) ? sm.ppv.toFixed(3) + api.T(`（真阳性 ${sm.tp}）`, ` (${sm.tp} true positives)`)
                              : api.T("这一档抽不到阳性", "no positives in this draw")],
            [[`要达到 ${this.TARGET.toFixed(3)} 的阳性预测值，特异度得做到`,
              `specificity needed for a PPV of ${this.TARGET.toFixed(3)}`],
             need > 0 ? need.toFixed(5) : api.T("这一档办不到", "unattainable here")]];
  },

  draw(api, s) {
    const { w, h } = api, q = api.p;
    const prev = q.prev, sens = q.sens, spec = q.spec;
    const t = this.table(prev, sens, spec);
    // 上图：一千个人，一人一格（先真阳性、再假阴性、再假阳性、最后真阴性）
    const cols = 50, rows = 20, gx = 24, gy = 26;
    const cell = Math.min(13, Math.floor((w - 220) / cols), Math.floor((h - 190) / rows));
    const nTp = Math.round(t.tp), nFn = Math.round(t.fn), nFp = Math.round(t.fp);
    const nTn = this.PER - nTp - nFn - nFp;
    const col = (k) => (k < nTp ? api.css("--amber")
                      : k < nTp + nFn ? api.css("--muted")
                      : k < nTp + nFn + nFp ? api.css("--red") : api.css("--grid"));
    for (let k = 0; k < this.PER; k++) {
      const r = Math.floor(k / cols), c = k % cols;
      api.rect(gx + c * cell, gy + r * cell, cell - 1.5, cell - 1.5, col(k));
    }
    const rx = gx + cols * cell + 18;
    api.label(api.T("每千人：一人一格", "one square per person, 1000 people"), rx, gy + 8, api.css("--ink"), 13);
    api.label(api.T(`真阳性 ${nTp}　假阴性 ${nFn}`, `${nTp} true positives, ${nFn} false negatives`),
              rx, gy + 30, api.css("--amber"), 13);
    api.label(api.T(`假阳性 ${nFp}　真阴性 ${nTn}`, `${nFp} false positives, ${nTn} true negatives`),
              rx, gy + 50, api.css("--red"), 13);
    api.label(api.T(`阳性预测值 ${t.ppv.toFixed(3)}　阴性预测值 ${t.npv.toFixed(4)}`,
                    `PPV ${t.ppv.toFixed(3)}, NPV ${t.npv.toFixed(4)}`),
              rx, gy + 72, api.css("--blue"), 13);
    // 下图：阳性预测值随谁变
    const top = gy + rows * cell + 40, gh = Math.max(110, h - top - 48);
    if (api.scene === "clinic") {
      const g = api.graph({ x: 58, y: top, w: w - 110, h: gh, xmin: 0.9, xmax: 1.0, ymin: 0, ymax: 1.05,
                            xlabel: api.T("特异度", "specificity"),
                            ylabel: api.T("蓝：当前患病率下的阳性预测值　红：假阳性人数 ÷ 100（每千人）",
                                          "blue: PPV at this prevalence; red: false positives per 1000, ÷100") }).axes();
      const pts = [], fps = [];
      for (let i = 0; i <= 200; i++) {
        const sp = 0.9 + 0.1 * i / 200, tt = this.table(prev, sens, sp);
        pts.push([sp, tt.ppv]);
        fps.push([sp, tt.fp / 100]);
      }
      g.pts(pts, api.css("--blue"), 2.6);
      g.pts(fps, api.css("--red"), 2.2, [5, 4]);
      g.vline(spec, api.css("--muted"));
      g.point(spec, t.ppv, api.css("--blue"), t.ppv.toFixed(3));
      g.text(api.T("特异度乘的是“没病的那一大群人”：往右走一点点，假阳性掉得很快",
                   "specificity multiplies the large healthy group: a step right drops the false positives fast"),
             0.902, 0.99, api.css("--ink"), 13);
      return;
    }
    // 普查场景：横轴是患病率，取对数（0.1% 到 50%）
    const lg = (p) => Math.log(p) / Math.LN10;
    const g = api.graph({ x: 58, y: top, w: w - 110, h: gh, xmin: -3, xmax: Math.log(0.5) / Math.LN10,
                          ymin: 0, ymax: 1.05, ticks: false,
                          xlabel: api.T("患病率（对数轴）", "prevalence (log axis)"),
                          ylabel: api.T("蓝：当前特异度下的阳性预测值　绿：特异度 0.999 时", "blue: PPV at your specificity; green: at 0.999") }).axes();
    const a = [], b = [];
    for (let i = 0; i <= 240; i++) {
      const lp = -3 + (lg(0.5) + 3) * i / 240, p = Math.pow(10, lp);
      a.push([lp, this.table(p, sens, spec).ppv]);
      b.push([lp, this.table(p, sens, 0.999).ppv]);
    }
    g.pts(a, api.css("--blue"), 2.6);
    g.pts(b, api.css("--green"), 2.2, [5, 4]);
    g.hline(this.TARGET, api.css("--amber"));
    g.vline(lg(prev), api.css("--muted"));
    g.point(lg(prev), t.ppv, api.css("--blue"), t.ppv.toFixed(3));
    [0.001, 0.005, 0.02, 0.05, 0.2, 0.5].forEach((p) => g.text(
      (p * 100).toFixed(p < 0.01 ? 1 : 0) + "%", lg(p), -0.06, api.css("--muted"), 11, "center"));
    g.text(api.T(`黄线：高危组那一档的阳性预测值 ${this.TARGET.toFixed(3)}`,
                 `amber: the PPV of the high-risk group, ${this.TARGET.toFixed(3)}`),
           -2.95, 0.99, api.css("--amber"), 13);
    g.text(api.T("患病率往左掉一个数量级，阳性预测值跟着掉——检测一个参数都没动",
                 "drop the prevalence by a decade and the PPV follows, with the test unchanged"),
           -2.95, 0.90, api.css("--ink"), 13);
  },
});
