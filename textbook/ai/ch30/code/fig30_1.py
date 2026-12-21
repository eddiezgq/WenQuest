"""30.1 节的图：先打赢历史平均（算例 30.1.1）。

图 30.1.1：（a）三种历史平均与几档学习模型的 MAE，两个预测时域各一组；
纯学习模型（只看自己、看邻居，滞后 6/12/24）一组都没打赢“同星期几同时段”的历史平均；
（b）把历史平均当特征之后多赚多少：分“事故行”与“其余行”。
数全部取自 ex30_1 现算的结果（直接导入该算例，不另抄一份）。
"""
import contextlib
import io

import numpy as np

import bookout
from bookout import COLORS, T, figure, style

with contextlib.redirect_stdout(io.StringIO()):
    import ex30_1 as ex
v = ex.v
bookout._values.clear()

plt = style()
C = COLORS
HZ = (3, 12)
YMAX = 135.0

# 每组 11 根柱：三种历史平均、纯学习 6 根（自己/邻居 × 滞后 6/12/24）、学习+历史平均 2 根（滞后 12）
bars = [
    ("ha_wd", T("历史平均·同星期几同时段", "hist. avg, same weekday & slot"), C["ink"], None),
    ("ha_slot", T("历史平均·不分星期几", "hist. avg, any weekday"), "#8a949a", None),
    ("ha_all", T("历史平均·总平均", "overall mean"), "#c4cbcf", None),
    ("self_l6", T("纯学习·只看自己", "learned, own history"), C["x"], 6),
    ("self_l12", None, C["x"], 12),
    ("self_l24", None, C["x"], 24),
    ("nb_l6", T("纯学习·看上下游邻居", "learned, with neighbours"), "#e8873a", 6),
    ("nb_l12", None, "#e8873a", 12),
    ("nb_l24", None, "#e8873a", 24),
    ("self_ha", T("学习＋历史平均（只看自己）", "learned + hist. avg (own)"), C["z"], 12),
    ("nb_ha", T("学习＋历史平均（看邻居）", "learned + hist. avg (neighbours)"), "#5aa0d8", 12),
]
alphas = {6: 0.45, 12: 0.75, 24: 1.0}


def val(key, H):
    if key == "ha_wd":
        return v[f"ha_wd_h{H}"]
    if key == "ha_slot":
        return v[f"ha_slot_h{H}"]
    if key == "ha_all":
        return v[f"ha_all_h{H}"]
    m, L = key.split("_l") if "_l" in key else (key, "12")
    return v[f"mae_{m}_h{H}_l{L}"]


fig, (a, b) = plt.subplots(1, 2, figsize=(12.4, 4.9), gridspec_kw={"width_ratios": [1.65, 1]})

# ---------------- (a)
w = 0.072
xs0 = np.array([0.0, 1.35])
for gi, H in enumerate(HZ):
    for bi, (key, lab, col, L) in enumerate(bars):
        x = xs0[gi] + (bi - (len(bars) - 1) / 2) * w
        y = val(key, H)
        al = alphas.get(L, 1.0) if key.startswith(("self_l", "nb_l")) else 1.0
        a.bar(x, min(y, YMAX), w * 0.92, color=col, alpha=al, lw=0,
              label=lab if (gi == 0 and lab) else None)
        if y > YMAX:
            a.text(x, YMAX - 2, f"{y:.0f}", ha="center", va="top", fontsize=6.6, color="white",
                   rotation=90)
            a.text(x, YMAX + 1.5, "▲", ha="center", va="bottom", fontsize=6, color=col)
    ha = v[f"ha_wd_h{H}"]
    a.plot([xs0[gi] - 0.46, xs0[gi] + 0.46], [ha, ha], color=C["ink"], lw=1.0, ls="--", zorder=5)
    a.text(xs0[gi] + 0.47, ha, f"{ha:.0f}", fontsize=8, va="center", color=C["ink"])
    nbest = v[f"best_pure_h{H}"]
    rel = v[f"best_pure_vs_ha_h{H}_pct"]
    a.annotate(T(f"最好的纯学习组：{nbest:.0f}（比虚线差 {rel:.0f}%）",
                 f"best purely learned: {nbest:.0f} ({rel:.0f}% worse than dashed line)"),
               xy=(xs0[gi] + (min(range(3, 9), key=lambda i: val(bars[i][0], H)) - 5) * w, nbest), xytext=(xs0[gi] + 0.00, 0.60 * YMAX + 30 * gi),
               fontsize=7.6, color=C["x"], ha="left",
               bbox=dict(fc="white", ec="none", alpha=0.85, pad=1.2),
               arrowprops=dict(arrowstyle="-", color=C["x"], lw=0.7))
a.set_xticks(xs0)
a.set_xticklabels([T("预测 15 分钟之后", "forecast 15 min ahead"),
                   T("预测 60 分钟之后", "forecast 60 min ahead")], fontsize=9.5)
a.set_xlim(-0.55, 1.35 + 0.62)
a.set_ylim(0, YMAX + 8)
a.set_ylabel(T("MAE（辆/小时，越低越好）", "MAE (veh/h, lower is better)"))
a.set_title(T("(a) 纯学习模型 12 组，没有一组打得过虚线", "(a) none of the 12 purely learned models beats the dashed line"),
            fontsize=10)
a.grid(axis="y", alpha=0.25, lw=0.5)
a.text(0.99, 0.985, T("柱的深浅：滞后 6 / 12 / 24 个读数（由浅到深）\n▲ 超出坐标范围，数字标在柱内",
                      "bar shade: lags 6 / 12 / 24 readings (light to dark)\n▲ off the scale, value printed inside"),
       transform=a.transAxes, ha="right", va="top", fontsize=7.2, color=C["muted"])
a.legend(fontsize=7.6, loc="upper center", bbox_to_anchor=(0.5, -0.10), framealpha=0.92, ncol=3)

# ---------------- (b) 事故行 / 其余行
groups = [("inc", T(f"事故行\n（{v['grp_inc_n']} 行，占 {v['inc_share_pct']:.1f}%）",
                   f"incident rows\n({v['grp_inc_n']} rows, {v['inc_share_pct']:.1f}%)")),
          ("noinc", T(f"其余行\n（{v['grp_noinc_n']} 行）", f"all other rows\n({v['grp_noinc_n']} rows)"))]
bw = 0.34
for gi, (g, lab) in enumerate(groups):
    h0, h1 = v[f"grp_{g}_ha"], v[f"grp_{g}_nbha"]
    b.bar(gi - bw / 2, h0, bw, color=C["ink"], label=T("历史平均（同星期几）", "hist. avg (same weekday)") if gi == 0 else None)
    b.bar(gi + bw / 2, h1, bw, color="#5aa0d8", label=T("学习＋历史平均（看邻居）", "learned + hist. avg (neighbours)") if gi == 0 else None)
    b.text(gi - bw / 2, h0 + 1, f"{h0:.1f}", ha="center", fontsize=8)
    b.text(gi + bw / 2, h1 + 1, f"{h1:.1f}", ha="center", fontsize=8)
    gain = v[f"grp_{g}_gain"]
    b.text(gi, max(h0, h1) + 8, T(f"多赚 {gain:.1f}%", f"gain {gain:.1f}%"), ha="center", fontsize=9.5,
           color=C["z"], fontweight="bold")
b.set_xticks([0, 1])
b.set_xticklabels([g[1] for g in groups], fontsize=8.6)
b.set_ylim(0, 92)
b.set_ylabel(T("MAE（辆/小时），15 分钟时域", "MAE (veh/h), 15-min horizon"))
b.set_title(T("(b) 多赚的几个点，大半落在事故行", "(b) the extra gain sits mostly in incident rows"), fontsize=10)
b.legend(fontsize=7.6, loc="upper right", framealpha=0.92)
b.grid(axis="y", alpha=0.25, lw=0.5)
b.text(0.5, -0.20, T(f"整体只多赚 {v['gain_vs_ha_h3']:.1f}%（15 分钟）与 {v['gain_vs_ha_h12']:.1f}%（60 分钟）",
                     f"overall gain: only {v['gain_vs_ha_h3']:.1f}% (15 min) and {v['gain_vs_ha_h12']:.1f}% (60 min)"),
       transform=b.transAxes, ha="center", fontsize=8, color=C["muted"])

fig.tight_layout()
figure(fig, "fig30_1_1")
