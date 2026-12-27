"""M0.3 节的示意图。

图 M0.3.1：调色与子空间。左：红、绿两支颜料能调出的全部颜色，是三维颜色空间里的一个平面；
右：想要的那个蓝灰色不在平面上，于是作垂线找平面上离它最近的点——这就是投影。
"""
import numpy as np

from bookout import COLORS, T, figure, style

plt = style()
C = COLORS

fig = plt.figure(figsize=(10.2, 4.3))

# 左：红绿张成的平面
a = fig.add_subplot(1, 2, 1, projection="3d")
u = np.linspace(0, 1, 12)
U, V = np.meshgrid(u, u)
a.plot_surface(U, V, np.zeros_like(U), color=C["y"], alpha=0.22, edgecolor="none")
for vec, col, zh, en in (((1, 0, 0), "#d62728", "红", "red"),
                         ((0, 1, 0), "#2ca02c", "绿", "green"),
                         ((0, 0, 1), "#1f77b4", "蓝（收走了）", "blue (removed)")):
    a.quiver(0, 0, 0, *vec, color=col, lw=2.0, arrow_length_ratio=0.12,
             linestyle=":" if vec[2] else "-")
    a.text(vec[0] * 1.12, vec[1] * 1.12, vec[2] * 1.12, T(zh, en), fontsize=8, color=col)
a.set_title(T("(a) 两支颜料调得出的那一片＝一个平面",
              "(a) what two paints span: a plane"), fontsize=9.2)
a.set_xlim(0, 1.2)
a.set_ylim(0, 1.2)
a.set_zlim(0, 1.2)
a.tick_params(labelsize=5.5)
a.view_init(elev=24, azim=-58)

# 右：投影找垂足
b = fig.add_subplot(1, 2, 2, projection="3d")
b.plot_surface(U, V, np.zeros_like(U), color=C["y"], alpha=0.2, edgecolor="none")
p = np.array([0.62, 0.48, 0.78])
foot = np.array([p[0], p[1], 0.0])
b.scatter(*p, color=C["x"], s=46)
b.scatter(*foot, color=C["z"], s=40)
b.plot(*zip(p, foot), color=C["x"], lw=1.6, ls="--")
b.text(p[0] + 0.03, p[1], p[2] + 0.07, T("想要的颜色（调不出）", "the colour you want"),
       fontsize=8, color=C["x"])
b.text(foot[0] + 0.04, foot[1], 0.06, T("垂足＝最接近的那个", "the foot: the nearest one"),
       fontsize=8, color=C["z"])
b.text(0.05, 0.05, 0.34, T("这一段最短，\n而且垂直于平面", "shortest, and\nperpendicular"),
       fontsize=7.6, color=C["muted"])
b.set_title(T("(b) 调不出就调最接近的＝投影", "(b) nearest point in the plane: projection"), fontsize=9.2)
b.set_xlim(0, 1.2)
b.set_ylim(0, 1.2)
b.set_zlim(0, 1.2)
b.tick_params(labelsize=5.5)
b.view_init(elev=24, azim=-58)

fig.tight_layout()
figure(fig, "figM0_3_1")
