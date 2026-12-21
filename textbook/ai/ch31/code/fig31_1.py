"""31.1 节的图：同一个系统，五类问题各在哪一环。

图 31.1.1：结构图，不含数字。横轴是流水线（数据 → 训练 → 部署 → 决定 → 复核），
每一环下面挂着本章要算的那件事，以及它在哪一节、用哪个算例算。
"""
from matplotlib.patches import FancyArrowPatch, FancyBboxPatch

from bookout import COLORS, T, figure, style

plt = style()
C = COLORS

fig, ax = plt.subplots(figsize=(11.4, 5.0))
ax.set_xlim(0, 100)
ax.set_ylim(0, 56)
ax.axis("off")

stages = [
    (T("数据", "Data"), C["muted"], T("偏见", "Bias"),
     T("两组基率不同时，\n三条公平判据不能同时成立", "with unequal base rates,\nthe three fairness criteria\ncollide"),
     T("31.2 节\n算例 31.1", "Sec. 31.2\nExample 31.1")),
    (T("训练", "Training"), C["z"], T("隐私", "Privacy"),
     T("成员推断、差分隐私的代价、\n梯度反演", "membership inference,\nprice of differential privacy,\ngradient inversion"),
     T("31.4 节\n算例 31.4", "Sec. 31.4\nExample 31.4")),
    (T("部署", "Deployment"), C["x"], T("鲁棒", "Robustness"),
     T("对抗样本、假防御、\n对抗训练；外部文本里的指令", "adversarial examples,\nfake defenses, adversarial\ntraining; injected text"),
     T("31.3、31.6 节\n算例 31.2、31.3、31.6", "Sec. 31.3, 31.6\nExamples 31.2, 31.3, 31.6")),
    (T("决定", "Decision"), C["accent"], T("可解释", "Explainability"),
     T("解释对得上模型吗？\n解释稳不稳？", "does the explanation\ntrack the model?\nis it stable?"),
     T("31.5 节\n算例 31.5", "Sec. 31.5\nExample 31.5")),
    (T("复核", "Review"), C["y"], T("对齐 / 弃权", "Abstention"),
     T("没把握时说“不知道”，\n交给人接手", "say “I don’t know”\nwhen unsure and hand\nover to a person"),
     T("31.7 节\n算例 31.7", "Sec. 31.7\nExample 31.7")),
]

n = len(stages)
bw, gap = 15.0, 5.5
x0 = (100 - (n * bw + (n - 1) * gap)) / 2
yb, hb = 42.0, 8.0          # 流水线方块
yc, hc = 8.0, 25.0          # 下方卡片

for i, (name, col, issue, desc, where) in enumerate(stages):
    x = x0 + i * (bw + gap)
    cx = x + bw / 2
    ax.add_patch(FancyBboxPatch((x, yb), bw, hb, boxstyle="round,pad=0.0,rounding_size=1.2",
                                fc=col, ec="none", alpha=0.92))
    ax.text(cx, yb + hb / 2, name, ha="center", va="center", fontsize=13,
            color="white", fontweight="bold")
    if i < n - 1:
        ax.add_patch(FancyArrowPatch((x + bw + 0.6, yb + hb / 2), (x + bw + gap - 0.6, yb + hb / 2),
                                     arrowstyle="-|>", mutation_scale=16, color=C["ink"], lw=1.4))
    # 连线到卡片
    ax.plot([cx, cx], [yb - 0.4, yc + hc + 0.4], color=col, lw=1.2, ls=":")
    ax.add_patch(FancyBboxPatch((x - 1.0, yc), bw + 2.0, hc, boxstyle="round,pad=0.0,rounding_size=1.2",
                                fc="white", ec=col, lw=1.6))
    ax.text(cx, yc + hc - 3.4, issue, ha="center", va="center", fontsize=11.5,
            color=col, fontweight="bold")
    ax.plot([x + 0.8, x + bw - 0.8], [yc + hc - 6.4, yc + hc - 6.4], color=col, lw=0.6, alpha=0.6)
    ax.text(cx, yc + hc - 12.6, desc, ha="center", va="center", fontsize=7.9, color=C["ink"],
            linespacing=1.45)
    ax.text(cx, yc + 4.2, where, ha="center", va="center", fontsize=7.4, color=C["muted"], linespacing=1.4)

ax.text(50, 54.2, T("同一个系统，五类问题各出在哪一环", "One system, five kinds of trouble, each at its own stage"),
        ha="center", va="center", fontsize=12.5, color=C["ink"])
ax.text(50, 2.2, T("每一环的问题都要自己去量，不能靠声明；量法见各节的算例。",
                   "Each stage’s trouble has to be measured, not declared; the measurements are in the examples."),
        ha="center", va="center", fontsize=8.6, color=C["muted"])

figure(fig, "fig31_1_1")
