"""28.3 节的图：反馈回路跑几轮之后的覆盖率与曝光基尼系数。

图 28.3.1：（a）覆盖率（左轴）与曝光基尼系数（右轴）随轮次走，纯吃老本与留 20% 探索两组；
内嵌小图是那门“高质量但起步没被曝光”的课的排名曲线。
（b）末轮的曝光分布（课程按曝光量排序后的累积曲线，即洛伦兹曲线）。
"""
import numpy as np

from _ch28 import build_log, closed_loop, gini, make_platform
from bookout import COLORS, T, figure, style

plt = style()
C = COLORS

K, ROUNDS, SEED = 10, 8, 3
P = make_platform(SEED)
warm = build_log(P, rounds=4, k=K, seed=SEED)
never = np.flatnonzero(warm["exposure"].sum(axis=0) == 0)
mean_done = P["p_done"].mean(axis=0)
watch = int(never[np.argmax(mean_done[never])])
q_rank = int((P["quality"] > P["quality"][watch]).sum()) + 1

runs = {tag: closed_loop(P, rounds=ROUNDS, k=K, seed=SEED, explore=ex, warm=warm,
                         watch=watch)
        for tag, ex in (("exploit", 0.0), ("explore", 0.2))}

t = np.arange(1, ROUNDS + 1)
fig, (a, b) = plt.subplots(1, 2, figsize=(11.4, 4.4))

# ---------------- (a) 覆盖率与基尼系数
a2 = a.twinx()
sty = {"exploit": ("-", C["x"], T("纯吃老本", "pure exploitation")),
       "explore": ("-", C["z"], T("留 20% 探索", "20% random exploration"))}
for tag, (ls, col, lab) in sty.items():
    a.plot(t, runs[tag]["coverage"], ls, color=col, lw=1.8, marker="o", ms=4,
           label=lab + T("：覆盖率", ": coverage"))
    a2.plot(t, runs[tag]["gini"], "--", color=col, lw=1.4, marker="s", ms=3.4,
            alpha=0.8, label=lab + T("：曝光基尼系数", ": exposure Gini"))
a.set_xlabel(T("第几轮“推荐 → 曝光 → 收数据 → 再训练”",
                "round of recommend $\\to$ expose $\\to$ log $\\to$ retrain"))
a.set_ylabel(T("覆盖率（实线）", "catalog coverage (solid)"))
a2.set_ylabel(T("曝光基尼系数（虚线）", "exposure Gini (dashed)"))
a.set_ylim(0.0, 1.12)
a2.set_ylim(0.50, 0.72)
a.set_xticks(t)
a.set_title(T("(a) 不探索，目录一轮比一轮窄", "(a) without exploration the catalog narrows"),
            fontsize=10)
h1, l1 = a.get_legend_handles_labels()
h2, l2 = a2.get_legend_handles_labels()
a.legend(h1 + h2, l1 + l2, fontsize=7.4, loc="lower left", framealpha=0.92, ncol=1)
a.grid(alpha=0.25, lw=0.5)
d_cov = (1 - runs["exploit"]["coverage"][-1] / runs["exploit"]["coverage"][0]) * 100
a.annotate(T(f"覆盖率降 {d_cov:.0f}%", f"coverage $-${d_cov:.0f}%"),
           xy=(ROUNDS, runs["exploit"]["coverage"][-1]), xytext=(-6, 14),
           textcoords="offset points", ha="right", fontsize=8.5, color=C["x"])

# 内嵌小图：那门好课的排名
ins = a.inset_axes([0.52, 0.10, 0.45, 0.33])
for tag, (ls, col, lab) in sty.items():
    ins.plot(t, runs[tag]["watch_rank"], color=col, lw=1.5, marker="o", ms=3)
ins.invert_yaxis()
ins.set_ylim(P["n_items"] + 4, 0)
ins.axhline(q_rank, color=C["y"], lw=1.2, ls=":")
ins.annotate(T(f"它的真实质量排第 {q_rank}", f"true-quality rank {q_rank}"),
             xy=(1.2, q_rank), xytext=(0, 5), textcoords="offset points",
             fontsize=7, color=C["y"])
ins.set_title(T("那门起步没被曝光的好课，排第几",
                "rank of the good course nobody saw"), fontsize=7.2, pad=2)
ins.set_facecolor("white")
ins.patch.set_alpha(0.93)
ins.tick_params(labelsize=7)
ins.set_xticks([1, 4, 8])
ins.grid(alpha=0.25, lw=0.4)

# ---------------- (b) 末轮曝光的洛伦兹曲线
for tag, (ls, col, lab) in sty.items():
    e = np.sort(runs[tag]["exposure"].sum(axis=0))
    cum = np.cumsum(e) / e.sum()
    x = np.arange(1, e.size + 1) / e.size
    b.plot(x, cum, color=col, lw=1.8,
           label=lab + T(f"（基尼 {gini(e):.3f}）", f" (Gini {gini(e):.3f})"))
b.plot([0, 1], [0, 1], color=C["ink"], lw=0.8, ls=":",
       label=T("人人有份（基尼 0）", "perfectly even (Gini 0)"))
b.set_xlabel(T("课程按累计曝光从少到多排（比例）", "courses sorted by exposure (fraction)"))
b.set_ylabel(T("累计曝光占比", "cumulative share of exposure"))
b.set_xlim(0, 1)
b.set_ylim(0, 1)
b.set_title(T("(b) 末轮的曝光怎么分", "(b) how exposure is shared after the last round"),
            fontsize=10)
b.legend(fontsize=8.2, loc="upper left", framealpha=0.92)
b.grid(alpha=0.25, lw=0.5)
e_ex = np.sort(runs["exploit"]["exposure"].sum(axis=0))
half = float(np.cumsum(e_ex)[int(0.5 * e_ex.size)] / e_ex.sum())
b.annotate(T(f"纯吃老本：曝光最少的一半课程\n一共只拿到 {half:.1%} 的曝光",
             f"pure exploitation: the bottom half of the\ncatalog gets only {half:.1%} of exposure"),
           xy=(0.5, half), xytext=(10, 24), textcoords="offset points",
           ha="left", va="bottom", fontsize=8.2, color=C["x"],
           bbox=dict(fc="white", ec="none", alpha=0.85, pad=1.5),
           arrowprops=dict(arrowstyle="-", color=C["x"], lw=0.7))

fig.tight_layout()
figure(fig, "fig28_3_1")
