"""26.1 节的图：患病率怎么把阳性预测值吃掉。

图 26.1.1：（a）三档患病率下，每千人的四格结局堆成三根柱子——真阳性那一小段
与假阳性那一大段摆在一起看；（b）阳性预测值随患病率走的整条曲线，三档标在上面。
"""
import numpy as np

from _ch26 import expected_table, metrics
from bookout import COLORS, T, figure, style

plt = style()
C = COLORS
SENS, SPEC, PER = 0.90, 0.95, 1000
PREVS = (0.005, 0.05, 0.30)
LAB = [T("普查人群", "screening"), T("门诊人群", "clinic"), T("高危组", "high-risk")]

fig, (a, b) = plt.subplots(1, 2, figsize=(11.4, 4.4))

# ---------------- (a) 每千人的四格结局
tabs = [expected_table(p, SENS, SPEC, PER) for p in PREVS]
xs = np.arange(len(PREVS))
tp = np.array([t["tp"] for t in tabs])
fp = np.array([t["fp"] for t in tabs])
fn = np.array([t["fn"] for t in tabs])
wd = 0.46

a.bar(xs, tp, wd, color=C["y"], label=T("真阳性（叫回来，确实有病）", "true positive"))
a.bar(xs, fp, wd, bottom=tp, color=C["x"], alpha=0.85,
      label=T("假阳性（白跑一趟）", "false positive"))
a.bar(xs, fn, wd, bottom=tp + fp, color=C["ink"], alpha=0.65,
      label=T("假阴性（漏掉）", "false negative"))
for i, t in enumerate(tabs):
    ppv = metrics(t)["ppv"]
    if t["tp"] >= 30:
        a.annotate(f"{t['tp']:.0f}", xy=(xs[i], t["tp"] / 2), ha="center", va="center",
                   fontsize=9, color="white", weight="bold")
    else:                       # 真阳性那一段太薄，数字放到柱子左边
        a.annotate(f"{t['tp']:.0f}", xy=(xs[i] - wd / 2 - 0.04, t["tp"] / 2),
                   ha="right", va="center", fontsize=9, color=C["y"], weight="bold")
    a.annotate(f"{t['fp']:.0f}", xy=(xs[i], t["tp"] + t["fp"] / 2), ha="center",
               va="center", fontsize=9, color="white", weight="bold")
    a.annotate(T(f"阳性预测值 {ppv:.2f}\n每个真阳性陪 {t['fp'] / t['tp']:.1f} 个白跑的",
                 f"PPV {ppv:.2f}\n{t['fp'] / t['tp']:.1f} wasted per true positive"),
               xy=(xs[i], t["tp"] + t["fp"] + t["fn"] + 8), ha="center", va="bottom",
               fontsize=8.5, color=C["ink"])
a.set_xticks(xs)
a.set_xticklabels([f"{p:.1%}\n{LAB[i]}" for i, p in enumerate(PREVS)], fontsize=9)
a.set_xlabel(T("患病率（显式假设）", "prevalence (explicit assumption)"))
a.set_ylabel(T("每千人（人）", "per 1 000 people"))
a.set_ylim(0, 400)
a.set_title(T(f"(a) 同一套检测（灵敏度 {SENS:.2f}、特异度 {SPEC:.2f}）的每千人结局",
              f"(a) per-1 000 outcomes of one test (sens {SENS:.2f}, spec {SPEC:.2f})"),
            fontsize=10)
a.legend(fontsize=8, loc="upper left", framealpha=0.92)
a.grid(alpha=0.22, lw=0.5, axis="y")

# ---------------- (b) 阳性预测值的整条曲线
pv = np.logspace(-3.3, -0.1, 400)
ppv = pv * SENS / (pv * SENS + (1 - pv) * (1 - SPEC))
npv = (1 - pv) * SPEC / ((1 - pv) * SPEC + pv * (1 - SENS))
b.semilogx(pv, ppv, color=C["x"], lw=2.4, label=T("阳性预测值", "PPV"))
b.semilogx(pv, npv, color=C["z"], lw=2.0, ls="--", label=T("阴性预测值", "NPV"))
b.axhline(SENS, color=C["muted"], lw=1.2, ls=":")
b.annotate(T(f"灵敏度 {SENS:.2f}、特异度 {SPEC:.2f} 全程不变",
             f"sens {SENS:.2f}, spec {SPEC:.2f} never change"),
           xy=(1.2e-3, SENS + 0.02), fontsize=8.5, color=C["muted"], va="bottom")
for i, p in enumerate(PREVS):
    val = p * SENS / (p * SENS + (1 - p) * (1 - SPEC))
    b.plot(p, val, "o", color=C["x"], ms=9, mec="white", mew=1.2, zorder=5)
    ha, va, dx, dy = ("right", "bottom", -9, 5) if i < 2 else ("left", "top", 9, -6)
    b.annotate(f"{LAB[i]}\n{val:.2f}", xy=(p, val), xytext=(dx, dy),
               textcoords="offset points", fontsize=8.5, color=C["x"],
               ha=ha, va=va)
b.set_xlabel(T("患病率（对数）", "prevalence (log scale)"))
b.set_ylabel(T("预测值", "predictive value"))
b.set_ylim(0, 1.05)
b.set_title(T("(b) 检测没变，变的是人群", "(b) the test is unchanged; the population is not"),
            fontsize=10)
b.legend(fontsize=8.5, loc="center left", framealpha=0.92)
b.grid(alpha=0.22, lw=0.5)
b.annotate(T("报告上印的是这条灰线，\n病人问的是红线上的那个点",
             "reports print the grey line;\npatients ask about the red one"),
           xy=(0.03, 0.30), xycoords="axes fraction", fontsize=8.5, color=C["accent"],
           ha="left", va="center")

fig.tight_layout()
figure(fig, "fig26_1_1")
