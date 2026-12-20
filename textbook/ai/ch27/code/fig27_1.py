"""27.1 节的图：同一个模型、同一批数据，两条曲线两种印象。

图 27.1.1：（a）ROC 曲线——离左上角不远，看着能上线；（b）PR 曲线——贴着地板。
差别不在模型，在两条曲线横轴的分母里装的是什么。
"""
import numpy as np

from _ch27 import (LogReg, base_features, pr_auc, pr_curve, roc_auc, roc_curve,
                   txn_stream)
from bookout import COLORS, T, figure, style

plt = style()


def _thin(x, y, k=1500):
    """曲线点太多会把 svg 撑到几 MB（手机打不开）。等距抽稀到 k 个点，
    端点保留；折线形状肉眼不可分辨。"""
    import numpy as _np
    n = len(x)
    if n <= k:
        return x, y
    idx = _np.unique(_np.concatenate([_np.linspace(0, n - 1, k).astype(int), [0, n - 1]]))
    return _np.asarray(x)[idx], _np.asarray(y)[idx]
C = COLORS
N, FRAUD_RATE, SEED, TRAIN_FRAC = 200_000, 0.004, 1, 0.70

d = txn_stream(N, FRAUD_RATE, seed=SEED)
y = d["y"]
X = base_features(d)
cut = int(N * TRAIN_FRAC)
score = LogReg(n_iter=500).fit(X[:cut], y[:cut]).logit(X[cut:])
yt = y[cut:]
prev = float(yt.mean())
a_roc, a_pr = roc_auc(yt, score), pr_auc(yt, score)

fig, (a, b) = plt.subplots(1, 2, figsize=(11.4, 4.4))

# ---------------- (a) ROC
fpr, tpr = roc_curve(yt, score)
a.plot(*_thin(fpr, tpr), color=C["z"], lw=2.4)
a.plot([0, 1], [0, 1], color=C["muted"], lw=1.2, ls="--")
a.fill_between(*_thin(fpr, tpr), _thin(fpr, fpr)[1], color=C["z"], alpha=0.12)
a.set_xlabel(T("假阳率（分母是几十万笔正常交易）",
               "false-positive rate (denominator: 200k normal txns)"))
a.set_ylabel(T("召回率", "recall"))
a.set_title(T(f"(a) ROC：曲线下面积 {a_roc:.3f}，看着能上线",
              f"(a) ROC: area {a_roc:.3f} — looks shippable"), fontsize=10)
a.annotate(T("瞎猜", "random"), xy=(0.62, 0.62), xytext=(8, -14),
           textcoords="offset points", fontsize=8.5, color=C["muted"])
days = float((d["t"][-1] - d["t"][cut]) / 24.0)
fp_day = 0.01 * float((~yt).sum()) / days
a.annotate(T(f"假阳率 1% 已经是\n每天 {fp_day:.0f} 笔误扰",
             f"1% FPR already means\n{fp_day:.0f} false alarms a day"),
           xy=(0.01, float(np.interp(0.01, fpr, tpr))), xytext=(34, -6),
           textcoords="offset points", fontsize=8.5, color=C["x"],
           arrowprops=dict(arrowstyle="->", color=C["x"], lw=1.1))
a.set_xlim(-0.02, 1.02)
a.set_ylim(-0.02, 1.02)
a.grid(alpha=0.25, lw=0.5)

# ---------------- (b) PR
rec, prec = pr_curve(yt, score)
b.plot(*_thin(rec, prec), color=C["x"], lw=2.4)
b.axhline(prev, color=C["muted"], lw=1.2, ls="--")
b.fill_between(*_thin(rec, prec), prev, where=_thin(rec, prec)[1] >= prev, color=C["x"], alpha=0.12)
b.set_xlabel(T("召回率（分母是几百笔欺诈）", "recall (denominator: a few hundred frauds)"))
b.set_ylabel(T("精确率", "precision"))
b.set_title(T(f"(b) PR：曲线下面积 {a_pr:.3f}，贴着地板",
              f"(b) PR: area {a_pr:.3f} — hugging the floor"), fontsize=10)
b.annotate(T(f"瞎猜 {prev * 100:.2f}%", f"random {prev * 100:.2f}%"),
           xy=(0.55, prev), xytext=(0, 10), textcoords="offset points",
           fontsize=8.5, color=C["muted"])
b.set_ylim(-0.02, 1.02)
b.set_xlim(-0.02, 1.02)
b.annotate(T(f"同一个模型、同一批数据：\nROC {a_roc:.3f} 对 PR {a_pr:.3f}，"
             f"差 {a_roc / a_pr:.1f} 倍",
             f"same model, same data:\nROC {a_roc:.3f} vs PR {a_pr:.3f} "
             f"({a_roc / a_pr:.1f}$\\times$)"),
           xy=(0.97, 0.80), xycoords="axes fraction", ha="right", va="top",
           fontsize=9, color=C["accent"])
b.grid(alpha=0.25, lw=0.5)

fig.tight_layout()
figure(fig, "fig27_1_1")
