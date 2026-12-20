"""26.5 节的图：可靠性曲线，校准前后两条。

图 26.5.1：（a）可靠性曲线——校准前的点全在对角线下方（说 0.97，实际 0.57），
温度缩放没治住，Platt 缩放贴回对角线；（b）三者的期望校准误差与曲线下面积并排：
**校准动了，区分度一点没动。**
"""
import numpy as np

from _ch26 import (apply_platt, apply_temperature, auc, bayes_params, cohort, ece,
                   fit_platt, fit_temperature, reliability, score)
from bookout import COLORS, T, figure, style

plt = style()
C = COLORS
PREV, SEP, N = 0.06, 2.0, 60_000
OVER, TRAIN_PREV = 1.6, 0.35

y, x = cohort(N, PREV, SEP, seed=41)
w_tr, b_tr = bayes_params(TRAIN_PREV, SEP)
p = score(x, OVER * w_tr, OVER * b_tr)
half = N // 2
yt = y[half:]

T_temp = fit_temperature(y[:half], p[:half])
A, Cc = fit_platt(y[:half], p[:half])
sets = [(T("校准前", "before"), p[half:], C["x"], "o", "-"),
        (T(f"温度缩放（T={T_temp:.2f}）", f"temperature (T={T_temp:.2f})"),
         apply_temperature(p[half:], T_temp), C["accent"], "^", "--"),
        (T(f"Platt 缩放（a={A:.2f}, c={Cc:.2f}）", f"Platt (a={A:.2f}, c={Cc:.2f})"),
         apply_platt(p[half:], A, Cc), C["y"], "s", "-")]

fig, (a, b) = plt.subplots(1, 2, figsize=(11.4, 4.4))

# ---------------- (a) 可靠性曲线
a.plot([0, 1], [0, 1], color=C["muted"], lw=1.4, ls=":",
       label=T("完美校准", "perfect calibration"))
for name, pp, col, mk, ls in sets:
    r = reliability(yt, pp, 10)
    m = r["count"] > 30
    a.plot(r["conf"][m], r["frac"][m], mk + ls, color=col, lw=2.0, ms=6.5, label=name)
a.set_xlabel(T("模型说的概率（箱内平均）", "predicted probability (bin mean)"))
a.set_ylabel(T("实际阳性比例", "observed fraction of positives"))
a.set_xlim(0, 1.0)
a.set_ylim(0, 1.0)
a.set_title(T("(a) 校准前的点全在对角线下方：说得太满",
              "(a) before calibration every point sits below the diagonal"), fontsize=10)
a.legend(fontsize=8, loc="upper left", framealpha=0.92)
a.grid(alpha=0.22, lw=0.5)

r0 = reliability(yt, p[half:], 10)
m0 = r0["count"] > 30
top = int(np.max(np.flatnonzero(m0)))
a.annotate(T(f"模型说 {r0['conf'][top]:.2f}，\n实际只有 {r0['frac'][top]:.2f}",
             f"the model says {r0['conf'][top]:.2f},\nonly {r0['frac'][top]:.2f} are positive"),
           xy=(r0["conf"][top], r0["frac"][top]), xytext=(-18, 34),
           textcoords="offset points", ha="right", va="bottom", fontsize=8.5,
           color=C["x"], arrowprops=dict(arrowstyle="->", color=C["x"], lw=1.2))

# ---------------- (b) 校准动了，区分度没动
names = [s[0].split("（")[0].split(" (")[0] for s in sets]
eces = [ece(yt, s[1], 10) for s in sets]
aucs = [auc(yt, s[1]) for s in sets]
xs = np.arange(3)
bars = b.bar(xs, eces, 0.5, color=[s[2] for s in sets], alpha=0.9)
for i, e in enumerate(eces):
    b.annotate(f"{e:.4f}", xy=(xs[i], e + 0.0035), ha="center", fontsize=9,
               color=C["ink"])
b.set_xticks(xs)
b.set_xticklabels(names, fontsize=9)
b.set_ylabel(T("期望校准误差（柱）", "expected calibration error (bars)"), color=C["ink"])
b.set_ylim(0, max(eces) * 2.1)
b.grid(alpha=0.22, lw=0.5, axis="y")

b2 = b.twinx()
b2.plot(xs, aucs, "o-", color=C["z"], lw=2.2, ms=9)
b2.set_ylabel(T("曲线下面积（线）", "AUC (line)"), color=C["z"])
b2.tick_params(axis="y", labelcolor=C["z"])
b2.set_ylim(0.50, 0.96)
for i, s in enumerate(aucs):
    b2.annotate(f"{s:.6f}", xy=(xs[i], s), xytext=(0, -16), textcoords="offset points",
                ha="center", fontsize=8.5, color=C["z"])
b2.annotate(T("三个数一模一样——标定是单调变换，一个人的名次都没动",
              "identical to six decimals: scaling is monotone,\nnobody's rank moves"),
            xy=(0.5, 0.78), xycoords="axes fraction", ha="center", va="top",
            fontsize=8.5, color=C["z"])
b.set_title(T("(b) 校准改了很多，区分度一点没改",
              "(b) calibration changes a lot; discrimination does not change at all"),
            fontsize=10)
b.annotate(T(f"温度缩放只有一个参数，治不了“训练集被富集过”的整体偏移——\n"
             f"这一条是被输出推翻的，照实报",
             f"one parameter is not enough for an enrichment shift —\n"
             f"this conclusion was overturned by the output; reported as is"),
           xy=(0.5, 0.62), xycoords="axes fraction", ha="center", va="top",
           fontsize=8.5, color=C["accent"])

fig.tight_layout()
figure(fig, "fig26_5_1")
