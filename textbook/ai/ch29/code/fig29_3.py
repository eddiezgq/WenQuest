"""29.2 节的图：“连对 N 题就算会了”这条规矩的两类误判（算例 29.2.1）。

图 29.2.3（文件名 fig29_3_1）：
(a) N 从 1 到 6，八个知识点合并：假掌握率（判了会、其实不会）与假未掌握率（做完整段仍没判会、其实早会了）两条线，
    在 N=3 与 4 之间交叉；灰色点线是解析下界 guess^N（完全不会的人靠蒙连对 N 题的概率）。
(b) 同一个 N=3，八个知识点各自的假掌握率，按蒙对率从高到低排；三角与菱形是同一知识点 N=2、N=4 的值。
数全部取自算例 29.2.1（本文件把它整个跑一遍再取 v）：2000 个学生，每人 160 题，bkt 世界。
"""
import contextlib
import io
import runpy
from pathlib import Path

import numpy as np

import bookout
from bookout import COLORS, T, figure, style
from _ch29 import SKILL_PARAMS

plt = style()
C = COLORS

v = {}
_saved = bookout.out
bookout.out = lambda **kw: v.update(kw)
with contextlib.redirect_stdout(io.StringIO()):
    runpy.run_path(str(Path(__file__).with_name("ex29_2.py")))
bookout.out = _saved

NS = np.arange(1, 7)
fm = np.array([v[f"run{n}_false_mastery"] for n in NS]) * 100
fnm = np.array([v[f"run{n}_false_non_mastery"] for n in NS]) * 100
floor = np.array([v[f"run{n}_floor"] for n in NS]) * 100

fig, (a, b) = plt.subplots(1, 2, figsize=(11.6, 4.5), gridspec_kw={"width_ratios": [1, 1.15]})

# ---------------- (a)
a.plot(NS, fm, "-o", color=C["x"], lw=2, ms=5, label=T("假掌握率（判了会，其实不会）", "false mastery (judged mastered, was not)"))
a.plot(NS, fnm, "-s", color=C["z"], lw=2, ms=5, label=T("假未掌握率（早会了，却没判会）", "false non-mastery (was mastered, not judged)"))
a.plot(NS, floor, ":", color=C["muted"], lw=1.4, label=T("解析下界 $g^N$（完全不会的人蒙对 N 题）", "analytic floor $g^N$ (a non-learner guessing N in a row)"))
for n, y in zip(NS, fm):
    a.annotate(f"{y:.1f}%", (n, y), xytext=(6, 4) if n <= 3 else (7, -12), textcoords="offset points", fontsize=7.8, color=C["x"])
for n, y in zip(NS, fnm):
    if n >= 3:
        a.annotate(f"{y:.1f}%", (n, y), xytext=(0, -13) if n == 3 else (0, 7), textcoords="offset points", fontsize=7.8, color=C["z"], ha="center")
# 交叉点（线性插值）
d = fm - fnm
i = int(np.flatnonzero((d[:-1] > 0) & (d[1:] <= 0))[0])
t = d[i] / (d[i] - d[i + 1])
xc = NS[i] + t
yc = fm[i] + t * (fm[i + 1] - fm[i])
a.plot([xc], [yc], "o", ms=9, mfc="none", mec=C["ink"], mew=1.2)
a.annotate(T(f"两类错误在 N≈{xc:.1f} 处相等（约 {yc:.1f}%）\n拧哪个方向，都是一类降、另一类升",
             f"the two errors cross near N = {xc:.1f} (about {yc:.1f}%):\nturn N either way and one falls while the other rises"),
           (xc, yc), xytext=(0.42, 0.6), textcoords="axes fraction", fontsize=8.2, color=C["ink"],
           arrowprops=dict(arrowstyle="-", color=C["ink"], lw=0.7),
           bbox=dict(fc="white", ec=C["muted"], lw=0.5, alpha=0.93, pad=2.5))
a.set_xlabel(T("连对几题算会了（N）", "consecutive correct answers required (N)"))
a.set_ylabel(T("误判率（%）", "misjudgement rate (%)"))
a.set_xticks(NS)
a.set_ylim(-4.5, 62)
a.set_xlim(0.7, 6.5)
a.set_title(T("(a) 八个知识点合并：N 往哪个方向拧，都有一类错误涨", "(a) all eight skills pooled: turning N always raises one error"), fontsize=9.6)
a.legend(loc="upper right", fontsize=7.8, framealpha=0.93)
a.grid(alpha=0.25, lw=0.5)

# ---------------- (b)
N0 = 3
guess = SKILL_PARAMS[:, 2]
order = np.argsort(-guess)
from _ch29 import SKILL_NAMES
EN = ["concept", "1-step calc", "multi-step calc", "read chart", "true/false", "plug-in", "synthesis", "recall"]
x = np.arange(8)
vals = {n: np.array([v[f"s{k}_run{n}_fm"] for k in order]) * 100 for n in (2, 3, 4)}
b.bar(x, vals[N0], color=C["x"], width=0.62, label=T("N = 3 的假掌握率", "false mastery at N = 3"))
b.plot(x, vals[2], "^", color=C["ink"], ms=5.5, label=T("同一知识点 N = 2", "same skill, N = 2"))
b.plot(x, vals[4], "D", color=C["muted"], ms=4.5, label=T("同一知识点 N = 4", "same skill, N = 4"))
for xi, yi in zip(x, vals[N0]):
    b.text(xi, yi + 0.5, f"{yi:.1f}%", ha="center", fontsize=7.8, color=C["x"])
b.axhline(5, color=C["y"], lw=1.1, ls="--")
b.text(7.45, 5.5, T("5% 线", "5% line"), color=C["y"], fontsize=8, ha="right", va="bottom")
b.set_xticks(x)
b.set_xticklabels([T(f"{SKILL_NAMES[k]}\n蒙对率 {guess[k]:.2f}", f"{EN[k]}\nguess {guess[k]:.2f}") for k in order], fontsize=7.4)
b.set_ylabel(T("假掌握率（%）", "false mastery (%)"))
b.set_ylim(0, 45)
b.set_title(T("(b) 同一个 N=3，换一个知识点就是另一回事（按蒙对率从高到低）",
              "(b) the same N = 3 is a different rule on each skill (sorted by guess rate)"), fontsize=9.6)
hi, lo = int(order[0]), int(np.argmin([v[f"s{k}_run{N0}_fm"] for k in range(8)]))
ratio = v[f"s{hi}_run{N0}_fm"] / v[f"s{lo}_run{N0}_fm"]
need = []
for k in range(8):
    nn = next((n for n in range(1, 7) if v[f"s{k}_run{n}_fm"] < 0.05), None)
    need.append(nn)
b.text(0.985, 0.97,
       T(f"N=3 时最高与最低相差 {ratio:.0f} 倍\n压到 5% 以内要的 N：{min(need)} 到 {max(need)}，没有统一的 N",
         f"At N = 3 the worst skill is {ratio:.0f}x the best\nN needed to get under 5%: from {min(need)} to {max(need)}, no single N"),
       transform=b.transAxes, ha="right", va="top", fontsize=8.2, color=C["ink"], multialignment="left",
       bbox=dict(fc="white", ec=C["muted"], lw=0.5, alpha=0.93, pad=2.5))
b.legend(loc="center right", fontsize=7.8, framealpha=0.93)
b.grid(axis="y", alpha=0.25, lw=0.5)
b.set_axisbelow(True)
fig.text(0.5, -0.02, T(f"规模：{v['n_students']} 个合成学生，每人 {v['seq_len']} 题（每个知识点约 {v['items_per_skill']} 题），数据严格按贝叶斯知识追踪生成；“假未掌握”里含一部分“题还没做够”。",
                       f"Scale: {v['n_students']} synthetic students, {v['seq_len']} items each (about {v['items_per_skill']} per skill), generated exactly by BKT; "
                       "some false non-mastery is simply 'not enough items yet'."),
         ha="center", fontsize=7.6, color=C["muted"])
fig.tight_layout()
figure(fig, "fig29_3_1")
