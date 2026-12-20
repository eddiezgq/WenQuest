"""27.6 节的图：两组的通过率与坏账率随阈值怎么走，两种对齐口径各要一个阈值。

图 27.6.1：（a）通过率——同一条竖线（单一阈值）落在两条曲线的完全不同的位置；
（b）通过户的坏账率。两种对齐口径（按通过率对齐、按坏账率对齐）各自要的阈值
用竖线标出来，**两套线把两组推向相反的方向**。
"""
import numpy as np

from _ch27 import LogReg, credit_apps, pass_bad_reject, scorecard, solve_threshold
from bookout import COLORS, T, figure, style

plt = style()
C = COLORS
N, SEED, PASS_TARGET = 30_000, 5, 0.80

d = credit_apps(N, seed=SEED)
grp, bad = d["group"], d["bad"]
score = scorecard(LogReg(class_weight=None, n_iter=1200).fit(d["X"], bad).logit(d["X"]))
thr0 = float(np.quantile(score, 1 - PASS_TARGET))
over = pass_bad_reject(score, bad, thr0)

GRID = np.linspace(np.quantile(score, 0.01), np.quantile(score, 0.93), 220)
curves = {}
for g in (0, 1):
    m = grp == g
    rows = [pass_bad_reject(score[m], bad[m], float(t)) for t in GRID]
    curves[g] = (np.array([r["pass_rate"] for r in rows]) * 100,
                 np.array([r["bad_rate"] for r in rows]) * 100)

thr_pass = [solve_threshold(score[grp == g], bad[grp == g], over["pass_rate"], "pass_rate")
            for g in (0, 1)]
thr_bad = [solve_threshold(score[grp == g], bad[grp == g], over["bad_rate"], "bad_rate")
           for g in (0, 1)]

NAMES = {0: T("A 组", "group A"), 1: T("B 组", "group B")}
COL = {0: C["z"], 1: C["x"]}

fig, (a, b) = plt.subplots(1, 2, figsize=(11.4, 4.4))

for ax, idx, ylab, title in (
        (a, 0, T("通过率（%）", "approval rate (%)"),
         T("(a) 同一条竖线，落在两条曲线的两个地方",
           "(a) one vertical line, two very different places")),
        (b, 1, T("通过户的坏账率（%）", "default rate among approved (%)"),
         T("(b) 坏账率也一样——而且要的阈值方向相反",
           "(b) same for default rate — and it wants the opposite move"))):
    for g in (0, 1):
        ax.plot(GRID, curves[g][idx], color=COL[g], lw=2.4, label=NAMES[g])
    ax.axvline(thr0, color=C["ink"], lw=1.8, ls="-", alpha=0.75)
    ax.set_xlabel(T("评分卡阈值（分，越高越严）", "scorecard cut-off (points; higher is stricter)"))
    ax.set_ylabel(ylab)
    ax.set_title(title, fontsize=10)
    ax.grid(alpha=0.25, lw=0.5)
    ax.set_xlim(GRID[0], GRID[-1])
    ax.legend(fontsize=8.5, loc="upper right" if idx == 1 else "lower left", framealpha=0.92)

# (a) 单一阈值下两组差多远 + 按通过率对齐的两条竖线
pa = pass_bad_reject(score[grp == 0], bad[grp == 0], thr0)["pass_rate"] * 100
pb = pass_bad_reject(score[grp == 1], bad[grp == 1], thr0)["pass_rate"] * 100
a.annotate("", xy=(thr0, pa), xytext=(thr0, pb),
           arrowprops=dict(arrowstyle="<->", color=C["accent"], lw=1.8))
a.annotate(T(f"差 {pa - pb:.0f} 个百分点", f"{pa - pb:.0f} pp apart"),
           xy=(thr0, (pa + pb) / 2), xytext=(10, 0), textcoords="offset points",
           fontsize=9, color=C["accent"], va="center")
for g, th in zip((0, 1), thr_pass):
    a.axvline(th, color=COL[g], lw=1.5, ls="--")
    a.annotate(T(f"{NAMES[g]}对齐通过率\n{th:.0f} 分", f"{NAMES[g]}: equal approval\n{th:.0f} pts"),
               xy=(th, 6 + 16 * g), xytext=(5, 0), textcoords="offset points",
               fontsize=8, color=COL[g], va="bottom")
a.annotate(T(f"单一阈值 {thr0:.0f} 分", f"one cut-off: {thr0:.0f} pts"),
           xy=(thr0, 4), xytext=(-6, 0), textcoords="offset points",
           ha="right", va="bottom", fontsize=8.5, color=C["ink"])

# (b) 按坏账率对齐的两条竖线
for g, th in zip((0, 1), thr_bad):
    b.axvline(th, color=COL[g], lw=1.5, ls=":")
    b.annotate(T(f"{NAMES[g]}对齐坏账率\n{th:.0f} 分", f"{NAMES[g]}: equal default\n{th:.0f} pts"),
               xy=(th, max(curves[1][1]) * (0.99 - 0.14 * g)), xytext=(5 - 10 * g, 0),
               textcoords="offset points", fontsize=8, color=COL[g],
               ha="left" if g == 0 else "right", va="top")
b.annotate(T(f"按通过率对齐要 B 组低 {thr_pass[0] - thr_pass[1]:.0f} 分，\n"
             f"按坏账率对齐却要 B 组高 {thr_bad[1] - thr_bad[0]:.0f} 分——"
             f"\n**两者不能同时满足**",
             f"equal approval wants B {thr_pass[0] - thr_pass[1]:.0f} pts lower,\n"
             f"equal default wants B {thr_bad[1] - thr_bad[0]:.0f} pts higher —\n"
             f"the two cannot both hold"),
           xy=(0.97, 0.52), xycoords="axes fraction", ha="right", va="top",
           fontsize=8.5, color=C["accent"])

fig.tight_layout()
figure(fig, "fig27_6_1")
