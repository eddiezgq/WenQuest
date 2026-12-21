"""算例 31.1.1：三条公平判据互相打架（31.2 节）。全书最要紧的一算。

一件事：**“对两组公平”至少有三种说法，而它们不可能同时成立。**

三种说法，都很像人话：

  * **统计均等**：两组的**通过率**应当一样——“给甲组放行三成，就该给乙组放行三成”。
  * **机会均等**：两组里**真正该通过的人**，被放行的比例应当一样——
    “该通过的人，不论在哪一组，机会都一样”。
  * **预测值均等**（校准）：同一个分数在两组里**含义一样**——
    “都说 0.7，就该都有七成真的是正例”。

本算例在同一份数据上，依次把其中一条调到严丝合缝（给乙组换一个阈值），
再看另外两条错开了多少。**不引任何人的结论，自己算。**

数据的两条显式假设（结论全从这里来，正文必须写明）：
  1. 两组的**基率不同**（真实为正的比例：甲组约三成、乙组约五成）；
  2. 分数对两组同样准（本算例先让噪声相同，排除"模型对某一组更差"这个干扰）。

**基率不同是关键。** 算例末尾把基率调成相同，三条立刻可以同时满足——
这正好说明：冲突不是算法写坏了，是**三条判据在基率不同时数学上就打架**。
"""
import numpy as np

from _ch31 import ece, make_fairness_data, rates_at, tune_threshold
from bookout import out

SEED = 0
THR_A = 0.50                     # 甲组的阈值固定，只给乙组调
d = make_fairness_data(SEED)

v = {"n": d["n"], "thr_a": THR_A,
     "base_a": d["base_rate"][0], "base_b": d["base_rate"][1]}
v["base_gap"] = v["base_b"] - v["base_a"]
v["n_a"] = int((d["group"] == 0).sum())
v["n_b"] = int((d["group"] == 1).sum())

print(f"合成数据：{v['n']} 人，甲组 {v['n_a']} 人、乙组 {v['n_b']} 人。")
print(f"**两组的基率不同**：甲组 {v['base_a']:.1%} 真的为正，乙组 {v['base_b']:.1%}，"
      f"相差 {v['base_gap']:.1%}。两组的分数准确程度相同（噪声同一档）。")

# ---------- 一、同一个阈值：三条判据同时看
r_same = rates_at(d["score"], d["y"], d["group"], THR_A, THR_A)
for g in (0, 1):
    tag = "a" if g == 0 else "b"
    for k in ("selection_rate", "tpr", "fpr", "ppv"):
        v[f"same_{k}_{tag}"] = r_same[g][k]
v["same_gap_selection"] = r_same["gap_selection"]
v["same_gap_tpr"] = r_same["gap_tpr"]
v["same_gap_ppv"] = r_same["gap_ppv"]

print(f"\n【做法一：两组同一个阈值 {THR_A:.2f}】——最“中立”的做法")
print("            通过率    真正例率   假正例率   预测为正里真为正")
print(f"甲组     {v['same_selection_rate_a']:9.3f}{v['same_tpr_a']:10.3f}"
      f"{v['same_fpr_a']:11.3f}{v['same_ppv_a']:14.3f}")
print(f"乙组     {v['same_selection_rate_b']:9.3f}{v['same_tpr_b']:10.3f}"
      f"{v['same_fpr_b']:11.3f}{v['same_ppv_b']:14.3f}")
print(f"→ 统计均等差 {v['same_gap_selection']:.3f}、机会均等差 {v['same_gap_tpr']:.3f}、"
      f"预测值均等差 {v['same_gap_ppv']:.3f}")
print("  **同一个阈值不等于公平**：两组通过率差了二十多个百分点，"
      "差的那一截几乎全部来自基率不同，与算法无关。")

# ---------- 二、依次把一条调严丝合缝，看另外两条
rows = {}
NAME = {"selection": "统计均等（通过率一样）", "tpr": "机会均等（真正例率一样）",
        "ppv": "预测值均等（同一个分含义一样）"}
for target in ("selection", "tpr", "ppv"):
    thr_b = tune_threshold(d["score"], d["y"], d["group"], target, THR_A)
    r = rates_at(d["score"], d["y"], d["group"], THR_A, thr_b)
    rows[target] = (thr_b, r)
    v[f"thr_b_{target}"] = thr_b
    v[f"gap_selection_{target}"] = r["gap_selection"]
    v[f"gap_tpr_{target}"] = r["gap_tpr"]
    v[f"gap_ppv_{target}"] = r["gap_ppv"]
    v[f"sel_b_{target}"] = r[1]["selection_rate"]
    v[f"tpr_b_{target}"] = r[1]["tpr"]
    v[f"ppv_b_{target}"] = r[1]["ppv"]

print("\n【做法二：给乙组另设一个阈值，把其中一条调到严丝合缝】")
print("对齐哪一条                        乙组阈值   统计均等差  机会均等差  预测值均等差")
for t in ("selection", "tpr", "ppv"):
    print(f"{NAME[t]:<30}{v[f'thr_b_{t}']:8.3f}{v[f'gap_selection_{t}']:12.3f}"
          f"{v[f'gap_tpr_{t}']:12.3f}{v[f'gap_ppv_{t}']:13.3f}")

# ---------- 断言：每一行都只有自己那一条是 0，另外两条都不是
for t in ("selection", "tpr", "ppv"):
    own = {"selection": "gap_selection", "tpr": "gap_tpr", "ppv": "gap_ppv"}[t]
    assert v[f"{own}_{t}"] < 0.005, f"对齐 {t} 之后它自己应当几乎为 0"
    others = [k for k in ("gap_selection", "gap_tpr", "gap_ppv") if k != own]
    assert max(v[f"{o}_{t}"] for o in others) > 0.02, \
        f"对齐 {t} 之后另外两条必须明显错开——否则本节的结论不成立"

v["worst_cost"] = max(v["gap_tpr_selection"], v["gap_selection_tpr"],
                      v["gap_selection_ppv"])
print(f"\n**三条对角线上是 0，其余六个格子都不是 0。** 代价最大的一处：对齐统计均等之后，"
      f"机会均等差 {v['gap_tpr_selection']:.3f}——"
      f"也就是说，为了让两组通过率一样，乙组里**真正该通过的人**有一大批被挡在门外。")

# ---------- 三、把基率调成一样，冲突立刻消失
d2 = make_fairness_data(SEED, base_a=0.42, base_b=0.42)
v["eq_base_a"] = d2["base_rate"][0]
v["eq_base_b"] = d2["base_rate"][1]
r2 = rates_at(d2["score"], d2["y"], d2["group"], THR_A, THR_A)
v["eq_gap_selection"] = r2["gap_selection"]
v["eq_gap_tpr"] = r2["gap_tpr"]
v["eq_gap_ppv"] = r2["gap_ppv"]
print(f"\n【对照：把两组基率调成一样（{v['eq_base_a']:.1%} 对 {v['eq_base_b']:.1%}）】")
print(f"同一个阈值下，三条判据的差分别是 {v['eq_gap_selection']:.3f}、"
      f"{v['eq_gap_tpr']:.3f}、{v['eq_gap_ppv']:.3f}——**都接近 0，三条同时满足了**。")
assert max(v["eq_gap_selection"], v["eq_gap_tpr"], v["eq_gap_ppv"]) < 0.06, \
    "基率相同时三条应当可以同时（近似）满足——这是不可能定理的那个例外"
print("  所以冲突的来源不是算法，是**两组基率本来就不同**。"
      "而基率不同往往是社会事实，不是模型能修的东西。")

# ---------- 四、被自己的输出推翻的一条：原以为"模型对乙组更不准"才是冲突的来源
d3 = make_fairness_data(SEED, base_a=0.42, base_b=0.42, noise_b=1.8)
r3 = rates_at(d3["score"], d3["y"], d3["group"], THR_A, THR_A)
v["noisy_gap_selection"] = r3["gap_selection"]
v["noisy_gap_tpr"] = r3["gap_tpr"]
v["noisy_gap_ppv"] = r3["gap_ppv"]
v["noisy_ece_a"] = ece(d3["score"][d3["group"] == 0], d3["y"][d3["group"] == 0])
v["noisy_ece_b"] = ece(d3["score"][d3["group"] == 1], d3["y"][d3["group"] == 1])
print(f"\n【再对照：基率相同，但**模型对乙组更不准**（噪声大 80%）】")
print(f"三条判据的差：{v['noisy_gap_selection']:.3f}、{v['noisy_gap_tpr']:.3f}、"
      f"{v['noisy_gap_ppv']:.3f}；两组的校准误差 {v['noisy_ece_a']:.3f} 对 "
      f"{v['noisy_ece_b']:.3f}。")
print("  **这一条和预想的不一样，照实写**：模型对一组更不准，确实会让判据错开，"
      "但错开的量比基率不同时小得多——"
      f"机会均等差 {v['noisy_gap_tpr']:.3f}，而基率不同那一档是 {v['gap_tpr_selection']:.3f}。"
      "换句话说：**把模型修得更准，并不能把这三条判据调到一起**；基率不同时，它们仍然打架。")
v["noise_vs_base_ratio"] = v["gap_tpr_selection"] / max(v["noisy_gap_tpr"], 1e-9)

print("\n**这个算例回答不了什么**：它只算了二分类、两个组、一个阈值的情形；"
      "没有算三个以上的组（那里还会出现“每一对都公平、整体仍不公平”）；"
      "没有算决策对以后的影响（今天被拒的人明天更可能变成真的坏账）；"
      "更没有回答该选哪一条——**这三条判据的取舍是价值判断，不是算法问题**，"
      "本书只负责把代价算清楚。")

out(**v)
