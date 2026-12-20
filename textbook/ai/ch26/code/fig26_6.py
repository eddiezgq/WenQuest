"""26.6 节的图：特异度与每天的假警报。

图 26.6.1：（a）特异度从 0.95 推到 0.9999，每天的假警报怎么掉——个位数所需的那个
特异度标在上面；（b）模拟的一天：24 小时里真警报与假警报各在什么时候响。
"""
import numpy as np

from _ch26 import (MINUTES_PER_DAY, false_alarms_per_day, monitor_day, spec_for_budget)
from bookout import COLORS, T, figure, style

plt = style()
C = COLORS
SENS, SPEC = 0.95, 0.99
N_EVENTS, EVENT_MIN = 3, 5
EVENT_MINUTES = N_EVENTS * EVENT_MIN
BUDGET = 9
BEDS = 20

fig, (a, b) = plt.subplots(1, 2, figsize=(11.4, 4.4))

# ---------------- (a) 特异度 → 每天假警报
fpr = np.logspace(-1.3, -4.3, 400)              # 假阳性率从 5% 到 0.005%
spec = 1 - fpr
fa = np.array([false_alarms_per_day(float(s), EVENT_MINUTES) for s in spec])
a.loglog(fpr, fa, color=C["x"], lw=2.4, label=T("一床", "one bed"))
a.loglog(fpr, fa * BEDS, color=C["z"], lw=2.0, ls="--",
         label=T(f"{BEDS} 床的病区", f"a {BEDS}-bed ward"))
a.axhline(BUDGET, color=C["accent"], lw=1.6, ls=":")
a.annotate(T(f"个位数的界：每天 {BUDGET} 次", f"single digits: {BUDGET} a day"),
           xy=(fpr.min() * 1.2, BUDGET * 1.15), ha="left", va="bottom", fontsize=8.5,
           color=C["accent"])

s_need = spec_for_budget(BUDGET, EVENT_MINUTES)
s_need_ward = spec_for_budget(BUDGET / BEDS, EVENT_MINUTES)
fa_99 = false_alarms_per_day(SPEC, EVENT_MINUTES)
a.plot(1 - SPEC, fa_99, "o", color=C["x"], ms=10, mec="white", mew=1.2, zorder=6)
a.annotate(T(f"特异度 {SPEC:.2f}（听起来很高）\n一天 {fa_99:.1f} 次假警报",
             f"specificity {SPEC:.2f} sounds high;\n{fa_99:.1f} false alarms a day"),
           xy=(1 - SPEC, fa_99), xytext=(34, -58), textcoords="offset points",
           ha="left", va="top", fontsize=8.5, color=C["x"],
           arrowprops=dict(arrowstyle="->", color=C["x"], lw=1.2))
for s, col, name in ((s_need, C["accent"], T("一床要到", "one bed needs")),
                     (s_need_ward, C["z"], T(f"{BEDS} 床病区要到", f"the ward needs"))):
    a.axvline(1 - s, color=col, lw=1.4, ls=":")
    a.annotate(f"{name}\n{s:.5f}", xy=(1 - s, fa.max() * 0.55), xytext=(-7, 0),
               textcoords="offset points", ha="right", va="center", fontsize=8.5,
               color=col, rotation=90)
a.set_xlabel(T("假阳性率 1 − 特异度（对数）", "false-positive rate 1 − specificity (log)"))
a.set_ylabel(T("每天假警报次数（对数）", "false alarms per day (log)"))
a.set_title(T("(a) 每分钟判一次，一天 1 440 次机会",
              "(a) one decision a minute: 1 440 chances a day"), fontsize=10)
a.legend(fontsize=8.5, loc="lower right", framealpha=0.92)
a.grid(alpha=0.22, lw=0.5, which="both")
a.invert_xaxis()

# ---------------- (b) 模拟的一天
r = monitor_day(SENS, SPEC, N_EVENTS, EVENT_MIN, seed=104)
mins = np.arange(MINUTES_PER_DAY) / 60.0
false_t = mins[(r["alarm"] == 1) & (r["y"] == 0)]
true_t = mins[(r["alarm"] == 1) & (r["y"] == 1)]
b.vlines(false_t, 0, 1, color=C["x"], lw=1.6, alpha=0.85,
         label=T(f"假警报（{len(false_t)} 次）", f"false alarms ({len(false_t)})"))
b.vlines(true_t, 1.25, 2.25, color=C["y"], lw=2.4,
         label=T(f"真警报（{len(true_t)} 个报警分钟）",
                 f"true alarms ({len(true_t)} alarming minutes)"))
for s in r["starts"]:
    b.axvspan(s / 60.0, (s + EVENT_MIN) / 60.0, color=C["y"], alpha=0.22)
b.set_xlim(0, 24)
b.set_ylim(-0.25, 3.1)
b.set_yticks([0.5, 1.75])
b.set_yticklabels([T("假警报", "false"), T("真警报", "true")], fontsize=9)
b.set_xticks(np.arange(0, 25, 3))
b.set_xlabel(T("一天 24 小时", "hour of day"))
b.set_title(T("(b) 模拟的一天：看警报的人收到的就是这些",
              "(b) one simulated day, as the person on duty sees it"), fontsize=10)
b.legend(fontsize=8.5, loc="lower left", framealpha=0.92)
b.grid(alpha=0.22, lw=0.5, axis="x")
b.annotate(T(f"{N_EVENTS} 次真事件（浅绿带），{len(false_t)} 次假警报——"
             f"每次真事件周围陪着 {len(false_t) / N_EVENTS:.1f} 次假的",
             f"{N_EVENTS} true events (green bands) against {len(false_t)} "
             f"false alarms:\n{len(false_t) / N_EVENTS:.1f} false ones per true event"),
           xy=(0.5, 0.985), xycoords="axes fraction", ha="center", va="top",
           fontsize=8.5, color=C["accent"])

fig.tight_layout()
figure(fig, "fig26_6_1")
