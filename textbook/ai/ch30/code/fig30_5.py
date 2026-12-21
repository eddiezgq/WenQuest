"""30.2 节的图：几个点就能认出一个人吗（算例 30.2.1）。

图 30.2.1：（a）已知几个（时刻，地点）点之后，被唯一锁定的人占多少；几档分辨率各一条线，
空间分辨率＝几个格子并成一个（原 400 格），时间分辨率＝每几小时只留一个点（原每小时一个）。
（b）差分隐私：同一个 ε 之下，大格子（≥ 500 人）与小格子（1—10 人）的相对误差，对数轴。
城市、抽点方式、格子划分与加噪都与 ex30_5 相同（用的是同一套 _ch30 函数与同样的参数）。
"""
import numpy as np

from _ch30 import coarsen, dp_counts, make_mobility, uniqueness
from bookout import COLORS, T, figure, style

plt = style()
C = COLORS

mob = make_mobility()
N, TT, NC = mob["n_people"], mob["T"], mob["n_cells"]
TRIALS = 20
PTS = (1, 2, 3, 4, 5, 6, 8, 12, 16, 24, 32)
RES = ((1, 1, C["x"], "-"), (1, 6, C["accent"], "--"), (4, 1, "#e8873a", "-"), (8, 1, C["z"], "-"), (8, 6, "#10456f", "--"))

fig, (a, b) = plt.subplots(1, 2, figsize=(12.0, 4.8))

# ---------------- (a)
curves = {}
for sf, th, col, ls in RES:
    tr = coarsen(mob, sf, th)
    U = [uniqueness(tr, k, trials=TRIALS) for k in PTS]
    u = np.array([x["unique_frac"] for x in U]) * 100
    med = [x["median_group"] for x in U]
    curves[(sf, th)] = (u, med)
    lab = T(f"空间 ×{sf}（{NC} 格并成 {NC // sf} 格）、时间 ×{th}（每 {th} 小时留 1 点）",
            f"space x{sf} ({NC} cells merged to {NC // sf}), time x{th} (1 point per {th} h)")
    if (sf, th) == (1, 1):
        lab = T("原始分辨率：400 格、每小时一点", "native resolution: 400 cells, one point per hour")
    a.plot(PTS, u, ls, marker="o", ms=3.6, lw=1.8, color=col, label=lab)
a.set_xscale("log")
a.set_xticks(PTS)
a.set_xticklabels([str(k) for k in PTS], fontsize=8.5)
a.minorticks_off()
a.set_ylim(-2, 104)
a.set_xlabel(T("攻击者已知的（时刻，地点）点数（随机抽取）", "known (time, place) points (drawn at random)"))
a.set_ylabel(T("在全城里被唯一锁定的人占比（%）", "share of people uniquely identified (%)"))
p90 = next((k for k, x in zip(PTS, curves[(1, 1)][0]) if x >= 90), None)
a.set_title(T(f"(a) {N} 人、{NC} 个格子、{mob['days']} 天：4 个点锁不定三成，{p90} 个点才到九成",
              f"(a) {N} people, {NC} cells, {mob['days']} days: 4 points identify under a third, {p90} reach 90%"), fontsize=9.4)
a.legend(fontsize=7.4, loc="upper left", framealpha=0.92)
a.grid(alpha=0.25, lw=0.5)
u11 = curves[(1, 1)][0]
a.annotate(T(f"4 个点：{u11[PTS.index(4)]:.0f}%", f"4 points: {u11[PTS.index(4)]:.0f}%"), (4, u11[PTS.index(4)]),
           xytext=(-6, 22), textcoords="offset points", fontsize=8, color=C["x"], ha="right",
           arrowprops=dict(arrowstyle="-", color=C["x"], lw=0.7))
a.annotate(T(f"12 个点：{u11[PTS.index(12)]:.0f}%（最粗分辨率仍有 {curves[(8, 6)][0][PTS.index(12)]:.0f}%）",
             f"12 points: {u11[PTS.index(12)]:.0f}% (still {curves[(8, 6)][0][PTS.index(12)]:.0f}% at the coarsest)"),
           (12, curves[(8, 6)][0][PTS.index(12)]), xytext=(8, -26), textcoords="offset points", fontsize=7.6,
           color="#10456f", ha="left", arrowprops=dict(arrowstyle="-", color="#10456f", lw=0.7))

a.text(5.2, 7, T("虚线（时间 ×6）几乎压在同色实线上：\n时间并格几乎不起作用，空间并格才起作用", "dashed (time x6) sits on its solid twin:\ntime merging barely helps, space merging does"),
       fontsize=7.6, color=C["ink"], va="center")

# ---------------- (b) 差分隐私
base = coarsen(mob, 1, 1)
cnt = np.zeros((NC, TT))
for t in range(TT):
    cnt[:, t] = np.bincount(base[:, t], minlength=NC)
big = cnt >= 500
small = (cnt >= 1) & (cnt <= 10)
EPS = np.array([0.05, 0.1, 0.2, 0.5, 1.0, 2.0, 5.0, 10.0, 20.0])


def rel_err(noisy, mask):
    return float(np.mean(np.abs(noisy - cnt)[mask] / cnt[mask]))


eb, es, ebT = [], [], []
for e in EPS:
    n1 = dp_counts(cnt, float(e), sensitivity=1.0, seed=1)
    eb.append(rel_err(n1, big))
    es.append(rel_err(n1, small))
    nT = dp_counts(cnt, float(e), sensitivity=float(TT), seed=1)
    ebT.append(rel_err(nT, big))
eb, es, ebT = np.array(eb), np.array(es), np.array(ebT)
b.plot(EPS, es, "-o", ms=4, lw=1.8, color=C["x"], label=T(f"小格子（1—10 人，共 {int(small.sum())} 个格子-小时）", f"small cells (1-10 people, {int(small.sum())} cell-hours)"))
b.plot(EPS, eb, "-o", ms=4, lw=1.8, color=C["z"], label=T(f"大格子（≥ 500 人，共 {int(big.sum())} 个格子-小时）", f"large cells (>= 500 people, {int(big.sum())} cell-hours)"))
b.plot(EPS, ebT, ":", marker="s", ms=3.6, lw=1.5, color=C["accent"],
       label=T(f"大格子，但保护“一个人的全部 {TT} 个点”（敏感度 {TT}）", f"large cells, protecting a person's whole track of {TT} points (sensitivity {TT})"))
b.axhline(0.10, color=C["muted"], lw=0.9, ls=":")
b.text(EPS[0] * 1.02, 0.115, T("相对误差 10%", "10% relative error"), fontsize=7.6, color=C["muted"])
b.set_xscale("log")
b.set_yscale("log")
i1 = int(np.argmin(np.abs(EPS - 1.0)))
ratio = es[i1] / eb[i1]
b.annotate("", xy=(1.0, eb[i1]), xytext=(1.0, es[i1]), arrowprops=dict(arrowstyle="<->", color=C["ink"], lw=1.0))
b.text(1.1, np.sqrt(eb[i1] * es[i1]), T(f"同一个 ε：差 {ratio:.0f} 倍\n（{np.log10(ratio):.1f} 个数量级）", f"same ε: {ratio:.0f}x apart\n({np.log10(ratio):.1f} orders of magnitude)"),
       fontsize=8.4, color=C["ink"], va="center")
b.set_xlabel(T("隐私预算 ε（越小保护越强，越往左）", "privacy budget ε (smaller = stronger protection, further left)"))
b.set_ylabel(T("相对误差（对数轴）", "relative error (log axis)"))
b.set_title(T("(b) 同样的噪声，大格子几乎无损，小格子全是噪声", "(b) same noise: large cells almost unharmed, small cells all noise"), fontsize=9.6)
b.legend(fontsize=7.2, loc="lower left", framealpha=0.92)
b.grid(alpha=0.25, lw=0.5, which="both")
b.set_ylim(3e-5, 60)

fig.tight_layout()
figure(fig, "fig30_5_1")
