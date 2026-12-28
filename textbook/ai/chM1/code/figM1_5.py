"""M1.5 节的示意图。

图 M1.5.2：（a）协方差矩阵的特征值谱（标准化后，五个方向上的方差，和为 5）；
（b）这批零件在前两个主成分上的散布，箭头是前两个特征向量在"外径—粗糙度"平面上的投影。

图 M1.5.1：一个变换作用在许多方向上——灰色是普通方向（被转也被拉），粗箭头是特征向量
（只变长变短，方向没动）。
"""
import numpy as np

from _chM1 import parts, standardize
from bookout import COLORS, T, figure, style

plt = style()
C = COLORS
Z, _, _ = standardize(parts())
Cov = Z.T @ Z / (len(Z) - 1)
lam, Q = np.linalg.eigh(Cov)
lam, Q = lam[::-1], Q[:, ::-1]
P = Z @ Q[:, :2]

fig, (a, b) = plt.subplots(1, 2, figsize=(11.0, 4.0))
a.bar(range(1, 6), lam, color=C["z"], width=0.6)
a.set_xlabel(T("第几个主成分", "principal component"))
a.set_ylabel(T("特征值（方差）", "eigenvalue (variance)"))
a.set_title(T("(a) 特征值谱与累计解释比例", "(a) Eigenvalues and cumulative share"), fontsize=10)
a.grid(alpha=0.25, lw=0.5)
a2 = a.twinx()
a2.plot(range(1, 6), np.cumsum(lam) / lam.sum() * 100, "o-", color=C["accent"], lw=1.6, ms=5)
a2.set_ylim(0, 105)
a2.set_ylabel(T("累计解释比例（%）", "cumulative share (%)"), color=C["accent"])
a2.tick_params(axis="y", colors=C["accent"])

X = parts()
sc = b.scatter(P[:, 0], P[:, 1], s=16, c=X[:, 4], cmap="viridis", alpha=0.85, edgecolors="none")
cb = fig.colorbar(sc, ax=b)
cb.set_label(T("粗糙度 / µm", "roughness / µm"))
b.set_xlabel(T("第 1 主成分", "PC1"))
b.set_ylabel(T("第 2 主成分", "PC2"))
b.set_title(T("(b) 第 1 主成分与刀具磨损对应", "(b) PC1 tracks tool wear"), fontsize=10)
b.grid(alpha=0.25, lw=0.5)
fig.tight_layout()
figure(fig, "figM1_5_2")


# ---- 图 M1.5.3：哪几个方向不被扭歪
A = np.array([[1.6, 0.6], [0.6, 1.1]])          # 对称阵，两个特征方向互相垂直
vals, vecs = np.linalg.eigh(A)

fig3, (a, b) = plt.subplots(1, 2, figsize=(9.4, 4.4))
th = np.linspace(0, 2 * np.pi, 17)[:-1]
for ang in th:
    v = np.array([np.cos(ang), np.sin(ang)])
    w = A @ v
    a.arrow(0, 0, v[0], v[1], head_width=0.05, color=C["muted"], lw=0.9,
            length_includes_head=True, alpha=0.75)
    b.arrow(0, 0, w[0], w[1], head_width=0.05, color=C["muted"], lw=0.9,
            length_includes_head=True, alpha=0.75)
for k in (1, 0):                                 # 先画大的那个特征方向
    v, lam = vecs[:, k], vals[k]
    for ax, vec in ((a, v), (b, lam * v)):
        ax.arrow(0, 0, vec[0], vec[1], head_width=0.1, color=C["x"], lw=2.6,
                 length_includes_head=True, zorder=5)
        ax.arrow(0, 0, -vec[0], -vec[1], head_width=0.1, color=C["x"], lw=2.6,
                 length_includes_head=True, zorder=5)
    b.text(lam * v[0] * 1.08, lam * v[1] * 1.08, f"×{lam:.2f}", fontsize=9.5, color=C["x"])
for ax, zh, en in ((a, "(a) 作用之前", "(a) before"), (b, "(b) 作用之后", "(b) after")):
    ax.set_xlim(-2.4, 2.4)
    ax.set_ylim(-2.4, 2.4)
    ax.set_aspect("equal")
    ax.axhline(0, color=C["grid"] if "grid" in C else C["muted"], lw=0.5)
    ax.axvline(0, color=C["grid"] if "grid" in C else C["muted"], lw=0.5)
    ax.grid(alpha=0.2, lw=0.4)
    ax.set_title(T(zh, en), fontsize=9.6)
    ax.tick_params(labelsize=6.5)
b.text(-2.3, -2.28, T("粗箭头：方向没动，只变长了——这就是特征向量",
                      "thick arrows: direction unchanged, only scaled — the eigenvectors"),
       fontsize=8, color=C["x"])
fig3.tight_layout()
figure(fig3, "figM1_5_1")
