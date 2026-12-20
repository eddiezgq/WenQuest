"""26.7 节的图：训练好的模型与随机模型的显著图并排。

图 26.7.1：（a）三张图各四行——原图、训练好的模型的显著图、只换最后一层权重的、
整网权重都换掉的。真病灶用方框标出来；（b）两项量化：与原显著图的秩相关，
以及“最亮的 4 个像素里有几成落在真病灶上”——训练好的模型和随机模型一样差。
"""
import numpy as np

from _ch26 import (IMG, conv_forward, conv_saliency, rank_corr, randomize_conv,
                   toy_conv_images, train_conv)
from bookout import COLORS, T, figure, style

plt = style()
C = COLORS
N, N_CMP = 1500, 400
X, y = toy_conv_images(N, seed=0)
net = train_conv(X, y, n_filt=6, steps=1000, seed=0)
_, p = conv_forward(net, X)
net_last = randomize_conv(net, seed=1, last_only=True)
net_full = randomize_conv(net, seed=1, last_only=False)

LES = np.zeros((IMG, IMG), dtype=bool)
LES[5:7, 5:7] = True

S_tr = conv_saliency(net, X[:N_CMP])
S_la = conv_saliency(net_last, X[:N_CMP])
S_fu = conv_saliency(net_full, X[:N_CMP])

# 挑三张阳性图当例子
pos = [i for i in range(N_CMP) if y[i] == 1][:3]
rows = [(T("原图（输入）", "input image"), X[:N_CMP]),
        (T("训练好的模型", "trained model"), S_tr),
        (T("只换最后一层", "last layer randomized"), S_la),
        (T("整网都换", "all weights randomized"), S_fu)]

fig, (a, b) = plt.subplots(1, 2, figsize=(11.4, 4.6),
                           gridspec_kw={"width_ratios": [1.15, 1.0]})

# ---------------- (a) 拼成一张大图
GAP = 1
H = len(rows) * (IMG + GAP) - GAP
W = len(pos) * (IMG + GAP) - GAP
tile = np.full((H, W), np.nan)
for ri, (_, arr) in enumerate(rows):
    for ci, idx in enumerate(pos):
        t = np.asarray(arr[idx], dtype=float).reshape(IMG, IMG)
        t = (t - t.min()) / (t.max() - t.min() + 1e-12)
        r0, c0 = ri * (IMG + GAP), ci * (IMG + GAP)
        tile[r0:r0 + IMG, c0:c0 + IMG] = t
a.imshow(tile, cmap="magma", interpolation="nearest", vmin=0, vmax=1)
for ri in range(len(rows)):
    for ci in range(len(pos)):
        r0, c0 = ri * (IMG + GAP), ci * (IMG + GAP)
        a.add_patch(plt.Rectangle((c0 + 4.5, r0 + 4.5), 2, 2, fill=False,
                                  edgecolor=C["y"], lw=1.8))
a.set_yticks([ri * (IMG + GAP) + IMG / 2 - 0.5 for ri in range(len(rows))])
a.set_yticklabels([r[0] for r in rows], fontsize=8.5)
a.set_xticks([ci * (IMG + GAP) + IMG / 2 - 0.5 for ci in range(len(pos))])
a.set_xticklabels([T(f"例 {k + 1}", f"case {k + 1}") for k in range(len(pos))],
                  fontsize=8.5)
a.set_title(T("(a) 绿框是真病灶；下面三行看上去差不多",
              "(a) the green box is the true lesion; the three maps look alike"),
            fontsize=10)
a.tick_params(length=0)
for s in a.spines.values():
    s.set_visible(False)

# ---------------- (b) 两项量化
def rc(A, B):
    return float(np.mean([rank_corr(A[i], B[i]) for i in range(N_CMP)]))


def hit(A, k=4):
    return float(np.mean([LES.ravel()[np.argsort(A[i].ravel())[-k:]].mean()
                          for i in range(N_CMP)]))


labs = [T("训练好的模型", "trained"), T("只换最后一层", "last layer\nrandomized"),
        T("整网都换", "all weights\nrandomized")]
corrs = [1.0, rc(S_tr, S_la), rc(S_tr, S_fu)]
hits = [hit(S_tr), hit(S_la), hit(S_fu)]
chance = LES.sum() / float(IMG * IMG)

xs = np.arange(3)
wd = 0.36
b.bar(xs - wd / 2, corrs, wd, color=C["z"], alpha=0.9,
      label=T("与训练好的模型那张图的秩相关", "rank corr. with the trained model's map"))
b.bar(xs + wd / 2, hits, wd, color=C["x"], alpha=0.9,
      label=T("最亮 4 个像素落在真病灶上的比例", "share of top-4 pixels on the lesion"))
for i in range(3):
    b.annotate(f"{corrs[i]:.2f}", xy=(xs[i] - wd / 2, corrs[i] + 0.02), ha="center",
               fontsize=8.5, color=C["z"])
    b.annotate(f"{hits[i]:.2f}", xy=(xs[i] + wd / 2, hits[i] + 0.02), ha="center",
               fontsize=8.5, color=C["x"])
b.axhline(chance, color=C["muted"], lw=1.4, ls="--")
b.annotate(T(f"瞎猜 {chance:.2f}", f"chance {chance:.2f}"), xy=(0.5, chance - 0.012),
           ha="center", va="top", fontsize=8.5, color=C["muted"])
b.set_xticks(xs)
b.set_xticklabels(labs, fontsize=9)
b.set_ylim(0, 1.32)
b.set_ylabel(T("比例 / 相关系数", "fraction / correlation"))
b.set_title(T("(b) 分不出高下：相关还有 0.7，指向病灶一样差",
              "(b) indistinguishable: correlation 0.7, equally bad at the lesion"),
            fontsize=10)
b.legend(fontsize=8, loc="upper center", framealpha=0.92)
b.grid(alpha=0.22, lw=0.5, axis="y")
b.annotate(T(f"模型本身是对的（准确率 {np.mean((p > 0.5) == y):.2f}），\n"
             f"可它的“解释”指不到那 4 个像素上",
             f"the model itself is right (accuracy {np.mean((p > 0.5) == y):.2f}),\n"
             f"yet its explanation does not point at the 4 pixels"),
           xy=(0.98, 0.80), xycoords="axes fraction", ha="right", va="top",
           fontsize=8.5, color=C["accent"])

fig.tight_layout()
figure(fig, "fig26_7_1")
