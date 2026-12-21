"""32.4 节的图：成果报了分母没有（算例 32.4.1）。

图 32.4.1：（a）第 18、19、20 章收录的说法里，给了分母 / 只给部分 / 没给的构成，叠上“给了分母”比例的 95% Wilson 区间；
（b）同一句“成功了 10 个”，用清单里真实出现过的分母换算出的成功率（对数纵轴）。
数据全部来自 ex32_6，不手打。注意：量的是“本书收录的说法”，不是整个领域。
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


m = load_ex("ex32_6")
plt = style()
C = COLORS

fig = plt.figure(figsize=(12.0, 4.4))
gs = fig.add_gridspec(1, 2, width_ratios=[1.15, 1.0], wspace=0.30)
a, b = fig.add_subplot(gs[0]), fig.add_subplot(gs[1])

# ---------------- (a) 三章的构成 + Wilson 区间
chap_name = {18: T("第 18 章 蛋白设计", "Ch. 18 protein design"),
             19: T("第 19 章 天气", "Ch. 19 weather"),
             20: T("第 20 章 材料实验室", "Ch. 20 materials lab")}
states = (("given", T("给了分母", "denominator given"), C["z"]),
          ("partial", T("只给部分口径", "partly given"), C["accent"]),
          ("not_given", T("没给", "not given"), C["muted"]))
chs = (18, 19, 20)
ypos = {ch: i * 1.35 for i, ch in enumerate(chs)}
for ch in chs:
    its = [x for x in m.items if x[1] == ch]
    n = len(its)
    left = 0.0
    for key, _, col in states:
        k = sum(1 for x in its if x[3] == key)
        w = 100.0 * k / n
        a.barh(ypos[ch], w, left=left, height=0.55, color=col, alpha=0.85,
               label=None)
        if w >= 6:
            a.text(left + w / 2, ypos[ch], f"{k}", ha="center", va="center", fontsize=9, color="white")
        left += w
    g = sum(1 for x in its if x[3] == "given")
    lo, hi = m.wilson(g, n)
    y = ypos[ch] + 0.50
    a.plot([lo * 100, hi * 100], [y, y], color=C["ink"], lw=1.6)
    a.plot([lo * 100, lo * 100], [y - 0.07, y + 0.07], color=C["ink"], lw=1.6)
    a.plot([hi * 100, hi * 100], [y - 0.07, y + 0.07], color=C["ink"], lw=1.6)
    a.plot([100 * g / n], [y], "D", color=C["ink"], ms=5)
    a.text(hi * 100 + 1.5, y, f"{lo:.0%}—{hi:.0%}", va="center", fontsize=8.4, color=C["ink"])
from matplotlib.lines import Line2D
from matplotlib.patches import Patch
handles = [Patch(color=col, alpha=0.85, label=lab) for _, lab, col in states]
handles.append(Line2D([], [], marker="D", color=C["ink"], label=T("“给了分母”比例的 95% Wilson 区间",
                                                                  "95% Wilson interval of the “given” share")))
a.set_yticks([ypos[c] for c in chs])
a.set_yticklabels([f"{chap_name[c]}\nn = {sum(1 for x in m.items if x[1] == c)}" for c in chs], fontsize=9)
a.set_xlim(0, 112)
a.set_xticks(range(0, 101, 20))
a.set_ylim(-0.55, ypos[20] + 1.0)
a.invert_yaxis()
a.set_xlabel(T("占该章收录说法的比例 / %", "share of the claims collected from the chapter / %"))
a.legend(handles=handles, fontsize=8.2, frameon=False, loc="upper center", bbox_to_anchor=(0.45, -0.17), ncol=2)

# ---------------- (b) 同一句“成功了 10 个”
nm = {"最小的那个": T("最小分母", "smallest"), "25% 分位": T("25% 分位", "25th pct"), "中位": T("中位", "median"),
      "75% 分位": T("75% 分位", "75th pct"), "最大的那个": T("最大分母", "largest")}
ts = [max(t, m.N_SUCC) for _, t in m.lines]
rates = list(m.rr)
xs = np.arange(len(ts))
b.set_yscale("log")
b.bar(xs, [r * 100 for r in rates], color=C["z"], alpha=0.8, width=0.62)
for x, t, r in zip(xs, ts, rates):
    b.text(x, r * 100 * 1.12, f"{r:.1%}" if r < 0.1 else f"{r:.0%}", ha="center", va="bottom", fontsize=9, color=C["ink"])
b.set_xticks(xs)
b.set_xticklabels([f"{nm[n]}\n{t:,.0f}" for (n, _), t in zip(m.lines, ts)], fontsize=8.4)
b.set_ylim(min(rates) * 100 * 0.45, max(rates) * 100 * 4.5)
ratio = max(rates) / min(rates)
i_hi, i_lo = int(np.argmax(rates)), int(np.argmin(rates))
b.annotate("", xy=(len(ts) - 0.45, min(rates) * 100), xytext=(len(ts) - 0.45, max(rates) * 100),
           arrowprops=dict(arrowstyle="<->", color=C["x"], lw=1.3))
b.text(len(ts) - 0.35, np.sqrt(max(rates) * min(rates)) * 100, T(f"相差\n{ratio:.0f} 倍", f"{ratio:.0f}×\napart"),
       ha="left", va="center", fontsize=10, color=C["x"])
b.set_xlim(-0.6, len(ts) + 0.35)
b.set_xlabel(T("假设的分母（清单里真实出现过的）", "assumed denominator (values that really occur in the list)"))
b.set_ylabel(T(f"“成功了 {m.N_SUCC} 个”对应的成功率 / %（对数）", f"success rate implied by “{m.N_SUCC} successes” / % (log)"))
from matplotlib.ticker import FuncFormatter, NullFormatter
b.yaxis.set_major_formatter(FuncFormatter(lambda y, _: f"{y:g}"))
b.yaxis.set_minor_formatter(NullFormatter())

for ax in (a, b):
    ax.tick_params(labelsize=8.6)

fig.subplots_adjust(left=0.15, right=0.985, top=0.86, bottom=0.25)
for ax, t in ((a, T(f"(a) 本书收录的 {m.n} 条说法：谁给了分母", f"(a) the {m.n} claims collected in this book: who gave a denominator")),
              (b, T(f"(b) 没有分母，同一个“{m.N_SUCC} 个”可以是任何成功率", f"(b) without a denominator, “{m.N_SUCC}” fits any success rate"))):
    p = ax.get_position()
    fig.text((p.x0 + p.x1) / 2, 0.935, t, ha="center", fontsize=10)

figure(fig, "fig32_4_1")
