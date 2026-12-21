"""32.5 节的图：从“暴露度”走到“岗位少了多少”，中间缺的四条假设（算例 32.5.1）。

图 32.5.1：（a）瀑布图：从“只看暴露度”起，可分离性、质量门槛、组织摩擦、需求弹性逐条补上，数一路缩回去；
（b）需求弹性从 0 扫到 1.5 时岗位变化的曲线，标出由负转正的那一点。
数据全部来自 ex32_7（合成岗位，不代表任何真实职业），不手打。
"""
import contextlib
import importlib
import io

import numpy as np

import bookout
from _ch32 import displacement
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


m = load_ex("ex32_7")
plt = style()
C = COLORS

# ---------------- (a) 数据：每一步之后“岗位变化 %”，画成“少了多少”（取正）
loss = [-float(m.v[f"step{i}_jobs_pct"]) for i in range(len(m.steps))]
labels = [T("只看暴露度", "exposure only"),
          T("＋可分离性", "+ separability"),
          T("＋质量门槛", "+ quality bar"),
          T("＋组织摩擦", "+ org. friction"),
          T("＋需求弹性", "+ demand elasticity")]

# ---------------- (b) 数据：弹性细扫
E = np.linspace(0.0, 1.5, 61)
kw = dict(sep_thr=0.5, quality_thr=0.5, friction=0.35)
curve = np.array([np.mean([displacement(o, demand_elasticity=e, **kw)["jobs_change_pct"] for o in m.occs]) for e in E])
k = int(np.argmax(curve >= 0))
e_flip = float(E[k - 1] + (0 - curve[k - 1]) * (E[k] - E[k - 1]) / (curve[k] - curve[k - 1]))

fig = plt.figure(figsize=(12.0, 4.6))
gs = fig.add_gridspec(1, 2, width_ratios=[1.2, 1.0], wspace=0.26)
a, b = fig.add_subplot(gs[0]), fig.add_subplot(gs[1])

# ---------------- (a) 瀑布
a.bar(0, loss[0], color=C["ink"], width=0.6, alpha=0.85)
a.text(0, loss[0] + 1.2, f"{loss[0]:.1f}%", ha="center", va="bottom", fontsize=9.5, color=C["ink"])
for i in range(1, len(loss)):
    drop = loss[i - 1] - loss[i]
    a.bar(i, drop, bottom=loss[i], color=C["x"], width=0.6, alpha=0.85)
    a.plot([i - 1 + 0.3, i - 0.3], [loss[i - 1]] * 2, color=C["muted"], lw=0.9, ls=":")
    a.text(i, loss[i - 1] + 1.2, T(f"掉 {drop:.1f}", f"−{drop:.1f}"), ha="center", va="bottom", fontsize=9, color=C["x"])
a.bar(len(loss), loss[-1], color=C["z"], width=0.6, alpha=0.85)
a.text(len(loss), loss[-1] + 1.2, f"{loss[-1]:.1f}%", ha="center", va="bottom", fontsize=9.5, color=C["z"])
a.set_xticks(range(len(loss) + 1))
a.set_xticklabels(labels + [T("四条都加上", "all four")], fontsize=8.4)
a.set_ylim(0, loss[0] * 1.15)
a.set_ylabel(T("岗位少了多少 / %（合成岗位平均）", "jobs lost / % (synthetic mean)"), fontsize=10)
a.text(len(loss) - 0.1, loss[0] * 0.92,
       T(f"缩小 {loss[0] / loss[-1]:.1f} 倍", f"shrinks {loss[0] / loss[-1]:.1f}×"),
       ha="right", va="center", fontsize=10, color=C["z"])

# ---------------- (b) 弹性曲线
b.axhline(0, color=C["muted"], lw=0.9)
b.plot(E, curve, color=C["x"], lw=2.0)
b.fill_between(E, curve, 0, where=curve < 0, color=C["x"], alpha=0.12)
b.fill_between(E, curve, 0, where=curve >= 0, color=C["y"], alpha=0.14)
b.plot([e_flip], [0], "o", color=C["ink"], ms=8, zorder=5)
b.annotate(T(f"过零点 ≈ {e_flip:.2f}（正文按 0.3 一档取，到 1.2 才转正）",
               f"crosses zero at ≈ {e_flip:.2f} (the text steps by 0.3, so it turns at 1.2)"),
           xy=(e_flip, 0), xytext=(-12, 28), textcoords="offset points", ha="right", fontsize=9, color=C["ink"],
           arrowprops=dict(arrowstyle="->", color=C["ink"], lw=1.0))
b.text(0.06, -1.2, T("岗位变少", "jobs fall"), ha="left", va="top", fontsize=9, color=C["x"])
b.text(E[-1] - 0.03, 0.8, T("岗位反增", "jobs rise"), ha="right", va="bottom", fontsize=9, color=C["y"])
b.set_xlabel(T("需求弹性（0 = 需求不变，最常被默认的取值）", "demand elasticity (0 = demand unchanged, the usual default)"))
b.set_ylabel(T("岗位变化 / %", "change in jobs / %"))
b.set_ylim(curve.min() * 1.25, curve.max() * 1.25)

for ax in (a, b):
    ax.tick_params(labelsize=8.6)

fig.subplots_adjust(left=0.07, right=0.985, top=0.86, bottom=0.14)
for ax, t in ((a, T("(a) 四条假设逐条补上，数一路缩回去", "(a) adding the four assumptions one by one, the number shrinks")),
              (b, T("(b) 只动需求弹性：结论能翻过来", "(b) moving only the elasticity: the sign flips"))):
    p = ax.get_position()
    fig.text((p.x0 + p.x1) / 2, 0.935, t, ha="center", fontsize=10)

figure(fig, "fig32_5_1")
