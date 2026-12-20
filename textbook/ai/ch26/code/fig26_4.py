"""26.4 节的图：按像素算和按病灶算，以及 Dice 对病灶大小的敏感性。

图 26.4.1：（a）同一批预测，按像素的 Dice 与按病灶的查全率并排，再按大小分册；
（b）同样偏 1 / 2 / 3 个像素时，Dice 随病灶大小怎么走——小病灶那一头陡得吓人。
"""
import numpy as np

from _ch26 import dice_shift, lesion_scene, lesion_scores, pixel_scores
from bookout import COLORS, T, figure, style

plt = style()
C = COLORS
OFFSET = 1
cases = lesion_scene(n_cases=600, length=512, seed=5, small_frac=0.6,
                     offset_px=OFFSET, miss_small_p=0.55)
small = [c for c in cases if c["small"]]
big = [c for c in cases if not c["small"]]

groups = [(T("全部", "all"), cases), (T("小病灶", "small lesions"), small),
          (T("大病灶", "large lesions"), big)]
px = [pixel_scores(g[1])["dice"] for g in groups]
le = [lesion_scores(g[1], hit_iou=0.1)["sens"] for g in groups]

fig, (a, b) = plt.subplots(1, 2, figsize=(11.4, 4.4))

# ---------------- (a) 两种口径
xs = np.arange(3)
wd = 0.34
a.bar(xs - wd / 2, px, wd, color=C["z"], alpha=0.9,
      label=T("按像素：Dice", "pixel-wise: Dice"))
a.bar(xs + wd / 2, le, wd, color=C["x"], alpha=0.9,
      label=T("按病灶：查全率", "lesion-wise: recall"))
for i in range(3):
    a.annotate(f"{px[i]:.3f}", xy=(xs[i] - wd / 2, px[i] + 0.015), ha="center",
               fontsize=8.5, color=C["z"])
    a.annotate(f"{le[i]:.3f}", xy=(xs[i] + wd / 2, le[i] + 0.015), ha="center",
               fontsize=8.5, color=C["x"])
    a.annotate(T(f"差 {px[i] - le[i]:+.2f}", f"gap {px[i] - le[i]:+.2f}"),
               xy=(xs[i], max(px[i], le[i]) + 0.055), ha="center", fontsize=9,
               color=C["accent"], weight="bold")
a.set_xticks(xs)
a.set_xticklabels([f"{g[0]}\nn={len(g[1])}" for g in groups], fontsize=9)
a.set_ylabel(T("成绩", "score"))
a.set_ylim(0, 1.48)
a.set_title(T("(a) 同一批预测，两种口径两个答案",
              "(a) one set of predictions, two rulers, two answers"), fontsize=10)
a.legend(fontsize=8.5, loc="lower left", framealpha=0.92)
a.grid(alpha=0.22, lw=0.5, axis="y")
a.annotate(T("总的 Dice 0.95 是大病灶一家撑起来的：\n"
             "小病灶占六成处数，只占不到一成像素",
             "the overall Dice 0.95 is carried by large lesions:\n"
             "60% of the lesions, <10% of the pixels"),
           xy=(0.97, 0.985), xycoords="axes fraction", ha="right", va="top",
           fontsize=8.5, color=C["accent"])

# ---------------- (b) Dice 对病灶大小的敏感性
sizes = np.arange(2, 201)
for off, col, ls in ((1, C["x"], "-"), (2, C["y"], "--"), (3, C["z"], ":")):
    d = np.array([dice_shift(int(s), off) for s in sizes])
    b.semilogx(sizes, d, color=col, lw=2.2, ls=ls,
               label=T(f"整体偏 {off} 个像素", f"shifted by {off} px"))
b.set_xlabel(T("病灶大小（像素，对数）", "lesion size (pixels, log scale)"))
b.set_ylabel(T("Dice", "Dice"))
b.set_ylim(0, 1.22)
b.axhline(0.9, color=C["muted"], lw=1.2, ls="--")
b.annotate(T("常见的验收线 0.90", "a common acceptance line, 0.90"),
           xy=(2.2, 0.88), ha="left", va="top", fontsize=8.5, color=C["muted"])
for s in (5, 100):
    d1 = dice_shift(s, 1)
    b.plot(s, d1, "o", color=C["x"], ms=9, mec="white", mew=1.2, zorder=5)
    b.annotate(T(f"{s} 像素：偏 1 格掉 {(1 - d1) * 100:.0f} 个点",
                 f"{s} px: 1-px shift costs {(1 - d1) * 100:.0f} pts"),
               xy=(s, d1), xytext=(8, -14) if s == 5 else (-6, 10),
               textcoords="offset points", ha="left" if s == 5 else "right",
               va="top" if s == 5 else "bottom", fontsize=8.5, color=C["x"])
sz = np.array([c["size"] for c in small])
b.axvspan(sz.min(), sz.max(), color=C["muted"], alpha=0.14)
b.annotate(T("本场景的小病灶都在这一段——\n偏一格就到不了 0.90",
             "the small lesions of this scene live here;\n"
             "a 1-px shift already drops them below 0.90"),
           xy=(float(np.sqrt(sz.min() * sz.max())), 1.19), ha="center", va="top",
           fontsize=8.5, color=C["ink"])
b.set_title(T("(b) 同样偏一格，小病灶掉 20 个点、大病灶掉 1 个点",
               "(b) the same 1-px shift: 20 points off a small lesion, 1 off a large one"),
            fontsize=10)
b.legend(fontsize=8.5, loc="lower right", framealpha=0.92)
b.grid(alpha=0.22, lw=0.5)

fig.tight_layout()
figure(fig, "fig26_4_1")
