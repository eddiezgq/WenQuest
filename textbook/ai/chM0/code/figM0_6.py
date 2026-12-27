"""M0.6 节的示意图。

图 M0.6.1：同一块地，切成 10 条、100 条、1000 条。条数越多台阶越贴合曲线，误差越小；
积分就是这个过程的名字。
"""
import numpy as np

from bookout import COLORS, T, figure, style

plt = style()
C = COLORS


def f(x):
    return 0.6 + 0.9 * np.sin(1.9 * x) ** 2 + 0.25 * x

xs = np.linspace(0, 2, 600)
fig, axes = plt.subplots(1, 3, figsize=(11.2, 3.1), sharey=True)
for ax, n in zip(axes, (10, 100, 1000)):
    w = 2.0 / n
    mid = (np.arange(n) + 0.5) * w
    ax.bar(mid, f(mid), width=w, align="center", color=C["z"], alpha=0.30,
           edgecolor=C["z"] if n <= 100 else "none", linewidth=0.4)
    ax.plot(xs, f(xs), color=C["x"], lw=1.6)
    err = abs(float((f(mid) * w).sum()) - 2.1374074)
    ax.set_title(T(f"{n} 条，误差 {err:.1e}", f"{n} strips, error {err:.1e}"), fontsize=9)
    ax.set_xlim(0, 2)
    ax.set_ylim(0, 2.1)
    ax.set_xlabel(T("位置", "position"))
    ax.grid(alpha=0.2, lw=0.5)
axes[0].set_ylabel(T("高度", "height"))
fig.tight_layout()
figure(fig, "figM0_6_1")
