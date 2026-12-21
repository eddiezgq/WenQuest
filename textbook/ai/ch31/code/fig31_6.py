"""31.4 节的图：梯度反演（算例 31.4 第三部分）。

图 31.6.1：上一排是原始样本与四种“从梯度里解出来的图”，下一排是逐像素的绝对差（黑 = 0，完全一致）。
批大小 1 时恢复出来的图与原图逐像素一致；批大小一大、或裁剪后加噪，就不再一致。
"""
import numpy as np

from _ch31 import MLP, invert_gradient, make_images
from bookout import COLORS, T, figure, style

plt = style()
C = COLORS
SEED, CLIP, IDX = 0, 1.0, 7

im = make_images(SEED + 3, n=200, noise=0.3)
model = MLP(seed=SEED)
model.fit(im["X"], im["y"], epochs=10, seed=SEED)
X, Y = im["X"], im["y"]
x0 = X[IDX]
nrm0 = float(np.linalg.norm(x0))


def relerr(r):
    return float(np.linalg.norm(r - x0) / nrm0)


panels = []                                       # (标题, 图, 相对误差)
_, g1 = model.loss_grads(X[IDX:IDX + 1], Y[IDX:IDX + 1])
r1 = invert_gradient(model, g1[0], g1[1])
panels.append((T("批大小 1", "batch size 1"), r1, relerr(r1)))
_, g4 = model.loss_grads(X[IDX:IDX + 4], Y[IDX:IDX + 4])
r4 = invert_gradient(model, g4[0], g4[1])
panels.append((T("批大小 4", "batch size 4"), r4, relerr(r4)))
rng = np.random.default_rng(SEED + 99)            # 与算例 31.4 同一个种子、同一个顺序
for sigma in (0.0, 0.01, 0.1):
    gW, gb = g1[0].copy(), g1[1].copy()
    nrm = float(np.sqrt((gW ** 2).sum() + (gb ** 2).sum()))
    sc = min(1.0, CLIP / max(nrm, 1e-12))
    gW, gb = gW * sc, gb * sc
    if sigma > 0:
        gW = gW + rng.normal(0, sigma * CLIP, gW.shape)
        gb = gb + rng.normal(0, sigma * CLIP, gb.shape)
    if sigma > 0:
        r = invert_gradient(model, gW, gb)
        panels.append((T(f"批 1，裁剪后加噪 σ = {sigma}", f"batch 1, clipped + noise σ = {sigma}"), r, relerr(r)))

fig = plt.figure(figsize=(11.6, 4.5))
gs = fig.add_gridspec(2, 5, hspace=0.34, wspace=0.10, left=0.07, right=0.995, top=0.86, bottom=0.04)


def show(ax, img, vmin=0.0, vmax=1.0, cmap="gray"):
    ax.imshow(np.clip(img.reshape(8, 8), vmin, vmax), cmap=cmap, vmin=vmin, vmax=vmax, interpolation="nearest")
    ax.set_xticks([])
    ax.set_yticks([])


ax = fig.add_subplot(gs[0, 0])
show(ax, x0)
ax.set_title(T("原始样本", "original sample"), fontsize=10, color=C["ink"])
ax.set_xlabel(T("（梯度的主人）", "(owner of the gradient)"), fontsize=8.6, color=C["muted"])
ax0 = fig.add_subplot(gs[1, 0])
ax0.axis("off")
ax0.text(0.5, 0.5, T("下一排：恢复的图与原图\n逐像素的绝对差\n（黑 = 0，一致）", "row below: per-pixel\nabsolute difference\n(black = 0, identical)"),
         ha="center", va="center", fontsize=8.8, color=C["muted"], linespacing=1.5, transform=ax0.transAxes)

for j, (ttl, rec, e) in enumerate(panels):
    exact = e < 1e-6
    col = C["y"] if exact else C["x"]
    a_top = fig.add_subplot(gs[0, j + 1])
    show(a_top, rec)
    a_top.set_title(ttl, fontsize=9.6, color=C["ink"])
    a_bot = fig.add_subplot(gs[1, j + 1])
    show(a_bot, np.abs(rec - x0))
    a_bot.set_xlabel(T(f"相对误差 {e:.1e}" if exact else f"相对误差 {e:.2f}",
                       f"relative error {e:.1e}" if exact else f"relative error {e:.2f}"),
                     fontsize=9.2, color=col, fontweight="bold")
    for a_ in (a_top, a_bot):
        for sp in a_.spines.values():
            sp.set_edgecolor(col)
            sp.set_linewidth(2.2)
    if exact:
        a_top.text(0.5, -0.06, T("逐像素一致", "pixel-for-pixel identical"), transform=a_top.transAxes,
                   ha="center", va="top", fontsize=8.8, color=C["y"])

fig.text(0.5, 0.955, T("从一个样本的梯度里，一次除法把样本解出来：x = dW₁[:, j] / db₁[j]（显示时像素值截到 0—1）",
                       "one division recovers the sample from its gradient: x = dW₁[:, j] / db₁[j] (pixel values clipped to 0–1 for display)"),
         ha="center", fontsize=10)
figure(fig, "fig31_6_1")
