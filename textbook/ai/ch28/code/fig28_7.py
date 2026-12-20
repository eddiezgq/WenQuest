"""28.7 节的图：三种探索做法的总学完数随时间。

图 28.7.1：（a）累计学完数随轮次走——不探索、固定比例探索（最优与过头两档）、
按不确定度探索，四条线；（b）探索比例与总学完数的 U 形，以及“一门新课要多少次曝光”
的标准误曲线。
"""
import math

import numpy as np

from bookout import COLORS, T, figure, style
from _ch28 import DELAY_ROUNDS, cold_start_platform, run_policy, se_binom

plt = style()
C = COLORS

K, ROUNDS, N_NEW = 10, 30, 40
SEEDS = (0, 1, 2)
EPS_GRID = (0.005, 0.01, 0.02, 0.05, 0.10, 0.20, 0.40)

PLATFORMS = {sd: cold_start_platform(sd, n_new=N_NEW) for sd in SEEDS}
res = {}
for key, pol, eps, lab in ([("greedy", "greedy", 0.0, T("不探索", "no exploration"))]
                           + [(f"eps{int(e * 1000):03d}", "eps", e,
                               T(f"固定比例探索 {e * 100:g}%", f"{e * 100:g}% random"))
                              for e in EPS_GRID]
                           + [("ucb", "ucb", 0.0, T("按不确定度探索", "uncertainty-driven"))]):
    curves, tots = [], []
    for sd in SEEDS:
        P, new_items = PLATFORMS[sd]
        r = run_policy(P, new_items, pol, eps=eps, seed=sd, k=K, rounds=ROUNDS)
        curves.append(r["per_round"])
        tots.append(r["total"])
    res[key] = {"label": lab, "curve": np.mean(np.array(curves), axis=0),
                "total": float(np.mean(tots)), "eps": eps}

eps_keys = [k for k in res if k.startswith("eps")]
eps_tot = np.array([res[k]["total"] for k in eps_keys])
i_star = int(np.argmax(eps_tot))
best_eps = eps_keys[i_star]
worst_eps = eps_keys[int(np.argmin(eps_tot))]

fig, (a, b) = plt.subplots(1, 2, figsize=(11.4, 4.3))

# ---------------- (a) 累计学完数
t = np.arange(1, ROUNDS + 1)
show = [("greedy", C["muted"], "-"), (best_eps, C["y"], "-"),
        (worst_eps, C["x"], "--"), ("ucb", C["z"], "-")]
for key, col, ls in show:
    a.plot(t, np.cumsum(res[key]["curve"]), ls, color=col, lw=1.9,
           label=res[key]["label"])
a.set_xlabel(T("第几轮（学完延迟 %d 轮入账）" % DELAY_ROUNDS,
                "round (completions land %d rounds late)" % DELAY_ROUNDS))
a.set_ylabel(T("累计学完数", "cumulative completions"))
a.set_title(T("(a) 探索的收益要跑到后面才看得见",
              "(a) the payoff of exploring shows up late"), fontsize=10)
a.legend(fontsize=8.4, loc="upper left", framealpha=0.92)
a.grid(alpha=0.25, lw=0.5)
g_tot = np.cumsum(res["greedy"]["curve"])
u_tot = np.cumsum(res["ucb"]["curve"])
a.annotate(T(f"末轮差 {u_tot[-1] - g_tot[-1]:.0f} 人次"
             f"（{(u_tot[-1] / g_tot[-1] - 1) * 100:.1f}%）",
             f"{u_tot[-1] - g_tot[-1]:.0f} more completions "
             f"({(u_tot[-1] / g_tot[-1] - 1) * 100:.1f}%)"),
           xy=(0.97, 0.24), xycoords="axes fraction",
           ha="right", fontsize=8.4, color=C["z"])

# 右侧小图：一门新课要多少次曝光
P0, _ = PLATFORMS[SEEDS[0]]
q_bar = float(P0["p_click"].mean())
p_bar = float(P0["p_done"].mean())
ins2 = a.inset_axes([0.36, 0.58, 0.40, 0.34])
imps = np.logspace(1, 3.4, 60)
ins2.plot(imps, [se_binom(p_bar, max(1, int(n * q_bar))) for n in imps],
          color=C["x"], lw=1.5)
ins2.axhline(0.05, color=C["ink"], lw=0.8, ls=":")
need = math.ceil(math.ceil(p_bar * (1 - p_bar) / 0.05 ** 2) / q_bar)
ins2.axvline(need, color=C["accent"], lw=1.0, ls="--")
ins2.annotate(T(f"{need} 次曝光", f"{need} impressions"), xy=(need, 0.16),
              xytext=(4, 0), textcoords="offset points", fontsize=7, color=C["accent"])
ins2.set_xscale("log")
ins2.set_facecolor("white")
ins2.patch.set_alpha(0.93)
ins2.set_title(T("新课曝光多少次，学完率的标准误才压得住",
                 "impressions vs. s.e. of a new course's completion rate"),
               fontsize=7.2, pad=2)

ins2.tick_params(labelsize=7)
ins2.grid(alpha=0.25, lw=0.4)

# ---------------- (b) 探索比例的 U 形 + 标准误曲线
eps_x = [0.0] + [res[k]["eps"] for k in eps_keys]
eps_y = [res["greedy"]["total"]] + list(eps_tot)
b.plot(np.array(eps_x) * 100, eps_y, "o-", color=C["y"], lw=1.8, ms=5,
       label=T("固定比例探索", "fixed-rate exploration"))
b.axhline(res["greedy"]["total"], color=C["muted"], lw=1.3, ls=":",
          label=T("不探索", "no exploration"))
b.axhline(res["ucb"]["total"], color=C["z"], lw=1.5, ls="--",
          label=T("按不确定度探索", "uncertainty-driven"))
b.plot([res[best_eps]["eps"] * 100], [res[best_eps]["total"]], "o", ms=13,
       mfc="none", mec=C["accent"], mew=2.0)
b.annotate(T(f"最优固定比例 {res[best_eps]['eps'] * 100:g}%",
             f"best fixed rate: {res[best_eps]['eps'] * 100:g}%"),
           xy=(res[best_eps]["eps"] * 100, res[best_eps]["total"]), xytext=(14, 10),
           textcoords="offset points", ha="left", fontsize=8.4, color=C["accent"])
b.set_xscale("symlog", linthresh=1.0)
b.set_xticks([0, 1, 2, 5, 10, 20, 40])
b.set_xticklabels(["0", "1", "2", "5", "10", "20", "40"])
b.set_xlabel(T("探索位占推荐位的比例（%）", "share of slots spent exploring (%)"))
b.set_ylabel(T("%d 轮总学完数" % ROUNDS, "total completions over %d rounds" % ROUNDS)
             )
b.set_title(T("(b) 探索少了发现不了，多了赔得更狠",
              "(b) too little finds nothing, too much costs more"), fontsize=10)
b.legend(fontsize=8.4, loc="lower left", framealpha=0.92)
b.grid(alpha=0.25, lw=0.5)

fig.tight_layout()
figure(fig, "fig28_7_1")
