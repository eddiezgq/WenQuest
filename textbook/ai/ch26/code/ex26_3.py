"""算例 26.3.1：只报总体成绩等于没报（26.3 节）。

两件事：

1. **一个总体成绩很漂亮的模型，按设备一分组，其中一组塌掉了。** 总体灵敏度 0.83，
   新设备那一组只有 0.52——而新设备那一组恰恰是最需要帮手的那一组。
2. **辛普森式的反转**：甲法的总体成绩明显高于乙法，可是分到每一组去看，
   **每一组都是乙法更好**。总体那个数之所以好看，只是因为甲法大多用在容易的那一组上。

两件事合起来是本节的口径：**总体成绩之外必须报分组成绩**，而且分组成绩不是总体成绩的注脚，
它可以把总体结论整个翻过来。

**显式假设**：三组的样本量、患病率、信噪比见 `_ch26.GROUPS`；第二部分的两种做法在各组的
成功率与各自的病例构成写在下面，都是假设出来的数，不是任何真实机构的成绩。
"""
import numpy as np

from _ch26 import (GROUPS, at_threshold, auc, bayes_params, grouped_cohort, metrics,
                   score, sweep_thresholds)
from bookout import out

v = {}

# ================================================================ 一、总体达标，某一组塌掉
D = grouped_cohort(GROUPS, seed=31)
al = D["_all"]
prev_all = float(np.mean(al["y"]))
w, b = bayes_params(prev_all, 2.0)        # 模型按“平均那一档”设定，不针对任何一组
p_all = score(al["x"], w, b)

thrs, rows = sweep_thresholds(al["y"], p_all, n_thr=2001)
i = int(np.nanargmax([r["youden"] for r in rows]))
THR = float(thrs[i])                      # 阈值按**总体**挑出来——这正是常见做法
v["thr"] = THR
v["n_all"] = len(al["y"])
v["prev_all"] = prev_all
mt_all = metrics(at_threshold(al["y"], p_all, THR))
v["sens_all"], v["spec_all"] = mt_all["sens"], mt_all["spec"]
v["ppv_all"] = mt_all["ppv"]
v["auc_all"] = auc(al["y"], p_all)

print(f"{v['n_all']:,} 人，总体患病率 {prev_all:.2%}；阈值按总体的约登指数挑成 {THR:.4f}")
print(f"**总体成绩**：灵敏度 {v['sens_all']:.3f}、特异度 {v['spec_all']:.3f}、"
      f"阳性预测值 {v['ppv_all']:.3f}、曲线下面积 {v['auc_all']:.3f}——报告到这里就结束了\n")

print("分组               人数   患病率   信噪比   灵敏度   特异度  阳性预测值  曲线下面积")
keys = [k for k in GROUPS]
for k in keys:
    g = D[k]
    pg = score(g["x"], w, b)
    mt = metrics(at_threshold(g["y"], pg, THR))
    v[f"n_{k}"] = len(g["y"])
    v[f"prev_{k}"] = float(np.mean(g["y"]))
    v[f"sep_{k}"] = g["sep"]
    v[f"sens_{k}"], v[f"spec_{k}"] = mt["sens"], mt["spec"]
    v[f"ppv_{k}"] = mt["ppv"]
    v[f"auc_{k}"] = auc(g["y"], pg)
    print(f"{g['zh']:<12}{len(g['y']):8,}{v[f'prev_{k}']:9.2%}{g['sep']:9.2f}"
          f"{mt['sens']:10.3f}{mt['spec']:9.3f}{mt['ppv']:11.3f}{v[f'auc_{k}']:12.3f}")

worst = min(keys, key=lambda k: v[f"sens_{k}"])
v["worst_group"] = worst
v["sens_worst"] = v[f"sens_{worst}"]
v["sens_gap"] = v["sens_all"] - v["sens_worst"]
v["worst_share_pct"] = 100.0 * v[f"n_{worst}"] / v["n_all"]
TARGET = 0.80                                  # 验收线：灵敏度不低于 0.80（显式假设）
v["target_sens"] = TARGET
assert v["sens_all"] >= TARGET, "总体成绩要达标，不然就没有“被盖住”这回事"
assert v["sens_worst"] < TARGET, "最差的那一组要不达标——这正是本算例要钉的"
print(f"\n**总体灵敏度 {v['sens_all']:.3f} 过了 {TARGET:.2f} 的线，最差的一组"
      f"（{D[worst]['zh']}）只有 {v['sens_worst']:.3f}，差 {v['sens_gap']:.3f}。**")
print(f"它只占全体的 {v['worst_share_pct']:.0f}%，所以总体那个数几乎感觉不到它——"
      f"**样本量越小的组，越容易在总体成绩里被抹平，而它往往正是出问题的那一组。**")

# 把这一组的漏诊折成人头
tab_w = at_threshold(D[worst]["y"], score(D[worst]["x"], w, b), THR)
v["fn_worst"] = tab_w["fn"]
v["pos_worst"] = tab_w["tp"] + tab_w["fn"]
print(f"折成人头：{D[worst]['zh']}这 {v[f'n_{worst}']:,} 人里有 {v['pos_worst']:.0f} 个阳性，"
      f"漏掉 {v['fn_worst']:.0f} 个——按总体成绩预期只该漏 "
      f"{v['pos_worst'] * (1 - v['sens_all']):.0f} 个")

# ================================================================ 二、辛普森式的反转
print("\n" + "=" * 70)
print("第二部分：同一张表，分组前后结论相反\n")

# ---------- 显式假设：两种做法在三组上的成功率，以及各自的病例构成
RATE_A = {"hosp_a": 0.92, "hosp_b": 0.80, "newdev": 0.58}
RATE_B = {"hosp_a": 0.96, "hosp_b": 0.83, "newdev": 0.61}     # **每一组都比甲法高**
MIX_A = {"hosp_a": 4000, "hosp_b": 800, "newdev": 200}        # 甲法几乎只用在容易的那组
MIX_B = {"hosp_a": 400, "hosp_b": 600, "newdev": 4000}        # 乙法被推到最难的那组去

g = np.random.default_rng(57)
tot = {"A": [0, 0], "B": [0, 0]}          # [成功数, 总数]
print("分组           甲法 成功/例数   成功率    乙法 成功/例数   成功率    每组谁更好")
for k in keys:
    s_a = int(g.binomial(MIX_A[k], RATE_A[k]))
    s_b = int(g.binomial(MIX_B[k], RATE_B[k]))
    r_a, r_b = s_a / MIX_A[k], s_b / MIX_B[k]
    tot["A"][0] += s_a
    tot["A"][1] += MIX_A[k]
    tot["B"][0] += s_b
    tot["B"][1] += MIX_B[k]
    v[f"rate_a_{k}"], v[f"rate_b_{k}"] = r_a, r_b
    v[f"n_a_{k}"], v[f"n_b_{k}"] = MIX_A[k], MIX_B[k]
    print(f"{D[k]['zh']:<12}{s_a:8,}/{MIX_A[k]:<7,}{r_a:9.3f}"
          f"{s_b:12,}/{MIX_B[k]:<7,}{r_b:9.3f}      "
          f"{'乙法' if r_b > r_a else '甲法'}")

v["rate_a_all"] = tot["A"][0] / tot["A"][1]
v["rate_b_all"] = tot["B"][0] / tot["B"][1]
v["rate_gap_all"] = v["rate_a_all"] - v["rate_b_all"]
print(f"{'总体':<12}{tot['A'][0]:8,}/{tot['A'][1]:<7,}{v['rate_a_all']:9.3f}"
      f"{tot['B'][0]:12,}/{tot['B'][1]:<7,}{v['rate_b_all']:9.3f}      甲法")

each_b_wins = all(v[f"rate_b_{k}"] > v[f"rate_a_{k}"] for k in keys)
overall_a_wins = v["rate_a_all"] > v["rate_b_all"]
v["reversal"] = bool(each_b_wins and overall_a_wins)
assert v["reversal"], "本算例要构造出反转：总体甲法胜，每一组乙法胜"
v["min_group_gap"] = min(v[f"rate_b_{k}"] - v[f"rate_a_{k}"] for k in keys)
print(f"\n**反转确实出现**：总体上甲法高出 {v['rate_gap_all']:.3f}，"
      f"可是三组里每一组都是乙法更高（最小的一组也高出 {v['min_group_gap']:.3f}）。")
v["hard_share_a_pct"] = 100.0 * MIX_A["newdev"] / tot["A"][1]
v["hard_share_b_pct"] = 100.0 * MIX_B["newdev"] / tot["B"][1]
print(f"原因全在病例构成上：最难的那一组在甲法里只占 {v['hard_share_a_pct']:.0f}%，"
      f"在乙法里占 {v['hard_share_b_pct']:.0f}%。")
print("**所以“总体成绩高”这句话，在构成不同的两批病例之间什么都不说明。**"
      "要比，就得在同一种构成上比，或者干脆只比分组成绩。")

# 把甲法按乙法的构成重新加权——这才是能比的那个数
v["rate_a_reweighted"] = sum(v[f"rate_a_{k}"] * MIX_B[k] for k in keys) / tot["B"][1]
v["reweight_flip"] = bool(v["rate_a_reweighted"] < v["rate_b_all"])
assert v["reweight_flip"], "按同一种构成重新加权之后，乙法应当胜出"
print(f"把甲法按乙法的病例构成重新加权：{v['rate_a_reweighted']:.3f}，"
      f"低于乙法的 {v['rate_b_all']:.3f}——**构成一拉平，结论就回到分组告诉我们的那一边**")

print("\n这个算例回答不了什么：真实的分组从来不只有三组，而且该按什么分组"
      "（设备、医院、年龄、就诊时段、片子的拍摄参数）本身就是一个要先想清楚的问题——"
      "分得越细，每组的样本量越小，看起来的“塌方”也可能只是噪声；"
      "本算例的组是构造出来的，样本量足够大，所以分组结论是干净的，真实数据不会这么干净。"
      "本算例也没有比较任何模型与任何人的高下。")

out(**v)
