"""31.4 节的图：隐私的两笔账（算例 31.4）。

图 31.5.1：（a）成员推断的曲线下面积对泛化差距（三种训练集大小）；
（b）差分隐私：噪声 σ 对测试精度，两种训练集大小，横轴对数刻度。
"""
import numpy as np

from _ch31 import (MLP, accuracy, dp_sgd_logistic, logistic_prob, make_images,
                   membership_inference, per_sample_loss)
from bookout import COLORS, T, figure, style

plt = style()
C = COLORS
SEED = 0

# ---------------- (a) 成员推断
pts = []
for n_tr, ep in ((300, 200), (800, 120), (3000, 40)):
    im = make_images(SEED, n=n_tr + 1500, noise=0.60)
    Xtr, ytr, Xte, yte = im["X"][:n_tr], im["y"][:n_tr], im["X"][n_tr:], im["y"][n_tr:]
    m = MLP(seed=SEED)
    m.fit(Xtr, ytr, epochs=ep, seed=SEED)
    gap = accuracy(m, Xtr, ytr) - accuracy(m, Xte, yte)
    auc = membership_inference(per_sample_loss(m, Xtr, ytr), per_sample_loss(m, Xte, yte))["auc"]
    pts.append((n_tr, ep, gap, auc))

# ---------------- (b) 差分隐私
im = make_images(SEED, n=6000, noise=0.45)
Xb, yb = im["X"], (im["y"] == 0).astype(float)
Xte, yte = Xb[4500:], yb[4500:]
SIGMAS, SIZES, BATCH = (0.0, 1.0, 4.0, 16.0, 64.0), (4500, 1000), {4500: 64, 1000: 32}
dp = {}
for n in SIZES:
    dp[n] = [float(((logistic_prob(Xte, dp_sgd_logistic(Xb[:n], yb[:n], sigma=s, clip=1.0, batch=BATCH[n],
                                                         seed=SEED)) >= 0.5) == (yte > 0.5)).mean())
             for s in SIGMAS]

fig, (a, b) = plt.subplots(1, 2, figsize=(11.6, 4.4), gridspec_kw=dict(wspace=0.26))

# ---------------- (a)
g = np.array([p[2] for p in pts])
u = np.array([p[3] for p in pts])
a.axhline(0.5, color=C["muted"], lw=0.9, ls=":")
a.text(g.max() + 0.005, 0.505, T("0.5 = 瞎猜", "0.5 = coin flip"), ha="right", va="bottom", fontsize=8.2, color=C["muted"])
a.plot(g, u, "-", color=C["x"], lw=1.4, alpha=0.7)
a.scatter(g, u, s=70, color=C["x"], zorder=5)
for (n_tr, ep, gp, au) in pts:
    a.annotate(T(f"训练集 {n_tr} 条\n（训练 {ep} 轮）", f"{n_tr} training samples\n({ep} epochs)"),
               xy=(gp, au), xytext=(10, -4), textcoords="offset points", fontsize=8.6, color=C["ink"],
               va="center" if n_tr != 3000 else "bottom", ha="left")
a.set_xlabel(T("泛化差距（训练精度 − 测试精度）", "generalisation gap (train acc. − test acc.)"))
a.set_ylabel(T("成员推断的曲线下面积（AUC）", "membership-inference AUC"))
a.set_xlim(-0.01, g.max() + 0.12)
a.set_ylim(0.47, u.max() + 0.06)
a.set_title(T("(a) 过拟合越重，越看得出谁在训练集里", "(a) the more it overfits, the easier to tell who was in training"), fontsize=10)
a.grid(alpha=0.25, lw=0.5)

# ---------------- (b)
x0 = 0.35                                                   # 轴断开：σ = 0 画在这里
xs = np.array([x0] + list(SIGMAS[1:]))
cols = {4500: C["z"], 1000: C["x"]}
labs = {4500: T("训练集 4500 条（批 64）", "4500 samples (batch 64)"),
        1000: T("训练集 1000 条（批 32）", "1000 samples (batch 32)")}
for n in SIZES:
    b.plot(xs, dp[n], "-o", color=cols[n], lw=1.8, ms=5, label=labs[n])
b.set_xscale("log")
b.set_xlim(0.22, 110)
b.set_xticks(xs)
b.set_xticklabels(["0"] + [f"{s:.0f}" for s in SIGMAS[1:]])
b.minorticks_off()
b.axvline(0.55, color=C["muted"], lw=0.8, ls="--")
b.text(0.60, 0.462, T("轴断开：\nσ = 0 不加噪", "axis break:\nσ = 0, no noise"), ha="left", va="bottom", fontsize=7.6, color=C["muted"])
s4 = SIGMAS.index(4.0)
d_big, d_small = dp[4500][0] - dp[4500][s4], dp[1000][0] - dp[1000][s4]
b.annotate("", xy=(4.6, dp[4500][s4]), xytext=(4.6, dp[1000][s4]),
           arrowprops=dict(arrowstyle="<->", color=C["ink"], lw=1.0))
b.text(0.95, 0.615, T(f"σ = 4 时：数据多的（4500 条）\n只掉 {d_big:.3f}，数据少的（1000 条）\n掉 {d_small:.3f}，掉得更早",
                      f"at σ = 4 the larger set (4500) loses\nonly {d_big:.3f}; the smaller set (1000)\nloses {d_small:.3f} and drops earlier"),
       ha="left", va="center", fontsize=8.4, color=C["ink"], linespacing=1.4)
b.text(4.95, (dp[4500][s4] + dp[1000][s4]) / 2, f"{d_small - d_big:.3f}", ha="left", va="center", fontsize=8, color=C["ink"])
b.set_xlabel(T("噪声倍数 σ（对数刻度；噪声标准差 = σ × 裁剪界）", "noise multiplier σ (log scale; noise std = σ × clip bound)"))
b.set_ylabel(T("测试精度", "test accuracy"))
b.set_ylim(0.45, 1.0)
b.legend(fontsize=8.4, loc="upper right", framealpha=0.92)
b.set_title(T("(b) 同样的噪声，数据少的那边先掉", "(b) same noise: the smaller data set drops first"), fontsize=10)
b.grid(alpha=0.25, lw=0.5)

figure(fig, "fig31_5_1")
