"""28.2 节的图：点击率与学完率的背离。

图 28.2.1：（a）三种排序目标的点击率、学完率与“点进去之后学完的比例”三组柱；
（b）每门课的标题吸引力对真实质量的散点——两种排序各自圈走的是哪一批课。
"""
import numpy as np

from _ch28 import expose, make_platform, topk
from bookout import COLORS, T, figure, style

plt = style()
C = COLORS

K, SEEDS = 10, (0, 1, 2, 3)
TAGS = ("click", "done", "mix")
LABEL = {"click": T("按点击概率排", "rank by p(click)"),
         "done": T("按学完概率排", "rank by p(complete)"),
         "mix": T("按点击×学完排", "rank by p(click)$\\times$p(complete)")}

acc = {t: [] for t in TAGS}
for sd in SEEDS:
    P = make_platform(sd)
    S = {"click": P["p_click"], "done": P["p_done"], "mix": P["p_click"] * P["p_done"]}
    for t in TAGS:
        r = expose(P, topk(S[t], K), np.random.default_rng(sd + 2802))
        acc[t].append((r["ctr"], r["done_rate"], r["done_per_click"], r["n_dones"]))
m = {t: np.mean(np.array(acc[t]), axis=0) for t in TAGS}

fig, (a, b) = plt.subplots(1, 2, figsize=(11.4, 4.3))

# ---------------- (a) 三组柱
xs = np.arange(3)
cols = {"click": C["x"], "done": C["y"], "mix": C["z"]}
for j, t in enumerate(TAGS):
    vals = [m[t][0], m[t][1], m[t][2]]
    a.bar(xs + (j - 1) * 0.27, vals, 0.25, color=cols[t], label=LABEL[t])
    for i, y in enumerate(vals):
        a.annotate(f"{y:.3f}", xy=(i + (j - 1) * 0.27, y), xytext=(0, 3),
                   textcoords="offset points", ha="center", fontsize=8, color=cols[t])
a.set_xticks(xs)
a.set_xticklabels([T("点击率", "click rate"), T("学完率\n（每个推荐位）", "completion\nper slot"),
                   T("点进去之后\n学完的比例", "completion\nper click")], fontsize=9)
a.set_ylim(0, 1.02)
a.set_ylabel(T("比例", "rate"))
a.set_title(T("(a) 换一把尺子，差距差 3 倍", "(a) swap the yardstick, the gap changes 3$\\times$"),
            fontsize=10)
a.legend(fontsize=8.5, loc="upper left", framealpha=0.92)
a.grid(alpha=0.25, lw=0.5, axis="y")
gap_click = (1 - m["click"][2] / m["done"][2]) * 100
gap_slot = (1 - m["click"][1] / m["done"][1]) * 100
a.annotate(T(f"差 {gap_slot:.0f}%", f"{gap_slot:.0f}% gap"), xy=(1, m["done"][1]),
           xytext=(0, 26), textcoords="offset points", ha="center", fontsize=8.5,
           color=C["accent"])
a.annotate(T(f"差 {gap_click:.0f}%", f"{gap_click:.0f}% gap"), xy=(2, m["done"][2]),
           xytext=(0, 26), textcoords="offset points", ha="center", fontsize=8.5,
           color=C["accent"])

# ---------------- (b) 两张榜单各自圈走了哪一批课
P = make_platform(SEEDS[0])
L_click = topk(P["p_click"], K)
L_done = topk(P["p_done"], K)
pick_c, cnt_c = np.unique(L_click, return_counts=True)
pick_d, cnt_d = np.unique(L_done, return_counts=True)
b.scatter(P["appeal"], P["quality"], s=9, color=C["muted"], alpha=0.45,
          label=T("全部课程", "all courses"))
b.scatter(P["appeal"][pick_c], P["quality"][pick_c], s=10 + 55 * cnt_c / cnt_c.max(),
          facecolors="none", edgecolors=C["x"], lw=1.1,
          label=T("按点击排，榜上的课", "on the p(click) list"))
b.scatter(P["appeal"][pick_d], P["quality"][pick_d], s=10 + 55 * cnt_d / cnt_d.max(),
          facecolors="none", edgecolors=C["y"], lw=1.1,
          label=T("按学完排，榜上的课", "on the p(complete) list"))
b.axhline(0.5, color=C["ink"], lw=0.6, ls=":", alpha=0.6)
b.axvline(0.5, color=C["ink"], lw=0.6, ls=":", alpha=0.6)
b.set_xlabel(T("标题吸引力（只影响点击）", "title appeal (drives clicks only)"))
b.set_ylabel(T("真实质量（只影响学完）", "true quality (drives completion only)"))
b.set_xlim(-0.03, 1.03)
b.set_ylim(-0.03, 1.03)
b.set_title(T("(b) 两张榜单几乎不重合", "(b) the two lists barely overlap"), fontsize=10)
b.legend(fontsize=8, loc="lower left", framealpha=0.92)
b.grid(alpha=0.25, lw=0.5)
overlap = float(np.mean([len(set(x) & set(y)) for x, y in zip(L_click, L_done)]))
b.annotate(T(f"平均只有 {overlap:.1f} / {K} 条重合\n吸引力与质量的相关系数 "
             f"{np.corrcoef(P['appeal'], P['quality'])[0, 1]:+.2f}",
             f"{overlap:.1f} / {K} items in common\ncorr(appeal, quality) = "
             f"{np.corrcoef(P['appeal'], P['quality'])[0, 1]:+.2f}"),
           xy=(0.97, 0.03), xycoords="axes fraction", ha="right", va="bottom",
           fontsize=8.5, color=C["accent"],
           bbox=dict(fc="white", ec="none", alpha=0.82, pad=1.5))

fig.tight_layout()
figure(fig, "fig28_2_1")
