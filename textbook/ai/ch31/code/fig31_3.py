"""31.3 节的图：扰动预算（算例 31.2）。

图 31.3.1：（a）ε—精度曲线，一步法与多步法，标出精度掉到一半的 ε；
（b）一张被攻击成功的图：原图、扰动（放大显示）、对抗图，各标模型给的类别与置信度。
"""
import numpy as np

from _ch31 import MLP, accuracy, fgsm, make_images, pgd
from bookout import COLORS, T, figure, style

plt = style()
C = COLORS

SEED, N, N_TR = 0, 6000, 4500
EPS_LIST = (0.02, 0.05, 0.08, 0.10, 0.15, 0.20, 0.30)
EPS_MAIN = 0.20
NAMES = [T("横条", "bar-H"), T("竖条", "bar-V"), T("十字", "cross"), T("方框", "frame")]

im = make_images(SEED, n=N)
Xtr, ytr, Xte, yte = im["X"][:N_TR], im["y"][:N_TR], im["X"][N_TR:], im["y"][N_TR:]
model = MLP(seed=SEED)
model.fit(Xtr, ytr, epochs=25, seed=SEED)
clean = accuracy(model, Xte, yte)

a1 = np.array([accuracy(model, fgsm(model, Xte, yte, e), yte) for e in EPS_LIST])
a2 = np.array([accuracy(model, pgd(model, Xte, yte, e, seed=SEED), yte) for e in EPS_LIST])
eps = np.array(EPS_LIST)
eps_half = float(np.interp(0.5, a2[::-1], eps[::-1]))

fig = plt.figure(figsize=(11.6, 4.2))
gs = fig.add_gridspec(2, 4, width_ratios=[1.8, 1, 1, 1], wspace=0.10, hspace=0.05)
a = fig.add_subplot(gs[:, 0])

ex = np.concatenate([[0.0], eps])
a.plot(ex, np.concatenate([[clean], a1]), "-o", color=C["z"], lw=1.8, ms=4,
       label=T("一步法（梯度符号法）", "one step (FGSM)"))
a.plot(ex, np.concatenate([[clean], a2]), "-s", color=C["x"], lw=1.8, ms=4,
       label=T("多步法（投影梯度法）", "multi-step (PGD)"))
a.axhline(0.5, color=C["muted"], lw=0.8, ls=":")
a.plot([eps_half, eps_half], [0, 0.5], color=C["accent"], lw=1.4, ls="--")
a.plot([eps_half], [0.5], "o", color=C["accent"], ms=7, zorder=5)
a.annotate(T(f"精度掉到一半：\nε ≈ {eps_half:.3f}", f"accuracy halves at\nε ≈ {eps_half:.3f}"),
           xy=(eps_half, 0.5), xytext=(0.155, 0.62), fontsize=8.8, color=C["accent"],
           arrowprops=dict(arrowstyle="-", color=C["accent"], lw=0.8))
gap = float(a1[list(EPS_LIST).index(EPS_MAIN)] - a2[list(EPS_LIST).index(EPS_MAIN)])
a.text(0.30, 0.20, T(f"ε = {EPS_MAIN:.2f} 时，一步法\n比多步法高 {gap:.3f}", f"at ε = {EPS_MAIN:.2f} one step\nreads {gap:.3f} higher"),
       ha="right", va="center", fontsize=8.2, color=C["z"])
a.set_xlabel(T("扰动预算 ε（每个像素最多改多少，像素值 0—1）", "perturbation budget ε (max change per pixel, pixels in 0–1)"))
a.set_ylabel(T("测试精度", "test accuracy"))
a.set_xlim(-0.01, 0.31)
a.set_ylim(-0.02, 1.04)
a.legend(fontsize=8.4, loc="upper right", framealpha=0.92)
a.grid(alpha=0.25, lw=0.5)
a.set_title(T("(a) 预算越大精度越低；一步法报高了", "(a) larger budget, lower accuracy; one step flatters"), fontsize=10)

# ---------------- (b) 挑一张攻击成功的图
Xa = pgd(model, Xte, yte, EPS_MAIN, seed=SEED)
P0, _ = model.forward(Xte)
P1, _ = model.forward(Xa)
ok0 = P0.argmax(1) == yte
bad1 = P1.argmax(1) != yte
cand = np.flatnonzero(ok0 & bad1 & (P0.max(1) > 0.95) & (P1.max(1) > 0.8))
i = int(cand[0])
x0, x1 = Xte[i].reshape(8, 8), Xa[i].reshape(8, 8)
dl = (Xa[i] - Xte[i]).reshape(8, 8)
k = 0.5 / float(np.abs(dl).max())
shown = [(x0, T("原图", "original"), 0.0, 1.0, int(P0[i].argmax()), float(P0[i].max())),
         (0.5 + k * dl, T(f"扰动（放大 {k:.1f} 倍）", f"perturbation (×{k:.1f})"), 0.0, 1.0, None, None),
         (x1, T("对抗图", "adversarial"), 0.0, 1.0, int(P1[i].argmax()), float(P1[i].max()))]
for j, (img, ttl, lo, hi, cls, cf) in enumerate(shown):
    ax = fig.add_subplot(gs[0:2, j + 1])
    ax.imshow(img, cmap="gray", vmin=lo, vmax=hi, interpolation="nearest")
    ax.set_xticks([])
    ax.set_yticks([])
    ax.set_title(ttl, fontsize=9, color=C["ink"])
    if cls is None:
        ax.set_xlabel(T("灰色 = 没改", "grey = unchanged"), fontsize=8, color=C["muted"])
    else:
        col = C["y"] if cls == int(yte[i]) else C["x"]
        ax.set_xlabel(T(f"模型说：{NAMES[cls]}\n置信度 {cf:.2f}", f"model: {NAMES[cls]}\nconfidence {cf:.2f}"),
                      fontsize=8.6, color=col)
fig.text(0.72, 0.95, T(f"(b) 一张被攻击成功的图（真实类别：{NAMES[int(yte[i])]}，ε = {EPS_MAIN:.2f}）",
                       f"(b) one successful attack (true class: {NAMES[int(yte[i])]}, ε = {EPS_MAIN:.2f})"),
         ha="center", fontsize=10)
fig.subplots_adjust(left=0.065, right=0.99, top=0.88, bottom=0.17)
figure(fig, "fig31_3_1")
