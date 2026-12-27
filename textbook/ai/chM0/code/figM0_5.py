"""M0.5 节的示意图。

图 M0.5.1：同一个单位正方形，在四种矩阵下变成什么——旋转、拉伸、剪切、压扁。
最后一个压成了一条线：面积为零，也就是行列式为零。
"""
import numpy as np

from bookout import COLORS, T, figure, style

plt = style()
C = COLORS
SQ = np.array([[0, 1, 1, 0, 0], [0, 0, 1, 1, 0]], dtype=float)
t = np.radians(35)
CASES = [
    (np.array([[np.cos(t), -np.sin(t)], [np.sin(t), np.cos(t)]]), "旋转 35°", "rotate 35°"),
    (np.array([[1.8, 0], [0, 0.6]]), "横拉 1.8、纵压 0.6", "stretch 1.8 / 0.6"),
    (np.array([[1, 0.9], [0, 1]]), "剪切（扭歪）", "shear"),
    (np.array([[1, 0.5], [2, 1.0]]), "压扁成一条线", "collapse to a line"),
]

fig, axes = plt.subplots(1, 4, figsize=(11.6, 3.2))
for ax, (M, zh, en) in zip(axes, CASES):
    out = M @ SQ
    ax.plot(SQ[0], SQ[1], color=C["muted"], lw=1.1, ls="--")
    ax.fill(SQ[0], SQ[1], color=C["muted"], alpha=0.12)
    ax.plot(out[0], out[1], color=C["x"], lw=1.8)
    ax.fill(out[0], out[1], color=C["x"], alpha=0.18)
    det = float(np.linalg.det(M))
    ax.set_title(T(zh, en), fontsize=9)
    ax.text(0.5, -0.92, T(f"面积 ×{abs(det):.2f}", f"area ×{abs(det):.2f}"),
            ha="center", fontsize=8.4, color=C["ink"] if abs(det) > 1e-9 else C["x"],
            transform=ax.transData)
    ax.set_xlim(-1.3, 2.4)
    ax.set_ylim(-1.1, 2.1)
    ax.set_aspect("equal")
    ax.axhline(0, color=C["muted"], lw=0.5)
    ax.axvline(0, color=C["muted"], lw=0.5)
    ax.grid(alpha=0.18, lw=0.4)
    ax.tick_params(labelsize=6)
axes[0].set_ylabel(T("虚线是原来的单位正方形", "dashed: the original square"), fontsize=8)
fig.tight_layout()
figure(fig, "figM0_5_1")
