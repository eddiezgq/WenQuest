"""32.1 节的图：对数纸怎么骗人，以及外推区间张得多慢（算例 32.1.1）。

图 32.1.1：（a）同一组数据在双对数纸上有多直；（b）同一条拟合在线性空间的相对误差；
（c）外推跨度从 2 倍拉到 1000 倍，自助区间只宽了两成——而曲线一旦拐弯，真值直接掉到区间外面。
"""
import numpy as np

from _ch32 import (bend, curve, extrapolate, fit_loglinear, loglog_vs_linear,
                   synth_powerlaw)
from bookout import COLORS, T, figure, style

plt = style()
C = COLORS

SEED = 0
x, y = synth_powerlaw(SEED, n=14, x0=1e2, x1=1e5, noise_log=0.10)
f = fit_loglinear(x, y)
d = loglog_vs_linear(x, y, f)

spans = np.array([2.0, 5.0, 10.0, 100.0, 1000.0])
targets = spans * f["x_max"]
e = extrapolate(x, y, targets, seed=SEED)

# 拐弯的那条同族曲线
xb = np.exp(np.linspace(np.log(1e2), np.log(1e7), 26))
_g = np.random.default_rng(SEED + 4242)
yb = bend(xb, 3.0 * xb ** (-0.35) * np.exp(_g.normal(0, 0.10, xb.size)),
          x_bend=1e5, new_b=-0.12)
m = xb <= 1e5
eb = extrapolate(xb[m], yb[m], np.array([1e7]), seed=SEED)

fig = plt.figure(figsize=(12.2, 4.2))
gs = fig.add_gridspec(1, 3, width_ratios=[1.0, 1.0, 1.15], wspace=0.34)
a, b, c = (fig.add_subplot(gs[i]) for i in range(3))

# ---------------- (a) 双对数纸上的拟合
xs = np.exp(np.linspace(np.log(f["x_min"]), np.log(f["x_max"]), 200))
a.loglog(xs, curve(f, xs), "-", color=C["x"], lw=1.8,
         label=T(f"拟合（决定系数 {d['r2_log']:.4f}）", f"fit (R² = {d['r2_log']:.4f})"))
a.loglog(x, y, "o", color=C["ink"], ms=5, mfc="none", mew=1.3,
         label=T("数据（14 个点）", "data (14 points)"))
a.set_xlabel(T("自变量 x（对数）", "x (log)"))
a.set_ylabel(T("因变量 y（对数）", "y (log)"))
a.legend(fontsize=8.2, frameon=False, loc="lower left")

# ---------------- (b) 线性空间的相对误差
rel = (curve(f, x) - y) / y   # 与 loglog_vs_linear 同一口径
b.axhline(0, color=C["muted"], lw=0.9)
b.bar(np.arange(x.size), rel * 100, color=C["z"], width=0.68)
k = int(np.argmax(np.abs(rel)))
b.bar([k], [rel[k] * 100], color=C["y"], width=0.68)
b.annotate(T(f"最差 {abs(rel[k]):.0%}", f"worst {abs(rel[k]):.0%}"),
           xy=(k, rel[k] * 100), xytext=(0, 9 if rel[k] > 0 else -16),
           textcoords="offset points", ha="center", fontsize=8.4, color=C["y"])
b.axhline(d["mean_rel_err"] * 100, color=C["x"], lw=1.1, ls="--",
          label=T(f"平均 {d['mean_rel_err']:.1%}", f"mean {d['mean_rel_err']:.1%}"))
b.axhline(-d["mean_rel_err"] * 100, color=C["x"], lw=1.1, ls="--")
b.set_xlabel(T("第几个点（按 x 从小到大）", "point index (x ascending)"))
b.set_ylabel(T("（拟合 − 实际）÷ 实际 / %", "(fit − actual) ÷ actual / %"))
b.legend(fontsize=8.2, frameon=False, loc="upper left")

# ---------------- (c) 区间随跨度张开 vs 拐弯带来的误差
c.set_xscale("log")
c.set_yscale("log")
c.fill_between(spans, e["lo"] / e["point"], e["hi"] / e["point"],
               color=C["x"], alpha=0.18,
               label=T("自助区间（相对点估计）", "bootstrap interval (relative to point estimate)"))
c.plot(spans, e["hi"] / e["point"], color=C["x"], lw=1.5)
c.plot(spans, e["lo"] / e["point"], color=C["x"], lw=1.5)
c.axhline(1.0, color=C["muted"], lw=0.9)

ratio = float(yb[-1]) / float(eb["point"][0])   # 真值 ÷ 点估计
bend_span = 1e7 / 1e5
c.plot([bend_span], [ratio], "*", color=C["y"], ms=16, zorder=5,
       label=T(f"曲线中途拐弯：真值 ÷ 点估计 = {ratio:.1f} 倍",
               f"after a bend: truth ÷ prediction = {ratio:.1f}×"))
c.annotate(T("真值落在区间之外", "truth outside the band"),
           xy=(bend_span, ratio), xytext=(-16, -24), textcoords="offset points",
           ha="right", fontsize=8.4, color=C["y"],
           arrowprops=dict(arrowstyle="->", color=C["y"], lw=1.0))
c.set_xlabel(T("外推到拟合范围的多少倍", "extrapolation span (× fitted range)"))
c.set_ylabel(T("相对点估计的倍数（点估计 = 1）", "factor relative to the point estimate (= 1)"))
c.legend(fontsize=8.0, frameon=False, loc="lower left")

for ax in (a, b, c):
    ax.tick_params(labelsize=8.6)

fig.subplots_adjust(left=0.065, right=0.985, top=0.86, bottom=0.155)
for ax, t in ((a, T("(a) 双对数纸上：直得没话说", "(a) on log–log paper: perfectly straight")),
              (b, T("(b) 线性空间：误差并不小", "(b) in linear space: the errors are not small")),
              (c, T("(c) 跨度拉大 500 倍，区间只宽了两成",
                    "(c) span ×500, band only 20% wider"))):
    p = ax.get_position()
    fig.text((p.x0 + p.x1) / 2, 0.935, t, ha="center", fontsize=10)

figure(fig, "fig32_1_1")
