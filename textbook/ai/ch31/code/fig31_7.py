"""31.5 节的图：解释靠不靠得住（算例 31.5）。

图 31.7.1：（a）四种显著图在三种随机化下，与模型完好时的图的秩相关（越接近 0，说明解释跟着模型变）；
（b）挑一个样本：上排是模型完好时的四种图，下排是两层都随机化之后的四种图。
"""
import numpy as np
from matplotlib.colors import LinearSegmentedColormap

from _ch31 import MLP, accuracy, make_images, randomize_weights, rank_corr
from bookout import COLORS, T, figure, style

plt = style()
C = COLORS
SEED, N, N_TR, N_SHOW = 0, 5000, 4000, 60

im = make_images(SEED, n=N, noise=0.30)
Xtr, ytr, Xte, yte = im["X"][:N_TR], im["y"][:N_TR], im["X"][N_TR:], im["y"][N_TR:]
model = MLP(seed=SEED)
model.fit(Xtr, ytr, epochs=25, seed=SEED)
Xs, ys = Xte[:N_SHOW], yte[:N_SHOW]
KINDS = ("raw", "abs", "gxi", "absgxi")


def four_maps(m, X, y):
    g = m.input_grad(X, y)
    return {"raw": g, "abs": np.abs(g), "gxi": g * X, "absgxi": np.abs(g * X)}


M0 = four_maps(model, Xs, ys)
CASES = (("out", ("W2", "b2"), T("只随机化输出层", "output layer only")),
         ("hid", ("W1", "b1"), T("只随机化隐层", "hidden layer only")),
         ("all", ("W1", "b1", "W2", "b2"), T("两层都随机化", "both layers")))
corr, models, accs = {}, {}, {}
for key, layers, _ in CASES:
    m2 = randomize_weights(model, seed=SEED, layers=layers)
    models[key] = m2
    accs[key] = accuracy(m2, Xte, yte)
    M1 = four_maps(m2, Xs, ys)
    for k in KINDS:
        corr[(key, k)] = float(np.mean([rank_corr(M0[k][i], M1[k][i]) for i in range(N_SHOW)]))

LAB = {"raw": T("原始梯度", "raw gradient"), "abs": T("梯度绝对值", "|gradient|"),
       "gxi": T("梯度×输入", "gradient × input"), "absgxi": T("|梯度×输入|", "|gradient × input|")}
KCOL = {"raw": C["z"], "abs": C["muted"], "gxi": C["accent"], "absgxi": C["x"]}

fig = plt.figure(figsize=(12.2, 4.3))
outer = fig.add_gridspec(1, 2, width_ratios=[1.0, 1.45], wspace=0.14, left=0.06, right=0.995, top=0.88, bottom=0.13)
a = fig.add_subplot(outer[0])

# ---------------- (a)
w = 0.2
xs = np.arange(3)
for j, k in enumerate(KINDS):
    vals = [corr[(c[0], k)] for c in CASES]
    bars = a.bar(xs + (j - 1.5) * w, vals, w, color=KCOL[k], label=LAB[k])
    for r, v in zip(bars, vals):
        a.text(r.get_x() + r.get_width() / 2, v + (0.015 if v >= 0 else -0.015), f"{v:+.2f}",
               ha="center", va="bottom" if v >= 0 else "top", fontsize=7.4, color=C["ink"])
a.axhline(0, color=C["ink"], lw=1.2)
a.set_xticks(xs)
a.set_xticklabels([c[2] + T(f"\n（精度 {accs[c[0]]:.2f}）", f"\n(accuracy {accs[c[0]]:.2f})") for c in CASES], fontsize=8.4)
a.set_ylim(-0.30, 1.32)
a.set_ylabel(T("与完好模型的图的秩相关", "rank corr. with intact model’s map"))
a.legend(fontsize=8, loc="upper left", framealpha=0.92, ncol=2)
a.grid(axis="y", alpha=0.25, lw=0.5)
a.set_axisbelow(True)
a.text(0.99, 0.015, T("越接近 0 越好：\n说明解释跟着模型变", "closer to 0 is better:\nthe explanation follows the model"),
       transform=a.transAxes, ha="right", va="bottom", fontsize=8.4, color=C["y"],
       bbox=dict(fc="white", ec=C["y"], lw=0.8, pad=2.5))
pa = a.get_position()
fig.text((pa.x0 + pa.x1) / 2, 0.955, T("(a) 模型打烂以后，解释变了吗", "(a) wreck the model: does the explanation change?"), ha="center", fontsize=10)

# ---------------- (b)
# 挑一个样本：与总体平均最像的那个
sc = []
M1all = four_maps(models["all"], Xs, ys)
for i in range(N_SHOW):
    sc.append(abs(rank_corr(M0["raw"][i], M1all["raw"][i]) - corr[("all", "raw")])
              + abs(rank_corr(M0["absgxi"][i], M1all["absgxi"][i]) - corr[("all", "absgxi")]))
i = int(np.argmin(sc))
grid = outer[1].subgridspec(2, 5, hspace=0.16, wspace=0.08)
div = LinearSegmentedColormap.from_list("div", [C["z"], "#ffffff", C["x"]])
seq = LinearSegmentedColormap.from_list("seq", ["#ffffff", C["ink"]])


def draw(ax, mp, signed):
    mp = mp.reshape(8, 8)
    s = float(np.abs(mp).max()) or 1.0
    if signed:
        ax.imshow(mp, cmap=div, vmin=-s, vmax=s, interpolation="nearest")
    else:
        ax.imshow(mp, cmap=seq, vmin=0, vmax=s, interpolation="nearest")
    ax.set_xticks([])
    ax.set_yticks([])


for r in range(2):
    ax = fig.add_subplot(grid[r, 0])
    ax.imshow(Xs[i].reshape(8, 8), cmap="gray", vmin=0, vmax=1, interpolation="nearest")
    ax.set_xticks([])
    ax.set_yticks([])
    if r == 0:
        ax.set_title(T("输入图", "input"), fontsize=9, color=C["ink"])
    ax.set_ylabel(T("模型完好", "intact model") if r == 0 else T("两层都打烂", "both layers wrecked"), fontsize=9.2,
                  color=C["ink"])
    for j, k in enumerate(KINDS):
        ax = fig.add_subplot(grid[r, j + 1])
        mp = (M0 if r == 0 else M1all)[k][i]
        draw(ax, mp, signed=k in ("raw", "gxi"))
        if r == 0:
            ax.set_title(LAB[k], fontsize=9, color=KCOL[k])
        else:
            rc = rank_corr(M0[k][i], M1all[k][i])
            ax.set_xlabel(T(f"与上排秩相关 {rc:+.2f}", f"rank corr. {rc:+.2f}"), fontsize=8.2,
                          color=KCOL[k], fontweight="bold" if k == "absgxi" else "normal")
        if k == "absgxi":
            for sp in ax.spines.values():
                sp.set_edgecolor(C["x"])
                sp.set_linewidth(2.0)
fig.text(0.62, 0.955, T("(b) 同一个样本：模型完好 / 打烂以后的四种图（红蓝 = 正负，深浅 = 大小；各图各自归一化）",
                        "(b) same sample, intact vs. wrecked (red/blue = sign, shade = size)"),
         ha="center", fontsize=10)
figure(fig, "fig31_7_1")
