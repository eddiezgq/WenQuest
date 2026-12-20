"""27.4 节的图：多重比较——样本内最好值随尝试次数一路上升，样本外平平。

图 27.4.1：（a）两条线：试的规则条数一多，“样本内最好的那条”就越来越好看，
而同一条规则在样本外始终贴着基准；（b）一次重复里 600 条规则的样本内与样本外表现散点，
**看不出任何关系**——样本内好不预示样本外好。

数据是**纯随机游走**（没有任何可预测成分），所以这张图上的一切起伏都是运气。
纵轴是“同族规则平均水平的多少倍”，无量纲，**不是收益率**。
"""
import numpy as np

from _ch27 import price_paths, random_rules, rule_signal, wealth_multiple
from bookout import COLORS, T, figure, style

plt = style()
C = COLORS
N_REP, N_ASSETS, N_IN, N_OUT, N_RULES = 40, 6, 800, 800, 600
KS = [5, 10, 25, 50, 100, 200, 400, 600]


def family(R, rules):
    return np.array([float(np.exp(np.mean(np.log(
        wealth_multiple(R, rule_signal(R, r), 0.0))))) for r in rules])


cur_in = {k: [] for k in KS}
cur_out = {k: [] for k in KS}
scatter = None
for rep in range(N_REP):
    R = price_paths(N_ASSETS, N_IN + N_OUT, seed=4100 + rep, predictable=0.0, drift=0.0)
    rules = random_rules(N_RULES, seed=4200 + rep)
    w_in, w_out = family(R[:N_IN], rules), family(R[N_IN:], rules)
    r_in = w_in / float(np.exp(np.mean(np.log(w_in))))
    r_out = w_out / float(np.exp(np.mean(np.log(w_out))))
    for k in KS:
        j = int(np.argmax(w_in[:k]))
        cur_in[k].append(r_in[j])
        cur_out[k].append(r_out[j])
    if rep == 0:
        scatter = (r_in, r_out)

mi = np.array([np.mean(cur_in[k]) for k in KS])
mo = np.array([np.mean(cur_out[k]) for k in KS])
so = np.array([np.std(cur_out[k]) / np.sqrt(N_REP) for k in KS])

fig, (a, b) = plt.subplots(1, 2, figsize=(11.4, 4.4))

# ---------------- (a) 试得越多，样本内越好看
a.plot(KS, mi, "o-", color=C["x"], lw=2.4, ms=6, label=T("样本内最好的那条", "in-sample best"))
a.plot(KS, mo, "s-", color=C["z"], lw=2.4, ms=6, label=T("同一条，样本外", "the same rule, out of sample"))
a.fill_between(KS, mo - 2 * so, mo + 2 * so, color=C["z"], alpha=0.15)
a.axhline(1.0, color=C["muted"], lw=1.3, ls="--")
a.set_xscale("log")
a.set_xlabel(T("试了多少条规则（对数）", "number of rules tried (log)"))
a.set_ylabel(T("同族规则平均水平的多少倍", "multiple of the rule family's average"))
a.set_title(T("(a) 数据里什么都没有，曲线照样往上走",
              "(a) nothing is in the data, yet the line climbs"), fontsize=10)
a.legend(fontsize=8.5, loc="center left", framealpha=0.92)
a.grid(alpha=0.25, lw=0.5, which="both")
a.annotate(T(f"试 {KS[0]} 条 {mi[0]:.3f} 倍 → 试 {KS[-1]} 条 {mi[-1]:.3f} 倍",
             f"{KS[0]} tries: {mi[0]:.3f}$\\times$ → {KS[-1]} tries: {mi[-1]:.3f}$\\times$"),
           xy=(KS[-1], mi[-1]), xytext=(-6, 10), textcoords="offset points",
           ha="right", fontsize=8.5, color=C["x"])
a.annotate(T("样本外从头到尾贴着基准\n（阴影是 ±2 倍标准误）",
             "out of sample hugs the baseline\n(shaded: $\\pm$2 standard errors)"),
           xy=(KS[2], mo[2]), xytext=(0, -34), textcoords="offset points",
           ha="center", fontsize=8.5, color=C["z"])
a.set_ylim(0.93, max(mi) * 1.06)

# ---------------- (b) 样本内好，不预示样本外好
r_in, r_out = scatter
b.scatter(r_in, r_out, s=11, color=C["muted"], alpha=0.55, linewidths=0)
j = int(np.argmax(r_in))
b.scatter([r_in[j]], [r_out[j]], s=90, marker="*", color=C["x"], zorder=5)
b.annotate(T("样本内最好的那条", "the in-sample best"), xy=(r_in[j], r_out[j]),
           xytext=(-10, 16), textcoords="offset points", ha="right",
           fontsize=8.5, color=C["x"],
           arrowprops=dict(arrowstyle="->", color=C["x"], lw=1.1))
b.axhline(1.0, color=C["muted"], lw=1.2, ls="--")
b.axvline(1.0, color=C["muted"], lw=1.2, ls="--")
corr = float(np.corrcoef(r_in, r_out)[0, 1])
b.set_xlabel(T("样本内（同族平均的多少倍）", "in sample (multiple of family average)"))
b.set_ylabel(T("样本外（同族平均的多少倍）", "out of sample (multiple of family average)"))
b.set_title(T(f"(b) 一次重复里的 {N_RULES} 条规则：相关系数 {corr:+.2f}",
              f"(b) {N_RULES} rules in one replication: correlation {corr:+.2f}"), fontsize=10)
b.grid(alpha=0.25, lw=0.5)
msg = (T("点云横着铺开——横着好，不代表竖着好",
         "the cloud is flat: good on x says nothing about y") if abs(corr) < 0.12 else
       T(f"相关系数 {corr:+.2f}——样本内越好，\n样本外反而略差，一点都不预示",
         f"correlation {corr:+.2f}: better in sample,\nif anything slightly worse out of sample"))
b.annotate(msg,
           xy=(0.03, 0.95), xycoords="axes fraction", ha="left", va="top",
           fontsize=8.5, color=C["accent"])

fig.tight_layout()
figure(fig, "fig27_4_1")
