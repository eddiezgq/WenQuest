"""26.3 节的图：总体成绩盖住了谁。

图 26.3.1：（a）总体与三组的灵敏度并排，最差的那一组标出来，验收线画上去；
（b）辛普森式反转——每组都是乙法高，总体却是甲法高。
"""
import numpy as np

from _ch26 import (GROUPS, at_threshold, bayes_params, grouped_cohort, metrics, score,
                   sweep_thresholds)
from bookout import COLORS, T, figure, style

plt = style()
C = COLORS
TARGET = 0.80

D = grouped_cohort(GROUPS, seed=31)
al = D["_all"]
w, b = bayes_params(float(np.mean(al["y"])), 2.0)
p_all = score(al["x"], w, b)
thrs, rows = sweep_thresholds(al["y"], p_all, n_thr=2001)
THR = float(thrs[int(np.nanargmax([r["youden"] for r in rows]))])

keys = list(GROUPS)
labels = [T("总体", "Overall")] + [T(D[k]["zh"], D[k]["en"]) for k in keys]
sens = [metrics(at_threshold(al["y"], p_all, THR))["sens"]]
ns = [len(al["y"])]
for k in keys:
    g = D[k]
    sens.append(metrics(at_threshold(g["y"], score(g["x"], w, b), THR))["sens"])
    ns.append(len(g["y"]))
sens = np.array(sens)
worst = int(np.argmin(sens[1:])) + 1

fig, (a, b2) = plt.subplots(1, 2, figsize=(11.4, 4.4))

# ---------------- (a) 总体 vs 分组
xs = np.arange(len(sens))
cols = [C["muted"]] + [C["z"]] * len(keys)
cols[worst] = C["x"]
bars = a.bar(xs, sens, 0.58, color=cols, alpha=0.92)
bars[0].set_hatch("//")
a.axhline(TARGET, color=C["accent"], lw=1.8, ls="--")
a.annotate(T(f"验收线 {TARGET:.2f}（显式假设）", f"acceptance line {TARGET:.2f}"),
           xy=(-0.42, TARGET - 0.02), ha="left", va="top",
           fontsize=8.5, color=C["accent"])
for i, s in enumerate(sens):
    a.annotate(f"{s:.3f}", xy=(xs[i], s + 0.015), ha="center", fontsize=9,
               color=C["ink"])
    a.annotate(T(f"n={ns[i]:,}", f"n={ns[i]:,}"), xy=(xs[i], 0.03), ha="center",
               fontsize=8, color="white")
a.annotate(T(f"最差的一组，差 {sens[0] - sens[worst]:.2f}\n"
             f"只占全体 {100 * ns[worst] / ns[0]:.0f}%，总体感觉不到",
             f"worst group, {sens[0] - sens[worst]:.2f} below;\n"
             f"only {100 * ns[worst] / ns[0]:.0f}% of the cohort"),
           xy=(xs[worst] - 0.3, sens[worst] + 0.02), xytext=(-28, -70),
           textcoords="offset points", ha="right", va="top", fontsize=8.5,
           color=C["x"], arrowprops=dict(arrowstyle="->", color=C["x"], lw=1.2))
a.set_xticks(xs)
a.set_xticklabels(labels, fontsize=9)
a.set_ylabel(T("灵敏度（同一个模型、同一个阈值）",
               "sensitivity (one model, one threshold)"))
a.set_ylim(0, 1.12)
a.set_title(T("(a) 总体过线，最差的一组没过", "(a) overall passes; the worst group does not"),
            fontsize=10)
a.grid(alpha=0.22, lw=0.5, axis="y")

# ---------------- (b) 辛普森式反转
RATE_A = {"hosp_a": 0.92, "hosp_b": 0.80, "newdev": 0.58}
RATE_B = {"hosp_a": 0.96, "hosp_b": 0.83, "newdev": 0.61}
MIX_A = {"hosp_a": 4000, "hosp_b": 800, "newdev": 200}
MIX_B = {"hosp_a": 400, "hosp_b": 600, "newdev": 4000}
g = np.random.default_rng(57)
ra, rb, na, nb = [], [], [], []
sa = sb = ta = tb = 0
for k in keys:
    s_a = int(g.binomial(MIX_A[k], RATE_A[k]))
    s_b = int(g.binomial(MIX_B[k], RATE_B[k]))
    ra.append(s_a / MIX_A[k])
    rb.append(s_b / MIX_B[k])
    na.append(MIX_A[k])
    nb.append(MIX_B[k])
    sa += s_a
    sb += s_b
    ta += MIX_A[k]
    tb += MIX_B[k]
ra_all, rb_all = sa / ta, sb / tb

gx = np.arange(len(keys) + 1)
va = np.array(ra + [ra_all])
vb = np.array(rb + [rb_all])
wd = 0.34
b2.bar(gx - wd / 2, va, wd, color=C["z"], alpha=0.9, label=T("甲法", "method A"))
b2.bar(gx + wd / 2, vb, wd, color=C["x"], alpha=0.9, label=T("乙法", "method B"))
for i in range(len(gx)):
    b2.annotate(f"{va[i]:.3f}", xy=(gx[i] - wd / 2, va[i] + 0.012), ha="center",
                fontsize=8.5, color=C["z"])
    b2.annotate(f"{vb[i]:.3f}", xy=(gx[i] + wd / 2, vb[i] + 0.012), ha="center",
                fontsize=8.5, color=C["x"])
    mark = T("乙胜", "B wins") if vb[i] > va[i] else T("甲胜", "A wins")
    b2.annotate(mark, xy=(gx[i], max(va[i], vb[i]) + 0.075), ha="center", fontsize=9,
                color=C["x"] if vb[i] > va[i] else C["z"], weight="bold")
b2.set_xticks(gx)
b2.set_xticklabels([T(D[k]["zh"], D[k]["en"]) for k in keys] + [T("总体", "Overall")],
                   fontsize=9)
b2.set_ylabel(T("成功率", "success rate"))
b2.set_ylim(0, 1.22)
b2.axvline(len(keys) - 0.5, color=C["muted"], lw=1.0, ls=":")
b2.set_title(T("(b) 每一组乙法胜，合起来甲法胜",
               "(b) B wins in every group, A wins overall"), fontsize=10)
b2.legend(fontsize=8.5, loc="lower left", framealpha=0.92, ncol=2)
b2.grid(alpha=0.22, lw=0.5, axis="y")
b2.annotate(T(f"最难的一组在甲法里只占 {100 * MIX_A['newdev'] / ta:.0f}%，"
              f"在乙法里占 {100 * MIX_B['newdev'] / tb:.0f}%",
              f"the hardest group is {100 * MIX_A['newdev'] / ta:.0f}% of A's cases\n"
              f"but {100 * MIX_B['newdev'] / tb:.0f}% of B's"),
            xy=(0.97, 0.99), xycoords="axes fraction", ha="right", va="top",
            fontsize=8.5, color=C["accent"])

fig.tight_layout()
figure(fig, "fig26_3_1")
