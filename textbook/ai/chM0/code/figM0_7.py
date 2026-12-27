"""M0.7 节的示意图。

图 M0.7.1：同一片损失地形的两种画法——左边三维曲面，右边俯视等值线。后面一律用右边这张。
图 M0.7.2：梯度处处垂直于脚下的等值线；线密的地方箭长（坡陡），线稀的地方箭短。
"""
import numpy as np

from bookout import COLORS, T, figure, style

plt = style()
C = COLORS


def L(x, y):
    return 0.5 * (x ** 2 + 3.2 * y ** 2) + 0.35 * np.sin(2.4 * x) * np.cos(1.8 * y)


def grad(x, y):
    return (x + 0.84 * np.cos(2.4 * x) * np.cos(1.8 * y),
            3.2 * y - 0.63 * np.sin(2.4 * x) * np.sin(1.8 * y))


g = np.linspace(-2.2, 2.2, 160)
X, Y = np.meshgrid(g, g)
Z = L(X, Y)

# ---- 图 M0.7.1：三维曲面 ↔ 俯视等值线
fig = plt.figure(figsize=(10.6, 4.1))
a = fig.add_subplot(1, 2, 1, projection="3d")
a.plot_surface(X, Y, Z, cmap="viridis", linewidth=0, antialiased=True, alpha=0.92,
               rasterized=True)   # 不光栅化的话这张 SVG 有 1.4 MB
a.set_xlabel(T("参数 w₁", "w₁"), fontsize=8)
a.set_ylabel(T("参数 w₂", "w₂"), fontsize=8)
a.set_zlabel(T("损失", "loss"), fontsize=8)
a.set_title(T("(a) 损失曲面：高处错得多", "(a) the loss surface"), fontsize=9.5)
a.tick_params(labelsize=6)
a.view_init(elev=38, azim=-125)

b = fig.add_subplot(1, 2, 2)
cs = b.contour(X, Y, Z, levels=16, colors=C["z"], linewidths=0.9)
b.clabel(cs, inline=True, fontsize=5.5, fmt="%.1f")
b.plot(0, 0, "o", color=C["x"], ms=6)
b.annotate(T("最低点", "minimum"), xy=(0, 0), xytext=(0.65, 0.55), fontsize=8.5, color=C["x"],
           arrowprops=dict(arrowstyle="-|>", color=C["x"], lw=0.9))
b.set_xlabel(T("参数 w₁", "w₁"))
b.set_ylabel(T("参数 w₂", "w₂"))
b.set_title(T("(b) 同一片地形的俯视等值线", "(b) the same, seen from above"), fontsize=9.5)
b.set_aspect("equal")
fig.tight_layout()
figure(fig, "figM0_7_1")

# ---- 图 M0.7.2：梯度垂直于等值线
fig2, ax = plt.subplots(figsize=(6.4, 5.4))
cs = ax.contour(X, Y, Z, levels=18, colors=C["z"], linewidths=0.9)
pts = [(-1.5, 1.1), (1.4, 0.95), (-1.25, -0.9), (1.6, -0.75), (0.55, 1.45), (-0.5, -1.5), (1.9, 0.1), (-1.95, 0.15)]
for x, y in pts:
    gx, gy = grad(x, y)
    n = np.hypot(gx, gy)
    s = 0.42 * min(n / 3.0, 1.0) / max(n, 1e-9) * 3.0      # 箭长随陡峭程度变，但有上限
    ax.arrow(x, y, gx * s, gy * s, head_width=0.09, head_length=0.11,
             fc=C["x"], ec=C["x"], lw=1.3, length_includes_head=True, zorder=5)
ax.plot(0, 0, "o", color=C["ink"], ms=5)
ax.set_xlabel(T("参数 w₁", "w₁"))
ax.set_ylabel(T("参数 w₂", "w₂"))
ax.set_title(T("梯度：垂直于脚下的等值线，指向升得最快的方向",
               "the gradient: perpendicular to the contour, pointing uphill"), fontsize=9.5)
ax.set_aspect("equal")
ax.set_xlim(-2.75, 2.75)
ax.set_ylim(-3.05, 2.75)
ax.text(-2.68, -2.88, T("线密 → 箭长 → 坡陡", "dense contours → long arrow → steep"),
        fontsize=8.4, color=C["muted"])
fig2.tight_layout()
figure(fig2, "figM0_7_2")
