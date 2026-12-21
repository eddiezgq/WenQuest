"""29.6 节的图：一个检测器，查出来的那些人里有多少是冤枉的。

图 29.6.1：
（a）**患病率吃掉阳性预测值，在这里换了个名字**：横轴是"班里真的用了 AI 的比例"，
    纵轴是"被判定为 AI 写的那些人里，真的用了的比例"。两条线用的是厂商**自报**的
    真阳性率与假阳性率（{{tab29_1.oai_self_reported_true_positive_pct}}% 与
    {{tab29_1.oai_self_reported_false_positive_pct}}%，官方页面原话，已于 2023-07-20 下线），
    以及一个"理想得多"的假想检测器（真阳性 80%、假阳性 1%）作对照。
（b）一个 40 人的班，按几种比例，被冤枉的人数有几个——把百分比换成人头。

本图的两个率是**厂商自报**，不是第三方实测，更不是今天任何工具的性能；
画它是为了说明**阳性预测值随基率走**这件事，不是为了评价任何产品。
"""
import numpy as np

from bookout import COLORS, T, figure, style
from tab29_1 import v as TAB

plt = style()
C = COLORS

TPR_V = TAB["oai_self_reported_true_positive_pct"] / 100.0      # 厂商自报真阳性率
FPR_V = TAB["oai_self_reported_false_positive_pct"] / 100.0     # 厂商自报假阳性率
TPR_I, FPR_I = 0.80, 0.01                                       # 假想的"好得多"的检测器
CLASS_N = 40                                                    # 一个班多少人
PREVS = (0.05, 0.10, 0.20, 0.40)


def ppv(prev, tpr, fpr):
    """阳性预测值：被判为正的人里真的为正的比例。"""
    return prev * tpr / (prev * tpr + (1 - prev) * fpr)


x = np.linspace(0.01, 0.6, 300)
fig, (a, b) = plt.subplots(1, 2, figsize=(11.6, 4.5))

# ---------------- (a) 阳性预测值随"真的用了的比例"走
a.plot(x * 100, ppv(x, TPR_V, FPR_V) * 100, color=C["x"], lw=2.6,
       label=T(f"厂商自报的那个检测器（真阳性 {TPR_V:.0%}、假阳性 {FPR_V:.0%}）",
               f"the vendor's own figures (TPR {TPR_V:.0%}, FPR {FPR_V:.0%})"))
a.plot(x * 100, ppv(x, TPR_I, FPR_I) * 100, color=C["z"], lw=2.6, ls="--",
       label=T(f"一个假想的好检测器（真阳性 {TPR_I:.0%}、假阳性 {FPR_I:.0%}）",
               f"a hypothetical better detector (TPR {TPR_I:.0%}, FPR {FPR_I:.0%})"))
a.axhline(50, color=C["muted"], lw=1.2, ls=":")
a.text(1.5, 52, T("一半对一半", "half right, half wrong"), color=C["muted"], fontsize=9)
for p in (0.05, 0.20):
    y = ppv(p, TPR_V, FPR_V) * 100
    a.plot([p * 100], [y], "o", color=C["x"], ms=6)
    a.annotate(T(f"真用了 {p:.0%} 时：{y:.0f}%", f"at {p:.0%} prevalence: {y:.0f}%"),
               xy=(p * 100, y), xytext=(p * 100 + 6, y + 9), fontsize=9, color=C["x"],
               arrowprops=dict(arrowstyle="->", color=C["x"], lw=1.0))
a.set_xlabel(T("班里真的用了 AI 的比例（%）", "share of the class who really used AI (%)"))
a.set_ylabel(T("被判定的人里真的用了的比例（%）", "of those flagged, share who really used AI (%)"))
a.set_title(T("(a) 同一个检测器，换一个班就是另一回事",
              "(a) The same detector, a different class, a different story"), fontsize=11)
a.set_ylim(0, 100)
a.set_xlim(0, 60)
a.legend(loc="lower right", fontsize=9, framealpha=0.95)
a.grid(alpha=0.25)

# ---------------- (b) 换成人头：一个 40 人的班
w = 0.35
idx = np.arange(len(PREVS))
real = np.array([round(p * CLASS_N) for p in PREVS], dtype=float)
flagged_true = np.array([p * CLASS_N * TPR_V for p in PREVS])
flagged_false = np.array([(1 - p) * CLASS_N * FPR_V for p in PREVS])
b.bar(idx - w / 2, flagged_true, w, color=C["y"],
      label=T("判对的（真用了，也被判了）", "correctly flagged"))
b.bar(idx + w / 2, flagged_false, w, color=C["x"],
      label=T("冤枉的（没用，却被判了）", "wrongly flagged"))
for i in range(len(PREVS)):
    b.text(idx[i] - w / 2, flagged_true[i] + 0.12, f"{flagged_true[i]:.1f}",
           ha="center", fontsize=9, color=C["y"])
    b.text(idx[i] + w / 2, flagged_false[i] + 0.12, f"{flagged_false[i]:.1f}",
           ha="center", fontsize=9, color=C["x"])
b.set_xticks(idx)
b.set_xticklabels([T(f"{p:.0%}\n（{int(r)} 人真用了）", f"{p:.0%}\n({int(r)} really did)")
                   for p, r in zip(PREVS, real)], fontsize=9)
b.set_xlabel(T(f"班里真的用了 AI 的比例（全班 {CLASS_N} 人）",
               f"share who really used AI (class of {CLASS_N})"))
b.set_ylabel(T("人数", "number of students"))
b.set_title(T("(b) 换成人头：被冤枉的有几个",
              "(b) In heads: how many are wrongly accused"), fontsize=11)
b.legend(loc="upper left", fontsize=9, framealpha=0.95)
b.grid(alpha=0.25, axis="y")

fig.text(0.5, -0.02,
         T("两个率是厂商自报（官方页面原话，该工具已于 2023 年下线），不是第三方实测，"
           "也不是今天任何工具的性能；本图说明的是阳性预测值随基率走，不评价任何产品。",
           "Both rates are the vendor's own, quoted from its page (the tool was withdrawn in 2023); "
           "they are not an independent measurement nor the performance of any current tool. "
           "The figure shows how predictive value follows prevalence; it rates no product."),
         ha="center", fontsize=8.5, color=C["muted"])
fig.tight_layout()
figure(fig, "fig29_7_1")
