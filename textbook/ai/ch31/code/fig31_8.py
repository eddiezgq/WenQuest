"""31.7 节的图，也是全书最后一张图：让系统知道自己什么时候不知道（算例 31.7）。

图 31.8.1：（a）覆盖率—精度曲线，同时画“被放弃的里面本来能答对”的那一部分；
（b）被弃掉的交给人工复核（人工正确率 0.92 是假设），整条流水线的总精度随覆盖率变化。
"""
import numpy as np

from _ch31 import MLP, abstain_curve, make_images, temperature_scale
from bookout import COLORS, T, figure, style

plt = style()
C = COLORS

SEED, N, N_TR, N_VA, NOISE, HUMAN = 0, 9000, 5000, 1500, 0.62, 0.92
im = make_images(SEED, n=N, noise=NOISE)
Xtr, ytr = im["X"][:N_TR], im["y"][:N_TR]
Xte, yte = im["X"][N_TR + N_VA:], im["y"][N_TR + N_VA:]
model = MLP(seed=SEED)
model.fit(Xtr, ytr, epochs=30, seed=SEED)
P = temperature_scale(model.logits(Xte), 1.0)
pred, conf = P.argmax(axis=1), P.max(axis=1)
cv = abstain_curve(conf, yte, pred)                       # 21 个点，与算例 31.7 同一条
cov, acc, lost, full = cv["coverage"][::-1], cv["accuracy"][::-1], cv["lost_correct_frac"][::-1], cv["full_accuracy"]
total = cov * acc + (1 - cov) * HUMAN
ib = int(np.argmax(total))
i50 = int(np.argmin(np.abs(cov - 0.5)))

fig, (a, b) = plt.subplots(1, 2, figsize=(12.0, 4.9), gridspec_kw=dict(wspace=0.40))
fig.subplots_adjust(left=0.065, right=0.935, top=0.78, bottom=0.17)

# ---------------- (a)
a2 = a.twinx()
l1, = a.plot(cov, acc, "-o", color=C["z"], lw=2.0, ms=4.2, zorder=4,
             label=T("只回答这部分，精度（左轴）", "accuracy on the answered part (left)"))
l2, = a2.plot(cov, lost, "-s", color=C["x"], lw=1.8, ms=3.6, zorder=3,
              label=T("被弃掉的里面本来答得对的，占全体（右轴）", "correct answers thrown away, share of all (right)"))
a.axhline(full, color=C["muted"], lw=0.9, ls=":")
a.text(0.73, full + 0.003, T(f"全答的精度 {full:.3f}", f"answer everything: {full:.3f}"), fontsize=8.2, color=C["muted"], va="bottom")
a.set_xlim(0, 1.02)
a.set_ylim(0.86, 1.012)
a2.set_ylim(-0.05, 0.9 * (1.012 - 0.86) / (1.012 - 0.86) + 0.0)
a2.set_ylim(0, 0.95)
a.set_xlabel(T("覆盖率（按置信度从高到低，只回答前这么多）", "coverage (answer only the most confident fraction)"))
a.set_ylabel(T("被回答的那部分的精度", "accuracy of the answered part"), color=C["z"])
a2.set_ylabel(T("被弃掉的里面本来答得对的，占全体", "correct answers discarded, share of all"), color=C["x"])
a.tick_params(axis="y", colors=C["z"])
a2.tick_params(axis="y", colors=C["x"])
a.grid(alpha=0.25, lw=0.5)
a.annotate(T(f"覆盖 {cov[i50]:.0%}：精度 {acc[i50]:.3f}，\n但被弃掉的那部分里本来答得对的\n有 {lost[i50]:.1%}（占全体）一起丢了",
             f"coverage {cov[i50]:.0%}: accuracy {acc[i50]:.3f}, but\ncorrect answers worth {lost[i50]:.1%} of all\nsamples are thrown away too"),
           xy=(cov[i50], acc[i50]), xytext=(0.03, 0.905), va="bottom", fontsize=8.6, color=C["ink"],
           bbox=dict(fc="white", ec=C["muted"], lw=0.7, pad=3),
           arrowprops=dict(arrowstyle="->", color=C["ink"], lw=0.8))
a.plot([cov[i50]], [acc[i50]], "o", ms=9, mfc="none", mec=C["ink"], mew=1.4, zorder=6)
a.legend(handles=[l1, l2], fontsize=8.2, loc="upper center", bbox_to_anchor=(0.5, 1.285), frameon=False, ncol=1)

# ---------------- (b)
b.axhline(HUMAN, color=C["y"], lw=1.6, ls="--")
b.text(0.02, HUMAN - 0.0015, T(f"全部交人工：{HUMAN:.2f}（假设的人工正确率）", f"everything to people: {HUMAN:.2f} (assumed accuracy)"),
       fontsize=8.4, color=C["y"], va="top")
b.plot(cov, total, "-o", color=C["accent"], lw=2.2, ms=4.2, zorder=4,
       label=T("整条流水线的总精度", "whole-pipeline accuracy"))
b.plot([cov[-1]], [total[-1]], "o", color=C["muted"], ms=7, zorder=5)
b.annotate(T(f"全部机器答：{total[-1]:.3f}", f"machine answers everything: {total[-1]:.3f}"),
           xy=(cov[-1], total[-1]), xytext=(-12, 2), textcoords="offset points", ha="right", va="center",
           fontsize=8.4, color=C["muted"])
b.plot([cov[ib]], [total[ib]], "*", color=C["x"], ms=17, zorder=6, mec="white", mew=0.8)
b.annotate(T(f"最高点：机器答 {cov[ib]:.0%}、人工接手 {1 - cov[ib]:.0%}\n总精度 {total[ib]:.3f}",
             f"peak: machine {cov[ib]:.0%}, people {1 - cov[ib]:.0%}\ntotal accuracy {total[ib]:.3f}"),
           xy=(cov[ib], total[ib]), xytext=(cov[ib] - 0.60, total[ib] + 0.016), fontsize=8.8, color=C["x"],
           bbox=dict(fc="white", ec=C["x"], lw=0.8, pad=3),
           arrowprops=dict(arrowstyle="->", color=C["x"], lw=0.9))
beat = total > HUMAN
if beat.any():
    b.fill_between(cov, HUMAN, total, where=beat, color=C["accent"], alpha=0.16, lw=0)
b.set_xlim(0, 1.02)
lo, hi = min(total.min(), HUMAN) - 0.004, total.max() + 0.03
b.set_ylim(lo, hi)
b.set_xlabel(T("覆盖率（机器回答的比例）", "coverage (fraction answered by the machine)"))
b.set_ylabel(T("整条流水线的总精度", "whole-pipeline accuracy"))
b.grid(alpha=0.25, lw=0.5)
top = b.secondary_xaxis("top", functions=(lambda x: 1 - x, lambda x: 1 - x))
top.set_xlabel(T("人工要看的比例", "fraction handed to people"), fontsize=9, color=C["muted"])
top.tick_params(colors=C["muted"])
b.legend(fontsize=8.4, loc="lower left", framealpha=0.92)

fig.text(0.26, 0.955, T("(a) 只答有把握的：精度升，代价是把对的也丢了", "(a) answer only when confident: accuracy rises, correct answers are lost too"),
         ha="center", fontsize=10.5)
fig.text(0.74, 0.955, T("(b) 弃掉的交给人：最好的一档由人工的准确程度决定", "(b) hand the rest to people: the best split is set by how accurate they are"),
         ha="center", fontsize=10.5)
fig.text(0.5, 0.015, T("系统要知道自己什么时候不知道，并且有地方把它交出去。", "A system has to know when it does not know, and have somewhere to hand it over."),
         ha="center", fontsize=10, color=C["ink"], style="italic")
figure(fig, "fig31_8_1")
