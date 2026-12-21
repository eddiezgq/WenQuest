"""32.1 节的图：一条已经走完的真实曲线，和当年那几条外推（算例 32.1.2）。

图 32.1.2：（a）超级计算机排行榜 68 期的第 1 名与第 500 名实测性能，叠上
"站在 2003/2008/2012 年只用当时数据"拟出的三条外推线；（b）每个出发年、每个跨度上
"实际 ÷ 外推"这个比值——全部落在 1 以下，也就是每一条外推都偏高。
"""
import numpy as np

from _ch32 import curve, fit_loglinear
from bookout import COLORS, T, figure, style
from future_facts import (TOP500_RMAX1_GFLOPS, TOP500_RMAX500_GFLOPS,
                          TOP500_YEARS)

plt = style()
C = COLORS

yr = np.array(TOP500_YEARS, float)
r1 = np.array(TOP500_RMAX1_GFLOPS, float)
r500 = np.array(TOP500_RMAX500_GFLOPS, float)

CUTS = (2003.5, 2008.5, 2012.5)
HORIZONS = (5, 10, 15)

fig = plt.figure(figsize=(12.0, 4.6))
gs = fig.add_gridspec(1, 2, width_ratios=[1.35, 1.0], wspace=0.28)
a, b = fig.add_subplot(gs[0]), fig.add_subplot(gs[1])

# ---------------- (a) 真实曲线 + 当年的外推
a.set_yscale("log")
a.plot(yr, r1, "-", color=C["ink"], lw=1.9, label=T("第 1 名（实测）", "#1 (measured)"))
a.plot(yr, r500, "-", color=C["z"], lw=1.9, label=T("第 500 名（实测）", "#500 (measured)"))

shades = (C["muted"], C["x"], C["y"])
for cut, col in zip(CUTS, shades):
    m = yr <= cut
    f = fit_loglinear(yr[m], r500[m], log_x=False)
    xs = np.linspace(yr[m][0], yr[-1], 200)
    a.plot(xs, curve(f, xs), "--", color=col, lw=1.4,
           label=T(f"站在 {int(cut)} 年外推第 500 名（决定系数 {f['r2_log']:.3f}）",
                   f"extrapolated from {int(cut)} (R² = {f['r2_log']:.3f})"))
    a.plot([cut], [float(curve(f, np.array([cut]))[0])], "o", color=col, ms=4.5)

f08 = fit_loglinear(yr[yr <= 2008.5], r500[yr <= 2008.5], log_x=False)
p_end = float(curve(f08, np.array([yr[-1]]))[0])
a.annotate(T(f"{p_end / r500[-1]:,.0f} 倍", f"{p_end / r500[-1]:,.0f}×"),
           xy=(yr[-1], p_end), xytext=(-10, -14), textcoords="offset points",
           ha="right", va="center", fontsize=9.5, color=C["x"])
a.annotate("", xy=(yr[-1], p_end), xytext=(yr[-1], r500[-1]),
           arrowprops=dict(arrowstyle="<->", color=C["x"], lw=1.1))

a.set_xlabel(T("年份", "year"))
a.set_ylabel(T("实测性能 / 十亿次每秒（对数）", "measured performance / GFLOP/s (log)"))
a.legend(fontsize=7.8, frameon=False, loc="upper left")
a.set_ylim(top=max(p_end * 3, r1.max() * 3))

# ---------------- (b) 实际 ÷ 外推
w = 0.26
for i, (cut, col) in enumerate(zip(CUTS, shades)):
    m = yr <= cut
    f = fit_loglinear(yr[m], r500[m], log_x=False)
    xs, ys = [], []
    for k, h in enumerate(HORIZONS):
        j = int(np.argmin(np.abs(yr - (cut + h))))
        if yr[j] > yr[-1] - 0.4 and cut + h > yr[-1]:
            continue
        xs.append(k + (i - 1) * w)
        ys.append(r500[j] / float(curve(f, np.array([yr[j]]))[0]))
    b.bar(xs, ys, width=w, color=col,
          label=T(f"站在 {int(cut)} 年", f"from {int(cut)}"))

b.axhline(1.0, color=C["ink"], lw=1.2)
b.annotate(T("等于 1 就是外推刚好说中", "1.0 = extrapolation exactly right"),
           xy=(2.35, 1.0), xytext=(0, 7), textcoords="offset points",
           ha="right", fontsize=8.2, color=C["ink"])
b.set_yscale("log")
b.set_xticks(range(len(HORIZONS)))
b.set_xticklabels([T(f"{h} 年后", f"+{h} yr") for h in HORIZONS])
b.set_ylabel(T("实际 ÷ 外推（小于 1 = 外推偏高）",
               "actual ÷ extrapolated (< 1 = over-predicted)"))
b.legend(fontsize=8.2, frameon=False, loc="lower left")

for ax in (a, b):
    ax.tick_params(labelsize=8.6)

fig.subplots_adjust(left=0.065, right=0.985, top=0.86, bottom=0.135)
for ax, t in ((a, T("(a) 走完的那条曲线，和当年那几条外推",
                    "(a) the finished curve, and the extrapolations made along the way")),
              (b, T("(b) 跨度一到十年，每一条外推都偏高",
                    "(b) at ten years and beyond, every one over-predicted"))):
    p = ax.get_position()
    fig.text((p.x0 + p.x1) / 2, 0.935, t, ha="center", fontsize=10)

figure(fig, "fig32_1_2")
