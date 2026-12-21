"""29.2 节的图：四个知识追踪预测器在三种划分口径下的 AUC，两个世界并排（算例 29.1.1）。

图 29.2.1：左 = rich 世界（学生会遗忘、题目有难易、个体能力不同、知识点有先修），
右 = bkt 世界（数据严格按贝叶斯知识追踪生成）。每幅里三组柱 = 三种划分口径（按题随机、按学生、按时间），
每组四根柱 = 真参数贝叶斯知识追踪、训练集估参数的贝叶斯知识追踪、带门深度知识追踪、不带门深度知识追踪。
横虚线 = 只看知识点平均的基线；纵轴从 0.5（瞎猜）起。
图上每个数都由算例 29.1.1 现算（本文件只是把它整个跑一遍再取 v），规模与算例相同：
每个世界 1300 个学生 × 60 题，深度模型 15 轮，单次实验。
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

SPLITS = ("random", "student", "time")
SPN = {"random": T("按题随机", "random by item"), "student": T("按学生", "by student"),
       "time": T("按时间", "by time")}
MODELS = [("bkt_true", T("贝叶斯知识追踪（真参数，上帝视角）", "BKT, true parameters (oracle)"), "#1f4e79", None),
          ("bkt_fit", T("贝叶斯知识追踪（训练集估参数）", "BKT, parameters fitted on training set"), C["z"], None),
          ("dkt_gated", T("深度知识追踪（带门）", "deep KT, gated"), C["y"], None),
          ("dkt_plain", T("深度知识追踪（不带门）", "deep KT, no gates"), C["x"], "//")]
WORLDS = [("rich", T("(a) rich 世界：学生会遗忘、题有难易、个体有差、有先修",
                     "(a) rich world: forgetting, item difficulty, ability, prerequisites")),
          ("bkt", T("(b) bkt 世界：严格按贝叶斯知识追踪生成",
                    "(b) bkt world: generated exactly by the BKT assumptions"))]

fig, axs = plt.subplots(1, 2, figsize=(11.8, 4.9), sharey=True)
bw = 0.19
for ax, (tag, title) in zip(axs, WORLDS):
    for si, sp in enumerate(SPLITS):
        for mi, (k, lab, col, hatch) in enumerate(MODELS):
            x = si + (mi - 1.5) * bw
            val = v[f"{tag}_{sp}_{k}_auc"]
            ax.bar(x, val - 0.5, bottom=0.5, width=bw * 0.92, color=col, hatch=hatch,
                   edgecolor="white" if hatch is None else "#ffd6d6", lw=0.4,
                   label=lab if si == 0 else None)
            ax.text(x, val + 0.004, f"{val:.3f}"[1:], ha="center", va="bottom", fontsize=6.2,
                    color=C["ink"], rotation=90)
        # 只看知识点平均的基线：一小段虚线
        b = v[f"{tag}_{sp}_base_skill_auc"]
        ax.plot([si - 2.2 * bw, si + 2.2 * bw], [b, b], ls="--", color=C["muted"], lw=1.1,
                label=T("基线：只看知识点平均", "baseline: skill mean only") if si == 0 else None)
    ax.axhline(0.5, color=C["ink"], lw=0.7)
    ax.set_xticks(range(3))
    ax.set_xticklabels([SPN[s] for s in SPLITS])
    ax.set_ylim(0.5, 0.94)
    ax.set_title(title, fontsize=9.6)
    ax.grid(axis="y", alpha=0.25, lw=0.5)
    ax.set_axisbelow(True)

    # 三条要一眼看出来的数，直接从 v 里取
    gate = v[f"{tag}_student_dkt_gated_auc"] - v[f"{tag}_student_dkt_plain_auc"]
    inflate = max(abs(v[f"{tag}_random_{k}_auc"] - v[f"{tag}_student_{k}_auc"])
                  for k in ("bkt_true", "bkt_fit", "dkt_gated", "dkt_plain"))
    gap = v[f"{tag}_student_dkt_gated_auc"] - v[f"{tag}_student_bkt_fit_auc"]
    txt = (T(f"带门比不带门高 {gate:.3f}（按学生）\n", f"gated beats ungated by {gate:.3f} (by student)\n")
           + T(f"按题随机与按学生，同一模型最多差 {inflate:.3f}\n",
               f"random vs by-student: at most {inflate:.3f} apart\n")
           + T(f"带门深度模型比估参数 BKT 低 {-gap:.3f}：没有反超",
               f"gated deep KT is {-gap:.3f} below fitted BKT: no overtaking")
           + T("\n按时间那组整体偏高、排名不变（测的是每人最后一段题）",
               "\nthe by-time group is higher for all, ranking unchanged (tests each student's last items)"))
    ax.text(0.015, 0.985, txt, transform=ax.transAxes, ha="left", va="top", fontsize=7.8,
            color=C["ink"], bbox=dict(fc="white", ec=C["muted"], lw=0.5, alpha=0.93, pad=3))
axs[0].set_ylabel(T("AUC（0.5 = 瞎猜）", "AUC (0.5 = guessing)"))
h, l = axs[0].get_legend_handles_labels()
fig.legend(h, l, loc="lower center", ncol=3, fontsize=8, frameon=False, bbox_to_anchor=(0.5, 0.035))
fig.text(0.5, 0.008, T(f"规模：每个世界 {v['n_students']} 个学生 × {v['seq_len']} 题 × 8 个知识点，深度模型 {v['epochs']} 轮，单次实验；"
                        f"测试取 {v['test_frac']:.0%}。合成数据，只在这套假设里成立。",
                        f"Scale: {v['n_students']} students x {v['seq_len']} items x 8 skills per world, deep KT {v['epochs']} epochs, "
                        f"one run; {v['test_frac']:.0%} held out. Synthetic data."),
         ha="center", fontsize=7.6, color=C["muted"])
fig.tight_layout(rect=(0, 0.11, 1, 1))
figure(fig, "fig29_1_1")
