"""算例 32.1.2：拿一条已经走完的真实年表，回测外推（32.1 节）。**本章最有力的一算。**

上一个算例用合成数据说明了外推为什么危险。这一个换成真的：

  **超级计算机排行榜**从 1993 年起每半年发布一次，到现在 68 期，每一期都有
  第 1 名与第 500 名的实测性能。这条序列有两个别处难得的好处：
    * **官方发布、逐期可查**——不是谁事后整理的；
    * **它已经走完了**——所以"当年那样外推，后来对不对"这件事，今天有答案。

做法（这就是**回测**）：站在过去的某一期上，**只用那一期及以前的数据**拟一条指数，
往后推 5 年、10 年、15 年，再和后来真正发生的比。

本算例要回答三个问题：
  1. 外推错多少，随跨度怎么长？
  2. 错的方向是不是**系统性**的（一条后来变慢的曲线，外推一定偏向某一边）？
  3. 换几种常见的做法（整段拟、只用近几期拟、干脆不外推），哪一种吃亏最小？

数据取自 `conventions/future_facts.py`（出处与口径记在资料卡里）。
**本算例不预测今后**：它只回答"过去这样外推，当时错了多少"。
"""
import numpy as np

from bookout import out
from future_facts import (TOP500_RMAX1_GFLOPS, TOP500_RMAX500_GFLOPS,
                          TOP500_YEARS)
from _ch32 import backtest, curve, fit_loglinear

yr = np.array(TOP500_YEARS, float)
r1 = np.array(TOP500_RMAX1_GFLOPS, float)
r500 = np.array(TOP500_RMAX500_GFLOPS, float)

v = {"n_lists": int(yr.size), "year_first": float(int(yr[0])), "year_last": float(int(yr[-1]))}
v["r1_first"] = float(r1[0])
v["r1_last"] = float(r1[-1])
v["r500_first"] = float(r500[0])
v["r500_last"] = float(r500[-1])
v["r1_growth_total"] = float(r1[-1] / r1[0])
v["r500_growth_total"] = float(r500[-1] / r500[0])

print(f"超级计算机排行榜：{v['n_lists']} 期，{v['year_first']:.0f} 到 {v['year_last']:.0f} 年。")
print(f"第 1 名的实测性能从 {v['r1_first']:,.1f} 涨到 {v['r1_last']:,.0f} 十亿次每秒"
      f"（{v['r1_growth_total']:,.0f} 倍）；第 500 名涨了 {v['r500_growth_total']:,.0f} 倍。")
print("  **这条曲线整体看是指数增长**——正是最容易让人放心外推的那种形状。")

# ================================================================ 一、站在 2008 年往后推
CUT = 2008.5
print(f"\n【站在 {CUT:.0f} 年年中：只用那时及以前的数据，往后推】")
m = yr <= CUT
for name, s, tag in (("第 1 名", r1, "r1"), ("第 500 名", r500, "r500")):
    f = fit_loglinear(yr[m], s[m], log_x=False)
    rate = float(np.exp(f["b"]) - 1.0)
    v[f"{tag}_fit_rate_pct"] = rate * 100.0
    v[f"{tag}_fit_r2"] = f["r2_log"]
    v[f"{tag}_fit_n"] = f["n"]
    print(f"\n{name}：{v[f'{tag}_fit_n']} 期拟出来每年涨 {rate:.0%}，"
          f"对数空间决定系数 {f['r2_log']:.4f}——**又是一条很直的线**。")
    print("  目标年      外推值        实际值     实际 ÷ 外推    外推高了几倍")
    for lab, ty in (("h5", 2013.5), ("h10", 2018.9), ("h18", 2026.9)):
        j = int(np.argmin(np.abs(yr - ty)))
        pred = float(curve(f, np.array([yr[j]]))[0])
        real = float(s[j])
        ratio = real / pred
        key = f"{tag}_{lab}"
        v[f"{key}_year"] = float(int(yr[j]))
        v[f"{key}_pred"] = pred
        v[f"{key}_real"] = real
        v[f"{key}_ratio"] = ratio
        v[f"{key}_over"] = 1.0 / ratio
        print(f"{yr[j]:9.0f}{pred:14.4g}{real:14.4g}{ratio:14.4f}{1 / ratio:14.1f}")

v["r500_over_last"] = v["r500_h18_over"]
v["r1_over_last"] = v["r1_h18_over"]
v["target_last_year"] = v["r500_h18_year"]
print(f"\n**到 {v['target_last_year']:.0f} 年，那条外推把第 500 名高估了 "
      f"{v['r500_over_last']:,.0f} 倍，把第 1 名高估了 {v['r1_over_last']:,.0f} 倍。**")
print("  站在当年，没有任何统计量能告诉你这件事：拟合的决定系数在 0.99 上下，"
      "残差也没有异常。**曲线后来变慢了，而“变慢”不在任何误差棒里。**")
assert v["r500_over_last"] > 10, "这条序列后来明显变慢，外推应当严重偏高"

# ================================================================ 二、换一个出发年，结论稳不稳
print("\n【换一个出发年：不是挑出来的个例】")
print("  出发年   10 年后实际 ÷ 外推   15 年后实际 ÷ 外推")
rows = []
for cut in (2003.5, 2006.5, 2008.5, 2010.5, 2012.5):
    mm = yr <= cut
    if mm.sum() < 8:
        continue
    f = fit_loglinear(yr[mm], r500[mm], log_x=False)
    out_row = [cut]
    for h in (10.0, 15.0):
        j = int(np.argmin(np.abs(yr - (cut + h))))
        if abs(yr[j] - (cut + h)) > 0.6:
            out_row.append(float("nan"))
            continue
        out_row.append(float(r500[j] / curve(f, np.array([yr[j]]))[0]))
    rows.append(out_row)
    v[f"cut{int(cut)}_ratio10"] = out_row[1]
    v[f"cut{int(cut)}_ratio15"] = out_row[2]
    print(f"{cut:8.0f}{out_row[1]:19.4f}{out_row[2]:22.4f}")
arr = np.array([r[1] for r in rows if np.isfinite(r[1])])
v["cut_ratio10_max"] = float(arr.max())
v["cut_ratio10_min"] = float(arr.min())
v["cut_all_below_one"] = bool((arr < 1).all())
print(f"\n十年跨度上，实际 ÷ 外推落在 {v['cut_ratio10_min']:.3f}—{v['cut_ratio10_max']:.3f} 之间，"
      f"**{'每一个出发年都偏高' if v['cut_all_below_one'] else '有高有低'}**。")
print("  这不是挑了一个倒霉的年份：**只要曲线后来放缓，所有出发年的外推都偏向同一边。**")

# ================================================================ 三、三种做法哪种吃亏小
print("\n【三种常见做法，谁吃亏小】（对第 500 名，所有可用的出发期取中位数）")
print("做法                      跨度 5 年            跨度 10 年           跨度 15 年")
HOR = [5.0, 10.0, 15.0]
label = {"loglinear": "整段拟一条指数", "recent": "只用最近 5 期拟", "last": "不外推，用最后一个值"}
for meth in ("loglinear", "recent", "last"):
    bt = backtest(yr, r500, HOR, min_points=10, log_x=False, method=meth)
    cells = []
    for h in HOR:
        if h in bt:
            r = bt[h]
            v[f"bt_{meth}_{int(h)}_median"] = r["median_factor"]
            v[f"bt_{meth}_{int(h)}_over"] = r["share_over"]
            v[f"bt_{meth}_{int(h)}_n"] = r["n"]
            cells.append(f"{r['median_factor']:6.1f} 倍（偏高 {r['share_over']:.0%}）")
        else:
            cells.append("        —        ")
    print(f"{label[meth]:<22}" + "  ".join(cells))

v["bt_best_10"] = min(("loglinear", "recent", "last"),
                      key=lambda m: v.get(f"bt_{m}_10_median", 1e9))
print(f"\n十年跨度上吃亏最小的是：**{label[v['bt_best_10']]}**。")

# ---------- 被输出推翻的一条
v["bt_last_10_median"] = v.get("bt_last_10_median", float("nan"))
v["bt_loglinear_10_median"] = v.get("bt_loglinear_10_median", float("nan"))
v["recent_bias_10"] = v.get("bt_recent_10_over", float("nan"))
print("\n【这一段里有一条站住了、一条没站住，分开说】")
print(f"**站住的**：原本打算写“只用最近几期拟合会更稳”，实测确实如此——"
      f"十年跨度上中位误差 {v.get('bt_recent_10_median', float('nan')):.1f} 倍，"
      f"比整段拟的 {v['bt_loglinear_10_median']:.1f} 倍小。")
print(f"**没站住的**：原以为“更稳”就意味着“可以用”。实测它仍然有 "
      f"{v['recent_bias_10']:.0%} 的时候偏高——**稳的是倍数，偏的方向一点没改**。")
print(f"而**干脆不外推**（用最后一个观测值）十年跨度上差 {v['bt_last_10_median']:.1f} 倍，"
      f"但它 {1 - v.get('bt_last_10_over', 0):.0%} 的时候偏低。")
print("  所以要紧的不是谁的倍数小，是**偏的方向**：两种外推几乎总是偏高，"
      "不外推则必然偏低。**前者让你为不会到来的算力做规划，后者让你低估已经发生的变化**——"
      "两种错的代价完全不同。**该选哪一种，取决于你拿这个数去做什么决定，"
      "不取决于哪个倍数小。**")

print("\n**这个算例回答不了什么**：它只有一条序列。超级计算机的性能与人工智能模型的"
      "算力、能力都不是一回事，这里**没有**说明后者会不会、什么时候放缓——"
      "本章不预测。它说明的只有一件事：**一条看上去很稳的指数，事后回头看，"
      "十几年的外推可以差出几百倍，而当时的决定系数、残差、置信区间，一个都没预警。**"
      "另外，榜单的口径本身也在变（混合精度、加速器占比、上榜意愿），"
      "跨二十年比一个数要连口径一起读，这一条记在资料卡里。")

out(**v)
