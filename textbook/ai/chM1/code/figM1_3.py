"""M1.3 节的示意图。

图 M1.3.2：同一批零件、同一个"最近邻"问题，在原始数据与标准化数据上，各项对距离的贡献完全不同：
左边几乎全是圆度（因为它按微米记，数值的波动最大），右边五项各占一份。

图 M1.3.1：三种量法——沿街走、直线飞、只看最费劲的一段；右边是"长度正好为 1 的点都在哪"，
三种量法画出菱形、圆、正方形。
"""
import numpy as np

from _chM1 import FEATURES, FEATURES_EN, parts, standardize
from bookout import COLORS, T, figure, style

plt = style()
C = COLORS
X = parts()
Z, _, _ = standardize(X)
raw = ((X - X[0]) ** 2).sum(0)
std = ((Z - Z[0]) ** 2).sum(0)
raw, std = raw / raw.sum() * 100, std / std.sum() * 100
names = [T(a, b) for a, b in zip(FEATURES, FEATURES_EN)]

fig, (a, b) = plt.subplots(1, 2, figsize=(11.0, 3.8))
for ax, val, ttl in ((a, raw, T("(a) 原始数据", "(a) raw data")), (b, std, T("(b) 按列标准化后", "(b) standardized"))):
    ax.barh(names, val, color=[C["x"] if v == max(val) else C["z"] for v in val], height=0.6)
    for i, v_ in enumerate(val):
        ax.text(v_ + 1.5, i, f"{v_:.1f}%", va="center", fontsize=9, color=C["ink"])
    ax.set_xlim(0, 112)
    ax.set_xlabel(T("对距离平方的贡献（%）", "share of squared distance (%)"))
    ax.set_title(ttl, fontsize=10)
    ax.grid(axis="x", alpha=0.25, lw=0.5)
    ax.invert_yaxis()
fig.tight_layout()
figure(fig, "figM1_3_2")


# ---- 图 M1.3.1：三种量法，以及它们的"单位圆"
fig2, (a, b) = plt.subplots(1, 2, figsize=(9.6, 4.2))

A, B = np.array([0.0, 0.0]), np.array([3.0, 4.0])
a.plot([A[0], B[0], B[0]], [A[1], A[1], B[1]], color=C["z"], lw=2.4,
       label=T("沿街走 L₁ = 3 + 4 = 7", "along the streets: L₁ = 7"))
a.plot([A[0], B[0]], [A[1], B[1]], color=C["x"], lw=2.4,
       label=T("直线飞 L₂ = √(3²+4²) = 5", "straight line: L₂ = 5"))
a.plot([A[0], B[0]], [A[1], A[1]], color=C["y"], lw=4.0, alpha=0.45,
       label=T("只看最费劲的一段 L∞ = 4", "worst single leg: L∞ = 4"))
a.plot([0, 3], [4, 4], color=C["y"], lw=4.0, alpha=0.45)
a.plot(*A, "o", color=C["ink"], ms=6)
a.plot(*B, "o", color=C["ink"], ms=6)
a.text(-0.35, -0.42, T("家", "home"), fontsize=9)
a.text(3.05, 4.12, T("公司", "office"), fontsize=9)
a.set_xlim(-0.8, 4.4)
a.set_ylim(-0.9, 5.0)
a.set_aspect("equal")
a.grid(alpha=0.25, lw=0.5)
a.legend(fontsize=7.6, loc="upper left")
a.set_title(T("(a) 同一段路，三种量法", "(a) one trip, three ways to measure"), fontsize=9.6)

th = np.linspace(0, 2 * np.pi, 400)
b.plot(np.cos(th), np.sin(th), color=C["x"], lw=2.0, label="L₂")
b.plot([1, 0, -1, 0, 1], [0, 1, 0, -1, 0], color=C["z"], lw=2.0, label="L₁")
b.plot([1, -1, -1, 1, 1], [1, 1, -1, -1, 1], color=C["y"], lw=2.0, label="L∞")
b.axhline(0, color=C["muted"], lw=0.6)
b.axvline(0, color=C["muted"], lw=0.6)
b.set_xlim(-1.5, 1.5)
b.set_ylim(-1.5, 1.5)
b.set_aspect("equal")
b.legend(fontsize=8.4, loc="upper right")
b.set_title(T("(b) 「长度正好为 1 的点」：菱形、圆、正方形",
               "(b) where length equals 1: diamond, circle, square"), fontsize=9.6)
b.text(-1.45, -1.42, T("菱形的角戳在坐标轴上 → L₁ 正则会把系数压成零",
                       "the diamond's corners sit on the axes → L₁ drives coefficients to zero"),
       fontsize=7.6, color=C["muted"])
fig2.tight_layout()
figure(fig2, "figM1_3_1")
