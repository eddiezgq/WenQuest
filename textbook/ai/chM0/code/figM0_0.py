"""M0.0 节的示意图。

图 M0.0.1：数学篇的两条链。上链（空间与下降）造工具并负责下山，下链（份额与损失）造出要下的那片山；
两条链在「损失函数」汇合，汇合之后就是训练。
"""
from bookout import COLORS, T, figure, style

plt = style()
C = COLORS

A = [("加权求和", "weighted sum"), ("点积", "dot product"), ("矩阵\n＝空间变换", "matrix\n= transform"),
     ("等值线", "contours"), ("梯度", "gradient"), ("梯度下降", "descent"),
     ("发散／震荡", "diverge /\noscillate"), ("条件数", "condition\nnumber"),
     ("归一化\n动量", "normalize\nmomentum"), ("收敛", "convergence")]
B = [("数数", "counting"), ("份额＝概率", "share =\nprobability"), ("期望", "expectation"),
     ("最大似然", "max\nlikelihood"), ("交叉熵", "cross\nentropy"), ("熵", "entropy")]

fig, ax = plt.subplots(figsize=(12.8, 4.3))
ax.set_xlim(0, 12.3)
ax.set_ylim(0, 4.5)
ax.axis("off")


def row(items, y, col, x0, dx):
    xs = []
    for k, (zh, en) in enumerate(items):
        x = x0 + k * dx
        xs.append(x)
        ax.add_patch(plt.Rectangle((x - dx * 0.44, y - 0.33), dx * 0.88, 0.66,
                                   fc="white", ec=col, lw=1.1, zorder=3))
        ax.text(x, y, T(zh, en), ha="center", va="center", fontsize=7.6, color=C["ink"], zorder=4)
        if k:
            ax.annotate("", xy=(x - dx * 0.45, y), xytext=(x - dx * 0.55, y),
                        arrowprops=dict(arrowstyle="-|>", color=col, lw=1.0), zorder=2)
            ax.plot([xs[k - 1] + dx * 0.44, x - dx * 0.44], [y, y], color=col, lw=1.0, zorder=2)
    return xs


dx = 0.98
xa = row(A, 3.5, C["z"], 0.62, dx)
xb = row(B, 1.5, C["y"], 0.62, dx)
ax.text(0.1, 4.16, T("链一　空间与下降", "Chain 1  space and descent"), fontsize=9.2, color=C["z"], weight="bold")
ax.text(0.1, 2.16, T("链二　份额与损失", "Chain 2  shares and loss"), fontsize=9.2, color=C["y"], weight="bold")

jx, jy = 11.25, 2.5
ax.add_patch(plt.Rectangle((jx - 0.78, jy - 0.4), 1.56, 0.8, fc=C["accent"], ec=C["accent"],
                           alpha=0.16, lw=1.4, zorder=3))
ax.text(jx, jy, T("损失函数", "loss function"), ha="center", va="center",
        fontsize=9.0, color=C["ink"], weight="bold", zorder=4)
for x, y, col in ((xa[-1], 3.5, C["z"]), (xb[-1], 1.5, C["y"])):
    ax.annotate("", xy=(jx - 0.80, jy + (0.28 if y > jy else -0.28)), xytext=(x + dx * 0.46, y),
                arrowprops=dict(arrowstyle="-|>", color=col, lw=1.1, connectionstyle="arc3,rad=0.12"), zorder=2)
ax.text(jx, 0.72, T("汇合之后就是训练", "past here: training"), ha="center",
        fontsize=8.4, color=C["muted"])
ax.text(0.1, 0.3, T("链二造出要下的那片山，链一负责走下去。",
                    "Chain 2 builds the hill; chain 1 walks down it."),
        fontsize=8.6, color=C["muted"])
fig.tight_layout()
figure(fig, "figM0_0_1")
