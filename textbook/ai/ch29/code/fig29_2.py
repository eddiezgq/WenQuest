"""29.2 节的图：把每个学生的题目顺序打乱之后，各预测器的 AUC 掉多少（算例 29.1.1 的稳健性那一段）。

图 29.2.2（文件名 fig29_2_1）：横条，按两个世界的平均降幅从大到小排。
降幅 = 按学生划分的测试学生，原顺序 AUC − 打乱顺序后 AUC。
掉得多 = 它真的在用“做题的先后”建模学习过程；几乎不动 = 它只在猜平均水平（只看知识点平均的基线就是这样）。
数全部取自算例 29.1.1（本文件把它整个跑一遍再取 v），规模同算例：每个世界 1300 个学生 × 60 题，单次实验。
"""
import contextlib
import io
import runpy
from pathlib import Path

import bookout
from bookout import COLORS, T, figure, style

plt = style()
C = COLORS

v = {}
_saved = bookout.out
bookout.out = lambda **kw: v.update(kw)
with contextlib.redirect_stdout(io.StringIO()):
    runpy.run_path(str(Path(__file__).with_name("ex29_1.py")))
bookout.out = _saved

NAMES = {"bkt_true": T("贝叶斯知识追踪（真参数）", "BKT, true parameters"),
         "bkt_fit": T("贝叶斯知识追踪（估参数）", "BKT, fitted parameters"),
         "dkt_gated": T("深度知识追踪（带门）", "deep KT, gated"),
         "dkt_plain": T("深度知识追踪（不带门）", "deep KT, no gates"),
         "base_run": T("基线：只看学生此前平均", "baseline: student's running mean"),
         "base_skill": T("基线：只看知识点平均", "baseline: skill mean only")}
order = sorted(NAMES, key=lambda k: -(v[f"rich_shuf_{k}_drop"] + v[f"bkt_shuf_{k}_drop"]))

fig, ax = plt.subplots(figsize=(9.6, 4.3))
h = 0.36
ys = range(len(order))
for i, k in enumerate(order):
    y = len(order) - 1 - i
    for off, tag, col, lab in ((+h / 2, "rich", C["z"], T("rich 世界", "rich world")),
                               (-h / 2, "bkt", C["accent"], T("bkt 世界", "bkt world"))):
        d = v[f"{tag}_shuf_{k}_drop"]
        ax.barh(y + off, d, height=h * 0.92, color=col, label=lab if i == 0 else None)
        ax.text(max(d, 0) + 0.0012, y + off, (f"{d:+.3f}" if abs(d) >= 0.0005 else "0.000"), va="center", fontsize=7.8, color=C["ink"])
ax.set_yticks([len(order) - 1 - i for i in range(len(order))])
ax.set_yticklabels([NAMES[k] for k in order], fontsize=9)
ax.axvline(0, color=C["ink"], lw=0.8)
ax.set_xlim(-0.006, 0.092)
ax.set_xlabel(T("打乱题目顺序后 AUC 掉了多少（按学生划分的测试学生）",
                "AUC lost when item order is shuffled (held-out students)"))
ax.grid(axis="x", alpha=0.25, lw=0.5)
ax.set_axisbelow(True)
ax.legend(loc="upper right", fontsize=8.5, framealpha=0.95)

learn = ("bkt_true", "bkt_fit", "dkt_gated")
dmin = min(v[f"{t}_shuf_{k}_drop"] for t in ("rich", "bkt") for k in learn)
dmax = max(v[f"{t}_shuf_{k}_drop"] for t in ("rich", "bkt") for k in learn)
sk = max(abs(v["rich_shuf_base_skill_drop"]), abs(v["bkt_shuf_base_skill_drop"]))
ax.text(0.985, 0.28,
        T(f"建模了学习过程的三个模型，掉 {dmin:.3f}—{dmax:.3f}，\n深度与贝叶斯掉得一样多；\n只看知识点平均的基线，最多只动 {sk:.3f}",
          f"The three models that model learning lose {dmin:.3f}-{dmax:.3f};\ndeep and Bayesian lose the same;\nthe skill-mean baseline moves by at most {sk:.3f}"),
        transform=ax.transAxes, ha="right", va="center", multialignment="left", fontsize=8.2, color=C["ink"],
        bbox=dict(fc="white", ec=C["muted"], lw=0.5, alpha=0.93, pad=3))
fig.text(0.5, -0.02, T(f"规模：每个世界 {v['n_students']} 个学生 × {v['seq_len']} 题，深度模型 {v['epochs']} 轮，单次实验。合成数据，只在这套假设里成立。",
                       f"Scale: {v['n_students']} students x {v['seq_len']} items per world, deep KT {v['epochs']} epochs, one run. Synthetic data."),
         ha="center", fontsize=7.6, color=C["muted"])
fig.tight_layout()
figure(fig, "fig29_2_1")
