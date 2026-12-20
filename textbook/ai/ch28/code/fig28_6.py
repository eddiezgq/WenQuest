"""28.6 节的图：重排的代价。

图 28.6.1：（a）主题多样性约束——点击率降、榜内主题数升，而**全平台覆盖率跟着降**
（与“此消彼长”的直觉相反，照实画）；（b）换成按全局曝光降权，才真的是点击率降、覆盖率升，
而且温和的那几档**三样一起涨**，学完率的高点就在中间。
"""
import numpy as np

from _ch28 import (als_fit, als_scores, build_log, coverage, expose, gini,
                   make_platform, rerank_diversity, topk)
from bookout import COLORS, T, figure, style

plt = style()
C = COLORS

K, L_CAND, ROUNDS, SEEDS = 10, 40, 8, (0, 1, 2, 3)
D, ITERS, REG, ALPHA = 8, 8, 0.3, 18.0
CAPS = (10, 8, 6, 5, 4, 3, 2, 1)
LAMS = (0.0, 0.1, 0.25, 0.5, 0.75, 1.0, 2.0)

cap = {c: {"ctr": [], "cov": [], "done": [], "top": []} for c in CAPS}
pen = {l: {"ctr": [], "cov": [], "done": [], "gini": []} for l in LAMS}
for sd in SEEDS:
    P = make_platform(sd)
    log = build_log(P, rounds=ROUNDS, k=K, seed=sd)
    U, V = als_fit(log["clicks"], d=D, reg=REG, alpha=ALPHA, iters=ITERS, seed=sd)
    S = als_scores(U, V)
    cand = topk(S, L_CAND)
    for c in CAPS:
        lists = rerank_diversity(cand, P["item_main"], K, c)
        r = expose(P, lists, np.random.default_rng(sd + 2806))
        cap[c]["ctr"].append(r["ctr"])
        cap[c]["cov"].append(coverage(lists, P["n_items"]))
        cap[c]["done"].append(r["done_rate"])
        cap[c]["top"].append(np.mean([len(set(P["item_main"][row])) for row in lists]))
    Sn = (S - S.mean()) / S.std()
    hot = np.log1p(log["exposure"].sum(axis=0))
    hot = (hot - hot.mean()) / hot.std()
    for l in LAMS:
        lists = topk(Sn - l * hot[None, :], K)
        r = expose(P, lists, np.random.default_rng(sd + 2816))
        pen[l]["ctr"].append(r["ctr"])
        pen[l]["cov"].append(coverage(lists, P["n_items"]))
        pen[l]["done"].append(r["done_rate"])
        pen[l]["gini"].append(gini(r["exposure"].sum(axis=0)))

mc = {m: np.array([np.mean(cap[c][m]) for c in CAPS]) for m in ("ctr", "cov", "done", "top")}
mp = {m: np.array([np.mean(pen[l][m]) for l in LAMS]) for m in ("ctr", "cov", "done", "gini")}

fig, (a, b) = plt.subplots(1, 2, figsize=(11.4, 4.4))

# ---------------- (a) 主题上限
x = np.arange(len(CAPS))
a2 = a.twinx()
a.plot(x, mc["ctr"], "o-", color=C["x"], lw=1.8, ms=4.5, label=T("点击率", "click rate"))
a.plot(x, mc["done"], "s-", color=C["y"], lw=1.6, ms=4,
       label=T("学完率（每个推荐位）", "completion per slot"))
a.plot(x, mc["cov"], "^-", color=C["z"], lw=1.8, ms=4.5, label=T("覆盖率", "catalog coverage"))
a2.plot(x, mc["top"], "--", color=C["muted"], lw=1.5,
        label=T("榜内主题数（右轴）", "topics per list (right)"))
a.set_xticks(x)
a.set_xticklabels([str(c) for c in CAPS])
a.set_xlabel(T("同一主题最多几条（从不约束到最严）",
                "cap on items per topic (loose $\\to$ strict)"))
a.set_ylabel(T("比例", "rate"))
a2.set_ylabel(T("一张榜里的主题数", "topics per list"))
a.set_ylim(0, 0.78)
a2.set_ylim(0, 9)
a.set_title(T("(a) 榜内多样性买不到目录多样性",
              "(a) list diversity does not buy catalog diversity"), fontsize=10)
h1, l1 = a.get_legend_handles_labels()
h2, l2 = a2.get_legend_handles_labels()
a.legend(h1 + h2, l1 + l2, fontsize=8, loc="upper left", framealpha=0.92)
a.grid(alpha=0.25, lw=0.5)
a.annotate(T(f"覆盖率不升反降 {(1 - mc['cov'][-1] / mc['cov'][0]) * 100:.0f}%",
             f"coverage falls {(1 - mc['cov'][-1] / mc['cov'][0]) * 100:.0f}%"),
           xy=(len(CAPS) - 1, mc["cov"][-1]), xytext=(-8, -26), textcoords="offset points",
           ha="right", fontsize=8.4, color=C["z"],
           arrowprops=dict(arrowstyle="->", color=C["z"], lw=0.9))

# ---------------- (b) 按全局曝光降权
b.plot(LAMS, mp["ctr"], "o-", color=C["x"], lw=1.8, ms=4.5, label=T("点击率", "click rate"))
b.plot(LAMS, mp["done"], "s-", color=C["y"], lw=1.6, ms=4,
       label=T("学完率（每个推荐位）", "completion per slot"))
b.plot(LAMS, mp["cov"], "^-", color=C["z"], lw=1.8, ms=4.5, label=T("覆盖率", "catalog coverage"))
b.plot(LAMS, mp["gini"], ":", color=C["muted"], lw=1.6, label=T("曝光基尼系数", "exposure Gini"))
i_best = int(np.argmax(mp["done"]))
b.axvline(LAMS[i_best], color=C["accent"], lw=1.0, ls="--", alpha=0.8)
b.annotate(T(f"λ = {LAMS[i_best]:g}：覆盖率升 "
             f"{(mp['cov'][i_best] / mp['cov'][0] - 1) * 100:.0f}%，\n"
             f"点击率还涨 {(mp['ctr'][i_best] / mp['ctr'][0] - 1) * 100:.0f}%、"
             f"学完率涨 {(mp['done'][i_best] / mp['done'][0] - 1) * 100:.0f}%",
             f"$\\lambda$ = {LAMS[i_best]:g}: coverage $+$"
             f"{(mp['cov'][i_best] / mp['cov'][0] - 1) * 100:.0f}%,\nclicks $+$"
             f"{(mp['ctr'][i_best] / mp['ctr'][0] - 1) * 100:.0f}%, completions $+$"
             f"{(mp['done'][i_best] / mp['done'][0] - 1) * 100:.0f}%"),
           xy=(LAMS[i_best], mp["cov"][i_best]), xytext=(8, 16),
           textcoords="offset points", ha="left", fontsize=8.4, color=C["accent"],
           bbox=dict(fc="white", ec="none", alpha=0.85, pad=1.5))
b.set_xlabel(T("曝光降权的强度 λ（分数 − λ×log(1+历史曝光)）",
                "popularity-penalty strength $\\lambda$"))
b.set_ylabel(T("比例 / 基尼系数", "rate / Gini"))
b.set_ylim(0, 1.08)
b.set_title(T("(b) 这一种才是真的取舍——而且有一段不要钱",
              "(b) this one is the real trade-off, with a free stretch"), fontsize=10)
b.legend(fontsize=8.2, loc="upper right", framealpha=0.92)
b.grid(alpha=0.25, lw=0.5)
b.annotate(T("过了这一段，三样一起塌", "past this point everything collapses"),
           xy=(LAMS[-1], mp["cov"][-1]), xytext=(-6, 26), textcoords="offset points",
           ha="right", fontsize=8.4, color=C["x"],
           arrowprops=dict(arrowstyle="->", color=C["x"], lw=0.9))

fig.tight_layout()
figure(fig, "fig28_6_1")
