"""31.2 节的图：公平的三条判据互相打架（算例 31.1）。

图 31.2.1：（a）两组的风险分分布与两条阈值线；（b）“把哪一条调齐”对“三条判据各差多少”的矩阵，
最下面一行是对照：两组基率相同时，同一个阈值下三条同时接近 0。
"""
import numpy as np
from matplotlib.colors import LinearSegmentedColormap

from _ch31 import make_fairness_data, rates_at, tune_threshold
from bookout import COLORS, T, figure, style

plt = style()
C = COLORS

SEED, THR_A = 0, 0.50
d = make_fairness_data(SEED)
s, y, grp = d["score"], d["y"], d["group"]
thr_sel = tune_threshold(s, y, grp, "selection", THR_A)

crit = ("selection", "tpr", "ppv")
rows = []
for t in crit:
    thr_b = tune_threshold(s, y, grp, t, THR_A)
    r = rates_at(s, y, grp, THR_A, thr_b)
    rows.append([r["gap_selection"], r["gap_tpr"], r["gap_ppv"]])
d2 = make_fairness_data(SEED, base_a=0.42, base_b=0.42)
r2 = rates_at(d2["score"], d2["y"], d2["group"], THR_A, THR_A)
eq = [r2["gap_selection"], r2["gap_tpr"], r2["gap_ppv"]]
M = np.array(rows + [eq])

fig = plt.figure(figsize=(11.6, 4.6))
gs = fig.add_gridspec(1, 2, width_ratios=[1.0, 1.1], wspace=0.45)
a = fig.add_subplot(gs[0])
b = fig.add_subplot(gs[1])

# ---------------- (a) 分数分布
bins = np.linspace(0, 1, 26)
cols = {0: C["z"], 1: C["x"]}
labs = {0: T(f"甲组（基率 {d['base_rate'][0]:.0%}）", f"group A (base rate {d['base_rate'][0]:.0%})"),
        1: T(f"乙组（基率 {d['base_rate'][1]:.0%}）", f"group B (base rate {d['base_rate'][1]:.0%})")}
for gi in (0, 1):
    a.hist(s[grp == gi], bins=bins, density=True, histtype="stepfilled", alpha=0.28,
           color=cols[gi], lw=0)
    a.hist(s[grp == gi], bins=bins, density=True, histtype="step", color=cols[gi], lw=1.6,
           label=labs[gi])
ymax = a.get_ylim()[1]
a.set_ylim(0, ymax * 1.28)
a.axvline(THR_A, color=C["ink"], lw=1.4, ls="-")
a.axvline(thr_sel, color=C["accent"], lw=1.6, ls="--")
a.text(THR_A - 0.012, ymax * 1.24, T(f"两组同一个阈值 {THR_A:.2f}", f"same threshold {THR_A:.2f}"),
       ha="right", va="top", fontsize=8.2, color=C["ink"])
a.text(thr_sel + 0.012, ymax * 1.24,
       T(f"对齐通过率后乙组的阈值 {thr_sel:.2f}", f"group B’s threshold {thr_sel:.2f}\nafter equalising pass rates"),
       ha="left", va="top", fontsize=8.2, color=C["accent"])
a.set_xlabel(T("模型给出的风险分", "risk score from the model"))
a.set_ylabel(T("密度", "density"))
a.set_xlim(0, 1)
a.legend(fontsize=8.2, loc="upper center", bbox_to_anchor=(0.5, 0.80), framealpha=0.92)
a.grid(alpha=0.25, lw=0.5)

# ---------------- (b) 矩阵
cmap = LinearSegmentedColormap.from_list("gap", ["#ffffff", C["x"]])
vmax = 0.30
Mp = np.ma.masked_invalid(M)
b.imshow(Mp[:3], cmap=cmap, vmin=0, vmax=vmax, aspect="auto",
         extent=(-0.5, 2.5, 3.5 - 0.0, 0.5))            # 上三行：y 轴 0.5—3.5
b.imshow(Mp[3:], cmap=cmap, vmin=0, vmax=vmax, aspect="auto",
         extent=(-0.5, 2.5, 4.9, 3.9))                   # 对照行，隔开一点
for i in range(3):
    for j in range(3):
        v = M[i, j]
        b.text(j, i + 1, f"{v:.3f}", ha="center", va="center", fontsize=11,
               color="white" if v > 0.17 else C["ink"],
               fontweight="bold" if i == j else "normal")
for j in range(3):
    v = M[3, j]
    b.text(j, 4.4, f"{v:.3f}", ha="center", va="center", fontsize=11, color=C["ink"],
           fontweight="bold")
b.set_xlim(-0.5, 2.5)
b.set_ylim(4.95, 0.45)
b.set_xticks(range(3))
b.set_xticklabels([T("统计均等差\n（通过率）", "statistical parity gap\n(pass rate)"),
                   T("机会均等差\n（真正例率）", "equal-opportunity gap\n(true-positive rate)"),
                   T("预测值均等差\n（正例里真为正）", "predictive-parity gap\n(precision)")], fontsize=8.4)
b.xaxis.tick_top()
b.set_yticks([1, 2, 3, 4.4])
b.set_yticklabels([T("把通过率调齐", "equalise pass rate"),
                   T("把真正例率调齐", "equalise TPR"),
                   T("把预测值含义调齐", "equalise precision"),
                   T("对照：基率相同\n（同一个阈值）", "control: equal base rates\n(one threshold)")],
                  fontsize=8.6)
b.tick_params(length=0)
for sp in b.spines.values():
    sp.set_visible(False)
for k in range(4):                                       # 格线
    pass
for yy in (1.5, 2.5):
    b.axhline(yy, color="white", lw=2.5)
for xx in (0.5, 1.5):
    b.axvline(xx, color="white", lw=2.5)
b.add_patch(plt.Rectangle((-0.5, 3.9), 3.0, 1.0, fill=False, ec=C["y"], lw=1.6))
b.add_patch(plt.Rectangle((-0.5, 0.5), 3.0, 3.0, fill=False, ec=C["muted"], lw=0.8))
b.text(2.58, 2.0, T("对角线上是 0，\n其余格子不是", "zero on the diagonal,\nnot elsewhere"),
       ha="left", va="center", fontsize=8.2, color=C["x"])
b.text(2.58, 4.4, T("三条同时\n接近 0", "all three\nnear zero"),
       ha="left", va="center", fontsize=8.2, color=C["y"])

fig.subplots_adjust(left=0.07, right=0.93, top=0.78, bottom=0.12)
pa = a.get_position()
a.set_position([pa.x0, 0.12, pa.width, 0.78])
pa, pb = a.get_position(), b.get_position()
fig.text((pa.x0 + pa.x1) / 2, 0.945, T("(a) 两组的分数分布与阈值", "(a) score distributions and thresholds"),
         ha="center", fontsize=10)
fig.text((pb.x0 + pb.x1) / 2, 0.945, T("(b) 把哪一条调齐，另外两条差多少（差距的绝对值）",
                                       "(b) equalise one criterion, see how far the others drift (absolute gaps)"),
         ha="center", fontsize=10)
figure(fig, "fig31_2_1")
