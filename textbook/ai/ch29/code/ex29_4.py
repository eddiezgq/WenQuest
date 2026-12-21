"""算例 29.4.1：挂科预警与运营预算（29.4 节）。

场景：一届学生，前 8 周每周有平时成绩与作业提交；期末有人挂科。辅导员**每周只联系得过来 N 个学生**。
用前几周的数据训一个逻辑回归，给每个学生一个风险分，**只联系分最高的 N 个**。

不只报 AUC。固定预算 N（总人数的 2%、5%、10%、25%），报：
  * 查全率：真挂科的人里，被联系到的占多少；
  * 精确率：被联系的人里，真挂科的占多少；
  * 白打扰人数：被联系了、其实不会挂科的人数。
两个预警时点：**第 4 周**（早）与 **第 8 周**（晚）；另报第 2、6 周看曲线。

训练用一届（seed 0，3000 人），**测试用另外五届**（seed 1—5，各 3000 人）取平均——
“拿上一届训、预警这一届”才是真实用法。

**对照**：把真实挂科概率 `p_fail` 直接拿来排序（上帝视角，现实里拿不到）。
它给出任何基于这些特征的模型的**天花板**——因为挂不挂科本身还有抽签的成分。

分组：`make_cohort` 里乙组（约三成五）的**观测噪声大一倍**，而**真实挂科率与分组无关**。
所以下面任何“乙组与甲组的差别”都来自**测量**，不来自学生。

【先写下打算证明什么（跑之前）】
  1. 第 8 周的预警比第 4 周准得多（AUC 差 0.03 以上，固定预算下查全率明显更高）；
  2. 预算很小时（2%）查全率很低，因为预算本身就低于挂科人数；
  3. 乙组的预警率与误扰率比甲组高，尽管真实挂科率一样；
  4. 小组的百分比，人少时区间宽得没法当真。
"""
import numpy as np

from _ch29 import (auc, group_rates, logistic_fit, logistic_predict, make_cohort,
                   recall_at_budget, wilson)
from bookout import out

N = 3000
TEST_SEEDS = (1, 2, 3, 4, 5)
WEEKS = (2, 4, 6, 8)
FRACS = (0.02, 0.05, 0.10, 0.25)
v = {"n": N, "n_test_cohorts": len(TEST_SEEDS), "weeks": list(WEEKS), "fracs": list(FRACS)}


def feats(c, w):
    """前 w 周：平时成绩均值、作业提交率、第 w 周当周成绩。"""
    return np.column_stack([c["weekly"][:, :w].mean(1), c["submit"][:, :w].mean(1), c["weekly"][:, w - 1]])


tr = make_cohort(0, N)
tests = [make_cohort(s, N) for s in TEST_SEEDS]
v["base_rate"] = float(np.mean([t["fail"].mean() for t in tests]))
v["share_b"] = float(np.mean([t["group"].mean() for t in tests]))
v["base_rate_a"] = float(np.mean([t["fail"][t["group"] == 0].mean() for t in tests]))
v["base_rate_b"] = float(np.mean([t["fail"][t["group"] == 1].mean() for t in tests]))
v["n_fail"] = float(np.mean([t["fail"].sum() for t in tests]))

print(f"合成一届 {N} 人，训练 1 届、测试 {len(TEST_SEEDS)} 届（各 {N} 人）取平均。"
      f"挂科率 {v['base_rate']:.1%}（每届约 {v['n_fail']:.0f} 人挂科）；乙组占 {v['share_b']:.1%}，"
      f"挂科率 甲 {v['base_rate_a']:.1%}、乙 {v['base_rate_b']:.1%}（**构造上与分组无关**）。")

models = {}
for w in WEEKS:
    X = feats(tr, w)
    mu, sd = X.mean(0), X.std(0)
    models[w] = (mu, sd, logistic_fit((X - mu) / sd, tr["fail"]))


def score(t, w):
    mu, sd, wt = models[w]
    return logistic_predict((feats(t, w) - mu) / sd, wt)


# ---------------------------------------------------------------- 一、早预警与晚预警
print("\n==== 第几周预警（五届平均）====")
print(f"   {'周':>2}{'AUC':>8}" + "".join(f"{'查全@' + format(f, '.0%'):>10}{'精确@' + format(f, '.0%'):>10}" for f in FRACS))
rows = {}
for w in WEEKS:
    a, rec, pre = [], {f: [] for f in FRACS}, {f: [] for f in FRACS}
    for t in tests:
        s = score(t, w)
        a.append(auc(t["fail"], s))
        for f in FRACS:
            r = recall_at_budget(t["fail"], s, int(round(f * N)))
            rec[f].append(r["recall"])
            pre[f].append(r["precision"])
    v[f"w{w}_auc"] = float(np.mean(a))
    v[f"w{w}_auc_sd"] = float(np.std(a))
    line = f"   {w:>2}{v[f'w{w}_auc']:8.3f}"
    for f in FRACS:
        k = int(round(f * 100))
        v[f"w{w}_recall_{k}"] = float(np.mean(rec[f]))
        v[f"w{w}_prec_{k}"] = float(np.mean(pre[f]))
        line += f"{v[f'w{w}_recall_{k}']:10.1%}{v[f'w{w}_prec_{k}']:10.1%}"
    print(line)

# 天花板：真实挂科概率直接排序
a_or, rec_or, pre_or = [], {f: [] for f in FRACS}, {f: [] for f in FRACS}
for t in tests:
    a_or.append(auc(t["fail"], t["p_fail"]))
    for f in FRACS:
        r = recall_at_budget(t["fail"], t["p_fail"], int(round(f * N)))
        rec_or[f].append(r["recall"])
        pre_or[f].append(r["precision"])
v["oracle_auc"] = float(np.mean(a_or))
line = f"   {'真':>2}{v['oracle_auc']:8.3f}"
for f in FRACS:
    k = int(round(f * 100))
    v[f"oracle_recall_{k}"] = float(np.mean(rec_or[f]))
    v[f"oracle_prec_{k}"] = float(np.mean(pre_or[f]))
    line += f"{v[f'oracle_recall_{k}']:10.1%}{v[f'oracle_prec_{k}']:10.1%}"
print(line + "   ← 直接按真实挂科概率排（天花板，现实拿不到）")

# 预算本身给查全率封了顶
print("\n==== 预算给查全率封顶：预算 ÷ 挂科总人数 ====")
for f in FRACS:
    k = int(round(f * 100))
    v[f"cap_{k}"] = min(1.0, f * N / v["n_fail"])
    v[f"budget_{k}"] = int(round(f * N))
    v[f"waste_w8_{k}"] = float(np.mean([recall_at_budget(t["fail"], score(t, 8), int(round(f * N)))["wasted"]
                                       for t in tests]))
    v[f"waste_w4_{k}"] = float(np.mean([recall_at_budget(t["fail"], score(t, 4), int(round(f * N)))["wasted"]
                                       for t in tests]))
    print(f"   预算 {f:>4.0%}（{v[f'budget_{k}']} 人）：查全率最高也只能到 {v[f'cap_{k}']:.1%}；"
          f"第 8 周模型实际 {v[f'w8_recall_{k}']:.1%}，占上限的 {v[f'w8_recall_{k}'] / v[f'cap_{k}']:.0%}；"
          f"白打扰 第 4 周 {v[f'waste_w4_{k}']:.0f} 人 / 第 8 周 {v[f'waste_w8_{k}']:.0f} 人")

v["auc_gain_w8_vs_w4"] = v["w8_auc"] - v["w4_auc"]
v["auc_gain_w4_vs_w2"] = v["w4_auc"] - v["w2_auc"]
v["auc_gap_w8_to_oracle"] = v["oracle_auc"] - v["w8_auc"]
v["recall10_gain_w8_vs_w4"] = v["w8_recall_10"] - v["w4_recall_10"]

# ---------------------------------------------------------------- 二、分组报表
GF = 0.10
pooled = {"y": [], "g": [], "pred": [], "pred_or": []}
for t in tests:
    s = score(t, 8)
    k = int(round(GF * N))
    pred = np.zeros(N, int)
    pred[np.argsort(-s)[:k]] = 1
    pred_or = np.zeros(N, int)
    pred_or[np.argsort(-t["p_fail"])[:k]] = 1
    pooled["y"].append(t["fail"])
    pooled["g"].append(t["group"])
    pooled["pred"].append(pred)
    pooled["pred_or"].append(pred_or)
Y, G, P, PO = (np.concatenate(pooled[k]) for k in ("y", "g", "pred", "pred_or"))
gr = group_rates(Y, P, G)
gro = group_rates(Y, PO, G)
print(f"\n==== 分组报表（第 8 周模型，每届预算 {GF:.0%}；五届合并）====")
print(f"   {'':<6}{'人数':>7}{'真挂科率':>10}{'预警率':>9}{'命中率(查全)':>14}{'误扰率':>9}{'精确率':>9}")
for gi, nm in ((0, "甲组"), (1, "乙组")):
    r = gr[gi]
    for k_, x in r.items():
        v[f"grp{gi}_{k_}"] = x
    print(f"   {nm:<4}{r['n']:7d}{r['base_rate']:10.1%}{r['flag_rate']:9.1%}{r['tpr']:14.1%}"
          f"{r['fpr']:9.1%}{r['precision']:9.1%}")
print("   对照：按真实挂科概率排（不含测量噪声）")
for gi, nm in ((0, "甲组"), (1, "乙组")):
    r = gro[gi]
    for k_, x in r.items():
        v[f"orgrp{gi}_{k_}"] = x
    print(f"   {nm:<4}{r['n']:7d}{r['base_rate']:10.1%}{r['flag_rate']:9.1%}{r['tpr']:14.1%}"
          f"{r['fpr']:9.1%}{r['precision']:9.1%}")
v["flag_ratio_b_over_a"] = gr[1]["flag_rate"] / gr[0]["flag_rate"]
v["fpr_ratio_b_over_a"] = gr[1]["fpr"] / gr[0]["fpr"]
v["or_flag_ratio_b_over_a"] = gro[1]["flag_rate"] / gro[0]["flag_rate"]
print(f"   乙组 ÷ 甲组：预警率 {v['flag_ratio_b_over_a']:.2f}，误扰率 {v['fpr_ratio_b_over_a']:.2f}；"
      f"对照（真实概率）预警率 {v['or_flag_ratio_b_over_a']:.2f}")

# ---------------------------------------------------------------- 三、小组的百分比
t0 = tests[0]
s0 = score(t0, 8)
k0 = int(round(GF * N))
pred0 = np.zeros(N, int)
pred0[np.argsort(-s0)[:k0]] = 1
idxB = np.flatnonzero(t0["group"] == 1)
rng = np.random.default_rng(2904)
print(f"\n==== 小组的百分比能当真吗（第一届测试集里的乙组 {idxB.size} 人；随机抽 m 人当“一个小班”，各抽 1000 次）====")
print(f"   {'m':>5}{'被预警人数(中位)':>16}{'精确率(中位)':>14}{'抽样 5%—95%':>16}{'Wilson 区间宽(中位)':>20}")
v["small_sizes"] = [30, 100, 400, int(idxB.size)]
for m in v["small_sizes"]:
    precs, nfl, widths = [], [], []
    for _ in range(1000):
        sel = idxB if m == idxB.size else rng.choice(idxB, m, replace=False)
        fl = pred0[sel] == 1
        if fl.sum() == 0:
            continue
        p_ = float(t0["fail"][sel][fl].mean())
        lo, hi = wilson(p_, int(fl.sum()))
        precs.append(p_)
        nfl.append(int(fl.sum()))
        widths.append(hi - lo)
    q5, q95 = np.percentile(precs, [5, 95])
    v[f"small{m}_flagged"] = float(np.median(nfl))
    v[f"small{m}_prec"] = float(np.median(precs))
    v[f"small{m}_q5"], v[f"small{m}_q95"] = float(q5), float(q95)
    v[f"small{m}_wilson_w"] = float(np.median(widths))
    print(f"   {m:>5}{v[f'small{m}_flagged']:16.0f}{v[f'small{m}_prec']:14.1%}"
          f"{q5:9.1%}—{q95:.1%}{v[f'small{m}_wilson_w']:20.1%}")
# 两组精确率差别的区间：差别是真的吗
for gi in (0, 1):
    r = gr[gi]
    lo, hi = wilson(r["precision"], r["tp"] + r["fp"])
    v[f"grp{gi}_prec_lo"], v[f"grp{gi}_prec_hi"] = lo, hi
    lo, hi = wilson(r["fpr"], r["fp"] + r["tn"])
    v[f"grp{gi}_fpr_lo"], v[f"grp{gi}_fpr_hi"] = lo, hi
print(f"   全部五届合并后：精确率 甲 {gr[0]['precision']:.1%}（{v['grp0_prec_lo']:.1%}—{v['grp0_prec_hi']:.1%}）、"
      f"乙 {gr[1]['precision']:.1%}（{v['grp1_prec_lo']:.1%}—{v['grp1_prec_hi']:.1%}）；"
      f"误扰率 甲 {gr[0]['fpr']:.1%}（{v['grp0_fpr_lo']:.1%}—{v['grp0_fpr_hi']:.1%}）、"
      f"乙 {gr[1]['fpr']:.1%}（{v['grp1_fpr_lo']:.1%}—{v['grp1_fpr_hi']:.1%}）")

# ---------------------------------------------------------------- 四、同一个预警，换个时点，分组差别怎么变
print(f"\n==== 预警时点 × 分组（每届预算 {GF:.0%}；五届合并；乙组 ÷ 甲组）====")
print(f"   {'周':>2}{'甲组误扰率':>12}{'乙组误扰率':>12}{'误扰率之比':>12}{'预警率之比':>12}{'甲精确率':>10}{'乙精确率':>10}")
GW = (1, 2, 4, 8)
v["gweeks"] = list(GW)
for w in GW:
    if w not in models:
        X = feats(tr, w)
        mu, sd = X.mean(0), X.std(0)
        models[w] = (mu, sd, logistic_fit((X - mu) / sd, tr["fail"]))
    Yw, Gw, Pw = [], [], []
    for t in tests:
        sc = score(t, w)
        pr = np.zeros(N, int)
        pr[np.argsort(-sc)[:int(round(GF * N))]] = 1
        Yw.append(t["fail"]); Gw.append(t["group"]); Pw.append(pr)
    g_ = group_rates(np.concatenate(Yw), np.concatenate(Pw), np.concatenate(Gw))
    v[f"gw{w}_fpr_a"], v[f"gw{w}_fpr_b"] = g_[0]["fpr"], g_[1]["fpr"]
    v[f"gw{w}_fpr_ratio"] = g_[1]["fpr"] / g_[0]["fpr"]
    v[f"gw{w}_flag_ratio"] = g_[1]["flag_rate"] / g_[0]["flag_rate"]
    v[f"gw{w}_prec_a"], v[f"gw{w}_prec_b"] = g_[0]["precision"], g_[1]["precision"]
    print(f"   {w:>2}{g_[0]['fpr']:12.1%}{g_[1]['fpr']:12.1%}{v[f'gw{w}_fpr_ratio']:12.2f}"
          f"{v[f'gw{w}_flag_ratio']:12.2f}{g_[0]['precision']:10.1%}{g_[1]['precision']:10.1%}")
if True:
    gwid = [v[f"gw{w}_flag_ratio"] for w in GW]
    v["flag_ratio_monotone"] = all(gwid[i] >= gwid[i + 1] for i in range(len(gwid) - 1))

# ================================================================ 结论、推翻、断言
print("\n==== 原本打算写什么、实测是什么、所以改成怎么写 ====")
print(f"[推翻 1] 原本打算写：第 8 周的预警比第 4 周准得多。实测：AUC {v['w4_auc']:.3f} → {v['w8_auc']:.3f}"
      f"（只差 {v['auc_gain_w8_vs_w4']:.3f}，五届之间的波动约 {v['w8_auc_sd']:.3f}），预算 {GF:.0%} 时查全率 "
      f"{v['w4_recall_10']:.1%} → {v['w8_recall_10']:.1%}；连第 2 周都有 {v['w2_auc']:.3f}，与天花板 {v['oracle_auc']:.3f} "
      f"只差 {v['oracle_auc'] - v['w2_auc']:.3f}。所以改成：**在这套数据里早预警几乎不吃亏**。"
      f"原因是构造里“能力”“投入”是整个学期不变的常数，每周成绩只是它的带噪测量，多看几周只是平均掉噪声；"
      f"真实课程里风险常是学期中间才冒出来的（家里出事、某一单元跟不上），早预警要差得多——这里**量不出来**。")
print(f"[保住 2] 预算封顶：预算 {FRACS[0]:.0%} 只有 {v['budget_2']} 人，而挂科的有约 {v['n_fail']:.0f} 人，"
      f"查全率最高也只能到 {v['cap_2']:.1%}，模型实际 {v['w8_recall_2']:.1%}。"
      f"**这里该看的不是 AUC，是预算 ÷ 挂科人数**：预算小于需要帮助的人数时，换更好的模型救不回来，只能加人。")
print(f"[推翻（大半）3] 原本打算写：乙组的预警率与误扰率明显高于甲组。实测（第 8 周、预算 {GF:.0%}）：预警率之比 "
      f"{v['flag_ratio_b_over_a']:.2f}，误扰率 甲 {gr[0]['fpr']:.1%}、乙 {gr[1]['fpr']:.1%}"
      f"（区间 {v['grp0_fpr_lo']:.1%}—{v['grp0_fpr_hi']:.1%} 与 {v['grp1_fpr_lo']:.1%}—{v['grp1_fpr_hi']:.1%} 几乎相接），"
      f"精确率两组的区间相互覆盖。**晚预警时这个差别小得不能当真。**")
print(f"[新发现 3'] 但**越早预警，这个差别越大**：预警率之比 第 8 周 {v['gw8_flag_ratio']:.2f}、第 4 周 {v['gw4_flag_ratio']:.2f}、"
      f"第 2 周 {v['gw2_flag_ratio']:.2f}、第 1 周 {v['gw1_flag_ratio']:.2f}；误扰率之比 {v['gw8_fpr_ratio']:.2f}、"
      f"{v['gw4_fpr_ratio']:.2f}、{v['gw2_fpr_ratio']:.2f}、{v['gw1_fpr_ratio']:.2f}。"
      f"第 1 周时乙组的误扰率 {v['gw1_fpr_b']:.1%} 是甲组 {v['gw1_fpr_a']:.1%} 的 {v['gw1_fpr_ratio']:.1f} 倍。"
      f"对照：按真实挂科概率排，预警率之比 {v['or_flag_ratio_b_over_a']:.2f}（几乎相等）。"
      f"**两组真实挂科率没有差别（甲 {v['base_rate_a']:.1%}、乙 {v['base_rate_b']:.1%}），差别全部来自乙组的观测噪声**："
      f"噪声大，成绩分得开，极端值多，进最高分段的就多，白打扰也多。"
      f"这才是“准确率相同、公平却不同”的一个干净例子；而且**越早预警越明显**——早预警的两难不在准不准，在谁被冤枉。")
print(f"[保住 4] 小组：抽 {v['small_sizes'][0]} 人的小班，被预警的中位数只有 {v['small30_flagged']:.0f} 人，"
      f"精确率的 Wilson 区间宽 {v['small30_wilson_w']:.0%}，反复抽样的 5%—95% 范围是 "
      f"{v['small30_q5']:.0%}—{v['small30_q95']:.0%}；抽 {v['small_sizes'][1]} 人也还有 {v['small100_wilson_w']:.0%} 宽。"
      f"**人数少的时候那个百分比不该当真。**")

assert abs(v["auc_gain_w8_vs_w4"]) < 0.02, "第 8 周与第 4 周差得不多"
assert v["w2_auc"] > v["oracle_auc"] - 0.04, "第 2 周已接近天花板"
for f in FRACS:
    k = int(round(f * 100))
    assert v[f"w8_recall_{k}"] <= v[f"cap_{k}"] + 1e-9, "查全率不超过预算封顶"
    assert v[f"oracle_recall_{k}"] >= v[f"w8_recall_{k}"] - 0.005, "天花板不低于模型"
assert v["cap_2"] < 0.10, "2% 预算封顶很低"
assert abs(v["or_flag_ratio_b_over_a"] - 1) < 0.05, "不含测量噪声时两组预警率几乎相等"
assert v["gw1_fpr_ratio"] > 1.5 and v["gw8_fpr_ratio"] < 1.3, "早预警的组间误扰差别大、晚预警小"
assert v["flag_ratio_monotone"], "预警越早，乙组预警率越偏高"
assert v["grp0_fpr_hi"] > v["grp1_fpr_lo"] - 0.005, "第 8 周两组误扰率的区间几乎相接"
assert v["small30_wilson_w"] > 0.5 and v["small100_wilson_w"] > 0.3, "小班的百分比区间宽"
assert abs(v["base_rate_a"] - v["base_rate_b"]) < 0.03, "真实挂科率与分组无关"

print("\n这个算例回答不了什么：它没有告诉你**哪个预算是对的**——预算是钱和人的事，不在数据里；"
      "没有量“被联系之后真的不挂了”——预警有没有用取决于干预有没有用，而合成数据里没有干预，"
      "查全率只说明“找到了谁”，没说明“救下了谁”；没有量被预警者的**污名与心理代价**"
      "（被贴上“高风险”标签本身会改变学生与老师的行为）；风险因素是整学期不变的常数，"
      "真实课程里风险会在中途出现，早预警在这里被高估；两组的差别只来自观测噪声一条路，"
      "真实世界里还有标签偏差、特征缺失、样本量等别的路。")

out(**v)
