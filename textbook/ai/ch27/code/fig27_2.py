"""27.2 节的图：复核预算—召回率曲线，三个模型，排名交叉的地方标出来。

图 27.2.1：（a）三条曲线在同一条预算轴上，交叉点用竖线标出；
（b）同一条轴上的命中率——预算一开大，命中率就塌，看的人越多，白看的越多。
"""
import numpy as np

from _ch27 import (LogReg, base_features, graph_features, recall_at_budget,
                   roc_auc, txn_stream)
from bookout import COLORS, T, figure, style

plt = style()
C = COLORS
N, FRAUD_RATE, SEED, TRAIN_FRAC, WINDOW_H = 200_000, 0.004, 1, 0.70, 72.0

d = txn_stream(N, FRAUD_RATE, seed=SEED)
y = d["y"]
X = base_features(d)
G = graph_features(d, window_h=WINDOW_H)
cut = int(N * TRAIN_FRAC)
tr, te = slice(0, cut), slice(cut, None)
yt = y[te]
days = float((d["t"][-1] - d["t"][cut]) / 24.0)

rank_amt = np.argsort(np.argsort(d["amount"][te])) / len(yt)
s_a = d["blacklisted"][te].astype(float) + 0.4 * rank_amt
Zb = X[:, :4]
s_b = LogReg(n_iter=500).fit(Zb[tr], y[tr]).logit(Zb[te])
Zc = np.column_stack([X, G])
s_c = LogReg(n_iter=500).fit(Zc[tr], y[tr]).logit(Zc[te])

MODELS = [("a", T("甲 · 名单规则", "A · blacklist rule"), s_a, C["x"], "o-"),
          ("b", T("乙 · 金额+时段", "B · amount + hour"), s_b, C["y"], "s-"),
          ("c", T("丙 · 全特征+图", "C · all features + graph"), s_c, C["z"], "^-")]
DAILY = np.array([1, 2, 3, 5, 8, 12, 20, 32, 50, 80, 125, 200])
rec = {k: [] for k, *_ in MODELS}
hit = {k: [] for k, *_ in MODELS}
for b in DAILY:
    for k, _n, s, _c, _m in MODELS:
        r = recall_at_budget(yt, s, int(round(b * days)))
        rec[k].append(r["recall"])
        hit[k].append(r["hit_rate"])
rec = {k: np.array(x) for k, x in rec.items()}
hit = {k: np.array(x) for k, x in hit.items()}

best = np.array([max("abc", key=lambda k: rec[k][i]) for i in range(len(DAILY))])
cross = [i for i in range(1, len(DAILY)) if best[i] != best[i - 1]]
auc_pick = max("abc", key=lambda k: roc_auc(yt, dict((m[0], m[2]) for m in MODELS)[k]))

fig, (a, b) = plt.subplots(1, 2, figsize=(11.4, 4.4))

# ---------------- (a) 召回率
for k, name, _s, col, mk in MODELS:
    a.plot(DAILY, rec[k] * 100, mk, color=col, lw=2.2, ms=5.5, label=name)
for i in cross:
    xc = float(np.sqrt(DAILY[i] * DAILY[i - 1]))
    a.axvline(xc, color=C["muted"], lw=1.1, ls=":")
    a.annotate(T(f"排名在这里换\n{best[i - 1].upper()} → {best[i].upper()}",
                 f"rank flips here\n{best[i - 1].upper()} → {best[i].upper()}"),
               xy=(xc, 88), xytext=(-5, 0), textcoords="offset points",
               fontsize=8, color=C["muted"], ha="right", va="top")
a.set_xscale("log")
a.set_xlabel(T("每天能人工复核多少单（对数）", "daily manual-review budget (log)"))
a.set_ylabel(T("召回率（%）", "recall (%)"))
a.set_title(T("(a) 哪个模型好，要先问预算是多少",
              "(a) which model is better depends on the budget"), fontsize=10)
a.legend(fontsize=8.5, loc="upper left", framealpha=0.92)
a.grid(alpha=0.25, lw=0.5)
a.set_ylim(0, 100)
a.annotate(T(f"按曲线下面积选出来的是 {auc_pick.upper()}，\n"
             f"可在小预算那一头它不是最好的",
             f"the area-under-curve pick is {auc_pick.upper()},\n"
             f"but at small budgets it is not the best"),
           xy=(0.97, 0.06), xycoords="axes fraction", ha="right", va="bottom",
           fontsize=8.5, color=C["accent"])

# ---------------- (b) 命中率
for k, name, _s, col, mk in MODELS:
    b.plot(DAILY, hit[k] * 100, mk, color=col, lw=2.2, ms=5.5, label=name)
b.axhline(float(yt.mean()) * 100, color=C["muted"], lw=1.2, ls="--")
b.annotate(T(f"随便抽一单 {yt.mean() * 100:.2f}%", f"a random case: {yt.mean() * 100:.2f}%"),
           xy=(DAILY[-1], float(yt.mean()) * 100), xytext=(-4, 7),
           textcoords="offset points", ha="right", fontsize=8.5, color=C["muted"])
b.set_xscale("log")
b.set_yscale("log")
b.set_xlabel(T("每天能人工复核多少单（对数）", "daily manual-review budget (log)"))
b.set_ylabel(T("命中率（%，对数）", "hit rate (%, log)"))
b.set_title(T("(b) 预算一开大，命中率就塌",
              "(b) the wider the budget, the worse the hit rate"), fontsize=10)
b.legend(fontsize=8.5, loc="lower left", framealpha=0.92)
b.set_ylim(0.3, 160)
b.grid(alpha=0.25, lw=0.5, which="both")
b.annotate(T("多出来的那些人力，\n大部分花在白看上",
             "most of the extra headcount\ngoes into looking at nothing"),
           xy=(0.97, 0.95), xycoords="axes fraction", ha="right", va="top",
           fontsize=8.5, color=C["accent"])

fig.tight_layout()
figure(fig, "fig27_2_1")
