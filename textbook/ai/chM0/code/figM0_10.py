"""M0.10 节的示意图。

图 M0.10.1：同一组带噪声的点，用一次、三次、十五次多项式拟合——
太硬（欠拟合）、刚好、把噪声也学了进去（过拟合）。
"""
import numpy as np

from bookout import COLORS, T, figure, style

plt = style()
C = COLORS
rng = np.random.default_rng(210)
N = 18


def truth(x):
    return np.sin(2.2 * x) + 0.3 * x


xs = np.sort(rng.uniform(-1.6, 1.6, N))
ys = truth(xs) + rng.normal(0, 0.18, N)
grid = np.linspace(-1.75, 1.75, 500)

fig, axes = plt.subplots(1, 3, figsize=(11.2, 3.3), sharey=True)
for ax, deg, zh, en in zip(axes, (1, 3, 15),
                           ("一次：太硬（欠拟合）", "三次：刚好", "十五次：学了噪声（过拟合）"),
                           ("degree 1: underfit", "degree 3: just right", "degree 15: overfit")):
    c = np.polyfit(xs, ys, deg)
    ax.plot(grid, truth(grid), color=C["muted"], lw=1.2, ls="--")
    ax.plot(grid, np.polyval(c, grid), color=C["x"], lw=1.7)
    ax.plot(xs, ys, "o", color=C["z"], ms=4.5)
    ax.set_title(T(zh, en), fontsize=9.2)
    ax.set_ylim(-2.4, 2.4)
    ax.set_xlim(-1.75, 1.75)
    ax.grid(alpha=0.2, lw=0.5)
axes[0].set_ylabel(T("输出", "output"))
axes[1].set_xlabel(T("输入（虚线是真实规律，圆点是带噪声的数据）",
                     "input (dashed: the truth; dots: noisy data)"))
fig.tight_layout()
figure(fig, "figM0_10_1")
