"""28.1 节的图：矩阵分解与流行度基线，以及调参预算买到了什么。

图 28.1.1：（a）两组柱——命中率与归一化折损累计增益，调好的矩阵分解、没调好的矩阵分解、
流行度基线三根；（b）调参预算扫描——预算越小越接近基线那条横线，1 组时有相当比例输给它。
"""
import numpy as np

from _ch28 import (als_fit, als_scores, build_log, hit_rate, make_platform, ndcg,
                   popularity_scores, split_time, topk)
from bookout import COLORS, T, figure, style

plt = style()
C = COLORS

K, ROUNDS, SEED = 10, 8, 0
BUDGETS = (1, 2, 4, 8, 12)
N_CFG = 12

g = np.random.default_rng(28101)
GRID = [{"d": int(g.choice([2, 4, 8, 16, 32, 64])), "reg": float(10 ** g.uniform(-1.3, 0.7)),
         "alpha": float(10 ** g.uniform(0.0, 1.9)), "iters": int(g.choice([4, 6, 8, 10]))}
        for _ in range(N_CFG)]

P = make_platform(SEED)
log = build_log(P, rounds=ROUNDS, k=K, seed=SEED)
tr, te = split_time(log["per_round"], 2)
tr_in, val = split_time(log["per_round"][:-2], 1)

Lp = topk(popularity_scores(tr), K, mask=tr > 0)
pop_hr, pop_nd = hit_rate(Lp, te), ndcg(Lp, te)

mf_hr = np.empty(N_CFG)
mf_nd = np.empty(N_CFG)
val_nd = np.empty(N_CFG)
for i, c in enumerate(GRID):
    U, V = als_fit(tr_in, d=c["d"], reg=c["reg"], alpha=c["alpha"], iters=c["iters"], seed=SEED)
    val_nd[i] = ndcg(topk(als_scores(U, V), K, mask=tr_in > 0), val)
    U, V = als_fit(tr, d=c["d"], reg=c["reg"], alpha=c["alpha"], iters=c["iters"], seed=SEED)
    L = topk(als_scores(U, V), K, mask=tr > 0)
    mf_hr[i], mf_nd[i] = hit_rate(L, te), ndcg(L, te)

best = int(np.argmax(val_nd))
worst = int(np.argmin(mf_nd))

dg = np.random.default_rng(28102)
curve, lose = [], []
for b in BUDGETS:
    picks = [int(s[np.argmax(val_nd[s])])
             for s in (dg.choice(N_CFG, size=b, replace=False) for _ in range(400))]
    curve.append(float(np.mean(mf_nd[picks])))
    lose.append(float(np.mean(mf_nd[picks] <= pop_nd)) * 100)

fig, (a, b) = plt.subplots(1, 2, figsize=(11.4, 4.3))

# ---------------- (a) 三根柱 × 两个指标
xs = np.arange(2)
vals = {
    T("矩阵分解（调好的）", "MF (well tuned)"): [mf_hr[best], mf_nd[best]],
    T("矩阵分解（没调好的）", "MF (badly tuned)"): [mf_hr[worst], mf_nd[worst]],
    T("流行度基线（无参数）", "popularity (no knobs)"): [pop_hr, pop_nd],
}
cols = [C["z"], C["muted"], C["x"]]
for j, ((lab, vv), col) in enumerate(zip(vals.items(), cols)):
    a.bar(xs + (j - 1) * 0.27, vv, 0.25, color=col, label=lab)
    for i in range(2):
        a.annotate(f"{vv[i]:.3f}", xy=(i + (j - 1) * 0.27, vv[i]), xytext=(0, 3),
                   textcoords="offset points", ha="center", fontsize=8, color=col)
a.set_xticks(xs)
a.set_xticklabels([T("命中率@10", "hit rate@10"),
                   T("归一化折损累计增益@10", "NDCG@10")], fontsize=9)
a.set_ylim(0, max(mf_hr[best], pop_hr) * 1.30)
a.set_ylabel(T("离线指标", "offline metric"))
a.set_title(T("(a) 同一份日志、同一套划分口径", "(a) same log, same split protocol"), fontsize=10)
a.legend(fontsize=8.5, loc="upper right", framealpha=0.92)
a.grid(alpha=0.25, lw=0.5, axis="y")
a.annotate(T("没调好的那一组\n还不如不做个性化", "the badly tuned run\nloses to no personalization"),
           xy=(0.02, 0.97), xycoords="axes fraction", ha="left", va="top",
           fontsize=8.5, color=C["muted"])

# ---------------- (b) 调参预算
b.plot(BUDGETS, curve, "o-", color=C["z"], lw=1.6, ms=5,
       label=T("矩阵分解（随机搜 b 组后的平均）", "MF (mean of random search, b trials)"))
b.axhline(pop_nd, color=C["x"], lw=1.6, ls="--",
          label=T("流行度基线（一次都不用调）", "popularity baseline (no tuning)"))
for x, y, l in zip(BUDGETS, curve, lose):
    b.annotate(f"{y:.3f}", xy=(x, y), xytext=(0, 6), textcoords="offset points",
               ha="center", fontsize=8, color=C["z"])
    if l > 0:
        b.annotate(T(f"{l:.0f}% 输给基线", f"{l:.0f}% lose"), xy=(x, y), xytext=(9, -11),
                   textcoords="offset points", ha="left", fontsize=8, color=C["accent"])
b.set_xscale("log", base=2)
b.set_xticks(list(BUDGETS))
b.set_xticklabels([str(x) for x in BUDGETS])
b.set_xlabel(T("调参预算（随机搜几组超参）", "tuning budget (random-search trials)"))
b.set_ylabel(T("归一化折损累计增益@10", "NDCG@10"))
b.set_ylim(min(pop_nd, min(curve)) * 0.80, max(curve) * 1.18)
b.set_title(T("(b) “打赢基线”买的是调参预算", "(b) beating the baseline buys tuning budget"),
            fontsize=10)
b.legend(fontsize=8.5, loc="lower right", framealpha=0.92)
b.grid(alpha=0.25, lw=0.5)

fig.tight_layout()
figure(fig, "fig28_1_1")
