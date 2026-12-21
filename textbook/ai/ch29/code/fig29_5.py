"""29.3 节的图：批改一致性——准确率是错的尺子，重评漂移要和人人之间的参照线一起看（算例 29.3.1）。

图 29.3.1：
(a) 准确率（横）对加权 κ（纵）。每个点是一台对 h1 评分的“机器”：圆点 = 噪声从小到大、宽严偏置不同的真机器，
    三角 = 错的全是差一档（构造），菱形 = 错的全是离谱的几档（构造）；
    竖带 = 算例里那三台准确率相同的机器所在的准确率；星 = 两位人类评委之间。
    **同一个准确率，加权 κ 可以从负数到 0.8 左右。**
(b) 同一份答卷评两次（重评漂移 drift 取 0 / 0.3 / 0.6）的“两次评分不一致比例”，深色部分是相差两档以上；
    横线 = 两位人类评委之间的不一致比例（参照线）。
(b) 的数取自算例 29.3.1（本文件把它整个跑一遍再取 v）；(a) 的散点用同一套 `make_essays` 与 `machine_rate`
在这里现算（3000 篇，与算例同数据）。
"""
import contextlib
import io
import runpy
from pathlib import Path

import numpy as np

import _ch29
import bookout
from _ch29 import machine_rate, make_essays
from bookout import COLORS, T, figure, style

plt = style()
C = COLORS

v = {}
_saved = bookout.out
bookout.out = lambda **kw: v.update(kw)
with contextlib.redirect_stdout(io.StringIO()):
    runpy.run_path(str(Path(__file__).with_name("ex29_5.py")))
bookout.out = _saved

N, K = v["n"], v["k"]
E = make_essays(seed=0, n=N, k=K)
h1, h2 = E["h1"], E["h2"]


def acc(a, b):
    return float((np.asarray(a) == np.asarray(b)).mean())


def qwk(a, b):
    return _ch29.quadratic_weighted_kappa(np.asarray(a) - 1, np.asarray(b) - 1, K)


# ---------------- (a) 散点
real = []
for sd in np.linspace(0.2, 1.4, 7):
    for bias in (-0.7, 0.0, 0.7):
        m = machine_rate(E, seed=3, sd=float(sd), bias=bias)
        real.append((acc(m, h1), qwk(m, h1)))
rng = np.random.default_rng(2951)


def constructed(target, far):
    wrong = rng.random(N) > target
    out_ = h1.astype(int).copy()
    for i in np.flatnonzero(wrong):
        if far:
            out_[i] = 1 if h1[i] >= 3 else K
        else:
            step = 1 if rng.random() < 0.5 else -1
            out_[i] = int(np.clip(h1[i] + step, 1, K))
            if out_[i] == h1[i]:
                out_[i] = h1[i] - step
    return out_


near = [(lambda m: (acc(m, h1), qwk(m, h1)))(constructed(t, False)) for t in (0.35, 0.45, 0.55, 0.65, 0.75, 0.85)]
far = [(lambda m: (acc(m, h1), qwk(m, h1)))(constructed(t, True)) for t in (0.35, 0.45, 0.55, 0.65, 0.75, 0.85)]

fig, (a, b) = plt.subplots(1, 2, figsize=(11.6, 4.6), gridspec_kw={"width_ratios": [1.15, 1]})
a.axvspan(v["ruler_near_acc"] * 100 - 1.2, v["ruler_near_acc"] * 100 + 1.2, color=C["accent"], alpha=0.18, lw=0)
a.axhline(0, color=C["ink"], lw=0.6)
r = np.array(real) * [100, 1]
n_ = np.array(near) * [100, 1]
f_ = np.array(far) * [100, 1]
a.plot(f_[:, 0], f_[:, 1], "D-", color=C["x"], ms=5, lw=0.8, alpha=0.9, label=T("错的全是离谱的几档（构造）", "all errors are far off (constructed)"))
a.plot(n_[:, 0], n_[:, 1], "^-", color=C["y"], ms=6, lw=0.8, alpha=0.9, label=T("错的全是差一档（构造）", "all errors are one level off (constructed)"))
a.plot(r[:, 0], r[:, 1], "o", color=C["z"], ms=5, alpha=0.75, label=T("真机器（噪声与宽严偏置各不同）", "simulated graders (varied noise and bias)"))
a.plot([v["hh_acc"] * 100], [v["hh_qwk"]], "*", color=C["ink"], ms=13, label=T("两位人类评委之间", "between the two human graders"))
lo, hi = v["ruler_far_qwk"], v["ruler_near_qwk"]
xa = v["ruler_near_acc"] * 100
a.annotate("", xy=(xa, hi), xytext=(xa, lo), arrowprops=dict(arrowstyle="<->", color=C["ink"], lw=1.1))
a.text(xa + 1.8, (lo + hi) / 2 - 0.12,
       T(f"准确率都在 {xa:.0f}% 上下，\n加权 κ 从 {lo:.2f} 到 {hi:.2f}", f"accuracy about {xa:.0f}% for all,\nweighted kappa from {lo:.2f} to {hi:.2f}"),
       fontsize=8.4, color=C["ink"], ha="left", va="center", bbox=dict(fc="white", ec=C["muted"], lw=0.5, alpha=0.93, pad=2.5))
a.set_xlabel(T("准确率（两个评分完全相同的比例，%）", "accuracy (share of identical scores, %)"))
a.set_ylabel(T("加权 κ（二次权重）", "quadratic weighted kappa"))
a.set_xlim(15, 95)
a.set_ylim(-0.3, 1.0)
a.set_title(T("(a) 同一个准确率，加权 κ 可以差一大截", "(a) one accuracy, a wide range of weighted kappa"), fontsize=9.8)
a.legend(loc="lower right", fontsize=7.6, framealpha=0.93)
a.grid(alpha=0.25, lw=0.5)

# ---------------- (b)
ds = (("d0", 0.0), ("d3", 0.3), ("d6", 0.6))
x = np.arange(3)
tot = np.array([v[f"{k}_disagree"] for k, _ in ds]) * 100
far2 = np.array([v[f"{k}_far"] for k, _ in ds]) * 100
b.bar(x, tot - far2, width=0.55, color=C["z"], label=T("两次相差一档", "two passes differ by one level"))
b.bar(x, far2, width=0.55, bottom=tot - far2, color=C["x"], label=T("两次相差两档以上", "two passes differ by two or more levels"))
for xi, t_, f_2 in zip(x, tot, far2):
    b.text(xi, t_ + 1.2, f"{t_:.1f}%", ha="center", fontsize=9, color=C["ink"])
    if f_2 >= 0.5:
        b.text(xi, t_ - f_2 / 2, f"{f_2:.1f}%", ha="center", va="center", fontsize=7.6, color="white")
ref = v["hh_disagree"] * 100
b.axhline(ref, color=C["ink"], lw=1.4, ls="--")
b.text(2.42, ref + 1.2, T(f"两位人类评委之间 {ref:.1f}%", f"between the two human graders {ref:.1f}%"), ha="right", fontsize=8.4, color=C["ink"])
b.axhline(v["hh_far"] * 100, color=C["ink"], lw=0.9, ls=":")
b.text(-0.42, v["hh_far"] * 100 + 1.0, T(f"人人之间相差两档以上 {v['hh_far'] * 100:.1f}%", f"humans differ by two or more levels {v['hh_far'] * 100:.1f}%"),
       ha="left", fontsize=7.6, color=C["ink"])
b.set_xticks(x)
b.set_xticklabels([T(f"漂移 {d}", f"drift {d}") for _, d in ds])
b.set_ylabel(T("同一份答卷评两次，分数不一致的比例（%）", "same paper graded twice: share with different scores (%)"))
b.set_ylim(0, 72)
b.set_xlim(-0.5, 2.5)
b.set_title(T("(b) 机器自己跟自己的不一致，漂移到 0.6 就接近人与人", "(b) the machine against itself approaches human-human at drift 0.6"), fontsize=9.8)
b.legend(loc="upper left", fontsize=7.8, framealpha=0.93)
b.grid(axis="y", alpha=0.25, lw=0.5)
b.set_axisbelow(True)
fig.text(0.5, -0.02, T(f"规模：{N} 篇合成作文，五档评分，两位评委 + 一台机器（噪声 {v['machine_sd']}）；(b) 是同一台机器重评、五个种子取平均；人人那条线含评委的宽严差。噪声与漂移都是设定的，不是量出来的。",
                       f"Scale: {N} synthetic essays, five levels, two human graders and one machine (noise {v['machine_sd']}); (b) is the same machine graded twice, five seeds averaged, and the human line includes the graders' leniency gap. Noise and drift are set, not measured."),
         ha="center", fontsize=7.6, color=C["muted"])
fig.tight_layout()
figure(fig, "fig29_5_1")
