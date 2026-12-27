"""M0.2 节的示意图。

图 M0.2.1：同一个加权求和，四件外衣——神经元（权重学出来）、点积（写法的缩写）、
卷积（同一组权重滑着反复用）、注意力（权重每句话临时算）。
"""
import numpy as np

from bookout import COLORS, T, figure, style

plt = style()
C = COLORS
fig, axes = plt.subplots(1, 4, figsize=(11.8, 3.4))
for ax in axes:
    ax.set_xlim(0, 10)
    ax.set_ylim(0, 10)
    ax.axis("off")

# (a) 神经元
a = axes[0]
ys = [8.2, 6.4, 4.6, 2.8]
for k, y in enumerate(ys):
    a.add_patch(plt.Circle((1.6, y), 0.52, fc="white", ec=C["z"], lw=1.1))
    a.text(1.6, y, f"x{k + 1}", ha="center", va="center", fontsize=8)
    a.annotate("", xy=(5.6, 5.5), xytext=(2.15, y),
               arrowprops=dict(arrowstyle="-|>", color=C["muted"], lw=0.9))
    a.text(3.6, (y + 5.5) / 2 + 0.22, f"w{k + 1}", fontsize=7, color=C["x"])
a.add_patch(plt.Circle((6.3, 5.5), 0.95, fc="white", ec=C["x"], lw=1.5))
a.text(6.3, 5.5, "Σ", ha="center", va="center", fontsize=14, color=C["x"])
a.annotate("", xy=(9.1, 5.5), xytext=(7.3, 5.5), arrowprops=dict(arrowstyle="-|>", color=C["x"], lw=1.2))
a.set_title(T("(a) 神经元：权重学出来", "(a) a neuron: weights are learned"), fontsize=9)

# (b) 点积
b = axes[1]
for k in range(4):
    b.add_patch(plt.Rectangle((1.1 + k * 1.7, 7.0), 1.4, 1.1, fc="white", ec=C["z"], lw=1.0))
    b.text(1.8 + k * 1.7, 7.55, f"x{k + 1}", ha="center", va="center", fontsize=8)
    b.add_patch(plt.Rectangle((1.1 + k * 1.7, 5.2), 1.4, 1.1, fc="white", ec=C["x"], lw=1.0))
    b.text(1.8 + k * 1.7, 5.75, f"w{k + 1}", ha="center", va="center", fontsize=8)
    b.text(1.8 + k * 1.7, 4.3, "×", ha="center", fontsize=10, color=C["muted"])
b.text(5.0, 3.1, T("乘完再加 → 一个数", "multiply, then add → one number"),
       ha="center", fontsize=9, color=C["ink"])
b.text(5.0, 1.9, "w · x", ha="center", fontsize=13, color=C["x"])
b.set_title(T("(b) 点积：同一件事的缩写", "(b) dot product: just shorthand"), fontsize=9)

# (c) 卷积
c = axes[2]
rng = np.random.default_rng(3)
img = rng.random((6, 6))
c.imshow(img, extent=(0.8, 7.2, 2.4, 8.8), cmap="Greys", alpha=0.55, aspect="auto")
c.add_patch(plt.Rectangle((2.0, 5.4), 3.2, 3.2, fc="none", ec=C["x"], lw=2.0))
c.annotate("", xy=(5.2, 4.3), xytext=(3.4, 5.3),
           arrowprops=dict(arrowstyle="-|>", color=C["x"], lw=1.3, ls=":"))
c.add_patch(plt.Rectangle((4.4, 2.6), 3.2, 3.2, fc="none", ec=C["x"], lw=1.2, ls=":"))
c.text(4.0, 1.5, T("同一组权重，滑着反复用", "one set of weights, slid across"),
       ha="center", fontsize=8.6, color=C["ink"])
c.set_title(T("(c) 卷积：权重全图共用", "(c) convolution: weights shared"), fontsize=9)

# (d) 注意力
d = axes[3]
words = [("它", "it"), ("猫", "cat"), ("桌", "desk"), ("跳", "jump")]
wt = [0.08, 0.62, 0.10, 0.20]
for k, ((zh, en), w) in enumerate(zip(words, wt)):
    y = 8.2 - k * 1.8
    d.add_patch(plt.Rectangle((0.7, y - 0.5), 1.7, 1.0, fc="white", ec=C["z"], lw=1.0))
    d.text(1.55, y, T(zh, en), ha="center", va="center", fontsize=8)
    d.add_patch(plt.Rectangle((3.0, y - 0.34), 4.4 * w, 0.68, fc=C["x"], alpha=0.25 + w, ec="none"))
    d.text(7.8, y, f"{w:.2f}", fontsize=7.6, va="center", color=C["x"])
d.text(5.0, 1.1, T("权重每句话临时算", "weights computed per sentence"),
       ha="center", fontsize=8.6, color=C["ink"])
d.set_title(T("(d) 注意力：按相关程度加权", "(d) attention: weighted by relevance"), fontsize=9)

fig.tight_layout()
figure(fig, "figM0_2_1")
