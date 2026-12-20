"""26.2 节的图：一条阈值轴，三个口径，三个最优点。

图 26.2.1：（a）阈值从 0 扫到 1，F1、约登指数、总代价（20:1）三条线各有各的峰/谷，
三个最优点落在三个地方；（b）这三个阈值各自对应的灵敏度与特异度，
以及代价口径下各自要付多少。
"""
import numpy as np

from _ch26 import (at_threshold, bayes_params, cohort, cost_of, metrics, score,
                   sweep_thresholds)
from bookout import COLORS, T, figure, style

plt = style()
C = COLORS
PREV, SEP, N = 0.06, 2.0, 120_000
C_FN, C_FP = 20, 1

y, x = cohort(N, PREV, SEP, seed=21)
w, b = bayes_params(PREV, SEP)
p = score(x, w, b)
thrs, rows = sweep_thresholds(y, p, n_thr=2001)
f1 = np.array([r["f1"] for r in rows])
yd = np.array([r["youden"] for r in rows])
sens = np.array([r["sens"] for r in rows])
spec = np.array([r["spec"] for r in rows])
cost = np.array([cost_of(at_threshold(y, p, float(t)), C_FN, C_FP) for t in thrs])

i_f1, i_yd, i_c = int(np.nanargmax(f1)), int(np.nanargmax(yd)), int(np.argmin(cost))
picks = [("cost", i_c, C["x"], T(f"成本最优（{C_FN}:{C_FP}）", f"cost-optimal ({C_FN}:{C_FP})")),
         ("youden", i_yd, C["y"], T("约登指数最优", "Youden-optimal")),
         ("f1", i_f1, C["z"], T("F1 最优", "F1-optimal"))]

fig, (a, b) = plt.subplots(1, 2, figsize=(11.4, 4.4))

# ---------------- (a) 三条线、三个最优点
a.plot(thrs, f1, color=C["z"], lw=2.0, label=T("F1", "F1"))
a.plot(thrs, yd, color=C["y"], lw=2.0, label=T("约登指数", "Youden index"))
a.set_xlim(0, 0.6)
a.set_ylim(0, 1.0)
a.set_xlabel(T("阈值", "threshold"))
a.set_ylabel(T("F1 / 约登指数", "F1 / Youden index"))
a2 = a.twinx()
a2.plot(thrs, cost / 1000.0, color=C["x"], lw=2.2, ls="--",
        label=T(f"总代价（{C_FN}:{C_FP}，千单位）", f"total cost ({C_FN}:{C_FP}, thousands)"))
a2.set_ylabel(T(f"总代价（千单位，虚线）", "total cost (thousands, dashed)"), color=C["x"])
a2.tick_params(axis="y", labelcolor=C["x"])
a2.set_ylim(0, cost.max() / 1000.0 * 1.05)

for j, (tag, i, col, name) in enumerate(picks):
    a.axvline(thrs[i], color=col, lw=1.6, ls=":")
    a.annotate(f"{name}\n{thrs[i]:.3f}", xy=(thrs[i], 0.94 - 0.16 * j),
               xytext=(8, 0), textcoords="offset points", ha="left", va="top",
               fontsize=8.5, color=col)
a2.plot(thrs[i_c], cost[i_c] / 1000.0, "v", color=C["x"], ms=10, zorder=6)
a.plot(thrs[i_yd], yd[i_yd], "^", color=C["y"], ms=10, zorder=6)
a.plot(thrs[i_f1], f1[i_f1], "s", color=C["z"], ms=8, zorder=6)
a.set_title(T("(a) 同一条阈值轴，三把尺子三个最优点",
              "(a) one threshold axis, three rulers, three optima"), fontsize=10)
h1, l1 = a.get_legend_handles_labels()
h2, l2 = a2.get_legend_handles_labels()
a.legend(h1 + h2, l1 + l2, fontsize=8, loc="lower right", framealpha=0.92)
a.grid(alpha=0.22, lw=0.5)

# ---------------- (b) 三个阈值各自的成绩与代价
names = [q[3] for q in picks]
idx = [q[1] for q in picks]
cols = [q[2] for q in picks]
xs = np.arange(3)
wd = 0.34
b.bar(xs - wd / 2, [sens[i] for i in idx], wd, color=C["y"], alpha=0.9,
      label=T("灵敏度", "sensitivity"))
b.bar(xs + wd / 2, [spec[i] for i in idx], wd, color=C["z"], alpha=0.9,
      label=T("特异度", "specificity"))
for k, i in enumerate(idx):
    b.annotate(f"{sens[i]:.3f}", xy=(xs[k] - wd / 2, sens[i] + 0.015), ha="center",
               fontsize=8.5, color=C["y"])
    b.annotate(f"{spec[i]:.3f}", xy=(xs[k] + wd / 2, spec[i] + 0.015), ha="center",
               fontsize=8.5, color=C["z"])
b.set_xticks(xs)
b.set_xticklabels([f"{n}\n{T('阈值', 'thr')} {thrs[i]:.3f}" for n, i in zip(names, idx)],
                  fontsize=8.5)
b.set_ylabel(T("灵敏度 / 特异度", "sensitivity / specificity"))
b.set_ylim(0, 1.40)
b.grid(alpha=0.22, lw=0.5, axis="y")

b2 = b.twinx()
rel = np.array([cost[i] / cost[i_c] for i in idx])
b2.plot(xs, rel, "o-", color=C["x"], lw=2.0, ms=8)
b2.set_ylabel(T(f"总代价（以成本最优为 1）", "total cost (cost-optimal = 1)"), color=C["x"])
b2.tick_params(axis="y", labelcolor=C["x"])
b2.set_ylim(0.85, rel.max() * 1.45)
for k, r in enumerate(rel):
    b2.annotate(f"{r:.2f}×", xy=(xs[k], r), xytext=(0, 9), textcoords="offset points",
                ha="center", fontsize=9, color=C["x"], weight="bold")
b.set_title(T(f"(b) 换一把尺子，报出来的成绩和要付的代价都变了",
              "(b) change the ruler and both the score and the bill change"), fontsize=10)
b.legend(fontsize=8.5, loc="upper left", framealpha=0.92)
b.annotate(T(f"按 F1 选阈值，在 {C_FN}:{C_FP} 的代价口径下贵 "
             f"{(rel[2] - 1) * 100:.0f}%",
             f"picking by F1 costs {(rel[2] - 1) * 100:.0f}% more\n"
             f"under the {C_FN}:{C_FP} cost ratio"),
           xy=(0.97, 0.97), xycoords="axes fraction", ha="right", va="top",
           fontsize=8.5, color=C["accent"])

fig.tight_layout()
figure(fig, "fig26_2_1")
