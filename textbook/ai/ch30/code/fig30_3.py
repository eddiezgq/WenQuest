"""30.1 节的图：主路通了，支路堵了（算例 30.1.3）。

图 30.1.3：定时（韦伯斯特）、感应、自适应三种配时在各档饱和度下的延误，
主路与支路分两幅并排；虚线是各方案的“总平均延误”——第三条线。
看总平均那条虚线，会漏掉实线那一组正在吃的亏；过饱和那一档用灰带标出（数只比高低）。
数全部取自 ex30_3 现算的结果（直接导入该算例，不另抄一份）。
"""
import contextlib
import io

import numpy as np

import bookout
from bookout import COLORS, T, figure, style

with contextlib.redirect_stdout(io.StringIO()):
    import ex30_3 as ex
v, R, MAINS = ex.v, ex.R, ex.MAINS
bookout._values.clear()

plt = style()
C = COLORS
X = np.array(v["sat_x"])
POL = (("fixed_web", T("定时（韦伯斯特，按流量比分绿灯）", "fixed-time (Webster, split by flow ratio)"), C["x"], "s"),
       ("actuated", T("感应", "actuated"), C["accent"], "^"),
       ("adaptive", T("自适应（按排队）", "adaptive (by queue)"), C["z"], "o"))

fig, (a, b) = plt.subplots(1, 2, figsize=(12.0, 4.8), sharey=True)
for ax, grp, ttl in ((a, "main", T("(a) 主路", "(a) main road")), (b, "side", T("(b) 支路", "(b) side road"))):
    for key, lab, col, mk in POL:
        yg = np.array([R[(m, key)][grp] for m in MAINS])
        ya = np.array([R[(m, key)]["all"] for m in MAINS])
        ax.plot(X, yg, "-", marker=mk, ms=5, color=col, lw=1.8, label=lab if ax is a else None, zorder=4)
        ax.plot(X, ya, "--", color=col, lw=1.2, alpha=0.9, zorder=3,
                label=(T("同色虚线：该方案的总平均延误", "dashed, same colour: that scheme's overall mean delay")
                       if (key == "fixed_web" and ax is a) else None))
    ax.axvspan(1.0, X[-1] + 0.03, color="#e9ecee", alpha=0.8, zorder=0)
    ax.set_yscale("log")
    ax.set_xlim(X[0] - 0.03, X[-1] + 0.03)
    ax.set_xlabel(T("饱和度 x ＝（主路＋支路流量）／饱和流量", "degree of saturation x = (main + side flow) / saturation flow"))
    ax.set_title(ttl, fontsize=10)
    ax.grid(alpha=0.25, lw=0.5, which="both")
    ax.text((1.0 + X[-1] + 0.03) / 2, 0.93, T("过饱和\n只比高低", "oversaturated:\nrank only"), transform=ax.get_xaxis_transform(),
            ha="center", va="top", fontsize=7.6, color=C["muted"])
a.set_ylabel(T("平均每车延误（秒/辆，对数轴）", "mean delay per vehicle (s/veh, log axis)"))
a.set_ylim(1.2, 2500)

# 注：总平均藏住了谁——定时方案在支路的延误是总平均的几倍
m_ = MAINS[2]
i_ = 2
ra = R[(m_, "fixed_web")]
b.annotate(T(f"定时：支路 {ra['side']:.0f} 秒，总平均只有 {ra['all']:.0f} 秒\n（支路是总平均的 {v[f'hide_{m_}_fixed_web']:.1f} 倍）",
             f"fixed-time: side {ra['side']:.0f} s, overall mean only {ra['all']:.0f} s\n(side = {v[f'hide_{m_}_fixed_web']:.1f}x the overall mean)"),
           (X[i_], ra["side"]), xytext=(-8, 74), textcoords="offset points", fontsize=7.8, color=C["x"], ha="left",
           bbox=dict(fc="white", ec="none", alpha=0.85, pad=1.2),
           arrowprops=dict(arrowstyle="-", color=C["x"], lw=0.7))
ac = R[(m_, "actuated")]
a.annotate(T(f"感应：支路最好，主路被压到 {ac['main']:.0f} 秒\n总平均 {ac['all']:.0f} 秒看不出来",
             f"actuated: best for the side road, main road pushed to {ac['main']:.0f} s\nthe {ac['all']:.0f} s overall mean hides it"),
           (X[i_], ac["main"]), xytext=(-110, 58), textcoords="offset points", fontsize=7.8, color=C["accent"], ha="left",
           bbox=dict(fc="white", ec="none", alpha=0.85, pad=1.2),
           arrowprops=dict(arrowstyle="-", color=C["accent"], lw=0.7))
ad = R[(m_, "adaptive")]
b.text(X[0] + 0.01, 1.32, T(f"自适应在每一档上总平均最低，主路、支路两组也都不差：支路延误不超过总平均的 {v['hide_adapt_max']:.2f} 倍\n"
                            f"（主路 {m_} 一档：主路 {ad['main']:.1f}、支路 {ad['side']:.1f}、总平均 {ad['all']:.1f} 秒）；但仍要分开报——换一组参数结论会变",
                            f"adaptive has the lowest overall mean at every level and neither group is badly off: side delay at most {v['hide_adapt_max']:.2f}x the mean\n"
                            f"(main flow {m_}: main {ad['main']:.1f}, side {ad['side']:.1f}, overall {ad['all']:.1f} s); still report groups separately"),
       fontsize=7.0, color=C["z"], va="bottom")
a.legend(fontsize=7.6, loc="lower right", framealpha=0.92)

fig.tight_layout()
figure(fig, "fig30_3_1")
