"""32.2 节的图：同一次训练的用电，换假设能差多少（算例 32.2.1）。

图 32.2.1：（a）27 种假设组合下总用电的分布，并标出三个中档口径各落在哪里；
（b）四个假设各自只动一个时，最终数的高低范围（龙卷风图，按跨度排序）。
数据全部由 ex32_3 现算，不手打。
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


m = load_ex("ex32_3")
plt = style()
C = COLORS

TF = 312   # 与 ex32_3 同一口径（A100 BF16 稠密）
tdp = m.a100["tdp_w"]
vals = np.array(m.vals, float)                       # 27 个总用电（MWh）
mid = m.mid
r_mid = m.job_energy(tdp, TF, mid["util"], mid["pue"], mid["over"], m.MFU0)
chip, dc, tot = (r_mid[k] / 1e3 for k in ("chip_kwh", "dc_kwh", "total_kwh"))

# 灵敏度：其余取中档，只动一个
names = {"util": T("功耗利用率", "power utilisation"),
         "pue": T("数据中心能效比", "datacentre PUE"),
         "over": T("失败倍数", "failure multiplier")}
rows = []
for k, g in m.grids.items():
    lo = m.job_energy(tdp, TF, **{**mid, k: min(g)}, mfu=m.MFU0)["total_kwh"] / 1e3
    hi = m.job_energy(tdp, TF, **{**mid, k: max(g)}, mfu=m.MFU0)["total_kwh"] / 1e3
    rows.append((names[k], lo, hi))
lo = m.job_energy(tdp, TF, **mid, mfu=max(m.MFU_GRID))["total_kwh"] / 1e3
hi = m.job_energy(tdp, TF, **mid, mfu=min(m.MFU_GRID))["total_kwh"] / 1e3
rows.append((T("模型算力利用率 MFU", "model FLOPs utilisation (MFU)"), lo, hi))
rows.sort(key=lambda r: r[2] / r[1])                 # 跨度小的在下，大的在上

fig = plt.figure(figsize=(12.0, 4.6))
gs = fig.add_gridspec(1, 2, width_ratios=[1.15, 1.0], wspace=0.40)
a, b = fig.add_subplot(gs[0]), fig.add_subplot(gs[1])

# ---------------- (a) 27 种组合
a.set_xscale("log")
bins = np.exp(np.linspace(np.log(min(vals.min(), chip) * 0.9), np.log(vals.max() * 1.1), 15))
a.hist(vals, bins=bins, color=C["z"], alpha=0.35, edgecolor=C["z"], lw=0.8)
a.plot(vals, np.full(vals.size, -0.35), "|", color=C["z"], ms=9, mew=1.2, clip_on=False)
ymax = a.get_ylim()[1]
a.set_ylim(-0.7, ymax * 1.75)
a.set_yticks(range(0, int(ymax) + 1, 2))

vmed = float(np.median(vals))
a.set_ylim(-0.7, ymax * 2.9)
H = ymax


def mark(x, h, txt, col, ha, lw, ls="-"):
    a.plot([x, x], [-0.1, H * h], color=col, lw=lw, ls=ls, zorder=3)
    a.text(x * (1.02 if ha == "left" else 0.98 if ha == "right" else 1.0), H * h, txt, ha=ha, va="bottom",
           fontsize=8.2, color=col, linespacing=1.15)


mark(float(vals.min()), 1.15, f"{T('最小', 'min')}\n{vals.min():,.0f}", C["ink"], "center", 1.1, ":")
mark(float(vals.max()), 1.15, f"{T('最大', 'max')}\n{vals.max():,.0f}", C["ink"], "center", 1.1, ":")
mark(chip, 1.75, f"{T('① 芯片本身', '① chip only')}\n{chip:,.0f}", C["accent"], "right", 1.8)
mark(dc, 2.30, f"{T('② 算上机房', '② + datacentre')}\n{dc:,.0f}", C["x"], "right", 1.8)
same = abs(vmed - tot) / tot < 1e-6      # 全取中档的那一格恰好就是 27 个数的中位
if not same:
    mark(vmed, 1.15, f"{T('中位', 'median')}\n{vmed:,.0f}", C["ink"], "center", 1.1, ":")
mark(tot, 1.75, f"{T('③ 再算失败', '③ + failed runs')}" + (T('（也是中位）', ' (= median)') if same else "") + f"\n{tot:,.0f}",
     C["y"], "left", 1.8)
a.set_xlabel(T("总用电 / 兆瓦时（对数）", "total electricity / MWh (log)"))
a.set_ylabel(T("假设组合的个数（共 27 种）", "number of assumption combinations (of 27)"))

# ---------------- (b) 龙卷风
b.set_xscale("log")
b.axvline(tot, color=C["ink"], lw=1.1)
for i, (nm, l, h) in enumerate(rows):
    b.barh(i, h - l, left=l, height=0.55, color=C["x"] if i == len(rows) - 1 else C["muted"], alpha=0.85)
    b.text(l * 0.97, i, f"{l:,.0f}", ha="right", va="center", fontsize=8.2)
    b.text(h * 1.03, i, f"{h:,.0f}  ({h / l:.1f}×)", ha="left", va="center", fontsize=8.2)
b.set_yticks(range(len(rows)))
b.set_yticklabels([r[0] for r in rows], fontsize=8.8)
b.set_xlim(min(r[1] for r in rows) * 0.55, max(r[2] for r in rows) * 2.3)
b.set_ylim(-0.95, len(rows) - 0.4)
b.set_xlabel(T("③ 再算失败 总用电 / 兆瓦时（对数）", "③ total incl. failed runs / MWh (log)"))
b.text(tot * 1.02, -0.85, T("全取中档", "all at mid"), ha="left", va="bottom", fontsize=8.2, color=C["ink"])

from matplotlib.ticker import FuncFormatter, NullFormatter
for ax in (a, b):
    ax.tick_params(labelsize=8.6)
    ax.set_xticks([100, 200, 300, 500, 1000])
    ax.xaxis.set_major_formatter(FuncFormatter(lambda x, _: f"{x:,.0f}"))
    ax.xaxis.set_minor_formatter(NullFormatter())
a.set_xlim(bins[0], bins[-1])

fig.subplots_adjust(left=0.065, right=0.985, top=0.86, bottom=0.15)
for ax, t in ((a, T("(a) 27 种假设下，同一次训练的总用电", "(a) one training run, 27 assumption sets")),
              (b, T("(b) 一次只动一个假设：谁的影响最大", "(b) one assumption at a time: which matters most"))):
    p = ax.get_position()
    fig.text((p.x0 + p.x1) / 2, 0.935, t, ha="center", fontsize=10)

figure(fig, "fig32_2_1")
