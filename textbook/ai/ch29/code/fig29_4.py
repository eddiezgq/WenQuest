"""29.4 节的图：挂科预警的运营预算与分组误扰率（算例 29.4.1）。

图 29.4.1：
(a) 固定辅导预算下的查全率曲线（横轴 = 预算占全届人数的比例）：第 4 周、第 8 周的模型、按真实挂科概率排的天花板，
    以及灰色的“预算天花板”（预算 ÷ 挂科总人数，再封顶 100%）。曲线与预算天花板之间的浅蓝 = 模型不准造成的漏，
    预算天花板与 100% 之间的浅红 = 预算不够造成的漏；10% 预算处标出这两块各有多大。
(b) 两组学生（真实挂科率没有差别，只有乙组的观测噪声大一倍）在早预警（第 2 周）与晚预警（第 8 周）时的误扰率，
    带 Wilson 区间（五届合并）。
数全部由算例 29.4.1 现算（本文件把它整个跑一遍，再取它的测试五届与模型）：每届 3000 人，训练 1 届、测试 5 届。
"""
import contextlib
import io
import runpy
from pathlib import Path

import numpy as np

import bookout
from _ch29 import group_rates, wilson
from bookout import COLORS, T, figure, style

plt = style()
C = COLORS

v = {}
_saved = bookout.out
bookout.out = lambda **kw: v.update(kw)
with contextlib.redirect_stdout(io.StringIO()):
    G = runpy.run_path(str(Path(__file__).with_name("ex29_4.py")))
bookout.out = _saved
tests, score, N, GF = G["tests"], G["score"], G["N"], G["GF"]
n_fail = v["n_fail"]

KMAX = int(0.40 * N)
frac = np.arange(0, KMAX + 1) / N


def curve(scorer):
    cs = []
    for t in tests:
        order = np.argsort(-scorer(t))
        cs.append(np.concatenate([[0], np.cumsum(t["fail"][order][:KMAX])]) / t["fail"].sum())
    return np.mean(cs, axis=0)


cur = {"w4": curve(lambda t: score(t, 4)), "w8": curve(lambda t: score(t, 8)),
       "or": curve(lambda t: t["p_fail"])}
ceil = np.minimum(1.0, frac * N / n_fail)

fig, (a, b) = plt.subplots(1, 2, figsize=(11.8, 4.6), gridspec_kw={"width_ratios": [1.25, 1]})

# ---------------- (a)
a.fill_between(frac * 100, cur["w8"] * 100, ceil * 100, color=C["z"], alpha=0.22, lw=0,
               label=T("模型不准造成的漏", "missed because the model is imperfect"))
a.fill_between(frac * 100, ceil * 100, 100, color=C["x"], alpha=0.13, lw=0,
               label=T("预算不够造成的漏", "missed because the budget is too small"))
a.plot(frac * 100, ceil * 100, "--", color=C["ink"], lw=1.4, label=T("预算天花板（预算 ÷ 挂科总人数）", "budget ceiling (budget / number who fail)"))
a.plot(frac * 100, cur["or"] * 100, "-", color=C["muted"], lw=1.2, label=T("按真实挂科概率排（模型天花板）", "ranked by the true failure probability"))
a.plot(frac * 100, cur["w4"] * 100, "-", color=C["accent"], lw=1.6, label=T("第 4 周的模型", "week-4 model"))
a.plot(frac * 100, cur["w8"] * 100, "-", color=C["z"], lw=1.9, label=T("第 8 周的模型", "week-8 model"))
bud_miss = 1.0 - ceil
mod_miss = ceil - cur["w8"]
xo = float(frac[int(np.argmax(bud_miss < mod_miss))] * 100)     # 预算不够造成的漏降到比模型不准造成的漏还小的预算比例
k10 = int(round(0.10 * N))
r10, c10 = cur["w8"][k10] * 100, ceil[k10] * 100
a.plot([10, 10], [r10, 100], color=C["ink"], lw=0.7)
a.plot([10], [r10], "o", color=C["z"], ms=5)
a.plot([10], [c10], "o", color=C["ink"], ms=4)
a.annotate(T(f"预算 10%：查全 {r10:.0f}%，漏 {100 - r10:.0f}%\n其中预算不够 {100 - c10:.0f} 个点，模型不准 {c10 - r10:.0f} 个点\n预算低于约 {xo:.0f}% 时，漏的大头是预算",
             f"budget 10%: recall {r10:.0f}%, missed {100 - r10:.0f}%\n{100 - c10:.0f} points from the budget, {c10 - r10:.0f} from the model\nbelow a budget of about {xo:.0f}% the budget is the bigger loss"),
           (10, (r10 + 100) / 2 + 12), xytext=(12.5, 56), textcoords="data", fontsize=8.2, color=C["ink"],
           arrowprops=dict(arrowstyle="-", color=C["ink"], lw=0.7),
           bbox=dict(fc="white", ec=C["muted"], lw=0.5, alpha=0.93, pad=2.5))
a.axvline(n_fail / N * 100, color=C["muted"], lw=0.8, ls=":")
a.text(n_fail / N * 100 + 0.6, 82, T(f"预算 = 挂科人数（{n_fail / N:.0%}）", f"budget = number who fail ({n_fail / N:.0%})"),
       fontsize=7.6, color=C["ink"], ha="left", va="center", bbox=dict(fc="white", ec="none", alpha=0.8, pad=1))
a.plot([xo], [0], marker="^", color=C["ink"], ms=7, clip_on=False, zorder=5)
a.text(xo - 1.0, 3, T(f"两种漏相等 ≈{xo:.0f}%", f"equal losses at ≈{xo:.0f}%"), fontsize=7.4, ha="right", va="bottom", color=C["ink"],
       bbox=dict(fc="white", ec="none", alpha=0.8, pad=1))
a.set_xlabel(T("辅导预算（占全届人数的比例，%）", "tutoring budget (share of the cohort, %)"))
a.set_ylabel(T("查全率（真挂科的人里被联系到的，%）", "recall (share of those who fail who are contacted, %)"))
a.set_xlim(0, 40)
a.set_ylim(0, 100)
a.set_title(T("(a) 预算小的时候，漏掉的大头是预算不够，不是模型不准", "(a) with a small budget, most of what is missed is the budget, not the model"), fontsize=9.8)
a.legend(loc="lower right", fontsize=7.4, framealpha=0.93)
a.grid(alpha=0.25, lw=0.5)

# ---------------- (b)
WK = (2, 8)
res = {}
for w in WK:
    Y, Gp, P = [], [], []
    for t in tests:
        s = score(t, w)
        pr = np.zeros(N, int)
        pr[np.argsort(-s)[:int(round(GF * N))]] = 1
        Y.append(t["fail"]); Gp.append(t["group"]); P.append(pr)
    res[w] = group_rates(np.concatenate(Y), np.concatenate(P), np.concatenate(Gp))
cols = {0: C["z"], 1: C["accent"]}
labs = {0: T("甲组（噪声小）", "group A (low noise)"), 1: T("乙组（观测噪声大一倍）", "group B (twice the observation noise)")}
bw = 0.34
for gi in (0, 1):
    for xi, w in enumerate(WK):
        r = res[w][gi]
        lo, hi = wilson(r["fpr"], r["fp"] + r["tn"])
        x = xi + (gi - 0.5) * bw * 1.05
        b.bar(x, r["fpr"] * 100, width=bw, color=cols[gi], label=labs[gi] if xi == 0 else None)
        b.errorbar(x, r["fpr"] * 100, yerr=[[(r["fpr"] - lo) * 100], [(hi - r["fpr"]) * 100]], color=C["ink"], lw=1.1, capsize=3)
        b.text(x, hi * 100 + 0.25, f"{r['fpr']:.1%}", ha="center", fontsize=8.2, color=C["ink"])
for xi, w in enumerate(WK):
    ra, rb = res[w][0]["fpr"], res[w][1]["fpr"]
    b.text(xi, 9.6, T(f"乙 ÷ 甲 = {rb / ra:.2f}", f"B / A = {rb / ra:.2f}"), ha="center", va="center", fontsize=9, color=C["ink"], fontweight="bold",
           bbox=dict(fc="white", ec=C["muted"], lw=0.5, pad=2))
b.set_xticks(range(len(WK)))
b.set_xticklabels([T(f"第 {w} 周预警（{'早' if w < 4 else '晚'}）", f"warning at week {w} ({'early' if w < 4 else 'late'})") for w in WK])
b.set_ylabel(T("误扰率（没挂科却被联系的，%）", "false-alarm rate (contacted but would not fail, %)"))
b.set_ylim(0, 13.2)
b.set_title(T("(b) 真实挂科率一样，越早预警乙组被白打扰越多", "(b) same true failure rate; the earlier the warning, the more group B is bothered"), fontsize=9.8)
b.text(0.985, 0.97,
       T(f"真实挂科率：甲 {v['base_rate_a']:.1%}，乙 {v['base_rate_b']:.1%}\n第 1 周时比值达 {v['gw1_fpr_ratio']:.2f}\n竖线 = 95% Wilson 区间",
         f"true failure rate: A {v['base_rate_a']:.1%}, B {v['base_rate_b']:.1%}\nratio reaches {v['gw1_fpr_ratio']:.2f} at week 1\nbars = 95% Wilson interval"),
       transform=b.transAxes, ha="right", va="top", fontsize=8, color=C["ink"], multialignment="left",
       bbox=dict(fc="white", ec=C["muted"], lw=0.5, alpha=0.93, pad=2.5))
b.legend(loc="upper left", fontsize=8, framealpha=0.93)
b.grid(axis="y", alpha=0.25, lw=0.5)
b.set_axisbelow(True)
fig.text(0.5, -0.02, T(f"规模：每届 {v['n']} 人，训练 1 届、测试 {v['n_test_cohorts']} 届取平均；(b) 每届预算 {GF:.0%}，五届合并。合成数据，没有干预，只说明找到了谁。",
                       f"Scale: {v['n']} students per cohort, 1 training cohort and {v['n_test_cohorts']} test cohorts averaged; (b) budget {GF:.0%} per cohort, pooled. Synthetic, no intervention modelled."),
         ha="center", fontsize=7.6, color=C["muted"])
fig.tight_layout()
figure(fig, "fig29_4_1")
