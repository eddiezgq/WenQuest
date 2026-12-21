"""30.1 节的图：预测准不等于控制好（算例 30.1.2）。

图 30.1.2：（a）预测 MAE 与平均每车延误：各预测器接到同一个路口上，
A 类（按预测的流量比分配绿灯、不看排队）与 B 类（当前排队＋预测到达）各一组点；
标出两个参照——“完美预测”（MAE = 0）与“只看当前排队”（不预测，横线）。
（b）给完美预测加噪声，MAE 从 0 一路加大，延误几乎不动的那条平线。
数全部取自 ex30_2 现算的结果（直接导入该算例，不另抄一份）。
"""
import contextlib
import io

import numpy as np

import bookout
from bookout import COLORS, T, figure, style

with contextlib.redirect_stdout(io.StringIO()):
    import ex30_2 as ex
v = ex.v
bookout._values.clear()

plt = style()
C = COLORS

NAMES = {"ha_slot": T("历史平均\n(不分星期几)", "hist. avg\n(any weekday)"),
         "ha": T("历史平均\n(同星期几)", "hist. avg\n(same weekday)"),
         "nb": T("学习模型", "learned"),
         "nbha": T("学习＋\n历史平均", "learned +\nhist. avg"),
         "perfect": T("完美预测", "perfect\nforecast")}

fig, (a, b) = plt.subplots(1, 2, figsize=(12.0, 4.8), gridspec_kw={"width_ratios": [1.25, 1]})

# ---------------- (a)
for cls, col, mk, lab in (("A", C["x"], "s", T("A 类：按预测的流量比分配绿灯，不看排队", "A: split green by forecast flow ratio, ignore the queue")),
                          ("B", C["z"], "o", T("B 类：当前排队＋预测的到达数", "B: current queue + forecast arrivals"))):
    xs = [v[f"mae_{k}"] for k in NAMES]
    ys = [v[f"delay_{cls}_{k}"] for k in NAMES]
    a.scatter(xs, ys, s=46, color=col, marker=mk, zorder=4, label=lab)
# 每点标预测器名
off = {"A": {"ha_slot": (0, 9), "ha": (-4, 9), "nb": (4, -22), "nbha": (-8, -24), "perfect": (10, 8)},
       "B": {"ha_slot": (0, 9), "ha": (0, 9), "nb": (0, 9), "nbha": (0, 9), "perfect": (10, 9)}}
for k in ("ha_slot",):
    for cls in ("A", "B"):
        x, y = v[f"mae_{k}"], v[f"delay_{cls}_{k}"]
        a.annotate(NAMES[k], (x, y), xytext=(8, 7 if cls == "B" else -22), textcoords="offset points",
                   fontsize=7.4, color=C["ink"], ha="left")
a.annotate(T("历史平均、学习模型、学习＋历史平均\n三点挤在一起（MAE 33—36）", "hist. avg, learned, learned + hist. avg:\nthree points on top of each other (MAE 33-36)"),
           (v["mae_ha"], v["delay_A_ha"]), xytext=(60, 17.6), textcoords="data", fontsize=7.4,
           color=C["ink"], arrowprops=dict(arrowstyle="-", color=C["muted"], lw=0.7))
a.annotate(T("同样三点（B 类）", "same three (B)"), (v["mae_ha"], v["delay_B_ha"]),
           xytext=(60, 10.5), textcoords="data", fontsize=7.4, color=C["ink"],
           arrowprops=dict(arrowstyle="-", color=C["muted"], lw=0.7))
# 参照
a.axhline(v["delay_queue"], color=C["y"], lw=1.3, ls="--", zorder=2)
a.text(a.get_xlim()[1] if False else 205, v["delay_queue"] + 0.55,
       T(f"参照：不预测、只看当前排队  {v['delay_queue']:.2f} 秒/辆", f"reference: no forecast, current queue only  {v['delay_queue']:.2f} s/veh"),
       fontsize=8, color=C["y"], ha="right", va="bottom")
a.axhline(v["delay_fixed65"], color=C["muted"], lw=1.0, ls=":", zorder=2)
a.text(205, v["delay_fixed65"] + 0.5, T(f"参照：定时（绿信比 0.65）  {v['delay_fixed65']:.1f}", f"reference: fixed-time, split 0.65  {v['delay_fixed65']:.1f}"),
       fontsize=7.6, color=C["muted"], ha="right", va="bottom")
a.axvline(0, color=C["accent"], lw=1.0, ls=":", zorder=1)
a.text(3, 13.0, T("完美预测\n（MAE = 0）", "perfect forecast\n(MAE = 0)"), fontsize=7.6, color=C["accent"], va="center")
# B 类无信息常数预测
a.scatter([v["mae_B_const"]], [v["delay_B_const"]], s=52, facecolor="white", edgecolor=C["z"], lw=1.4,
          marker="o", zorder=5)
a.annotate(T(f"无信息的常数预测（B 类）\n延误 {v['delay_B_const']:.2f}，与完美预测只差 {v['const_vs_perfect_gap_pct']:+.1f}%",
             f"uninformative constant forecast (B)\ndelay {v['delay_B_const']:.2f}, only {v['const_vs_perfect_gap_pct']:+.1f}% vs perfect"),
           (v["mae_B_const"], v["delay_B_const"]), xytext=(-8, 40), textcoords="offset points",
           fontsize=7.4, color=C["z"], ha="right", arrowprops=dict(arrowstyle="-", color=C["z"], lw=0.7))
a.set_xlim(-12, 225)
a.set_ylim(4, 27)
a.set_xlabel(T("预测的 MAE（辆/小时，路口量纲，越靠左越准）", "forecast MAE (veh/h at the junction; further left is more accurate)"))
a.set_ylabel(T("平均每车延误（秒/辆，越低越好）", "mean delay per vehicle (s/veh, lower is better)"))
a.set_title(T("(a) 预测准不准（横轴）几乎不影响延误；大差距来自“看不看排队”",
              "(a) forecast accuracy (x) hardly moves delay; the big gap is looking at the queue or not"), fontsize=9.2)
a.legend(fontsize=7.6, loc="center right", bbox_to_anchor=(1.0, 0.55), framealpha=0.92)
a.grid(alpha=0.25, lw=0.5)

# ---------------- (b)
sm, sd = np.array(v["sweep_mae"]), np.array(v["sweep_delay"])
b.plot(sm, sd, "-o", color=C["z"], lw=1.8, ms=5, zorder=4, label=T("B 类，完美预测上加噪声", "B, noise added to the perfect forecast"))
b.axhline(v["delay_queue"], color=C["y"], lw=1.3, ls="--", label=T("不预测，只看当前排队", "no forecast, current queue only"))
b.axvline(v["mae_ha"], color=C["muted"], lw=1.0, ls=":")
b.text(v["mae_ha"] + 6, 0.55, T(f"历史平均的 MAE\n（{v['mae_ha']:.0f}）", f"MAE of hist. avg\n({v['mae_ha']:.0f})"),
       fontsize=7.6, color=C["muted"], va="bottom")
b.annotate(T(f"MAE 从 0 加到 {v['curve_worst_mae']:.0f}\n延误只多 {v['curve_worst_vs_perfect_pct']:.1f}%",
             f"MAE from 0 to {v['curve_worst_mae']:.0f}:\ndelay only {v['curve_worst_vs_perfect_pct']:.1f}% higher"),
           (sm[-1], sd[-1]), xytext=(-12, -62), textcoords="offset points", fontsize=8.4, color=C["z"],
           ha="right", arrowprops=dict(arrowstyle="-", color=C["z"], lw=0.7))
b.text(8, 2.35, T(f"MAE 再降一成，延误变化 {v['curve_drop_pct_for_10pct_mae']:.2f}%\n（落在历史平均的 MAE 附近）",
                  f"another 10% off MAE: delay changes {v['curve_drop_pct_for_10pct_mae']:.2f}%\n(around the MAE of hist. avg)"),
       fontsize=7.8, color=C["ink"], va="center")
b.set_ylim(0, 9.2)
b.set_xlim(-12, 500)
b.set_xlabel(T("预测的 MAE（辆/小时）", "forecast MAE (veh/h)"))
b.set_ylabel(T("平均每车延误（秒/辆）", "mean delay per vehicle (s/veh)"))
b.set_title(T("(b) 把预测故意做坏，延误几乎不动", "(b) making the forecast deliberately worse barely moves the delay"), fontsize=9.6)
b.legend(fontsize=7.8, loc="upper left", framealpha=0.92)
b.grid(alpha=0.25, lw=0.5)

fig.tight_layout()
figure(fig, "fig30_2_1")
