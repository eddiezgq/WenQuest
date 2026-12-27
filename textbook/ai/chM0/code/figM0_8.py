"""M0.8 节的示意图。

图 M0.8.1：同一片地形、同一个起点，四种学习率：太小、刚好、偏大（震荡但在靠近）、太大（发散）。
图 M0.8.2：圆碗与细长谷——同一个学习率，一个几步到底，一个在两壁之间来回撞。
"""
import numpy as np

from bookout import COLORS, T, figure, style

plt = style()
C = COLORS


def walk(k, lr, start=(2.0, 1.0), n=40):
    w = np.array(start, dtype=float)
    path = [w.copy()]
    for _ in range(n):
        w = w - lr * np.array([w[0], k * w[1]])
        if not np.isfinite(w).all() or np.abs(w).max() > 6:
            path.append(np.clip(w, -6, 6))
            break
        path.append(w.copy())
    return np.array(path)


def bowl(ax, k, lim=2.6):
    g = np.linspace(-lim, lim, 200)
    X, Y = np.meshgrid(g, g)
    ax.contour(X, Y, 0.5 * (X ** 2 + k * Y ** 2), levels=12, colors=C["z"], linewidths=0.7)
    ax.set_aspect("equal")
    ax.set_xlim(-lim, lim)
    ax.set_ylim(-lim, lim)
    ax.tick_params(labelsize=6)
    ax.plot(0, 0, "o", color=C["ink"], ms=4)


K = 12.0
fig, axes = plt.subplots(1, 4, figsize=(11.8, 3.3))
for ax, (lr, zh, en) in zip(axes, [(0.005, "太小：爬不到", "too small"),
                                   (0.08, "刚好：几步到底", "just right"),
                                   (0.16, "偏大：来回震荡", "a bit large: oscillates"),
                                   (0.18, "太大：发散", "too large: diverges")]):
    bowl(ax, K)
    p = walk(K, lr)
    ax.plot(p[:, 0], p[:, 1], "-o", color=C["x"], lw=1.1, ms=2.4)
    ax.plot(p[0, 0], p[0, 1], "o", color=C["y"], ms=5)
    ax.set_title(T(f"η = {lr}　{zh}", f"η = {lr}  {en}"), fontsize=8.8)
fig.tight_layout()
figure(fig, "figM0_8_1")

fig2, (a, b) = plt.subplots(1, 2, figsize=(9.4, 4.0))
for ax, k, zh, en in ((a, 1.0, "圆碗：梯度直指谷底", "a round bowl"),
                      (b, 20.0, "细长的谷：梯度几乎横着指", "a long narrow valley")):
    bowl(ax, k)
    p = walk(k, 0.09, n=45)
    ax.plot(p[:, 0], p[:, 1], "-o", color=C["x"], lw=1.2, ms=2.6)
    ax.plot(p[0, 0], p[0, 1], "o", color=C["y"], ms=5)
    ax.set_title(T(f"{zh}（条件数 {k:.0f}）", f"{en} (condition number {k:.0f})"), fontsize=9.2)
    ax.set_xlabel(T("参数 w₁", "w₁"))
a.set_ylabel(T("参数 w₂", "w₂"))
fig2.tight_layout()
figure(fig2, "figM0_8_2")
