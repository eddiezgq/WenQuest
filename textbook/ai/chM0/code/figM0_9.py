"""M0.9 节的示意图。

图 M0.9.1：把数轴不断放大，直到看见单精度浮点数之间的空隙。
数越大，相邻两个可表示的数之间隔得越远——精度不是固定的小数点位数。
"""
import numpy as np

from bookout import COLORS, T, figure, style

plt = style()
C = COLORS
f32 = np.float32
SPOTS = [(1.0, 1e-6), (1.0, 2.4e-7), (1000.0, 2.4e-4), (1e6, 0.25)]

fig, axes = plt.subplots(4, 1, figsize=(10.2, 4.6))
for k, (ax, (center, half)) in enumerate(zip(axes, SPOTS)):
    lo, hi = center - half, center + half
    x = f32(lo)
    pts = []
    while float(x) <= hi and len(pts) < 400:
        pts.append(float(x))
        x = np.nextafter(x, f32(np.inf))
    ax.hlines(0, lo, hi, color=C["muted"], lw=0.9)
    if len(pts) < 60:
        ax.plot(pts, np.zeros(len(pts)), "|", color=C["x"], ms=16, mew=1.5)
        note = T(f"看得见空隙了：相邻两个数相差 {pts[1] - pts[0]:.3g}",
                 f"gaps visible: {pts[1] - pts[0]:.3g} apart")
    else:
        ax.plot(pts, np.zeros(len(pts)), "|", color=C["z"], ms=9, mew=0.6)
        note = T("放大之前，看着像连续的", "before zooming in, it looks continuous")
    ax.set_xlim(lo, hi)
    ax.set_yticks([])
    ax.set_ylim(-1, 1)
    ax.tick_params(labelsize=6.5)
    for s in ("left", "right", "top"):
        ax.spines[s].set_visible(False)
    ax.spines["bottom"].set_visible(False)
    ax.set_title(T(f"{center:g} 附近，宽 {2 * half:.3g}　—　{note}",
                   f"around {center:g}, width {2 * half:.3g}  —  {note}"),
                 fontsize=8.2, color=C["ink"], loc="left", pad=2)
fig.tight_layout()
figure(fig, "figM0_9_1")
