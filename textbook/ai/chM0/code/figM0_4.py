"""M0.4 节的示意图。

图 M0.4.1：同一个距离公式从二维长到多维——每多一维只是在根号里多加一项，形状和道理都没变。
"""
from bookout import COLORS, T, figure, style

plt = style()
C = COLORS
ROWS = [
    ("平面上两点", "two points on a plane", "2", "√( a² + b² )"),
    ("空间里两点", "two points in space", "3", "√( a² + b² + c² )"),
    ("一个零件的五项", "five measurements", "5", "√( a² + b² + c² + d² + e² )"),
    ("一张手写数字图", "a 28×28 image", "784", "√( a₁² + a₂² + … + a₇₈₄² )"),
    ("大模型里的一个词", "one token", "4096", "√( a₁² + a₂² + … + a₄₀₉₆² )"),
]

fig, ax = plt.subplots(figsize=(10.4, 3.9))
ax.set_xlim(0, 10.4)
ax.set_ylim(0, 5.6)
ax.axis("off")
ax.text(0.15, 5.25, T("说清一样东西", "what is described"), fontsize=8.6, color=C["muted"])
ax.text(3.1, 5.25, T("几个数", "how many numbers"), fontsize=8.6, color=C["muted"])
ax.text(4.5, 5.25, T("两点之间的距离", "the distance between two of them"), fontsize=8.6, color=C["muted"])
for k, (zh, en, dim, formula) in enumerate(ROWS):
    y = 4.55 - k * 0.92
    ax.text(0.15, y, T(zh, en), fontsize=9, va="center", color=C["ink"])
    ax.text(3.45, y, dim, fontsize=10, va="center", ha="center", color=C["x"], weight="bold")
    ax.text(4.5, y, formula, fontsize=9.6, va="center", color=C["z"], family="monospace")
    ax.plot([0.1, 10.2], [y - 0.42, y - 0.42], color=C["muted"], lw=0.35, alpha=0.5)
ax.text(0.15, 0.18, T("每多一维，根号里多加一项——又是加法。",
                      "Each new dimension just adds one more term under the root."),
        fontsize=8.8, color=C["muted"])
fig.tight_layout()
figure(fig, "figM0_4_1")
