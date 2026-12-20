"""算例 26.2.1：阈值即决策（26.2 节）。

一件事：**“哪个阈值最好”这个问题没有答案，除非先说清谁承担哪一种错误。**

同一个模型、同一群人、同一份打分，按三把常见的尺子各挑一次“最优阈值”，
挑出来的是**三个不同的数**；而且按 F1 挑的那个阈值，在代价口径下要多付一大笔。
阈值不是模型的一部分，它是一个决策——本节要钉的就是这句话。

**显式假设**：患病率 6%（不是任何真实病种的发病率）；漏诊与误诊的代价比三档：
5:1、20:1、100:1（分别对应“漏了还有下一次机会”“漏了就晚了”“漏了基本没救”）。
代价的单位不写——它可以是钱，也可以是别的，本算例只用它们的比。
"""
import numpy as np

from _ch26 import (at_threshold, bayes_params, cohort, cost_of, metrics, score,
                   sweep_thresholds)
from bookout import out

# ---------- 显式假设
PREV = 0.06                 # 患病率——**显式假设**
SEP = 2.0                   # 患病者的读数平均高出 2 个标准差（这一组的信噪比）
N = 120_000
RATIOS = ((5, 1), (20, 1), (100, 1))    # （漏诊代价 : 误诊代价）——**显式假设**

y, x = cohort(N, PREV, SEP, seed=21)
w, b = bayes_params(PREV, SEP)
p = score(x, w, b)
v = {"prev": PREV, "sep": SEP, "n": N,
     "prev_obs": float(np.mean(y)), "w": w, "b": b}
print(f"{N:,} 人，患病率 {PREV:.1%}（抽出来 {v['prev_obs']:.2%}），信噪比 sep={SEP}")
print("模型固定不动，下面换的只有阈值一样东西\n")

thrs, rows = sweep_thresholds(y, p, n_thr=2001)
f1 = np.array([r["f1"] for r in rows])
yd = np.array([r["youden"] for r in rows])
sens = np.array([r["sens"] for r in rows])
spec = np.array([r["spec"] for r in rows])

i_f1 = int(np.nanargmax(f1))
i_yd = int(np.nanargmax(yd))
v["thr_f1"], v["thr_youden"] = float(thrs[i_f1]), float(thrs[i_yd])
v["sens_f1"], v["spec_f1"] = sens[i_f1], spec[i_f1]
v["sens_youden"], v["spec_youden"] = sens[i_yd], spec[i_yd]
v["f1_best"], v["youden_best"] = float(f1[i_f1]), float(yd[i_yd])

print("口径                 最优阈值   灵敏度   特异度    这个阈值下漏诊 / 误诊（人）")


def show(name: str, thr: float) -> dict:
    tab = at_threshold(y, p, thr)
    mt = metrics(tab)
    print(f"{name:<18}{thr:9.4f}{mt['sens']:9.3f}{mt['spec']:9.3f}"
          f"{tab['fn']:13.0f} / {tab['fp']:.0f}")
    return tab


tab_f1 = show("F1 最优", v["thr_f1"])
tab_yd = show("约登指数最优", v["thr_youden"])

# ---------- 三档代价比，各自的成本最优阈值
print("\n代价比(漏:误)  成本最优阈值   灵敏度   特异度   漏诊/误诊     总代价"
      "    改用 F1 阈值要多付")
for c_fn, c_fp in RATIOS:
    cost = np.array([cost_of(at_threshold(y, p, float(t)), c_fn, c_fp) for t in thrs])
    i_c = int(np.argmin(cost))
    tag = f"{c_fn}"
    tab_c = at_threshold(y, p, float(thrs[i_c]))
    mt_c = metrics(tab_c)
    cost_at_f1 = cost_of(tab_f1, c_fn, c_fp)
    cost_at_yd = cost_of(tab_yd, c_fn, c_fp)
    v[f"thr_cost{tag}"] = float(thrs[i_c])
    v[f"sens_cost{tag}"], v[f"spec_cost{tag}"] = mt_c["sens"], mt_c["spec"]
    v[f"fn_cost{tag}"], v[f"fp_cost{tag}"] = tab_c["fn"], tab_c["fp"]
    v[f"cost_best{tag}"] = float(cost[i_c])
    v[f"cost_at_f1_{tag}"] = float(cost_at_f1)
    v[f"cost_at_youden_{tag}"] = float(cost_at_yd)
    v[f"f1_penalty_pct{tag}"] = (cost_at_f1 / cost[i_c] - 1) * 100
    v[f"youden_penalty_pct{tag}"] = (cost_at_yd / cost[i_c] - 1) * 100
    v[f"thr_cost_closed{tag}"] = c_fp / (c_fp + c_fn)     # 概率校准得好时的闭式解
    print(f"{c_fn:>8}:{c_fp:<5}{thrs[i_c]:11.4f}{mt_c['sens']:10.3f}{mt_c['spec']:9.3f}"
          f"{tab_c['fn']:8.0f}/{tab_c['fp']:<6.0f}{cost[i_c]:10.0f}"
          f"{v[f'f1_penalty_pct{tag}']:14.1f}%")

# ---------- 钉住结论
v["thr_cost20"] = v["thr_cost20"]
three = (v["thr_cost20"], v["thr_f1"], v["thr_youden"])
assert len(set(round(t, 4) for t in three)) == 3, \
    "成本最优、F1 最优、约登指数最优必须是三个不同的阈值"
v["thr_spread"] = max(three) - min(three)
v["thr_ratio_max_min"] = max(three) / min(three)
print(f"\n**三个口径给出三个阈值**：成本（20:1）{v['thr_cost20']:.4f}、"
      f"F1 {v['thr_f1']:.4f}、约登 {v['thr_youden']:.4f}——"
      f"最大的是最小的 {v['thr_ratio_max_min']:.1f} 倍")
print(f"灵敏度随之从 {v['sens_cost20']:.3f}（成本口径）到 {v['sens_f1']:.3f}（F1 口径）、"
      f"{v['sens_youden']:.3f}（约登口径）——**同一个模型，报出来的成绩完全不同**")

assert v["f1_penalty_pct20"] > 10.0, "按 F1 选阈值，在 20:1 的代价口径下应当明显更贵"
print(f"**按 F1 选阈值，在 20:1 的代价口径下比按成本选贵 {v['f1_penalty_pct20']:.0f}%**"
      f"（{v['cost_at_f1_20']:.0f} 对 {v['cost_best20']:.0f}）；"
      f"按约登贵 {v['youden_penalty_pct20']:.0f}%")

# 代价比越悬殊，成本最优阈值越低（越宁可错叫不可放过）
assert v["thr_cost5"] > v["thr_cost20"] > v["thr_cost100"], \
    "漏诊越贵，成本最优阈值越低"
v["thr_drop_5_to_100"] = v["thr_cost5"] / v["thr_cost100"]
print(f"代价比从 5:1 到 100:1，成本最优阈值从 {v['thr_cost5']:.4f} 降到 "
      f"{v['thr_cost100']:.4f}（低 {v['thr_drop_5_to_100']:.0f} 倍），"
      f"灵敏度从 {v['sens_cost5']:.3f} 升到 {v['sens_cost100']:.3f}")

# 闭式解核对：概率校准得好时，成本最优阈值就是 c_fp/(c_fp+c_fn)
print("\n闭式核对（模型的概率校准得好时，成本最优阈值应当等于 c_误/(c_误+c_漏)）：")
for c_fn, c_fp in RATIOS:
    tag = f"{c_fn}"
    v[f"thr_err{tag}"] = abs(v[f"thr_cost{tag}"] - v[f"thr_cost_closed{tag}"])
    print(f"  {c_fn}:{c_fp} → 闭式 {v[f'thr_cost_closed{tag}']:.4f}，"
          f"扫出来 {v[f'thr_cost{tag}']:.4f}（差 {v[f'thr_err{tag}']:.4f}）")
    assert v[f"thr_err{tag}"] < 0.02, "本算例的模型概率是真后验，两者应当对得上"
print("**这条核对本身就是一个要点**：只有当模型吐出来的“概率”真是概率，"
      "“按代价比定阈值”才有闭式解可用——算例 26.5 会说明这个前提多容易不成立。")

print("\n这个算例回答不了什么：真实的代价不是一个数（漏诊的代价随发现得多晚而变，"
      "误诊的代价随后续检查的侵入性而变），而且两类代价落在不同的人头上——"
      "多做一次检查的是病人，多付一笔钱的可能是别人；本算例把它们折成同一个标量，"
      "这一步本身就需要讨论，不是算出来的。"
      "本算例也没有比较任何模型与任何人的高下。")

out(**v)
