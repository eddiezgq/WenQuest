"""27.3 节的图：四个陷阱各自把曲线抬高多少。

图 27.3.1：（a）同一份合成数据、同一条随机挑的规则，四个开关一个一个打开，
曲线一级一级往上抬；（b）各开关单独贡献的倍数，以及四个一起的倍数。

**纵轴是“相对起点的倍数”，没有货币单位，也不是收益率**；数据是演示用的合成随机序列，
规则是随机挑的，本图不含任何可照抄的策略。
"""
import numpy as np

from _ch27 import price_paths, random_rules, rule_signal, wealth_multiple, wealth_path
from bookout import COLORS, T, figure, style

plt = style()
C = COLORS
N_ASSETS, N_STEPS, SEED = 60, 1500, 4
PREDICTABLE, DRIFT, COST, N_TRY = 0.06, 0.0002, 0.0008, 300

R = price_paths(N_ASSETS, N_STEPS, seed=SEED, predictable=PREDICTABLE, drift=DRIFT)
rules = random_rules(N_TRY, seed=SEED)
base_rule = rules[0]
alive = np.argsort(-R.sum(axis=0))[:N_ASSETS // 2]
ALL = np.arange(N_ASSETS)


def path(sel, rule, look, cost):
    """各标的“相对起点的倍数”曲线的几何平均（无量纲、无货币单位）。"""
    sub = R[:, sel]
    pos = rule_signal(sub, rule, lookahead=look)
    P = np.column_stack([wealth_path(sub[:, j], pos[:, j], cost) for j in range(sub.shape[1])])
    return np.exp(np.mean(np.log(P), axis=1))


def final(sel, rule, look, cost):
    sub = R[:, sel]
    pos = rule_signal(sub, rule, lookahead=look)
    return float(np.exp(np.mean(np.log(wealth_multiple(sub, pos, cost)))))


def best_rule(sel, look, cost):
    ws = [final(sel, r, look, cost) for r in rules]
    return rules[int(np.argmax(ws))]


p_base = path(ALL, base_rule, False, COST)
w_base = p_base[-1]
CURVES = [
    (T("全关（基准口径）", "all switches off (baseline)"), p_base, C["ink"], "-"),
    (T("① 前视偏差", "① look-ahead"), path(ALL, base_rule, True, COST), C["x"], "-"),
    (T("①② 再加幸存者偏差", "①② + survivorship"), path(alive, base_rule, True, COST), C["accent"], "-"),
    (T("①②③ 再加不计成本", "①②③ + no costs"), path(alive, base_rule, True, 0.0), C["y"], "-"),
    (T("①②③④ 再加挑最好的", "①②③④ + best of many"),
     path(alive, best_rule(alive, True, 0.0), True, 0.0), C["z"], "-"),
]

fig, (a, b) = plt.subplots(1, 2, figsize=(11.4, 4.4))

# ---------------- (a) 一级一级抬上去
t = np.arange(N_STEPS)
for name, p, col, ls in CURVES:
    a.plot(t, p / p_base[0], ls, color=col, lw=2.0, label=name)
a.set_yscale("log")
a.set_xlabel(T("期数", "period"))
a.set_ylabel(T("相对起点的倍数（无货币单位，对数）",
               "multiple of the starting value (no currency, log)"))
a.set_title(T("(a) 一个数都没改，只改口径", "(a) not one number changed — only the protocol"),
            fontsize=10)
a.legend(fontsize=8, loc="upper left", framealpha=0.92)
a.grid(alpha=0.25, lw=0.5, which="both")
a.annotate(T("演示用的合成随机序列，\n规则是随机挑的——本图不给策略",
             "synthetic random series for illustration;\nthe rule is picked at random — no strategy here"),
           xy=(0.74, 0.58), xycoords="axes fraction", ha="center", va="center",
           fontsize=8, color=C["muted"])

# ---------------- (b) 各开关的倍数
SW = [(T("① 前视偏差", "① look-ahead"), final(ALL, base_rule, True, COST)),
      (T("② 幸存者偏差", "② survivorship"), final(alive, base_rule, False, COST)),
      (T("③ 不计交易成本", "③ no trading costs"), final(ALL, base_rule, False, 0.0)),
      (T(f"④ 在 {N_TRY} 条里挑最好", f"④ best of {N_TRY}"),
       final(ALL, best_rule(ALL, False, COST), False, COST))]
ratios = [w / w_base for _n, w in SW]
all_four = final(alive, best_rule(alive, True, 0.0), True, 0.0) / w_base
names = [n for n, _w in SW] + [T("四个一起", "all four")]
vals = ratios + [all_four]
cols = [C["x"], C["accent"], C["y"], C["z"], C["ink"]]
ypos = np.arange(len(vals))[::-1]
b.barh(ypos, vals, color=cols, alpha=0.78, height=0.6)
b.axvline(1.0, color=C["muted"], lw=1.4, ls="--")
b.set_xscale("log")
b.set_yticks(ypos)
b.set_yticklabels(names, fontsize=9)
b.set_xlabel(T("终值倍数是基准口径的多少倍（对数）",
                "final multiple relative to the baseline protocol (log)"))
b.set_title(T("(b) 四个陷阱是相乘的，不是相加的",
              "(b) the four traps multiply, they do not add"), fontsize=10)
for yy, val in zip(ypos, vals):
    b.annotate(f"{val:,.2f}×" if val < 100 else f"{val:,.0f}×",
               xy=(val, yy), xytext=(6, 0), textcoords="offset points",
               va="center", fontsize=9, color=C["ink"])
b.set_xlim(0.8, max(vals) * 6)
b.grid(alpha=0.25, lw=0.5, axis="x", which="both")
b.annotate(T(f"四项单独加起来 {sum(ratios):.1f}，\n全开却是 {all_four:,.0f}",
             f"the four alone sum to {sum(ratios):.1f},\nall four together: {all_four:,.0f}"),
           xy=(0.30, 0.30), xycoords="axes fraction", ha="left", va="center",
           fontsize=8.5, color=C["accent"])

fig.tight_layout()
figure(fig, "fig27_3_1")
