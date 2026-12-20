"""算例 27.6.1：同一个阈值，在两组人身上不是同一件事（27.6 节）。

一件事：**“对所有人用同一个阈值”听起来最公平，算出来却是两组完全不同的通过率、
坏账率和误拒率；而且“让两组通过率相等”和“让两组坏账率相等”要的是两个不同的阈值，
两者凑不到一起。**

数据是合成的信贷申请（见 ``_ch27.credit_apps``）：A、B 两组的特征分布不同，
而且在同样的特征上 B 组的基础坏账水平也高一点（这是**显式假设**，写在模块里）。
评分卡是自己写的逻辑回归折成的分数，**不含组别这一列**——也就是说，
它连谁是哪一组都不知道，差别仍然出来了。

本章口径第三条：总体成绩之外必须报分组成绩。只报总体的，在本章算漏报。
"""
import numpy as np

from _ch27 import (CREDIT, LogReg, credit_apps, pass_bad_reject, scorecard,
                   solve_threshold)
from bookout import T, out

N, SEED, PASS_TARGET = 30_000, 5, 0.80
v = {"n_apps": N, "pass_target": PASS_TARGET,
     "group_b_offset": CREDIT["group_b_offset"]}

d = credit_apps(N, seed=SEED)
grp, bad = d["group"], d["bad"]
model = LogReg(class_weight=None, n_iter=1200).fit(d["X"], bad)   # 特征里没有组别
score = scorecard(model.logit(d["X"]))
v["n_a"], v["n_b"] = int((grp == 0).sum()), int((grp == 1).sum())
v["bad_a_all"], v["bad_b_all"] = float(bad[grp == 0].mean()), float(bad[grp == 1].mean())
v["score_a_mean"], v["score_b_mean"] = float(score[grp == 0].mean()), float(score[grp == 1].mean())
v["score_gap"] = v["score_a_mean"] - v["score_b_mean"]
print(f"**显式假设**：{N:,} 份合成申请，A 组 {v['n_a']:,} 人、B 组 {v['n_b']:,} 人；"
      f"申请人群本身的坏账率 A 组 {v['bad_a_all'] * 100:.2f}%、B 组 {v['bad_b_all'] * 100:.2f}%")
print(f"评分卡不含组别，两组的平均分仍差 {v['score_gap']:.1f} 分"
      f"（A {v['score_a_mean']:.1f}，B {v['score_b_mean']:.1f}）")

# ---------- 一、一个阈值，三个数
thr = float(np.quantile(score, 1 - PASS_TARGET))
v["thr_single"] = thr
over = pass_bad_reject(score, bad, thr)
v["pass_all"], v["bad_all"], v["fr_all"] = over["pass_rate"], over["bad_rate"], over["false_reject"]
print(f"\n把阈值定在 {thr:.1f} 分（总体通过率 {v['pass_all'] * 100:.0f}%）：")
print(f"{'':6}{'通过率':>10}{'通过户的坏账率':>16}{'误拒率（本来不会坏却被拒）':>28}")
for g, tag in ((0, "a"), (1, "b")):
    m = grp == g
    r = pass_bad_reject(score[m], bad[m], thr)
    v[f"pass_{tag}"], v[f"bad_{tag}"], v[f"fr_{tag}"] = r["pass_rate"], r["bad_rate"], r["false_reject"]
    print(f"{'A 组' if g == 0 else 'B 组':<6}{r['pass_rate'] * 100:9.1f}%"
          f"{r['bad_rate'] * 100:15.2f}%{r['false_reject'] * 100:26.1f}%")
print(f"{'总体':<6}{v['pass_all'] * 100:9.1f}%{v['bad_all'] * 100:15.2f}%"
      f"{v['fr_all'] * 100:26.1f}%")

v["pass_gap_pp"] = (v["pass_a"] - v["pass_b"]) * 100
v["bad_gap_pp"] = (v["bad_b"] - v["bad_a"]) * 100
v["fr_ratio"] = v["fr_b"] / v["fr_a"]
assert abs(v["pass_gap_pp"]) > 10.0 or abs(v["bad_gap_pp"]) > 2.0, \
    "单一阈值下两组的通过率或坏账率必须明显不同，否则这一条被推翻了"
print(f"**同一个阈值，两件事都没对齐**：通过率差 {v['pass_gap_pp']:.1f} 个百分点，"
      f"通过户的坏账率差 {v['bad_gap_pp']:.2f} 个百分点，"
      f"而 B 组的误拒率是 A 组的 {v['fr_ratio']:.1f} 倍。")
print("  **总体那一行把这一切都盖住了**——只报总体，等于什么都没报。")

# ---------- 二、想对齐？两种口径要两个不同的阈值
print(f"\n两种对齐口径，各要什么阈值：")
rows = []
for what, target, name in (("pass_rate", v["pass_all"], "让两组通过率都等于总体通过率"),
                           ("bad_rate", v["bad_all"], "让两组坏账率都等于总体坏账率")):
    ths = []
    for g, tag in ((0, "a"), (1, "b")):
        m = grp == g
        th = solve_threshold(score[m], bad[m], target, what)
        ths.append(th)
        v[f"thr_{what}_{tag}"] = th
    v[f"thr_gap_{what}"] = ths[0] - ths[1]
    rows.append((name, ths))
    print(f"  {name}（目标 {target * 100:.2f}%）：A 组 {ths[0]:.1f} 分，B 组 {ths[1]:.1f} 分"
          f"（差 {ths[0] - ths[1]:+.1f} 分）")

v["thr_pass_a"], v["thr_pass_b"] = v["thr_pass_rate_a"], v["thr_pass_rate_b"]
v["thr_bad_a"], v["thr_bad_b"] = v["thr_bad_rate_a"], v["thr_bad_rate_b"]
assert abs(v["thr_pass_b"] - v["thr_bad_b"]) > 5.0 or abs(v["thr_pass_a"] - v["thr_bad_a"]) > 5.0, \
    "两种对齐口径给出的阈值必须不同，否则这一条被推翻了"
v["b_thr_diff"] = v["thr_bad_b"] - v["thr_pass_b"]
v["a_thr_diff"] = v["thr_bad_a"] - v["thr_pass_a"]
v["opposite_direction"] = bool(v["thr_gap_pass_rate"] * v["thr_gap_bad_rate"] < 0)
print(f"\n**两套阈值不但不一样，还把两组往相反的方向推**：")
print(f"  按通过率对齐，B 组的阈值要比 A 组**低** {v['thr_gap_pass_rate']:.1f} 分；")
print(f"  按坏账率对齐，B 组的阈值反而要比 A 组**高** {-v['thr_gap_bad_rate']:.1f} 分。")
assert v["opposite_direction"], \
    "两种对齐口径把阈值推向相反方向——这是本算例最硬的一条；若方向相同要照实改写"

# ---------- 三、按通过率对齐之后，坏账率对齐了吗（反过来也问一遍）
print(f"\n对齐一样，另一样会怎样：")
for what, label in (("pass_rate", "按通过率对齐"), ("bad_rate", "按坏账率对齐")):
    line = []
    for g, tag in ((0, "a"), (1, "b")):
        m = grp == g
        r = pass_bad_reject(score[m], bad[m], v[f"thr_{what}_{tag}"])
        v[f"{what}_then_pass_{tag}"], v[f"{what}_then_bad_{tag}"] = r["pass_rate"], r["bad_rate"]
        line.append(f"{'A' if g == 0 else 'B'} 组通过 {r['pass_rate'] * 100:.1f}%、"
                    f"坏账 {r['bad_rate'] * 100:.2f}%")
    v[f"{what}_other_gap_pp"] = (abs(v[f"{what}_then_bad_a"] - v[f"{what}_then_bad_b"]) * 100
                                 if what == "pass_rate" else
                                 abs(v[f"{what}_then_pass_a"] - v[f"{what}_then_pass_b"]) * 100)
    print(f"  {label}：{line[0]}；{line[1]}"
          f"  → 另一样还差 {v[f'{what}_other_gap_pp']:.2f} 个百分点")
assert v["pass_rate_other_gap_pp"] > 0.5 and v["bad_rate_other_gap_pp"] > 0.5, \
    "两种口径不能同时满足——这是本算例要钉住的结论"
print("**两者不能同时满足。** 这不是模型没调好，也不是数据不够——"
      "只要两组申请人的真实风险分布不一样，这两条就互相排斥。"
      "能选的只有“对齐哪一条、谁来承担另一条的代价”，而这是业务与合规的决定，不是模型的决定。")

# ---------- 四、被拒的人要被告知理由：分数本身不是理由
v["thr_single_round"] = round(thr, 1)
rej = score < thr
j = int(np.flatnonzero(rej)[0])
contrib = model.w_ * ((d["X"][j] - model.mu_) / model.sd_)
names = [T("收入", "income"), T("负债使用率", "credit utilisation"),
         T("信用历史长度", "length of credit history"),
         T("近期查询次数", "recent inquiries")]
k = int(np.argmax(contrib))
v["reason_feature"] = names[k]
v["reason_share_pct"] = 100.0 * float(contrib[k] / contrib[contrib > 0].sum())
print(f"\n被拒的 {int(rej.sum()):,} 人里，随便挑一个（分数 {score[j]:.1f}，阈值 {thr:.1f}）："
      f"把他的对数几率按四个特征拆开，最大的一项是“{v['reason_feature']}”，"
      f"占全部不利贡献的 {v['reason_share_pct']:.0f}%。")
print("  多数法域要求被拒时告知**具体**理由，“评分未达标准”这类说法不算（法条口径见 27.5 节）。"
      "线性评分卡能拆出这一列，是它在信贷里至今不退场的实际原因之一。")

print("\n这个算例回答不了什么：组别是我们自己造的，真实的人群划分、各组的真实风险分布、"
      "以及“坏账”这个标签本身怎么定义（多少天逾期、未结清的算不算），"
      "每一样都会把上面所有数字改掉；本算例也不回答该对齐哪一条——"
      "那是业务与合规的决定，程序给不出。")

out(**v)
