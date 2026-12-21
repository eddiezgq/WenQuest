"""31.3 节的图：假防御与对抗训练（算例 31.2、31.3）。

图 31.4.1：（a）量化防御在“干净 / 白盒 / 黑盒迁移”三种口径下的成绩，旁边是没设防的原模型；
（b）训练预算 ε 扫描：干净精度与鲁棒精度（评测 ε = 0.20 的投影梯度法，较难那一档任务，噪声 0.60）。
"""
import numpy as np

from _ch31 import MLP, accuracy, make_images, pgd, quantize_defense
from bookout import COLORS, T, figure, style

plt = style()
C = COLORS

SEED, N, N_TR = 0, 6000, 4500
EPS_MAIN, Q = 0.20, 8

# ---------------- (a) 算例 31.2 的流程
im = make_images(SEED, n=N)
Xtr, ytr, Xte, yte = im["X"][:N_TR], im["y"][:N_TR], im["X"][N_TR:], im["y"][N_TR:]
model = MLP(seed=SEED)
model.fit(Xtr, ytr, epochs=25, seed=SEED)
qm = quantize_defense(model, Q)
sur = MLP(seed=SEED + 101)
sur.fit(Xtr, ytr, epochs=25, seed=SEED + 101)

Xw = pgd(model, Xte, yte, EPS_MAIN, seed=SEED)                 # 白盒打没设防的原模型
Xqw = pgd(qm, Xte, yte, EPS_MAIN, seed=SEED)                   # 白盒打量化模型（梯度为 0）
Xs = pgd(sur, Xte, yte, EPS_MAIN, seed=SEED + 7)               # 独立替身上算的扰动
acc = lambda m, X: float((m.predict(X) == yte).mean())
plain = [acc(model, Xte), acc(model, Xw), acc(model, Xs)]
quant = [acc(qm, Xte), acc(qm, Xqw), acc(qm, Xs)]
quant_same = acc(qm, Xw)                                        # 用原网络（不量化）算的扰动

# ---------------- (b) 算例 31.3 的流程（较难那一档）
NOISE, EPOCHS, STEPS = 0.60, 25, 7
EPS_TRAIN = (0.20, 0.35, 0.50, 0.70)
im2 = make_images(SEED, n=N, noise=NOISE)
X2tr, y2tr, X2te, y2te = im2["X"][:N_TR], im2["y"][:N_TR], im2["X"][N_TR:], im2["y"][N_TR:]


def rob(m):
    return float((m.predict(pgd(m, X2te, y2te, EPS_MAIN, seed=SEED)) == y2te).mean())


m0 = MLP(seed=SEED)
m0.fit(X2tr, y2tr, epochs=EPOCHS, seed=SEED)
clean_c, rob_c = [accuracy(m0, X2te, y2te)], [rob(m0)]
for et in EPS_TRAIN:
    m = MLP(seed=SEED)
    m.fit(X2tr, y2tr, epochs=EPOCHS, seed=SEED,
          attack=lambda mm, xb, yb, et=et: pgd(mm, xb, yb, et, steps=STEPS, seed=SEED))
    clean_c.append(accuracy(m, X2te, y2te))
    rob_c.append(rob(m))
ex = np.array((0.0,) + EPS_TRAIN)
clean_c, rob_c = np.array(clean_c), np.array(rob_c)

fig, (a, b) = plt.subplots(1, 2, figsize=(11.6, 4.4), gridspec_kw=dict(width_ratios=[1.1, 1.0], wspace=0.28))

# ---------------- (a) 分组柱
w = 0.36
xs = np.arange(3)
b1 = a.bar(xs - w / 2, plain, w, color=C["muted"], label=T("没设防的原模型", "undefended model"))
b2 = a.bar(xs + w / 2, quant, w, color=C["z"], label=T(f"量化成 {Q} 档的“防御”", f"“defense”: quantise to {Q} levels"))
for bars in (b1, b2):
    for r in bars:
        a.text(r.get_x() + r.get_width() / 2, r.get_height() + 0.012, f"{r.get_height():.3f}",
               ha="center", va="bottom", fontsize=8.6, color=C["ink"])
a.set_xticks(xs)
a.set_xticklabels([T("干净输入\n（没人攻击）", "clean inputs\n(no attack)"),
                   T(f"白盒攻击\n（知道参数，ε = {EPS_MAIN:.2f}）", f"white-box attack\n(knows weights,\nε = {EPS_MAIN:.2f})"),
                   T("黑盒迁移\n（独立替身上算扰动）", "black-box transfer\n(perturbation from\na surrogate)")],
                  fontsize=8.6)
a.set_ylim(0, 1.22)
a.set_ylabel(T("测试精度", "test accuracy"))
a.legend(fontsize=8.4, loc="upper right", framealpha=0.92, ncol=1)
a.grid(axis="y", alpha=0.25, lw=0.5)
a.set_axisbelow(True)
a.set_title(T("(a) 防御只报白盒成绩，会漏掉什么", "(a) what a white-box-only report hides"), fontsize=10)
gapw = quant[1] - quant[2]
a.text(2.0, 0.80, T(f"同一个“防御”：白盒 {quant[1]:.3f}，\n黑盒迁移 {quant[2]:.3f}，差 {gapw:.3f}",
                     f"same “defense”: white-box {quant[1]:.3f},\nblack-box transfer {quant[2]:.3f}, gap {gapw:.3f}"),
       ha="center", va="center", fontsize=8.8, color=C["x"],
       bbox=dict(fc="white", ec=C["x"], lw=0.8, pad=3))
a.plot([2 + w / 2], [quant_same], "D", color=C["accent"], ms=6, zorder=5)
a.annotate(T(f"◆ 扰动在原网络（不量化）\n上算：{quant_same:.3f}", f"◆ perturbation from the\nunquantised net: {quant_same:.3f}"),
           xy=(2 + w / 2, quant_same), xytext=(1.40, 0.46), fontsize=7.8, color=C["accent"], ha="left",
           arrowprops=dict(arrowstyle="-", color=C["accent"], lw=0.7))

# ---------------- (b) 训练预算扫描
b.plot(ex, clean_c, "-o", color=C["z"], lw=1.8, ms=4.5, label=T("干净精度", "clean accuracy"))
b.plot(ex, rob_c, "-s", color=C["x"], lw=1.8, ms=4.5,
       label=T(f"鲁棒精度（ε = {EPS_MAIN:.2f}，多步攻击）", f"robust accuracy (ε = {EPS_MAIN:.2f}, multi-step)"))
ib = int(np.argmax(rob_c))
b.axvspan(ex[ib], ex[-1] + 0.03, color=C["accent"], alpha=0.14, lw=0)
b.text((ex[ib] + ex[-1]) / 2 + 0.02, 0.04, T("两条线一起往下掉：\n两头都输", "both lines fall together:\nlosing on both counts"),
       ha="center", va="bottom", fontsize=8.6, color=C["accent"])
b.annotate(T(f"鲁棒精度最高：\n训练 ε = {ex[ib]:.2f}", f"best robust accuracy:\ntrain ε = {ex[ib]:.2f}"),
           xy=(ex[ib], rob_c[ib]), xytext=(0.0, 0.36), fontsize=8.4, color=C["x"],
           arrowprops=dict(arrowstyle="->", color=C["x"], lw=0.8))
b.set_xticks(ex)
b.set_xticklabels([T("0\n普通训练", "0\nordinary")] + [f"{e:.2f}" for e in EPS_TRAIN], fontsize=9)
b.set_xlabel(T("训练时给的预算 ε（0 表示普通训练）", "budget ε used during training (0 = ordinary training)"))
b.set_ylabel(T("测试精度", "test accuracy"))
b.set_xlim(-0.03, 0.73)
b.set_ylim(0, 1.05)
b.set_title(T(f"(b) 训练预算开过头：两头都输（噪声 {NOISE:.2f} 的较难任务）",
              f"(b) over-sized training budget loses on both counts (harder task, noise {NOISE:.2f})"), fontsize=10)
b.legend(fontsize=8.2, loc="center", bbox_to_anchor=(0.50, 0.60), framealpha=0.92)
b.grid(alpha=0.25, lw=0.5)

figure(fig, "fig31_4_1")
