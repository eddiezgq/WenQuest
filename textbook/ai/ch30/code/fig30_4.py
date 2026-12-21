"""30.1 节的图：修路治得了堵吗（算例 30.1.4）。

图 30.1.4：（a）容量从 1600 加到 3200（辆/小时）后，行程时间怎么变；
（b）同一个容量变化下，全体车辆的总行程时间（车·分钟）怎么变。四档弹性（0、−0.3、−0.6、−0.9）各一条线，
起点对齐到同一个“今天”。要害在 (b)：弹性一大，行程时间降了，可车多了，总行程时间几乎不降。
数全部取自 ex30_4 现算的结果（直接导入该算例，不另抄一份）。
"""
import contextlib
import io

import numpy as np

import bookout
from bookout import COLORS, T, figure, style

with contextlib.redirect_stdout(io.StringIO()):
    import ex30_4 as ex
v, R, CAPS, ELAST = ex.v, ex.R, ex.CAPS, ex.ELAST
bookout._values.clear()

plt = style()
C = COLORS
caps = np.array(CAPS)
cols = {0.0: C["y"], -0.3: C["accent"], -0.6: "#e8873a", -0.9: C["x"]}
fig, (a, b) = plt.subplots(1, 2, figsize=(11.6, 4.6))

tot0 = ex.V_OBS * ex.t_obs
for e in ELAST:
    lab = T("弹性 0（没有诱导）", "elasticity 0 (no induced demand)") if e == 0 else T(f"弹性 {e:+.1f}".replace("+", ""), f"elasticity {e:.1f}")
    tt = [R[(e, c)]["time"] for c in CAPS]
    tot = [R[(e, c)]["volume"] * R[(e, c)]["time"] / tot0 * 100 for c in CAPS]
    a.plot(caps, tt, "-o", ms=3.8, lw=1.8, color=cols[e], label=lab)
    b.plot(caps, tot, "-o", ms=3.8, lw=1.8, color=cols[e], label=lab)
    b.text(caps[-1] + 25, tot[-1], f"{tot[-1] - 100:+.1f}%", fontsize=8.2, color=cols[e], va="center")
    a.text(caps[-1] + 25, tt[-1] + {0.0: -0.07, -0.3: -0.01, -0.6: 0.07, -0.9: 0.12}[e], f"{tt[-1]:.1f}", fontsize=8.2, color=cols[e], va="center")

a.axhline(ex.T0, color=C["muted"], lw=0.9, ls=":")
a.text(CAPS[0] + 20, ex.T0 + 0.18, T("自由流 10 分钟", "free-flow 10 min"), fontsize=7.8, color=C["muted"])
a.set_ylabel(T("行程时间（分钟）", "travel time (min)"))
a.set_title(T("(a) 每个人的行程时间：弹性大，降得少一点，但仍在降", "(a) travel time per trip: higher elasticity, smaller drop, still a drop"), fontsize=9.6)
b.axhline(100, color=C["muted"], lw=0.9, ls=":")
b.set_ylabel(T("全体车辆总行程时间（今天 ＝ 100）", "total vehicle travel time (today = 100)"))
b.set_title(T("(b) 全体的总行程时间：弹性 −0.9 时几乎没降", "(b) total travel time: barely falls at elasticity -0.9"), fontsize=9.6)
e9, e0 = -0.9, 0.0
c2 = int(CAPS[-1])
b.text(1700, 62.5, T(f"容量翻倍（1600 → {c2}）：\n弹性 0 总行程时间降 {-v[f'dtotal_e0_c{c2}']:.0f}%，弹性 −0.9 只降 {-v[f'dtotal_e9_c{c2}']:.1f}%\n（弹性 −0.9 时路上的车多了 {v[f'dv_e9_c{c2}']:.0f}%，省下的时间被新增的车吃掉）",
              f"capacity doubled (1600 to {c2}):\nelasticity 0 cuts total travel time by {-v[f'dtotal_e0_c{c2}']:.0f}%, elasticity -0.9 only {-v[f'dtotal_e9_c{c2}']:.1f}%\n(at -0.9 traffic is up {v[f'dv_e9_c{c2}']:.0f}%: the saved time is eaten by the new vehicles)"),
       fontsize=8.2, color=C["x"], va="bottom", bbox=dict(fc="white", ec="none", alpha=0.88, pad=1.5))
for ax in (a, b):
    ax.set_xlabel(T("通行能力（辆/小时，今天 1600）", "capacity (veh/h, today 1600)"))
    ax.set_xlim(CAPS[0] - 40, CAPS[-1] + 260)
    ax.grid(alpha=0.25, lw=0.5)
a.legend(fontsize=7.8, loc="upper right", framealpha=0.92)
a.set_ylim(top=a.get_ylim()[1] + 0.3)
b.set_ylim(60, 106)

fig.tight_layout()
figure(fig, "fig30_4_1")
