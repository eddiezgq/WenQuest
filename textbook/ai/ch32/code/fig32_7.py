"""32.6 节的图：本书审自己——被自己的程序推翻的条目，分在哪几章、归在哪一类（算例 32.6.1）。

图 32.6.1：（a）按章的分布（三类三种颜色），竖线标出“第 23 章起开始这样记”“第 29 章起成为固定做法”；
（b）两位评分者独立归类的 3×3 混淆表，标题带 kappa。数据全部来自 ex32_8，不手打。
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


m = load_ex("ex32_8")
plt = style()
C = COLORS

kinds = ("direction", "magnitude", "yardstick")
kname = {"direction": T("方向错", "wrong direction"), "magnitude": T("量级错", "wrong magnitude"),
         "yardstick": T("换口径结论就变", "yardstick changes the answer")}
kcol = {"direction": C["x"], "magnitude": C["z"], "yardstick": C["accent"]}
chap = np.arange(1, 32)
cnt = {k: np.array([sum(1 for r in m.REVISED if r["ch"] == c and r["kind"] == k) for c in chap]) for k in kinds}

fig = plt.figure(figsize=(12.0, 4.6))
gs = fig.add_gridspec(1, 2, width_ratios=[1.7, 1.0], wspace=0.22)
a, b = fig.add_subplot(gs[0]), fig.add_subplot(gs[1])

# ---------------- (a) 分章堆叠
bottom = np.zeros(chap.size)
for k in kinds:
    a.bar(chap, cnt[k], bottom=bottom, color=kcol[k], width=0.78, label=f"{kname[k]}（{int(cnt[k].sum())}）"
          if bookout.LANG != "en" else f"{kname[k]} ({int(cnt[k].sum())})")
    bottom += cnt[k]
top = float(bottom.max())
for x, txt in ((m.ADOPTED_FROM, T(f"第 {m.ADOPTED_FROM} 章起\n开始这样记", f"from ch. {m.ADOPTED_FROM}:\nrecorded this way")),
               (m.FORMALISED_FROM, T(f"第 {m.FORMALISED_FROM} 章起\n成为固定做法", f"from ch. {m.FORMALISED_FROM}:\nstanding practice"))):
    a.axvline(x - 0.5, color=C["ink"], lw=1.3, ls="--")
    a.text(x - 0.8, top * 1.22, txt, ha="right", va="bottom", fontsize=8.8, color=C["ink"], linespacing=1.2)
a.set_ylim(0, top * 1.55)
a.set_xlim(0.2, 31.8)
a.set_xticks([1, 5, 10, 15, 20, 25, 31])
a.set_yticks(range(0, int(top) + 2, 2))
a.set_xlabel(T("章", "chapter"))
a.set_ylabel(T("被推翻的条目数", "overturned items"))
a.legend(fontsize=8.4, frameon=False, loc="upper left")

# ---------------- (b) 混淆表热力图
tab = np.array(m.ag["table"])
im = b.imshow(tab, cmap="Blues", vmin=0, vmax=tab.max() * 1.15)
short = {"direction": T("方向错", "direction"), "magnitude": T("量级错", "magnitude"), "yardstick": T("口径", "yardstick")}
for i in range(3):
    for j in range(3):
        b.text(j, i, f"{tab[i, j]}", ha="center", va="center", fontsize=13,
               color="white" if tab[i, j] > tab.max() * 0.55 else C["ink"])
b.set_xticks(range(3))
b.set_xticklabels([short[k] for k in m.ag["kinds"]], fontsize=9)
b.set_yticks(range(3))
b.set_yticklabels([short[k] for k in m.ag["kinds"]], fontsize=9)
b.set_xlabel(T("第二位评分者", "rater 2"))
b.set_ylabel(T("第一位评分者", "rater 1"))
for s in b.spines.values():
    s.set_visible(False)
b.tick_params(length=0)

for ax in (a, b):
    ax.tick_params(labelsize=8.8)

fig.subplots_adjust(left=0.06, right=0.985, top=0.86, bottom=0.14)
pa, pb = a.get_position(), b.get_position()
fig.text((pa.x0 + pa.x1) / 2, 0.935,
         T(f"(a) {m.v['n']} 条被自己的程序推翻的结论，分在哪几章", f"(a) {m.v['n']} conclusions overturned by the book's own programs, by chapter"),
         ha="center", fontsize=10)
fig.text((pb.x0 + pb.x1) / 2, 0.935,
         T(f"(b) 两位评分者的归类：一致 {m.ag['same']}/{m.ag['n']}，kappa = {m.ag['kappa']:.2f}",
           f"(b) two raters: agree {m.ag['same']}/{m.ag['n']}, kappa = {m.ag['kappa']:.2f}"),
         ha="center", fontsize=10)

figure(fig, "fig32_6_1")
