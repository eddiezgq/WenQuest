"""28.4 节的图：三种划分口径，三组数。

图 28.4.1：（a）三种口径下矩阵分解与流行度基线的命中率与增益（四根柱一组）；
（b）三种口径的测试集本身有多不一样——测试用户数与每人的正样本数。
"""
import numpy as np

from _ch28 import (als_fit, als_scores, build_log, hit_rate, make_platform, ndcg,
                   popularity_scores, split_random, split_time, split_user, topk)
from bookout import COLORS, T, figure, style

plt = style()
C = COLORS

K, ROUNDS, SEEDS = 10, 8, (0, 1, 2)
D, ITERS, REG, ALPHA = 8, 8, 0.3, 18.0
SPLITS = ("random", "time", "user")
NAME = {"random": T("随机划分", "random split"), "time": T("按时间划分", "temporal split"),
        "user": T("按用户划分", "by-user split")}

acc = {s: {"mf_hr": [], "mf_nd": [], "pop_hr": [], "pop_nd": [], "n_u": [], "n_i": []}
       for s in SPLITS}
for sd in SEEDS:
    P = make_platform(sd)
    log = build_log(P, rounds=ROUNDS, k=K, seed=sd)
    cuts = {"random": split_random(log["per_round"], 0.25, sd),
            "time": split_time(log["per_round"], 2),
            "user": split_user(log["per_round"], 0.25, sd)}
    for s, (tr, te) in cuts.items():
        U, V = als_fit(tr, d=D, reg=REG, alpha=ALPHA, iters=ITERS, seed=sd)
        Lm = topk(als_scores(U, V), K, mask=tr > 0)
        Lp = topk(popularity_scores(tr), K, mask=tr > 0)
        acc[s]["mf_hr"].append(hit_rate(Lm, te))
        acc[s]["mf_nd"].append(ndcg(Lm, te))
        acc[s]["pop_hr"].append(hit_rate(Lp, te))
        acc[s]["pop_nd"].append(ndcg(Lp, te))
        acc[s]["n_u"].append(sum(1 for t in te if t))
        acc[s]["n_i"].append(sum(len(t) for t in te) / max(sum(1 for t in te if t), 1))
m = {s: {k: float(np.mean(x)) for k, x in acc[s].items()} for s in SPLITS}

fig, (a, b) = plt.subplots(1, 2, figsize=(11.4, 4.3))

# ---------------- (a) 四根柱 × 三种口径
xs = np.arange(3)
series = [("mf_hr", C["z"], T("矩阵分解 命中率@10", "MF hit rate@10"), 1.0),
          ("pop_hr", C["x"], T("流行度基线 命中率@10", "popularity hit rate@10"), 1.0),
          ("mf_nd", C["z"], T("矩阵分解 增益@10", "MF NDCG@10"), 0.45),
          ("pop_nd", C["x"], T("流行度基线 增益@10", "popularity NDCG@10"), 0.45)]
for j, (key, col, lab, al) in enumerate(series):
    vals = [m[s][key] for s in SPLITS]
    a.bar(xs + (j - 1.5) * 0.21, vals, 0.19, color=col, alpha=al, label=lab)
    for i, y in enumerate(vals):
        a.annotate(f"{y:.3f}", xy=(i + (j - 1.5) * 0.21, y), xytext=(0, 3),
                   textcoords="offset points", ha="center", fontsize=7.4, color=col)
a.set_xticks(xs)
a.set_xticklabels([NAME[s] for s in SPLITS], fontsize=9.5)
a.set_ylim(0, 1.22)
a.set_ylabel(T("离线指标", "offline metric"))
a.set_title(T("(a) 同一个模型、同一份日志，三个数",
              "(a) same model, same log, three different numbers"), fontsize=10)
a.legend(fontsize=7.6, loc="upper left", framealpha=0.92, ncol=2)
a.grid(alpha=0.25, lw=0.5, axis="y")
a.annotate(T("冷启动用户：\n矩阵分解塌了，基线反而最高",
             "cold-start users:\nMF collapses, the baseline peaks"),
           xy=(0.985, 0.97), xycoords="axes fraction", ha="right",
           va="top", fontsize=8.2, color=C["accent"])

# ---------------- (b) 三种口径的测试集根本不是一回事
b2 = b.twinx()
nu = [m[s]["n_u"] for s in SPLITS]
ni = [m[s]["n_i"] for s in SPLITS]
b.bar(xs - 0.18, nu, 0.33, color=C["muted"], label=T("测试用户数", "test users"))
b2.bar(xs + 0.18, ni, 0.33, color=C["accent"], alpha=0.85,
       label=T("每个测试用户的正样本数", "positives per test user"))
for i in range(3):
    b.annotate(f"{nu[i]:.0f}", xy=(i - 0.18, nu[i]), xytext=(0, 3),
               textcoords="offset points", ha="center", fontsize=8, color=C["muted"])
    b2.annotate(f"{ni[i]:.1f}", xy=(i + 0.18, ni[i]), xytext=(0, 3),
                textcoords="offset points", ha="center", fontsize=8, color=C["accent"])
b.set_xticks(xs)
b.set_xticklabels([NAME[s] for s in SPLITS], fontsize=9.5)
b.set_ylabel(T("测试用户数（灰）", "test users (grey)"))
b2.set_ylabel(T("每个测试用户的正样本数（金）", "positives per test user (gold)"))
b.set_ylim(0, max(nu) * 1.25)
b2.set_ylim(0, max(ni) * 1.25)
b.set_title(T("(b) 三条测试集本身就不是一回事",
              "(b) the three test sets are not the same thing"), fontsize=10)
h1, l1 = b.get_legend_handles_labels()
h2, l2 = b2.get_legend_handles_labels()
b.legend(h1 + h2, l1 + l2, fontsize=8.2, loc="upper center", framealpha=0.92)
b.grid(alpha=0.25, lw=0.5, axis="y")

fig.tight_layout()
figure(fig, "fig28_4_1")
