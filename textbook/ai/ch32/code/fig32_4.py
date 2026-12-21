"""32.3 节的图：同一个能力剖面，六条判据各在哪里翻成“是”（算例 32.3.1）。

图 32.3.1：（a）沿能力轴往上扫，六条判据第一次判“是”的位置，浅色竖带是各判据意见不一的那一段；
（b）200 个随机合成剖面上翻转点跨度的分布。数据全部来自 ex32_5，不手打。
能力轴上的位置是合成的，没有时间含义。
"""
import contextlib
import importlib
import io

import numpy as np

import bookout
from bookout import COLORS, T, figure, style


def load_ex(name):
    """导入算例模块拿它算好的数；屏蔽它的打印，也不让它往构建输出里写。"""
    real = bookout.out
    bookout.out = lambda **k: None
    try:
        with contextlib.redirect_stdout(io.StringIO()):
            return importlib.import_module(name)
    finally:
        bookout.out = real


m = load_ex("ex32_5")
plt = style()
C = COLORS

short = {"C1 Legg–Hutter 近似": T("C1 Legg–Hutter 近似", "C1 Legg–Hutter approx."),
         "C2 Chollet·新题": T("C2 Chollet·新题", "C2 Chollet, novel tasks"),
         "B1 覆盖(≥80%类持平)": T("B1 覆盖（≥80% 类持平）", "B1 coverage (≥80% of classes)"),
         "B2 经济权重(≥50%)": T("B2 经济权重（≥50%）", "B2 economic weight (≥50%)"),
         "B3 自主(≥8小时)": T("B3 自主（≥8 小时）", "B3 autonomy (≥8 h)"),
         "B4 无短板(最差10%≥0.5)": T("B4 无短板（最差 10% ≥0.5）", "B4 no weak spot (worst 10% ≥0.5)")}
fl = {k: x for k, x in m.fl.items() if x is not None}
order = sorted(fl, key=lambda k: fl[k], reverse=True)          # 最晚的在最下，最早的在最上（下面反转 y 轴）
order = order[::-1]
lo_a, hi_a = min(fl.values()), max(fl.values())
dis = [s["a"] for s in m.sw if not s["agree"]]

fig = plt.figure(figsize=(12.0, 4.6))
gs = fig.add_gridspec(1, 2, width_ratios=[1.25, 1.0], wspace=0.62)
a, b = fig.add_subplot(gs[0]), fig.add_subplot(gs[1])

# ---------------- (a) 六条判据的翻转点
step = m.AXIS[1] - m.AXIS[0]
a.axvspan(min(dis) - step / 2, max(dis) + step / 2, color=C["accent"], alpha=0.16, lw=0,
          label=T(f"各判据意见不一\n（a = {min(dis):+.2f} 到 {max(dis):+.2f}）",
                  f"criteria disagree\n(a = {min(dis):+.2f} to {max(dis):+.2f})"))
for i, k in enumerate(order):
    col = C["y"] if k == order[0] else C["x"] if k == order[-1] else (C["z"] if k.startswith("C") else C["muted"])
    a.plot([lo_a - 0.35, fl[k]], [i, i], color=col, lw=0.9, ls=":")
    a.plot([fl[k]], [i], "o", color=col, ms=8, zorder=4)
    a.text(fl[k] + 0.12, i - 0.02, f"{fl[k]:+.2f}", va="center", fontsize=8.4, color=col)
a.set_yticks(range(len(order)))
a.set_yticklabels([short[k] for k in order], fontsize=8.6)
a.invert_yaxis()
a.set_ylim(len(order) - 0.45, -1.35)
a.annotate("", xy=(hi_a, -0.65), xytext=(lo_a, -0.65), arrowprops=dict(arrowstyle="<->", color=C["ink"], lw=1.1))
a.text((lo_a + hi_a) / 2, -0.78, T(f"最早到最晚相差 {m.v['flip_span']:.2f} 个单位（水平差约 {m.v['flip_span_factor']:.1f} 倍）",
                                   f"earliest to latest: {m.v['flip_span']:.2f} units (≈{m.v['flip_span_factor']:.1f}× in level)"),
       ha="center", va="bottom", fontsize=8.4, color=C["ink"])
a.set_xlim(lo_a - 0.35, hi_a + 1.2)
a.set_xlabel(T("能力轴 a（对数比值，每 +1 约 2.7 倍）——合成的，没有时间含义",
               "capability axis a (log ratio, +1 ≈ 2.7×), synthetic: no time meaning"), fontsize=9.2)
a.legend(fontsize=8.2, frameon=False, loc="upper right", bbox_to_anchor=(1.03, 0.86))

# ---------------- (b) 200 个随机剖面上的翻转点跨度
spans = np.asarray(m.spans, float)
p10, p50, p90 = (float(np.percentile(spans, q)) for q in (10, 50, 90))
b.hist(spans, bins=16, color=C["z"], alpha=0.35, edgecolor=C["z"], lw=0.8)
ytop = b.get_ylim()[1]
b.set_ylim(0, ytop * 1.28)
for x, lab, col, ls, ha in ((p10, T("10% 分位", "10th pct"), C["muted"], "--", "center"),
                            (p50, T("中位", "median"), C["x"], "-", "left"),
                            (p90, T("90% 分位", "90th pct"), C["muted"], "--", "center")):
    b.plot([x, x], [0, ytop * 1.08], color=col, lw=1.5, ls=ls)
    b.text(x + (0.04 if ha == "left" else -0.04 if ha == "right" else 0), ytop * 1.10,
           f"{lab}\n{x:.2f}", ha=ha, va="bottom", fontsize=8.4, color=col)
b.set_xlabel(T("六条判据翻转点的跨度（单位同 a）", "span of the six flip points (same unit as a)"))
b.set_ylabel(T("合成剖面的个数（共 200 个）", f"synthetic profiles (of {spans.size})"))

for ax in (a, b):
    ax.tick_params(labelsize=8.6)

fig.subplots_adjust(left=0.19, right=0.985, top=0.86, bottom=0.15)
for ax, t in ((a, T("(a) 六条判据，各在哪里第一次判“是”", "(a) where each of the six criteria first says “yes”")),
              (b, T("(b) 换 200 个剖面，翻转点还是不重合", "(b) 200 random profiles: the flip points still do not coincide"))):
    p = ax.get_position()
    fig.text((p.x0 + p.x1) / 2, 0.935, t, ha="center", fontsize=10)

figure(fig, "fig32_3_1")
