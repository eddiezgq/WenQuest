"""M0.1 节的示意图。

图 M0.1.1：加法的家谱。底下一层是四则运算——减法是反向加、乘法是加若干次、除法是数减了几次、
乘方是乘若干次；往上，人工智能里的每一种运算都挂在这棵树上。
"""
from bookout import COLORS, T, figure, style

plt = style()
C = COLORS

ROW1 = [("减法\n反向加", "subtraction\nadd the negative"), ("乘法\n加若干次", "multiplication\nrepeated adding"),
        ("除法\n数减了几次", "division\ncount the subtractions"), ("乘方\n乘若干次", "powers\nrepeated multiplying")]
ROW2 = [("点积\n乘完再加", "dot product"), ("矩阵乘法\n一堆点积", "matrix product"),
        ("积分\n切条再加", "integral"), ("期望・熵\n按概率加权", "expectation,\nentropy"),
        ("卷积・注意力\n加权求和", "convolution,\nattention")]

fig, ax = plt.subplots(figsize=(11.4, 4.6))
ax.set_xlim(0, 11.2)
ax.set_ylim(0, 4.6)
ax.axis("off")


def box(x, y, w, h, text, col, fs=8.0, bold=False):
    ax.add_patch(plt.Rectangle((x - w / 2, y - h / 2), w, h, fc="white", ec=col, lw=1.2, zorder=3))
    ax.text(x, y, text, ha="center", va="center", fontsize=fs, color=C["ink"],
            weight="bold" if bold else "normal", zorder=4)


box(5.6, 0.62, 2.5, 0.72, T("加　法", "ADDITION"), C["x"], fs=11.5, bold=True)

xs1 = [1.5, 4.2, 6.9, 9.6]
for x, (zh, en) in zip(xs1, ROW1):
    box(x, 2.05, 2.3, 0.88, T(zh, en), C["z"])
    ax.annotate("", xy=(5.6 + (x - 5.6) * 0.14, 1.0), xytext=(x, 1.61),
                arrowprops=dict(arrowstyle="-|>", color=C["z"], lw=1.0), zorder=2)

xs2 = [1.15, 3.35, 5.6, 7.85, 10.05]
for x, (zh, en) in zip(xs2, ROW2):
    box(x, 3.72, 2.0, 0.84, T(zh, en), C["y"], fs=7.6)
# 不逐个连线：上面哪一项由下面哪一样拆出来并非一一对应，画成一一对应会误导。
# 这里只画一支大箭头，说明整排都往下拆。
ax.annotate("", xy=(5.6, 2.62), xytext=(5.6, 3.24),
            arrowprops=dict(arrowstyle="-|>", color=C["y"], lw=2.6), zorder=2)
ax.text(5.95, 2.93, T("往下拆", "dig down"), fontsize=8.4, color=C["y"], va="center")

ax.text(0.05, 4.46, T("人工智能里的运算", "operations in AI"), fontsize=8.6, color=C["y"])
ax.text(0.05, 1.42, T("四则运算", "arithmetic"), fontsize=8.6, color=C["z"])
ax.text(0.05, 0.12, T("往下拆到底，只剩一种动作。", "Dig all the way down and one action is left."),
        fontsize=8.4, color=C["muted"])
fig.tight_layout()
figure(fig, "figM0_1_1")
